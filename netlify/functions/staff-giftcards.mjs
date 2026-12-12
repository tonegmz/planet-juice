// /api/staff/giftcards (staff password required), for the counter screen:
//   POST { action: "issue", amount }          -> new card { code, balance }  (the code is shown once)
//   POST { action: "lookup", code }           -> balance
//   POST { action: "redeem", code, amount }   -> takes the amount off; staff then take that much less at the register
import { handler, readBody, json, HttpError } from "../lib/util.mjs";
import { requireStaff } from "../lib/staff.mjs";
import { rateLimit } from "../lib/store.mjs";
import { issue, lookup, redeem, validCode, MAX_CENTS } from "../lib/giftcards.mjs";

const cents = (v) => Math.round(Number(v) * 100);

export default handler(["POST"], async (req, context) => {
  await requireStaff(req, context);
  const body = await readBody(req);
  if (body.action === "issue") {
    const card = await issue(cents(body.amount), body.note);
    if (!card) throw new HttpError(`Enter an amount from $1 to $${MAX_CENTS / 100}.`);
    return json({ ok: true, code: card.code, balance: card.balance / 100 });
  }
  if (!validCode(body.code)) throw new HttpError("That doesn't look like a gift card code (PJ-XXXX-XXXX-XXXX).");
  if (!(await rateLimit("gift-lookup", "staff", 60, 10))) throw new HttpError("Too many tries. Wait a few minutes.", 429);
  if (body.action === "redeem") {
    const after = await redeem(body.code, cents(body.amount), body.note);
    if (!after) throw new HttpError("Card not found, or the balance is lower than that amount.");
    return json({ ok: true, balance: after.balance / 100 });
  }
  const card = await lookup(body.code);
  if (!card) throw new HttpError("Card not found. Check the code.", 404);
  return json({ ok: true, balance: card.balance / 100, issued: card.issued / 100 });
});

export const config = { path: "/api/staff/giftcards" };
