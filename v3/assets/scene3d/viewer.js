// Truss Tech · product page viewer: one roof or floor truss on a studio light. It opens close to a joint and pulls back;
// drag to turn it (it keeps its momentum), tap a joint to look at the plate up close, tap again to go back.
import { THREE, HIGH, lerp, clamp01, ease, look, materials, keyLight, PROFILES, trussGeometry, trussSet, orbit, breathe } from "./kit.js?v=1798476356";
import { Stage } from "./stage.js?v=1798476356";
import { Clay, mat4 } from "./model.js?v=1798476356";

export async function start(el) {
  const floor = el.dataset.trussViewer === "floor", reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const U = look("day"), stage = new Stage(el, { alpha: true, minDpr: 1.5, looks: [U], className: "truss-viewer__canvas", prepend: true, fx: { ao: 0.9, aoSize: 0.35 } });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.05, 80), M = materials(U, { clay: [1.3, 1.34, 1.4] });
  const spec = floor ? PROFILES.floor({ L: 6.6, D: 0.46 }) : PROFILES.fink({ H: 3.6 }), W = floor ? 6.6 : 8.2, H = floor ? 0.46 : spec.crown || 2.1;
  const set = trussSet(trussGeometry(spec, floor ? 22 : 21), M, 1), pivot = new THREE.Group(), body = new THREE.Group();
  set.set(0, mat4()); body.add(set.root); pivot.add(body); scene.add(pivot);
  await breathe();
  const mid = H * 0.5, half = new THREE.Box3().setFromObject(set.root).getSize(new THREE.Vector3()).x / 2; body.position.y = -mid; // half: tip to tip, overhangs included
  if (floor) { // work by others that uses the open web: a round duct through the chase
    const c = new Clay(), g = new THREE.CylinderGeometry(0.135, 0.135, 2.5, 40, 1, true); c.add(g, mat4(0, H / 2, 0, 0, Math.PI / 2), 0.5); c.add(new THREE.CylinderGeometry(0.128, 0.128, 2.5, 40, 1, true), mat4(0, H / 2, 0, 0, Math.PI / 2), 0.2);
    for (const z of [-1.25, -0.62, 0.62, 1.25]) c.add(new THREE.CylinderGeometry(0.142, 0.142, 0.03, 40), mat4(0, H / 2, z * 0.995, 0, Math.PI / 2), z * z > 1 ? 0.16 : 0.44);
    body.add(c.mesh(M.clay));
  }
  const drop = floor ? 0.34 : 0.3, ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: 0x2a2118, opacity: 0.26 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -mid - drop; ground.receiveShadow = true; scene.add(ground);
  const sun = keyLight(0xffefd8, 3.9, [-0.62, 0.86, 0.5], W * 0.62, { depth: 30, soft: 1.6 }); scene.add(sun, sun.target);
  const kick = new THREE.DirectionalLight(0xffc98a, 0.9); kick.position.set(5, 2, -6); scene.add(kick);

  // framing
  let full = 10, yaw = -0.5, pitch = 9, vYaw = 0, zoom = 0, tZoom = 0, idle = 0, spin = 0, born = null, t0 = 0;
  const joint = new THREE.Vector3(), tJoint = new THREE.Vector3(), aim = new THREE.Vector3(), v = new THREE.Vector3(), pl = spec.plates.filter((p) => Math.abs(p.x) < W / 2);
  const near = (x, y) => pl.reduce((a, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(a.x - x, a.y - y) ? p : a), pl[0]);
  const J0 = floor ? near(0.6, H) : near(1.2, 0); tJoint.set(J0.x, J0.y, 0); joint.copy(tJoint);
  function resize() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; stage.resize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    const tv = Math.tan(THREE.MathUtils.degToRad(16)); const th = tv * camera.aspect * 0.91; full = Math.max(half * Math.hypot(1, 1 / th), ((H + drop * 2) * 0.72) / tv + 0.6); draw(); // fits at any angle, inside the soft edges
  }
  function draw() {
    const age = born === null ? 0 : (performance.now() - born) / 1000, k = reduce ? 1 : ease.inOutCubic(clamp01((age - 0.35) / 2.3)), z = Math.max(zoom, 1 - k);
    pivot.rotation.y = yaw + (1 - k) * 0.55; pivot.updateMatrixWorld();
    aim.set(0, 0, 0).lerp(v.copy(joint).setY(joint.y - mid).applyMatrix4(pivot.matrixWorld), z);
    const dist = Math.exp(lerp(Math.log(full), Math.log(floor ? 1.15 : 1.3), z));
    orbit(camera, { yaw: 0, pitch: lerp(pitch, 14, z * 0.6), dist, x: aim.x, y: aim.y - dist * 0.03, z: aim.z, fov: 32 });
    stage.fx.aoSize = Math.min(0.35, dist * 0.04); stage.render(scene, camera);
  }

  // drag with momentum, tap to look closer
  let drag = false, lx = 0, ly = 0, moved = 0;
  el.style.touchAction = "pan-y"; if (!el.hasAttribute("tabindex")) el.tabIndex = 0;
  el.addEventListener("pointerdown", (e) => { drag = true; moved = 0; lx = e.clientX; ly = e.clientY; vYaw = 0; el.setPointerCapture(e.pointerId); el.classList.add("is-dragging"); kickOff(); });
  el.addEventListener("pointermove", (e) => {
    if (!drag) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    const s = (Math.PI * 0.95) / el.clientWidth; vYaw = lerp(vYaw, dx * s, 0.6); yaw += dx * s; if (e.pointerType === "mouse") pitch = Math.max(-4, Math.min(32, pitch + dy * 0.12)); if (reduce) draw();
  });
  const release = (e) => {
    if (!drag) return; drag = false; idle = performance.now(); el.classList.remove("is-dragging"); if (e.type !== "pointerup" || moved > 7) return;
    if (tZoom) tZoom = 0; else { // nearest plate to the tap, in screen space
      const b = el.getBoundingClientRect(), mx = ((e.clientX - b.left) / b.width) * 2 - 1, my = 1 - ((e.clientY - b.top) / b.height) * 2; let best = Infinity;
      for (const p of pl) { v.set(p.x, p.y - mid, 0).applyMatrix4(pivot.matrixWorld).project(camera); const d = Math.hypot((v.x - mx) * camera.aspect, v.y - my); if (d < best) { best = d; tJoint.set(p.x, p.y, 0); } }
      tZoom = 1; if (zoom < 0.02) joint.copy(tJoint);
    }
    if (reduce) { zoom = tZoom; joint.copy(tJoint); draw(); }
  };
  el.addEventListener("pointerup", release); el.addEventListener("pointercancel", release);
  el.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); idle = performance.now(); if (reduce) { yaw += d * 0.2; draw(); } else vYaw += d * 0.035; }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tZoom = tZoom ? 0 : 1; if (reduce) { zoom = tZoom; draw(); } } else return; kickOff();
  });

  let running = false, visible = false, last = 0;
  function loop(now) {
    if (!running) return; if (!visible || document.hidden) { running = false; return; }
    const ms = Math.min(50, now - last); last = now; stage.pace(ms); const f = ms / 16.7;
    if (!drag) { yaw += vYaw * f; vYaw *= Math.pow(0.945, f); const rest = now - idle > 1800 && !tZoom; spin += ((rest ? 1 : 0) - spin) * 0.03 * f; yaw += 0.0026 * spin * f; }
    zoom += (tZoom - zoom) * (1 - Math.pow(0.92, f)); joint.lerp(tJoint, 1 - Math.pow(0.9, f)); draw();
    // phones: let the slow turn run a few seconds, then rest until touched
    if (!HIGH && !drag && now - Math.max(idle, t0) > 14000 && Math.abs(vYaw) < 1e-4) { running = false; return; }
    requestAnimationFrame(loop);
  }
  function kickOff() { if (running || reduce || !visible) return; running = true; last = performance.now(); requestAnimationFrame(loop); }
  resize(); await stage.compile(scene, camera);
  el.classList.add("has-3d"); resize();
  new ResizeObserver(resize).observe(el);
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (!visible) return; if (born === null) { born = t0 = performance.now(); idle = born + 1400; } kickOff(); }, { threshold: 0.2 }).observe(el);
  document.addEventListener("visibilitychange", kickOff);
  // Preview hook. draw(yaw, zoom)
  el.__scene = { stage, scene, camera, pause() { running = false; visible = false; }, draw(y = yaw, z = 0) { running = false; born = -1e9; yaw = y; zoom = z; joint.copy(tJoint); draw(); } };
}
