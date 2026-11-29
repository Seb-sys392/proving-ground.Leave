// ===== Structural frame: the load-carrying skeleton of each vehicle, built from its real dimensions and suspension hardpoints =====
// The body panels are not drawn. Their mass is already in the vehicle model (sprung mass, CG height, inertia).
// Coordinates: body frame. x forward from the CG, y up from the CG (ground at y = -car.h), z to the right.
// corners: [{x, y, sg, a, g}] with g the linkage table; body-fixed hardpoints come from geoPt(g, name, 0, 0).
// Every member runs between nodes that lie on other members, so nothing floats: rails end on bumper beams,
// pillars end on sills and roof rails, towers end on rails, and every suspension pivot has a bracket to the structure.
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
 const st=FRAME_STYLE[car.style]||FRAME_STYLE.sedan, tube=!!st.tube, ladder=!!st.ladder, heavy=tube||ladder, big=car.trav[0]>0.2, bk=big?1.4:1;
 const steel=new THREE.MeshStandardMaterial({color:0xb9c0c7,metalness:0.75,roughness:0.38}), black=new THREE.MeshStandardMaterial({color:0x26292d,metalness:0.55,roughness:0.5});
 const cage=new THREE.MeshStandardMaterial({color:tube?0x2c3136:0x8f979f,metalness:0.7,roughness:0.4}), alu=new THREE.MeshStandardMaterial({color:0x9ea6ad,metalness:0.85,roughness:0.3});
 const Y0=new THREE.Vector3(0,1,0), joints=[], members=[], segN=L=>Math.max(1,Math.min(24,Math.round(L/0.12)));   // members are kept for the soft body; tubes are cut every 12 cm so they can bend
 // tube between two nodes (with a small ball at each end so joints read as welded nodes)
 const T=(A,B,r,m)=>{const d=B.clone().sub(A), L=d.length(); if(L<1e-4)return; const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,L,10,segN(L)),m||steel); o.position.copy(A).addScaledVector(d,0.5); o.quaternion.setFromUnitVectors(Y0,d.divideScalar(L)); o.castShadow=true; G.add(o); members.push({A:A.clone(),B:B.clone(),o,L}); joints.push([A.clone(),r,m||steel],[B.clone(),r,m||steel]);};
 const Bx=(A,B,w,h,m)=>{const d=B.clone().sub(A), L=d.length(); if(L<1e-4)return; const o=new THREE.Mesh(new THREE.BoxGeometry(w,L,h,1,segN(L),1),m||steel); o.position.copy(A).addScaledVector(d,0.5); o.quaternion.setFromUnitVectors(Y0,d.divideScalar(L)); o.castShadow=true; G.add(o); members.push({A:A.clone(),B:B.clone(),o,L});};
 const lerp=(A,B,t)=>A.clone().lerp(B,t), onX=(A,B,x)=>lerp(A,B,(x-A.x)/((B.x-A.x)||1e-9)), onY=(A,B,y)=>lerp(A,B,(y-A.y)/((B.y-A.y)||1e-9));
 const sides=[1,-1], S=(f)=>sides.forEach(f);
 const F=corners.filter(c=>c.a===0), R=corners.filter(c=>c.a===1), xF=F[0].x, xR=R[0].x, wb=xF-xR;
 const L=car.len||wb+1.5, xFront=xF+(L-wb)*st.ohf, xRear=xFront-L, at=f=>xFront-f*L, H=car.h, gc=car.gc||0.14, ht=car.ht||1.4, rt=car.rt;
 const Z=z=>z-H;                                                    // height above the ground → body y
 const tw=Math.max(car.tf,car.tr), Bh=tw/2+(heavy?0.2:0.1);          // half width of the body structure
 // body-fixed suspension hardpoints (inner pivots, shock tops, rocker pivots)
 const HP=c=>{const g=c.g, o={}; if(!g)return o; for(const n of ['LI','UI','SU','RP'])if(g.pp&&g.pp[n]){const p=geoPt(g,n,0,0); if(p)o[n]=V3(c.x,Z(p.z),c.sg*p.y);}
  if(g.type==='push'&&g.pp.SB){const p=geoPt(g,'SB',0,0); o.SU=V3(c.x,Z(p.z),c.sg*p.y);}
  if(g.type==='st'||g.type==='tb')o.AP=V3(c.x+(c.a===1?0.55:-0.55),Z(rt-0.02),c.sg*Math.max(0.15,(g.t2||Math.abs(c.y))-0.4));   // trailing-arm pivot, as drawn by the car model
  if(g.solid){const dir=c.a===0?-1:1, t2=Math.abs(c.y); o.LL=V3(c.x+dir*0.8*bk,Z(rt-0.06),c.sg*(t2-0.36)); o.UL=V3(c.x+dir*0.6*bk,Z(rt+0.22),c.sg*0.3);}
  return o;};
 const hp=corners.map(c=>({c,p:HP(c)})), P=c=>hp.find(q=>q.c===c).p;
 const innerZ=ax=>{let z=Bh*0.55; for(const c of ax){const p=P(c); if(p.LI)z=Math.min(z,Math.abs(p.LI.z));} return z;};
 const liY=ax=>{for(const c of ax){const p=P(c); if(p.LI)return p.LI.y;} return null;};
 // ---------- main heights ----------
 let railY=heavy?Z(rt+0.05):(liY(F)!=null?liY(F)+0.06:Z(rt*0.9));
 const railZ=Math.max(0.3,Math.min(innerZ(F),innerZ(R))-0.05);
 let ySill=Z(gc+(heavy?0.12:0.1)); if(ladder)ySill=Math.max(ySill,railY+0.16);
 const yRoof=Z(ht-0.04), yBelt=Z(gc+(ht-gc)*0.56), yCowl=Z(gc+(ht-gc)*0.6), roofW=Bh*(st.open&&!tube?0.92:0.8);
 const rs=heavy?0.045:0.035, pr=tube?0.026:0.03, pm=cage;
 // ---------- stations ----------
 const xBF=xFront-0.1, xBR=xRear+0.1;                                 // bumper beams
 const xBulk=xF-Math.max(0.45,rt*1.1), xHeel=xR+Math.max(0.5,rt*1.1);  // front bulkhead and rear heel panel
 const xA0=Math.min(at(st.ws0),xBulk+0.35), xA1=at(st.ws1), xC=at(st.r1), xBl=at(st.bl), xB=(xA1+xC)/2;
 // ---------- lower structure: rails, bumper beams, floor ----------
 const rail={}; // per side: list of nodes the rail passes through (front to rear)
 if(heavy){ // full-length frame rails (ladder or tube chassis) with cross-members
  S(s=>{rail[s]=[V3(xBF,railY,s*railZ),V3(xBR,railY,s*railZ)]; Bx(rail[s][0],rail[s][1],0.07,0.18);});
  const n=Math.max(4,Math.round((xBF-xBR)/0.7)); for(let k=1;k<n;k++){const x=xBF-k*(xBF-xBR)/n; T(V3(x,railY,-railZ),V3(x,railY,railZ),0.035,black);}}
 else{ // monocoque: rails kick up from the floor at the bulkhead and heel panel and run to the bumper beams
  S(s=>{const a=V3(xBulk,ySill,s*railZ), b=V3(xBulk+0.25,railY,s*railZ), c=V3(xBF,railY,s*railZ), d=V3(xHeel,ySill,s*railZ), e=V3(xHeel-0.25,railY,s*railZ), f=V3(xBR,railY,s*railZ);
   Bx(a,b,0.07,0.12); Bx(b,c,0.07,0.12); Bx(a,d,0.06,0.08); Bx(d,e,0.07,0.12); Bx(e,f,0.07,0.12); rail[s]=[c,b,a,d,e,f];});}   // floor longitudinals join the front and rear rails
 const railAt=(s,x)=>{const r=rail[s]; for(let i=0;i<r.length-1;i++){const A=r[i],B=r[i+1]; if((x<=A.x&&x>=B.x)||(x>=A.x&&x<=B.x)){if(Math.abs(A.x-B.x)<1e-6)continue; return onX(A,B,x);}} return V3(x,railY,s*railZ);};
 for(const x of [xBF,xBR]){Bx(V3(x,railY,-Bh*0.92),V3(x,railY,Bh*0.92),0.09,0.13,black);}       // bumper beams; the rails end on them
 const sill={}; const ySillN=tube?railY:ySill;
 S(s=>{sill[s]=[V3(xBulk,ySillN,s*Bh),V3(xHeel,ySillN,s*Bh)]; if(tube)T(sill[s][0],sill[s][1],0.03,pm); else Bx(sill[s][0],sill[s][1],0.1,0.16);});
 for(const x of [xBulk,(xBulk+xHeel)/2,xHeel])T(V3(x,ySillN,-Bh),V3(x,ySillN,Bh),rs*0.85,tube?pm:steel);   // floor cross-members (sill to sill)
 if(!heavy)Bx(V3(xBulk,ySill+0.06,0),V3(xHeel,ySill+0.06,0),0.18,0.14,black);                            // transmission tunnel
 if(heavy)S(s=>{for(const x of [xBulk,(xBulk+xHeel)/2,xHeel])T(V3(x,railY,s*railZ),V3(x,ySillN,s*Bh),0.03,black);});   // body mounts / outriggers: rail to sill
 // ---------- passenger cell ----------
 const N={}; // per side named nodes
 S(s=>{const n={}; N[s]=n; const sf=sill[s][0], sr=sill[s][1];
  n.cowl=V3(xA0,yCowl,s*Bh*0.92); n.roofF=V3(xA1,yRoof,s*roofW); n.roofB=V3(xB,yRoof,s*roofW); n.roofC=V3(xC,yRoof,s*roofW);
  n.sillB=onX(sf,sr,Math.min(xBulk,Math.max(xHeel,xB))); n.tail=V3(xBR+0.05,yBelt-0.06,s*Bh*0.88); n.tailLow=V3(xBR,railY,s*Bh*0.92);
  T(sf,n.cowl,pr,pm);                                                     // hinge pillar: sill to cowl
  if(!st.open||tube){
   T(n.cowl,n.roofF,pr,pm); T(n.roofF,n.roofB,pr,pm); T(n.roofB,n.roofC,pr,pm);                  // A-pillar, roof rail
   T(n.sillB,n.roofB,pr*1.1,pm);                                                                  // B-pillar (main hoop)
   n.beltB=onY(n.sillB,n.roofB,yBelt);
  } else n.beltB=V3(xB,yBelt,s*Bh*0.95);
  // belt rail: cowl → B-pillar → tail; the tail post drops onto the rear bumper beam end
  T(n.cowl,n.beltB,pr*0.85,pm); T(n.beltB,n.tail,pr*0.85,pm); T(n.tail,n.tailLow,pr,pm);
  n.belt=x=>x>=n.beltB.x?onX(n.cowl,n.beltB,x):onX(n.beltB,n.tail,x);
  T(sr,n.belt(sr.x),pr,pm);                                               // rear quarter: sill end up to the belt rail
  if(!st.open||tube){
   if(st.bed||st.r1>0.85){const cb=st.bed?onX(sf,sr,Math.max(xHeel,Math.min(xBulk,xC-0.02))):n.belt(xC); T(n.roofC,st.bed?V3(cb.x,cb.y,cb.z):cb,pr,pm); n.cabBack=cb;}   // cab back / D-pillar
   else T(n.roofC,n.belt(xBl),pr,pm);}                                    // C-pillar to the rear deck
  // front apron: cowl → front shock tower → bumper beam end
  n.bumpF=V3(xBF,railY,s*Bh*0.92);});
 if(!st.open||tube){for(const k of ['roofF','roofB','roofC'])T(N[1][k],N[-1][k],pr,pm);}
 T(N[1].cowl,N[-1].cowl,pr,pm);                                           // scuttle / dash bar
 if(!st.bed&&!(st.r1>0.85)&&!(st.open&&!tube))T(N[1].belt(xBl),N[-1].belt(xBl),pr,pm);   // rear deck / parcel shelf
 T(N[1].tail,N[-1].tail,pr,pm);
 if(st.open&&!tube){ // roadster: windscreen frame and two roll hoops on a cross tube
  const wt=V3(xA1,Z(ht-0.18),0); S(s=>T(N[s].cowl,V3(xA1,wt.y,s*Bh*0.8),pr,pm)); T(V3(xA1,wt.y,-Bh*0.8),V3(xA1,wt.y,Bh*0.8),pr,pm);
  const xh=xC-0.3, b1=N[1].belt(xh), b2=N[-1].belt(xh); T(b1,b2,pr,pm);
  for(const zc of [-0.45,0.45]){const z0=(zc-0.17)*Bh, z1=(zc+0.17)*Bh, yT=Z(ht+0.02), A=V3(xh,b1.y,z0), B=V3(xh,b1.y,z1);
   T(A,V3(xh,yT,z0+0.04),0.025,pm); T(V3(xh,yT,z0+0.04),V3(xh,yT,z1-0.04),0.025,pm); T(V3(xh,yT,z1-0.04),B,0.025,pm);}}
 if(tube){ // roll-cage bracing: door bars, roof X, main-hoop diagonal, harness bar
  S(s=>{const n=N[s]; T(onY(sill[s][0],n.cowl,ySillN+0.05),n.beltB,0.024,pm); T(n.roofF,n.sillB,0.022,pm);});
  T(N[1].roofB,N[-1].roofC,0.022,pm); T(N[-1].roofB,N[1].roofC,0.022,pm); T(N[1].sillB,N[-1].roofB,0.024,pm);}
 // ---------- suspension mounts from the real hardpoints ----------
 const towers={0:{},1:{}};
 for(const ax of [F,R]){const a=ax[0].a, xa=ax[0].x, g=ax[0].g;
  for(const c of ax){const s=c.sg, p=P(c), rA=railAt(s,xa);
   if(p.LI){const spn=big?0.26:0.17; // lower arm pivots: a subframe bar, each end braced to the rail
    const A=V3(xa-spn,p.LI.y,p.LI.z), B=V3(xa+spn,p.LI.y,p.LI.z); T(A,B,0.026,black); for(const E of [A,B])T(E,railAt(s,E.x),0.022,black);}
   if(p.UI){const spn=(big?0.26:0.17)*0.8, A=V3(xa-spn,p.UI.y,p.UI.z), B=V3(xa+spn,p.UI.y,p.UI.z); T(A,B,0.022,black); p.UIa=A; p.UIb=B;}
   if(p.SU){const top=p.SU; towers[a][s]=top;
    if(heavy||g.type==='push'){T(rA,top,0.03,heavy?black:steel);}
    else{const tw2=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.11,Math.max(0.05,top.distanceTo(rA)),14,1,true),steel); tw2.position.set(xa,(top.y+rA.y)/2,(top.z+rA.z)/2); tw2.rotation.x=Math.atan2(top.z-rA.z,top.y-rA.y); G.add(tw2);}
    if(p.UIa){T(top,p.UIa,0.02,pm); T(top,p.UIb,0.02,pm);}}
   else if(p.UIa){T(p.UIa,railAt(s,p.UIa.x),0.02,black); T(p.UIb,railAt(s,p.UIb.x),0.02,black);}
   if(p.RP){T(p.RP,railAt(s,xa),0.024,black); if(p.SU)T(p.RP,p.SU,0.02,black);}                               // pushrod rocker pivot bracket
   if(p.AP){const tgt=railAt(s,p.AP.x); T(p.AP,tgt,0.03,black); T(p.AP,railAt(s,p.AP.x+(a===1?0.3:-0.3)),0.024,black);}   // trailing-arm pivot bracket
   if(p.LL){T(p.LL,railAt(s,p.LL.x),0.03,black);}                                                                // lower link mount under the rail
   if(p.UL){const xc=p.UL.x; T(railAt(1,xc),railAt(-1,xc),0.03,black); T(p.UL,V3(xc,railY,p.UL.z),0.03,black);}   // upper link mount on a cross-member
  }
  const t1=towers[a][1], t2=towers[a][-1];
  if(t1&&t2&&!tube&&!(g&&g.solid))T(t1,t2,0.016,alu);                    // strut brace
  if(t1&&t2&&tube)T(t1,t2,0.028,pm);}
 // upper load paths: front aprons (cowl → tower → bumper end) and rear quarters (belt → tower → tail post)
 S(s=>{const n=N[s], tf=towers[0][s], tr=towers[1][s];
  if(tf){T(n.cowl,tf,pr*0.9,pm); T(tf,n.bumpF,pr*0.9,pm);} else T(n.cowl,n.bumpF,pr*0.9,pm);
  if(tr){const bx=n.belt(Math.min(n.beltB.x,Math.max(n.tail.x,tr.x+0.45))); T(tr,bx,pr*0.9,pm); T(tr,n.tail,pr*0.85,pm);}});
 if(tube){ // front clip triangulation and the bed cage over the rear axle
  S(s=>{const n=N[s], tf=towers[0][s], tr=towers[1][s]; if(tf){T(tf,railAt(s,xBF+0.0),0.024,pm);}
   if(tr){T(n.roofC,tr,0.028,pm); T(tr,railAt(s,xR+0.45),0.026,pm); T(tr,railAt(s,xR-0.55),0.026,pm);}});}
 if(st.bed&&!tube){ // ute tub: bed floor frame on posts from the ladder rails
  const yB=Z(rt+0.35), x0=(N[1].cabBack?N[1].cabBack.x:xC)-0.08, x1=xBR+0.05, c=[];
  S(s=>{const a=V3(x0,yB,s*Bh*0.9), b=V3(x1,yB,s*Bh*0.9); T(a,b,0.025,pm); c.push(a,b); for(const x of [x0,(x0+x1)/2,x1])T(V3(x,yB,s*Bh*0.9),railAt(s,x),0.025,black);});
  T(c[0],c[2],0.025,pm); T(c[1],c[3],0.025,pm); T(V3((x0+x1)/2,yB,-Bh*0.9),V3((x0+x1)/2,yB,Bh*0.9),0.022,pm);}
 // ---------- powertrain: the engine-lab model at true size, on mounts to the rails ----------
 const blk=(x,y,z,l,h,w,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(l,h,w),m); o.position.set(x,y,z); o.castShadow=true; G.add(o); return o;};
 const key=Object.keys(CARS).find(k=>CARS[k]===car), EM=(typeof makeEngine3D==="function")?makeEngine3D(key,{closed:true}):null;
 if(EM){
  const len=EM.len, wid=EM.wid||0.6, yC=heavy?Z(rt+0.12):Math.max(ySill+0.2,Z(Math.max(gc+0.22,rt*0.92)));
  let x0,z0=0,ry; if(st.eng==='trans'){x0=xF+0.02; ry=0; z0=-0.08;} else if(st.eng==='rear'){x0=xR-0.18-len/2; ry=Math.PI/2;} else if(st.eng==='mid'){x0=xR+0.38+len/2; ry=-Math.PI/2;} else {x0=xF+0.12-len/2; ry=-Math.PI/2;}
  EM.group.position.set(x0,yC,z0); EM.group.rotation.y=ry; G.add(EM.group); G.engine=EM;
  if(st.eng==='trans'){ // transverse: mounts at both ends of the crank onto the rails, gearbox on the left
   for(const s of [1,-1]){const e=V3(x0,yC,z0+s*len/2*0.95); T(e,railAt(s,x0),0.03,black);}
   const gb=blk(x0,yC-0.05,z0-len/2-0.18,0.4,0.32,0.34,black); T(V3(x0,yC-0.21,z0-len/2-0.18),railAt(-1,x0+0.15),0.025,black);}
  else{ // longitudinal: two side mounts to the rails, gearbox on the flywheel end with a mount on a cross-member
   const xm=x0+(ry>0?-1:1)*len*0.15; for(const s of [1,-1]){const e=V3(xm,yC-0.05,s*Math.min(wid*0.42,railZ-0.03)); T(e,railAt(s,xm),0.03,black);}
   const xf=ry>0?x0+len/2:x0-len/2, dx=ry>0?1:-1, xg=xf+dx*0.32; blk(xg,yC-0.04,0,0.6,0.3,0.34,black);
   const xgm=xg+dx*0.22, yb=yC-0.19, inTunnel=!heavy&&xgm<=xBulk&&xgm>=xHeel;
   if(inTunnel)T(V3(xgm,yb,0),V3(xgm,ySill+0.13,0),0.03,black); else{const r1=railAt(1,xgm), r2=railAt(-1,xgm); T(r1,r2,0.03,black); T(V3(xgm,yb,0),V3(xgm,r1.y,0),0.03,black);}}}
 else{const yE=Math.max(ySill+0.12,railY)+0.3; if(st.eng==='mid')blk(xR+0.65,yE,0,0.6,0.5,0.58,alu); else if(st.eng==='rear')blk(xR-0.55,yE,0,0.6,0.45,0.72,alu); else blk(xF-0.2,yE,0,0.6,0.5,0.58,alu);}
 // welded joints: a small ball at each tube end
 const ballG=new THREE.SphereGeometry(1,8,6); for(const [p,r,m] of joints){if(r<0.019)continue; const b=new THREE.Mesh(ballG,m); b.position.copy(p); b.scale.setScalar(r*1.25); G.add(b);}
 G.members=members; return G;}
if(typeof module!=='undefined')module.exports={makeFrame,FRAME_STYLE};
