// POST /api/loyalty { phone }: the Planet Rewards points for a phone number, shown at checkout.
// Only the points come back (no names or order history), and lookups are rate limited.
import { handler, readBody, json, clean, isPhone, clientIp, HttpError } from "../lib/util.mjs";
import { rateLimit } from "../lib/store.mjs";
import { balance } from "../lib/loyalty.mjs";

export default handler(["POST"], async (req, context) => {
  const body = await readBody(req);
  const phone = clean(body.phone, 30);
  if (!isPhone(phone)) throw new HttpError("Enter a 10-digit phone number.");
  if (!(await rateLimit("loyalty", clientIp(req, context), 20, 10))) throw new HttpError("Too many lookups. Please try again in a few minutes.", 429);
  return json({ ok: true, ...(await balance(phone)) });
});

export const config = { path: "/api/loyalty" };
