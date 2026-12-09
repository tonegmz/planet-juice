// The customer's confirmation email goes out once, when staff accept a paid order they left an email for.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.PJ_MEMORY_STORE = "1";
process.env.CLOVER_MERCHANT_ID = "TESTMID";
process.env.CLOVER_REST_TOKEN = "test-token";
process.env.STAFF_PASSWORD = "correct horse battery";
process.env.RESEND_API_KEY = "re_test"; process.env.EMAIL_FROM = "Planet Juice <hello@example.test>"; process.env.SHOP_EMAIL = "shop@example.test";

const now = Date.now();
const orders = { elements: [
  { id: "WEBPAIDAAAA11", createdTime: now - 60_000, total: 1299, paymentState: "PAID", payments: { elements: [{ id: "p" }] },
    lineItems: { elements: [{ name: "Grilled Chicken & Rice", note: "WEB ORDER | Pickup 5:30 pm | Sam <b>Lee</b> | 313-555-0142" }] } },
  { id: "WEBOWEDAAAA12", createdTime: now - 60_000, total: 900, paymentState: "OPEN", payments: { elements: [] },
    lineItems: { elements: [{ name: "Strawnana", note: "WEB ORDER | Pickup ASAP | Ann | 734-555-0177" }] } },
] };
const sent = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  if (u.hostname === "api.resend.com") { sent.push(JSON.parse(opts.body)); return new Response("{}", { status: 200 }); }
  return u.pathname.endsWith("/orders") ? new Response(JSON.stringify(orders), { status: 200 }) : new Response("{}", { status: 404 });
};

const { default: staffOrders } = await import("../netlify/functions/staff-orders.mjs");
const { rememberCustomer } = await import("../netlify/lib/receipts.mjs");
let n = 0;
const setStatus = (id, status) => staffOrders(new Request("https://example.test/api/staff/orders", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + process.env.STAFF_PASSWORD }, body: JSON.stringify({ id, status }) }), { ip: "8.8.8." + n++ });

test("accepting a paid order emails the customer once, with their items and pickup time", async () => {
  await rememberCustomer("(313) 555-0142", { email: "sam@example.test", name: "Sam <b>Lee</b>" });
  const r = await (await setStatus("WEBPAIDAAAA11", "ack")).json();
  assert.equal(r.emailed, true);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["sam@example.test"]);
  assert.match(sent[0].subject, /order #AA11 is confirmed/);
  assert.match(sent[0].html, /Grilled Chicken &amp; Rice/); assert.match(sent[0].html, /5:30 pm/); assert.match(sent[0].html, /\$12\.99/);
  assert.ok(!sent[0].html.includes("<b>Lee"), "names are escaped");
  assert.equal(sent[0].reply_to, "shop@example.test");
  await setStatus("WEBPAIDAAAA11", "done"); await setStatus("WEBPAIDAAAA11", "ack");
  assert.equal(sent.length, 1, "no second email");
});

test("no email on file, or an unpaid order, means no confirmation", async () => {
  await setStatus("WEBPAIDAAAA11", "new");
  await rememberCustomer("734-555-0177", { email: "ann@example.test", name: "Ann" });
  const r = await (await setStatus("WEBOWEDAAAA12", "ack")).json();
  assert.equal(r.emailed, false); assert.equal(sent.length, 1);
});
