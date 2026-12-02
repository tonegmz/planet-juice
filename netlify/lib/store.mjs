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
