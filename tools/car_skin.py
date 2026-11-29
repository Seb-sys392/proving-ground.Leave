"""Car skins measured from reference models.

The reference glTF files are measured, not copied: each body is sliced into stations along its length, the outline at each
height is taken from the slice, mirrors and other small features are filtered out, and a new shell is lofted through those
numbers. Each vertex is classed (paint, glass, trim, lights) by the nearest reference surface. The result is scaled so its wheel
centres land on the game car's wheel centres, then written as a GLB (no Blender needed).

Usage: python3 tools/car_skin.py <reference folder> <output folder>
References used (credit): Porsche 911 GT3 R by Ddiaz Design (CC BY-NC-SA 4.0, measured only); Holden Adventra LX6 (VZ) by
Nieve5677 (CC BY 4.0). Both on Sketchfab.
"""
import sys, os, json, struct, math
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def load_glb(path):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + n]); off = 20 + n
    bl = struct.unpack('<I', d[off:off + 4])[0]; B = d[off + 8:off + 8 + bl]

    def acc(i):
        a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]
        o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', 0); it = np.dtype(t).itemsize * c
        if st and st != it:
            raw = np.frombuffer(B, dtype=np.uint8, count=st * (a['count'] - 1) + it, offset=o)
            return np.lib.stride_tricks.as_strided(raw, shape=(a['count'], it), strides=(st, 1)).copy().view(t).reshape(a['count'], c)
        return np.frombuffer(B, dtype=t, count=a['count'] * c, offset=o).reshape(a['count'], c)

    def mat(nd):
        if 'matrix' in nd: return np.array(nd['matrix']).reshape(4, 4).T
        T = np.eye(4); T[:3, 3] = nd.get('translation', [0, 0, 0]); x, y, z, w = nd.get('rotation', [0, 0, 0, 1])
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        M = np.eye(4); M[:3, :3] = R; return T @ M @ np.diag(list(nd.get('scale', [1, 1, 1])) + [1])
    out = []

    def walk(i, P):
        nd = J['nodes'][i]; M = P @ mat(nd)
        if 'mesh' in nd:
            for pr in J['meshes'][nd['mesh']]['primitives']:
                if pr.get('mode', 4) != 4: continue
                v = acc(pr['attributes']['POSITION']).astype(np.float64); v = (M[:3, :3] @ v.T).T + M[:3, 3]
                idx = acc(pr['indices']).ravel() if 'indices' in pr else np.arange(len(v))
                mi = pr.get('material'); out.append(dict(node=nd.get('name', ''), mat=J['materials'][mi].get('name', '') if mi is not None else '', tri=v[idx.reshape(-1, 3)]))
        for c in nd.get('children', []): walk(c, M)
    for r in J['scenes'][J.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    return out


# ---- per car: reference file, axes, how materials map to our classes, the game car's wheel centres ----
def cls_porsche(m, x, front):
    m = m.lower()
    if 'carbon' in m: return 'carbon'
    if 'wheel' in m or 'calliper' in m or 'caliper' in m or 'interior' in m or 'seatbelt' in m or 'textured' in m: return None
    if 'red_glass' in m: return 'tail'
    if 'light' in m: return 'head' if front else 'tail'
    if 'window' in m: return 'glass'
    if 'paint' in m or 'coloured' in m or 'badge' in m: return 'paint'
    return 'trim'


def cls_adventra(m, x, front):
    m = m.lower()
    if m in ('tire', 'brakedisk', 'interior'): return None
    if m in ('windowglass', 'mirror'): return 'glass'
    if m == 'clearglass': return 'head' if front else 'tail'
    if m == 'redglass': return 'tail'
    if m == 'orangeglass': return 'ind'
    if m == 'carpaint': return 'paint'
    if m == 'chrome': return 'chrome'
    return 'trim'


CARS = {
    'gt3': dict(file='2023_porsche_911_gt3_r_rennsport.glb', up=1, fwd=2, lat=0, wheel=lambda m: 'wheel1a' in m.lower(),
                cls=cls_porsche, game=dict(xF=1.5224, xR=-0.9376, h=0.44, rt=0.36, track=1.595, tyre_w=0.27),
                # the race car's wing is merged into its body mesh: cut it out by a box (reference units) and build our own
                wingbox=lambda P: (P[:, 1] > 0.0096) & (P[:, 2] < -0.0183)),
    'vy': dict(file='holden_adventra_lx6_vz_2005.glb', up=2, fwd=1, lat=0, wheel=lambda m: m.lower() == 'tire', cls=cls_adventra,
               game=dict(xF=1.3738, xR=-1.5662, h=0.56, rt=0.33, track=1.575, tyre_w=0.23), wingbox=None, paint_cladding=True),
}

MATS = {   # base colour (linear), metallic, roughness, emissive, alpha
    'paint': ([0.5, 0.5, 0.5], 0.5, 0.3, None, 1), 'glass': ([0.02, 0.025, 0.03], 0.6, 0.05, None, 1),
    'trim': ([0.03, 0.032, 0.035], 0.3, 0.55, None, 1), 'chrome': ([0.75, 0.77, 0.8], 1.0, 0.12, None, 1),
    'head': ([0.85, 0.88, 0.92], 0.2, 0.1, [0.5, 0.52, 0.55], 1), 'tail': ([0.5, 0.01, 0.01], 0.1, 0.2, [0.35, 0.0, 0.0], 1),
    'ind': ([0.9, 0.35, 0.02], 0.1, 0.2, [0.3, 0.1, 0.0], 1),
}


def measure(key, ref_dir):
    C = CARS[key]; P = load_glb(os.path.join(ref_dir, C['file']))
    up, fwd, lat = C['up'], C['fwd'], C['lat']
    allv = np.concatenate([p['tri'].reshape(-1, 3) for p in P])
    # front: the end the red tail-lights are not at
    tails = [p['tri'].reshape(-1, 3) for p in P if 'red' in p['mat'].lower()]
    fs = -np.sign(np.concatenate(tails)[:, fwd].mean() - allv[:, fwd].mean()) if tails else 1.0
    canon = lambda v: np.stack([fs * v[..., fwd], v[..., up], v[..., lat]], -1)
    W = np.concatenate([canon(p['tri'].reshape(-1, 3)) for p in P if C['wheel'](p['mat'])])
    mid = (W[:, 0].min() + W[:, 0].max()) / 2
    Fw, Rw = W[W[:, 0] > mid], W[W[:, 0] <= mid]
    xf, xr = (Fw[:, 0].min() + Fw[:, 0].max()) / 2, (Rw[:, 0].min() + Rw[:, 0].max()) / 2
    yc = (Fw[:, 1].min() + Fw[:, 1].max()) / 2; rr = (Fw[:, 1].max() - Fw[:, 1].min()) / 2
    zr = Fw[Fw[:, 2] > 0, 2]; track = (zr.min() + zr.max())  # centre-to-centre
    g = C['game']; s = (g['xF'] - g['xR']) / (xf - xr); kz = g['track'] / track
    to_game = lambda q: np.stack([(q[..., 0] - xf) * s + g['xF'], (q[..., 1] - yc) * s + (g['rt'] - g['h']), q[..., 2] * kz], -1)
    info = dict(scale=s, kz=kz, wheelbase_ref=float(xf - xr), track_ref=float(track), tyre_r_ref=float(rr))
    tris, cls, wing = [], [], []
    for p in P:
        T = canon(p['tri'])
        cen = T.mean(1); front = cen[:, 0] > (xf + xr) / 2
        inw = np.zeros(len(T), bool)
        for xa in (xf, xr):
            inw |= (np.hypot(cen[:, 0] - xa, cen[:, 1] - yc) < rr * 1.04) & (np.abs(cen[:, 2]) > track / 2 - 0.62 * (track * 0.17))
        T = T[~inw]; cen = cen[~inw]; front = front[~inw]
        if not len(T): continue
        c0 = C['cls'](p['mat'], 0, True)
        if c0 is None and C['cls'](p['mat'], 0, False) is None: continue
        G = to_game(T)
        if C['wingbox'] is not None:
            raw = p['tri'][~inw].reshape(-1, 3); wb = C['wingbox'](raw).reshape(-1, 3).any(1)
            if wb.any(): wing.append(G[wb]); G = G[~wb]; front = front[~wb]
        lab = np.where(front, C['cls'](p['mat'], 0, True), C['cls'](p['mat'], 0, False))
        tris.append(G); cls.append(lab)
    info['game'] = g; info['opts'] = {k: C.get(k) for k in ('paint_cladding',)}
    return np.concatenate(tris), np.concatenate(cls), (np.concatenate(wing) if wing else None), info


def sections(T, L, ns=220, nk=72):
    """Outline of the body at ns stations along x: for nk heights, the outermost |z|; plus bottom and top. Also classes."""
    xmin, xmax = T[:, :, 0].min(), T[:, :, 0].max(); X = np.linspace(xmax - 0.004, xmin + 0.004, ns)
    tx0, tx1 = T[:, :, 0].min(1), T[:, :, 0].max(1)
    out = []
    for xs in X:
        sel = (tx0 <= xs) & (tx1 >= xs); A = T[sel]; lab = L[sel]
        d = A[:, :, 0] - xs; pts, pl = [], []
        for a, b in ((0, 1), (1, 2), (2, 0)):
            m = d[:, a] * d[:, b] < 0
            t = d[m, a] / (d[m, a] - d[m, b]); p = A[m, a] + (A[m, b] - A[m, a]) * t[:, None]; pts.append(p[:, 1:]); pl.append(lab[m])
        Q = np.concatenate(pts); Ql = np.concatenate(pl); Q[:, 1] = np.abs(Q[:, 1])
        out.append((xs, Q, Ql))
    return out


def loft(secs, nk=72, med=13, game=None):
    ns = len(secs); B = np.zeros(ns); Tp = np.zeros(ns); Wd = np.full((ns, nk), np.nan)
    for i, (xs, Q, _) in enumerate(secs):
        if len(Q) < 4: B[i] = Tp[i] = np.nan; continue
        B[i], Tp[i] = Q[:, 0].min(), Q[:, 0].max()
    ok = ~np.isnan(B); idx = np.arange(ns)
    B = np.interp(idx, idx[ok], B[ok]); Tp = np.interp(idx, idx[ok], Tp[ok])
    # heights: denser near the roof and the floor
    U = 0.5 - 0.5 * np.cos(np.pi * np.linspace(0, 1, nk))
    for i, (xs, Q, _) in enumerate(secs):
        if len(Q) < 4: continue
        Y = B[i] + U * (Tp[i] - B[i]); dh = max(0.012, 0.8 * (Tp[i] - B[i]) / nk)
        for k, y in enumerate(Y):
            m = np.abs(Q[:, 0] - y) < dh
            if m.any(): Wd[i, k] = Q[m, 1].max()
        good = ~np.isnan(Wd[i])
        if good.any(): Wd[i] = np.interp(np.arange(nk), np.arange(nk)[good], Wd[i, good])
    for k in range(nk):
        good = ~np.isnan(Wd[:, k]); Wd[:, k] = np.interp(idx, idx[good], Wd[good, k]) if good.any() else 0
    # mirrors, aerials and other short features: a running median along the car, then a light blur
    def runmed(a, w):
        h = w // 2; p = np.pad(a, (h, h), mode='edge'); return np.array([np.median(p[i:i + w]) for i in range(len(a))])
    def blur(a):
        p = np.pad(a, (1, 1), mode='edge'); return 0.25 * p[:-2] + 0.5 * p[1:-1] + 0.25 * p[2:]
    for k in range(nk): Wd[:, k] = blur(blur(runmed(Wd[:, k], med)))
    for i in range(ns): Wd[i] = blur(Wd[i])   # and a touch across the heights
    B, Tp = blur(runmed(B, 5)), blur(runmed(Tp, 5))
    if game:
        zin = game['track'] / 2 - game['tyre_w'] / 2 - 0.035; ra = game['rt'] + 0.05; yw = game['rt'] - game['h']
        for i, (xs, Q, _) in enumerate(secs):
            for xa in (game['xF'], game['xR']):
                dx = xs - xa
                if abs(dx) >= ra: continue
                ytop = yw + math.sqrt(ra * ra - dx * dx)
                Y = B[i] + U * (Tp[i] - B[i])
                for k in range(nk):
                    if Y[k] < ytop: Wd[i, k] = min(Wd[i, k], zin + (0.02 if Y[k] > ytop - 0.03 else 0))
                if B[i] < yw - 0.05: B[i] = max(B[i], min(ytop - 0.02, yw + 0.12))   # no floor under the tyre
    return B, Tp, Wd, U


def build_mesh(secs, B, Tp, Wd, U, opts=None):
    ns, nk = Wd.shape; V, Lb = [], []
    ring_n = 2 * nk + 2
    for i, (xs, Q, Ql) in enumerate(secs):
        Y = B[i] + U * (Tp[i] - B[i]); right = [(Wd[i, k], Y[k]) for k in range(nk)]
        ring = [(0.0, B[i])] + right + [(0.0, Tp[i])] + [(-w, y) for (w, y) in reversed(right)]
        # class of each ring vertex: the nearest measured point at this station
        labs = []
        for (z, y) in ring:
            if len(Q):
                # majority of the measured points near the vertex (the outer surface wins: points far inside don't count)
                d = (Q[:, 0] - y) ** 2 + (Q[:, 1] - abs(z)) ** 2; r2 = max(d.min() * 4, 0.03 ** 2); near = Ql[d <= r2]
                vals, cnt = np.unique(near, return_counts=True); lab = vals[np.argmax(cnt)]
                # lamps are small: any lamp surface within 2.5 cm wins
                dl = d <= 0.025 ** 2
                for lamp in ('tail', 'head', 'ind'):
                    if (dl & (Ql == lamp)).any(): lab = lamp; break
                if lab == 'head' and abs(z) < 0.28 * max(1e-6, Wd[i].max()): lab = 'paint'   # headlamps sit at the corners
                labs.append(lab)
            else: labs.append('paint')
        for (z, y), l in zip(ring, labs): V.append((xs, y, z)); Lb.append(l)
    V = np.array(V); Lb = np.array(Lb, dtype=object)
    # clean up single-vertex speckles: a vertex takes its ring neighbours' class if both agree
    Lr = Lb.reshape(ns, ring_n)
    for _ in range(4):
        Ln = Lr.copy()
        for i in range(1, ns - 1):
            for j in range(ring_n):
                votes = {}
                for di in (-1, 0, 1):
                    for dj in (-1, 0, 1):
                        if di or dj: v = Lr[i + di, (j + dj) % ring_n]; votes[v] = votes.get(v, 0) + 1
                best = max(votes, key=votes.get)
                if votes[best] >= 5 and best != Lr[i, j]: Ln[i, j] = best
        Lr = Ln
    Lb = Lr.ravel()
    Lr2 = Lb.reshape(ns, ring_n); Vr = V.reshape(ns, ring_n, 3)
    for i in range(ns):   # the roof is body colour (roof rails and racks read as dark otherwise)
        top = Tp[i]; Lr2[i][(Vr[i, :, 1] > top - 0.07) & (Lr2[i] == 'trim')] = 'paint'
    if opts and opts.get('paint_cladding'):   # bumpers and side cladding painted; a dark band low down stays
        bot = np.percentile(V[:, 1], 1); Lr2[(Lr2 == 'trim') & (Vr[:, :, 1] > bot + 0.17) & (Vr[:, :, 1] < bot + 0.72) & ~((Vr[:, :, 0] > Vr[:, :, 0].max() - 0.35) & (np.abs(Vr[:, :, 2]) < 0.45))] = 'paint'
    Lb = Lr2.ravel()
    if (Lb == 'carbon').any():
        ylow = np.percentile(V[:, 1], 2) + 0.24
        Lb = np.where((Lb == 'carbon') & (V[:, 1] < ylow), 'trim', np.where(Lb == 'carbon', 'paint', Lb))
    F, FL = [], []
    pri = {'carbon': 1, 'glass': 5, 'head': 4, 'tail': 4, 'ind': 4, 'chrome': 2, 'trim': 1, 'paint': 3}
    for i in range(ns - 1):
        for j in range(ring_n):
            a, b = i * ring_n + j, i * ring_n + (j + 1) % ring_n; c, d = b + ring_n, a + ring_n
            q = [Lb[a], Lb[b], Lb[c], Lb[d]]; cnt = {}
            for v in q: cnt[v] = cnt.get(v, 0) + 1
            l = max(cnt, key=lambda v: (cnt[v], pri.get(v, 0)))
            F.append((a, b, c)); F.append((a, c, d)); FL += [l, l]
    # lamps only where the surface faces forward (head) or back (tail): their glass does not run over the bonnet or the deck
    zmax = np.abs(V[:, 2]).max(); Fa = np.array(F); fn = np.cross(V[Fa[:, 1]] - V[Fa[:, 0]], V[Fa[:, 2]] - V[Fa[:, 0]]); fn /= np.maximum(1e-12, np.linalg.norm(fn, axis=1))[:, None]
    for n_, l in enumerate(FL):
        if l == 'head' and (fn[n_, 0] < 0.3 or abs(V[Fa[n_, 0], 2]) < 0.3 * zmax): FL[n_] = 'paint'
        elif l == 'tail' and fn[n_, 0] > -0.3: FL[n_] = 'paint'
    # nose and tail caps
    for i, rev in ((0, True), (ns - 1, False)):
        ctr = len(V); V = np.vstack([V, V[i * ring_n:(i + 1) * ring_n].mean(0)]); Lb = np.append(Lb, 'trim')
        for j in range(ring_n):
            a, b = i * ring_n + j, i * ring_n + (j + 1) % ring_n
            F.append((ctr, b, a) if rev else (ctr, a, b)); FL.append(Lb[a])
    return V, np.array(F), np.array(FL, dtype=object)


def wing_mesh(W, xs_deck):
    """A swan-neck rear wing sized from the reference wing points: an airfoil plate, end plates and two struts."""
    P = W.reshape(-1, 3); x0, x1 = P[:, 0].min(), P[:, 0].max(); top = P[:, 1].max(); span = np.percentile(np.abs(P[:, 2]), 99)
    chord = min(0.42, (x1 - x0) * 0.75); le = x0 + chord; y = top - 0.03; V, F = [], []

    def box(c, s):   # axis-aligned box
        b = len(V)
        for dx in (-1, 1):
            for dy in (-1, 1):
                for dz in (-1, 1): V.append((c[0] + dx * s[0], c[1] + dy * s[1], c[2] + dz * s[2]))
        for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            F.append((b + q[0], b + q[1], b + q[2])); F.append((b + q[0], b + q[2], b + q[3]))
    # plate: an 11 % thick cambered section as a lofted ring across the span
    n = 16; ring = []
    for k in range(n):
        t = k / (n - 1); xc = 0.5 - 0.5 * math.cos(math.pi * t); th = 0.6 * 0.11 * (0.2969 * math.sqrt(xc) - 0.126 * xc - 0.3516 * xc ** 2 + 0.2843 * xc ** 3 - 0.1036 * xc ** 4)
        cam = 0.06 * math.sin(math.pi * xc); ring.append((le - xc * chord, y - cam * chord + th * chord))
    for k in range(n - 2, 0, -1):
        t = k / (n - 1); xc = 0.5 - 0.5 * math.cos(math.pi * t); th = 0.6 * 0.11 * (0.2969 * math.sqrt(xc) - 0.126 * xc - 0.3516 * xc ** 2 + 0.2843 * xc ** 3 - 0.1036 * xc ** 4)
        cam = 0.06 * math.sin(math.pi * xc); ring.append((le - xc * chord, y - cam * chord - th * chord))
    m = len(ring); b0 = len(V)
    for z in (-span, span):
        for (x, yy) in ring: V.append((x, yy, z))
    for j in range(m):
        a, b = b0 + j, b0 + (j + 1) % m; F.append((a, b, b + m)); F.append((a, b + m, a + m))
    for side, base in ((-1, b0), (1, b0 + m)):
        c = len(V); V.append((le - chord / 2, y, side * span))
        for j in range(m): F.append((c, base + j, base + (j + 1) % m) if side > 0 else (c, base + (j + 1) % m, base + j))
    for s_ in (-1, 1):
        box((le - chord * 0.55, y - 0.02, s_ * (span + 0.004)), (chord * 0.62, 0.12, 0.004))      # end plate
        sx = le - chord * 0.45; box((sx, (y + xs_deck) / 2 + 0.04, s_ * span * 0.42), (0.05, (y - xs_deck) / 2 + 0.02, 0.008))   # swan neck
    return np.array(V), np.array(F)


def write_glb(path, parts):
    """parts: list of (name, material key, V (n,3), F (m,3)). Smooth normals per part."""
    nodes, meshes, accs, views, blob = [], [], [], [], bytearray()
    mats = []; mi = {}

    def add(arr, target, comp, typ, minmax=False):
        nonlocal blob
        b = arr.tobytes(); off = len(blob); blob += b; blob += b'\0' * ((4 - len(blob) % 4) % 4)
        views.append(dict(buffer=0, byteOffset=off, byteLength=len(b), target=target))
        a = dict(bufferView=len(views) - 1, componentType=comp, count=len(arr), type=typ)
        if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    for name, mk, V, F in parts:
        if not len(F): continue
        if mk not in mi:
            c, me, ro, em, al = MATS[mk]; m = dict(name=mk, pbrMetallicRoughness=dict(baseColorFactor=list(c) + [al], metallicFactor=me, roughnessFactor=ro), doubleSided=True)
            if em: m['emissiveFactor'] = em
            mi[mk] = len(mats); mats.append(m)
        used = np.unique(F); remap = -np.ones(len(V), int); remap[used] = np.arange(len(used))
        Vv = V[used].astype(np.float32); Ff = remap[F].astype(np.uint32)
        N = np.zeros_like(Vv); fn = np.cross(Vv[Ff[:, 1]] - Vv[Ff[:, 0]], Vv[Ff[:, 2]] - Vv[Ff[:, 0]])
        for k in range(3): np.add.at(N, Ff[:, k], fn)
        N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]
        pa = add(Vv, 34962, 5126, 'VEC3', True); na = add(N.astype(np.float32), 34962, 5126, 'VEC3'); ia = add(Ff.ravel(), 34963, 5125, 'SCALAR')
        meshes.append(dict(name=name, primitives=[dict(attributes=dict(POSITION=pa, NORMAL=na), indices=ia, material=mi[mk])]))
        nodes.append(dict(name=name, mesh=len(meshes) - 1))
    J = dict(asset=dict(version='2.0', generator='Proving Ground car_skin.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))],
             nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views, materials=mats, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(bytes(blob))


def smooth_normals_split(V, F, FL):
    """Splits the shell into one part per class; vertices on class borders are shared positions, so the shading stays smooth."""
    parts = []
    for k in sorted(set(FL)):
        parts.append(('skin_' + k, k, V, F[FL == k]))
    return parts


def build(key, ref_dir, out_dir):
    T, L, Wg, info = measure(key, ref_dir)
    secs = sections(T, L)
    B, Tp, Wd, U = loft(secs, game=info['game'])
    V, F, FL = build_mesh(secs, B, Tp, Wd, U, info['opts'])
    parts = smooth_normals_split(V, F, FL)
    if Wg is not None and len(Wg):
        deck = float(np.median([B[i] + 0 for i in range(len(B))]))
        xs = np.array([s[0] for s in secs]); P = Wg.reshape(-1, 3); xw = P[:, 0].mean(); i = int(np.argmin(np.abs(xs - xw)))
        Wv, Wf = wing_mesh(Wg, float(Tp[i]))
        parts.append(('skin_wing', 'trim', Wv, Wf))
    os.makedirs(out_dir, exist_ok=True); write_glb(os.path.join(out_dir, key + '.glb'), parts)
    info.update(verts=int(len(V)), tris=int(len(F)), length=float(V[:, 0].max() - V[:, 0].min()), width=float(2 * V[:, 2].max()), height=float(V[:, 1].max() - V[:, 1].min()),
                classes={k: int((FL == k).sum()) for k in set(FL)})
    return info


if __name__ == '__main__':
    ref, out = sys.argv[1], sys.argv[2]; idx = {}
    for k in (sys.argv[3:] or CARS.keys()):
        info = build(k, ref, out); idx[k] = True; print(k, json.dumps(info))
    p = os.path.join(out, 'index.json'); old = json.load(open(p)) if os.path.exists(p) else {}
    old.update(idx); json.dump(old, open(p, 'w'))
