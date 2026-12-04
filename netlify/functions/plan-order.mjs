// POST /api/plan-order: pay for a meal plan (one week, or four weeks) on Clover Hosted Checkout.
// Nothing renews automatically. The full bowl choices are saved first, under a short plan code that
// also goes on the Clover order, so a customer is never charged for choices we didn't record.
import { randomBytes } from "node:crypto";
import { handler, readBody, json, clean, isEmail, isPhone, isBot, clientIp, HttpError, escapeHtml } from "../lib/util.mjs";
import { rateLimit, savePlan } from "../lib/store.mjs";
import { sendEmail, layout } from "../lib/email.mjs";
import { pushOrder } from "../lib/notify.mjs";
import { liveData, createHostedCheckout } from "../lib/clover.mjs";
import { PLANS, readChoices, referralCode } from "../lib/plans.mjs";

const PHONE = "(734) 444-2819";
const NOTE_MAX = 255;

export default handler(["POST"], async (req, context) => {
  const body = await readBody(req);
  if (isBot(body)) return json({ ok: true, url: "/order-status.html?s=failed&t=plan" });

  const plan = Object.hasOwn(PLANS, body.plan) ? PLANS[body.plan] : null;
  const billing = body.billing === "mo" || body.billing === "wk" ? body.billing : null;
  if (!plan || !billing) throw new HttpError("Please choose a plan.");
  const choices = readChoices(body.choices);
  if (!choices) throw new HttpError("Something you chose is no longer on the menu. Please refresh the page.");
  const count = choices.reduce((a, c) => a + c.qty, 0);
  if (count !== plan.bowls) throw new HttpError(`The ${body.plan} plan needs exactly ${plan.bowls} choices a week.`);

  const name = clean(body.name, 60);
  const phone = clean(body.phone, 20);
  const email = clean(body.email, 80);
  const notes = clean(body.notes, 600);
  const referral = referralCode(body.referral);
  const delivery = body.fulfilment === "Delivery";
  if (name.length < 2) throw new HttpError("Please enter your name.");
  if (!isPhone(phone)) throw new HttpError("Please enter a phone number so we can reach you.");
  if (email && !isEmail(email)) throw new HttpError("That email address doesn't look right.");
  if (!(await rateLimit("plan", clientIp(req, context), 8, 15))) throw new HttpError(`Too many tries from this device. Please call us at ${PHONE}.`, 429);

  const live = await liveData();
  const cents = plan[billing];
  const period = billing === "mo" ? "4 weeks" : "1 week";
  const code = "P" + randomBytes(3).toString("hex").toUpperCase();
  const how = delivery ? "delivery requested" : "pickup";

  try {
    await savePlan(code, { plan: body.plan, period, delivery, choices, notes, referral });
  } catch (err) {
    console.error("savePlan failed", err);
    throw new HttpError(`We couldn't save your choices, so you haven't been charged. Please call us at ${PHONE}.`, 503);
  }

  // " | " separates the fields the counter screen reads, so it can't appear inside one.
  const flat = (s) => s.replace(/\|/g, "/");
  const summary = choices.map((c) => `${c.qty}x ${c.name}`).join(", ");
  const note = [
    "WEB ORDER", `Pickup Meal plan (${how})`, flat(name), flat(phone), `Plan ${code}`,
    ...(referral ? [`Ref ${referral}`] : []), summary, ...(notes ? [flat(notes)] : []),
  ].join(" | ").slice(0, NOTE_MAX);

  const base = (process.env.SITE_URL || process.env.URL || new URL(req.url).origin).replace(/\/$/, "");
  const [firstName, ...rest] = name.split(" ");
  const checkout = await createHostedCheckout({
    lines: [{ label: `Planet ${body.plan} meal plan (${period})`, qty: 1, cents }],
    lv: live, note,
    customer: { firstName, lastName: rest.join(" ") || "-", phoneNumber: phone.replace(/\D/g, ""), ...(email ? { email } : {}) },
    successUrl: `${base}/order-status.html?s=paid&t=plan`,
    failureUrl: `${base}/order-status.html?s=failed&t=plan`,
  });

  const price = `$${(cents / 100).toFixed(2)}`;
  const rows = choices.map((c) => `<li>${c.qty}x ${escapeHtml(c.name)} (${escapeHtml(c.group)})</li>`).join("");
  await sendEmail({
    to: process.env.SHOP_EMAIL,
    subject: `Meal plan payment started (${code}): ${name}`,
    html: layout(`${body.plan} meal plan, ${period}`, `<p><b>${escapeHtml(name)}</b> · ${escapeHtml(phone)}${email ? ` · ${escapeHtml(email)}` : ""}<br>
      ${price} before tax · ${how}${referral ? ` · referral <b>${referral}</b>` : ""} · code ${code}</p><ul>${rows}</ul>
      ${notes ? `<p><b>Changes:</b> ${escapeHtml(notes)}</p>` : ""}
      <p style="color:#5D5968;font-size:12px">The customer is on Clover's payment page. Check Clover to confirm they paid.</p>`),
  });
  await pushOrder({ title: "Customer paying for a meal plan", message: `${body.plan}, ${period} · ${price} before tax${referral ? ` · ref ${referral}` : ""}. It appears on the Orders screen once paid.`, priority: "default" });

  return json({ ok: true, url: checkout.href });
});

export const config = { path: "/api/plan-order" };
