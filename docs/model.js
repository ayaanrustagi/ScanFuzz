import {
  WebGLRenderer,
  Scene,
  Group,
  Mesh,
  OrthographicCamera,
  ShaderMaterial,
  BufferAttribute,
  BufferGeometry,
  Points,
  DoubleSide,
  BoxGeometry,
} from "./vendor/three.js";

// Four separately capped parts. Each chunk has a pair of uint32 counts,
// signed 16-bit coordinates, packed normals + occlusion, and uint16 indices.
function decode(buffer) {
  const data = new DataView(buffer);
  let at = 0;
  return Array.from({ length: 4 }, () => {
    const count = data.getUint32(at, true);
    const length = data.getUint32(at + 4, true);
    at += 8;
    const pos = Float32Array.from(new Int16Array(buffer, at, 3 * count), (x) => x / 30000);
    at += 6 * count;
    const packed = new Int8Array(buffer, at, 4 * count);
    const normals = new Int8Array(count * 3);
    const ao = new Int8Array(count);
    for (let i = 0; i < count; i++) {
      normals.set(packed.subarray(4 * i, 4 * i + 3), 3 * i);
      ao[i] = packed[4 * i + 3];
    }
    at += 4 * count;
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    geo.setAttribute("normal", new BufferAttribute(normals, 3, true));
    geo.setAttribute("cavity", new BufferAttribute(ao, 1, true));
    geo.setIndex(new BufferAttribute(new Uint16Array(buffer, at, length), 1));
    at += length * 2;
    return geo;
  });
}

const vertex = `
  attribute float cavity;
  varying vec3 N,P,V;
  varying float occ;
  uniform float spread;
  uniform float density;
  void main() {
    occ = cavity;
    P = position;
    N = normalMatrix * normal;
    float seed = fract(sin(dot(position,vec3(13.01,45.21,131.29)))*42713.2);
    vec3 p = position + normal * (seed*seed*.18 + .01) * spread;
    vec4 mv = modelViewMatrix * vec4(p,1.);
    V = mv.xyz;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.1 + seed * .85) * density;
  }
`;

// Analytic studio reflections in view space keep the glass responsive to rotation
// without a cube map or a screen-space transmission pass.
const glass = `
  varying vec3 N,P,V;
  varying float occ;
  uniform float strength;
  uniform float sheen;
  float light(vec3 r, vec3 toward, float power) {
    return pow(max(0.,dot(r,normalize(toward))),power);
  }
  void main(){
    vec3 n = normalize(N);
    vec3 eye = normalize(vec3(-V.xy*.13,1.));
    vec3 r = reflect(-eye,n);
    float rim = 1.-clamp(dot(eye,n),0.,1.);
    float open = 1.-smoothstep(.24,.67,occ);
    float sun = dot(n,normalize(vec3(-.48,.95,.35)))*.42+.5;
    float bend = sin(10.*r.y+5.*r.x+P.x*3.)*.5+.5;
    float depth = smoothstep(-.85,.88,V.y);
    vec3 dark = vec3(.005,.056,.49);
    vec3 azure = vec3(.07,.34,.96);
    vec3 mist = vec3(.79,.942,1.);
    float t = clamp(.39*sun+.36*open+.24*depth+.14*bend-.12,0.,1.);
    vec3 col = mix(dark,azure,smoothstep(.01,.56,t));
    col = mix(col,mist,smoothstep(.45,1.02,t));
    col *= .51+.49*open;
    col += vec3(.11,.07,.25)*light(r,vec3(1.,-.35,.55),7.);
    col += vec3(.02,.23,.34)*light(r,vec3(-.46,-.65,-.6),12.);
    // Long diffusers, a lower bounce, and a narrow white edge.
    float panel = smoothstep(.65,.88,r.y-.19*r.x);
    col = mix(col,vec3(.82,.942,1.),panel*(.26+.61*open));
    float window = exp(-abs(r.x+.60+r.y*.33)*22.)*smoothstep(-.55,.05,r.y);
    col += vec3(.75,.76,.86)*(window*.8+light(r,vec3(-.38,.6,.73),32.)*.68
             +light(r,vec3(.83,.21,-.44),13.)*.7+light(r,vec3(.06,-.88,.47),65.)*.6);
    col += vec3(.055,.22,.27)*pow(1.-abs(r.y+.38),10.)*open;
    col = mix(col,vec3(.24,.65,1.),pow(rim,1.8)*.69);
    col = mix(col,vec3(.95,1.,1.),pow(rim,5.)*.95);
    float bevel = 1.-smoothstep(.0,.015,min(abs(P.y+.155),min(abs(P.y-.145),abs(P.y-.445))));
    col += vec3(.27,.43,.55)*bevel;
    float highlight = exp(-abs(V.y - sheen + V.x*.2)*22.);
    col += vec3(.3,.52,.63)*highlight;
    float sparkle=fract(sin(dot(floor(gl_FragCoord.xy),vec2(9.15,47.04)))*4752.);
    col += (sparkle-.5)*.023;
    gl_FragColor = vec4(col,strength);
  }
`;
const points = `
  varying vec3 N,P,V;
  varying float occ;
  uniform float strength;
  void main(){
    float f=length(gl_PointCoord-.5);
    if(f>.5) discard;
    vec3 col=mix(vec3(.06,.19,.64),vec3(.06,.62,1.),smoothstep(.0,.9,N.z)*.8);
    gl_FragColor=vec4(col,(1.-smoothstep(.32,.5,f))*strength*(.53+.42*max(0.,N.z)));
  }
`;
const plane = `
  varying vec3 N,P,V;
  uniform float strength;
  void main(){
    vec2 xy = abs(P.xz);
    float d = max(xy.x-1.09,xy.y-.89);
    float edge = smoothstep(-.023,-.006,d);
    float grid = 1.-smoothstep(.015,.045,min(abs(fract(P.x*9.)-.5),abs(fract(P.z*9.)-.5)));
    vec3 hue = mix(vec3(.07,.44,1.),vec3(.28,.96,1.),.5+.43*sin(P.x*6.+P.z*3.));
    hue += .36*grid;
    hue = mix(hue,vec3(.94,1.,1.),edge*.86);
    gl_FragColor = vec4(hue,strength*(.34+.18*grid+.48*edge));
  }
`;

export async function mount(moveTab, reduce) {
  const $ = (selector) => document.querySelector(selector);
  const canvas = $("#brain");
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const response = await fetch(new URL("lobes.bin", import.meta.url));
  if (!response.ok) throw Error("Unable to load the brain model");
  const geometry = decode(await response.arrayBuffer());
  const camera = new OrthographicCamera(-1.49, 1.49, 1.49, -1.49, 0.1, 20);
  camera.position.z = 5;
  const scene = new Scene(),
    root = new Group();
  scene.add(root);
  const state = {
    yaw: -0.38,
    pitch: 0.11,
    gap: 0.142,
    dots: 0,
    flare: 0,
    shine: 1.8,
    scroll: 0,
    dx: 0,
    dy: 0,
  };
  const density = { value: 1 };
  const common = { sheen: { value: 2 }, density, spread: { value: 0 } };
  function shader(fragment, extra = {}) {
    return new ShaderMaterial({
      uniforms: { ...common, strength: { value: 1 } },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      ...extra,
    });
  }
  const shell = shader(glass),
    cloud = shader(points, { depthWrite: false }),
    pane = shader(plane, { side: DoubleSide, depthWrite: false });
  const parts = geometry.map((g) => {
    const surface = new Mesh(g, shell);
    const scatter = new BufferGeometry();
    for (const key of ["position", "normal", "cavity"]) scatter.setAttribute(key, g.attributes[key]);
    const dots = new Points(scatter, cloud);
    dots.renderOrder = 2;
    const group = new Group();
    group.add(surface, dots);
    root.add(group);
    return group;
  });
  const screen = new Mesh(new BoxGeometry(2.18, 0.012, 1.78), pane);
  screen.renderOrder = 1;
  screen.position.y = 0.145;
  root.add(screen);
  let frame = 0,
    onScreen = true,
    mode = "slices";
  function draw() {
    frame = 0;
    if (!onScreen || document.hidden) return;
    const s = state,
      depth = s.gap * (1 + s.scroll * 0.58);
    root.rotation.set(s.pitch + s.dy + s.scroll * 0.26, s.yaw + s.dx + s.scroll * 0.4, -0.082, "YXZ");
    root.position.y = 0.007 + s.scroll * 0.056;
    common.sheen.value = s.shine;
    common.spread.value = s.flare;
    shell.uniforms.strength.value = 1 - s.dots;
    shell.visible = s.dots < 0.998;
    cloud.uniforms.strength.value = s.dots;
    cloud.visible = s.dots > 0.001;
    pane.uniforms.strength.value = Math.min(1, s.gap / 0.105) * (1 - s.dots);
    screen.visible = s.gap > 0.001;
    parts.forEach((part, i) => {
      part.position.y = (i - 1.5) * depth;
    });
    renderer.render(scene, camera);
  }
  const invalidate = () => {
    if (!frame && onScreen) frame = requestAnimationFrame(draw);
  };
  function tween(values, duration = 0.85, ease = "power3.out") {
    if (reduce.matches) {
      Object.assign(state, values);
      invalidate();
      return;
    }
    gsap.to(state, { ...values, overwrite: "auto", duration, ease, onUpdate: invalidate });
  }
  function change(next, reset = false) {
    gsap.killTweensOf(state);
    state.flare = 0;
    mode = next;
    const target = { gap: next === "slices" ? 0.142 : 0, dots: next === "points" ? 1 : 0 };
    if (reset) Object.assign(target, { yaw: -0.38, pitch: 0.11, dx: 0, dy: 0 });
    tween(target, 0.88, "power3.inOut");
    if (!reduce.matches) {
      state.shine = -1.7;
      tween({ shine: 1.7 }, 1.05, "sine.inOut");
      if (next === "points") {
        gsap.fromTo(
          state,
          { flare: 0.06 },
          {
            flare: 0.76,
            repeat: 1,
            yoyo: true,
            duration: 0.53,
            ease: "sine.inOut",
            onUpdate: invalidate,
            overwrite: "auto",
          },
        );
      }
    }
    for (const button of $("#modes").querySelectorAll("button")) {
      button.setAttribute("aria-pressed", button.dataset.mode === next);
      if (button.dataset.mode === next) moveTab($("#modes"), button);
    }
  }
  $("#modes").onclick = (e) => {
    const choice = e.target.closest("[data-mode]");
    if (choice) change(choice.dataset.mode);
  };
  $("#resetView").onclick = () => change("slices", true);
  const clamp = gsap.utils.clamp(-1.22, 1.22);
  let start;
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    gsap.killTweensOf(state, "yaw,pitch,dx,dy");
    start = {
      x: e.clientX,
      y: e.clientY,
      a: state.yaw + state.dx,
      b: state.pitch + state.dy,
      id: e.pointerId,
    };
    state.yaw = start.a;
    state.pitch = start.b;
    state.dx = 0;
    state.dy = 0;
  };
  canvas.onpointermove = (e) => {
    if (start && e.pointerId === start.id) {
      state.yaw = start.a + ((e.clientX - start.x) * 5.3) / canvas.clientWidth;
      state.pitch = clamp(start.b + ((e.clientY - start.y) * 3.2) / canvas.clientWidth);
      invalidate();
    } else if (!start && !reduce.matches && e.pointerType === "mouse") {
      tween(
        {
          dx: (e.offsetX / canvas.clientWidth - 0.5) * 0.39,
          dy: (e.offsetY / canvas.clientHeight - 0.5) * 0.24,
        },
        0.7,
      );
    }
  };
  canvas.onlostpointercapture = () => {
    start = null;
  };
  canvas.onpointerleave = () => {
    if (!start) tween({ dx: 0, dy: 0 });
  };
  canvas.onkeydown = (e) => {
    const dir = {
      ArrowLeft: [-0.28, 0],
      ArrowRight: [0.28, 0],
      ArrowUp: [0, -0.22],
      ArrowDown: [0, 0.22],
    }[e.key];
    if (dir) {
      e.preventDefault();
      tween({ yaw: state.yaw + dir[0], pitch: clamp(state.pitch + dir[1]) }, 0.35);
    }
    if (e.key === "Home") {
      e.preventDefault();
      change("slices", true);
    }
  };
  const resize = () => {
    const width = canvas.clientWidth;
    if (!width) return;
    density.value = Math.min(window.devicePixelRatio, 2, 1500 / width);
    renderer.setPixelRatio(density.value);
    renderer.setSize(width, width, false);
    invalidate();
  };
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    scroll();
  }).observe(canvas);
  const scroll = () => {
    if (onScreen) {
      state.scroll = reduce.matches ? 0 : Math.min(1, Math.max(0, scrollY / innerHeight));
      invalidate();
    }
  };
  addEventListener("scroll", scroll, { passive: true });
  document.addEventListener("visibilitychange", invalidate);
  reduce.addEventListener("change", () => {
    gsap.killTweensOf(state);
    state.flare = 0;
    state.shine = 1.8;
    change(mode);
    scroll();
  });
  const ready = (visible) => {
    $(".hero").classList.toggle("ready", visible);
    canvas.tabIndex = visible ? 0 : -1;
    $("#poster").setAttribute("aria-hidden", visible);
  };
  canvas.addEventListener("webglcontextlost", () => ready(false));
  canvas.addEventListener("webglcontextrestored", () => {
    resize();
    ready(true);
  });
  renderer.debug.onShaderError = () => {
    throw new Error("WebGL shader unavailable");
  };
  resize();
  draw();
  ready(true);
  if (!reduce.matches && scrollY < innerHeight * 0.5) {
    state.gap = 0.001;
    state.yaw = -1.42;
    state.pitch = 0.32;
    tween({ yaw: -0.38, pitch: 0.11 }, 1.85, "power3.out");
    gsap.to(state, {
      gap: 0.142,
      duration: 1.65,
      ease: "back.out(1.9)",
      delay: 0.24,
      overwrite: "auto",
      onUpdate: invalidate,
    });
    state.shine = -1.7;
    tween({ shine: 1.75 }, 1.85, "sine.inOut");
  }
}
