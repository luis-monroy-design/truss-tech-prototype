// Truss Tech · market cards: a small architect's model per market that assembles in its real order when it scrolls into
// view, and turns with the pointer. Buildings by others are grey; roof and floor trusses are wood and steel.
// One shared renderer draws every card into its own 2D canvas (no WebGL context per card).
import { THREE, HIGH, rng, lerp, clamp01, span, ease, look, materials, keyLight, PROFILES, trussGeometry, trussSet, orbit, breathe } from "./kit.js?v=1798475884";
import { Stage } from "./stage.js?v=1798475884";
import { Clay, mat4, trees } from "./model.js?v=1798475884";

// ---------------------------------------------------------------- helpers
// Grey walls with real openings (dark behind), base at y. holes per side: [center, width, sill, head]
function walls(c, w, l, h, y, { side = [], front = [], back = [] } = {}, t = 0.46) {
  const T = 0.16, run = (len, holes, put) => {
    const xs = [-len / 2, ...holes.flatMap((o) => [o[0] - o[1] / 2, o[0] + o[1] / 2]), len / 2];
    for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1], m = (a + b) / 2, o = i % 2 ? holes[(i - 1) / 2] : null; if (!o) { put(m, h / 2, b - a, h, t, 0); continue; } if (o[2] > 0) put(m, o[2] / 2, b - a, o[2], t, 0); put(m, (o[3] + h) / 2, b - a, h - o[3], t, 0); put(m, (o[2] + o[3]) / 2, b - a, o[3] - o[2], 0.085, 0.09); }
  };
  for (const s of [-1, 1]) run(l, side, (u, v, a, b, q, d) => c.box(s * (w / 2 - T / 2 - d), y + v, u, d ? 0.03 : T, b, a, q, { c: 0 }));
  run(w - T * 2, front, (u, v, a, b, q, d) => c.box(u, y + v, l / 2 - T / 2 - d, a, b, d ? 0.03 : T, q, { c: 0 })); run(w - T * 2, back, (u, v, a, b, q, d) => c.box(u, y + v, -l / 2 + T / 2 + d, a, b, d ? 0.03 : T, q, { c: 0 }));
  c.box(0, y + 0.02, 0, w - T * 2, 0.04, l - T * 2, 0.4, { c: 0 });
}
const even = (n, len, w, a, b) => Array.from({ length: n }, (_, i) => [-len / 2 + (len * (i + 0.5)) / n, w, a, b]);
const stationsOf = (z0, z1, step) => { const n = Math.round((z1 - z0) / step); return Array.from({ length: n + 1 }, (_, i) => z0 + ((z1 - z0) * i) / n); };

// Collects the parts of a model: grey solids that rise into place and rows of trusses set one by one.
class Model {
  constructor(M) { this.M = M; this.root = new THREE.Group(); this.steps = []; this.end = 0; this.m = new THREE.Matrix4(); }
  still(c) { this.root.add(c.mesh(this.M.clay)); }
  solid(c, t0, h, dur = 0.7) { const m = c.mesh(this.M.clay); this.root.add(m); this.steps.push((t) => { const k = ease.outQuint(span(t, t0, t0 + dur)); m.visible = k > 0; m.position.y = (1 - k) * h; }); this.end = Math.max(this.end, t0 + dur); }
  // list: [Matrix4 where each truss ends], set in order; at: when the first one starts
  row(geo, list, at, each, { drop = 2.2, dur = 0.55, offset = 0 } = {}) {
    const set = trussSet(geo, this.M, list.length, { offset }), m = this.m; this.root.add(set.root);
    this.steps.push((t) => list.forEach((home, i) => { const k = ease.outCubic(span(t, at + i * each, at + i * each + dur)); if (k <= 0) set.hide(i); else { m.copy(home); m.elements[13] += (1 - k) * drop; set.set(i, m); } }));
    this.end = Math.max(this.end, at + (list.length - 1) * each + dur);
  }
  at(t) { for (const s of this.steps) s(t); }
}
const base = (md, w, l, t = 0.52) => { const c = new Clay(); c.box(0, -0.2, 0, w, 0.4, l, t, { c: 0.06 }); return c; };
const roofSet = (md, spec, gable, zs, at, each, { x = 0, y = 0, z = 0, ry = 0, seed = 1, drop = 2.4 } = {}) => { // gable end trusses at both ends, common trusses between them
  const M = zs.map((q) => mat4(x, 0, z, ry).multiply(mat4(0, y, q)));
  md.row(gable, [M[0]], at, each, { offset: seed, drop }); md.row(spec, M.slice(1, -1), at + each, each, { offset: seed + 2, drop }); md.row(gable, [M[M.length - 1]], at + each * (zs.length - 1), each, { offset: seed + 1, drop });
};
const G = (spec, seed) => trussGeometry(spec, seed, { eased: false });

// ---------------------------------------------------------------- the four markets
function buildBTR(M) { // a row of rental homes: same truss package, house after house
  const md = new Model(M), c = base(md, 37, 19), H = 3.1, W = H * 2, L = 9.2, h = 2.6, y0 = 0.22, common = PROFILES.fink({ H, oh: 0.36 }), cg = G(common, 1), gg = G(PROFILES.gable({ H, oh: 0.36 }), 2);
  c.box(0, 0.012, 7.7, 36.6, 0.03, 2.6, 0.2, { c: 0 }); c.box(0, 0.05, 6.1, 36.6, 0.1, 0.16, 0.5, { c: 0 });
  const spots = [];
  for (let k = 0; k < 4; k++) {
    const x = k * 8.8 - 13.2, z = -1.6, b = new Clay(); c.box(x, y0 / 2, z, W + 0.3, y0, L + 0.3, 0.42, { c: 0.02 }); c.box(x + 1.5, 0.03, z + L / 2 + 1.55, 2.6, 0.05, 3, 0.4, { c: 0 });
    b.base = mat4(x, 0, z); walls(b, W, L, h, y0, { side: even(3, L, 1, 0.9, 2.1), front: [[-1.5, 0.95, 0, 2.1], [1.35, 2.5, 0, 2.15]], back: even(2, W, 1, 0.9, 2.1) }); md.solid(b, k * 0.32, 0.9);
    roofSet(md, cg, gg, stationsOf(-L / 2 + 0.05, L / 2 - 0.05, 0.61), 0.55 + k * 0.32, 0.05, { x, y: y0 + h, z, seed: k * 5 }); spots.push([x + 4.4, -5.6, 0.62], [x - 4.2, 4.6, 0.4]);
  }
  md.still(c); md.root.add((md.trees = trees(M, spots.slice(0, 7), 4))); return md;
}
function buildMulti(M) { // three stories: floor trusses go on the walls below before the next walls go up
  const md = new Model(M), W = 10.8, L = 14, h = 2.65, FD = 0.42, c = base(md, 19, 21), ft = G(PROFILES.floor({ L: W / 2 - 0.08, D: FD }), 6), y00 = 0.25; let y = y00, t = 0;
  c.box(0, y00 / 2, 0, W + 0.5, y00, L + 0.5, 0.42, { c: 0.02 }); md.still(c);
  for (let s = 0; s < 3; s++) {
    const b = new Clay(); walls(b, W, L, h, y, { side: even(5, L, 1.25, 0.75, 2.2), front: s ? even(3, W - 0.32, 1.25, 0.75, 2.2) : [[-3.4, 1.25, 0.75, 2.2], [0, 1.9, 0, 2.25], [3.4, 1.25, 0.75, 2.2]], back: even(3, W - 0.32, 1.25, 0.75, 2.2) }); b.box(0, y + h / 2, 0, 0.16, h, L - 0.4, 0.42, { c: 0 }); // bearing wall at the middle
    md.solid(b, t, 1.1); y += h; t += 0.42;
    if (s < 2) { const zs = stationsOf(-L / 2 + 0.05, L / 2 - 0.05, 0.61); md.row(ft, zs.flatMap((z) => [mat4(-W / 4, y, z), mat4(W / 4, y, z)]), t, 0.012, { drop: 1.4, dur: 0.45, offset: s * 60 }); y += FD; const d = new Clay(); d.box(0, y + 0.012, 0, W, 0.024, L, 0.44, { c: 0 }); md.solid(d, t + 0.72, 0.8, 0.45); y += 0.024; t += 0.95; }
  }
  roofSet(md, G(PROFILES.fink({ H: W / 2 }), 4), G(PROFILES.gable({ H: W / 2 }), 5), stationsOf(-L / 2 + 0.05, L / 2 - 0.05, 0.61), t, 0.045, { y, seed: 9 });
  md.root.add((md.trees = trees(M, [[-7.6, 7.2, 0.85], [7.7, -6.4, 0.95], [7.4, 8, 0.7], [-7.8, -7.4, 1]], 3))); return md;
}
function buildCommercial(M) { // low-slope roof over a storefront building
  const md = new Model(M), W = 13, L = 21, h = 4.4, y0 = 0.25, c = base(md, 21, 28), b = new Clay(); c.box(0, y0 / 2, 0, W + 0.6, y0, L + 0.6, 0.42, { c: 0.02 }); md.still(c);
  walls(b, W, L, h, y0, { side: even(5, L, 2.9, 0.35, 3.3), front: [[-3.6, 3, 0.35, 3.3], [0, 2.2, 0, 3.3], [3.6, 3, 0.35, 3.3]], back: even(3, W - 0.32, 1.2, 2.2, 3.3) }); b.box(0, y0 + 3.62, L / 2 + 0.6, 8.6, 0.14, 1.3, 0.38, { c: 0.02 }); md.solid(b, 0, 1.4);
  const t = G(PROFILES.flat({ H: W / 2 - 0.02, D: 0.75, n: 8, slope: 0.045 }), 9); md.row(t, stationsOf(-L / 2 + 0.08, L / 2 - 0.08, 0.61).map((z) => mat4(0, y0 + h, z)), 0.6, 0.06, { drop: 2.2 });
  md.root.add((md.trees = trees(M, [[-8.6, 11.4, 0.7], [8.8, 9, 0.6], [8.9, -11, 0.8], [-8.8, -10.8, 0.9]], 6))); return md;
}
function buildSenior(M) { // cottages with a porch: a second, smaller truss for the porch gable
  const md = new Model(M), c = base(md, 25, 17.5), H = 3.5, L = 8.4, h = 2.5, y0 = 0.16, cg = G(PROFILES.howe({ H, oh: 0.36 }), 12), gg = G(PROFILES.gable({ H, oh: 0.36 }), 13), pg = G(PROFILES.fink({ H: 2, oh: 0.25 }), 14), pe = G(PROFILES.gable({ H: 2, oh: 0.25 }), 15);
  [[-5.8, -1.4, 0.16], [5.8, -1.0, -0.16]].forEach(([x, z, r], k) => {
    const P = mat4(x, 0, z, r), b = new Clay(); c.base = P; c.box(0, y0 / 2, 1.2, H * 2 + 0.3, y0, L + 2.9, 0.42, { c: 0.02 }); c.box(0, 0.03, L / 2 + 4, 1.3, 0.05, 2.8, 0.4, { c: 0 }); c.base = null;
    b.base = P; walls(b, H * 2, L, h, y0, { side: even(3, L, 1, 0.8, 2.05), front: [[-2.4, 1, 0.8, 2.05], [0, 1, 0, 2.1], [2.4, 1, 0.8, 2.05]], back: even(2, 6.6, 1, 0.8, 2.05) });
    for (const s of [-1, 1]) { b.box(s * 1.88, y0 + (h - 0.2) / 2, L / 2 + 2.2, 0.16, h - 0.2, 0.16, 0.5, { c: 0.01 }); b.box(s * 1.88, y0 + h - 0.1, L / 2 + 1.13, 0.14, 0.2, 2.3, 0.46, { c: 0 }); } md.solid(b, k * 0.35, 0.9);
    roofSet(md, cg, gg, stationsOf(-L / 2 + 0.05, L / 2 - 0.05, 0.61), 0.55 + k * 0.35, 0.06, { x, z, ry: r, y: y0 + h, seed: k * 7 });
    const zs = stationsOf(L / 2 + 0.55, L / 2 + 2.2, 0.55); md.row(pg, zs.slice(0, -1).map((q) => P.clone().multiply(mat4(0, y0 + h, q))), 1.55 + k * 0.35, 0.09, { offset: 3 + k }); md.row(pe, [P.clone().multiply(mat4(0, y0 + h, zs[zs.length - 1]))], 1.55 + k * 0.35 + 0.3, 0.09, { offset: 8 + k });
  });
  md.still(c); md.root.add((md.trees = trees(M, [[-10.8, 5.6, 0.6], [0, -5.6, 0.85], [11, 3.2, 0.62], [0.2, 5.4, 0.42], [-11, -6, 0.8]], 8))); return md;
}
export const BUILD = { btr: buildBTR, multi: buildMulti, commercial: buildCommercial, senior: buildSenior };
export const VIEW = { btr: [27, 20, 1.02], multi: [36, 16, 1.0], commercial: [34, 18, 1.0], senior: [22, 17, 1.0] }; // yaw, pitch (deg), fill

// A scene for one market; also used to render the still illustrations.
export function marketScene(kind, dark = false) {
  const U = look(dark ? "dusk" : "day"), M = materials(U, { clay: dark ? [0.88, 0.95, 1.05] : [1.42, 1.46, 1.52] }), scene = new THREE.Scene(), md = BUILD[kind](M); scene.add(md.root); md.at(99);
  const box = new THREE.Box3().setFromObject(md.root), s = box.getBoundingSphere(new THREE.Sphere()), R = s.radius; // instanced rows are measured by their matrices
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.ShadowMaterial({ color: dark ? 0x000000 : 0x2a2118, opacity: dark ? 0.6 : 0.24 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.37; ground.receiveShadow = true; scene.add(ground);
  const sun = keyLight(dark ? 0xffe2bd : 0xfff2de, dark ? 4.4 : 3.7, [-0.78, 0.86, 0.42], R * 1.05, { depth: R * 3.4, soft: 1.3 }); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0002; sun.userData.aim(s.center.x, 0, s.center.z); scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(22, 1, 1, 400), P = [], v = new THREE.Vector3(); for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) P.push(new THREE.Vector3(x, y > 1 ? y * 0.92 : y, z));
  const [y0, p0, fill] = VIEW[kind], fit = {}, aim = { x: s.center.x, y: box.max.y * 0.36, z: s.center.z };
  return { scene, camera, md, R, U, place(aspect, dy = 0, dp = 0) { // yaw offset in degrees; distance solved once per aspect
    if (camera.aspect !== aspect || !fit.d) { camera.aspect = aspect; camera.updateProjectionMatrix(); let d = R * 5; for (let i = 0; i < 6; i++) { orbit(camera, { yaw: y0, pitch: p0, dist: d, ...aim, fov: 22 }); camera.updateMatrixWorld(); let m = 0, up = -9, lo = 9; for (const q of P) { v.copy(q).project(camera); m = Math.max(m, Math.abs(v.x)); up = Math.max(up, v.y); lo = Math.min(lo, v.y); } aim.y += ((up + lo) / 2) * d * Math.tan(0.192) * 0.9; d *= Math.max(m, (up - lo) / 2) / fill; } fit.d = d; }
    orbit(camera, { yaw: y0 + dy, pitch: p0 + dp, dist: fit.d, ...aim, fov: 22 });
  } };
}

// ---------------------------------------------------------------- start
export async function start(bento) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, hosts = [...bento.querySelectorAll("[data-market]")]; if (!hosts.length) return;
  const stage = new Stage(document.createElement("div"), { alpha: true, fx: { ao: 1, aoSize: 0.9 } }), cards = [];
  for (const host of hosts) {
    const dark = !!host.closest(".b-a"), S = marketScene(host.dataset.market, dark), canvas = document.createElement("canvas"), cell = host.closest(".bento-cell") || host; canvas.className = "ill3d__canvas"; host.append(canvas);
    const c = { host, S, canvas, ctx: canvas.getContext("2d"), yaw: 0, tYaw: 0, pit: 0, tPit: 0, visible: false, born: reduce ? -1e6 : null, w: 1, h: 1, last: -1 }; cards.push(c);
    cell.addEventListener("pointermove", (e) => { const b = cell.getBoundingClientRect(); c.tYaw = ((e.clientX - b.left) / b.width - 0.5) * 46; c.tPit = ((e.clientY - b.top) / b.height - 0.5) * 10; kick(); }); cell.addEventListener("pointerleave", () => { c.tYaw = c.tPit = 0; kick(); });
    await breathe();
  }
  function measure() {
    const dpr = Math.min(Math.max(1.5, devicePixelRatio || 1), HIGH ? 2 : 1.75); let W = 1, H = 1;
    for (const c of cards) { c.w = Math.max(1, Math.round(c.host.clientWidth * dpr)); c.h = Math.max(1, Math.round(c.host.clientHeight * dpr)); c.canvas.width = c.w; c.canvas.height = c.h; W = Math.max(W, c.w); H = Math.max(H, c.h); }
    stage.resize(W / Math.min(devicePixelRatio || 1, stage.maxDpr), H / Math.min(devicePixelRatio || 1, stage.maxDpr));
  }
  function frame(c, now) {
    const t = c.born === null ? -1 : (now - c.born) / 1000, S = c.S, busy = t >= 0 && t < S.md.end + 0.1; if (busy || c.last !== S.md.end) { S.md.at(Math.max(0, t)); c.last = busy ? -1 : t < 0 ? -1 : S.md.end; }
    c.yaw += (c.tYaw - c.yaw) * 0.07; c.pit += (c.tPit - c.pit) * 0.07; const k = reduce || t < 0 ? 1 : ease.outCubic(clamp01(t / (S.md.end + 0.6)));
    S.place(c.w / c.h, c.yaw + (1 - k) * -16 + (reduce ? 0 : Math.sin(now * 0.00032 + S.R) * 2.2), c.pit); stage.render(S.scene, S.camera); stage.toCanvas(c.ctx, c.w, c.h);
    return busy || t < S.md.end + 0.8 || Math.abs(c.tYaw - c.yaw) + Math.abs(c.tPit - c.pit) > 0.05;
  }
  const drawAll = () => { const now = performance.now(); for (const c of cards) frame(c, now); };
  let running = false, tick = 0, held = false;
  function loop(now) { // moving cards draw every frame; settled ones drift slowly on desktop and rest on phones
    if (held || document.hidden || !cards.some((c) => c.visible)) { running = false; return; } tick++; let any = false;
    cards.forEach((c, i) => { if (!c.visible) return; if (c.busy !== false || (HIGH && (tick + i) % 2 === 0)) c.busy = frame(c, now); any = any || c.busy || HIGH; }); if (!any) { running = false; return; } requestAnimationFrame(loop);
  }
  function kick() { cards.forEach((c) => { c.busy = true; }); if (reduce) { drawAll(); return; } if (!running && !held) { running = true; requestAnimationFrame(loop); } }
  measure(); for (const c of cards) { c.S.place(c.w / c.h); await stage.compile(c.S.scene, c.S.camera); await breathe(); }
  for (const c of cards) { frame(c, performance.now()); await breathe(); }
  bento.classList.add("has-3d"); measure(); if (reduce) drawAll();
  let bw = bento.clientWidth; new ResizeObserver(() => { if (bento.clientWidth === bw) return; bw = bento.clientWidth; measure(); drawAll(); }).observe(bento);
  for (const c of cards) new IntersectionObserver(([en]) => { c.visible = en.isIntersecting; if (c.visible && c.born === null) c.born = performance.now(); kick(); }, { threshold: 0.25 }).observe(c.host);
  document.addEventListener("visibilitychange", kick);
  bento.__scene = { stage, cards, pause() { held = true; }, draw(age = 99) { held = true; const now = performance.now(); for (const c of cards) { c.born = now - age * 1000; c.last = -1; c.tYaw = c.yaw = 0; frame(c, now); } } };
}
