// Everything the site sells online, in one place. The browser only sends { id, size, qty };
// names and prices are decided here (and by Clover), never trusted from the page.
//
// `clover` is the item ID in Clover inventory (null = not matched yet, so it goes to the
// POS as a custom line at the price below). Fix a match by editing the ID.
// Find IDs in Clover Dashboard > Inventory > Items, or GET /v3/merchants/{mId}/items.

const SMOOTHIE = [["16oz", 799], ["24oz", 899]];
const PROTEIN = [["16oz", 899], ["24oz", 999]];
const BOWL = [["Regular", 999]];

export const CATALOG = [
  // Smoothies
  { id: "strawnana", name: "Strawnana", sizes: SMOOTHIE, clover: "D3X4B7PEKPR86" },
  { id: "planet-paradise", name: "Planet Paradise", sizes: SMOOTHIE, clover: null },
  { id: "sunset-splash", name: "Sunset Splash", sizes: SMOOTHIE, clover: "WZS0DJCTJ829C" },
  { id: "heart-breaker", name: "Heart Breaker", sizes: SMOOTHIE, clover: "YW2VP86D9EGQM" },
  { id: "triple-berry", name: "Triple Berry", sizes: SMOOTHIE, clover: "BCR5AAVNPVTRG" },
  { id: "pom-berry-bliss", name: "Pom Berry Bliss", sizes: SMOOTHIE, clover: "CBPRTDWNEG1WR" },
  { id: "razzle-dazzle", name: "Razzle Dazzle", sizes: SMOOTHIE, clover: "6K5HN1R8Q77GJ" },
  { id: "mango-mania", name: "Mango Mania", sizes: SMOOTHIE, clover: "QNYKGYZZPNA4W" },
  { id: "pb-berry", name: "PB Berry", sizes: SMOOTHIE, clover: null },
  { id: "banana-bread", name: "Banana Bread", sizes: SMOOTHIE, clover: "XXDKCQ41M9TWP" },
  { id: "green-galaxy", name: "Green Galaxy", sizes: SMOOTHIE, clover: "C4B13DKCZJV3W" },
  { id: "avocado-dew", name: "Avocado Dew", sizes: SMOOTHIE, clover: "W83596NCKJ36G" },
  // Protein smoothies
  { id: "pro-southgate-bliss", name: "Southgate Bliss", sizes: PROTEIN, clover: "NZF0NG7X4WEM0" },
  { id: "pro-planet-power", name: "Planet Power", sizes: PROTEIN, clover: "150EP80T7ZYKE" },
  { id: "pro-straw-burst", name: "Straw Burst", sizes: PROTEIN, clover: "HH6QCXYTD37PY" },
  { id: "pro-pb-lover", name: "PB Lover", sizes: PROTEIN, clover: "M64KZ2YNYJVA0" },
  { id: "pro-blue-pineapple", name: "Blue Pineapple", sizes: PROTEIN, clover: null },
  { id: "pro-pina-colada", name: "Piña Colada", sizes: PROTEIN, clover: "GY3BJ177NK5N4" },
  { id: "pro-mango-muscle", name: "Mango Muscle", sizes: PROTEIN, clover: "4FV7CEC6C2572" },
  { id: "pro-jamaican", name: "Jamaican", sizes: PROTEIN, clover: "EKGPQSTMS2Z14" },
  { id: "pro-dubai-choco-power", name: "Dubai Choco Power", sizes: PROTEIN, clover: "DGBVVCVJ5R63M" },
  { id: "pro-banana-fudge", name: "Banana Fudge", sizes: PROTEIN, clover: "EBH0RYV9552NY" },
  // Planet Picks
  { id: "pick-planet-caramel", name: "Planet Caramel", sizes: SMOOTHIE, clover: null },
  { id: "pick-meteor-shower", name: "Meteor Shower", sizes: SMOOTHIE, clover: null },
  { id: "pick-mango-pom", name: "Mango Pom", sizes: SMOOTHIE, clover: null },
  { id: "pick-paradise-juice", name: "Paradise Juice Blend", sizes: SMOOTHIE, clover: null },
  // Power bowls
  { id: "power-chicken", name: "Chicken Bowl", sizes: BOWL, clover: "P57CXW501DK8G" },
  { id: "power-steak", name: "Steak Bowl", sizes: BOWL, clover: "QBGHBB6ADK0FA" },
  { id: "power-falafel", name: "Falafel Bowl", sizes: BOWL, clover: "4N9EKF8HMSERM" },
  { id: "power-kafta", name: "Kafta Bowl", sizes: BOWL, clover: "JERJ7T2VDXNSG" },
  { id: "power-shrimp", name: "Shrimp Bowl", sizes: BOWL, clover: null },
];

export const BY_ID = new Map(CATALOG.map((p) => [p.id, p]));
