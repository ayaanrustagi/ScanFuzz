/* Three colour scales. Each one paints the scan, the glow and the whole page. */
export const SCALES = [
  {
    name: "Violet",
    stops: [[0, "#05010f"], [0.16, "#1a0a66"], [0.36, "#5614dd"], [0.54, "#d81fb4"], [0.69, "#ff4560"], [0.83, "#ff9a1f"], [0.94, "#ffe45c"], [1, "#fffbe8"]],
    pages: ["#080313", "#10052b", "#ff3d8b", "#ffd84a"],
    inks: ["#fff6ea", "#fff6ea", "#1d0433", "#1d0433"],
  },
  {
    name: "Ember",
    stops: [[0, "#0a0201"], [0.16, "#4a0708"], [0.36, "#a8130c"], [0.54, "#ec3a0c"], [0.69, "#ff6d12"], [0.83, "#ffa51f"], [0.94, "#ffe27a"], [1, "#fffaf0"]],
    pages: ["#0f0403", "#230605", "#ff5a1f", "#ffe07a"],
    inks: ["#fff3e2", "#fff3e2", "#2a0502", "#2a0502"],
  },
  {
    name: "Ice",
    stops: [[0, "#01040f"], [0.16, "#07255e"], [0.36, "#1553c9"], [0.54, "#1f8ff2"], [0.69, "#43c3ff"], [0.83, "#9be6ff"], [0.94, "#e2f8ff"], [1, "#ffffff"]],
    pages: ["#020717", "#04123a", "#4aa8ff", "#d9f1ff"],
    inks: ["#eef8ff", "#eef8ff", "#020d2e", "#020d2e"],
  },
];

const channel = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const linear = (hex) => [0, 1, 2].map((i) => toLinear(channel(hex, i)));

const at = (stops, t) => {
  const next = Math.max(1, stops.findIndex(([p]) => p >= t));
  const [p0, a] = stops[next - 1];
  const [p1, b] = stops[next];
  const k = Math.min(1, Math.max(0, (t - p0) / (p1 - p0)));
  return linear(a).map((v, i) => v + (linear(b)[i] - v) * k);
};

/** All scales in one small float picture, one row each. */
export const scaleTexture = (width = 256) =>
  Float32Array.from(SCALES.flatMap(({ stops }) =>
    Array.from({ length: width }, (_, x) => [...at(stops, x / (width - 1)), 1]).flat()));

export const swatch = ({ stops }) =>
  `linear-gradient(90deg, ${stops.map(([p, c]) => `${c} ${Math.round(p * 100)}%`).join(", ")})`;
