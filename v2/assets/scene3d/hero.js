// Truss Tech · hero, in a loop:
//   1 intro (intro.js): on a charcoal backdrop, loose lumber becomes one truss, which re-forms through the truss
//     profiles and ends as an open-web floor truss;
//   2 the backdrop fades into a residential street: floor trusses land on the foundation, the framing crew's
//     subfloor and walls appear in grey, the roof trusses are craned on from the gable end (only trusses are wood:
//     they are the only Truss Tech product);
//   3 the frame turns into a finished home, holds, and the backdrop closes in to start again.
// Pointer and scroll move the camera.
import {
  THREE, rng, lerp, clamp01, ease, materials, siteMaterials, neighborhood, daySky, roofTruss, floorTruss, softDot, shadowAll, metalReflections, boxUV,
} from "./kit.js?v=1796763947";
import { createIntro } from "./intro.js?v=1796763947";

// Distant tree line on a transparent strip, tiled around the horizon ring.
function treeline(seed) {
  // rounded hardwood canopies with a few pines poking through, as seen from across a subdivision
  const r = rng(seed), w = 2048, h = 256, c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d"); ctx.fillStyle = "#fff";
  ctx.fillRect(0, h * 0.8, w, h * 0.2);
  for (let x = -30; x < w + 30; x += 10 + r() * 18) {
    const rad = 14 + r() * 26, top = h * (0.38 + r() * 0.3);
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x + (r() - 0.5) * rad, top + k * rad * 0.5 + r() * 6, rad * (0.7 + r() * 0.4), 0, Math.PI * 2); ctx.fill(); }
    ctx.fillRect(x - rad * 0.8, top + rad, rad * 1.6, h);
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * w, top = h * (0.18 + r() * 0.2), half = 8 + r() * 8;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + half, h * 0.7); ctx.lineTo(x - half, h * 0.7); ctx.closePath(); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(6, 1); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function start(hero) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = matchMedia("(max-width: 720px)").matches;
  const label = document.querySelector("[data-scene-label]");
  const host = hero.querySelector("[data-hero-3d]");

  // ---------------------------------------------------------------- renderer / scene
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9c9d6);
  scene.fog = new THREE.Fog(0xc9d3d9, 80, 420);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 800);

  // clear afternoon: sun high behind-left, cool sky fill, green bounce from the lawns
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.1);
  sun.position.set(-16, 22, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(sun, new THREE.HemisphereLight(0xc4d8ee, 0x6a7350, 1.05));
  const rim = new THREE.DirectionalLight(0xdfe8f2, 0.35); rim.position.set(14, 8, -12); scene.add(rim);

  const M = siteMaterials(materials());
  metalReflections(renderer, M, 0.55);
  const sky = daySky(new THREE.Vector3(-0.55, 0.6, 0.6), 300); scene.add(sky);

  // ---------------------------------------------------------------- street
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), M.grass);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  for (const [rad, hgt, seed, shade] of [[230, 22, 61, 0x8d9c88], [190, 16, 62, 0x6b7d5f]]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, hgt, 96, 1, true), new THREE.MeshLambertMaterial({
      map: treeline(seed), color: shade, transparent: true, alphaTest: 0.4, side: THREE.BackSide, depthWrite: true, fog: false,
    }));
    ring.position.y = hgt / 2 - 0.5; scene.add(ring);
  }
  const hood = neighborhood(M, { clear: [-10, 6, -9, 6.3], seed: 5, rows: 2 });
  scene.add(hood.root);

  // foundation (by others): concrete stem walls around a crawlspace, top at Y0
  const Y0 = 0.6;
  const fnd = new THREE.Group();
  for (const [w, d, x, z] of [[8.6, 0.2, 0, 6.2], [8.6, 0.2, 0, -6.2], [0.2, 12.2, 4.2, 0], [0.2, 12.2, -4.2, 0]]) {
    const m = new THREE.Mesh(boxUV(new THREE.BoxGeometry(w, Y0, d), 3), M.concrete); m.position.set(x, Y0 / 2, z); fnd.add(m);
  }
  shadowAll(fnd); scene.add(fnd);

  // Truss Tech delivery: a roof-truss bundle on dunnage at the side of the lot
  const bundle = new THREE.Group();
  const rt = roofTruss({ seed: 90 });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(rt.wood, i % 2 ? M.wood2 : M.wood), new THREE.Mesh(rt.steel, M.plate));
    g.rotation.x = -Math.PI / 2; g.position.y = 0.16 + i * 0.045; bundle.add(g);
  }
  [-2.4, 0, 2.4].forEach((x) => { const d = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 3.4), M.wood2); d.position.set(x, 0.05, 1.2); bundle.add(d); });
  bundle.position.set(-7.4, 0, 0.5); bundle.rotation.y = Math.PI / 2 + 0.08; scene.add(bundle);
  shadowAll(bundle);

  // ---------------------------------------------------------------- the build
  const anims = []; // {obj, start, dur, apply(p)}
  const zs = []; for (let z = -5.8; z <= 5.81; z += 0.61) zs.push(z);

  // work by others: translucent grey with an outline, fading in (no assembly shown)
  function ghost(w, h, d) {
    const geo = new THREE.BoxGeometry(w, h, d), mat = M.ghost.clone(), edge = M.ghostEdge.clone();
    const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat), new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge));
    g.userData.fade = (k) => { mat.opacity = 0.5 * k; edge.opacity = 0.55 * k; g.visible = k > 0; };
    g.userData.fade(0); scene.add(g); return g;
  }

  // 1 · floor trusses (Truss Tech), set on the foundation 24" o.c.
  const fts = [floorTruss({ seed: 2 }), floorTruss({ seed: 5 })];
  zs.forEach((z, i) => {
    const ft = fts[i % 2], g = new THREE.Group();
    g.add(new THREE.Mesh(ft.wood, i % 3 ? M.wood : M.wood2), new THREE.Mesh(ft.steel, M.plate));
    shadowAll(g); scene.add(g);
    const start = 0.5 + i * 0.09;
    anims.push({ obj: g, start, dur: 0.75, apply(p) {
      const e = ease.outBack(p, 1.1);
      g.position.set(0, Y0 + (1 - e) * 2.6, z); g.rotation.z = (1 - ease.outCubic(p)) * 0.08 * (i % 2 ? 1 : -1);
      g.visible = p > 0;
    }, land: [0, Y0, z, 10] });
  });
  const FLOOR_END = 0.5 + (zs.length - 1) * 0.09 + 0.75;
  const Y1 = Y0 + 0.4;

  // 2 · subfloor and walls (framing crew, not Truss Tech)
  const deck = ghost(8.6, 0.02, 12.6); deck.position.set(0, Y1 + 0.01, 0);
  const Y2 = Y1 + 0.02, WH = 2.44, WT = 0.14;
  const walls = [[8.6, WT, 0, 6.23], [8.6, WT, 0, -6.23], [WT, 12.32, 4.23, 0], [WT, 12.32, -4.23, 0]].map(([w, d, x, z]) => {
    const g = ghost(w, WH, d); g.position.set(x, Y2 + WH / 2, z); return g;
  });
  const OTHERS = FLOOR_END + 0.5, OTHERS_END = OTHERS + 1.6;
  anims.push({ obj: deck, start: OTHERS, dur: 0.6, apply(p) { deck.userData.fade(ease.outCubic(p)); } });
  walls.forEach((g, i) => anims.push({ obj: g, start: OTHERS + 0.5 + i * 0.12, dur: 0.7, apply(p) { g.userData.fade(ease.outCubic(p)); } }));
  const YB = Y2 + WH;

  // 3 · roof trusses (Truss Tech), craned onto the walls starting at the gable end
  const rts = [roofTruss({ seed: 1 }), roofTruss({ seed: 8 }), roofTruss({ seed: 13 })];
  const cableGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const cable = new THREE.Line(cableGeo, M.cable); scene.add(cable);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.08), M.steelDark); hook.castShadow = true; scene.add(hook);
  const spreader = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.06), M.steelDark); spreader.castShadow = true; scene.add(spreader);
  const lifts = [], ROOF0 = OTHERS_END + 0.6;
  zs.forEach((z, i) => {
    const t = rts[i % 3], g = new THREE.Group(), r = rng(500 + i);
    g.add(new THREE.Mesh(t.wood, i % 2 ? M.wood2 : M.wood), new THREE.Mesh(t.steel, M.plate));
    shadowAll(g); scene.add(g);
    const sx = (r() - 0.5) * 1.2, sy = 4.2 + r() * 1.2, yaw = (r() - 0.5) * 0.8, start = ROOF0 + i * 0.46, dur = 1.0;
    const L = { g, z, rise: t.rise, start, dur };
    lifts.push(L);
    anims.push({ obj: g, start, dur, apply(p) {
      const e = ease.outCubic(p), swing = Math.sin(p * 8) * (1 - p) * 0.1;
      g.position.set(sx * (1 - e), YB + (1 - e) * sy, z);
      g.rotation.set(0, yaw * (1 - ease.outCubic(p)), swing);
      g.visible = p > 0;
    }, land: [0, YB, z, 8] });
  });
  // the crew's temporary ground braces hold the first truss plumb (grey: installation, not product)
  const braces = [-2.2, 2.2].map((x) => {
    const top = new THREE.Vector3(x, YB + rts[0].rise * (1 - Math.abs(x) / 4.15) - 0.1, zs[0]), foot = new THREE.Vector3(x, 0, zs[0] - 4.2);
    const len = top.distanceTo(foot), g = ghost(0.04, 0.09, len);
    g.position.copy(top).add(foot).multiplyScalar(0.5); g.lookAt(top); return g;
  });
  anims.push({ obj: braces[0], start: ROOF0 + 1.0, dur: 0.5, apply(p) { braces.forEach((b) => b.userData.fade(ease.outCubic(p))); } });
  const END = ROOF0 + zs.length * 0.46 + 1.2;

  // 4 · the finished home (shown at the end, "from one moment to the next")
  const fin = new THREE.Group(); fin.visible = false; scene.add(fin);
  const finMats = [];
  const fm = (opts) => { const m = new THREE.MeshStandardMaterial({ transparent: true, ...opts }); finMats.push(m); return m; };
  const sidingM = fm({ map: M.siding.map, color: 0xe6e0d2, roughness: 0.85 }), roofM = fm({ map: M.shingle.map, color: 0x55514b, roughness: 0.95 });
  const trimM = fm({ color: 0xf6f4ef, roughness: 0.6 }), glassM = fm({ color: 0x2a3440, roughness: 0.2, metalness: 0.3 }), doorM = fm({ color: 0x23384f, roughness: 0.5 });
  const RISE = rts[0].rise, ROH = 0.5, finBox = (w, h, d, mat, x, y, z, unit = 2.6) => {
    const m = new THREE.Mesh(boxUV(new THREE.BoxGeometry(w, h, d), unit), mat); m.position.set(x, y, z); fin.add(m); return m;
  };
  finBox(8.6, WH, WT, sidingM, 0, Y2 + WH / 2, 6.23); finBox(8.6, WH, WT, sidingM, 0, Y2 + WH / 2, -6.23);
  finBox(WT, WH, 12.32, sidingM, 4.23, Y2 + WH / 2, 0); finBox(WT, WH, 12.32, sidingM, -4.23, Y2 + WH / 2, 0);
  for (const z of [6.23, -6.23]) { // gable ends
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-4.3, 0), new THREE.Vector2(4.3, 0), new THREE.Vector2(0, RISE + 0.08)]), { depth: WT, bevelEnabled: false });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.6, uv.getY(i) / 2.6);
    const m = new THREE.Mesh(g, sidingM); m.position.set(0, YB, z - WT / 2); fin.add(m);
  }
  const slope = Math.hypot(4.15 + ROH, (4.15 + ROH) * 0.5), ang = Math.atan(0.5);
  for (const sx of [-1, 1]) { // roof planes on top of the top chords
    const m = new THREE.Mesh(boxUV(new THREE.BoxGeometry(slope, 0.1, 12.2 + 1.0), 2.2), roofM);
    m.position.set(sx * (4.15 + ROH) / 2, YB + (RISE - ROH * 0.5) / 2 + 0.15, 0); m.rotation.z = -sx * ang; fin.add(m);
    finBox(0.05, 0.2, 13.2, trimM, sx * (4.15 + ROH + 0.02), YB - ROH * 0.5 + 0.08, 0);
  }
  const win = (x, y, z, ry) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; fin.add(g);
    const a = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.45, 0.06), trimM), b = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.22, 0.08), glassM), c = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.22, 0.1), trimM);
    g.add(a, b, c);
  };
  for (const z of [-3.8, 0, 3.8]) { win(4.31, Y2 + 1.4, z, Math.PI / 2); win(-4.31, Y2 + 1.4, z, Math.PI / 2); }
  win(-2.1, Y2 + 1.4, 6.31, 0); win(2.3, Y2 + 1.4, -6.31, 0); win(0, YB + 0.8, 6.31, 0);
  finBox(1.2, 2.25, 0.06, trimM, 1.4, Y2 + 1.12, 6.31); finBox(0.95, 2.1, 0.08, doorM, 1.4, Y2 + 1.05, 6.32);
  finBox(2.0, Y2, 1.3, M.concrete, 1.4, Y2 / 2, 6.95, 3); // stoop
  finBox(8.8, 0.18, 0.18, trimM, 0, Y2 + 0.09, 6.32); // band board
  shadowAll(fin);
  const ghosts = [deck, ...walls, ...braces];

  // ---------------------------------------------------------------- particles: dust motes + landing puffs
  const N = 900, pos = new Float32Array(N * 3), alpha = new Float32Array(N), size = new Float32Array(N), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const motes = 120, mr = rng(4242);
  for (let i = 0; i < motes; i++) {
    pos.set([(mr() - 0.5) * 26, mr() * 9, (mr() - 0.5) * 26], i * 3);
    vel.set([(mr() - 0.5) * 0.08, 0.02 + mr() * 0.05, (mr() - 0.5) * 0.08], i * 3);
    alpha[i] = 0.12 + mr() * 0.3; size[i] = 0.04 + mr() * 0.06; life[i] = -1;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pg.setAttribute("alpha", new THREE.BufferAttribute(alpha, 1));
  pg.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const pm = new THREE.ShaderMaterial({
    uniforms: { map: { value: softDot() }, color: { value: new THREE.Color(0xf3ede2) }, scale: { value: 500 } },
    vertexShader: "attribute float alpha; attribute float size; varying float vA; uniform float scale; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform sampler2D map; uniform vec3 color; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(color, a); }",
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
  });
  const points = new THREE.Points(pg, pm); points.frustumCulled = false; scene.add(points);
  let nextP = motes;
  function puff(x, y, z, n, spread = 1) {
    const r = Math.random;
    for (let q = 0; q < n; q++) {
      const i = nextP; nextP = nextP + 1 >= N ? motes : nextP + 1;
      pos.set([x + (r() - 0.5) * 6 * spread * 0.4, y + 0.05, z + (r() - 0.5) * 0.8], i * 3);
      vel.set([(r() - 0.5) * 1.6 * spread, 0.25 + r() * 0.6, (r() - 0.5) * 1.2], i * 3);
      size[i] = 0.18 + r() * 0.3; alpha[i] = 0.32; life[i] = 1;
    }
  }
  function stepParticles(dt) {
    for (let i = 0; i < N; i++) {
      if (i < motes) {
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (pos[i * 3 + 1] > 9) pos[i * 3 + 1] = 0.2;
      } else if (life[i] > 0) {
        life[i] -= dt * 0.7;
        vel[i * 3] *= 0.97; vel[i * 3 + 2] *= 0.97; vel[i * 3 + 1] = vel[i * 3 + 1] * 0.97 - 0.05 * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        size[i] += dt * 0.5; alpha[i] = Math.max(0, life[i]) * 0.3;
      } else alpha[i] = i < motes ? alpha[i] : 0;
    }
    pg.attributes.position.needsUpdate = true; pg.attributes.alpha.needsUpdate = true; pg.attributes.size.needsUpdate = true;
  }

  // ---------------------------------------------------------------- camera
  const target = new THREE.Vector3(-0.6, 2.9, 0);
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollP = 0;
  addEventListener("pointermove", (e) => { pointer.tx = e.clientX / innerWidth - 0.5; pointer.ty = e.clientY / innerHeight - 0.5; }, { passive: true });
  addEventListener("scroll", () => { scrollP = clamp01(scrollY / Math.max(1, hero.offsetHeight)); }, { passive: true });
  function placeCamera(t) {
    const intro = ease.inOutCubic(clamp01(t / 5));
    pointer.x += (pointer.tx - pointer.x) * 0.05; pointer.y += (pointer.ty - pointer.y) * 0.05;
    const yaw = THREE.MathUtils.degToRad(lerp(70, 40, intro) + Math.sin(t * 0.06) * 5 + pointer.x * 7 + scrollP * 16);
    const pitch = THREE.MathUtils.degToRad(lerp(26, 11, intro) - pointer.y * 3 + scrollP * 8);
    const dist = lerp(small ? 44 : 48, small ? 40 : 33, intro) - scrollP * 4;
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target);
    sky.position.copy(camera.position);
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (w > 900) camera.setViewOffset(w, h, -w * 0.22, -h * 0.04, w, h);
    else if (w > 720) camera.setViewOffset(w, h, w * 0.04, h * 0.3, w, h); // tablets: building sits above the headline
    else camera.setViewOffset(w, h, 0, h * 0.02, w, h); // phones: the canvas only covers the top of the hero, text sits below
    camera.updateProjectionMatrix();
    intro?.resize(w, h);
  }
  let intro = null;
  new ResizeObserver(resize).observe(host); resize();

  // ---------------------------------------------------------------- timeline
  intro = createIntro(M); resize();
  const I_END = intro.DUR, CROSS = 1.2; // intro, then the backdrop fades into the street
  const FIN = END + 0.4, FIN_D = 0.6, HOLD = 3.6, OUT = 1.1;
  const LOOP = I_END + FIN + FIN_D + HOLD + OUT;
  const bundleHome = bundle.visible;
  let landed = new Set();

  function setTime(t) {
    for (const a of anims) {
      const p = clamp01((t - a.start) / a.dur);
      a.apply(p);
      if (a.land && p >= 1 && !landed.has(a)) { landed.add(a); if (!reduce) puff(a.land[0], a.land[1], a.land[2], a.land[3]); }
    }
    // crane: follow the truss currently in the air
    const L = lifts.find((l) => t >= l.start - 0.3 && t < l.start + l.dur + 0.2);
    cable.visible = hook.visible = spreader.visible = !!L;
    if (L) {
      const p = clamp01((t - L.start) / L.dur), up = clamp01((t - L.start - L.dur) / 0.2);
      const top = new THREE.Vector3(L.g.position.x * 0.3, 40, L.z);
      const pick = new THREE.Vector3(L.g.position.x, L.g.position.y + L.rise + 1.1 + ease.inOutCubic(up) * 6, L.z);
      if (p <= 0) pick.y = YB + 6 + (1 - clamp01((t - L.start + 0.3) / 0.3)) * 6;
      cableGeo.attributes.position.setXYZ(0, top.x, top.y, top.z); cableGeo.attributes.position.setXYZ(1, pick.x, pick.y, pick.z);
      cableGeo.attributes.position.needsUpdate = true;
      hook.position.copy(pick); spreader.position.set(pick.x, pick.y - 0.6, pick.z); spreader.rotation.copy(L.g.rotation);
    }
    // finished home: fades in over the frame, the grey work-by-others goes away, the delivered bundle is used up
    const f = ease.inOutCubic(clamp01((t - FIN) / FIN_D));
    fin.visible = f > 0;
    finMats.forEach((m) => { m.opacity = f; m.depthWrite = f > 0.6; });
    if (f > 0) ghosts.forEach((g) => g.userData.fade(1 - f));
    bundle.visible = bundleHome && f < 0.5;
    if (label) {
      const fl = anims.slice(0, zs.length).filter((a) => t >= a.start + a.dur).length;
      const rf = lifts.filter((l) => t >= l.start + l.dur).length;
      label.textContent = t < OTHERS ? `Floor trusses · ${String(fl).padStart(2, "0")} / ${zs.length}`
        : t < ROOF0 ? "Subfloor and walls · by the framing crew"
        : rf < zs.length ? `Roof trusses · ${String(rf).padStart(2, "0")} / ${zs.length}`
        : t < FIN ? `Floor and roof trusses · ${zs.length * 2} in place` : "Finished home · built on Truss Tech trusses";
    }
  }

  // one frame of the whole loop at global time T
  let lastMain = -1;
  function drawAt(T) {
    const main = T - I_END;
    if (main < lastMain - 1) landed = new Set(); // loop restarted: landing puffs can fire again
    lastMain = main;
    renderer.autoClear = false; renderer.clear();
    if (main < 0) { // intro only
      intro.setTime(T); intro.setFade(1); if (label) label.textContent = intro.label;
      renderer.render(intro.scene, intro.camera); return;
    }
    setTime(main); placeCamera(main);
    renderer.render(scene, camera);
    const out = clamp01((main - (FIN + FIN_D + HOLD)) / OUT);
    if (main < CROSS) { // backdrop and the floor truss fade out over the street
      const k = ease.inOutCubic(clamp01(main / CROSS));
      intro.setTime(I_END); intro.setFade(1 - k, 1 - clamp01(k * 1.6));
      renderer.clearDepth(); renderer.render(intro.scene, intro.camera);
      if (label && k < 0.5) label.textContent = intro.label;
    } else if (out > 0) { // backdrop closes in before the loop starts again
      intro.setTime(0); intro.setFade(ease.inOutCubic(out), 0);
      renderer.clearDepth(); renderer.render(intro.scene, intro.camera);
    }
  }

  // ---------------------------------------------------------------- loop (runs only while the hero is visible)
  const STILL = I_END + END + 0.5; // reduced motion: the finished frame of trusses, no loop
  let T = reduce ? STILL : 0, last = performance.now(), running = false, visible = true;
  const frame = (now) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    T = (T + dt) % LOOP;
    if (T >= I_END) stepParticles(dt);
    drawAt(T);
    requestAnimationFrame(frame);
  };
  let reduceHold = false;
  const play = () => { if (running || reduce || reduceHold) return; running = true; last = performance.now(); requestAnimationFrame(frame); };
  const pause = () => { running = false; };
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible && !document.hidden ? play() : pause(); }, { threshold: 0 }).observe(hero);
  document.addEventListener("visibilitychange", () => (document.hidden || !visible ? pause() : play()));

  hero.classList.add("has-3d");
  // Debug/preview hook: draw any moment of the loop (used for screenshots and QA). T is global loop time.
  hero.__scene = { end: LOOP, intro: I_END, houseEnd: I_END + END, finished: I_END + FIN + FIN_D, pause: () => { running = false; reduceHold = true; },
    draw(tt) { pointer.x = pointer.tx; lastMain = -1; landed = new Set(); drawAt(tt); } };
  if (reduce) {
    drawAt(T);
    new ResizeObserver(() => drawAt(T)).observe(host);
  } else play();
  requestAnimationFrame(() => hero.classList.add("is-3d-ready"));
}
