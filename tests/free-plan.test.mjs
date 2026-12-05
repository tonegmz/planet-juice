import test from "node:test";
import assert from "node:assert/strict";
import { menuText } from "../scripts/lib.mjs";

test("free meal plan: menu ids become the current item names", () => {
  assert.equal(menuText("Protein smoothie: [[pro-pineberry]] or [[pro-southgate]]", "Day 1"), "Protein smoothie: Pineberry or Southgate");
  assert.equal(menuText("[[bowl-kafta|Beef kafta bowl]], or rice and salad", "Day 3"), "Beef kafta bowl, or rice and salad");
});

test("free meal plan: items that are not on the menu are rejected", () => {
  assert.throws(() => menuText("[[pro-blue-pineapple]]", "Day 5"), /not on the menu/);
  assert.throws(() => menuText("Protein smoothie: Blue Pineapple", "Day 5"), /typed by hand/);
  assert.throws(() => menuText("Southgate Bliss", "Day 7"), /typed by hand/);
  assert.throws(() => menuText("[[pro-southgate smoothie", "Day 7"), /unfinished/);
});
