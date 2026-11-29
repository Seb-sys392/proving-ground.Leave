// The wind tunnel's 3D view: the model (its own paint, or coloured by surface pressure), the tunnel box, a colour slice through the
// flow and smoke streaks. All flow data comes from the GPU solver in lattice coordinates; one matrix maps them onto the model.
import { latticeMatrix } from './voxel';

// colour maps: speed (blue → white → red) and pressure coefficient (blue negative, red positive)
function ramp(t) {
  t = Math.max(0, Math.min(1, t));
  const s = [[0.07, 0.18, 0.55], [0.15, 0.55, 0.95], [0.92, 0.95, 0.97], [0.98, 0.62, 0.18], [0.75, 0.08, 0.08]];
  const f = t * 4, i = Math.min(3, Math.floor(f)), u = f - i, a = s[i], b = s[i + 1];
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}
export const scaleOf = (q) => (q === 0 ? [0, 1.5] : q === 1 ? [-1.5, 1] : [0, 3]);

export class TunnelView {
  constructor(THREE, OrbitControls, host) {
    this.THREE = THREE; this.host = host;
    const ren = (this.ren = new THREE.WebGLRenderer({ antialias: true }));
    ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); ren.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(ren.domElement); ren.domElement.style.display = 'block'; ren.domElement.style.width = '100%'; ren.domElement.style.height = '100%';
    const sc = (this.scene = new THREE.Scene()); sc.background = new THREE.Color(0x101418);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(4, 8, 6); sc.add(sun);
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.01, 5000);
    this.ctl = new OrbitControls(this.cam, ren.domElement); this.ctl.enableDamping = true;
    this.root = new THREE.Group(); sc.add(this.root);
    this.lat = new THREE.Group(); this.lat.matrixAutoUpdate = false; this.root.add(this.lat);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); this.resize();
    const tick = () => { this.raf = requestAnimationFrame(tick); this.ctl.update(); ren.render(sc, this.cam); }; tick();
  }
  resize() { const w = this.host.clientWidth || 800, h = this.host.clientHeight || 500; this.ren.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  clear() {
    for (const o of [...this.root.children]) if (o !== this.lat) this.root.remove(o);
    for (const o of [...this.lat.children]) { this.lat.remove(o); o.geometry && o.geometry.dispose(); }
    this.slice = this.smoke = this.cpMesh = this.paint = null;
  }
  /** Shows a model: obj (its own look, optional) and the triangle soup (for surface pressure), with the tunnel grid g. */
  setModel(obj, tris, g) {
    const THREE = this.THREE; this.clear(); this.g = g;
    this.lat.matrix.fromArray(latticeMatrix(g)); this.lat.matrixWorldNeedsUpdate = true;
    if (obj) { this.paint = obj; this.root.add(obj); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(tris, 3)); geo.computeVertexNormals();
    const col = new Float32Array(tris.length).fill(0.7); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.cpMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }));
    this.cpMesh.visible = !obj; this.root.add(this.cpMesh);
    // tunnel outline
    const b = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(g.nx, g.ny, g.nz)), new THREE.LineBasicMaterial({ color: 0x3a4650 }));
    b.position.set(g.nx / 2, g.ny / 2, g.nz / 2); this.lat.add(b);
    if (g.ground) { const fl = new THREE.Mesh(new THREE.PlaneGeometry(g.nx, g.nz), new THREE.MeshBasicMaterial({ color: 0x1c2228, side: THREE.DoubleSide })); fl.rotation.x = -Math.PI / 2; fl.position.set(g.nx / 2, -0.01, g.nz / 2); this.lat.add(fl); }
    // slice plane with a data texture
    const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter;
    this.slice = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    this.slice.visible = false; this.lat.add(this.slice);
    // smoke streaks: each particle keeps a short trail
    this.trail = 7; this.nP = 0; this.hist = null;
    this.smoke = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.55, depthWrite: false }));
    this.lat.add(this.smoke);
    // camera: three-quarter front view of the model
    const c = g.toModel([g.nx * 0.35, g.ny * 0.5, g.nz * 0.5]), r = Math.max(...g.ext) * 1.7;
    const m = new THREE.Vector3(...g.toModel([(g.lo[0] - g.org[0]) / g.dx + g.ext[0] / g.dx / 2, (g.lo[1] - g.org[1]) / g.dx + g.ext[1] / g.dx / 2, (g.lo[2] - g.org[2]) / g.dx + g.ext[2] / g.dx / 2]));
    const fwd = new THREE.Vector3(...g.ex), upv = new THREE.Vector3(...g.ey), side = new THREE.Vector3(...g.ez);
    this.cam.up.copy(upv); this.cam.position.copy(m).addScaledVector(fwd, -0.9 * r).addScaledVector(upv, 0.45 * r).addScaledVector(side, 0.8 * r);
    this.cam.near = r / 200; this.cam.far = r * 60; this.cam.updateProjectionMatrix(); this.ctl.target.copy(m); this.ctl.update();
    this.center = c;
  }
  showPaint(on) { if (this.paint) this.paint.visible = on; if (this.cpMesh) this.cpMesh.visible = !on || !this.paint; }
  /** Colours the surface by Cp (one value per triangle-soup vertex). */
  setSurface(cp) {
    if (!this.cpMesh || !cp) return; const c = this.cpMesh.geometry.attributes.color, [a, b] = scaleOf(1);
    for (let i = 0; i < cp.length && i < c.count; i++) { const k = ramp((cp[i] - a) / (b - a)); c.setXYZ(i, k[0], k[1], k[2]); }
    c.needsUpdate = true;
  }
  /** Places and fills the slice. axis 0: z = index, 1: y = index, 2: x = index. */
  setSlice(axis, index, vals, q) {
    const THREE = this.THREE, g = this.g; if (!this.slice) return;
    if (vals == null) { this.slice.visible = false; return; }
    const [w, h] = axis === 0 ? [g.nx, g.ny] : axis === 1 ? [g.nx, g.nz] : [g.ny, g.nz];
    let tex = this.slice.material.map;
    if (tex.image.width !== w || tex.image.height !== h) { tex.dispose(); tex = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; this.slice.material.map = tex; this.slice.material.needsUpdate = true; }
    const d = tex.image.data, [a, b] = scaleOf(q);
    for (let i = 0; i < w * h; i++) { const v = vals[i]; if (v < -999) { d[4 * i] = 40; d[4 * i + 1] = 44; d[4 * i + 2] = 50; d[4 * i + 3] = 255; continue; }
      const k = ramp((v - a) / (b - a)); d[4 * i] = k[0] * 255; d[4 * i + 1] = k[1] * 255; d[4 * i + 2] = k[2] * 255; d[4 * i + 3] = 215; }
    tex.needsUpdate = true;
    const s = this.slice, V = (x, y, z) => new THREE.Vector3(x, y, z); s.visible = true;
    // texture columns run along the first lattice axis of the plane, rows along the second
    const B = [[V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)], [V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)], [V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)]][axis];
    s.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(B[0], B[1], B[2])); s.scale.set(w, h, 1);
    s.position.set(...(axis === 0 ? [g.nx / 2, g.ny / 2, index + 0.5] : axis === 1 ? [g.nx / 2, index + 0.5, g.nz / 2] : [index + 0.5, g.ny / 2, g.nz / 2]));
  }
  /** Smoke from particle positions (x, y, z, age; age < 0 = just reseeded). */
  setParticles(p) {
    const THREE = this.THREE; if (!this.smoke || !p) return; const n = p.length / 4, K = this.trail;
    if (!this.hist || this.nP !== n) { this.nP = n; this.hist = new Float32Array(n * K * 3).fill(-1e4); this.seg = new Float32Array(n * (K - 1) * 6); this.smoke.geometry.setAttribute('position', new THREE.BufferAttribute(this.seg, 3)); }
    const H = this.hist, S = this.seg;
    for (let i = 0; i < n; i++) {
      const o = i * K * 3; H.copyWithin(o + 3, o, o + (K - 1) * 3);
      H[o] = p[4 * i]; H[o + 1] = p[4 * i + 1]; H[o + 2] = p[4 * i + 2];
      if (p[4 * i + 3] < 0) for (let k = 1; k < K; k++) { H[o + 3 * k] = H[o]; H[o + 3 * k + 1] = H[o + 1]; H[o + 3 * k + 2] = H[o + 2]; }
      for (let k = 0; k < K - 1; k++) { const s = (i * (K - 1) + k) * 6; for (let c = 0; c < 3; c++) { S[s + c] = H[o + 3 * k + c]; S[s + 3 + c] = H[o + 3 * (k + 1) + c]; } }
    }
    this.smoke.geometry.attributes.position.needsUpdate = true; this.smoke.geometry.computeBoundingSphere();
  }
  showSmoke(on) { if (this.smoke) this.smoke.visible = on; }
  destroy() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.ctl.dispose(); this.ren.dispose(); this.ren.domElement.remove(); }
}
