"""Runs tools/blender_aircraft.py without Blender: small stand-ins for mathutils.Vector and the few bpy calls it makes, and the GLB
writer from tools/car_skin.py. Gives the same skins (same node names, materials and control surfaces) as the Blender run.
Usage: python3 tools/aircraft_skin.py tools/aircraft_geo.json public/models/aircraft [keys ...]"""
import sys, os, types, math, json
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)


class Vector:
    __slots__ = ('v',)
    def __init__(self, p=(0.0, 0.0, 0.0)): self.v = [float(a) for a in p]
    x = property(lambda s: s.v[0]); y = property(lambda s: s.v[1]); z = property(lambda s: s.v[2])
    def __iter__(self): return iter(self.v)
    def __getitem__(self, i): return self.v[i]
    def __len__(self): return 3
    def __add__(self, o): return Vector([a + b for a, b in zip(self.v, o)])
    __radd__ = __add__
    def __sub__(self, o): return Vector([a - b for a, b in zip(self.v, o)])
    def __rsub__(self, o): return Vector([b - a for a, b in zip(self.v, o)])
    def __mul__(self, k): return Vector([a * k for a in self.v])
    __rmul__ = __mul__
    def __truediv__(self, k): return Vector([a / k for a in self.v])
    def __neg__(self): return Vector([-a for a in self.v])
    def dot(self, o): return sum(a * b for a, b in zip(self.v, o))
    def cross(self, o): a, b = self.v, list(o); return Vector((a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]))
    @property
    def length(self): return math.sqrt(self.dot(self))
    def normalized(self): l = self.length or 1.0; return self / l
    def lerp(self, o, t): return Vector([a + (b - a) * t for a, b in zip(self.v, o)])


class Any:   # accepts any attribute access or call (the bpy collection bookkeeping in the script)
    def __init__(self, *a, **k): pass
    def __getattr__(self, n): return Any()
    def __call__(self, *a, **k): return Any()
    def __getitem__(self, k): return Any()
    def __iter__(self): return iter(())
    def __contains__(self, k): return True


mu = types.ModuleType('mathutils'); mu.Vector = Vector
sys.modules['mathutils'] = mu; sys.modules['bpy'] = Any(); sys.modules['bmesh'] = Any()
import blender_aircraft as BA      # noqa: E402
from car_skin import write_glb     # noqa: E402

OBJS = []


def mat(name, rgb, metal=0.2, rough=0.45, alpha=1.0):
    return dict(name=name, col=[*BA.srgb(rgb)], metal=metal, rough=rough, alpha=alpha)


def write(self, name, coll, MT, origin=(0, 0, 0)):
    if not self.F: return None
    # triangulate the faces (quads, fans) and keep each face's material
    tris, mats = [], []
    for f, m in zip(self.F, self.M):
        for k in range(1, len(f) - 1): tris.append((f[0], f[k], f[k + 1])); mats.append(m)
    o = dict(name=name, V=np.array([list(p) for p in self.V], float), F=np.array(tris, int), M=mats, MT=MT)
    OBJS.append(o); return o


BA.mat = mat
BA.Mesh.write = write


def export(key, G, out_dir):
    OBJS.clear(); BA.build(key, G)
    parts, mdefs = [], {}
    for o in OBJS:
        for mk in sorted(set(o['M'])):
            sel = np.array([m == mk for m in o['M']]); md = o['MT'][mk]; tag = md['name']
            mdefs[tag] = ([md['col'][0], md['col'][1], md['col'][2]], md['metal'], md['rough'], None, md['alpha'])
            parts.append((o['name'], tag, o['V'], o['F'][sel]))
    # car_skin's writer looks materials up by key in its MATS table: give it this aircraft's set
    import car_skin
    car_skin.MATS.update(mdefs)
    write_glb_nodes(os.path.join(out_dir, key + '.glb'), parts)


def write_glb_nodes(path, parts):
    """One node per object (several primitives, one per material), so the game finds ctl_* nodes by name."""
    import struct
    from collections import OrderedDict
    groups = OrderedDict()
    for name, mk, V, F in parts:
        if len(F): groups.setdefault(name, []).append((mk, V, F))
    nodes, meshes, accs, views, blob, mats, mi = [], [], [], [], bytearray(), [], {}
    import car_skin

    def add(arr, target, comp, typ, mm=False):
        nonlocal blob
        b = arr.tobytes(); off = len(blob); blob += b; blob += b'\0' * ((4 - len(blob) % 4) % 4)
        views.append(dict(buffer=0, byteOffset=off, byteLength=len(b), target=target))
        a = dict(bufferView=len(views) - 1, componentType=comp, count=len(arr), type=typ)
        if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    for name, prims in groups.items():
        P = []
        for mk, V, F in prims:
            if mk not in mi:
                c, me, ro, em, al = car_skin.MATS[mk]
                m = dict(name=mk, pbrMetallicRoughness=dict(baseColorFactor=list(c) + [al], metallicFactor=me, roughnessFactor=ro), doubleSided=True)
                if al < 1: m['alphaMode'] = 'BLEND'
                mi[mk] = len(mats); mats.append(m)
            # flat-ish shading where faces meet at more than 42°: split each vertex per face, average with close neighbours
            Fv = V[F]; fn = np.cross(Fv[:, 1] - Fv[:, 0], Fv[:, 2] - Fv[:, 0]); fl = np.linalg.norm(fn, axis=1); fu = fn / np.maximum(fl, 1e-12)[:, None]
            vf = {}
            for t, tri in enumerate(F):
                for v in tri: vf.setdefault(int(v), []).append(t)
            Vo, No = [], []
            for t, tri in enumerate(F):
                for v in tri:
                    adj = vf[int(v)]; n = np.zeros(3)
                    for a in adj:
                        if fu[a] @ fu[t] > 0.743 or fu[a] @ fu[t] < -0.743: n += fn[a] * (1 if fu[a] @ fu[t] > 0 else -1)
                    Vo.append(V[v]); No.append(n / max(np.linalg.norm(n), 1e-12))
            Vo = np.array(Vo, np.float32); No = np.array(No, np.float32); idx = np.arange(len(Vo), dtype=np.uint32)
            pa = add(Vo, 34962, 5126, 'VEC3', True); na = add(No, 34962, 5126, 'VEC3'); ia = add(idx, 34963, 5125, 'SCALAR')
            P.append(dict(attributes=dict(POSITION=pa, NORMAL=na), indices=ia, material=mi[mk]))
        meshes.append(dict(name=name, primitives=P)); nodes.append(dict(name=name, mesh=len(meshes) - 1))
    J = dict(asset=dict(version='2.0', generator='Proving Ground aircraft_skin.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))],
             nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views, materials=mats, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(bytes(blob))


if __name__ == '__main__':
    GEO = json.load(open(sys.argv[1])); out = sys.argv[2]; keys = sys.argv[3:] or list(GEO.keys())
    os.makedirs(out, exist_ok=True)
    for k in keys:
        export(k, GEO[k], out); print(k, os.path.getsize(os.path.join(out, k + '.glb')))
