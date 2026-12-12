// Customer messages about a pickup order: "we've got it", "it's ready", "it's still waiting".
// Email goes to the address the customer gave; a text goes only to customers who ticked "Text me" and
// only if Twilio is set up. Staff see what was sent on the counter screen and call the rest.
import { sendEmail, layout } from "./email.mjs";
import { sendSms, smsConfigured } from "./sms.mjs";
import { escapeHtml, HOURS, shopNow } from "./util.mjs";
import cfg from "../../data/pickup.json" with { type: "json" };

export const PICKUP = cfg;
const PHONE = "(734) 444-2819";
const ADDRESS = "13615 Eureka Rd, Southgate";

const items = (o) => o.items.map((i) => `${i.qty}x ${i.name}`).join(", ");
const closeLabel = () => {
  const h = HOURS[shopNow().day][1];
  return `${h % 12 || 12}${h >= 12 ? "pm" : "am"}`;
};

const MESSAGES = {
  received: (o) => ({
    subject: `We got your order #${o.ref}`,
    title: `We got your order #${o.ref}`,
    body: `<p>Thanks, ${escapeHtml(o.name.split(" ")[0])}! Your order is made fresh to order${o.plan ? `, so it's ready ${escapeHtml(o.pickup)}` : ""}.</p><p>${escapeHtml(items(o))}</p><p>We'll email you again as soon as it's ready for pickup at ${ADDRESS}.</p>`,
    text: `Planet Juice: we got your order #${o.ref}. We'll text you when it's ready for pickup.`,
  }),
  ready: (o) => ({
    subject: `Your Planet Juice order #${o.ref} is ready for pickup`,
    title: `Order #${o.ref} is ready`,
    body: `<p>${escapeHtml(o.name.split(" ")[0])}, your order is ready for pickup at <b>${ADDRESS}</b>. We're open until ${closeLabel()} today.</p><p>${escapeHtml(items(o))}</p><p>Fresh food is best picked up today. Questions? Call ${PHONE}.</p>`,
    text: `Planet Juice: order #${o.ref} is ready for pickup at ${ADDRESS}. Open until ${closeLabel()} today. Questions? ${PHONE}`,
  }),
  reminder: (o) => ({
    subject: `Reminder: your order #${o.ref} is waiting`,
    title: `Order #${o.ref} is still waiting for you`,
    body: `<p>${escapeHtml(o.name.split(" ")[0])}, your order is ready and waiting at <b>${ADDRESS}</b>. We're open until ${closeLabel()} today.</p><p>Can't make it? Call ${PHONE} and we'll help.</p>`,
    text: `Planet Juice: order #${o.ref} is still waiting at ${ADDRESS}. Open until ${closeLabel()} today. Can't make it? Call ${PHONE}`,
  }),
};

// kind: "received" | "ready" | "reminder". Returns what was sent so staff know whether to call.
export async function notifyCustomer(kind, order) {
  const m = MESSAGES[kind](order);
  const sent = { email: false, sms: false };
  if (order.email) sent.email = !!(await sendEmail({ to: order.email, subject: m.subject, html: layout(m.title, m.body) })).ok;
  if (order.sms && kind !== "received" && smsConfigured()) sent.sms = !!(await sendSms(order.phone, m.text)).ok;
  return sent;
}
