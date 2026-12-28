// Truss Tech · process scene, scrubbed by scroll through the four steps in one continuous take on one table:
//   1 the plan unrolls · 2 its truss lifts off the sheet as gold linework, takes load, and becomes wood and steel ·
//   3 it is laid back down and pressed, and the stack grows next to the written quote · 4 the banded bundle is lifted
//   onto a flatbed and leaves. The sheets carry no figures on purpose. Everything here is a 3:10 model.
import { THREE, HIGH, lerp, clamp01, span, ease, look, materials, keyLight, PROFILES, trussGeometry, trussSet, track, orbit, breathe } from "./kit.js?v=1798475884";
import { Stage } from "./stage.js?v=1798475884";
import { Clay, mat4, jigTable, rollerPress, flatbed, lightLines, outline, rope } from "./model.js?v=1798475884";

const K = 0.3, N = 9, V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- paper
function paper(w, h, draw) {
  const c = document.createElement("canvas"); c.width = HIGH ? 1536 : 1024; c.height = Math.round((c.width * h) / w); const x = c.getContext("2d"), s = c.width / w; // drawn in meters, y up from the center
  x.fillStyle = "#f7f5ef"; x.fillRect(0, 0, c.width, c.height); x.translate(c.width / 2, c.height / 2); x.scale(s, -s); x.lineCap = "round"; draw(x, 1 / s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const INK = "#23262b", SOFT = "#8b8a83";
const seg = (x, w, col, ...L) => { x.lineWidth = w; x.strokeStyle = col; x.beginPath(); for (const [a, b, c, d] of L) { x.moveTo(a, b); x.lineTo(c, d); } x.stroke(); };
function planSheet(spec, w, h, oy) { // truss elevation, floor plan with the truss layout, title block: linework only
  return paper(w, h, (x, px) => {
    x.strokeStyle = INK; x.lineWidth = px * 3; x.strokeRect(-w / 2 + 0.06, -h / 2 + 0.06, w - 0.12, h - 0.12);
    seg(x, px * 4, INK, ...outline(spec).map((q) => [q[0] * K, q[1] * K + oy, q[2] * K, q[3] * K + oy]));
    const y = oy - 0.13, a = 4.15 * K; seg(x, px * 2.6, SOFT, [-a, y, a, y], [-a, y - 0.03, -a, y + 0.03], [a, y - 0.03, a, y + 0.03], [0, y - 0.03, 0, y + 0.03]); // dimension line without a figure
    const X0 = -w / 2 + 0.24, X1 = 0.42, Y0 = -h / 2 + 0.2, Y1 = oy - 0.3, L = []; for (let i = 1; i < 26; i++) L.push([lerp(X0, X1, i / 26), Y0, lerp(X0, X1, i / 26), Y1]); seg(x, px * 2, SOFT, ...L); seg(x, px * 7, INK, [X0, Y0, X1, Y0], [X1, Y0, X1, Y1], [X1, Y1, X0, Y1], [X0, Y1, X0, Y0]); seg(x, px * 1.4, INK, [X0, (Y0 + Y1) / 2, X1, (Y0 + Y1) / 2]);
    const bx = w / 2 - 0.86, by = -h / 2 + 0.06; seg(x, px * 2, INK, [bx, by, bx, Y1], [bx, Y1, w / 2 - 0.06, Y1], [bx, by + 0.16, w / 2 - 0.06, by + 0.16]); x.fillStyle = SOFT; [0.62, 0.5, 0.56, 0.34].forEach((q, i) => x.fillRect(bx + 0.07, Y1 - 0.08 - i * 0.055, q, 0.016)); x.fillStyle = INK; x.fillRect(bx + 0.07, by + 0.06, 0.34, 0.04);
  });
}
function quoteSheet(w, h) { // a written quote: lines of text and columns as bars, no prices
  return paper(w, h, (x, px) => {
    x.fillStyle = INK; x.fillRect(-w / 2 + 0.07, h / 2 - 0.13, 0.26, 0.045); x.fillStyle = "#c9962a"; x.fillRect(-w / 2 + 0.07, h / 2 - 0.185, 0.12, 0.012); x.fillStyle = SOFT; x.fillRect(w / 2 - 0.27, h / 2 - 0.115, 0.2, 0.014); x.fillRect(w / 2 - 0.21, h / 2 - 0.145, 0.14, 0.014);
    for (let i = 0; i < 7; i++) { const y = h / 2 - 0.29 - i * 0.063; x.fillStyle = SOFT; x.fillRect(-w / 2 + 0.07, y, 0.24 + ((i * 37) % 11) * 0.012, 0.014); x.fillRect(w / 2 - 0.17, y, 0.1, 0.014); seg(x, px, "#c4c0b4", [-w / 2 + 0.07, y - 0.025, w / 2 - 0.07, y - 0.025]); }
    x.fillStyle = INK; x.fillRect(w / 2 - 0.25, -h / 2 + 0.17, 0.18, 0.024); seg(x, px * 1.6, INK, [-w / 2 + 0.07, -h / 2 + 0.12, -0.02, -h / 2 + 0.12]);
  });
}

export async function start(section) {
  const host = section.querySelector("[data-proc-3d]"), steps = [...section.querySelectorAll("[data-step]")], reduce = matchMedia("(prefers-reduced-motion: reduce)").matches; if (!host || steps.length < 4) return;
  const U = look("dusk"), stage = new Stage(host, { alpha: true, minDpr: 1.5, looks: [U], fx: { ao: 1, aoSize: 0.12 } }); stage.renderer.localClippingEnabled = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.1, 80), M = materials(U, { clay: [0.86, 0.95, 1.07] }), S = materials(U); // S: the study truss, uncovered by a moving plane
  const scan = new THREE.Plane(V(-1, 0, 0), 0); S.wood.clippingPlanes = S.plate.clippingPlanes = [scan];
  const sun = keyLight(0xffeeda, 4.6, [-0.62, 0.9, 0.5], 3.6, { depth: 24, soft: 1.5 }); sun.shadow.normalBias = 0.008; scene.add(sun, sun.target); const kick = new THREE.DirectionalLight(0xffb868, 0.8); kick.position.set(5, 2.5, -5); scene.add(kick);
  const GY = -0.93 * K, ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.5 })); ground.rotation.x = -Math.PI / 2; ground.position.y = GY; ground.receiveShadow = true; scene.add(ground);

  const spec = PROFILES.fink(), geo = trussGeometry(spec, 1), T = spec.T * K, BZ = 0.25; // the truss bears at z = BZ on the table
  const table = new THREE.Group(); table.scale.setScalar(K); const tb = jigTable(M, { L: 13.4, z0: 4.3, z1: -3.4, tone: 0.06 }); table.add(tb); const press = rollerPress(M, { z0: 4.3, z1: -3.4, y: 0.04 }); table.add(press); scene.add(table); await breathe();

  // 1 · the plan, a sheet that unrolls
  const SW = 3.15, SH = 2.02, OY = 0.05, SZ = BZ - OY, sg = new THREE.PlaneGeometry(SW, SH, 60, 1), paperMat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.92, side: THREE.DoubleSide, color: 0xffffff });
  const sheet = new THREE.Mesh(sg, paperMat(planSheet(spec, SW, SH, -OY + OY * 2))); sheet.castShadow = sheet.receiveShadow = true; scene.add(sheet); const flatX = sg.attributes.position.array.slice();
  const unroll = (k) => { const p = sg.attributes.position, R = 0.075; for (let i = 0; i < p.count; i++) { const x = flatX[i * 3] + SW / 2, e = k * SW; if (x <= e) p.setXYZ(i, x - SW / 2, flatX[i * 3 + 1], 0); else { const a = (x - e) / R, r = R + a * 0.0012; p.setXYZ(i, e - SW / 2 + Math.sin(a) * r, flatX[i * 3 + 1], R - Math.cos(a) * r); } } p.needsUpdate = true; sg.computeVertexNormals(); };
  const QW = 0.72, QH = 0.94, quote = new THREE.Mesh(new THREE.PlaneGeometry(QW, QH), paperMat(quoteSheet(QW, QH))); quote.rotation.order = "YXZ"; quote.rotation.x = -Math.PI / 2; quote.receiveShadow = quote.castShadow = true; scene.add(quote); await breathe();

  // 2 · linework, loads, study truss
  const study = new THREE.Group(); study.scale.setScalar(K); scene.add(study);
  const lines = lightLines(outline(spec), M.gold.clone(), 0.045); lines.position.z = spec.T / 2 + 0.02; study.add(lines);
  const one = trussSet(geo, S, 1), solid = trussSet(geo, M, N, { offset: 0 }); one.set(0, mat4()); study.add(one.root);
  const AX = [-3, -1.55, 0, 1.55, 3], arrows = lightLines(AX.flatMap((x) => { const y = spec.yTop(Math.abs(x)) + 0.14; return [[x, y + 0.95, x, y], [x - 0.13, y + 0.2, x, y], [x + 0.13, y + 0.2, x, y]]; }).concat([-4.05, 4.05].flatMap((x) => [[x, -1.1, x, -0.16], [x - 0.13, -0.36, x, -0.16], [x + 0.13, -0.36, x, -0.16]])), M.gold.clone(), 0.04); study.add(arrows);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 2.9), M.gold.clone()); beam.position.set(0, 1.05, spec.T / 2 + 0.03); study.add(beam);

  // 3 · the stack   4 · bands, slings, truck
  const stack = new THREE.Group(); scene.add(stack); solid.root.scale.setScalar(K); stack.add(solid.root);
  const bc = new Clay(), SHt = N * T * 1.04; for (const x of [-0.62, 0.62]) for (const z of [0.012, -0.7 + Math.abs(x) * 0.5 * 1.0 + 0.0]) { bc.box(x, SHt / 2, z, 0.018, SHt + 0.006, 0.003, 0.08, { c: 0 }); } for (const x of [-0.62, 0.62]) bc.box(x, SHt + 0.002, -0.172, 0.018, 0.003, 0.385, 0.08, { c: 0 });
  const bands = bc.mesh(M.steel); stack.add(bands); const ropes = Array.from({ length: 5 }, () => { const r = rope(M.steel, 0.0045); scene.add(r); return r; }), sb = new Clay(); sb.box(0, 0, 0, 1.3, 0.035, 0.03, 0.24, { c: 0.006 }); const bar = sb.mesh(M.steel); scene.add(bar);
  const truck = flatbed(M, { deck: 11 }); truck.scale.setScalar(K); scene.add(truck); const DECK = GY + 1.35 * K, TZ = 2.3; await breathe();

  const cam = track([
    { t: 0, yaw: -10, pitch: 46, dist: 6.1, x: 0, y: 0, z: 0.1 }, { t: 0.7, yaw: -4, pitch: 58, dist: 5.6, x: 0, y: 0, z: 0.05 }, { t: 1.12, yaw: 6, pitch: 40, dist: 5.8, x: 0, y: 0.1, z: 0.1 },
    { t: 1.55, yaw: 16, pitch: 9, dist: 5.7, x: 0, y: 0.42, z: 0.35 }, { t: 1.95, yaw: 24, pitch: 11, dist: 5.5, x: 0, y: 0.4, z: 0.35 }, { t: 2.35, yaw: 30, pitch: 30, dist: 5.9, x: 0.15, y: 0.05, z: 0.2 },
    { t: 2.9, yaw: 24, pitch: 34, dist: 6, x: 0.3, y: 0, z: 0.3 }, { t: 3.4, yaw: 22, pitch: 20, dist: 7.7, x: 0.35, y: 0.1, z: 1.3 }, { t: 3.7, yaw: 26, pitch: 14, dist: 7.2, x: 0.5, y: 0.08, z: 1.9 }, { t: 4, yaw: 33, pitch: 11, dist: 8, x: 1.1, y: 0.05, z: 2 },
  ]);
  const m = new THREE.Matrix4(), a = V(0, 0, 0), b = V(0, 0, 0), RISE = 0.2;

  function setProgress(P) {
    // 1 · unroll
    const u = ease.inOutSine(span(P, 0.02, 0.62)), away = ease.inOutCubic(span(P, 2.0, 2.3)); unroll(Math.max(0.03, u)); sheet.rotation.x = -Math.PI / 2; sheet.position.set(-away * 5.2, 0.004 + Math.sin(away * Math.PI) * 0.14, SZ - 0.05); sheet.visible = away < 1;
    // 2 · off the sheet, under load, into wood
    const dr = span(P, 0.9, 1.25), up = ease.inOutCubic(span(P, 1.18, 1.52)), down = ease.inOutCubic(span(P, 1.98, 2.28)), wood = ease.inOutSine(span(P, 1.62, 1.92)), stand = up * (1 - down);
    study.position.set(0, lerp(0.006 + T / 2, RISE, stand), BZ); study.rotation.x = -Math.PI / 2 * (1 - stand); study.visible = P > 0.88 && P < 2.3;
    lines.userData.draw(dr, 0.9); lines.material.opacity = 1 - 0.8 * wood - 0.2 * span(P, 1.9, 1.97); lines.visible = P < 1.97; arrows.userData.draw(span(P, 1.42, 1.62), 0.7); arrows.material.opacity = 0.85 * (1 - span(P, 1.72, 1.86)); arrows.visible = P > 1.41 && P < 1.87;
    const sx = lerp(-4.9, 4.9, wood); scan.constant = sx * K; one.root.visible = wood > 0; beam.visible = wood > 0 && wood < 1; beam.position.x = sx;
    // 3 · press, stack, quote
    const x = lerp(-6.1, 6.1, ease.inOutSine(span(P, 2.24, 2.66))); press.userData.at(x); press.visible = P > 2.12 && P < 2.78; press.position.y = (1 - ease.outCubic(span(P, 2.12, 2.22))) * 2.4 + ease.inCubic(span(P, 2.68, 2.78)) * 2.4;
    const q = ease.outCubic(span(P, 2.3, 2.62)); quote.visible = q > 0; quote.position.set(lerp(3.7, 1.22, q), 0.005 + Math.sin(q * Math.PI) * 0.05, 0.86); quote.rotation.y = lerp(-0.5, 0.07, q);
    // 4 · lift to the truck and leave
    const lift = span(P, 3.12, 3.5), h = Math.sin(Math.PI * clamp01(ease.inOutSine(lift))) * 0.62, go = ease.inOutCubic(lift), arrive = ease.outCubic(span(P, 2.92, 3.2)), leave = ease.inCubic(span(P, 3.62, 4)), tx = lerp(-9, 0, arrive) + leave * 7.5;
    truck.visible = P > 2.92; truck.position.set(tx - 0.35, GY, TZ); truck.userData.roll((tx - 0.35) / K);
    stack.visible = P >= 2.28; stack.position.set(lift >= 1 ? tx : 0, lerp(0.003, DECK + 0.004, go) + h, lerp(BZ, TZ + 0.33, go)); bands.visible = P > 3.0;
    for (let i = 0; i < N; i++) { const k = i === 0 ? 1 : ease.outCubic(span(P, 2.62 + i * 0.034, 2.72 + i * 0.034)), y = (T / 2 + i * T * 1.04 + (1 - k) * 0.7) / K; if (k <= 0) solid.hide(i); else { m.makeRotationX(-Math.PI / 2); m.elements[13] = y; solid.set(i, m); } }
    const hang = P > 3.04 && P < 3.6, s = hang ? ease.inOutSine(span(P, 3.04, 3.12)) * (1 - ease.inCubic(span(P, 3.5, 3.6))) : 0; bar.visible = hang; ropes.forEach((r) => { r.visible = hang; });
    if (hang) { const cx = stack.position.x, cy = stack.position.y + SHt, cz = stack.position.z - 0.17, by = cy + 0.42 + (1 - s) * 2.4; bar.position.set(cx, by, cz); a.set(cx, by + 0.42, cz); [-0.62, 0.62].forEach((o, i) => { b.set(cx + o, by, cz); ropes[i].userData.span(b, a); b.set(cx + o, by, cz); ropes[i + 2].userData.span(b, V(cx + o, Math.max(cy, by - 0.42), cz)); }); ropes[4].userData.span(a, V(cx, by + 6, cz)); }
    const c = cam(P), w = Math.max(1, 1.42 / camera.aspect); orbit(camera, { ...c, dist: c.dist * w, fov: 28 });
  }
  const progress = () => { const vh = innerHeight; return steps.reduce((sum, li) => { const r = li.getBoundingClientRect(); return sum + clamp01((vh * 0.62 - r.top) / r.height); }, 0); };
  const render = (P) => { setProgress(Math.min(3.999, Math.max(0, P))); stage.render(scene, camera); };

  section.classList.add("has-3d"); // show the host before measuring it
  const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; stage.resize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  resize(); setProgress(1.7); await stage.compile(scene, camera);
  let shown = reduce ? 0.8 : progress(), last = 0, running = false, visible = false, held = false;
  // Reduced motion: one still per step (its key moment) instead of a scrubbed scene.
  const STILL = [0.8, 1.8, 2.96, 3.6], pose = () => render(STILL[Math.min(3, Math.floor(progress()))]);
  function loop(now) {
    if (!running) return; const ms = Math.min(60, now - last); last = now; const t = progress(), d = t - shown;
    if (Math.abs(d) > 0.0004) { stage.pace(ms); shown += d * (1 - Math.pow(0.88, ms / 16.7)); render(shown); } // nothing to draw while the page is still
    requestAnimationFrame(loop);
  }
  const go = () => { if (running || reduce || held || !visible || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(loop); };
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) go(); else running = false; }, { rootMargin: "80px 0px" }).observe(section);
  document.addEventListener("visibilitychange", () => { if (document.hidden) running = false; else go(); });
  new ResizeObserver(() => { resize(); if (reduce) pose(); else if (!held) render(shown); }).observe(host);
  if (reduce) { let k = -1; addEventListener("scroll", () => { const n = Math.min(3, Math.floor(progress())); if (n !== k) { k = n; pose(); } }, { passive: true }); pose(); } else render(shown);
  section.__scene = { stage, scene, camera, STILL, pause() { held = true; running = false; }, draw(P) { held = true; running = false; render(P); } };
}
