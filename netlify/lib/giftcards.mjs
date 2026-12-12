// Gift cards sold and redeemed at the counter. Staff issue a card (amount in, code out), look up a
// balance, and take an amount off when the customer pays at the register. Only a one-way hash of the code
// is stored, so a code can't be read back later: staff copy it onto the card when it is issued.
import { createHash, randomInt } from "node:crypto";
import { kv } from "./store.mjs";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
export const MAX_CENTS = 50_000;

const norm = (code) => String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^PJ/, "");
const keyFor = (code) => createHash("sha256").update("pj-gift:" + norm(code)).digest("hex").slice(0, 32);
const store = () => kv("giftcards");
export const validCode = (code) => norm(code).length === 12;
const pretty = (raw) => `PJ-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;

export async function issue(cents, note = "") {
  if (!Number.isInteger(cents) || cents < 100 || cents > MAX_CENTS) return null;
  const raw = Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  const rec = { balance: cents, issued: cents, at: Date.now(), log: [{ t: Date.now(), type: "issued", cents, note: String(note).slice(0, 60) }] };
  await store().setJSON(keyFor(raw), rec);
  return { code: pretty(raw), balance: cents };
}

export async function lookup(code) {
  if (!validCode(code)) return null;
  const rec = await store().get(keyFor(code));
  return rec ? { balance: rec.balance, issued: rec.issued, log: rec.log.slice(-5) } : null;
}

// Takes `cents` off the card. Returns null if there's no such card or not enough balance.
export async function redeem(code, cents, note = "") {
  if (!validCode(code) || !Number.isInteger(cents) || cents < 1) return null;
  const s = store(), key = keyFor(code);
  const rec = await s.get(key);
  if (!rec || rec.balance < cents) return null;
  rec.balance -= cents;
  rec.log = [...rec.log, { t: Date.now(), type: "redeemed", cents, note: String(note).slice(0, 60) }].slice(-40);
  await s.setJSON(key, rec);
  return { balance: rec.balance };
}
