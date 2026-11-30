"""Quadric edge-collapse mesh simplification (Garland and Heckbert), pure NumPy + heapq.

simplify(V, F, target_faces) -> (V2, F2)
- V: n x 3 float, F: m x 3 int (welded mesh: shared vertices)
- open edges keep their place (boundary planes are added to the quadrics)
- a collapse that flips a face or makes a sliver is refused
"""
import heapq
import numpy as np


def weld(T, tol=1e-4):
    """Triangles (m x 3 x 3) to a welded mesh (V, F)."""
    P = T.reshape(-1, 3); key = np.round(P / tol).astype(np.int64)
    _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    V = P[idx]; F = inv.reshape(-1, 3)
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return V, F


def _plane_q(n, d):
    p = np.array([n[0], n[1], n[2], d]); return np.outer(p, p)


def simplify(V, F, target, boundary_w=20.0, max_err=None):
    V = V.astype(np.float64).copy(); F = F.copy(); nv = len(V)
    alive_f = np.ones(len(F), bool)
    vf = [set() for _ in range(nv)]
    for fi, f in enumerate(F):
        for v in f: vf[v].add(fi)
    Q = np.zeros((nv, 4, 4))
    e1 = V[F[:, 1]] - V[F[:, 0]]; e2 = V[F[:, 2]] - V[F[:, 0]]; N = np.cross(e1, e2); A = np.linalg.norm(N, axis=1)
    Nn = N / np.maximum(A, 1e-20)[:, None]; D = -(Nn * V[F[:, 0]]).sum(1)
    for fi, f in enumerate(F):
        q = _plane_q(Nn[fi], D[fi]) * max(A[fi], 1e-12)
        for v in f: Q[v] += q
    # boundary edges: a plane through the edge, perpendicular to the face
    ec = {}
    for fi, f in enumerate(F):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            k = (min(a, b), max(a, b)); ec.setdefault(k, []).append(fi)
    for (a, b), fs in ec.items():
        if len(fs) == 1:
            fi = fs[0]; e = V[b] - V[a]; L = np.linalg.norm(e)
            if L < 1e-12: continue
            n = np.cross(e, Nn[fi]); nl = np.linalg.norm(n)
            if nl < 1e-12: continue
            n /= nl; q = _plane_q(n, -n @ V[a]) * boundary_w * L * L
            Q[a] += q; Q[b] += q
    ver = np.zeros(nv, int); alive_v = np.ones(nv, bool)

    def cost(a, b):
        q = Q[a] + Q[b]; A3 = q[:3, :3]; bvec = -q[:3, 3]
        cands = [V[a], V[b], 0.5 * (V[a] + V[b])]
        try:
            if abs(np.linalg.det(A3)) > 1e-12:
                x = np.linalg.solve(A3, bvec)
                if np.linalg.norm(x - 0.5 * (V[a] + V[b])) < 2 * np.linalg.norm(V[a] - V[b]) + 1e-9: cands.insert(0, x)
        except np.linalg.LinAlgError:
            pass
        best = None
        for x in cands:
            h = np.append(x, 1.0); c = h @ q @ h
            if best is None or c < best[0]: best = (c, x)
        return best
    heap = []
    for (a, b) in ec:
        c, x = cost(a, b); heap.append((c, a, b, ver[a], ver[b], tuple(x)))
    heapq.heapify(heap); nf = len(F)

    def flips(v, x, skip):
        for fi in vf[v]:
            if not alive_f[fi] or fi in skip: continue
            f = F[fi]; p = [V[u] for u in f]; o = np.cross(p[1] - p[0], p[2] - p[0])
            p2 = [x if u == v else V[u] for u in f]; n2 = np.cross(p2[1] - p2[0], p2[2] - p2[0])
            if o @ n2 <= 0: return True
            l = max(np.linalg.norm(p2[1] - p2[0]), np.linalg.norm(p2[2] - p2[1]), np.linalg.norm(p2[0] - p2[2]))
            if np.linalg.norm(n2) < 0.02 * l * l: return True   # sliver
        return False
    while nf > target and heap:
        c, a, b, va, vb, x = heapq.heappop(heap)
        if not (alive_v[a] and alive_v[b]) or ver[a] != va or ver[b] != vb: continue
        if max_err is not None and c > max_err: break
        x = np.array(x); shared = vf[a] & vf[b]
        # link condition: the two ends share exactly the vertices of the faces on the edge
        na = {u for fi in vf[a] if alive_f[fi] for u in F[fi]} - {a}; nb = {u for fi in vf[b] if alive_f[fi] for u in F[fi]} - {b}
        opp = {u for fi in shared if alive_f[fi] for u in F[fi]} - {a, b}
        if (na & nb) != opp: continue
        if flips(a, x, shared) or flips(b, x, shared): continue
        for fi in shared:
            if alive_f[fi]: alive_f[fi] = False; nf -= 1
        for fi in vf[b]:
            if alive_f[fi]: F[fi][F[fi] == b] = a; vf[a].add(fi)
        vf[a] -= shared; alive_v[b] = False; V[a] = x; Q[a] = Q[a] + Q[b]; ver[a] += 1
        nbr = {u for fi in vf[a] if alive_f[fi] for u in F[fi]} - {a}
        for u in nbr:
            cc, xx = cost(a, u); heapq.heappush(heap, (cc, min(a, u), max(a, u), ver[min(a, u)], ver[max(a, u)], tuple(xx)))
    F2 = F[alive_f]; used = np.unique(F2); remap = -np.ones(nv, int); remap[used] = np.arange(len(used))
    return V[used], remap[F2]
