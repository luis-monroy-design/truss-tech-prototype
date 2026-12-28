// Loads the WebGL scenes on any page: hero, market models, process and the product truss viewer.
// Without WebGL 2, or if loading fails, the still images and line drawings stay (the hero falls back to truss-scene.js).
const hero = document.querySelector(".hero");
// No 3D: show the finished-frame poster if the page has one, otherwise the line-drawing scene.
const fallback = () => {
  if (!hero) return;
  if (hero.querySelector(".hero-poster--final")) {
    hero.classList.add("no-3d");
    const label = document.querySelector("[data-scene-label]"); if (label) label.textContent = "Floor and roof trusses · 42 in place"; // what the poster shows
    return;
  }
  if (!hero.querySelector("[data-truss-scene]") || document.querySelector("script[data-truss-fallback]")) return;
  const s = document.createElement("script");
  s.src = "assets/truss-scene.js"; s.defer = true; s.dataset.trussFallback = "";
  document.body.append(s);
};
// The real context is created by the scene itself: a test context would cost as much as the scene's own.
const gl2 = typeof WebGL2RenderingContext !== "undefined";
// Respect data saver and very low-memory devices: keep the static images instead of WebGL.
const light = !!(navigator.connection && navigator.connection.saveData) || (navigator.deviceMemory && navigator.deviceMemory < 2);

// Load a scene module only when its element is about to be seen.
function whenNear(el, load, margin = "500px 0px") {
  const io = new IntersectionObserver(([en]) => { if (!en.isIntersecting) return; io.disconnect(); load(); }, { rootMargin: margin });
  io.observe(el);
}
// The hero and the product viewer sit at the top of their pages: they wait until the page itself is loaded and the
// browser is idle; the poster or the line drawing is already on screen.
const whenIdle = (fn) => {
  const go = () => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
};

if (!gl2 || light) fallback();
else {
  if (hero && hero.querySelector("[data-hero-3d]")) {
    whenIdle(() => import("./scene3d/hero.js?v=1798475884").then((m) => m.start(hero)).catch((e) => { console.warn("3D hero unavailable:", e); fallback(); }));
  }
  document.querySelectorAll("[data-markets]").forEach((el) => {
    if (el.querySelector("[data-market]")) whenNear(el, () => import("./scene3d/markets.js?v=1798475884").then((m) => m.start(el)).catch((e) => { el.classList.remove("has-3d"); console.warn("3D markets unavailable:", e); }));
  });
  const proc = document.querySelector("[data-process]");
  if (proc && proc.querySelector("[data-proc-3d]")) {
    whenNear(proc, () => import("./scene3d/process.js?v=1798475884").then((m) => m.start(proc)).catch((e) => { proc.classList.remove("has-3d"); console.warn("3D process unavailable:", e); }), "600px 0px");
  }
  document.querySelectorAll("[data-truss-viewer]").forEach((el) => {
    whenNear(el, () => whenIdle(() => import("./scene3d/viewer.js?v=1798475884").then((m) => m.start(el)).catch((e) => { el.classList.remove("has-3d"); console.warn("3D viewer unavailable:", e); })));
  });
}
