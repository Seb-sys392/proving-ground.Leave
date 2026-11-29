// ===== Procedural world beyond the 2 km test square: towns, farms, industry, wind farms, masts, roads and an air force base =====
// Everything comes from one seed. A jittered grid of 1.3 km cells covers the outer world; each cell rolls a site type from a table
// of chances that depends on the region (farmland, desert, mountains) and on how flat the ground is. Sites sit on flattened pads.
// Roads join the sites (a minimum spanning tree plus a few loops) and the four gates of the test square. The air force base is
// always placed, on the flattest desert ground the generator can find.
// Output: pads and roads (they change the terrain height), paved areas and roads (surface), primitives to draw, box obstacles,
// spawn points, named sites. Coordinates: x east, z south, angles about y with u = (cos a, sin a) in (x, z).
function genWorld(seed,ctx){
 const {outer,deserty,sst}=ctx; let s0=(seed>>>0)||1;
 const rnd=()=>{s0=(s0+0x6D2B79F5)>>>0; let t=s0; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296;};
 const R=(a,b)=>a+(b-a)*rnd(), RI=(a,b)=>Math.floor(R(a,b+1)), pick=a=>a[Math.floor(rnd()*a.length)%a.length];
 const W={seed,sites:[],pads:[],roads:[],paved:[],prims:[],obst:[],rotors:[],parked:[],lights:[],SPAWN:{}};
 // ---- names ----
 const SY1=['Dust','Red','Iron','Salt','Mill','Ash','Cop','Wil','Brook','Stone','Gold','Hawk','Kan','Mur','Bel','Tar','Yar','Cor','Ox','Wal','Glen','Pine','Sand','Wind','Fern','Mar'];
 const SY2=['haven','ridge','ford','field','wood','dale','gully','creek','ton','borough','vale','well','bridge','port','stead','hill','flat','springs','crossing','downs','rock','burn'];
 const name=()=>pick(SY1)+pick(SY2);
 // ---- geometry helpers ----
 const rect=(cx,cz,a,hu,hv)=>({cx,cz,a,c:Math.cos(a),s:Math.sin(a),hu,hv});
 const loc=(r,x,z)=>{const dx=x-r.cx, dz=z-r.cz; return [dx*r.c+dz*r.s,-dx*r.s+dz*r.c];};
 const sdRect=(r,x,z)=>{const [u,v]=loc(r,x,z), dx=Math.abs(u)-r.hu, dz=Math.abs(v)-r.hv; return Math.hypot(Math.max(dx,0),Math.max(dz,0))+Math.min(Math.max(dx,dz),0);};
 const toW=(r,u,v)=>[r.cx+u*r.c-v*r.s, r.cz+u*r.s+v*r.c];
 const flatness=(x,z,rad)=>{let lo=1e9,hi=-1e9; for(let i=0;i<9;i++){const a=i/9*Math.PI*2, d=i?rad:0, h=outer(x+Math.cos(a)*d,z+Math.sin(a)*d); lo=Math.min(lo,h); hi=Math.max(hi,h);} return hi-lo;};
 const meanH=(x,z,rad)=>{let s=0; for(let i=0;i<9;i++){const a=i/9*Math.PI*2, d=i?rad*0.6:0; s+=outer(x+Math.cos(a)*d,z+Math.sin(a)*d);} return s/9;};
 const region=(x,z)=>{const h=outer(x,z); return h>360?'mountain':deserty(x,z)>0.5?'desert':'farm';};
 // ---- primitives (drawn instanced) and obstacles (box footprints the vehicles can hit) ----
 // g: box | gable (roof prism) | cyl | cone | hcyl (half cylinder along x) | frustum; anchor (ax, az) gives the ground height
 const prim=(g,x,z,dy,sx,sy,sz,ry,c,ax,az)=>{W.prims.push({g,x,z,dy,sx,sy,sz,ry,c,ax:ax==null?x:ax,az:az==null?z:az});};
 const obst=(x,z,a,hu,hv,y1,ax,az)=>{W.obst.push({cx:x,cz:z,c:Math.cos(a),s:Math.sin(a),hu,hv,y1,ax:ax==null?x:ax,az:az==null?z:az});};
 // building: walls (box) and a roof; a = footprint angle, w along u, d along v
 const building=(x,z,a,w,d,h,roof,cw,cr,ax,az)=>{prim('box',x,z,0,w,h,d,-a,cw,ax,az); obst(x,z,a,w/2,d/2,h+(roof==='gable'?d*0.35:0),ax,az);
  if(roof==='gable')prim('gable',x,z,h,w*1.04,d*0.36,d*1.08,-a,cr,ax,az); else if(roof==='flat')prim('box',x,z,h,w*1.02,0.35,d*1.02,-a,cr,ax,az); else if(roof==='hip')prim('pyr',x,z,h,w*0.72,d*0.4,d*0.72,-a,cr,ax,az);};
 const WALL={house:[0xe8dcc4,0xd9c7a7,0xf1ede4,0xc9b49a,0xb7c3c9,0xd6d0c0],brick:[0xa0553c,0x8d4a33,0xb5674a],adobe:[0xd8b88a,0xc9a273,0xe1c49b],concrete:[0xb9bcbe,0xa7abae,0xc7c8c4],timber:[0x8a6240,0x7a5636],glass:[0x6f8ea3,0x5c7d93,0x8099aa]};
 const ROOF=[0x7b3b2f,0x5d5a55,0x3e4a56,0x8a4a30,0x4f4f4f];
 // ---- pads (flattened ground) ----
 const addPad=p=>{W.pads.push(p); return p;};
 // =========================== AIR FORCE BASE ===========================
 {let best=null;
  for(let t=0;t<90;t++){const ang=R(-1.2,1.2), rr=R(3300,4700), cx=Math.cos(ang)*rr, cz=Math.sin(ang)*rr, a=Math.atan2(cz,cx), r0=rect(cx,cz,a,2150,450);   // runway points away from the middle, so the approach to its inner end comes in over low ground
   const corners=[[-1,-1],[1,-1],[-1,1],[1,1],[0,0],[0,1],[0,-1],[1,0],[-1,0]].map(([i,j])=>toW(r0,i*r0.hu,j*r0.hv));
   if(corners.some(([x,z])=>Math.max(Math.abs(x),Math.abs(z))<1150||Math.hypot(x,z)>6800||Math.hypot(x-2600,z+1900)<700)||deserty(cx,cz)<0.5)continue;
   const hs=corners.map(([x,z])=>outer(x,z)), v=Math.max(...hs)-Math.min(...hs), hm=hs.reduce((p,q)=>p+q,0)/hs.length;
   // both approaches must be clear: the ground under a 3° glide path (out to 10 km) stays below it with margin
   let block=0; for(const e of [-1])for(let d=200;d<=7000;d+=200){const [x,z]=toW(r0,e*(1600+d),0); if(Math.hypot(x,z)>7900)break; const over=outer(x,z)-(hm+d*0.035); if(over>0)block+=over;}
   const sc=v+block*0.5; if(!best||sc<best.sc)best={r0,v,sc,h:hm};}
  if(!best){const a=0, r0=rect(3600,3600,a,1750,450); best={r0,v:0,h:outer(3600,3600)};}
  const r0=best.r0, H=best.h, nm='Air Force Base '+name();
  addPad({shape:'rect',r:r0,h:H,fall:380}); W.afb={r:r0,h:H,name:nm};
  W.sites.push({type:'afb',label:'air force base',name:nm,x:r0.cx,z:r0.cz,rad:1800,road:true,big:true});
  const P=(u,v)=>toW(r0,u,v), pave=(u0,u1,v0,v1)=>{const [x,z]=P((u0+u1)/2,(v0+v1)/2); W.paved.push(rect(x,z,r0.a,Math.abs(u1-u0)/2,Math.abs(v1-v0)/2));};
  pave(-1600,1600,-24,24);                                  // runway 3.2 km × 48 m
  pave(-1500,1500,166,194); for(const u of [-1500,-700,0,700,1500])pave(u-14,u+14,24,166);   // parallel taxiway and links
  pave(-650,450,194,400);                                   // apron
  pave(560,1250,194,250);                                   // shelter taxi lane
  // runway markings (white): centre-line dashes, threshold bars, touchdown zones
  for(let u=-1500;u<=1500;u+=60){const [x,z]=P(u,0); prim('box',x,z,0.03,30,0.06,0.9,-r0.a,0xf2f2ee);}
  for(const e of [-1,1])for(let k=-7;k<=7;k++){if(!k)continue; const [x,z]=P(e*1560,k*2.9); prim('box',x,z,0.03,40,0.06,1.7,-r0.a,0xf2f2ee);}
  for(const e of [-1,1])for(const u of [1380,1230,1080])for(const v of [-9,9]){const [x,z]=P(e*u,v); prim('box',x,z,0.03,22,0.06,3,-r0.a,0xf2f2ee);}
  for(let u=-1490;u<=1490;u+=20){const [x,z]=P(u,180); prim('box',x,z,0.03,10,0.05,0.4,-r0.a,0xe8c547);}   // taxiway centre line
  // hangars (arched), control tower, hardened aircraft shelters, fuel farm, barracks, water tower
  for(let k=0;k<5;k++){const [x,z]=P(-560+k*200,470); prim('hcyl',x,z,0,72,18,52,-r0.a+Math.PI/2,0x8f979c); obst(x,z,r0.a+Math.PI/2,36,26,18);}
  {const [x,z]=P(330,300); prim('box',x,z,0,9,24,9,-r0.a,0xc9c8c2); prim('box',x,z,24,12,4,12,-r0.a,0x40607a); prim('box',x,z,28,12.6,0.6,12.6,-r0.a,0x55595d); prim('cyl',x,z,28.6,0.25,6,0.25,0,0x444444); obst(x,z,r0.a,6,6,30); W.lights.push([x,z,34.6]);}
  for(let k=0;k<6;k++){const [x,z]=P(600+k*115,275); prim('hcyl',x,z,0,34,11,24,-r0.a+Math.PI/2,0x9da39b); obst(x,z,r0.a+Math.PI/2,17,12,11);}
  for(let k=0;k<4;k++){const [x,z]=P(-1100+k*32,420); prim('cyl',x,z,0,12,14,12,0,0xd9dcd8); obst(x,z,0,12,12,14);}
  for(let k=0;k<6;k++){const [x,z]=P(-950+k*55,560); building(x,z,r0.a,40,14,7,'flat',pick(WALL.concrete),0x6a6e72);}
  {const [x,z]=P(-1250,520); for(const [du,dv] of [[-3,-3],[3,-3],[-3,3],[3,3]]){const [lx,lz]=P(-1250+du,520+dv); prim('cyl',lx,lz,0,0.35,22,0.35,0,0x8d9398,x,z);} prim('cyl',x,z,22,7,8,7,0,0xd7d9db); obst(x,z,0,7,7,30);}
  // parked jets on the apron and the spawn on the runway threshold
  for(let k=0;k<4;k++){const [x,z]=P(-520+k*90,300); W.parked.push({x,z,yaw:Math.atan2(r0.c,r0.s)}); obst(x,z,r0.a+Math.PI/2,8.5,3.4,4);}
  {const [x,z]=P(-1540,-8); W.SPAWN.afb=[x,z,Math.atan2(-r0.s,r0.c)];}
  {const [x,z]=P(-200,260); W.SPAWN.afbApron=[x,z,Math.atan2(r0.c,r0.s)];}}
 // =========================== SITES ===========================
 const TABLE={farm:[['village',30],['town',20],['city',7],['farm',18],['windfarm',9],['industrial',8],['none',8]],
  desert:[['outpost',30],['town',9],['gas',15],['industrial',9],['ruins',12],['mast',10],['none',15]],
  mountain:[['hamlet',25],['lodge',12],['mast',15],['none',48]]};
 const SIZE={city:[480,24],town:[280,30],village:[170,45],outpost:[140,45],hamlet:[110,70],lodge:[70,70],farm:[80,55],industrial:[170,35],gas:[50,40],ruins:[60,80],windfarm:[0,999],mast:[0,999]};
 const DOWN={city:'town',town:'village',village:'farm',outpost:'gas',industrial:'farm'};
 const CELL=1300;
 for(let gx=-5;gx<=5;gx++)for(let gz=-5;gz<=5;gz++){
  const cx0=gx*CELL, cz0=gz*CELL; if(Math.max(Math.abs(cx0),Math.abs(cz0))<1300)continue;
  let x=cx0+R(-380,380), z=cz0+R(-380,380); if(Math.hypot(x,z)>6600||Math.max(Math.abs(x),Math.abs(z))<1450)continue;
  if(W.afb&&sdRect(W.afb.r,x,z)<700)continue; if(Math.hypot(x-2600,z+1900)<650)continue;
  const reg=region(x,z), tbl=TABLE[reg], tot=tbl.reduce((p,q)=>p+q[1],0); let r=rnd()*tot, type='none'; for(const [t,w] of tbl){if((r-=w)<0){type=t;break;}}
  if(type==='none')continue;
  if(reg==='desert'&&type==='town'&&rnd()<0.5)type='outpost';
  // pick the flattest spot in the cell; step down to a smaller settlement if the ground is too rough
  let best=null; for(let t=0;t<10;t++){const xx=x+R(-280,280), zz=z+R(-280,280); const f=flatness(xx,zz,Math.max(60,SIZE[type][0])); if(!best||f<best.f)best={x:xx,z:zz,f};}
  x=best.x; z=best.z; while(DOWN[type]&&best.f>SIZE[type][1])type=DOWN[type];
  makeSite(type,x,z,reg);}
 function makeSite(type,x,z,reg){
  const rad=SIZE[type][0], a=R(0,Math.PI), nm=name(), site={type,name:nm,x,z,rad:Math.max(rad,60),road:!['windfarm','mast'].includes(type)||rnd()<0.5,big:['city','town','village','outpost','industrial'].includes(type)};
  site.label={city:'city',town:'town',village:'village',outpost:'desert outpost',hamlet:'mountain hamlet',lodge:'mountain lodge',farm:'farm',industrial:'industrial estate',gas:'service station',ruins:'ruins',windfarm:'wind farm',mast:'radio mast'}[type];
  W.sites.push(site); const H=rad?meanH(x,z,rad):outer(x,z); if(rad)addPad({shape:'circle',cx:x,cz:z,r:rad,h:H,fall:Math.max(90,rad*0.5)});
  const r0=rect(x,z,a,rad,rad), P=(u,v)=>toW(r0,u,v);
  const street=(u0,v0,u1,v1,w)=>{const A=P(u0,v0), B=P(u1,v1), L=Math.hypot(B[0]-A[0],B[1]-A[1]), n=Math.max(1,Math.ceil(L/10)), pts=[]; for(let i=0;i<=n;i++)pts.push([A[0]+(B[0]-A[0])*i/n,A[1]+(B[1]-A[1])*i/n]); W.roads.push({pts,w:w||10,surf:1,street:true});};   // sampled every 10 m so the ribbon follows the ground
  if(type==='city'||type==='town'){
   const sp=type==='city'?95:75, n=type==='city'?3:2, wall=type==='city'?WALL.glass.concat(WALL.concrete):WALL.house.concat(WALL.brick);
   for(let i=-n;i<=n;i++){street(i*sp,-(n+0.5)*sp,i*sp,(n+0.5)*sp,12); street(-(n+0.5)*sp,i*sp,(n+0.5)*sp,i*sp,12);}
   for(let i=-n;i<n;i++)for(let j=-n;j<n;j++){const uc=(i+0.5)*sp, vc=(j+0.5)*sp, dc=Math.hypot(uc,vc)/((n+0.5)*sp), blk=sp-20;
    if(rnd()<0.08){prim('box',...P(uc,vc),0.05,blk,0.1,blk,-a,0x4f7a3a); continue;}   // a park
    const tall=type==='city'?Math.max(8,(1-dc)*85*R(0.4,1.2)):Math.max(5,(1-dc)*16*R(0.6,1.2));
    if(type==='city'&&dc<0.55){const [bx,bz]=P(uc,vc); building(bx,bz,a,blk*R(0.6,0.9),blk*R(0.6,0.9),tall,'flat',pick(WALL.glass),0x55595d); continue;}
    const m=tall>9?2:3; for(let p=0;p<m;p++)for(let q=0;q<m;q++){if(rnd()<0.15)continue; const bw=blk/m*0.8, [bx,bz]=P(uc-blk/2+(p+0.5)*blk/m,vc-blk/2+(q+0.5)*blk/m);
     building(bx,bz,a,bw,bw*R(0.7,1),tall>9?tall*R(0.6,1):R(4.5,8),tall>9?'flat':pick(['gable','gable','hip']),pick(wall),pick(ROOF));}}
   {const [wx,wz]=P((n+0.2)*sp,-(n+0.2)*sp); waterTower(wx,wz);}
   if(type==='town'){const [gx,gz]=P(-(n+0.3)*sp,(n-0.5)*sp); gas(gx,gz,a);}}
  else if(type==='village'||type==='outpost'||type==='hamlet'){
   const L2=rad*0.9; street(-L2,0,L2,0,type==='hamlet'?7:9); if(type!=='hamlet')street(0,-L2*0.7,0,L2*0.7,8);
   const nH=type==='village'?RI(14,22):type==='outpost'?RI(9,15):RI(6,10);
   for(let k=0;k<nH;k++){const side=rnd()<0.5?-1:1, alongV=type!=='hamlet'&&rnd()<0.35, d=R(-L2*0.85,L2*0.85), off=side*R(14,24), [bx,bz]=alongV?P(off,d*0.7):P(d,off);
    if(type==='outpost')building(bx,bz,a+(alongV?Math.PI/2:0),R(8,14),R(7,11),R(3,4.5),'flat',pick(WALL.adobe),0xb79b72);
    else if(type==='hamlet')building(bx,bz,a+R(-0.3,0.3),R(7,10),R(6,8),R(3,4),'gable',pick(WALL.timber),0x3f3a36);
    else building(bx,bz,a+(alongV?Math.PI/2:0),R(8,12),R(7,10),R(3.5,5.5),'gable',pick(WALL.house),pick(ROOF));}
   if(type==='village'){const [cx,cz]=P(30,-28); building(cx,cz,a,22,11,9,'gable',0xd8d2c4,0x5d5a55); const [tx,tz]=P(41,-28); prim('box',tx,tz,0,5,16,5,-a,0xd8d2c4,cx,cz); prim('pyr',tx,tz,16,3.8,9,3.8,-a,0x5d5a55,cx,cz); obst(tx,tz,a,2.5,2.5,25,cx,cz);
    const [fx,fz]=P(-rad*0.7,rad*0.55); farm(fx,fz,a);}
   if(type==='outpost'){const [wx,wz]=P(rad*0.5,-rad*0.45); waterTower(wx,wz); const [gx,gz]=P(-rad*0.6,16); gas(gx,gz,a); const [mx,mz]=P(rad*0.2,30); building(mx,mz,a,36,10,4,'flat',0xe2c79f,0xa98b62);}
   if(type==='hamlet'){const [lx,lz]=P(0,26); building(lx,lz,a,24,14,7,'gable',0x6e4d33,0x2f2b28);}}
  else if(type==='lodge'){building(x,z,a,30,16,8,'gable',0x6e4d33,0x2f2b28); for(let k=0;k<4;k++){const [cx,cz]=P(-30+k*18,30); building(cx,cz,a,8,7,3.5,'gable',pick(WALL.timber),0x3f3a36);}}
  else if(type==='farm')farm(x,z,a);
  else if(type==='industrial'){
   street(-rad*0.9,0,rad*0.9,0,12);
   for(let k=0;k<6;k++){const side=k%2?1:-1, [bx,bz]=P(-rad*0.65+k*rad*0.27,side*48); building(bx,bz,a,R(40,70),R(28,40),R(8,14),'flat',pick(WALL.concrete),0x6d7175);}
   for(let k=0;k<3;k++){const [cx,cz]=P(rad*0.55,-90+k*12); prim('frustum',cx,cz,0,2.2,R(35,55),2.2,0,0x9a8f86); obst(cx,cz,0,2.5,2.5,55);}
   for(let k=0;k<4;k++){const [tx,tz]=P(-rad*0.6+k*22,95); prim('cyl',tx,tz,0,9,10,9,0,0xd9dcd8); obst(tx,tz,0,9,9,10);}}
  else if(type==='gas')gas(x,z,a);
  else if(type==='ruins'){for(let k=0;k<9;k++){const [bx,bz]=P(R(-45,45),R(-45,45)); const w=R(6,14); prim('box',bx,bz,0,w,R(1,4),0.8,-a+(k%2)*Math.PI/2,0xb59a77,x,z); obst(bx,bz,a+(k%2)*Math.PI/2,w/2,0.5,3,x,z);}}
  else if(type==='windfarm'){const n=RI(6,11), dir=R(0,Math.PI); for(let k=0;k<n;k++){const d=(k-(n-1)/2)*260, tx=x+Math.cos(dir)*d+R(-40,40), tz=z+Math.sin(dir)*d+R(-40,40);
    prim('frustum',tx,tz,0,2.2,80,2.2,0,0xeef0f0); obst(tx,tz,0,2.4,2.4,80); W.rotors.push({x:tx,z:tz,hub:82,R:42,yaw:R(0,Math.PI*2),ph:R(0,6.28),w:R(1.4,1.9)});}}
  else if(type==='mast'){const h=R(150,260); prim('frustum',x,z,0,1.6,h,1.6,0,0xc8473a); for(const [dx,dz] of [[60,0],[-30,52],[-30,-52]]){W.prims.push({g:'wire',x,z,dy:h*0.8,x2:x+dx,z2:z+dz,ax:x,az:z,c:0x777777});} obst(x,z,0,2,2,h); W.lights.push([x,z,h+1]);}
  return site;}
 function farm(x,z,a){const r0=rect(x,z,a,60,60), P=(u,v)=>toW(r0,u,v);
  {const [bx,bz]=P(0,0); building(bx,bz,a,12,9,5,'gable',pick(WALL.house),pick(ROOF),x,z);}
  {const [bx,bz]=P(28,22); building(bx,bz,a,26,16,7,'gable',0x9b3328,0x55524d,x,z);}
  for(let k=0;k<RI(2,3);k++){const [sx,sz]=P(46,-10+k*9); prim('cyl',sx,sz,0,3.6,R(12,16),3.6,0,0xc9ccce,x,z); prim('cone',sx,sz,14,3.8,2.5,3.8,0,0x9aa0a4,x,z); obst(sx,sz,0,3.7,3.7,16,x,z);}
  {const [hx,hz]=P(-20,26); building(hx,hz,a,14,8,4,'gable',0x7a6a55,0x4f4f4f,x,z);}}
 function gas(x,z,a){const r0=rect(x,z,a,30,30), P=(u,v)=>toW(r0,u,v);
  prim('box',x,z,5.2,22,0.8,14,-a,0xe8e8e8); for(const [u,v] of [[-9,-5],[9,-5],[-9,5],[9,5]]){const [px,pz]=P(u,v); prim('cyl',px,pz,0,0.25,5.2,0.25,0,0xd0d0d0,x,z); obst(px,pz,0,0.3,0.3,5,x,z);}
  for(const u of [-4,4]){const [px,pz]=P(u,0); prim('box',px,pz,0,1.2,1.8,0.8,-a,0xc62d24,x,z); obst(px,pz,a,0.6,0.4,1.8,x,z);}
  const [sx,sz]=P(0,20); building(sx,sz,a,16,9,4,'flat',0xf1ede4,0x8a8f93,x,z); W.paved.push(rect(x,z+0,a,24,18));}
 function waterTower(x,z){for(const [dx,dz] of [[-3,-3],[3,-3],[-3,3],[3,3]])prim('cyl',x+dx,z+dz,0,0.35,20,0.35,0,0x8d9398,x,z); prim('cyl',x,z,20,6,7,6,0,0xd7d9db); prim('cone',x,z,27,6.2,2.5,6.2,0,0xa9adb0); obst(x,z,0,6,6,29);}
 // =========================== ROADS ===========================
 const gates=[[1040,R(-300,300)],[-1040,R(-300,300)],[R(-300,300),1040],[R(-300,300),-1040]].map(([x,z])=>({type:'gate',x,z,road:true,big:true,rad:0}));
 const nodes=W.sites.filter(s=>s.road).concat(gates);
 const crossesInner=(A,B)=>{for(let t=0;t<=1;t+=0.05){const x=A.x+(B.x-A.x)*t, z=A.z+(B.z-A.z)*t; if(Math.max(Math.abs(x),Math.abs(z))<1150)return true;} return false;};
 const cost=(A,B)=>{if(crossesInner(A,B))return Infinity; const d=Math.hypot(A.x-B.x,A.z-B.z); return d+4*Math.abs(outer(A.x,A.z)-outer(B.x,B.z));};
 const edges=[], inT=new Set([0]); while(inT.size<nodes.length){let best=null; for(const i of inT)for(let j=0;j<nodes.length;j++){if(inT.has(j))continue; const c=cost(nodes[i],nodes[j]); if(!best||c<best.c)best={i,j,c};} if(!best||!isFinite(best.c)){ // a part cut off by the test square: join the closest pair anyway, round the square
   let b2=null; for(const i of inT)for(let j=0;j<nodes.length;j++){if(inT.has(j))continue; const d=Math.hypot(nodes[i].x-nodes[j].x,nodes[i].z-nodes[j].z); if(!b2||d<b2.d)b2={i,j,d};} if(!b2)break; best=b2;}
  inT.add(best.j); edges.push([best.i,best.j]);}
 for(let i=0;i<nodes.length;i++){if(rnd()>0.3)continue; let b=null; for(let j=0;j<nodes.length;j++){if(i===j||edges.some(e=>(e[0]===i&&e[1]===j)||(e[0]===j&&e[1]===i)))continue; const c=cost(nodes[i],nodes[j]); if(c<4000&&(!b||c<b.c))b={j,c};} if(b)edges.push([i,b.j]);}   // a few loops
 for(const [i,j] of edges){const A=nodes[i], B=nodes[j], big=A.big&&B.big;
  let pts=[[A.x,A.z],[B.x,B.z]];
  // detour round the test square if the straight line would cross it
  if(crossesInner(A,B)){let m=[(A.x+B.x)/2,(A.z+B.z)/2]; if(Math.hypot(...m)<50)m=[-(B.z-A.z),B.x-A.x]; const c=Math.max(Math.abs(m[0]),Math.abs(m[1]))||1; m=[m[0]*1600/c,m[1]*1600/c];
   const q1=[(A.x+m[0])/2,(A.z+m[1])/2], q2=[(B.x+m[0])/2,(B.z+m[1])/2], push=q=>{const c2=Math.max(Math.abs(q[0]),Math.abs(q[1])); return c2<1500?[q[0]*1500/c2,q[1]*1500/c2]:q;};
   pts=[[A.x,A.z],push(q1),m,push(q2),[B.x,B.z]];}
  for(let pass=0;pass<4;pass++){const np=[pts[0]]; for(let q=0;q<pts.length-1;q++){const a2=pts[q], b2=pts[q+1], L=Math.hypot(b2[0]-a2[0],b2[1]-a2[1]), nx=-(b2[1]-a2[1])/(L||1), nz=(b2[0]-a2[0])/(L||1), o=R(-0.12,0.12)*L;
    let m=[(a2[0]+b2[0])/2+nx*o,(a2[1]+b2[1])/2+nz*o]; if(Math.max(Math.abs(m[0]),Math.abs(m[1]))<1100)m=[(a2[0]+b2[0])/2,(a2[1]+b2[1])/2]; np.push(m,b2);} pts=np;}
  // Catmull-Rom smoothing, sampled every 15 m
  const sm=[]; for(let q=0;q<pts.length-1;q++){const p0=pts[Math.max(0,q-1)], p1=pts[q], p2=pts[q+1], p3=pts[Math.min(pts.length-1,q+2)], L=Math.hypot(p2[0]-p1[0],p2[1]-p1[1]), n=Math.max(1,Math.ceil(L/15));
   for(let t=0;t<n;t++){const u=t/n, u2=u*u, u3=u2*u; sm.push([0,1].map(c=>0.5*((2*p1[c])+(-p0[c]+p2[c])*u+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*u2+(-p0[c]+3*p1[c]-3*p2[c]+p3[c])*u3)));}}
  sm.push(pts[pts.length-1]); W.roads.push({pts:sm,w:big?9:6,surf:big?1:2});}
 // =========================== LOOK-UP GRIDS ===========================
 const padGrid=new Map(), PG=400, key=(i,j)=>i*100003+j;
 for(const p of W.pads){const ext=(p.shape==='rect'?Math.hypot(p.r.hu,p.r.hv):p.r)+p.fall, cx=p.shape==='rect'?p.r.cx:p.cx, cz=p.shape==='rect'?p.r.cz:p.cz;
  for(let i=Math.floor((cx-ext)/PG);i<=Math.floor((cx+ext)/PG);i++)for(let j=Math.floor((cz-ext)/PG);j<=Math.floor((cz+ext)/PG);j++){const k=key(i,j); if(!padGrid.has(k))padGrid.set(k,[]); padGrid.get(k).push(p);}}
 const segGrid=new Map(), SG=40;
 for(const r of W.roads)for(let q=0;q<r.pts.length-1;q++){const a=r.pts[q], b=r.pts[q+1], m=r.w/2+10, sg={a,b,r};
  for(let i=Math.floor((Math.min(a[0],b[0])-m)/SG);i<=Math.floor((Math.max(a[0],b[0])+m)/SG);i++)for(let j=Math.floor((Math.min(a[1],b[1])-m)/SG);j<=Math.floor((Math.max(a[1],b[1])+m)/SG);j++){const k=key(i,j); if(!segGrid.has(k))segGrid.set(k,[]); segGrid.get(k).push(sg);}}
 const obGrid=new Map(), OG=60;
 for(const o of W.obst){const e=Math.hypot(o.hu,o.hv); for(let i=Math.floor((o.cx-e)/OG);i<=Math.floor((o.cx+e)/OG);i++)for(let j=Math.floor((o.cz-e)/OG);j<=Math.floor((o.cz+e)/OG);j++){const k=key(i,j); if(!obGrid.has(k))obGrid.set(k,[]); obGrid.get(k).push(o);}}
 const padH=(x,z,h)=>{const L=padGrid.get(key(Math.floor(x/PG),Math.floor(z/PG))); if(!L)return h; for(const p of L){const d=p.shape==='rect'?sdRect(p.r,x,z):Math.hypot(x-p.cx,z-p.cz)-p.r; if(d>=p.fall)continue; const w=d<=0?0:sst(0,p.fall,d); h=p.h*(1-w)+h*w;} return h;};
 const nearRoad=(x,z)=>{const L=segGrid.get(key(Math.floor(x/SG),Math.floor(z/SG))); if(!L)return null; let best=null;
  for(const g of L){const ax=g.a[0], az=g.a[1], bx=g.b[0]-ax, bz=g.b[1]-az, l2=bx*bx+bz*bz||1, t=Math.max(0,Math.min(1,((x-ax)*bx+(z-az)*bz)/l2)), px=ax+bx*t, pz=az+bz*t, d=Math.hypot(x-px,z-pz);
   if(d<g.r.w/2+8&&(!best||d<best.d))best={d,px,pz,r:g.r};} return best;};
 // terrain height change: pads, then roads (flat across their width, following the ground along their length)
 W.padH=padH; W.nearRoad=nearRoad;
 W.mods=(x,z,h)=>{h=padH(x,z,h); const q=nearRoad(x,z); if(q){const hc=padH(q.px,q.pz,outer(q.px,q.pz)), hw=q.r.w/2; if(q.d<=hw)return hc; return hc+(h-hc)*sst(hw,hw+8,q.d);} return h;};
 W.surf=(x,z)=>{if(W.paved.some(r=>sdRect(r,x,z)<0))return 1; const q=nearRoad(x,z); if(q&&q.d<=q.r.w/2)return q.r.surf; return -1;};
 W.blocked=(x,z)=>{const q=nearRoad(x,z); if(q&&q.d<q.r.w/2+6)return true; const L=padGrid.get(key(Math.floor(x/PG),Math.floor(z/PG))); if(L)for(const p of L){const d=p.shape==='rect'?sdRect(p.r,x,z):Math.hypot(x-p.cx,z-p.cz)-p.r; if(d<25)return true;} return false;};
 W.obstNear=(x,z)=>obGrid.get(key(Math.floor(x/OG),Math.floor(z/OG)))||[];
 W.siteAt=(x,z)=>{let b=null; for(const s of W.sites){if(s.type==='gate')continue; const d=Math.hypot(x-s.x,z-s.z)-(s.type==='afb'?1800:s.rad+120); if(d<0&&(!b||d<b.d))b={d,s};} return b&&b.s;};
 // spawn in the biggest town on its main street
 {const t=W.sites.filter(s=>['city','town','village','outpost'].includes(s.type)).sort((p,q)=>({city:4,town:3,village:2,outpost:1}[q.type]-{city:4,town:3,village:2,outpost:1}[p.type]))[0];
  if(t){const st=W.roads.find(r=>r.street&&Math.hypot(r.pts[0][0]-t.x,r.pts[0][1]-t.z)<t.rad*1.5); if(st){const a=st.pts[0], b=st.pts[st.pts.length-1], m=[(a[0]*0.62+b[0]*0.38),(a[1]*0.62+b[1]*0.38)]; W.SPAWN.town=[m[0],m[1],Math.atan2(-(b[1]-a[1]),b[0]-a[0])]; W.townName=t.name;}}}
 return W;}
if(typeof module!=='undefined')module.exports={genWorld};
