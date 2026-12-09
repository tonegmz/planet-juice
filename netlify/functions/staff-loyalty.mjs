// /api/staff/loyalty (staff password required), for the counter screen:
//   POST { phone, action: "lookup" }  -> points for that number
//   POST { phone, action: "redeem" }  -> takes one reward's points; staff then apply the discount at the register
import { handler, readBody, json, clean, isPhone, HttpError } from "../lib/util.mjs";
import { requireStaff } from "../lib/staff.mjs";
import { balance, redeem } from "../lib/loyalty.mjs";

export default handler(["POST"], async (req, context) => {
  await requireStaff(req, context);
  const body = await readBody(req);
  const phone = clean(body.phone, 30);
  if (!isPhone(phone)) throw new HttpError("Enter a 10-digit phone number.");
  if (body.action === "redeem") {
    const after = await redeem(phone);
    if (!after) throw new HttpError("Not enough points for a reward yet.");
    return json({ ok: true, redeemed: true, ...after });
  }
  return json({ ok: true, ...(await balance(phone)) });
});

export const config = { path: "/api/staff/loyalty" };
