"""Small mesh toolkit for the detailed vehicle models: primitives, smooth-by-angle normals and a GLB writer.

A model is a dict  part name -> list of (material, V, F, N).  Coordinates are the game's body frame in metres:
x forward from the centre of gravity, y up, z to the right (driver's side).
"""
import json, os, struct, subprocess, tempfile
import numpy as np

# name: (linear RGB, metallic, roughness, alpha, emissive or None)
MATS = {
    'paint': ((.33, .02, .025), .35, .32, 1, None), 'trim': ((.018, .019, .02), .0, .62, 1, None), 'plastic': ((.028, .029, .031), .0, .5, 1, None),
    'rubber': ((.012, .012, .013), .0, .85, 1, None), 'hose': ((.015, .015, .016), .0, .6, 1, None), 'glass': ((.03, .045, .045), .1, .05, .24, None),
    'chrome': ((.75, .76, .78), 1, .14, 1, None), 'lens': ((.85, .9, .93), .0, .05, .3, None), 'redlens': ((.45, .01, .01), .0, .15, .92, (.12, 0, 0)),
    'amber': ((.8, .28, .01), .0, .2, 1, None), 'interior': ((.075, .072, .07), .0, .9, 1, None), 'mirror': ((.7, .74, .78), 1, .04, 1, None),
    'alloy': ((.62, .64, .67), .9, .3, 1, None), 'tyre': ((.014, .014, .015), .0, .92, 1, None), 'disc': ((.4, .4, .41), .95, .35, 1, None),
    'black': ((.01, .01, .011), .0, .8, 1, None), 'inner': ((.2, .015, .018), .2, .55, 1, None), 'cast': ((.3, .31, .32), .6, .55, 1, None),
    'iron': ((.075, .078, .082), .5, .7, 1, None), 'steel': ((.42, .43, .45), .9, .35, 1, None), 'zinc': ((.5, .47, .36), .85, .4, 1, None),
    'heat': ((.17, .115, .085), .7, .65, 1, None), 'fins': ((.3, .31, .32), .8, .5, 1, None), 'bottle': ((.75, .76, .72), .0, .45, .72, None),
    'coolant': ((.02, .42, .1), .0, .3, .9, None), 'yellow': ((.8, .5, .02), .0, .5, 1, None), 'copper': ((.55, .2, .06), .8, .4, 1, None),
    'loom': ((.013, .013, .014), .0, .75, 1, None), 'redcable': ((.5, .015, .01), .0, .5, 1, None), 'bluecap': ((.02, .1, .45), .0, .5, 1, None),
    'label': ((.7, .7, .68), .0, .6, 1, None), 'plate': ((.75, .72, .3), .0, .5, 1, None), 'pcb': ((.35, .36, .37), .85, .45, 1, None), 'ground': ((.05, .05, .052), .3, .85, 1, None)}


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def crease(V, F, deg=38):
    """Corner normals: faces round a vertex that meet at less than deg share a normal. Returns split (V, F, N)."""
    V = np.asarray(V, float); F = np.asarray(F, int)
    fa = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ok = np.linalg.norm(fa, axis=1) > 1e-13; F = F[ok]; fa = fa[ok]; fn = norm(fa)
    k = np.round(V / 1e-5).astype(np.int64); _, wi = np.unique(k, axis=0, return_inverse=True); wi = wi.ravel(); W = wi[F]
    order = np.argsort(W.ravel(), kind='stable'); vs = W.ravel()[order]; fi = order // 3; st = np.r_[0, np.flatnonzero(np.diff(vs)) + 1, len(vs)]
    cn = np.zeros((len(F) * 3, 3)); c = np.cos(np.radians(deg))
    for a, b in zip(st[:-1], st[1:]):
        g = fi[a:b]; D = (fn[g] @ fn[g].T) > c; cn[order[a:b]] = D @ fa[g]
    cn = norm(cn); P = V[F].reshape(-1, 3)
    key = np.concatenate([np.round(P / 1e-5), np.round(cn * 200)], 1).astype(np.int64); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return P[i], inv.reshape(-1, 3), cn[i]


# ---------- primitives: each returns (V, F) ----------
def grid_faces(n, m, close_n=False, close_m=False):
    F = []
    for i in range(n if close_n else n - 1):
        for j in range(m if close_m else m - 1):
            a = i * m + j; b = ((i + 1) % n) * m + j; c = ((i + 1) % n) * m + (j + 1) % m; d = i * m + (j + 1) % m; F += [(a, b, c), (a, c, d)]
    return np.array(F)


def merge(*parts):
    Vs, Fs, o = [], [], 0
    for V, F in parts: Vs.append(np.asarray(V, float)); Fs.append(np.asarray(F, int) + o); o += len(V)
    return np.concatenate(Vs), np.concatenate(Fs)


def poly_tri(P):
    """Ear clipping of a simple 2D polygon (counter-clockwise result)."""
    P = np.asarray(P, float); n = len(P); idx = list(range(n)); A = 0.5 * sum(P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1] for i in range(n))
    if A < 0: idx.reverse()
    out = []; g = 0; cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    while len(idx) > 3 and g < 5000:
        g += 1; hit = False
        for k in range(len(idx)):
            i, j, l = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]; a, b, c = P[i], P[j], P[l]
            if cr(a, b, c) <= 1e-14: continue
            if any(cr(a, b, P[q]) >= 0 and cr(b, c, P[q]) >= 0 and cr(c, a, P[q]) >= 0 for q in idx if q not in (i, j, l)): continue
            out.append((i, j, l)); idx.pop(k); hit = True; break
        if not hit: idx.pop(0)
    out.append(tuple(idx)); return np.array(out)


def extrude(P, h, bevel=0.0):
    """2D outline (x, y) extruded along +z from 0 to h, with a chamfer."""
    P = np.asarray(P, float); n = len(P); A = 0.5 * sum(P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1] for i in range(n))
    if A < 0: P = P[::-1]
    T = poly_tri(P); rings = []
    if bevel > 0:
        e = norm(np.roll(P, -1, 0) - P); nr = np.stack([e[:, 1], -e[:, 0]], 1); m = norm(nr + np.roll(nr, 1, 0)); s = 1 / np.maximum(0.35, (m * nr).sum(1)); I = P - m * s[:, None] * bevel
        rings = [(I, 0), (P, bevel), (P, h - bevel), (I, h)]
    else: rings = [(P, 0), (P, h)]
    V = np.concatenate([np.c_[r, np.full(n, z)] for r, z in rings]); F = []
    for k in range(len(rings) - 1):
        for i in range(n): a = k * n + i; b = k * n + (i + 1) % n; F += [(a, b, b + n), (a, b + n, a + n)]
    F = np.concatenate([np.array(F), T[:, ::-1], T + (len(rings) - 1) * n]); return V, F


def rrect(w, h, r, n=4):
    P = []; r = min(r, w / 2 - 1e-5, h / 2 - 1e-5)
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(n + 1): a = np.radians(a0 + 90 * k / n); P.append((cx + r * np.cos(a), cy + r * np.sin(a)))
    return np.array(P)


def box(sx, sy, sz, r=0.004, bevel=None, n=2):
    """Rounded box centred at the origin; the four vertical (y) edges have radius r and the top and bottom a chamfer."""
    b = min(r, sy * .3) if bevel is None else bevel; V, F = extrude(rrect(sx, sz, r, n), sy, b); return np.stack([V[:, 0], V[:, 2] - sy / 2, -V[:, 1]], 1), F


def lathe(prof, n=24, axis='y'):
    """prof: (radius, height) pairs, closed at the ends when the radius is 0."""
    prof = np.asarray(prof, float); a = np.arange(n) / n * 2 * np.pi; V = np.concatenate([np.stack([r * np.cos(a), np.full(n, h), -r * np.sin(a)], 1) for r, h in prof])
    F = grid_faces(len(prof), n, close_m=True)[:, ::-1]
    if prof[-1][1] < prof[0][1]: F = F[:, ::-1]
    F = F[:, ::-1]; return turn(V, axis), F


def turn(V, axis):
    if axis == 'x': return np.stack([V[:, 1], -V[:, 0], V[:, 2]], 1)
    if axis == 'z': return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)
    return V


def cyl(r, h, n=20, axis='y', b=0.0015, r2=None):
    r2 = r if r2 is None else r2; b = min(b, h * .3, r * .5); return lathe([(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)], n, axis)


def bez(P, n=10):
    """Smooth centreline through the points (centripetal Catmull-Rom)."""
    P = np.asarray(P, float)
    if len(P) == 2: return P[0] + (P[1] - P[0]) * np.linspace(0, 1, 3)[:, None]
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1:i + 3]; t0 = 0; t1 = t0 + np.linalg.norm(p1 - p0) ** .5; t2 = t1 + np.linalg.norm(p2 - p1) ** .5; t3 = t2 + np.linalg.norm(p3 - p2) ** .5
        for t in np.linspace(t1, t2, n, endpoint=False):
            A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3; out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    out.append(P[-1]); return np.array(out)


def tube(P, r, n=12, seg=8, smooth=True, cap=True, scale=None):
    """Round tube along a path; r is one radius or a function of t in 0..1; scale=(a,b) flattens the section."""
    C = bez(P, seg) if smooth else np.asarray(P, float); m = len(C); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; t = L / L[-1]
    R = np.array([r(x) for x in t]) if callable(r) else np.full(m, r); T = norm(np.gradient(C, axis=0)); u = np.cross(T[0], [0, 1, 0]); u = u if np.linalg.norm(u) > .1 else np.cross(T[0], [1, 0, 0]); u = norm(u); V = []; a = np.arange(n) / n * 2 * np.pi; sa, sb = scale or (1, 1)
    for i in range(m):
        u = norm(u - T[i] * (u @ T[i])); w = np.cross(T[i], u); V.append(C[i] + R[i] * (sa * np.cos(a)[:, None] * u + sb * np.sin(a)[:, None] * w))
    F = grid_faces(m, n, close_m=True); V = np.concatenate(V)
    if cap:
        V = np.vstack([V, C[0], C[-1]]); o = (m - 1) * n; F = np.concatenate([F, [(m * n, i, (i + 1) % n) for i in range(n)], [(m * n + 1, o + (i + 1) % n, o + i) for i in range(n)]])
    return V, F[:, ::-1]


def torus(R, r, n=28, m=10, axis='y'):
    a = np.arange(n) / n * 2 * np.pi; b = np.arange(m) / m * 2 * np.pi; V = np.array([[(R + r * np.cos(q)) * np.cos(p), r * np.sin(q), -(R + r * np.cos(q)) * np.sin(p)] for p in a for q in b]); return turn(V, axis), grid_faces(n, m, True, True)[:, ::-1]


def rot(V, ax, deg):
    t = np.radians(deg); c, s = np.cos(t), np.sin(t); R = {'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax]; return np.asarray(V) @ np.array(R).T


def at(m, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=None):
    V, F = m; V = np.asarray(V, float)
    if s is not None: V = V * np.asarray(s); F = F[:, ::-1] if np.prod(np.broadcast_to(s, 3)) < 0 else F
    for ax, d in (('x', rx), ('y', ry), ('z', rz)):
        if d: V = rot(V, ax, d)
    return V + [x, y, z], F


def true_wheel(V, F, c):
    """Take out camber, toe and offset: turn the wheel so that its axle is exactly z, and put the axle through (c.x, c.y)."""
    a, b, d = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; w = np.linalg.norm(np.cross(b - a, d - a), axis=1); P = (a + b + d) / 3; m = (P * w[:, None]).sum(0) / w.sum(); Q = P - m
    ev, E = np.linalg.eigh((Q * w[:, None]).T @ Q); z = max(E.T, key=lambda e: abs(e[2])); z = z * np.sign(z[2]); x = norm(np.array([1., 0, 0]) - z * z[0]); y = np.cross(z, x); W = (V - m) @ np.array([x, y, z]).T
    r = np.hypot(W[:, 0], W[:, 1]); O = W[r > r.max() * .97]; k = np.linalg.lstsq(np.c_[2 * O[:, :2], np.ones(len(O))], (O[:, :2] ** 2).sum(1), rcond=None)[0]; W[:, :2] -= k[:2]
    return W + [c[0], c[1], m[2]], np.degrees(np.arccos(z[2]))


class Model:
    def __init__(self): self.parts = {}; self.meta = {}

    def add(self, part, mat, m, deg=38):
        V, F, N = crease(m[0], m[1], deg); self.parts.setdefault(part, []).append((mat, V, F, N)); return self

    def line(self, part, C): self.meta.setdefault(part, {}); self.lines = getattr(self, 'lines', {}); self.lines.setdefault(part, []).append(np.asarray(C))

    def raw(self, part, mat, V, F, N): self.parts.setdefault(part, []).append((mat, V, F, N))

    def tris(self): return sum(len(p[2]) for q in self.parts.values() for p in q)

    def save(self, path, mats=MATS, extras=None):
        nodes, meshes, accs, views, blob = [], [], [], [], bytearray(); ml = []; mi = {}

        def put(a, target, comp, typ, mm=False, normd=False):
            b = a.tobytes(); off = len(blob); blob.extend(b); blob.extend(b'\0' * (-len(blob) % 4)); v = dict(buffer=0, byteOffset=off, byteLength=len(b), target=target)
            if typ == 'VEC3' and comp == 5120: v['byteStride'] = 4
            views.append(v); q = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ)
            if normd: q['normalized'] = True
            if mm: q['min'] = [float(x) for x in a.min(0)]; q['max'] = [float(x) for x in a.max(0)]
            accs.append(q); return len(accs) - 1
        for name, L in self.parts.items():
            by = {}
            for m, V, F, N in L: by.setdefault(m, []).append((V, F, N))
            prims = []
            for m, G in by.items():
                o = 0; Vs, Fs, Ns = [], [], []
                for V, F, N in G: Vs.append(V); Fs.append(F + o); Ns.append(N); o += len(V)
                V = np.concatenate(Vs).astype(np.float32); F = np.concatenate(Fs); N = np.concatenate(Ns)
                if m not in mi:
                    c, me, ro, al, em = mats[m]; d = dict(name=m, pbrMetallicRoughness=dict(baseColorFactor=[*c, al], metallicFactor=me, roughnessFactor=ro), doubleSided=True)
                    if al < 1: d['alphaMode'] = 'BLEND'
                    if em: d['emissiveFactor'] = list(em)
                    mi[m] = len(ml); ml.append(d)
                nb = np.zeros((len(N), 4), np.int8); nb[:, :3] = np.round(norm(N) * 127); I = F.astype(np.uint16 if len(V) < 65535 else np.uint32).ravel()
                at_ = dict(POSITION=put(V, 34962, 5126, 'VEC3', True), NORMAL=put(nb, 34962, 5120, 'VEC3', normd=True))
                if name in getattr(self, 'lines', {}):   # place along the hose, 0 at its first end and 1 at its second
                    bd = np.full(len(V), 1e9); bt = np.zeros(len(V))
                    for C in self.lines[name]:
                        D = np.linalg.norm(V[:, None] - C[None], axis=2); k = D.argmin(1); d = D[np.arange(len(V)), k]; q = d < bd; bd[q] = d[q]; bt[q] = (k / (len(C) - 1))[q]
                    at_['TEXCOORD_0'] = put(np.stack([bt, bt * 0], 1).astype(np.float32), 34962, 5126, 'VEC2')
                prims.append(dict(attributes=at_, indices=put(I, 34963, 5123 if I.dtype == np.uint16 else 5125, 'SCALAR'), material=mi[m]))
            meshes.append(dict(name=name, primitives=prims)); nd = dict(name=name, mesh=len(meshes) - 1)
            if name in self.meta: nd['extras'] = self.meta[name]
            nodes.append(nd)
        J = dict(asset=dict(version='2.0', generator='Proving Ground tools/vy', extras=extras or {}), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views, materials=ml, buffers=[dict(byteLength=len(blob))], extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
        js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))


def qem(V, F, target, err=0.002):
    exe = '/tmp/qem'
    if not os.path.exists(exe): subprocess.check_call(['g++', '-O3', '-o', exe, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'qem.cpp')])
    with tempfile.TemporaryDirectory() as d:
        with open(d + '/i', 'wb') as f: f.write(np.array([len(V), len(F)], np.int32).tobytes() + np.asarray(V, np.float64).tobytes() + np.asarray(F, np.int32).tobytes())
        subprocess.check_call([exe, d + '/i', d + '/o', str(target), str(err)]); b = open(d + '/o', 'rb').read()
    nv, nf = np.frombuffer(b, np.int32, 2); return np.frombuffer(b, np.float64, nv * 3, 8).reshape(-1, 3).copy(), np.frombuffer(b, np.int32, nf * 3, 8 + nv * 24).reshape(-1, 3).copy()
