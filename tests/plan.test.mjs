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
  plan: "Lean", billing: "wk", name: "Test Person", phone: "734-555-0100", referral: "marwan", notes: "no onions",
  choices: [{ group: "Power bowls", name: "Chicken Bowl", qty: 5 }, { group: "Açaí bowls", name: "Planet Açaí", qty: 3 }],
};
let n = 0;
const post = (b) => planOrder(new Request("https://example.test/api/plan-order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }), { ip: "2.2.2." + n++ });

test("charges the server's price and records the referral code", async () => {
  const res = await post({ ...body, price: 1 });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).url, "https://www.clover.com/pay-checkout/fake");
  const [line] = checkout.shoppingCart.lineItems;
  assert.equal(line.price, 9600);
  assert.equal(line.name, "Planet Lean meal plan (1 week)");
  assert.match(line.note, /^WEB ORDER \| Pickup Meal plan \(pickup\) \| Test Person \| 734-555-0100 \| Plan P[0-9A-F]{6} \| Ref MARWAN \|/);
  assert.ok(line.note.length <= 255);
  assert.equal(checkout.redirectUrls.success, "https://example.test/order-status.html?s=paid&t=plan");
});

test("rejects the wrong number of choices and items that aren't on the menu", async () => {
  for (const bad of [{ plan: "Build" }, { choices: [{ group: "Power bowls", name: "Free Lobster", qty: 8 }] }, { plan: "constructor" }]) {
    const res = await post({ ...body, ...bad });
    assert.equal(res.status, 400);
  }
  assert.equal(checkout, null);
});

test("an unknown referral code is left off", async () => {
  await post({ ...body, referral: "SOMEONE" });
  assert.doesNotMatch(checkout.shoppingCart.lineItems[0].note, /Ref /);
});

test("the counter screen shows the full choices for a paid plan", async () => {
  await post(body);
  const [line] = checkout.shoppingCart.lineItems;
  posOrders = [{ id: "ORDER1234567", createdTime: Date.now(), total: 10176, paymentState: "PAID", lineItems: { elements: [{ name: line.name, note: line.note }] } }];
  const res = await staff(new Request("https://example.test/api/staff/orders", { headers: { authorization: "Bearer staff-test-password" } }), { ip: "3.3.3.3" });
  const [order] = (await res.json()).orders;
  assert.deepEqual(order.items.map((i) => `${i.qty} ${i.name}`), ["1 Planet Lean meal plan (1 week)", "5 Chicken Bowl (Power bowls)", "3 Planet Açaí (Açaí bowls)"]);
  assert.match(order.notes, /Ref MARWAN \| no onions/);
});
