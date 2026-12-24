const q = (s) => document.querySelector(s);
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const menu = q("#menu"),
  nav = q("#nav");

function moveTab(dock, target, immediate = false) {
  const slab = dock.querySelector(".selection");
  const x = target.offsetLeft;
  if (!target.offsetWidth) return;
  if (!window.gsap || immediate || reduce.matches) {
    slab.style.width = target.offsetWidth + "px";
    slab.style.transform = "translateX(" + x + "px)";
    if (window.gsap) gsap.set(slab, { x, overwrite: true });
  } else {
    gsap.to(slab, { x, width: target.offsetWidth, duration: 0.5, ease: "expo.out", overwrite: true });
  }
}
const active = (d) => d.querySelector('[aria-pressed="true"],[aria-current]');
for (const dock of document.querySelectorAll(".dock")) {
  new ResizeObserver(() => moveTab(dock, active(dock), true)).observe(dock);
  for (const t of dock.querySelectorAll("a,button")) {
    if (dock === nav) {
      t.onpointerenter = () => moveTab(dock, t);
      t.onfocus = () => moveTab(dock, t);
    }
  }
  dock.onpointerleave = dock.onfocusout = () => moveTab(dock, active(dock));
}
function toggleNav(open) {
  menu.setAttribute("aria-expanded", open);
  nav.classList.toggle("open", open);
  if (open) moveTab(nav, active(nav), true);
}
menu.onclick = () => toggleNav(!nav.classList.contains("open"));
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggleNav(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("open")) {
    toggleNav(false);
    menu.focus();
  }
});

if (window.gsap && !reduce.matches) {
  gsap.from(".intro h1 span, .intro h1 em, .intro p, .actions", {
    duration: 1,
    stagger: 0.085,
    y: 28,
    opacity: 0.2,
    filter: "blur(7px)",
    ease: "expo.out",
    clearProps: "transform,opacity,filter",
  });
}

// Mask coordinates follow the 7 by 9 synthetic study.
// This is a browser illustration, not a DICOM parser.
const cells = (index, mask) =>
  Array.from({ length: 63 }, (_, k) => {
    const x = k % 9,
      y = Math.floor(k / 9);
    const on = k === 0 || k === 62 || (x === 8 && y === index + 1);
    const shade = (0.22 + 0.64 * Math.exp(-((x - index - 3) ** 2 + (y - 3) ** 2) / 8)).toFixed(2);
    return (
      '<rect width="11" height="11" rx="1.7" x="' +
      13 * x +
      '" y="' +
      13 * y +
      '" fill="' +
      (mask && on ? "#9ef8ea" : "#a5caff") +
      '" opacity="' +
      (mask ? (on ? 1 : 0.12) : shade) +
      '"/>'
    );
  }).join("");
const columns = [85, 255, 425];
q("#objects").innerHTML = columns
  .map(
    (x, i) =>
      '<g transform="translate(' +
      x +
      ' 0)"><text y="18">Mask ' +
      (i + 1) +
      '</text><g transform="translate(-57 32)">' +
      cells(i, true) +
      "</g>" +
      '<g transform="translate(-57 209)">' +
      cells(i, false) +
      '</g><text y="325">CT slice ' +
      (i + 1) +
      "</text></g>",
  )
  .join("");
let swapped = false;
q("#swap").onclick = () => {
  swapped = !swapped;
  document.querySelectorAll("#paths path").forEach((line, i) => {
    const x = columns[i],
      dest = columns[swapped && i < 2 ? 1 - i : i];
    const d = "M" + x + " 121C" + x + " 169 " + dest + " 161 " + dest + " 209";
    if (window.gsap && !reduce.matches)
      gsap.to(line, { attr: { d }, duration: 0.65, ease: "power3.inOut", overwrite: true });
    else line.setAttribute("d", d);
  });
  q(".viewer").classList.toggle("swapped", swapped);
  q(".result").textContent = swapped ? "2 mismatches" : "3 of 3 match";
  q("#swap span").textContent = swapped ? "Restore references" : "Swap references";
  q(".compare").setAttribute(
    "aria-label",
    swapped
      ? "Masks 1 and 2 refer to the wrong slices. Mask 3 still matches."
      : "Three masks linked to their source CT slices",
  );
};
q("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(q("code").textContent);
    q("#message").textContent = "Commands copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(q("code"));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    q("#message").textContent = "Commands selected. Use your device’s copy command.";
  }
  setTimeout(() => (q("#message").textContent = ""), 3500);
};
if (window.gsap && !reduce.matches) {
  const reveal = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (reduce.matches) continue;
        if (entry.target.id === "demo") {
          const tl = gsap.timeline();
          tl.from("#objects > g", {
            opacity: 0.22,
            y: -16,
            stagger: 0.08,
            duration: 0.76,
            ease: "expo.out",
          }).from(
            "#paths path",
            {
              strokeDasharray: 360,
              strokeDashoffset: 360,
              stagger: 0.08,
              duration: 1,
              ease: "expo.out",
              clearProps: "strokeDasharray,strokeDashoffset",
            },
            0.2,
          );
        } else {
          gsap.from(".terminal", {
            opacity: 0.45,
            y: 36,
            rotateX: -12,
            transformPerspective: 700,
            duration: 0.86,
            ease: "expo.out",
            clearProps: "transform,opacity",
          });
        }
      }
    },
    { threshold: 0.22 },
  );
  reveal.observe(q("#demo"));
  reveal.observe(q("#install"));
}
if (window.gsap)
  import("./model.js?v=2")
    .then((m) => m.mount(moveTab, reduce))
    .catch((err) => {
      console.warn("Static illustration active.", err);
    });
