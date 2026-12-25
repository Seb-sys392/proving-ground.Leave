"""python3 tools/vy/truck.py <reference folder> <out.glb> : the complete Trophy Truck.
Body, tube chassis, cockpit, suspension arms, wheels and exhaust: simplified from "Trophy Truck" by DR1KING100K, CC BY 4.0
(re-scaled, un-mirrored, recoloured, logos and text removed, split into parts). Engine, dry sump, coolers, fuel, electrics,
belts, hoses and gearbox: original geometry. Node names and extras as in bay.py."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import car_skin as cs
import bay
from meshkit import *
MATS.update({'cage': ((.70, .71, .72), .3, .38, 1, None), 'carbon': ((.022, .023, .025), .25, .38, 1, None), 'lamp': ((.9, .92, .95), .1, .15, 1, (.45, .46, .48)), 'lcd': ((.02, .05, .08), 0, .2, 1, (.02, .12, .2)),
             'net': ((.02, .02, .021), 0, .85, 1, None), 'arm': ((.30, .29, .27), .75, .42, 1, None), 'blue': ((.02, .07, .35), .6, .35, 1, None), 'red': ((.42, .015, .012), .5, .4, 1, None), 'braid': ((.33, .34, .36), .85, .5, 1, None), 'taillamp': ((.6, .02, .01), 0, .2, 1, (.25, .01, 0))})
M = np.array([[0, 0, .8303154744163365, -.30874302978061374], [0, 1.0132555695094008, 0, -.7706454567235194], [-.9438014220296789, 0, 0, 0]])


def reference(m, ref_dir):
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    P = cs.load_glb(os.path.join(ref_dir, 'trophy_truck.glb')); q = np.concatenate([p['tri'].reshape(-1, 3) for p in P if p['node'].startswith('SpareTire')]) @ M[:, :3].T + M[:, 3]; spare_c = (q.min(0) + q.max(0)) / 2

    def put(part, mat, V, F, k=1.0, deg=40):
        if k < 1 and len(F) > 60: V, F = qem(V, F, int(len(F) * k), .003)
        m.add(part, mat, (V, F), deg)
    for i, p in enumerate(P):
        n, mt = p['node'], p['mat']; q = (p['tri'] @ M[:, :3].T + M[:, 3])[:, ::-1]; key = np.round(q.reshape(-1, 3) / 2e-4).astype(np.int64); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); V = q.reshape(-1, 3)[ix]; F = inv.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        if not len(F): continue
        # the body is squeezed lengthwise to the game's wheelbase; anything round goes back to one scale about its own centre
        rd = (1.0133, [1.548, -.35, 0]) if n.startswith(('RIM_RF', 'TYRE_RF', 'Disc_RF', 'Caliper_RF')) else (.9438, spare_c) if n.startswith('SpareTire') else (.9438, None) if n.startswith('STEER') else None
        if rd: c = np.array(rd[1]) if rd[1] is not None else (V.min(0) + V.max(0)) / 2; V = c + (V - c) * [rd[0] / .8303154744, rd[0] / 1.0132555695, 1]
        _, l = cg.connected_components(sp.coo_matrix((np.ones(2 * len(F)), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2), directed=False); lf = l[F[:, 0]]; C = [F[lf == j] for j in np.unique(lf)]
        box_ = lambda f: (V[np.unique(f)].min(0), V[np.unique(f)].max(0)); s = 'R' if V[:, 2].mean() > 0 else 'L'
        if n.startswith('Body_'):
            mat = 'paint' if n.startswith('Body_Material') else 'carbon'
            for f in C:
                lo, hi = box_(f); part = 'body_front' if lo[0] > .6 and hi[0] > .85 else 'body_rear' if hi[0] < -.6 else 'body_cab'; put(part, mat, V, f)
        elif n.startswith(('RIM_RF', 'TYRE_RF', 'Disc_RF')): put('wheel', {'R': 'alloy', 'T': 'tyre', 'D': 'disc'}[n[0]], V, F, .75 if n[0] == 'R' else 1)
        elif n.startswith('Caliper_RF'): put('caliper', 'red', V, F, .6)
        elif n.startswith('HubRF'): put('upright', 'arm', V, F)
        elif n.startswith('Lower_Wish_Bone_RF'): put('arm_lo', 'arm', V, F)
        elif n.startswith('Upper_Wish_bone_RF'): put('arm_up', 'arm', V, F)
        elif n.startswith('Swing_Arm_RR'): put('trail_arm', 'arm', V, F)
        elif n.startswith('Rear Axel'): put('axle', 'arm', V, F)
        elif n.startswith(('RIM_', 'TYRE_', 'Disc_', 'Caliper_', 'Hub', 'Lower_', 'Upper_', 'Swing_', 'Shocks', 'Coils', 'Torsion', 'Plaque', 'radiator', 'Batteries', 'Bolts')) or 'radtext' in mt: continue
        elif n.startswith('Cage'): put('cage', 'cage', V, F)
        elif n.startswith('bodypanels'):
            for f in C:
                lo, hi = box_(f); part = 'cooler_duct' if lo[0] > 1.4 else 'skid_front' if hi[1] < -.38 and lo[0] > 0 else 'panels'; put(part, 'carbon', V, f)
        elif n.startswith('Door Nets'): put('nets', 'net', V, F)
        elif n.startswith('HeadLight'):
            for f in C: put('lights_roof' if box_(f)[0][0] < 1.5 else 'lights_bar', 'lamp' if 'Details' in mt else 'plastic', V, f)
        elif n.startswith('RearLight'): put('lights_rear', 'taillamp' if 'Details' in mt else 'plastic', V, F)
        elif n.startswith('SpareTire'): put('spare', 'tyre' if 'tire' in mt else 'alloy', V, F, .8)
        elif n.startswith(('wheel strap', 'Plane.001')): put('spare_strap', 'red' if 'netting' in mt else 'steel', V, F)
        elif n.startswith('Fuel Tank'):
            for f in C:
                lo, hi = box_(f); put('fuel_cell' if hi[0] > -.6 or hi[1] < .5 and lo[1] > .4 else 'fuel_fill', 'black' if 'Rubbers' in mt else 'cast', V, f)
        elif n.startswith('Circle'): continue
        elif n.startswith('Engine_SUB0'):
            for f in C:
                lo, hi = box_(f); a = max(abs(lo[2]), abs(hi[2])); s2 = 'R' if lo[2] + hi[2] > 0 else 'L'
                if a > .7 and hi[2] - lo[2] < .9: put('exhaust_' + s2 if len(f) > 500 else 'header_' + s2, 'heat' if len(f) < 500 else 'steel', V, f)
        elif n.startswith('Engine_SUB2'):
            for f in C:
                lo, hi = box_(f)
                if len(f) > 240: put('airbox', 'carbon', V, f)
        elif n.startswith('Engine'): continue
        elif n.startswith('Digital'): put('cockpit', 'lcd', V, F)
        elif n.startswith(('STEER',)): put('steer_wheel', 'plastic', V, F)
        else: put('cockpit', 'carbon' if 'Carbon' in mt else 'red' if 'Extinguishers_SUB0' in n else 'steel' if 'Metal' in mt else 'interior', V, F)


CR = (.06, 0.)
CYL = [('L' if i % 2 == 0 else 'R', x) for i, x in enumerate((1.205, 1.182, 1.081, 1.058, .957, .934, .833, .810))]
XB = 1.365
PUL = {'crank': (.06, 0, .070, 1), 'alt': (.215, .225, .040, 1), 'wp': (.315, .005, .058, -1), 'ps': (.215, -.225, .046, 1), 'dry': (-.045, -.205, .050, 1)}


def works(m):
    A = lambda part, mat, mm, deg=38, **k: (m.add(part, mat, mm, deg), m.meta.setdefault(part, {}).update(k)); E = lambda part, mat, mm, deg=38: A(part, mat, mm, deg, g='engine')
    H = lambda part, mat, P, r, a, b, n=12, seg=8: (A(part, mat, tube(P, r, n, seg), hose=[a, b]), m.line(part, bez(P, 12)))
    y0 = CR[0]; h = np.sqrt(.5); deck = .225
    # ---- 7 litre 90 degree V8 ----
    out = [(-.12, y0 - .085), (.12, y0 - .085), (.13, y0 + .01), (deck * h + .06, y0 + deck * h - .06), (deck * h - .06, y0 + deck * h + .06), (.035, y0 + .15), (-.035, y0 + .15), (-deck * h + .06, y0 + deck * h + .06), (-deck * h - .06, y0 + deck * h - .06), (-.13, y0 + .01)]
    X = lambda V, x: np.stack([V[:, 2] + x, V[:, 1], -V[:, 0]], 1); V, F = extrude(out, .525, .006); E('eng_block', 'cast', (X(V, .745), F))
    for s in (-1, 1):
        for x in (.80, .90, 1.0, 1.10, 1.20): E('eng_block', 'cast', at(box(.012, .11, .018, .003), x, y0 + .04, s * .145, rx=-s * 25))
    V, F = extrude([(-.10, y0 - .08), (.10, y0 - .08), (.115, y0 + .05), (.08, y0 + .20), (-.08, y0 + .20), (-.115, y0 + .05)], .055, .007); E('eng_block', 'blue', (X(V, 1.27), F))
    E('sump', 'black', at(box(.50, .055, .25, .02, .012), 1.005, y0 - .112, 0)); [E('sump', 'black', at(box(.44, .008, .010, .002), 1.005, y0 - .143, z)) for z in np.linspace(-.09, .09, 5)]
    for s, S in ((-1, 'L'), (1, 'R')):
        xs = [x for q, x in CYL if q == S]; xc = np.mean(xs); T = lambda mm, r, off=0, x=0: at(at(mm, 0, r, off), x, y0, 0, rx=s * 45)
        E('eng_head_' + S, 'cast', T(box(.50, .085, .17, .008), deck + .042, 0, xc)); [E('eng_head_' + S, 'cast', T(box(.014, .055, .012, .003), deck + .04, s * .09, x)) for x in np.linspace(xc - .22, xc + .22, 7)]
        E('eng_rocker_' + S, 'red', T(box(.49, .075, .115, .012, .012, 3), deck + .124, 0, xc)); E('eng_rocker_' + S, 'cast', T(box(.50, .010, .13, .012, .003, 3), deck + .088, 0, xc)); [E('eng_rocker_' + S, 'red', T(box(.44, .008, .007, .002), deck + .163, o, xc)) for o in (-.03, -.01, .01, .03)]
        for x in np.linspace(xc - .22, xc + .22, 5): [E('eng_rocker_' + S, 'zinc', T(cyl(.006, .012, 6), deck + .098, o, x)) for o in (-.055, .055)]
        E('eng_rocker_' + S, 'cast', T(cyl(.022, .03, 18, b=.004), deck + .172, 0, xc + .20)); E('header_' + S, 'steel', at(box(.45, .055, .010, .006), 1.0, y0 + .142, s * .238, rx=-s * 45))
        # one coil for each cylinder on a rail above the cover, with a short lead to its plug
        E('coils_' + S, 'cast', T(box(.44, .008, .05, .004), deck + .185, s * .02, xc))
        for x in xs:
            E('coils_' + S, 'plastic', T(box(.042, .042, .05, .005, .004), deck + .208, s * .02, x)); c = np.array([x, y0 + (deck + .20) * h - s * s * .035, s * ((deck + .20) * h + .035)]); e = np.array([x + .012, y0 + (deck + .03) * h - .068, s * ((deck + .03) * h + .068)])
            E('leads_' + S, 'red', tube([c, c + [.004, -.035, s * .035], e + [0, .04, s * .035], e], .0045, 8, 6)); E('leads_' + S, 'rubber', tube([e + [0, .014, s * .012], e - [0, .004, s * .006]], .011, 8, smooth=False))
    # ---- eight short runners into a plenum, throttle at the front, air filter hat on top (from the reference) ----
    V, F = extrude([(-.13, y0 + .165), (.13, y0 + .165), (.10, y0 + .225), (-.10, y0 + .225)], .48, .008); E('eng_intake', 'cast', (X(V, .767), F)); E('eng_intake', 'cast', at(box(.46, .075, .16, .025, .015, 5), 1.005, y0 + .285, 0), 50)
    for S, x in CYL: s = -1 if S == 'L' else 1; E('eng_intake', 'cast', tube([(x, y0 + .275, s * .07), (x, y0 + .262, s * .115), (x, y0 + .205, s * .135)], .024, 12, 5)); E('fuel_rail', 'blue', at(cyl(.009, .05, 10), x, y0 + .27, s * .158, rx=-s * 25))
    for s in (-1, 1): E('fuel_rail', 'blue', tube([(.78, y0 + .297, s * .170), (1.235, y0 + .297, s * .170)], .011, 10, smooth=False))
    E('fuel_rail', 'braid', tube([(1.235, y0 + .297, -.17), (1.27, y0 + .30, -.10), (1.27, y0 + .30, .10), (1.235, y0 + .297, .17)], .007, 8)); E('fuel_rail', 'blue', at(cyl(.02, .04, 16), .77, y0 + .31, -.17))
    E('throttle', 'cast', at(cyl(.052, .05, 28, b=.004), 1.02, y0 + .335, 0)); E('throttle', 'plastic', at(box(.035, .035, .04, .004), 1.02, y0 + .335, -.07)); E('throttle', 'steel', at(cyl(.02, .006, 16, 'z'), 1.02, y0 + .335, .058))
    E('sens_map', 'plastic', at(box(.03, .025, .035, .004), .80, y0 + .335, .04))
    # ---- front drive: water pump, alternator, steering pump, dry sump pump with four stages ----
    bay.PUL = PUL; bay.XB = XB; P = bay.belt_path(); n = len(P); d = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0)); q = np.stack([d[:, 1], -d[:, 0]], 1); V = np.concatenate([np.c_[np.full(n, XB + a), (P + q * b)[:, 1], (P + q * b)[:, 0]] for a, b in ((-.0125, 0), (-.0125, .0045), (.0125, .0045), (.0125, 0))]); E('belt', 'rubber', (V, np.concatenate([[(j * n + i, j * n + (i + 1) % n, (j + 1) % 4 * n + (i + 1) % n), (j * n + i, (j + 1) % 4 * n + (i + 1) % n, (j + 1) % 4 * n + i)] for j in range(4) for i in range(n)])))
    for nm, part, mat in (('crank', 'pul_crank', 'iron'), ('alt', 'pul_alt', 'steel'), ('wp', 'pul_wp', 'blue'), ('ps', 'pul_ps', 'blue'), ('dry', 'pul_dry', 'blue')):
        y, z, r, s = PUL[nm]; w = .028; pr = [(0, -w / 2), (r * .5, -w / 2), (r * .55, -w * .2), (r * .82, -w * .2), (r + .004, -w / 2), (r + .004, -w * .42)] + [(r - (.003 if i % 2 else 0), -w * .42 + w * .84 * i / 8) for i in range(9)] + [(r + .004, w * .42), (r + .004, w / 2), (r * .84, w / 2), (r * .78, w * .1), (r * .34, w * .1), (r * .3, w * .6), (0, w * .6)]
        E(part, mat, at(lathe(pr, 30, 'x'), XB, y, z)); [E(part, 'black', at(cyl(r * .12, .004, 10, 'x'), XB + w * .12, y + r * .58 * np.cos(a), z + r * .58 * np.sin(a))) for a in np.arange(5) * 2 * np.pi / 5]; m.meta[part]['spin'] = [XB, y, z, round(PUL['crank'][2] / r * s, 3)]
    y, z = PUL['wp'][:2]; E('water_pump', 'cast', at(cyl(.06, .05, 26, 'x', .006), 1.325, y - .01, z)); [E('water_pump', 'cast', tube([(1.322, y - .03, z), (1.318, y - .06, z + s * .09), (1.29, y - .09, z + s * .14)], .021, 14, 6)) for s in (-1, 1)]; E('water_pump', 'cast', tube([(1.33, y + .01, z), (1.325, y + .06, z - .03)], .024, 14, smooth=False)); E('sens_ect', 'zinc', at(cyl(.009, .035, 6), 1.30, y + .055, z + .05))
    y, z = PUL['alt'][:2]; E('alternator', 'cast', at(cyl(.062, .11, 28, 'x', .012), 1.285, y, z)); [E('alternator', 'copper', at(box(.02, .012, .010, .001), 1.28, y + .0595 * np.cos(a), z + .0595 * np.sin(a), rx=np.degrees(a))) for a in np.arange(14) * np.pi / 7]
    y, z = PUL['ps'][:2]; E('ps_pump', 'cast', at(cyl(.042, .09, 24, 'x', .008), 1.30, y, z)); y, z = PUL['dry'][:2]; [E('dry_pump', 'blue', at(box(.045, .095, .095, .016, .004, 4), 1.31 - .048 * k, y, z)) for k in range(4)]; [E('dry_pump', 'steel', at(cyl(.011, .035, 8, 'z'), 1.31 - .048 * k, y - .02, z - .06)) for k in range(4)]
    E('sens_crank', 'plastic', at(box(.03, .03, .035, .004), 1.335, y0 + .082, .055)); E('starter', 'black', at(cyl(.04, .17, 22, 'x', .006), .83, y0 - .07, .19))
    # ---- three-speed automatic (mechanical shift), bell, transfer to the propshaft ----
    E('gearbox', 'cast', at(lathe([(0, 0), (.195, 0), (.20, .012), (.185, .06), (.14, .17), (.135, .18), (0, .18)], 32, 'x'), .745, y0, 0, rz=180)); V, F = extrude(rrect(.255, .24, .045, 4), .36, .01); E('gearbox', 'cast', (np.stack([V[:, 2] + .21, V[:, 1] + y0 - .01, V[:, 0]], 1), F)); [E('gearbox', 'cast', at(box(.008, .26, .275, .03), x, y0 - .01, 0)) for x in (.26, .33, .40, .47, .53)]; E('gearbox', 'black', at(box(.30, .07, .25, .02), .38, y0 - .165, 0)); E('gearbox', 'cast', at(cyl(.075, .14, 24, 'x', .01), .15, y0 - .01, 0))
    A('propshaft', 'steel', tube([(.08, y0 - .012, 0), (-1.34, -.33, 0)], .045, 20, smooth=False)); [A('propshaft', 'iron', at(cyl(.06, .06, 14, 'x', .01), x, y, 0)) for x, y in ((.06, y0 - .012), (-1.33, -.33))]
    [E('mount_' + S, 'black', at(box(.10, .05, .10, .012), 1.0, y0 - .05, s * .175)) for s, S in ((-1, 'L'), (1, 'R'))]
    # ---- cooling: the main radiator with two 14 inch fans behind the cab; oil and gearbox coolers in the nose ----
    def core(part, w, hh, t, n, place, fin='fins', nz=50):
        g = [box(t * .5, hh, w, .002, 0)]; A(part, 'black', place(g[0])); [A(part, fin, place(at(box(t, hh / n * .42, w, .0008, 0, 1), 0, -hh / 2 + hh * (i + .5) / n, 0))) for i in range(n)]; [A(part, fin, place(at(box(t * .86, hh, .0024, .0004, 0, 1), 0, 0, z))) for z in np.linspace(-w / 2, w / 2, nz)]
    R0 = np.array([-.505, .915, 0]); PR = lambda q: at(q, *R0); core('radiator', .80, .46, .055, 30, PR); [A('radiator', 'cast', PR(at(box(.075, .48, .055, .008), 0, 0, s * .425))) for s in (-1, 1)]; [A('radiator', 'cast', PR(at(box(.07, .02, .84, .004), 0, s * .24, 0))) for s in (-1, 1)]; A('radiator_cap', 'zinc', PR(at(cyl(.026, .014, 20, b=.003), 0, .255, .425)))
    for s, S in ((-1, 'L'), (1, 'R')):
        c = np.array([-.585, .915, s * .205]); A('shroud', 'black', at(torus(.182, .010, 36, 8, 'x'), *c)); [A('shroud', 'plastic', tube([c + [-.01, .05 * np.sin(a), .05 * np.cos(a)], c + [-.01, .182 * np.sin(a), .182 * np.cos(a)]], .006, 6, smooth=False)) for a in np.arange(6) * np.pi / 3]; A('shroud', 'black', at(cyl(.05, .05, 22, 'x', .008), c[0] - .02, c[1], c[2])); A('fan_' + S, 'plastic', at(cyl(.048, .03, 22, 'x', .005), *c), spin=[*c.tolist(), 0])
        for k in range(8):
            g = np.array([[x * .6, t0, x] for t, t0 in ((0, .045), (.5, .11), (1, .172)) for x in (-.032 - .008 * t, 0, .032 + .008 * t)]); f = grid_faces(3, 3); A('fan_' + S, 'plastic', (rot(np.vstack([g, g + [.003, 0, 0]]), 'x', k * 45) + c, np.concatenate([f, f[:, ::-1] + 9])), 50)
    for s, S, nm in ((-1, 'L', 'cooler_oil'), (1, 'R', 'cooler_atf')):
        PC = lambda q, s=s: at(at(q, 0, 0, 0, rz=62), 1.672, .252, s * .152); core(nm, .26, .40, .045, 24, PC, 'fins', 18); [A(nm, 'cast', PC(at(box(.055, .42, .022, .004), 0, 0, o))) for o in (-.14, .14)]; [A(nm, 'blue', PC(at(cyl(.013, .03, 10, 'x'), -.035, .165, o))) for o in (-.14, .14)]
    # coolant pipes run back through the cab floor and up behind the seats; oil and gearbox lines run forward
    H('hose_upper', 'hose', [(1.325, .385, -.03), (1.24, .43, .10), (1.10, .33, .36), (.70, .10, .50), (.45, -.30, .52), (-.25, -.33, .46), (-.42, -.05, .56), (-.46, .50, .52), (-.505, .70, .45), (-.505, .745, .425)], .021, 'engine', 'radiator', 14); H('hose_lower', 'hose', [(1.29, .225, -.14), (1.10, .10, -.34), (.70, -.02, -.50), (.45, -.32, -.54), (-.25, -.35, -.46), (-.42, -.05, -.56), (-.46, .50, -.52), (-.505, .70, -.45), (-.505, .745, -.425)], .021, 'engine', 'radiator', 14)
    H('lines_oil', 'braid', [(1.26, -.06, -.27), (1.42, .02, -.30), (1.47, .14, -.29), (1.505, .285, -.29)], .011, 'engine', 'cooler_oil', 10); H('lines_oil', 'braid', [(1.505, .285, -.012), (1.46, .12, -.06), (1.42, .0, -.22), (1.17, -.07, -.27)], .011, 'cooler_oil', 'engine', 10)
    H('lines_atf', 'braid', [(.45, .03, .13), (.80, -.10, .25), (1.30, -.06, .30), (1.46, .12, .30), (1.505, .285, .29)], .009, 'engine', 'cooler_atf', 10); H('lines_atf', 'braid', [(1.505, .285, .012), (1.45, .08, .12), (1.36, -.08, .24), (.85, -.13, .22), (.40, .0, .13)], .009, 'cooler_atf', 'engine', 10)
    H('lines_tank', 'braid', [(1.12, -.07, -.27), (.70, -.18, -.30), (.35, -.34, -.24), (-.30, -.36, -.20), (-.60, -.20, -.60), (-.92, .44, -.56), (-1.0, .50, -.40)], .015, 'engine', 'oil_tank', 10); H('lines_tank', 'braid', [(-1.0, .88, -.40), (-.80, .62, -.62), (-.56, -.20, -.64), (-.30, -.37, -.25), (.35, -.36, -.29), (.72, -.22, -.34), (1.07, -.09, -.27)], .015, 'oil_tank', 'engine', 10)
    A('oil_tank', 'cast', at(cyl(.095, .40, 30, b=.02), -1.0, .69, -.33)); [A('oil_tank', 'blue', at(torus(.096, .005, 30, 6), -1.0, yy, -.33)) for yy in (.56, .82)]; A('oil_tank', 'blue', at(cyl(.035, .025, 18, b=.004), -1.0, .90, -.33)); A('swirl', 'cast', at(cyl(.05, .16, 20, b=.012), -.62, .62, .56)); H('hose_swirl', 'hose', [(-.505, 1.17, .425), (-.56, 1.10, .50), (-.62, .71, .56)], .008, 'radiator', 'body', 8)
    # ---- fuel: cell (reference), two pumps, two filters, lines ----
    for k, s in enumerate((-1, 1)): A('fuel_pump_%d' % (k + 1), 'blue', at(cyl(.032, .15, 20, 'x', .008), -.33, -.20, s * .19)); A('fuel_pump_%d' % (k + 1), 'steel', at(cyl(.018, .03, 12, 'x'), -.24, -.20, s * .19)); A('fuel_filter', 'red', at(cyl(.027, .12, 18, 'x', .006), -.12, -.20, s * .19)); H('fuel_line', 'braid', [(-.06, -.20, s * .19), (.05, -.30, s * .24), (.55, -.22, s * .27), (.72, .20, s * .27), (.78, .357, s * .17)], .008, 'fuel_cell', 'engine', 8)
    # ---- electrics: two batteries, power unit, engine computer, looms ----
    for k, s in enumerate((-1, 1)):
        b = np.array([-.53, .53, s * .115]); nm = 'battery' if k == 0 else 'battery2'; A(nm, 'black', at(box(.14, .15, .17, .006, .004), *b)); A(nm, 'red', at(box(.145, .03, .175, .006, .004), *(b + [0, .08, 0]))); [A(nm, 'steel', at(cyl(.009, .02, 12), *(b + [0, .10, o]))) for o in (-.05, .05)]; H('cable_pos', 'redcable', [b + [0, .11, .05], (-.44, .55, s * .20 + .05), (-.42, -.10, .33), (-.25, -.37, .32), (.50, -.33, .33), (.78, -.02, .24)], .007, nm, 'engine', 8)
    A('battery', 'cast', at(box(.18, .012, .46, .006), -.53, .447, 0)); A('fusebox', 'cast', at(box(.16, .05, .13, .008), .60, .24, .30)); [A('fusebox', 'plastic', at(box(.03, .02, .04, .003), .70, .24, .30 + o)) for o in (-.04, .02)]; A('pcm', 'blue', at(box(.15, .045, .13, .006), .60, .24, .50)); [A('pcm', 'blue', at(box(.12, .006, .006, .001), .60, .265, .50 + o)) for o in np.linspace(-.05, .05, 6)]; [A('pcm', 'plastic', at(box(.03, .025, .045, .003), .69, .24, .50 + o)) for o in (-.03, .03)]
    lo = lambda t: .012 + .0012 * np.cos(t * 200); H('loom_eng', 'loom', [(.72, .24, .47), (.76, .34, .40), (.80, .43, .25), (.86, .42, .08), (1.05, .415, .085), (1.22, .40, .07), (1.30, .30, .06)], lo, 'pcm', 'engine', 8, 16); H('loom_eng', 'loom', [(.80, .43, .25), (.95, .44, .20), (1.20, .44, .20)], .008, 'engine', 'engine', 8, 8); H('loom_front', 'loom', [(.72, .25, .30), (.88, .45, .40), (1.34, .44, .37), (1.70, .29, .37), (2.05, .11, .36), (2.26, .12, .34)], .009, 'fusebox', 'body', 8, 10)
    # ---- brakes and steering: two master cylinders on the pedals, ram on the rack line, fluid tank ----
    for k, s in enumerate((-1, 1)): A('master_%d' % (k + 1), 'cast', at(cyl(.019, .15, 16, 'x', .003), .83, .12, -.52 + s * .035)); A('master_%d' % (k + 1), 'bottle', at(cyl(.025, .06, 16, b=.004), .86, .18, -.52 + s * .035)); A('master_%d' % (k + 1), 'black', at(cyl(.027, .012, 16), .86, .215, -.52 + s * .035))
    H('brake_line_F', 'steel', [(.91, .12, -.555), (1.10, .06, -.60), (1.35, .10, -.45), (1.52, .02, -.42), (1.53, -.10, -.80)], .004, 'master_1', 'body', 6); H('brake_line_R', 'steel', [(.91, .12, -.485), (.80, -.10, -.46), (.40, -.38, -.44), (-.60, -.38, -.42), (-1.35, -.20, -.30)], .004, 'master_2', 'body', 6)
    A('steer_rack', 'cast', tube([(1.76, -.20, -.26), (1.76, -.20, .26)], .034, 20, smooth=False)); A('steer_rack', 'steel', tube([(1.76, -.20, -.42), (1.76, -.20, .42)], .014, 12, smooth=False)); A('steer_rack', 'black', at(box(.10, .10, .10, .012), 1.66, -.12, -.24)); A('steer_shaft', 'steel', tube([(1.62, -.08, -.26), (1.30, .02, -.44), (.72, .36, -.49)], .012, 10, smooth=False)); A('ps_res', 'cast', at(cyl(.045, .16, 22, b=.01), 1.42, .27, -.36)); A('ps_res', 'blue', at(cyl(.03, .02, 16, b=.003), 1.42, .36, -.36)); H('hose_ps', 'braid', [(1.42, .19, -.36), (1.40, .17, -.32), (1.33, .20, -.26)], .010, 'ps_res', 'engine', 8); H('hose_ps', 'braid', [(1.30, .17, -.26), (1.45, .05, -.34), (1.62, -.06, -.30), (1.70, -.17, -.28)], .008, 'engine', 'steer_rack', 8)
    # race number panels
    for s in (-1, 1): A('body_cab', 'label', at(box(.34, .30, .004, .02), -.52, .12, s * 1.178, rx=0))



# ---- real proportions: 125 in wheelbase and 77 in overall height (builders' published figures) ----
KX, KY, Y0, EX, EY = 1.0343, .892, -.42, .034, -.052     # length and height of body and chassis; shift of the engine, which keeps its shape


def proportion(m):
    warp = lambda V: np.stack([V[:, 0] * KX, Y0 + (V[:, 1] - Y0) * KY, V[:, 2]], 1)
    ctr = lambda n: (lambda A: (A.min(0) + A.max(0)) / 2)(np.concatenate([q[1] for q in m.parts[n]]))
    move = lambda c, up=0: warp(c[None])[0] - c + [0, up, 0]
    rad = move(ctr('radiator'), .025); eng = np.array([EX, EY, 0]); hub = np.array([1.548 * KX - 1.548, 0, 0]); sp = move(ctr('spare'))
    own = {**{k: rad for k in ('radiator', 'radiator_cap', 'shroud', 'fan_L', 'fan_R')}, **{k: hub for k in ('wheel', 'caliper', 'upright')}, 'spare': sp, 'spare_strap': sp}
    for n in ('cooler_oil', 'cooler_atf', 'oil_tank', 'battery', 'battery2', 'fusebox', 'pcm', 'fuel_pump_1', 'fuel_pump_2', 'fuel_filter', 'master_1', 'master_2', 'ps_res', 'steer_wheel', 'swirl', 'steer_rack', 'propshaft'): own[n] = move(ctr(n))
    for n, L in m.parts.items():
        g = m.meta.get(n, {}); off = eng if g.get('g') == 'engine' else own.get(n); lines = getattr(m, 'lines', {}).get(n)
        if off is not None and not lines:
            m.parts[n] = [(a, V + off, F, N) for a, V, F, N in L]
            if 'spin' in g: g['spin'][:3] = [float(x) for x in np.array(g['spin'][:3]) + off]
            continue
        if lines and off is None:      # hoses: each end stays on its part, the middle follows the chassis
            hs = g['hose']; E = [eng if h == 'engine' else own.get(h) for h in hs]

            def bend(V, t):
                w = warp(V); a = ((1 - t) ** 4)[:, None] if E[0] is not None else 0; b = (t ** 4)[:, None] if E[1] is not None else 0
                return w * (1 - a - b) + (V + (E[0] if E[0] is not None else 0)) * a + (V + (E[1] if E[1] is not None else 0)) * b
            q = []
            for a, V, F, N in L:
                D = np.full(len(V), 1e9); T = np.zeros(len(V))
                for C in lines: d = np.linalg.norm(V[:, None] - C[None], axis=2); k = d.argmin(1); d = d.min(1); c = d < D; D[c] = d[c]; T[c] = (k / (len(C) - 1))[c]
                q.append((a, bend(V, T), F, N))
            m.parts[n] = q; m.lines[n] = [bend(C, np.linspace(0, 1, len(C))) for C in lines]; continue
        m.parts[n] = [(a, warp(V), F, norm(N / [KX, KY, 1])) for a, V, F, N in L]


if __name__ == '__main__':
    md = Model(); reference(md, sys.argv[1]); a = md.tris(); works(md); proportion(md); print('reference', a, 'own', md.tris() - a, 'parts', len(md.parts)); md.save(sys.argv[2], extras=dict(credit='Body, chassis, cockpit, suspension arms and wheels: "Trophy Truck" by DR1KING100K (Sketchfab), CC BY 4.0, simplified and changed. Engine and systems: original work.'))
