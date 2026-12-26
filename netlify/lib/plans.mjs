// Meal plans sold online, and referral codes. Prices come from data/pricing.json (the browser's price is
// ignored), the same file the build writes onto meal-plans.html.
import menu from "../../data/menu.json" with { type: "json" };
import pricing from "../../data/pricing.json" with { type: "json" };
import { shopNow, HOURS } from "./util.mjs";

// Amounts are in cents. A week is the bowls at the bowl price; four weeks together save a fixed amount.
const bowlCents = Math.round(pricing.bowlPrice * 100);
export const PLANS = Object.fromEntries(
  Object.entries(pricing.mealPlans).map(([name, { bowls }]) => {
    const wk = bowls * bowlCents;
    return [name, { bowls, wk, mo: wk * 4 - Math.round(pricing.monthlySaving * 100) }];
  }),
);

// Keep in step with CODES in referral.js. Codes are for tracking only: no discount.
export const REFERRALS = ["MARWAN"];
export const referralCode = (v) => {
  const code = String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return REFERRALS.includes(code) ? code : "";
};

// Menu categories offered inside a plan -> label used in the builder.
const GROUPS = { "Power Bowls": "Power bowls", "Meal Prep": "Meal prep", "Açaí Bowls": "Açaí bowls", "Smoothies": "Smoothies", "Protein Shakes": "Protein smoothies" };
const ALLOWED = new Set(menu.categories.filter((c) => GROUPS[c.name]).flatMap((c) => c.items.map((i) => `${GROUPS[c.name]}|${i.name}`)));

// Returns [{ name, group, qty }] if every choice is on the menu, otherwise null.
export function readChoices(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 40) return null;
  const out = new Map();
  for (const c of raw) {
    const key = `${c?.group}|${c?.name}`;
    const qty = Number(c?.qty);
    if (!ALLOWED.has(key) || !Number.isInteger(qty) || qty < 1 || qty > 20) return null;
    out.set(key, { name: c.name, group: c.group, qty: (out.get(key)?.qty || 0) + qty });
  }
  return [...out.values()];
}

// Meal plans need one week's notice. The first possible pickup day is the day 7 days from now, or the
// next day if that moment falls after the shop has closed. Returns "YYYY-MM-DD" in the shop's time zone.
export function earliestPlanDay(now = new Date()) {
  let at = shopNow(new Date(now.getTime() + 7 * 24 * 3_600_000));
  if (at.minutes >= HOURS[at.day][1] * 60) at = shopNow(new Date(now.getTime() + 8 * 24 * 3_600_000));
  return at.dateKey;
}
