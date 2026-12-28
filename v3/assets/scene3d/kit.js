// Truss Tech · 3D kit shared by every scene (hero, process, market cards, product viewer).
//   · Truss geometry: members are cut to fit (heel cuts, plumb cuts, double-cut webs) with eased edges, and plates
//     sit flush on both faces, centered on each joint. One geometry per truss type, repeated by instancing.
//   · Materials: southern yellow pine as a solid (rings run through the board, so cut ends show end grain) and
//     galvanized plates with punched slots, both computed in the shader: no image downloads, no canvas textures.
//   · Work by others is matte warm-grey "clay", like an architect's model. Only trusses are wood and steel.
//   · One lighting rig: analytic softboxes for reflections and fill, one warm key light with contact-hardening shadows.
import * as THREE from "three";
export { THREE };

// ---------------------------------------------------------------- numbers
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const span = (t, a, b) => clamp01((t - a) / (b - a)); // progress of t inside [a, b]
export const ease = {
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutSine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
  outQuint: (t) => 1 - Math.pow(1 - t, 5),
  // lands with weight: decelerates, touches down, a hair of give
  settle: (t) => (t >= 1 ? 1 : 1 - Math.pow(1 - t, 3) * Math.cos(t * 4.2)),
};

// ---------------------------------------------------------------- quality tier
// high: desktop GPU (post-processing, 4x MSAA, 2k shadows) · mid: phones and tablets (direct render, lighter shader).
// Without WebGL 2, with reduced data or very low memory, hero-3d.js never loads this file and the posters stay.
export const tier = (() => {
  const q = new URLSearchParams(location.search).get("q3d");
  if (q === "high" || q === "mid") return q;
  const touch = matchMedia("(pointer: coarse)").matches, small = Math.min(innerWidth, screen.width || innerWidth) < 900;
  return touch || small || (navigator.hardwareConcurrency || 4) < 4 || (navigator.deviceMemory || 8) < 4 ? "mid" : "high";
})();
export const HIGH = tier === "high";
// Hand the main thread back between setup steps so the page stays responsive.
export const breathe = () => (globalThis.scheduler && scheduler.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0)));

// ---------------------------------------------------------------- shader chunks shared by all materials
// Filmic look: AgX (keeps the pine pale instead of orange) with a touch of contrast and saturation.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  "vec3 CustomToneMapping( vec3 color ) { return color; }",
  `vec3 CustomToneMapping( vec3 color ) {
    color = saturate( AgXToneMapping( color ) );
    float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
    color = mix( vec3( l ), color, 1.22 );
    color = saturate( color );
    return saturate( pow( color, vec3( 1.16 ) ) * 1.12 );
  }`);

// Contact-hardening shadows: a small blocker search, then a rotated disc whose size follows the gap to the caster.
// light.shadow.radius is the light's apparent size.
{
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, a = src.indexOf("#if defined( SHADOWMAP_TYPE_PCF )"), b = src.indexOf("#elif defined( SHADOWMAP_TYPE_PCF_SOFT )");
  if (a > 0 && b > a) THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      vec2 tx = 1.0 / shadowMapSize;
      float rot = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
      float zb = 0.0, nb = 0.0;
      for ( int i = 0; i < 6; i ++ ) {
        float an = rot + float( i ) * 2.39996; float q = sqrt( ( float( i ) + 0.5 ) / 6.0 );
        float d = unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy + vec2( cos( an ), sin( an ) ) * q * tx * ( 2.0 + shadowRadius * 3.0 ) ) );
        if ( d < shadowCoord.z ) { zb += d; nb += 1.0; }
      }
      if ( nb > 0.0 ) {
        float pen = clamp( ( shadowCoord.z - zb / nb ) * shadowRadius * 260.0, 1.1, 2.0 + shadowRadius * 4.0 );
        shadow = 0.0;
        for ( int i = 0; i < 14; i ++ ) {
          float an = rot + float( i ) * 2.39996; float q = sqrt( ( float( i ) + 0.5 ) / 14.0 );
          shadow += texture2DCompare( shadowMap, shadowCoord.xy + vec2( cos( an ), sin( an ) ) * q * tx * pen, shadowCoord.z );
        }
        shadow /= 14.0;
      }
    ` + src.slice(b);
}

const NOISE = `
  float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }`;

// The dark studio every scene sits in. Used by the backdrop and by anything that fades into it, so they match exactly.
export const BACKDROP = `
  uniform vec2 uRes; uniform vec2 uBgC;
  vec3 ttBg(vec2 fc){ vec2 p = fc / uRes; float d = distance(p * vec2(1.35, 1.), uBgC * vec2(1.35, 1.));
    return mix(vec3(.0315,.0296,.0262), vec3(.0088,.0083,.0072), smoothstep(0., .95, d)); }`;

const LIGHT = `
  uniform vec3 uTop, uMid, uBot; uniform vec4 uBoxD[3]; uniform vec3 uBoxC[3]; uniform float uFill;
  vec3 ttEnv(vec3 d, float r){
    float s = mix(.05, 1.05, r);
    vec3 c = mix(uMid, uTop, smoothstep(0., mix(.45, 1.1, r), d.y)); c = mix(c, uBot, smoothstep(0., mix(.12, .9, r), -d.y));
    for (int i = 0; i < 3; i ++) c += uBoxC[i] * smoothstep(uBoxD[i].w - s, uBoxD[i].w + s * .35, dot(d, uBoxD[i].xyz)) * mix(1., .32, r);
    return c; }
  vec3 ttFill(vec3 n){ vec3 c = n.y > 0. ? mix(uMid, uTop, n.y) : mix(uMid, uBot, -n.y);
    for (int i = 0; i < 3; i ++) { float k = max(0., dot(n, uBoxD[i].xyz) * .6 + .4); c += uBoxC[i] * k * k * .16; } return c * uFill; }`;

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const box4 = (x, y, z, w) => { const v = V3(x, y, z).normalize(); return new THREE.Vector4(v.x, v.y, v.z, w); };
const RIGS = {
  // dark studio with late-afternoon warmth: warm key side, cool overhead strip, low amber kicker
  dusk: { top: [0.27, 0.285, 0.31], mid: [0.175, 0.165, 0.152], bot: [0.085, 0.076, 0.066], fill: 1.25,
    boxes: [[-0.7, 0.55, 0.5, 0.86, 3.1, 2.55, 1.85], [0.25, 0.9, -0.35, 0.8, 1.05, 1.15, 1.3], [0.85, 0.2, -0.5, 0.9, 1.5, 0.95, 0.42]] },
  // light page (cards, product viewer): bright, neutral-warm surroundings
  day: { top: [0.86, 0.9, 0.96], mid: [0.6, 0.585, 0.565], bot: [0.4, 0.36, 0.31], fill: 0.84,
    boxes: [[-0.6, 0.6, 0.55, 0.82, 1.9, 1.75, 1.5], [0.4, 0.85, -0.3, 0.8, 0.8, 0.84, 0.9], [0.9, 0.15, -0.4, 0.9, 0.6, 0.5, 0.34]] },
};

// Uniforms shared by the materials of one scene. reveal = pool of light around (x, z): outside it, everything melts into the backdrop.
export function look(rig = "dusk") {
  const R = RIGS[rig], c = (a) => new THREE.Color(...a);
  return {
    uTop: { value: c(R.top) }, uMid: { value: c(R.mid) }, uBot: { value: c(R.bot) }, uFill: { value: R.fill },
    uBoxD: { value: R.boxes.map((b) => box4(b[0], b[1], b[2], b[3])) }, uBoxC: { value: R.boxes.map((b) => c(b.slice(4))) },
    uRes: { value: new THREE.Vector2(1, 1) }, uBgC: { value: new THREE.Vector2(0.62, 0.55) },
  };
}

// kind: wood | plate | clay | steel
function patch(mat, kind, U, { reveal = null, defs = {} } = {}) {
  const lumber = kind === "wood" || kind === "plate";
  const D = { ...defs, ...(reveal ? { TT_REVEAL: 1 } : {}), ...(HIGH ? { TT_HIGH: 1 } : {}) };
  mat.defines = { ...mat.defines, ...D };
  mat.customProgramCacheKey = () => "tt-" + kind + JSON.stringify(D);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); if (reveal) sh.uniforms.uReveal = reveal;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWP;
        ${lumber ? `attribute vec3 aBoard; attribute vec4 aSeed; varying vec3 vB; varying vec4 vS;
        #ifdef USE_INSTANCING
          attribute float aInst;
        #endif` : ""}`)
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 ttw = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          ttw = instanceMatrix * ttw;
        #endif
        vWP = (modelMatrix * ttw).xyz;
        ${lumber ? `vB = aBoard; vS = aSeed;
        #ifdef USE_INSTANCING
          vS.x = fract(vS.x + aInst * .6180339);
        #endif` : ""}`);
    let f = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWP; ${lumber ? "varying vec3 vB; varying vec4 vS;" : ""}
      ${reveal ? "uniform vec4 uReveal;" : ""}
      ${NOISE} ${LIGHT} ${BACKDROP}
      vec3 ttBump(vec3 pos, vec3 n, float h, float fd){ vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx);
        float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - g); }`);
    f = f.replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>
      { vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix), wv = inverseTransformDirection(geometryViewDir, viewMatrix);
        irradiance += ttFill(wn) * PI;
        radiance += ttEnv(reflect(-wv, wn), material.roughness); }`);
    if (reveal) f = f.replace("#include <opaque_fragment>", `#include <opaque_fragment>
      { float k = 1. - smoothstep(uReveal.z * (1. - uReveal.w), uReveal.z, length(vWP.xz - uReveal.xy));
        gl_FragColor.rgb = mix(ttBg(gl_FragCoord.xy), gl_FragColor.rgb, k * k); }`);

    if (kind === "wood") f = f.replace("#include <map_fragment>", `
      float ttR = .74, ttH = 0.;
      { // solid pine: annual rings around a pith line that drifts along the board
        float sd = vS.x, an = 6.2831 * h11(sd * 917. + 1.3), pr = mix(.03, .12, h11(sd * 371. + 4.));
        vec2 pith = vec2(cos(an), sin(an) * .7) * pr;
        float x = vB.x + sd * 41.;
        vec2 wob = vec2(vn(vec2(x * .8, sd * 191.)), vn(vec2(x * 1.05, sd * 191. + 7.))) - .5;
        #ifdef TT_HIGH
          wob += .22 * (vec2(vn(vec2(x * 3.7, sd * 91.)), vn(vec2(x * 4.1, sd * 91. + 5.))) - .5);
        #endif
        vec2 q = vB.yz - pith + wob * .03;
        // knots: the grain flows around them
        float cell = floor(x / .7), has = step(.6, h11(cell * 3.1 + sd * 110.)), kr = mix(.005, .012, h11(cell * 7.7 + sd * 70.));
        vec2 kd = vec2((x - (cell + .2 + .6 * h11(cell + sd * 73.)) * .7) * .6, vB.y - (h11(cell * 5.3 + sd * 31.) - .5) * .055);
        float kl = length(kd), kf = has * exp(-kl * kl / (kr * kr * 5.));
        q.x += sign(kd.y) * kr * 1.1 * kf;
        float sp = mix(.0036, .0068, h11(sd * 531.)), rr = length(q);
        float t = rr / sp + (vn(vec2(x * 1.6, rr * 150.)) - .5) * .4, fw = max(fwidth(rr / sp), .0001), fr = fract(t);
        float late = smoothstep(.3, .84, fr) * (1. - smoothstep(max(.3, .92 - fw * 1.2), 1., fr)), vis = 1. - smoothstep(.16, .5, fw);
        late = mix(.34, late, vis);
        float kn = has * (1. - smoothstep(kr * .55, kr * .95, kl)) * (1. - vS.w);
        vec3 early = vec3(.735,.555,.315), dark = vec3(.47,.262,.098);
        vec3 c = mix(early, dark, late * .82);
        #ifdef TT_HIGH
          float fv = vB.y * 1.7 + vB.z * 2.3, fib = vn(vec2(x * 16., fv * 620.)), fvis = 1. - smoothstep(.3, 1.2, fwidth(fv * 620.));
          c *= 1. + (fib - .5) * .26 * fvis; ttH += (fib - .5) * .00006 * fvis;
        #endif
        c = mix(c, vec3(.16,.075,.03), kn * .85); c *= 1. - kf * .16 * (1. - kn);
        c *= mix(.84, 1.1, h11(sd * 77.)); c = mix(c, c * vec3(1.05,.98,.88), h11(sd * 133.)); // board to board
        c *= .94 + .12 * vn(vec2(x * 1.3, vB.y * 9. + sd * 30.)); // broad staining
        c *= mix(1., .7, vS.w); // sawn ends drink light
        diffuseColor.rgb = c;
        ttH += (late * .5 - kn) * .00012 * vis; ttR = mix(.8, .62, late) + vS.w * .16;
      }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = ttR;")
      .replace("#include <normal_fragment_maps>", HIGH ? "normal = ttBump(-vViewPosition, normal, ttH, faceDirection);" : "");

    if (kind === "plate") f = f.replace("#include <map_fragment>", `
      float ttR = .4, ttH = 0., ttM = .9;
      { // vB.xy = position on the plate in meters, vS = (seed, width, height, is rim)
        vec2 p = vB.xy; float px = .0254, py = .0068, row = floor(p.y / py + .5);
        vec2 c = vec2((fract(p.x / px + .5 * mod(row, 2.)) - .5) * px, p.y - row * py), d2 = abs(c) - vec2(.0048, .0012);
        float d = length(max(d2, 0.)) + min(max(d2.x, d2.y), 0.) - .0006;
        float inside = step(abs(p.x), vS.y * .5 - .006) * step(abs(p.y), vS.z * .5 - .003) * (1. - vS.w), aa = max(fwidth(p.x), fwidth(p.y));
        float slot = (1. - smoothstep(-aa * .6, aa * .6 + .0001, d)) * inside, far = smoothstep(.002, .0055, aa);
        slot = mix(slot, .2 * inside, far);
        float sp = 0.;
        #ifdef TT_HIGH
          { vec2 g = (p + vS.x * 9.) / .011, gi = floor(g), gf = fract(g); float m = 9., id = 0.; // zinc spangle
            for (int y = -1; y <= 1; y ++) for (int x = -1; x <= 1; x ++) { vec2 o = vec2(x, y), k = o + vec2(h21(gi + o), h21(gi + o + 17.)) - gf; float e = dot(k, k); if (e < m) { m = e; id = h21(gi + o + 41.); } }
            sp = (id - .5) * (1. - smoothstep(.003, .012, aa)); }
        #endif
        diffuseColor.rgb = vec3(.62,.635,.65) * (1. + sp * .3) * mix(.94, 1.06, h11(vS.x * 91.));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.022,.019,.016), slot * .93);
        ttM = mix(.86, .0, slot); ttR = mix(.4 + sp * .22, .95, slot);
        ttH = smoothstep(-.0004, .0014, d) * .0005 * inside * (1. - far);
      }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = ttR;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = ttM;")
      .replace("#include <normal_fragment_maps>", HIGH ? "normal = ttBump(-vViewPosition, normal, ttH, faceDirection);" : "");

    if (kind === "clay" && HIGH) f = f.replace("#include <map_fragment>", `
      { float g = vn(vWP.xz * 2.1 + vWP.y * 1.7), g2 = vn(vWP.xz * 23. + vWP.y * 19.); diffuseColor.rgb *= .95 + .07 * g + .035 * g2 * (1. - smoothstep(.02, .1, fwidth(vWP.x) + fwidth(vWP.z))); }`);
    sh.fragmentShader = f;
  };
  return mat;
}

// All materials of one scene. U = look(); reveal is optional (a vec4 uniform: center x, center z, radius, softness).
// clay: tint of the grey model, to keep it neutral under a warm key light.
export function materials(U, { reveal = null, clay = [1, 1, 1] } = {}) {
  const std = (o) => new THREE.MeshStandardMaterial(o), o = { reveal }, tint = new THREE.Color(...clay);
  return {
    U, reveal,
    wood: patch(std({ roughness: 0.74, metalness: 0 }), "wood", U, o),
    plate: patch(std({ roughness: 0.4, metalness: 0.9, side: THREE.DoubleSide }), "plate", U, o),
    clay: patch(std({ color: tint, vertexColors: true, roughness: 0.94, metalness: 0 }), "clay", U, o),
    steel: patch(std({ vertexColors: true, roughness: 0.46, metalness: 0.72 }), "steel", U, o),
    // a clay that can be cut by a plane (the finished house opens to show the trusses)
    clayCut: (planes) => patch(std({ color: tint, vertexColors: true, roughness: 0.94, metalness: 0, clippingPlanes: planes, clipShadows: true, side: THREE.DoubleSide }), "clay", U, { reveal, defs: { TT_CUT: 1 } }),
    gold: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.12, 0.3), transparent: true, depthWrite: false }),
  };
}

// Full-screen backdrop in clip space.
export function backdrop(U) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: U,
    vertexShader: "void main(){ gl_Position = vec4(position.xy, 1.0, 1.0); }",
    fragmentShader: `${BACKDROP} void main(){ gl_FragColor = vec4(ttBg(gl_FragCoord.xy), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  m.frustumCulled = false; m.renderOrder = -100; return m;
}

// Key light with a tight shadow box around `size` meters.
export function keyLight(color, intensity, dir, size, { map = HIGH ? 2048 : 1024, soft = 1.2, depth = 60 } = {}) {
  const l = new THREE.DirectionalLight(color, intensity); l.castShadow = true;
  l.shadow.mapSize.set(map, map); Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.5, far: depth });
  l.shadow.bias = -0.0006; l.shadow.normalBias = 0.018; l.shadow.radius = soft;
  const d = V3(...dir).normalize().multiplyScalar(depth * 0.5);
  l.userData.aim = (x, y, z) => { l.target.position.set(x, y, z); l.position.set(x + d.x, y + d.y, z + d.z); l.target.updateMatrixWorld(); };
  l.userData.aim(0, 0, 0);
  return l;
}

// ---------------------------------------------------------------- lumber writer
// Members are strips cut by lines. A cut line [nx, ny, c] keeps the points with nx·x + ny·y <= c.
const L2 = (p, d) => [d[1], -d[0], d[1] * p[0] - d[0] * p[1]]; // keep the left side of a line through p along d
const R2 = (p, d) => [-d[1], d[0], -d[1] * p[0] + d[0] * p[1]]; // keep the right side

// A sawn member from a to b, w deep in the truss plane. Each end is cut by up to two lines (double-cut webs).
export function member(a, b, w, endA = [], endB = []) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-6, ux = dx / L, uy = dy / L;
  const ox = (a[0] + b[0]) / 2, oy = (a[1] + b[1]) / 2, h = w / 2;
  const end = (lines, s) => {
    const cs = lines.map(([nx, ny, c]) => ({ p: nx * ux + ny * uy, q: -nx * uy + ny * ux, c: c - nx * ox - ny * oy })).filter((l) => s * l.p > 0.03);
    cs.push({ p: s, q: 0, c: L / 2 + (cs.length ? 0.35 : 0) });
    const at = (v) => { let best = cs[0], bu = Infinity; for (const l of cs) { const u = (l.c - l.q * v) / l.p; if (s * u < bu) { bu = s * u; best = l; } } return [s * bu, best]; };
    const [ub, lb] = at(-h), [ut, lt] = at(h);
    let mid = [(ub + ut) / 2, 0];
    if (lb !== lt) { const k = lb.q / lb.p - lt.q / lt.p, v = k ? (lb.c / lb.p - lt.c / lt.p) / k : 0; if (Math.abs(v) < h) mid = [(lb.c - lb.q * v) / lb.p, v]; }
    return [[ub, -h], mid, [ut, h]];
  };
  const A = end(endA, -1), B = end(endB, 1);
  return { o: [ox, oy], a: Math.atan2(dy, dx), w, hex: [...A[0], ...B[0], ...B[1], ...B[2], ...A[2], ...A[1]] };
}

// Growing vertex buffers for wood and plates (position, normal, board coordinates, seed). Can be rewritten every frame.
export class Lumber {
  constructor(verts = 2048, idx = 8192) { this.alloc(verts, idx); this.v = 0; this.k = 0; }
  alloc(nv, ni) {
    const g = (A, n, old) => { const a = new A(n); if (old) a.set(old); return a; };
    this.pos = g(Float32Array, nv * 3, this.pos); this.nor = g(Float32Array, nv * 3, this.nor);
    this.brd = g(Float32Array, nv * 3, this.brd); this.sed = g(Float32Array, nv * 4, this.sed); this.idx = g(Uint32Array, ni, this.idx);
    this.nv = nv; this.ni = ni;
  }
  room(v, k) { if (this.v + v > this.nv || this.k + k > this.ni) this.alloc(Math.max(this.nv * 2, this.v + v), Math.max(this.ni * 2, this.k + k)); }
  put(x, y, z, nx, ny, nz, bx, by, bz, s0, s1, s2, s3, M) {
    const v = this.v++, a = v * 3, b = v * 4;
    if (M) { // rigid transform (column-major 4x4)
      const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14];
      const N = M[0] * nx + M[4] * ny + M[8] * nz, O = M[1] * nx + M[5] * ny + M[9] * nz, P = M[2] * nx + M[6] * ny + M[10] * nz;
      x = X; y = Y; z = Z; nx = N; ny = O; nz = P;
    }
    this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z; this.nor[a] = nx; this.nor[a + 1] = ny; this.nor[a + 2] = nz;
    this.brd[a] = bx; this.brd[a + 1] = by; this.brd[a + 2] = bz; this.sed[b] = s0; this.sed[b + 1] = s1; this.sed[b + 2] = s2; this.sed[b + 3] = s3;
    return v;
  }
  tri(a, b, c) { this.idx[this.k++] = a; this.idx[this.k++] = b; this.idx[this.k++] = c; }
  // A cut member, T thick, with eased edges of radius c (rounded shading, no extra vertices).
  board(m, T, seed, { c = 0.0022, z = 0, M = null } = {}) {
    this.room(36, 132);
    const H = m.hex, ca = Math.cos(m.a), sa = Math.sin(m.a), ox = m.o[0], oy = m.o[1], hz = T / 2, F = new Array(12), N = new Array(12);
    for (let j = 0; j < 6; j++) { const k = (j + 1) % 6, ex = H[k * 2] - H[j * 2], ey = H[k * 2 + 1] - H[j * 2 + 1], l = Math.hypot(ex, ey) || 1e-9; N[j * 2] = ey / l; N[j * 2 + 1] = -ex / l; }
    for (let j = 0; j < 6; j++) { // corner pulled in by c along both edges
      const i = (j + 5) % 6, ax = N[i * 2], ay = N[i * 2 + 1], bx = N[j * 2], by = N[j * 2 + 1], d = 1 + ax * bx + ay * by, q = c / Math.max(d, 0.35);
      F[j * 2] = H[j * 2] - (ax + bx) * q; F[j * 2 + 1] = H[j * 2 + 1] - (ay + by) * q;
    }
    const P = (u, v, z1, nu, nv, nz, e) => this.put(ox + u * ca - v * sa, oy + u * sa + v * ca, z + z1, nu * ca - nv * sa, nu * sa + nv * ca, nz, u, v, z1, seed, 0, 0, e, M);
    const f = this.v; for (let j = 0; j < 6; j++) P(F[j * 2], F[j * 2 + 1], hz, 0, 0, 1, 0);
    const b = this.v; for (let j = 0; j < 6; j++) P(F[j * 2], F[j * 2 + 1], -hz, 0, 0, -1, 0);
    for (let j = 1; j < 5; j++) { this.tri(f, f + j, f + j + 1); this.tri(b, b + j + 1, b + j); }
    for (let j = 0; j < 6; j++) {
      const k = (j + 1) % 6, e = j === 0 || j === 3 ? 0 : 1, nu = N[j * 2], nv = N[j * 2 + 1], s = this.v;
      P(H[j * 2], H[j * 2 + 1], hz - c, nu, nv, 0, e); P(H[k * 2], H[k * 2 + 1], hz - c, nu, nv, 0, e);
      P(H[k * 2], H[k * 2 + 1], c - hz, nu, nv, 0, e); P(H[j * 2], H[j * 2 + 1], c - hz, nu, nv, 0, e);
      this.tri(s, s + 3, s + 2); this.tri(s, s + 2, s + 1);
      if (c > 0) { this.tri(f + j, s, s + 1); this.tri(f + j, s + 1, f + k); this.tri(b + j, s + 2, s + 3); this.tri(b + j, b + k, s + 2); }
    }
  }
  // A pair of connector plates pressed on both faces of a joint. lift = distance still to press (m).
  plates(p, T, seed, { lift = 0, back = true, size = 1, M = null } = {}) {
    const w = p.w * size, h = p.h * size, ca = Math.cos(p.a || 0), sa = Math.sin(p.a || 0), th = 0.0014, hw = w / 2, hh = h / 2;
    for (const s of back ? [1, -1] : [1]) {
      this.room(20, 30);
      const z0 = s * (T / 2 - 0.0002 + lift), z1 = z0 + s * th, s0 = hash(seed * 7 + s);
      const P = (u, v, z, nu, nv, nz, e) => this.put(p.x + u * ca - v * sa, p.y + u * sa + v * ca, z, nu * ca - nv * sa, nu * sa + nv * ca, nz, u, v, z, s0, w, h, e, M);
      const q = this.v; P(-hw, -hh, z1, 0, 0, s, 0); P(hw, -hh, z1, 0, 0, s, 0); P(hw, hh, z1, 0, 0, s, 0); P(-hw, hh, z1, 0, 0, s, 0);
      if (s > 0) { this.tri(q, q + 1, q + 2); this.tri(q, q + 2, q + 3); } else { this.tri(q, q + 2, q + 1); this.tri(q, q + 3, q + 2); }
      const C = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], En = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let j = 0; j < 4; j++) {
        const A = C[j], B = C[(j + 1) % 4], [nu, nv] = En[j], e = this.v;
        P(A[0], A[1], z1, nu, nv, 0, 1); P(B[0], B[1], z1, nu, nv, 0, 1); P(B[0], B[1], z0, nu, nv, 0, 1); P(A[0], A[1], z0, nu, nv, 0, 1);
        if (s > 0) { this.tri(e, e + 3, e + 2); this.tri(e, e + 2, e + 1); } else { this.tri(e, e + 2, e + 3); this.tri(e, e + 1, e + 2); }
      }
    }
  }
  reset() { this.v = 0; this.k = 0; }
  // Copy into (or create) a BufferGeometry. Dynamic geometries keep their buffers and only change the draw range.
  geometry(g, dynamic = false) {
    const make = (a, n) => { const t = new THREE.BufferAttribute(dynamic ? a : a.slice(0, this.v * n), n); if (dynamic) t.setUsage(THREE.DynamicDrawUsage); return t; };
    if (!g) {
      g = new THREE.BufferGeometry();
      g.setAttribute("position", make(this.pos, 3)); g.setAttribute("normal", make(this.nor, 3)); g.setAttribute("aBoard", make(this.brd, 3)); g.setAttribute("aSeed", make(this.sed, 4));
      g.setIndex(new THREE.BufferAttribute(dynamic ? this.idx : this.idx.slice(0, this.k), 1));
    }
    if (dynamic) { for (const k of ["position", "normal", "aBoard", "aSeed"]) g.attributes[k].needsUpdate = true; g.index.needsUpdate = true; g.setDrawRange(0, this.k); }
    return g;
  }
}

// ---------------------------------------------------------------- truss profiles
// Each returns { members, plates, T } in the truss plane: bearing at y = 0, centered on x = 0. The first four members are
// always top chord left, top chord right, bottom chord left, bottom chord right (long bottom chords are spliced).
const W4 = 0.089, W2 = 0.038, BUTT = 0.006;

// Webs meet at nodes: each web end is cut by the chord faces of its node and by the bisector with its neighbors.
function cutWebs(list, w) {
  const at = new Map(), dir = (a, b) => { const l = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]); return [(b.p[0] - a.p[0]) / l, (b.p[1] - a.p[1]) / l]; };
  const add = (n, d) => { if (!at.has(n)) at.set(n, []); at.get(n).push(d); };
  list.forEach(([a, b]) => { add(a, dir(a, b)); add(b, dir(b, a)); });
  const lines = (n, d) => [...n.f, ...at.get(n).filter((e) => e[0] * d[0] + e[1] * d[1] < 0.9999).map((e) => { const x = e[0] - d[0], y = e[1] - d[1]; return [x, y, x * n.p[0] + y * n.p[1]]; })];
  return list.map(([a, b, ww = w]) => member(a.p, b.p, ww, lines(a, dir(a, b)), lines(b, dir(b, a))));
}

function gableChords({ H, m, oh, Wt = W4, Wb = W4, splice = 0.18, heel = 0 }) {
  const b0 = BUTT + heel, k = Math.hypot(1, m), yIn = (x) => b0 + m * (H - Math.abs(x)); // underside of the top chords
  const ax = (x, s) => yIn(0) + (s < 0 ? m * x : -m * x) + (Wt / 2) * k; // chord axis height at x
  const TL = member([-H - oh, ax(-H - oh, -1)], [0, ax(0, -1)], Wt, [[-1, 0, H + oh]], [[1, 0, 0]]);
  const TR = member([0, ax(0, 1)], [H + oh, ax(H + oh, 1)], Wt, [[-1, 0, 0]], [[1, 0, H + oh]]);
  const under = [R2([-H, b0], [1, m]), R2([H, b0], [1, -m])], xs = H * splice;
  const BL = member([-H, Wb / 2], [xs, Wb / 2], Wb, [heel ? [-1, 0, H] : under[0]], [[1, 0, xs]]);
  const BR = member([xs, Wb / 2], [H, Wb / 2], Wb, [[-1, 0, -xs]], [heel ? [1, 0, H] : under[1]]);
  const floor = [L2([0, Wb], [1, 0])];
  return {
    chords: [TL, TR, BL, BR], rise: yIn(0), yIn, crown: yIn(0) + Wt * k, k,
    top: (x) => ({ p: [x, yIn(x)], f: Math.abs(x) < 1e-6 ? under : [x < 0 ? under[0] : under[1]] }),
    bot: (x) => ({ p: [x, Wb], f: floor }), Wb, Wt, H, m, xs, under, heel,
  };
}
const heelPlates = (g) => [-1, 1].map((s) => (g.heel ? { x: s * (g.H - 0.055), y: g.Wb * 0.62, w: 0.1, h: 0.13 } : { x: s * (g.H - 0.155), y: g.Wb * 0.66, w: 0.2, h: 0.1 }));
const peakPlate = (g) => ({ x: 0, y: g.rise - 0.012, w: 0.15, h: 0.128 });
const topPlate = (g, x, w = 0.1, h = 0.076) => ({ x: x + (x < 0 ? -1 : 1) * g.m * 0.014, y: g.yIn(x) + 0.014, w, h, a: (x < 0 ? 1 : -1) * Math.atan(g.m) });
const botPlate = (g, x, w = 0.127, h = 0.1) => ({ x, y: g.Wb - 0.018, w, h });
const splicePlate = (g) => ({ x: g.xs, y: g.Wb / 2, w: 0.15, h: 0.076 });
const done = (g, webs, plates, w = W4 * 0.79) => ({ members: [...g.chords, ...cutWebs(webs, w)], plates, T: W2, rise: g.rise, crown: g.crown, H: g.H, m: g.m, yTop: (x) => g.yIn(x) + g.Wt * g.k });

export const PROFILES = {
  fink(o = {}) {
    const g = gableChords({ H: 4.15, m: 0.5, oh: 0.46, ...o }), P = g.top(0), H = g.H, bl = g.bot(-H / 3), br = g.bot(H / 3), tl = g.top(-H / 2), tr = g.top(H / 2);
    return done(g, [[tl, bl], [bl, P], [P, br], [br, tr]],
      [...heelPlates(g), peakPlate(g), topPlate(g, -H / 2), topPlate(g, H / 2), botPlate(g, -H / 3), botPlate(g, H / 3), splicePlate(g)]);
  },
  howe(o = {}) {
    const g = gableChords({ H: 4.15, m: 0.5, oh: 0.46, ...o }), P = g.top(0), H = g.H, c = g.bot(0), tl = g.top(-H / 2), tr = g.top(H / 2), bl = g.bot(-H / 2), br = g.bot(H / 2);
    return done(g, [[bl, tl], [tl, c], [c, P], [c, tr], [tr, br]],
      [...heelPlates(g), peakPlate(g), topPlate(g, -H / 2), topPlate(g, H / 2), botPlate(g, -H / 2, 0.1, 0.076), botPlate(g, 0, 0.2, 0.128), botPlate(g, H / 2, 0.1, 0.076), splicePlate({ ...g })]);
  },
  fan(o = {}) {
    const g = gableChords({ H: 4.15, m: 0.5, oh: 0.46, ...o }), P = g.top(0), H = g.H, bl = g.bot(-H * 0.36), br = g.bot(H * 0.36);
    const t = [-0.66, -0.33, 0.33, 0.66].map((k) => g.top(H * k));
    return done(g, [[t[0], bl], [bl, t[1]], [bl, P], [P, br], [br, t[2]], [br, t[3]]],
      [...heelPlates(g), peakPlate(g), ...[-0.66, -0.33, 0.33, 0.66].map((k) => topPlate(g, H * k)), botPlate(g, -H * 0.36, 0.2, 0.128), botPlate(g, H * 0.36, 0.2, 0.128), splicePlate(g)]);
  },
  scissor(o = {}) { // sloped bottom chords for a vaulted ceiling
    const H = 4.15, m = 0.5, oh = 0.46, b0 = BUTT, k = Math.hypot(1, m), mb = m * 0.5, kb = Math.hypot(1, mb), Wt = W4;
    const g = gableChords({ H, m, oh, ...o }), low = (x) => mb * (H - Math.abs(x)); // underside of the bottom chords
    const axb = (x) => low(x) + (Wt / 2) * kb, up = [L2([-H, Wt * kb], [1, mb]), L2([H, Wt * kb], [1, -mb])];
    const BL = member([-H, axb(-H)], [0, axb(0)], Wt, [g.under[0]], [[1, 0, 0]]), BR = member([0, axb(0)], [H, axb(H)], Wt, [[-1, 0, 0]], [g.under[1]]);
    g.chords = [g.chords[0], g.chords[1], BL, BR];
    const bot = (x) => ({ p: [x, low(x) + Wt * kb], f: x === 0 ? [L2([0, low(0) + Wt * kb], [1, 0])] : [x < 0 ? up[0] : up[1]] });
    const P = g.top(0), c = bot(0), tl = g.top(-H / 2), tr = g.top(H / 2), bl = bot(-H * 0.42), br = bot(H * 0.42);
    const lp = (x, w, h) => ({ x, y: low(x) + Wt * kb - 0.02, w, h, a: x === 0 ? 0 : (x < 0 ? 1 : -1) * Math.atan(mb) });
    return done(g, [[bl, tl], [tl, c], [c, P], [c, tr], [tr, br]],
      [{ x: -H + 0.26, y: low(-H + 0.26) + 0.085, w: 0.24, h: 0.1, a: Math.atan(m * 0.75) }, { x: H - 0.26, y: low(H - 0.26) + 0.085, w: 0.24, h: 0.1, a: -Math.atan(m * 0.75) },
        peakPlate(g), topPlate(g, -H / 2), topPlate(g, H / 2), lp(-H * 0.42, 0.1, 0.076), lp(0, 0.2, 0.15), lp(H * 0.42, 0.1, 0.076)]);
  },
  mono() { // single slope
    const H = 4.15, m = 0.29, oh = 0.46, W = W4, k = Math.hypot(1, m), yIn = (x) => BUTT + m * (x + H), ax = (x) => yIn(x) + (W / 2) * k;
    const TL = member([-H - oh, ax(-H - oh)], [H * 0.16, ax(H * 0.16)], W, [[-1, 0, H + oh]], [[1, 0, H * 0.16]]), TR = member([H * 0.16, ax(H * 0.16)], [H, ax(H)], W, [[-1, 0, -H * 0.16]], [[1, 0, H]]);
    const under = R2([-H, BUTT], [1, m]), xs = -H * 0.2;
    const BL = member([-H, W / 2], [xs, W / 2], W, [under], [[1, 0, xs]]), BR = member([xs, W / 2], [H, W / 2], W, [[-1, 0, -xs]], [[1, 0, H]]);
    const fl = [L2([0, W], [1, 0])], bot = (x) => ({ p: [x, W], f: fl }), top = (x) => ({ p: [x, yIn(x)], f: [under] });
    const e = H - W / 2, b1 = bot(-H / 3), b2 = bot(H / 3), t1 = top(-H / 3), t2 = top(H / 3), be = bot(e), te = top(e);
    const webs = cutWebs([[b1, t1], [t1, b2], [b2, t2], [t2, be], [be, te]], W * 0.79), tp = (x) => ({ x, y: yIn(x) + 0.014, w: 0.1, h: 0.076, a: Math.atan(m) });
    return { members: [TL, TR, BL, BR, ...webs], T: W2, H, m, rise: yIn(H), crown: ax(H) + W,
      plates: [{ x: -H + 0.2, y: 0.058, w: 0.24, h: 0.1 }, tp(-H / 3), tp(H / 3), tp(H * 0.16), { x: H - 0.06, y: yIn(H - 0.06) + 0.01, w: 0.1, h: 0.13 },
        ...[-H / 3, H / 3].map((x) => ({ x, y: W - 0.018, w: 0.127, h: 0.1 })), { x: H - 0.07, y: W - 0.02, w: 0.127, h: 0.1 }, { x: xs, y: W / 2, w: 0.15, h: 0.076 }] };
  },
  attic() { // a room inside the roof: deep bottom chord, side posts and collar
    const g = gableChords({ H: 4.15, m: 0.72, oh: 0.36, Wt: 0.14, Wb: 0.184, splice: 0.02 }), H = g.H, ax = H * 0.4, cy = 2.32, cx = H - (cy - BUTT) / g.m;
    const bl = g.bot(-ax), br = g.bot(ax), tl = g.top(-ax), tr = g.top(ax), cl = g.top(-cx), cr = g.top(cx), P = g.top(0), mid = { p: [0, cy + W4 / 2], f: [L2([0, cy + W4 / 2], [1, 0])] };
    const ol = g.top(-H * 0.68), or = g.top(H * 0.68);
    return done(g, [[bl, tl, W4], [br, tr, W4], [cl, cr, W4], [mid, P], [bl, ol], [br, or]],
      [...[-1, 1].map((s) => ({ x: s * (H - 0.2), y: 0.1, w: 0.25, h: 0.16 })), peakPlate(g), ...[-ax, ax, -cx, cx, -H * 0.68, H * 0.68].map((x) => topPlate(g, x, 0.127, 0.1)),
        botPlate(g, -ax, 0.15, 0.127), botPlate(g, ax, 0.15, 0.127), { x: 0, y: cy, w: 0.1, h: 0.128 }, { x: g.xs, y: g.Wb / 2, w: 0.25, h: 0.152 }]);
  },
  flat({ H = 4.15, D = 0.9, n = 6, slope = 0, W = W4 } = {}) { // parallel or low-slope chords, diagonals falling toward the middle
    const top = (x) => D + slope * (H - Math.abs(x)), k = Math.hypot(1, slope), ax = (x) => top(x) - (W / 2) * k, yIn = (x) => top(x) - W * k, xs = H * 0.12;
    const TL = member([-H, ax(-H)], [0, ax(0)], W, [[-1, 0, H]], [[1, 0, 0]]), TR = member([0, ax(0)], [H, ax(H)], W, [[-1, 0, 0]], [[1, 0, H]]);
    const BL = member([-H, W / 2], [xs, W / 2], W, [[-1, 0, H]], [[1, 0, xs]]), BR = member([xs, W / 2], [H, W / 2], W, [[-1, 0, -xs]], [[1, 0, H]]);
    const ul = R2([0, yIn(0)], [1, slope]), ur = R2([0, yIn(0)], [1, -slope]), fl = [L2([0, W], [1, 0])];
    const X = Array.from({ length: n + 1 }, (_, i) => { const x = -H + (2 * H * i) / n; return i === 0 ? x + W * 0.4 : i === n ? x - W * 0.4 : x; });
    const T = X.map((x) => ({ p: [x, yIn(x)], f: x < -1e-6 ? [ul] : x > 1e-6 ? [ur] : [ul, ur] })), B = X.map((x) => ({ p: [x, W], f: fl })), webs = [];
    X.forEach((_, i) => webs.push([B[i], T[i]]));
    for (let i = 0; i < n; i++) webs.push(i < n / 2 ? [T[i], B[i + 1]] : [B[i], T[i + 1]]);
    const plates = [];
    X.forEach((x, i) => { const e = i === 0 ? 0.03 : i === n ? -0.03 : 0; plates.push({ x: x + e, y: yIn(x) + 0.018, w: 0.127, h: 0.1 }, { x: x + e, y: W - 0.018, w: 0.127, h: 0.1 }); });
    plates.push({ x: xs, y: W / 2, w: 0.15, h: 0.076 });
    return { members: [TL, TR, BL, BR, ...cutWebs(webs, W * 0.72)], plates, T: W2, H, rise: top(0), crown: top(0), m: slope };
  },
  gable(o = {}) { // end truss: vertical studs instead of webs, for the wall finish
    const g = gableChords({ H: 4.15, m: 0.5, oh: 0.46, ...o }), H = g.H, xs = [], webs = [], plates = [...heelPlates(g), peakPlate(g), splicePlate(g)];
    for (let x = 0.61; x < H - 0.45; x += 0.61) xs.push(-x, x);
    xs.push(0); xs.sort((a, b) => a - b);
    for (const x of xs) { webs.push([g.bot(x), g.top(x)]); if (x) plates.push(topPlate(g, x, 0.076, 0.05)); plates.push(botPlate(g, x, 0.05, 0.076)); }
    return done(g, webs, plates, W4);
  },
  floor({ L = 8.3, D = 0.4, chase = 0.62, panel = 0.37 } = {}) { // open web, 4x2 chords laid flat, open chase at midspan
    const H = L / 2, W = W2, T = W4, xs = H * 0.3;
    const TL = member([-H, D - W / 2], [-xs, D - W / 2], W), TR = member([-xs, D - W / 2], [H, D - W / 2], W), BL = member([-H, W / 2], [xs, W / 2], W), BR = member([xs, W / 2], [H, W / 2], W);
    const f0 = [L2([0, W], [1, 0])], f1 = [R2([0, D - W], [1, 0])], bot = (x) => ({ p: [x, W], f: f0 }), top = (x) => ({ p: [x, D - W], f: f1 }), webs = [], plates = [];
    const x0 = H - 0.085, x1 = chase / 2 + 0.02, n = Math.max(2, Math.round((x0 - x1) / panel)), pl = (x, up, w = 0.127) => plates.push({ x, y: up ? D - W / 2 - 0.02 : W / 2 + 0.02, w, h: 0.076 });
    for (const s of [-1, 1]) {
      const N = Array.from({ length: n + 1 }, (_, i) => { const x = s * lerp(x0, x1, i / n), up = i % 2 === 1; pl(x, up, i === 0 ? 0.152 : 0.127); return up ? top(x) : bot(x); });
      for (let i = 0; i < n; i++) webs.push(s < 0 ? [N[i], N[i + 1]] : [N[i + 1], N[i]]);
      const e = s * (H - W / 2), last = n % 2 === 1, xc = s * (x1 - 0.045);
      webs.push([bot(e), top(e)]); pl(s * (H - 0.05), true, 0.1); // end post
      webs.push([bot(xc), top(xc)]); pl(s * (x1 - 0.03), !last, 0.1); // chase post
    }
    plates.push({ x: -xs, y: D - W / 2, w: 0.15, h: 0.036 }, { x: xs, y: W / 2, w: 0.15, h: 0.036 });
    return { members: [TL, TR, BL, BR, ...cutWebs(webs, W)], plates, T, H, D, rise: D, crown: D };
  },
};

export const boardSeed = (truss, i) => hash(truss * 31.7 + i * 5.13 + 0.7); // same seed for the same member everywhere
// Merge a profile into two geometries (wood, steel).
export function trussGeometry(spec, seed = 1, { eased = true } = {}) {
  const w = new Lumber(spec.members.length * 36, spec.members.length * 132), s = new Lumber(spec.plates.length * 40, spec.plates.length * 60);
  spec.members.forEach((m, i) => w.board(m, spec.T, boardSeed(seed, i), { c: eased ? 0.0024 : 0 }));
  spec.plates.forEach((p, i) => s.plates(p, spec.T, seed + i));
  return { wood: w.geometry(), steel: s.geometry() };
}

// N copies of one truss, drawn in two calls. set(i, matrix) places a copy; hide(i) removes it.
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export function trussSet(geo, M, n, { shadow = true, offset = 0 } = {}) {
  const inst = new THREE.InstancedBufferAttribute(new Float32Array(n).map((_, i) => i + offset), 1);
  const wood = geo.wood.clone(), steel = geo.steel.clone(); wood.setAttribute("aInst", inst); steel.setAttribute("aInst", inst);
  const a = new THREE.InstancedMesh(wood, M.wood, n), b = new THREE.InstancedMesh(steel, M.plate, n); b.instanceMatrix = a.instanceMatrix;
  a.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  a.castShadow = shadow; a.receiveShadow = b.receiveShadow = true; a.frustumCulled = b.frustumCulled = false;
  const root = new THREE.Group(); root.add(a, b); for (let i = 0; i < n; i++) a.setMatrixAt(i, ZERO);
  return { root, wood: a, steel: b, n, set(i, m) { a.setMatrixAt(i, m); a.instanceMatrix.needsUpdate = true; }, hide(i) { a.setMatrixAt(i, ZERO); a.instanceMatrix.needsUpdate = true; } };
}

// ---------------------------------------------------------------- smooth camera
// One continuous take: keys {t, ...numbers}, monotone cubic between them, so moves never stop or cut.
export function track(keys) {
  const names = Object.keys(keys[0]).filter((k) => k !== "t"), n = keys.length, out = {};
  const T = keys.map((k) => k.t), V = {}, S = {};
  for (const k of names) {
    const v = (V[k] = keys.map((q) => q[k])), d = []; for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / (T[i + 1] - T[i]));
    S[k] = v.map((_, i) => (i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : (3 * (T[i + 1] - T[i - 1])) / ((2 * (T[i + 1] - T[i]) + T[i] - T[i - 1]) / d[i - 1] + (T[i + 1] - T[i] + 2 * (T[i] - T[i - 1])) / d[i])));
  }
  return (t) => {
    let i = 0; while (i < n - 2 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = clamp01((t - T[i]) / h), u2 = u * u, u3 = u2 * u;
    for (const k of names) out[k] = V[k][i] * (2 * u3 - 3 * u2 + 1) + S[k][i] * h * (u3 - 2 * u2 + u) + V[k][i + 1] * (3 * u2 - 2 * u3) + S[k][i + 1] * h * (u3 - u2);
    return out;
  };
}
// Camera on a sphere around a target: yaw and pitch in degrees.
export function orbit(camera, { yaw, pitch, dist, x, y, z, fov }) {
  const a = THREE.MathUtils.degToRad(yaw), b = THREE.MathUtils.degToRad(pitch), c = Math.cos(b) * dist;
  camera.position.set(x + Math.sin(a) * c, y + Math.sin(b) * dist, z + Math.cos(a) * c); camera.lookAt(x, y, z);
  if (fov && Math.abs(camera.fov - fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
