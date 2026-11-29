"""Fuselage profile tables (P.prof in tools/src/ride.js) measured from reference aircraft models.
At each station along the length: the fuselage half-width, top and bottom, taken only where the body is 'thick' (so wings, fins
and strakes, which are thin, do not count) and leaving out canopy glass and external stores.
Usage: python3 tools/air_profile.py <reference.glb> <key> <game length m> <up axis> <length axis> <lateral axis> [exclude material ...]
References used (credit): F-104 Starfighter by Mikhail_Zelenov, F/A-18E by Jeyhun1985 (both CC BY 4.0, Sketchfab)."""
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from car_skin import load_glb

def profile(path, L_game, up, ln, lat, skip=(), n=17, h=0.035):
    from scipy import ndimage
    P = load_glb(path); T = np.concatenate([p['tri'] for p in P if p['mat'] not in skip]); V = T.reshape(-1, 3)
    zs = V[:, ln]; top_pt = V[np.argmax(V[:, up])]; tail_sign = np.sign(top_pt[ln] - zs.mean())
    nose = zs.min() if tail_sign > 0 else zs.max(); tail = zs.max() if tail_sign > 0 else zs.min(); s = L_game / abs(tail - nose)
    latc = np.median(V[:, lat])
    # game-scale coordinates: a = along (0 at the nose), b = up, c = lateral
    A = np.stack([(T[..., ln] - nose) * np.sign(tail - nose) * s, T[..., up] * s, (T[..., lat] - latc) * s], -1)
    lo = A.reshape(-1, 3).min(0) - 2 * h; dims = np.ceil((A.reshape(-1, 3).max(0) + 2 * h - lo) / h).astype(int)
    G = np.zeros(dims, bool)
    # surface voxels: points sampled over each triangle no further apart than half a voxel
    e = np.max([np.linalg.norm(A[:, i] - A[:, (i + 1) % 3], axis=1) for i in range(3)], 0); nsub = np.clip(np.ceil(e / (0.5 * h)).astype(int), 1, 60)
    for k in np.unique(nsub):
        tr = A[nsub == k]; uv = [(i / k, j / k) for i in range(k + 1) for j in range(k + 1 - i)]
        for u, v in uv:
            pnt = tr[:, 0] * (1 - u - v) + tr[:, 1] * u + tr[:, 2] * v; ix = ((pnt - lo) / h).astype(int); G[ix[:, 0], ix[:, 1], ix[:, 2]] = True
    G = ndimage.binary_closing(G, iterations=1)
    out = []
    for f in np.linspace(0, 0.985, n):
        ia = int(round((f * L_game - lo[0]) / h)); ia = min(max(ia, 0), dims[0] - 1)
        S2 = ndimage.binary_fill_holes(G[max(0, ia - 1):ia + 2].any(0))          # cross-section, filled
        lab, nl = ndimage.label(S2)
        if nl == 0: out.append(None); continue
        # the piece on the centreline: the largest one crossing the middle column
        cc = int(round(-lo[2] / h)); ids = [l for l in np.unique(lab[:, cc]) if l]
        if not ids: ids = list(range(1, nl + 1))
        best = max(ids, key=lambda l: (lab == l).sum()); M = lab == best
        rows = np.where(M.any(1))[0]; half = np.array([(np.abs(np.where(M[r])[0] - cc).max() * h if M[r].any() else 0.0) for r in range(M.shape[0])])
        w = np.percentile(half[rows], 95) if rows.size else 0
        # top and bottom where the section is still a third of the body width: a fin or a pitot is not body
        body = rows[half[rows] >= max(0.33 * w, 0.03)]
        if not body.size: body = rows
        top = lo[1] + (body.max() + 1) * h; bot = lo[1] + body.min() * h
        # the width ignores wing roots and strakes: the widest row that is not thin
        # width: walk out from the centreline while each column is still a good part of the centre's height (a wing is thin)
        ext = M.sum(0) * h; hc = ext[cc] if ext[cc] > 0 else ext.max(); wid = h
        for d in range(1, M.shape[1]):
            okc = [c for c in (cc - d, cc + d) if 0 <= c < M.shape[1] and ext[c] >= 0.4 * hc]
            if not okc: break
            wid = d * h
        out.append([round(float(f), 3), round(float(max(wid, 0.02)), 3), float(top), float(bot)])
    return [o for o in out if o], s

if __name__ == '__main__':
    path, key, L = sys.argv[1], sys.argv[2], float(sys.argv[3]); up, ln, lat = map(int, sys.argv[4:7]); skip = set(sys.argv[7:])
    rows, s = profile(path, L, up, ln, lat, skip)
    # centre the table on the reference's mid-body centreline (the game's fuselage axis sits at y = 0 there)
    mid = [r for r in rows if 0.3 <= r[0] <= 0.7]; yc = float(np.mean([(r[2] + r[3]) / 2 for r in mid]))
    rows = [[r[0], r[1], round(r[2] - yc, 3), round(r[3] - yc, 3)] for r in rows]
    print(json.dumps({'key': key, 'scale': s, 'prof': rows}))
