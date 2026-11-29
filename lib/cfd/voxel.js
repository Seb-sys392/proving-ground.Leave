// Geometry for the wind tunnel: triangles from a three.js model or an OBJ / STL / glTF file, the tunnel frame (lattice x along the
// flow, y along the lift direction), the grid size, and a voxel mask: cells cut by the surface, plus everything the outside flow
// cannot reach (flood fill from the tunnel walls), are solid. That makes open or overlapping meshes and thin sheets work.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** All visible mesh triangles of an object, in the coordinates of `frameObj` (default: the object itself). Float32Array, 9 per triangle. */
export function trianglesOf(THREE, obj, frameObj) {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy((frameObj || obj).matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), out = [];
  const visible = (o) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === obj) break; } return true; };
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry || !visible(o)) return;
    const mats = [].concat(o.material); if (mats.every((mt) => mt && mt.visible === false)) return;
    // ground shadows and decals (flat unlit planes) are not part of the body
    if (o.geometry.type === 'PlaneGeometry' && mats.every((mt) => mt && mt.isMeshBasicMaterial)) return;
    if (/shadow/i.test(o.name || '')) return;
    const g = o.geometry, pos = g.attributes.position; if (!pos) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const idx = g.index ? g.index.array : null, n = idx ? idx.length : pos.count;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, idx ? idx[i] : i).applyMatrix4(m); out.push(v.x, v.y, v.z); }
  });
  return new Float32Array(out);
}

/** Triangles from an OBJ or STL file (ArrayBuffer), with a scale to metres. */
export function trianglesFromFile(name, buf, scale = 1) {
  const low = name.toLowerCase();
  if (low.endsWith('.stl')) {
    const dv = new DataView(buf), n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    if (84 + n * 50 === buf.byteLength) {   // binary STL
      const out = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) out[i * 9 + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true) * scale;
      return out;
    }
    const txt = new TextDecoder().decode(buf), out = [], re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g; let mm;
    while ((mm = re.exec(txt))) out.push(+mm[1] * scale, +mm[2] * scale, +mm[3] * scale);
    return new Float32Array(out);
  }
  if (low.endsWith('.obj')) {
    const txt = new TextDecoder().decode(buf), V = [], out = [];
    for (const line of txt.split('\n')) {
      if (line.startsWith('v ')) { const p = line.trim().split(/\s+/); V.push([+p[1] * scale, +p[2] * scale, +p[3] * scale]); }
      else if (line.startsWith('f ')) {
        const ids = line.trim().split(/\s+/).slice(1).map((t) => { const i = parseInt(t, 10); return i < 0 ? V.length + i : i - 1; });
        for (let k = 1; k + 1 < ids.length; k++) for (const i of [ids[0], ids[k], ids[k + 1]]) { const p = V[i]; if (p) out.push(p[0], p[1], p[2]); }
      }
    }
    return new Float32Array(out);
  }
  throw new Error('Use an .obj or .stl file (or .glb / .gltf).');
}

/**
 * Builds the tunnel. o: { tris, flow (model coords, any length), up (lift direction, model coords), cells (budget),
 *   ground (road vehicle: floor at the lowest point, moving belt), margins }
 * Returns the grid, the mask and the mappings between model and lattice coordinates.
 */
export function buildGrid(o) {
  const ex = norm(o.flow); let ey = sub(o.up, scl(ex, dot(o.up, ex)));
  if (Math.hypot(...ey) < 1e-6) ey = Math.abs(ex[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  ey = norm(sub(ey, scl(ex, dot(ey, ex)))); const ez = cross(ex, ey);
  const T = o.tris, nV = T.length / 3, R = new Float32Array(T.length), lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30];
  for (let i = 0; i < nV; i++) {
    const p = [T[3 * i], T[3 * i + 1], T[3 * i + 2]], r = [dot(p, ex), dot(p, ey), dot(p, ez)];
    for (let k = 0; k < 3; k++) { R[3 * i + k] = r[k]; if (r[k] < lo[k]) lo[k] = r[k]; if (r[k] > hi[k]) hi[k] = r[k]; }
  }
  const ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  const lat = Math.max(1.2 * Math.max(ext[1], ext[2]), 0.35 * ext[0]);
  const up = 0.6 * ext[0] + 0.3 * lat, down = 1.8 * ext[0] + 0.6 * lat;
  const box = [ext[0] + up + down, o.ground ? ext[1] + 1.6 * lat : ext[1] + 2 * lat, ext[2] + 2 * lat];
  const dx = Math.cbrt(box[0] * box[1] * box[2] / o.cells);
  const nx = Math.max(16, Math.round(box[0] / dx)), ny = Math.max(8, Math.round(box[1] / dx)), nz = Math.max(8, Math.round(box[2] / dx));
  const org = [lo[0] - up, o.ground ? lo[1] - 0.3 * dx : lo[1] - lat, lo[2] - lat];
  // lattice position of a model point, and back
  const toLat = (p) => [(dot(p, ex) - org[0]) / dx, (dot(p, ey) - org[1]) / dx, (dot(p, ez) - org[2]) / dx];
  const toModel = (q) => { const r = [q[0] * dx + org[0], q[1] * dx + org[1], q[2] * dx + org[2]]; return [ex[0] * r[0] + ey[0] * r[1] + ez[0] * r[2], ex[1] * r[0] + ey[1] * r[1] + ez[1] * r[2], ex[2] * r[0] + ey[2] * r[1] + ez[2] * r[2]]; };
  const vecToModel = (f) => [ex[0] * f[0] + ey[0] * f[1] + ez[0] * f[2], ex[1] * f[0] + ey[1] * f[1] + ez[1] * f[2], ex[2] * f[0] + ey[2] * f[1] + ez[2] * f[2]];
  // surface cells: sample each triangle densely enough to hit every cell it passes through
  const N = nx * ny * nz, flags = new Uint8Array(N), L = new Float32Array(T.length);
  for (let i = 0; i < nV; i++) for (let k = 0; k < 3; k++) L[3 * i + k] = (R[3 * i + k] - org[k]) / dx;
  const mark = (x, y, z) => { const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z); if (a >= 0 && b >= 0 && c >= 0 && a < nx && b < ny && c < nz) flags[a + nx * (b + ny * c)] = 1; };
  for (let t = 0; t < nV / 3; t++) {
    const a = 9 * t, A = [L[a], L[a + 1], L[a + 2]], B = [L[a + 3], L[a + 4], L[a + 5]], C = [L[a + 6], L[a + 7], L[a + 8]];
    const e = Math.max(Math.hypot(...sub(B, A)), Math.hypot(...sub(C, A)), Math.hypot(...sub(C, B))), n = Math.max(1, Math.ceil(e / 0.35));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      mark(A[0] * w + B[0] * u + C[0] * v, A[1] * w + B[1] * u + C[1] * v, A[2] * w + B[2] * u + C[2] * v);
    }
  }
  // outside = reachable from the tunnel walls without crossing the surface; the rest is solid
  const seen = new Uint8Array(N), q = new Int32Array(N); let h = 0, tl = 0;
  const push = (i) => { if (!seen[i] && !flags[i]) { seen[i] = 1; q[tl++] = i; } };
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { push(nx * (y + ny * z)); push(nx - 1 + nx * (y + ny * z)); }
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { if (!o.ground) push(x + nx * ny * z); push(x + nx * (ny - 1 + ny * z)); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { push(x + nx * y); push(x + nx * (y + ny * (nz - 1))); }
  if (o.ground) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) push(x + nx * ny * z);
  while (h < tl) {
    const i = q[h++], x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
    if (x > 0) push(i - 1); if (x < nx - 1) push(i + 1); if (y > 0) push(i - nx); if (y < ny - 1) push(i + nx); if (z > 0) push(i - nx * ny); if (z < nz - 1) push(i + nx * ny);
  }
  let solid = 0; const cols = new Uint8Array(ny * nz);
  for (let i = 0; i < N; i++) {
    const x = i % nx; let s = !seen[i] ? 1 : 0; if (x < 2 || x > nx - 3) s = 0; flags[i] = s;
    if (s) { solid++; cols[((i / nx) | 0)] = 1; }
  }
  let frontal = 0; for (const c of cols) frontal += c;
  return { nx, ny, nz, N, dx, flags, ground: !!o.ground, solid, frontalCells: frontal, frontalArea: frontal * dx * dx, ext, lo, hi, org, ex, ey, ez, toLat, toModel, vecToModel, lengthCells: ext[0] / dx };
}

/** A 4x4 (column-major, three.js order) matrix mapping lattice coordinates to model coordinates. */
export function latticeMatrix(g) {
  const { ex, ey, ez, dx, org } = g, t = [ex[0] * org[0] + ey[0] * org[1] + ez[0] * org[2], ex[1] * org[0] + ey[1] * org[1] + ez[1] * org[2], ex[2] * org[0] + ey[2] * org[1] + ez[2] * org[2]];
  return [ex[0] * dx, ex[1] * dx, ex[2] * dx, 0, ey[0] * dx, ey[1] * dx, ey[2] * dx, 0, ez[0] * dx, ez[1] * dx, ez[2] * dx, 0, t[0], t[1], t[2], 1];
}
