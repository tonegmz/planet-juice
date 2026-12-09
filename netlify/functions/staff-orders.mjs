// /api/staff/orders: feeds the counter screen at /orders.
//   GET   -> website orders from the last 14 hours, newest first, with their status
//   POST  -> { id, status: "ack" | "done" | "new" } records what staff did with an order
// Requires the STAFF_PASSWORD environment variable, sent as "Authorization: Bearer <password>".
import { handler, readBody, json, HttpError } from "../lib/util.mjs";
import { getOrderStatuses, setOrderStatus } from "../lib/store.mjs";
import { listWebOrders } from "../lib/clover.mjs";
import { requireStaff } from "../lib/staff.mjs";
import { earn, revoke } from "../lib/loyalty.mjs";
import { sendConfirmation } from "../lib/receipts.mjs";

export default handler(["GET", "POST"], async (req, context) => {
  await requireStaff(req, context);

  if (req.method === "POST") {
    const body = await readBody(req);
    const id = String(body.id || "");
    if (!/^[A-Z0-9]{8,20}$/i.test(id) || !["new", "ack", "done"].includes(body.status)) throw new HttpError("Bad request.");
    const before = (await getOrderStatuses())[id]?.status;
    await setOrderStatus(id, body.status);
    // Planet Rewards: a paid order earns points when it's marked done, and loses them if that's undone.
    let earned = 0, emailed = false;
    if (body.status === "ack" && before !== "done") {
      try { emailed = (await sendConfirmation((await listWebOrders()).find((o) => o.id === id))).sent; } catch (err) { console.error("confirmation", err); }
    }
    if (body.status === "done" || before === "done") {
      try {
        const order = (await listWebOrders()).find((o) => o.id === id);
        if (order?.phone) {
          if (body.status === "done" && order.paid) earned = (await earn(order.phone, id, Math.round(order.total * 100))).earned;
          else if (before === "done") await revoke(order.phone, id);
        }
      } catch (err) { console.error("loyalty", err); }
    }
    return json({ ok: true, earned, emailed });
  }

  const [orders, statuses] = await Promise.all([listWebOrders(), getOrderStatuses()]);
  return json({
    ok: true,
    now: Date.now(),
    orders: orders.map((o) => ({ ...o, status: statuses[o.id]?.status || "new" })),
  });
});

export const config = { path: "/api/staff/orders" };
