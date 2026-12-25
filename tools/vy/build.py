"""python3 tools/vy/build.py <reference folder> <out.glb> : the complete VY wagon (body + engine bay + driveline)."""
import sys
import numpy as np
from meshkit import Model
import body, bay
md = Model(); body.build(sys.argv[1], md); a = md.tris(); bay.engine(md); bay.bay(md); print('body', a, 'bay', md.tris() - a, 'parts', len(md.parts))
for i, (mt, V, F, N) in enumerate(md.parts['wheel']):       # tyre and disc exactly on the axle, so they do not wobble
    if mt in ('disc', 'tyre'):
        r = np.hypot(V[:, 0] - 1.374, V[:, 1] + .23); o = V[r > r.max() * .97]; k = np.linalg.lstsq(np.c_[2 * o[:, :2], np.ones(len(o))], (o[:, :2] ** 2).sum(1), rcond=None)[0]; md.parts['wheel'][i] = (mt, V + [1.374 - k[0], -.23 - k[1], 0], F, N)
md.save(sys.argv[2], extras=dict(credit='Body panels, cabin and wheels: Holden Adventra LX6 (VZ) by Nieve5677, CC BY 4.0, simplified and changed. Engine bay and driveline: original work.'))
