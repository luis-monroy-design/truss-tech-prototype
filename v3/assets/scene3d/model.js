// Truss Tech · everything that is NOT the product: the jig table and roller press in the plant, the crane, the flatbed,
// the crew, the framing crew's walls and the neighborhood. All of it is matte grey, like an architect's model, so the
// wood-and-steel trusses are the only thing that reads as product.
import { THREE, rng, lerp } from "./kit.js?v=1798476356";

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const mat4 = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), typeof s === "number" ? V(s, s, s) : V(...s));

// ---------------------------------------------------------------- clay builder: many simple solids merged into one mesh
export class Clay {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.base = null; this.e = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); }
  // tone: linear grey value, tinted slightly warm
  vert(x, y, z, nx, ny, nz, t) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(t, t * 0.968, t * 0.915); return this.p.length / 3 - 1; }
  quad(a, b, c, d, ox, oy, oz) { // wound so it faces (ox, oy, oz)
    const p = this.p, ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
    const f = (uy * vz - uz * vy) * ox + (uz * vx - ux * vz) * oy + (ux * vy - uy * vx) * oz;
    if (f >= 0) { this.i.push(a, b, c); if (d >= 0) this.i.push(a, c, d); } else { this.i.push(a, c, b); if (d >= 0) this.i.push(a, d, c); }
  }
  // A box with eased edges (c = chamfer). m: optional local matrix; otherwise centered at x, y, z.
  box(x, y, z, sx, sy, sz, t = 0.5, { c = 0.008, ry = 0, rx = 0, rz = 0 } = {}) {
    const M = mat4(x, y, z, ry, rx, rz); if (this.base) M.premultiply(this.base);
    const e = M.elements, h = [sx / 2, sy / 2, sz / 2]; c = Math.min(c, h[0] * 0.45, h[1] * 0.45, h[2] * 0.45);
    const id = {}, tx = (v, w) => [e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12] * w, e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13] * w, e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14] * w];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const b = (a + 1) % 3, d = (a + 2) % 3, n = [0, 0, 0]; n[a] = s; const N = tx(n, 0), k = [];
      for (const [sb, sd] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0]; v[a] = s * h[a]; v[b] = sb * (h[b] - c); v[d] = sd * (h[d] - c); const P = tx(v, 1), q = this.vert(P[0], P[1], P[2], N[0], N[1], N[2], t); k.push(q); const g = [0, 0, 0]; g[a] = s; g[b] = sb; g[d] = sd; id[a + "" + g] = q; }
      this.quad(k[0], k[1], k[2], k[3], N[0], N[1], N[2]);
    }
    if (c <= 0) return;
    const I = (a, g) => id[a + "" + g];
    for (let d = 0; d < 3; d++) { // 12 edges
      const a = (d + 1) % 3, b = (d + 2) % 3;
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) { const g = [0, 0, 0], f = [0, 0, 0]; g[a] = f[a] = sa; g[b] = f[b] = sb; g[d] = -1; f[d] = 1; const o = [0, 0, 0]; o[a] = sa; o[b] = sb; const O = tx(o, 0); this.quad(I(a, g), I(a, f), I(b, f), I(b, g), O[0], O[1], O[2]); }
    }
    for (const x1 of [-1, 1]) for (const y1 of [-1, 1]) for (const z1 of [-1, 1]) { const g = [x1, y1, z1], O = tx(g, 0); this.quad(I(0, g), I(1, g), I(2, g), -1, O[0], O[1], O[2]); }
  }
  // Any THREE geometry
  add(geo, m, t = 0.5) {
    const M = (m || new THREE.Matrix4()).clone(); if (this.base) M.premultiply(this.base);
    const e = M.elements, nm = this.nm.getNormalMatrix(M).elements, P = geo.attributes.position.array, N = geo.attributes.normal.array, o = this.p.length / 3;
    for (let k = 0; k < P.length; k += 3) {
      const x = P[k], y = P[k + 1], z = P[k + 2], a = N[k], b = N[k + 1], c = N[k + 2];
      const nx = nm[0] * a + nm[3] * b + nm[6] * c, ny = nm[1] * a + nm[4] * b + nm[7] * c, nz = nm[2] * a + nm[5] * b + nm[8] * c, l = Math.hypot(nx, ny, nz) || 1;
      this.vert(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], nx / l, ny / l, nz / l, t);
    }
    if (geo.index) for (const k of geo.index.array) this.i.push(k + o); else for (let k = 0; k < P.length / 3; k++) this.i.push(k + o);
  }
  rod(a, b, r, t = 0.5, seg = 10) { const d = b.clone().sub(a), l = d.length(); this.add(new THREE.CylinderGeometry(r, r, l, seg), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1)), t); }
  limb(a, b, r, t = 0.5) { const d = b.clone().sub(a), l = d.length(); this.add(new THREE.CapsuleGeometry(r, l, 4, 10), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1)), t); }
  // Gable prism: ridge along Z, w wide, rise high, from z0 to z1
  prism(w, rise, z0, z1, y, t) {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]), g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false });
    this.add(g, mat4(0, y, z0), t);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return g;
  }
  mesh(mat, { cast = true, receive = true } = {}) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = receive; return m; }
}

// A thin rod that can be stretched between two points every frame (cables, slings, tag lines).
export function rope(mat, r = 0.014) {
  const c = new Clay(); c.add(new THREE.CylinderGeometry(r, r, 1, 6), null, 0.05);
  const m = c.mesh(mat, { receive: false }), d = V(0, 0, 0); m.frustumCulled = false;
  m.userData.span = (a, b) => { d.copy(b).sub(a); const l = d.length() || 1e-6; m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); m.scale.set(1, l, 1); };
  return m;
}

// Lines drawn with light: thin flat ribbons that grow along each segment. segs: [[x0, y0, x1, y1], ...] in the XY plane.
export function lightLines(segs, mat, w = 0.012) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, segs.length); m.frustumCulled = false; m.renderOrder = 5;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Z = V(0, 0, 1), L = segs.map((s) => Math.hypot(s[2] - s[0], s[3] - s[1]));
  m.userData.draw = (p, stagger = 0.6) => segs.forEach((s, i) => { // p 0..1 over the whole set
    const k = Math.max(0, Math.min(1, (p * (1 + stagger) - (stagger * i) / segs.length)));
    const e = 1 - Math.pow(1 - k, 3), x = lerp(s[0], s[2], e / 2), y = lerp(s[1], s[3], e / 2);
    M.compose(V(x, y, 0), q.setFromAxisAngle(Z, Math.atan2(s[3] - s[1], s[2] - s[0])), V(Math.max(1e-5, L[i] * e), e > 0 ? w : 1e-5, 1)); m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true;
  });
  m.userData.draw(0); return m;
}
// The outline of every member of a truss, as line segments.
export function outline(spec) {
  const out = [];
  for (const m of spec.members) { const c = Math.cos(m.a), s = Math.sin(m.a), P = []; for (let j = 0; j < 6; j++) { const u = m.hex[j * 2], v = m.hex[j * 2 + 1]; P.push([m.o[0] + u * c - v * s, m.o[1] + u * s + v * c]); } for (let j = 0; j < 6; j++) { const a = P[j], b = P[(j + 1) % 6]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) out.push([a[0], a[1], b[0], b[1]]); } }
  return out;
}

// ---------------------------------------------------------------- plant: jig table and roller press
// The truss lies in the table's XZ plane (its height runs toward -Z), top of the table at y = 0.
export function jigTable(M, { L = 11.2, z0 = 0.55, z1 = -3.15, tone = 0.052 } = {}) {
  const c = new Clay(), n = 18, w = L / n, d = z0 - z1, zc = (z0 + z1) / 2;
  for (let i = 0; i < n; i++) c.box(-L / 2 + (i + 0.5) * w, -0.03, zc, w - 0.028, 0.06, d, tone * (0.94 + 0.12 * ((i * 7) % 5) / 5), { c: 0.006 });
  for (const z of [z0 + 0.14, z1 - 0.14]) { c.box(0, -0.16, z, L + 0.7, 0.2, 0.16, tone * 1.5, { c: 0.02 }); c.box(0, -0.035, z, L + 0.7, 0.05, 0.06, tone * 3.2, { c: 0.012 }); }
  for (let x = -L / 2 + 0.4; x <= L / 2; x += (L - 0.8) / 5) for (const z of [z0 - 0.1, z1 + 0.1]) c.box(x, -0.5, z, 0.14, 0.86, 0.14, tone * 1.2);
  c.box(0, -0.2, zc, L, 0.14, d - 0.3, tone * 0.7);
  return c.mesh(M.steel);
}
// Jig stops that hold the lumber in place, along both faces of the chords.
export function jigStops(M, spec, tone = 0.2) {
  const c = new Clay(), g = new THREE.CylinderGeometry(0.026, 0.03, 0.034, 14), b = new THREE.CylinderGeometry(0.011, 0.011, 0.05, 8);
  spec.members.slice(0, 4).forEach((m, i) => { const ca = Math.cos(m.a), sa = Math.sin(m.a), len = m.hex[2] - m.hex[0], k = Math.max(2, Math.round(len / 1.5));
    for (let j = 0; j < k; j++) for (const s of [-1, 1]) { const u = m.hex[0] + (len * (j + 0.62)) / k, v = s * (m.w / 2 + 0.03); if (s === (i < 2 ? -1 : 1) && j % 2) continue; const x = m.o[0] + u * ca - v * sa, y = m.o[1] + u * sa + v * ca; c.add(g, mat4(x, 0.017, -y), tone); c.add(b, mat4(x, 0.03, -y), tone * 0.5); } });
  return c.mesh(M.steel);
}
export function rollerPress(M, { z0 = 0.55, z1 = -3.15, y = 0.04, R = 0.27 } = {}) {
  const g = new THREE.Group(), c = new Clay(), zc = (z0 + z1) / 2, d = z0 - z1 + 0.28;
  for (const z of [z0 + 0.14, z1 - 0.14]) { c.box(0, y + R, z, 0.7, 0.4, 0.13, 0.19, { c: 0.04 }); c.box(0, y + R + 0.36, z, 0.24, 0.42, 0.11, 0.17, { c: 0.02 }); c.add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 24), mat4(0, y + R, z + Math.sign(z - zc) * 0.08, 0, Math.PI / 2), 0.12); for (const x of [-0.28, 0.28]) c.add(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 18), mat4(x, 0.055, z, 0, Math.PI / 2), 0.08); }
  c.box(0, y + R + 0.55, zc, 0.26, 0.2, d + 0.16, 0.2, { c: 0.03 }); for (let k = 0; k < 9; k++) c.box(-0.135, y + R + 0.55, zc + (k - 4) * (d / 9.6), 0.02, 0.12, 0.03, 0.1, { c: 0.004 });
  const body = c.mesh(M.clay), r = new Clay();
  r.add(new THREE.CylinderGeometry(R, R, d - 0.24, 48), mat4(0, 0, 0, 0, Math.PI / 2), 0.26);
  for (let k = 0; k < 6; k++) r.box(Math.cos(k * 1.047) * R * 0.6, Math.sin(k * 1.047) * R * 0.6, 0, 0.05, 0.05, d - 0.22, 0.12);
  const roller = r.mesh(M.steel); roller.position.set(0, y + R, zc); g.add(body, roller);
  g.userData.at = (x) => { g.position.x = x; roller.rotation.z = -x / R; };
  return g;
}

// ---------------------------------------------------------------- crew (scale figures, no detail on purpose)
export function person(c, m, pose = "stand", t = 0.36) {
  const keep = c.base; c.base = keep ? keep.clone().multiply(m) : m;
  const hip = 0.92, sh = 1.44, st = pose === "walk" ? 0.17 : 0.07;
  for (const s of [-1, 1]) { const f = s * st; c.limb(V(s * 0.09, hip, 0), V(s * 0.1, 0.5, f * 0.8), 0.078, t * 0.72); c.limb(V(s * 0.1, 0.5, f * 0.8), V(s * 0.11, 0.09, f * 0.4 - (pose === "walk" ? 0.1 * s : 0)), 0.06, t * 0.72); c.box(s * 0.11, 0.045, f * 0.4 + 0.05 - (pose === "walk" ? 0.1 * s : 0), 0.1, 0.09, 0.27, t * 0.45, { c: 0.03 }); }
  c.add(new THREE.CapsuleGeometry(0.155, 0.34, 5, 14), mat4(0, 1.2, 0, 0, 0, 0, [1.12, 1, 0.74]), t * 1.25);
  const arm = (s, e, h) => { const a = V(s * 0.2, sh - 0.04, 0); c.limb(a, e, 0.05, t * 1.15); c.limb(e, h, 0.041, t); };
  if (pose === "reach") { arm(-1, V(-0.27, 1.6, 0.18), V(-0.24, 1.92, 0.26)); arm(1, V(0.27, 1.58, 0.2), V(0.24, 1.88, 0.3)); }
  else if (pose === "line") { arm(-1, V(-0.26, 1.2, 0.16), V(-0.08, 1.3, 0.38)); arm(1, V(0.26, 1.24, 0.2), V(0.06, 1.42, 0.42)); }
  else { arm(-1, V(-0.27, 1.16, 0.02), V(-0.24, 0.92, 0.1)); arm(1, V(0.27, 1.16, -0.02), V(0.24, 0.92, 0.06)); }
  c.limb(V(0, 1.46, 0), V(0, 1.54, 0.01), 0.055, t); c.add(new THREE.SphereGeometry(0.105, 18, 14), mat4(0, 1.64, 0.015, 0, 0, 0, [0.92, 1.1, 1]), t * 1.1);
  c.add(new THREE.SphereGeometry(0.135, 20, 10, 0, 6.2832, 0, 1.62), mat4(0, 1.675, 0), t * 1.9); c.add(new THREE.CylinderGeometry(0.15, 0.16, 0.016, 20), mat4(0, 1.672, 0.03, 0, 0, 0, [1, 1, 1.14]), t * 1.9);
  c.base = keep;
}

// ---------------------------------------------------------------- crane with spreader bar and slings
export function crane(M, { x = 0, z = 0, ry = 0, reach = 9 } = {}) {
  const root = new THREE.Group(), body = new Clay(), upper = new Clay(), t = 0.3;
  body.base = mat4(x, 0, z, ry);
  body.box(0, 1.02, 0, 9.6, 0.5, 2.3, t, { c: 0.05 }); body.box(4.15, 1.85, 0, 1.7, 1.4, 2.3, t * 1.1, { c: 0.16 }); body.box(4.5, 2.05, 0, 1.08, 0.62, 2.34, t * 0.25, { c: 0.05 });
  for (const wx of [-3.7, -2.4, 1.3, 2.6]) for (const s of [-1, 1]) { body.add(new THREE.CylinderGeometry(0.58, 0.58, 0.42, 28), mat4(wx, 0.58, s * 1.0, 0, Math.PI / 2), t * 0.32); body.add(new THREE.CylinderGeometry(0.3, 0.3, 0.46, 18), mat4(wx, 0.58, s * 1.0, 0, Math.PI / 2), t * 0.9); }
  for (const ox of [-4.5, 0.2]) { body.box(ox, 0.86, 0, 0.3, 0.24, 6.2, t * 0.9, { c: 0.03 }); for (const s of [-1, 1]) { body.box(ox, 0.45, s * 3.0, 0.16, 0.8, 0.16, t); body.box(ox, 0.05, s * 3.0, 0.72, 0.09, 0.72, t * 0.7, { c: 0.02 }); } }
  upper.box(-0.5, 0.5, 0, 3.6, 0.7, 2.1, t * 1.05, { c: 0.06 }); upper.box(-2.35, 0.95, 0, 0.95, 1.5, 2.3, t * 0.8, { c: 0.08 }); upper.box(0.75, 1.0, 1.02, 1.5, 1.55, 0.9, t * 1.15, { c: 0.14 }); upper.box(0.95, 1.2, 1.05, 1.18, 0.78, 0.94, t * 0.25, { c: 0.04 });
  const turn = new THREE.Group(); turn.position.set(x, 1.35, z); turn.add(upper.mesh(M.clay));
  const boom = new THREE.Group(); boom.position.set(-1.3, 1.45, -0.15); turn.add(boom);
  const LS = 9.2, secs = [0, 1, 2, 3].map((i) => { const c = new Clay(), w = 0.62 - i * 0.1; c.box(LS / 2, 0, 0, LS, w * 1.2, w, t * (1.12 + i * 0.06), { c: 0.05 }); if (i < 3) c.box(LS - 0.12, 0, 0, 0.24, w * 1.2 + 0.09, w + 0.09, t * 0.85, { c: 0.02 }); else { c.box(LS, -0.12, 0, 0.5, 0.6, 0.4, t * 0.8, { c: 0.05 }); } const m = c.mesh(M.clay); boom.add(m); return m; });
  root.add(body.mesh(M.clay), turn);
  // hoist line, hook block, spreader bar and slings
  const rig = new THREE.Group(), line = rope(M.steel, 0.022), hk = new Clay();
  hk.box(0, 0.24, 0, 0.26, 0.42, 0.14, 0.2, { c: 0.04 }); hk.add(new THREE.TorusGeometry(0.075, 0.024, 8, 18, 4.4), mat4(0, -0.05, 0, 0, 0, 2.4), 0.12);
  const hook = hk.mesh(M.steel), bc = new Clay(); bc.box(0, 0, 0, 1, 0.11, 0.09, 0.24, { c: 0.02 }); const bar = bc.mesh(M.steel);
  const sl = Array.from({ length: 4 }, () => rope(M.steel, 0.012)); rig.add(line, hook, bar, ...sl); root.add(rig);
  const A = V(0, 0, 0), B = V(0, 0, 0), tip = V(0, 0, 0), d = V(0, 0, 0), D = V(0, 0, 0);
  const api = {
    root, rig,
    // hook at h (Vector3), boom tip `over` meters above it; load = 4x4 of what hangs, picks = 2 local points on it
    set(h, load, picks, { yaw = 0, bar: bl = 4.3, over = 7 } = {}) {
      tip.set(h.x, Math.max(h.y + 2.2, over), h.z); d.copy(tip).sub(turn.position); turn.rotation.y = Math.atan2(-d.z, d.x);
      const flat = Math.hypot(d.x, d.z) + 1.3, up = d.y - 1.45, L = Math.hypot(flat, up); boom.rotation.z = Math.atan2(up, flat);
      const step = Math.max(0.4, (L - LS) / 3); secs.forEach((s, i) => { s.position.x = i * step; });
      line.userData.span(tip, A.copy(h).setY(h.y + 0.4)); hook.position.copy(h); hook.rotation.y = yaw;
      const by = h.y - 1.15, c = Math.cos(yaw) * bl * 0.5, s = -Math.sin(yaw) * bl * 0.5; bar.position.set(h.x, by, h.z); bar.rotation.y = yaw; bar.scale.x = bl;
      [-1, 1].forEach((k, i) => { A.set(h.x + k * c, by, h.z + k * s); B.copy(h).setY(h.y - 0.08); sl[i].userData.span(B, A); sl[i + 2].visible = !!load; if (load) { D.copy(picks[i]).applyMatrix4(load); sl[i + 2].userData.span(A, D); } });
    },
  };
  return api;
}

// ---------------------------------------------------------------- flatbed truck (facing +X), deck top at y = 1.35
export function flatbed(M, { deck = 11.5, t = 0.3 } = {}) {
  const g = new THREE.Group(), c = new Clay(), w = 2.5, H = 1.35;
  c.box(0, H - 0.07, 0, deck, 0.14, w, t * 0.8, { c: 0.02 }); for (const s of [-1, 1]) { c.box(0, H - 0.17, s * (w / 2 - 0.05), deck, 0.2, 0.1, t * 1.2, { c: 0.02 }); c.box(0, H - 0.4, s * 0.45, deck, 0.4, 0.14, t * 0.7, { c: 0.02 }); }
  const cx = deck / 2 + 1.75; c.box(cx - 0.3, H - 0.5, 0, 4.4, 0.3, 1.2, t * 0.6, { c: 0.03 });
  c.box(cx + 0.55, H + 0.72, 0, 1.9, 2.2, 2.35, t * 1.35, { c: 0.18 }); c.box(cx + 0.92, H + 1.12, 0, 1.24, 0.8, 2.39, t * 0.22, { c: 0.08 }); c.box(cx + 1.95, H - 0.12, 0, 1.15, 0.95, 2.05, t * 1.3, { c: 0.16 }); c.box(cx + 2.5, H - 0.62, 0, 0.3, 0.32, 2.4, t * 0.5, { c: 0.05 });
  c.box(deck / 2 - 0.05, H + 0.55, 0, 0.1, 1.1, w, t * 1.0, { c: 0.02 });
  const wheels = [];
  for (const x of [-deck / 2 + 1.3, -deck / 2 + 2.55, cx - 1.35, cx + 1.9]) {
    const k = new Clay(); for (const s of [-1, 1]) { k.add(new THREE.CylinderGeometry(0.52, 0.52, 0.5, 30), mat4(0, 0, s * (w / 2 - 0.27), 0, Math.PI / 2), t * 0.22); k.add(new THREE.CylinderGeometry(0.28, 0.24, 0.53, 20), mat4(0, 0, s * (w / 2 - 0.27), 0, Math.PI / 2), t * 1.2); for (let a = 0; a < 5; a++) k.box(Math.cos(a * 1.2566) * 0.17, Math.sin(a * 1.2566) * 0.17, s * (w / 2 - 0.005), 0.06, 0.06, 0.03, t * 0.4); }
    const m = k.mesh(M.clay); m.position.set(x, 0.52, 0); g.add(m); wheels.push(m);
  }
  g.add(c.mesh(M.clay)); g.userData = { roll: (x) => wheels.forEach((m) => { m.rotation.z = -x / 0.52; }), top: H };
  return g;
}

// ---------------------------------------------------------------- framing crew's work: stud wall, lying in XY, base at y = 0
export function studWall(L, H, openings = [], { t = 0.4, w = 0.14, sheath = false } = {}) {
  const c = new Clay(), T = 0.038, o = { c: 0.004 }, x0 = -L / 2;
  c.box(0, T / 2, 0, L, T, w, t, o); c.box(0, H - T / 2, 0, L, T, w, t, o); c.box(0, H - T * 1.5, 0, L, T, w, t, o);
  const n = Math.round(L / 0.61);
  for (let i = 0; i <= n; i++) {
    const x = Math.max(x0 + T / 2, Math.min(-x0 - T / 2, x0 + (L * i) / n)), k = openings.find((q) => x > q.x - q.w / 2 && x < q.x + q.w / 2);
    if (!k) c.box(x, (H - T) / 2, 0, T, H - T * 3, w, t, o);
    else { if (k.y0 > 0.1) c.box(x, (k.y0 + T) / 2, 0, T, k.y0 - T, w, t, o); c.box(x, (k.y1 + 0.2 + H - T * 2) / 2, 0, T, H - T * 2 - k.y1 - 0.2, w, t, o); }
  }
  for (const k of openings) { c.box(k.x, k.y1 + 0.1, 0, k.w + 0.1, 0.2, w, t * 1.05, o); if (k.y0 > 0.1) c.box(k.x, k.y0, 0, k.w, T, w, t, o); for (const s of [-1, 1]) c.box(k.x + s * (k.w / 2 + T / 2), k.y1 / 2, 0, T, k.y1, w, t, o); }
  return c;
}

// ---------------------------------------------------------------- neighborhood as a scale model
function house(c, r, x, z, ry, edge) {
  const two = r() < 0.5, w = 8.6 + r() * 2.4, d = 8.6 + r() * 2.2, h = two ? 5.7 : 3.1, pitch = 0.46 + r() * 0.12, t = 0.33 + r() * 0.09, roof = 0.17 + r() * 0.06, side = r() < 0.5 ? 1 : -1, keep = c.base;
  c.base = mat4(x, 0, z, ry);
  const oh = 0.42, rise = (d / 2) * pitch, ang = Math.atan(pitch), sl = Math.hypot(d / 2 + oh, (d / 2 + oh) * pitch);
  c.box(0, h / 2, 0, w, h, d, t, { c: 0.03 });
  { const b = c.base; c.base = b.clone().multiply(mat4(0, 0, 0, Math.PI / 2)); c.prism(d, rise, -w / 2, w / 2, h - 0.01, t); c.base = b; }
  for (const s of [-1, 1]) c.box(0, h + rise / 2 - (oh * pitch) / 2 + 0.07, s * (d / 4 + oh / 2), w + oh * 2, 0.14, sl, roof, { c: 0.03, rx: s * ang });
  const win = (lx, ly, front, sx) => (front ? c.box(lx, ly, d / 2 + 0.01, 1.05, 1.45, 0.06, 0.1, { c: 0.01 }) : c.box(sx * (w / 2 + 0.01), ly, lx, 0.06, 1.45, 1.05, 0.1, { c: 0.01 }));
  for (let s = 0; s < (two ? 2 : 1); s++) { const y = 1.75 + s * 2.75, n = Math.round(w / 3.1); for (let i = 0; i < n; i++) { const lx = -w / 2 + (w * (i + 0.5)) / n; if (s || Math.abs(lx) > 0.9) win(lx, y, true); } for (const sx of [-1, 1]) for (const lz of [-d / 4, d / 4]) win(lz, y, false, sx); }
  c.box(0, 1.3, d / 2 + 0.02, 1.0, 2.15, 0.07, 0.12, { c: 0.01 }); c.box(0, 0.14, d / 2 + 0.75, 2.2, 0.28, 1.4, 0.36, { c: 0.02 });
  if (r() < 0.78) { // attached garage, gable to the street
    const gw = 6, gh = 2.9, gd = d - 1.6, gx = side * (w / 2 + gw / 2 - 0.02), gz = 0.4, gr = (gw / 2) * pitch, gs = Math.hypot(gw / 2 + 0.35, (gw / 2 + 0.35) * pitch);
    c.box(gx, gh / 2, gz, gw, gh, gd, t * 0.97, { c: 0.03 }); { const b = c.base; c.base = b.clone().multiply(mat4(gx, 0, gz)); c.prism(gw, gr, -gd / 2, gd / 2, gh - 0.01, t * 0.97); for (const s of [-1, 1]) c.box(s * (gw / 4 + 0.175), gh + gr / 2 - 0.175 * pitch + 0.06, 0, gs, 0.13, gd + 0.6, roof, { c: 0.03, rz: -s * ang }); c.base = b; }
    c.box(gx, 1.12, gz + gd / 2 + 0.02, 4.8, 2.2, 0.07, t * 1.18, { c: 0.01 }); for (let k = 1; k < 4; k++) c.box(gx, k * 0.55, gz + gd / 2 + 0.05, 4.7, 0.02, 0.04, 0.16, { c: 0 });
    if (edge) c.box(gx, 0.03, gz + gd / 2 + (edge - gd / 2 - gz) / 2, 4.9, 0.06, edge - gd / 2 - gz, 0.27, { c: 0.01 });
  }
  c.base = keep;
}

// Model trees: a stem and a soft faceless canopy, three shapes repeated by instancing.
export function trees(M, spots, seed = 9) {
  const r = rng(seed), root = new THREE.Group(), kinds = [0, 1, 2].map((k) => {
    const c = new Clay(), g = new THREE.SphereGeometry(1, 26, 18), p = g.attributes.position, f = [2.1 + k * 0.4, 2.7 - k * 0.3, 1.9 + k * 0.5];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.13 * Math.sin(x * f[0] * 1.6 + k) * Math.sin(y * f[1] * 1.7 + 2) * Math.sin(z * f[2] * 1.5 + 4) + 0.05 * Math.sin(x * 7 + k * 3) * Math.sin(y * 8.3) * Math.sin(z * 6.7); p.setXYZ(i, x * n * 1.7, 3.5 + y * n * (k === 2 ? 2.5 : 1.75), z * n * 1.7); }
    g.computeVertexNormals(); c.add(g, null, 0.25 + k * 0.02); c.add(new THREE.CylinderGeometry(0.07, 0.13, 2.6, 8), mat4(0, 1.3, 0), 0.16); return c.geometry();
  });
  const by = [[], [], []]; spots.forEach((s) => by[Math.floor(r() * 3)].push(mat4(s[0], 0, s[1], r() * 6.28, 0, 0, (s[2] || 1) * (0.85 + r() * 0.45))));
  kinds.forEach((g, k) => { if (!by[k].length) return; const m = new THREE.InstancedMesh(g, M.clay, by[k].length); by[k].forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); });
  return root;
}

// clear = [x0, x1, z0, z1] stays free for the build; the street runs along X in front of it (+Z).
export function neighborhood(M, { clear = [-8, 8, -9, 12], seed = 5, span = 60, lite = false } = {}) {
  const r = rng(seed), c = new Clay(), root = new THREE.Group(), [cx0, cx1, cz0, cz1] = clear, sz = cz1 + 6, sw = 7.4, spots = [];
  c.box(0, 0.01, sz, span * 4, 0.04, sw, 0.105, { c: 0 });
  for (let x = -span * 1.4; x < span * 1.4; x += 6) c.box(x, 0.032, sz, 2.6, 0.012, 0.12, 0.3, { c: 0 });
  for (const s of [-1, 1]) { c.box(0, 0.07, sz + s * (sw / 2 + 0.12), span * 4, 0.16, 0.24, 0.3, { c: 0.02 }); c.box(0, 0.035, sz + s * (sw / 2 + 2.2), span * 4, 0.09, 1.45, 0.3, { c: 0.01 }); }
  c.box((cx0 + cx1) / 2, 0.008, (cz0 + cz1) / 2, cx1 - cx0 + 3, 0.03, cz1 - cz0 + 2, 0.17, { c: 0 }); // graded lot
  const free = (x, z, h) => x + h < cx0 || x - h > cx1 || z + h < cz0 || z - h > cz1;
  for (let x = -span; x <= span; x += 22) {
    const jx = x + (r() - 0.5) * 2, fz = sz - 17 - r() * 2; if (free(jx, fz, 9)) house(c, r, jx, fz, 0, sz - sw / 2 - fz);
    if (free(jx + 11, sz - 42, 8)) house(c, r, jx + 11, sz - 42 - r() * 3, 0, 0);
    if (!lite) { const az = sz + 17 + r() * 2; house(c, r, jx + 9, az, Math.PI, az - sz - sw / 2); }
    for (let k = 0; k < (lite ? 2 : 4); k++) { const tx = x + r() * 22, tz = sz - 27 - r() * 9; if (free(tx, tz, 3)) spots.push([tx, tz, 1.15]); }
    if (free(x + 11, sz - 8, 5)) spots.push([x + 11 + r(), sz - 8 - r(), 0.8]); if (!lite) spots.push([x + 4 + r() * 3, sz + 8.4, 0.85], [x + 12 + r() * 9, sz + 29 + r() * 6, 1.3]);
    spots.push([x + r() * 20, sz - 54 - r() * 10, 1.6], [x + r() * 20, sz - 52 - r() * 8, 1.4]);
  }
  root.add(c.mesh(M.clay), trees(M, spots)); return { root, streetZ: sz };
}
