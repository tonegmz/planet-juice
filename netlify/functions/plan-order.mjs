// POST /api/plan-order: pay for a meal plan (one week, or four weeks) on Clover Hosted Checkout.
// Nothing renews automatically. Everything the shop needs goes on the Clover order itself: each bowl
// and smoothie is a line (the lines add up to the plan price), and the first line carries the note.
import { handler, readBody, json, clean, isEmail, isPhone, isBot, clientIp, HttpError, escapeHtml, shopNow } from "../lib/util.mjs";
import { rateLimit } from "../lib/store.mjs";
import { sendEmail, layout } from "../lib/email.mjs";
import { pushOrder } from "../lib/notify.mjs";
import { liveData, createHostedCheckout } from "../lib/clover.mjs";
import { PLANS, readChoices, referralCode, earliestPlanDay } from "../lib/plans.mjs";

const NOTE_MAX = 255;

// Spread the plan price over the bowls to the cent, so the POS lines add up to exactly what's charged.
function planLines(choices, bowls, cents, size, label) {
  const base = Math.floor(cents / bowls);
  let extra = cents - base * bowls;
  const lines = [];
  for (const c of choices) {
    const smoothie = c.group.includes("moothie");
    const what = `${c.name}${smoothie ? ` ${c.group === "Protein smoothies" ? "protein " : ""}smoothie ${size}` : ""} (${label})`;
    for (let i = 0; i < c.qty; i++) lines.push({ label: what, qty: 1, cents: base + (extra-- > 0 ? 1 : 0) });
  }
  return lines;
}

// "2026-12-04" -> "Fri, Dec 4". Plans need 48 hours' notice, so the day can't be before earliestPlanDay().
function pickupDay(value) {
  const first = Date.parse(earliestPlanDay());
  const t = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN;
  if (!(t >= first && t <= first + 8 * 86_400_000)) throw new HttpError("Meal plans need 48 hours' notice. Please choose a pickup day from the list.");
  return new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

export default handler(["POST"], async (req, context) => {
  const body = await readBody(req);
  if (isBot(body)) throw new HttpError("We couldn't send that. Please refresh the page and try again.");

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
  const notes = clean(body.notes, 120);
  const referral = referralCode(body.referral);
  const textMe = body.sms === true || body.sms === "on" || body.sms === "true";
  const size = body.size === "24oz" ? "24oz" : "16oz";
  const start = pickupDay(clean(body.start, 10));
  if (name.length < 2) throw new HttpError("Please enter your name.");
  if (!isPhone(phone)) throw new HttpError("Please enter a phone number so we can reach you.");
  if (email && !isEmail(email)) throw new HttpError("That email address doesn't look right.");
  if (!(await rateLimit("plan", clientIp(req, context), 8, 15))) throw new HttpError("Too many tries from this device. Please try again later.", 429);

  const live = await liveData();
  const cents = plan[billing];
  const period = billing === "mo" ? "4 weeks" : "1 week";

  // " | " separates the fields the counter screen reads, so it can't appear inside one.
  const flat = (s) => s.replace(/\|/g, "/");
  const head = [
    "WEB ORDER", `Pickup Meal plan from ${start}`, flat(name), flat(phone),
    ...(referral ? [`Ref ${referral}`] : []), ...(email ? [`Email ${flat(email)}`] : []), ...(textMe ? ["Text yes"] : []),
    `${body.plan} ${period}, weekly picks`,
  ].join(" | ");
  const lines = planLines(choices, plan.bowls, cents, size, `${body.plan} plan, ${period}`);
  // Ingredient changes must never be cut off: if they don't fit after the customer's details, they go on
  // the second line, where the counter screen also looks.
  let note = notes ? `${head} | ${flat(notes)}` : head;
  if (notes && note.length > NOTE_MAX) { note = head; lines[1].note = `CHANGES | ${flat(notes)}`; }
  note = note.slice(0, NOTE_MAX);

  const base = (process.env.SITE_URL || process.env.URL || new URL(req.url).origin).replace(/\/$/, "");
  const [firstName, ...rest] = name.split(" ");
  const checkout = await createHostedCheckout({
    lines, lv: live, note,
    customer: { firstName, lastName: rest.join(" ") || "-", phoneNumber: phone.replace(/\D/g, ""), ...(email ? { email } : {}) },
    successUrl: `${base}/order-status.html?s=paid&t=plan`,
    failureUrl: `${base}/order-status.html?s=failed&t=plan`,
  });

  const price = `$${(cents / 100).toFixed(2)}`;
  const rows = choices.map((c) => `<li>${c.qty}x ${escapeHtml(c.name)} (${escapeHtml(c.group)})</li>`).join("");
  await sendEmail({
    to: process.env.SHOP_EMAIL,
    subject: `Meal plan payment started: ${name}`,
    html: layout(`${body.plan} meal plan, ${period}`, `<p><b>${escapeHtml(name)}</b> · ${escapeHtml(phone)}${email ? ` · ${escapeHtml(email)}` : ""}<br>
      ${price} before tax · first pickup ${start} · smoothies ${size}${referral ? ` · referral <b>${referral}</b>` : ""}</p><ul>${rows}</ul>
      ${notes ? `<p><b>Changes:</b> ${escapeHtml(notes)}</p>` : ""}
      <p style="color:#5D5968;font-size:12px">Made to order: needs 48 hours. The customer is on Clover's payment page. Once paid it shows on the Orders screen; tap Accept, then Ready when it is made and the customer is notified.</p>`),
  });
  await pushOrder({ title: "Customer paying for a meal plan", message: `${body.plan}, ${period} · ${price} before tax${referral ? ` · ref ${referral}` : ""}. It appears on the Orders screen once paid.`, priority: "default" });

  return json({ ok: true, url: checkout.href });
});

export const config = { path: "/api/plan-order" };
