// Runs the order function against a fake Clover. Nothing here touches the real account.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.PJ_MEMORY_STORE = "1";
process.env.CLOVER_MERCHANT_ID = "TESTMID";
process.env.CLOVER_ECOMM_PRIVATE_TOKEN = "test-token";
process.env.SITE_URL = "https://example.test";
process.env.ALLOW_PAY_AT_PICKUP = "1"; // the pay-at-pickup tests below; the default-off test clears it

const { default: order } = await import("../netlify/functions/order.mjs");
const { resetCache } = await import("../netlify/lib/clover.mjs");

const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  const path = new URL(url).pathname;
  const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push({ method: opts.method || "GET", path, body, auth: opts.headers?.Authorization });
  const ok = (data) => new Response(JSON.stringify(data), { status: 200 });
  if (path.endsWith("/items")) return ok({ elements: [
    { id: "D3X4B7PEKPR86", name: "Strawberry Banana", price: 0, modifierGroups: { elements: [{ id: "G1" }] } },
    { id: "P57CXW501DK8G", name: "Chicken Bowl", price: 999 },
  ] });
  if (path.endsWith("/modifier_groups")) return ok({ elements: [{ id: "G1", modifiers: { elements: [{ id: "M16", name: "16 Oz", price: 799 }, { id: "M24", name: "24 Oz", price: 899 }] } }] });
  if (path.endsWith("/tax_rates")) return ok({ elements: [{ id: "TAX", name: "sales", rate: 800000, isDefault: true }] });
  if (path.endsWith("/order_types")) return ok({ elements: [{ id: "PICKUP", label: "In-store Pickup" }] });
  if (path.endsWith("/atomic_order/checkouts")) return ok({ subtotal: 2697, totalTaxAmount: 216, total: 2913 });
  if (path.endsWith("/atomic_order/orders")) return ok({ id: "ABCDEFG1234" });
  if (path.endsWith("/checkouts")) return ok({ href: "https://www.clover.com/pay-checkout/fake", checkoutSessionId: "s1" });
  return new Response("{}", { status: 404 });
};

// Open hours so the pickup check passes: ASAP is always accepted when the shop is open.
const RealDate = Date;
function at(h, m = 0) {
  // 2026-12-02 is a Wednesday; shop hours 9-22 in America/Detroit (UTC-5 in December).
  const fixed = new RealDate(Date.UTC(2026, 11, 2, h + 5, m)).getTime();
  globalThis.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(fixed); } static now() { return fixed; } };
}
beforeEach(() => { calls.length = 0; resetCache(); at(12); });

const post = (body, ip = "1.1.1." + Math.floor(Math.random() * 250)) =>
  order(new Request("https://example.test/api/order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { ip });
const base = { name: "Jane Doe", phone: "734-555-0100", pickup: "ASAP", items: [{ id: "strawnana", size: "24oz", qty: 2 }, { id: "bowl-chicken", size: "Regular", qty: 1 }, { id: "planet-paradise", size: "16oz", qty: 1 }] };

test("pay at pickup creates the POS order with Clover prices and modifiers", async () => {
  const res = await post({ ...base, mode: "store", notes: "no ice" });
  const data = await res.json();
  assert.equal(res.status, 200); assert.equal(data.ref, "1234"); assert.equal(data.total, 29.13);
  const create = calls.find((c) => c.path.endsWith("/atomic_order/orders"));
  const lines = create.body.orderCart.lineItems;
  assert.equal(lines.length, 4); // 2 smoothies + bowl + custom, one per unit
  assert.deepEqual(lines[0], { item: { id: "D3X4B7PEKPR86" }, modifications: [{ name: "24 Oz", amount: 899, modifier: { id: "M24" } }] });
  assert.deepEqual(lines[3], { name: "Planet Paradise (16oz)", price: 799, taxRates: [{ id: "TAX" }] });
  assert.equal(create.body.orderCart.orderType.id, "PICKUP");
  assert.match(create.body.orderCart.note, /Pickup ASAP \| Jane Doe \| 734-555-0100 \| no ice/);
});

test("pay online returns the Clover Hosted Checkout link", async () => {
  const res = await post({ ...base, mode: "online", email: "jane@example.com" });
  const data = await res.json();
  assert.equal(data.url, "https://www.clover.com/pay-checkout/fake");
  assert.equal(data.subtotal, 37.96); // chicken bowl at the online price, not Clover's 9.99
  const c = calls.find((x) => x.path === "/invoicingcheckoutservice/v1/checkouts");
  assert.equal(c.body.shoppingCart.lineItems[0].price, 899); assert.equal(c.body.shoppingCart.lineItems[0].unitQty, 2);
  assert.equal(c.body.redirectUrls.success, "https://example.test/order-status.html?s=paid");
  assert.equal(c.body.customer.lastName, "Doe");
  for (const l of c.body.shoppingCart.lineItems) assert.deepEqual(l.taxRates, [{ id: "TAX", name: "sales", rate: 800000 }]);
  assert.ok(!calls.some((x) => x.path.endsWith("/atomic_order/orders")), "online mode must not create a POS order");
});

test("rejects bad input and never trusts browser prices", async () => {
  assert.equal((await post({ ...base, mode: "store", name: "" })).status, 400);
  assert.equal((await post({ ...base, mode: "store", phone: "abc" })).status, 400);
  assert.equal((await post({ ...base, mode: "nope" })).status, 400);
  assert.equal((await post({ ...base, mode: "store", items: [] })).status, 400);
  assert.equal((await post({ ...base, mode: "store", items: [{ id: "strawnana", size: "99oz", qty: 1 }] })).status, 400);
  assert.equal((await post({ ...base, mode: "store", items: [{ id: "strawnana", size: "16oz", qty: 31 }] })).status, 400);
  const res = await post({ ...base, mode: "store", items: [{ id: "strawnana", size: "16oz", qty: 1, price: 0.01 }] });
  assert.equal(res.status, 200);
  assert.equal(calls.find((c) => c.path.endsWith("/atomic_order/orders")).body.orderCart.lineItems[0].modifications[0].amount, 799);
});

test("refuses orders when the shop is closed and ignores bots", async () => {
  at(23);
  const res = await post({ ...base, mode: "store" });
  assert.equal(res.status, 400); assert.match((await res.json()).error, /closed/i);
  at(12);
  const bot = await post({ ...base, mode: "store", pj_hp: "Spam Inc" });
  assert.equal(bot.status, 400);
  assert.equal(calls.length, 0);
});

test("rate limits repeated pay-at-pickup orders from one IP", async () => {
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await post({ ...base, mode: "store" }, "9.9.9.9")).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 429, 429]);
});

test("a Clover failure does not leak details and does not report success", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => (String(url).endsWith("/atomic_order/orders") ? new Response("boom secret", { status: 500 }) : real(url, o));
  const res = await post({ ...base, mode: "store" });
  globalThis.fetch = real;
  const data = await res.json();
  assert.equal(res.status, 502); assert.ok(!JSON.stringify(data).includes("secret")); assert.match(data.error, /734/);
});

test("pay at pickup is refused by default; only online payment is accepted", async () => {
  delete process.env.ALLOW_PAY_AT_PICKUP;
  try {
    const res = await post({ ...base, mode: "store" });
    assert.equal(res.status, 400); assert.match((await res.json()).error, /pay online/i);
    assert.ok(!calls.some((c) => c.path.endsWith("/atomic_order/orders")), "no POS order may be created");
    const online = await post({ ...base, mode: "online" });
    assert.equal(online.status, 200);
  } finally { process.env.ALLOW_PAY_AT_PICKUP = "1"; }
});

test("customizations are priced by the server and sent as one custom line", async () => {
  const res = await post({ ...base, mode: "store", items: [
    { id: "pro-southgate", size: "24oz", qty: 1, opts: ["milk-protein:coconut", "boost:caffeine", "preworkout:level-1"] },
    { id: "meal-parfait", size: "Regular", qty: 1 },
  ] });
  assert.equal(res.status, 200);
  const lines = calls.find((c) => c.path.endsWith("/atomic_order/orders")).body.orderCart.lineItems;
  assert.equal(lines[0].name, "Southgate (24oz) + Coconut milk, Caffeine, Level 1 · Focus");
  assert.equal(lines[0].price, 999 + 50 + 199 + 349);
  assert.equal(lines[1].name, "Parfait Bowl");
  assert.equal(lines[1].price, 699);
});

test("options that don't belong to the item are refused", async () => {
  for (const opts of [["milk:oat"], ["milk-protein:almond", "milk-protein:oat"], ["boost:nope"], ["boost:caffeine", "boost:caffeine"]]) {
    const res = await post({ ...base, mode: "store", items: [{ id: "pro-southgate", size: "16oz", qty: 1, opts }] });
    assert.equal(res.status, 400, JSON.stringify(opts));
  }
  const res = await post({ ...base, mode: "store", items: [{ id: "meal-parfait", size: "Regular", qty: 1, opts: ["parfait-fruit:kiwi"] }] });
  assert.equal(res.status, 400);
});

test("ingredients can be taken out for free and extras are priced by the server", async () => {
  const res = await post({ ...base, mode: "store", items: [
    { id: "strawnana", size: "16oz", qty: 1, opts: ["remove:banana", "smoothie-add:mango", "smoothie-add:spinach"] },
    { id: "bowl-very-berry", size: "Regular", qty: 1, opts: ["remove:honey", "bowl-add:nutella"] },
  ] });
  assert.equal(res.status, 200);
  const lines = calls.find((c) => c.path.endsWith("/atomic_order/orders")).body.orderCart.lineItems;
  assert.equal(lines[0].name, "Strawnana (16oz) + No Banana, Mango, Spinach");
  assert.equal(lines[0].price, 799 + 99 + 99);
  assert.equal(lines[1].name, "Very Berry + No Honey, Nutella");
  assert.equal(lines[1].price, 999 + 75);
});

test("taking out every ingredient, or something the item doesn't have, is refused", async () => {
  for (const [id, opts] of [["strawnana", ["remove:strawberry", "remove:banana"]], ["strawnana", ["remove:mango"]], ["mango-mania", ["remove:mango"]], ["kids-chocoberry", ["remove:chocolate"]]]) {
    const res = await post({ ...base, mode: "store", items: [{ id, size: id.startsWith("kids") || id.startsWith("bowl") || id==="mango-mania" ? (id==="mango-mania"?"16oz":"Regular") : "16oz", qty: 1, opts }] });
    assert.equal(res.status, 400, id + JSON.stringify(opts));
  }
});

test("power bowls charge the website's online price, not Clover's in-store price", async () => {
  const res = await post({ ...base, mode: "online", items: [
    { id: "bowl-chicken", size: "Regular", qty: 1 },
    { id: "bowl-steak", size: "Regular", qty: 1 },
    { id: "meal-chicken-caesar", size: "Regular", qty: 1 },
    { id: "meal-parfait", size: "Regular", qty: 1 },
  ] });
  assert.equal(res.status, 200);
  const lines = calls.find((c) => c.path === "/invoicingcheckoutservice/v1/checkouts").body.shoppingCart.lineItems;
  assert.deepEqual(lines.map((l) => l.price), [1199, 1199, 1199, 699]);
});

test("only the chicken, steak and parfait bowls can be picked up without a meal plan", async () => {
  for (const id of ["bowl-chicken", "bowl-steak", "meal-parfait"]) {
    assert.equal((await post({ ...base, mode: "online", items: [{ id, size: "Regular", qty: 1 }] })).status, 200, id);
  }
  calls.length = 0;
  for (const id of ["bowl-falafel", "bowl-kafta", "bowl-shrimp", "meal-egg-potato"]) {
    const res = await post({ ...base, mode: "online", items: [{ id, size: "Regular", qty: 1 }] });
    assert.equal(res.status, 400, id);
    assert.match((await res.json()).error, /meal plan only/, id);
  }
  assert.ok(!calls.some((c) => c.path.endsWith("/checkouts")), "no payment page for a plan-only bowl");
});

test("ready-for-pickup bowls can't have their ingredients changed", async () => {
  for (const [id, opt] of [["bowl-chicken", "remove:vegetables"], ["bowl-steak", "power-add:extra-protein"], ["meal-parfait", "parfait-fruit:kiwi"], ["meal-parfait", "remove:granola"]]) {
    const res = await post({ ...base, mode: "online", items: [{ id, size: "Regular", qty: 1, opts: [opt] }] });
    assert.equal(res.status, 400, id + " " + opt);
  }
});

const checkoutLines = () => calls.find((c) => c.path === "/invoicingcheckoutservice/v1/checkouts").body.shoppingCart.lineItems;
const byoLine = (opts) => ({ mode: "online", name: "Jane Doe", phone: "734-555-0100", pickup: "ASAP", items: [{ id: "byo-acai", size: "Regular", qty: 1, opts }] });
const allToppings = ["blueberries", "bananas", "strawberries", "kiwi", "peanut-butter", "granola", "chia-seeds", "greek-yogurt", "nutella", "honey", "coco-flakes"].map((t) => `byo-topping:${t}`);

test("build-your-own bowl: four toppings are free, extras are charged", async () => {
  const res = await post(byoLine(["byo-base:ube", ...allToppings.slice(0, 6)]));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).subtotal, 11.49); // 9.99 + 2 x 0.75
  assert.deepEqual(checkoutLines().map((l) => l.name), ["Build Your Own Açaí Bowl + Ube base, Blueberries, Bananas, Strawberries, Kiwi, Peanut butter, Granola"]);
});

test("build-your-own bowl: a long topping list is continued, never cut off", async () => {
  const res = await post(byoLine(["byo-base:blue-spirulina", ...allToppings]));
  assert.equal((await res.json()).subtotal, 15.24); // 9.99 + 7 x 0.75
  const lines = checkoutLines();
  assert.ok(lines.length > 1 && lines.every((l) => l.name.length <= 120));
  const text = lines.map((l) => l.name).join(" ");
  for (const t of ["Blueberries", "Greek yogurt", "Nutella", "Honey", "Coco flakes"]) assert.ok(text.includes(t), t);
  assert.equal(lines.reduce((a, l) => a + l.price * l.unitQty, 0), 1524);
});

test("build-your-own bowl rejects two bases or an unknown topping", async () => {
  assert.equal((await post(byoLine(["byo-base:ube", "byo-base:mango"]))).status, 400);
  assert.equal((await post(byoLine(["byo-topping:gold-leaf"]))).status, 400);
});

test("CLOVER_CHECKOUT_MINIMAL sends only item names, prices, quantities and tax", async () => {
  process.env.CLOVER_CHECKOUT_MINIMAL = "1";
  try {
    await post({ ...base, mode: "online", email: "jane@example.com" });
    const c = calls.find((x) => x.path === "/invoicingcheckoutservice/v1/checkouts");
    assert.deepEqual(Object.keys(c.body), ["shoppingCart"]);
    assert.deepEqual(Object.keys(c.body.shoppingCart.lineItems[0]).sort(), ["name", "price", "taxRates", "unitQty"]);
  } finally { delete process.env.CLOVER_CHECKOUT_MINIMAL; }
});
