// /api/staff/orders: feeds the counter screen at /orders.
//   GET   -> website orders (today's, plus meal plans still being made), newest first, with their status
//   POST  -> { id, status: "new" | "ack" | "ready" | "done" } records what staff did with an order.
//            Moving to "ready" emails (and texts, if the customer opted in) that the order is ready.
//            { id, mark: "called" } records that staff phoned a customer who hasn't picked up.
// Requires the STAFF_PASSWORD environment variable, sent as "Authorization: Bearer <password>".
import { handler, readBody, json, HttpError } from "../lib/util.mjs";
import { getOrderStatuses, setOrderStatus } from "../lib/store.mjs";
import { listWebOrders } from "../lib/clover.mjs";
import { requireStaff } from "../lib/staff.mjs";
import { earn, revoke } from "../lib/loyalty.mjs";
import { notifyCustomer, PICKUP } from "../lib/pickup.mjs";

const HOUR = 3_600_000;
// Same-day orders drop off the screen after 14 hours; meal plans stay until they are picked up.
const visible = (o, st, now) => o.plan ? now - o.createdTime < PICKUP.planStaleDays * 24 * HOUR : now - o.createdTime < 14 * HOUR;

export default handler(["GET", "POST"], async (req, context) => {
  await requireStaff(req, context);

  if (req.method === "POST") {
    const body = await readBody(req);
    const id = String(body.id || "");
    if (!/^[A-Z0-9]{8,20}$/i.test(id)) throw new HttpError("Bad request.");
    let order;
    try { order = (await listWebOrders(PICKUP.planStaleDays * 24)).find((o) => o.id === id); } catch (err) { console.error("orders", err); }
    const prev = (await getOrderStatuses())[id];
    if (body.mark === "called") {
      if (prev?.status !== "ready") throw new HttpError("Bad request.");
      await setOrderStatus(id, "ready", { calledAt: Date.now() });
      return json({ ok: true });
    }
    if (!["new", "ack", "ready", "done"].includes(body.status)) throw new HttpError("Bad request.");
    const before = prev?.status;
    await setOrderStatus(id, body.status);
    // Customer messages. A failed email or text never blocks the screen: staff see what went out and call the rest.
    let sent = null;
    if (order && body.status === "ready" && before !== "ready") sent = await notifyCustomer("ready", order);
    else if (order?.plan && body.status === "ack" && (!before || before === "new")) sent = await notifyCustomer("received", order);
    // Planet Rewards: a paid order earns points when it's marked done, and loses them if that's undone.
    let earned = 0;
    if (body.status === "done" || before === "done") {
      try {
        if (order?.phone) {
          if (body.status === "done" && order.paid) earned = (await earn(order.phone, id, Math.round(order.total * 100))).earned;
          else if (before === "done") await revoke(order.phone, id);
        }
      } catch (err) { console.error("loyalty", err); }
    }
    return json({ ok: true, earned, sent });
  }

  const [orders, statuses] = await Promise.all([listWebOrders(PICKUP.planStaleDays * 24), getOrderStatuses()]);
  const now = Date.now();
  return json({
    ok: true,
    now,
    callAfterHours: PICKUP.callAfterHours,
    // The customer's email address stays on the server; the screen only needs to know whether there is one.
    orders: orders.filter((o) => visible(o, statuses[o.id], now)).map(({ email, ...o }) => ({
      ...o, hasEmail: !!email, status: statuses[o.id]?.status || "new", readyAt: statuses[o.id]?.readyAt || null, calledAt: statuses[o.id]?.calledAt || null,
    })),
  });
});

export const config = { path: "/api/staff/orders" };
