// /api/staff/orders: feeds the counter screen at /orders.
//   GET   -> website orders from the last 14 hours, newest first, with their status
//   POST  -> { id, status: "ack" | "done" | "new" } records what staff did with an order
// Requires the STAFF_PASSWORD environment variable, sent as "Authorization: Bearer <password>".
import { createHash, timingSafeEqual } from "node:crypto";
import { handler, readBody, json, clientIp, HttpError } from "../lib/util.mjs";
import { rateLimit, getOrderStatuses, setOrderStatus, getPlan } from "../lib/store.mjs";
import { listWebOrders } from "../lib/clover.mjs";

// Meal-plan orders carry only a short note in Clover; add the full choices saved at checkout.
async function withPlan(order) {
  const code = /\bPlan (P[0-9A-F]{6})\b/.exec(order.notes)?.[1];
  const p = code && (await getPlan(code));
  if (!p) return order;
  return {
    ...order,
    items: [...order.items, ...p.choices.map((c) => ({ name: `${c.name} (${c.group})`, qty: c.qty }))],
    notes: [`Plan ${code}`, p.referral && `Ref ${p.referral}`, p.notes].filter(Boolean).join(" | "),
  };
}

const digest = (s) => createHash("sha256").update(String(s)).digest();

async function requireStaff(req, context) {
  const expected = process.env.STAFF_PASSWORD;
  if (!expected) throw new HttpError("The orders screen isn't set up yet.", 503);
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (given && timingSafeEqual(digest(given), digest(expected))) return;
  // Only wrong guesses count toward the limit, so the screen can poll freely.
  if (!(await rateLimit("staff-auth", clientIp(req, context), 10, 15))) throw new HttpError("Too many attempts. Try again later.", 429);
  throw new HttpError("Wrong password.", 401);
}

export default handler(["GET", "POST"], async (req, context) => {
  await requireStaff(req, context);

  if (req.method === "POST") {
    const body = await readBody(req);
    const id = String(body.id || "");
    if (!/^[A-Z0-9]{8,20}$/i.test(id) || !["new", "ack", "done"].includes(body.status)) throw new HttpError("Bad request.");
    await setOrderStatus(id, body.status);
    return json({ ok: true });
  }

  const [orders, statuses] = await Promise.all([listWebOrders(), getOrderStatuses()]);
  return json({
    ok: true,
    now: Date.now(),
    orders: await Promise.all(orders.map(async (o) => ({ ...(await withPlan(o)), status: statuses[o.id]?.status || "new" }))),
  });
});

export const config = { path: "/api/staff/orders" };
