// POST /api/order: pickup orders that go straight into Clover.
//   mode "store":  (off by default) order is created on the POS, customer pays at the counter.
//   mode "online": customer is sent to Clover Hosted Checkout to pay by card; Clover creates the
//                  order and payment on your account once they pay.
// The browser sends only item ids, sizes and quantities. Prices come from Clover.
import { handler, readBody, json, clean, isEmail, isPhone, isBot, clientIp, HttpError, HOURS, shopNow, timeLabel, escapeHtml } from "../lib/util.mjs";
import { rateLimit } from "../lib/store.mjs";
import { sendEmail, layout } from "../lib/email.mjs";
import { pushOrder } from "../lib/notify.mjs";
import { referralCode } from "../lib/plans.mjs";
import { rememberCustomer } from "../lib/receipts.mjs";
import { resolveCart, subtotalCents, priceOrder, createPosOrder, createHostedCheckout } from "../lib/clover.mjs";

const usd = (cents) => `$${(cents / 100).toFixed(2)}`;

function checkPickup(pickup, now) {
  const [open, close] = HOURS[now.day].map((h) => h * 60);
  const lastOrder = close - 15;
  if (now.minutes < open - 60 || now.minutes >= lastOrder) {
    throw new HttpError("Online ordering is closed right now. Please come by during store hours.");
  }
  if (pickup === "ASAP") {
    if (now.minutes < open) throw new HttpError("We're not open yet. Please pick a time after we open.");
    return { pickup, pickupLabel: "ASAP" };
  }
  const m = /^(\d{2}):(\d{2})$/.exec(pickup || "");
  if (!m) throw new HttpError("Please choose a pickup time.");
  const t = Number(m[1]) * 60 + Number(m[2]);
  if (t < Math.max(open, now.minutes + 10) || t > lastOrder) throw new HttpError("That pickup time isn't available anymore. Please choose another.");
  return { pickup, pickupLabel: timeLabel(pickup) };
}

function siteUrl(req) {
  const env = process.env.SITE_URL || process.env.URL;
  return (env || new URL(req.url).origin).replace(/\/$/, "");
}

export default handler(["POST"], async (req, context) => {
  const body = await readBody(req);
  if (isBot(body)) throw new HttpError("We couldn't send that. Please refresh the page and try again.");

  const mode = body.mode === "online" ? "online" : body.mode === "store" ? "store" : null;
  if (!mode) throw new HttpError("Please choose how you'd like to pay.");
  // Pickup orders are prepaid online. Pay-at-pickup stays in the code but is off unless ALLOW_PAY_AT_PICKUP=1.
  if (mode === "store" && process.env.ALLOW_PAY_AT_PICKUP !== "1") throw new HttpError("Please pay online to place a pickup order.");
  const name = clean(body.name, 80);
  const phone = clean(body.phone, 30);
  const email = clean(body.email, 120);
  const notes = clean(body.notes, 200);
  const referral = referralCode(body.referral);
  if (name.length < 2) throw new HttpError("Please enter your name.");
  if (!isPhone(phone)) throw new HttpError("Please enter a phone number so we can reach you about your order.");
  if (email && !isEmail(email)) throw new HttpError("That email address doesn't look right.");

  const { pickupLabel } = checkPickup(clean(body.pickup, 10), shopNow());
  if (!(await rateLimit("order-" + mode, clientIp(req, context), mode === "store" ? 4 : 8, 15))) {
    throw new HttpError("Too many orders from this device. Please call us at (734) 444-2819.", 429);
  }

  const { lines, live } = await resolveCart(body.items);
  const note = `WEB ORDER | Pickup ${pickupLabel} | ${name} | ${phone}${referral ? ` | Ref ${referral}` : ""}${notes ? ` | ${notes}` : ""}`;
  const itemRows = lines.map((l) => `<tr><td>${l.qty}x</td><td>${escapeHtml(l.label)}</td><td style="text-align:right">${usd(l.cents * l.qty)}</td></tr>`).join("");
  const who = `<p><b>${escapeHtml(name)}</b> · ${escapeHtml(phone)}${email ? ` · ${escapeHtml(email)}` : ""}<br>Pickup: <b>${escapeHtml(pickupLabel)}</b>${referral ? `<br>Referral: <b>${referral}</b>` : ""}</p>`;
  const extra = notes ? `<p><b>Notes:</b> ${escapeHtml(notes)}</p>` : "";

  if (mode === "store") {
    const price = await priceOrder(lines, live);
    const order = await createPosOrder({ lines, lv: live, title: `Web ${name}`.slice(0, 30), note });
    const ref = String(order.id).slice(-4);
    await sendEmail({
      to: process.env.SHOP_EMAIL,
      subject: `Pickup order ${ref} for ${pickupLabel}: ${name}`,
      html: layout(`Pickup order ${ref} (pay at pickup)`, `${who}<table style="width:100%;border-collapse:collapse;font-size:14px">${itemRows}
        <tr><td></td><td style="padding-top:8px"><b>Total with tax (pay in store)</b></td><td style="text-align:right;padding-top:8px"><b>${usd(price.total)}</b></td></tr></table>${extra}
        <p style="color:#5D5968;font-size:12px">This order is already on the Clover POS.</p>`),
    });
    const count = lines.reduce((a, l) => a + l.qty, 0);
    await pushOrder({ title: `New pickup order ${ref}`, message: `${count} item${count === 1 ? "" : "s"} · pickup ${pickupLabel} · ${usd(price.total)} · pay at counter` });
    return json({ ok: true, mode, ref, total: price.total / 100, pickupLabel });
  }

  // Pay online
  const [firstName, ...rest] = name.split(" ");
  const base = siteUrl(req);
  const checkout = await createHostedCheckout({
    lines, lv: live, note,
    customer: { firstName, lastName: rest.join(" ") || "-", phoneNumber: phone.replace(/\D/g, ""), ...(email ? { email } : {}) },
    successUrl: `${base}/order-status.html?s=paid`,
    failureUrl: `${base}/order-status.html?s=failed`,
  });
  await rememberCustomer(phone, { email, name });
  await sendEmail({
    to: process.env.SHOP_EMAIL,
    subject: `Online payment started for ${pickupLabel}: ${name}`,
    html: layout("Pickup order (paying online)", `${who}<table style="width:100%;border-collapse:collapse;font-size:14px">${itemRows}
      <tr><td></td><td style="padding-top:8px"><b>Subtotal before tax</b></td><td style="text-align:right;padding-top:8px"><b>${usd(subtotalCents(lines))}</b></td></tr></table>${extra}
      <p style="color:#5D5968;font-size:12px">The customer is on Clover's payment page. The order shows up in Clover once they pay.</p>`),
  });
  await pushOrder({ title: "Customer paying online", message: `Pickup ${pickupLabel} · about ${usd(subtotalCents(lines))} before tax. It appears on the Orders screen once paid.`, priority: "default" });
  return json({ ok: true, mode, url: checkout.href, subtotal: subtotalCents(lines) / 100 });
});

export const config = { path: "/api/order" };
export const _test = { checkPickup };
