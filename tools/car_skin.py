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
                wingbox=lambda P: (P[:, 1] > 0.0096) & (P[:, 2] < -0.0183), ns=300, nj=73, smooth=2, glass_close=2, lowpoly=True, med=9),
    'vy': dict(file='holden_adventra_lx6_vz_2005.glb', up=2, fwd=1, lat=0, wheel=lambda m: m.lower() == 'tire', cls=cls_adventra,
               game=dict(xF=1.3738, xR=-1.5662, h=0.56, rt=0.33, track=1.575, tyre_w=0.23), wingbox=None, paint_cladding=True, body_dy=-0.05, lowpoly=True, med=7),
}

MATS = {   # base colour (linear), metallic, roughness, emissive, alpha
    'paint': ([0.5, 0.5, 0.5], 0.15, 0.5, None, 1), 'glass': ([0.02, 0.025, 0.03], 0.6, 0.05, None, 1),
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
    # reference → game, as a matrix (for side-by-side checks): x = (fs·r[fwd] − xf)·s + xF, y = (r[up] − yc)·s + (rt − h), z = r[lat]·kz
    M = np.zeros((4, 4)); M[0, fwd] = fs * s; M[0, 3] = -xf * s + g['xF']; M[1, up] = s; M[1, 3] = -yc * s + (g['rt'] - g['h']); M[2, lat] = kz; M[3, 3] = 1
    info['ref_matrix'] = M.tolist()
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
        G = to_game(T); G[..., 1] += C.get('body_dy', 0.0)
        if C['wingbox'] is not None:
            raw = p['tri'][~inw].reshape(-1, 3); wb = C['wingbox'](raw).reshape(-1, 3).any(1)
            if wb.any(): wing.append(G[wb]); G = G[~wb]; front = front[~wb]
        lab = np.where(front, C['cls'](p['mat'], 0, True), C['cls'](p['mat'], 0, False))
        tris.append(G); cls.append(lab)
    info['game'] = g; info['opts'] = {k: C.get(k) for k in ('paint_cladding', 'glass_close', 'lowpoly')}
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


def rings_polar(secs, nj=49, med=13, smooth=1, game=None):
    med = int(med)
    """Each section traced all the way round its centre: for each direction, the outermost measured point. Directions are spread
    on an ellipse of the section's own width and height, so the spacing is even on a wide, low car. Returns points (ns, ring, 3)."""
    ns = len(secs); Bc = np.full(ns, np.nan); Tc = np.full(ns, np.nan); Wc = np.full(ns, np.nan)
    for i, (xs, Q, _) in enumerate(secs):
        if len(Q) >= 6: Bc[i], Tc[i] = np.percentile(Q[:, 0], 0.5), np.percentile(Q[:, 0], 99.5); Wc[i] = np.percentile(Q[:, 1], 99)
    idx = np.arange(ns); ok = ~np.isnan(Bc)
    Bc, Tc, Wc = [np.interp(idx, idx[ok], a[ok]) for a in (Bc, Tc, Wc)]
    def runmed(a, w):
        h = w // 2; p = np.pad(a, (h, h), mode='edge'); return np.array([np.median(p[k:k + w]) for k in range(len(a))])
    def blur(a):
        p = np.pad(a, (1, 1), mode='edge'); return 0.25 * p[:-2] + 0.5 * p[1:-1] + 0.25 * p[2:]
    Bc, Tc, Wc = [blur(runmed(a, 7)) for a in (Bc, Tc, Wc)]
    yc = (Bc + Tc) / 2; h0 = np.maximum(0.02, (Tc - Bc) / 2); w0 = np.maximum(0.02, Wc)
    T = -np.pi / 2 + np.pi * np.arange(nj) / (nj - 1); R = np.full((ns, nj), np.nan)
    for i, (xs, Q, _) in enumerate(secs):
        if len(Q) < 6: continue
        pz = Q[:, 1] / w0[i]; py = (Q[:, 0] - yc[i]) / h0[i]; psi = np.arctan2(py, pz); r = np.hypot(pz, py)
        for jj, t in enumerate(T):
            m = np.abs(psi - t) < 0.75 * np.pi / (nj - 1)
            if m.any(): R[i, jj] = r[m].max()
        good = ~np.isnan(R[i])
        if good.any(): R[i] = np.interp(np.arange(nj), np.arange(nj)[good], R[i, good])
    for jj in range(nj):
        good = ~np.isnan(R[:, jj]); R[:, jj] = np.interp(idx, idx[good], R[good, jj]) if good.any() else 1
        R[:, jj] = runmed(R[:, jj], med)
        for _ in range(2 * smooth): R[:, jj] = blur(R[:, jj])
    for i in range(ns):
        for _ in range(smooth): R[i] = blur(R[i])
    Z = R * w0[:, None] * np.cos(T)[None]; Y = yc[:, None] + R * h0[:, None] * np.sin(T)[None]
    # wheel arches: inside the circle round each game wheel the body steps in behind the tyre
    X = np.array([s_[0] for s_ in secs])
    if game:
        zin = game['track'] / 2 - game['tyre_w'] / 2 - 0.035; ra = game['rt'] + 0.05; yw = game['rt'] - game['h']
        for xa in (game['xF'], game['xR']):
            dx = X - xa; inr = np.abs(dx) < ra
            ytop = np.where(inr, yw + np.sqrt(np.maximum(0, ra * ra - dx * dx)), -1e9)[:, None]
            m = (Y < ytop) & (Z > zin); Z = np.where(m, zin, Z)
    right = np.stack([np.repeat(X[:, None], nj, 1), Y, Z], -1)
    left = right[:, -2:0:-1].copy(); left[..., 2] *= -1
    return np.concatenate([right, left], 1), Tc


def build_mesh(secs, P0, Tp, opts=None):
    ns, ring_n, _ = P0.shape; V = P0.reshape(-1, 3); Lb = []
    for i, (xs, Q, Ql) in enumerate(secs):
        for j in range(ring_n):
            z, y = P0[i, j, 2], P0[i, j, 1]
            if len(Q):
                d = (Q[:, 0] - y) ** 2 + (Q[:, 1] - abs(z)) ** 2; r2 = max(d.min() * 4, 0.03 ** 2); near = Ql[d <= r2]
                vals, cnt = np.unique(near, return_counts=True); lab = vals[np.argmax(cnt)]
                dl = d <= 0.025 ** 2
                for lamp in ('tail', 'head', 'ind'):
                    if (dl & (Ql == lamp)).any(): lab = lamp; break
                Lb.append(lab)
            else: Lb.append('paint')
    Lb = np.array(Lb, dtype=object)
    from scipy import ndimage
    Lr = Lb.reshape(ns, ring_n).copy(); Vr = P0
    # rules on the raw classes: roof in body colour, optional painted cladding, carbon dark only low down
    for i in range(ns): Lr[i][(Vr[i, :, 1] > Tp[i] - 0.07) & (Lr[i] == 'trim')] = 'paint'
    if opts and opts.get('paint_cladding'):
        bot = np.percentile(V[:, 1], 1); Lr[(Lr == 'trim') & (Vr[:, :, 1] > bot + 0.17) & (Vr[:, :, 1] < bot + 0.72) & ~((Vr[:, :, 0] > Vr[:, :, 0].max() - 0.35) & (np.abs(Vr[:, :, 2]) < 0.45))] = 'paint'
    if (Lr == 'carbon').any():
        ylow = np.percentile(V[:, 1], 2) + 0.24; Lr = np.where((Lr == 'carbon') & (Vr[:, :, 1] < ylow), 'trim', np.where(Lr == 'carbon', 'paint', Lr))
    # lamps only where the surface faces forward (head) or back (tail), headlamps only at the corners
    di = np.gradient(Vr, axis=0); dj = (np.roll(Vr, -1, 1) - np.roll(Vr, 1, 1)) / 2
    Nv = np.cross(dj, di); Nv /= np.maximum(1e-12, np.linalg.norm(Nv, axis=2))[:, :, None]
    out = np.einsum('ijk,ijk->ij', Nv, Vr - Vr.mean(1, keepdims=True)); Nv[out < 0] *= -1
    zmax = np.abs(V[:, 2]).max()
    Lr[(Lr == 'head') & ((Nv[:, :, 0] < 0.3) | (np.abs(Vr[:, :, 2]) < 0.3 * zmax))] = 'paint'
    Lr[(Lr == 'tail') & (Nv[:, :, 0] > -0.3)] = 'paint'
    # each class as a smooth field over the (station, ring) grid: blurring removes speckles and rounds the outlines
    classes = sorted(set(Lr.ravel()))
    if 'glass' in classes:   # windows are whole: close small gaps (a wiper or a badge in the measurements)
        it = (opts or {}).get('glass_close', 0); g = Lr == 'glass'
        if it: g = ndimage.binary_closing(g, structure=np.ones((3, 3)), iterations=it)
        g = ndimage.binary_fill_holes(g)
        Lr[g & (Lr != 'glass') & np.isin(Lr, ['paint', 'trim'])] = 'glass'
    sig = {'glass': (2.2, 1.6), 'head': (1.6, 1.2), 'tail': (1.4, 1.0), 'ind': (1.0, 1.0)}
    Mk = {c: ndimage.gaussian_filter((Lr == c).astype(float), sig.get(c, (1.4, 1.1)), mode=('nearest', 'wrap')) for c in classes}
    pri = {'glass': 0.06, 'head': 0.05, 'tail': 0.05, 'ind': 0.05, 'paint': 0.02, 'chrome': 0.0, 'trim': 0.0}
    S = np.stack([Mk[c] + pri.get(c, 0) for c in classes])          # small bias so ties go to glass and lamps
    best = np.argmax(S, 0)
    if opts and opts.get('lowpoly'): return lowpoly(P0, S, classes, best, Tp, (opts or {}).get('game'))
    # outlines: vertices on the edge of glass or a lamp slide onto the smooth 0.5 line of that class (sub-cell accuracy)
    P = Vr.copy(); Pn = Vr.copy()
    def interp(fi, fj):
        i0 = np.clip(np.floor(fi).astype(int), 0, ns - 2); ti = np.clip(fi - i0, 0, 1); j0 = np.floor(fj).astype(int); tj = fj - j0
        a = P[i0, j0 % ring_n]; b = P[i0 + 1, j0 % ring_n]; c = P[i0, (j0 + 1) % ring_n]; d = P[i0 + 1, (j0 + 1) % ring_n]
        ti = ti[:, None]; tj = tj[:, None]
        return (a * (1 - ti) + b * ti) * (1 - tj) + (c * (1 - ti) + d * ti) * tj
    for c in ('trim', 'glass', 'head', 'tail', 'ind'):
        if c not in classes: continue
        k = classes.index(c); others = np.max(np.delete(S, k, 0), 0); D = S[k] - others          # > 0 inside the class
        inside = best == k
        edge = np.zeros_like(inside)
        for sh, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)): edge |= inside != np.roll(inside, sh, ax)
        edge[0] = edge[-1] = False
        gi = np.gradient(D, axis=0); gj = (np.roll(D, -1, 1) - np.roll(D, 1, 1)) / 2; g2 = gi * gi + gj * gj + 1e-9
        ii, jj = np.nonzero(edge)
        oi = np.clip(-D[ii, jj] * gi[ii, jj] / g2[ii, jj], -0.5, 0.5); oj = np.clip(-D[ii, jj] * gj[ii, jj] / g2[ii, jj], -0.5, 0.5)
        Pn[ii, jj] = interp(ii + oi, jj + oj)
    V = Pn.reshape(-1, 3)
    F, FL = [], []
    prio = {'glass': 5, 'head': 4, 'tail': 4, 'ind': 4, 'chrome': 2, 'trim': 1, 'paint': 3}
    for i in range(ns - 1):
        for j in range(ring_n):
            a, b = i * ring_n + j, i * ring_n + (j + 1) % ring_n; c, d = b + ring_n, a + ring_n
            sc = S[:, i, j] + S[:, i + 1, j] + S[:, i, (j + 1) % ring_n] + S[:, i + 1, (j + 1) % ring_n]
            l = classes[int(np.argmax(sc))]
            F.append((a, b, c)); F.append((a, c, d)); FL += [l, l]
    Lb = np.array([classes[x] for x in best.ravel()], dtype=object)
    # nose and tail caps
    for i, rev in ((0, True), (ns - 1, False)):
        ctr = len(V); V = np.vstack([V, V[i * ring_n:(i + 1) * ring_n].mean(0)]); Lb = np.append(Lb, 'trim')
        for j in range(ring_n):
            a, b = i * ring_n + j, i * ring_n + (j + 1) % ring_n
            F.append((ctr, b, a) if rev else (ctr, a, b)); FL.append(Lb[a])
    return V, np.array(F), np.array(FL, dtype=object)


def light_bar(T, L, P0):
    """A full-width rear light bar, if the reference has one (tail-lamp surfaces spanning most of the width): a thin strip laid
    just behind the skin's rear face at the measured height."""
    m = L == 'tail'
    if not m.any(): return None
    C = T[m].mean(1); zr = np.percentile(np.abs(C[:, 2]), 98); W = np.abs(P0[..., 2]).max()
    if zr < 0.6 * W or (np.abs(C[:, 2]) < 0.2 * W).sum() < 5: return None
    mid = C[np.abs(C[:, 2]) < 0.25 * W]; yb = float(np.median(mid[:, 1])); y0, y1 = yb - 0.022, yb + 0.022
    band = P0.reshape(-1, 3); band = band[np.abs(band[:, 1] - yb) < 0.08]; zr = min(zr, np.abs(band[band[:, 0] < band[:, 0].min() + 0.05][:, 2]).max() - 0.02) if len(band) else zr
    Pf = P0.reshape(-1, 3); V, F = [], []
    zs = np.linspace(-zr, zr, 41)
    for z in zs:
        for y in (y0, y1):
            x = Pf[:, 0].min() - 0.004   # on the flat rear face of the low-poly body
            V.append((x, y, z))
    for k in range(len(zs) - 1):
        a = 2 * k; F.append((a, a + 2, a + 3)); F.append((a, a + 3, a + 1))
    return np.array(V), np.array(F)


def lamp_decals(T, L, V, F, kinds=('head', 'tail', 'ind')):
    """Lamps for the low-poly body: one flat polygon per lamp and side, cut from the outline of the reference lamp and laid
    a few millimetres outside our facets (each corner is moved along the lamp normal onto our surface)."""
    from scipy.spatial import ConvexHull
    A, B, Cc = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; E1, E2 = B - A, Cc - A; ctr = V.mean(0); out = []

    def hit(p, n):   # crossing of the line p + t n with our body, |t| < 0.3
        h = np.cross(n, E2); a = (E1 * h).sum(1); ok = np.abs(a) > 1e-12; f = np.where(ok, 1 / np.where(ok, a, 1), 0)
        sv = p - A; u = f * (sv * h).sum(1); q = np.cross(sv, E1); v = f * (q @ n); t = f * (E2 * q).sum(1)
        m = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (np.abs(t) < 0.3)
        return t[m][np.argmin(np.abs(t[m]))] if m.any() else None   # nearest crossing
    for kind in kinds:
        m = L == kind
        if m.sum() < 3: continue
        Tk = T[m]; Ck = Tk.mean(1); Nk = np.cross(Tk[:, 1] - Tk[:, 0], Tk[:, 2] - Tk[:, 0]); Ak = np.linalg.norm(Nk, axis=1)
        for sgn in (1, -1):
            sel = (Ck[:, 2] * sgn) > 0.05
            if sel.sum() < 3: continue
            c, nn, a = Ck[sel], Nk[sel], Ak[sel]; med = np.array([np.median(c[:, k]) for k in range(3)])
            keep = np.linalg.norm(c - med, axis=1) < 0.3; c, nn, a = c[keep], nn[keep], a[keep]
            if len(c) < 3 or a.sum() < 1e-4: continue
            o = (c * a[:, None]).sum(0) / a.sum(); nn = np.where(((nn * (c - ctr)).sum(1) < 0)[:, None], -nn, nn); n = nn.sum(0); n /= np.linalg.norm(n)
            u = np.cross(n, [0, 1, 0]); u = u / np.linalg.norm(u) if np.linalg.norm(u) > 0.2 else np.array([1.0, 0, 0]); w = np.cross(n, u)
            P2 = np.stack([(c - o) @ u, (c - o) @ w], 1)
            try: hv = ConvexHull(P2).vertices
            except Exception: continue
            if len(hv) > 8: hv = hv[np.linspace(0, len(hv) - 1, 8).astype(int)]
            Q = [tuple(P2[k]) for k in hv] + [(0.0, 0.0)]; nv = len(hv); Fd = [(nv, k, (k + 1) % nv) for k in range(nv)]
            for _ in range(2):   # split every triangle into four, so the lens can bend over our facet edges
                mid = {}; NF = []
                def mp(a_, b_):
                    key_ = (min(a_, b_), max(a_, b_))
                    if key_ not in mid: Q.append(((Q[a_][0] + Q[b_][0]) / 2, (Q[a_][1] + Q[b_][1]) / 2)); mid[key_] = len(Q) - 1
                    return mid[key_]
                for a_, b_, c_ in Fd:
                    ab, bc, ca = mp(a_, b_), mp(b_, c_), mp(c_, a_); NF += [(a_, ab, ca), (ab, b_, bc), (ca, bc, c_), (ab, bc, ca)]
                Fd = NF
            pts = []
            for qa, qb in Q:
                p = o + qa * u + qb * w; t = hit(p, n); pts.append(p + n * ((t if t is not None else 0) + 0.008))
            pts = np.array(pts)
            Fd = [f if (np.cross(pts[f[1]] - pts[f[0]], pts[f[2]] - pts[f[0]]) @ n) > 0 else (f[0], f[2], f[1]) for f in Fd]
            out.append(('skin_lamp_%s_%s' % (kind, 'r' if sgn > 0 else 'l'), kind, pts, np.array(Fd)))
    return out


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


def write_glb(path, parts, flat=False):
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
        if flat:   # low-poly look: every triangle its own normal
            Vv = V[F].reshape(-1, 3).astype(np.float32); Ff = np.arange(len(Vv), dtype=np.uint32).reshape(-1, 3)
            fn = np.cross(Vv[Ff[:, 1]] - Vv[Ff[:, 0]], Vv[Ff[:, 2]] - Vv[Ff[:, 0]]); fn /= np.maximum(1e-12, np.linalg.norm(fn, axis=1))[:, None]
            N = np.repeat(fn, 3, 0).astype(np.float32)
            if flat == 'crease':   # soft shading inside a panel, hard edges where faces meet at more than ~32 degrees
                fa = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); vf = {}
                for fi, tri in enumerate(F):
                    for v in tri: vf.setdefault(int(v), []).append(fi)
                for fi, tri in enumerate(F):
                    for c, v in enumerate(tri):
                        adj = vf[int(v)]; ok = [g for g in adj if fn[g] @ fn[fi] > 0.85]
                        n = fa[ok].sum(0); N[3 * fi + c] = n / max(1e-12, np.linalg.norm(n))
        else:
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


def _peaks(counts, n, sep, floor):
    c = counts.astype(float).copy(); out = []
    while len(out) < n:
        k = int(np.argmax(c))
        if c[k] < floor: break
        out.append(k); c[max(0, k - sep):k + sep + 1] = 0
    return out


def lowpoly(P, S, classes, best, Tp, game=None):
    """Low-poly body built like a modeller would: key lines along the car measured from the reference and fitted as smooth curves
    (floor, rocker, shoulder, window sill, roof edge, roofline), the A and C pillars as straight lines from the roof down to the
    sill, and 10 points per section on those lines. Side windows, windscreen, rear window and pillars fall exactly between lines.
    Lamps and trim come from the measured surface."""
    from scipy import ndimage
    from scipy.signal import savgol_filter
    ns, ring_n, _ = P.shape; nj = (ring_n + 2) // 2; R = P[:, :nj]; X = R[:, 0, 0]; Yr = R[:, :, 1]; Zr = R[:, :, 2]
    ci = {c: k for k, c in enumerate(classes)}; gl = ci.get('glass', -1); Bc = best[:, :nj]
    avg = lambda a, w: ndimage.uniform_filter1d(a, size=w, mode='nearest')
    bot = avg(Yr.min(1), 9); top = avg(Yr.max(1), 9)
    jm = np.array([int(np.argmax(Zr[i])) for i in range(ns)])

    def z_at(i, y):   # half-width of dense section i at height y (side, from the widest point up or down)
        a = jm[i]
        if y >= Yr[i, a]:
            ys, zs = Yr[i, a:], Zr[i, a:]
        else:
            ys, zs = Yr[i, :a + 1][::-1], Zr[i, :a + 1][::-1]
        k = np.searchsorted(np.maximum.accumulate(ys) if y >= Yr[i, a] else -np.minimum.accumulate(ys), y if y >= Yr[i, a] else -y)
        k = min(max(k, 1), len(ys) - 1); y0, y1 = ys[k - 1], ys[k]; t = 0 if y1 == y0 else np.clip((y - y0) / (y1 - y0), 0, 1)
        return float(zs[k - 1] + (zs[k] - zs[k - 1]) * t)

    def y_top_at(i, z):   # height of the top surface of section i at half-width z
        a = jm[i]; zs, ys = Zr[i, a:], Yr[i, a:]
        k = np.where(zs <= z)[0]
        if not len(k): return float(ys[-1])
        k = k[0]
        if k == 0: return float(ys[0])
        t = (zs[k - 1] - z) / max(1e-9, zs[k - 1] - zs[k]); return float(ys[k - 1] + (ys[k] - ys[k - 1]) * t)
    # ---- windows from the class map ----
    topg = np.array([gl >= 0 and (Bc[i, nj - 4:] == gl).mean() > 0.5 for i in range(ns)])
    runs, k = [], 0
    while k < ns:
        if topg[k]:
            e = k
            while e + 1 < ns and topg[e + 1]: e += 1
            if X[k] - X[e] > 0.1: runs.append((X[e], X[k]))
            k = e + 1
        else: k += 1
    xmid = (X.max() + X.min()) / 2
    ws = max([r for r in runs if r[1] > xmid - 0.3], key=lambda r: r[1], default=None)       # windscreen: frontmost
    rw = min([r for r in runs if r[0] < xmid], key=lambda r: r[0], default=None)              # rear window: rearmost
    side = []
    for i in range(ns):
        g = [j for j in range(jm[i] + 1, nj - 4) if Bc[i, j] == gl] if gl >= 0 else []
        if g:
            j0 = g[0]; j1 = j0
            while j1 + 1 < nj - 4 and Bc[i, j1 + 1] == gl: j1 += 1
            side.append((X[i], (Yr[i, j0 - 1] + Yr[i, j0]) / 2, (Yr[i, j1] + Yr[i, min(nj - 1, j1 + 1)]) / 2))
    side = np.array(side)
    x_f = ws[1] if ws else X.max() - 0.3 * (X.max() - X.min()); x_A = ws[0] if ws else x_f - 0.5
    x_r = rw[0] if rw else X.min() + 0.08 * (X.max() - X.min()); x_C = rw[1] if rw else x_r + 0.3

    def fit(xs, ys, deg=2):
        if len(xs) < deg + 3: return lambda x: np.full_like(np.asarray(x, float), np.median(ys) if len(ys) else 0.0)
        c = np.polyfit(xs, ys, deg)
        for _ in range(2):
            r = ys - np.polyval(c, xs); keep = np.abs(r) < 2.0 * max(1e-3, r.std())
            if keep.sum() > deg + 2: c = np.polyfit(xs[keep], ys[keep], deg)
        return lambda x: np.polyval(c, x)
    inside = (side[:, 0] > x_r) & (side[:, 0] < x_f) if len(side) else np.zeros(0, bool)
    belt = fit(side[inside, 0], side[inside, 1]) if len(side) else (lambda x: np.asarray(x) * 0 + np.median(top) - 0.35)
    under = (side[:, 0] > x_C) & (side[:, 0] < x_A) if len(side) else np.zeros(0, bool)
    roof = fit(side[under, 0], side[under, 2]) if len(side) else (lambda x: np.asarray(x) * 0 + np.median(top) - 0.05)

    def roof_edge(x):   # roof line, sloping down the A and C pillars to the sill
        if x >= x_A: t = np.clip((x - x_A) / max(1e-6, x_f - x_A), 0, 1); return (1 - t) * roof(x_A) + t * belt(x_f)
        if x <= x_C: t = np.clip((x_C - x) / max(1e-6, x_C - x_r), 0, 1); return (1 - t) * roof(x_C) + t * belt(x_r)
        return roof(x)
    # side window openings along the sill-to-roof band: glass where most of the band is glass
    gfrac = np.zeros(ns)
    for i in range(ns):
        if not (x_r < X[i] < x_f) or gl < 0: continue
        yb, yr_ = float(belt(X[i])), float(roof_edge(X[i])); js_ = [j for j in range(jm[i], nj) if yb < Yr[i, j] < yr_]
        if js_: gfrac[i] = np.mean(Bc[i, js_] == gl)
    sg = ndimage.binary_opening(ndimage.binary_closing(gfrac > 0.5, iterations=2), iterations=2)
    # ---- lines along the car on dense stations ----
    def fit(xs, ys, deg=2):
        if len(xs) < deg + 3: return lambda x: np.full_like(np.asarray(x, float), np.median(ys) if len(ys) else 0.0)
        c = np.polyfit(xs, ys, deg)
        for _ in range(2):
            r = ys - np.polyval(c, xs); keep = np.abs(r) < 2.0 * max(1e-3, r.std())
            if keep.sum() > deg + 2: c = np.polyfit(xs[keep], ys[keep], deg)
        return lambda x: np.polyval(c, x)
    Hs = top - bot; mid = Hs > 0.6 * Hs.max()
    yrk = bot + 0.18 * np.median(Hs[mid])                        # rocker: a fixed height over the floor
    ysh_raw = np.array([Yr[i, jm[i]] for i in range(ns)])
    ysh = fit(X[mid], ysh_raw[mid], 2)(X)                                   # shoulder: one smooth curve
    if game: ysh = np.maximum(ysh, game['rt'] - game['h'] + game['rt'] + 0.05 + 0.08)   # always above the wheel-arch line
    ysh = np.clip(ysh, yrk + 0.05, top - 0.04)
    # ---- stations ----
    y_arch = (game['rt'] - game['h'] + game['rt'] + 0.05) if game else None
    big = np.where(Hs > 0.22 * Hs.max())[0]; i_lo, i_hi = int(big.min()), int(big.max())   # ends: where the section is still a real face
    Ic = set([i_lo, i_hi])
    for xv in (x_f, x_A, x_C, x_r): Ic.add(int(np.argmin(np.abs(X - xv))))
    for k in range(1, ns):
        if sg[k] != sg[k - 1]: Ic.add(k)
    for i in range(ns):
        if (X[i] > X.max() - 0.4 or X[i] < X.min() + 0.4) and i % 7 == 0: Ic.add(i)
    if game:
        for xa in (game['xF'], game['xR']):
            for t in np.linspace(-1, 1, 5): Ic.add(int(np.argmin(np.abs(X - (xa + t * (game['rt'] + 0.06))))))
    Ic = sorted(i for i in Ic if i_lo <= i <= i_hi)
    while True:
        gaps = [(X[a] - X[b], a, b) for a, b in zip(Ic[:-1], Ic[1:])]; g, a, b = max(gaps)
        if g <= 0.32 or b - a < 2: break
        Ic.append((a + b) // 2); Ic = sorted(set(Ic))
    # ---- key points on every dense station, smoothed along the car ----
    def keypts(i):
        x = X[i]; tb = top[i]; b0 = bot[i]; yk = min(yrk[i], ysh[i] - 0.03); gh = x_r <= x <= x_f
        yb = min(float(belt(np.clip(x, x_r, x_f))), tb - 0.03); yb = max(yb, ysh[i] + 0.02)
        yre = min(max(float(roof_edge(x)), yb + 0.01), tb - 0.005) if gh else yb + 0.55 * (tb - yb)
        ymid1 = float(np.clip(y_arch, yk + 0.03, ysh[i] - 0.02)) if y_arch is not None else (yk + ysh[i]) / 2   # wheel-arch line
        ymid2 = (yb + yre) / 2; zre = z_at(i, yre)
        return [(0.0, b0), (0.75 * z_at(i, b0 + 0.03), b0), (z_at(i, yk), yk), (z_at(i, ymid1), ymid1), (z_at(i, ysh[i]), ysh[i]),
                (z_at(i, yb), yb), (z_at(i, ymid2), ymid2), (zre, yre), (0.5 * zre, max(yre, y_top_at(i, 0.5 * zre))), (0.0, tb)]
    def convex(Ki):   # push the side points out to the convex outline of the half-section (no dents, clean facets)
        ys = Ki[1:, 1]; zs = Ki[1:, 0]; pts = sorted(zip(ys, zs)); hull = []
        for q in pts:
            while len(hull) >= 2 and (hull[-1][0] - hull[-2][0]) * (q[1] - hull[-2][1]) - (hull[-1][1] - hull[-2][1]) * (q[0] - hull[-2][0]) >= 0: hull.pop()
            hull.append(q)
        hy = np.array([h[0] for h in hull]); hz = np.array([h[1] for h in hull])
        if len(hy) >= 2: Ki[2:-1, 0] = np.maximum(Ki[2:-1, 0], np.interp(Ki[2:-1, 1], hy, hz))
        return Ki
    K = np.array([convex(np.array(keypts(i))) for i in range(ns)])        # ns x 10 x (z, y)
    for c in (0, 1):
        K[:, :, c] = ndimage.median_filter(K[:, :, c], size=(9, 1), mode='nearest')
        K[:, :, c] = savgol_filter(K[:, :, c], 31, 3, axis=0, mode='interp')   # long smooth lines, ends keep their shape
    K = np.array([convex(K[i]) for i in range(ns)])
    jk = np.zeros((ns, K.shape[1]), int)                 # nearest dense ring point to each key point (for face classes)
    for i in range(ns):
        d = (Zr[i][None, :] - K[i, :, 0][:, None]) ** 2 + (Yr[i][None, :] - K[i, :, 1][:, None]) ** 2; jk[i] = np.argmin(d, 1)
    rows = [[(X[i], K[i, k, 1], K[i, k, 0]) for k in range(K.shape[1])] for i in Ic]
    if os.environ.get('DBG'):
        ia = int(np.argmin(np.abs(X - game['xF']))); print('DBG', game, 'y_arch', y_arch, 'K at front axle (z,y):', np.round(K[ia], 3).tolist(), file=sys.stderr)
    right = np.array(rows); ks = right.shape[1]
    for _ in range(1):   # a light relax along the car
        rr = right.copy(); rr[1:-1] = 0.25 * right[:-2] + 0.5 * right[1:-1] + 0.25 * right[2:]; rr[..., 0] = right[..., 0]; right = rr
    if game:   # wheel arches
        zin = game['track'] / 2 - game['tyre_w'] / 2 - 0.035; ra = game['rt'] + 0.05; yw = game['rt'] - game['h']
        for xa in (game['xF'], game['xR']):
            dx = right[..., 0] - xa; ytop_ = yw + np.sqrt(np.maximum(0, ra * ra - dx * dx)); m = (np.abs(dx) < ra) & (right[..., 1] < ytop_ + 0.015) & (right[..., 2] > zin) & (np.arange(right.shape[1]) < 4)[None, :]
            right[..., 2] = np.where(m, zin, right[..., 2])
    left = right[:, -2:0:-1].copy(); left[..., 2] *= -1
    Vg = np.concatenate([right, left], 1); nr = Vg.shape[1]; V = Vg.reshape(-1, 3); ni = len(Ic)
    # ---- face classes ----
    lamps = [ci[c] for c in ('head', 'tail', 'ind') if c in ci]; body = [ci[c] for c in ('paint', 'trim', 'chrome') if c in ci]

    def under_face(i0, i1, k):   # class scores of the dense ring cells between key points k and k+1
        sc = np.zeros(len(classes)); k1 = min(k + 1, jk.shape[1] - 1)
        for i in range(i0, i1 + 1):
            a_, b_ = sorted((jk[i, k], jk[i, k1])); sc += S[:, i, a_:b_ + 1].sum(1)
        return sc
    F, FL = [], []
    for a in range(ni - 1):
        i0, i1 = Ic[a], Ic[a + 1]; xm = (X[i0] + X[i1]) / 2
        for b in range(nr):
            k = b if b < ks - 1 else nr - 1 - b
            ya = (right[a, k, 1] + right[a + 1, k, 1]) / 2; yb_ = (right[a, min(k + 1, ks - 1), 1] + right[a + 1, min(k + 1, ks - 1), 1]) / 2
            if k <= 1: l = 'trim'
            elif k in (5, 6) and x_r < xm < x_f:      # side window band
                l = 'glass' if sg[i0:i1 + 1].mean() >= 0.5 else None
            elif k >= 7 and ((ws and x_A <= xm <= x_f) or (rw and x_r <= xm <= x_C)):
                l = 'glass'
            elif k >= 7 and x_C < xm < x_A: l = 'paint'
            else: l = None
            if l is None:
                sc = under_face(i0, i1, k)
                near_end = xm > X[Ic[0]] - 0.4 or xm < X[Ic[-1]] + 0.4 if X[Ic[0]] > X[Ic[-1]] else xm < X[Ic[0]] + 0.4 or xm > X[Ic[-1]] - 0.4
                if False and near_end and lamps and sc[lamps].max() >= 0.3 * max(1e-9, sc.sum()): l = classes[lamps[int(np.argmax(sc[lamps]))]]
                else: l = classes[body[int(np.argmax(sc[body]))]] if body else 'paint'
            v0, v1, v2, v3 = a * nr + b, a * nr + (b + 1) % nr, (a + 1) * nr + (b + 1) % nr, (a + 1) * nr + b
            F += [(v0, v1, v2), (v0, v2, v3)]; FL += [l, l]
    for a, rev, ii in ((0, True, Ic[0]), (ni - 1, False, Ic[-1])):   # end caps: strips straight across the car, no fan
        o = a * nr; lab = lambda k: (lambda sc: 'trim' if sc.sum() <= 0 else classes[int(np.argmax(sc))])(under_face(max(0, ii - 2), min(ns - 1, ii + 2), k))
        quads = [(o + 0, o + 1, o + nr - 1, None, 0)] + [(o + k, o + k + 1, o + nr - k - 1, o + nr - k, k) for k in range(1, ks - 2)] + [(o + ks - 2, o + ks - 1, o + ks, None, ks - 2)]
        for q0, q1, q2, q3, k in quads:
            l = lab(k)
            if l == 'glass' and k < 5: l = 'trim'
            tris = [(q0, q1, q2)] + ([(q0, q2, q3)] if q3 is not None else [])
            for t in tris: F.append(t if rev else (t[0], t[2], t[1])); FL.append(l)
    return V, np.array(F), np.array(FL, dtype=object)


def smooth_normals_split(V, F, FL):
    """Splits the shell into one part per class; vertices on class borders are shared positions, so the shading stays smooth."""
    parts = []
    for k in sorted(set(FL)):
        parts.append(('skin_' + k, k, V, F[FL == k]))
    return parts


def build(key, ref_dir, out_dir):
    T, L, Wg, info = measure(key, ref_dir)
    C = CARS[key]; secs = sections(T, L, ns=C.get('ns', 220), nk=C.get('nk', 72))
    P0, Tp = rings_polar(secs, nj=C.get('nj', 49), med=C.get('med', 13), smooth=C.get('smooth', 1), game=info['game'])
    V, F, FL = build_mesh(secs, P0, Tp, {**info['opts'], 'game': info['game']})
    globals()['_TL'] = (T, L)
    parts = smooth_normals_split(V, F, FL)
    if C.get('lowpoly'): parts += lamp_decals(T, L, V, F, ('head', 'ind') if key == 'gt3' else ('head', 'tail', 'ind'))
    bar = light_bar(T, L, V) if key == 'gt3' else None
    if bar is not None: parts.append(('skin_lightbar', 'tail', bar[0], bar[1]))
    if Wg is not None and len(Wg):
        xs = np.array([s[0] for s in secs]); P = Wg.reshape(-1, 3); xw = P[:, 0].mean(); i = int(np.argmin(np.abs(xs - xw)))
        Wv, Wf = wing_mesh(Wg, float(Tp[i]))
        parts.append(('skin_wing', 'trim', Wv, Wf))
    os.makedirs(out_dir, exist_ok=True); write_glb(os.path.join(out_dir, key + '.glb'), parts, flat='crease' if C.get('lowpoly') else False)
    info.update(verts=int(len(V)), tris=int(len(F)), length=float(V[:, 0].max() - V[:, 0].min()), width=float(2 * V[:, 2].max()), height=float(V[:, 1].max() - V[:, 1].min()),
                classes={k: int((FL == k).sum()) for k in set(FL)})
    return info


if __name__ == '__main__':
    ref, out = sys.argv[1], sys.argv[2]; idx = {}
    for k in (sys.argv[3:] or CARS.keys()):
        info = build(k, ref, out); idx[k] = True; print(k, json.dumps(info))
    p = os.path.join(out, 'index.json'); old = json.load(open(p)) if os.path.exists(p) else {}
    old.update(idx); json.dump(old, open(p, 'w'))
