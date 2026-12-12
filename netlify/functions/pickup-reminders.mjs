// Runs every 30 minutes. For orders marked Ready that nobody has picked up:
//   after reminderAfterHours  -> one reminder email/text to the customer (if we have a way to reach them)
//   after callAfterHours      -> a phone push to the owner: "call them" (the Orders screen shows who and the number)
// Hours are set in data/pickup.json. Nothing is sent while the shop is closed.
import { getOrderStatuses, setOrderStatus } from "../lib/store.mjs";
import { listWebOrders } from "../lib/clover.mjs";
import { notifyCustomer, PICKUP } from "../lib/pickup.mjs";
import { pushOrder } from "../lib/notify.mjs";
import { HOURS, shopNow } from "../lib/util.mjs";

const HOUR = 3_600_000;

export async function run(now = Date.now()) {
  const at = shopNow(new Date(now));
  const [open, close] = HOURS[at.day].map((h) => h * 60);
  if (at.minutes < open || at.minutes >= close) return { skipped: "closed" };

  const statuses = await getOrderStatuses();
  const waiting = Object.entries(statuses).filter(([, s]) => s.status === "ready" && s.readyAt && !s.calledAt);
  if (!waiting.length) return { reminded: 0, toCall: 0 };

  const orders = await listWebOrders(PICKUP.planStaleDays * 24);
  let reminded = 0, toCall = 0;
  for (const [id, st] of waiting) {
    const hours = (now - st.readyAt) / HOUR;
    const order = orders.find((o) => o.id === id);
    if (!order) continue;
    if (hours >= PICKUP.reminderAfterHours && !st.reminded) {
      await setOrderStatus(id, "ready", { reminded: true });
      if (order.email || (order.sms && order.phone)) { await notifyCustomer("reminder", order); reminded++; }
    }
    if (hours >= PICKUP.callAfterHours && !st.nudged) { await setOrderStatus(id, "ready", { nudged: true }); toCall++; }
  }
  if (toCall) {
    await pushOrder({
      title: toCall === 1 ? "Order not picked up: call the customer" : `${toCall} orders not picked up: call the customers`,
      message: "Open the Orders screen. Overdue orders are in red with the phone number.",
    });
  }
  return { reminded, toCall };
}

export default async () => Response.json(await run());

export const config = { schedule: "*/30 * * * *" };
