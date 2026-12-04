// Truss Tech · hero intro: on a plain charcoal backdrop, loose 2x lumber flies together into one truss, the
// plates are pressed on, then the same members re-form through the common truss profiles and end as an
// open-web floor truss, which hands over to the jobsite scene. Drawn as an overlay: hero.js renders the
// jobsite first and this scene on top with `fade` (1 = backdrop fully covers it).
import { THREE, rng, lerp, clamp01, ease } from "./kit.js?v=1796425883";

const H = 4.15, R = H * 0.5, OH = 0.45; // half span, rise at 6/12, overhang
const tailL = [-H - OH, -OH * 0.5], tailR = [H + OH, -OH * 0.5], P = [0, R];
const yAt = (x) => R * (1 - Math.abs(x) / H); // top chord height of a 6/12 gable
const seg = (a, b) => [a[0], a[1], b[0], b[1]];

// Profiles: [label, members (slots 0-2 are always top chord L, top chord R, bottom chord), joints for plates, depth mode]
function profiles() {
  const gable = [seg(tailL, P), seg(P, tailR)];
  const list = [];
  list.push(["Fink", [...gable, seg([-H, 0], [H, 0]),
    seg([-H / 2, yAt(H / 2)], [-H / 3, 0]), seg([-H / 3, 0], P), seg(P, [H / 3, 0]), seg([H / 3, 0], [H / 2, yAt(H / 2)])]]);
  list.push(["Howe", [...gable, seg([-H, 0], [H, 0]),
    seg([-H / 2, 0], [-H / 2, yAt(H / 2)]), seg([0, 0], P), seg([H / 2, 0], [H / 2, yAt(H / 2)]),
    seg([-H / 2, yAt(H / 2)], [0, 0]), seg([H / 2, yAt(H / 2)], [0, 0])]]);
  const fanL = [-H / 2, 0], fanR = [H / 2, 0];
  list.push(["Fan", [...gable, seg([-H, 0], [H, 0]),
    seg(fanL, [-H * 0.75, yAt(H * 0.75)]), seg(fanL, [-H / 2, yAt(H / 2)]), seg(fanL, [-H * 0.25, yAt(H * 0.25)]),
    seg([0, 0], P),
    seg(fanR, [H * 0.25, yAt(H * 0.25)]), seg(fanR, [H / 2, yAt(H / 2)]), seg(fanR, [H * 0.75, yAt(H * 0.75)])]]);
  const sc = R * 0.5; // scissor: sloped bottom chords for a vaulted ceiling
  list.push(["Scissor", [...gable, seg([-H, 0], [0, sc]), seg([0, sc], [H, 0]),
    seg([0, sc], P), seg([-H / 2, yAt(H / 2)], [0, sc]), seg([H / 2, yAt(H / 2)], [0, sc]),
    seg([-H / 2, sc / 2], [-H / 2, yAt(H / 2)]), seg([H / 2, sc / 2], [H / 2, yAt(H / 2)])]]);
  const mh = R * 1.15, my = (x) => ((x + H) / (2 * H)) * mh; // mono: single slope
  list.push(["Mono", [seg([-H - OH, -OH * mh / (2 * H)], [H, mh]), seg([H, 0], [H, mh]), seg([-H, 0], [H, 0]),
    seg([-H / 3, 0], [-H / 3, my(-H / 3)]), seg([H / 3, 0], [H / 3, my(H / 3)]),
    seg([-H / 3, 0], [-H, my(-H)]), seg([-H / 3, my(-H / 3)], [H / 3, 0]), seg([H / 3, my(H / 3)], [H, 0])]]);
  const ax = H * 0.42, ay = yAt(ax), cy = R * 0.72, cx = H * (1 - cy / R); // attic: room in the roof
  list.push(["Attic", [...gable, seg([-H, 0], [H, 0]),
    seg([-ax, 0], [-ax, ay]), seg([ax, 0], [ax, ay]), seg([-cx, cy], [cx, cy]),
    seg([-H * 0.72, 0], [-H * 0.72, yAt(H * 0.72)]), seg([H * 0.72, 0], [H * 0.72, yAt(H * 0.72)])]]);
  const fd = 0.9, n = 6; // flat, parallel chord (Pratt)
  const flat = [seg([-H, fd], [0, fd]), seg([0, fd], [H, fd]), seg([-H, 0], [H, 0])];
  for (let i = 0; i <= n; i++) { const x = -H + (2 * H * i) / n; flat.push(seg([x, 0], [x, fd])); }
  for (let i = 0; i < n; i++) { const xa = -H + (2 * H * i) / n, xb = xa + (2 * H) / n; flat.push(i < n / 2 ? seg([xa, fd], [xb, 0]) : seg([xa, 0], [xb, fd])); }
  list.push(["Flat · parallel chord", flat]);
  const D = 0.4, m = 13, fl = [seg([-H, D], [0, D]), seg([0, D], [H, D]), seg([-H, 0], [H, 0]), seg([-H, 0], [-H, D]), seg([H, 0], [H, D])];
  for (let i = 0; i < m; i++) { const xa = -H + 0.1 + ((2 * H - 0.2) * i) / m, xb = xa + (2 * H - 0.2) / m; fl.push(i % 2 ? seg([xa, D], [xb, 0]) : seg([xa, 0], [xb, D])); }
  list.push(["Floor · open web", fl, "floor"]);
  return list.map(([name, members, mode]) => {
    const count = new Map(), key = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`;
    for (const s of members) for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) count.set(key(x, y), (count.get(key(x, y)) || 0) + 1);
    // a plate wherever two or more members meet (tails and free ends get none)
    const joints = [...count].filter(([, c]) => c >= 2).map(([k]) => k.split(",").map(Number));
    // where a web lands on the middle of a chord, it still needs a plate
    for (const s of members.slice(3)) for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) {
      if (!joints.some(([jx, jy]) => Math.hypot(jx - x, jy - y) < 0.05)) joints.push([x, y]);
    }
    return { name, members, joints, floor: mode === "floor" };
  });
}

export function createIntro(M) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xf2ece0, 0x3a3630, 1.2));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(-5, 8, 9); scene.add(key);
  const rim = new THREE.DirectionalLight(0xe9b93f, 0.9); rim.position.set(6, 3, -6); scene.add(rim);

  // charcoal backdrop with a soft lift in the middle; full screen in clip space, fades as a whole
  const bgMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { op: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `varying vec2 vUv; uniform float op;
      void main(){ float d = distance(vUv, vec2(0.62, 0.55)); vec3 c = mix(vec3(0.215,0.208,0.192), vec3(0.118,0.114,0.105), smoothstep(0.0, 0.85, d));
        gl_FragColor = vec4(c, op); }`,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat); bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);

  const shapes = profiles();
  const N = Math.max(...shapes.map((s) => s.members.length)), PN = Math.max(...shapes.map((s) => s.joints.length));
  const wood = [M.wood.clone(), M.wood2.clone()], plate = M.plate.clone();
  [...wood, plate].forEach((m) => { m.transparent = true; });
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const root = new THREE.Group(); scene.add(root);
  const sticks = Array.from({ length: N }, (_, i) => { const m = new THREE.Mesh(unit, wood[i % 2]); root.add(m); return m; });
  const plates = Array.from({ length: PN }, () => { const m = new THREE.Mesh(unit, plate); root.add(m); return m; });

  // loose lumber: each Fink member starts somewhere in the air, tumbling
  const r = rng(808);
  const loose = sticks.map((_, i) => ({
    p: [(r() - 0.5) * 11, -1.2 + r() * 4.2, -2.5 + r() * 3.5], rot: [(r() - 0.5) * 2.4, (r() - 0.5) * 2.4, (r() - 0.5) * 3], spin: (r() - 0.5) * 0.6, delay: i * 0.18 + r() * 0.15,
  }));

  // timeline (seconds)
  const T_IN = 0.5, T_FLY = 1.3, T_PLATE = 2.9, T_HOLD = 3.7, MORPH = 0.55, STAY = 0.65;
  const DUR = T_HOLD + (shapes.length - 1) * (MORPH + STAY) + 0.3;

  const dims = (s, i) => s.floor ? [0.038, 0.089] : i < 3 ? [0.089, 0.038] : [0.07, 0.038];
  const mid = (s) => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2, (s[0] + s[2]) / 2, (s[1] + s[3]) / 2];
  function place(m, s, w, t) {
    const dx = s[2] - s[0], dy = s[3] - s[1], len = Math.hypot(dx, dy);
    m.visible = len > 0.01;
    m.position.set((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, 0);
    m.rotation.set(0, 0, Math.atan2(dy, dx));
    m.scale.set(Math.max(len, 0.001), w, t);
  }
  function placePlates(shape, k) {
    plates.forEach((p, i) => {
      const j = shape.joints[i];
      if (!j || k <= 0) { p.visible = false; return; }
      const s = ease.outBack(clamp01(k), 1.6), pw = shape.floor ? 0.12 : 0.2, ph = shape.floor ? 0.09 : 0.15, d = shape.floor ? 0.094 : 0.043;
      p.visible = true; p.position.set(j[0], j[1], 0); p.rotation.set(0, 0, 0); p.scale.set(pw * s, ph * s, d);
    });
  }

  let label = "";
  function setTime(t) {
    const fink = shapes[0];
    if (t < T_HOLD) {
      // 1 · loose members fly into a Fink truss, 2 · plates pressed on
      sticks.forEach((m, i) => {
        const s = fink.members[i];
        if (!s) { m.visible = false; return; }
        const L = loose[i], k = ease.inOutCubic(clamp01((t - T_IN - L.delay) / T_FLY)), [w, d] = dims(fink, i);
        place(m, s, w, d);
        m.visible = t > L.delay * 0.4;
        const fx = s.slice(), mx = (fx[0] + fx[2]) / 2, my = (fx[1] + fx[3]) / 2;
        m.position.set(lerp(L.p[0], mx, k), lerp(L.p[1], my, k), lerp(L.p[2], 0, k));
        m.rotation.set(L.rot[0] * (1 - k), L.rot[1] * (1 - k) + L.spin * (1 - k) * t, lerp(L.rot[2] + L.spin * t, m.rotation.z, k));
      });
      placePlates(fink, (t - T_PLATE) / 0.45);
      label = t < T_PLATE ? "Loose lumber · 2x4 and 2x6" : "Plates pressed · Fink roof truss";
    } else {
      // 3 · the members re-form through the profiles
      const u = t - T_HOLD, step = MORPH + STAY, i = Math.min(shapes.length - 2, Math.floor(u / step));
      const A = shapes[i], B = shapes[i + 1], k = ease.inOutCubic(clamp01((u - i * step) / MORPH)), done = u >= (shapes.length - 1) * step;
      const from = done ? B : A, to = B, kk = done ? 1 : k;
      sticks.forEach((m, j) => {
        let a = from.members[j], b = to.members[j];
        if (!a && !b) { m.visible = false; return; }
        a ||= mid(b); b ||= mid(a);
        const s = a.map((v, q) => lerp(v, b[q], kk)), da = dims(from, j), db = dims(to, j);
        place(m, s, lerp(da[0], db[0], kk), lerp(da[1], db[1], kk));
      });
      if (kk < 0.5) placePlates(from, 1 - kk * 2); else placePlates(to, (kk - 0.5) * 2);
      label = `${kk < 0.5 ? from.name : to.name}${(kk < 0.5 ? from : to).floor ? "" : " · roof truss"}`;
      if ((kk < 0.5 ? from : to).floor) label = "Floor truss · open web";
    }
    // a slow turn so the plates catch the light
    root.rotation.y = -0.35 + Math.sin(t * 0.35) * 0.12;
    root.position.y = -0.9;
  }

  function setFade(op, trussOp = op) {
    bgMat.uniforms.op.value = op;
    [...wood, plate].forEach((m) => { m.opacity = trussOp; m.depthWrite = trussOp > 0.99; });
    root.visible = trussOp > 0.01;
  }

  function resize(w, h) {
    camera.aspect = w / h;
    if (w > 900) camera.setViewOffset(w, h, -w * 0.15, -h * 0.02, w, h); // desktop: right of the headline
    else if (w > 720) camera.setViewOffset(w, h, 0, h * 0.3, w, h); // tablets: above the headline
    else camera.setViewOffset(w, h, 0, h * 0.04, w, h); // phones: the canvas only covers the top of the hero
    // desktop: the truss takes about 40% of the width; narrow screens: the whole span with some air
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const z = w > 900 ? 10.4 / (2 * tan * camera.aspect * 0.42) : 11.8 / (2 * tan * camera.aspect);
    camera.position.set(0, 1.0, Math.max(11, z));
    camera.lookAt(0, 0.1, 0);
    camera.updateProjectionMatrix();
  }

  return { scene, camera, setTime, setFade, resize, DUR, get label() { return label; } };
}
