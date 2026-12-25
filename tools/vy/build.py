"""python3 tools/vy/build.py <reference folder> <out.glb> : the complete VY wagon (body + engine bay + driveline)."""
import sys
from meshkit import Model
import body, bay
md = Model(); body.build(sys.argv[1], md); a = md.tris(); bay.engine(md); bay.bay(md); print('body', a, 'bay', md.tris() - a, 'parts', len(md.parts))
md.save(sys.argv[2], extras=dict(credit='Body panels, cabin and wheels: Holden Adventra LX6 (VZ) by Nieve5677, CC BY 4.0, simplified and changed. Engine bay and driveline: original work.'))
