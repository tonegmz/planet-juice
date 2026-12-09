// Planet Rewards: points by phone number, earned when staff finish a paid web order, redeemed at the counter.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.PJ_MEMORY_STORE = "1";
process.env.CLOVER_MERCHANT_ID = "TESTMID";
process.env.CLOVER_REST_TOKEN = "test-token";
process.env.STAFF_PASSWORD = "correct horse battery";
const PW = process.env.STAFF_PASSWORD;

const now = Date.now();
const orders = { elements: [
  { id: "WEBPAIDAAAA01", createdTime: now - 60_000, total: 2150, paymentState: "PAID", payments: { elements: [{ id: "p" }] },
    lineItems: { elements: [{ name: "Strawnana", note: "WEB ORDER | Pickup ASAP | Sam | (313) 555-0199" }] } },
  { id: "WEBOWEDAAAA02", createdTime: now - 60_000, total: 900, paymentState: "OPEN", payments: { elements: [] },
    lineItems: { elements: [{ name: "Strawnana", note: "WEB ORDER | Pickup ASAP | Ann | 734-555-0123" }] } },
] };
globalThis.fetch = async (url) => new URL(url).pathname.endsWith("/orders") ? new Response(JSON.stringify(orders), { status: 200 }) : new Response("{}", { status: 404 });

const { default: staffOrders } = await import("../netlify/functions/staff-orders.mjs");
const { default: staffLoyalty } = await import("../netlify/functions/staff-loyalty.mjs");
const { default: loyalty } = await import("../netlify/functions/loyalty.mjs");

let n = 0;
const call = (fn, path, body, auth) => fn(new Request("https://example.test" + path, { method: "POST", headers: { "content-type": "application/json", ...(auth ? { authorization: "Bearer " + auth } : {}) }, body: JSON.stringify(body) }), { ip: "9.9.9." + n++ });
const setStatus = (id, status) => call(staffOrders, "/api/staff/orders", { id, status }, PW);
const points = async (phone) => (await (await call(loyalty, "/api/loyalty", { phone })).json()).points;

test("a new phone number starts at zero, and bad numbers are refused", async () => {
  assert.equal(await points("313-555-0199"), 0);
  assert.equal((await call(loyalty, "/api/loyalty", { phone: "123" })).status, 400);
});

test("finishing a paid order earns a point per dollar, only once, and undoing takes it back", async () => {
  const done = await (await setStatus("WEBPAIDAAAA01", "done")).json();
  assert.equal(done.earned, 21);
  assert.equal(await points("3135550199"), 21, "same number written another way");
  await setStatus("WEBPAIDAAAA01", "ack"); // undo
  assert.equal(await points("313-555-0199"), 0);
  await setStatus("WEBPAIDAAAA01", "done"); await setStatus("WEBPAIDAAAA01", "done");
  assert.equal(await points("313-555-0199"), 21, "no double credit");
});

test("an unpaid order earns nothing", async () => {
  await setStatus("WEBOWEDAAAA02", "done");
  assert.equal(await points("734-555-0123"), 0);
});

test("staff can look up and redeem, but only with enough points and the password", async () => {
  assert.equal((await call(staffLoyalty, "/api/staff/loyalty", { phone: "313-555-0199" })).status, 401);
  const r = await call(staffLoyalty, "/api/staff/loyalty", { phone: "313-555-0199", action: "redeem" }, PW);
  assert.equal(r.status, 400, "21 points is not enough for a reward");
  // earn more under another order id by finishing a second paid order for the same number
  orders.elements.push({ id: "WEBPAIDAAAA03", createdTime: now, total: 8000, paymentState: "PAID", payments: { elements: [{ id: "z" }] },
    lineItems: { elements: [{ name: "Bowl", note: "WEB ORDER | Pickup ASAP | Sam | 313-555-0199" }] } });
  await setStatus("WEBPAIDAAAA03", "done");
  const look = await (await call(staffLoyalty, "/api/staff/loyalty", { phone: "313-555-0199" }, PW)).json();
  assert.equal(look.points, 101); assert.equal(look.rewardsAvailable, 1);
  const ok = await (await call(staffLoyalty, "/api/staff/loyalty", { phone: "313-555-0199", action: "redeem" }, PW)).json();
  assert.equal(ok.points, 1); assert.equal(ok.rewardValue, 5);
});
