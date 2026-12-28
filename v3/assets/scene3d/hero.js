// Truss Tech · home hero: one continuous take, looping.
//   1 plant (intro.js): layout lines, cut lumber, plates, roller press; the truss is stood up and runs through the profiles;
//   2 the last profile is an open-web floor truss: its copies slide out as a bundle, slings take it, and the light opens
//     on a neighborhood shown as a grey scale model. The bundle lands on the foundation and is spread to its layout;
//   3 the framing crew's deck and stud walls (grey) go up;
//   4 roof trusses are craned from the stack one at a time, gable end first, and braced as they are set; after the
//     first ones the day speeds up (moving shadows) until the far gable closes the row;
//   5 the finished home closes over the frame as a cutaway, so the trusses stay in view. Lights down, start again.
// Only trusses are wood and steel. Pointer and scroll nudge the camera.
import { THREE, HIGH, look, materials, backdrop, keyLight, lerp, clamp01, span, ease, PROFILES, trussGeometry, trussSet, track, orbit, breathe } from "./kit.js?v=1798475884";
import { Stage } from "./stage.js?v=1798475884";
import { Clay, mat4, crane as makeCrane, studWall, neighborhood, person } from "./model.js?v=1798475884";
import { createShop } from "./intro.js?v=1798475884";

const HALF = 4.3, DEPTH = 6.1, STEP = 0.61, Y0 = 0.6, FD = 0.46, Y1 = Y0 + FD, Y2 = Y1 + 0.02, WH = 2.44, YB = Y2 + WH; // meters
const CLAY = [0.86, 0.95, 1.07]; // neutral grey under the warm sun
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export async function start(hero) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const label = document.querySelector("[data-scene-label]"), host = hero.querySelector("[data-hero-3d]");
  const U = look("dusk"), reveal = { value: new THREE.Vector4(0, 0, 0, 0.75) }, shopReveal = { value: new THREE.Vector4(0.6, -1, 0, 0.85) };
  const stage = new Stage(host, { looks: [U], fx: { ao: 1, bloom: 0.1, vignette: 0.4 } }); stage.useDof = HIGH;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  const M = materials(U, { reveal, clay: CLAY }), P = materials(U, { reveal: shopReveal, clay: CLAY }), F = materials(U, { clay: CLAY }); // site, plant, floating truss
  scene.add(backdrop(U));
  const sun = keyLight(0xffe9cd, 4.5, [-0.72, 0.66, 0.5], 7, { depth: 70, soft: 1.3 }); scene.add(sun, sun.target);
  const kick = new THREE.DirectionalLight(0xffb868, 0.7); kick.position.set(9, 4, -10); scene.add(kick);
  await breathe();

  // ---------------------------------------------------------------- 1 · plant
  const SHOP_Y = 8.6;
  const shop = createShop({ wood: F.wood, plate: F.plate, steel: P.steel, clay: P.clay, gold: P.gold }, { half: HALF, depth: FD });
  shop.root.position.y = SHOP_Y; scene.add(shop.root);
  await breathe();

  // ---------------------------------------------------------------- 2 · site
  const site = new THREE.Group(); site.visible = false; scene.add(site);
  const g0 = new Clay(); g0.add(new THREE.CircleGeometry(150, 64), mat4(0, 0, 0, 0, -Math.PI / 2), 0.2); site.add(g0.mesh(M.clay, { cast: false }));
  const fc = new Clay(); // foundation by others: stem walls around a crawlspace, sill on top
  for (const s of [-1, 1]) { fc.box(0, Y0 / 2 - 0.05, s * (DEPTH + 0.05), HALF * 2, Y0 - 0.1, 0.2, 0.26, { c: 0.012 }); fc.box(s * (HALF - 0.1), Y0 / 2 - 0.05, 0, 0.2, Y0 - 0.1, DEPTH * 2 + 0.3, 0.26, { c: 0.012 });
    fc.box(s * (HALF - 0.07), Y0 - 0.04, 0, 0.14, 0.08, DEPTH * 2 + 0.24, 0.36, { c: 0.006 }); fc.box(0, Y0 - 0.04, s * (DEPTH + 0.05), HALF * 2, 0.08, 0.14, 0.36, { c: 0.006 }); }
  site.add(fc.mesh(M.clay));
  const hood = neighborhood(M, { clear: [-9, 16, -14, 13], seed: 11, lite: !HIGH }); site.add(hood.root);
  await breathe();

  const N = Math.round((DEPTH * 2) / STEP) + 1, zs = Array.from({ length: N }, (_, i) => -DEPTH + i * STEP), mid = (N - 1) / 2;
  const eased = true, floorT = trussGeometry(PROFILES.floor({ L: HALF * 2, D: FD }), 2, { eased }), fset = trussSet(floorT, F, N, { offset: -mid }); fset.root.visible = false; scene.add(fset.root);
  await breathe();
  const commonS = PROFILES.fink({ H: HALF }), gableS = PROFILES.gable({ H: HALF }), rset = trussSet(trussGeometry(commonS, 1, { eased }), M, N, { offset: 3 }), gset = trussSet(trussGeometry(gableS, 6, { eased }), M, 2, { offset: 5 }); site.add(rset.root, gset.root);
  await breathe();

  // steel bands around the floor truss bundle
  const bc = new Clay(), BW = N * 0.0925; for (const x of [-2.55, 2.55]) { for (const y of [-0.006, FD + 0.006]) bc.box(x, y, 0, 0.032, 0.004, BW + 0.02, 0.1, { c: 0 }); for (const z of [-1, 1]) bc.box(x, FD / 2, z * (BW / 2 + 0.006), 0.032, FD + 0.012, 0.004, 0.1, { c: 0 }); }
  const bands = bc.mesh(F.steel); bands.visible = false; scene.add(bands);

  // deck panels and stud walls (framing crew, grey)
  const pc = new Clay(); pc.box(0, 0, 0, 1.21, 0.02, 2.43, 0.3, { c: 0.003 }); const DX = 7, DZ = 5, deck = new THREE.InstancedMesh(pc.geometry(), M.clay, DX * DZ); deck.castShadow = deck.receiveShadow = true; deck.frustumCulled = false; site.add(deck);
  const O = (x, w, y0 = 0.9, y1 = 2.05) => ({ x, w, y0, y1 });
  const walls = [ // [mesh, x, z, yaw]: each lies on the deck, then is tilted up onto its line
    [studWall(DEPTH * 2 + 0.2, WH, [O(-3.8, 1), O(0, 1), O(3.8, 1)]), HALF - 0.07, 0, Math.PI / 2], [studWall(DEPTH * 2 + 0.2, WH, [O(-3.8, 1), O(0, 1), O(3.8, 1)]), -HALF + 0.07, 0, -Math.PI / 2],
    [studWall(HALF * 2 - 0.3, WH, [O(0, 1.5)]), 0, -DEPTH - 0.03, Math.PI], [studWall(HALF * 2 - 0.3, WH, [O(1.4, 1, 0, 2.05), O(-2.1, 1.1)]), 0, DEPTH + 0.03, 0],
  ].map(([c, x, z, ry]) => { const m = c.mesh(M.clay), g = new THREE.Group(); g.rotation.order = "YXZ"; g.position.set(x, Y2, z); g.rotation.y = ry; g.add(m); g.visible = false; site.add(g); return g; });
  await breathe();

  // roof truss stack on dunnage in front of the lot
  const PZ = 10.9, dc = new Clay(); for (const x of [-3, 0, 3]) dc.box(x, 0.06, PZ - 1.1, 0.12, 0.12, 2.7, 0.3); site.add(dc.mesh(M.clay));
  // bracing (installer's work): lateral runners on the top chords, ground braces, diagonals along the webs, runners on the bottom chords
  const uc = new Clay(); uc.box(0, 0, 0, 1, 1, 1, 0.42, { c: 0 }); const RUN = [0.42, 1.65, 2.95], NB = 22, brace = new THREE.InstancedMesh(uc.geometry(), M.clay, NB); brace.castShadow = brace.receiveShadow = true; brace.frustumCulled = false; site.add(brace);
  const cr = makeCrane(M, { x: 9.8, z: -8.5, ry: Math.PI - 0.55 }); site.add(cr.root);
  // crew: two on the deck, one at the stack, one signaling
  const mk = (pose) => { const c = new Clay(); person(c, mat4(), pose, 0.3); const m = c.mesh(M.clay); site.add(m); return m; }, crew = [mk("reach"), mk("reach"), mk("line"), mk("stand")];
  await breathe();

  // finished home (by others): thin grey shell, closed by a moving cut plane
  const cut = new THREE.Plane(V(Math.sin(0.62), 0, -Math.cos(0.62)), -14), shellM = M.clayCut([cut]), fin = new THREE.Group(); fin.visible = false; site.add(fin); stage.renderer.localClippingEnabled = true;
  {
    const c = new Clay(), y0 = Y0 - 0.12, h = YB - y0, X1 = HALF + 0.03, Z1 = DEPTH + 0.13, m = commonS.m, OH = 0.46, ya = (x) => YB + commonS.yTop(x), sl = (HALF + OH + 0.06) * Math.hypot(1, m), an = Math.atan(m);
    const sheet = (w, holes, place) => { // wall with openings, as strips between them
      const xs = [-w / 2, ...holes.flatMap((o) => [o.x - o.w / 2, o.x + o.w / 2]).sort((a, b) => a - b), w / 2];
      for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1], o = holes.find((q) => Math.abs(q.x - (a + b) / 2) < 0.01), cx = (a + b) / 2, ww = b - a;
        if (!o) place(cx, y0 + h / 2, ww, h, 0.37); else { const lo = Y2 + o.y0, hi = Y2 + o.y1; place(cx, (y0 + lo) / 2, ww, lo - y0, 0.37); place(cx, (hi + YB) / 2, ww, YB - hi, 0.37); place(cx, (lo + hi) / 2, ww - 0.12, hi - lo - 0.12, 0.05, -0.05); place(cx, lo + 0.03, ww, 0.06, 0.5, 0.02); place(cx, hi - 0.03, ww, 0.06, 0.5, 0.02); for (const s of [-1, 1]) place(cx + s * (ww / 2 - 0.03), (lo + hi) / 2, 0.06, hi - lo, 0.5, 0.02); } }
    };
    for (const s of [-1, 1]) sheet(Z1 * 2, [O(-3.8, 1), O(0, 1), O(3.8, 1)], (u, y, w, hh, t, d = 0) => c.box(s * (X1 + d), y, u, 0.05, hh, w, t, { c: 0 }));
    sheet(X1 * 2, [O(1.4, 1, 0, 2.05), O(-2.1, 1.1)], (u, y, w, hh, t, d = 0) => c.box(u, y, Z1 + d, w, hh, 0.05, t, { c: 0 })); sheet(X1 * 2, [O(0, 1.5)], (u, y, w, hh, t, d = 0) => c.box(u, y, -Z1 - d, w, hh, 0.05, t, { c: 0 }));
    for (const s of [-1, 1]) c.prism(X1 * 2, commonS.rise + 0.05, s * Z1 - 0.025, s * Z1 + 0.025, YB - 0.01, 0.37); // gable walls
    for (const s of [-1, 1]) { const x = (s * (HALF + OH + 0.06)) / 2; c.box(x + s * 0.02, ya(Math.abs(x)) + 0.075, 0, sl, 0.06, Z1 * 2 + 0.7, 0.15, { c: 0, rz: -s * an }); c.box(s * (HALF + OH + 0.05), ya(HALF + OH) - 0.05, 0, 0.03, 0.2, Z1 * 2 + 0.7, 0.45, { c: 0 }); }
    c.box(1.4, Y2 / 2, Z1 + 0.75, 1.9, Y2, 1.4, 0.3, { c: 0 }); fin.add(c.mesh(shellM));
  }
  await breathe();

  // ---------------------------------------------------------------- timeline (seconds)
  const S0 = shop.END, T = { twins: [S0 + 0.35, S0 + 1.5], light: [S0 + 0.7, S0 + 4.8], hook: [S0 + 0.5, S0 + 1.7], lower: [S0 + 1.9, S0 + 5.4] };
  T.spread = [T.lower[1] + 0.35, T.lower[1] + 2.5]; T.deck = [T.spread[1] - 0.1, T.spread[1] + 1.2]; T.walls = T.deck[1] - 0.35; T.roof = T.walls + 1.75;
  const lifts = []; { let t = T.roof; for (let i = 0; i < N; i++) { const d = i === 0 ? 3.7 : i === 1 ? 2.5 : i === 2 ? 1.9 : 0.36; lifts.push({ t0: t, t1: t + d, fast: i > 2, z: zs[i] }); t += d; } }
  const ROOF_END = lifts[N - 1].t1, FAST = lifts[3].t0; T.fin = [ROOF_END + 1.3, ROOF_END + 4.3]; T.out = [T.fin[1] + 3.4, T.fin[1] + 4.8]; const LOOP = T.out[1] + 0.15;

  // ---------------------------------------------------------------- camera: one take
  const SY = SHOP_Y, cam = track([
    { t: 0, yaw: 24, pitch: 38, dist: 14.2, x: 0.1, y: SY, z: -0.7, fov: 30, dof: 0, wide: 1 },
    { t: 2.6, yaw: 10, pitch: 31, dist: 12.4, x: 0, y: SY, z: -0.7, fov: 30, dof: 0, wide: 1 },
    { t: 4.7, yaw: -20, pitch: 15, dist: 2.1, x: 1.36, y: SY + 0.02, z: -0.14, fov: 28, dof: 0.85, wide: 0 },
    { t: 5.5, yaw: -28, pitch: 12, dist: 1.2, x: 1.4, y: SY + 0.04, z: -0.08, fov: 28, dof: 1, wide: 0 },
    { t: 6.5, yaw: -66, pitch: 23, dist: 4.6, x: 1.5, y: SY + 0.1, z: -0.75, fov: 28, dof: 0.4, wide: 0.4 },
    { t: 8.4, yaw: -36, pitch: 26, dist: 13, x: 0, y: SY + 0.3, z: -0.5, fov: 30, dof: 0, wide: 1 },
    { t: 10.3, yaw: -21, pitch: 4, dist: 16.6, x: 0, y: SY + 0.95, z: 0, fov: 30, dof: 0, wide: 1 },
    { t: 13.6, yaw: 13, pitch: 5, dist: 16.6, x: 0, y: SY + 0.85, z: 0, fov: 30, dof: 0, wide: 1 },
    { t: S0 + 0.6, yaw: -14, pitch: 8, dist: 16.6, x: 0, y: SY + 0.6, z: 0, fov: 30, dof: 0, wide: 1 },
    { t: T.lower[1] - 0.6, yaw: -31, pitch: 17, dist: 28, x: 0, y: 2.4, z: 0.6, fov: 30, dof: 0, wide: 0.8 },
    { t: T.spread[1], yaw: -37, pitch: 21, dist: 26, x: 0, y: 1.4, z: 0.4, fov: 30, dof: 0, wide: 0.8 },
    { t: T.roof + 0.6, yaw: -38, pitch: 13, dist: 29, x: 0.2, y: 3.4, z: 3.4, fov: 30, dof: 0, wide: 0.8 },
    { t: lifts[0].t1, yaw: -47, pitch: 8, dist: 28, x: -0.6, y: 4.0, z: 0.4, fov: 30, dof: 0, wide: 0.7 },
    { t: lifts[2].t1, yaw: -44, pitch: 12, dist: 28.5, x: -0.4, y: 3.8, z: 0.6, fov: 30, dof: 0, wide: 0.75 },
    { t: lerp(FAST, ROOF_END, 0.7), yaw: -36, pitch: 20, dist: 30.5, x: -0.4, y: 3.3, z: 0, fov: 30, dof: 0, wide: 0.8 },
    { t: ROOF_END + 1.6, yaw: -41, pitch: 14, dist: 30.5, x: -0.4, y: 3.1, z: 0, fov: 30, dof: 0, wide: 0.8 },
    { t: LOOP, yaw: -49, pitch: 11, dist: 31.5, x: -0.4, y: 3.0, z: 0, fov: 30, dof: 0, wide: 0.8 },
  ]);
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 }; let scrollP = 0, fit = 1, shift = [0, 0];
  addEventListener("pointermove", (e) => { ptr.tx = e.clientX / innerWidth - 0.5; ptr.ty = e.clientY / innerHeight - 0.5; }, { passive: true });
  addEventListener("scroll", () => { scrollP = clamp01(scrollY / Math.max(1, hero.offsetHeight)); }, { passive: true });
  function placeCamera(t) {
    const k = cam(t), q = clamp01(k.dist / 14); ptr.x += (ptr.tx - ptr.x) * 0.05; ptr.y += (ptr.ty - ptr.y) * 0.05;
    const dist = k.dist * lerp(1, fit, k.wide);
    orbit(camera, { yaw: k.yaw + ptr.x * 9 * q + scrollP * 14 * q, pitch: Math.max(1.5, k.pitch - ptr.y * 5 * q + scrollP * 7 * q), dist, x: k.x, y: k.y, z: k.z, fov: k.fov });
    const near = clamp01(dist / 20) * 0.9 + 0.06; if (Math.abs(near - camera.near) > 0.02) { camera.near = near; camera.updateProjectionMatrix(); }
    stage.fx.dof = k.dof; stage.fx.focus = dist; stage.fx.aoSize = Math.min(0.75, dist * 0.032);
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; stage.resize(w, h); camera.aspect = w / h;
    if (w > 900) { shift = [-w * 0.215, -h * 0.015]; fit = Math.max(1.04, 1.86 / camera.aspect); } // desktop: right of the headline
    else if (w > 720) { shift = [0, h * 0.24]; fit = Math.max(1.05, 1.5 / camera.aspect); } // tablets: above the headline
    else { shift = [0, h * 0.02]; fit = Math.max(1, 1.08 / camera.aspect); } // phones: the canvas only covers the top of the hero
    camera.setViewOffset(w, h, shift[0], shift[1], w, h); camera.updateProjectionMatrix();
    U.uBgC.value.set(0.5 - shift[0] / w, 0.52 + shift[1] / h);
  }

  // ---------------------------------------------------------------- one moment of the site
  const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), hookP = V(0, 0, 0), homeP = V(3, 13, 5), tmp = V(0, 0, 0), tmp2 = V(0, 0, 0), qq = new THREE.Quaternion(), qx = new THREE.Quaternion(), X1 = V(1, 0, 0), ZA = V(0, 0, 1), YA = V(0, 1, 0);
  const PICK = 2.0, picks = [V(-PICK, commonS.yTop(PICK) - 0.02, 0), V(PICK, commonS.yTop(PICK) - 0.02, 0)], fpicks = [V(-2.15, FD, 0), V(2.15, FD, 0)];
  const stackY = (i) => 0.14 + (N - 1 - i) * 0.0405 + 0.019; // the first truss to go is on top
  const put = (i, m) => (i === 0 ? gset.set(0, m) : i === N - 1 ? gset.set(1, m) : rset.set(i, m));
  const flat = (i, out) => out.compose(tmp.set(0, stackY(i), PZ), qx.setFromAxisAngle(X1, -Math.PI / 2), tmp2.set(1, 1, 1));
  const setSticks = (() => { const A = V(0, 0, 0), D = V(0, 0, 0); return (i, a, b, w, d) => { if (!a) { brace.setMatrixAt(i, m1.makeScale(0, 0, 0)); return; } A.copy(a).add(b).multiplyScalar(0.5); D.copy(b).sub(a); const l = D.length(); qq.setFromUnitVectors(ZA, D.multiplyScalar(1 / Math.max(l, 1e-6))); brace.setMatrixAt(i, m1.compose(A, qq, tmp2.set(w, d, l))); }; })();
  const a3 = V(0, 0, 0), b3 = V(0, 0, 0);

  function setSite(t) {
    // floor trusses: twins -> bundle on the hook -> foundation -> spread to layout
    const tw = span(t, T.twins[0], T.twins[1]), lo = ease.inOutCubic(span(t, T.lower[0], T.lower[1])), y = lerp(SHOP_Y, Y0, lo), swing = Math.sin((t - T.lower[0]) * 1.9) * 0.02 * span(t, T.lower[0], T.lower[0] + 0.8) * (1 - span(t, T.lower[1] - 0.9, T.lower[1] - 0.05));
    for (let i = 0; i < N; i++) {
      const off = i - mid, out = ease.outCubic(span(tw, (1 - Math.abs(off) / mid) * 0.0 + (Math.abs(off) / mid) * 0.45, 0.55 + (Math.abs(off) / mid) * 0.45)), zb = off * 0.0925 * out;
      const lag = (1 - Math.abs(off) / mid) * 0.45, sp = ease.inOutCubic(span(span(t, T.spread[0], T.spread[1]), lag, lag + 0.55)), z = lerp(zb, zs[i], sp);
      m2.makeRotationFromEuler(new THREE.Euler(0, swing * 1.6, swing)); m2.setPosition(zb * Math.sin(swing * 1.6), y, z); fset.set(i, m2); if (i === mid) m1.copy(m2);
    }
    bands.visible = t > T.twins[1] - 0.25 && t < T.spread[0]; bands.position.y = y; bands.rotation.set(0, swing * 1.6, swing);
    // deck and walls
    for (let i = 0; i < DX * DZ; i++) { const c = i % DX, rw = Math.floor(i / DX), a = (c * 0.6 + rw * 1.4) / 10, k = ease.outCubic(span(span(t, T.deck[0], T.deck[1]), a, a + 0.4)); deck.setMatrixAt(i, k > 0 ? m2.makeTranslation(-HALF + 0.614 + c * 1.2285, Y1 + 0.01 + (1 - k) * 1.1, -DEPTH + 1.14 + rw * 2.447) : m2.makeScale(0, 0, 0)); } deck.instanceMatrix.needsUpdate = true;
    walls.forEach((g, i) => { const k = span(t, T.walls + i * 0.2, T.walls + i * 0.2 + 1.05); g.visible = k > 0; g.rotation.x = -Math.PI / 2 * 0.985 * (1 - ease.inOutCubic(k)); g.scale.setScalar(k > 0 ? Math.min(1, 0.9 + k) : 1); });

    // roof trusses and crane
    let hooked = false, n = 0, load = null, zNow = -DEPTH - 0.2;
    for (let i = 0; i < N; i++) {
      const L = lifts[i]; if (t >= L.t1) { m2.makeTranslation(0, YB, L.z); put(i, m2); n++; zNow = L.z; continue; }
      if (t < L.t0) { put(i, flat(i, m2)); continue; }
      const u = (t - L.t0) / (L.t1 - L.t0);
      if (L.fast) { // time-lapse: the crane works along the row, one truss at a time
        const k = ease.outCubic(span(u, 0, 0.8)); m2.makeTranslation((1 - k) * 0.25, YB + (1 - k) * 1.25, L.z + (1 - k) * 0.3); put(i, m2); zNow = L.z;
        hookP.set((1 - k) * 0.2, YB + (1 - k) * 1.1 + picks[0].y + 2.75 + span(u, 0.85, 1) * 0.5, L.z); load = m1.copy(m2); hooked = true; continue;
      }
      const RET = 0.26, p = span(u, RET, 1); // hook comes back to the stack, then the truss is tipped up, travels and is set
      const tip = ease.inOutCubic(span(p, 0, 0.26)), ys = stackY(i), up = ease.inOutCubic(span(p, 0.14, 0.6)), go = ease.inOutCubic(span(p, 0.26, 0.86)), dn = ease.inOutCubic(span(p, 0.74, 1));
      const sw = Math.sin(p * 11) * 0.045 * span(p, 0.2, 0.4) * (1 - span(p, 0.75, 0.98)), px = Math.sin(p * Math.PI) * 0.3 * (1 - dn);
      qq.setFromAxisAngle(YA, Math.sin(p * 6) * 0.13 * span(p, 0.2, 0.45) * (1 - dn)); qq.multiply(qx.setFromAxisAngle(ZA, sw)); qq.multiply(qx.setFromAxisAngle(X1, -Math.PI / 2 * (1 - tip) + sw * 1.2));
      m2.compose(tmp.set(px, lerp(lerp(ys, YB + 2.5, up), YB, dn), lerp(PZ, L.z, go)), qq, tmp2.set(1, 1, 1)); put(i, m2);
      tmp.set(0, picks[0].y, 0).applyMatrix4(m2); hookP.set(tmp.x, tmp.y + 2.75, tmp.z);
      if (p <= 0) { const b = ease.inOutCubic(u / RET), from = i ? a3.set(0, YB + picks[0].y + 2.75, lifts[i - 1].z) : homeP; hookP.x = lerp(from.x, tmp.x, b); hookP.y = lerp(from.y, tmp.y + 2.75, b) + Math.sin(b * Math.PI) * 1.6; hookP.z = lerp(from.z, tmp.z, b); }
      else load = m1.copy(m2);
      hooked = true;
    }
    if (t < T.lower[1] + 0.05) { tmp.set(0, FD, 0).applyMatrix4(m1); const k = ease.outCubic(span(t, T.hook[0], T.hook[1])); hookP.set(tmp.x, tmp.y + 2.1 + (1 - k) * 5, tmp.z); cr.set(hookP, k > 0.96 ? m1 : null, fpicks, { over: 16 }); }
    else if (!hooked) { // away from the work: toward the stack, or parked at the end
      if (t < T.roof) { const k = ease.inOutCubic(span(t, T.lower[1] + 0.05, T.lower[1] + 2)); hookP.set(lerp(0, homeP.x, k), lerp(Y0 + FD + 2.1, homeP.y, k), lerp(0, homeP.z, k)); }
      else { const k = ease.inOutCubic(span(t, ROOF_END, ROOF_END + 2.4)); hookP.set(lerp(0, 7.5, k), lerp(YB + picks[0].y + 2.75, 13.5, k), lerp(DEPTH, -5, k)); }
      cr.set(hookP, null, picks, { over: 16 });
    } else cr.set(hookP, load, picks, { over: 16 });

    // bracing grows with the row
    let b = 0; const zEnd = zNow + 0.06, on = n > 0, f = clamp01((t - T.fin[0]) / (T.fin[1] - T.fin[0]));
    for (const s of [-1, 1]) {
      for (const x of RUN) { const yy = YB + commonS.yTop(x) + 0.02; if (n > 1) setSticks(b++, a3.set(s * x, yy, -DEPTH - 0.06), b3.set(s * x, yy, zEnd), 0.089, 0.038); else setSticks(b++); }
      if (on && f < 0.02) { const yy = YB + commonS.yTop(1.65) - 0.12, k = ease.outCubic(span(t, lifts[0].t1, lifts[0].t1 + 0.35)); a3.set(s * 1.65, yy, -DEPTH - 0.05); b3.set(s * 1.65, lerp(yy, 0.02, k), -DEPTH - 0.05 - 4.6 * k); setSticks(b++, a3, b3, 0.05, 0.1); } else setSticks(b++); // ground braces hold the first truss plumb
      for (const [from, to] of [[0, 5], [7, 12], [15, 20]]) { const q = n > to ? 1 : 0; if (q) { const xw = 1.05 * s; setSticks(b++, a3.set(xw - 0.05 * s, YB + 0.1, zs[from] + 0.05), b3.set(xw - 0.05 * s, YB + 1.35, zs[to] - 0.05), 0.038, 0.089); } else setSticks(b++); }
      if (n > 5) setSticks(b++, a3.set(s * 1.28, YB + 0.108, -DEPTH), b3.set(s * 1.28, YB + 0.108, zEnd), 0.089, 0.038); else setSticks(b++);
    }
    while (b < NB) setSticks(b++); brace.instanceMatrix.needsUpdate = true;

    // crew follows the work in steps, like frames of a time-lapse
    const zc = lifts[0].z + Math.max(0, Math.floor((zNow + DEPTH) / 1.83)) * 1.83 + 1.0, busy = t > T.roof - 0.4 && t < T.fin[0] + 1;
    crew[0].visible = crew[1].visible = busy; crew[0].position.set(2.5, Y2, Math.min(zc, DEPTH - 0.6)); crew[0].rotation.y = 2.6; crew[1].position.set(-2.4, Y2, Math.min(zc + 0.2, DEPTH - 0.5)); crew[1].rotation.y = -2.7;
    crew[2].position.set(-5.4, 0, 9.2); crew[2].rotation.y = 1.9; crew[3].position.set(6.6, 0, 6.6); crew[3].rotation.y = -2.2;

    // finished home as a cutaway
    fin.visible = f > 0; cut.constant = lerp(-9.4, 0.9, ease.inOutCubic(f));
    return { n };
  }

  // ---------------------------------------------------------------- the whole loop at time t
  let small = null;
  function drawAt(t) {
    const inShop = t < S0 + 0.35; shop.root.visible = inShop; if (inShop) shop.setTime(t);
    shopReveal.value.z = 11 * ease.inOutSine(span(t, 0, 1.6)) * (1 - ease.inOutSine(span(t, shop.K.stand[0] - 0.1, shop.K.stand[1] - 0.2)));
    const open = ease.inOutSine(span(t, T.light[0], T.light[1])), close = ease.inOutSine(span(t, T.out[0], T.out[1])); reveal.value.z = 64 * open * (1 - close);
    fset.root.visible = !inShop; site.visible = open > 0; fset.wood.material = open > 0 ? M.wood : F.wood; fset.steel.material = open > 0 ? M.plate : F.plate;
    if (open > 0 && open < 1) reveal.value.x = 0;
    let n = 0; if (!inShop) n = setSite(t).n;
    if (t >= T.light[0] && t < T.lower[1]) { fset.wood.material = F.wood; fset.steel.material = F.plate; } // the bundle is lit before the ground is
    cr.rig.visible = !inShop;
    // light: tight on the truss in the plant, wide on the site; the day moves during the time-lapse
    const near = t < T.light[0]; if (near !== small) { small = near; const s = near ? 6.6 : 17, c = sun.shadow.camera; Object.assign(c, { left: -s, right: s, top: s, bottom: -s }); c.updateProjectionMatrix(); sun.shadow.normalBias = near ? 0.006 : 0.03; }
    const day = ease.inOutSine(span(t, FAST - 0.3, ROOF_END + 0.6)), back = ease.inOutSine(span(t, ROOF_END + 0.4, T.fin[1])), side = lerp(-0.98, 0.72, ease.inOutSine(span(t, shop.K.morph, T.light[0] + 0.6)));
    const A = lerp(lerp(side, -1.35, day), 0.72, back), EL = lerp(0.62, 0.92, Math.sin(Math.PI * day) * (1 - back)); tmp.set(Math.sin(A) * Math.cos(EL), Math.sin(EL), Math.cos(A) * Math.cos(EL)).multiplyScalar(35);
    const ty = near ? SHOP_Y : lerp(SHOP_Y, 2, ease.inOutSine(span(t, T.lower[0], T.lower[1]))); sun.target.position.set(0, ty, near ? -0.6 : 1.5); sun.position.copy(sun.target.position).add(tmp); sun.target.updateMatrixWorld();
    if (label) label.textContent = inShop ? shop.label : t < T.deck[0] ? `Floor trusses · ${String(t < T.spread[0] ? 0 : Math.round(span(t, T.spread[0], T.spread[1]) * N)).padStart(2, "0")} / ${N}` : t < T.roof ? "Subfloor and walls · by the framing crew" : n < N ? `Roof trusses · ${String(n).padStart(2, "0")} / ${N}` : t < T.fin[0] ? `Floor and roof trusses · ${N * 2} in place` : "Finished home · built on Truss Tech trusses";
    placeCamera(t); stage.render(scene, camera);
  }

  // ---------------------------------------------------------------- run (only while the hero is on screen)
  resize(); orbit(camera, { ...cam(0) });
  await stage.compile(scene, camera);
  const STILL = ROOF_END + 1.0; let t = reduce ? STILL : 0, last = 0, running = false, visible = true, held = false;
  drawAt(STILL); await breathe(); if (!reduce) { drawAt(S0 + 0.2); await breathe(); drawAt(0); } // first draws upload the buffers
  const frame = (now) => { if (!running) return; const ms = now - last; last = now; stage.pace(ms); t = (t + Math.min(0.05, ms / 1000)) % LOOP; drawAt(t); requestAnimationFrame(frame); };
  const play = () => { if (running || reduce || held) return; running = true; last = performance.now(); requestAnimationFrame(frame); }, pause = () => { running = false; };
  new ResizeObserver(() => { resize(); if (!running) drawAt(t); }).observe(host);
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible && !document.hidden ? play() : pause(); }).observe(hero);
  document.addEventListener("visibilitychange", () => (document.hidden || !visible ? pause() : play()));
  hero.classList.add("has-3d");
  // Preview hook: draw any moment of the loop (screenshots and QA).
  hero.__scene = { end: LOOP, T, lifts, S0, K: shop.K, STILL, stage, camera, scene, pause() { pause(); held = true; }, play() { held = false; play(); }, draw(q) { ptr.x = ptr.tx; ptr.y = ptr.ty; t = q; drawAt(q); }, get t() { return t; } };
  play(); requestAnimationFrame(() => hero.classList.add("is-3d-ready"));
}
