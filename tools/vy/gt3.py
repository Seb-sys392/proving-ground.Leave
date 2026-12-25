"""python3 tools/vy/gt3.py <reference folder> <out.glb> : the complete Porsche 911 GT3.
Body panels, cabin, roll cage, lamps and wheels: simplified from "2023 Porsche 911 GT3 R Rennsport" by Ddiaz Design,
CC BY-NC-SA 4.0 (scaled to the game's road car, recoloured, badges and lettering removed, split into parts). The GLB this writes
is a derivative, so public/models/cars/gt3.glb is CC BY-NC-SA 4.0 too: non-commercial use only.
Engine, gearbox, cooling, fuel, electrics, brakes pipes and hoses: original geometry. Node names and extras as in bay.py."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import car_skin as cs
import bay
from meshkit import *
MATS.update({'cage': ((.10, .105, .11), .3, .5, 1, None), 'carbon': ((.022, .023, .025), .25, .38, 1, None), 'lamp': ((.9, .92, .95), .1, .15, 1, (.45, .46, .48)), 'red': ((.42, .015, .012), .5, .4, 1, None), 'blue': ((.02, .07, .35), .6, .35, 1, None),
             'braid': ((.33, .34, .36), .85, .5, 1, None), 'titan': ((.42, .37, .33), .9, .38, 1, None), 'taillamp': ((.6, .02, .015), .1, .2, 1, (.35, .01, .005)), 'belt': ((.35, .02, .02), 0, .85, 1, None)})
M = np.array([[0, 0, 98.32134143722969, .2225], [0, 98.32134143722969, 0, -.4254938508725168], [-95.30523105863578, 0, 0, 0]])
WC = np.array([1.5006, -.08, .795])


def reference(m, ref_dir):
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    P = cs.load_glb(os.path.join(ref_dir, '2023_porsche_911_gt3_r_rennsport.glb'))

    def put(part, mat, V, F, k=1.0, deg=40):
        if part == 'cockpit': k = min(k, .5 if len(F) > 150 else .8)
        if k < 1 and len(F) > 60: V, F = qem(V, F, int(len(F) * k), .002)
        m.add(part, mat, (V, F), deg)
    for i, p in enumerate(P):
        n, mt = ('emiss' if p['node'].startswith('emiss') else (p['node'].split(':') + [''])[1] if i > 15 else p['node']), p['mat']; q = (p['tri'] @ M[:, :3].T + M[:, 3])[:, ::-1]; key = np.round(q.reshape(-1, 3) / 2e-4).astype(np.int64); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); V = q.reshape(-1, 3)[ix]; F = inv.reshape(-1, 3)
        F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        _, l = cg.connected_components(sp.coo_matrix((np.ones(2 * len(F)), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2), directed=False); lf = l[F[:, 0]]
        if i == 13:                                              # right front wheel: rim inside, tyre outside, scaled to the game's 0.72 m tyre
            V, lean = true_wheel(V, F, WC); print('wheel lean taken out: %.2f deg' % lean)          # the reference stands on cambered wheels
            k = .36 / np.hypot(*(V - WC)[:, :2].T).max(); W = WC + (V - WC) * [k, k, 1]; r = np.hypot(W[F][..., 0].mean(1) - WC[0], W[F][..., 1].mean(1) - WC[1]); put('wheel', 'tyre', W, F[r > .252]); put('wheel', 'alloy', W, F[r <= .252], .55); continue
        if i in (4, 5): put('caliper', 'red', V, F, .5); continue
        if i < 16 or n.startswith(('Badge', 'emiss')): continue
        for j in np.unique(lf):
            f = F[lf == j]; U = V[np.unique(f)]; lo, hi = U.min(0), U.max(0); c = (lo + hi) / 2; d = hi - lo; s = 'L' if c[2] < 0 else 'R'; side = lo[2] * hi[2] > 0; lamp = c[0] > 1.78 and side and lo[1] > .07 and abs(c[2]) > .5
            if max(d) < .016: continue                           # bolts, washers and stitching
            if lo[0] < -1.84 and lo[1] > .225 and hi[1] < .27 and max(d) < .08: continue              # lettering on the light bar
            if n.startswith('Base') and (len(f) in (238, 64) and hi[0] < -1.2 or hi[0] < -1.6 and max(d) < .12 and lo[1] > .38): continue     # plates that close the empty engine bay
            is_ = lambda x0, x1, y0=-9, y1=9: lo[0] > x0 - .02 and hi[0] < x1 + .02 and lo[1] > y0 - .02 and hi[1] < y1 + .02
            if hi[0] < -1.2 and lo[1] > .33 and c[1] > .36 and abs(c[2]) < .3 and not n.startswith(('Paint', 'Window')): put('decklid', 'carbon' if n.startswith('Carbon') else 'trim', V, f); continue
            if n.startswith('Paint'):
                part = 'bonnet' if lo[0] > .95 and lo[1] > .05 else 'body_front' if lo[0] > .8 else 'decklid' if hi[0] < -1.25 and lo[1] > .3 else 'bumper_R' if hi[0] < -1.2 else 'door_' + s if side else 'cowl' if is_(.45, .75, .5) else 'shell'
                put(part, 'paint', V, f, 1, 50)
            elif n.startswith('Window'):
                red = 'red' in mt
                if red: put('tail', 'taillamp', V, f) if d[2] > .5 else None        # the small ones are lettering
                elif lamp: put('headlamp_' + s, 'lens', V, f, .35 if d[0] < .2 else 1)
                elif n.startswith('WindowInside'): continue
                elif lo[1] > .33: put('glass_ws' if lo[0] > .5 and not side else 'glass_rear' if hi[0] < -.5 else 'glass_F' + s, 'glass', V, f)
                elif hi[0] < -1.4: put('tail', 'redlens', V, f)
            elif n.startswith('Light'):
                if lamp: put('headlamp_' + s, 'lamp' if len(f) in (1268, 1234) else 'chrome' if len(f) > 500 and d[0] < .2 and d[0] > .1 else 'plastic', V, f, .3)
                elif hi[0] < -1.3 and lo[1] > .2 and d[2] > .3: put('tail', 'taillamp', V, f, .7)
                elif lo[0] < 1.4 and hi[0] > -1.2: put('cockpit', 'plastic', V, f, .5)
            elif n.startswith('Carbon1MDetails'):
                put('decklid' if hi[0] < -1 else 'bumper_F', 'carbon', V, f)
            elif n.startswith('Base'):
                if hi[0] < -1.2 and hi[1] < .25: put('bumper_R', 'trim', V, f)
                elif lo[1] > .33 and d[2] > .5: put('glass_ws' if lo[0] > 0 else 'glass_rear', 'trim', V, f)
                elif lo[0] > .8 and lo[1] > .04 and d[2] > .6: put('bonnet', 'trim', V, f)
                elif lamp: put('headlamp_' + s, 'trim', V, f)
                elif lo[0] > 1.7: put('bumper_F', 'trim', V, f)
                elif d[0] > 3: put('under', 'trim', V, f)
                else: put('cockpit', 'trim', V, f)
            elif n.startswith('Carbon1M') or n.startswith(('Coloured', 'Grille', 'Specular')):
                mat = 'carbon' if n.startswith('Carbon') else 'mesh' if n.startswith('GrilleAlpha') or n.startswith('GrilleNoAlpha2') else 'trim'; mat = 'black' if mat == 'mesh' else mat; k = .6 if len(f) > 1500 else 1
                if n.startswith('Coloured') and is_(-2.1, -1.65, -.21, .0) and abs(c[2]) < .15 and len(f) > 300: put('tailpipes', 'titan', V, f, .7); continue
                if n.startswith(('Specular', 'GrilleNoAlpha2')): continue
                if n.startswith('Coloured') and is_(-1.95, -1.4, -.14, .02) and d[2] > .8: continue           # flat closing plates where the engine goes
                if c[0] < -1.6 and lo[1] > .55: part = 'decklid'
                elif c[1] > .36 and hi[0] < -1.2 and c[0] < -1.3: part = 'decklid'; mat = 'carbon' if mat == 'trim' else mat
                elif hi[0] < -1.35 and lo[1] > .18: part = 'tail'
                elif is_(-1.33, -1.2, .4, .56) and d[2] > .5: part = 'decklid'
                elif lo[1] > .64 and d[2] > .9: part = 'body_roof'
                elif side and c[0] < -1.2 and abs(c[2]) > .6: part = 'flare_R' + s
                elif hi[0] < -1.2 or (lo[0] < -1.3 and hi[1] < .0): part = 'under' if hi[1] < .0 else 'bumper_R'
                elif side and d[0] > 1.6 and hi[1] < .22: part = 'skirt_' + s
                elif side and is_(-.3, 1.03, -.26, .7) and d[0] > 1.1 and n.startswith('Carbon'): part = 'door_' + s
                elif side and is_(.92, 1.2, .08, .37) and abs(c[2]) > .74: part = 'mirror_' + s
                elif side and is_(-.65, -.1, -.13, .33) and lo[2] * (1 if s == 'R' else -1) > .6 - .9 * (s == 'L'): part = 'scoop_' + s if abs(c[2]) > .75 else 'shell'
                elif lamp and c[0] > 1.8: part = 'headlamp_' + s
                elif lo[0] > 1.0 and lo[1] > .10 and d[2] > .8: part = 'bonnet'
                elif lo[0] > 1.4 and lo[1] > .16 and hi[0] < 1.75: part = 'fuel_fill'
                elif lo[0] > 1.75: part = 'duct_out' if is_(1.78, 2.3, -.23, .22) and d[2] > .5 and hi[1] > .1 else 'duct_in' if is_(1.85, 2.52, -.31, .03) and abs(c[2]) < .1 and d[0] > .4 else 'bumper_F'
                elif lo[1] > .28 and d[0] > 1 and side and abs(c[2]) > .5: part = 'shell'; mat = 'trim'
                elif d[0] > 1.4 and hi[1] - lo[1] > .8: part = 'shell'
                elif n.startswith('GrilleNoAlpha4') and len(f) == 2694: part = 'cage'; mat = 'cage'
                elif hi[1] > .36 and lo[0] > .55 and abs(c[2]) < .05: part = 'cockpit'
                else: part = 'cockpit'
                put(part, mat, V, f, k)
            elif n.startswith('Interior') and not n.startswith('InteriorTil'): put('cockpit', 'interior', V, f, .45)
            elif n.startswith('SeatBelt'): put('cockpit', 'belt', V, f, .8)
            else: put('cockpit', 'interior', V, f, .6)
    m.add('tail', 'trim', tube([(-1.876, .249, -.29), (-1.896, .249, -.16), (-1.902, .249, 0), (-1.896, .249, .16), (-1.876, .249, .29)], .0135, 10, 6, scale=(.35, 1)))      # plain strip where the lettering was
    # a brake disc behind the spokes
    m.add('wheel', 'disc', at(cyl(.192, .032, 48, 'z', .003), WC[0], WC[1], .79)); m.add('wheel', 'black', at(cyl(.115, .05, 32, 'z', .004), WC[0], WC[1], .80))


# ---- the machine: 4.0 litre flat-six behind the rear axle, dry sump, twin-clutch gearbox, one radiator in the nose ----
CR = (-.07, 0.)
XL = (-1.390, -1.508, -1.626)                  # cylinders 1-3 on the left bank; 4-6 on the right sit 38 mm further forward
XR = tuple(x + .038 for x in XL)
XB = -1.752
PUL = {'crank': (-.07, 0, .070, 1), 'ac': (-.095, .215, .052, 1), 'alt': (.120, .175, .034, 1), 'wp': (.030, -.200, .056, 1)}
RC, RT = np.array([2.07, -.10, 0]), -56.6      # radiator centre and lean, as in the reference


def works(m):
    A = lambda part, mat, mm, deg=38, **k: (m.add(part, mat, mm, deg), m.meta.setdefault(part, {}).update(k)); E = lambda part, mat, mm, deg=38: A(part, mat, mm, deg, g='engine')
    H = lambda part, mat, P, r, a, b, n=12, seg=8: (A(part, mat, tube(P, r, n, seg), hose=[a, b]), m.line(part, bez(P, 12)))
    y0 = CR[0]; X = lambda V, x: np.stack([V[:, 2] + x, V[:, 1], -V[:, 0]], 1); L = lambda z, S: z * (1 if S == 'R' else -1); SD = (('L', -1, XL), ('R', 1, XR))
    # crankcase: two halves bolted together on the centre line
    V, F = extrude([(-.075, y0 - .115), (.075, y0 - .115), (.112, y0 - .07), (.112, y0 + .07), (.07, y0 + .112), (-.07, y0 + .112), (-.112, y0 + .07), (-.112, y0 - .07)], .425, .006); E('eng_block', 'cast', (X(V, -1.70), F))
    E('eng_block', 'cast', at(box(.41, .014, .03, .004), -1.49, y0 + .116, 0)); E('eng_block', 'cast', at(cyl(.105, .05, 30, 'x', .008), -1.715, y0, 0)); E('eng_block', 'cast', at(box(.05, .17, .30, .03, .008), -1.708, y0 + .015, 0))
    for x in np.linspace(-1.67, -1.31, 7): [E('eng_block', 'cast', at(box(.010, .15, .016, .003), x, y0, s * .114)) for s in (-1, 1)]; E('eng_block', 'steel', at(cyl(.007, .012, 6), x, y0 + .127, 0))
    for S, s, xs in SD:
        xc = np.mean(xs)
        E('eng_block', 'cast', at(box(.385, .145, .10, .012, .006), xc, y0, s * .16)); [E('eng_block', 'cast', at(box(.385, .152, .004, .012, .001), xc, y0, s * z)) for z in (.135, .150, .165, .180, .195)]
        E('eng_head_' + S, 'cast', at(box(.395, .165, .085, .012, .006), xc, y0, s * .252)); [E('eng_head_' + S, 'cast', at(box(.012, .172, .07, .003), x, y0, s * .252)) for x in np.linspace(xc - .18, xc + .18, 7)]
        E('eng_rocker_' + S, 'cast', at(box(.405, .180, .014, .02, .003), xc, y0, s * .300)); V, F = box(.395, .055, .172, .03, .016, 5); E('eng_rocker_' + S, 'black', at((V, F), xc, y0, s * .334, rx=s * 90), 45)
        for yy in (-.05, .05): E('eng_rocker_' + S, 'black', at(cyl(.030, .385, 20, 'x', .01), xc, y0 + yy, s * .350), 45)      # camshaft housings
        for x in np.linspace(xc - .185, xc + .185, 5): [E('eng_rocker_' + S, 'zinc', at(cyl(.006, .012, 6, 'z'), x, y0 + yy, s * .312)) for yy in (-.083, .083)]
        for x in xs:                                      # a coil on each plug, between the cams
            E('coils_' + S, 'red', at(box(.036, .036, .05, .006, .004), x, y0, s * .375)); E('coils_' + S, 'plastic', at(cyl(.013, .05, 14, 'z'), x, y0, s * .345)); E('coils_' + S, 'plastic', at(box(.022, .018, .02, .003), x + .004, y0 + .026, s * .385))
            E('throttle', 'cast', at(cyl(.030, .055, 22, b=.003), x, y0 + .150, s * .235, rx=-s * 14)); E('throttle', 'steel', at(cyl(.034, .006, 22), x, y0 + .176, s * .229, rx=-s * 14)); E('eng_head_' + S, 'cast', tube([(x, y0 + .07, s * .248), (x, y0 + .125, s * .241)], .029, 14, smooth=False))
            E('eng_intake', 'black', tube([(x, y0 + .178, s * .228), (x, y0 + .225, s * .212), (x, y0 + .262, s * .170)], lambda t: .031 + .004 * t, 16, 6))
            E('fuel_rail', 'blue', at(cyl(.008, .05, 10), x + .02, y0 + .115, s * .295, rx=s * 30))
            E('header_' + S, 'heat', at(box(.075, .010, .055, .010), x, y0 - .086, s * .255))
        E('throttle', 'steel', tube([(xs[0] + .04, y0 + .150, s * .268), (xs[2] - .03, y0 + .150, s * .268)], .005, 8, smooth=False)); E('throttle', 'plastic', at(box(.06, .04, .035, .005), xs[0] + .055, y0 + .150, s * .262))
        E('eng_intake', 'carbon', at(cyl(.052, .37, 26, 'x', .02), xc, y0 + .285, s * .135), 50)
        E('fuel_rail', 'blue', tube([(xs[0] + .06, y0 + .138, s * .310), (xs[2] - .03, y0 + .138, s * .310)], .010, 10, smooth=False))
        # equal-length headers, three into one, then a catalyst and the silencer
        col = np.array([-1.300, -.205, s * .455])
        for k, x in enumerate(xs): E('header_' + S, 'heat', tube([(x, y0 - .088, s * .255), (x, y0 - .128, s * (.275 + .012 * k)), (x + .055, -.212, s * (.35 + .028 * k)), (-1.36, -.21, s * (.425 + .014 * k)), col], .0205, 12, 8))
        A('exhaust_' + S, 'heat', tube([col + [-.01, 0, 0], (-1.275, -.198, s * .492), (-1.33, -.150, s * .505), (-1.42, -.128, s * .50)], .030, 14, 7)); A('exhaust_' + S, 'titan', at(lathe([(0, 0), (.032, 0), (.062, .045), (.062, .20), (.034, .245), (0, .245)], 26, 'x'), -1.41, -.126, s * .50, rz=180), 45)
        A('exhaust_' + S, 'titan', tube([(-1.65, -.126, s * .50), (-1.74, -.125, s * .46), (-1.79, -.118, s * .30), (-1.80, -.114, s * .13), (-1.83, -.112, s * .068)], .033, 16, 8)); A('exhaust_' + S, 'steel', at(torus(.063, .004, 26, 6, 'x'), -1.49, -.126, s * .50))
        A('sens_o2', 'steel', tube([(-1.40, -.095, s * .50), (-1.40, -.065, s * .492)], .008, 8, smooth=False)); A('sens_o2', 'loom', tube([(-1.40, -.065, s * .492), (-1.36, -.01, s * .47), (-1.33, .04, s * .42)], .004, 6))
    E('fuel_rail', 'braid', tube([(-1.32, y0 + .138, -.31), (-1.275, y0 + .16, -.18), (-1.275, y0 + .16, .18), (-1.29, y0 + .138, .31)], .007, 8))
    # air box: filter panel on top, one mouth to each plenum
    E('eng_intake', 'carbon', at(box(.17, .045, .22, .02, .012, 4), -1.60, y0 + .292, 0), 50); E('airbox', 'carbon', at(box(.31, .062, .44, .05, .02, 5), -1.475, y0 + .385, 0, rz=8), 50); E('airbox', 'red', at(box(.25, .012, .37, .03, .003, 4), -1.478, y0 + .418, 0, rz=8)); [E('airbox', 'black', at(box(.24, .008, .006, .002), -1.478, y0 + .427, z, rz=8)) for z in np.linspace(-.15, .15, 7)]
    for s in (-1, 1): E('airbox', 'black', tube([(-1.50, y0 + .36, s * .13), (-1.50, y0 + .32, s * .133)], .045, 18, smooth=False))
    E('sens_map', 'plastic', at(box(.03, .02, .035, .004), -1.60, y0 + .32, .06))
    # dry sump pan, oil filter, oil-to-coolant heat exchanger
    E('sump', 'black', at(box(.40, .045, .20, .02, .010), -1.49, y0 - .135, 0)); [E('sump', 'black', at(box(.36, .008, .008, .002), -1.49, y0 - .160, z)) for z in np.linspace(-.075, .075, 5)]; E('dry_pump', 'cast', at(box(.13, .055, .075, .012, .006), -1.36, y0 - .105, .125)); E('dry_pump', 'blue', at(cyl(.024, .10, 18, 'x', .004), -1.45, y0 - .110, .135))
    E('oil_filter', 'black', at(cyl(.036, .085, 22, b=.008), -1.655, y0 + .165, -.055)); E('cooler_oil', 'black', at(box(.115, .012, .20, .012), -1.36, y0 + .128, 0)); [E('cooler_oil', 'fins' if k % 2 else 'cast', at(box(.11 - .004 * (k % 2), .0085, .19, .012, .001), -1.36, y0 + .138 + .009 * k, 0)) for k in range(7)]
    # belt drive on the rear end of the engine: air conditioning, alternator, water pump
    bay.PUL = PUL; bay.XB = XB; P = bay.belt_path(); n = len(P); d = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0)); q = np.stack([d[:, 1], -d[:, 0]], 1); V = np.concatenate([np.c_[np.full(n, XB + a), (P + q * b)[:, 1], (P + q * b)[:, 0]] for a, b in ((-.0105, 0), (-.0105, .0042), (.0105, .0042), (.0105, 0))])
    E('belt', 'rubber', (V, np.concatenate([[(j * n + i, j * n + (i + 1) % n, (j + 1) % 4 * n + (i + 1) % n), (j * n + i, (j + 1) % 4 * n + (i + 1) % n, (j + 1) % 4 * n + i)] for j in range(4) for i in range(n)])))
    for nm, mat in (('crank', 'iron'), ('ac', 'steel'), ('alt', 'steel'), ('wp', 'steel')):
        y, z, r, _ = PUL[nm]; w = .024; part = 'pul_' + nm; pr = [(0, -w / 2), (r * .45, -w / 2), (r * .5, -w * .2), (r * .82, -w * .2), (r * .86, -w / 2), (r + .003, -w / 2), (r + .003, -w * .42)] + [(r - (.0025 if i % 2 else 0), -w * .42 + w * .84 * i / 8) for i in range(9)] + [(r + .003, w * .42), (r + .003, w / 2), (0, w / 2)]
        E(part, mat, at(lathe(pr, 32, 'x'), XB, y, z)); [E(part, 'black', at(cyl(r * .12, .006, 10, 'x'), XB - w * .18, y + r * .62 * np.cos(a), z + r * .62 * np.sin(a))) for a in np.arange(5) * 2 * np.pi / 5]; m.meta[part]['spin'] = [XB, y, z, round(PUL['crank'][2] / r, 3)]
    y, z = PUL['alt'][:2]; E('alternator', 'cast', at(cyl(.062, .115, 28, 'x', .012), -1.672, y, z)); [E('alternator', 'copper', at(box(.02, .012, .010, .001), -1.672, y + .0595 * np.cos(a), z + .0595 * np.sin(a), rx=np.degrees(a))) for a in np.arange(14) * np.pi / 7]
    y, z = PUL['ac'][:2]; E('ac_comp', 'cast', at(cyl(.054, .14, 26, 'x', .012), -1.660, y, z)); y, z = PUL['wp'][:2]; E('water_pump', 'cast', at(cyl(.056, .045, 26, 'x', .006), -1.712, y, z)); E('water_pump', 'cast', tube([(-1.705, y - .02, z - .01), (-1.67, y - .055, z - .045), (-1.62, y - .075, z - .06)], .024, 16, 6)); E('water_pump', 'cast', tube([(-1.705, y + .02, z), (-1.66, y + .05, z + .02), (-1.60, y + .06, z + .03)], .022, 16, 6))
    E('thermostat', 'cast', at(cyl(.032, .05, 22, 'x', .005), -1.61, .085, -.175)); E('sens_ect', 'zinc', at(cyl(.009, .03, 6), -1.61, .125, -.175)); E('sens_ect', 'plastic', at(box(.02, .02, .025, .003), -1.61, .148, -.175))
    E('sens_crank', 'plastic', at(box(.035, .03, .03, .004), -1.275, y0 + .125, .07)); E('starter', 'black', at(cyl(.036, .15, 22, 'x', .006), -1.17, y0 + .11, -.165)); E('starter', 'steel', at(cyl(.02, .10, 16, 'x', .004), -1.18, y0 + .155, -.185))
    # seven-speed twin-clutch gearbox in front of the engine, with the final drive on the axle line
    E('gearbox', 'cast', at(lathe([(0, 0), (.178, 0), (.183, .012), (.172, .08), (.150, .14), (0, .14)], 34, 'x'), -1.275, y0, 0)); V, F = extrude(rrect(.27, .235, .05, 5), .50, .012); E('gearbox', 'cast', (X(V, -1.145) + [0, y0 - .012, 0], F)); [E('gearbox', 'cast', at(box(.008, .25, .285, .04), x, y0 - .012, 0)) for x in np.linspace(-1.10, -.70, 8)]
    E('gearbox', 'black', at(box(.36, .035, .22, .02), -.88, y0 - .145, 0)); E('gearbox', 'cast', at(cyl(.085, .34, 28, 'z', .012), -.9594, -.085, 0)); E('gearbox', 'plastic', at(box(.16, .05, .12, .01), -.80, y0 + .13, .03)); E('cooler_atf', 'black', at(box(.15, .10, .012, .01), -.78, y0 + .02, .150)); [E('cooler_atf', 'fins' if k % 2 else 'cast', at(box(.145, .095 - .004 * (k % 2), .0075, .01, .001), -.78, y0 + .02, .160 + .008 * k)) for k in range(6)]
    for s in (-1, 1): A('propshaft', 'steel', tube([(-.9594, -.085, s * .19), (-.9594, -.080, s * .64)], .017, 14, smooth=False)); [A('propshaft', 'rubber', at(lathe([(0, 0), (.050, 0), (.052, .02), (.034, .055), (.030, .08), (.021, .10), (0, .10)], 22, 'z'), -.9594, y, s * z, rx=r)) for y, z, r in ((-.085, .185, 0 if s > 0 else 180), (-.080, .635, 180 if s > 0 else 0))]
    [E('mount_' + S, 'black', at(cyl(.035, .06, 20, b=.006), -1.72, -.13, s * .27)) for S, s, _ in SD]; [E('mount_' + S, 'cast', at(box(.05, .025, .20, .008), -1.715, -.10, s * .19)) for S, s, _ in SD]
    # structure at both ends
    for s in (-1, 1):
        A('rails_R', 'cast', at(box(.46, .07, .05, .008), -1.615, -.005, s * .555)); A('rails_F', 'cast', at(box(.76, .09, .055, .008), 1.66, -.13, s * .45)); A('rails_F', 'cast', at(box(.10, .26, .10, .02), 1.50, .03, s * .50))
    A('rails_R', 'cast', at(box(.05, .08, 1.12, .012), -1.852, -.005, 0)); A('rails_F', 'cast', at(box(.06, .08, .98, .012), 1.77, -.12, 0)); A('rails_F', 'cast', tube([(1.50, .165, -.48), (1.50, .165, .48)], .016, 14, smooth=False))
    # ---- nose: radiator, two fans on its upper face, end tanks ----
    PR = lambda q: at(at(q, 0, 0, 0, rz=RT), *RC); w, hh, t, N = .56, .47, .055, 34; A('radiator', 'black', PR(box(t * .5, hh, w, .002, 0))); [A('radiator', 'fins', PR(at(box(t, hh / N * .42, w, .0008, 0, 1), 0, -hh / 2 + hh * (i + .5) / N, 0))) for i in range(N)]; [A('radiator', 'fins', PR(at(box(t * .86, hh, .0024, .0004, 0, 1), 0, 0, z))) for z in np.linspace(-w / 2, w / 2, 40)]
    for s in (-1, 1): A('radiator', 'cast', PR(at(box(.075, hh + .01, .05, .012), 0, 0, s * .305))); A('radiator', 'cast', PR(at(cyl(.022, .06, 16, 'x'), -.05, -.17, s * .305)))
    for s, S in ((-1, 'L'), (1, 'R')):
        c = np.array([-.062, 0, s * .142]); A('shroud', 'black', PR(at(torus(.128, .008, 34, 8, 'x'), *c))); [A('shroud', 'plastic', PR(tube([c + [-.012, .035 * np.sin(a), .035 * np.cos(a)], c + [-.012, .128 * np.sin(a), .128 * np.cos(a)]], .005, 6, smooth=False))) for a in np.arange(5) * 2 * np.pi / 5 + .3]
        for k in range(9):
            g = np.array([[x * .55, r, x] for r, tw in ((.032, 0), (.08, .5), (.121, 1)) for x in (-.024 - .006 * tw, 0, .024 + .006 * tw)]); f = grid_faces(3, 3); V = rot(np.vstack([g, g + [.0025, 0, 0]]), 'x', k * 40) + c; A('fan_' + S, 'plastic', PR((V, np.concatenate([f, f[:, ::-1] + 9]))))
        A('fan_' + S, 'plastic', PR(at(cyl(.036, .032, 20, 'x', .005), *c))); cw = PR((c[None], np.zeros((0, 3), int)))[0][0]; m.meta['fan_' + S].update(spin=[*map(float, cw), 1], tilt=float(np.radians(RT)))
    # ---- fuel cell between the front wheels: two pumps on the collector, filter ----
    A('fuel_cell', 'black', at(box(.35, .37, .72, .04, .015), 1.49, -.12, 0)); A('fuel_cell', 'cast', at(box(.25, .012, .30, .02), 1.49, .070, -.14)); [A('fuel_cell', 'cast', at(box(.36, .375, .018, .04, .015), 1.49, -.12, z)) for z in (-.22, .22)]
    A('fuel_cell', 'hose', tube([(1.57, .06, .22), (1.575, .13, .235), (1.58, .21, .235)], .045, 18, 6))
    for k, z in enumerate((-.21, -.10)): A('fuel_pump_%d' % (k + 1), 'blue', at(cyl(.030, .05, 20, b=.006), 1.47, .095, z)); A('fuel_pump_%d' % (k + 1), 'steel', at(cyl(.010, .03, 10), 1.47, .13, z))
    A('fuel_filter', 'red', at(cyl(.024, .13, 18, 'x', .006), 1.40, .10, .05)); [A('fuel_filter', 'blue', at(cyl(.013, .02, 6, 'x'), 1.40 + o, .10, .05)) for o in (-.073, .073)]
    # ---- oil tank and coolant bottle in the rear corners ----
    A('oil_tank', 'cast', at(cyl(.072, .29, 28, b=.016), -1.735, .085, .455)); [A('oil_tank', 'black', at(torus(.0725, .004, 28, 6), -1.735, yy, .455)) for yy in (-.01, .18)]; A('oil_tank', 'blue', at(cyl(.028, .025, 18, b=.004), -1.735, .243, .455)); A('overflow', 'bottle', at(box(.15, .16, .11, .025, .012, 5), -1.725, .10, -.455), 50); A('overflow', 'coolant', at(box(.142, .08, .102, .024, .003, 5), -1.725, .068, -.455)); A('radiator_cap', 'bluecap', at(cyl(.024, .025, 18, b=.004), -1.70, .195, -.455))
    # ---- electrics: battery, power unit, engine computer on the passenger side floor; anti-lock unit in the nose ----
    A('battery', 'black', at(box(.17, .15, .13, .006, .004), .62, -.20, .30)); A('battery', 'red', at(box(.175, .03, .135, .006, .004), .62, -.115, .30)); [A('battery', 'steel', at(cyl(.008, .02, 12), .62 + o, -.09, .27)) for o in (-.05, .05)]
    A('fusebox', 'cast', at(box(.15, .045, .12, .008), .62, -.245, .47)); [A('fusebox', 'plastic', at(box(.02, .025, .03, .003), .545, -.235, .47 + o)) for o in (-.035, 0, .035)]; A('pcm', 'cast', at(box(.15, .04, .12, .008), .43, -.245, .47)); [A('pcm', 'cast', at(box(.13, .006, .004, .001), .43, -.223, .47 + o)) for o in np.linspace(-.045, .045, 7)]; A('pcm', 'plastic', at(box(.02, .03, .09, .003), .515, -.24, .47))
    A('abs', 'cast', at(box(.10, .07, .09, .006), 1.80, .0, -.40)); A('abs', 'black', at(cyl(.028, .07, 20, 'x', .004), 1.735, .0, -.40)); A('abs', 'plastic', at(box(.09, .035, .085, .005), 1.80, .05, -.40))
    # ---- brakes and steering ----
    for k, o in enumerate((-.035, .035)): A('master_%d' % (k + 1), 'cast', at(cyl(.017, .13, 16, 'x', .003), 1.225, .03, -.30 + o)); A('master_%d' % (k + 1), 'bottle', at(cyl(.022, .05, 16, b=.004), 1.25, .085, -.30 + o)); A('master_%d' % (k + 1), 'black', at(cyl(.023, .012, 16, b=.003), 1.25, .115, -.30 + o))
    A('steer_rack', 'cast', tube([(1.70, -.215, -.27), (1.70, -.215, .27)], .028, 20, smooth=False)); A('steer_rack', 'steel', tube([(1.70, -.215, -.52), (1.70, -.215, .52)], .012, 12, smooth=False)); A('steer_rack', 'black', at(cyl(.042, .13, 24, 'z', .008), 1.70, -.165, .12)); A('steer_shaft', 'steel', tube([(1.70, -.20, -.20), (1.66, -.05, -.38), (1.30, .10, -.31), (1.05, .14, -.30)], .010, 10, smooth=False)); [A('steer_rack', 'rubber', at(lathe([(0, 0)] + [(.026 - .005 * (i % 2), .012 * i) for i in range(9)] + [(0, .10)], 18, 'z'), 1.70, -.215, s * .27, rx=0 if s > 0 else 180)) for s in (-1, 1)]
    # ---- lines: coolant runs the length of the car inside the sills; fuel, power and brakes go down the tunnel ----
    for S, s, nm in (('L', -1, 'hose_lower'), ('R', 1, 'hose_upper')):
        a = [(-1.62, -.045, -.26), (-1.52, -.165, -.40), (-1.33, -.232, -.40)] if s < 0 else [(-1.60, .09, -.17), (-1.725, .085, .02), (-1.74, .02, .32), (-1.64, -.06, .42), (-1.45, -.215, .37), (-1.33, -.232, .36)]
        H(nm, 'hose' , a + [(-.95, -.255, s * .33), (-.62, -.27, s * .38), (-.36, -.262, s * .60), (.0, -.262, s * .655), (.75, -.262, s * .655), (1.06, -.255, s * .56), (1.30, -.255, s * .44), (1.72, -.255, s * .415), (1.86, -.20, s * .38), (1.935, -.150, s * .305)], .0195, 'engine', 'radiator', 14, 7)
    H('hose_heat_in', 'hose', [(-1.70, .03, -.44), (-1.67, .01, -.36), (-1.66, .02, -.26)], .010, 'overflow', 'engine'); m.meta['hose_heat_in']['hose'] = ['overflow', 'engine']
    H('lines_oil', 'braid', [(-1.33, .085, .08), (-1.30, .05, .17), (-1.34, -.06, .19), (-1.36, -.15, .17)], .010, 'engine', 'engine', 10); H('lines_tank', 'braid', [(-1.44, -.18, .16), (-1.55, -.20, .24), (-1.70, -.15, .36), (-1.735, -.06, .44)], .014, 'engine', 'oil_tank', 12); H('lines_tank', 'braid', [(-1.68, .20, .43), (-1.66, .24, .39), (-1.63, .12, .40), (-1.70, -.08, .33), (-1.68, -.15, .19)], .012, 'oil_tank', 'engine', 12)
    H('lines_atf', 'braid', [(-.84, .0, .175), (-.93, .025, .21), (-1.12, .04, .20), (-1.30, .03, .16)], .010, 'engine', 'engine', 10)
    tn = [(1.02, -.20, 0), (.60, -.29, 0), (-.30, -.30, 0), (-.55, -.24, 0)]
    way = lambda A0, z, y, B0: A0 + [(p[0], p[1] + y, z) for p in tn] + B0
    H('fuel_line', 'braid', way([(1.32, .10, .05), (1.28, -.02, .04)], .035, 0, [(-.75, -.225, -.17), (-1.15, -.10, -.20), (-1.25, .06, -.22), (-1.32, .068, -.31)]), .007, 'fuel_filter', 'engine', 10); H('fuel_line', 'braid', [(1.47, .14, -.10), (1.47, .16, -.02), (1.49, .12, .05)], .007, 'fuel_pump_2', 'fuel_filter', 8); H('fuel_line', 'braid', [(1.47, .14, -.21), (1.48, .17, -.10), (1.49, .12, .04)], .007, 'fuel_pump_1', 'fuel_filter', 8)
    H('cable_pos', 'redcable', [(.57, -.08, .27), (.50, -.10, .16), (.35, -.28, .05), (-.30, -.30, .055), (-.55, -.24, .06), (-.74, -.225, .13), (-1.10, -.02, -.19), (-1.16, .06, -.20)], .009, 'battery', 'engine', 10)
    lo = lambda t: .013 + .0012 * np.cos(t * 200); H('loom_eng', 'loom', [(.35, -.24, .47), (.22, -.28, .30), (.10, -.295, .08), (-.30, -.30, .015), (-.55, -.24, .015), (-.74, -.225, -.15), (-1.14, .06, -.05), (-1.27, .13, .02), (-1.42, .155, .02), (-1.64, .13, .05)], lo, 'pcm', 'engine', 10, 14)
    for s in (-1, 1): H('loom_eng', 'loom', [(-1.27, .13, .02), (-1.27, .12, s * .24), (-1.30, .03, s * .385), (-1.45, -.022, s * .40), (-1.64, -.022, s * .40)], .007, 'engine', 'engine', 8, 10)
    H('loom_front', 'loom', [(.70, -.24, .47), (.90, -.27, .52), (1.10, -.20, .56), (1.40, .10, .47), (1.75, .10, .47), (1.90, .12, .56)], .009, 'fusebox', 'body', 8); H('loom_front', 'loom', [(1.75, .10, .47), (1.86, .06, .40), (1.98, .01, .22)], .007, 'body', 'radiator', 8)
    H('brake_line_F', 'steel', [(1.29, .03, -.335), (1.34, .12, -.40), (1.60, .12, -.42), (1.75, .04, -.42)], .004, 'master_1', 'abs', 6); [H('brake_line_F', 'steel', [(1.80, .035, -.40 + .02 * s), (1.70, .13, s * .36), (1.60, .05, s * .49), (1.52, -.04, s * .66)], .004, 'abs', 'body', 6) for s in (-1, 1)]
    H('brake_line_R', 'steel', [(1.29, .03, -.265), (1.33, .13, -.36), (1.60, .135, -.40), (1.75, .05, -.39)], .004, 'master_2', 'abs', 6); H('brake_line_R', 'steel', way([(1.78, .035, -.38), (1.62, .145, -.38), (1.30, .12, -.20)], -.035, 0, [(-.66, -.20, -.30), (-.80, .0, -.46), (-.93, -.04, -.66)]), .004, 'abs', 'body', 6)
    H('hose_ac', 'hose', [(-1.60, -.095, .23), (-1.52, -.19, .30), (-1.38, -.24, .30), (-.95, -.265, .25), (-.62, -.30, .10), (-.30, -.31, .085), (.60, -.30, .085), (1.02, -.22, .085)], .008, 'engine', 'body', 8)


if __name__ == '__main__':
    md = Model(); reference(md, sys.argv[1]); a = md.tris()
    works(md)
    print('reference', a, 'own', md.tris() - a, 'parts', len(md.parts)); print({k: sum(len(q[2]) for q in v) for k, v in md.parts.items()})
    md.save(sys.argv[2], extras=dict(credit='Body, cabin, cage, lamps and wheels: "2023 Porsche 911 GT3 R Rennsport" by Ddiaz Design (https://sketchfab.com/ddiaz-design), CC BY-NC-SA 4.0, simplified and changed. Engine, gearbox and systems: original work. This file: CC BY-NC-SA 4.0.', license='CC-BY-NC-SA-4.0'))
