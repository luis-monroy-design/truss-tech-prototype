// Truss Tech · renderer shared by the scenes, with quality tiers.
//   high: scene in linear HDR with 4x MSAA -> ambient occlusion (half size) -> soft bloom -> one final pass with depth of
//         field (close-ups only), filmic tone curve, light vignette and dithering.
//   mid:  drawn straight to the canvas with the browser's antialiasing and the same tone curve.
// If frames take too long the stage lowers its own resolution first and its effects second.
import { THREE, HIGH, clamp01 } from "./kit.js?v=1798476356";

const VS = "varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
const IGN = "float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }";

const AO_FS = `
  uniform sampler2D tDepth; uniform mat4 uPI; uniform vec2 uPx; uniform vec4 uK; varying vec2 vUv; ${IGN}
  vec3 vp(vec2 uv){ vec4 c = uPI * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2. - 1., 1.); return c.xyz / c.w; }
  void main(){
    if (texture2D(tDepth, vUv).x >= .99999) { gl_FragColor = vec4(1.); return; }
    vec3 p = vp(vUv), l = p - vp(vUv - vec2(uPx.x, 0.)), r = vp(vUv + vec2(uPx.x, 0.)) - p, d = p - vp(vUv - vec2(0., uPx.y)), u = vp(vUv + vec2(0., uPx.y)) - p;
    vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
    float R = uK.x, rad = min(.16, R * uK.y / -p.z), a0 = 6.2831853 * ign(gl_FragCoord.xy), occ = 0.;
    for (int i = 0; i < 12; i ++) {
      float a = a0 + float(i) * 2.39996, q = sqrt((float(i) + .5) / 12.);
      vec3 s = vp(vUv + vec2(cos(a) * uK.z, sin(a)) * q * rad) - p; float vv = dot(s, s), f = max(0., 1. - vv / (R * R));
      occ += f * f * max(0., dot(s, n) - .0025 * -p.z) / (sqrt(vv) + .02 * R);
    }
    gl_FragColor = vec4(vec3(clamp(1. - occ / 12. * uK.w, 0., 1.)), 1.);
  }`;
const BLUR_FS = `
  uniform sampler2D tAO, tDepth; uniform vec2 uPx, uNF; varying vec2 vUv;
  float lz(vec2 uv){ float z = texture2D(tDepth, uv).x * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
  void main(){ float z0 = lz(vUv), s = 0., w = 0.;
    for (int y = -2; y < 2; y ++) for (int x = -2; x < 2; x ++) { vec2 uv = vUv + (vec2(x, y) + .5) * uPx; float k = max(.0001, 1. - abs(lz(uv) - z0) / (z0 * .02)); s += texture2D(tAO, uv).x * k; w += k; }
    gl_FragColor = vec4(vec3(s / w), 1.); }`;
const DOWN_FS = `uniform sampler2D tMap; uniform vec2 uPx; uniform float uCut; varying vec2 vUv;
  vec3 g(vec2 o){ vec3 c = min(texture2D(tMap, vUv + o * uPx).rgb, vec3(12.)); if (uCut > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uCut, uCut * 2.4, l); } return c; }
  void main(){ gl_FragColor = vec4((g(vec2(0.)) * 4. + g(vec2(-1.)) + g(vec2(1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.))) / 8., 1.); }`;
const UP_FS = `uniform sampler2D tMap, tAdd; uniform vec2 uPx; varying vec2 vUv;
  vec3 g(vec2 o){ return texture2D(tMap, vUv + o * uPx).rgb; }
  void main(){ vec3 c = (g(vec2(-1., 0.)) + g(vec2(1., 0.)) + g(vec2(0., -1.)) + g(vec2(0., 1.)) + 2. * (g(vec2(-.5)) + g(vec2(.5)) + g(vec2(.5, -.5)) + g(vec2(-.5, .5)))) / 12.;
    gl_FragColor = vec4(c * .65 + texture2D(tAdd, vUv).rgb, 1.); }`;
const FINAL_FS = `
  uniform sampler2D tMap, tAO, tBloom, tDepth; uniform vec2 uPx, uNF; uniform vec4 uF; uniform vec3 uDof; varying vec2 vUv; ${IGN}
  float lz(vec2 uv){ float z = texture2D(tDepth, uv).x * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
  float ao(vec2 uv){ // depth-aware upsample from half size
    float z0 = lz(uv), s = 0., w = 0.; for (int i = 0; i < 4; i ++) { vec2 q = uv + (vec2(i == 0 || i == 2 ? -1. : 1., i < 2 ? -1. : 1.)) * uPx; float k = max(.0005, 1. - abs(lz(q) - z0) / (z0 * .015)); s += texture2D(tAO, q).x * k; w += k; } return s / w; }
  vec4 px(vec2 uv){ vec4 c = texture2D(tMap, uv); c.rgb = min(c.rgb, vec3(24.)); return c; }
  void main(){
    vec4 c = px(vUv); float o = mix(1., ao(vUv), uF.x);
    #ifdef DOF
      if (uDof.x > 0.) { // disc blur; samples only spread as far as their own circle of confusion
        float z = lz(vUv), k0 = clamp(abs(z - uDof.y) / z * uDof.x, 0., uDof.z), a0 = 6.2831853 * ign(gl_FragCoord.xy); vec4 s = c; float w = 1., R = max(k0, uDof.z * .5);
        for (int i = 0; i < 26; i ++) { float a = a0 + float(i) * 2.39996, q = sqrt((float(i) + .5) / 26.) * R; vec2 uv = vUv + vec2(cos(a), sin(a)) * q * uPx; float zi = lz(uv), ki = clamp(abs(zi - uDof.y) / zi * uDof.x, 0., uDof.z); if (zi > z) ki = min(ki, k0 * 1.4); float m = smoothstep(q - 1.5, q + .5, ki); vec4 t = px(uv); s += t * m; w += m; }
        c = s / w; }
    #endif
    #ifdef ALPHA
      c.rgb /= max(c.a, .0001);
    #endif
    c.rgb *= mix(vec3(o), vec3(1.), .28 * clamp(c.rgb * 2., 0., 1.) * (1. - o)); // occlusion keeps a little of the surface color
    #ifndef ALPHA
      c.rgb += texture2D(tBloom, vUv).rgb * uF.y;
      vec2 q = vUv - .5; c.rgb *= 1. - uF.z * smoothstep(.15, .95, dot(q, q) * 1.9);
    #endif
    gl_FragColor = vec4(c.rgb, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (ign(gl_FragCoord.xy + uF.w) - .5) / 255. * 1.6;
    #ifdef ALPHA
      { float a = 1. - (1. - c.a) * mix(1., o, .75); gl_FragColor = vec4(max(gl_FragColor.rgb, 0.) * c.a, a); }
    #endif
  }`;

export class Stage {
  // host: element that gets the canvas. alpha: transparent canvas over the page. fx: ao, aoSize, bloom, vignette.
  constructor(host, { alpha = false, dpr = HIGH ? 2 : 1.5, minDpr = 0, post = HIGH, className = "", prepend = false, looks = [], fx = {} } = {}) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: !post, alpha, premultipliedAlpha: true, powerPreference: "high-performance" }));
    r.debug.checkShaderErrors = /[?&]q3d/.test(location.search);
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = 1;
    r.shadowMap.enabled = true; r.shadowMap.type = HIGH ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; r.setClearColor(0x000000, alpha ? 0 : 1);
    r.domElement.setAttribute("aria-hidden", "true"); if (className) r.domElement.className = className; host[prepend ? "prepend" : "append"](r.domElement);
    Object.assign(this, { host, alpha, post, looks, maxDpr: dpr, minDpr: HIGH ? minDpr : 0, scale: 1, w: 1, h: 1, slow: 0, fast: 0, frames: 0 });
    this.cap = 3.4e6; this.fx = { ao: 1, aoSize: 0.5, bloom: 0.12, vignette: 0.35, dof: 0, focus: 10, ...fx };
    if (post) this.initPost();
  }
  initPost() {
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt({ samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.aoA = rt({ type: THREE.UnsignedByteType }); this.aoB = rt({ type: THREE.UnsignedByteType });
    this.mips = this.alpha ? [] : [0, 1, 2, 3, 4].map(() => rt()); this.ups = this.alpha ? [] : [0, 1, 2, 3].map(() => rt());
    const mat = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const u = (value) => ({ value }), V2 = () => u(new THREE.Vector2()), d = u(this.main.depthTexture), nf = (this.nf = V2());
    this.mAO = mat(AO_FS, { tDepth: d, uPI: u(new THREE.Matrix4()), uPx: V2(), uK: u(new THREE.Vector4()) });
    this.mBlur = mat(BLUR_FS, { tAO: u(this.aoA.texture), tDepth: d, uPx: V2(), uNF: nf });
    this.mDown = mat(DOWN_FS, { tMap: u(null), uPx: V2(), uCut: u(0) }); this.mUp = mat(UP_FS, { tMap: u(null), tAdd: u(null), uPx: V2() });
    const F = { tMap: u(this.main.texture), tAO: u(this.aoB.texture), tBloom: u(this.ups[0]?.texture || null), tDepth: d, uPx: V2(), uNF: nf, uF: u(new THREE.Vector4()), uDof: u(new THREE.Vector3()) };
    const A = this.alpha ? { ALPHA: 1 } : {};
    this.mFinal = mat(FINAL_FS, F, A); this.mFinalDof = mat(FINAL_FS, F, { ...A, DOF: 1 });
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.mAO); this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad); this.qCam = new THREE.Camera();
  }
  // Compile everything without blocking the page.
  async compile(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.post ? this.main : null);
    const p = r.compileAsync(scene, camera); r.setRenderTarget(null); await p;
    if (this.post) for (const m of [this.mAO, this.mBlur, this.mDown, this.mUp, this.mFinal, ...(this.useDof ? [this.mFinalDof] : [])]) {
      this.quad.material = m; r.setRenderTarget(m === this.mFinal || m === this.mFinalDof ? null : this.aoA); const q = r.compileAsync(this.qScene, this.qCam); r.setRenderTarget(null); await q;
    }
  }
  resize(w = this.host.clientWidth, h = this.host.clientHeight) {
    w = Math.max(2, w); h = Math.max(2, h);
    this.cssW = w; this.cssH = h;
    let k = Math.min(Math.max(devicePixelRatio || 1, this.minDpr), this.maxDpr) * this.scale;
    if (this.post) k = Math.min(k, Math.sqrt(this.cap / (w * h))); // cap the pixels that go through the effects
    const W = Math.round(w * k), H = Math.round(h * k), r = this.renderer;
    r.setPixelRatio(1); r.setSize(W, H, false); this.w = W; this.h = H;
    for (const l of this.looks) l.uRes.value.set(W, H);
    if (!this.post) return;
    const a = Math.ceil(W / 2), b = Math.ceil(H / 2);
    this.main.setSize(W, H); this.aoA.setSize(a, b); this.aoB.setSize(a, b);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1)))); this.ups.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
  }
  pass(mat, target) { this.quad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.qScene, this.qCam); }
  render(scene, camera) {
    const r = this.renderer;
    if (!this.post) { r.setRenderTarget(null); r.render(scene, camera); return; }
    const f = this.fx, W = this.w, H = this.h, sm = r.shadowMap.autoUpdate;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    r.shadowMap.autoUpdate = false; const ac = r.autoClear; r.autoClear = false;
    this.nf.value.set(camera.near, camera.far);
    const P = camera.projectionMatrix.elements;
    this.mAO.uniforms.uPI.value.copy(camera.projectionMatrixInverse); this.mAO.uniforms.uPx.value.set(1 / W, 1 / H);
    this.mAO.uniforms.uK.value.set(f.aoSize, P[5] * 0.5, H / W, 2.6); this.pass(this.mAO, this.aoA);
    this.mBlur.uniforms.uPx.value.set(2 / W, 2 / H); this.pass(this.mBlur, this.aoB);
    if (this.mips.length && f.bloom > 0) {
      const D = this.mDown.uniforms, U = this.mUp.uniforms; let src = this.main;
      this.mips.forEach((m, i) => { D.tMap.value = src.texture; D.uPx.value.set(1 / src.width, 1 / src.height); D.uCut.value = i ? 0 : 1.1; this.pass(this.mDown, m); src = m; });
      for (let i = this.ups.length - 1; i >= 0; i--) { U.tMap.value = src.texture; U.tAdd.value = this.mips[i].texture; U.uPx.value.set(1 / src.width, 1 / src.height); this.pass(this.mUp, this.ups[i]); src = this.ups[i]; }
    }
    const F = this.mFinal.uniforms; F.uPx.value.set(1 / W, 1 / H); F.uF.value.set(f.ao, f.bloom, f.vignette, 0);
    F.uDof.value.set(f.dof * H * 0.02, f.focus, H * 0.011);
    this.pass(this.useDof && f.dof > 0.01 ? this.mFinalDof : this.mFinal, null);
    r.autoClear = ac; r.shadowMap.autoUpdate = sm;
  }
  // Watch real frame times (ms) and step down when the device cannot keep up.
  pace(ms) {
    if (++this.frames < 20 || ms > 400) return;
    this.slow = clamp01(this.slow + (ms > 30 ? 0.03 : -0.02));
    if (this.slow < 1) return;
    this.slow = 0; this.frames = 0;
    if (this.scale > 0.62) this.scale *= 0.8;
    else return;
    this.resize(this.cssW, this.cssH);
  }
  toCanvas(ctx, w, h) { ctx.clearRect(0, 0, w, h); ctx.drawImage(this.renderer.domElement, 0, 0, this.w, this.h, 0, 0, w, h); }
}
