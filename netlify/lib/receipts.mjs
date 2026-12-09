// Customer confirmation emails. When someone starts paying online we remember their email under a
// hash of their phone number (never the number itself) for up to 36 hours. Orders only appear on the
// counter screen once Clover has the payment, so the confirmation goes out when staff accept the order,
// which means the customer is only told "confirmed" for an order that was really paid.
import { createHash } from "node:crypto";
import { kv } from "./store.mjs";
import { digits } from "./loyalty.mjs";
import { sendEmail, layout } from "./email.mjs";
import { escapeHtml } from "./util.mjs";

const keyFor = (phone) => createHash("sha256").update("pj-receipt:" + digits(phone)).digest("hex").slice(0, 32);
const store = () => kv("receipts");
const MAX_AGE = 36 * 3_600_000;

export async function rememberCustomer(phone, { email, name, when = "" }) {
  if (!email || digits(phone).length < 10) return;
  try { await store().setJSON(keyFor(phone), { email, name, when, at: Date.now() }); }
  catch (err) { console.error("receipt note", err); }
}

async function take(phone) {
  const key = keyFor(phone), rec = await store().get(key);
  if (!rec || Date.now() - rec.at > MAX_AGE) return null;
  return { key, rec };
}

// Emails the customer that their order is confirmed. Does nothing without a saved email, and sends once.
export async function sendConfirmation(order) {
  if (!order?.phone || !order.paid) return { sent: false };
  const found = await take(order.phone);
  if (!found) return { sent: false };
  const { email, name, when } = found.rec;
  const first = escapeHtml(String(name || order.name || "there").split(" ")[0]);
  const rows = order.items.map((i) => `<li>${i.qty}x ${escapeHtml(i.name)}</li>`).join("");
  const res = await sendEmail({
    to: email,
    replyTo: process.env.SHOP_EMAIL || undefined,
    subject: `Your Planet Juice order #${order.ref} is confirmed`,
    html: layout(`Thanks, ${first}. Your order is confirmed.`, `
      <p>We have your order and it is being prepared. Your payment went through, so there is nothing more to do online.</p>
      <p><b>Order #${escapeHtml(order.ref)}</b><br>${when ? escapeHtml(when) : `Pickup: <b>${escapeHtml(order.pickup || "see you soon")}</b>`}</p>
      <ul style="padding-left:18px">${rows}</ul>
      <p>Total paid (with tax): <b>$${order.total.toFixed(2)}</b></p>
      <p>Pick up at 13615 Eureka Rd, Southgate. Questions? Call (734) 444-2819.</p>`),
  });
  if (res.ok) { try { await store().setJSON(found.key, { ...found.rec, at: 0 }); } catch {} }
  return { sent: !!res.ok };
}
