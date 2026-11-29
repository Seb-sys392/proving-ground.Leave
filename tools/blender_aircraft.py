# Blender generator for the skinned aircraft.
# The game exports each airframe's shape (fuselage sections, wing stations, tail, fins, strakes, engines, cockpit) from the
# same numbers that build its frame and fly it; this script lofts a smooth skin over that shape, adds the details each
# type needs (canopy, intakes, nacelles, radiators, windows, markings) and exports one .glb per aircraft.
# Coordinates are built in the game's body frame (x forward, y up, z right, metres) and written to Blender as (x, -z, y);
# the glTF exporter maps them back. Control surfaces are separate nodes named ctl_* so the game can hang them on its hinges.
import bpy, bmesh, math, json, os
from mathutils import Vector

def srgb(c): return tuple((x/12.92 if x <= 0.04045 else ((x+0.055)/1.055)**2.4) for x in c)
def mat(name, rgb, metal=0.2, rough=0.45, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*srgb(rgb), 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Alpha'].default_value = alpha; m.diffuse_color = (*srgb(rgb), alpha)
    try: m.surface_render_method = 'BLENDED' if alpha < 1 else 'DITHERED'
    except Exception: pass
    return m

# ---- per-type look: cross-section squareness n, height of the widest line kw, canopy (f0, f1, height, half width),
#      wing thickness root/tip, camber, tail thickness, colours, extras ----
TYPES = {
 'spitfire': dict(n=2.15, kw=0.45, canopy=(0.33, 0.47, 0.38, 0.27), t=(0.13, 0.09), cam=0.02, tt=0.10, nose='cap',
                  top=(0.22, 0.26, 0.16), top2=(0.36, 0.29, 0.19), belly=(0.62, 0.68, 0.58), camo=True, roundels='raf', metal=0.1, rough=0.55,
                  exhaust=dict(n=6, f0=0.105, f1=0.205, h=0.22)),   # Merlin ejector stubs, six a side on the cowling
 'trojan':   dict(n=2.0, kw=0.5, canopy=(0.26, 0.52, 0.42, 0.33), t=(0.15, 0.12), cam=0.02, tt=0.11, nose='cowl',
                  top=(0.95, 0.74, 0.08), belly=(0.95, 0.74, 0.08), roundels='usn', metal=0.15, rough=0.35, glare=True),
 'rcjet':    dict(n=2.0, kw=0.5, canopy=(0.18, 0.34, 0.06, 0.055), t=(0.12, 0.10), cam=0.01, tt=0.08, nose='cap', tail='open',
                  top=(0.80, 0.08, 0.06), belly=(0.92, 0.92, 0.90), metal=0.2, rough=0.3),
 'f104':     dict(n=2.0, kw=0.5, canopy=(0.22, 0.34, 0.48, 0.36), t=(0.036, 0.034), cam=0.0, tt=0.045, nose='point', tail='open',
                  top=(0.74, 0.76, 0.79), belly=(0.74, 0.76, 0.79), metal=0.85, rough=0.28, radome=(0.12, 0.12, 0.13), intake='halfcone'),
 'f18':      dict(n=2.3, kw=0.42, canopy=(0.14, 0.31, 0.55, 0.40), t=(0.05, 0.035), cam=0.0, tt=0.05, nose='point', tail='open',
                  top=(0.52, 0.55, 0.58), belly=(0.66, 0.68, 0.70), metal=0.2, rough=0.6, radome=(0.45, 0.47, 0.50), intake='box', roundels='usstar'),
 'f22':      dict(n=1.7, kw=0.40, canopy=(0.13, 0.31, 0.55, 0.42), t=(0.059, 0.043), cam=0.0, tt=0.045, nose='point', tail='open',
                  top=(0.47, 0.50, 0.53), belly=(0.52, 0.55, 0.58), metal=0.25, rough=0.62, intake='caret', canopy_tint=(0.55, 0.45, 0.15)),
 'b737':     dict(n=2.0, kw=0.5, canopy=None, t=(0.15, 0.10), cam=0.025, tt=0.11, nose='cap',
                  top=(0.94, 0.95, 0.96), belly=(0.60, 0.62, 0.66), belly_line=-0.55, metal=0.25, rough=0.3, fin_col=(0.05, 0.20, 0.52), windows=True),
}

def mats(key, T):
    tint = T.get('canopy_tint', (0.35, 0.45, 0.55))
    return {
     'top':   mat(f'{key} paint',  T['top'],  T['metal'], T['rough']),
     'top2':  mat(f'{key} paint 2', T.get('top2', T['top']), T['metal'], T['rough']),
     'belly': mat(f'{key} belly', T['belly'], T['metal'], T['rough']),
     'fin':   mat(f'{key} fin', T.get('fin_col', T['top']), T['metal'], T['rough']),
     'radome':mat(f'{key} radome', T.get('radome', T['top']), 0.1, 0.5),
     'glass': mat(f'{key} glass', tint, 0.6, 0.05, alpha=0.28),
     'dark':  mat('AC dark', (0.04, 0.045, 0.05), 0.2, 0.4),
     'metal': mat('AC metal', (0.62, 0.64, 0.67), 0.9, 0.3),
     'glare': mat('AC anti-glare', (0.05, 0.05, 0.05), 0.0, 0.8),
     'red':   mat('AC roundel red', (0.62, 0.10, 0.09), 0.0, 0.6), 'blue': mat('AC roundel blue', (0.11, 0.18, 0.42), 0.0, 0.6),
     'white': mat('AC white', (0.92, 0.92, 0.90), 0.0, 0.55), 'yellow': mat('AC yellow', (0.92, 0.72, 0.10), 0.0, 0.55),
     'window':mat('AC window', (0.05, 0.07, 0.10), 0.7, 0.1),
     'exhaust':mat('AC exhaust', (0.20, 0.15, 0.12), 0.85, 0.45), 'soot':mat('AC soot', (0.10, 0.10, 0.09), 0.0, 0.9),
    }

def noise2(x, z):  # smooth blob pattern for camouflage (no textures needed)
    return math.sin(0.9*x+0.3)*math.cos(1.1*z-0.7)+0.6*math.sin(1.7*x-1.3*z+2.1)+0.4*math.cos(2.3*z+0.5*x)

class Mesh:
    """Geometry for one object, built in game coordinates, with a material per face."""
    def __init__(s): s.V = []; s.F = []; s.M = []
    def v(s, p): s.V.append(Vector(p)); return len(s.V)-1
    def f(s, idx, m): s.F.append(idx); s.M.append(m)
    def write(s, name, coll, MT, origin=(0, 0, 0)):
        if not s.F: return None
        keys = sorted(set(s.M)); me = bpy.data.meshes.new(name)
        o = Vector(origin)
        me.from_pydata([((p-o).x, -(p-o).z, (p-o).y) for p in s.V], [], s.F)
        me.validate()
        for k in keys: me.materials.append(MT[k])
        me.polygons.foreach_set('material_index', [keys.index(m) for m in s.M] if len(me.polygons) == len(s.M) else [0]*len(me.polygons))
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()   # consistent outward normals
        me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(42))
        ob = bpy.data.objects.new(name, me); ob.location = (o.x, -o.z, o.y); coll.objects.link(ob); return ob

def grid(M, rows, closed_u, mfun, flip=False):
    """Quads between consecutive rings of vertex indices; mfun(i, j) gives the material."""
    for i in range(len(rows)-1):
        a, b = rows[i], rows[i+1]; n = len(a)
        for j in range(n if closed_u else n-1):
            q = [a[j], a[(j+1) % n], b[(j+1) % n], b[j]]
            M.f(list(reversed(q)) if flip else q, mfun(i, j))

# ---- airfoils ----
def af_yt(t, x): x = max(0.0, min(1.0, x)); return 5*t*(0.2969*math.sqrt(x)-0.1260*x-0.3516*x*x+0.2843*x**3-0.1036*x**4)
def af_yc(m, x, p=0.4):
    if not m: return 0.0
    return m/p**2*(2*p*x-x*x) if x < p else m/(1-p)**2*((1-2*p)+2*p*x-x*x)

def airfoil(t, m, c0=0.0, c1=1.0, n=26):
    """Points (xc, yc) round an airfoil from c0 to c1 along the upper surface and back along the lower one (closed loop).
    NACA 4-digit thickness with camber m at 40 % chord."""
    p = 0.4; xs = [c0+(c1-c0)*(0.5-0.5*math.cos(math.pi*i/n)) for i in range(n+1)]
    def yt(x): return 5*t*(0.2969*math.sqrt(max(x, 0))-0.1260*x-0.3516*x*x+0.2843*x**3-0.1036*x**4)
    def yc(x): return (m/p**2*(2*p*x-x*x) if x < p else m/(1-p)**2*((1-2*p)+2*p*x-x*x)) if m else 0.0
    up = [(x, yc(x)+yt(x)) for x in xs]; lo = [(x, yc(x)-yt(x)) for x in reversed(xs)]
    if c1 >= 0.999: lo = lo[1:]                                  # sharp trailing edge: one point
    if c0 <= 0.001: lo = lo[:-1]                                 # round leading edge: the loop closes on the first point
    return up+lo

def loft(M, stations, mfun, cap0=True, cap1=True, mcap=None):
    """stations: list of loops (lists of 3D points, same count). Builds the closed surface and end caps."""
    rows = [[M.v(p) for p in loop] for loop in stations]
    grid(M, rows, True, mfun)
    mc = mcap or mfun(0, 0)
    if cap0: M.f(list(reversed(rows[0])), mc)
    if cap1: M.f(rows[-1], mc)
    return rows

def build(key, G):
    T = TYPES[key]; MT = mats(key, T)
    coll = bpy.data.collections.new(f'aircraft {key}'); root_coll = bpy.data.collections['Proving aircraft']; root_coll.children.link(coll)
    u = G['u']; L = G['L']; xN = G['xN']; S = G['sections']; out = []
    secs = [dict(x=s[0], w=s[1], hh=s[2], yc=s[3]) for s in S]
    def secAt(x):
        f = max(0, min(1, (xN-x)/L))*64; i = min(63, int(f)); t = f-i; a, b = secs[i], secs[i+1]
        return {k: a[k]+(b[k]-a[k])*t for k in ('x', 'w', 'hh', 'yc')}
    def ring(q, A=44, n=T['n'], scale=1.0):
        top = q['yc']+0.9*q['hh']; bot = q['yc']-q['hh']; ym = bot+(top-bot)*T['kw']; w = q['w']*scale; pts = []
        for j in range(A):
            th = 2*math.pi*j/A; c, s_ = math.cos(th), math.sin(th)
            z = w*math.copysign(abs(c)**(2/n), c); h = (top-ym) if s_ >= 0 else (ym-bot); y = ym+h*math.copysign(abs(s_)**(2/n), s_)
            pts.append((q['x'], y, z))
        return pts
    def surf(x, y, side):   # z on the fuselage surface at (x, y), on one side
        q = secAt(x); top = q['yc']+0.9*q['hh']; bot = q['yc']-q['hh']; ym = bot+(top-bot)*T['kw']; h = (top-ym) if y >= ym else (ym-bot)
        r = min(1, abs(y-ym)/max(h, 1e-6)); return side*q['w']*(1-r**T['n'])**(1/T['n'])
    def paint(p, nrm_y):
        if T.get('belly_line') is not None: return 'belly' if p[1] < T['belly_line'] else 'top'
        if nrm_y < -0.3: return 'belly'
        if T.get('camo') and noise2(p[0]*0.55, p[2]*0.55) > 0.35: return 'top2'
        return 'top'
    # ---------- fuselage ----------
    F = Mesh(); A = 44
    rows = []
    for i, q in enumerate(secs): rows.append([F.v(p) for p in ring(q, A)])
    def fmat(i, j):
        p = F.V[rows[i][j]]; th = 2*math.pi*(j+0.5)/A
        if T.get('radome') and i < 7 and key != 'b737': return 'radome'
        return paint(p, math.sin(th))
    grid(F, rows, True, fmat, flip=True)
    # cockpit opening under the canopy, so the pilot looks over the sill and sees the panel (the cockpit tub is built in the game)
    if T['canopy']:
        f0, f1, h, hw = T['canopy']; xa = xN-f0*L; xb = xN-(f0+0.78*(f1-f0))*L; keepF, keepM = [], []
        for fc, mm in zip(F.F, F.M):
            c = sum((F.V[i] for i in fc), Vector())/len(fc); q = secAt(c.x); top = q['yc']+0.9*q['hh']
            cut = xb < c.x < xa and c.y > top-0.4*q['hh'] and abs(c.z) < min(hw, q['w']*0.92)*0.88
            if not cut: keepF.append(fc); keepM.append(mm)
        F.F, F.M = keepF, keepM
    nose = T.get('nose', 'cap')
    if nose in ('cap', 'point'):
        tip = F.v((secs[0]['x']+(0.02*L if nose == 'point' else 0.0), secs[0]['yc'], 0)); r0 = rows[0]
        for j in range(A): F.f([r0[j], r0[(j+1) % A], tip], 'radome' if T.get('radome') else fmat(0, j))
    if T.get('tail') != 'open':
        end = F.v((secs[-1]['x']-0.01*L, secs[-1]['yc'], 0)); r1 = rows[-1]
        for j in range(A): F.f([r1[(j+1) % A], r1[j], end], fmat(63, j))
    out.append(F.write(f'skin_fuselage', coll, MT))
    # exhaust stubs: short flattened tubes leaning aft out of the cowling side, with a soot stain behind them
    ex = T.get('exhaust')
    if ex:
        Xm = Mesh(); Sm = Mesh(); n = ex['n']
        for side in (-1, 1):
            for i in range(n):
                x = xN-L*(ex['f0']+(ex['f1']-ex['f0'])*i/(n-1)); q = secAt(x); y = q['yc']+ex['h']*q['hh']
                base = Vector((x, y, surf(x, y, side)-side*0.02)); d = Vector((-0.55, -0.08, side*0.83)).normalized()
                a = Vector((0, 1, 0)); a = (a-d*a.dot(d)).normalized(); b = d.cross(a)
                rows = []
                for t in (0.0, 0.11, 0.15):
                    c = base+d*t; w, h = (0.034, 0.024) if t < 0.14 else (0.03, 0.021)
                    rows.append([Xm.v(c+a*(h*math.sin(2*math.pi*k/12))+b*(w*math.cos(2*math.pi*k/12))) for k in range(12)])
                grid(Xm, rows, True, lambda i_, j_: 'exhaust', flip=side < 0)
                tip = Xm.v(base+d*0.13)
                for k in range(12): Xm.f([rows[-1][k], rows[-1][(k+1) % 12], tip], 'soot')
            # stain: a thin strip on the skin from the stubs back along the fuselage side
            st = []
            for k in range(14):
                x = xN-L*(ex['f0']-0.005+0.13*k/13); q = secAt(x)
                y0 = q['yc']+(ex['h']-0.05)*q['hh']; y1 = q['yc']+(ex['h']+0.05+0.03*k/13)*q['hh']
                st.append([Sm.v((x, yy, surf(x, yy, side)+side*0.004)) for yy in (y0, y1)])
            grid(Sm, st, False, lambda i_, j_: 'soot', flip=side < 0)
        out.append(Xm.write('skin_exhaust', coll, MT)); out.append(Sm.write('skin_soot', coll, MT))
    # anti-glare panel ahead of the windscreen (trainer)
    if T.get('glare') and T['canopy']:
        Gp = Mesh(); f0 = 0.04; f1 = T['canopy'][0]; rr = []
        for i in range(9):
            f = f0+(f1-f0)*i/8; q = secAt(xN-f*L); top = q['yc']+0.9*q['hh']
            rr.append([Gp.v((xN-f*L, top+0.004+0.0*k, z)) for k, z in enumerate([-0.25*q['w'], 0, 0.25*q['w']])])
        grid(Gp, rr, False, lambda i, j: 'glare'); out.append(Gp.write('skin_glare', coll, MT))
    # ---------- canopy ----------
    if T['canopy']:
        f0, f1, h, hw = T['canopy']; Cm = Mesh(); rr = []
        for i in range(25):
            t = i/24; f = f0+(f1-f0)*t; x = xN-f*L; q = secAt(x); top = q['yc']+0.9*q['hh']
            prof = math.sin(math.pi*min(1, t*1.25))**0.6 if t < 0.8 else math.sin(math.pi*0.8*1.25)**0.6*(1-(t-0.8)/0.2*0.9)   # windscreen rises fast, tail slopes down
            hh = h*max(0.02, prof); ww = min(hw, q['w']*0.92)*(0.35+0.65*max(0.05, math.sin(math.pi*t)**0.4))
            pts = []
            for j in range(17):
                a = math.pi*j/16; pts.append((x, top-0.03*u+hh*math.sin(a), -ww*math.cos(a)))
            rr.append([Cm.v(p) for p in pts])
        grid(Cm, rr, False, lambda i, j: 'glass', flip=True)
        out.append(Cm.write('skin_canopy', coll, MT))
        # frame bows (windscreen arch and the rear of the sliding hood)
        Bm = Mesh()
        for t in (0.18, 0.62):
            f = f0+(f1-f0)*t; x = xN-f*L; q = secAt(x); top = q['yc']+0.9*q['hh']; i = int(t*24); row = rr[i]
            loop = [Cm.V[k] for k in row]
            a = [Bm.v((p.x+0.03*u, p.y+0.008, p.z)) for p in loop]; b = [Bm.v((p.x-0.03*u, p.y+0.008, p.z)) for p in loop]
            grid(Bm, [a, b], False, lambda i, j: 'dark')
        out.append(Bm.write('skin_canopy_frame', coll, MT))
    # ---------- wings ----------
    W = G['wing']
    def wst(s):
        s = max(0, min(1, s)); f = s*32; i = min(31, int(f)); t = f-i; a, b = W[i], W[i+1]
        return [a[k]+(b[k]-a[k])*t for k in range(5)]
    t0, t1 = T['t']; cam = T['cam']
    def wing_loop(s, side, c0=0.0, c1=1.0, zover=None):
        _, z, le, ch, y = wst(s); t = t0+(t1-t0)*s; pts = []
        for xc, yc in airfoil(t, cam, c0, c1): pts.append((le-xc*ch, y+yc*ch, side*(z if zover is None else zover)))
        return pts
    ail = G['ail']; flap = G.get('flap')
    cuts = sorted(set([0.0, 1.0, ail[0], ail[1]]+([flap[0], flap[1]] if flap else [])))
    for side, sname in ((-1, 'L'), (1, 'R')):
        Wm = Mesh(); wmat = lambda i, j: 'top' if True else 'top'
        def wingmat(loops):
            def m(i, j):
                p = loops[i][j]; ny = p[1]-sum(q[1] for q in loops[i])/len(loops[i])
                if T.get('belly_line') is not None: return 'top' if ny >= 0 else 'belly'
                return paint(p, -1 if ny < 0 else 0.5)
            return m
        # root stub inside the fuselage, then the span in pieces cut at the aileron and flap ends
        stub = [wing_loop(0, side, zover=0.0), wing_loop(0, side)]
        loft(Wm, stub, wingmat(stub))
        for a, b in zip(cuts[:-1], cuts[1:]):
            n = max(2, int(round((b-a)*32))+1); ss = [a+(b-a)*k/(n-1) for k in range(n)]
            moving = None
            if a >= ail[0]-1e-6 and b <= ail[1]+1e-6: moving = ('ail', ail[2])
            elif flap and a >= flap[0]-1e-6 and b <= flap[1]+1e-6: moving = ('flap', flap[2])
            if moving:
                fixed = [wing_loop(s, side, 0.0, moving[1]) for s in ss]; loft(Wm, fixed, wingmat(fixed))
                Cmesh = Mesh(); mov = [wing_loop(s, side, moving[1], 1.0) for s in ss]; loft(Cmesh, mov, wingmat(mov))
                out.append(Cmesh.write(f'ctl_{moving[0]}_{sname}', coll, MT))
            else:
                full = [wing_loop(s, side) for s in ss]
                if b >= 0.999:   # rounded tip: shrink the last section onto the chord line
                    _, z, le, ch, y = wst(1.0); last = []
                    for (px, py, pz) in full[-1]: last.append((px*0.5+(le-0.45*ch)*0.5, y+(py-y)*0.25, pz+side*0.04*ch))
                    full.append(last)
                loft(Wm, full, wingmat(full))
        out.append(Wm.write(f'skin_wing_{sname}', coll, MT))
    # roundels / insignia: rings laid on the curved surface (upper wing, fuselage side)
    Wz = [w[1] for w in W]
    def wing_top(x, za):
        za = max(Wz[0], min(Wz[-1], za)); k = 0
        while k < 31 and Wz[k+1] < za: k += 1
        t_ = (za-Wz[k])/max(Wz[k+1]-Wz[k], 1e-9); s_ = W[k][0]+(W[k+1][0]-W[k][0])*t_
        _, z, le, ch, y = wst(s_); xc = (le-x)/ch; th = t0+(t1-t0)*s_
        return y+ch*(af_yc(cam, max(0, min(1, xc)))+af_yt(th, xc))
    def ring_on(M, f3d, r0, r1, m, seg=36, nr=3):
        rows = []
        for a in range(nr+1):
            r = r0+(r1-r0)*a/nr; rows.append([M.v(f3d(r*math.cos(2*math.pi*k/seg), r*math.sin(2*math.pi*k/seg))) for k in range(seg)])
        if r0 <= 1e-6:
            c = rows[0][0]
            for k in range(seg): M.f([c, rows[1][k], rows[1][(k+1) % seg]], m)
            rows = rows[1:]
        grid(M, rows, True, lambda i, j: m)
    mk = T.get('roundels')
    if mk:
        Rm = Mesh()
        for side in (-1, 1):
            _, zc, le, ch, y = wst(0.62); xc0 = le-0.42*ch; R0 = 0.24*ch
            def onwing(du, dv, lift):
                x = xc0+du; za = zc+dv; return (x, wing_top(x, za)+lift, side*za)
            if mk == 'raf':
                ring_on(Rm, lambda a, b: onwing(a, b, 0.006), 0.42*R0, R0, 'blue'); ring_on(Rm, lambda a, b: onwing(a, b, 0.006), 0, 0.42*R0, 'red')
                xf = xN-0.62*L; yf = secAt(xf)['yc']+0.05
                def onside(a, b, lift):
                    x = xf+a; yy = yf+b; return (x, yy, surf(x, yy, side)+side*lift)
                for r0_, r1_, m_ in ((0.30, 0.36, 'yellow'), (0.19, 0.30, 'blue'), (0.09, 0.19, 'white'), (0.0, 0.09, 'red')):
                    ring_on(Rm, lambda a, b: onside(a, b, 0.008), r0_, r1_, m_)
            elif mk in ('usn', 'usstar'):
                ring_on(Rm, lambda a, b: onwing(a, b, 0.006), 0.6*R0, R0, 'blue' if mk == 'usn' else 'dark')
                ring_on(Rm, lambda a, b: onwing(a, b, 0.006), 0, 0.6*R0, 'white')
        out.append(Rm.write('skin_markings', coll, MT))
    # ---------- tailplane (fixed part ahead of the hinge, elevator behind it) ----------
    tl = G['tail']; tx0, tc, span, tY = tl['tx0'], tl['tc'], tl['span'], tl['tY']; hg = tl.get('hinge', 0.72); tt = T['tt']
    leF, tipF, stab = tl.get('le', 0.45), tl.get('tip', 0.5), tl.get('stab', False)
    def tsec(zf):    # leading edge, chord and height at a fraction of the semi-span
        le = tx0-leF*tc*zf; return le, tc*(1-(1-tipF)*zf), tY+0.02*u*zf
    Tm = Mesh(); Em = Mesh()
    for side in (-1, 1):
        fixed, mov = [], []
        for k in range(13):
            zf = k/12; le, ch, y = tsec(zf); z = side*span*zf*(0.98 if k == 12 else 1)
            if stab:   # all-moving: the whole surface turns on the pivot
                mov.append([(le-xc*ch, y+yc*ch, z) for xc, yc in airfoil(tt, 0)])
            else:
                cut = hg   # hinge at a fixed fraction of the local chord, so it follows the sweep
                fixed.append([(le-xc*ch, y+yc*ch, z) for xc, yc in airfoil(tt, 0, 0, cut)])
                mov.append([(le-xc*ch, y+yc*ch, z) for xc, yc in airfoil(tt, 0, cut, 1.0)])
        if fixed: loft(Tm, fixed, lambda i, j, L_=fixed: paint(L_[i][j], 0.5))
        loft(Em, mov, lambda i, j, L_=mov: paint(L_[i][j], 0.5))
    out.append(Tm.write('skin_tailplane', coll, MT)); out.append(Em.write('ctl_elev', coll, MT))
    # ---------- fins (rudder behind the trailing edge, on the game's rudder hinge) ----------
    for fi, fin in enumerate(G['fins']):
        LE0, LE1 = Vector(fin['LE'][0]), Vector(fin['LE'][1]); TE0, TE1 = Vector(fin['TE'][0]), Vector(fin['TE'][1])
        d = (LE1-LE0).normalized(); nrm = Vector((-1, 0, 0)).cross(d).normalized()
        if nrm.z < 0 and fin['z0'] >= 0: nrm = -nrm
        Fm = Mesh(); Rm2 = Mesh(); fixed, mov = [], []
        for k in range(-2, 13):
            t = k/12; le = LE0.lerp(LE1, t); te = TE0.lerp(TE1, t); C = (le.x-te.x)/0.7   # the fin is the first 70 % of a section that ends at the rudder trailing edge
            ax = Vector((-1, 0, 0))
            fixed.append([tuple(le+ax*(xc*C)+nrm*(yc*C)) for xc, yc in airfoil(tt, 0, 0, 0.7)])
            if k >= 0: mov.append([tuple(le+ax*(xc*C)+nrm*(yc*C)) for xc, yc in airfoil(tt, 0, 0.7, 1.0)])
        loft(Fm, fixed, lambda i, j: 'fin'); loft(Rm2, mov, lambda i, j: 'fin')
        out.append(Fm.write(f'skin_fin_{fi}', coll, MT)); out.append(Rm2.write(f'ctl_rud_{fi}', coll, MT))
    # ---------- leading-edge extensions ----------
    for li, lx in enumerate(G.get('lex', [])):
        r0, r2, r1 = Vector(lx[0]), Vector(lx[1]), Vector(lx[2]); Lm = Mesh(); th = 0.035*u
        top = [Lm.v(p+Vector((0, th, 0))) for p in (r0, r2, r1)]; bot = [Lm.v(p-Vector((0, th, 0))) for p in (r0, r2, r1)]
        Lm.f(top, 'top'); Lm.f(list(reversed(bot)), 'belly')
        for k in range(3): Lm.f([top[k], bot[k], bot[(k+1) % 3], top[(k+1) % 3]], 'top')
        out.append(Lm.write(f'skin_lex_{li}', coll, MT))
    # ---------- engines: airliner nacelles and pylons, fighter intakes ----------
    for ji, J in enumerate(G.get('jets', [])):
        px, py, pz = J['pos']; D = J['D']; Ln = J['Ln']; R = D/2
        if not J['inside']:
            Nm = Mesh(); prof = [(Ln/2+0.30*D, R*1.02), (Ln/2+0.18*D, R*1.13), (Ln/2-0.1*D, R*1.16), (0, R*1.10), (-Ln/2+0.1*D, R*0.86),
                                 (-Ln/2+0.15*D, R*0.80), (0, R*0.97), (Ln/2+0.1*D, R*0.99)]      # outer surface back, inner surface forward
            rr = [[Nm.v((px+x, py+r*math.sin(2*math.pi*k/36), pz+r*math.cos(2*math.pi*k/36))) for k in range(36)] for x, r in prof+[prof[0]]]
            grid(Nm, rr, True, lambda i, j: 'metal' if i >= 4 else 'top', flip=True)
            out.append(Nm.write(f'skin_nacelle_{ji}', coll, MT))
            # pylon up to the wing's lower surface
            Pm = Mesh(); s = max(0, min(1, (abs(pz)-G['zr'])/(G['hb']-G['zr']))); _, z, le, ch, y = wst(s); w_ = 0.12*D
            pts = [(px+Ln/2-0.1*D, py+R*1.1), (px-Ln/2+0.2*D, py+R*0.9), (le-0.75*ch, y), (le+0.05*ch, y-0.02)]
            a = [Pm.v((x, yy, pz-w_)) for x, yy in pts]; b = [Pm.v((x, yy, pz+w_)) for x, yy in pts]
            Pm.f(a, 'belly'); Pm.f(list(reversed(b)), 'belly')
            for k in range(4): Pm.f([a[k], b[k], b[(k+1) % 4], a[(k+1) % 4]], 'belly')
            out.append(Pm.write(f'skin_pylon_{ji}', coll, MT))
    intake = T.get('intake')
    if intake:
        Im = Mesh()
        for side in (-1, 1):
            if intake == 'halfcone':   # F-104: half-round intakes with shock cones beside the fuselage
                x0 = xN-0.36*L; x1 = xN-0.52*L; q = secAt(x0); zc = side*(q['w']+0.18*u); yc = q['yc']-0.05*u; r = 0.24*u
                rr = []
                for x, rf in ((x0, 1.0), (x0-0.3*u, 1.08), (x1, 0.9)):
                    rr.append([Im.v((x, yc+r*rf*math.sin(a), zc+side*r*rf*math.cos(a))) for a in [-math.pi/2+math.pi*k/12 for k in range(13)]])
                grid(Im, rr, False, lambda i, j: 'top', flip=side < 0)
                cone = [Im.v((x0-0.1*u, yc+0.45*r*math.sin(a), zc+side*0.45*r*math.cos(a))) for a in [-math.pi/2+math.pi*k/12 for k in range(13)]]
                tip = Im.v((x0+0.35*u, yc, zc))
                for k in range(12): Im.f([cone[k], cone[k+1], tip], 'metal')
            else:   # F-18 boxes under the strakes, F-22 carets on the sides
                x0 = xN-(0.36 if intake == 'box' else 0.28)*L; x1 = x0-0.18*L; q = secAt(x0)
                zc = side*(q['w']*(0.75 if intake == 'box' else 0.95)); yc = q['yc']-(0.35 if intake == 'box' else 0.05)*u; hw = 0.28*u; hh = 0.30*u
                sk = 0.25*u if intake == 'caret' else 0.0
                loops = []
                for x, k_ in ((x0, 1.0), (x1, 0.85)):
                    c = [(x+sk, yc+hh*k_, zc-hw*k_), (x+sk, yc+hh*k_, zc+hw*k_), (x-sk, yc-hh*k_, zc+hw*k_), (x-sk, yc-hh*k_, zc-hw*k_)]
                    loops.append([Im.v(p) for p in c])
                grid(Im, loops, True, lambda i, j: 'belly', flip=True)
                Im.f([loops[0][3], loops[0][2], loops[0][1], loops[0][0]], 'dark')
        out.append(Im.write('skin_intakes', coll, MT))
    # ---------- airliner: cabin windows, flight-deck windows ----------
    if T.get('windows'):
        Wn = Mesh()
        def winq(x, y, side, w, h, m='window'):
            z = surf(x, y, side)+side*0.004; a = [Wn.v((x+w/2, y+h/2, z)), Wn.v((x-w/2, y+h/2, z)), Wn.v((x-w/2, y-h/2, z)), Wn.v((x+w/2, y-h/2, z))]
            Wn.f(a if side > 0 else list(reversed(a)), m)
        for side in (-1, 1):
            x = xN-0.13*L
            while x > xN-0.70*L: winq(x, 0.35, side, 0.24, 0.32); x -= 0.53
            for k, (dx, y) in enumerate(((0.035, 0.95), (0.055, 1.05), (0.075, 1.12))): winq(xN-dx*L, y, side, 0.55, 0.35)
        out.append(Wn.write('skin_windows', coll, MT))
    return coll, [o for o in out if o]

def build_all(GEO, OUT, keys=None):
    os.makedirs(OUT, exist_ok=True)
    root = bpy.data.collections.get('Proving aircraft') or bpy.data.collections.new('Proving aircraft')
    if root.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(root)
    for c in list(root.children):
        if keys and c.name.replace('aircraft ', '') not in keys: continue
        for o in list(c.objects): bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.collections.remove(c)
    for o in list(bpy.data.objects):     # stale copies would push new objects to names like skin_fuselage.001
        if (o.name.split('.')[0].startswith(('skin_', 'ctl_')) or '|' in o.name) and (not keys or not o.users_collection or o.users_collection[0].name.replace('aircraft ', '') in keys):
            bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)
    done = []
    for i, (key, G) in enumerate(GEO.items()):
        if keys and key not in keys: continue
        coll, objs = build(key, G)
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{key}.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_materials='EXPORT', export_animations=False)
        for o in objs: o.select_set(False); o.location.y += list(GEO.keys()).index(key)*25; o.name = key+'|'+o.name   # spread out for viewing; the next aircraft reuses the bare names
        done.append(key)
    with open(os.path.join(OUT, 'index.json'), 'w') as f: json.dump({k: k for k in GEO.keys()}, f)
    return done

def show(name, shading='SOLID'):
    root = bpy.data.collections['Proving aircraft']
    for c in root.children:
        for o in c.objects: o.hide_set(c.name != 'aircraft '+name)
    for w in bpy.context.window_manager.windows:
        for a in w.screen.areas:
            if a.type == 'VIEW_3D':
                sp = a.spaces.active; sp.shading.type = shading; sp.shading.color_type = 'MATERIAL'
                r = [r for r in a.regions if r.type == 'WINDOW'][0]
                with bpy.context.temp_override(window=w, area=a, region=r):
                    bpy.ops.object.select_all(action='DESELECT')
                    for o in bpy.data.collections['aircraft '+name].objects: o.select_set(True)
                    bpy.ops.view3d.view_selected(); bpy.ops.object.select_all(action='DESELECT')
