# Planet Juice website

Static site (no framework). Netlify deploys the repo root from `main`.

## Where things live

| To change | Edit | Then |
|---|---|---|
| Menu items, prices, notes, açaí builder bases/toppings, add-ons | `data/menu.json` | `npm run build` |
| Online price that differs from Clover (power bowls) | `"chargeMenuPrice": true` on the category in `data/menu.json` | `npm test` |
| Phone, address, geo, hours, DoorDash link, service area | `data/site.json` | `npm run build` |
| The free 7-day meal plan (menu items written as `[[item-id]]`) | `data/free-meal-plan.json` | `npm run build` |
| Meal-plan and coaching prices (page, search markup and online charge) | `data/pricing.json` | `npm run build` |
| Header, footer, navigation and icons | `index.html` (copied to every other page) | `npm run build` |
| Open status, rotating banner, phone menu | `header.js` | `npm run build` |
| Cart, pickup checkout and item options (home, menu, build-your-own) | `cart.js`; the drawer markup is in `index.html` | `npm run build`, `npm test` |
| Styles used across pages | `styles.css` (one-page rules stay in that page's `<style>`) | `npm run build` |
| Coaching, packages, FAQ, testimonials (page copy) | `index.html`, `meal-plans.html` | `npm run check` |
| Menu photos (when replacing one, use a new file name: browsers keep images for a week) | `assets/` (name = item `id`, or set `"img"` in the JSON) | `npm run check` |

`npm run build` rewrites everything marked `GENERATED:` in `index.html` and `meal-plans.html` (hours table, footer hours, FAQ hours sentence, add-ons, business and FAQ schema) and regenerates `menu-data.js` (menu data for the cart), `menu.html`, `build-your-own-acai-bowl.html`, `free-meal-plan.html` and `404.html`. Do not hand-edit inside those markers or those generated files.

`npm run check` fails if: generated files are stale, the free meal plan names an item that isn't on the menu, a menu photo is missing or unused, a link or `#anchor` is broken, an image has no alt text, phone/address/DoorDash differ anywhere, meal-plan prices disagree with their schema, or the sitemap is wrong.

Netlify runs both on every deploy (`netlify.toml`). If they fail the deploy fails and the previous site stays live, so a bad edit cannot go public.

## How the pieces connect

```
data/site.json ──► business schema, hours badge + table, footer hours, FAQ hours
data/menu.json ──► menu-data.js ──► cart.js on index.html, menu.html, build-your-own
              ──► menu.html (the printed menu)
              ──► netlify/lib/catalog.mjs (what /api/order will charge)
              └──► build-your-own-acai-bowl.html (bases, toppings, price, signature bowls)
              └──► add-ons row (Pre-Workout shows only under its drink categories)
forms (Netlify) ──► free-call: consultation requests    meal-plan: signup ──► free-meal-plan.html
meal-plans.html ──► /api/plan-order ──► Clover payment page (prices in netlify/lib/plans.mjs)
                 (every form carries the optional referral code; share links as ?ref=MARWAN, codes live in referral.js and netlify/lib/plans.mjs)
```

Run locally: `npm start` then open http://localhost:3000.
