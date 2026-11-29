# Blender generator for the closed engine models used in the vehicles.
# Every engine is built from the same numbers as the engine lab (bore, stroke, rod, compression, layout, bank angle,
# firing order), in the same local frame as makeEngine3D: crank along +z (flywheel at +z), cylinders in the x-y plane,
# y up, metres. Each engine is exported as one .glb with one mesh per material plus a separate "pulley" node that the
# game spins with the crank. Run inside Blender with GEO (the engine table) and OUT (a folder) defined.
import bpy, bmesh, math, json, os
from mathutils import Vector, Matrix

def srgb(c): return tuple((x/12.92 if x <= 0.04045 else ((x+0.055)/1.055)**2.4) for x in c)
def mat(name, rgb, metal, rough):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*srgb(rgb), 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    m.diffuse_color = (*srgb(rgb), 1); m.metallic = metal; m.roughness = rough   # solid-view colour too
    return m

M = {
 'alu':   mat('PG cast alu',     (0.72, 0.74, 0.76), 0.6, 0.48),
 'iron':  mat('PG cast iron',    (0.30, 0.31, 0.33), 0.5, 0.62),
 'black': mat('PG black cover',  (0.06, 0.06, 0.07), 0.3, 0.55),
 'red':   mat('PG red crinkle',  (0.62, 0.04, 0.03), 0.15, 0.72),
 'silver':mat('PG silver cover', (0.80, 0.82, 0.84), 0.85, 0.28),
 'blue':  mat('PG blue cover',   (0.05, 0.16, 0.45), 0.3, 0.45),
 'pipe':  mat('PG exhaust',      (0.58, 0.52, 0.46), 0.85, 0.35),
 'plast': mat('PG black plastic',(0.04, 0.04, 0.045), 0.0, 0.5),
 'steel': mat('PG steel',        (0.62, 0.64, 0.66), 0.9, 0.25),
 'rubber':mat('PG rubber',       (0.03, 0.03, 0.03), 0.0, 0.85),
}

def style(key):
    k = key.replace('lab_', '')
    cover = 'silver'
    if k in ('f458', 'f812', 's2000', 'r26b', 'rx7'): cover = 'red'
    elif k in ('coyote', 'tt', 'lc70', 'ram', 'cummins', 'hilux', 'wrangler', 'rraptor', 'vy', 'merlin', 'huracan', 'aventador',
               'lfa', 'pv4', 'm8', 'pani', 'ktm450', 'yz250', 'ktm125', 'cbr250', 'cbr600', 'st765', 'cyclone', 'jz2'): cover = 'black'
    elif k in ('r1',): cover = 'blue'
    block = 'iron' if k in ('tdi', 'cummins', 'ram', 'lc70', 'passat', 'tt', 'coyote') else 'alu'
    return cover, block

class Build:
    """Collects geometry per material in final three.js coordinates (metres), then writes Blender meshes."""
    def __init__(s, name, U, zoff):
        s.name, s.U, s.zoff = name, U, zoff; s.parts = {}; s.pulley = None
    def frame(s, psi=0.0):
        # engine/bank frame (bore units) -> three.js group space (metres)
        R = Matrix.Rotation(psi, 4, 'Z'); T = Matrix.Translation((0, 0, s.zoff)); S = Matrix.Scale(s.U, 4)
        return S @ T @ R
    def add(s, m, bm, F, smooth=True):
        lst = s.parts.setdefault(m, [[], [], []]); base = len(lst[0])
        for v in bm.verts: lst[0].append(F @ v.co)
        for f in bm.faces: lst[1].append([base + v.index for v in f.verts]); lst[2].append(smooth)
        bm.free()
    # ---- primitives, built in the engine/bank frame (bore units) ----
    def box(s, m, x0, x1, y0, y1, z0, z1, bev=0.05, psi=0.0, seg=3):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts: v.co = Vector(((x0+x1)/2 + v.co.x*(x1-x0), (y0+y1)/2 + v.co.y*(y1-y0), (z0+z1)/2 + v.co.z*(z1-z0)))
        if bev > 0:
            bev = min(bev, 0.45*min(abs(x1-x0), abs(y1-y0), abs(z1-z0)))
            bmesh.ops.bevel(bm, geom=list(bm.edges)+list(bm.verts), offset=bev, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        bm.verts.index_update(); s.add(m, bm, s.frame(psi))
    def cyl(s, m, A, B, r, r2=None, seg=24, psi=0.0, caps=True):
        A, B = Vector(A), Vector(B); d = B-A; L = d.length
        if L < 1e-6: return
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r, radius2=(r if r2 is None else r2), depth=L)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        for v in bm.verts: v.co = (Matrix.Translation((A+B)/2) @ q) @ v.co
        bm.verts.index_update(); s.add(m, bm, s.frame(psi))
    def tube(s, m, pts, r, seg=12, psi=0.0, radii=None):
        # a pipe swept along a smoothed polyline (Catmull-Rom), with optional radius per control point
        P = [Vector(p) for p in pts]; n = len(P); out = []; rr = []
        for i in range(n-1):
            p0, p1, p2, p3 = P[max(0, i-1)], P[i], P[i+1], P[min(n-1, i+2)]
            for k in range(8):
                t = k/8; t2, t3 = t*t, t*t*t
                out.append(0.5*((2*p1) + (-p0+p2)*t + (2*p0-5*p1+4*p2-p3)*t2 + (-p0+3*p1-3*p2+p3)*t3))
                ra = radii[i] if radii else r; rb = radii[i+1] if radii else r; rr.append(ra+(rb-ra)*t)
        out.append(P[-1]); rr.append(radii[-1] if radii else r)
        bm = bmesh.new(); rings = []; up = Vector((0, 1, 0)); prevN = None
        for i, p in enumerate(out):
            tng = (out[min(i+1, len(out)-1)] - out[max(i-1, 0)]).normalized()
            if prevN is None:
                a = up if abs(tng.dot(up)) < 0.9 else Vector((1, 0, 0)); prevN = tng.cross(a).normalized()
            nrm = (prevN - tng*prevN.dot(tng)).normalized(); prevN = nrm; bin_ = tng.cross(nrm)
            rings.append([bm.verts.new(p + (nrm*math.cos(2*math.pi*j/seg) + bin_*math.sin(2*math.pi*j/seg))*rr[i]) for j in range(seg)])
        for i in range(len(rings)-1):
            for j in range(seg): bm.faces.new((rings[i][j], rings[i][(j+1) % seg], rings[i+1][(j+1) % seg], rings[i+1][j]))
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
        bm.verts.index_update(); s.add(m, bm, s.frame(psi))
    def finished(s, coll, xshow):
        objs = []
        for m, (V, F, SM) in s.parts.items():
            me = bpy.data.meshes.new(f'{s.name}_{m}')
            me.from_pydata([(v.x, -v.z, v.y) for v in V], [], F)   # three.js (x, y, z) -> Blender (x, -z, y); the glTF exporter maps it back
            me.validate(); me.polygons.foreach_set('use_smooth', SM); me.set_sharp_from_angle(angle=math.radians(34))
            me.materials.append(M[m]); ob = bpy.data.objects.new(f'{s.name}_{m}', me); coll.objects.link(ob); objs.append(ob)
        return objs

BIKE = {'lab_r1', 'lab_pv4', 'lab_st765', 'lab_m8', 'lab_ktm450', 'lab_yz250', 'lab_cbr250', 'lab_cbr600', 'lab_ktm125', 'lab_pani'}

def piston(key, E):
    cover, block = style(key); four = E['type'] == '4T'; lay = E['layout']; n = E['cyl']; bike = key in BIKE
    U = E['bore']/1000; s_ = E['stroke']/E['bore']; r = s_/2; l = E['rod']/E['bore']; CH = 0.32; clr = s_/(E.get('cr', 10)-1); H = r+l+CH+clr
    off = 0.6 if lay == 'flat' else 0.45 if lay == 'V' else 0.0; nb = [0, 0]; cyls = []; zMin = 0.0
    for k in range(len(E['fire'])):
        bank = (E.get('bank') or [0]*n)[k] if k < len(E.get('bank') or []) else 0; j = nb[bank]; nb[bank] += 1
        if lay == 'radial': psi = -k*2*math.pi/n
        elif lay == 'V': psi = (1 if bank else -1)*(E.get('bankAngle') or 90)/2*math.pi/180
        elif lay == 'flat': psi = (1 if bank else -1)*math.pi/2
        else: psi = 0.0
        z = 0.0 if lay == 'radial' else -j*1.3-(off if bank else 0); zMin = min(zMin, z); cyls.append(dict(bank=bank, psi=psi, z=z))
    zMax = 0.8; zMin -= 0.6; zoff = -(zMin+zMax)/2
    b = Build(key, U, zoff)
    zs = [c['z'] for c in cyls]; zA, zB = min(zs)-0.65, max(zs)+0.65
    sgnE = lambda bank: (1 if bank == 0 else -1) if lay in ('V', 'flat') else 1     # exhaust side of a bank (intake faces the V)
    two = not four
    # ---- crankcase, sump, front cover, bellhousing ----
    if lay == 'radial':
        b.cyl(block, (0, 0, -0.55), (0, 0, 0.55), r+0.85, seg=36)
        # an aero radial drives its propeller from the flywheel end (+z), which faces forward in the aircraft
        b.cyl(block, (0, 0, 0.55), (0, 0, 1.45), r+0.85, 0.6, seg=36)            # nose case to the propeller shaft
        b.cyl('black', (0, 0, -0.55), (0, 0, -1.25), r+0.65, r+0.55, seg=32)      # accessory case
        b.cyl('steel', (0, 0, 1.45), (0, 0, 1.9), 0.32, seg=20)
    elif lay == 'flat':
        b.box(block, -(r+0.62), r+0.62, -1.05, 1.05, zA, zB, 0.12)
        b.box(block, -0.95, 0.95, -1.75, -1.0, zA+0.15, zB-0.35, 0.14)
    elif bike:
        # motorcycle: crankcase and gearbox in one case behind the crank (-x is rearward), round side covers, sprocket
        cw = 1.0 if lay != 'V' else max(1.0, (r+0.6)*math.sin((E.get('bankAngle') or 90)*math.pi/360)+0.9)
        b.box(block, -2.7, cw, -r-1.0, r+0.55, zA-0.05, zB+0.05, 0.14, seg=4)
        b.box(block, -2.5, cw*0.8, -r-1.45, -r-0.95, zA+0.1, zB-0.1, 0.16, seg=4)                  # sump
        b.cyl(block, (-1.5, -0.2, zB+0.05), (-1.5, -0.2, zB+0.45), 1.35, 1.25, seg=36)               # clutch cover
        b.cyl(cover, (0, 0, zA-0.05), (0, 0, zA-0.4), 1.05, 0.95, seg=36)                             # generator cover
        b.cyl('steel', (-2.2, -0.7, zA-0.05), (-2.2, -0.7, zA-0.3), 0.5, seg=24)                       # output sprocket
    else:
        aV = (E.get('bankAngle') or 90)*math.pi/180 if lay == 'V' else 0
        cw = max(1.0, (r+0.6)*math.sin(aV/2)+0.95)
        b.box(block, -cw, cw, -r-0.85, r+0.6, zA-0.05, zB+0.05, 0.1)
        b.box(block, -cw*0.85, cw*0.85, -r-1.6, -r-0.8, zA+0.15, zB-0.4, 0.16)  # sump
        for x in (-cw*0.5, 0, cw*0.5): b.box(block, x-0.05, x+0.05, -r-1.62, -r-0.85, zA+0.3, zB-0.6, 0.02)
    if lay != 'radial' and not bike:
        b.cyl(block, (0, 0, 0.5), (0, 0, 1.3), r+1.05, r+1.2, seg=40)                # bellhousing over the flywheel
        b.cyl(block, (0, 0, -0.05+zA), (0, 0, zA-0.25), r+0.45, seg=28)            # timing cover nose round the crank
    # ---- per bank: block, head, cam cover, coils, exhaust, intake ----
    banks = {}
    for c in cyls: banks.setdefault((c['bank'], c['psi']) if lay == 'radial' else c['bank'], []).append(c)
    ports_in = []
    for bk, cs in banks.items():
        psi = cs[0]['psi']; bank = cs[0]['bank']; z0 = min(c['z'] for c in cs)-0.65; z1 = max(c['z'] for c in cs)+0.65; se = sgnE(bank); si = -se
        if lay == 'radial':
            zc = cs[0]['z']
            b.cyl(block, (0, r+0.55, zc), (0, H, zc), 0.62, psi=psi, seg=24)
            for y in [r+0.7+0.13*i for i in range(int((H-r-0.8)/0.13))]: b.cyl(block, (0, y, zc), (0, y+0.04, zc), 0.86, psi=psi, seg=18)
            b.cyl(block, (0, H, zc), (0, H+0.75, zc), 0.72, 0.6, psi=psi, seg=24)
            for y in [H+0.08+0.12*i for i in range(5)]: b.cyl(block, (0, y, zc), (0, y+0.035, zc), 0.9, psi=psi, seg=18)
            for x in (-0.3, 0.3): b.box('black', x-0.17, x+0.17, H+0.55, H+0.95, zc-0.28, zc+0.28, 0.05, psi=psi)
            for x in (-0.3, 0.3): b.cyl('steel', (x*0.8, r+0.95, zc-0.55), (x, H+0.6, zc-0.25), 0.07, psi=psi, seg=10)   # pushrod tubes (from the cam ring at the rear)
            b.tube('pipe', [(0, H+0.25, zc+0.55), (0, H-0.2, zc+1.0), (0, r+1.2, zc+1.25)], 0.2, psi=psi)                 # exhaust stub forward
            b.tube('pipe', [(0, H-0.1, zc-0.55), (0, r+1.3, zc-0.9), (0, r+0.95, zc-1.1)], 0.17, psi=psi)                 # intake pipe from the rear case
            continue
        b.box(block, -0.8, 0.8, r+0.3, H, z0, z1, 0.06, psi=psi)                                  # barrel section of the block
        if two:
            b.box(block, -0.85, 0.85, H, H+0.5, z0, z1, 0.08, psi=psi)                            # two-stroke head
            for zc in [c['z'] for c in cs]:
                b.cyl('steel', (0, H+0.5, zc), (0, H+0.72, zc), 0.12, psi=psi, seg=12)            # plug
                # expansion chamber: header, diffuser, belly, baffle, stinger
                b.tube('pipe', [(se*0.8, H-1.0, zc), (se*1.5, H-1.5, zc), (se*1.9, r-0.8, zc+0.3), (se*1.2, -r-1.5, zc+1.3), (-1.0, -r-1.3, zc+1.9), (-3.2, -r+0.2, zc+1.9), (-4.4, -r+0.9, zc+1.7)],
                       0.22, psi=psi, radii=[0.22, 0.3, 0.48, 0.58, 0.5, 0.2, 0.12])
                b.box('black', si*1.25, si*0.8, H-1.6, H-0.7, zc-0.45, zc+0.45, 0.08, psi=psi)  # reed block
                b.cyl('plast', (si*1.25, H-1.15, zc), (si*2.1, H-1.0, zc), 0.36, psi=psi, seg=20)  # carburettor
            continue
        b.box(block, -0.88, 0.88, H, H+0.62, z0-0.04, z1+0.04, 0.05, psi=psi)                      # cylinder head
        b.box(cover, -0.74, 0.74, H+0.62, H+0.95, z0+0.04, z1-0.04, 0.14, psi=psi, seg=4)          # cam cover
        for x in (-0.36, 0.36): b.box(cover, x-0.05, x+0.05, H+0.93, H+0.99, z0+0.25, z1-0.25, 0.02, psi=psi)
        b.cyl('black', (0.4*se, H+0.95, z1-0.4), (0.4*se, H+1.08, z1-0.4), 0.17, psi=psi, seg=20)  # oil filler cap
        b.box(block, -0.9, 0.9, r+0.4, H+0.78, z0-0.24, z0, 0.06, psi=psi)                         # timing chain cover on this bank
        for c in cs:
            zc = c['z']
            b.cyl('plast', (0, H+0.95, zc), (0, H+1.12, zc), 0.16, psi=psi, seg=16)               # coil on plug
            if bike: b.tube('pipe', [(se*0.86, H-0.25, zc), (se*1.35, H-0.45, zc), (se*1.6, r-0.2, zc), (se*1.1, -r-1.3, zc), (-0.8, -r-1.6, (zA+zB)/2)], 0.16, psi=psi)
            else: b.tube('pipe', [(se*0.86, H-0.25, zc), (se*1.25, H-0.35, zc), (se*1.5, r+0.55, zc+0.25), (se*1.5, r-0.15, zc+0.6), (se*1.45, r-0.4, z1+0.1)], 0.15, psi=psi)
            ports_in.append((bank, psi, zc, si))
        if not bike: b.tube('pipe', [(se*1.45, r-0.4, z1+0.1), (se*1.4, -r-0.9, z1+0.5), (se*1.2, -r-1.7, z1+1.3)], 0.24, psi=psi)   # collector and down-pipe
        if lay == 'inline' or lay == 'single':
            b.box('plast', si*1.95, si*1.25, H-0.55, H+0.35, z0+0.25, z1-0.25, 0.18, psi=psi)       # plenum on the intake side
            for c in cs: b.tube('plast', [(si*0.86, H-0.2, c['z']), (si*1.15, H-0.05, c['z']), (si*1.4, H-0.1, c['z'])], 0.14, psi=psi)
            b.cyl('silver', (si*1.6, H-0.1, z0+0.2), (si*1.6, H-0.1, z0-0.35), 0.28, psi=psi, seg=24)   # throttle body
    if lay in ('V', 'flat') and ports_in:
        # common plenum: in the V on top, or above a flat engine, with a runner from every intake port
        P = []
        for bank, psi, zc, si in ports_in:
            v = Matrix.Rotation(psi, 4, 'Z') @ Vector((si*0.86, H-0.2, zc)); P.append((v, zc))
        yTop = max(v.y for v, _ in P)+(0.55 if lay == 'V' else 0.75)
        b.box('plast' if cover != 'red' else 'red', -0.62, 0.62, yTop-0.32, yTop+0.35, zA+0.3, zB-0.3, 0.2, seg=4)
        for v, zc in P:
            sx = 1 if v.x > 0 else -1
            b.tube('plast', [(v.x, v.y, zc), (v.x*0.7, v.y+0.25, zc), (sx*0.35, yTop-0.3, zc)], 0.13)
        b.cyl('silver', (0, yTop, zA+0.3), (0, yTop, zA-0.3), 0.32, seg=24)
    if bike: b.tube('pipe', [(-0.8, -r-1.6, (zA+zB)/2), (-2.6, -r-1.5, (zA+zB)/2), (-3.6, -r-0.9, zB+0.6)], 0.3)   # collector to the silencer
    # accessories: alternator, pulley (separate, it turns)
    if lay != 'radial' and not bike:
        ax = 1.35 if lay != 'flat' else r+0.3
        b.cyl('silver', (ax, r+0.75, zA+0.1), (ax, r+0.75, zA+0.9), 0.48, seg=28)
        b.cyl('black', (ax, r+0.75, zA+0.1), (ax, r+0.75, zA-0.32), 0.24, seg=20)
    return b, (None if bike else zA-0.4 if lay != 'radial' else 1.75), r

def rotary(key, E):
    cover, block = style(key)
    Vd = E['cc']*1e-6; R = (Vd/(3*math.sqrt(3)*0.762/7))**(1/3); b_ = 0.762*R; plate = 0.045; pitch = b_+2*plate+0.01; n = E['rotors']
    zMin = -(n-1)*pitch-b_/2-plate-0.05; zMax = b_/2+plate+0.06; zoff = -(zMin+zMax)/2
    b = Build(key, 1.0, zoff)
    for i in range(n):
        z = -i*pitch
        bm_ = 1.45*R
        b.box(block, -bm_*1.05, bm_*1.05, -bm_*0.98, bm_*0.98, z-b_/2, z+b_/2, R*0.35, seg=4)            # rotor housing
        for zz in (z-b_/2-plate/2, z+b_/2+plate/2): b.box(block, -bm_*1.1, bm_*1.1, -bm_*1.05, bm_*1.05, zz-plate/2, zz+plate/2, R*0.3, seg=3)
        b.tube('pipe', [(0, -bm_*0.95, z), (0, -bm_*1.35, z+0.02), (0.05, -bm_*1.8, zMax+0.1)], R*0.18)     # exhaust from the periphery
        b.tube('plast', [(bm_*0.4, bm_*0.9, z-b_/2-plate), (bm_*0.35, bm_*1.15, z-b_/2-plate), (0.1*bm_, bm_*1.3, z-b_/2)], R*0.14)
    b.box(cover, -bm_*0.55, bm_*0.55, bm_*1.22, bm_*1.6, zMin+0.03, zMax-0.03, R*0.18, seg=4)                     # intake plenum
    b.cyl(block, (0, 0, zMax-0.06), (0, 0, zMax+0.12), R*1.4, R*1.55, seg=40)                                   # bellhousing
    b.cyl('silver', (bm_*0.9, bm_*0.8, zMin+0.02), (bm_*0.9, bm_*0.8, zMin+0.2), R*0.38, seg=24)                 # alternator
    return b, zMin-0.04, None

def build_all(GEO, OUT):
    os.makedirs(OUT, exist_ok=True)
    root = bpy.data.collections.get('Proving engines') or bpy.data.collections.new('Proving engines')
    if root.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(root)
    for c in list(root.children):
        for o in list(c.objects): bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.collections.remove(c)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)   # drop meshes left from an earlier run, so names stay clean
    seen = {}; manifest = {}; done = []
    for i, (key, E) in enumerate(GEO.items()):
        sig = json.dumps({k: E.get(k) for k in ('type', 'layout', 'cyl', 'bore', 'stroke', 'rod', 'cr', 'bankAngle', 'bank', 'cc', 'rotors')}, sort_keys=True)+style(key)[0]+style(key)[1]
        if sig in seen: manifest[key] = seen[sig]; continue
        name = key.replace('lab_', '') if key.replace('lab_', '') not in manifest.values() else key
        b, zp, r = rotary(key, E) if E['type'] == 'rotary' else piston(key, E)
        coll = bpy.data.collections.new(f'engine {name}'); root.children.link(coll)
        objs = b.finished(coll, 0)
        if zp is not None:
            # crank pulley: its own object centred on the crank axis, so the game can turn it
            U = b.U; pr = (r+0.35)*U if r is not None else 0.07; zc = (zp+b.zoff)*U
            bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=32, radius1=pr, radius2=pr, depth=0.25*U if r is not None else 0.03)
            me = bpy.data.meshes.new(f'{name}_pulley'); bm.to_mesh(me); bm.free()
            me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(34)); me.materials.append(M['steel'])
            pul = bpy.data.objects.new('pulley', me); pul.location = (0, -zc, 0); pul.rotation_euler = (math.pi/2, 0, 0); coll.objects.link(pul); objs.append(pul)
        for o in objs: o.select_set(False)
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        path = os.path.join(OUT, f'{name}.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_materials='EXPORT', export_animations=False)
        for o in objs: o.select_set(False); o.location.x += (len(done) % 8)*0.9; o.location.y += (len(done)//8)*1.2   # spread out for viewing in Blender
        seen[sig] = name; manifest[key] = name; done.append(name)
    with open(os.path.join(OUT, 'index.json'), 'w') as f: json.dump(manifest, f, indent=0)
    return {'files': done, 'keys': len(manifest)}


def show(name, shading='MATERIAL'):
    """Isolate one engine in the 3D view and frame it (for checking the models)."""
    root = bpy.data.collections['Proving engines']
    for c in root.children:
        for o in c.objects: o.hide_set(c.name != 'engine '+name)
    for w in bpy.context.window_manager.windows:
        for a in w.screen.areas:
            if a.type == 'VIEW_3D':
                sp = a.spaces.active; sp.shading.type = shading
                r = [r for r in a.regions if r.type == 'WINDOW'][0]
                with bpy.context.temp_override(window=w, area=a, region=r):
                    bpy.ops.object.select_all(action='DESELECT')
                    for o in bpy.data.collections['engine '+name].objects: o.select_set(True)
                    bpy.ops.view3d.view_selected(); bpy.ops.object.select_all(action='DESELECT')
