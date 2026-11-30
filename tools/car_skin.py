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
    out = []; texc = {}

    def tex(ti):   # base colour image of a texture (decoded once)
        if ti not in texc:
            import cv2
            im = J['images'][J['textures'][ti]['source']]; bv = J['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0)
            a = cv2.imdecode(np.frombuffer(B[o:o + bv['byteLength']], np.uint8), cv2.IMREAD_COLOR)
            texc[ti] = None if a is None else (a[:, :, ::-1].astype(np.float32) / 255) ** 2.2
        return texc[ti]

    def walk(i, P):
        nd = J['nodes'][i]; M = P @ mat(nd)
        if 'mesh' in nd:
            for pr in J['meshes'][nd['mesh']]['primitives']:
                if pr.get('mode', 4) != 4: continue
                v = acc(pr['attributes']['POSITION']).astype(np.float64); v = (M[:3, :3] @ v.T).T + M[:3, 3]
                idx = acc(pr['indices']).ravel() if 'indices' in pr else np.arange(len(v))
                mi = pr.get('material'); mt = J['materials'][mi] if mi is not None else {}; pb = mt.get('pbrMetallicRoughness', {})
                col = np.tile(np.array(pb.get('baseColorFactor', [1, 1, 1, 1])[:3], np.float32), (len(idx) // 3, 1))
                if 'baseColorTexture' in pb and 'TEXCOORD_0' in pr['attributes']:
                    im = tex(pb['baseColorTexture']['index'])
                    if im is not None:
                        uv = acc(pr['attributes']['TEXCOORD_0']).astype(np.float64)[idx.reshape(-1, 3)].mean(1); h_, w_ = im.shape[:2]
                        col = col * im[(np.mod(uv[:, 1], 1) * (h_ - 1)).astype(int), (np.mod(uv[:, 0], 1) * (w_ - 1)).astype(int)]
                out.append(dict(node=nd.get('name', ''), mat=mt.get('name', ''), tri=v[idx.reshape(-1, 3)], col=col))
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


def cls_truck(m, x, front):
    m = m.lower()
    if m in ('material.002', 'black_rubbers.000'): return 'paint'
    if m == 'carbon_fibre': return 'trim'
    if m == 'netting': return 'glass'   # open cab windows with safety nets: dark panes in the low-poly look
    return None


CARS = {
    'gt3': dict(file='2023_porsche_911_gt3_r_rennsport.glb', up=1, fwd=2, lat=0, wheel=lambda m: 'wheel1a' in m.lower(),
                cls=cls_porsche, game=dict(xF=1.5224, xR=-0.9376, h=0.44, rt=0.36, track=1.595, tyre_w=0.27),
                # the race car's wing is merged into its body mesh: cut it out by a box (reference units) and build our own
                wingbox=lambda P: (P[:, 1] > 0.0096) & (P[:, 2] < -0.0183), ns=300, nj=73, smooth=2, glass_close=2, lowpoly=True, med=9, blender_body=True),
    'vy': dict(file='holden_adventra_lx6_vz_2005.glb', up=2, fwd=1, lat=0, wheel=lambda m: m.lower() == 'tire', cls=cls_adventra,
               game=dict(xF=1.3738, xR=-1.5662, h=0.56, rt=0.33, track=1.575, tyre_w=0.23), wingbox=None, paint_cladding=True, body_dy=-0.05, lowpoly=True, med=7, blender_body=True),
    'tt': dict(file='trophy_truck.glb', up=1, fwd=2, lat=0, fs=1.0, wheel=lambda m: m.lower() == 'tiretexture', cls=cls_truck,
               game=dict(xF=1.548, xR=-1.522, h=0.85, rt=0.50, track=2.18, tyre_w=0.345), wingbox=None, lowpoly=True, med=7, ns=260, colcls=True, ys='tyre',
               node_ok=lambda n: n.startswith(('Body_', 'bodypanels_Carbon', 'Door Nets')),
               # CC-BY-4.0 reference: the low-poly truck is the reference itself, simplified part by part (credited in the README)
               mode='decimate', parts=[
                   (lambda n, m: n.startswith('Body_Material'), 'paint', 1 / 6), (lambda n, m: n.startswith('Body_Inner'), 'trim', 1 / 5),
                   (lambda n, m: m == 'Carbon_Fibre', 'trim', 1 / 2), (lambda n, m: m == 'Rollcage', 'cage', 1 / 3),
                   (lambda n, m: n.startswith('Door Nets'), 'net', 1.0), (lambda n, m: n.startswith('wheel strap'), 'trim', 1.0),
                   (lambda n, m: m == 'tiretexture.001', 'tyre', 1 / 4), (lambda n, m: m == 'Black_Rubbers.001', 'trim', 1 / 3),
                   (lambda n, m: m == 'Details', 'head', 1 / 2), (lambda n, m: n.startswith('RearLight'), 'trim', 1 / 2),
                   (lambda n, m: m == 'Metalwork', 'metal', 1 / 3), (lambda n, m: m in ('Darkchrome', 'Darkchrome.001', 'Dark_Chrome.001'), 'darkmetal', 1 / 3),
                   (lambda n, m: m in ('Material.001', 'Steeringwheel', 'black_plastic'), 'trim', 1 / 4)]),
}

MATS = {   # base colour (linear), metallic, roughness, emissive, alpha
    'paint': ([0.5, 0.5, 0.5], 0.15, 0.5, None, 1), 'glass': ([0.02, 0.025, 0.03], 0.6, 0.05, None, 1),
    'trim': ([0.03, 0.032, 0.035], 0.3, 0.55, None, 1), 'chrome': ([0.75, 0.77, 0.8], 1.0, 0.12, None, 1),
    'head': ([0.85, 0.88, 0.92], 0.2, 0.1, [0.5, 0.52, 0.55], 1), 'tail': ([0.5, 0.01, 0.01], 0.1, 0.2, [0.35, 0.0, 0.0], 1),
    'ind': ([0.9, 0.35, 0.02], 0.1, 0.2, [0.3, 0.1, 0.0], 1),
    'cage': ([0.62, 0.63, 0.65], 0.6, 0.4, None, 1), 'metal': ([0.3, 0.31, 0.33], 0.7, 0.4, None, 1),
    'darkmetal': ([0.06, 0.06, 0.07], 0.8, 0.3, None, 1), 'tyre': ([0.025, 0.025, 0.025], 0.0, 0.9, None, 1),
    'net': ([0.015, 0.015, 0.015], 0.0, 0.8, None, 1),
}


def measure(key, ref_dir):
    C = CARS[key]; P = load_glb(os.path.join(ref_dir, C['file']))
    up, fwd, lat = C['up'], C['fwd'], C['lat']
    allv = np.concatenate([p['tri'].reshape(-1, 3) for p in P])
    # front: the end the red tail-lights are not at
    tails = [p['tri'].reshape(-1, 3) for p in P if 'red' in p['mat'].lower()]
    fs = -np.sign(np.concatenate(tails)[:, fwd].mean() - allv[:, fwd].mean()) if tails else 1.0
    if 'fs' in C: fs = C['fs']
    canon = lambda v: np.stack([fs * v[..., fwd], v[..., up], v[..., lat]], -1)
    W = np.concatenate([canon(p['tri'].reshape(-1, 3)) for p in P if C['wheel'](p['mat'])])
    mid = (W[:, 0].min() + W[:, 0].max()) / 2
    Fw, Rw = W[W[:, 0] > mid], W[W[:, 0] <= mid]
    xf, xr = (Fw[:, 0].min() + Fw[:, 0].max()) / 2, (Rw[:, 0].min() + Rw[:, 0].max()) / 2
    yc = (Fw[:, 1].min() + Fw[:, 1].max()) / 2; rr = (Fw[:, 1].max() - Fw[:, 1].min()) / 2
    zr = Fw[Fw[:, 2] > 0, 2]; track = (zr.min() + zr.max())  # centre-to-centre
    g = C['game']; s = (g['xF'] - g['xR']) / (xf - xr); kz = g['track'] / track
    sy = g['rt'] / rr if C.get('ys') == 'tyre' else s   # vertical scale: by wheelbase, or by tyre size when the reference is stretched
    to_game = lambda q: np.stack([(q[..., 0] - xf) * s + g['xF'], (q[..., 1] - yc) * sy + (g['rt'] - g['h']), q[..., 2] * kz], -1)
    info = dict(scale=s, kz=kz, wheelbase_ref=float(xf - xr), track_ref=float(track), tyre_r_ref=float(rr))
    # reference → game, as a matrix (for side-by-side checks): x = (fs·r[fwd] − xf)·s + xF, y = (r[up] − yc)·s + (rt − h), z = r[lat]·kz
    M = np.zeros((4, 4)); M[0, fwd] = fs * s; M[0, 3] = -xf * s + g['xF']; M[1, up] = sy; M[1, 3] = -yc * sy + (g['rt'] - g['h']); M[2, lat] = kz; M[3, 3] = 1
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
        if 'node_ok' in C and not C['node_ok'](p['node']): continue
        c0 = C['cls'](p['mat'], 0, True)
        if c0 is None and C['cls'](p['mat'], 0, False) is None: continue
        G = to_game(T); G[..., 1] += C.get('body_dy', 0.0)
        if C['wingbox'] is not None:
            raw = p['tri'][~inw].reshape(-1, 3); wb = C['wingbox'](raw).reshape(-1, 3).any(1)
            if wb.any(): wing.append(G[wb]); G = G[~wb]; front = front[~wb]
        lab = np.where(front, C['cls'](p['mat'], 0, True), C['cls'](p['mat'], 0, False)).astype(object)
        if C.get('colcls') and 'col' in p:   # textured shells: dark texels are trim, the rest paint
            cl = p['col'][~inw]
            if C['wingbox'] is not None and wing and len(cl) != len(lab): cl = cl[:len(lab)]
            luma = cl @ np.array([0.2126, 0.7152, 0.0722]); pm = lab == 'paint'; lab[pm & (luma < 0.06)] = 'trim'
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


FEAT = True   # windows, lamps and fascia openings come from the reference outlines (decals on the body)


def _earclip(P):
    """Triangles of a simple polygon P (n x 2, any winding)."""
    n = len(P); idx = list(range(n)); A2 = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    if A2 < 0: idx = idx[::-1]
    cr = lambda a, b, c: (P[b, 0] - P[a, 0]) * (P[c, 1] - P[a, 1]) - (P[b, 1] - P[a, 1]) * (P[c, 0] - P[a, 0])
    out = []; guard = 0
    while len(idx) > 3 and guard < 10 * n:
        guard += 1; m = len(idx); done = False
        for k in range(m):
            a, b, c = idx[k - 1], idx[k], idx[(k + 1) % m]
            if cr(a, b, c) <= 1e-12: continue
            ok = True
            for q in idx:
                if q in (a, b, c): continue
                if cr(a, b, q) >= 0 and cr(b, c, q) >= 0 and cr(c, a, q) >= 0: ok = False; break
            if ok: out.append((a, b, c)); idx.pop(k); done = True; break
        if not done: break
    if len(idx) == 3: out.append(tuple(idx))
    return out


def feature_decals(T, L, V, F, key):
    """Windows, lamps and the dark openings of the front and rear fascias, cut from the reference outlines.
    Each part of the reference (a connected piece of one class) is drawn flat in its own plane, outlined, simplified
    to a low-poly polygon and laid a few millimetres outside our body."""
    import cv2
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    A, B, Cc = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; E1, E2 = B - A, Cc - A; ctr = V.mean(0); out = []; panes = []
    xmax, xmin = V[:, 0].max(), V[:, 0].min()

    def hit(p, n, lim=0.3):
        h = np.cross(n, E2); a = (E1 * h).sum(1); ok = np.abs(a) > 1e-12; f = np.where(ok, 1 / np.where(ok, a, 1), 0)
        sv = p - A; u = f * (sv * h).sum(1); q = np.cross(sv, E1); v = f * (q @ n); t = f * (E2 * q).sum(1)
        m = ok & (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (np.abs(t) < lim)
        return t[m][np.argmin(np.abs(t[m]))] if m.any() else None
    Nt = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); At = 0.5 * np.linalg.norm(Nt, axis=1); Nu = Nt / (2 * At[:, None] + 1e-12)
    Ct = T.mean(1); Nu = np.where(((Nu * (Ct - ctr)).sum(1) < 0)[:, None], -Nu, Nu)
    endz = (Ct[:, 0] > xmax - 0.6) | (Ct[:, 0] < xmin + 0.6)
    jobs = [('glass', (L == 'glass') & (At > 0), 0.02, 0.014, 0), ('head', L == 'head', 0.003, 0.008, 0.05), ('tail', L == 'tail', 0.003, 0.008, 0.05),
            ('ind', L == 'ind', 0.001, 0.006, 0.04),
            ('trim', np.isin(L, ['trim', 'carbon']) & endz & (np.abs(Nu[:, 0]) > 0.6), 0.005, 0.012, 0.03),
            ('chrome', (L == 'chrome') & endz & (np.abs(Nu[:, 0]) > 0.6), 0.002, 0.008, 0.03)]
    if key == 'gt3': jobs = [j for j in jobs if j[0] != 'tail']   # the light bar is built on its own
    done = []
    for cls, sel, amin, eps, link in jobs:
        ids = np.where(sel)[0]
        if len(ids) < 2: continue
        Tk = T[ids]
        if link == 0:   # glass: one part per pane (mesh connectivity)
            Vq = np.round(Tk.reshape(-1, 3) / 0.003).astype(np.int64)
        else:           # lamps and openings: pieces closer than `link` join into one part
            Vq = np.floor(Tk.reshape(-1, 3) / link).astype(np.int64)
        _, inv = np.unique(Vq, axis=0, return_inverse=True); inv = inv.reshape(-1, 3); nv = inv.max() + 1
        r = np.concatenate([inv[:, 0], inv[:, 1]]); c = np.concatenate([inv[:, 1], inv[:, 2]])
        if link:   # neighbouring cells also join
            cells, inv1 = np.unique(Vq, axis=0, return_inverse=True); key_ = {tuple(v): k for k, v in enumerate(cells)}; rr, cc = [], []
            for k, v in enumerate(cells):
                for d in ((1, 0, 0), (0, 1, 0), (0, 0, 1), (1, 1, 0), (1, 0, 1), (0, 1, 1), (1, -1, 0), (1, 0, -1), (0, 1, -1)):
                    q = key_.get((v[0] + d[0], v[1] + d[1], v[2] + d[2]))
                    if q is not None: rr.append(k); cc.append(q)
            r = np.concatenate([r, rr]).astype(int); c = np.concatenate([c, cc]).astype(int)
        ncomp, lab = connected_components(coo_matrix((np.ones(len(r)), (r, c)), shape=(nv, nv)), directed=False); tl = lab[inv[:, 0]]
        for comp in range(ncomp):
            m = tl == comp; a = At[ids][m]
            if a.sum() < amin: continue
            Tc = Tk[m]; nn = (Nu[ids][m] * a[:, None]).sum(0); nl = np.linalg.norm(nn)
            if nl < 0.3 * a.sum(): continue   # strongly curled pieces (wrap-round trims) are skipped
            n = nn / nl; o = (Tc.mean(1) * a[:, None]).sum(0) / a.sum()
            if (o - ctr) @ n < 0: continue   # inner surfaces
            if cls == 'tail' and abs(o[2]) < 0.3: continue   # reflectors behind the number plate
            if any(cl == cls and np.linalg.norm(o - o2) < 0.06 and n @ n2 > 0.8 for cl, o2, n2 in done): continue   # double-skinned glass
            done.append((cls, o, n))
            u = np.cross(n, [0, 1, 0]); u = u / np.linalg.norm(u) if np.linalg.norm(u) > 0.2 else np.cross(n, [1.0, 0, 0]) / np.linalg.norm(np.cross(n, [1.0, 0, 0])); w = np.cross(n, u)
            Q = np.stack([(Tc - o) @ u, (Tc - o) @ w], -1)              # m x 3 x 2
            lo2 = Q.reshape(-1, 2).min(0) - 0.02; ext = Q.reshape(-1, 2).max(0) + 0.02 - lo2; cell = max(0.003, ext.max() / 300)
            sz = np.ceil(ext / cell).astype(int) + 1; M = np.zeros((sz[1], sz[0]), np.uint8)
            cv2.fillPoly(M, [np.round((q - lo2) / cell).astype(np.int32) for q in Q], 1)
            M = cv2.morphologyEx(M, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
            cnts, _ = cv2.findContours(M, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            for cn in cnts:
                if cv2.contourArea(cn) * cell * cell < amin * 0.5: continue
                ap = cv2.approxPolyDP(cn, eps / cell, True).reshape(-1, 2).astype(float)
                if len(ap) < 3: continue
                P2 = ap * cell + lo2; tri = _earclip(P2)
                if not tri: continue
                Pq = [tuple(p_) for p_ in P2]; Fd = [tuple(t_) for t_ in tri]
                for _ in range(3 if (ext.max() > 0.6 or (cls in ('head', 'tail') and ext.max() > 0.2)) else (2 if ext.max() > 0.08 else 1)):   # split so the part can bend over our facets
                    mid = {}; NF = []
                    def mp(a_, b_):
                        k_ = (min(a_, b_), max(a_, b_))
                        if k_ not in mid: Pq.append(((Pq[a_][0] + Pq[b_][0]) / 2, (Pq[a_][1] + Pq[b_][1]) / 2)); mid[k_] = len(Pq) - 1
                        return mid[k_]
                    for a_, b_, c_ in Fd:
                        ab, bc, ca = mp(a_, b_), mp(b_, c_), mp(c_, a_); NF += [(a_, ab, ca), (ab, b_, bc), (ca, bc, c_), (ab, bc, ca)]
                    Fd = NF
                pts = []; nh = 0
                for qa, qb in Pq:
                    p = o + qa * u + qb * w; t = hit(p, n, 0.25 if cls == 'glass' else 0.12); nh += t is not None; pts.append(p + n * ((t if t is not None else 0) + (0.008 if cls in ('glass', 'trim', 'chrome') else 0.012)))
                if nh < (0.85 if cls == 'glass' else 0.95) * len(Pq): continue   # off our body (mirrors, splitter blades): leave out
                if cls in ('glass', 'head', 'tail', 'ind'): panes.append((cls, o, u, w, n, P2.astype(np.float32)))
                pts = np.array(pts)
                Fd = [f if (np.cross(pts[f[1]] - pts[f[0]], pts[f[2]] - pts[f[0]]) @ n) > 0 else (f[0], f[2], f[1]) for f in Fd]
                out.append(('skin_%s_%d' % (cls, len(out)), cls, pts, np.array(Fd)))
    return out, panes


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
    belt_f = fit(side[inside, 0], side[inside, 1]) if len(side) else (lambda x: np.asarray(x) * 0 + np.median(top) - 0.35)
    under = (side[:, 0] > x_C) & (side[:, 0] < x_A) if len(side) else np.zeros(0, bool)
    roof_f = fit(side[under, 0], side[under, 2]) if len(side) else (lambda x: np.asarray(x) * 0 + np.median(top) - 0.05)
    # ---- side windows: the outline of the reference side glass, seen from the side ----
    Tref, Lref = globals().get('_TL', (None, None)); has = np.zeros(ns, bool); ylo = np.full(ns, np.nan); yhi = np.full(ns, np.nan)
    if Tref is not None and (Lref == 'glass').any():
        Tg = Tref[Lref == 'glass']; nrm = np.cross(Tg[:, 1] - Tg[:, 0], Tg[:, 2] - Tg[:, 0]); nl = np.linalg.norm(nrm, axis=1) + 1e-12
        Tg = Tg[(np.abs(nrm[:, 2]) / nl > 0.5) & (Tg.mean(1)[:, 2] > 0.2)]
        if len(Tg):
            uv = [(u, v) for u in np.linspace(0, 1, 7) for v in np.linspace(0, 1, 7) if u + v <= 1.0001]
            pts = np.concatenate([Tg[:, 0] + u * (Tg[:, 1] - Tg[:, 0]) + v * (Tg[:, 2] - Tg[:, 0]) for u, v in uv])
            cell = 0.012; x0g, y0g = X.min() - 0.05, bot.min() - 0.05
            nxg = int((X.max() - x0g + 0.1) / cell) + 1; nyg = int((top.max() - y0g + 0.1) / cell) + 1; M = np.zeros((nxg, nyg), bool)
            ix = ((pts[:, 0] - x0g) / cell).astype(int); iy = ((pts[:, 1] - y0g) / cell).astype(int)
            ok = (ix >= 0) & (ix < nxg) & (iy >= 0) & (iy < nyg); M[ix[ok], iy[ok]] = True
            M = ndimage.binary_opening(ndimage.binary_fill_holes(ndimage.binary_closing(M, iterations=1)), iterations=1)
            for i in range(ns):
                w_ = np.where(M[min(nxg - 1, max(0, int((X[i] - x0g) / cell)))])[0]
                if len(w_) >= 3: has[i] = True; ylo[i] = y0g + (w_.min() + 0.5) * cell; yhi[i] = y0g + (w_.max() + 0.5) * cell
    has = ndimage.binary_opening(has, iterations=1)
    if has.sum() > 6:
        gi = np.where(has)[0]; o = np.argsort(X[gi]); gi = gi[o]; xs_g = X[gi]
        lo_s = ndimage.uniform_filter1d(ndimage.median_filter(ylo[gi], 5, mode='nearest'), 5, mode='nearest')
        hi_s = ndimage.uniform_filter1d(ndimage.median_filter(yhi[gi], 5, mode='nearest'), 5, mode='nearest')
        x_df, x_dr = float(xs_g.max()), float(xs_g.min())
        core = (xs_g > x_dr + 0.12 * (x_df - x_dr)) & (xs_g < x_df - 0.12 * (x_df - x_dr))   # belt: one smooth line under the glass
        bf = fit(xs_g[core], lo_s[core], 2) if core.sum() > 5 else (lambda x: np.interp(x, xs_g, lo_s))
        belt = lambda x: float(bf(np.clip(x, x_dr, x_df))); top_c = lambda x: max(float(np.interp(x, xs_g, hi_s)), belt(x))

        def roof_edge(x):   # top of the side glass; beyond the glass it runs down the pillars to the window bases
            if x_dr <= x <= x_df: return top_c(x)
            if x > x_df: t = np.clip((x - x_df) / max(1e-6, x_f - x_df), 0, 1); return (1 - t) * top_c(x_df) + t * belt(x_f)
            t = np.clip((x_dr - x) / max(1e-6, x_dr - x_r), 0, 1); return (1 - t) * top_c(x_dr) + t * belt(x_r)
        sg = has.copy()
    else:
        belt, roof = belt_f, roof_f

        def roof_edge(x):   # roof line, sloping down the A and C pillars to the sill
            if x >= x_A: t = np.clip((x - x_A) / max(1e-6, x_f - x_A), 0, 1); return (1 - t) * roof(x_A) + t * belt(x_f)
            if x <= x_C: t = np.clip((x_C - x) / max(1e-6, x_C - x_r), 0, 1); return (1 - t) * roof(x_C) + t * belt(x_r)
            return roof(x)
        gfrac = np.zeros(ns)
        for i in range(ns):
            if not (x_r < X[i] < x_f) or gl < 0: continue
            yb, yr_ = float(belt(X[i])), float(roof_edge(X[i])); js_ = [j for j in range(jm[i], nj) if yb < Yr[i, j] < yr_]
            if js_: gfrac[i] = np.mean(Bc[i, js_] == gl)
        sg = ndimage.binary_opening(ndimage.binary_closing(gfrac > 0.5, iterations=2), iterations=2)
    if os.environ.get('DBG'):
        ed = [round(float(X[k]), 3) for k in range(1, ns) if has[k] != has[k - 1]]; print('DLO edges', ed, file=sys.stderr)
    if os.environ.get('DBG'): print('DLO', has.sum(), 'x', (round(x_dr, 3), round(x_df, 3)) if has.sum() > 6 else None, 'ws', ws, 'rw', rw, file=sys.stderr)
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
    arches = []
    if game:   # wheel-arch outlines measured from the reference: opening radius r(theta) round each wheel, 0 = front, 90 = top
        Tref = globals().get('_TL', (None,))[0]; yw = game['rt'] - game['h']; th = np.radians(np.arange(0, 181, 15))
        Q = np.concatenate([Tref.reshape(-1, 3), Tref.mean(1), (Tref[:, 0] + Tref[:, 1]) / 2, (Tref[:, 1] + Tref[:, 2]) / 2]) if Tref is not None else np.zeros((0, 3))
        Q = Q[np.abs(Q[:, 2]) > game['track'] / 2 - 0.75 * game['tyre_w']]
        for xa in (game['xF'], game['xR']):
            d = np.hypot(Q[:, 0] - xa, Q[:, 1] - yw); ph = np.arctan2(Q[:, 1] - yw, Q[:, 0] - xa)
            ok = (d > 0.97 * game['rt']) & (d < game['rt'] + 0.35); r = np.full(len(th), np.nan)
            for n_, t_ in enumerate(th):
                m_ = ok & (np.abs(np.angle(np.exp(1j * (ph - t_)))) < np.radians(8))
                if m_.sum() >= 3: r[n_] = np.percentile(d[m_], 4)
            if np.isnan(r).all(): r[:] = game['rt'] + 0.05
            r = np.where(np.isnan(r), np.nanmedian(r), r); r = ndimage.median_filter(r, 3, mode='nearest'); r = ndimage.uniform_filter1d(r, 3, mode='nearest')
            r = np.maximum(r, game['rt'] + 0.025)
            ax, ay = xa + r * np.cos(th), yw + r * np.sin(th)      # x falls from the front edge to the rear edge
            arches.append(dict(xa=xa, yw=yw, x0=float(ax[0]), x1=float(ax[-1]), ax=ax, ay=ay, top=float(ay.max())))
            if os.environ.get('DBG'): print('ARCH', round(xa, 3), 'r(0..180)=', np.round(r, 3).tolist(), file=sys.stderr)
        for A in arches:   # shoulder above each arch outline (fender over the wheel), blended out over 0.25 m
            ya = np.interp(np.clip(X, A['x1'], A['x0']), A['ax'][::-1], A['ay'][::-1]) + 0.045
            dx_ = np.maximum(0, np.maximum(A['x1'] - X, X - A['x0'])); w_ = np.clip(1 - dx_ / 0.35, 0, 1); w_ = w_ * w_ * (3 - 2 * w_)
            ysh = np.where(w_ > 0, np.maximum(ysh, ysh + w_ * (ya - ysh)), ysh)
    yarc = lambda A, x: float(np.interp(x, A['ax'][::-1], A['ay'][::-1]))
    dark = [ci[c] for c in ('trim', 'carbon') if c in ci]
    skirt_on = False
    if game and dark and 'paint' in ci and len(arches) == 2:   # side skirt: the rocker line sits on the top of the dark sill trim
        xa0, xa1 = min(A_['x1'] for A_ in arches[:1]), max(A_['x0'] for A_ in arches[1:])   # rear edge of the front arch, front edge of the rear arch
        ysk = np.full(ns, np.nan)
        for i in range(ns):
            if not (xa1 + 0.05 < X[i] < xa0 - 0.05): continue
            for j in range(0, nj - 4):
                if Bc[i, j] == ci['paint']:
                    if j > 0 and Bc[i, j - 1] in dark: ysk[i] = 0.5 * (Yr[i, j] + Yr[i, j - 1])
                    break
        ok = ~np.isnan(ysk)
        if os.environ.get('DBG'): print('SKIRTDBG', classes, int(ok.sum()), [ (round(float(X[i]),2), [classes[c] for c in Bc[i, :jm[i]+1:3]]) for i in range(0, ns, 40) if xa1 < X[i] < xa0], file=sys.stderr)
        if ok.sum() > 10 and np.mean(ok[(X > xa1 + 0.05) & (X < xa0 - 0.05)]) > 0.5:
            fs_ = fit(X[ok], ysk[ok], 1); mid_ = (X > xa1) & (X < xa0)   # skirt top: a straight line
            yrk = np.where(mid_, np.clip(fs_(X), bot + 0.03, ysh - 0.06), yrk)
            skirt_on = True
            if os.environ.get('DBG'): print('SKIRT', np.round(fs_(np.array([xa1, (xa0 + xa1) / 2, xa0])), 3).tolist(), file=sys.stderr)
    ysh = np.clip(ysh, yrk + 0.05, top - 0.04)
    # ---- stations ----
    y_arch = (game['rt'] - game['h'] + game['rt'] + 0.05) if game else None
    big = np.where(Hs > 0.22 * Hs.max())[0]; i_lo, i_hi = int(big.min()), int(big.max())   # ends: where the section is still a real face
    Ic = set([i_lo, i_hi])
    for xv in (x_f, x_A, x_C, x_r): Ic.add(int(np.argmin(np.abs(X - xv))))
    for k in range(1, ns):
        if sg[k] != sg[k - 1]: Ic.add(k)
    for i in range(ns):
        if (X[i] > X[i_hi if X[i_hi] > X[i_lo] else i_lo] - 0.45 or X[i] < X[i_lo if X[i_hi] > X[i_lo] else i_hi] + 0.45) and i % 5 == 0: Ic.add(i)
    arch_set = set()
    for A in arches:   # arch outline columns: only the low part of the body uses them (upper panels stay large)
        for xv in A['ax']: arch_set.add(int(np.argmin(np.abs(X - xv))))
        for xv in (A['x0'], A['xa'], A['x1']): Ic.add(int(np.argmin(np.abs(X - xv))))
    major_set = set(Ic)
    Ic |= arch_set
    Ic = sorted(i for i in Ic if i_lo <= i <= i_hi)
    while True:
        gaps = [(X[a] - X[b], a, b) for a, b in zip(Ic[:-1], Ic[1:])]; g, a, b = max(gaps)
        if g <= 0.32 or b - a < 2: break
        Ic.append((a + b) // 2); Ic = sorted(set(Ic))
    # ---- key points on every dense station, smoothed along the car ----
    ytc = avg(Yr[:, -1], 9)
    def keypts(i):
        x = X[i]; tb = top[i]; b0 = bot[i]; yk = min(yrk[i], ysh[i] - 0.03); gh = x_r <= x <= x_f
        yb = min(float(belt(np.clip(x, x_r, x_f))), tb - 0.03); yb = max(yb, ysh[i] + 0.02)
        yre = min(max(float(roof_edge(x)), yb + 0.01), tb - 0.005) if gh else yb + 0.55 * (tb - yb)
        ymid1 = float(np.clip(y_arch, yk + 0.03, ysh[i] - 0.02)) if y_arch is not None else (yk + ysh[i]) / 2   # wheel-arch line
        ymid2 = (yb + yre) / 2; zre = z_at(i, yre)
        return [(0.0, b0), (0.75 * z_at(i, b0 + 0.03), b0), (z_at(i, yk), yk), (z_at(i, ymid1), ymid1), (z_at(i, ysh[i]), ysh[i]),
                (z_at(i, yb), yb), (z_at(i, ymid2), ymid2), (zre, yre), (0.5 * zre, max(yre, y_top_at(i, 0.5 * zre))), (0.0, max(min(ytc[i], tb), yre - 0.04))]   # centre: real height (bonnet dip between fenders)
    def convex(Ki):   # push the side points out to the convex outline of the half-section (no dents, clean facets)
        ys = Ki[1:8, 1]; zs = Ki[1:8, 0]; pts = sorted(zip(ys, zs)); hull = []
        for q in pts:
            while len(hull) >= 2 and (hull[-1][0] - hull[-2][0]) * (q[1] - hull[-2][1]) - (hull[-1][1] - hull[-2][1]) * (q[0] - hull[-2][0]) >= 0: hull.pop()
            hull.append(q)
        hy = np.array([h[0] for h in hull]); hz = np.array([h[1] for h in hull])
        if len(hy) >= 2: Ki[2:7, 0] = np.maximum(Ki[2:7, 0], np.interp(Ki[2:7, 1], hy, hz))
        return Ki
    K = np.array([convex(np.array(keypts(i))) for i in range(ns)])        # ns x 10 x (z, y)
    for A in arches:   # the reference is open at the arches: bridge the low lines across them
        zone = (X > A['x1'] - 0.06) & (X < A['x0'] + 0.06); idx = np.where(~zone)[0]
        if zone.any() and len(idx) > 2:
            for k in (1, 2, 3):
                for c in (0, 1): K[zone, k, c] = np.interp(np.where(zone)[0], idx, K[idx, k, c])
    for c in (0, 1):
        K[:, :, c] = ndimage.median_filter(K[:, :, c], size=(9, 1), mode='nearest')
        Ks = savgol_filter(K[:, :, c], 31, 3, axis=0, mode='interp'); Ke = savgol_filter(K[:, :, c], 7, 2, axis=0, mode='interp')
        de = np.minimum(X - X[i_hi] if X[i_hi] < X[i_lo] else X[i_hi] - X, X[i_lo] - X if X[i_hi] < X[i_lo] else X - X[i_lo])
        wb = np.clip(de / 0.45, 0, 1)[:, None]; K[:, :, c] = wb * Ks + (1 - wb) * Ke   # long smooth lines mid-car, crisp ends
    K = np.array([convex(K[i]) for i in range(ns)])
    jk = np.zeros((ns, K.shape[1]), int)                 # nearest dense ring point to each key point (for face classes)
    for i in range(ns):
        d = (Zr[i][None, :] - K[i, :, 0][:, None]) ** 2 + (Yr[i][None, :] - K[i, :, 1][:, None]) ** 2; jk[i] = np.argmin(d, 1)
    rows = [[(X[i], K[i, k, 1], K[i, k, 0]) for k in range(K.shape[1])] for i in Ic]
    major = [a_ for a_, i in enumerate(Ic) if i in major_set or i not in arch_set]
    if os.environ.get('DBG'):
        ia = int(np.argmin(np.abs(X - game['xF']))); print('DBG', game, 'y_arch', y_arch, 'K at front axle (z,y):', np.round(K[ia], 3).tolist(), file=sys.stderr)
    right = np.array(rows); ks = right.shape[1]
    for _ in range(1):   # a light relax along the car
        rr = right.copy(); rr[1:-1] = 0.25 * right[:-2] + 0.5 * right[1:-1] + 0.25 * right[2:]; rr[..., 0] = right[..., 0]; right = rr
    for a_ in range(len(Ic)):   # minor columns: upper points on the straight line between the major neighbours (no cracks)
        if a_ in major: continue
        pa = max(m_ for m_ in major if m_ < a_); pb = min(m_ for m_ in major if m_ > a_)
        t = (right[a_, 0, 0] - right[pa, 0, 0]) / (right[pb, 0, 0] - right[pa, 0, 0])
        right[a_, 4:] = (1 - t) * right[pa, 4:] + t * right[pb, 4:]; right[a_, 4:, 0] = right[a_, 0, 0]

    def z_on(a_, y):   # body half-width of column a_ at height y (from its lower key points)
        ys_, zs_ = right[a_, 1:6, 1], right[a_, 1:6, 0 + 2]; o_ = np.argsort(ys_); return float(np.interp(y, ys_[o_], zs_[o_]))
    arch_cols = []
    for A in arches:   # columns inside an arch: the low points sit on the arch outline; the edge columns get the arch ends
        cols = [a_ for a_ in range(len(Ic)) if A['x1'] - 0.012 <= right[a_, 0, 0] <= A['x0'] + 0.012]
        if len(cols) < 3: continue
        lo, hi = min(cols), max(cols)
        for a_ in cols:
            x = right[a_, 0, 0]
            if a_ in (lo, hi):   # arch end on key 2, the floor edge below it
                y = float(A['ay'][0] if abs(x - A['x0']) < abs(x - A['x1']) else A['ay'][-1])
                right[a_, 2] = (x, y, z_on(a_, y))
                if right[a_, 1, 1] > y - 0.04: yy = y - 0.04; right[a_, 1] = (x, yy, z_on(a_, yy))
                if right[a_, 3, 1] < y + 0.03: yy = y + 0.03; right[a_, 3] = (x, yy, z_on(a_, yy))
            else:   # arch outline on key 2; the arch line (key 3) stays unless the outline is above it
                y = yarc(A, x); p_ = (x, y, z_on(a_, y)); right[a_, 1] = right[a_, 2] = p_
                if right[a_, 3, 1] < y + 0.01: right[a_, 3] = p_
        arch_cols.append((lo, hi))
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
    pairs_all = [(a, a + 1) for a in range(ni - 1)]; pairs_major = list(zip(major[:-1], major[1:])); rowseq = {}
    for b in range(nr):
        k = b if b < ks - 1 else nr - 1 - b
        for a, a1 in (pairs_major if k >= 4 else pairs_all):
            i0, i1 = Ic[a], Ic[a1]; xm = (X[i0] + X[i1]) / 2
            ya = (right[a, k, 1] + right[a1, k, 1]) / 2; yb_ = (right[a, min(k + 1, ks - 1), 1] + right[a1, min(k + 1, ks - 1), 1]) / 2
            if k <= 1: l = 'trim'
            elif k in (2, 3) and skirt_on and 'paint' in ci: l = 'paint'   # above the measured skirt line: body colour, a clean edge
            elif k >= 5 and (FEAT and ((x_r < xm < x_f) or (ws and x_A <= xm <= x_f) or (rw and x_r <= xm <= x_C))):
                sc = under_face(i0, i1, k); l = classes[body[int(np.argmax(sc[body]))]] if body and sc[body].sum() > 0 else 'trim'   # under the glass panes
            elif k in (5, 6) and x_r < xm < x_f:      # side window band
                l = 'glass' if sg[min(i0, i1):max(i0, i1)].mean() >= 0.5 else None
            elif k >= 7 and ((ws and x_A <= xm <= x_f) or (rw and x_r <= xm <= x_C)):
                l = 'glass'
            elif k >= 7 and x_C < xm < x_A: l = 'paint'
            else: l = None
            if l is None:
                sc = under_face(i0, i1, k)
                near_end = xm > X[Ic[0]] - 0.4 or xm < X[Ic[-1]] + 0.4 if X[Ic[0]] > X[Ic[-1]] else xm < X[Ic[0]] + 0.4 or xm > X[Ic[-1]] - 0.4
                if False and near_end and lamps and sc[lamps].max() >= 0.3 * max(1e-9, sc.sum()): l = classes[lamps[int(np.argmax(sc[lamps]))]]
                else: l = classes[body[int(np.argmax(sc[body]))]] if body else 'paint'
            if k <= 1 and any(lo <= a and a1 <= hi for lo, hi in arch_cols): continue   # arch opening
            v0, v1, v2, v3 = a * nr + b, a * nr + (b + 1) % nr, a1 * nr + (b + 1) % nr, a1 * nr + b
            rowseq.setdefault(b, []).append(len(FL)); F += [(v0, v1, v2), (v0, v2, v3)]; FL += [l, l]
    bodyc = set(classes[c] for c in body) if body else {'paint'}
    for b, seq in rowseq.items():   # along each row: a lone colour change (one or two panels) follows its neighbours (clean trim lines)
        labs = [FL[q] for q in seq]
        for _ in range(2):
            new = list(labs)
            for j in range(len(labs)):
                if labs[j] not in bodyc: continue
                win = [labs[q] for q in range(max(0, j - 2), min(len(labs), j + 3)) if labs[q] in bodyc]
                if win: new[j] = max(set(win), key=win.count)
            labs = new
        for q, l in zip(seq, labs): FL[q] = FL[q + 1] = l
    if game and arch_cols:   # wheel wells: a return round the opening, an inner wall behind the tyre and a floor strip
        zin = game['track'] / 2 - game['tyre_w'] / 2 - 0.03; Vl = [V]; nV = len(V)

        def addv(p):
            nonlocal nV
            Vl.append(np.array([p], float)); nV += 1; return nV - 1

        def tri(i0, i1, i2, want, lab='trim'):
            P_ = np.vstack(Vl)
            n_ = np.cross(P_[i1] - P_[i0], P_[i2] - P_[i0])
            F.append((i0, i1, i2) if n_ @ want >= 0 else (i0, i2, i1)); FL.append(lab)
        for (lo, hi), A in zip(arch_cols, arches):
            for sg_ in (1, -1):
                def vid(a_, k):   # the existing body vertex for column a_, key k on this side
                    return a_ * nr + (k if sg_ > 0 else (nr - k) % nr)
                def P(i_): return np.vstack(Vl)[i_]
                inn = {}
                for a_ in range(lo, hi + 1):
                    ks_ = (1, 2) if a_ in (lo, hi) else (2,)
                    for k in ks_:
                        q = P(vid(a_, k)).copy(); q[2] = sg_ * zin; inn[(a_, k)] = addv(q)
                    q = P(vid(a_, 0)).copy(); q[2] = sg_ * zin; inn[(a_, 0)] = addv(q)
                for a_ in range(lo, hi):   # return along the arch outline, facing the wheel
                    o0, o1 = vid(a_, 2), vid(a_ + 1, 2); i0, i1 = inn[(a_, 2)], inn[(a_ + 1, 2)]
                    c_ = (P(o0) + P(o1)) / 2; want = np.array([A['xa'] - c_[0], A['yw'] - c_[1], 0.0])
                    tri(o0, o1, i1, want); tri(o0, i1, i0, want)
                    w_ = np.array([0, 0, sg_], float)   # inner wall
                    tri(i0, i1, inn[(a_ + 1, 0)], w_); tri(i0, inn[(a_ + 1, 0)], inn[(a_, 0)], w_)
                    fl = np.array([0, -1.0, 0])   # floor strip under the well
                    tri(inn[(a_, 0)], inn[(a_ + 1, 0)], vid(a_ + 1, 0), fl); tri(inn[(a_, 0)], vid(a_ + 1, 0), vid(a_, 0), fl)
                for a_ in (lo, hi):   # front and rear faces of the well, from the floor edge up to the arch end
                    want = np.array([A['xa'] - P(vid(a_, 2))[0], 0, 0.0])
                    for k in (1,):
                        tri(vid(a_, k), vid(a_, k + 1), inn[(a_, k + 1)], want); tri(vid(a_, k), inn[(a_, k + 1)], inn[(a_, k)], want)
        V = np.vstack(Vl)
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


def blender_body(path):
    """Body mesh from the Blender pass: welded vertices, and the class of each face (its material name in Blender:
    the outermost reference surface along the face normal)."""
    import decimate as dm
    P = load_glb(path); T = np.concatenate([p['tri'] for p in P]); FLr = np.concatenate([[p['mat']] * len(p['tri']) for p in P])
    key = np.round(T.reshape(-1, 3) / 2e-4).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    V = T.reshape(-1, 3)[idx]; F = inv.reshape(-1, 3); ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    return V, F[ok], FLr[ok].astype(object)


def tidy_classes(F, FL, rounds=4):
    """Glass and lamp faces take the body colour around them (the reference outlines are drawn on top), then lone faces
    follow their neighbours so colour edges run clean."""
    from collections import defaultdict
    ed = defaultdict(list)
    for fi, f in enumerate(F):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): ed[(min(a, b), max(a, b))].append(fi)
    nb = [[] for _ in range(len(F))]
    for fs in ed.values():
        for a in fs:
            for b in fs:
                if a != b: nb[a].append(b)
    body = {'paint', 'trim', 'chrome'}; FL = FL.copy()
    for _ in range(30):   # fill glass and lamps with the surrounding body colour
        todo = [fi for fi in range(len(F)) if FL[fi] not in body]
        if not todo: break
        ch = 0
        for fi in todo:
            nbc = [FL[q] for q in nb[fi] if FL[q] in body]
            if nbc: FL[fi] = max(set(nbc), key=nbc.count); ch += 1
        if not ch: break
    FL = np.where(np.isin(FL, list(body)), FL, 'trim').astype(object)
    for _ in range(rounds):
        new = FL.copy()
        for fi in range(len(F)):
            nbc = [FL[q] for q in nb[fi]]
            if len(nbc) >= 2 and FL[fi] not in nbc: new[fi] = max(set(nbc), key=nbc.count)
            elif len(nbc) == 3 and nbc.count(FL[fi]) == 1:
                o = [c for c in nbc if c != FL[fi]]
                if o[0] == o[1]: new[fi] = o[0]
        FL = new
    return FL


def classify_faces(V, F, T, L, k=10):
    """Colour class of each body face from the nearest reference faces (paint, trim, chrome), then tidied over neighbours."""
    from scipy.spatial import cKDTree
    body = np.isin(L, ['paint', 'trim', 'chrome', 'carbon'])
    Lb = np.where(L[body] == 'carbon', 'trim', L[body]); Cb = T[body].mean(1)
    tree = cKDTree(Cb); C = V[F].mean(1); d, ix = tree.query(C, k=k)
    names = ['paint', 'trim', 'chrome']; sc = np.zeros((len(F), 3))
    for j, nm in enumerate(names): sc[:, j] = ((Lb[ix] == nm) / (d + 0.005)).sum(1)
    lab = sc.argmax(1)
    # face neighbours through shared edges; a face follows the clear majority around it
    from collections import defaultdict
    ed = defaultdict(list)
    for fi, f in enumerate(F):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): ed[(min(a, b), max(a, b))].append(fi)
    nb = [[] for _ in F]
    for fs in ed.values():
        for a in fs:
            for b in fs:
                if a != b: nb[a].append(b)
    for _ in range(3):
        new = lab.copy()
        for fi in range(len(F)):
            if not nb[fi]: continue
            cnt = np.bincount(lab[nb[fi]], minlength=3)
            if cnt.max() >= 2 and cnt.argmax() != lab[fi] and cnt[lab[fi]] == 0: new[fi] = cnt.argmax()
        lab = new
    return np.array([names[i] for i in lab], dtype=object)


def build_decimated(key, ref_dir, out_dir):
    """Low-poly model straight from the reference (only for references whose licence allows derived models)."""
    import decimate as dm
    C = CARS[key]; T, L, Wg, info = measure(key, ref_dir); M = np.array(info['ref_matrix']); P = load_glb(os.path.join(ref_dir, C['file']))
    parts = []; nt = 0
    for p in P:
        for flt, cls, ratio in C['parts']:
            if not flt(p['node'], p['mat']): continue
            G = (p['tri'] @ M[:3, :3].T) + M[:3, 3]
            if np.linalg.det(M[:3, :3]) < 0: G = G[:, ::-1]
            V, F = dm.weld(G, 2e-4)
            if ratio < 1 and len(F) > 60: V, F = dm.simplify(V, F, max(12, int(len(F) * ratio)))
            parts.append(('skin_%s_%d' % (cls, len(parts)), cls, V, F)); nt += len(F); break
    os.makedirs(out_dir, exist_ok=True); write_glb(os.path.join(out_dir, key + '.glb'), parts, flat='crease')
    allV = np.concatenate([q[2] for q in parts])
    info.update(tris=int(nt), parts=len(parts), length=float(np.ptp(allV[:, 0])), height=float(np.ptp(allV[:, 1])), width=float(np.ptp(allV[:, 2])))
    return info


def build(key, ref_dir, out_dir):
    if CARS[key].get('mode') == 'decimate': return build_decimated(key, ref_dir, out_dir)
    T, L, Wg, info = measure(key, ref_dir)
    C = CARS[key]; secs = sections(T, L, ns=C.get('ns', 220), nk=C.get('nk', 72))
    P0, Tp = rings_polar(secs, nj=C.get('nj', 49), med=C.get('med', 13), smooth=C.get('smooth', 1), game=info['game'])
    globals()['_TL'] = (T, L)
    V, F, FL = build_mesh(secs, P0, Tp, {**info['opts'], 'game': info['game']})
    if os.environ.get('BODY_OUT'):   # the lofted body alone, as the cage for the Blender pass
        write_glb(os.path.join(os.environ['BODY_OUT'], key + '_cage.glb'), [('cage', 'paint', V, F)], flat=False)
    bp = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blender_bodies', key + '_body.glb')
    if C.get('blender_body') and os.path.exists(bp):   # body shape from the Blender pass (cage shrink-wrapped onto the reference)
        V, F, FL = blender_body(bp); FL = tidy_classes(F, FL)
    dec, panes = feature_decals(T, L, V, F, key) if C.get('lowpoly') else ([], [])
    if panes:   # body faces fully under a pane or lamp take its class (nothing else shows through it)
        import cv2
        for pc, o, u, w, n, P2 in panes:
            inside = np.ones(len(F), bool)
            small = np.max(np.linalg.norm(V[F] - V[F][:, [1, 2, 0]], axis=2), 1) < 0.08
            for c_ in (range(3) if pc == 'glass' else ('c',)):   # glass: whole face inside; lamps: centre inside (small faces only)
                q = (V[F[:, c_]] if c_ != 'c' else V[F].mean(1)) - o; d2 = np.stack([q @ u, q @ w], 1).astype(np.float32); near = np.abs(q @ n) < 0.15
                ins = np.array([cv2.pointPolygonTest(P2, (float(a_), float(b_)), False) >= 0 for a_, b_ in d2])
                inside &= ins & near & (small if c_ == 'c' else True)
            FL = np.where(inside, pc, FL).astype(object)
    parts = smooth_normals_split(V, F, FL)
    parts += dec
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
