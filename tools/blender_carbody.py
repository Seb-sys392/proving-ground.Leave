"""Blender pass for the low-poly car bodies (run inside Blender 4.2+ / 5.x, e.g. through the MCP add-on or the Text editor).

Inputs:  the reference model (never shipped) and our own lofted body (<key>_cage.glb, written by
         `BODY_OUT=<dir> python3 tools/car_skin.py <refs> <out> <key>`).
Output:  <key>_body.glb in SK: our body, its points laid on the reference's OUTER surface, smoothed, decimated
         (symmetric) to a low-poly mesh, each face coloured paint / trim / chrome by the reference surface above it.
         Colour edges are cut and straightened before the decimation so they stay clean.
Then copy <key>_body.glb to tools/blender_bodies/ and run tools/car_skin.py: it adds the window, lamp and fascia
outlines traced from the reference and writes public/models/cars/<key>.glb.

The geometry is our own mesh, moved onto the measured surface (the same idea as the section measurements in
car_skin.py); no reference triangle is copied.
"""
import os
import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SK = r"C:\Users\Sebastian\Proving models\skins"
REFS = r"C:\Users\Sebastian\Downloads\Models for reference"
NAMES = ['paint', 'trim', 'chrome', 'glass', 'head', 'tail', 'ind']; BODY = {0, 1, 2}


def ref_to_game(path, M, body_dy, G, dropf, extra_kill=None):
    """Import a reference, bake skinning, drop unwanted parts and the wheels, and move it into game coordinates.
    M: reference-to-game matrix from car_skin.measure() (glTF axes); Blender axes are glTF (x, -z, y)."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
    bpy.ops.import_scene.gltf(filepath=path)
    P = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    M3 = Matrix([r[:3] for r in M]); tg = Vector([r[3] for r in M]); tg.y += body_dy
    X = (P @ M3 @ P.transposed()).to_4x4(); X.translation = P @ tg
    yw = G['rt'] - G['h']; zin = G['track'] / 2 - 0.62 * (G['track'] * 0.17); keep = []
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    MW = {o.name: o.matrix_world.copy() for o in bpy.data.objects}   # before any parent is removed
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:   # bake skin deformation (bones) into plain meshes
        if any(m.type == 'ARMATURE' for m in o.modifiers):
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    for o in list(bpy.data.objects):
        if o.type != 'MESH': bpy.data.objects.remove(o); continue
        ms = [m for m in o.data.materials if m is not None]; mn = ms[0].name if ms else ''
        if dropf(mn): bpy.data.objects.remove(o); continue
        if o.data.users > 1: o.data = o.data.copy()
        o.data.transform(MW[o.name]); o.parent = None; o.matrix_world = Matrix.Identity(4)
        bm = bmesh.new(); bm.from_mesh(o.data); kill = []
        for f in bm.faces:
            c = f.calc_center_median()
            if extra_kill and extra_kill(Vector((c.x, c.z, -c.y))): kill.append(f); continue
            cg = X @ c; gx, gy, gz = cg.x, cg.z, -cg.y
            for xa in (G['xF'], G['xR']):
                if ((gx - xa) ** 2 + (gy - yw) ** 2) ** 0.5 < G['rt'] * 1.04 and abs(gz) > zin: kill.append(f); break
        bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free()
        o.data.transform(X); keep.append(o)
    keep = [o for o in keep if len(o.data.polygons)]
    mats = []; bm_all = bmesh.new()
    for o in keep:
        off = len(mats); mats += list(o.data.materials)
        for p in o.data.polygons: p.material_index += off
        bm_all.from_mesh(o.data)
    me = bpy.data.meshes.new('REF'); bm_all.to_mesh(me); bm_all.free()
    for m in mats: me.materials.append(m)
    for o in keep: bpy.data.objects.remove(o)
    r = bpy.data.objects.new('REF', me); bpy.context.scene.collection.objects.link(r); return r


def cls_of(name, table):
    return table.get(name, table.get(name.rsplit('.', 1)[0], 'trim'))


def ref_bvh(ref, table):
    bm = bmesh.new(); bm.from_mesh(ref.data); bm.faces.ensure_lookup_table()
    mats = [NAMES.index(cls_of(m.name, table)) for m in ref.data.materials]
    return BVHTree.FromBMesh(bm), [mats[f.material_index] for f in bm.faces], bm


def straighten(bm, bvh_ref, iters=12, f=0.5):
    """Colour edges (open borders after the split) are pulled straight along themselves, then put back on the reference."""
    nbr = {}
    for e in bm.edges:
        if len(e.link_faces) == 1:
            a, b = e.verts; nbr.setdefault(a, []).append(b); nbr.setdefault(b, []).append(a)
    vs = [v for v, n in nbr.items() if len(n) == 2]
    for _ in range(iters):
        new = {v: v.co * (1 - f) + (nbr[v][0].co + nbr[v][1].co) * (0.5 * f) for v in vs}
        for v, c in new.items(): v.co = c
    for v in vs:
        loc, nor, idx, d = bvh_ref.find_nearest(v.co, 0.05)
        if loc is not None: v.co = loc
    return len(vs)


def make_body(key, target_tris, table, wrap='PROJECT', limit=0.08, levels=3, smooth_rounds=10, sym=True, reach=0.03,
              presmooth=3, prefer_paint=False):
    ref = bpy.data.objects['REF']
    for o in [o for o in bpy.data.objects if o.name != 'REF']: bpy.data.objects.remove(o)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SK, key + '_cage.glb'))
    cage = [o for o in bpy.data.objects if o not in before and o.type == 'MESH'][0]
    for o in [o for o in bpy.data.objects if o not in before and o is not cage]: bpy.data.objects.remove(o)
    cage.data.transform(cage.matrix_world); cage.parent = None; cage.matrix_world.identity(); cage.name = key + '_body'
    bm = bmesh.new(); bm.from_mesh(cage.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005); bm.to_mesh(cage.data); bm.free()
    for p in cage.data.polygons: p.use_smooth = True
    sd = cage.modifiers.new('sub', 'SUBSURF'); sd.subdivision_type = 'SIMPLE'; sd.levels = levels
    if wrap != 'OUTER':
        sw = cage.modifiers.new('wrap', 'SHRINKWRAP'); sw.target = ref; sw.wrap_method = wrap
        if wrap == 'PROJECT':
            sw.use_negative_direction = True; sw.use_positive_direction = True; sw.project_limit = limit; sw.cull_face = 'OFF'
    sm = cage.modifiers.new('smooth', 'SMOOTH'); sm.factor = 0.5; sm.iterations = presmooth if wrap != 'OUTER' else 0
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(cage.evaluated_get(dg))
    cage.modifiers.clear(); old = cage.data; cage.data = me; bpy.data.meshes.remove(old)
    if wrap == 'OUTER':   # each point goes to the OUTERMOST reference surface along its normal (never onto inner panels)
        bv0, _, b0 = ref_bvh(ref, table); me = cage.data
        for v in me.vertices:
            n = v.normal; loc, nor, idx, d = bv0.ray_cast(v.co + n * limit, -n, 2 * limit)
            if loc is not None: v.co = loc
        b0.free(); me.update()
        sm = cage.modifiers.new('smooth', 'SMOOTH'); sm.factor = 0.5; sm.iterations = presmooth
        dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(cage.evaluated_get(dg))
        cage.modifiers.clear(); old = cage.data; cage.data = me2; bpy.data.meshes.remove(old)
    cage.data.materials.clear()
    for nm in NAMES: cage.data.materials.append(bpy.data.materials.get(nm) or bpy.data.materials.new(nm))
    bvh, fcls, rbm = ref_bvh(ref, table)
    bm = bmesh.new(); bm.from_mesh(cage.data)
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.faces.ensure_lookup_table(); bm.faces.index_update()
    lab = []
    for fc in bm.faces:   # colour: the reference surface just outside the face
        c = fc.calc_center_median(); n = fc.normal
        loc, nor, idx, d = bvh.ray_cast(c + n * reach, -n, reach + 0.12)
        if idx is None: loc, nor, idx, d = bvh.find_nearest(c, 0.3)
        l0 = fcls[idx] if idx is not None else 1
        if prefer_paint and l0 == 1 and loc is not None:   # a thin dark layer over paint: look 1.5 cm deeper
            o2 = loc - n * 0.0005
            for _ in range(3):
                h2 = bvh.ray_cast(o2, -n, 0.015)
                if h2[2] is None: break
                if fcls[h2[2]] == 0: l0 = 0; break
                o2 = h2[0] - n * 0.0005
        lab.append(l0)
    nb = [[(e.link_faces[1] if e.link_faces[0] is fc else e.link_faces[0]).index for e in fc.edges if len(e.link_faces) == 2] for fc in bm.faces]
    for _ in range(40):   # glass and lamps take the body colour around them (car_skin.py draws their outlines on top)
        ch = 0
        for i in range(len(lab)):
            if lab[i] in BODY: continue
            b = [lab[q] for q in nb[i] if lab[q] in BODY]
            if b: lab[i] = max(set(b), key=b.count); ch += 1
        if not ch: break
    lab = [l if l in BODY else 1 for l in lab]
    for _ in range(smooth_rounds):   # lone faces and thin slivers follow their neighbours
        new = lab[:]
        for i in range(len(lab)):
            b = [lab[q] for q in nb[i]]
            if len(b) >= 2 and b.count(lab[i]) <= (len(b) - 2): new[i] = max(set(b), key=b.count)
        lab = new
    for fc, l in zip(bm.faces, lab): fc.material_index = l
    cut = [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].material_index != e.link_faces[1].material_index]
    bmesh.ops.split_edges(bm, edges=cut)
    straighten(bm, bvh); rbm.free()
    bm.to_mesh(cage.data); bm.free()
    n_hi = len(cage.data.polygons)
    dc = cage.modifiers.new('dec', 'DECIMATE'); dc.use_symmetry = sym; dc.symmetry_axis = 'Y'; dc.ratio = min(1.0, target_tris / n_hi)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(cage.evaluated_get(dg))
    cage.modifiers.clear(); old = cage.data; cage.data = me; bpy.data.meshes.remove(old)
    bm = bmesh.new(); bm.from_mesh(cage.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004); bm.to_mesh(cage.data); bm.free()
    for p in cage.data.polygons: p.use_smooth = False
    path = os.path.join(SK, key + '_body.glb')
    with bpy.context.temp_override(selected_objects=[cage], active_object=cage):
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_texcoords=False, export_materials='EXPORT', export_yup=True)
    return path


# ---- the two cars (matrices from car_skin.measure(): info['ref_matrix']) ----
def build_vy():
    M = [[0.0, -0.010032811459313515, 0.0, -0.16731005421573864], [0.0, 0.0, 0.010032811459313515, -0.5553540513870368], [0.009416927811600135, 0.0, 0.0, 0.0]]
    G = dict(xF=1.3738, xR=-1.5662, h=0.56, rt=0.33, track=1.575, tyre_w=0.23)
    drop = {'tire', 'brakedisk', 'interior', 'material', 'Material__1', 'Material__2', 'Material__3', 'Material__4', 'mirror'}
    ref_to_game(os.path.join(REFS, 'holden_adventra_lx6_vz_2005.glb'), M, -0.05, G, lambda m: m in drop)
    table = {'carpaint': 'paint', 'black': 'trim', 'chrome': 'chrome', 'windowglass': 'glass', 'clearglass': 'head', 'redglass': 'tail', 'orangeglass': 'ind'}
    return make_body('vy', 6500, table, wrap='NEAREST_SURFACEPOINT')


def build_gt3():
    M = [[0.0, 0.0, 98.32134143722969, 0.2471721837953289], [0.0, 98.32134143722969, 0.0, -0.4254938508725168], [95.30523105863578, 0.0, 0.0, 0.0]]
    G = dict(xF=1.5224, xR=-0.9376, h=0.44, rt=0.36, track=1.595, tyre_w=0.27)
    drop = lambda m: any(s in m.lower() for s in ('wheel', 'calliper', 'caliper', 'interior', 'seatbelt', 'textured', 'badge'))
    ref = ref_to_game(os.path.join(REFS, '2023_porsche_911_gt3_r_rennsport.glb'), M, 0.0, G, drop,
                      lambda g: g.y > 0.0096 and g.z < -0.0183)   # the wing: car_skin.py builds its own

    def cls(n):
        n = n.lower()
        if 'carbon' in n: return 'trim'
        if 'red_glass' in n: return 'tail'
        if 'light' in n: return 'head'
        if 'window' in n: return 'glass'
        if 'paint' in n or 'coloured' in n: return 'paint'
        return 'trim'
    table = {m.name: cls(m.name) for m in ref.data.materials if m}
    return make_body('gt3', 6000, table, wrap='OUTER', limit=0.1, prefer_paint=True, reach=0.03, presmooth=12, levels=2)


if __name__ == '__main__':
    print(build_vy()); print(build_gt3())
