"""Body, cabin and wheels of the Holden wagon from the CC BY 4.0 reference (credit: Nieve5677): every panel stays a separate part.
Changes to the reference: simplified, re-scaled to the game's track and wheelbase, badges and plate text removed, the off-road
trim painted body colour (closer to a VY Berlina), engine compartment opened."""
import os, sys, pickle
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import car_skin as cs
from meshkit import *
REF = 'holden_adventra_lx6_vz_2005.glb'
M = np.array([[0, -0.010032811459313515, 0, -0.16731005421573864], [0, 0, 0.010032811459313515, -0.5553540513870368], [-0.009416927811600135, 0, 0, 0]])   # right-hand drive: no mirroring


def components(ref_dir, cache='/tmp/vy_comp.pkl'):
    if os.path.exists(cache): return pickle.load(open(cache, 'rb'))
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    out = []
    for p in cs.load_glb(os.path.join(ref_dir, REF)):
        T = p['tri'] @ M[:, :3].T + M[:, 3]; k = np.round(T.reshape(-1, 3) / 1e-4).astype(np.int64); _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
        V = T.reshape(-1, 3)[i]; F = inv.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]]]); n, l = cg.connected_components(sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(V),) * 2), directed=False); lf = l[F[:, 0]]; o = np.argsort(lf, kind='stable'); st = np.flatnonzero(np.r_[True, np.diff(lf[o]) > 0, True])
        for a, b in zip(st[:-1], st[1:]):
            f = F[o[a:b]]; u, g = np.unique(f, return_inverse=True); v = V[u]; g = g.reshape(-1, 3)
            out.append(dict(n=int(p['node'].split('_')[1]), mat=p['mat'], V=v, F=g, lo=v.min(0), hi=v.max(0), area=.5 * np.linalg.norm(np.cross(v[g[:, 1]] - v[g[:, 0]], v[g[:, 2]] - v[g[:, 0]]), axis=1).sum()))
    pickle.dump(out, open(cache, 'wb')); return out


def side(c): return 'R' if c[2] > 0 else 'L'


def classify(o):
    """-> (part, material, keep ratio) or None to drop, or 'near' to join the closest big panel."""
    n, lo, hi, a = o['n'], o['lo'], o['hi'], o['area']; c = (lo + hi) / 2; S = side(c); sz = hi - lo; az = abs(c[2])
    if n == 2: return 'interior', 'interior', .36
    if n == 3: return 'mirror_' + S, 'mirror', .3
    if n == 4: return 'headlamp_' + S, 'amber', .5
    if n == 5:
        if c[0] < -2.3: return 'glass_rear', 'glass', .07
        if sz[2] > 1: return 'glass_ws', 'glass', .07
        return 'glass_%s%s' % ('Q' if c[0] < -1.5 else 'R' if c[0] < -.5 else 'F', S), 'glass', .07
    if n in (6, 7, 8, 9): return None
    if n in (17, 18, 19, 36, 35, 37, 38, 39, 40): return None                      # honeycomb, badges, letters, bleed screws
    if n in range(54, 63) or n in range(50, 54): return ('wheel', 'alloy' if n < 54 else 'tyre', .09) if S == 'R' and c[0] > 1 else None
    if n == 22: return ('wheel', 'disc', .5) if S == 'R' and c[0] > 1 else None
    if n == 21 and -1.74 < c[0] < 1.3 and sz[0] < .1: return ('caliper', 'disc', .15) if S == 'R' and c[0] > 1 else None
    if n == 21: return 'bumper_R', 'paint', .3
    if n == 10: return ('under', 'black', 1) if a > 1 else None if a > .25 and c[0] > 2 else ('cowl', 'black', 1)
    if n == 11:
        if a > .24 and c[0] < -2.5: return 'tailgate', 'trim', .12
        if sz[0] > 1.5: return 'skirt_' + S, 'paint', .15
        if sz[0] > .15: return ('flare_%s%s' % ('F' if c[0] > 0 else 'R', S), 'paint', .12)
        return ('skirt_' + S, 'paint', .15) if a > .01 else None
    if n == 12: return ('shell' if sz[2] > .5 or c[0] < -1.4 else 'door_%s%s' % ('F' if c[0] > -.2 else 'R', S), 'trim', .06)
    if n == 13: return 'mirror_' + S, 'trim', .09
    if n == 14: return ('tailgate', 'trim', .15) if c[0] < -2 else ('cowl', 'trim', .08)
    if n == 15: return ('rails_' + S, 'trim', .2) if a > .003 and c[1] > .9 else None
    if n == 16: return None
    if n == 20: return None if (a > .04 and sz[2] < .9 or sz[2] < .3) and az < .1 else ('bumper_F', 'paint' if az > .3 else 'trim', .3)
    if n == 23:
        if c[0] < -2.15: return 'tailgate', 'paint', .3
        return 'shell', 'paint', .30
    if n == 24: return 'door_%s%s' % ('F' if c[0] > -.3 and hi[0] > -.2 else 'R', S), 'paint', .2
    if n == 25: return ('bonnet', 'paint', .5) if c[0] > 0 else ('bumper_R', 'paint', .35)
    if n == 26: return 'bumper_F', 'paint', .3
    if n == 27: return 'guard_' + S, 'paint', .28
    if n == 28 or n == 30: return None
    if n == 29: return ('bumper_F' if c[0] > 0 else 'bumper_R', 'trim', .08) if a > .1 else None
    if n == 31: return None
    if n == 32: return ('tail_' + S, 'chrome', .06) if az > .6 else ('tailgate', 'chrome', .1) if a > .02 else None
    if n == 33: return 'tailpipe', 'chrome', .25
    if n == 34: return ('headlamp_' if c[1] > .05 else 'foglamp_') + S, 'chrome', .3 if a > .08 else .05
    if n in (41, 42, 43, 44, 45, 46):
        if c[0] < -2: return ('tailgate' if az < .4 else 'tail_' + S), 'lens', .07
        if c[0] < 1.2: return None
        return ('headlamp_' if c[1] > .05 else 'foglamp_') + S, 'lens', .07
    if n in (47, 48, 49): return ('tail_' + S if az > .5 else 'tailgate', 'redlens', .025 if a > .05 else .06)
    return None


def build(ref_dir, md):
    C = components(ref_dir); by = {}
    for o in C:
        r = classify(o)
        if r is None or (o['area'] < 4e-4 and r[0] not in ('interior',)): continue
        by.setdefault((r[0], r[1]), []).append((o, r[2]))
    for (part, mat), L in by.items():
        for o, k in L:
            V, F = o['V'], o['F']
            if part == 'wheel' and mat == 'alloy': k = .35
            if part == 'under': F = F[V[F].mean(1)[:, 0] < .95]          # the engine compartment is ours
            t = max(8, int(len(F) * k))
            fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
            V2, F2 = qem(V, F, t, .0012 if mat == 'paint' else .004) if len(F) > 40 and k < 1 else (V, F)
            # normals from the full-detail surface: smooth reflections on few triangles
            P, G, N = crease(V2, F2, 34); _, H, HN = crease(V, F, 34); HV = _
            _, ix = cKDTree(HV).query(P, k=min(6, len(HV))); Q = HN[ix]; d = (Q * N[:, None]).sum(2); b = d.argmax(1); best = Q[np.arange(len(P)), b]; ok = d[np.arange(len(P)), b] > .75
            N = np.where(ok[:, None], best, N); md.raw(part, mat, P, G, norm(N))
    return md


if __name__ == '__main__':
    md = Model(); build(sys.argv[1], md); print('body tris', md.tris())
    for k, L in sorted(md.parts.items()): print('  %-12s %6d  %s' % (k, sum(len(p[2]) for p in L), sorted({p[0] for p in L})))
    md.save(sys.argv[2])
