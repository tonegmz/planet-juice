# Owner to-do list

Only things that need your accounts, decisions or real-world details. Updated 2026-12-05.

## Pricing decisions
- **Meal plans cost more per bowl than the menu.** Plans work out to $12 a bowl ($11.25 monthly); power and açaí bowls are $9.99. Change the prices (`data/pricing.json`) or say what plan bowls include.
- **Coaching prices clash.** Online coaching is from $199 a month, but the top annual plan is $497 a year.
- **Meal prep at $11.99.** Requested, not applied: decide which items. The Caesar salad, burrito, rice wrap, parfait and shrimp bowl are not linked to Clover, so they charge the website price. The other four power bowls charge Clover's price, so change those in Clover first.

## Please confirm
- **Testimonials** are real and you have permission, and "500+ clients coached" is accurate. "Ewah" was changed to "Moses" inside two quotes.
- **Free meal plan**: have Moses approve the food choices and disclaimer (`data/free-meal-plan.json`).
- **Meal prep macros**, and the Kafta and Shrimp bowl macros, are estimates (`data/menu.json`).
- **Planet Picks** are not on your menu board. Keep or remove?
- **Annual coaching plans**: $149, $297 and $497 were switched from per month to per year, keeping the amounts.
- **Build-your-own açaí bowl**: $9.99 with up to 4 free toppings, then $0.75 each, was read from your menu board.
- **Service area**: Southgate, Wyandotte, Taylor, Allen Park, Trenton (`data/site.json`).
- **Customize options** (milk swaps, add-ons, pre-workout, parfait fruit) match what you offer.

## Accounts and setup
- **Netlify has two projects building this repository.** Find the one with `planetjuice.shop`; check the other before removing it.
- **Netlify forms** (`free-call`, `meal-plan`): make sure each has an email notification.
- **Clover token name**: the code reads `CLOVER_REST_TOKEN`; your local `.env` has `CLOVER_API_TOKEN`. Check which name Netlify uses.
- **Clover items**: add the meal prep items and shrimp bowl to inventory, then add their IDs in `netlify/lib/catalog.mjs`. Extras (milk, add-ons, pre-workout) also aren't mapped to Clover modifiers; they appear in the item name.
- **Google Search Console**: verify `planetjuice.shop` and submit `sitemap.xml`. Import into Bing Webmaster Tools.
- **Google Business Profile**: claim it (Smoothie shop, Juice shop, Personal trainer) with hours, photos, menu and website.
- **Listings**: same name, address and phone on Yelp, Apple Business Connect, Bing Places, Facebook and DoorDash.
- **Primary domain**: pick bare or `www` in Netlify and redirect the other. The site uses the bare domain.

## Send when you have it
- Moses's certifications, experience, photo and short story (for a trainer bio).
- Your Google review link, for a "Leave a review" button.
- Before and after results, with written permission.
- Choice of analytics (GA4, Plausible or none), and an email service if the free plan should also be emailed.
