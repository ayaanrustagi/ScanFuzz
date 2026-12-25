/* The swap game: five slices, five masks. slots[m] is the slice mask m points to. */
export const HOME = Object.freeze([0, 1, 2, 3, 4]);
export const STORY = Object.freeze([0, 3, 2, 1, 4]);

/** Exchanges the masks that sit on slices a and b. Returns a new list. */
export const swap = (slots, a, b) => slots.map((slice) => (slice === a ? b : slice === b ? a : slice));

/** For every slice: true if it carries a mask made for another one. */
export const wrongSlices = (slots) => HOME.map((slice) => slots[slice] !== slice);

export const describe = (slots) => {
  const bad = HOME.filter((slice) => slots[slice] !== slice);
  if (!bad.length) return "All 5 links match";
  return `${bad.length} wrong links, slices ${bad.map((i) => i + 1).join(", ")}`;
};
