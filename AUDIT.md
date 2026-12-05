# Planet Juice site audit: open items

First audited 2026-11-19; trimmed 2026-12-05 to what is still open. Fixed items are in the git history.
Decisions and account tasks are in `OWNER-TODO.md`.

| Area | Open item |
|---|---|
| Search | The home `h1` has no keyword or place. Consider a visible line such as "Personal training and smoothies in Southgate, MI". |
| Search | No local content for nearby cities (Wyandotte, Taylor, Allen Park, Trenton). |
| Trust | "Certified Personal Trainer" has no named bio or credentials. Needs details from the owner. |
| Trust | Testimonials are hard-coded. Do not add `Review` schema: Google does not accept a business's reviews of itself. |
| Speed | Fonts load from Google Fonts. Self-hosting them removes a render-blocking outside dependency. |
| Upkeep | The top banner's smoothie prices are typed by hand, not read from `data/menu.json`. |
| Upkeep | The phone menu script is written separately in `index.html` and `meal-plans.html`. |
