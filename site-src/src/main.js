import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { Euler, Quaternion } from "three";
import { SCALES, linear, swatch } from "./colours.js";
import { HOME, STORY, describe, swap, wrongSlices } from "./swap.js";
import { createWorld } from "./world.js";

gsap.registerPlugin(ScrollTrigger, SplitText);

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const clamp = gsap.utils.clamp(0, 1);
const mix = (a, b, t) => a + (b - a) * t;
const span = (v, a, b) => clamp((v - a) / (b - a));
const ease = (t) => t * t * (3 - 2 * t);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const narrow = matchMedia("(max-width: 860px) and (orientation: portrait)");

const heading = $("#word");
const story = $("#swap");
const hint = $(".scales");
const docks = Object.fromEntries($$("[data-dock]").map((el) => [el.dataset.dock, el]));
const beats = $$(".beat");
const keys = $$(".key");

/* What the visitor does. The pose below reads it on every frame. */
const live = { hold: 0.26, idle: 1, yaw: 0, spin: 0, poke: 0, intro: calm ? 1 : 0, own: 0, scan: 0, scale: 0 };
const slots = HOME.map((i) => ({ slot: i, lift: 0 }));
let chosen = [...STORY], first = -1, pointer = { x: -999, y: -999 }, dragging = null, lastMove = -9;
let pages = SCALES[0].pages.map(linear), inks = SCALES[0].inks.map(linear);

let world = null;

/* ---------- colour scale ---------- */
let chosenScale = 0;
function setScale(index) {
  chosenScale = index;
  const { pages: p, inks: i } = SCALES[index];
  const from = { pages, inks };
  const to = { pages: p.map(linear), inks: i.map(linear) };
  gsap.to({ t: 0 }, {
    t: 1, duration: calm ? 0 : 0.6, ease: "power2.out",
    onUpdate() {
      const { t } = this.targets()[0];
      pages = to.pages.map((c, n) => c.map((v, k) => mix(from.pages[n][k], v, t)));
      inks = to.inks.map((c, n) => c.map((v, k) => mix(from.inks[n][k], v, t)));
    },
  });
  gsap.to(live, { scale: index, duration: calm ? 0 : 0.6, ease: "power2.out", overwrite: "auto" });
  p.forEach((c, n) => document.documentElement.style.setProperty(`--page-${n}`, c));
  i.forEach((c, n) => document.documentElement.style.setProperty(`--ink-${n}`, c));
  document.documentElement.style.setProperty("--hot", SCALES[index].stops[3][1]);
  document.documentElement.style.setProperty("--sun", SCALES[index].stops[6][1]);
  $$("#scales button").forEach((b, n) => b.setAttribute("aria-pressed", n === index));
  world?.pick(index);
}
$("#scales").append(...SCALES.map((scale, n) => {
  const b = document.createElement("button");
  b.type = "button";
  b.style.background = swatch(scale);
  b.setAttribute("aria-label", `${scale.name} colours`);
  b.onclick = () => setScale(n);
  return b;
}));

/* ---------- where the page is ---------- */
let scroll = scrollY, H = innerHeight, W = innerWidth, marks = {};
function measure() {
  H = innerHeight;
  W = document.documentElement.clientWidth;
  const top = (el) => el.getBoundingClientRect().top + scrollY;
  const s = top(story);
  marks = { story: s, end: s + story.offsetHeight - H, proof: top($("#proof")), run: top($("#run")) };
}

const spot = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: Math.min(r.width, r.height) };
};
const q = (x, y, z, order = "XYZ") => new Quaternion().setFromEuler(new Euler(x, y, z, order));
const turn = (...parts) => parts.reduce((a, b) => a.multiply(b), new Quaternion());

function pose(time) {
  const up = narrow.matches;
  const a = ease(span(scroll, H * 0.08, marks.story));
  const b = clamp((scroll - marks.story) / (marks.end - marks.story));
  const c = ease(span(scroll, marks.end + H * 0.06, marks.end + H * 0.9));
  const d = ease(span(scroll, marks.run - H * 0.95, marks.run - H * 0.12));

  const [hero, deck, wheel, last] = ["hero", "deck", "wheel", "run"].map((n) => spot(docks[n]));
  const blend = (key) => mix(mix(mix(hero[key], deck[key], a), wheel[key], c), last[key], d);

  const drift = calm ? 0 : Math.sin(time * 0.35) * 0.28;
  const orbit = live.yaw + drift;
  const quats = [
    turn(q(0.3, 0, -0.09), q(0, 0.55 + orbit, 0)),
    up ? turn(q(0.62, 0, 0), q(0, 0.5, 0)) : turn(q(0.13, 0, 0), q(0, 0.92 + Math.sin(time * 0.4) * 0.03, 0), q(0, 0, -Math.PI / 2)),
    turn(q(0, -0.42, 0.12), q(1.06, 0, 0), q(0, live.spin + scroll / H * 2.6, 0)),
    turn(q(0.42, 0, 0.12), q(0, 2.5 + orbit, 0)),
  ];
  const facing = quats[0].slerp(quats[1], a).slerp(quats[2], c).slerp(quats[3], d);

  /* The ring: follows the hand, then runs down the brain, then along the row. */
  const free = mix(live.hold, Math.sin(time * 0.55) * 0.34 + 0.28, live.idle);
  const gap = up ? 0.95 : 1.34;
  const far = gap * 2 + 0.75;
  const away = up ? gap * 2 + 0.1 : far + 2.2;
  const spread = ease(span(b, 0, 0.2)) * (1 - ease(span(c, 0.02, 0.45)));
  const run = ease(span(b, 0.70, 0.92));
  let ring = mix(free, 1.12, ease(span(a, 0, 0.38)));
  ring = mix(ring, -1.2, ease(span(a, 0.42, 1)));
  ring = mix(ring, -away, ease(span(b, 0, 0.16)));
  ring = mix(ring, far, run);
  if (b >= 1 || live.scan > 0) ring = mix(ring, mix(-away, far, live.scan), live.scan > 0 ? 1 : 0);
  ring = mix(ring, 1.12, ease(span(c, 0, 0.45)));
  ring = mix(ring, 0.0, ease(span(c, 0.5, 1)));
  ring = mix(ring, free, d);

  /* On a phone the ring would sit on the words, so it leaves until it is needed. */
  const parked = live.scan > 0 ? 0 : ease(span(b, 0.02, 0.13)) * (1 - ease(span(b, 0.65, 0.71)));

  const moved = ease(span(b, 0.44, 0.62));
  const masksIn = span(b, 0.2, 0.36) * (1 - span(c, 0, 0.2));
  const wrongNow = wrongSlices(live.own > 0.5 ? chosen : STORY);
  const seen = (i) => (live.own > 0.5 ? (live.scan > 0 ? span(ring, (i - 2) * gap - 0.05, (i - 2) * gap + 0.12) : 1)
    : span(ring, (i - 2) * gap - 0.05, (i - 2) * gap + 0.12) * +(run > 0));
  const wrong = HOME.map((i) => (wrongNow[i] ? seen(i) * (1 - span(c, 0, 0.15)) : 0));
  const masks = HOME.map((i) => {
    const drop = ease(clamp(masksIn * 2.2 - i * 0.3));
    const bow = Math.sin(moved * Math.PI);
    const scripted = { slot: mix(i, STORY[i], moved), lift: STORY[i] === i ? 0 : bow * (i === 1 ? 1.5 : -1.35) };
    const place = {
      slot: mix(scripted.slot, slots[i].slot, live.own),
      lift: mix(scripted.lift, slots[i].lift, live.own) + (1 - drop) * 1.4,
    };
    return { ...place, show: drop, wrong: wrong[Math.round(place.slot)] ?? 0 };
  });

  const light = ease(span(scroll, marks.end + H * 0.04, marks.end + H * 0.36));
  const page = [0, 1, 2].map((k) => mix(mix(mix(pages[0][k], pages[1][k], a), pages[2][k], light), pages[3][k], d));
  const box = heading.getBoundingClientRect();
  return {
    x: blend("x"), y: blend("y"), size: blend("size"), turn: facing, ring, dial: time * 0.12 + scroll / H * 1.5,
    ringShow: clamp(live.intro * 2) * (up ? 1 - parked : 1), spread, gap, upright: up,
    solid: spread > 0 && c === 0 ? 0 : c > 0 ? span(c, 0.26, 0.5) : 1,
    slices: ease(span(a, 0.4, 0.5)) * (1 - span(c, 0.42, 0.52)), plates: ease(span(b, 0.02, 0.18)) * (1 - span(c, 0, 0.25)),
    sweep: b > 0.68 || live.scan ? 1 : 0.4, wrong, masks,
    fuzz: Math.max(1 - live.intro * 1.15, 0) , dust: clamp(live.intro * 3) * (1 - span(a, 0.86, 1) * (1 - +(c > 0.5))),
    light, page, ink: inks[0], word: box, intro: live.intro, pointer, poke: live.poke * (1 - a),
    scale: live.scale, shift: 0.0016 + (1 - clamp(live.intro)) * 0.012, beat: b, left: c > 0,
  };
}

/* ---------- words that react ---------- */
const readout = { pixels: $("#pixels"), links: $("#links") };
let shown = -1, told = "";
function tell(s) {
  const at = s.beat < 0.2 ? 0 : s.beat < 0.42 ? 1 : s.beat < 0.68 ? 2 : 3;
  if (at !== shown) {
    shown = at;
    beats.forEach((el, i) => el.classList.toggle("on", i === at));
    story.dataset.beat = at;
  }
  if (s.left) return;
  const count = s.wrong.filter((v) => v > 0.5).length;
  const checked = s.beat > 0.7;
  const text = checked ? (count ? `${count} wrong` : live.own > 0.5 && !wrongSlices(chosen).some(Boolean) ? "All 5 match" : "Checking") : "Not checked yet";
  if (text !== told) {
    told = text;
    readout.links.textContent = text;
    readout.links.parentElement.classList.toggle("bad", count > 0);
  }
  keys.forEach((key, i) => key.classList.toggle("bad", s.wrong[i] > 0.5));
}

/* ---------- swap them yourself ---------- */
function press(i) {
  if (first < 0) {
    first = i;
    keys[i].setAttribute("aria-pressed", "true");
    return;
  }
  const a = first;
  letGo();
  if (a !== i) play(swap(chosen, a, i));
}
let moving = null;
function settle() {
  moving?.kill();
  live.scan = 0;
}
function letGo() {
  first = -1;
  keys.forEach((key) => key.setAttribute("aria-pressed", "false"));
}
/** Back to the scripted swap, once the visitor scrolls away. */
function forget() {
  settle();
  letGo();
  live.own = 0;
  chosen = [...STORY];
  $("#said").textContent = "";
}
function play(next) {
  settle();
  letGo();
  if (live.own < 0.5) slots.forEach((s, i) => { s.slot = STORY[i]; });
  slots.forEach((s) => { s.lift = 0; });
  live.scan = 0.001; // No result shows until the ring has passed.
  live.own = 1;
  const before = chosen;
  chosen = next;
  const quick = calm ? 0.01 : 0.7;
  const line = gsap.timeline();
  moving = line;
  next.forEach((slice, m) => {
    line.to(slots[m], { slot: slice, duration: quick, ease: "power3.inOut" }, 0);
    if (slice === before[m]) return;
    const way = slice > before[m] ? 1 : -1;
    line.to(slots[m], { lift: way * 1.4, duration: quick / 2, ease: "power2.out", yoyo: true, repeat: 1 }, 0);
  });
  line.fromTo(live, { scan: 0.001 }, { scan: 1, duration: calm ? 0.01 : 1.5, ease: "power1.inOut", onComplete: () => { live.scan = 0; } }, quick * 0.7);
  $("#said").textContent = describe(next);
}
keys.forEach((key, i) => { key.onclick = () => press(i); });
$("#reset").onclick = () => play([...HOME]);
// The keyboard can reach the game from anywhere, so bring its part of the page into view.
$(".play").addEventListener("focusin", () => {
  if (story.dataset.beat !== "3") scrollTo({ top: marks.end, behavior: "instant" });
});

/* ---------- pointer ---------- */
const hands = $("#hands");
hands.addEventListener("pointerdown", (e) => {
  dragging = { x: e.clientX, yaw: live.yaw };
  hands.setPointerCapture(e.pointerId);
});
hands.addEventListener("pointerup", () => { dragging = null; });
hands.addEventListener("pointercancel", () => { dragging = null; });
addEventListener("pointermove", (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  if (dragging) live.yaw = dragging.yaw + ((e.clientX - dragging.x) / W) * 5;
  const area = spot(docks[scroll > marks.run - H * 0.6 ? "run" : "hero"]);
  if (scroll > H * 0.6 && scroll < marks.run - H * 0.6) return;
  if (e.pointerType !== "mouse" && !dragging) return;
  lastMove = performance.now() / 1000;
  const to = gsap.utils.clamp(-0.82, 0.86, ((area.y - e.clientY) / area.size) * 2.3);
  gsap.to(live, { hold: to, idle: 0, poke: 1, duration: 0.55, ease: "power3.out", overwrite: "auto" });
});

/* ---------- entrances ---------- */
function entrances() {
  if (calm) return;
  for (const el of $$("[data-rise]")) {
    const split = SplitText.create(el, { type: "lines", mask: "lines", linesClass: "line", aria: "none" });
    gsap.from(split.lines, { yPercent: 125, rotate: 2, duration: 0.9, ease: "expo.out", stagger: 0.09, scrollTrigger: { trigger: el, start: "top 86%", toggleActions: "play none none reverse" } });
  }
  gsap.from(".slab", { y: 90, rotate: 3, duration: 1, ease: "back.out(1.5)", scrollTrigger: { trigger: ".slab", start: "top 92%", toggleActions: "play none none reverse" } });
}
$("#copy").onclick = async () => {
  const text = $$(".cmd").map((el) => el.textContent.trim()).join("\n");
  const done = await navigator.clipboard.writeText(text).then(() => true, () => false);
  $("#copy").textContent = done ? "Copied" : "Selected";
  if (!done) getSelection().selectAllChildren($("#cmds"));
  setTimeout(() => { $("#copy").textContent = "Copy"; }, 1800);
};

/* ---------- start ---------- */
const canvas = $("#world");
const ratios = [2, 1.6, 1.3, 1, 0.8, 0.6];
let level = narrow.matches ? 2 : Math.max(1, ratios.findIndex((r) => r <= devicePixelRatio));
const sharpness = () => Math.min(ratios[level], devicePixelRatio);

function fit() {
  measure();
  world?.resize(canvas.clientWidth, canvas.clientHeight, sharpness());
  world?.drawWord(heading);
}

/**
 * Lowers the sharpness if this machine cannot keep up. Some browsers hold every
 * page at 30 frames to save power, so a step that does not help is taken back.
 */
function pacer() {
  let times = [], before = 0, limit = 21;
  const step = (by) => {
    level += by;
    times = [];
    world.resize(canvas.clientWidth, canvas.clientHeight, sharpness());
  };
  return (ms) => {
    if (ms > 200) return;
    times.push(ms);
    if (times.length < 50) return;
    const middle = times.slice(8).sort((a, b) => a - b)[21];
    times = [];
    if (before && middle > before * 0.88) {
      limit = before * 1.25;
      before = 0;
      step(-1);
    } else if (middle > limit && level < ratios.length - 1) {
      before = middle;
      step(1);
    } else before = 0;
  };
}

async function start() {
  document.documentElement.classList.add("waiting");
  await Promise.all(["100px Wide", "500 16px Text", "500 16px Mono"].map((f) => document.fonts.load(f)));
  measure();
  setScale(chosenScale);
  try {
    world = await createWorld(canvas, { small: narrow.matches });
  } catch (error) {
    console.warn("The 3D scene could not start. Showing the still picture.", error);
    document.documentElement.classList.add("flat");
    ScrollTrigger.create({ trigger: story, start: "top top", end: "bottom bottom", onUpdate: ({ progress }) => tell({ beat: progress, wrong: HOME.map((i) => +(progress > 0.68 && STORY[i] !== i)) }) });
    return;
  }
  document.documentElement.classList.add("ready");
  entrances();
  world.pick(chosenScale);
  fit();
  let resizing = 0;
  addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(fit, 80); });
  new ResizeObserver(measure).observe(document.body);
  if (!calm) gsap.to(live, { intro: 1, duration: 2.3, ease: "power2.inOut", delay: 0.15 });
  const pace = pacer();
  gsap.ticker.lagSmoothing(0);
  gsap.ticker.add((time, ms) => {
    if (document.hidden) return;
    if (DEV && window.scan?.at) time = window.scan.at;
    scroll = calm ? scrollY : mix(scroll, scrollY, 1 - Math.exp(-ms / 70));
    if (Math.abs(scroll - scrollY) < 0.3) scroll = scrollY;
    if (performance.now() / 1000 - lastMove > 3.2 && !dragging && !calm) {
      live.idle = mix(live.idle, 1, 1 - Math.exp(-ms / 900));
      live.poke = mix(live.poke, 0, 1 - Math.exp(-ms / 400));
    }
    const s = pose(calm ? 0 : time);
    hint.style.opacity = 1 - span(scroll, H * 0.04, H * 0.2);
    if (s.beat < 0.66 && live.own) forget();
    if (DEV) window.scan.pose = s;
    world.pose(s);
    world.draw(calm ? 0 : time);
    tell(s);
    pace(ms);
  });
  if (DEV) window.scan = { live, world, at: 0 };
}
start();
