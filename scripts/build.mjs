// Static build: keeps the site's repeated facts in ONE place.
//
//   data/site.json   name, phone, address, geo, hours, DoorDash link, service area
//   data/menu.json   every menu item, price, note, the build-your-own bowl and add-ons
//   data/free-meal-plan.json   the free 7-day plan
//   data/pricing.json   meal-plan and coaching prices
//
// Run `npm run build` after editing any of those (Netlify also runs it on every deploy).
// It rewrites the regions marked  GENERATED:<name>  in index.html and meal-plans.html and
// generates menu-data.js, menu.html, build-your-own-acai-bowl.html, free-meal-plan.html and 404.html.
// `node scripts/build.mjs --check` writes nothing and fails if the files on disk are out of date.
import { writeFileSync } from "node:fs";
import {
  read, json, esc, money, slug, site, menu, BASE, PRODUCTS, OPTIONS, BYO, CATS, NOTES, PRE_CATS, ALIASES,
  hoursJs, hoursTableRows, hoursSentence, footerHours, hoursSpec, imageSize, menuText, exists,
} from "./lib.mjs";
const pricing = json("data/pricing.json");

const CHECK = process.argv.includes("--check");
import { choiceId } from "../netlify/lib/byo.mjs";
import { PLANS } from "../netlify/lib/plans.mjs";
const out = new Map();
const cur = (f) => out.get(f) ?? read(f);
const put = (f, s) => out.set(f, s);
const dims = (src) => imageSize(src);
const DD = site.doordash;
const TEL = site.phone.tel, PHONE = site.phone.display;
const jsonSafe = (o, space) => JSON.stringify(o, null, space).replace(/</g, "\\u003c");
const ld = (o) => '<script type="application/ld+json">\n' + jsonSafe(o) + "\n</script>";

/* ---------- marker helpers ---------- */
function region(text, name, content, { inline = false, js = false } = {}) {
  const [a, b] = js ? [`/* BEGIN GENERATED:${name} */`, `/* END GENERATED:${name} */`] : [`<!-- BEGIN GENERATED:${name} -->`, `<!-- END GENERATED:${name} -->`];
  const re = new RegExp(a.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "[\\s\\S]*?" + b.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), "g");
  if (!re.test(text)) throw new Error(`marker GENERATED:${name} not found`);
  return text.replace(re, () => (inline ? a + content + b : a + "\n" + content + "\n" + b));
}

/* ================= index.html and meal-plans.html ================= */
const byo = menu.byo;
const byoBase = (b) => `assets/${b.img}.webp`;
const business = {
  "@context": "https://schema.org", "@type": ["FoodEstablishment", "HealthClub"], "@id": BASE + "#business",
  name: site.name, url: BASE, hasMenu: BASE + "menu.html",
  geo: { "@type": "GeoCoordinates", latitude: site.geo.latitude, longitude: site.geo.longitude },
  image: BASE + "assets/og-share.jpg", logo: BASE + "assets/logo.png",
  description: "Real-fruit smoothies, açaí bowls, power bowls, fitness coaching and custom meal plans on Eureka Road in Southgate, Michigan.",
  servesCuisine: ["Smoothies", "Juice", "Açaí bowls", "Power bowls"],
  address: { "@type": "PostalAddress", streetAddress: site.address.street, addressLocality: site.address.city, addressRegion: site.address.region, postalCode: site.address.zip, addressCountry: site.address.country },
  hasMap: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(site.address.street).replace(/%20/g, "+")},+${site.address.city},+${site.address.region}+${site.address.zip}`,
  telephone: "+1-" + TEL.slice(2, 5) + "-" + TEL.slice(5, 8) + "-" + TEL.slice(8), priceRange: "$",
  areaServed: site.areaServed.map((n) => ({ "@type": "City", name: n })),
  sameAs: [site.instagram, DD],
  potentialAction: { "@type": "OrderAction", target: { "@type": "EntryPoint", urlTemplate: DD, actionPlatform: ["http://schema.org/DesktopWebPlatform", "http://schema.org/MobileWebPlatform"] } },
  openingHoursSpecification: hoursSpec(),
};

const dataJs = `var DOORDASH_URL = ${JSON.stringify(DD)};
  var TZ = ${JSON.stringify(site.timezone)};
  var HOURS = ${hoursJs()};
  var PRODUCTS = [
${PRODUCTS.map((p) => "    " + jsonSafe(p)).join(",\n")}
  ];
  var OPTIONS = ${jsonSafe(OPTIONS)};
  var NOTES = ${jsonSafe(NOTES, 2).replace(/\n/g, "\n  ")};
  var CATS = ${jsonSafe(CATS)};
  var ALIASES = ${jsonSafe(ALIASES)};
  var BYO = ${jsonSafe({ price: byo.price, free: byo.freeToppings, extra: byo.extraTopping, bases: byo.bases.map(byoBase), item: BYO.item })};`;

const extrasHtml = (() => {
  const n = menu.addons.nutrition, p = menu.addons.preWorkout;
  const pics = p.levels.map((l) => `<figure><img src="assets/${l.img}.webp" alt="" loading="lazy"><figcaption>${esc(l.name)}</figcaption></figure>`).join("");
  const add = `<button class="btn btn-line addon-btn" type="button" data-addons>Add to my drink</button>`;
  return `      <div class="extra" data-extra="addons"><div class="extra-top"><h3>${esc(n.name)}</h3><b>${money(n.price)} each</b></div><p>${esc(n.text)}</p>${add}</div>
      <div class="extra" id="extra-pre" data-cats="${[...PRE_CATS, "All"].join(",")}"><div class="extra-top"><h3>${esc(p.name)}</h3><b>${money(p.price)}</b></div><p>${esc(p.text)}</p><div class="extra-pics">${pics}</div>${add}</div>`;
})();

put("menu-data.js", `// Menu, prices, hours and links for the cart. Generated from data/*.json by npm run build. Do not edit.\n${dataJs.replace(/^  /gm, "")}\n`);

let idx = cur("index.html");
idx = region(idx, "business-jsonld", ld(business));
idx = region(idx, "hours-table", hoursTableRows());
idx = region(idx, "hours-sentence", hoursSentence(), { inline: true });
idx = region(idx, "footer-hours", footerHours(), { inline: true });
idx = region(idx, "extras", extrasHtml);
// Coaching prices come from data/pricing.json.
const coach = pricing.coaching;
const packs = Object.entries(coach.packages);
for (const [name, text] of [
  ["price-class", `$${coach.groupClass} / class`],
  ["price-mealplan", `From $${coach.customMealPlan} / plan`],
  ["price-online", `$${coach.onlineMonthly} / month · $${coach.onlineWeekly} / week`],
  ["price-annual-from", `From $${Math.min(...packs.map(([, p]) => p.price))}`],
  ...packs.map(([n, p]) => [`price-${n}`, `$${p.price}`]),
  ...packs.map(([n, p]) => [`term-${n}`, `/ ${p.months} months`]),
  ["price-faq", `Group classes are $${coach.groupClass}. Online coaching is $${coach.onlineWeekly} a week or $${coach.onlineMonthly} a month. Coaching plans are ${packs.map(([n, p]) => `$${p.price} for ${p.months} months (${n})`).join(", ").replace(/, ([^,]*)$/, " and $1")}.`],
]) idx = region(idx, name, text, { inline: true });
// Smoothie prices in the rotating top bar.
const sizesOf = (name) => menu.categories.find((c) => c.name === name).sizes.map((s) => s[1]);
const [s16, s24] = sizesOf("Smoothies"), [p16, p24] = sizesOf("Protein Shakes");
const more = Math.round((p16 - s16) * 100) / 100;
if (more !== Math.round((p24 - s24) * 100) / 100) throw new Error("data/menu.json: the top bar says protein smoothies cost the same amount more in both sizes");
idx = region(idx, "banner-prices", `Smoothies from ${money(s16)} (16oz) or ${money(s24)} (24oz). Protein smoothies are $${Number.isInteger(more) ? more : more.toFixed(2)} more`, { inline: true });
// FAQPage markup is generated from the visible FAQ so the two can never disagree
const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').trim();
const faq = [...idx.matchAll(/<details[^>]*><summary>(.*?)<svg[\s\S]*?<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map((m) => [strip(m[1]), strip(m[2])]);
if (!faq.length) throw new Error("no FAQ found in index.html");
idx = region(idx, "faq-jsonld", ld({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }));
put("index.html", idx);

let mp = cur("meal-plans.html");
// Icons, top bar, header and footer are written once, in index.html, and copied here with links pointed back at it.
const fromHome = (re, what) => {
  const found = idx.match(re);
  if (!found) throw new Error("index.html: cannot find the " + what);
  return found[0].replace(/class="brand" href="#top"/g, 'class="brand" href="index.html"').replace(/href="#(?!i-|top")/g, 'href="index.html#');
};
const cartHeader = fromHome(/<div class="topbar"[\s\S]*?<\/header>/, "header");
const cartDrawer = [fromHome(/<div class="scrim"[\s\S]*?<\/aside>/, "cart drawer"), fromHome(/<div class="toast"[^>]*><\/div>/, "toast")].join("\n");
const homeHeader = cartHeader
  .replace(/[ \t]*<button[^>]*id="cart-open"[\s\S]*?<\/button>\n/, "") // no cart on the meal-plan pages: plans have their own checkout
  .replace(/<a href="meal-plans\.html">Meals<\/a>/g, '<a href="meal-plans.html" aria-current="page">Meals</a>');
mp = region(mp, "sprite", fromHome(/<svg width="0"[\s\S]*?<\/svg>/, "icons"));
mp = region(mp, "header", homeHeader);
mp = region(mp, "footer", fromHome(/<footer[\s\S]*?<\/footer>/, "footer"));
// Choices offered in the meal-plan builder.
const planGroups = [["Power Bowls", "Power bowls"], ["Meal Prep", "Meal prep"], ["Açaí Bowls", "Açaí bowls"], ["Smoothies", "Smoothies"], ["Protein Shakes", "Protein smoothies"]].map(([cat, label]) => {
  const c = menu.categories.find((x) => x.name === cat);
  if (!c) throw new Error("meal-plan builder: menu category missing: " + cat);
  return { label, items: c.items.map((i) => ({ name: i.name, desc: i.desc || "" })) };
});
mp = region(mp, "plan-options", '<script type="application/json" id="plan-options">' + jsonSafe(planGroups) + "</script>");
// Meal-plan prices follow data/pricing.json (a price per bowl and a monthly saving), worked out in
// netlify/lib/plans.mjs, which the payment function also charges from.
const dollars = (cents) => (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));
for (const [name, p] of Object.entries(PLANS)) {
  const wk = dollars(p.wk), mo = dollars(p.mo), was = dollars(p.wk * 4);
  mp = region(mp, `amt-${name}`, `<div class="amt" data-wk="${wk}" data-mo="${mo}" data-was="${was}"><b>$${wk}</b><span>/ week</span><s class="was" hidden>$${was}</s></div>`, { inline: true });
  mp = region(mp, `bowls-${name}`, `${p.bowls} bowls across five days`, { inline: true });
  mp = region(mp, `pill-${name}`, `<label><input type="radio" name="plan" value="${name}" data-bowls="${p.bowls}"${name === Object.keys(PLANS)[0] ? " checked" : ""}><span>${name} · ${p.bowls} bowls</span></label>`, { inline: true });
  // search-engine markup: the price and bowl count inside this plan's Product entry
  const entry = new RegExp(`"name":"Planet ${name} weekly meal plan"[\\s\\S]*?(?="@type":"Product"|</script>)`);
  if (!entry.test(mp)) throw new Error("meal-plans.html: no Product markup for " + name);
  mp = mp.replace(entry, (t) => t.replace(/"price":"[\d.]+"/g, `"price":"${wk}"`).replace(/\d+ bowls/g, `${p.bowls} bowls`));
}
put("meal-plans.html", mp);

let header = cur("header.js");
header = region(header, "hours", `  var TZ = ${JSON.stringify(site.timezone)};\n  var HOURS = ${hoursJs()};`, { js: true });
put("header.js", header);

/* ================= shell shared by the generated pages (taken from meal-plans.html) ================= */
const shell = cur("meal-plans.html");
const between = (s, a, b) => { const i = s.indexOf(a); const j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error("shell marker missing: " + a); return s.slice(i, j + b.length); };
const style = between(shell, "<style>", "</style>");
const sprite = between(shell, '<svg width="0"', "</svg>");
const top = between(shell, '<div class="topbar"', "</header>").replace(/ aria-current="page"/g, "");
const footer = between(shell, "<footer", "</footer>");
const navScript = '<script src="header.js"></script>';
const fonts = shell.match(/<link rel="preconnect" href="https:\/\/fonts.googleapis.com">[\s\S]*?display=swap">/)[0];

/* Cart scripts for pages that take orders: every .menu-item with data-id gets size, options and Add. */
const orderScript = `<script src="menu-data.js"></script>
<script src="cart.js"></script>
<script src="loyalty.js"></script>
<script>
(function(){
  PJ.$$(".menu-item[data-id]").forEach(function(el){
    var p=PJ.find(el.dataset.id); if(!p||!p.sizes) return;
    el.insertAdjacentHTML("beforeend",'<div class="order">'+PJ.controls(p)+'</div>'); el.classList.add("can-order");
  });
  PJ.bind(document.querySelector("main"));
})();
</script>
<script src="referral.js"></script>`;

function page({ file, title, desc, canonical, robots, extraHead = "", css = "", main, extraScript = "", orders = false }) {
  const og = canonical
    ? `<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${site.name}"><meta property="og:locale" content="en_US">
<meta property="og:url" content="${canonical}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${BASE}assets/og-share.jpg"><meta name="twitter:card" content="summary_large_image">`
    : "";
  put(file, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${robots || "index, follow, max-image-preview:large"}">
<meta name="theme-color" content="#7B5EA7">
${og}
<link rel="icon" type="image/png" href="assets/favicon.png">
<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
${extraHead}
${fonts}
<link rel="stylesheet" href="${file === "404.html" ? "/" : ""}styles.css">
${style.replace("</style>", css + "\n</style>")}
</head>
<body id="top">
${sprite}
${orders ? cartHeader.replace(/ aria-current="page"/g, "") : top}
<main>
${main}
</main>
${footer}${orders ? "\n" + cartDrawer : ""}
${navScript}
${orders ? orderScript + "\n" : ""}${extraScript}
</body>
</html>
`);
}
const crumbs = (name, url) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: site.name, item: BASE }, { "@type": "ListItem", position: 2, name, item: url }] });
const priceText = (p) => (p.sizes ? p.sizes.map((s) => `${s[0]} ${money(s[1])}`).join(" · ") : "Price in store");
const itemCard = (p, { price = true } = {}) => {
  const { w, h } = dims(p.img);
  return `<article class="menu-item" data-id="${p.id}"><img src="${p.img}" alt="${esc(p.name)}" width="${w}" height="${h}" loading="lazy"><div><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p>${p.stats ? `<p class="macros">${esc(p.stats)}</p>` : ""}${price ? `<p class="price">${esc(priceText(p))}</p>` : ""}</div></article>`;
};

const orderCss = `
.menu-item.can-order{flex-wrap:wrap;align-content:flex-start}
.menu-item.can-order>div{flex:1;min-width:0}
.menu-item.can-order>div>.price{display:none}
.menu-item.can-order>.order{flex:0 0 100%;display:flex;flex-direction:column;margin-top:auto}
.order .prod-foot{margin-top:10px}`;

/* ================= menu.html ================= */
let menuSections = "";
const menuLd = [];
for (const c of menu.categories) {
  const items = PRODUCTS.filter((p) => p.cat === c.name);
  menuSections += `<section class="menu-cat" id="${slug(c.name)}"><h2 class="h-display">${esc(c.name)}</h2><p class="lead">${esc(NOTES[c.name] || "Prices for this part of the menu are in store.")}</p>${c.name === "Açaí Bowls" ? `<a class="menu-byo" href="build-your-own-acai-bowl.html#build"><b>Build Your Own Açaí Bowl · ${money(byo.price)}</b><span>Choose a base and up to ${byo.freeToppings} free toppings. Build yours →</span></a>` : ""}<div class="menu-grid">${items.map((p) => itemCard(p)).join("")}</div></section>`;
  menuLd.push({
    "@type": "MenuSection", name: c.name,
    hasMenuItem: items.map((p) => ({
      "@type": "MenuItem", name: p.name, description: p.desc,
      ...(p.sizes ? { offers: p.sizes.map((s) => ({ "@type": "Offer", name: s[0], price: s[1].toFixed(2), priceCurrency: "USD" })) } : {}),
    })),
  });
}
{
  const n = menu.addons.nutrition, p = menu.addons.preWorkout;
  menuSections += `<section class="menu-cat" id="add-ons"><h2 class="h-display">Add-ons</h2><p class="lead">Boost any drink. ${esc(p.name)} goes in ${PRE_CATS.map((c) => c.toLowerCase() === "protein" ? "protein smoothies" : c.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1")}.</p><div class="menu-grid">
<article class="menu-item"><div><h3>${esc(n.name)} · ${money(n.price)} each</h3><p>${esc(n.text)}</p><button class="btn btn-line addon-btn" type="button" data-addons>Add to my drink</button></div></article>
<article class="menu-item"><div><h3>${esc(p.name)} · ${money(p.price)}</h3><p>${p.levels.map((l) => esc(l.name)).join(", ")}. Ask at the counter which one fits your training.</p><button class="btn btn-line addon-btn" type="button" data-addons>Add to my drink</button></div></article></div></section>`;
  menuLd.push({ "@type": "MenuSection", name: "Add-ons", hasMenuItem: [
    { "@type": "MenuItem", name: n.name, offers: { "@type": "Offer", price: n.price.toFixed(2), priceCurrency: "USD" } },
    { "@type": "MenuItem", name: p.name, description: p.levels.map((l) => l.name).join(", "), offers: { "@type": "Offer", price: p.price.toFixed(2), priceCurrency: "USD" } }] });
}
const chips = [...menu.categories.map((c) => c.name), "Add-ons"].map((c) => `<a href="#${slug(c)}">${esc(c)}</a>` + (c === "Meal Prep" ? `<a href="meal-plans.html#customize">Customize your meal plan →</a>` : "")).join("");
const menuCss = `
.menu-hero{padding-block:clamp(48px,7vw,88px)}
.menu-chips{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0 0}
.menu-chips a{padding:9px 14px;border:1.5px solid var(--line);border-radius:999px;font:600 14px/1 var(--body);color:var(--ink);text-decoration:none;background:var(--white)}
.menu-chips a:hover{border-color:var(--purple);color:var(--purple)}
.menu-cat{padding-block:clamp(36px,5vw,64px);border-top:1px solid var(--line);scroll-margin-top:84px}
.menu-cat h2{font-size:clamp(28px,4vw,42px)}
.menu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:20px;margin-top:28px}
.menu-item{display:flex;gap:14px;align-items:flex-start;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--white)}
.menu-item img{width:92px;height:92px;object-fit:contain;border-radius:10px;flex:none;background:var(--white)}
.menu-item h3{margin:0 0 4px;font:700 17px/1.2 var(--body)}
.menu-item p{margin:0 0 6px;color:var(--muted);font-size:14px}
.menu-item .price{color:var(--ink);font-weight:700}
.menu-item .macros{color:var(--purple);font-weight:600;font-size:13px}
.menu-byo{display:flex;flex-direction:column;gap:4px;margin-top:20px;padding:18px 20px;border-radius:16px;background:var(--purple);color:#fff;text-decoration:none}
.menu-byo b{font:800 20px/1.2 var(--display)}.menu-byo span{opacity:.92;font-size:14px}`;
page({
  file: "menu.html",
  title: "Menu | Smoothies, Protein Shakes & Açaí Bowls in Southgate, MI | Planet Juice",
  desc: "The full Planet Juice menu in Southgate, MI: real-fruit smoothies, protein shakes, açaí bowls, power bowls, refreshers, coffee and wellness shots, with prices.",
  canonical: BASE + "menu.html",
  extraHead: ld({ "@context": "https://schema.org", "@type": "Menu", "@id": BASE + "menu.html#menu", url: BASE + "menu.html", name: "Planet Juice menu", inLanguage: "en-US", hasMenuSection: menuLd }) + "\n" + ld(crumbs("Menu", BASE + "menu.html")),
  css: menuCss + orderCss,
  orders: true,
  main: `<section class="section menu-hero mist"><div class="wrap">
<p class="eyebrow">Nutrition bar · ${site.address.city}, ${site.address.region}</p>
<h1 class="h-display">Our full menu</h1>
<p class="lead">Real-fruit smoothies, protein shakes, açaí bowls, power bowls, refreshers and coffee at ${site.address.street} in Southgate, Michigan. Add items below and pay online for pickup, or order at the counter or by phone.</p>
<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:22px">
<a class="btn btn-purple btn-lg" href="menu.html#smoothies">Start your order</a>
<a class="btn btn-line btn-lg" href="tel:${TEL}">Call ${PHONE}</a></div>
<nav class="menu-chips" aria-label="Menu categories">${chips}</nav>
</div></section>
<div class="wrap">${menuSections}</div>`,
});

/* ================= build-your-own-acai-bowl.html ================= */
const bases = byo.bases.map((b, i) => {
  const src = byoBase(b), { w, h } = dims(src);
  return `<label class="opt base"><input type="radio" name="base" value="${esc(b.name)}" data-c="${choiceId(b.name)}"${i === 0 ? " checked" : ""}><img src="${src}" alt="" width="${w}" height="${h}" loading="lazy"><span>${esc(b.name)}</span></label>`;
}).join("");
const toppingsHtml = Object.entries(byo.toppings).map(([g, list]) => `<fieldset class="tgroup"><legend>${esc(g)}</legend>${list.map((t) => `<label class="opt top"><input type="checkbox" name="topping" value="${esc(t)}" data-c="${choiceId(t)}"><span>${esc(t)}</span></label>`).join("")}</fieldset>`).join("");
const signature = PRODUCTS.filter((p) => p.cat === "Açaí Bowls");
const byoCss = `
.byo-focus{background:var(--purple);color:#fff;padding-block:clamp(44px,6vw,80px);scroll-margin-top:84px}
.byo-focus .eyebrow{color:var(--lav-soft)}
.byo-focus h1{color:#fff}
.byo-focus .lead{color:rgba(255,255,255,.92)}
.byo-step{margin-top:36px}
.byo-step h2{display:flex;align-items:center;gap:12px;font:800 clamp(22px,3vw,30px)/1.1 var(--display);margin:0 0 6px;color:#fff}
.byo-step h2 b{display:inline-grid;place-items:center;width:38px;height:38px;border-radius:50%;background:#fff;color:var(--purple);font-size:18px}
.byo-step .lead{margin-top:0}
.byo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:14px;margin-top:16px}
.opt{position:relative;cursor:pointer}
.opt input{position:absolute;opacity:0;inset:0;cursor:pointer;margin:0}
.opt.base{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px 10px 14px;aspect-ratio:1/1;border-radius:18px;background:#fff;color:var(--ink);font:700 14px/1.2 var(--body);text-align:center;box-shadow:0 6px 18px -10px rgba(20,10,40,.45)}
.opt.base img{width:84px;height:84px;object-fit:contain;display:block}
.opt.base:has(input:checked){background:var(--lav-soft);box-shadow:0 0 0 3px var(--ink)}
.opt.base:has(input:checked)::after{content:"\\2713";position:absolute;top:8px;right:8px;width:24px;height:24px;border-radius:50%;background:var(--purple);color:#fff;display:grid;place-items:center;font-size:14px;font-weight:800}
.opt:has(input:focus-visible){outline:3px solid #fff;outline-offset:3px}
.tgroups{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin-top:16px}
.tgroup{border:0;border-radius:18px;padding:16px;margin:0;display:grid;gap:8px;align-content:start;background:#fff;color:var(--ink)}
.tgroup legend{float:left;width:100%;padding:0;margin:0 0 4px;font:800 12px/1 var(--body);letter-spacing:.12em;text-transform:uppercase;color:var(--purple)}
.tgroup legend+*{clear:both}
.opt.top{display:block;padding:11px 12px;border:1.5px solid var(--line);border-radius:10px;font:600 14px/1.2 var(--body);background:#fff}
.opt.top:has(input:checked){border-color:var(--purple);background:var(--lav-soft);box-shadow:0 0 0 2px var(--purple) inset}
.byo-sum{position:sticky;bottom:12px;margin-top:28px;padding:18px;border-radius:18px;background:var(--ink);color:#fff;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;z-index:5}
.byo-sum p{margin:0}.byo-sum .tot{font:800 26px/1 var(--display)}.byo-sum small{opacity:.8;display:block;margin-top:4px}
.byo-sum .btns{display:flex;flex-wrap:wrap;gap:10px}
@media(max-width:560px){.byo-sum{padding:12px;gap:8px;bottom:8px}.byo-sum .tot{font-size:22px}.byo-sum .btns{flex-wrap:nowrap;gap:8px;width:100%}.byo-sum .btn{flex:1;min-height:40px;padding:0 10px;font-size:13.5px}.opt.base{aspect-ratio:auto;min-height:130px}}
.byo-fine{margin:16px 0 0;font-size:14px;color:rgba(255,255,255,.88)}
.byo-more{padding-block:clamp(40px,6vw,72px)}
.byo-more h2{font:800 clamp(22px,3vw,30px)/1.1 var(--display);margin:0}
.menu-item{display:flex;gap:14px;align-items:flex-start;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--white)}
.menu-item img{width:92px;height:92px;object-fit:contain;border-radius:10px;flex:none;background:var(--white)}
.menu-item h3{margin:0 0 4px;font:700 17px/1.2 var(--body)}.menu-item p{margin:0 0 4px;color:var(--muted);font-size:14px}
.menu-item .price{color:var(--ink);font-weight:700}
.menu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;margin-top:16px}`;
const byoJs = `<script>
(function(){
  var P=${byo.price},FREE=${byo.freeToppings},EX=${byo.extraTopping};
  var tot=document.getElementById("tot"),note=document.getElementById("note"),add=document.getElementById("byo-add");
  function checked(name){return [].slice.call(document.querySelectorAll("input[name="+name+"]:checked"))}
  function state(){
    var b=checked("base")[0], t=checked("topping");
    var extra=Math.max(0,t.length-FREE);
    tot.textContent="$"+(P+extra*EX).toFixed(2);
    note.textContent=(b?b.value:"Pick a base")+" · "+t.length+" topping"+(t.length===1?"":"s")+(t.length<=FREE?" ("+(FREE-t.length)+" free left)":" ("+extra+" extra at $"+EX.toFixed(2)+")");
  }
  document.addEventListener("change",state); state();
  add.addEventListener("click",function(e){
    var b=checked("base")[0]; if(!b) return;
    var ids=["byo-base:"+b.dataset.c].concat(checked("topping").map(function(x){return "byo-topping:"+x.dataset.c}));
    PJ.add(BYO.item,0,PJ.optInfo(BYO.item,ids)); PJ.open(e);
  });
})();
</script>`;
const byoUrl = BASE + "build-your-own-acai-bowl.html";
page({
  file: "build-your-own-acai-bowl.html",
  title: "Build Your Own Açaí Bowl | Southgate, MI | Planet Juice",
  desc: `Build your own açaí bowl at Planet Juice in Southgate, MI: choose a ${byo.bases.map((b) => b.name.toLowerCase()).slice(0, -1).join(", ")} or ${byo.bases[byo.bases.length - 1].name.toLowerCase()} base and up to ${byo.freeToppings} free toppings for ${money(byo.price)}.`,
  canonical: byoUrl,
  extraHead: ld({ "@context": "https://schema.org", "@type": "MenuItem", "@id": byoUrl + "#bowl", name: "Build Your Own Açaí Bowl", description: `Choose a base (${byo.bases.map((b) => b.name).join(", ")}) and up to ${byo.freeToppings} free toppings. Extra toppings ${money(byo.extraTopping)} each.`, image: BASE + signature[1].img, offers: { "@type": "Offer", price: byo.price.toFixed(2), priceCurrency: "USD" } }) + "\n" + ld(crumbs("Build Your Own Açaí Bowl", byoUrl)),
  css: byoCss + orderCss, extraScript: byoJs, orders: true,
  main: `<section class="byo-focus" id="build"><div class="wrap">
<p class="eyebrow">Açaí bar · ${site.address.city}, ${site.address.region}</p>
<h1 class="h-display">Build your own açaí bowl</h1>
<p class="lead">Pick a base, add up to ${byo.freeToppings} toppings free, and it's ${money(byo.price)}. Extra toppings are ${money(byo.extraTopping)} each. Pay online and pick up on Eureka Road, or order at the counter.</p>
<div class="byo-step"><h2><b>1</b>Choose a base</h2><p class="lead">Pick one.</p><div class="byo-grid" role="radiogroup" aria-label="Base">${bases}</div></div>
<div class="byo-step"><h2><b>2</b>Choose your toppings</h2><p class="lead">Up to ${byo.freeToppings} free toppings. Extra toppings ${money(byo.extraTopping)} each.</p><div class="tgroups">${toppingsHtml}</div></div>
<div class="byo-sum" id="sum"><div><p class="tot" id="tot">${money(byo.price)}</p><small id="note"></small></div>
<div class="btns"><button class="btn btn-white" type="button" id="byo-add">Add to cart</button></div></div>
<p class="byo-fine">Add your bowl to the cart, then pay online and pick it up at ${site.address.street}.</p>
</div></section>
<section class="byo-more"><div class="wrap">
<h2>Or choose one of our options</h2><p class="lead" style="margin-top:6px">Every signature açaí bowl is ${money(byo.price)}.</p><div class="menu-grid">${signature.map((p) => itemCard(p, { price: false })).join("")}</div>
<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:28px"><a class="btn btn-line btn-lg" href="tel:${TEL}">Call ${PHONE}</a><a class="btn btn-line btn-lg" href="menu.html">See the full menu</a></div>
</div></section>`,
});

/* ================= free-meal-plan.html ================= */
const days = json("data/free-meal-plan.json").days.map(([day, ...meals]) => [day, ...meals.map((m) => menuText(m, `data/free-meal-plan.json ${day}`))]);
const dayHtml = days.map((d) => `<article class="mp-day"><h3>${esc(d[0])}</h3><dl><dt>Breakfast</dt><dd>${esc(d[1])}</dd><dt>Lunch</dt><dd>${esc(d[2])}</dd><dt>Snack</dt><dd>${esc(d[3])}</dd><dt>Dinner</dt><dd>${esc(d[4])}</dd></dl></article>`).join("");
page({
  file: "free-meal-plan.html",
  title: "Your 7-Day Starter Meal Plan | Planet Juice",
  desc: "A free 7-day starter meal plan from Planet Juice in Southgate, MI.",
  robots: "noindex, follow",
  css: `
.mp-day{border:1px solid var(--line);border-radius:14px;padding:18px;background:var(--white);break-inside:avoid}
.mp-day h3{margin:0 0 8px;font:800 20px/1.1 var(--display);color:var(--purple)}
.mp-day dl{margin:0;display:grid;grid-template-columns:90px 1fr;gap:6px 10px;font-size:15px}
.mp-day dt{font-weight:700}.mp-day dd{margin:0;color:var(--muted)}
.mp-days{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-top:28px}
.mp-notes{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-top:28px}
.mp-notes div{background:var(--mist);border-radius:14px;padding:18px}
.mp-notes h3{margin:0 0 8px;font:700 17px/1.2 var(--body)}.mp-notes ul{margin:0;padding-left:18px;color:var(--muted)}
@media print{.topbar,.header,.footer,.no-print{display:none!important}.section{padding-block:16px}body{font-size:13px}}`,
  main: `<section class="section"><div class="wrap">
<p class="eyebrow">Free download</p>
<h1 class="h-display">Your 7-day starter meal plan</h1>
<p class="lead">One simple week of meals built around Planet Juice favorites and easy home meals. Swap days around, repeat what you like, and use it as a starting point.</p>
<p class="no-print" style="margin-top:18px;display:flex;flex-wrap:wrap;gap:12px"><button class="btn btn-purple btn-lg" type="button" onclick="window.print()">Print or save as PDF</button><a class="btn btn-line btn-lg" href="menu.html">See the full menu</a></p>
<div class="mp-days">${dayHtml}</div>
<div class="mp-notes">
<div><h3>How to use it</h3><ul><li>Drink water through the day.</li><li>Build each meal around a protein, a vegetable and a carb you enjoy.</li><li>Prep proteins and rice once and reuse them for several meals.</li><li>Protein smoothies on our menu are about 400 calories with about 40 to 47g of protein, so they work as a meal or a post-workout refuel.</li></ul></div>
<div><h3>Easy swaps</h3><ul><li>Any bowl protein for another: chicken, steak, kafta, shrimp or falafel.</li><li>Almond or oat milk in any smoothie.</li><li>Fruit, yogurt or nuts for any snack.</li></ul></div>
<div><h3>Good to know</h3><ul><li>This is a general starting guide, not medical advice. If you have a health condition, allergy or take medication, check with your doctor first.</li><li>Portions depend on your goal. That's what a custom plan is for.</li></ul></div>
</div>
<div class="no-print" style="margin-top:36px;padding:24px;border-radius:16px;background:var(--mist)">
<h2 class="h-display" style="font-size:clamp(24px,3.4vw,34px)">Want a plan built for you?</h2>
<p class="lead">Book a free 15-minute consultation, or get ready-made bowls every week.</p>
<p style="margin-top:16px;display:flex;flex-wrap:wrap;gap:12px"><a class="btn btn-purple btn-lg" href="consultation.html">Book a Free Consultation</a><a class="btn btn-line btn-lg" href="meal-plans.html">See weekly bowl plans</a></p></div>
</div></section>`,
});

/* ================= consultation.html (the intake form) ================= */
// The form keeps the Netlify name "free-call" so existing email notifications keep working.
const chip = (type, name, value, label = value, attrs = "") => `<label><input type="${type}" name="${name}" value="${value}"${attrs}><span>${label}</span></label>`;
const group = (legend, name, values, type = "radio") => `<fieldset class="goal-set"><legend>${legend}</legend><div class="goals">${values.map((v) => { const [value, label = value] = [].concat(v); return chip(type, name, value, label, type === "radio" ? " required" : ""); }).join("")}</div></fieldset>`;
const field = (id, name, label, attrs = "") => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${name}"${attrs}></div>`;
const intakeForm = `<form class="book-form intake" name="free-call" method="POST" data-netlify="true" netlify-honeypot="company" id="intake">
<input type="hidden" name="form-name" value="free-call"><input type="hidden" name="plan" id="plan-field" value="">
<p class="sr"><label>Company <input name="company" tabindex="-1" autocomplete="off"></label></p>
<p class="plan-chip" id="plan-chip" hidden></p>
${group("What are you looking for?", "looking_for", ["Workout plan", "Diet plan", ["Both", "Both"], "Group classes"])}
${group("What's your main goal?", "goal", ["Lose weight", "Build muscle", "Eat better", "Get fitter"])}
<div data-show="plan">
${group("When do you want to reach it?", "timeframe", ["1 month", "3 months", "6 months", "12 months", "Not sure"])}
<div class="row3">
${field("in-ft", "height_ft", "Height (feet)", ' type="number" inputmode="numeric" min="3" max="8" required')}
${field("in-in", "height_in", "Inches", ' type="number" inputmode="numeric" min="0" max="11" required')}
${field("in-lb", "weight_lbs", "Weight (lbs)", ' type="number" inputmode="numeric" min="60" max="700" required')}
</div></div>
<div data-show="workout">
${group("How many days a week can you work out?", "days_per_week", ["1", "2", "3", "4", "5", "6", "7"])}
${group("How long is each workout?", "workout_length", ["30 minutes", "45 minutes", "1 hour", "Over 1 hour"])}
${group("Where do you work out?", "workout_location", ["Gym", "Home", ["Both", "Gym and home"]])}
<div data-show="home">
${group("What equipment do you have at home?", "equipment", ["None", "Dumbbells", "Resistance bands", "Barbell and plates", "Bench", "Pull-up bar", "Kettlebells", "Cardio machine"], "checkbox")}
${field("in-other", "equipment_other", "Other equipment (optional)", ' maxlength="120"')}
</div></div>
<div data-show="diet">
${field("in-food", "food_notes", "Allergies or foods you avoid (optional)", ' maxlength="200"')}
</div>
${field("bc-name", "name", "Name", ' placeholder="Your name" autocomplete="name" maxlength="80" required')}
${field("bc-contact", "contact", "Phone or email", ' placeholder="(734) 555-0100 or you@email.com" maxlength="120" required')}
<div class="field"><label for="bc-ref">Referral code (optional)</label><input id="bc-ref" name="referral" maxlength="20" autocapitalize="characters" autocomplete="off"><p class="ref-note" role="status" hidden></p></div>
<button class="btn btn-purple btn-lg btn-block" type="submit">Request My Free Consultation</button>
<p class="fineprint">We'll reach out within one business day, by phone or email, whichever you entered.</p>
<p class="form-msg" role="status" id="call-msg" hidden></p>
</form>`;
const intakeJs = `<script>
(function(){
  var form = document.getElementById("intake"), msg = document.getElementById("call-msg");
  var all = function(sel){ return Array.prototype.slice.call(form.querySelectorAll(sel)); };
  var picked = function(name){ var r = form.querySelector('input[name="'+name+'"]:checked'); return r ? r.value : ""; };
  var equipment = function(){ return all('input[name="equipment"]:checked').map(function(c){ return c.value; }); };
  /* show only the questions that apply; hidden ones are disabled so they are neither required nor sent */
  function update(){
    var want = picked("looking_for"), where = picked("workout_location");
    var on = { plan: want !== "" && want !== "Group classes", workout: want === "Workout plan" || want === "Both", diet: want === "Diet plan" || want === "Both" };
    on.home = on.workout && (where === "Home" || where === "Gym and home");
    all("[data-show]").forEach(function(el){ el.hidden = !on[el.dataset.show]; });
    all("[data-show] input").forEach(function(i){ i.disabled = !!i.closest("[data-show][hidden]"); });
    var first = form.querySelector('input[name="equipment"]');
    first.setCustomValidity(on.home && !equipment().length ? "Pick your equipment, or choose None." : "");
  }
  form.addEventListener("change", update);

  /* a plan button elsewhere on the site fills in what we already know */
  var PLANS = { Starter: ["Starter", "", "3 months", "Starter includes one plan: diet or workout."], Elite: ["Elite", "Both", "6 months"], Champion: ["Champion", "Both", "12 months"], online: ["Online coaching", "Both"], group: ["Group training", "Group classes"] };
  var key = new URLSearchParams(location.search).get("plan");
  var plan = Object.prototype.hasOwnProperty.call(PLANS, key) ? PLANS[key] : null;
  function prefill(){
    if(!plan) return;
    all("input[type=radio]").forEach(function(r){ if((r.name === "looking_for" && r.value === plan[1]) || (r.name === "timeframe" && r.value === plan[2])) r.checked = true; });
  }
  if(plan){
    document.getElementById("plan-field").value = plan[0];
    var chip = document.getElementById("plan-chip"); chip.textContent = "Interested in: " + plan[0] + (plan[3] ? ". " + plan[3] : ""); chip.hidden = false;
  }
  prefill(); update();

  form.addEventListener("submit", function(e){
    e.preventDefault();
    var btn = form.querySelector("[type=submit]"), label = btn.textContent;
    btn.disabled = true; btn.textContent = "Sending…"; msg.hidden = true;
    var data = new URLSearchParams(new FormData(form));
    if(data.has("equipment")){ data.set("equipment", equipment().join(", ")); }
    fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: data.toString() })
      .then(function(r){ if(!r.ok) throw new Error(r.status); msg.textContent = "Got it. We'll reach out within one business day."; form.reset(); prefill(); update(); })
      .catch(function(){ msg.textContent = "We couldn't send that just now. Please call us at ${PHONE} or try again."; })
      .then(function(){ msg.hidden = false; btn.disabled = false; btn.textContent = label; });
  });
})();
</script>
<script src="referral.js"></script>`;
page({
  file: "consultation.html",
  title: "Request a Free Consultation | Planet Juice, Southgate MI",
  desc: "Request a free consultation with Planet Juice in Southgate, MI. Tell us your goal and whether you want a workout plan, a diet plan, both or group classes.",
  canonical: BASE + "consultation.html",
  css: `
.intake-wrap{max-width:640px}
.intake{margin-top:28px}
.intake [hidden]{display:none}
.intake .plan-chip{color:#fff}
.intake .row3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}`,
  extraScript: intakeJs,
  main: `<section class="section"><div class="wrap intake-wrap">
<p class="eyebrow">Free consultation</p>
<h1 class="h-display">Request a free consultation</h1>
<p class="lead">A few quick questions so we come prepared. You'll only be asked what applies to you.</p>
${intakeForm}
</div></section>`,
});

/* ================= 404.html ================= */
page({
  file: "404.html",
  title: "Page not found | Planet Juice",
  desc: "That page doesn't exist. Head back to the Planet Juice homepage.",
  robots: "noindex, follow",
  extraHead: '<base href="/">',
  main: `<section class="section"><div class="wrap center" style="text-align:center">
<p class="eyebrow">404</p><h1 class="h-display">That page isn't on our menu.</h1>
<p class="lead" style="margin-inline:auto">Let's get you back to something good.</p>
<p style="margin-top:22px;display:flex;flex-wrap:wrap;gap:12px;justify-content:center"><a class="btn btn-purple btn-lg" href="index.html">Go to the homepage</a><a class="btn btn-line btn-lg" href="menu.html">See the menu</a></p>
</div></section>`,
});

/* ---------- write (or verify) ---------- */
const stale = [];
for (const [f, s] of out) {
  if (exists(f) && read(f) === s) continue;
  if (CHECK) stale.push(f); else { writeFileSync(new URL("../" + f, import.meta.url), s); console.log("wrote", f); }
}
if (CHECK) {
  if (stale.length) { console.error("✗ generated files are out of date: " + stale.join(", ") + "\n  run: npm run build"); process.exit(1); }
  console.log("✓ generated files are up to date");
}
