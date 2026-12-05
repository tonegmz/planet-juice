// The build-your-own açaí bowl as an orderable item, derived from the "byo" block in data/menu.json.
// The website (scripts/build.mjs) and the order function (catalog.mjs) both use this, so the
// choices and prices a customer sees are the ones the server charges.

export const choiceId = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function byoProduct(menu) {
  const { price, freeToppings, extraTopping, bases, toppings } = menu.byo;
  const baseChoices = bases.map((b) => [choiceId(b.name), `${b.name} base`, 0]);
  return {
    item: {
      id: "byo-acai",
      name: "Build Your Own Açaí Bowl",
      cat: "Açaí Bowls",
      img: `assets/${bases[0].img}.webp`,
      sizes: [["Regular", price]],
      g: ["byo-base", "byo-topping"],
    },
    // Same shape as the "options" block in data/menu.json.
    options: {
      "byo-base": { label: "Base", type: "pick", count: 1, default: [baseChoices[0][0]], choices: baseChoices },
      "byo-topping": { label: "Toppings", type: "many", free: freeToppings, choices: Object.values(toppings).flat().map((t) => [choiceId(t), t, extraTopping]) },
    },
  };
}
