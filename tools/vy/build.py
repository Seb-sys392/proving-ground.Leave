"""python3 tools/vy/build.py <reference folder> <out.glb> : the complete VY wagon (body + engine bay + driveline)."""
import sys
import numpy as np
from meshkit import *
import body, bay
md = Model(); body.build(sys.argv[1], md); a = md.tris(); bay.engine(md); bay.bay(md); print('body', a, 'bay', md.tris() - a, 'parts', len(md.parts))
W = md.parts['wheel']                                        # tyre and disc exactly on the axle, so they do not wobble
for m in ('disc', 'tyre'):                                  # the tyre is many tread blocks: fit one circle to all of them and move them together
    A = np.concatenate([q[1] for q in W if q[0] == m]); r = np.hypot(A[:, 0] - 1.374, A[:, 1] + .23); o = A[r > r.max() * .97]
    k = np.linalg.lstsq(np.c_[2 * o[:, :2], np.ones(len(o))], (o[:, :2] ** 2).sum(1), rcond=None)[0]; d = np.array([1.374 - k[0], -.23 - k[1], 0]); print(m, 'moved', (d * 1000).round(2), 'mm')
    md.parts['wheel'] = W = [(a, V + d, F, N) if a == m else (a, V, F, N) for a, V, F, N in W]
md.add('wheel', 'tyre', at(lathe([(.285, -.094), (.306, -.088), (.3205, -.070), (.3215, -.03), (.3215, .03), (.3205, .062), (.312, .076), (.285, .083)], 72, 'z'), 1.374, -.23, .785), 50)      # carcass: no light through the grooves
md.save(sys.argv[2], extras=dict(credit='Body panels, cabin and wheels: Holden Adventra LX6 (VZ) by Nieve5677, CC BY 4.0, simplified and changed. Engine bay and driveline: original work.'))
