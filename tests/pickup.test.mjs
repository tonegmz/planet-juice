// Meal-plan pickup flow: made-to-order confirmation, "ready" email and text, reminder, and the call prompt.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.PJ_MEMORY_STORE = "1";
process.env.CLOVER_MERCHANT_ID = "TESTMID";
process.env.CLOVER_ECOMM_PRIVATE_TOKEN = "test-token";
process.env.STAFF_PASSWORD = "pw-pickup";
process.env.RESEND_API_KEY = "re_test"; process.env.EMAIL_FROM = "Planet Juice <hi@example.test>";
process.env.TWILIO_ACCOUNT_SID = "ACtest"; process.env.TWILIO_AUTH_TOKEN = "tok"; process.env.TWILIO_FROM = "+17345550000";
process.env.NTFY_TOPIC = "t";

const { default: staff } = await import("../netlify/functions/staff-orders.mjs");
const { run } = await import("../netlify/functions/pickup-reminders.mjs");
const { getOrderStatuses } = await import("../netlify/lib/store.mjs");

const now = Date.now();
const ORDERS = { elements: [
  { id: "PLAN1AAAAAAA1", createdTime: now - 3 * 86_400_000, total: 5000, paymentState: "PAID", payments: { elements: [{ id: "p" }] },
    lineItems: { elements: [{ name: "Falafel & Rice (Lean plan, 1 week)", note: "WEB ORDER | Pickup Meal plan from Fri, Dec 4 | Jo Plan | 734-555-0111 | Email jo@example.com | Text yes | Lean 1 week, weekly picks" }] } },
  { id: "PLAN2BBBBBBB2", createdTime: now - 3 * 86_400_000, total: 5000, paymentState: "PAID", payments: { elements: [{ id: "p" }] },
    lineItems: { elements: [{ name: "Rice Salad Wrap (Lean plan, 1 week)", note: "WEB ORDER | Pickup Meal plan from Fri, Dec 4 | No Email | 734-555-0122 | Lean 1 week, weekly picks" }] } },
] };
const sent = [];
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url);
  if (u.hostname === "api.resend.com") { sent.push(["email", JSON.parse(o.body)]); return new Response("{}", { status: 200 }); }
  if (u.hostname === "api.twilio.com") { sent.push(["sms", o.body.toString()]); return new Response("{}", { status: 201 }); }
  if (u.hostname === "ntfy.sh") { sent.push(["push", o.body]); return new Response("{}", { status: 200 }); }
  if (u.pathname.endsWith("/orders")) return new Response(JSON.stringify(ORDERS), { status: 200 });
  return new Response("{}", { status: 404 });
};
const call = (method, body) => staff(new Request("https://example.test/api/staff/orders", { method, headers: { "content-type": "application/json", authorization: "Bearer pw-pickup" }, body: body && JSON.stringify(body) }), { ip: "3.3.3.3" });

test("meal plans stay on the screen for days; the customer's email stays off it", async () => {
  const data = await (await call("GET")).json();
  assert.equal(data.orders.length, 2);
  const a = data.orders.find((o) => o.id === "PLAN1AAAAAAA1");
  assert.equal(a.plan, true); assert.equal(a.hasEmail, true); assert.equal(a.sms, true);
  assert.ok(!JSON.stringify(data).includes("jo@example.com"));
  assert.equal(a.notes, "Lean 1 week, weekly picks");
});

test("Accept confirms by email, Ready emails and texts, and a customer with neither is flagged for a call", async () => {
  sent.length = 0;
  let r = await (await call("POST", { id: "PLAN1AAAAAAA1", status: "ack" })).json();
  assert.deepEqual(r.sent, { email: true, sms: false });
  assert.match(sent[0][1].subject, /We got your order/);
  sent.length = 0;
  r = await (await call("POST", { id: "PLAN1AAAAAAA1", status: "ready" })).json();
  assert.deepEqual(r.sent, { email: true, sms: true });
  assert.deepEqual(sent.map((s) => s[0]), ["email", "sms"]);
  assert.match(sent[1][1], /ready+/);
  sent.length = 0;
  await call("POST", { id: "PLAN1AAAAAAA1", status: "ready" }); // tapping again does not message twice
  assert.equal(sent.length, 0);
  r = await (await call("POST", { id: "PLAN2BBBBBBB2", status: "ready" })).json();
  assert.deepEqual(r.sent, { email: false, sms: false });
});

test("not picked up: reminder first, then a push telling the owner to call; calling clears it", async () => {
  const noon = new Date(); noon.setUTCHours(17, 0, 0, 0); // 12:00 shop time in winter, 1pm in summer: open either way
  const st = await getOrderStatuses();
  st.PLAN1AAAAAAA1.readyAt = noon.getTime() - 2.5 * 3_600_000; // forged in memory below via the store
  const { setOrderStatus } = await import("../netlify/lib/store.mjs");
  await setOrderStatus("PLAN1AAAAAAA1", "ready", { readyAt: noon.getTime() - 2.5 * 3_600_000 });
  await setOrderStatus("PLAN2BBBBBBB2", "ready", { readyAt: noon.getTime() - 2.5 * 3_600_000 });
  sent.length = 0;
  let r = await run(noon.getTime());
  assert.equal(r.reminded, 1); // only the customer we can reach
  assert.equal(sent.filter((s) => s[0] === "push").length, 0);
  r = await run(noon.getTime() + 2 * 3_600_000);
  assert.equal(r.toCall, 2);
  assert.equal(sent.filter((s) => s[0] === "push").length, 1);
  assert.ok(!sent.find((s) => s[0] === "push")[1].includes("Jo"), "push never carries names");
  assert.equal((await run(noon.getTime() + 3 * 3_600_000)).toCall, 0, "no repeat nudges");
  assert.equal((await call("POST", { id: "PLAN2BBBBBBB2", mark: "called" })).status, 200);
  assert.ok((await getOrderStatuses()).PLAN2BBBBBBB2.calledAt);
});

test("the shop closed: no reminders", async () => {
  const night = new Date(); night.setUTCHours(8, 0, 0, 0); // 3-4am shop time
  assert.deepEqual(await run(night.getTime()), { skipped: "closed" });
});
