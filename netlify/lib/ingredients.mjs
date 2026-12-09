// Ingredients a customer may take out of a drink or bowl, read from the item's description
// ("Strawberry · Banana · Granola · Honey"). The website and the order function both use this,
// so the "No Banana" choices the page offers are exactly the ones the server accepts.
// Items with fewer than two removable ingredients get no "take out" group (nothing would be left).
const keep = (s) => !/protein|^your choice|^milk$|^add /i.test(s);
const slugOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function ingredients(desc) {
  const seen = new Set();
  const list = [];
  for (const part of String(desc || "").split("·").map((s) => s.trim()).filter(Boolean)) {
    const id = slugOf(part);
    if (!id || seen.has(id) || !keep(part)) continue;
    seen.add(id);
    list.push([id, part.charAt(0).toUpperCase() + part.slice(1)]);
  }
  return list.length >= 2 ? list : [];
}
