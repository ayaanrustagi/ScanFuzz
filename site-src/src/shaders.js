/* All shader code. Local space of the scan: x front/back, y up (the scan axis), z left/right. */

const common = /* glsl */ `
  precision highp float;
  precision highp sampler3D;
  uniform sampler3D uVol;
  uniform sampler2D uPal;
  uniform float uPick;
  const vec3 HALF = vec3(1.06, .9877, .8191);
  vec3 pal(float t){
    return texture(uPal, vec2(clamp(t, .004, .996), uPick)).rgb;
  }
  vec2 vol(vec3 p){ return texture(uVol, p / HALF * .5 + .5).rg; }
  float dist(vec3 p){ return (vol(p).r * 255. - 128.) / 127. * .32; }
  float hash(vec3 p){
    p = fract(p * .3183099 + vec3(.71, .113, .419));
    p *= 17.;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
`;

export const brainVertex = /* glsl */ `
  out vec3 vPos;
  void main(){
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

/* The solid part of the brain, cut open at the scanner ring. */
export const brainFragment = /* glsl */ `
  ${common}
  in vec3 vPos;
  out vec4 frag;
  uniform vec3 uEye;
  uniform vec3 uLight;
  uniform mat4 uClip;
  uniform float uPlane, uSolid, uLift, uTime, uPixel;

  vec3 normalAt(vec3 p){
    const vec2 e = vec2(.011, 0.);
    return normalize(vec3(
      dist(p + e.xyy) - dist(p - e.xyy),
      dist(p + e.yxy) - dist(p - e.yxy),
      dist(p + e.yyx) - dist(p - e.yyx)));
  }
  void main(){
    vec3 rd = normalize(vPos - uEye);
    vec3 inv = 1. / rd;
    vec3 a = (-HALF - uEye) * inv, b = (HALF - uEye) * inv;
    vec3 lo = min(a, b), hi = max(a, b);
    float t = max(max(lo.x, lo.y), max(lo.z, 0.));
    float end = min(hi.x, min(hi.y, hi.z));
    float cut = (uPlane - uEye.y) * inv.y;
    bool cap = false;
    if (uEye.y > uPlane) {
      if (rd.y >= 0.) discard;
      if (cut > t) { t = cut; cap = true; }
    } else if (rd.y > 0.) end = min(end, cut);
    if (t >= end) discard;

    vec3 p = uEye + rd * t;
    float d = dist(p);
    vec3 col;
    float edge = 1.;
    if (cap && d < 0.) {
      float v = vol(p).g;
      float rim = smoothstep(-.03, -.002, d);
      col = pal(.10 + v * .84) * (.95 + .35 * v);
      col += pal(.9) * rim * .7;
    } else {
      bool hit = false;
      float near0 = 9., tNear = t;
      for (int i = 0; i < 60; i++) {
        p = uEye + rd * t;
        d = dist(p);
        if (d < .0016) { hit = true; break; }
        if (d / t < near0) { near0 = d / t; tNear = t; }
        t += max(d * .9, .004);
        if (t > end) break;
      }
      if (!hit) {
        edge = 1. - smoothstep(0., uPixel * 1.3, near0);
        if (edge < .02) discard;
        p = uEye + rd * tNear;
      }
      vec3 n = normalAt(p);
      float open = clamp(dist(p + n * .075) / .075, 0., 1.);
      float wide = clamp(dist(p + n * .20) / .20, 0., 1.);
      float key = max(dot(n, uLight), 0.);
      float fres = pow(1. - max(dot(n, -rd), 0.), 3.);
      vec3 r = reflect(rd, n);
      float soft = smoothstep(.55, .92, dot(r, uLight));
      float strip = smoothstep(.86, .97, dot(r, normalize(vec3(-.8, .35, -.35))));
      float near = exp(-max(uPlane - p.y, 0.) * 5.);
      col = pal(.12 + .16 * key + .10 * wide) * (.40 + .95 * key + .35 * uLift);
      // Light leaks out of the grooves.
      float crack = pow(1. - open, 1.7);
      col += pal(.58 + .26 * near + .10 * crack) * crack * (1.05 + 1.5 * near);
      col += pal(.70) * near * .42 * wide;
      col += pal(.50) * fres * 1.05;
      col += (soft * .50 + strip * .35) * mix(vec3(1.), pal(.92), .35) * wide;
    }
    if (hash(floor(p * 34.)) > uSolid) discard;
    vec4 c = uClip * vec4(p, 1.);
    gl_FragDepth = clamp(c.z / c.w * .5 + .5, 0., 1.);
    frag = vec4(col, edge);
  }
`;

/* The unscanned half: loose fuzz that settles into place as the ring reaches it. */
export const fuzzVertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uPlane, uTime, uFuzz, uSize, uAmount, uCover;
  varying float vHeat, vAlpha;
  vec3 swirl(vec3 p){
    return vec3(
      sin(p.y * 5.1 + uTime * .7) + sin(p.z * 9.3 - uTime * .4),
      sin(p.z * 4.7 + uTime * .5) + sin(p.x * 8.1 + uTime * .3),
      sin(p.x * 5.9 - uTime * .6) + sin(p.y * 7.7 + uTime * .5));
  }
  void main(){
    float h = position.y - uPlane;
    float loose = smoothstep(.0, .9, h) * (.12 + aSeed.x * aSeed.x * aSeed.x * 1.7) + .010;
    vec3 p = position + swirl(position + aSeed.xyz * .8) * .085 * loose * (1. + uFuzz * 5.);
    p.y += loose * aSeed.y * .22 * (1. + uFuzz * 3.);
    p += normalize(position + .001) * uFuzz * aSeed.z * 1.3;
    float edge = exp(-max(h, 0.) * 16.);
    float climb = exp(-max(h, 0.) * 2.6);
    vHeat = .22 + .20 * aSeed.w + .26 * climb + .24 * edge;
    vAlpha = smoothstep(-.004, .012, h) * uAmount * step(uCover * .86, aSeed.y) * (.15 + .34 * aSeed.w * aSeed.w + edge * .34);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = vAlpha < .004 ? 0. : uSize * (.42 + aSeed.z * aSeed.z * aSeed.z * 1.5) / -mv.z;
  }
`;
export const fuzzFragment = /* glsl */ `
  uniform sampler2D uPal;
  uniform float uPick, uCover;
  varying float vHeat, vAlpha;
  void main(){
    float r = length(gl_PointCoord - .5);
    float a = smoothstep(.5, .2, r) * min(vAlpha * (1. + uCover * 2.2), 1.);
    if (a < .01) discard;
    vec3 c = texture2D(uPal, vec2(mix(vHeat, vHeat * .55, uCover), uPick)).rgb * (1. + .35 * (1. - uCover));
    gl_FragColor = vec4(c * a, a * uCover);
  }
`;

const spot = /* glsl */ `
  // Five different spots, one per slice. The mask with the same number fits exactly.
  float spot(vec2 p, float k){
    vec2 c = k < .5 ? vec2(.40, .24) : k < 1.5 ? vec2(-.36, .27) : k < 2.5 ? vec2(.02, .40) : k < 3.5 ? vec2(.44, .22) : vec2(-.22, .20);
    float r = k < .5 ? .180 : k < 1.5 ? .200 : k < 2.5 ? .185 : k < 3.5 ? .200 : .18;
    vec2 q = p - c;
    float an = atan(q.y, q.x);
    return length(q) - r * (1. + .16 * sin(an * 3. + k * 2.1) + .09 * sin(an * 5. + k * 4.7));
  }
  vec2 centre(float k){
    return k < .5 ? vec2(.40, .24) : k < 1.5 ? vec2(-.36, .27) : k < 2.5 ? vec2(.02, .40) : k < 3.5 ? vec2(.44, .22) : vec2(-.22, .20);
  }
  float plate(vec2 p){
    vec2 q = abs(p) - vec2(1.06, .84) + .1;
    return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .1;
  }
  // Digits 1 to 5 live side by side in one picture.
  float digit(sampler2D t, vec2 p, vec2 at, float size, float k){
    vec2 q = (p - at) / size + .5;
    // Read first, cut after: reading inside a branch leaves faint lines at its edge.
    float ink = texture(t, vec2((clamp(q.x, 0., 1.) + k) / 5., q.y)).r;
    vec2 out2 = step(.42, abs(q - .5));
    return ink * (1. - max(out2.x, out2.y));
  }
`;

export const sliceVertex = /* glsl */ `
  out vec2 vP;
  void main(){
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
export const sliceFragment = /* glsl */ `
  ${common}
  ${spot}
  in vec2 vP;
  out vec4 frag;
  uniform sampler2D uDigits;
  uniform float uY, uShow, uIndex, uGlow, uWrong, uPlates;
  uniform vec2 uRight, uUp, uCorner;
  void main(){
    vec3 p = vec3(vP.x, uY, vP.y);
    vec2 s = vol(p);
    float d = (s.r * 255. - 128.) / 127. * .32;
    float inside = smoothstep(.006, -.006, d);
    float sp = spot(vP, uIndex);
    float v = s.g;
    v = mix(v, .97 + .05 * sin(vP.x * 90.) * sin(vP.y * 90.), smoothstep(.016, -.02, sp) * inside * .85);
    vec3 col = pal(.08 + v * .86) * (.80 + .35 * v);
    col += pal(.72) * smoothstep(.03, 0., abs(d)) * .75;
    float pl = plate(vP);
    float body = smoothstep(.004, -.004, pl);
    float line = smoothstep(.013, .004, abs(pl + .012));
    vec3 frame = mix(pal(.66), vec3(1., .16, .12) * 1.7, uWrong);
    float a = max(inside * .97, body * uPlates * .20);
    vec3 c = mix(pal(.20) * 1.4, col, inside);
    // Where the right mask should have been.
    float ghost = smoothstep(.012, .004, abs(sp)) * step(.5, fract(atan(vP.y, vP.x) * 9.)) * uWrong;
    c = mix(c, vec3(1.), ghost);
    c = mix(c, frame, line * uPlates);
    a = max(a, line * uPlates);
    float n = digit(uDigits, vec2(dot(vP, uRight), dot(vP, uUp)), uCorner, .26, uIndex) * uPlates;
    c = mix(c, vec3(1.), n);
    a = max(a, n);
    c += pal(.85) * uGlow * inside * .55;
    a *= uShow;
    if (a < .01) discard;
    frag = vec4(c, a);
  }
`;

export const maskFragment = /* glsl */ `
  ${common}
  ${spot}
  in vec2 vP;
  out vec4 frag;
  uniform sampler2D uDigits;
  uniform float uShow, uIndex, uWrong, uTime;
  uniform vec2 uRight, uUp;
  void main(){
    float d = spot(vP, uIndex);
    vec3 good = vec3(.06, .92, 1.), bad = vec3(1., .10, .08);
    vec3 c = mix(good, bad, uWrong) * 1.25;
    float line = smoothstep(.026, .012, abs(d));
    float fill = smoothstep(.004, -.004, d) * (.74 + .14 * step(.5, fract((vP.x + vP.y) * 11. - uTime * .25)));
    float halo = exp(-max(d, 0.) * 17.) * .34;
    float a = max(max(line, fill), halo * step(0., d));
    // The mask wears the number of the slice it was drawn for.
    vec2 m = centre(uIndex);
    vec2 q = vec2(dot(vP - m, uRight), dot(vP - m, uUp));
    float n = digit(uDigits, q, vec2(0.), .30, uIndex);
    a = max(a, n);
    vec3 col = mix(c, vec3(.004, .01, .03), n);
    a *= uShow;
    if (a < .01) discard;
    frag = vec4(col, a);
  }
`;

/* Flat page colour, glow behind the object, and the giant word, all in one pass. */
export const backVertex = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, .9999, 1.); }
`;
export const backFragment = /* glsl */ `
  uniform sampler2D uPal, uWord;
  uniform vec3 uBack, uInk;
  uniform vec4 uRect;      // the word on screen: left, top, width, height in pixels
  uniform vec2 uView, uCentre, uPointer;
  uniform float uPick, uGlowing, uScale, uTime, uIntro, uPoke;
  varying vec2 vUv;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
  }
  float word(vec2 px){
    vec2 q = (px - uRect.xy) / uRect.zw;
    if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 0.;
    return texture2D(uWord, vec2(q.x, 1. - q.y)).r;
  }
  void main(){
    vec2 px = vec2(vUv.x, 1. - vUv.y) * uView;
    vec2 away = (px - uCentre) / uScale;
    float r = length(away * vec2(1., 1.15));
    vec3 glow = texture2D(uPal, vec2(.36, uPick)).rgb * exp(-r * r * 1.1) * .60
              + texture2D(uPal, vec2(.60, uPick)).rgb * exp(-r * r * 4.) * .22;
    vec3 col = uBack + glow * uGlowing;
    if (px.y < uRect.y + uRect.w + 80. && uRect.z > 1.) {
      // Letters fall apart into fuzz near the pointer and before the first scan.
      float seen = smoothstep(0., .12, uIntro * 1.25 - (px.x / uView.x));
      float poke = exp(-dot(px - uPointer, px - uPointer) / (uView.y * uView.y * .022)) * uPoke;
      float loose = clamp(1. - seen + poke, 0., 1.);
      vec2 cell = floor(px / 3.) * 3.;
      vec2 kick = (vec2(h2(cell + floor(uTime * 14.)), h2(cell.yx + 9. + floor(uTime * 14.))) - .5);
      kick += (vec2(n2(px * .03 + uTime), n2(px * .03 - uTime + 40.)) - .5) * .9;
      float a = word(px + kick * loose * uView.y * .16);
      a *= mix(1., step(h2(cell + 3.), .74), loose);
      a = max(a * step(.001, uIntro), word(px) * .13 * (1. - seen));
      float line = exp(-abs(uIntro * 1.25 - .06 - px.x / uView.x) * 26.) * step(uIntro, .985);
      vec3 ink = mix(uInk, texture2D(uPal, vec2(.55 + .4 * h2(cell), uPick)).rgb * 1.5, clamp(loose * 1.5 + line, 0., 1.));
      col = mix(col, ink, a);
    }
    gl_FragColor = vec4(col, 1.);
  }
`;

export const finishFragment = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uTime, uShift;
  uniform vec2 uView;
  varying vec2 vUv;
  vec3 tone(vec3 c){
    // Straight up to .9, then a short shoulder, so flat page colours stay true.
    vec3 over = max(c - .9, 0.);
    return min(c, .9) + .1 * (1. - exp(-over * 22.));
  }
  void main(){
    vec2 off = (vUv - .5) * uShift;
    vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
    c = tone(c);
    c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031)), vec3(1. / 2.4)) - .055, step(.0031308, c));
    float grain = fract(sin(dot(gl_FragCoord.xy + mod(uTime, 7.) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
    gl_FragColor = vec4(c + grain * .022, 1.);
  }
`;
export const finishVertex = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;
