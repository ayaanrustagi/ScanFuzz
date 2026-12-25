import assert from "node:assert/strict";
import test from "node:test";
import { HOME, STORY, describe, swap, wrongSlices } from "./swap.js";

test("swapping two slices exchanges only their masks", () => {
  assert.deepEqual(swap(HOME, 1, 3), [...STORY]);
});
test("swapping the same two twice puts everything back", () => {
  assert.deepEqual(swap(swap(HOME, 0, 4), 0, 4), [...HOME]);
});
test("swap never changes the list it was given", () => {
  const before = [...STORY];
  swap(before, 0, 1);
  assert.deepEqual(before, [...STORY]);
});
test("only the slices that carry a foreign mask are wrong", () => {
  assert.deepEqual(wrongSlices(STORY), [false, true, false, true, false]);
  assert.deepEqual(wrongSlices(HOME), Array(5).fill(false));
});
test("a slice is wrong when the mask on it was made for another, even in a ring of three", () => {
  const three = swap(swap(HOME, 0, 1), 1, 2);
  assert.deepEqual(wrongSlices(three), [true, true, true, false, false]);
});
test("the spoken result names the wrong slices", () => {
  assert.equal(describe(HOME), "All 5 links match");
  assert.equal(describe(STORY), "2 wrong links, slices 2, 4");
});
