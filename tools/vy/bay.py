"""Engine bay, driveline and underbody of the VY wagon (3.8 L Ecotec V6, 4-speed automatic). Original geometry, written part by part.
Metres, body frame: x forward, y up, z right (driver's side). Each part is one node, so the game can move, crush, hide or light it.
meta: g = rigid group it belongs to, hose = [from, to] (follows both ends), spin = [centre, axis ratio to the crank]."""
from meshkit import *

CR = (-.14, 0.)                       # crank axis (y, z)
CYL = [('L', 1.53), ('R', 1.49), ('L', 1.42), ('R', 1.38), ('L', 1.31), ('R', 1.27)]   # 1..6: odd left bank, even right bank
XB = 1.705                            # belt plane
PUL = {                               # name: (y, z, radius, side of the belt it runs on)
    'crank': (-.14, 0, .083, 1), 'ac': (-.115, .235, .058, 1), 'alt': (.115, .225, .030, 1), 'wp': (.035, .03, .062, -1), 'ps': (.105, -.215, .066, 1), 'tens': (-.045, -.135, .038, -1)}


def belt_path():
    o = list(PUL.values()); n = len(o); T = []
    for i in range(n):
        (y0, z0, r0, s0), (y1, z1, r1, s1) = o[i], o[(i + 1) % n]; a, b = np.array([z0, y0]), np.array([z1, y1]); d = b - a; L = np.linalg.norm(d); d /= L; q = np.array([d[1], -d[0]]); k = (s0 * r0 - s1 * r1) / L; c = np.sqrt(1 - k * k); nrm = q * c + d * k
        T.append((a + nrm * s0 * r0, b + nrm * s1 * r1))
    P = []
    for i in range(n):
        y, z, r, s = o[i]; c = np.array([z, y]); p, q = T[i - 1][1] - c, T[i][0] - c; a0 = np.arctan2(p[1], p[0]); a1 = np.arctan2(q[1], q[0]); da = (a1 - a0) % (2 * np.pi)
        if s < 0: da -= 2 * np.pi
        for t in np.linspace(0, 1, 9): P.append(c + r * np.array([np.cos(a0 + da * t), np.sin(a0 + da * t)]))
    return np.array(P)


def bolt(x, y, z, r=.006, axis='y', h=.008): return at(cyl(r, h, 6, axis, .001), x, y, z)


def engine(m):
    G = lambda *a: [m.meta.setdefault(p, {}).update(g='engine') for p in a]
    B = lambda part, mat, mm, deg=38: (m.add(part, mat, mm, deg), G(part))
    y0 = CR[0]
    # ---- block: 90 degree V with skirt, ribs, core plugs, mounts ----
    deck = .206; h = np.sqrt(.5)
    out = [(-.115, y0 - .07), (.115, y0 - .07), (.125, y0 + .01), (deck * h + .055, y0 + deck * h - .055), (deck * h - .055, y0 + deck * h + .055), (.03, y0 + .13), (-.03, y0 + .13), (-deck * h + .055, y0 + deck * h + .055), (-deck * h - .055, y0 + deck * h - .055), (-.125, y0 + .01)]
    V, F = extrude(out, .43, .006); B('eng_block', 'iron', (np.stack([V[:, 2] + 1.16, V[:, 1], -V[:, 0]], 1), F))
    for s in (-1, 1):
        for x in (1.24, 1.35, 1.46, 1.56): B('eng_block', 'iron', at(box(.012, .10, .02, .003), x, y0 + .035, s * .137, rx=-s * 25))
        for x in (1.295, 1.405, 1.515): B('eng_block', 'steel', at(cyl(.019, .006, 18, 'z'), x, y0 + .045, s * .146, rx=-s * 28))
        B('eng_block', 'iron', at(box(.09, .06, .05, .008), 1.40, y0 - .035, s * .14))
    # ---- timing cover, damper, oil filter housing ----
    tc = [(-.10, y0 - .07), (.10, y0 - .07), (.115, y0 + .06), (.075, y0 + .23), (-.075, y0 + .23), (-.115, y0 + .06)]
    V, F = extrude(tc, .062, .007); B('eng_block', 'cast', (np.stack([V[:, 2] + 1.59, V[:, 1], -V[:, 0]], 1), F))
    for yy, zz in ((y0 - .05, .085), (y0 - .05, -.085), (y0 + .06, .1), (y0 + .06, -.1), (y0 + .21, .065), (y0 + .21, -.065)): B('eng_block', 'steel', bolt(1.655, yy, zz, axis='x'))
    # ---- sump, drain plug, filter ----
    sp = [(1.17, -.215), (1.60, -.215), (1.60, -.255), (1.44, -.27), (1.40, -.345), (1.22, -.345), (1.17, -.30)]
    V, F = extrude(sp, .21, .01); B('sump', 'black', (np.stack([V[:, 0], V[:, 1], V[:, 2] - .105], 1), F)); B('sump', 'black', at(box(.44, .008, .245, .01), 1.385, -.213, 0)); B('sump', 'zinc', at(cyl(.011, .014, 6, 'x'), 1.213, -.325, .04))
    B('oil_filter', 'bluecap', at(cyl(.038, .09, 24, 'x', .008), 1.655, -.235, -.075)); B('oil_filter', 'cast', at(box(.06, .06, .08, .01), 1.60, -.225, -.075))
    # ---- heads, rocker covers, plugs, exhaust manifolds, intake ports ----
    for s, S in ((-1, 'L'), (1, 'R')):
        xs = [x for q, x in CYL if q == S]; xc = np.mean(xs); T = lambda mm, r, off=0, x=0: at(at(mm, 0, r, off), x, y0, 0, rx=s * 45)
        B('eng_head_' + S, 'iron', T(box(.375, .085, .175, .008), deck + .043, 0, xc))
        for x in np.linspace(xc - .16, xc + .16, 5): B('eng_head_' + S, 'iron', T(box(.018, .06, .012, .003), deck + .04, s * .092, x))
        B('eng_rocker_' + S, 'plastic', T(box(.365, .055, .125, .02, .014, 5), deck + .112, 0, xc)); B('eng_rocker_' + S, 'cast', T(box(.375, .012, .138, .02, .003, 5), deck + .087, 0, xc))
        for x in np.linspace(xc - .13, xc + .13, 4): B('eng_rocker_' + S, 'plastic', T(box(.008, .012, .11, .003), deck + .142, 0, x))
        for x in (xc - .15, xc, xc + .15):
            for o in (-.055, .055): B('eng_rocker_' + S, 'zinc', T(cyl(.006, .012, 6), deck + .098, o, x))
        for i, x in enumerate(xs):                                      # spark plugs point down and out of the head
            p = np.array([x, y0 + (deck + .035) * h - .062, s * ((deck + .035) * h + .062)]); d = norm(np.array([0, -.35, s * 1.])); B('plugs', 'label', tube([p, p + d * .035], .009, 8, smooth=False)); B('plugs', 'steel', tube([p - d * .012, p + d * .006], .012, 6, smooth=False))
        r0 = np.array([y0 + (deck + .04) * h - .075, s * ((deck + .04) * h + .078)]); py, pz = r0[0] - .035, r0[1] + s * .035     # manifold: three ports into a log, outlet at the rear
        for x in xs: B('exh_man_' + S, 'heat', tube([(x + .022, r0[0] + .01, r0[1] - s * .03), (x + .018, r0[0], r0[1] + s * .012), (x, py, pz)], .021, 12, 5)); B('exh_man_' + S, 'heat', at(box(.07, .05, .01, .008), x + .022, r0[0] + .006, r0[1] - s * .014, rx=-s * 45))
        B('exh_man_' + S, 'heat', tube([(xs[0] + .02, py, pz), (xs[1], py, pz), (xs[2], py, pz), (1.22, py - .015, pz - s * .01), (1.185, py - .055, pz - s * .03)], lambda t: .021 + .007 * t, 14, 6))
    # ---- lower intake, upper plenum with runners, throttle body, cover ----
    V, F = extrude([(-.12, .035), (.12, .035), (.095, .105), (-.095, .105)], .385, .008); B('eng_intake', 'cast', (np.stack([V[:, 2] + 1.205, V[:, 1], -V[:, 0]], 1), F))
    B('eng_intake', 'plastic', at(box(.36, .085, .20, .03, .022, 6), 1.39, .15, 0, rz=0), 50)
    for S, x in CYL:
        s = -1 if S == 'L' else 1; B('eng_intake', 'plastic', tube([(x, .175, s * .04), (x, .196, s * .085), (x, .150, s * .128), (x, .085, s * .115)], .019, 10, 5))
    for x in np.linspace(1.24, 1.54, 7): B('eng_intake', 'plastic', at(box(.006, .012, .17, .002), x, .196, 0))
    B('eng_cover', 'plastic', at(box(.30, .022, .225, .035, .009, 6), 1.375, .232, 0), 50)
    for z in (-.075, -.05, .05, .075): B('eng_cover', 'trim', at(box(.24, .006, .010, .003), 1.375, .245, z))
    B('eng_cover', 'chrome', at(box(.12, .004, .045, .008), 1.375, .245, 0))
    B('throttle', 'cast', at(cyl(.043, .06, 28, 'x', .004), 1.60, .165, -.02)); B('throttle', 'cast', at(box(.012, .10, .10, .012), 1.572, .165, -.02)); B('throttle', 'plastic', at(box(.04, .035, .03, .005), 1.60, .165, -.075)); B('throttle', 'steel', at(cyl(.022, .006, 16, 'z'), 1.60, .175, .035))
    B('throttle', 'plastic', at(cyl(.014, .05, 14, 'y'), 1.60, .222, .0))
    B('maf', 'plastic', at(cyl(.041, .055, 28, 'x', .004), 1.657, .167, -.022)); B('maf', 'plastic', at(box(.035, .022, .05, .004), 1.657, .213, -.022)); B('maf', 'steel', at(cyl(.043, .007, 24, 'x'), 1.683, .167, -.022))
    # ---- fuel rail and injectors ----
    for s in (-1, 1): B('fuel_rail', 'steel', tube([(1.24, .118, s * .150), (1.56, .118, s * .150)], .008, 10, smooth=False))
    B('fuel_rail', 'steel', tube([(1.56, .118, -.150), (1.585, .125, -.10), (1.588, .125, .10), (1.56, .118, .150)], .006, 8)); B('fuel_rail', 'zinc', at(cyl(.018, .035, 16, 'x'), 1.225, .118, .15))
    for S, x in CYL:
        s = -1 if S == 'L' else 1; B('fuel_rail', 'label', tube([(x + .02, .112, s * .148), (x + .02, .072, s * .135)], .008, 8, smooth=False)); B('fuel_rail', 'plastic', at(box(.016, .014, .02, .003), x + .02, .10, s * .160))
    # ---- ignition: three coils on the module, six leads ----
    C = np.array([1.455, .200, -.205]); B('coil_pack', 'cast', at(box(.20, .022, .10, .006), *C, rx=20))
    for k in range(3): B('coil_pack', 'plastic', at(box(.056, .05, .085, .008, .006), C[0] - .062 + k * .062, C[1] + .036, C[2] - .012, rx=20))
    col = []
    for k in range(3):
        for o in (-.022, .022): p = (C[0] - .062 + k * .062, C[1] + .062, C[2] - .02 + o); B('coil_pack', 'plastic', at(cyl(.009, .022, 10), *p)); col.append(p)
    for i, (S, x) in enumerate(CYL):
        s = -1 if S == 'L' else 1; p = np.array(col[i]) + [0, .012, 0]; e = np.array([x, y0 + .241 * h - .077, s * (.241 * h + .105)])
        way = [p, p + [0, .022, -.03], (x + .02, .15, -.30), (x + .005, .06, -.315), e] if s < 0 else [p, p + [-.0, .030, .03], (x + .03 - .03 * i, .258 + .005 * (i % 3), -.05), (x + .02, .235, .15), (x + .012, .165, .285), (x + .004, .06, .315), e]
        B('leads', 'hose', tube(way, .0042, 8, 7)); B('leads', 'rubber', tube([e + [0, .012, 0], e - [0, .012, s * .022]], .011, 8, smooth=False))
    # ---- accessories on the front ----
    def pulley(nm, part, w=.024, mat='steel', ratio=None):
        y, z, r, s = PUL[nm]; pr = [(0, -w / 2), (r * .45, -w / 2), (r * .5, -w * .2), (r * .82, -w * .2), (r * .86, -w / 2), (r + .003, -w / 2), (r + .003, -w * .42)]; pr += [(r - (.0025 if i % 2 else 0), -w * .42 + w * .84 * i / 8) for i in range(9)] + [(r + .003, w * .42), (r + .003, w / 2), (r * .86, w / 2), (r * .80, w * .1), (r * .34, w * .1), (r * .3, w * .62), (0, w * .62)]
        B(part, mat, at(lathe(pr, 32, 'x'), XB, y, z)); [B(part, 'black', at(cyl(r * .11, .004, 10, 'x'), XB + w * .12, y + r * .6 * np.cos(a), z + r * .6 * np.sin(a))) for a in np.arange(5) * 2 * np.pi / 5]; m.meta[part]['spin'] = [XB, y, z, round(PUL['crank'][2] / r * s, 3)]
    pulley('crank', 'pul_crank', .034, 'iron'); pulley('ac', 'pul_ac'); pulley('alt', 'pul_alt'); pulley('wp', 'pul_wp'); pulley('ps', 'pul_ps', mat='plastic'); pulley('tens', 'pul_tens', mat='plastic')
    y, z = PUL['alt'][:2]; B('alternator', 'cast', at(cyl(.066, .10, 28, 'x', .012), 1.625, y, z)); [B('alternator', 'black', at(box(.004, .034, .009, .001), 1.677, y + .04 * np.cos(a), z + .04 * np.sin(a), rx=np.degrees(a))) for a in np.arange(12) * np.pi / 6]; [B('alternator', 'copper', at(box(.018, .012, .010, .001), 1.622, y + .0635 * np.cos(a), z + .0635 * np.sin(a), rx=np.degrees(a))) for a in np.arange(14) * np.pi / 7]
    B('alternator', 'plastic', at(cyl(.045, .02, 20, 'x'), 1.567, y, z)); B('alternator', 'cast', at(box(.03, .10, .03, .006), 1.62, y - .07, z - .035, rx=25))
    y, z = PUL['ac'][:2]; B('ac_comp', 'cast', at(cyl(.058, .15, 26, 'x', .012), 1.60, y, z)); [B('ac_comp', 'cast', at(box(.13, .012, .012, .003), 1.60, y + .06 * np.cos(a), z + .06 * np.sin(a))) for a in np.arange(6) * np.pi / 3]; B('ac_comp', 'cast', at(box(.05, .035, .05, .006), 1.57, y + .065, z))
    y, z = PUL['wp'][:2]; B('water_pump', 'cast', at(cyl(.058, .035, 26, 'x', .006), 1.670, y, z)); B('water_pump', 'cast', tube([(1.668, y - .02, z - .03), (1.675, y - .05, z - .10)], .026, 16, smooth=False)); m.meta['water_pump']['port'] = [1.675, y - .05, z - .10]
    y, z = PUL['ps'][:2]; B('ps_pump', 'cast', at(cyl(.045, .085, 24, 'x', .008), 1.64, y, z)); B('ps_pump', 'cast', at(box(.05, .07, .05, .008), 1.62, y - .05, z + .02))
    y, z = PUL['tens'][:2]; B('tensioner', 'cast', at(cyl(.032, .04, 20, 'x', .005), 1.665, y + .035, z + .045)); B('tensioner', 'cast', at(box(.02, .09, .035, .01), 1.682, y + .018, z + .022, rx=-52))
    P = belt_path(); n = len(P); d = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0)); q = np.stack([d[:, 1], -d[:, 0]], 1); V = np.concatenate([np.c_[np.full(n, XB + a), (P + q * b)[:, 1], (P + q * b)[:, 0]] for a, b in ((-.0105, 0), (-.0105, .0042), (.0105, .0042), (.0105, 0))]); B('belt', 'rubber', (V, np.concatenate([[(j * n + i, j * n + (i + 1) % n, (j + 1) % 4 * n + (i + 1) % n), (j * n + i, (j + 1) % 4 * n + (i + 1) % n, (j + 1) % 4 * n + i)] for j in range(4) for i in range(n)])))
    # ---- thermostat housing, coolant and crank sensors, starter, dipstick, filler ----
    B('thermostat', 'cast', at(cyl(.034, .03, 22, 'x', .005), 1.60, .092, .085)); B('thermostat', 'cast', tube([(1.605, .095, .085), (1.645, .105, .105), (1.665, .118, .125)], .0185, 16, 6)); B('sens_ect', 'zinc', at(cyl(.009, .03, 6, 'x'), 1.615, .095, .035)); B('sens_ect', 'plastic', at(box(.025, .02, .016, .003), 1.64, .095, .035))
    B('sens_crank', 'plastic', at(box(.03, .03, .035, .004), 1.675, y0 + .093, .062)); B('starter', 'black', at(cyl(.036, .14, 22, 'x', .006), 1.24, y0 - .055, .165)); B('starter', 'steel', at(cyl(.02, .09, 16, 'x', .004), 1.25, y0 + .002, .18))
    B('eng_cover', 'yellow', at(torus(.012, .003, 16, 6, 'x'), 1.50, .235, .165)); B('eng_block', 'steel', tube([(1.50, .222, .165), (1.50, .08, .19), (1.45, -.10, .155)], .004, 6)); B('eng_rocker_R', 'plastic', at(cyl(.028, .022, 18, 'y', .004), 1.52, .135, .235, rx=45)); B('eng_rocker_R', 'yellow', at(box(.03, .006, .008, .002), 1.52, .143, .243, rx=45))
    # ---- automatic gearbox: bell, case with ribs and pan, tail ----
    B('gearbox', 'cast', at(lathe([(0, 0), (.185, 0), (.19, .012), (.175, .05), (.135, .15), (.125, .16), (0, .16)], 32, 'x'), 1.16, y0 + .01, 0, rz=180)); V, F = extrude(rrect(.235, .215, .04, 4), .34, .01); B('gearbox', 'cast', (np.stack([V[:, 2] + .66, V[:, 1] + y0 - .005, V[:, 0]], 1), F))
    for x in (.70, .77, .84, .91, .97): B('gearbox', 'cast', at(box(.008, .235, .25, .03), x, y0 - .005, 0))
    B('gearbox', 'black', at(box(.29, .05, .24, .02), .83, y0 - .135, 0)); B('gearbox', 'cast', at(lathe([(0, 0), (.09, 0), (.065, .1), (.045, .22), (.045, .26), (0, .26)], 24, 'x'), .66, y0 - .015, 0, rz=180)); B('gearbox', 'plastic', at(box(.05, .04, .03, .004), .80, y0 + .03, .13))


def bay(m):
    A = lambda part, mat, mm, deg=38, **k: (m.add(part, mat, mm, deg), m.meta.setdefault(part, {}).update(k))
    H = lambda part, mat, P, r, a, b, n=14, seg=9: (A(part, mat, tube(P, r, n, seg), hose=[a, b]), m.line(part, bez(P, 12)))
    # ================= structure =================
    def liner(s):
        n = 26; xs = np.linspace(1.02, 2.06, 56); ts = np.linspace(0, 1, n); V = []; res = lambda q: (lambda L: np.c_[np.interp(ts, L / L[-1], q[:, 1]), np.interp(ts, L / L[-1], q[:, 0])])(np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
        for x in xs:
            g = .69 - .055 * max(0, (x - 1.45) / .5); dx = abs(x - 1.374); top = np.interp(x, [1.0, 1.3, 1.6, 1.9, 2.06], [.43, .39, .34, .265, .185]); zi = .47; lip = [(g, top), (g - .02, top - .004), (g - .028, top - .03)]
            yb = -.215 + np.sqrt(max(0, .395 ** 2 - min(dx, .39) ** 2)); arch = res(np.array(lip + [(g - .035, yb + .02), (g - .055, yb), (zi + .02, yb), (zi, yb - .02), (zi, -.13)])); flat = res(np.array(lip + [(g - .035, top - .12), (g - .04, -.09), (g - .06, -.12), (zi + .01, -.125), (zi, -.13)]))
            w = np.clip((dx - .36) / .05, 0, 1); w = w * w * (3 - 2 * w); q = arch * (1 - w) + flat * w; V.append(np.c_[np.full(n, x), q[:, 0], s * q[:, 1]])
        F = grid_faces(56, n); return np.concatenate(V), F if s > 0 else F[:, ::-1]
    for s, S in ((-1, 'L'), (1, 'R')):
        A('bay_side_' + S, 'inner', liner(s), 42)
        for x0, x1, yy in ((1.02, 2.20, -.19),): A('bay_side_' + S, 'inner', at(box(x1 - x0, .115, .075, .008), (x0 + x1) / 2, yy, s * .455))
        A('bay_side_' + S, 'inner', at(lathe([(.125, 0), (.118, .10), (.098, .135), (.085, .14), (.045, .14)], 30), 1.374, .10, s * .545)); A('strut_top_' + S, 'black', at(cyl(.044, .02, 24, b=.006), 1.374, .248, s * .545)); [A('strut_top_' + S, 'zinc', bolt(1.374 + .066 * np.cos(a), .246, s * .545 + .066 * np.sin(a), .008, h=.018)) for a in (.5, 2.6, 4.7)]; A('strut_top_' + S, 'zinc', at(cyl(.011, .02, 6), 1.374, .265, s * .545))
        A('mount_' + S, 'rubber', at(cyl(.036, .055, 20, b=.008), 1.40, -.215, s * .215)); A('mount_' + S, 'black', at(box(.10, .012, .12, .01), 1.40, -.247, s * .235)); A('mount_' + S, 'black', at(box(.08, .012, .11, .01), 1.40, -.18, s * .185, rx=-s * 18))
    A('subframe', 'black', at(box(.16, .07, .92, .02, .01), 1.374, -.30, 0)); [A('subframe', 'black', at(box(.42, .035, .06, .01), 1.374, -.335, s * .35)) for s in (-1, 1)]; A('steer_rack', 'cast', tube([(1.255, -.24, -.33), (1.255, -.24, .33)], .024, 16, smooth=False)); [A('steer_rack', 'rubber', tube([(1.255, -.24, s * .33), (1.255, -.238, s * .47)], lambda t: .03 - .010 * t + .003 * np.cos(t * 50), 14, 24, smooth=True)) for s in (-1, 1)]
    # firewall with swages, sound pad and cowl trough
    fw = [(-.66, -.30), (.66, -.30), (.66, .40), (-.66, .40)]; V, F = extrude(fw, .012); A('firewall', 'inner', (np.stack([V[:, 2] + 1.012, V[:, 1], -V[:, 0]], 1), F)); [A('firewall', 'inner', at(box(.012, .55, .02, .004), 1.026, .06, z)) for z in (-.55, -.28, .20, .50)]; A('firewall', 'trim', at(box(.02, .30, .42, .03), 1.03, .12, -.03)); A('firewall', 'inner', at(box(.10, .018, 1.32, .006), 1.075, .405, 0)); A('firewall', 'rubber', tube([(1.125, .425, -.62), (1.135, .432, 0), (1.125, .425, .62)], .010, 10, 10))
    # radiator support: upper tie bar, uprights, lower bar, bumper beam on crush cans, latch
    A('rad_support', 'inner', at(box(.055, .030, .98, .006), 2.03, .238, 0)); A('rad_support', 'inner', at(box(.05, .045, .95, .006), 2.03, -.275, 0)); [A('rad_support', 'inner', at(box(.045, .50, .03, .004), 2.045, -.01, s * .425)) for s in (-1, 1)]
    A('bumper_beam', 'steel', tube([(2.17, -.10, -.56), (2.245, -.10, -.28), (2.265, -.10, 0), (2.245, -.10, .28), (2.17, -.10, .56)], .045, 12, 6, scale=(.5, 1.05)), 60); [A('bumper_beam', 'steel', at(box(.12, .085, .07, .006), 2.16, -.115, s * .455)) for s in (-1, 1)]
    A('latch', 'zinc', at(box(.03, .05, .07, .006), 2.075, .232, 0)); A('latch', 'black', at(box(.012, .03, .035, .003), 2.093, .24, 0)); A('latch', 'black', tube([(2.03, .258, .03), (1.97, .258, .3), (1.93, .25, .58), (1.2, .375, .63)], .0032, 6)); A('horn', 'black', at(cyl(.042, .03, 22, 'x', .006), 2.13, .03, -.40)); A('horn', 'black', at(cyl(.042, .03, 22, 'x', .006), 2.13, .03, .40)); A('prop_rod', 'steel', tube([(2.035, .258, -.40), (2.03, .260, .40)], .004, 6, smooth=False))
    # ================= cooling pack =================
    def core(part, x, w, hh, t, n, mat='fins'):
        A(part, 'black', at(box(t * .5, hh, w, .002, 0), x, -.02, 0)); [A(part, mat, at(box(t, hh / n * .42, w, .0008, 0, 1), x, -.02 - hh / 2 + hh * (i + .5) / n, 0)) for i in range(n)]
        [A(part, mat, at(box(t * .86, hh, .0022, .0004, 0, 1), x, -.02, z)) for z in np.linspace(-w / 2, w / 2, 58)]
    core('radiator', 2.015, .675, .428, .032, 30); [A('radiator', 'plastic', at(box(.048, .455, .052, .012), 2.015, -.02, s * .362)) for s in (-1, 1)]; [A('radiator', 'plastic', at(box(.053, .008, .056, .006), 2.015, yy, s * .362)) for s in (-1, 1) for yy in np.linspace(-.2, .16, 8)]
    A('radiator', 'plastic', tube([(1.99, .15, .362), (1.955, .15, .362)], .0185, 16, smooth=False)); A('radiator', 'plastic', tube([(1.99, -.185, -.362), (1.955, -.185, -.362)], .0185, 16, smooth=False)); A('radiator', 'plastic', at(cyl(.020, .025, 20), 2.015, .22, .362)); A('radiator_cap', 'zinc', at(cyl(.027, .012, 20, b=.003), 2.015, .237, .362)); A('radiator_cap', 'label', at(cyl(.016, .002, 16), 2.015, .244, .362))
    core('condenser', 2.075, .64, .37, .016, 24); [A('condenser', 'cast', tube([(2.075, -.205, s * .325), (2.075, .165, s * .325)], .010, 10, smooth=False)) for s in (-1, 1)]; A('condenser', 'cast', at(cyl(.018, .25, 16), 2.09, -.03, -.355))
    sh = []; [sh.append(at(torus(.153, .008, 36, 8, 'x'), 1.965, -.02, s * .168)) for s in (-1, 1)]; [A('shroud', 'plastic', q) for q in sh]; A('shroud', 'plastic', at(box(.03, .02, .66, .005), 1.98, .185, 0)); A('shroud', 'plastic', at(box(.03, .02, .66, .005), 1.98, -.225, 0)); [A('shroud', 'plastic', at(box(.03, .42, .018, .004), 1.98, -.02, z)) for z in (-.33, 0, .33)]
    for s, S in ((-1, 'L'), (1, 'R')):
        for a in np.arange(5) * 72 + 18: A('shroud', 'plastic', tube([(1.945, -.02 + .04 * np.sin(np.radians(a)), s * .168 + .04 * np.cos(np.radians(a))), (1.957, -.02 + .155 * np.sin(np.radians(a)), s * .168 + .155 * np.cos(np.radians(a)))], .006, 6, smooth=False))
        A('shroud', 'black', at(cyl(.043, .06, 24, 'x', .008), 1.930, -.02, s * .168)); A('fan_' + S, 'plastic', at(cyl(.045, .03, 24, 'x', .005), 1.972, -.02, s * .168), spin=[1.972, -.02, s * .168, 0])
        for k in range(7):
            q = []; [q.extend([(x * np.cos(np.radians(38 - 14 * t)) , t0, x * np.sin(np.radians(38 - 14 * t)) * 1.0 + s * 0) for x in (-.030 - .006 * t, 0, .030 + .006 * t)]) for t, t0 in ((0, .042), (.5, .095), (1, .145))]; V = np.array(q); V = V[:, [2, 1, 0]] * [.55, 1, 1]; F = grid_faces(3, 3); V2 = np.vstack([V, V + [.003, 0, 0]]); F2 = np.concatenate([F, F[:, ::-1] + 9]); A('fan_' + S, 'plastic', at((V2, F2), 1.970, -.02, s * .168)) if False else A('fan_' + S, 'plastic', (rot(V2, 'x', k * 360 / 7) + [1.970, -.02, s * .168], F2), 50)
    H('hose_upper', 'hose', [(1.662, .116, .122), (1.70, .135, .155), (1.78, .172, .26), (1.88, .165, .345), (1.965, .15, .362)], lambda t: .0225, 'engine', 'radiator', 16); H('hose_lower', 'hose', [(1.672, -.012, -.065), (1.70, -.035, -.115), (1.78, -.12, -.24), (1.88, -.185, -.345), (1.965, -.185, -.362)], lambda t: .0225, 'engine', 'radiator', 16)
    for part, P in (('hose_upper', [(1.672, .121, .130), (1.955, .151, .361)]), ('hose_lower', [(1.677, -.017, -.077), (1.955, -.186, -.361)])):
        for k, p in enumerate(P): A(part, 'zinc', at(torus(.0232, .0028, 22, 6, 'x'), *p, ry=(-35 if part == 'hose_upper' else 42) if k == 0 else 0))
    H('hose_heat_in', 'hose', [(1.20, .095, -.085), (1.13, .13, -.13), (1.07, .10, -.20), (1.02, .08, -.22)], .0115, 'engine', 'firewall', 10); H('hose_heat_out', 'hose', [(1.02, .035, -.22), (1.10, .05, -.24), (1.19, .19, -.29), (1.45, .13, -.335), (1.60, .02, -.17), (1.665, .02, -.02)], .0115, 'firewall', 'engine', 10)
    A('overflow', 'bottle', at(box(.20, .175, .15, .03, .02, 5), 1.86, .115, .510)); A('overflow', 'coolant', at(box(.185, .09, .135, .028, .01, 5), 1.86, .078, .510)); A('overflow', 'black', at(cyl(.030, .022, 20, b=.004), 1.90, .213, .50)); H('hose_overflow', 'hose', [(2.015, .222, .342), (1.98, .245, .36), (1.93, .24, .44), (1.90, .222, .50)], .0048, 'radiator', 'overflow', 8)
    # ================= intake =================
    A('airbox', 'plastic', at(box(.235, .12, .22, .02, .008, 4), 1.865, .045, -.525)); A('airbox', 'plastic', at(box(.24, .085, .225, .022, .014, 4), 1.865, .155, -.525)); A('airbox', 'black', at(box(.25, .012, .235, .022, .003, 4), 1.865, .108, -.525)); [A('airbox', 'steel', at(box(.012, .035, .006, .002), 1.865 + dx, .108, -.525 + z)) for dx in (-.08, .08) for z in (-.121, .121)]; [A('airbox', 'plastic', at(box(.19, .006, .008, .002), 1.865, .199, -.525 + z)) for z in (-.07, -.035, 0, .035, .07)]
    A('snorkel', 'plastic', tube([(1.96, .055, -.50), (2.03, .09, -.49), (2.08, .195, -.40), (2.13, .20, -.30)], .036, 14, 7, scale=(1.35, .75)))
    H('intake_duct', 'hose', [(1.686, .167, -.022), (1.725, .172, -.04), (1.765, .185, -.12), (1.785, .188, -.24), (1.80, .172, -.34), (1.815, .160, -.415)], lambda t: .0455 + (.0035 * np.cos(t * 2 * np.pi * 13) if .22 < t < .8 else 0), 'engine', 'airbox', 20, 22); [A('intake_duct', 'steel', at(torus(.047, .003, 26, 6, 'x'), 1.692, .167, -.022))]
    H('hose_vac', 'hose', [(1.215, .16, .03), (1.16, .235, .10), (1.135, .255, .25), (1.16, .235, .33)], .0085, 'engine', 'booster', 10)
    # ================= electrical =================
    b = np.array([1.605, .235, -.552]); A('battery', 'black', at(box(.235, .155, .165, .006, .004), *(b - [0, .018, 0]))); A('battery', 'plastic', at(box(.24, .030, .17, .006, .004), *(b + [0, .074, 0]))); A('battery', 'label', at(box(.12, .06, .002, .004), *(b + [0, -.01, .083]))); [A('battery', 'plastic', at(cyl(.009, .006, 12), b[0] - .08 + .032 * k, b[1] + .091, b[2])) for k in range(6)]; A('battery', 'black', at(box(.27, .016, .20, .01), b[0], b[1] - .10, b[2])); A('battery', 'steel', at(box(.02, .008, .19, .003), b[0], b[1] + .092, b[2]))
    tp, tn = b + [.085, .098, .05], b + [-.085, .098, .05]; A('battery', 'steel', at(cyl(.009, .018, 12), *tp)); A('battery', 'steel', at(cyl(.009, .018, 12), *tn)); A('cable_pos', 'redcable', at(box(.035, .022, .03, .006), *(tp + [0, .004, 0]))); A('cable_neg', 'black', at(box(.03, .016, .026, .005), *tn))
    H('cable_pos', 'redcable', [tp + [0, 0, .012], (1.70, .335, -.44), (1.66, .20, -.36), (1.50, .02, -.36), (1.32, -.10, -.27), (1.26, -.14, -.12)], .0068, 'battery', 'engine', 8); H('cable_neg', 'hose', [tn + [0, 0, .012], (1.53, .32, -.43), (1.55, .16, -.38), (1.52, .02, -.24)], .0068, 'battery', 'engine', 8)
    H('cable_alt', 'redcable', [(1.565, .115, .235), (1.545, .17, .30), (1.40, .245, .30), (1.20, .27, .10), (1.12, .30, -.20), (1.16, .30, -.44)], .0055, 'engine', 'fusebox', 8)
    A('fusebox', 'plastic', at(box(.17, .075, .15, .012), 1.165, .265, -.525)); A('fusebox', 'black', at(box(.175, .035, .155, .016, .008, 4), 1.165, .320, -.525)); [A('fusebox', 'black', at(box(.10, .004, .01, .002), 1.165, .339, -.525 + z)) for z in (-.03, 0, .03)]
    H('loom_eng', 'loom', [(1.17, .27, -.44), (1.19, .235, -.33), (1.25, .215, -.24), (1.30, .19, -.145), (1.42, .125, -.165), (1.55, .14, -.13), (1.61, .19, -.085)], lambda t: .011 + .0012 * np.cos(t * 260), 'fusebox', 'engine', 8, 20); H('loom_front', 'loom', [(1.17, .24, -.60), (1.36, .28, -.625), (1.70, .20, -.625), (1.99, .12, -.60), (2.07, .205, -.36), (2.07, .205, .36), (2.03, .10, .50)], lambda t: .010 + .001 * np.cos(t * 150), 'fusebox', 'rad_support', 8, 14)
    H('loom_pcm', 'loom', [(1.12, .25, -.50), (1.05, .22, -.52), (1.00, .15, -.56), (.90, .02, -.64)], lambda t: .013 + .0012 * np.cos(t * 200), 'fusebox', 'pcm', 10, 24); A('pcm', 'pcb', at(box(.21, .155, .035, .006), .84, -.05, -.685)); [A('pcm', 'pcb', at(box(.17, .006, .006, .001), .84, -.05 + q, -.664)) for q in np.linspace(-.055, .055, 8)]; [A('pcm', 'bluecap', at(box(.045, .025, .05, .004), .80 + .055 * k, .04, -.68)) for k in range(2)]
    # ================= brakes, steering, washer =================
    bz = .365; A('booster', 'black', at(lathe([(0, 0), (.095, 0), (.122, .018), (.128, .04), (.128, .052), (.118, .07), (.07, .095), (.04, .10), (0, .10)], 36, 'x'), 1.035, .205, bz)); A('booster', 'zinc', at(torus(.127, .005, 40, 8, 'x'), 1.080, .205, bz)); A('master_cyl', 'cast', at(cyl(.021, .15, 18, 'x', .003), 1.205, .20, bz)); A('master_cyl', 'cast', at(box(.012, .05, .09, .01), 1.140, .20, bz)); A('master_cyl', 'bottle', at(box(.125, .058, .062, .014, .008, 4), 1.205, .262, bz)); A('master_cyl', 'yellow', at(cyl(.023, .018, 18, b=.004), 1.235, .30, bz))
    A('abs', 'cast', at(box(.085, .08, .10, .004), 1.60, .185, .535)); A('abs', 'black', at(cyl(.032, .07, 20, 'x', .005), 1.675, .18, .535)); A('abs', 'plastic', at(box(.045, .09, .105, .006), 1.535, .185, .535)); [A('abs', 'zinc', bolt(1.58 + .02 * k, .232, .52 + q, .006, h=.014)) for k in range(3) for q in (0, .03)]
    for i, dz in enumerate((-.008, .008)): H('brake_lines', 'steel', [(1.17 + .07 * i, .19, bz + .022), (1.18 + .07 * i, .155, .42 + dz), (1.30, .13 + dz, .415), (1.45, .15 + dz, .43), (1.56 + .03 * i, .25, .50), (1.58 + .02 * i, .238, .52)], .0026, 'master_cyl', 'abs', 6)
    A('ps_res', 'plastic', at(cyl(.038, .10, 22, b=.006), 1.72, .215, .395)); A('ps_res', 'black', at(cyl(.027, .018, 18, b=.003), 1.72, .272, .395)); A('ps_res', 'inner', at(box(.05, .02, .08, .004), 1.72, .19, .455)); H('hose_ps', 'hose', [(1.72, .167, .385), (1.75, .10, .30), (1.755, .05, .12), (1.75, .03, -.10), (1.69, .06, -.17), (1.665, .075, -.20)], .009, 'ps_res', 'engine', 8); H('hose_ps_hp', 'steel', [(1.62, .07, -.235), (1.56, -.06, -.36), (1.40, -.20, -.37), (1.27, -.235, -.20)], .0062, 'engine', 'steer_rack', 8)
    A('washer', 'bottle', at(cyl(.026, .16, 16, b=.004), 1.16, .27, .585)); A('washer', 'bluecap', at(cyl(.031, .02, 18, b=.004), 1.16, .355, .585)); A('wiper_motor', 'black', at(cyl(.034, .09, 20, 'z', .006), 1.085, .355, -.30)); A('ac_lines', 'steel', tube([(1.57, -.045, .235), (1.59, .03, .33), (1.72, .02, .42), (1.96, .10, .41), (2.075, .15, .33)], .0075, 8)); A('ac_lines', 'steel', tube([(1.57, -.045, .215), (1.50, .10, .36), (1.30, .13, .42), (1.05, .15, .20)], .010, 8))
    # ================= fuel, exhaust, driveline, floor =================
    H('fuel_line', 'steel', [(-1.0, -.31, .30), (-.2, -.335, .33), (.7, -.335, .33), (.98, -.29, .30), (1.05, -.05, .24), (1.13, .10, .20), (1.225, .118, .15)], .0055, 'fuel_tank', 'engine', 8, 8); A('fuel_filter', 'steel', at(cyl(.03, .13, 20, 'x', .008), -.55, -.33, .325)); A('fuel_tank', 'black', at(box(.44, .20, .92, .06, .03, 5), -1.08, -.245, 0)); [A('fuel_tank', 'steel', at(box(.47, .004, .03, .004), -1.08, -.348, z)) for z in (-.25, .25)]
    X = lambda part, P, r, **k: A(part, 'heat', tube(P, r, 14, 8), 38, **k)
    X('exh_front', [(1.185, -.10, -.24), (1.13, -.24, -.215), (.95, -.345, -.17), (.72, -.365, -.12)], .027); X('exh_front', [(1.185, -.10, .24), (1.13, -.24, .215), (1.02, -.33, .15), (.90, -.365, -.02), (.72, -.365, -.10)], .027); X('exh_front', [(.76, -.365, -.11), (.62, -.365, -.11)], .032); A('sens_o2', 'steel', at(cyl(.010, .045, 8), 1.05, -.27, -.195, rx=30)); H('sens_o2', 'loom', [(1.05, -.25, -.205), (1.08, -.12, -.28), (1.12, .10, -.33), (1.17, .25, -.45)], .0035, 'exh_front', 'fusebox', 6)
    A('cat', 'heat', at(box(.32, .085, .15, .06, .02, 6), .45, -.365, -.11)); X('exh_rear', [(.29, -.365, -.11), (-.2, -.355, -.13), (-.95, -.365, -.18), (-1.30, -.30, -.30), (-1.55, -.12, -.36), (-1.85, -.20, -.42)], .027); A('muffler', 'heat', at(box(.40, .15, .28, .06, .03, 6), -2.02, -.20, -.46)); X('muffler', [(-2.2, -.17, -.49), (-2.42, -.165, -.495)], .025)
    A('propshaft', 'steel', tube([(.41, -.155, 0), (-1.33, -.20, 0)], .032, 18, smooth=False)); [A('propshaft', 'iron', at(cyl(.045, .05, 14, 'x', .008), x, y, 0)) for x, y in ((.40, -.155), (-.48, -.178), (-1.32, -.20))]; A('diff', 'cast', at(lathe([(0, -.13), (.05, -.13), (.09, -.07), (.115, 0), (.105, .06), (.05, .09), (0, .09)], 24, 'x'), -1.51, -.20, 0)); [A('halfshafts', 'steel', tube([(-1.52, -.20, s * .10), (-1.566, -.225, s * .62)], .015, 10, smooth=False)) for s in (-1, 1)]; [A('halfshafts', 'rubber', tube([(-1.525, -.203, s * .11), (-1.532, -.207, s * .19)], lambda t: .045 - .02 * t + .003 * np.cos(t * 45), 14, 20)) for s in (-1, 1)]
    P = [(-.70, -.305), (-.16, -.305), (-.13, -.13), (-.09, -.08), (.09, -.08), (.13, -.13), (.16, -.305), (.70, -.305), (.70, -.30), (.17, -.30), (.14, -.125), (.09, -.072), (-.09, -.072), (-.14, -.125), (-.17, -.30), (-.70, -.30)]; V, F = extrude(P, 1.85); A('floor', 'ground', (np.stack([V[:, 2] - .84, V[:, 1], -V[:, 0]], 1), F)); A('floor', 'ground', at(box(1.55, .006, 1.30, .02), -1.65, -.05, 0))
    # ================= grille, lower mesh, plates =================
    curve = lambda z, x0, k: x0 - k * z * z
    for yy, dx in ((.105, .045), (.135, .030), (.165, .012), (.193, -.012)): z = np.linspace(-.30, .30, 13); A('grille', 'chrome' if yy in (.193,) else 'trim', tube(np.c_[curve(z, 2.262 + dx, 1.15), np.full(13, yy), z], .0065, 8, 1, scale=(1.6, .9)))
    for z in np.linspace(-.27, .27, 13): A('grille', 'trim', tube([(curve(z, 2.292, 1.15), .10, z), (curve(z, 2.238, 1.15), .195, z)], .0028, 6, smooth=False))
    for yy in np.linspace(-.165, -.06, 5): z = np.linspace(-.40, .40, 13); A('grille_low', 'trim', tube(np.c_[curve(z, 2.325, .95), np.full(13, yy), z], .0045, 6, 1))
    for z in np.linspace(-.39, .39, 21): A('grille_low', 'trim', tube([(curve(z, 2.325, .95), -.175, z), (curve(z, 2.325, .95), -.05, z)], .003, 6, smooth=False))
    A('plate_F', 'plate', at(box(.006, .11, .372, .004), 2.372, -.02, 0)); A('plate_F', 'trim', at(box(.02, .118, .380, .004), 2.362, -.02, 0)); A('plate_R', 'plate', at(box(.006, .11, .372, .004), -2.590, .262, 0))
    A('prop_rod', 'plastic', at(box(.02, .012, .02, .003), 2.035, .258, .40))


if __name__ == '__main__':
    import sys; md = Model(); engine(md); bay(md); print('bay tris', md.tris(), len(md.parts), 'parts')
    big = sorted(((sum(len(p[2]) for p in L), k) for k, L in md.parts.items()), reverse=True)[:14]; print(big); md.save(sys.argv[1])
