import { test } from "node:test";
import assert from "node:assert/strict";
process.env.PJ_MEMORY_STORE = "1";
process.env.STAFF_PASSWORD = "gift-pw";
const { default: gift } = await import("../netlify/functions/staff-giftcards.mjs");
const post = (body, auth = "gift-pw") => gift(new Request("https://example.test/api/staff/giftcards", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + auth }, body: JSON.stringify(body) }), { ip: "4.4.4.4" });

test("issue, look up, partly redeem, and refuse an overdraw", async () => {
  const card = await (await post({ action: "issue", amount: 25 })).json();
  assert.match(card.code, /^PJ-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/); assert.equal(card.balance, 25);
  assert.equal((await (await post({ action: "lookup", code: card.code.toLowerCase() })).json()).balance, 25);
  assert.equal((await (await post({ action: "redeem", code: card.code, amount: 10.5 })).json()).balance, 14.5);
  assert.equal((await post({ action: "redeem", code: card.code, amount: 20 })).status, 400);
  assert.equal((await (await post({ action: "lookup", code: card.code })).json()).balance, 14.5);
});

test("needs the staff password, a real code and a sane amount", async () => {
  assert.equal((await post({ action: "issue", amount: 10 }, "bad")).status, 401);
  assert.equal((await post({ action: "issue", amount: 0 })).status, 400);
  assert.equal((await post({ action: "issue", amount: 5000 })).status, 400);
  assert.equal((await post({ action: "lookup", code: "PJ-AAAA-BBBB-CCCC" })).status, 404);
  assert.equal((await post({ action: "lookup", code: "nope" })).status, 400);
});
