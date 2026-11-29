// GPU wind tunnel: D3Q19 lattice Boltzmann, BGK collision with a Smagorinsky LES model, fused stream-collide (pull), WebGPU compute.
// Lattice x is the flow direction. Inlet (x = 0): equilibrium at the free-stream velocity. Outlet: zero gradient, with a sponge
// layer that raises the viscosity to absorb waves. Sides: free slip (or a moving ground at y = 0 for road vehicles).
// Body: half-way bounce-back; force and moment by momentum exchange, reduced per workgroup and summed with integer atomics.

const WG = 128;
const FSCALE = 32768;   // fixed-point scale for the force atomics (lattice units); the moment uses FSCALE / 64

const WGSL = /* wgsl */`
struct P { dims: vec4u, uin: vec4f, opt: vec4f, cor: vec4f, sl: vec4u, pt: vec4f, sz: vec4f };
// dims: nx ny nz N   uin: ux uy uz tau0   opt: C2 (18√2·Cs²), ground, writeMacro, sponge x0
// cor: centre for the moment (lattice), frame   sl: slice axis, index, quantity, -   pt: dt, seed y0 y1, n particles
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read> fa: array<f32>;
@group(0) @binding(2) var<storage, read_write> fb: array<f32>;
@group(0) @binding(3) var<storage, read> flags: array<u32>;
@group(0) @binding(4) var<storage, read_write> mac: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> frc: array<atomic<i32>, 8>;

const CX = array<i32,19>(0, 1,-1, 0, 0, 0, 0, 1,-1, 1,-1, 1,-1, 1,-1, 0, 0, 0, 0);
const CY = array<i32,19>(0, 0, 0, 1,-1, 0, 0, 1,-1,-1, 1, 0, 0, 0, 0, 1,-1, 1,-1);
const CZ = array<i32,19>(0, 0, 0, 0, 0, 1,-1, 0, 0, 0, 0, 1,-1,-1, 1, 1,-1,-1, 1);
const OPP = array<u32,19>(0, 2,1, 4,3, 6,5, 8,7, 10,9, 12,11, 14,13, 16,15, 18,17);
const W = array<f32,19>(1.0/3.0, 1.0/18.0,1.0/18.0,1.0/18.0,1.0/18.0,1.0/18.0,1.0/18.0,
  1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0,1.0/36.0);

fn dirOf(cx: i32, cy: i32, cz: i32) -> u32 {
  for (var i = 0u; i < 19u; i++) { if (CX[i] == cx && CY[i] == cy && CZ[i] == cz) { return i; } }
  return 0u;
}
fn feq(i: u32, rho: f32, u: vec3f) -> f32 {
  let cu = f32(CX[i]) * u.x + f32(CY[i]) * u.y + f32(CZ[i]) * u.z;
  return W[i] * rho * (1.0 + 3.0 * cu + 4.5 * cu * cu - 1.5 * dot(u, u));
}

var<workgroup> shF: array<vec3f, ${WG}>;
var<workgroup> shT: array<vec3f, ${WG}>;

@compute @workgroup_size(${WG})
fn step(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32, @builtin(num_workgroups) nw: vec3u) {
  let nx = p.dims.x; let ny = p.dims.y; let nz = p.dims.z; let N = p.dims.w;
  let idx = gid.x + gid.y * nw.x * ${WG}u;
  var Fb = vec3f(0.0); var Tb = vec3f(0.0);
  if (idx < N && flags[idx] == 0u) {
    let x = idx % nx; let y = (idx / nx) % ny; let z = idx / (nx * ny);
    var f: array<f32, 19>;
    let uin = p.uin.xyz;
    if (x == 0u) {
      for (var i = 0u; i < 19u; i++) { f[i] = feq(i, 1.0, uin); }
    } else {
      for (var i = 0u; i < 19u; i++) {
        var sx = i32(x) - CX[i]; var sy = i32(y) - CY[i]; var sz = i32(z) - CZ[i];
        var cy = CY[i]; var cz = CZ[i]; var refl = false;
        if (sy < 0) {
          if (p.opt.y > 0.5) {   // moving ground: bounce-back off a wall sliding at the free-stream speed
            let o = OPP[i];
            f[i] = fa[o * N + idx] + 6.0 * W[i] * (f32(CX[i]) * uin.x);
            continue;
          }
          cy = -cy; sy = i32(y); refl = true;
        } else if (sy >= i32(ny)) { cy = -cy; sy = i32(y); refl = true; }
        if (sz < 0 || sz >= i32(nz)) { cz = -cz; sz = i32(z); refl = true; }
        if (sx >= i32(nx)) { sx = i32(x); }
        if (sx < 0) { sx = 0; }
        let s = u32(sx) + nx * (u32(sy) + ny * u32(sz));
        let j = select(i, dirOf(CX[i], cy, cz), refl);
        if (flags[s] == 1u) {
          let o = OPP[i];
          let fo = fa[o * N + idx];
          f[i] = fo;
          let c = vec3f(f32(CX[i]), f32(CY[i]), f32(CZ[i]));
          let df = -2.0 * fo * c;
          Fb += df;
          let r = vec3f(f32(x), f32(y), f32(z)) - 0.5 * c - p.cor.xyz;
          Tb += cross(r, df);
        } else {
          f[i] = fa[j * N + s];
        }
      }
    }
    var rho = 0.0; var m = vec3f(0.0);
    for (var i = 0u; i < 19u; i++) { rho += f[i]; m += f[i] * vec3f(f32(CX[i]), f32(CY[i]), f32(CZ[i])); }
    rho = max(rho, 0.2);
    var u = m / rho;
    let sp = length(u); if (sp > 0.35) { u *= 0.35 / sp; }
    // Smagorinsky: the relaxation time grows with the local strain (non-equilibrium momentum flux)
    var q = array<f32, 6>(0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
    for (var i = 0u; i < 19u; i++) {
      let d = f[i] - feq(i, rho, u);
      let cx = f32(CX[i]); let cy = f32(CY[i]); let cz = f32(CZ[i]);
      q[0] += cx * cx * d; q[1] += cy * cy * d; q[2] += cz * cz * d; q[3] += cx * cy * d; q[4] += cx * cz * d; q[5] += cy * cz * d;
    }
    let qn = sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + 2.0 * (q[3] * q[3] + q[4] * q[4] + q[5] * q[5]));
    var tau0 = p.uin.w;
    if (f32(x) > p.opt.w) { let s = (f32(x) - p.opt.w) / max(1.0, f32(nx) - p.opt.w); tau0 = tau0 + s * s * 0.6; }
    let tau = 0.5 * (tau0 + sqrt(tau0 * tau0 + p.opt.x * qn / rho));
    let om = 1.0 / tau;
    for (var i = 0u; i < 19u; i++) {
      var v = f[i];
      if (x != 0u) { v = v + om * (feq(i, rho, u) - v); }
      fb[i * N + idx] = v;
    }
    if (p.opt.z > 0.5) { mac[idx] = vec4f(u, rho); }
  } else if (idx < N && p.opt.z > 0.5) { mac[idx] = vec4f(0.0, 0.0, 0.0, 1.0); }
  // force and moment on the body: reduce in the workgroup, then one atomic add per component
  shF[li] = Fb; shT[li] = Tb;
  workgroupBarrier();
  var s = ${WG / 2}u;
  loop {
    if (li < s) { shF[li] += shF[li + s]; shT[li] += shT[li + s]; }
    workgroupBarrier();
    s = s / 2u;
    if (s == 0u) { break; }
  }
  if (li == 0u) {
    let a = shF[0]; let b = shT[0];
    if (any(a != vec3f(0.0))) {
      atomicAdd(&frc[0], i32(round(a.x * ${FSCALE}.0))); atomicAdd(&frc[1], i32(round(a.y * ${FSCALE}.0))); atomicAdd(&frc[2], i32(round(a.z * ${FSCALE}.0)));
      atomicAdd(&frc[3], i32(round(b.x * ${FSCALE / 64}.0))); atomicAdd(&frc[4], i32(round(b.y * ${FSCALE / 64}.0))); atomicAdd(&frc[5], i32(round(b.z * ${FSCALE / 64}.0)));
    }
  }
}

@compute @workgroup_size(${WG})
fn init(@builtin(global_invocation_id) gid: vec3u, @builtin(num_workgroups) nw: vec3u) {
  let N = p.dims.w; let idx = gid.x + gid.y * nw.x * ${WG}u;
  if (idx >= N) { return; }
  let solid = flags[idx] == 1u;
  let u = select(p.uin.xyz, vec3f(0.0), solid);
  for (var i = 0u; i < 19u; i++) { fb[i * N + idx] = feq(i, 1.0, u); }
  mac[idx] = vec4f(u, 1.0);
}
`;

// slice, particles and surface sampling read the macroscopic field
const WGSL_POST = /* wgsl */`
struct P { dims: vec4u, uin: vec4f, opt: vec4f, cor: vec4f, sl: vec4u, pt: vec4f, sz: vec4f };
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read> mac: array<vec4f>;
@group(0) @binding(2) var<storage, read> flags: array<u32>;
@group(0) @binding(3) var<storage, read_write> outv: array<f32>;
@group(0) @binding(4) var<storage, read_write> pts: array<vec4f>;
@group(0) @binding(5) var<storage, read> verts: array<vec4f>;

fn at(x: i32, y: i32, z: i32) -> vec4f {
  let nx = i32(p.dims.x); let ny = i32(p.dims.y); let nz = i32(p.dims.z);
  let i = u32(clamp(x, 0, nx - 1) + nx * (clamp(y, 0, ny - 1) + ny * clamp(z, 0, nz - 1)));
  return mac[i];
}
fn solidAt(x: i32, y: i32, z: i32) -> bool {
  let nx = i32(p.dims.x); let ny = i32(p.dims.y); let nz = i32(p.dims.z);
  if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) { return false; }
  return flags[u32(x + nx * (y + ny * z))] == 1u;
}
fn qty(x: i32, y: i32, z: i32) -> f32 {
  let U = length(p.uin.xyz);
  if (solidAt(x, y, z)) { return -1000.0; }
  let m = at(x, y, z);
  if (p.sl.z == 0u) { return length(m.xyz) / U; }
  if (p.sl.z == 1u) { return (m.w - 1.0) / 3.0 / (0.5 * U * U); }
  let dx = (at(x + 1, y, z) - at(x - 1, y, z)) * 0.5; let dy = (at(x, y + 1, z) - at(x, y - 1, z)) * 0.5; let dz = (at(x, y, z + 1) - at(x, y, z - 1)) * 0.5;
  let w = vec3f(dy.z - dz.y, dz.x - dx.z, dx.y - dy.x);
  return length(w) * 20.0 / U;
}
@compute @workgroup_size(64)
fn slice(@builtin(global_invocation_id) g: vec3u) {
  let nx = p.dims.x; let ny = p.dims.y; let nz = p.dims.z; let k = i32(p.sl.y);
  if (p.sl.x == 0u) { if (g.x >= nx * ny) { return; } outv[g.x] = qty(i32(g.x % nx), i32(g.x / nx), k); }
  else if (p.sl.x == 1u) { if (g.x >= nx * nz) { return; } outv[g.x] = qty(i32(g.x % nx), k, i32(g.x / nx)); }
  else { if (g.x >= ny * nz) { return; } outv[g.x] = qty(k, i32(g.x % ny), i32(g.x / ny)); }
}
fn hash(n: u32) -> f32 { var x = n * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; x = (x >> 22u) ^ x; return f32(x) / 4294967295.0; }
fn velAt(q: vec3f) -> vec3f {
  let b = floor(q - 0.5); let t = q - 0.5 - b; let x = i32(b.x); let y = i32(b.y); let z = i32(b.z);
  let c00 = mix(at(x, y, z).xyz, at(x + 1, y, z).xyz, t.x); let c10 = mix(at(x, y + 1, z).xyz, at(x + 1, y + 1, z).xyz, t.x);
  let c01 = mix(at(x, y, z + 1).xyz, at(x + 1, y, z + 1).xyz, t.x); let c11 = mix(at(x, y + 1, z + 1).xyz, at(x + 1, y + 1, z + 1).xyz, t.x);
  return mix(mix(c00, c10, t.y), mix(c01, c11, t.y), t.z);
}
@compute @workgroup_size(64)
fn advect(@builtin(global_invocation_id) g: vec3u) {
  let n = u32(p.pt.w); if (g.x >= n) { return; }
  var q = pts[g.x];
  let nx = f32(p.dims.x); let ny = f32(p.dims.y); let nz = f32(p.dims.z);
  let seed = g.x * 9781u + u32(p.cor.w) * 6271u;
  let v = velAt(q.xyz);
  q = vec4f(q.xyz + v * p.pt.x, q.w + 1.0);
  let gone = q.x >= nx - 2.0 || q.x < 0.0 || q.y < 0.0 || q.y >= ny || q.z < 0.0 || q.z >= nz || q.w > 900.0;
  if (gone || solidAt(i32(q.x), i32(q.y), i32(q.z))) {
    // reseed on a rake upstream of the body; w = -1 marks a fresh particle (no trail joint)
    let a = hash(seed); let b = hash(seed + 17u);
    q = vec4f(1.5 + hash(seed + 5u) * 3.0, mix(p.pt.y, p.pt.z, a), mix(p.sz.x, p.sz.y, b), -1.0);
  }
  pts[g.x] = q;
}
@compute @workgroup_size(64)
fn surface(@builtin(global_invocation_id) g: vec3u) {
  let n = arrayLength(&verts); if (g.x >= n) { return; }
  let v = verts[g.x].xyz; let U = length(p.uin.xyz);
  let b = vec3i(floor(v));
  var best = 1e9; var r = 1.0;
  for (var dz = -2; dz <= 2; dz++) { for (var dy = -2; dy <= 2; dy++) { for (var dx = -2; dx <= 2; dx++) {
    let c = b + vec3i(dx, dy, dz);
    if (!solidAt(c.x, c.y, c.z)) {
      let d = distance(vec3f(c) + 0.5, v);
      if (d < best) { best = d; r = at(c.x, c.y, c.z).w; }
    }
  } } }
  outv[g.x] = (r - 1.0) / 3.0 / (0.5 * U * U);
}
`;

export function webgpuAvailable() { return typeof navigator !== 'undefined' && !!navigator.gpu; }

export async function createDevice(wantBytes) {
  if (!webgpuAvailable()) throw new Error('This browser has no WebGPU. Use a current Chrome, Edge, Firefox or Safari.');
  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!ad) throw new Error('No GPU adapter was found.');
  const lim = ad.limits;
  const want = Math.min(lim.maxStorageBufferBindingSize, lim.maxBufferSize, Math.max(wantBytes || 0, 134217728));
  const device = await ad.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: want, maxBufferSize: want } });
  const info = ad.info || {};
  return { device, maxBytes: want, name: [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') || 'GPU' };
}

/** A tunnel run on one grid. flags: Uint8Array (1 = solid), cells x-fastest. */
export class Tunnel {
  constructor(dev, o) {
    const d = (this.device = dev.device);
    const { nx, ny, nz } = o; const N = nx * ny * nz;
    Object.assign(this, { nx, ny, nz, N, t: 0, frame: 0 });
    if (N * 19 * 4 > dev.maxBytes) throw new Error('This grid is too large for this GPU. Choose a lower resolution.');
    const S = GPUBufferUsage.STORAGE;
    this.fA = d.createBuffer({ size: N * 19 * 4, usage: S });
    this.fB = d.createBuffer({ size: N * 19 * 4, usage: S });
    this.flagBuf = d.createBuffer({ size: N * 4, usage: S | GPUBufferUsage.COPY_DST });
    d.queue.writeBuffer(this.flagBuf, 0, Uint32Array.from(o.flags));
    this.mac = d.createBuffer({ size: N * 16, usage: S });
    this.frc = d.createBuffer({ size: 32, usage: S | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    this.frcRead = d.createBuffer({ size: 32, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    this.par = d.createBuffer({ size: 112, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.parP = d.createBuffer({ size: 112, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const sliceN = Math.max(nx * ny, nx * nz, ny * nz);
    this.nVerts = Math.max(1, o.verts ? o.verts.length / 4 : 1);
    this.outLen = Math.max(sliceN, this.nVerts);
    this.out = d.createBuffer({ size: this.outLen * 4, usage: S | GPUBufferUsage.COPY_SRC });
    this.outRead = d.createBuffer({ size: this.outLen * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    this.nPts = o.particles || 4096;
    this.pts = d.createBuffer({ size: this.nPts * 16, usage: S | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    this.ptsRead = d.createBuffer({ size: this.nPts * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    this.verts = d.createBuffer({ size: this.nVerts * 16, usage: S | GPUBufferUsage.COPY_DST });
    if (o.verts) d.queue.writeBuffer(this.verts, 0, o.verts);
    const mod = d.createShaderModule({ code: WGSL }), modP = d.createShaderModule({ code: WGSL_POST });
    this.pStep = d.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'step' } });
    this.pInit = d.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'init' } });
    this.pSlice = d.createComputePipeline({ layout: 'auto', compute: { module: modP, entryPoint: 'slice' } });
    this.pAdv = d.createComputePipeline({ layout: 'auto', compute: { module: modP, entryPoint: 'advect' } });
    this.pSurf = d.createComputePipeline({ layout: 'auto', compute: { module: modP, entryPoint: 'surface' } });
    const bg = (pl, A, B) => d.createBindGroup({ layout: pl.getBindGroupLayout(0), entries: [
      { binding: 0, resource: { buffer: this.par } }, { binding: 1, resource: { buffer: A } }, { binding: 2, resource: { buffer: B } },
      { binding: 3, resource: { buffer: this.flagBuf } }, { binding: 4, resource: { buffer: this.mac } }, { binding: 5, resource: { buffer: this.frc } }] });
    this.bgAB = bg(this.pStep, this.fA, this.fB); this.bgBA = bg(this.pStep, this.fB, this.fA);
    this.bgInit = d.createBindGroup({ layout: this.pInit.getBindGroupLayout(0), entries: [
      { binding: 0, resource: { buffer: this.par } }, { binding: 2, resource: { buffer: this.fA } }, { binding: 3, resource: { buffer: this.flagBuf } }, { binding: 4, resource: { buffer: this.mac } }] });
    const bgp = (pl) => d.createBindGroup({ layout: pl.getBindGroupLayout(0), entries: [
      { binding: 0, resource: { buffer: this.parP } }, { binding: 1, resource: { buffer: this.mac } }, { binding: 2, resource: { buffer: this.flagBuf } },
      { binding: 3, resource: { buffer: this.out } }, { binding: 4, resource: { buffer: this.pts } }, { binding: 5, resource: { buffer: this.verts } }].filter((e) => {
        // 'auto' layouts only hold the bindings a kernel uses
        const used = { slice: [0, 1, 2, 3], advect: [0, 1, 2, 4], surface: [0, 1, 2, 3, 5] }[pl === this.pSlice ? 'slice' : pl === this.pAdv ? 'advect' : 'surface'];
        return used.includes(e.binding);
      }) });
    this.bgSlice = bgp(this.pSlice); this.bgAdv = bgp(this.pAdv); this.bgSurf = bgp(this.pSurf);
    const g = Math.ceil(N / WG); this.gx = Math.min(g, 32768); this.gy = Math.ceil(g / this.gx);
    this.set(o);
    // smoke starts spread through the tunnel inside the rake's height and width, so streaks show at once
    const p0 = new Float32Array(this.nPts * 4), r = Math.random;
    for (let i = 0; i < this.nPts; i++) p0.set([2 + r() * (nx - 6), this.seed[0] + r() * (this.seed[1] - this.seed[0]), this.seedZ[0] + r() * (this.seedZ[1] - this.seedZ[0]), -1], 4 * i);
    d.queue.writeBuffer(this.pts, 0, p0);
    d.queue.writeBuffer(this.par, 0, this._params(true));
    const e = d.createCommandEncoder(); const c = e.beginComputePass(); c.setPipeline(this.pInit); c.setBindGroup(0, this.bgInit); c.dispatchWorkgroups(this.gx, this.gy); c.end();
    d.queue.submit([e.finish()]);
    this.busy = { f: false, o: false, p: false };
  }
  /** u: inlet velocity (lattice units), nu: lattice viscosity, cs: Smagorinsky constant, ground, cor: moment centre, seed: [y0, y1] */
  set(o) {
    Object.assign(this, { u: o.u ?? this.u ?? 0.08, nu: o.nu ?? this.nu ?? 1e-4, cs: o.cs ?? this.cs ?? 0.16, ground: o.ground ?? this.ground ?? false,
      cor: o.cor ?? this.cor ?? [0, 0, 0], seed: o.seed ?? this.seed ?? [1, this.ny - 1], seedZ: o.seedZ ?? this.seedZ ?? [1, this.nz - 1] });
    this.tau0 = Math.max(0.5 + 3 * this.nu, 0.5005);
  }
  _params(writeMacro, extra) {
    const b = new ArrayBuffer(112), u32 = new Uint32Array(b), f = new Float32Array(b);
    u32[0] = this.nx; u32[1] = this.ny; u32[2] = this.nz; u32[3] = this.N;
    f[4] = this.u; f[5] = 0; f[6] = 0; f[7] = this.tau0;
    f[8] = 18 * Math.SQRT2 * this.cs * this.cs; f[9] = this.ground ? 1 : 0; f[10] = writeMacro ? 1 : 0; f[11] = this.nx * 0.86;
    f[12] = this.cor[0]; f[13] = this.cor[1]; f[14] = this.cor[2]; f[15] = this.frame;
    if (extra) { u32[16] = extra.axis | 0; u32[17] = extra.index | 0; u32[18] = extra.q | 0; u32[19] = 0; f[20] = extra.dt || 1; f[21] = this.seed[0]; f[22] = this.seed[1]; f[23] = this.nPts; f[24] = this.seedZ[0]; f[25] = this.seedZ[1]; }
    return b;
  }
  /** Runs n steps; the body force is measured on the last one. */
  steps(n) {
    const d = this.device;
    if (n > 1) {
      d.queue.writeBuffer(this.par, 0, this._params(false));
      const e = d.createCommandEncoder();
      for (let k = 0; k < n - 1; k++) { const c = e.beginComputePass(); c.setPipeline(this.pStep); c.setBindGroup(0, (this.t & 1) ? this.bgBA : this.bgAB); c.dispatchWorkgroups(this.gx, this.gy); c.end(); this.t++; }
      d.queue.submit([e.finish()]);
    }
    d.queue.writeBuffer(this.par, 0, this._params(true));
    const e = d.createCommandEncoder(); e.clearBuffer(this.frc);
    const c = e.beginComputePass(); c.setPipeline(this.pStep); c.setBindGroup(0, (this.t & 1) ? this.bgBA : this.bgAB); c.dispatchWorkgroups(this.gx, this.gy); c.end(); this.t++;
    if (!this.busy.f) e.copyBufferToBuffer(this.frc, 0, this.frcRead, 0, 32);
    d.queue.submit([e.finish()]);
    this.frame++;
  }
  /** Force [Fx,Fy,Fz] and moment [Mx,My,Mz] in lattice units, from the last measured step. */
  async force() {
    if (this.busy.f) return null; this.busy.f = true;
    try { await this.frcRead.mapAsync(GPUMapMode.READ); const a = new Int32Array(this.frcRead.getMappedRange().slice(0)); this.frcRead.unmap();
      return { F: [a[0] / FSCALE, a[1] / FSCALE, a[2] / FSCALE], M: [a[3] * 64 / FSCALE, a[4] * 64 / FSCALE, a[5] * 64 / FSCALE] };
    } finally { this.busy.f = false; }
  }
  _post(pl, bg, n, extra) {
    const d = this.device; d.queue.writeBuffer(this.parP, 0, this._params(true, extra));
    const e = d.createCommandEncoder(); const c = e.beginComputePass(); c.setPipeline(pl); c.setBindGroup(0, bg); c.dispatchWorkgroups(Math.ceil(n / 64)); c.end();
    return e;
  }
  /** axis 0: plane z = index (x–y), 1: y = index (x–z), 2: x = index (y–z). q: 0 speed / U, 1 Cp, 2 vorticity. */
  async slice(axis, index, q) {
    if (this.busy.o) return null; this.busy.o = true;
    try {
      const n = [this.nx * this.ny, this.nx * this.nz, this.ny * this.nz][axis];
      const e = this._post(this.pSlice, this.bgSlice, n, { axis, index, q });
      e.copyBufferToBuffer(this.out, 0, this.outRead, 0, n * 4); this.device.queue.submit([e.finish()]);
      await this.outRead.mapAsync(GPUMapMode.READ, 0, n * 4); const v = new Float32Array(this.outRead.getMappedRange(0, n * 4).slice(0)); this.outRead.unmap();
      return v;
    } finally { this.busy.o = false; }
  }
  /** Cp at each body vertex (lattice positions given at construction). */
  async surface() {
    if (this.busy.o) return null; this.busy.o = true;
    try {
      const n = this.nVerts, e = this._post(this.pSurf, this.bgSurf, n, { axis: 0, index: 0, q: 1 });
      e.copyBufferToBuffer(this.out, 0, this.outRead, 0, n * 4); this.device.queue.submit([e.finish()]);
      await this.outRead.mapAsync(GPUMapMode.READ, 0, n * 4); const v = new Float32Array(this.outRead.getMappedRange(0, n * 4).slice(0)); this.outRead.unmap();
      return v;
    } finally { this.busy.o = false; }
  }
  /** Moves the smoke particles dt lattice steps along the flow and returns their positions (w < 0: just reseeded). */
  async particles(dt) {
    if (this.busy.p) return null; this.busy.p = true;
    try {
      const e = this._post(this.pAdv, this.bgAdv, this.nPts, { axis: 0, index: 0, q: 0, dt });
      e.copyBufferToBuffer(this.pts, 0, this.ptsRead, 0, this.nPts * 16); this.device.queue.submit([e.finish()]);
      await this.ptsRead.mapAsync(GPUMapMode.READ); const v = new Float32Array(this.ptsRead.getMappedRange().slice(0)); this.ptsRead.unmap();
      return v;
    } finally { this.busy.p = false; }
  }
  destroy() { for (const b of [this.fA, this.fB, this.flagBuf, this.mac, this.frc, this.frcRead, this.par, this.parP, this.out, this.outRead, this.pts, this.ptsRead, this.verts]) b.destroy(); }
}
