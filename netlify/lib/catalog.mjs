// What can be ordered online. Names, categories, sizes and prices come from data/menu.json
// (the same file the website is built from), so the site and the order function can't drift apart.
// The browser only sends { id, size, qty }; nothing price-related is trusted from the page.
//
// CLOVER maps a menu item id to its item ID in Clover inventory. Items without an entry
// (or whose Clover item is hidden/sold out) go to the POS as a custom line at the menu price.
// A category with "chargeMenuPrice": true in data/menu.json is sold online at the website's price even
// though Clover has its own (in-store) price for it, so those also go through as custom lines.
// Find IDs in Clover Dashboard > Inventory > Items, or GET /v3/merchants/{mId}/items.

import menu from "../../data/menu.json" with { type: "json" };
import { byoProduct } from "./byo.mjs";
import { ingredients } from "./ingredients.mjs";

const byo = byoProduct(menu);

export const CLOVER = {
  // Smoothies
  "strawnana": "D3X4B7PEKPR86",
  "sunset-splash": "WZS0DJCTJ829C",
  "heart-breaker": "YW2VP86D9EGQM",
  "triple-berry": "BCR5AAVNPVTRG",
  "pom-berry-bliss": "CBPRTDWNEG1WR",
  "razzle-dazzle": "6K5HN1R8Q77GJ",
  "mango-mania": "QNYKGYZZPNA4W",
  "banana-bread": "XXDKCQ41M9TWP",
  "green-galaxy": "C4B13DKCZJV3W",
  "avocado-dew": "W83596NCKJ36G",
  // Protein
  "pro-southgate": "NZF0NG7X4WEM0",
  "pro-planet-power": "150EP80T7ZYKE",
  "pro-strawburst": "HH6QCXYTD37PY",
  "pro-pb-lover": "M64KZ2YNYJVA0",
  "pro-pineberry": "5RM6KXNNEQK8M",
  "pro-jamaica": "EKGPQSTMS2Z14",
  "pro-pina-colada": "GY3BJ177NK5N4",
  "pro-mango-muscle": "4FV7CEC6C2572",
  "pro-vegan": "Y70FVP1VCKWFC",
  "pro-berry-bulk": "D0GQPNK55PKW8",
  "pro-dubai-choco": "DGBVVCVJ5R63M",
  "pro-banana-fudge": "EBH0RYV9552NY",
  // Kids
  "kids-strawberry-slush": "WY1W8061EP0KE",
  "kids-chocoberry": "5N9K88QACB8YJ",
  // Acai bowls
  "bowl-planet-acai": "RF55H6KF1DQ4A",
  "bowl-peanut-butter": "W1XJ3ZXMKKXFC",
  // Power bowls
  "bowl-chicken": "P57CXW501DK8G",
  "bowl-steak": "QBGHBB6ADK0FA",
  "bowl-falafel": "4N9EKF8HMSERM",
  "bowl-kafta": "JERJ7T2VDXNSG",
  // Refreshers
  "refresher-blue-razz": "AH7CYTW07ZQAP",
  "refresher-strawberry-melon": "3TPACCFFE0R3E",
  "refresher-cherry-pom": "CMR9RZSFFF454",
  "refresher-strawberry-pom": "J0HES6Q9MPK12",
  "refresher-melon-cherry": "68VAEF29T3NNJ",
  // Cafe
  "cafe-frappuccino": "1YNEVDAK8RQWR",
  "cafe-shaken-pluto": "96GY4G4N1JKBM",
  "cafe-matcha-latte": "BSH4WS4AX2JMY",
  "cafe-matcha-muscle": "7B2XSVSY5ZN1W",
  // Shots
  "shot-daily-reset": "8R3JV16714REJ",
  "shot-beauty": "2V6DPQ7JCHNHT",
  "shot-citrus-fat-burner": "7H38MRF124WD4",
  "shot-golden-halo": "NEF1TJ8XKADJP",
};

export const CATALOG = [];
for (const cat of menu.categories) {
  for (const item of cat.items) {
    const sizes = item.sizes || cat.sizes;
    if (!sizes?.length) continue; // not orderable online
    CATALOG.push({
      id: item.id,
      name: item.name,
      cat: cat.name,
      sizes: sizes.map(([label, dollars]) => [label, Math.round(dollars * 100)]),
      clover: CLOVER[item.id] || null,
      chargeMenuPrice: !!cat.chargeMenuPrice,
      planOnly: !!item.planOnly,
      groups: item.groups || cat.groups || [],
      removable: new Map(ingredients(item.desc).map(([id, name]) => [id, name])),
    });
  }
}

CATALOG.push({
  id: byo.item.id,
  name: byo.item.name,
  cat: byo.item.cat,
  sizes: byo.item.sizes.map(([label, dollars]) => [label, Math.round(dollars * 100)]),
  clover: null,
  chargeMenuPrice: true,
  groups: byo.item.g,
  removable: new Map(),
});

export const BY_ID = new Map(CATALOG.map((p) => [p.id, p]));

// Customization choices (milk swap, add-ons, parfait fruit). Prices are in cents; the browser
// only sends choice ids like "milk:almond" and the server adds up the price itself.
export const OPTIONS = Object.fromEntries(Object.entries({ ...menu.options, ...byo.options }).map(([id, g]) => [id, {
  type: g.type, max: g.max || 0, free: g.free || 0, count: g.count || 0, def: g.default || [],
  choices: new Map((g.choices || []).map(([cid, name, dollars]) => [cid, { name, cents: Math.round(dollars * 100) }])),
}]));

// "remove" is built per item from its description: free choices named "No Banana", and at least
// one ingredient has to stay. Every other group is the same for every item.
function groupFor(prod, gid) {
  if (gid !== "remove") return OPTIONS[gid];
  if (!prod.removable?.size) return null;
  return {
    type: "many", max: prod.removable.size - 1, free: 0, count: 0, def: [],
    choices: new Map([...prod.removable].map(([id, name]) => [id, { name: "No " + name, cents: 0 }])),
  };
}

// Checks the choices sent for one cart line against the groups that product allows.
// Returns { names: [...], cents } or null when the line has no customizations.
// Throws a plain Error (turned into a friendly message by the caller) for anything that doesn't fit.
export function priceOptions(prod, raw) {
  const picked = new Map(); // group -> [choice ids]
  for (const entry of Array.isArray(raw) ? raw.slice(0, 20) : []) {
    const [gid, cid] = String(entry).split(":");
    const g = groupFor(prod, gid);
    if (!g || !prod.groups.includes(gid) || !g.choices.has(cid)) throw new Error("bad option");
    const list = picked.get(gid) || [];
    if (list.includes(cid)) throw new Error("duplicate option");
    picked.set(gid, [...list, cid]);
  }
  const names = [];
  let cents = 0;
  for (const gid of prod.groups) {
    const g = groupFor(prod, gid);
    if (!g) continue; // "take out" on an item with nothing to take out
    let ids = picked.get(gid) || [];
    if (g.type === "pick") ids = ids.length ? ids : g.def; // fruit: default pair when none sent
    if (g.type === "pick" && ids.length !== g.count) throw new Error("wrong number of choices");
    if (g.type === "one" && ids.length > 1) throw new Error("only one choice allowed");
    if (g.type === "many" && g.max && ids.length > g.max) throw new Error("too many choices");
    ids.forEach((cid, n) => {
      const c = g.choices.get(cid);
      if (g.type === "one" && c.cents === 0) return; // the plain, as-listed choice
      names.push(c.name);
      if (n >= g.free) cents += c.cents; // e.g. the first 4 build-your-own toppings are included
    });
  }
  return names.length ? { names, cents } : null;
}
