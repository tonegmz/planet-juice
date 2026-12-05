// Meal plans sold online, and referral codes. Prices come from data/pricing.json (the browser's price is
// ignored), the same file the build writes onto meal-plans.html.
import menu from "../../data/menu.json" with { type: "json" };
import pricing from "../../data/pricing.json" with { type: "json" };

export const PLANS = Object.fromEntries(
  Object.entries(pricing.mealPlans).map(([name, p]) => [name, { bowls: p.bowls, wk: p.week * 100, mo: p.month * 100 }]),
);

// Keep in step with CODES in referral.js. Codes are for tracking only: no discount.
export const REFERRALS = ["MARWAN"];
export const referralCode = (v) => {
  const code = String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return REFERRALS.includes(code) ? code : "";
};

// Menu categories offered inside a plan -> label used in the builder.
const GROUPS = { "Power Bowls": "Power bowls", "Açaí Bowls": "Açaí bowls", "Smoothies": "Smoothies", "Protein": "Protein smoothies" };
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
