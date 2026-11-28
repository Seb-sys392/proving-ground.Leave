// ===== Structural frame: the load-carrying skeleton of each vehicle, built from its real dimensions and suspension hardpoints =====
// The body panels are not drawn. Their mass is already in the vehicle model (sprung mass, CG height, inertia).
// Coordinates: body frame. x forward from the CG, y up from the CG (ground at y = -car.h), z to the right.
// corners: [{x, y, sg, a, g}] with g the linkage table; body-fixed hardpoints come from geoPt(g, name, 0, 0).
const FRAME_STYLE={   // ohf: share of the overhang in front; ws0/ws1: windscreen base/top; r1: roof end; bl: rear glass base (fractions from the nose)
 sedan:{ohf:0.47,ws0:0.3,ws1:0.42,r1:0.66,bl:0.8,eng:'front'},  wagon:{ohf:0.5,ws0:0.3,ws1:0.42,r1:0.95,bl:0.985,eng:'front'},
 hatch:{ohf:0.55,ws0:0.28,ws1:0.42,r1:0.88,bl:0.96,eng:'trans'}, coupe:{ohf:0.46,ws0:0.32,ws1:0.47,r1:0.64,bl:0.84,eng:'front'},
 '911':{ohf:0.45,ws0:0.3,ws1:0.455,r1:0.58,bl:0.92,eng:'rear'},    super:{ohf:0.5,ws0:0.25,ws1:0.42,r1:0.56,bl:0.7,eng:'mid'},
 proto:{ohf:0.5,ws0:0.28,ws1:0.42,r1:0.55,bl:0.62,eng:'mid'},     roadster:{ohf:0.44,ws0:0.38,ws1:0.5,r1:0.5,bl:0.6,eng:'front',open:1},
 ute:{ohf:0.38,ws0:0.3,ws1:0.4,r1:0.52,bl:0.55,eng:'front',ladder:1,bed:1}, suv:{ohf:0.4,ws0:0.3,ws1:0.4,r1:0.9,bl:0.97,eng:'front',ladder:1},
 tt:{ohf:0.5,ws0:0.34,ws1:0.43,r1:0.56,bl:0.6,eng:'front',tube:1,bed:1}, utv:{ohf:0.42,ws0:0.25,ws1:0.38,r1:0.7,bl:0.72,eng:'mid',tube:1,open:1},
 truck:{ohf:0.5,ws0:0.34,ws1:0.43,r1:0.56,bl:0.6,eng:'front',tube:1,bed:1}};
function makeFrame(car,corners){
 const V3=(x,y,z)=>new THREE.Vector3(x,y,z), G=new THREE.Group();
 const st=FRAME_STYLE[car.style]||FRAME_STYLE.sedan, tube=!!st.tube, ladder=!!st.ladder, heavy=tube||ladder;
 const steel=new THREE.MeshStandardMaterial({color:0xb9c0c7,metalness:0.75,roughness:0.38}), black=new THREE.MeshStandardMaterial({color:0x26292d,metalness:0.55,roughness:0.5});
 const cage=new THREE.MeshStandardMaterial({color:tube?0x2c3136:0x8f979f,metalness:0.7,roughness:0.4}), alu=new THREE.MeshStandardMaterial({color:0x9ea6ad,metalness:0.85,roughness:0.3});
 const Y0=new THREE.Vector3(0,1,0);
 const T=(A,B,r,m)=>{const d=B.clone().sub(A), L=d.length(); if(L<1e-4)return; const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,L,10),m||steel); o.position.copy(A).addScaledVector(d,0.5); o.quaternion.setFromUnitVectors(Y0,d.divideScalar(L)); o.castShadow=true; G.add(o);};
 const Bx=(A,B,w,h,m)=>{const d=B.clone().sub(A), L=d.length(); if(L<1e-4)return; const o=new THREE.Mesh(new THREE.BoxGeometry(w,L,h),m||steel); o.position.copy(A).addScaledVector(d,0.5); o.quaternion.setFromUnitVectors(Y0,d.divideScalar(L)); o.castShadow=true; G.add(o);};
 const sym=(f)=>{f(1);f(-1);};
 const F=corners.filter(c=>c.a===0), R=corners.filter(c=>c.a===1), xF=F[0].x, xR=R[0].x, wb=xF-xR;
 const L=car.len||wb+1.5, xFront=xF+(L-wb)*st.ohf, xRear=xFront-L, at=f=>xFront-f*L, H=car.h, gc=car.gc||0.14, ht=car.ht||1.4;
 const Z=z=>z-H;                                                    // height above the ground → body y
 const tw=Math.max(car.tf,car.tr), Bh=tw/2+(heavy?0.2:0.1);          // half width of the body structure
 const ySill=Z(gc+(heavy?0.12:0.1)), yRoof=Z(ht-0.04), yBelt=Z(gc+(ht-gc)*0.56), yCowl=Z(gc+(ht-gc)*0.6);
 const roofW=Bh*(st.open?0.92:0.8), rt=car.rt, yWC=Z(rt);
 // body-fixed suspension hardpoints (inner pivots, shock tops, rocker pivots, steering rack ends)
 const HP=c=>{const g=c.g, o={}; if(!g||g.solid)return o; for(const n of ['LI','UI','SU','Pv','T']){const p=geoPt(g,n,0,0); if(!p)continue; if(n==='Pv'&&(g.type==='tb'||Math.abs(p.y)>1.2))continue; o[n]=V3(c.x,Z(p.z),c.sg*p.y);}
  // torsion beam: its trailing arms pivot on body brackets ahead of the axle ('Pv' there is a side-view length, not a lateral point)
  if(g.type==='tb')o.TB=V3(c.x+0.45,Z(rt),c.sg*(Math.max(car.tf,car.tr)/2-0.3)); return o;};
 const hp=corners.map(c=>({c,p:HP(c)}));
 const mount=(xa,sideZ)=>{ // inner mounting line for an axle: the most inboard pivot, or a default
  let zin=Bh*0.55, y=yWC; for(const q of hp)if(Math.abs(q.c.x-xa)<0.01&&q.p.LI){zin=Math.min(zin,Math.abs(q.p.LI.z)); y=q.p.LI.y;} return {z:zin,y};};
 const mF=mount(xF), mR=mount(xR);
 const rs=heavy?0.045:0.035;                                          // main section size
 // ---------- floor: sills, tunnel, cross-members ----------
 const xBulk=xF-Math.max(0.45,rt*1.1), xHeel=xR+Math.max(0.5,rt*1.1);  // front bulkhead and rear heel panel
 if(!tube){sym(s=>Bx(V3(xBulk+0.05,ySill,s*Bh*0.96),V3(xHeel-0.05,ySill,s*Bh*0.96),0.1,0.16));
  Bx(V3(xBulk,ySill+0.04,0),V3(xHeel,ySill+0.04,0),0.18,0.16,black);   // transmission tunnel
  for(const x of [xBulk,(xBulk+xHeel)/2,xHeel])T(V3(x,ySill,-Bh*0.96),V3(x,ySill,Bh*0.96),rs*0.85);}
 // ---------- front and rear rails into the bumper beams ----------
 const railY=heavy?Z(rt+0.08):(mF.y+0.06), railZ=Math.max(0.3,Math.min(mF.z,mR.z)-0.04);
 if(ladder||tube){ // full-length ladder frame
  sym(s=>{Bx(V3(xFront-0.15,railY,s*railZ),V3(xRear+0.12,railY,s*railZ),0.07,0.2); Bx(V3(xBulk,railY,s*railZ),V3(xBulk,ySill,s*Bh*0.96),0.06,0.12);});
  for(let k=0;k<=6;k++){const x=xFront-0.25-k*(L-0.5)/6; T(V3(x,railY,-railZ),V3(x,railY,railZ),0.035);}}
 else{
  sym(s=>{Bx(V3(xBulk,ySill+0.06,s*railZ),V3(xFront-0.12,railY,s*railZ),0.07,0.12); Bx(V3(xHeel,ySill+0.06,s*railZ),V3(xRear+0.12,railY,s*railZ),0.07,0.12);});}
 for(const [x,dx] of [[xFront-0.08,-1],[xRear+0.08,1]]){const y=heavy?railY:Z(0.45); Bx(V3(x,y,-Bh*0.9),V3(x,y,Bh*0.9),0.08,0.12,black);
  sym(s=>T(V3(x,y,s*railZ),V3(x+dx*0.08,railY,s*railZ),0.03,black));}
 // ---------- subframes and shock towers from the real hardpoints ----------
 for(const ax of [F,R]){const P=ax.map(c=>hp.find(q=>q.c===c).p), xa=ax[0].x;
  if(P[0].LI&&P[1].LI){const spn=heavy?0.26:0.17; for(const dx of [-spn,spn])T(V3(xa+dx,P[0].LI.y,P[0].LI.z),V3(xa+dx,P[1].LI.y,P[1].LI.z),0.028,black);
   sym(s=>{const p=s>0?(P[0].LI.z>0?P[0]:P[1]):(P[0].LI.z>0?P[1]:P[0]); T(V3(xa-spn,p.LI.y,p.LI.z),V3(xa+spn,p.LI.y,p.LI.z),0.026,black);
    if(!tube)T(V3(xa,p.LI.y,p.LI.z),V3(xa,railY,Math.sign(p.LI.z)*railZ),0.022,black);});}
  for(const p of P){if(p.UI)T(V3(xa-0.15,p.UI.y,p.UI.z),V3(xa+0.15,p.UI.y,p.UI.z),0.022,black);
   if(p.SU){const top=p.SU, base=V3(xa,railY,Math.sign(top.z)*railZ); if(!tube){const tw2=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.11,Math.max(0.05,top.y-base.y),14,1,true),steel); tw2.position.set(xa,(top.y+base.y)/2,(top.z+base.z)/2); G.add(tw2);} else T(base,top,0.03,cage);
    if(p.UI)T(top,V3(xa,p.UI.y,p.UI.z),0.02,cage);}
   if(p.Pv)T(p.Pv,V3(xa,railY,Math.sign(p.Pv.z)*railZ),0.022,black);
   if(p.TB){T(p.TB,V3(p.TB.x,railY,Math.sign(p.TB.z)*railZ),0.03,black); T(p.TB,V3(p.TB.x+0.12,railY,Math.sign(p.TB.z)*railZ),0.022,black);}}
  const tops=P.filter(p=>p.SU); if(tops.length===2&&!tube)T(tops[0].SU,tops[1].SU,0.016,alu);}   // strut brace
 // solid axles: link mounts on the frame rails
 for(const ax of [F,R]){const g=ax[0].g; if(!g||!g.solid)continue; const xa=ax[0].x, dir=ax[0].a===0?-1:1;
  sym(s=>{T(V3(xa+dir*0.8,railY,s*railZ),V3(xa+dir*0.8,Z(rt-0.06),s*(railZ-0.05)),0.03,black); T(V3(xa,railY,s*railZ),V3(xa,railY+0.25,s*railZ),0.035,black);});}
 // ---------- passenger cell: pillars, roof rails, headers (or a tube cage) ----------
 const xA0=at(st.ws0), xA1=at(st.ws1), xC=at(st.r1), xBl=at(st.bl), xB=(xA1+xC)/2;
 const pr=tube?0.026:0.03, pm=cage;
 T(V3(xA0,yCowl,-Bh*0.92),V3(xA0,yCowl,Bh*0.92),pr,pm);                       // cowl / scuttle
 sym(s=>{T(V3(xA0,yCowl,s*Bh*0.92),V3(xBulk,ySill,s*Bh*0.96),pr,pm);           // hinge pillar
  T(V3(xBulk,ySill,s*Bh*0.96),V3(xBulk,yCowl,s*Bh*0.92),pr,pm);});
 if(!st.open||tube){
  sym(s=>{T(V3(xA0,yCowl,s*Bh*0.92),V3(xA1,yRoof,s*roofW),pr,pm);              // A-pillar
   T(V3(xA1,yRoof,s*roofW),V3(xC,yRoof,s*roofW),pr,pm);                       // roof rail
   T(V3(xB,ySill,s*Bh*0.96),V3(xB,yRoof,s*roofW),pr*1.1,pm);                 // B-pillar
   if(st.bed||st.r1>0.85)T(V3(xC,yRoof,s*roofW),V3(xC-0.05,ySill,s*Bh*0.96),pr,pm);   // cab back / D-pillar
   else T(V3(xC,yRoof,s*roofW),V3(xBl,yBelt,s*Bh*0.9),pr,pm);                   // C-pillar to the rear deck
   T(V3(xA0,yBelt,s*Bh*0.95),V3(Math.min(xC,xBl),yBelt,s*Bh*0.95),pr*0.8,pm);}); // door beam line
  for(const x of [xA1,xB,xC])T(V3(x,yRoof,-roofW),V3(x,yRoof,roofW),pr,pm);
  if(!st.bed&&st.r1<=0.85){T(V3(xBl,yBelt,-Bh*0.9),V3(xBl,yBelt,Bh*0.9),pr,pm); sym(s=>T(V3(xBl,yBelt,s*Bh*0.9),V3(xHeel,ySill,s*Bh*0.96),pr,pm));}}
 else{ // open roadster: windscreen frame and roll hoops
  sym(s=>T(V3(xA0,yCowl,s*Bh*0.92),V3(xA1,Z(ht-0.18),s*Bh*0.8),pr,pm)); T(V3(xA1,Z(ht-0.18),-Bh*0.8),V3(xA1,Z(ht-0.18),Bh*0.8),pr,pm);
  for(const s of [-0.45,0.45]){const xh=xC-0.35; T(V3(xh,yBelt,(s-0.15)*Bh),V3(xh,Z(ht+0.02),(s-0.1)*Bh),0.025,pm); T(V3(xh,Z(ht+0.02),(s-0.1)*Bh),V3(xh,Z(ht+0.02),(s+0.1)*Bh),0.025,pm); T(V3(xh,Z(ht+0.02),(s+0.1)*Bh),V3(xh,yBelt,(s+0.15)*Bh),0.025,pm);}}
 if(tube){ // space-frame: diagonals in the cell, front clip and rear section
  sym(s=>{T(V3(xA1,yRoof,s*roofW),V3(xB,ySill,s*Bh*0.96),0.022,pm); T(V3(xFront-0.2,railY,s*railZ),V3(xA0,yCowl,s*Bh*0.92),0.026,pm);
   T(V3(xFront-0.2,railY,s*railZ),V3(xF,Z(rt+0.75),s*railZ*1.2),0.026,pm); T(V3(xF,Z(rt+0.75),s*railZ*1.2),V3(xA0,yCowl,s*Bh*0.92),0.026,pm);
   if(st.bed){T(V3(xC,yRoof,s*roofW),V3(xRear+0.1,Z(rt+0.75),s*railZ*1.15),0.028,pm); T(V3(xRear+0.1,Z(rt+0.75),s*railZ*1.15),V3(xRear+0.1,railY,s*railZ),0.028,pm);
    T(V3(xC-0.05,Z(rt+0.55),s*railZ*1.1),V3(xRear+0.1,Z(rt+0.75),s*railZ*1.15),0.024,pm); T(V3(xR,railY,s*railZ),V3(xR,Z(rt+0.66),s*railZ*1.12),0.03,pm);}});
  T(V3(xF,Z(rt+0.75),-railZ*1.2),V3(xF,Z(rt+0.75),railZ*1.2),0.026,pm);
  if(st.bed)T(V3(xRear+0.1,Z(rt+0.75),-railZ*1.15),V3(xRear+0.1,Z(rt+0.75),railZ*1.15),0.028,pm);}
 else if(st.bed){ // ute tub: bed floor frame on the ladder
  sym(s=>T(V3(xC-0.08,Z(rt+0.35),s*Bh*0.9),V3(xRear+0.1,Z(rt+0.35),s*Bh*0.9),0.025,pm)); for(const x of [xC-0.08,xRear+0.1])T(V3(x,Z(rt+0.35),-Bh*0.9),V3(x,Z(rt+0.35),Bh*0.9),0.025,pm);}
 // ---------- powertrain: engine block and gearbox where the mass really sits ----------
 const eL=heavy?0.75:0.6, eH=heavy?0.6:0.5, eW=0.58, yE=Math.max(ySill+0.12,railY)+eH/2;
 const blk=(x,y,z,l,h,w,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(l,h,w),m); o.position.set(x,y,z); o.castShadow=true; G.add(o);};
 const key=Object.keys(CARS).find(k=>CARS[k]===car), EM=(typeof makeEngine3D==='function')?makeEngine3D(key):null;
 if(EM){ // the engine-lab model at true size: crank height near the wheel centres, flywheel toward the gearbox
  const len=EM.len, yC=heavy?Z(rt+0.12):Math.max(ySill+0.2,Z(Math.max(gc+0.22,rt*0.92)));
  let x0,z0=0,ry; if(st.eng==='trans'){x0=xF+0.02; ry=0; z0=-0.08;} else if(st.eng==='rear'){x0=xR-0.18-len/2; ry=Math.PI/2;} else if(st.eng==='mid'){x0=xR+0.38+len/2; ry=-Math.PI/2;} else {x0=xF+0.12-len/2; ry=-Math.PI/2;}
  EM.group.position.set(x0,yC,z0); EM.group.rotation.y=ry; G.add(EM.group); G.engine=EM;
  if(st.eng==='trans')blk(x0,yC-0.05,z0+len/2+0.2,0.4,0.32,0.36,black);
  else {const xf=ry>0?x0+len/2:x0-len/2, dx=ry>0?1:-1; blk(xf+dx*0.32,yC-0.04,0,0.6,0.3,0.34,black);}}
 else if(st.eng==='front'){blk(xF-0.12-eL/2+0.25,yE,0,eL,eH,eW,alu); blk(xBulk-0.3,yE-0.1,0,0.65,0.3,0.32,black);}
 else if(st.eng==='trans'){blk(xF+0.05,yE,0,0.45,eH,0.7,alu); blk(xF+0.05,yE-0.1,-0.45,0.35,0.3,0.3,black);}
 else if(st.eng==='mid'){blk(xR+0.35+eL/2,yE,0,eL,eH,eW,alu); blk(xR-0.05,yE-0.08,0,0.55,0.32,0.4,black);}
 else {blk(xR-0.25-eL/2,yE,0,eL,eH*0.85,0.72,alu); blk(xR+0.2,yE-0.06,0,0.6,0.3,0.4,black);}   // flat-six behind the rear axle
 return G;}
if(typeof module!=='undefined')module.exports={makeFrame,FRAME_STYLE};
