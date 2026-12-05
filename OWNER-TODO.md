# Owner to-do list

Only things that need your accounts, decisions or real-world details. Updated 2026-12-05.

## Check first
These need a real order on `planetjuice.shop`. Stop at the payment page; there is no need to pay.
- **Bowl order**: a Chicken Bowl pickup order should show $11.99 before tax.
- **Weekly plan order**: the Build plan for one week should show $180 before tax.
- **Build-your-own bowl**: order one with six toppings. It should show $11.49 before tax, with every topping listed in Clover.

## Pricing decisions
- **Meal plan bowl price.** Plans work out to $12 a bowl ($11.25 monthly). Online power bowls are $11.99, so a weekly plan is a cent more per bowl, and açaí bowls that can be swapped in are $9.99. Change `data/pricing.json` or say what the plan adds.
- **Coaching prices clash.** Online coaching is from $199 a month, but the top annual plan is $497 a year.
- **In-store vs online bowl price.** The website charges $11.99 for the five power bowls and the three meal prep meals (parfait $6.99). Clover still has $9.99 in store, and DoorDash prices are set separately.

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
- **Clover items**: add the meal prep items and shrimp bowl to inventory, if you want them tracked there, then add their IDs in `netlify/lib/catalog.mjs`. Extras (milk, add-ons, pre-workout) also aren't mapped to Clover modifiers; they appear in the item name.
- **Google Search Console**: verify `planetjuice.shop` and submit `sitemap.xml`. Import into Bing Webmaster Tools.
- **Google Business Profile**: claim it (Smoothie shop, Juice shop, Personal trainer) with hours, photos, menu and website.
- **Listings**: same name, address and phone on Yelp, Apple Business Connect, Bing Places, Facebook and DoorDash.
- **Primary domain**: pick bare or `www` in Netlify and redirect the other. The site uses the bare domain.

## Send when you have it
- A new Grilled Chicken Lean Burrito photo, if you have one. The old one was cut off, so the bottom of the plate on the site is retouched.
- Moses's certifications, experience, photo and short story (for a trainer bio).
- Your Google review link, for a "Leave a review" button.
- Before and after results, with written permission.
- Choice of analytics (GA4, Plausible or none), and an email service if the free plan should also be emailed.
