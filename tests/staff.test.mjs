// Staff screen API and push notification, against a fake Clover. Nothing touches the real account.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.PJ_MEMORY_STORE = "1";
process.env.CLOVER_MERCHANT_ID = "TESTMID";
process.env.CLOVER_ECOMM_PRIVATE_TOKEN = "test-token";
process.env.STAFF_PASSWORD = "correct horse battery";

const { default: staff } = await import("../netlify/functions/staff-orders.mjs");
const { pushOrder } = await import("../netlify/lib/notify.mjs");

const now = Date.now();
const CLOVER_ORDERS = { elements: [
  { id: "WEB1AAAAAAAA1", createdTime: now - 60_000, note: "WEB ORDER | Pickup 3:15 pm | Jane <b>Doe</b> | 734-555-0100 | no ice", total: 1234, paymentState: "OPEN", payments: { elements: [] },
    lineItems: { elements: [
      { name: "Strawnana", modifications: { elements: [{ name: "24 Oz" }] } },
      { name: "Strawnana", modifications: { elements: [{ name: "24 Oz" }] } },
      { name: "Chicken Bowl" } ] } },
  { id: "WEB2BBBBBBBB2", createdTime: now - 120_000, total: 899, paymentState: "PAID", payments: { elements: [{ id: "p" }] },
    lineItems: { elements: [{ name: "Blue Raaz", note: "WEB ORDER | Pickup ASAP | Sam | 313-555-0199" }] } },
  { id: "POS3CCCCCCCC3", createdTime: now - 30_000, note: "walk-in order", total: 500, paymentState: "PAID", payments: { elements: [{ id: "q" }] }, lineItems: { elements: [{ name: "Water" }] } },
] };

globalThis.fetch = async (url) => {
  if (new URL(url).pathname.endsWith("/orders")) return new Response(JSON.stringify(CLOVER_ORDERS), { status: 200 });
  return new Response("{}", { status: 404 });
};

const req = (method, { auth, body, ip = "5.5.5." + Math.floor(Math.random() * 250) } = {}) =>
  staff(new Request("https://example.test/api/staff/orders", {
    method, headers: { "content-type": "application/json", ...(auth ? { authorization: "Bearer " + auth } : {}) }, body: body ? JSON.stringify(body) : undefined,
  }), { ip });
const PW = process.env.STAFF_PASSWORD;

test("requires the staff password", async () => {
  assert.equal((await req("GET")).status, 401);
  assert.equal((await req("GET", { auth: "wrong" })).status, 401);
  assert.equal((await req("GET", { auth: PW })).status, 200);
});

test("lists only website orders, grouped, with payment and parsed pickup info", async () => {
  const data = await (await req("GET", { auth: PW })).json();
  assert.equal(data.orders.length, 2); // the walk-in POS order is ignored
  const [a, b] = data.orders;
  assert.equal(a.ref, "AAA1".replace("AAA1", "AAA1")); // last 4 of the Clover id
  assert.equal(a.pickup, "3:15 pm"); assert.equal(a.name, "Jane <b>Doe</b>"); assert.equal(a.notes, "no ice");
  assert.deepEqual(a.items, [{ name: "Strawnana (24 Oz)", qty: 2 }, { name: "Chicken Bowl", qty: 1 }]);
  assert.equal(a.paid, false); assert.equal(a.total, 12.34); assert.equal(a.status, "new");
  assert.equal(b.paid, true); assert.equal(b.pickup, "ASAP"); assert.equal(b.name, "Sam");
});

test("staff can accept and finish an order, and it sticks", async () => {
  assert.equal((await req("POST", { auth: PW, body: { id: "WEB1AAAAAAAA1", status: "ack" } })).status, 200);
  let data = await (await req("GET", { auth: PW })).json();
  assert.equal(data.orders.find((o) => o.id === "WEB1AAAAAAAA1").status, "ack");
  assert.equal((await req("POST", { auth: PW, body: { id: "WEB1AAAAAAAA1", status: "done" } })).status, 200);
  data = await (await req("GET", { auth: PW })).json();
  assert.equal(data.orders.find((o) => o.id === "WEB1AAAAAAAA1").status, "done");
  assert.equal((await req("POST", { auth: PW, body: { id: "../etc", status: "ack" } })).status, 400);
  assert.equal((await req("POST", { auth: PW, body: { id: "WEB1AAAAAAAA1", status: "hacked" } })).status, 400);
});

test("repeated wrong passwords get rate limited", async () => {
  const codes = [];
  for (let i = 0; i < 12; i++) codes.push((await req("GET", { auth: "nope", ip: "7.7.7.7" })).status);
  assert.equal(codes[0], 401); assert.equal(codes[11], 429);
});

test("push notification goes to ntfy without customer details, and is skipped when unset", async () => {
  delete process.env.NTFY_TOPIC;
  assert.deepEqual(await pushOrder({ title: "t", message: "m" }), { skipped: true });
  process.env.NTFY_TOPIC = "pj-secret-topic";
  const seen = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { seen.push({ url: String(url), o }); return new Response("ok", { status: 200 }); };
  const r = await pushOrder({ title: "New pickup order 1234", message: "2 items · pickup ASAP · $8.63 · pay at counter" });
  globalThis.fetch = real;
  assert.equal(r.ok, true);
  assert.equal(seen[0].url, "https://ntfy.sh/pj-secret-topic");
  assert.equal(seen[0].o.headers.Priority, "high");
  assert.ok(!/jane|734|phone/i.test(seen[0].o.body));
});
