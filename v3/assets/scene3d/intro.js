// Truss Tech · the plant: first act of the hero (also used by the process scene).
//   Layout lines are projected on the jig table, cut lumber slides into place against the stops, connector plates are
//   set on the joints and a roller press drives them in. The truss is then stood up, and the same slots re-form through
//   the common profiles until they end as an open-web floor truss.
import { THREE, HIGH, rng, lerp, clamp01, span, ease, PROFILES, Lumber, boardSeed } from "./kit.js?v=1798476356";
import { jigTable, jigStops, rollerPress, lightLines, outline } from "./model.js?v=1798476356";

const TEETH = 0.0095; // the plates rest on their teeth until the roller reaches them

// Punched teeth under the plates, seen in the close-up while a plate still rests on them.
function teeth(p, mat) {
  const nx = Math.floor((p.w - 0.012) / 0.0254), ny = Math.floor((p.h - 0.006) / 0.0068), g = new THREE.ConeGeometry(0.0016, TEETH, 4); g.rotateX(-Math.PI / 2); g.translate(0, 0, -TEETH / 2);
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.5), 3));
  const m = new THREE.InstancedMesh(g, mat, nx * ny * 2), M = new THREE.Matrix4(); let k = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (const s of [-1, 1]) m.setMatrixAt(k++, M.makeTranslation((i - (nx - 1) / 2 + (j % 2 ? 0.25 : -0.25)) * 0.0254 + s * 0.004, (j - (ny - 1) / 2) * 0.0068, 0));
  m.rotation.z = p.a || 0; m.castShadow = true; return m;
}

// A truss whose members are rewritten every frame, so they can move, and be re-cut from one profile to the next.
export function liveTruss(M, maxMembers = 30, maxPlates = 32) {
  const W = new Lumber(maxMembers * 36, maxMembers * 132), S = new Lumber(maxPlates * 40, maxPlates * 60), wg = W.geometry(null, true), sg = S.geometry(null, true);
  for (const g of [wg, sg]) g.setAttribute("aInst", new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
  const wood = new THREE.InstancedMesh(wg, M.wood, 1), steel = new THREE.InstancedMesh(sg, M.plate, 1), root = new THREE.Group(), I = new THREE.Matrix4();
  for (const m of [wood, steel]) { m.setMatrixAt(0, I); m.frustumCulled = false; m.receiveShadow = true; root.add(m); } wood.castShadow = true;
  return { root, W, S, begin() { W.reset(); S.reset(); }, end() { W.geometry(wg, true); S.geometry(sg, true); } };
}

const flip = (m) => { const h = m.hex, q = [3, 4, 5, 0, 1, 2]; return { ...m, a: m.a + Math.PI, hex: q.flatMap((i) => [-h[i * 2], -h[i * 2 + 1]]) }; };
const nil = (m) => ({ ...m, w: 0, hex: m.hex.map((v, i) => (i % 2 ? 0 : v * 0.02)) });
// Members of B in the slot order that moves each web the least; every pair turns the short way.
function pair(A, B) {
  const n = Math.max(A.slots.length, B.members.length), left = B.members.map((_, i) => i).slice(4), out = [];
  for (let i = 0; i < n; i++) {
    const a = A.slots[i]; let j = i < 4 ? i : -1;
    if (i >= 4 && a && left.length) { let best = Infinity, at = 0; left.forEach((q, k) => { const b = B.members[q], d = Math.hypot(a.m.o[0] - b.o[0], a.m.o[1] - b.o[1]) + Math.abs(Math.sin(a.m.a - b.a)) * 0.8; if (d < best) { best = d; at = k; } }); j = left.splice(at, 1)[0]; }
    else if (i >= 4 && left.length && !a) j = left.shift();
    out.push(j < 0 ? null : j);
  }
  return out;
}

export const NAMES = [["fink", "Fink"], ["howe", "Howe"], ["fan", "Fan"], ["scissor", "Scissor"], ["mono", "Mono"], ["attic", "Attic"], ["flat", "Flat · parallel chord"], ["floor", "Floor"]];

// half: half span in meters. t is local time in seconds, 0 = dark table.
export function createShop(M, { half = 4.3, depth = 0.46, floorSeed = 2, profiles = NAMES } = {}) {
  const spec = (k) => (k === "floor" ? PROFILES.floor({ L: half * 2, D: depth }) : k === "flat" ? PROFILES.flat({ H: half }) : k === "scissor" || k === "mono" || k === "attic" ? PROFILES[k]() : PROFILES[k]({ H: half }));
  const list = profiles.map(([k, name]) => ({ ...spec(k), key: k, name, seed: k === "floor" ? floorSeed : 1 }));
  list.forEach((s) => { s.slots = s.members.map((m, i) => ({ m, s: boardSeed(s.seed, i) })); });
  for (let i = 0; i < list.length - 1; i++) { // chain the slots so each profile starts where the previous one ended
    const A = list[i], B = list[i + 1], P = pair(A, B);
    A.next = P.map((j, k) => { let a = A.slots[k], b = j === null ? null : { m: B.members[j], s: boardSeed(B.seed, j) }; if (!a && !b) return null; if (!a) a = { m: nil(b.m), s: b.s }; if (!b) b = { m: nil(a.m), s: a.s };
      let d = b.m.a - a.m.a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; const bm = Math.abs(d) > Math.PI / 2 ? flip(b.m) : b.m; d = bm.a - a.m.a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return { a: a.m, b: bm, d, sa: a.s, sb: b.s }; });
    B.slots = P.map((j, k) => (j === null ? null : { m: A.next[k].b, s: A.next[k].sb })).map((x, k) => x || (A.slots[k] ? { m: nil(A.slots[k].m), s: 0 } : null));
  }
  const fink = list[0], T = fink.T, truss = liveTruss(M), root = new THREE.Group(), pivot = new THREE.Group();
  pivot.add(truss.root); root.add(pivot);

  // the plant, in table space (truss height runs toward -Z)
  const plant = new THREE.Group(), table = jigTable(M), stops = jigStops(M, fink), press = rollerPress(M, { y: T + 0.002 });
  const lines = lightLines(outline(fink), M.gold, 0.013); lines.rotation.x = -Math.PI / 2; lines.position.y = 0.0035;
  plant.add(table, stops, press, lines); plant.position.y = -T / 2; root.add(plant);
  const bite = HIGH ? fink.plates.map((p) => { const m = teeth(p, M.steel); m.position.set(p.x, p.y, T / 2); pivot.add(m); return m; }) : [];

  // where each board waits before it slides in
  const r = rng(77), wait = fink.members.map((m, i) => { const chord = i < 4, back = i < 2; return { x: (r() - 0.5) * 1.6 + (chord ? 0 : (m.o[0] > 0 ? 1.4 : -1.4)), y: back ? 2.6 : chord ? -2.4 : -1.9 - r(), z: 0.34 + r() * 0.3, a: (r() - 0.5) * 0.7, tilt: (r() - 0.5) * 0.5 }; });
  const order = [2, 3, 0, 1, 4, 5, 6, 7, 8, 9], X = new THREE.Matrix4(), Q = new THREE.Matrix4(), E = new THREE.Euler();
  const K = { lines: [0.2, 1.7], boards: 1.15, step: 0.27, fly: 1.15, plates: 3.55, press: [4.9, 8.3], stand: [8.5, 9.9], morph: 10.4, turn: 0.62, stay: 0.42 };
  const STEP = K.turn + K.stay, END = K.morph + (list.length - 1) * STEP;
  let label = "";

  function assemble(t) { // boards on the table, plates, press
    truss.begin();
    fink.members.forEach((m, i) => {
      const w = wait[i], k = ease.inOutCubic(span(t, K.boards + order.indexOf(i) * K.step, K.boards + order.indexOf(i) * K.step + K.fly)), u = 1 - k; if (k <= 0) return;
      const drop = ease.inOutSine(span(k, 0.72, 1));
      X.makeTranslation(m.o[0] + w.x * u, m.o[1] + w.y * u, w.z * (1 - drop) * Math.min(1, u * 3 + 0.12)); Q.makeRotationFromEuler(E.set(w.tilt * u, 0, w.a * u)); X.multiply(Q); Q.makeTranslation(-m.o[0], -m.o[1], 0); X.multiply(Q);
      truss.W.board(m, T, boardSeed(1, i), { c: 0.0026, M: X.elements });
    });
    const xr = pressAt(t); // the press travels from right to left
    fink.plates.forEach((p, i) => {
      const a = K.plates + (i * 0.09), k = span(t, a, a + 0.55); if (bite[i]) bite[i].visible = false; if (k <= 0) return;
      const rest = (1 - span(-xr, -p.x - 0.09, -p.x + 0.03)) * TEETH, lift = rest + (1 - ease.outCubic(k)) * 0.42;
      truss.S.plates(p, T, 1 + i, { lift, size: Math.min(1, k * 3) }); if (bite[i]) { bite[i].visible = rest > 0.0002 && k > 0.34; bite[i].position.z = T / 2 + lift; }
    });
    truss.end();
  }
  const pressAt = (t) => { const u = span(t, K.press[0], K.press[1]); return lerp(half + 1.75, -half - 1.75, lerp(u, ease.inOutSine(u), 0.45)); };

  function reform(t) { // profile to profile
    const u = t - K.morph, i = Math.min(list.length - 2, Math.max(0, Math.floor(u / STEP))), A = list[i], B = list[i + 1], f = clamp01((u - i * STEP) / K.turn), still = u <= 0;
    truss.begin();
    if (still) { fink.members.forEach((m, j) => truss.W.board(m, T, boardSeed(1, j), { c: 0.0026 })); fink.plates.forEach((p, j) => truss.S.plates(p, T, 1 + j)); }
    else {
      A.next.forEach((s, j) => {
        if (!s) return; const lag = ((j * 0.37) % 1) * 0.24, k = ease.inOutCubic(span(f, lag, lag + 0.76)), z = Math.sin(Math.PI * k) * 0.12 * (j % 2 ? 1 : -1) * (j < 4 ? 0.4 : 1);
        const w = lerp(s.a.w, s.b.w, k); if (w < 0.004) return;
        truss.W.board({ o: [lerp(s.a.o[0], s.b.o[0], k), lerp(s.a.o[1], s.b.o[1], k)], a: s.a.a + s.d * k, w, hex: s.a.hex.map((v, q) => lerp(v, s.b.hex[q], k)) }, lerp(A.T, B.T, k), k < 0.5 ? s.sa : s.sb, { c: 0.0026, z });
      });
      const off = span(f, 0, 0.24), on = span(f, 0.8, 1);
      if (off < 1) A.plates.forEach((p, j) => truss.S.plates(p, A.T, A.seed + j, { lift: off * 0.09, size: 1 - off }));
      if (on > 0) B.plates.forEach((p, j) => truss.S.plates(p, B.T, B.seed + j, { lift: (1 - ease.outCubic(on)) * 0.09, size: Math.min(1, 0.4 + on) }));
    }
    truss.end();
    const s = still || f < 0.5 ? A : B; label = s.key === "floor" ? "Floor truss · open web" : `${s.name} · roof truss`;
  }

  function setTime(t) {
    const up = ease.inOutCubic(span(t, K.stand[0], K.stand[1]));
    pivot.rotation.x = -Math.PI / 2 * (1 - up);
    press.userData.at(pressAt(t)); plant.visible = t < K.stand[1]; if (!plant.visible) bite.forEach((b) => { b.visible = false; });
    const g = span(t, K.lines[0], K.lines[1]); lines.userData.draw(g); lines.material.opacity = 0.9 * (1 - 0.75 * span(t, 3.4, 4.6)) * (1 - span(t, K.stand[0] - 0.3, K.stand[0] + 0.3)); lines.visible = lines.material.opacity > 0.01;
    if (t < K.stand[0]) { assemble(t); label = t < K.plates + 0.4 ? "Loose lumber · 2x4 and 2x6" : "Plates pressed · Fink roof truss"; }
    else { reform(t); if (t < K.morph) label = "Plates pressed · Fink roof truss"; }
  }
  return { root, plant, pivot, press, lines, setTime, K, END, STEP, spec: fink, list, pressAt, get label() { return label; } };
}
