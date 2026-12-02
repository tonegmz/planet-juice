// What can be ordered online. Names, categories, sizes and prices come from data/menu.json
// (the same file the website is built from), so the site and the order function can't drift apart.
// The browser only sends { id, size, qty }; nothing price-related is trusted from the page.
//
// CLOVER maps a menu item id to its item ID in Clover inventory. Items without an entry
// (or whose Clover item is hidden/sold out) go to the POS as a custom line at the menu price.
// Find IDs in Clover Dashboard > Inventory > Items, or GET /v3/merchants/{mId}/items.

import menu from "../../data/menu.json" with { type: "json" };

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
    });
  }
}

export const BY_ID = new Map(CATALOG.map((p) => [p.id, p]));
