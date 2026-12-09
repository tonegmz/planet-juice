// Staff sign-in shared by the counter-screen functions: STAFF_PASSWORD as "Authorization: Bearer <password>".
import { createHash, timingSafeEqual } from "node:crypto";
import { clientIp, HttpError } from "./util.mjs";
import { rateLimit } from "./store.mjs";

const digest = (s) => createHash("sha256").update(String(s)).digest();

export async function requireStaff(req, context) {
  const expected = process.env.STAFF_PASSWORD;
  if (!expected) throw new HttpError("The orders screen isn't set up yet.", 503);
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (given && timingSafeEqual(digest(given), digest(expected))) return;
  // Only wrong guesses count toward the limit, so the screen can poll freely.
  if (!(await rateLimit("staff-auth", clientIp(req, context), 10, 15))) throw new HttpError("Too many attempts. Try again later.", 429);
  throw new HttpError("Wrong password.", 401);
}
