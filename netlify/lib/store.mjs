// Per-IP rate limiting on Netlify Blobs (built in, free). Set PJ_MEMORY_STORE=1 for local tests.
import { getStore } from "@netlify/blobs";

const memory = new Map();

function limitStore() {
  if (process.env.PJ_MEMORY_STORE === "1") {
    return {
      async get(key) { const v = memory.get(key); return v === undefined ? null : JSON.parse(v); },
      async setJSON(key, value) { memory.set(key, JSON.stringify(value)); },
    };
  }
  return getStore({ name: "ratelimits", consistency: "strong" });
}

// `max` requests per `windowMin` minutes for one IP. If the store is down, let the order through
// rather than turn customers away.
export async function rateLimit(bucket, ip, max = 5, windowMin = 10) {
  try {
    const s = limitStore();
    const slot = Math.floor(Date.now() / (windowMin * 60_000));
    const key = `${bucket}/${ip.replace(/[^\w.:-]/g, "_")}/${slot}`;
    const count = ((await s.get(key, { type: "json" })) || 0) + 1;
    await s.setJSON(key, count);
    return count <= max;
  } catch (err) {
    console.error("rateLimit unavailable", err);
    return true;
  }
}

// Which web orders staff have accepted or finished (one JSON object keyed by Clover order id).
function statusStore() {
  if (process.env.PJ_MEMORY_STORE === "1") {
    return {
      async get(key) { const v = memory.get("status/" + key); return v === undefined ? null : JSON.parse(v); },
      async setJSON(key, value) { memory.set("status/" + key, JSON.stringify(value)); },
    };
  }
  return getStore({ name: "orderstatus", consistency: "strong" });
}

export async function getOrderStatuses() {
  try { return (await statusStore().get("all", { type: "json" })) || {}; } catch { return {}; }
}

export async function setOrderStatus(id, status) {
  const s = statusStore();
  const all = (await s.get("all", { type: "json" })) || {};
  const cutoff = Date.now() - 3 * 86_400_000;
  for (const k of Object.keys(all)) if (all[k].at < cutoff) delete all[k];
  all[id] = { status, at: Date.now() };
  await s.setJSON("all", all);
  return all;
}

// Meal-plan choices, saved under the plan code that appears on the Clover order. Errors are thrown:
// the caller must not take payment for choices that weren't saved.
function planStore() {
  if (process.env.PJ_MEMORY_STORE === "1") {
    return {
      async get(key) { const v = memory.get("plan/" + key); return v === undefined ? null : JSON.parse(v); },
      async setJSON(key, value) { memory.set("plan/" + key, JSON.stringify(value)); },
    };
  }
  return getStore({ name: "mealplans", consistency: "strong" });
}

export const savePlan = (code, details) => planStore().setJSON(code, { ...details, at: Date.now() });

export async function getPlan(code) {
  try { return await planStore().get(code, { type: "json" }); } catch { return null; }
}
