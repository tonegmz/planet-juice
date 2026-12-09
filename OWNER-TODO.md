# Owner to-do list

Only things that need your accounts, decisions or real-world details. Updated 2026-12-05.

## Check first
These need a real order on `planetjuice.shop`. Stop at the payment page; there is no need to pay.
- **Bowl order**: a Grilled Chicken & Rice pickup order should show $11.99 before tax.
- **Weekly plan order**: the Build plan for one week should show $179.85 before tax.
- **Build-your-own bowl**: order one with six toppings. It should show $11.49 before tax, with every topping listed in Clover.

## Pricing decisions
- **In-store vs online bowl price.** The website charges $11.99 for the five power bowls and the three meal prep meals (parfait $6.99). Clover still has $9.99 in store, and DoorDash prices are set separately.

## Please confirm
- **Egg & Potato Bowl** was added under Meal Prep at $8.99 (placeholder) with no calorie/protein numbers. Set the real price in `data/menu.json` and add the macros if you want them shown.
- **Planet Rewards (loyalty)**: 1 point per $1 spent, 100 points = $5 off (placeholders, edit `data/loyalty.json`). Customers type their phone number at checkout to see their points. Points are credited when staff tap **Done / picked up** on a paid order on the counter screen (`/orders`), and staff redeem a reward from the **Planet Rewards** box on that screen, then take $5 off at the register. Online discounts aren't built yet. This is separate from Clover's own loyalty app, so points do not sync with it.
- **Emails**: the shop gets an email when a customer starts paying (orders and meal plans), and the customer gets a confirmation when staff tap **Accept** on a paid order (only if they typed an email). Setup is in the section below.
- **Bowl names** now read Grilled Chicken & Rice, Grilled Steak & Rice, Falafel & Rice, Beef Kafta & Rice and Grilled Shrimp & Rice. Açaí bowl names were left alone.
- **Testimonials** are real and you have permission, and "500+ clients coached" is accurate. "Ewah" was changed to "Moses" inside two quotes. Online coaching was removed, but some reviewers are listed in other states (Atlanta, Houston, Cleveland).
- **Free meal plan**: have Moses approve the food choices and disclaimer (`data/free-meal-plan.json`).
- **Meal prep macros**, and the Kafta and Shrimp bowl macros, are estimates (`data/menu.json`).
- **Annual coaching plans**: $149, $297 and $497 were switched from per month to per year, keeping the amounts.
- **Build-your-own açaí bowl**: $9.99 with up to 4 free toppings, then $0.75 each, was read from your menu board.
- **Service area**: Southgate, Wyandotte, Taylor, Allen Park, Trenton (`data/site.json`).
- **New customizer prices** (placeholders, please set): extra fruit/extras on smoothies $0.99 each, extra bowl toppings $0.75 each (matches build-your-own), power bowl extras (extra protein $4.00; avocado, extra veg, extra rice $1.50). Edit `options` in `data/menu.json`, then `npm run build`. Taking an ingredient out is free and is read from each item's description.
- **Customize options** (milk swaps, add-ons, pre-workout, parfait fruit) match what you offer.

## Accounts and setup
- **Email (Resend)**: 1) Make a free account at resend.com. 2) Domains > Add Domain > `planetjuice.shop`, then add the DNS records it shows at wherever the domain is registered, and click Verify. 3) API Keys > Create API Key (sending access) and copy it. 4) In Netlify > Project configuration > Environment variables add `RESEND_API_KEY` (the key), `EMAIL_FROM` (`Planet Juice <hello@planetjuice.shop>`) and `SHOP_EMAIL` (the inbox that should get order alerts). 5) Deploys > Trigger deploy, because new variables only apply to new deploys. Until the domain shows Verified, Resend can only email your own account address, so customer confirmations will not arrive.
- **Payment (Clover)**: In the Clover dashboard open Setup > Ecommerce API Tokens (Hosted Checkout must be switched on for the account; Clover support can enable it) and create a private token. In Netlify add `CLOVER_MERCHANT_ID` (the ID in the Clover dashboard web address after `/merchants/`), `CLOVER_ECOMM_PRIVATE_TOKEN` (that token), and optionally `CLOVER_REST_TOKEN` (a separate REST token with Orders and Inventory read/write; if you skip it the ecommerce token is used). Then do the "Check first" test orders above.
- **Counter screen and alerts**: set `STAFF_PASSWORD` (long) for `/orders`, and `NTFY_TOPIC` (long random) for phone alerts.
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
