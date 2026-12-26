// Meal-plan checkout against a fake Clover. Nothing here touches the real account.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.PJ_MEMORY_STORE = "1";
process.env.CLOVER_MERCHANT_ID = "TESTMID";
process.env.CLOVER_ECOMM_PRIVATE_TOKEN = "test-token";
process.env.SITE_URL = "https://example.test";
process.env.STAFF_PASSWORD = "staff-test-password";

const { default: planOrder } = await import("../netlify/functions/plan-order.mjs");
const { default: staff } = await import("../netlify/functions/staff-orders.mjs");
const { resetCache } = await import("../netlify/lib/clover.mjs");
const { earliestPlanDay } = await import("../netlify/lib/plans.mjs");
const { shopNow } = await import("../netlify/lib/util.mjs");

let checkout = null;
let posOrders = [];
globalThis.fetch = async (url, opts = {}) => {
  const path = new URL(url).pathname;
  const ok = (data) => new Response(JSON.stringify(data), { status: 200 });
  if (path.endsWith("/tax_rates")) return ok({ elements: [{ id: "TAX", name: "sales", rate: 600000, isDefault: true }] });
  if (path.endsWith("/items") || path.endsWith("/modifier_groups") || path.endsWith("/order_types")) return ok({ elements: [] });
  if (path.endsWith("/checkouts")) { checkout = JSON.parse(opts.body); return ok({ href: "https://www.clover.com/pay-checkout/fake" }); }
  if (path.endsWith("/orders")) return ok({ elements: posOrders });
  return new Response("{}", { status: 404 });
};
beforeEach(() => { checkout = null; posOrders = []; resetCache(); });

const body = {
  plan: "Lean", billing: "wk", name: "Test Person", phone: "734-555-0100", referral: "marwan", notes: "no onions", size: "24oz",
  start: earliestPlanDay(),
  choices: [{ group: "Power bowls", name: "Grilled Chicken & Rice", qty: 5 }, { group: "Açaí bowls", name: "Planet Açaí", qty: 3 }],
};
let n = 0;
const post = (b) => planOrder(new Request("https://example.test/api/plan-order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }), { ip: "2.2.2." + n++ });

test("charges the server's price and records the referral code", async () => {
  const res = await post({ ...body, price: 1 });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).url, "https://www.clover.com/pay-checkout/fake");
  const lines = checkout.shoppingCart.lineItems;
  assert.equal(lines.length, 8); // one per bowl, so the POS lists each
  assert.equal(lines.reduce((a, l) => a + l.price * l.unitQty, 0), 9592); // 8 bowls x $11.99
  assert.equal(lines[0].name, "Grilled Chicken & Rice (Lean plan, 1 week)");
  assert.match(lines[0].note, /^WEB ORDER \| Pickup Meal plan from \w{3}, \w{3} \d+ \| Test Person \| 734-555-0100 \| Ref MARWAN \| Lean 1 week, weekly picks \| no onions$/);
  assert.equal(checkout.redirectUrls.success, "https://example.test/order-status.html?s=paid&t=plan");
});

test("charges 8% sales tax even when Clover's default rate differs or an old switch is set", async () => {
  process.env.CLOVER_CHECKOUT_TAX = "none";
  try {
    await post(body); // the fake account only has a 6% rate
    for (const l of checkout.shoppingCart.lineItems) assert.deepEqual(l.taxRates, [{ name: "Sales tax", rate: 800000 }]);
  } finally { delete process.env.CLOVER_CHECKOUT_TAX; }
});

test("four-week prices add up to the cent and smoothies carry their size", async () => {
  await post({ ...body, billing: "mo", choices: [{ group: "Protein smoothies", name: "Southgate", qty: 8 }] });
  const lines = checkout.shoppingCart.lineItems;
  assert.equal(lines.reduce((a, l) => a + l.price, 0), 33868);
  assert.equal(lines[0].name, "Southgate protein smoothie 24oz (Lean plan, 4 weeks)");
});

test("meal plans need one week's notice", async () => {
  const day = (offset) => new Date(Date.parse(earliestPlanDay()) + offset * 86_400_000).toISOString().slice(0, 10);
  assert.equal((await post({ ...body, start: day(-1) })).status, 400, "the day before the earliest is refused");
  const today = Date.parse(shopNow().dateKey), iso = (t) => new Date(t).toISOString().slice(0, 10);
  assert.equal((await post({ ...body, start: iso(today) })).status, 400, "today is refused");
  assert.equal((await post({ ...body, start: iso(today + 86_400_000) })).status, 400, "tomorrow is refused");
  assert.equal((await post({ ...body, start: iso(today + 6 * 86_400_000) })).status, 400, "six days out is refused");
  assert.ok(Date.parse(earliestPlanDay()) - today >= 7 * 86_400_000, "a full week ahead");
  assert.equal((await post({ ...body, start: day(0) })).status, 200);
  assert.equal((await post({ ...body, billing: "mo", start: day(-1) })).status, 400, "monthly plans too");
});

test("plan-only bowls can be chosen in a plan", async () => {
  const res = await post({ ...body, choices: ["Falafel & Rice", "Beef Kafta & Rice", "Grilled Shrimp & Rice"].map((name, i) => ({ group: "Power bowls", name, qty: i ? 3 : 2 })) });
  assert.equal(res.status, 200);
});

test("long ingredient changes reach the counter screen whole", async () => {
  const notes = "No onions or tomato on the chicken bowls, sauce on the side, kiwi and blueberries on every parfait, no nuts";
  await post({ ...body, email: "christopher.johnson@example.com", sms: true, notes });
  const lines = checkout.shoppingCart.lineItems;
  assert.ok(lines.every((l) => !l.note || l.note.length <= 255));
  posOrders = [{ id: "ORDER7654321", createdTime: Date.now(), total: 10176, paymentState: "PAID", lineItems: { elements: lines.map((l) => ({ name: l.name, note: l.note })) } }];
  const res = await staff(new Request("https://example.test/api/staff/orders", { headers: { authorization: "Bearer staff-test-password" } }), { ip: "3.3.3.4" });
  const [order] = (await res.json()).orders;
  assert.ok(order.notes.includes(notes), order.notes);
  assert.equal(order.hasEmail, true);
  assert.match(order.phone, /555-0100/);
});

test("rejects wrong counts, items off the menu and bad pickup days", async () => {
  for (const bad of [{ plan: "Build" }, { choices: [{ group: "Power bowls", name: "Free Lobster", qty: 8 }] }, { plan: "constructor" }, { start: "2020-01-01" }]) {
    const res = await post({ ...body, ...bad });
    assert.equal(res.status, 400);
  }
  assert.equal(checkout, null);
});

test("an unknown referral code is left off", async () => {
  await post({ ...body, referral: "SOMEONE" });
  assert.doesNotMatch(checkout.shoppingCart.lineItems[0].note, /Ref /);
});

test("the counter screen lists every choice from the Clover order", async () => {
  await post(body);
  const lines = checkout.shoppingCart.lineItems;
  posOrders = [{ id: "ORDER1234567", createdTime: Date.now(), total: 10176, paymentState: "PAID", lineItems: { elements: lines.map((l) => ({ name: l.name, note: l.note })) } }];
  const res = await staff(new Request("https://example.test/api/staff/orders", { headers: { authorization: "Bearer staff-test-password" } }), { ip: "3.3.3.3" });
  const [order] = (await res.json()).orders;
  assert.deepEqual(order.items.map((i) => `${i.qty} ${i.name}`), ["5 Grilled Chicken & Rice (Lean plan, 1 week)", "3 Planet Açaí (Lean plan, 1 week)"]);
  assert.match(order.notes, /Ref MARWAN \| Lean 1 week, weekly picks \| no onions/);
});

test("meal prep meals can be chosen, and email and text opt-in ride on the order note", async () => {
  await post({ ...body, email: "a@b.co", sms: true, choices: [{ group: "Meal prep", name: "Egg & Potato Bowl", qty: 4 }, { group: "Meal prep", name: "Parfait Bowl", qty: 4 }] });
  const lines = checkout.shoppingCart.lineItems;
  assert.equal(lines.length, 8);
  assert.match(lines[0].note, /\| Ref MARWAN \| Email a@b\.co \| Text yes \| Lean 1 week/);
  assert.equal(lines.reduce((a, l) => a + l.price, 0), 9592);
  assert.equal((await post({ ...body, choices: [{ group: "Meal prep", name: "Nope", qty: 8 }] })).status, 400);
});
