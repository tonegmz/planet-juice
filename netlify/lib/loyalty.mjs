// Planet Rewards: points by phone number, like the loyalty program at the Clover register.
// The customer's phone number is their account. Points are earned on the order total (rate in
// data/loyalty.json) once staff mark a paid web order done, and are redeemed at the counter by staff.
// Phone numbers are never stored: only a one-way hash of the last 10 digits is used as the key.
import { createHash } from "node:crypto";
import config from "../../data/loyalty.json" with { type: "json" };
import { kv } from "./store.mjs";

export const LOYALTY = config;

export const digits = (phone) => String(phone ?? "").replace(/\D/g, "").slice(-10);
const keyFor = (phone) => createHash("sha256").update("pj-loyalty:" + digits(phone)).digest("hex").slice(0, 32);
const empty = () => ({ points: 0, lifetime: 0, orders: {}, redeemed: 0 });
const store = () => kv("loyalty");

export const pointsFor = (cents) => Math.max(0, Math.floor((cents / 100) * config.pointsPerDollar));

export function summary(points) {
  const rewards = Math.floor(points / config.rewardPoints);
  return {
    name: config.name, perDollar: config.pointsPerDollar, points, rewardPoints: config.rewardPoints, rewardValue: config.rewardValue,
    rewardsAvailable: rewards, toNext: config.rewardPoints - (points % config.rewardPoints),
  };
}

async function load(phone) { return { ...empty(), ...((await store().get(keyFor(phone))) || {}) }; }
async function save(phone, rec) { await store().setJSON(keyFor(phone), rec); return rec; }

export async function balance(phone) { return summary((await load(phone)).points); }

// Credits an order once; doing it again for the same order does nothing.
export async function earn(phone, orderId, cents) {
  if (digits(phone).length < 10) return { earned: 0 };
  const rec = await load(phone);
  if (rec.orders[orderId] !== undefined) return { earned: 0, ...summary(rec.points) };
  const pts = pointsFor(cents);
  rec.orders[orderId] = pts; rec.points += pts; rec.lifetime += pts;
  const ids = Object.keys(rec.orders); if (ids.length > 60) for (const id of ids.slice(0, ids.length - 60)) delete rec.orders[id];
  await save(phone, rec);
  return { earned: pts, ...summary(rec.points) };
}

// Takes back the points for an order staff un-did.
export async function revoke(phone, orderId) {
  if (digits(phone).length < 10) return;
  const rec = await load(phone);
  const pts = rec.orders[orderId];
  if (pts === undefined) return;
  delete rec.orders[orderId];
  rec.points = Math.max(0, rec.points - pts); rec.lifetime = Math.max(0, rec.lifetime - pts);
  await save(phone, rec);
}

// Staff redeem one reward at the register. Returns null when there aren't enough points.
export async function redeem(phone) {
  const rec = await load(phone);
  if (rec.points < config.rewardPoints) return null;
  rec.points -= config.rewardPoints; rec.redeemed += 1;
  await save(phone, rec);
  return summary(rec.points);
}
