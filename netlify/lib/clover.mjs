// Clover client: REST API (inventory, orders) and Hosted Checkout (online card payment).
//
// Env vars (set in Netlify > Project configuration > Environment variables):
//   CLOVER_MERCHANT_ID           merchant ID
//   CLOVER_ECOMM_PRIVATE_TOKEN   private ecommerce token (used for Hosted Checkout, and for REST unless CLOVER_REST_TOKEN is set)
//   CLOVER_REST_TOKEN            optional separate REST API token
//   CLOVER_API_BASE              optional; https://apisandbox.dev.clover.com for sandbox testing
//   CLOVER_ORDER_TYPE_ID         optional; order type for web orders (default: one named "In-store Pickup")
//   CLOVER_CHECKOUT_MINIMAL      optional; "1" sends only item names, prices, quantities and tax to Hosted Checkout (diagnosing only)
//   CLOVER_PRINT_ORDERS          optional; "1" sends a print job to the kitchen printer for pay-at-pickup orders

import pricing from "../../data/pricing.json" with { type: "json" };
import { HttpError } from "./util.mjs";
import { BY_ID, priceOptions } from "./catalog.mjs";

const MAX_ITEMS = 30;
const PHONE = "(734) 444-2819";
// Sales tax on online payments, in Clover's units (percent x 100,000: 800000 = 8%).
const SALES_TAX = Math.round(pricing.salesTaxRate * 10_000_000);

const apiBase = () => (process.env.CLOVER_API_BASE || "https://api.clover.com").replace(/\/$/, "");

function config() {
  const mId = process.env.CLOVER_MERCHANT_ID;
  const ecomm = process.env.CLOVER_ECOMM_PRIVATE_TOKEN;
  const rest = process.env.CLOVER_REST_TOKEN || ecomm;
  if (!mId || !rest) throw new HttpError(`Online ordering isn't available right now. Please call us at ${PHONE}.`, 503);
  return { mId, rest, ecomm };
}

async function call(path, { method = "GET", body, token, headers } = {}) {
  let res, text;
  try {
    res = await fetch(apiBase() + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12_000),
    });
    text = await res.text();
  } catch (err) {
    console.error("Clover unreachable", method, path, err?.message);
    throw new HttpError(`We couldn't reach our ordering system. Please try again or call ${PHONE}.`, 502);
  }
  let data = text;
  try { data = JSON.parse(text); } catch { /* keep text */ }
  if (!res.ok) {
    console.error("Clover error", method, path, res.status, String(text).slice(0, 600));
    throw new HttpError(`We couldn't place that order with our system. Please call us at ${PHONE}.`, 502);
  }
  return data;
}

// ---- Live Clover data (prices, modifiers, tax rate), cached for a few minutes ----

let cache = { at: 0, data: null };

export function resetCache() { cache = { at: 0, data: null }; }

export const liveData = () => live();

async function live() {
  if (cache.data && Date.now() - cache.at < 5 * 60_000) return cache.data;
  const { mId, rest } = config();
  const base = `/v3/merchants/${mId}`;
  const get = (p) => call(base + p, { token: rest });
  const [items, groups, taxes, types] = await Promise.all([
    get("/items?limit=1000&expand=modifierGroups&filter=deleted=false"),
    get("/modifier_groups?limit=200&expand=modifiers"),
    get("/tax_rates?limit=50"),
    get("/order_types?limit=50"),
  ]);
  // Clover matches a checkout's tax to the account's own rates by id.
  const sameRate = (taxes.elements || []).find((t) => t.rate === SALES_TAX);
  const data = {
    onlineTax: { ...(sameRate ? { id: sameRate.id } : {}), name: sameRate?.name || "Sales tax", rate: SALES_TAX },
    items: new Map((items.elements || []).map((i) => [i.id, {
      id: i.id, name: i.name, price: i.price ?? 0, hidden: !!i.hidden, available: i.available !== false,
      groupIds: (i.modifierGroups?.elements || []).map((g) => g.id),
    }])),
    groups: new Map((groups.elements || []).map((g) => [g.id, (g.modifiers?.elements || []).map((m) => ({ id: m.id, name: m.name, price: m.price ?? 0 }))])),
    taxRate: (taxes.elements || []).find((t) => t.isDefault) || null,
    orderTypeId: process.env.CLOVER_ORDER_TYPE_ID || (types.elements || []).find((t) => /in-?store pickup/i.test(t.label))?.id || null,
  };
  cache = { at: Date.now(), data: data };
  return data;
}

// ---- Cart -> priced lines ----

const norm = (s) => String(s).toLowerCase().replace(/\s+/g, "");

function priceLine(prod, [size, catalogCents], qty, lv) {
  // Items with one size ("Regular", "32oz", "Shot") use the Clover item price; items with
  // 16oz/24oz choices use the matching size modifier.
  const single = prod.sizes.length === 1;
  const label = single ? prod.name : `${prod.name} (${size})`;
  const item = prod.clover && !prod.chargeMenuPrice ? lv.items.get(prod.clover) : null;
  if (item && !item.hidden && item.available) {
    if (single) {
      if (item.price > 0) return { kind: "item", label, qty, size, cents: item.price, itemId: item.id, mod: null };
    } else {
      const mods = item.groupIds.flatMap((g) => lv.groups.get(g) || []);
      const mod = mods.find((m) => norm(m.name) === norm(size));
      if (mod) return { kind: "item", label, qty, size, cents: item.price + mod.price, itemId: item.id, mod };
    }
  }
  // Sold at the website's price, or not matched in Clover (or hidden/sold out there): custom line.
  return { kind: "custom", label, qty, size, cents: catalogCents };
}

const LABEL_MAX = 120;

// Customized items go to the POS as a custom line: base price from Clover plus the extras. Choices
// too long for one line name (a loaded build-your-own bowl) continue on further lines, so the
// kitchen never gets a cut-off list. The extras' price moves to the second line.
function customLines(line, { names, cents }) {
  const chunks = [`${line.label} +`];
  const more = `More for ${names[0]} bowl:`;
  names.forEach((name, n) => {
    const sep = chunks.at(-1).endsWith("+") || chunks.at(-1).endsWith(":") ? " " : ", ";
    if ((chunks.at(-1) + sep + name).length <= LABEL_MAX) chunks[chunks.length - 1] += sep + name;
    else chunks.push(`${more} ${name}`);
  });
  const one = { kind: "custom", qty: line.qty, size: line.size };
  if (chunks.length === 1 || !cents) return [{ ...one, label: chunks.join(" ").slice(0, LABEL_MAX), cents: line.cents + cents }];
  return chunks.map((label, n) => ({ ...one, label, cents: n === 0 ? line.cents : n === 1 ? cents : 0 }));
}

// Turns what the browser sent into priced lines. Prices come from Clover or the catalog, never the browser.
export async function resolveCart(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw new HttpError("Your cart is empty.");
  const lv = await live();
  const lines = [];
  let count = 0;
  for (const it of rawItems.slice(0, 50)) {
    const prod = BY_ID.get(String(it?.id));
    const sizeDef = prod?.sizes.find((s) => s[0] === it?.size);
    const qty = Math.floor(Number(it?.qty));
    if (!prod || !sizeDef || !(qty >= 1 && qty <= 20)) {
      throw new HttpError("Something in your cart is no longer on the menu. Please refresh the page.");
    }
    if (prod.planOnly) throw new HttpError(`${prod.name} comes with a weekly or monthly meal plan only (1 week's notice). Please remove it from your cart.`);
    count += qty;
    const line = priceLine(prod, sizeDef, qty, lv);
    let extras = null;
    try { extras = priceOptions(prod, it?.opts); } catch { throw new HttpError("One of your drink or meal choices is no longer available. Please refresh the page."); }
    lines.push(...(extras ? customLines(line, extras) : [line]));
  }
  if (count > MAX_ITEMS) throw new HttpError(`For orders over ${MAX_ITEMS} items, please call us at ${PHONE}.`);
  return { lines, live: lv };
}

export const subtotalCents = (lines) => lines.reduce((a, l) => a + l.cents * l.qty, 0);

// ---- Pay at pickup: order goes straight onto the POS ----

function orderCartLines(lines, lv) {
  const out = [];
  for (const l of lines) {
    for (let n = 0; n < l.qty; n++) {
      if (l.kind === "item") {
        out.push({
          item: { id: l.itemId },
          ...(l.mod ? { modifications: [{ name: l.mod.name, amount: l.mod.price, modifier: { id: l.mod.id } }] } : {}),
        });
      } else {
        out.push({ name: l.label, price: l.cents, ...(lv.taxRate ? { taxRates: [{ id: lv.taxRate.id }] } : {}) });
      }
    }
  }
  return out;
}

// Clover's own total, including tax. Creates nothing.
export async function priceOrder(lines, lv) {
  const { mId, rest } = config();
  const r = await call(`/v3/merchants/${mId}/atomic_order/checkouts`, {
    method: "POST", token: rest, body: { orderCart: { lineItems: orderCartLines(lines, lv) } },
  });
  return { subtotal: r.subtotal, tax: r.totalTaxAmount, total: r.total };
}

export async function createPosOrder({ lines, lv, title, note }) {
  const { mId, rest } = config();
  const order = await call(`/v3/merchants/${mId}/atomic_order/orders`, {
    method: "POST", token: rest,
    body: { orderCart: { lineItems: orderCartLines(lines, lv), title, note, ...(lv.orderTypeId ? { orderType: { id: lv.orderTypeId } } : {}) } },
  });
  if (!order?.id) throw new HttpError(`We couldn't place that order. Please call us at ${PHONE}.`, 502);
  if (process.env.CLOVER_PRINT_ORDERS === "1") {
    // Best effort: the order is already on the POS even if the print job fails.
    call(`/v3/merchants/${mId}/print_event`, { method: "POST", token: rest, body: { orderRef: { id: order.id } } }).catch(() => {});
  }
  return order;
}

// ---- Pay online: Clover Hosted Checkout ----

export async function createHostedCheckout({ lines, lv, customer, note, successUrl, failureUrl }) {
  const { mId, ecomm } = config();
  if (!ecomm) throw new HttpError(`Online payment isn't available right now. Please call us at ${PHONE}.`, 503);
  // Hosted Checkout adds no tax of its own: every line has to carry it.
  const items = lines.map((l) => ({ name: l.label, price: l.cents, unitQty: l.qty, taxRates: [lv.onlineTax] }));
  // CLOVER_CHECKOUT_MINIMAL=1: leave out the customer, note and redirect links, to see whether any of those
  // extras is what Clover's payment page rejects ("Something went wrong"). Diagnosing only.
  const body = process.env.CLOVER_CHECKOUT_MINIMAL === "1"
    ? { shoppingCart: { lineItems: items } }
    : {
        customer,
        shoppingCart: { lineItems: items.map((item, i) => { const n = (i === 0 && note) || lines[i].note; return n ? { ...item, note: n } : item; }) },
        redirectUrls: { success: successUrl, failure: failureUrl },
      };
  const r = await call("/invoicingcheckoutservice/v1/checkouts", {
    method: "POST", token: ecomm, headers: { "X-Clover-Merchant-Id": mId }, body,
  });
  if (!r?.href) throw new HttpError(`We couldn't start online payment. Please call us at ${PHONE}.`, 502);
  return r;
}

// ---- Staff order screen: recent orders that came from the website ----

const WEB = /^WEB ORDER \|/;

export async function listWebOrders(hours = 14) {
  const { mId, rest } = config();
  const since = Date.now() - hours * 3_600_000;
  // Read every page: register sales share this list, so a meal plan from days ago is far down it.
  const elements = [];
  for (let offset = 0; offset < 10_000; offset += 1000) {
    const qs = new URLSearchParams({
      limit: "1000", offset: String(offset), orderBy: "createdTime DESC", filter: `createdTime>=${since}`,
      expand: "lineItems.modifications,payments",
    });
    const r = await call(`/v3/merchants/${mId}/orders?${qs}`, { token: rest });
    elements.push(...(r.elements || []));
    if ((r.elements?.length || 0) < 1000) break;
  }
  const out = [];
  for (const o of elements) {
    const lines = o.lineItems?.elements || [];
    // Pay-at-pickup orders carry the note on the order; Hosted Checkout orders on the first line.
    const note = [o.note, ...lines.map((l) => l.note)].find((n) => n && WEB.test(n));
    if (!note) continue;
    const [, pickup = "", name = "", phone = "", ...fields] = note.split(" | ");
    // Fields after the phone number: "Email x", "Text yes", "Ref X", then the customer's own notes.
    const email = (fields.find((f) => /^Email /.test(f)) || "").slice(6);
    const sms = fields.includes("Text yes");
    const extra = fields.filter((f) => !/^Email /.test(f) && f !== "Text yes");
    // A meal plan's changes that didn't fit in that note are on a line of their own.
    const changes = lines.map((l) => l.note || "").filter((n) => n.startsWith("CHANGES | ")).map((n) => n.slice(10));
    const grouped = new Map();
    for (const l of lines) {
      const mods = (l.modifications?.elements || []).map((m) => m.name).filter(Boolean);
      const label = mods.length ? `${l.name} (${mods.join(", ")})` : l.name;
      grouped.set(label, (grouped.get(label) || 0) + 1);
    }
    out.push({
      id: o.id, ref: String(o.id).slice(-4), createdTime: o.createdTime,
      pickup: pickup.replace(/^Pickup /, ""), name, phone, email, sms, plan: /^Pickup Meal plan/.test(pickup), notes: [...extra, ...changes].join(" | "),
      items: [...grouped].map(([name, qty]) => ({ name, qty })),
      total: (o.total ?? 0) / 100,
      paid: o.paymentState === "PAID" || (o.payments?.elements || []).length > 0,
    });
  }
  return out;
}
