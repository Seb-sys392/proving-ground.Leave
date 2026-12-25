
const $=id=>document.getElementById(id), TAU=Math.PI*2, DT=1/6000;
const S={car:'gt3',spawn:'circuit',cam:'chase',vol:70,abs:true,tc:true,auto:true,see:false,mouse:false,side:true};
try{Object.assign(S,JSON.parse(localStorage.getItem('provingground')||'{}'));}catch(e){}
if(opts.car)S.car=opts.car; const LIST=['gt3','vy','tt'].concat(opts.car&&!['gt3','vy','tt'].includes(opts.car)?[opts.car]:[]); if(!LIST.includes(S.car)||!DRIVE[S.car])S.car='gt3';
const MODE=opts.mode||'free', LOCK=MODE==='race';
const KIND=opts.kind||'car', RLIST=KIND==='bike'?Object.keys(BIKES):KIND==='plane'?Object.keys(PLANES):null; let RKEY=RLIST?(RLIST.includes(opts.ride)?opts.ride:RLIST[0]):null, ride=null, ride3=null;
if(KIND==='plane'&&!['runway','air','afb'].includes(S.spawn))S.spawn='runway'; if(MODE!=='free')S.spawn='circuit';
const CHID=MODE==='challenge'?opts.challenge:null; if(CHID){S.spawn=({bikejump:'jumps',xwind:'air',stagevy:'gravel',enduro:'gravel',drag400:'afb',jump:'jumps',wheelie:'afb',bikevmax:'afb',climb22:'afb'})[CHID]||(KIND==='plane'?'air':'afb');}
if(innerWidth<=760)S.side=false;   // small screens: the garage opens over the view only when asked
const save=()=>{try{localStorage.setItem('provingground',JSON.stringify({...S,car:['gt3','vy','tt'].includes(S.car)?S.car:'gt3'}));}catch(e){} hooks.onSettings&&hooks.onSettings({...S});};
const TODS=[{name:'midday',sun:[80,140,40],col:0xfff4e0,i:0.95,sky:0x9fb8cc,hemi:[0xdfefff,0x5a5040,0.75],exp:1.1},
 {name:'morning',sun:[150,60,-90],col:0xffe2c0,i:0.85,sky:0xb7c6d6,hemi:[0xe6eef8,0x5a5040,0.6],exp:1.05},
 {name:'golden hour',sun:[-160,38,70],col:0xffb070,i:1.0,sky:0xe3b48a,hemi:[0xffd7b0,0x4a3a30,0.5],exp:1.0},
 {name:'dusk',sun:[-170,12,40],col:0xff7a50,i:0.55,sky:0x6a6f8e,hemi:[0x9aa3c8,0x2a2630,0.45],exp:1.2},
 {name:'overcast',sun:[40,160,30],col:0xe8ecef,i:0.45,sky:0xaab3ba,hemi:[0xe9eef2,0x6a6660,1.05],exp:1.05},
 {name:'night',sun:[-60,120,-80],col:0x9fb4e0,i:0.17,sky:0x0a1020,hemi:[0x3a4a6a,0x0c0e12,0.34],exp:1.15}];
const isDark=()=>{const n=TODS[S.tod].name; return n==='night'||n==='dusk';};
if(!(S.tod>=0&&S.tod<TODS.length))S.tod=0; let SUNOFF=TODS[S.tod].sun;
function applyTOD(){if(!R)return; const t=TODS[S.tod]; SUNOFF=t.sun; R.sun.color.setHex(t.col); R.sun.intensity=t.i; R.scene.background.setHex(t.sky); if(R.scene.fog)R.scene.fog.color.setHex(t.sky); R.hemi.color.setHex(t.hemi[0]); R.hemi.groundColor.setHex(t.hemi[1]); R.hemi.intensity=t.hemi[2]; R.ren.toneMappingExposure=t.exp; if(R.env===undefined)R.env=R.scene.environment; R.scene.environment=t.name==='night'?null:R.env; nightApply();}
const NOTES={gt3:'Rear-engined, 375 kW flat-six to 9000 rpm, 7-speed, limited-slip differential, double wishbones in front and multi-link at the rear.',
 vy:'3.8 V6 pushrod, 152 kW, 4-speed, open differential, MacPherson struts and a semi-trailing-arm rear on soft twin-tube dampers.',
 tt:'Race V8 about 640 kW, 3-speed, locked rear axle, 26 in and 33 in of travel on five-tube King bypass shocks with check valves.'};
// world seed: kept between visits in free play (N makes a new world, ?seed= picks one); races and trials always use seed 1
const QS=(()=>{try{return new URLSearchParams(location.search);}catch(e){return null;}})();
if(MODE==='free'){const qs=QS&&QS.get('seed'); if(qs)S.seed=(+qs>>>0)||1; if(!S.seed)S.seed=1+Math.floor(Math.random()*999999); save();}
const SEED=MODE==='free'?S.seed:1;
const T=createTerrain({seed:SEED});
// ---------- three.js scene ----------
let R=null;
try{
 const cv=$('gl'), ren=new THREE.WebGLRenderer({canvas:cv,antialias:true}); ren.setPixelRatio(S.gfx==='low'?1:Math.min(2,devicePixelRatio||1)); ren.shadowMap.enabled=S.gfx!=='low'; ren.shadowMap.type=THREE.PCFSoftShadowMap;
 const scene=new THREE.Scene(); scene.background=new THREE.Color(0x9fb8cc); scene.fog=new THREE.Fog(0x9fb8cc,250,1500);
 const cam=new THREE.PerspectiveCamera(60,1,0.05,3000);
 const hemi=new THREE.HemisphereLight(0xdfefff,0x5a5040,0.75); scene.add(hemi);
 const sun=new THREE.DirectionalLight(0xfff4e0,0.95); sun.position.set(80,140,40); sun.castShadow=S.gfx!=='low'; sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:1,far:400}); sun.shadow.bias=-0.0004; sun.shadow.normalBias=0.035;   // no shadow acne stripes
 scene.add(sun); scene.add(sun.target);
 try{scene.environment=makeEnvironment(ren);}catch(e){}
 ren.outputColorSpace=THREE.SRGBColorSpace; if('useLegacyLights' in ren)ren.useLegacyLights=true; ren.toneMapping=THREE.ACESFilmicToneMapping; ren.toneMappingExposure=1.1;

 R={ren,scene,cam,sun,hemi}; applyTOD();
}catch(e){R=null;}
if(!R){$('start').querySelector('p').textContent='The 3D view could not start: this browser has no WebGL, or the 3D library did not load.';}
// ---------- terrain meshes ----------

// ---------- circuit surface: textured asphalt, edge lines, raised corner kerbs, start line ----------
function canvasTex(w,h,draw,rep){const cv=document.createElement('canvas'); cv.width=w; cv.height=h; draw(cv.getContext('2d'),w,h); const t=new THREE.CanvasTexture(cv);
 t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=R.ren.capabilities.getMaxAnisotropy(); if(rep)t.repeat.set(rep[0],rep[1]); return t;}
function buildCircuit(sc){const t=T.trk, m=t.m, ds=t.ds;
 const rnd=(()=>{let q=7;return()=>{q=(q*1664525+1013904223)>>>0;return q/4294967296;};})();
 // asphalt: fine aggregate, a few darker patches, faint rubber in the middle
 const asphalt=canvasTex(512,512,(x,w,h)=>{x.fillStyle='#34363a'; x.fillRect(0,0,w,h);
  for(let i=0;i<30000;i++){const v=44+rnd()*22|0; x.fillStyle=`rgb(${v},${v},${v+3})`; x.fillRect(rnd()*w,rnd()*h,1,1);}
  for(let i=0;i<10;i++){const g=x.createRadialGradient(rnd()*w,rnd()*h,0,0,0,0); x.globalAlpha=0.06; x.fillStyle='#202224'; x.beginPath(); x.ellipse(rnd()*w,rnd()*h,30+rnd()*70,20+rnd()*40,rnd()*3,0,7); x.fill();} x.globalAlpha=1;});
 asphalt.repeat.set(1,1);
 // kerb: one red and one white block per repeat, sharp joints, worn tyre marks near the inner edge
 const kerbT=canvasTex(512,128,(x,w,h)=>{x.fillStyle='#c4231d'; x.fillRect(0,0,w/2,h); x.fillStyle='#ecebe6'; x.fillRect(w/2,0,w/2,h);
  x.fillStyle='rgba(0,0,0,0.35)'; x.fillRect(0,0,2,h); x.fillRect(w/2-1,0,2,h);
  const g=x.createLinearGradient(0,0,0,h); g.addColorStop(0,'rgba(20,20,22,0.45)'); g.addColorStop(0.35,'rgba(20,20,22,0.12)'); g.addColorStop(1,'rgba(20,20,22,0)'); x.fillStyle=g; x.fillRect(0,0,w,h);
  for(let i=0;i<2500;i++){x.fillStyle=`rgba(0,0,0,${rnd()*0.12})`; x.fillRect(rnd()*w,rnd()*h,1,1);}});
 const matA=new THREE.MeshStandardMaterial({map:asphalt,roughness:0.92,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
 const matL=new THREE.MeshStandardMaterial({color:0xf2f2ee,roughness:0.6,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8});
 const matK=new THREE.MeshStandardMaterial({map:kerbT,roughness:0.55,metalness:0,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-12});
 // generic strip along the loop: columns are [offset, height(k,o)], u along the track, v across
 const strip=(ks,ke,cols,lift,uLen,vOf,mat,closed)=>{const n=ke-ks+1, C=cols.length, P=new Float32Array(n*C*3), UV=new Float32Array(n*C*2), I=[];
  for(let a=0;a<n;a++){const k=(ks+a)%m; for(let c=0;c<C;c++){const [o,hf]=cols[c], x=t.X[k]+t.nx[k]*o, z=t.Z[k]+t.nz[k]*o, q=a*C+c;
   P[q*3]=x; P[q*3+1]=T.base(x,z)+lift+(hf?hf(k,o):0); P[q*3+2]=z; UV[q*2]=(ks+a)*ds/uLen; UV[q*2+1]=vOf(o,c);}}
  for(let a=0;a<n-1;a++)for(let c=0;c<C-1;c++){const p=a*C+c,q=p+1,r=p+C,s2=r+1; I.push(p,q,r,q,s2,r);}
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(P,3)); g.setAttribute('uv',new THREE.BufferAttribute(UV,2)); g.setIndex(I); g.computeVertexNormals();
  const me=new THREE.Mesh(g,mat); me.receiveShadow=true; sc.add(me); return me;};
 // asphalt over the whole loop (one extra row closes it)
 const acols=[-6.05,-3,0,3,6.05].map(o=>[o,null]); strip(0,m,acols,0.03,8,(o)=>o/8,matA);
 // white edge lines both sides
 for(const sd of [-1,1])strip(0,m,[[sd*5.72,null],[sd*5.92,null]],0.034,1,(o,c)=>c,matL);
 // kerbs: each run, both sides, cross-section from the terrain profile scaled by the end ramp
 const KP=T.KP; let k0=-1;
 for(let a=0;a<=m;a++){const k=a%m, on=t.kerb[k]>0&&a<m; if(on&&k0<0)k0=a; if(!on&&k0>=0){const ke=a;   // [k0, ke]
   for(const sd of [-1,1]){const cols=KP.map(([o])=>[sd*o,(kk,oo)=>t.kerb[kk]*T.kerbH(oo)]); if(sd<0)cols.reverse(); strip(Math.max(0,k0-1),ke,cols,0.03,2.0,(o)=>1-(Math.abs(o)-6)/1.6,matK);}
   k0=-1;}}
 // start / finish: a white line and a chequered band across the track
 const chk=canvasTex(32,256,(x,w,h)=>{for(let i=0;i<2;i++)for(let j=0;j<16;j++){x.fillStyle=(i+j)%2?'#111':'#f4f4f4'; x.fillRect(i*16,j*16,16,16);}});
 const kS=t.kStart; strip(kS,kS+3,[[-6,null],[6,null]],0.036,1.5,(o)=>(o+6)/12,new THREE.MeshStandardMaterial({map:chk,roughness:0.6,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8}));
 // grid boxes behind the line
 for(let g=1;g<=6;g++){const k=kS-Math.round(g*16/ds), sd=g%2?-1:1; strip(k,k+1,[[sd*1.2,null],[sd*4.4,null]],0.035,1,(o,c)=>c,matL);
  strip(k-8,k,[[sd*4.25,null],[sd*4.4,null]],0.035,1,(o,c)=>c,matL);}
}
function buildWorld(){const sc=R.scene, step=2, N=Math.floor((T.N-1)/step)+1;
 // ground: every 4 m, coloured by surface
 const pos=new Float32Array(N*N*3), col=new Float32Array(N*N*3), idx=[];
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const gi=i*step,gj=j*step,x=T.S0+gi*T.D,z=T.S0+gj*T.D,k=(j*N+i)*3; pos[k]=x;pos[k+1]=T.H[gj*T.N+gi]-0.05;pos[k+2]=z;
  let s=T.SF[gj*T.N+gi]; const rw=Math.abs(x-930)<15.5&&z>-982&&z<982; if(!rw&&(s===1||s===4))s=0; const ax=Math.abs(x-930); const c=rw&&(ax>13&&ax<14.6||ax<2.1&&((z+980)%40)<20)?[0.85,0.85,0.82]:T.SURF[s].col, v=0.92+0.16*((Math.sin(x*0.37)*Math.cos(z*0.29)+1)/2); col[k]=c[0]*v;col[k+1]=c[1]*v;col[k+2]=c[2]*v;}
 for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){const a=j*N+i,b=a+1,c=a+N,d=c+1;idx.push(a,c,b,b,c,d);}
 const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setAttribute('color',new THREE.BufferAttribute(col,3)); g.setIndex(idx); g.computeVertexNormals();
 const ground=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true})); ground.receiveShadow=true; sc.add(ground);
 // the wider world: one coarse mesh (50 m) around the detailed 2 km square, and a skirt under the square's edge to hide seams
 const groundCol=(x,z,h)=>{const dw=T.deserty(x,z), snow=Math.min(1,Math.max(0,(h-520)/120)), rockF=Math.min(1,Math.max(0,(h-300)/150)), gr=T.SURF[0].col, sa=T.SURF[3].col, v=0.9+0.2*((Math.sin(x*0.013)*Math.cos(z*0.011)+1)/2);
  let c=[gr[0]*(1-dw)+sa[0]*dw,gr[1]*(1-dw)+sa[1]*dw,gr[2]*(1-dw)+sa[2]*dw]; c=c.map((q,n)=>q*(1-rockF)+[0.42,0.4,0.38][n]*rockF); c=c.map(q=>q*(1-snow)+0.95*snow); return c.map(q=>q*v);};
 const patches=[]; if(T.W){for(const p of T.W.pads){let x0,x1,z0,z1; if(p.shape==='rect'){const e=p.fall+10, cs=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([i,j])=>[p.r.cx+i*p.r.hu*p.r.c-j*p.r.hv*p.r.s,p.r.cz+i*p.r.hu*p.r.s+j*p.r.hv*p.r.c]); x0=Math.min(...cs.map(c=>c[0]))-e; x1=Math.max(...cs.map(c=>c[0]))+e; z0=Math.min(...cs.map(c=>c[1]))-e; z1=Math.max(...cs.map(c=>c[1]))+e;}
   else {const e=p.r+p.fall+10; x0=p.cx-e; x1=p.cx+e; z0=p.cz-e; z1=p.cz+e;}
   patches.push([Math.floor(x0/50)*50,Math.ceil(x1/50)*50,Math.floor(z0/50)*50,Math.ceil(z1/50)*50]);}
  for(let changed=true;changed;){changed=false; for(let i=0;i<patches.length&&!changed;i++)for(let j=i+1;j<patches.length;j++){const a=patches[i], b=patches[j]; if(a[0]<=b[1]&&b[0]<=a[1]&&a[2]<=b[3]&&b[2]<=a[3]){patches[i]=[Math.min(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.max(a[3],b[3])]; patches.splice(j,1); changed=true; break;}}}}
 const inPatch=(x0,x1,z0,z1)=>patches.some(p=>x0>=p[0]&&x1<=p[1]&&z0>=p[2]&&z1<=p[3]);
 {const E=T.EXT, st=50, M=Math.round(2*E/st)+1, op=new Float32Array(M*M*3), oc=new Float32Array(M*M*3), oi=[];
  for(let j=0;j<M;j++)for(let i=0;i<M;i++){const x=-E+i*st, z=-E+j*st, k=(j*M+i)*3, h=T.base(x,z); op[k]=x; op[k+1]=h-0.3; op[k+2]=z;
   const dw=T.deserty(x,z), snow=Math.min(1,Math.max(0,(h-520)/120)), rockF=Math.min(1,Math.max(0,(h-300)/150)), gr=T.SURF[0].col, sa=T.SURF[3].col, v=0.9+0.2*((Math.sin(x*0.013)*Math.cos(z*0.011)+1)/2);
   let c=[gr[0]*(1-dw)+sa[0]*dw,gr[1]*(1-dw)+sa[1]*dw,gr[2]*(1-dw)+sa[2]*dw]; c=c.map((q,n)=>q*(1-rockF)+[0.42,0.4,0.38][n]*rockF); c=c.map(q=>q*(1-snow)+0.95*snow);
   oc[k]=c[0]*v; oc[k+1]=c[1]*v; oc[k+2]=c[2]*v;}
  for(let j=0;j<M-1;j++)for(let i=0;i<M-1;i++){const x0=-E+i*st, z0=-E+j*st; if(x0>=-1000&&x0+st<=1000&&z0>=-1000&&z0+st<=1000)continue; if(inPatch(x0,x0+st,z0,z0+st))continue; const a=j*M+i,b=a+1,c=a+M,d=c+1; oi.push(a,c,b,b,c,d);}
  const og=new THREE.BufferGeometry(); og.setAttribute('position',new THREE.BufferAttribute(op,3)); og.setAttribute('color',new THREE.BufferAttribute(oc,3)); og.setIndex(oi); og.computeVertexNormals();
  const om=new THREE.Mesh(og,new THREE.MeshLambertMaterial({vertexColors:true})); om.receiveShadow=true; sc.add(om);
  const sp=[], scl=[], si=[]; const edgeP=[]; for(let t=-1000;t<1000;t+=4)edgeP.push([t,-1000]); for(let t=-1000;t<1000;t+=4)edgeP.push([1000,t]); for(let t=1000;t>-1000;t-=4)edgeP.push([t,1000]); for(let t=1000;t>-1000;t-=4)edgeP.push([-1000,t]);
  edgeP.forEach(([x,z],n)=>{const h=T.base(x,z), c=T.SURF[x>440?3:0].col; sp.push(x,h-0.05,z,x,h-25,z); scl.push(...c,...c); const m=edgeP.length, a=2*n, b=2*((n+1)%m); si.push(a,a+1,b,b,a+1,b+1);});
  const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.Float32BufferAttribute(sp,3)); sg.setAttribute('color',new THREE.Float32BufferAttribute(scl,3)); sg.setIndex(si); sg.computeVertexNormals();
  sc.add(new THREE.Mesh(sg,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));}
 if(T.W)buildGenWorld(sc,patches,groundCol);
 // ribbons: circuit (asphalt, centre line, kerbs) and gravel stage
 const ribbon=(path,closed,w0,w1,colorAt,lift)=>{const n=path.length, m=closed?n+1:n, P=new Float32Array(m*2*3), Cl=new Float32Array(m*2*3), I=[];
  for(let k=0;k<m;k++){const a=path[k%n], b=path[(k+1)%n]||path[k-1], dir=closed||k<n-1?[b[0]-a[0],b[1]-a[1]]:[a[0]-path[k-1][0],a[1]-path[k-1][1]], L=Math.hypot(dir[0],dir[1])||1, nx=-dir[1]/L, nz=dir[0]/L;
   for(let s=0;s<2;s++){const o=s?w1:w0, x=a[0]+nx*o, z=a[1]+nz*o, q=(k*2+s)*3; P[q]=x;P[q+1]=T.height(x,z)+lift;P[q+2]=z; const c=colorAt(k); Cl[q]=c[0];Cl[q+1]=c[1];Cl[q+2]=c[2];}}
  for(let k=0;k<m-1;k++){const a=k*2,b=a+1,c=a+2,d=a+3;I.push(a,c,b,b,c,d);}
  const gg=new THREE.BufferGeometry(); gg.setAttribute('position',new THREE.BufferAttribute(P,3)); gg.setAttribute('color',new THREE.BufferAttribute(Cl,3)); gg.setIndex(I); gg.computeVertexNormals();
  const me=new THREE.Mesh(gg,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4})); me.receiveShadow=true; sc.add(me);};
 buildCircuit(sc);
 ribbon(T.grav,false,-4.5,4.5,()=>[0.58,0.53,0.44],0.04);
 // skid pad with painted circles and cones
 const pad=new THREE.Mesh(new THREE.CircleGeometry(105,96),new THREE.MeshLambertMaterial({color:0x44474c})); pad.rotation.x=-Math.PI/2; pad.position.set(-120,0.02,60); pad.receiveShadow=true; sc.add(pad);
 for(const r of [30,60,90]){const ring=new THREE.Mesh(new THREE.RingGeometry(r-0.12,r+0.12,128),new THREE.MeshBasicMaterial({color:0xe8e8e8}));ring.rotation.x=-Math.PI/2;ring.position.set(-120,0.03,60);sc.add(ring);}
 const coneG=new THREE.ConeGeometry(0.18,0.5,12), coneM=new THREE.MeshLambertMaterial({color:0xff6a13}), cones=new THREE.InstancedMesh(coneG,coneM,72), mm=new THREE.Matrix4();
 for(let k=0;k<72;k++){const a=k/72*TAU;mm.makeTranslation(-120+Math.cos(a)*104,0.25,60+Math.sin(a)*104);cones.setMatrixAt(k,mm);} sc.add(cones);
 // desert detail meshes (whoops, jumps, washboard) at fine spacing so the shapes under the tyres are visible
 const zone=(Z,dx,dz)=>{const nx=Math.round((Z.x1-Z.x0)/dx)+1, nz=Math.round((Z.z1-Z.z0)/dz)+1, P=new Float32Array(nx*nz*3), I=[];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const x=Z.x0+i*dx,z=Z.z0+j*dz,q=(j*nx+i)*3;P[q]=x;P[q+1]=T.height(x,z)+0.01;P[q+2]=z;}
  for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i,b=a+1,c=a+nx,d=c+1;I.push(a,c,b,b,c,d);}
  const gg=new THREE.BufferGeometry(); gg.setAttribute('position',new THREE.BufferAttribute(P,3)); gg.setIndex(I); gg.computeVertexNormals();
  const me=new THREE.Mesh(gg,new THREE.MeshLambertMaterial({color:0xc9a978})); me.receiveShadow=true; sc.add(me);};
 zone(T.Z.whoops,1.5,0.4); zone(T.Z.jumps,1.5,0.4); zone(T.Z.wash,2,0.15);
 const rockG=new THREE.DodecahedronGeometry(1,0), rocks=new THREE.InstancedMesh(rockG,new THREE.MeshLambertMaterial({color:0x8a7c6a}),T.rk.length), q=new THREE.Quaternion(), sc3=new THREE.Vector3(), p3=new THREE.Vector3();
 T.rk.forEach((r,k)=>{p3.set(r[0],T.base(r[0],r[1])+r[3]*0.35,r[1]);sc3.set(r[2]*0.9,r[3],r[2]*0.9);q.setFromAxisAngle(new THREE.Vector3(0,1,0),k);mm.compose(p3,q,sc3);rocks.setMatrixAt(k,mm);}); rocks.castShadow=true; sc.add(rocks);
 // trees (the same ones the physics can hit)
 const trunkG=new THREE.CylinderGeometry(0.22,0.3,2,8), crownG=new THREE.ConeGeometry(1.8,5,9), nT=T.trees.length, trunks=new THREE.InstancedMesh(trunkG,new THREE.MeshLambertMaterial({color:0x5b4030}),nT), crowns=new THREE.InstancedMesh(crownG,new THREE.MeshLambertMaterial({color:0x2f5a33}),nT);
 let k=0; for(const [x,z,sz] of T.trees){const h=T.base(x,z); mm.compose(p3.set(x,h+1*sz,z),q.set(0,0,0,1),sc3.set(sz,sz,sz)); trunks.setMatrixAt(k,mm); mm.compose(p3.set(x,h+4*sz,z),q,sc3); crowns.setMatrixAt(k,mm); k++;}
 trunks.count=crowns.count=k; crowns.castShadow=true; sc.add(trunks); sc.add(crowns);
}
function linearize(obj){obj.traverse(o=>{const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[]; for(const m of ms){if(m.__lin)continue; m.__lin=1; if(m.color&&!m.map)m.color.convertSRGBToLinear(); if(m.emissive)m.emissive.convertSRGBToLinear(); if(m.map)m.map.colorSpace=THREE.SRGBColorSpace;}
 const g=o.geometry; if(g&&g.attributes&&g.attributes.color&&!g.__lin){g.__lin=1;const a=g.attributes.color.array;for(let i=0;i<a.length;i++)a[i]=Math.pow(a[i],2.2);g.attributes.color.needsUpdate=true;}});}
if(R){buildWorld(); linearize(R.scene); R.scene.background.convertSRGBToLinear(); R.scene.fog.color.convertSRGBToLinear();}
// ---------- vehicle ----------
let veh=null, car3=null;
function gridSpawn(g){const t=T.trk, k=t.kStart-Math.round((g+1)*16/t.ds), o=(g%2?2.8:-2.8), x=t.X[k]+t.nx[k]*o, z=t.Z[k]+t.nz[k]*o, b=k+4; return [x,z,Math.atan2(-(t.Z[b]-t.Z[k]),t.X[b]-t.X[k])];}
function rideProxy(k){return {ride:k,kind:KIND,car:k.car,ctl:k.ctl,E:k.E,dt0:{engine:k.E.key},shocks:[],C:[],axles:[],events:[],
 get p(){return k.p}, get q(){return k.q}, get v(){return k.vel||[0,0,0]}, get t(){return k.t}, get speed(){return KIND==='bike'?k.v:k.speed}, get gear(){return k.gear}, get delta(){return k.delta||0}, get crash(){return k.crash}};}
function spawnRide(where){if(car3&&R)R.scene.remove(car3.root);
 if(KIND==='plane'){const air=(where||S.spawn)==='air', sp=air?[-120,60,0.6]:((where||S.spawn)==='afb'&&T.SPAWN.afb?T.SPAWN.afb:T.SPAWN.runway); ride=createPlane(RKEY,T,[sp[0],0,sp[1]],sp[2],air); ride.wind=windVec(); if(R){ride3=plane3D(ride);}}
 else{const sp=T.SPAWN[where||S.spawn]||T.SPAWN.circuit; ride=createBike(RKEY,T,[sp[0],0,sp[1]],sp[2]); ride.aw=S.tc!==false; if(R){ride3=bike3D(ride);}}
 veh=rideProxy(ride); if(R){car3={root:ride3.root,update:(v,dt)=>ride3.update(ride,dt),setSee:on=>ride3.setSee&&ride3.setSee(on)}; if(ride3.setSee)ride3.setSee(S.see); linearize(car3.root); R.scene.add(car3.root); softInit();} camList(); syncCam(); if(SP.el)sysPanel(false); sysCard();
 $('carName').textContent=ride.car.name.replace(/\s*\(.*\)/,''); $('carNote').textContent=(KIND==='plane'?PLANE_NOTE+` Rotate at about ${ride.P.vr} m/s (${Math.round(ride.P.vr/0.5144)} kn).`+(S.invPitch?' Pitch is swapped (W pulls up).':''):BIKE_NOTE); camSnap=true; sendCfg(); hooks.onSpawn&&hooks.onSpawn(RKEY);}
const BIKE_NOTE='A/D lean, W throttle, S brakes, Space rear brake, E/Q shift. Watch the steering angle: to lean into a turn the bike first steers the other way (countersteer).';
const PLANE_NOTE='Fighters: T thrust vectoring, L fly-by-wire limiter. M shows the world map. K sets the jet warnings (loud, normal, off). Shift / Ctrl throttle, W/S or arrows pitch (S pulls up; I swaps it), A/D roll, Q/E rudder, F flaps, G gear, B brakes, X afterburner (jets with reheat). Lift off near the rotate speed shown here.';
function spawn(where){if(KIND!=='car')return spawnRide(where); const sp=MODE==='challenge'?T.SPAWN[S.spawn]:MODE!=='free'?gridSpawn(opts.grid||0):T.SPAWN[where||S.spawn]; if(car3&&R)R.scene.remove(car3.root);
 veh=createVehicle(S.car,T,[sp[0],0,sp[1]],sp[2],{abs:S.abs,tc:S.tc}); veh.auto=S.auto; placeVehicle(veh,[sp[0],0,sp[1]],sp[2]);
 if(R){car3=makeCar3D(CARS[S.car],veh,{see:S.see,main:true}); linearize(car3.root); R.scene.add(car3.root); softInit();} camList(); {const b=DETAILS[S.car]; if(b)Object.assign(bayO,b.bayO);} syncCam(); if(SP.el)sysPanel(SP.on&&!!veh.sys); SP.nl=0; sysCard();
 $('carName').textContent=CARS[S.car].name.replace(/\s*\(.*\)/,''); $('carNote').textContent=NOTES[S.car]||opts.note||''; camSnap=true; sendCfg(); resetLog(); lapReset(); hooks.onSpawn&&hooks.onSpawn(S.car);}
function recover(){if(!veh)return; if(CHID){chReset(); return;} if(ride){if(KIND==='bike'){Object.assign(ride,{crash:null,phi:0,dphi:0,th:0,dth:0,v:0,delta:0,air:false}); ride.y=T.height(ride.x,ride.z);} else {const p=ride.p.slice(); spawnRide('air'); ride.p=[p[0],Math.max(p[1],T.height(p[0],p[2])+400),p[2]];} camSnap=true; return;} const e=qrot(veh.q,[1,0,0]); placeVehicle(veh,[veh.p[0],0,veh.p[2]],Math.atan2(-e[2],e[0])); camSnap=true;}
// ---------- controls ----------
const keys=new Set(); let thr=0,brk=0,steer=0,hand=0, mouseX=0.5, padPrev={};
addEventListener('keydown',e=>{if(['INPUT','SELECT'].includes(e.target.tagName))return; keys.add(e.code);
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
 if(e.repeat)return; if(e.code==='KeyE')veh&&(veh.ctl.up=1); if(e.code==='KeyQ')veh&&(veh.ctl.dn=1); if(e.code==='KeyC')cycleCam(); if(sysOn()){if(e.code==='KeyI')sysPanel(); if(e.code==='KeyB')bonnetKey(); if(e.code==='KeyX')sysKey(veh.sys);} if(e.code==='KeyR')recover(); if(e.code==='KeyT'&&ride&&ride.P.tvc){ride.tvcOn=!(ride.tvcOn||(ride.tvcOn!==false&&ride.P.tvc.on)); const n=$('carNote'); if(n)n.textContent=ride.P.tvc.name+(ride.tvcOn?' on':' off')+' (T)'; return;}
 if(e.code==='KeyL'&&ride&&ride.P.fbw){ride.fbw=ride.fbw===false; const n=$('carNote'); if(n)n.textContent='Fly-by-wire limiter '+(ride.fbw===false?'OFF: you can pull past the AoA and g limits':'on')+' (L)'; return;}
 if(e.code==='KeyO'){S.tod=(S.tod+1)%TODS.length; save(); applyTOD(); window.__todSync&&window.__todSync(); return;}
 if(e.code==='KeyH'){helpEl.style.display=helpEl.style.display==='none'?'block':'none'; return;}
 if(e.code==='KeyP'&&$('start').hidden){setPause(!PAUSED); return;}
 if(e.code==='KeyK'&&KIND==='plane'){S.warn=WMODE[(WMODE.indexOf(S.warn)+1)%3]; save(); const n=$('carNote'); if(n)n.textContent='Warnings: '+S.warn+' (K changes it)'; return;}
 if(e.code==='KeyM'&&T.W){mapOn=mapOn?false:{f:-1}; wmapC.style.display=mapOn?'block':'none'; if(mapOn)drawWorldMap(); return;}
 if(e.code==='KeyN'&&MODE==='free'){S.seed=1+Math.floor(Math.random()*999999); save(); try{const u=new URL(location.href); u.searchParams.delete('seed'); location.replace(u.toString());}catch(er){location.reload();} return;}
 if(e.code==='KeyV'&&CHID)return;
 if(e.code==='KeyV'&&RLIST){RKEY=RLIST[(RLIST.indexOf(RKEY)+1)%RLIST.length];$('car').value=RKEY;spawn();return;} if(e.code==='KeyF'&&ride&&KIND==='plane')ride.ctl.flaps=!ride.ctl.flaps; if(e.code==='KeyG'&&ride&&KIND==='plane'){if(ride.onGround&&ride.ctl.gearDn)say('Weight on wheels: the gear stays down'); else ride.ctl.gearDn=ride.ctl.gearDn?0:1;} if(e.code==='KeyX'&&ride&&ride.jet)ride.ab=!ride.ab; if(e.code==='KeyI'&&KIND==='plane'){S.invPitch=!S.invPitch;save();} if(e.code==='KeyV'&&!LOCK){const L=LIST;S.car=L[(L.indexOf(S.car)+1)%L.length];$('car').value=S.car;save();spawn();}});
addEventListener('keyup',e=>keys.delete(e.code)); addEventListener('blur',()=>keys.clear());
$('gl').addEventListener('pointermove',e=>{const r=$('gl').getBoundingClientRect();mouseX=(e.clientX-r.left)/r.width;});
// touch flying: drag anywhere on the view as a stick (down pulls the nose up); the right-hand buttons set the throttle
const tstick={on:false,x:0,y:0,x0:0,y0:0};
if(KIND==='plane'){const gl=$('gl'); if(gl){gl.style.touchAction='none'; gl.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return; tstick.on=true; tstick.x0=e.clientX; tstick.y0=e.clientY; tstick.x=tstick.y=0;});
 gl.addEventListener('pointermove',e=>{if(!tstick.on||e.pointerType!=='touch')return; tstick.x=Math.max(-1,Math.min(1,(e.clientX-tstick.x0)/90)); tstick.y=Math.max(-1,Math.min(1,(e.clientY-tstick.y0)/90));});
 for(const ev of ['pointerup','pointercancel'])gl.addEventListener(ev,e=>{if(e.pointerType==='touch'){tstick.on=false; tstick.x=tstick.y=0;}});}
 if($('tG'))$('tG').textContent='Thr +'; if($('tB'))$('tB').textContent='Thr −';}
// touch buttons for the aircraft switches (gear, flaps, afterburner): small round buttons above the throttle buttons
if(KIND==='plane'&&$('touch')){const mk=(lab,right,fn)=>{const b=document.createElement('button'); b.textContent=lab; b.style.cssText=`right:${right}px;bottom:104px;width:58px;height:58px;font:600 13px Inter,system-ui`; b.addEventListener('pointerdown',e=>{e.preventDefault(); if(ride)fn();}); $('touch').appendChild(b);};
 mk('Gear',16,()=>{if(!(ride.onGround&&ride.ctl.gearDn))ride.ctl.gearDn=ride.ctl.gearDn?0:1;}); mk('Flaps',84,()=>{ride.ctl.flaps=!ride.ctl.flaps;}); mk('AB',152,()=>{if(ride.jet)ride.ab=!ride.ab;});}
const touch={L:0,R:0,B:0,G:0}; for(const [id,k] of [['tL','L'],['tR','R'],['tB','B'],['tG','G']]){const b=$(id);b.addEventListener('pointerdown',e=>{touch[k]=1;try{b.setPointerCapture(e.pointerId)}catch(_){}});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>touch[k]=0);b.addEventListener('contextmenu',e=>e.preventDefault());}
function inputs(dt){
 let tT=(keys.has('KeyW')||keys.has('ArrowUp')||touch.G)?1:0, bT=(keys.has('KeyS')||keys.has('ArrowDown')||touch.B)?1:0, sT=((keys.has('KeyD')||keys.has('ArrowRight')||touch.R)?1:0)-((keys.has('KeyA')||keys.has('ArrowLeft')||touch.L)?1:0);
 let h=keys.has('Space')?1:0, analog=false;
 const gp=(navigator.getGamepads?[...navigator.getGamepads()].find(g=>g&&g.connected):null);
 if(gp){const ax=gp.axes[0]||0, dz=Math.abs(ax)<0.06?0:(ax-Math.sign(ax)*0.06)/0.94; const bt=i=>gp.buttons[i]?(gp.buttons[i].value||(gp.buttons[i].pressed?1:0)):0;
  if(Math.abs(dz)>0||bt(7)>0.02||bt(6)>0.02){sT=Math.sign(dz)*Math.pow(Math.abs(dz),1.6);tT=Math.max(tT,bt(7));bT=Math.max(bT,bt(6));analog=true;}
  if(bt(0)>0.5)h=1; const edge=(i,f)=>{const p=bt(i)>0.5;if(p&&!padPrev[i])f();padPrev[i]=p;}; edge(5,()=>veh.ctl.up=1); edge(4,()=>veh.ctl.dn=1); edge(3,cycleCam); edge(1,recover);}
 if(S.mouse&&!analog){sT=Math.max(-1,Math.min(1,(mouseX-0.5)*2.4));analog=true;}
 // keyboard: pedals ramp in, steering moves at a steady rate and self-centres faster
 thr+=Math.max(-dt*8,Math.min(dt*(analog?20:5),tT-thr)); brk+=Math.max(-dt*10,Math.min(dt*(analog?20:7),bT-brk));
 if(analog)steer=sT; else steer+=Math.max(-dt*(sT===0||Math.sign(sT)!==Math.sign(steer)?4:1.8),Math.min(dt*(sT===0||Math.sign(sT)!==Math.sign(steer)?4:1.8),sT-steer));
 if(ride){rideInputs(dt,tT,bT,sT,h,analog,gp); return;}
 hand=h; const k=veh.ctl; k.thr=veh.gear===-1?brk:thr; k.brk=veh.gear===-1?thr:brk; k.steer=steer; k.hand=hand; if(frozen){k.thr=0;k.brk=1;k.hand=1;}}
function rideInputs(dt,tT,bT,sT,h,analog,gp){const k=ride.ctl;
 if(KIND==='bike'){thr+=Math.max(-dt*8,Math.min(dt*(analog?20:5),tT-thr)); brk+=Math.max(-dt*10,Math.min(dt*(analog?20:6),bT-brk));
  steer=analog?sT:steer+Math.max(-dt*6,Math.min(dt*6,sT-steer)); k.thr=thr; k.brk=brk; k.steer=steer; k.hand=h; return;}
 // plane: pitch on W/S or arrows (S and down pull the nose up), roll A/D, rudder Q/E, throttle Shift/Ctrl, brakes B/Space
 let pitch=((keys.has('KeyS')||keys.has('ArrowDown'))?1:0)-((keys.has('KeyW')||keys.has('ArrowUp'))?1:0), roll=((keys.has('KeyD')||keys.has('ArrowRight')||touch.R)?1:0)-((keys.has('KeyA')||keys.has('ArrowLeft')||touch.L)?1:0);
 let yaw=(keys.has('KeyE')?1:0)-(keys.has('KeyQ')?1:0), lev=(keys.has('ShiftLeft')||keys.has('ShiftRight')||touch.G?1:0)-(keys.has('ControlLeft')||keys.has('ControlRight')||touch.B?1:0);
 if(gp){const ax=i=>{const v=gp.axes[i]||0;return Math.abs(v)<0.08?0:v;}, bt=i=>gp.buttons[i]?(gp.buttons[i].value||(gp.buttons[i].pressed?1:0)):0;
  if(ax(0)||ax(1)){roll=ax(0); pitch=ax(1);} if(bt(5)>0.5)yaw=1; if(bt(4)>0.5)yaw=-1; lev+=bt(7)-bt(6);}
 if(tstick.on){roll=tstick.x; pitch=tstick.y;}
 const sm=(cur,t,r)=>cur+Math.max(-r*dt,Math.min(r*dt,t-cur));
 if(S.invPitch)pitch=-pitch; k.pitch=sm(k.pitch,pitch,3); k.roll=sm(k.roll,roll,4); k.yaw=sm(k.yaw,yaw,3); ride.lever=Math.max(0,Math.min(1,ride.lever+lev*0.5*dt)); k.brk=(keys.has('KeyB')||keys.has('Space'))?1:0;}
// ---------- the generated world: detail ground under towns and the base, roads, paved areas, buildings, wind turbines, masts, parked jets ----------
var GEN;
function buildGenWorld(sc0,patches,groundCol){const W=T.W, G={rotors:[],lights:[]}; GEN=G; const sc=new THREE.Group(); sc0.add(sc);
 // 10 m ground patches with a short skirt, so the 50 m mesh does not cut through pads and streets
 for(const [x0,x1,z0,z1] of patches){const st=10, nx=Math.round((x1-x0)/st)+1, nz=Math.round((z1-z0)/st)+1, P=new Float32Array(nx*nz*3), Cc=new Float32Array(nx*nz*3), I=[];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const x=x0+i*st, z=z0+j*st, h=T.base(x,z), k=(j*nx+i)*3, c=groundCol(x,z,h); P[k]=x; P[k+1]=h-0.05; P[k+2]=z; Cc[k]=c[0]; Cc[k+1]=c[1]; Cc[k+2]=c[2];}
  for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i,b=a+1,c=a+nx,d=c+1; I.push(a,c,b,b,c,d);}
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(P,3)); g.setAttribute('color',new THREE.BufferAttribute(Cc,3)); g.setIndex(I); g.computeVertexNormals();
  const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true})); m.receiveShadow=true; sc.add(m);
  const sp=[],si=[],scl=[]; const ring=[]; for(let i=0;i<nx;i++)ring.push([x0+i*st,z0]); for(let j=1;j<nz;j++)ring.push([x1,z0+j*st]); for(let i=nx-2;i>=0;i--)ring.push([x0+i*st,z1]); for(let j=nz-2;j>0;j--)ring.push([x0,z0+j*st]);
  ring.forEach(([x,z],n)=>{const h=T.base(x,z), c=groundCol(x,z,h); sp.push(x,h-0.05,z,x,h-6,z); scl.push(...c,...c); const a=2*n, b=2*((n+1)%ring.length); si.push(a,a+1,b,b,a+1,b+1);});
  const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.Float32BufferAttribute(sp,3)); sg.setAttribute('color',new THREE.Float32BufferAttribute(scl,3)); sg.setIndex(si); sg.computeVertexNormals();
  sc.add(new THREE.Mesh(sg,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));}
 // roads: ribbons that follow the flattened road surface. Line markings are their own crisp geometry on top (a vertex-colour
 // strip blends white into asphalt between vertices, which reads as a blurred stripe): on sealed roads a 3 m dash every 12 m
 // down the middle (Australian rural spacing, 3 m line, 9 m gap) and solid edge lines 0.3 m in from each side.
 {const P=[],Cc=[],I=[]; const ASP=[0.24,0.25,0.27], GRV=[0.56,0.5,0.4];
  const LP=[],LI=[]; const quad=(ax,az,bx,bz,w)=>{const L=Math.hypot(bx-ax,bz-az)||1, nx=-(bz-az)/L*w/2, nz=(bx-ax)/L*w/2, b0=LP.length/3;
   for(const [x,z] of [[ax+nx,az+nz],[ax-nx,az-nz],[bx+nx,bz+nz],[bx-nx,bz-nz]])LP.push(x,T.height(x,z)+0.075,z); LI.push(b0,b0+2,b0+1,b0+1,b0+2,b0+3);};
  for(const r of W.roads){const pts=r.pts, hw=r.w/2, base0=P.length/3; let n=0; const col=r.surf===1?ASP:GRV;
   const nrm=q=>{const a=pts[Math.max(0,q-1)], b=pts[Math.min(pts.length-1,q+1)], L=Math.hypot(b[0]-a[0],b[1]-a[1])||1; return [-(b[1]-a[1])/L,(b[0]-a[0])/L];};
   for(let q=0;q<pts.length;q++){const [nx,nz]=nrm(q), [x,z]=pts[q];
    for(const o of [-hw,0,hw]){const px=x+nx*o, pz=z+nz*o; P.push(px,T.height(px,pz)+0.06,pz); Cc.push(...col);} n++;}
   for(let q=0;q<n-1;q++)for(let c=0;c<2;c++){const a=base0+q*3+c, b=a+1, d=a+3, e=b+3; I.push(a,d,b,b,d,e);}
   if(r.surf!==1||r.street)continue;
   // centre dashes along the arc length, cut into pieces at the path points so they follow the curve
   let acc=0; for(let q=1;q<pts.length;q++){const a=pts[q-1], b=pts[q], L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(!L)continue;
    for(let t=0;t<L;){const ph=(acc+t)%12; if(ph<3){const e=Math.min(L,t+3-ph); quad(a[0]+(b[0]-a[0])*t/L,a[1]+(b[1]-a[1])*t/L,a[0]+(b[0]-a[0])*e/L,a[1]+(b[1]-a[1])*e/L,0.12); t=e;} else t=Math.min(L,t+12-ph);}
    acc+=L;
    // edge lines: one quad each side per path segment
    const [n0x,n0z]=nrm(q-1), [n1x,n1z]=nrm(q), eo=hw-0.3;
    for(const sd of [-1,1]){const ax=a[0]+n0x*eo*sd, az=a[1]+n0z*eo*sd, bx=b[0]+n1x*eo*sd, bz=b[1]+n1z*eo*sd, w=0.1, b0=LP.length/3;
     for(const [x,z] of [[ax+n0x*w/2,az+n0z*w/2],[ax-n0x*w/2,az-n0z*w/2],[bx+n1x*w/2,bz+n1z*w/2],[bx-n1x*w/2,bz-n1z*w/2]])LP.push(x,T.height(x,z)+0.075,z); LI.push(b0,b0+2,b0+1,b0+1,b0+2,b0+3);}}}
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(Cc,3)); g.setIndex(I); g.computeVertexNormals();
  const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8})); m.receiveShadow=true; sc.add(m);
  if(LP.length){const lg=new THREE.BufferGeometry(); lg.setAttribute('position',new THREE.Float32BufferAttribute(LP,3)); lg.setIndex(LI); lg.computeVertexNormals();
   const lm=new THREE.Mesh(lg,new THREE.MeshLambertMaterial({color:0xe9e7df,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-16})); lm.receiveShadow=true; sc.add(lm);}}
 // windsocks beside both runway thresholds: they swing to the wind and fill with its speed (full at 15 kn)
 if(W.afb&&W.afb.r){const r=W.afb.r; G.socks=[]; for(const u of [-1450,1450]){const x=r.cx+u*r.c-110*r.s, z=r.cz+u*r.s+110*r.c, y=T.height(x,z);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.08,6,8),new THREE.MeshLambertMaterial({color:0xdddddd})); pole.position.set(x,y+3,z); sc.add(pole);
  const piv=new THREE.Group(); piv.position.set(x,y+5.8,z); sc.add(piv); const sock=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.18,3.2,12,4,true).rotateZ(Math.PI/2).translate(1.6,0,0),new THREE.MeshLambertMaterial({color:0xff6a1a,side:THREE.DoubleSide}));
  piv.add(sock); G.socks.push(piv);}}
 // runway markings (ICAO pattern for a 3.2 km × 46 m runway): threshold piano keys, runway numbers drawn as bar digits,
 // dashed centre line (30 m dash, 20 m gap), touchdown-zone bars, aiming-point blocks at 400 m and solid side stripes
 G.papi=[]; const runwayMarks=(r,HU,HV,aim)=>{const MP=[], MI=[], f=HV/23;
  const Q=(sg,u0,u1,v0,v1)=>{const b0=MP.length/3; for(const [u,v] of [[u0,v0],[u0,v1],[u1,v0],[u1,v1]]){const uu=sg*u, vv=sg*v, x=r.cx+uu*r.c-vv*r.s, z=r.cz+uu*r.s+vv*r.c; MP.push(x,T.height(x,z)+0.08,z);} MI.push(b0,b0+2,b0+1,b0+1,b0+2,b0+3);};
  const SEG={0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcdfg'};
  const digit=(sg,d,u0,vc)=>{const W2=1.6, H=9, t=0.9, R={a:[H-t,H,-W2,W2],d:[0,t,-W2,W2],g:[H/2-t/2,H/2+t/2,-W2,W2],f:[H/2,H,-W2,-W2+t],b:[H/2,H,W2-t,W2],e:[0,H/2,-W2,-W2+t],c:[0,H/2,W2-t,W2]};
   for(const k of SEG[d]){const [y0,y1,x0,x1]=R[k]; Q(sg,u0+y0,u0+y1,vc+x0,vc+x1);}};
  const brg=(Math.atan2(r.c,-r.s)*180/Math.PI+360)%360; let n1=Math.round(brg/10)%36||36;
  for(const [sg,num] of [[1,n1],[-1,((n1+17)%36)+1]]){const T0=-HU;
   for(let k=0;k<(HV>=22?6:4);k++)for(const sd of [-1,1]){const vc=sd*(3+k*3.4); Q(sg,T0+6,T0+36,vc-0.9,vc+0.9);}            // piano keys
   const str=String(num).padStart(2,'0'); digit(sg,+str[0],T0+48,-2.4); digit(sg,+str[1],T0+48,2.4);            // runway number
   for(const [d,nb] of (HU>1200?[[150,3],[300,3],[550,2],[700,2],[850,1],[1000,1]]:[[150,2],[450,2],[600,1]]))for(const sd of [-1,1])for(let b=0;b<nb;b++){const v0=9.5*f+b*3.3*f; Q(sg,T0+d,T0+d+22.5,sd*v0,sd*(v0+1.8*f));}   // touchdown zone
   for(const sd of [-1,1])Q(sg,T0+aim,T0+aim+45,sd*9.5*f,sd*16.5*f);}                                                   // aiming point
  for(let u=-HU+75;u<HU-75;u+=50)Q(1,u,Math.min(u+30,HU-75),-0.45,0.45);                                        // centre line
  for(const sd of [-1,1])Q(1,-HU,HU,sd*(HV-0.9),sd*HV);                                                         // side stripes
  // PAPI: four lamp units left of each runway at the 400 m aiming point. Each shows white above its set angle and red below,
  // so on a 3° glide path the pilot sees two white (outer) and two red (inner).
  for(const sg of [1,-1])[2.5,2.83,3.17,3.5].forEach((ang,i)=>{const u=sg*(-HU+aim), vv=sg*-(HV+12+(3-i)*9), x=r.cx+u*r.c-vv*r.s, z=r.cz+u*r.s+vv*r.c, y=T.height(x,z)+0.9;
   const box=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.9,1.6),new THREE.MeshBasicMaterial({color:0xffffff})); box.position.set(x,y,z); sc.add(box);
   const pg=new THREE.BufferGeometry(); pg.setAttribute('position',new THREE.Float32BufferAttribute([x,y+0.3,z],3)); const pt=new THREE.Points(pg,new THREE.PointsMaterial({color:0xffffff,size:4.5,sizeAttenuation:false,fog:false})); pt.frustumCulled=false; sc.add(pt);
   G.papi.push({x,y,z,ang:ang*Math.PI/180,box,pt,sg,c:r.c,s:r.s});});
  const mg=new THREE.BufferGeometry(); mg.setAttribute('position',new THREE.Float32BufferAttribute(MP,3)); mg.setIndex(MI); mg.computeVertexNormals();
  const mm=new THREE.Mesh(mg,new THREE.MeshLambertMaterial({color:0xecebe4,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-20})); mm.receiveShadow=true; sc.add(mm);};
 if(W.afb&&W.afb.r)runwayMarks(W.afb.r,1600,23,400);
 runwayMarks({cx:930,cz:0,c:0,s:1},980,15,300);   // the desert airstrip in the test area
 // paved areas (runway, taxiways, apron, forecourts)
 for(const r of W.paved){const g=new THREE.PlaneGeometry(r.hu*2,r.hv*2); g.rotateX(-Math.PI/2); const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:0x3b3e42,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8}));
  m.position.set(r.cx,T.height(r.cx,r.cz)+0.05,r.cz); m.rotation.y=-r.a; m.receiveShadow=true; sc.add(m);}
 // buildings and structures: one instanced mesh per shape
 const GEO={box:new THREE.BoxGeometry(1,1,1).translate(0,0.5,0), cyl:new THREE.CylinderGeometry(1,1,1,16).translate(0,0.5,0), frustum:new THREE.CylinderGeometry(0.55,1,1,12).translate(0,0.5,0),
  cone:new THREE.ConeGeometry(1,1,16).translate(0,0.5,0), pyr:new THREE.ConeGeometry(1,1,4).rotateY(Math.PI/4).translate(0,0.5,0),
  gable:(()=>{const sh=new THREE.Shape(); sh.moveTo(-0.5,0); sh.lineTo(0.5,0); sh.lineTo(0,1); sh.lineTo(-0.5,0); const g=new THREE.ExtrudeGeometry(sh,{depth:1,bevelEnabled:false}); g.rotateY(Math.PI/2); g.translate(-0.5,0,0); return g;})(),
  hcyl:new THREE.CylinderGeometry(1,1,1,24,1,false,-Math.PI/2,Math.PI).rotateZ(-Math.PI/2).rotateX(-Math.PI/2).scale(1,1,0.5)};
 const byG={}; for(const p of W.prims){if(p.g==='wire')continue; (byG[p.g]=byG[p.g]||[]).push(p);}
 const mm=new THREE.Matrix4(), qq=new THREE.Quaternion(), pp=new THREE.Vector3(), ss=new THREE.Vector3(), col=new THREE.Color(), Y=new THREE.Vector3(0,1,0);
 for(const g in byG){const L=byG[g], im=new THREE.InstancedMesh(GEO[g],new THREE.MeshStandardMaterial({roughness:0.85,metalness:g==='hcyl'||g==='cyl'?0.4:0.05}),L.length);
  L.forEach((p,i)=>{qq.setFromAxisAngle(Y,p.ry||0); mm.compose(pp.set(p.x,p.y,p.z),qq,ss.set(p.sx,p.sy,p.sz)); im.setMatrixAt(i,mm); im.setColorAt(i,col.setHex(p.c).convertSRGBToLinear());});
  im.castShadow=true; im.receiveShadow=true; sc.add(im);}
 {const wv=[]; for(const p of W.prims)if(p.g==='wire'){wv.push(p.x,p.y,p.z,p.x2,T.height(p.x2,p.z2)+0.5,p.z2);} if(wv.length){const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(wv,3)); sc.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x6a6a6a})));}}
 // wind turbines: nacelle and a three-blade rotor that turns
 const wm=new THREE.MeshStandardMaterial({color:0xf2f4f4,roughness:0.6});
 for(const r of W.rotors){const g=new THREE.Group(); g.position.set(r.x,r.y,r.z); g.rotation.y=r.yaw; const nac=new THREE.Mesh(new THREE.BoxGeometry(9,3.6,3.6),wm); nac.position.x=-2.5; g.add(nac);
  const rot=new THREE.Group(); rot.position.x=2.4; g.add(rot); const hub=new THREE.Mesh(new THREE.SphereGeometry(1.6,12,8),wm); rot.add(hub);
  for(let b=0;b<3;b++){const bl=new THREE.Mesh(new THREE.BoxGeometry(0.4,r.R,2.2),wm); bl.geometry.translate(0,r.R/2,0); const h=new THREE.Group(); h.rotation.x=b*Math.PI*2/3; h.add(bl); rot.add(h);}
  sc.add(g); G.rotors.push({rot,ph:r.ph,w:r.w});}
 // red obstruction lights on the masts and the control tower
 for(const l of W.lights){const m=new THREE.Mesh(new THREE.SphereGeometry(1.2,10,8),new THREE.MeshBasicMaterial({color:0xff2a1a})); m.position.set(l[0],l[3],l[1]); sc.add(m); G.lights.push(m);}
 // parked jets on the apron
 for(const pk of W.parked){const k=createPlane('f104',T,[pk.x,0,pk.z],pk.yaw,false); const o=plane3D(k); o.update(k,0); sc.add(o.root);}
 linearize(sc);
 buildTraffic(sc0); buildNight(sc0);
 sc.updateMatrixWorld(true); sc.traverse(o=>{o.matrixAutoUpdate=false;}); for(const r of G.rotors){r.rot.matrixAutoUpdate=true; r.rot.traverse(o=>o.matrixAutoUpdate=true);} for(const p of G.socks||[])p.traverse(o=>o.matrixAutoUpdate=true);}   // static scenery: no per-frame matrix work
// ---------- traffic: cars that drive the sealed roads between towns, keep left, slow for corners and stop for you ----------
var TRAF;   // var without a value: buildGenWorld runs before this line
function buildTraffic(sc){const W=T.W, pool=W.roads.filter(r=>r.pts.length>3).map(r=>{const L=[0]; for(let q=1;q<r.pts.length;q++)L.push(L[q-1]+Math.hypot(r.pts[q][0]-r.pts[q-1][0],r.pts[q][1]-r.pts[q-1][1])); return {r,L,tot:L[L.length-1],wt:L[L.length-1]*(r.street?2.5:r.surf===1?1:0.25)};}).filter(o=>o.tot>60); if(!pool.length)return;
 // ends that meet are joined, so a car can carry on along the network instead of turning round
 for(const a of pool){a.next=[[],[]]; for(const b of pool){if(a===b)continue; for(const ea of [0,1])for(const eb of [0,1]){const pa=ea?a.r.pts[a.r.pts.length-1]:a.r.pts[0], pb=eb?b.r.pts[b.r.pts.length-1]:b.r.pts[0]; if(Math.hypot(pa[0]-pb[0],pa[1]-pb[1])<25)a.next[ea].push([b,eb]);}}}
 const wsum=pool.reduce((a,o)=>a+o.wt,0), n=Math.min(48,Math.round(wsum/400)+6);
 const body=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1).translate(0,0.5,0),new THREE.MeshStandardMaterial({roughness:0.45,metalness:0.4}),n),
  cab=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1).translate(0,0.5,0),new THREE.MeshStandardMaterial({color:0x2a3440,roughness:0.15,metalness:0.6}),n),
  whl=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.33,0.33,0.24,12).rotateX(Math.PI/2),new THREE.MeshStandardMaterial({color:0x151617,roughness:0.9}),n*4),
  lit=new THREE.InstancedMesh(new THREE.BoxGeometry(0.08,0.14,0.3),new THREE.MeshBasicMaterial({color:0xfff2d0}),n*2);
 const cols=[0xb8bcc0,0x1d2a44,0x8c1c1c,0xe8e4dc,0x2f3b2f,0x3c3c3e,0x6f2d1a,0x1f5f8b,0xd9d9d9,0x101010], col=new THREE.Color(), A=[];
 let s=SEED*7+3; const rnd=()=>{s=(s*1664525+1013904223)>>>0; return s/4294967296;};
 for(let i=0;i<n;i++){let u=rnd()*wsum, o=pool[0]; for(const p of pool){u-=p.wt; if(u<=0){o=p; break;}}
  const big=rnd()<0.18, gravel=o.r.surf!==1; A.push({o,s:rnd()*o.tot,dir:rnd()<0.5?1:-1,v:0,vmax:(o.r.street?11:gravel?15:big?22:26)+rnd()*6,len:big?7.5:4.5,wid:big?2.4:1.8,ht:big?2.6:1.45,big});
  body.setColorAt(i,col.setHex(big?0xd8d2c0:gravel&&rnd()<0.6?0xe8e4dc:cols[Math.floor(rnd()*cols.length)]).convertSRGBToLinear());}
 for(const m of [body,cab,whl,lit]){m.castShadow=m!==lit; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled=false; sc.add(m);}
 TRAF={A,body,cab,whl,lit,pool,first:true};}
function trafficTick(dt){if(!TRAF||!veh)return; const {A,body,cab,whl,lit}=TRAF, m=new THREE.Matrix4(), q=new THREE.Quaternion(), e=new THREE.Euler(0,0,0,'YXZ'), p=new THREE.Vector3(), sc=new THREE.Vector3(), o3=new THREE.Vector3(), pv=veh.p;
 const at=(o,s)=>{s=Math.max(0,Math.min(o.tot,s)); const L=o.L; let k=1; while(k<L.length-1&&L[k]<s)k++; const t=(s-L[k-1])/((L[k]-L[k-1])||1), P0=o.r.pts[k-1], P1=o.r.pts[k]; return [P0[0]+(P1[0]-P0[0])*t,P0[1]+(P1[1]-P0[1])*t,Math.atan2(P1[1]-P0[1],P1[0]-P0[0])];};
 // keep the traffic round the player: a car more than 1.6 km away moves to a road 250–1100 m away (out of sight), one car a frame
 const near=(a,lo,hi)=>{for(let t=0;t<12;t++){const o=TRAF.pool[Math.floor(Math.random()*TRAF.pool.length)], s=Math.random()*o.tot, h=at(o,s), d=Math.hypot(h[0]-pv[0],h[1]-pv[2]); if(d>lo&&d<hi){a.o=o; a.s=s; a.v=a.vmax*0.6; return;}}};
 if(TRAF.first){TRAF.first=false; A.forEach(a=>near(a,60,1100));}
 else {const a=A[Math.floor(Math.random()*A.length)], h=at(a.o,a.s); if(Math.hypot(h[0]-pv[0],h[1]-pv[2])>1600)near(a,250,1100);}
 T.DYN.length=0; const night=TODS[S.tod].name==='dusk'||TODS[S.tod].name==='night';
 A.forEach((a,i)=>{const o=a.o;
  // corner speed from the heading change over the next 40 m (lateral 3.5 m/s²), stop for the player in the lane, keep a gap to the car in front
  const h0=at(o,a.s), h1=at(o,a.s+a.dir*40); const dh=Math.abs(((h1[2]-h0[2])+3*Math.PI)%(2*Math.PI)-Math.PI); let vt=Math.min(a.vmax,Math.max(6,Math.sqrt(3.5*40/Math.max(0.05,dh))));
  const hd=a.dir>0?h0[2]:h0[2]+Math.PI, fx=Math.cos(hd), fz=Math.sin(hd), dx=pv[0]-h0[0], dz=pv[2]-h0[1], ahead=dx*fx+dz*fz, side=-dx*fz+dz*fx;
  if(ahead>0&&ahead<35&&Math.abs(side+2)<3.5&&pv[1]-T.height(pv[0],pv[2])<6)vt=Math.min(vt,Math.max(0,(ahead-9)*0.6));
  for(const b of A){if(b===a||b.o!==o||b.dir!==a.dir)continue; const g=(b.s-a.s)*a.dir; if(g>0&&g<30)vt=Math.min(vt,Math.max(0,(g-a.len/2-b.len/2-4)*0.5));}
  a.v+=Math.max(-7*dt,Math.min(2.5*dt,vt-a.v)); a.s+=a.dir*a.v*dt;
  if(a.s<=0||a.s>=o.tot){const end=a.s>=o.tot?1:0, nx=o.next[end].filter(([b])=>b!==o); if(nx.length){const [b,eb]=nx[Math.floor(Math.random()*nx.length)]; const over=end?a.s-o.tot:-a.s; a.o=b; a.dir=eb?-1:1; a.s=eb?b.tot-over:over;} else {a.dir*=-1; a.s=Math.max(0.1,Math.min(o.tot-0.1,a.s)); a.v=0;}}
  const h=at(a.o,a.s), hh=a.dir>0?h[2]:h[2]+Math.PI, cx=h[0]+Math.cos(hh-Math.PI/2)*2.1, cz=h[1]+Math.sin(hh-Math.PI/2)*2.1, y=T.height(cx,cz), ya=T.height(cx+Math.cos(hh)*2,cz+Math.sin(hh)*2), pitch=Math.atan2(ya-y,2);
  e.set(0,-hh,pitch,'YXZ'); q.setFromEuler(e); const base=()=>p.set(cx,y,cz);
  m.compose(base().add(o3.set(0,0.35,0)),q,sc.set(a.len,a.ht*0.55,a.wid)); body.setMatrixAt(i,m);
  o3.set(a.big?a.len*0.33:-a.len*0.05,a.ht*0.55+0.35,0).applyQuaternion(q); m.compose(base().add(o3),q,sc.set(a.big?a.len*0.25:a.len*0.5,a.ht*0.45,a.wid*0.92)); cab.setMatrixAt(i,m);
  let w=0; for(const [wx,wz] of [[0.36,0.5],[0.36,-0.5],[-0.33,0.5],[-0.33,-0.5]]){o3.set(wx*a.len,0.33,wz*a.wid).applyQuaternion(q); m.compose(base().add(o3),q,sc.set(1,1,1)); whl.setMatrixAt(i*4+w,m); w++;}
  for(const k of [0,1]){o3.set(a.len/2+0.02,0.7,(k?0.36:-0.36)*a.wid).applyQuaternion(q); m.compose(base().add(o3),q,sc.set(1,1,night?1:0.001)); lit.setMatrixAt(i*2+k,m);}
  if(Math.abs(cx-pv[0])<70&&Math.abs(cz-pv[2])<70)T.DYN.push({cx,cz,c:Math.cos(hh),s:Math.sin(hh),hu:a.len/2,hv:a.wid/2,y0:y,ytop:y+a.ht});});
 for(const k of [body,cab,whl,lit])k.instanceMatrix.needsUpdate=true;}
// ---------- night: street lamps, runway edge and threshold lights (screen-size points, unfogged, so a town sparkles from the air) and the vehicle's own lights ----------
var NIGHT, HEAD;
function buildNight(sc){const W=T.W, warm=[], white=[], green=[], red=[];
 for(const r of W.roads){if(!r.street)continue; let acc=0; for(let q=1;q<r.pts.length;q++){const a=r.pts[q-1], b=r.pts[q], L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(!L)continue; const nx=-(b[1]-a[1])/L, nz=(b[0]-a[0])/L;
  for(let d=(35-acc)%35;d<L;d+=35){const x=a[0]+(b[0]-a[0])*d/L, z=a[1]+(b[1]-a[1])*d/L, sd=(Math.floor((acc+d)/35)%2)?1:-1, px=x+nx*sd*(r.w/2+1.5), pz=z+nz*sd*(r.w/2+1.5); warm.push(px,T.height(px,pz)+7,pz);} acc=(acc+L)%35;}}
 if(W.afb&&W.afb.r){const r=W.afb.r, at=(u,v,arr)=>{const x=r.cx+u*r.c-v*r.s, z=r.cz+u*r.s+v*r.c; arr.push(x,T.height(x,z)+0.4,z);};
  for(let u=-1600;u<=1600;u+=60){at(u,-23,white); at(u,23,white);} for(let v=-22;v<=22;v+=4){at(-1606,v,green); at(1606,v,red);}}
 const pts=(arr,col,size)=>{if(!arr.length)return null; const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3)); const p=new THREE.Points(g,new THREE.PointsMaterial({color:col,size,sizeAttenuation:false,fog:false,depthWrite:false})); p.frustumCulled=false; sc.add(p); return p;};
 NIGHT=[pts(warm,0xffc27a,2.6),pts(white,0xfff6e0,3),pts(green,0x4dff7a,3.4),pts(red,0xff3a2a,3.4)].filter(Boolean); nightApply();}
function nightApply(){const d=R&&isDark(); if(NIGHT)for(const p of NIGHT)p.visible=!!d; if(HEAD)HEAD.intensity=d?(TODS[S.tod].name==="night"?9:3):0;}
function headK(){if(!sysOn())return 1; const Y=veh.sys, P=Y.P; const Lp=Y.K.lamps; return P.loom_front&&P.loom_front.d>0.75||P.fusebox.d>0.8?0:((P[Lp[0]].d<0.45?1:0)+(P[Lp[1]].d<0.45?1:0))/2*Math.max(0,Math.min(1,(Y.V-6)/7));}
function headTick(){if(!R||!veh)return; if(!HEAD){HEAD=new THREE.SpotLight(0xfff1d8,0,160,0.42,0.55,1.5); HEAD.castShadow=false; R.scene.add(HEAD); R.scene.add(HEAD.target); nightApply();}
 if(isDark()&&sysOn())HEAD.intensity=(TODS[S.tod].name==='night'?9:3)*headK(); if(!HEAD.intensity)return; const L=KIND==='plane'?[ride.P.len*0.4,-0.4*ride.u,0]:KIND==='bike'?[0.95,0.95,0]:[veh.car.len*0.48,0.1,0], A=KIND==='plane'?[120,-10,0]:[40,-3,0];
 const a=qrot(veh.q,L), b=qrot(veh.q,[L[0]+A[0],L[1]+A[1],L[2]+A[2]]); HEAD.position.set(veh.p[0]+a[0],veh.p[1]+a[1],veh.p[2]+a[2]); HEAD.target.position.set(veh.p[0]+b[0],veh.p[1]+b[1],veh.p[2]+b[2]); HEAD.target.updateMatrixWorld();}
// ---------- soft body: the car's frame is a node-and-beam structure that dents, buckles and stays bent ----------
// Nodes sit at every member end, where a member meets another part-way along it, and every 0.4 m along each member. Beams join
// neighbouring nodes along a member, and every second node (that resists bending). The structure is solved with position-based
// dynamics at 240 Hz in the body frame (the rigid body still carries the car through the world):
//  - an impact (from the vehicle model's contacts) closing faster than 2.5 m/s pushes the struck nodes in by about
//    0.042 m per m/s above that (a 56 km/h frontal hit crushes about 0.55 m, close to crash-test values), falling off over 0.3-0.8 m
//  - beams yield past 2 % strain and nodes past 15 mm from their shape, so the dent stays; the floor of the cell is much stiffer
//  - the dented shape feeds back: the body contact points move with it, and a bent suspension mount puts toe on that wheel
//    (and past 20 cm the arm counts as bent). Recover (R) repairs the car.
var SB=null;
function softInit(){SB=null; if(!R||!car3||KIND==='bike')return; const plane=KIND==='plane', F=plane?car3.root.children[0]:car3.root.children.find(o=>o.members); if(!F||!F.members||!F.members.length)return;
 const src=plane?ride:veh;
 const P=[], key=new Map(), q=v=>Math.round(v.x/0.02)+','+Math.round(v.y/0.02)+','+Math.round(v.z/0.02);
 const node=v=>{const k=q(v); if(key.has(k))return key.get(k); for(let i=0;i<P.length/3;i++){const dx=P[3*i]-v.x, dy=P[3*i+1]-v.y, dz=P[3*i+2]-v.z; if(dx*dx+dy*dy+dz*dz<0.0004){key.set(k,i); return i;}} P.push(v.x,v.y,v.z); const i=P.length/3-1; key.set(k,i); return i;};
 for(const m of F.cage?[]:F.members){node(m.A); node(m.B);} if(F.cage)for(const p of F.cage.P)P.push(...p);
 const ends=F.members.flatMap(m=>[m.A,m.B]), beams=F.cage?F.cage.B.slice():[], mem=[];
 for(const m of F.cage?[]:F.members){const AB=m.B.clone().sub(m.A), L=AB.length(), u=AB.clone().divideScalar(L), ts=[[0,node(m.A)],[1,node(m.B)]];
  for(const e of ends){const t=e.clone().sub(m.A).dot(u)/L; if(t<=0.02||t>=0.98)continue; const off=m.A.clone().addScaledVector(AB,t).distanceTo(e); if(off<0.015)ts.push([t,node(e)]);}
  const nsub=Math.floor(L/0.4); for(let k=1;k<=nsub;k++){const t=k/(nsub+1); if(ts.some(([tt])=>Math.abs(tt-t)*L<0.12))continue; ts.push([t,node(m.A.clone().addScaledVector(AB,t))]);}
  ts.sort((a,b)=>a[0]-b[0]); const ch=ts.filter((x,i)=>i===0||x[1]!==ts[i-1][1]);
  if(ch.length<2)continue;   // a very short member: it rides on its node like any other part
  for(let i=0;i<ch.length-1;i++)beams.push([ch[i][1],ch[i+1][1]]); for(let i=0;i<ch.length-2;i++)beams.push([ch[i][1],ch[i+2][1]]);
  // skin: each vertex follows the chain at its place along the member
  const g=m.o.geometry, pos=g.attributes.position, n0=pos.array.slice(), qi=m.o.quaternion.clone().invert(), vi=new Int32Array(pos.count*2), vw=new Float32Array(pos.count);
  for(let v=0;v<pos.count;v++){const t=Math.min(1,Math.max(0,(n0[3*v+1]+L/2)/L)); let k=0; while(k<ch.length-2&&ch[k+1][0]<t)k++; const a=ch[k], b=ch[k+1]; vi[2*v]=a[1]; vi[2*v+1]=b[1]; vw[v]=Math.min(1,Math.max(0,(t-a[0])/((b[0]-a[0])||1)));}
  mem.push({g,pos,n0,qi,vi,vw,o:m.o});}
 const N=P.length/3, X=Float64Array.from(P), X0=Float64Array.from(P), H=Float64Array.from(P), Vv=new Float64Array(3*N), Pv=new Float64Array(3*N);
 const BL0=beams.map(([a,b])=>Math.hypot(P[3*a]-P[3*b],P[3*a+1]-P[3*b+1],P[3*a+2]-P[3*b+2])), BL=Float64Array.from(BL0);
 // the stiff core: the passenger-cell floor between the axles of a car, the wing box and centre fuselage of an aircraft
 const core=new Uint8Array(N); let C=null;
 if(plane){const Pp=ride.P; for(let i=0;i<N;i++)core[i]=Math.abs(P[3*i])<0.1*Pp.len&&Math.abs(P[3*i+2])<0.12*Pp.b?1:0;}
 else{C=veh.C; const xm=(C[0].x+C[2].x)/2, hx=(C[0].x-C[2].x)*0.3, yFloor=(veh.car.gc||0.14)-veh.car.h+0.3; for(let i=0;i<N;i++)core[i]=Math.abs(P[3*i]-xm)<hx&&P[3*i+1]<yFloor?1:0;}
 // other parts (joint balls, engine, gearbox, shock towers) ride on their nearest node
 // weights over the three nearest nodes, so a part spread over several mounts (an engine) moves with all of them
 const near=(x,y,z)=>{const d=[]; for(let i=0;i<N;i++)d.push([i,Math.sqrt((P[3*i]-x)**2+(P[3*i+1]-y)**2+(P[3*i+2]-z)**2)]); d.sort((a,b)=>a[1]-b[1]); const s3=d.slice(0,3).map(([i,r])=>[i,1/(r+0.05)]), t=s3.reduce((a,x)=>a+x[1],0); return s3.map(([i,w])=>[i,w/t]);};
 if(F.cage)core.set(F.cage.core);
 const memO=new Set(mem.map(m=>m.o)), att=(F.cage?[]:F.children).filter(o=>!memO.has(o)&&o.name!=='skin').map(o=>({o,p0:o.position.clone(),n:near(o.position.x,o.position.y,o.position.z)}));
 // body contact points and suspension mounts read the dent from nearby nodes
 const hullW=plane?[]:veh.hull0.map(h=>{const d=[]; for(let i=0;i<N;i++){const r=Math.hypot(P[3*i]-h[0],P[3*i+1]-h[1],P[3*i+2]-h[2]); if(r<0.9)d.push([i,1/(r+0.05)]);} d.sort((a,b)=>b[1]-a[1]); const s=d.slice(0,4), t=s.reduce((a,x)=>a+x[1],0)||1; return s.map(([i,w])=>[i,w/t]);});
 const sus=plane?[]:C.map(c=>{c.x0=c.x; c.y0=c.y; c.dz=0; const r=[]; for(let i=0;i<N;i++)if(Math.hypot(P[3*i]-c.x,P[3*i+2]-c.y)<0.45)r.push(i); return r;});
 // crush per m/s above 2.5 m/s, the cap, and the size of the dent: a light airframe crushes further and over a span scaled to its size
 const sc=plane?{k:0.06,cap:0.3*ride.P.len,R:Math.max(0.25,ride.u)}:{k:0.042,cap:0.75,R:1};
 SB={F,kz:F.cage?F.cage.kz:null,near,N,X,X0,H,Vv,Pv,beams,BL0,BL,core,mem,att,hullW,sus,src,plane,sc,skin:null,last:(src.impacts&&src.impacts.length)?src.impacts[src.impacts.length-1].t:-1,awake:0};}
// the aircraft skin (it loads after the frame): each vertex follows its three nearest structure nodes
function softSkin(S){if(S.F.cage){if(S.F.detail){S.F.detail.bind(S); S.skin=[];} return;} const sk=S.F.getObjectByName('skin'); if(!sk)return; S.F.updateMatrixWorld(true); const inv=new THREE.Matrix4().copy(S.F.matrixWorld).invert(), out=[], v=new THREE.Vector3(), X0=S.X0;
 sk.traverse(o=>{if(!o.isMesh||!o.geometry||!o.geometry.attributes.position)return; const M=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld), Mi=new THREE.Matrix3().setFromMatrix4(M).invert();
  const g=o.geometry, pos=g.attributes.position, n0=pos.array.slice(), ni=new Int32Array(pos.count*3), nw=new Float32Array(pos.count*3);
  for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(M); let b0=-1,b1=-1,b2=-1,d0=1e9,d1=1e9,d2=1e9;
   for(let n=0;n<S.N;n++){const d=(X0[3*n]-v.x)**2+(X0[3*n+1]-v.y)**2+(X0[3*n+2]-v.z)**2; if(d<d2){if(d<d1){if(d<d0){b2=b1;d2=d1;b1=b0;d1=d0;b0=n;d0=d;}else{b2=b1;d2=d1;b1=n;d1=d;}}else{b2=n;d2=d;}}}
   const w0=1/(Math.sqrt(d0)+0.05), w1=b1<0?0:1/(Math.sqrt(d1)+0.05), w2=b2<0?0:1/(Math.sqrt(d2)+0.05), t=w0+w1+w2;
   ni[3*i]=b0; ni[3*i+1]=Math.max(0,b1); ni[3*i+2]=Math.max(0,b2); nw[3*i]=w0/t; nw[3*i+1]=w1/t; nw[3*i+2]=w2/t;}
  out.push({g,pos,n0,ni,nw,Mi});});
 S.skin=out;}
function softReset(){if(!SB)return; if(SB.F.detail)SB.F.detail.reset(); SB.X.set(SB.X0); SB.H.set(SB.X0); SB.Vv.fill(0); SB.BL.set(SB.BL0); SB.awake=0; softDraw(); if(!SB.plane)for(const c of veh.C){c.toe=0; if(c.x0!=null){c.x=c.x0; c.y=c.y0; c.dz=0;}}}
function softHit(im){const S=SB, d=Math.min(S.sc.cap,Math.max(0,(im.v-2.5)*S.sc.k)); if(d<=0.003)return; const Rr=(0.3+0.03*Math.min(60,im.v))*S.sc.R, n=im.n; let b=im.b;
 // the load reaches the structure at its nearest node (a wheel's contact patch is below the frame)
 {let bi=0,bd=1e9; for(let i=0;i<S.N;i++){const r=(S.X[3*i]-b[0])**2+(S.X[3*i+1]-b[1])**2+(S.X[3*i+2]-b[2])**2; if(r<bd){bd=r;bi=i;}} if(Math.sqrt(bd)>0.25)b=[S.X[3*bi],S.X[3*bi+1],S.X[3*bi+2]];}
 for(let i=0;i<S.N;i++){const r=Math.hypot(S.X[3*i]-b[0],S.X[3*i+1]-b[1],S.X[3*i+2]-b[2]); if(r>=Rr)continue; const f=Math.pow(1-(r/Rr)*(r/Rr),2)*(S.core[i]?0.25:1)*(S.kz?S.kz[i]:1), u=d*f;
  for(let k=0;k<3;k++){S.X[3*i+k]+=n[k]*u; S.H[3*i+k]+=n[k]*u*0.8; S.Vv[3*i+k]+=n[k]*u*7;}}
 S.awake=1.5;}
function softTick(dt){const S=SB; if(!S||!veh)return; if(!S.plane&&veh.softReset){veh.softReset=false; softReset();}
 if(!S.skin&&((S.skinTry=(S.skinTry||0)+1)%20===1))softSkin(S);   // the skin loads after the frame
 const imp=S.src.impacts||[]; for(const im of imp)if(im.t>S.last){softHit(im);} if(imp.length)S.last=imp[imp.length-1].t;
 if(S.awake<=0)return; S.awake-=dt; const h=1/240, nsub=Math.min(8,Math.max(1,Math.round(dt/h))), X=S.X, H=S.H, V=S.Vv, Pv=S.Pv;
 for(let st=0;st<nsub;st++){Pv.set(X); for(let i=0;i<3*S.N;i++)X[i]+=V[i]*h;
  for(let it=0;it<5;it++){
   S.beams.forEach(([a,b],j)=>{const dx=X[3*b]-X[3*a], dy=X[3*b+1]-X[3*a+1], dz=X[3*b+2]-X[3*a+2], L=Math.hypot(dx,dy,dz)||1e-6, L0=S.BL[j], e=(L-L0)/L0;
    if(Math.abs(e)>0.02)S.BL[j]=L/(1+Math.sign(e)*0.02);                       // the beam yields: its rest length follows
    const c=(L-S.BL[j])/L*0.45, wa=S.core[a]?0.15:1, wb=S.core[b]?0.15:1, sa=wa/(wa+wb), sb=wb/(wa+wb);
    X[3*a]+=dx*c*sa*2; X[3*a+1]+=dy*c*sa*2; X[3*a+2]+=dz*c*sa*2; X[3*b]-=dx*c*sb*2; X[3*b+1]-=dy*c*sb*2; X[3*b+2]-=dz*c*sb*2;});
   for(let i=0;i<S.N;i++){const k=S.core[i]?0.6:0.08; for(let c=0;c<3;c++)X[3*i+c]+=(H[3*i+c]-X[3*i+c])*k;}}
  for(let i=0;i<S.N;i++){const ex=X[3*i]-H[3*i], ey=X[3*i+1]-H[3*i+1], ez=X[3*i+2]-H[3*i+2], e=Math.hypot(ex,ey,ez), y=S.core[i]?0.04:0.015;
   if(e>y){const f=1-y/e; H[3*i]+=ex*f; H[3*i+1]+=ey*f; H[3*i+2]+=ez*f;}}            // the node yields: its shape follows
  for(let i=0;i<3*S.N;i++)V[i]=(X[i]-Pv[i])/h*0.96;}
 if(!S.plane)softFeed(); softDraw();}
function softDraw(){const S=SB, X=S.X, X0=S.X0, v3=new THREE.Vector3();
 for(const m of S.mem){const a=m.pos.array; for(let v=0;v<m.pos.count;v++){const i=m.vi[2*v], j=m.vi[2*v+1], w=m.vw[v];
   v3.set((X[3*i]-X0[3*i])*(1-w)+(X[3*j]-X0[3*j])*w,(X[3*i+1]-X0[3*i+1])*(1-w)+(X[3*j+1]-X0[3*j+1])*w,(X[3*i+2]-X0[3*i+2])*(1-w)+(X[3*j+2]-X0[3*j+2])*w).applyQuaternion(m.qi);
   a[3*v]=m.n0[3*v]+v3.x; a[3*v+1]=m.n0[3*v+1]+v3.y; a[3*v+2]=m.n0[3*v+2]+v3.z;}
  m.pos.needsUpdate=true; m.g.computeVertexNormals(); m.g.boundingSphere=null;}
 if(S.skin)for(const m of S.skin){const a=m.pos.array; let moved=false; for(let v=0;v<m.pos.count;v++){let dx=0,dy=0,dz=0; for(let k=0;k<3;k++){const n=m.ni[3*v+k], w=m.nw[3*v+k]; dx+=(X[3*n]-X0[3*n])*w; dy+=(X[3*n+1]-X0[3*n+1])*w; dz+=(X[3*n+2]-X0[3*n+2])*w;}
   if(dx||dy||dz)moved=true; v3.set(dx,dy,dz).applyMatrix3(m.Mi); a[3*v]=m.n0[3*v]+v3.x; a[3*v+1]=m.n0[3*v+1]+v3.y; a[3*v+2]=m.n0[3*v+2]+v3.z;}
  m.pos.needsUpdate=true; if(moved||m.dirty){m.g.computeVertexNormals(); m.dirty=moved;} m.g.boundingSphere=null;}
 for(const t of S.att){let dx=0,dy=0,dz=0; for(const [n,w] of t.n){dx+=(X[3*n]-X0[3*n])*w; dy+=(X[3*n+1]-X0[3*n+1])*w; dz+=(X[3*n+2]-X0[3*n+2])*w;} t.o.position.set(t.p0.x+dx,t.p0.y+dy,t.p0.z+dz); t.o.updateMatrix();}
 if(S.F.detail&&S.F.detail.S===S)S.F.detail.deform(S);}
function softFeed(){const S=SB, H=S.H, X0=S.X0; if(veh.sys&&S.F.detail&&S.F.detail.S)sysDamage(veh.sys,S.F.detail.disp);
 veh.hull.forEach((b,k)=>{const h0=veh.hull0[k]; let dx=0,dy=0,dz=0; for(const [i,w] of S.hullW[k]){dx+=(H[3*i]-X0[3*i])*w; dy+=(H[3*i+1]-X0[3*i+1])*w; dz+=(H[3*i+2]-X0[3*i+2])*w;} b[0]=h0[0]+dx; b[1]=h0[1]+dy; b[2]=h0[2]+dz;});
 veh.C.forEach((c,ci)=>{const ns=S.sus[ci]; if(!ns.length)return; let dx=0,dz=0,m=0,ws=1e-9; for(const i of ns){const ex=H[3*i]-X0[3*i], ez=H[3*i+2]-X0[3*i+2], e=Math.hypot(ex,H[3*i+1]-X0[3*i+1],ez); dx+=ex*e; dz+=ez*e; ws+=e; m=Math.max(m,e);} dx/=ws; dz/=ws;   // weighted to the mounts that moved most
  c.toe=Math.max(-0.12,Math.min(0.12,(c.a===0?1:-1)*(-dx*0.5*Math.sign(c.y||1))+dz*0.4)); c.dmg=Math.max(c.dmg,m/0.2);
  // the wheel goes where its mount went: a crushed nose pushes the front wheels back (shorter wheelbase), a side hit pushes one in
  if(c.x0!=null){const ddx=Math.max(-0.35,Math.min(0.35,dx)), ddz=Math.max(-0.25,Math.min(0.25,dz)); c.x=c.x0+ddx; c.y=c.y0+ddz; c.dz=ddz;}});}
// ---------- tyre marks and touchdown smoke ----------
// Marks are quads in a ring buffer (the oldest are overwritten): cars lay them where a tyre slides on asphalt, a bike when it
// runs near the grip limit or locks a wheel, and an aircraft for a few metres where its wheels spin up at touchdown.
var SKID; const SKN=3000;
function skidInit(){if(!R||SKID)return; const P=new Float32Array(SKN*4*3), C=new Float32Array(SKN*4*4), I=new Uint32Array(SKN*6);
 for(let q=0;q<SKN;q++){const b=q*4; I.set([b,b+2,b+1,b+1,b+2,b+3],q*6);}
 const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(P,3)); g.setAttribute('color',new THREE.BufferAttribute(C,4)); g.setIndex(new THREE.BufferAttribute(I,1));
 const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-24}));
 m.frustumCulled=false; m.renderOrder=1; R.scene.add(m); SKID={g,P,C,n:0,last:{},dirty:false};}
function skidAdd(id,x,z,w,a){if(!SKID)return; const L=SKID.last[id]; SKID.last[id]={x,z,t:performance.now()};
 if(!L||a<=0)return; const dx=x-L.x, dz=z-L.z, d=Math.hypot(dx,dz); if(d<0.25){SKID.last[id]=L; return;} if(d>3)return;
 const nx=-dz/d*w/2, nz=dx/d*w/2, q=SKID.n%SKN, b=q*4; SKID.n++;
 [[L.x+nx,L.z+nz],[L.x-nx,L.z-nz],[x+nx,z+nz],[x-nx,z-nz]].forEach(([px,pz],i)=>{SKID.P.set([px,T.height(px,pz)+0.07,pz],(b+i)*3); SKID.C.set([0.05,0.05,0.055,Math.min(0.6,a)],(b+i)*4);});
 SKID.dirty=true;}
var wasGround=null;
function skidTick(){if(!R||!veh)return; skidInit();
 if(KIND==='car'){veh.C.forEach((c,i)=>{const on=c.Ft>0&&(c.surf===1||c.surf===4), a=on?Math.min(1,Math.max(0,(c.vslip-1.2)/3))*0.6:0; if(a>0)skidAdd('c'+i,c.W[0],c.W[2],0.24,a); else delete SKID.last['c'+i];});}
 else if(KIND==='bike'){const k=ride, on=!k.air&&!k.crash&&T.surface(k.x,k.z)===1, hard=on&&k.v>4&&(k.muUse>0.92||k.ctl.brk>0.9&&k.v>8); const fx=Math.cos(k.psi), fz=-Math.sin(k.psi), wb=k.B.wb||1.4;
  if(hard){const a=Math.min(1,(k.muUse-0.8)*2.5)*0.5+0.1; skidAdd('br',k.x-fx*wb*0.5,k.z-fz*wb*0.5,0.18,a);} else delete SKID.last.br;}
 else if(KIND==='plane'){const k=ride; if(wasGround===false&&k.onGround&&k.V>25){k._td=performance.now(); const pts=k.P.gear.map(g=>{const w=qrot(k.q,g); return [k.p[0]+w[0],k.p[1]+w[1],k.p[2]+w[2]];}); for(const p of pts.slice(0,k.P.tail?2:3))fxBurst(p,'tyre');}
  if(k._td&&performance.now()-k._td<350&&k.onGround)k.P.gear.forEach((g,i)=>{if(k.gearF[i]>0){const w=qrot(k.q,g); skidAdd('g'+i,k.p[0]+w[0],k.p[2]+w[2],k.P.m>30000?0.5:0.22,0.5);}}); else for(const i of [0,1,2])delete SKID.last['g'+i];
  wasGround=k.onGround;}
 if(SKID.dirty){SKID.g.attributes.position.needsUpdate=true; SKID.g.attributes.color.needsUpdate=true; SKID.dirty=false;}}
// ---------- crash effects: fireball and a smoke column for aircraft, a dust cloud for cars and bikes ----------
var FX; const fxTex=(inner,outer)=>{const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d'), g=x.createRadialGradient(32,32,2,32,32,31); g.addColorStop(0,inner); g.addColorStop(1,outer); x.fillStyle=g; x.fillRect(0,0,64,64); const t=new THREE.CanvasTexture(c); return t;};
function fxBurst(p,kind){if(!R)return; FX=FX||null; if(!FX){FX={base:p.slice(),list:[],fire:fxTex('rgba(255,190,90,0.9)','rgba(230,60,10,0)'),smoke:fxTex('rgba(70,70,72,0.9)','rgba(70,70,72,0)'),tsmoke:fxTex('rgba(225,225,222,0.8)','rgba(225,225,222,0)'),dust:fxTex('rgba(190,170,140,0.8)','rgba(190,170,140,0)')};}
 const add=(tex,n,life,size,grow,up,spread,additive,delay)=>{for(let i=0;i<n;i++){const m=new THREE.SpriteMaterial({map:FX[tex],transparent:true,depthWrite:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,opacity:0}); const s=new THREE.Sprite(m);
  const o=[(Math.random()-0.5)*spread,Math.random()*spread*0.3,(Math.random()-0.5)*spread]; s.position.set(p[0]+o[0],p[1]+o[1],p[2]+o[2]); s.scale.setScalar(size); R.scene.add(s);
  FX.list.push({s,o,b:p.slice(),follow:kind!=='tyre',t:-(delay||0)*Math.random(),life:life*(0.7+0.6*Math.random()),size,grow,v:[(Math.random()-0.5)*up*0.5,up*(0.5+Math.random()),(Math.random()-0.5)*up*0.5],a0:additive?0.45:0.8});}};
 if(kind==='plane'){add('fire',9,1.8,5,9,5,9,true,0.5); add('smoke',26,22,8,6,5,7,false,10);} else if(kind==='tyre')add('tsmoke',6,1.8,1.4,5,1.0,1.2,false,0.05); else add('dust',14,2.2,3,4,1.5,3,false,0.3);}
function fxTick(dt){if(!FX)return; for(let i=FX.list.length-1;i>=0;i--){const f=FX.list[i]; f.t+=dt; if(f.t<0)continue; const u=f.t/f.life;
 if(u>=1){R.scene.remove(f.s); f.s.material.dispose(); FX.list.splice(i,1); continue;}
 for(let j=0;j<3;j++)f.o[j]+=f.v[j]*dt; const B=f.follow?FX.base:f.b; f.s.position.set(B[0]+f.o[0],B[1]+f.o[1],B[2]+f.o[2]); f.s.scale.setScalar(f.size*(1+f.grow*0.15*Math.sqrt(u))); f.s.material.opacity=f.a0*Math.min(1,u*8)*(1-u);}}
var lastCrash=null;
function crashWatch(){const c=veh&&veh.crash; if(c&&FX)FX.base=veh.p.slice(); if(c&&!lastCrash){if(FX)FX.base=veh.p.slice(); fxBurst(veh.p,KIND==='plane'&&ride&&ride.m>50?'plane':'dust'); if(AU)AU.post({type:'boom',big:KIND==='plane'&&ride&&ride.m>1000});} lastCrash=c||null;}
function genTick(t){if(!GEN)return;
 if(GEN.papi&&R){const c=R.cam.position; for(const p of GEN.papi){p.pt.visible=((c.x-p.x)*p.c+(c.z-p.z)*p.s)*p.sg<0;   // the lamps shine only down the approach
  const e=Math.atan2(c.y-p.y,Math.hypot(c.x-p.x,c.z-p.z)), col=e>p.ang?0xfff4e0:0xff2a1a; p.box.material.color.setHex(col); p.pt.material.color.setHex(col);}}
 if(GEN.socks){const w=(ride&&ride.wind)||windVec(), sp=Math.hypot(w.x,w.z)+(ride&&ride.gs?Math.hypot(ride.gs[0],ride.gs[2])*0.5:0), fill=Math.min(1,sp/7.7); for(const s of GEN.socks){s.rotation.set(0,sp>0.2?-Math.atan2(w.z,w.x):s.rotation.y,-(1-fill)*1.35+Math.sin(t*3.1+s.position.x)*0.04*fill,'YXZ');}} for(const r of GEN.rotors)r.rot.rotation.x=-(r.ph+t*r.w); const on=(t%1.6)<0.8; for(const l of GEN.lights)l.visible=on;}
// place names, a world map (M) and a new world (N)
let placeNow=null, placeT=0, mapOn=false; const toast=document.createElement('div'); toast.style.cssText='position:absolute;left:50%;top:10px;transform:translateX(-50%);padding:10px 18px;border-radius:12px;background:rgba(10,14,20,.72);color:#fff;font:600 18px Inter,system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .5s;text-align:center;z-index:5';
const wmapC=document.createElement('canvas'); wmapC.width=560; wmapC.height=560; wmapC.style.cssText='position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,86vw);height:auto;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.4);display:none;z-index:6;background:#20262c';
{const host=$('msg')&&$('msg').parentNode; if(host){host.appendChild(toast); host.appendChild(wmapC);}}
function say(t){toast.innerHTML=t; toast.style.opacity='1'; placeT=2.5;}
function placeTick(dt){if(!T.W||!veh)return; const p=veh.p, s=T.W.siteAt(p[0],p[2]); if(s!==placeNow){placeNow=s; if(s){toast.innerHTML=`${s.name}<div style="font:500 13px Inter,sans-serif;opacity:.8">${s.label}</div>`; toast.style.opacity='1'; placeT=3.5;}}
 if(placeT>0){placeT-=dt; if(placeT<=0)toast.style.opacity='0';}
 if(mapOn&&((performance.now()/250)|0)!==mapOn.f){mapOn.f=(performance.now()/250)|0; drawWorldMap();}}
function drawWorldMap(){const x=wmapC.getContext('2d'), W=T.W, E=T.EXT, S2=560/(2*E), P=(a,b)=>[(a+E)*S2,(b+E)*S2];
 x.fillStyle='#2b3a2a'; x.fillRect(0,0,560,560);
 for(let i=0;i<56;i++)for(let j=0;j<56;j++){const wx=-E+(i+0.5)*2*E/56, wz=-E+(j+0.5)*2*E/56, h=T.base(wx,wz), dw=T.deserty(wx,wz); const snow=Math.min(1,Math.max(0,(h-520)/160)), rock=Math.min(1,Math.max(0,(h-280)/200)); let c=[79*(1-dw)+180*dw,107*(1-dw)+154*dw,61*(1-dw)+106*dw]; c=c.map((q,n)=>q*(1-rock)+[110,106,99][n]*rock); c=c.map(q=>q*(1-snow)+216*snow); const sh=0.85+0.15*Math.min(1,Math.max(0,(T.base(wx+60,wz-60)-h)/-30+0.5)); x.fillStyle=`rgb(${c.map(q=>Math.round(q*sh)).join(',')})`; x.fillRect(i*10,j*10,10.5,10.5);}
 x.fillStyle='#5a6b52'; x.fillRect(...P(-1000,-1000),2000*S2,2000*S2);
 for(const r of W.roads){x.strokeStyle=r.surf===1?'#1d1f22':'#8a7a5e'; x.lineWidth=r.street?1:r.surf===1?2:1.2; x.beginPath(); r.pts.forEach((q,i)=>{const [a,b]=P(q[0],q[1]); i?x.lineTo(a,b):x.moveTo(a,b);}); x.stroke();}
 for(const r of W.paved){x.save(); x.translate(...P(r.cx,r.cz)); x.rotate(r.a); x.fillStyle='#1d1f22'; x.fillRect(-r.hu*S2,-r.hv*S2,2*r.hu*S2,Math.max(1.5,2*r.hv*S2)); x.restore();}
 x.font='600 11px Inter,sans-serif'; x.textAlign='center';
 for(const s of W.sites){const [a,b]=P(s.x,s.z), big=['city','town','afb'].includes(s.type); x.fillStyle=s.type==='afb'?'#8fd3ff':big?'#ffd36b':'#fff'; x.beginPath(); x.arc(a,b,big?4:2.5,0,TAU); x.fill(); if(big||s.type==='village'||s.type==='outpost'){x.fillText(s.name,a,b-7);}}
 const p=veh.p, [a,b]=P(p[0],p[2]), f=qrot(veh.q,[1,0,0]); x.fillStyle='#e8251a'; x.beginPath(); x.arc(a,b,5,0,TAU); x.fill(); x.strokeStyle='#e8251a'; x.lineWidth=2; x.beginPath(); x.moveTo(a,b); x.lineTo(a+f[0]*14,b+f[2]*14); x.stroke();
 x.fillStyle='rgba(0,0,0,.55)'; x.fillRect(0,530,560,30); x.fillStyle='#fff'; x.textAlign='left'; x.fillText(`World ${SEED} · M closes the map · N makes a new world (free play)`,10,549);}
// ---------- cameras ----------
// @@SYSUI@@
const CAMS0=[['chase','Chase'],['cockpit','Cockpit'],['wheel','Wheel'],['orbit','Orbit']]; var CAMS=CAMS0; let bayO={th:0.35,ph:0.62,d:2.1}, camSnap=true, orbit={th:0.6,ph:0.35,d:9};
function cycleCam(){const i=CAMS.findIndex(c=>c[0]===S.cam);S.cam=CAMS[(i+1)%CAMS.length][0];syncCam();save();camSnap=true;sendCfg();}
const segCam=$('segCam'); function camList(){CAMS=veh&&veh.sys&&!ride?CAMS0.concat([['bay','Engine bay']]):CAMS0; if(S.cam==='bay'&&CAMS===CAMS0)S.cam='chase'; segCam.innerHTML=CAMS.map(([k,t])=>`<button type="button" data-v="${k}">${t}</button>`).join('');} camList();
const syncCam=()=>{for(const b of segCam.children)b.setAttribute('aria-pressed',String(b.dataset.v===S.cam));}; syncCam();
segCam.onclick=e=>{const b=e.target.closest('button');if(!b)return;S.cam=b.dataset.v;syncCam();save();camSnap=true;sendCfg();};
{const cv=$('gl'), pts=new Map(); cv.addEventListener('pointerdown',e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);});
 cv.addEventListener('pointermove',e=>{if(pts.has(e.pointerId)&&S.cam==='cockpit'&&KIND==='plane'&&e.pointerType==='mouse'){const p=pts.get(e.pointerId); HL.yaw=Math.max(-2.6,Math.min(2.6,HL.yaw+(e.clientX-p[0])*0.005)); HL.pitch=Math.max(-0.8,Math.min(1.3,HL.pitch-(e.clientY-p[1])*0.005)); pts.set(e.pointerId,[e.clientX,e.clientY]); return;}
  if(pts.has(e.pointerId)&&S.cam==='bay'){const p=pts.get(e.pointerId); bayO.th+=(e.clientX-p[0])*0.008; bayO.ph=Math.max(-0.2,Math.min(1.45,bayO.ph+(e.clientY-p[1])*0.006)); pts.set(e.pointerId,[e.clientX,e.clientY]); return;}
  if(!pts.has(e.pointerId)||S.cam!=='orbit')return;const p=pts.get(e.pointerId);orbit.th+=(e.clientX-p[0])*0.008;orbit.ph=Math.max(0.02,Math.min(1.4,orbit.ph+(e.clientY-p[1])*0.006));pts.set(e.pointerId,[e.clientX,e.clientY]);});
 for(const ev of ['pointerup','pointercancel'])cv.addEventListener(ev,e=>pts.delete(e.pointerId));
 cv.addEventListener('dblclick',()=>{HL.yaw=0; HL.pitch=0;});
 cv.addEventListener('wheel',e=>{if(S.cam==='bay'){e.preventDefault(); bayO.d=Math.max(0.6,Math.min(6,bayO.d*Math.exp(e.deltaY*0.001))); return;} if(S.cam!=='orbit')return;e.preventDefault();orbit.d=Math.max(2,Math.min(60,orbit.d*Math.exp(e.deltaY*0.001)));},{passive:false});}
const HL={yaw:0,pitch:0,g:0};   // the pilot's head: look angles (drag in the cockpit view) and the g it is pushed down by
const camPos=R?new THREE.Vector3():null, camLook=R?new THREE.Vector3():null, camOff=R?new THREE.Vector3():null, lookOff=R?new THREE.Vector3():null;
function camera(dt){const c=R.cam, car=veh.car, p=new THREE.Vector3(...veh.p), ex=qrot(veh.q,[1,0,0]), ey=qrot(veh.q,[0,1,0]), ez=qrot(veh.q,[0,0,1]);
 const toW=(b)=>{const r=qrot(veh.q,b);return new THREE.Vector3(veh.p[0]+r[0],veh.p[1]+r[1],veh.p[2]+r[2]);};
 let pos,look,k=1-Math.exp(-dt*5);
 if(S.cam==='chase'){const sp=Math.hypot(veh.v[0],veh.v[2]), dir=sp>3?[veh.v[0]/sp,0,veh.v[2]/sp]:[ex[0],0,ex[2]], dl=Math.hypot(dir[0],dir[2])||1, dist=car.len*1.35+2;
  pos=p.clone().add(new THREE.Vector3(-dir[0]/dl*dist,car.ht*0.9+1.2,-dir[2]/dl*dist)); look=p.clone().add(new THREE.Vector3(dir[0]/dl*4,0.6,dir[2]/dl*4)); k=1-Math.exp(-dt*4);}
 else if(S.cam==='cockpit'&&ride&&KIND==='plane'&&ride3&&ride3.cockpit){const cp=ride3.cockpit, e=cp.eye, n=ride.onGround?1:(ride.nz||1);
  HL.g+=((n-1)-HL.g)*Math.min(1,dt*6); const sag=Math.max(-0.05,Math.min(0.08,HL.g*0.011)), am=ride.P.amax||0.3;
  const buf=((ride.stall||(ride.alpha||0)>0.85*am)&&!ride.onGround?0.006*Math.min(1,ride.V/50):0)+(ride.onGround?0.0025*Math.min(1,ride.V/40):0)+(ride.M>0.95&&ride.M<1.05?0.003:0);
  const sh=()=>(Math.random()-0.5)*2*buf, ep=[e.x+sh(),e.y-sag+sh(),e.z+sh()], hp=HL.pitch+(cp.pitch0||0), cy=Math.cos(hp), dir=[cy*Math.cos(HL.yaw),Math.sin(hp),cy*Math.sin(HL.yaw)];
  pos=toW(ep); look=toW([ep[0]+dir[0]*30,ep[1]+dir[1]*30,ep[2]+dir[2]*30]); k=1;}
 else if(S.cam==='cockpit'&&ride){pos=toW(KIND==='plane'?[ride.P.len*(0.36-ride.P.cock)-0.35*ride.u,(ride.P.cockY||0.78)*ride.u*(ride.P.jet?1:1),0]:[0.05,0.82,0]); look=toW(KIND==='plane'?[40,0.5,0]:[20,0.3,0]); k=1;}
 else if(S.cam==='wheel'&&ride){pos=toW(KIND==='plane'?[2*ride.u,1.2*ride.u,-ride.P.b*0.65]:[0.3,0.1,-2.6]); look=toW([KIND==='plane'?-1:0,0,0]); k=1;}
 else if(S.cam==='bay'){const cp=Math.cos(bayO.ph), c0=det()?det().cf.bay:[1.62,0.08,0]; pos=toW([c0[0]+bayO.d*cp*Math.cos(bayO.th),c0[1]+bayO.d*Math.sin(bayO.ph),bayO.d*cp*Math.sin(bayO.th)]); look=toW(c0); k=1;}
 else if(S.cam==='cockpit'&&det()){const e=det().cf.eye; pos=toW(e); look=toW([20,e[1]-1.24,e[2]]); k=1;}
 else if(S.cam==='cockpit'){pos=toW([-0.15*car.wb+(car.style==='911'?-0.1:0),(car.ht||1.3)-car.h-0.32,0.36]); look=toW([20,(car.ht||1.3)-car.h-0.9,0.36]); k=1;}
 else if(S.cam==='wheel'){pos=toW([veh.C[0].x+1.6,car.rt-car.h+0.3,-car.tf/2-1.4]); look=toW([veh.C[0].x,car.rt-car.h+0.35,-car.tf/2+0.1]); k=1;}
 else {pos=p.clone().add(new THREE.Vector3(Math.cos(orbit.ph)*Math.cos(orbit.th)*orbit.d,Math.sin(orbit.ph)*orbit.d+0.5,Math.cos(orbit.ph)*Math.sin(orbit.th)*orbit.d)); look=p.clone(); k=1;}
 const inCk=S.cam==='cockpit'&&KIND==='plane'; const gy=T.height(pos.x,pos.z)+(S.cam==='bay'?0.05:0.4); if(pos.y<gy&&!inCk)pos.y=gy;
 // smooth the offset from the vehicle, not the world position: a world-space lag puts the camera v/4 behind (50 m at 400 kn)
 pos.sub(p); look.sub(p); if(camSnap){camOff.copy(pos);lookOff.copy(look);camSnap=false;} else {camOff.lerp(pos,k);lookOff.lerp(look,k);} camPos.copy(p).add(camOff); camLook.copy(p).add(lookOff); {const gy2=T.height(camPos.x,camPos.z)+(S.cam==='bay'?0.05:0.4); if(camPos.y<gy2&&!inCk)camPos.y=gy2;}
 {const v=$('view'), W=v.clientWidth, off=S.cam==='bay'&&SP.on&&W>760?-172:0; if(off)c.setViewOffset(W,v.clientHeight,off,0,W,v.clientHeight); else if(c.view&&c.view.enabled)c.clearViewOffset();}
 c.position.copy(camPos); c.up.set(0,1,0); if(S.cam==='cockpit'){c.up.set(ey[0],ey[1],ey[2]);} c.lookAt(camLook);
 // depth precision: the near plane decides it (it falls as near/z²), so keep near as far out as the view allows and far no
 // further than the fog hides. With near 0.05 m and far 20 km, two surfaces 5 cm apart fought for the same pixel beyond
 // about 100 m, which showed as flickering roads, markings and paving.
 const cd=camPos.distanceTo(p); c.near=S.cam==='cockpit'?0.12:Math.min(1.5,Math.max(S.cam==='bay'?0.05:0.12,S.cam==='bay'?0.05:cd*0.08));
 c.fov=S.cam==='cockpit'?(inCk&&ride3&&ride3.cockpit?ride3.cockpit.fov:70):58; if(KIND==='plane'){c.far=11000; if(R.scene.fog&&R.scene.fog.far<7500){R.scene.fog.near=900; R.scene.fog.far=7500;}} else {c.far=3600; if(R.scene.fog&&R.scene.fog.far<2600){R.scene.fog.near=300; R.scene.fog.far=2600;}} c.updateProjectionMatrix();
 // the shadow camera follows the vehicle in whole shadow-map texels, so shadow edges do not crawl as it moves
 const so=SUNOFF, sl=Math.hypot(so[0],so[1],so[2]), d=[-so[0]/sl,-so[1]/sl,-so[2]/sl], rgt=[d[2],0,-d[0]], rl=Math.hypot(rgt[0],rgt[2])||1; rgt[0]/=rl; rgt[2]/=rl;
 const upL=[rgt[1]*d[2]-rgt[2]*d[1],rgt[2]*d[0]-rgt[0]*d[2],rgt[0]*d[1]-rgt[1]*d[0]], tx=36/2048, a1=p.x*rgt[0]+p.z*rgt[2], a2=p.x*upL[0]+p.y*upL[1]+p.z*upL[2], e1=Math.round(a1/tx)*tx-a1, e2=Math.round(a2/tx)*tx-a2;
 const sp=p.clone().add(new THREE.Vector3(rgt[0]*e1+upL[0]*e2,upL[1]*e2,rgt[2]*e1+upL[2]*e2)); R.sun.position.set(sp.x+so[0],sp.y+so[1],sp.z+so[2]); R.sun.target.position.copy(sp);}
// ---------- side panel ----------
const toggle=(id,key,on,off,cb)=>{const b=$(id);const sync=()=>{b.setAttribute('aria-pressed',String(!!S[key]));b.textContent=S[key]?on:off;};sync();b.onclick=()=>{S[key]=!S[key];sync();save();cb&&cb();};};
toggle('abs','abs','ABS on','ABS off',()=>veh.abs=S.abs); toggle('tc','tc','Traction control on','Traction control off',()=>{veh.tc=S.tc; if(ride)ride.aw=S.tc;});
toggle('auto','auto','Automatic','Manual (E / Q)',()=>veh.auto=S.auto); toggle('see','see','See-through body','Solid body',()=>car3&&car3.setSee(S.see)); toggle('mouse','mouse','Mouse steering on','Mouse steering');
if(RLIST){$('car').innerHTML=RLIST.map(k=>`<option value="${k}">${(KIND==='bike'?BIKES:PLANES)[k].name}</option>`).join(''); $('car').onchange=()=>{RKEY=$('car').value;spawn();}; if(KIND==='plane')$('spawn').innerHTML='<option value="runway">Desert airstrip</option><option value="afb">Air force base runway</option><option value="air">In the air</option>';}
else if(!['gt3','vy','tt'].includes(opts.car||'gt3')){const o=document.createElement('option');o.value=opts.car;o.textContent=CARS[opts.car].name;$('car').appendChild(o);} if(RLIST){$('car').value=RKEY; $('car').disabled=!!CHID;} else {$('car').value=S.car; $('car').disabled=LOCK; $('car').onchange=()=>{if(LOCK)return;S.car=$('car').value;save();spawn();};}
if(KIND!=='plane'&&T.W){for(const [v,t] of [['town','Town: '+(T.W.townName||'')],['afb','Air force base']])if(T.SPAWN[v]){const o=document.createElement('option'); o.value=v; o.textContent=t; $('spawn').appendChild(o);}}
if(!T.SPAWN[S.spawn]&&S.spawn!=='air')S.spawn=KIND==='plane'?'runway':'circuit';
$('spawn').value=S.spawn; $('spawn').disabled=MODE!=='free'; $('spawn').onchange=()=>{S.spawn=$('spawn').value;save();spawn();};
$('recover').onclick=recover;
const volEl=$('vol'); volEl.value=S.vol; const volLab=()=>$('oVol').textContent=S.vol+'%'; volLab(); volEl.oninput=()=>{S.vol=+volEl.value;volLab();save();sendCfg();};
const side=$('side'), tgl=$('toggleSide'); const syncSide=()=>{side.classList.toggle('closed',!S.side);tgl.setAttribute('aria-expanded',String(S.side));tgl.textContent=S.side?'Hide garage':'Garage';}; syncSide();
tgl.onclick=()=>{S.side=!S.side;syncSide();save();};
// ---------- sound: engine + shocks + tyres in one worklet ----------
let AU=null;
function worldSynth(sr,A,B,C){A=A||shockSynth;B=B||engSynth;C=C||createJetSynth; const a=A(sr), b=B(sr), tl=new Float32Array(4096), tr=new Float32Array(4096); let j=null, jet=false;
 // cockpit warnings: stick shaker, overspeed clacker, GPWS whoop, over-G buzzer, fire bell, master warning, bank-angle tone.
 // 'drive' pushes them into the limiter on purpose (the loud setting); the final tanh keeps every sample inside full scale.
 const W={on:{},drive:0}; let t=0, ph=[0,0,0,0,0,0,0,0];
 const sq=(p)=>(p%1)<0.5?1:-1, tri=(p)=>4*Math.abs((p%1)-0.5)-1;
 function warn(){let v=0, n=0; const o=W.on; t+=1/sr;
  if(o.stall){ph[0]+=28/sr; v+=sq(ph[0])*(0.6+0.4*sq(t*7)); n++;}                                   // stick shaker: 28 Hz rattle
  if(o.overspeed){const c=(t*9)%1; v+=(c<0.035?1:0)*sq(t*2400)+(c<0.08?0.6:0)*Math.sin(t*2*Math.PI*1300); n++;}   // clacker: 9 clicks a second
  if(o.pullup){const sw=(t*1.25)%1, f=sw<0.6?380+sw/0.6*900:0; ph[1]+=f/sr; v+=sw<0.6?sq(ph[1]):0; n++;}   // GPWS whoop
  if(o.gload){ph[2]+=420/sr; v+=sq(ph[2])*((t*5)%1<0.6?1:0); n++;}                                    // over-G buzzer
  if(o.fire){const c=(t*3.2)%1; ph[3]+=950/sr; v+=Math.sin(ph[3]*2*Math.PI)*Math.exp(-c*6)*1.6+Math.sin(ph[3]*2*Math.PI*2.76)*Math.exp(-c*9)*0.8; n++;}   // fire bell
  if(o.master){const c=(t*2)%1; ph[4]+=(c<0.5?1000:1450)/sr; v+=tri(ph[4])*1.2; n++;}                 // master warning hi-lo
  if(o.bank){ph[5]+=(((t*4)|0)%2?660:880)/sr; v+=sq(ph[5])*((t*2)%1<0.7?1:0); n++;}                   // bank angle
  if(o.gear){ph[7]+=290/sr; v+=sq(ph[7])*0.9; n++;}                                                  // gear horn: steady
  if(o.gearspd){const c=(t*6)%1; v+=(c<0.04?1:0)*sq(t*1900); n++;}                                    // gear overspeed: slower clacker
  if(o.sink){ph[6]+=520/sr; v+=sq(ph[6])*((t*6)%1<0.5?1:0); n++;}                                     // sink rate
  return n?v*W.drive/Math.sqrt(n):0;}
 // impact: a low thump and a crackle of noise that decays over about 2 s (big = a jet hitting the ground)
 let bm=0, bmBig=0, bl=0, bl2=0, bs=12345; const bn=()=>{bs=(bs*1664525+1013904223)>>>0; return bs/2147483648-1;};
 function boom(){if(bm<=1e-4)return 0; bm*=1-(bmBig?1.6:4)/sr; const x=bn(); bl+=(x-bl)*(bmBig?0.02:0.05); bl2+=(bl-bl2)*0.08; return (bl2*7+x*0.25*bm)*bm*(bmBig?1.4:0.8);}
 return {msg(m){if(m.type==='boom'){bm=1; bmBig=m.big?1:0; return;} if(m.type==='warn'){W.on=m.on||{}; W.drive=m.drive||0; return;} if(m.type==='jetmode'){jet=!!m.on; if(jet&&!j)j=C(sr);} else if(m.type==='jet'){if(j)j.set(m);} else if(m.type==='eng'||m.type==='ecfg')b.msg(m); else a.msg(m);},
  proc(L,R,n){a.proc(L,R,n); if(jet&&j)j.proc(tl,tr,n); else b.proc(tl,tr,n); const any=W.drive>0&&Object.values(W.on).some(x=>x);
   for(let i=0;i<n;i++){const w=(any?warn():0)+boom(), duck=any?0.35:1; L[i]=Math.tanh((L[i]+tl[i])*duck+w); if(R)R[i]=Math.tanh((R[i]+tr[i])*duck+w);}}};}
async function startAudio(){const Ctx=window.AudioContext||window.webkitAudioContext; if(!Ctx)return null; const ctx=new Ctx(); await ctx.resume(); let post,node;
 try{const src='const S=('+shockSynth.toString()+'),E=('+engSynth.toString()+'),J=('+createJetSynth.toString()+'),W=('+worldSynth.toString()+');'+`class P extends AudioWorkletProcessor{constructor(){super();this.s=W(sampleRate,S,E,J);this.port.onmessage=e=>this.s.msg(e.data);}process(i,o){const L=o[0][0],R=o[0][1]||null;this.s.proc(L,R,L.length);return true;}}registerProcessor('world-synth',P);`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src],{type:'application/javascript'}))); node=new AudioWorkletNode(ctx,'world-synth',{numberOfInputs:0,outputChannelCount:[2]}); node.connect(ctx.destination); post=m=>node.port.postMessage(m);}
 catch(e){const syn=worldSynth(ctx.sampleRate); node=ctx.createScriptProcessor(1024,0,2); node.onaudioprocess=ev=>syn.proc(ev.outputBuffer.getChannelData(0),ev.outputBuffer.getChannelData(1),ev.outputBuffer.length); node.connect(ctx.destination); post=m=>syn.msg(m);}
 return {ctx,post};}
function sendCfg(){if(!AU||!veh)return; AU.post({type:'jetmode',on:ride&&ride.jet?1:0}); if(ride&&ride.jet){AU.post({type:'cfg',listen:'out',corner:-1,vol:0.0001,tf:[],big:1}); return;} const e=ENGINES[veh.dt0.engine], cab=S.cam==='cockpit', wheelCam=S.cam==='wheel';
 AU.post({type:'ecfg',fire:e.fire,bank:e.bank,banks:e.exhaust.banks,muf:e.exhaust.muf,intake:e.exhaust.intake,mech:e.exhaust.mech,cyl:e.cyl,redline:e.redline,listen:cab?'cabin':'chase',vol:S.vol/100*0.8});
 const tf=veh.shocks.map((sh,c)=>sh.tubes.length?sh.tubes.map((t,i)=>(1300+230*i+(c&1?40:0)+(c>1?-60:0))*Math.sqrt(60/Math.max(30,sh.pd*1000))):[3000]);
 AU.post({type:'cfg',listen:cab?'cabin':wheelCam?'shock':'out',corner:wheelCam?0:-1,vol:S.vol/100*0.75,tf,big:Math.sqrt(Math.max(1,veh.car.m/1500))});}
// ---------- challenges: one objective, a timer or a score, a result sent to the page (R restarts) ----------
let CH=null; const chEl=document.createElement('div'); chEl.style.cssText='position:absolute;left:16px;top:120px;min-width:230px;max-width:min(340px,80vw);padding:12px 14px;border-radius:12px;background:rgba(10,14,20,.82);color:#fff;font:14px/1.4 Inter,system-ui,sans-serif;z-index:6;display:none';
{const host=$('msg')&&$('msg').parentNode; if(host)host.appendChild(chEl);}
const AFB=()=>T.W&&T.W.afb&&T.W.afb.r, rwy=(x,z)=>{const r=AFB(); if(!r)return [0,0]; const dx=x-r.cx, dz=z-r.cz; return [dx*r.c+dz*r.s, -dx*r.s+dz*r.c];};   // runway coordinates: u along (threshold at -1600), v across
const CHDEF={
 drag400:{title:'Quarter mile',goal:'Standing start. The clock starts when the car moves and stops at 402 m.',
  tick(c,dt){const sp=Math.abs(veh.speed); if(c.st==='ready'&&sp>0.3){c.st='run'; c.t=0; c.p0=veh.p.slice();} if(c.st!=='run')return;
   c.t+=dt; const d=Math.hypot(veh.p[0]-c.p0[0],veh.p[2]-c.p0[2]); c.line=`${d.toFixed(0)} m · ${c.t.toFixed(2)} s · ${Math.round(sp*3.6)} km/h`; if(veh.crash)return chFail(c,'Crashed');
   if(d>=402.336)chDone(c,c.t,`${c.t.toFixed(3)} s · trap ${Math.round(sp*3.6)} km/h`);}},
 jump:{title:'Desert jump',goal:'You have 90 s on the desert jumps. Your longest jump counts (all four wheels off the ground).',
  tick(c,dt){c.st='run'; c.t+=dt; const air=veh.C.every(w=>w.air); if(air&&!c.a0)c.a0=veh.p.slice(); if(!air&&c.a0){const d=Math.hypot(veh.p[0]-c.a0[0],veh.p[2]-c.a0[2]); if(d>2&&!veh.crash)c.best=Math.max(c.best||0,d); c.a0=null;}
   c.line=`Best ${(c.best||0).toFixed(1)} m · ${Math.max(0,90-c.t).toFixed(0)} s left`; if(c.t>=90)c.best?chDone(c,c.best,`${c.best.toFixed(1)} m`):chFail(c,'No jump landed');}},
 bikejump:{title:'Motocross jump',goal:'KTM 450 on the desert jumps. You have 90 s. Your longest landed jump counts; land harder than about 9 m/s and it does not.',
  tick(c,dt){c.st='run'; c.t+=dt; if(ride.air&&!c.a0)c.a0=[ride.x,ride.z]; if(!ride.air&&c.a0){const d=Math.hypot(ride.x-c.a0[0],ride.z-c.a0[1]); if(d>2&&!ride.crash){c.best=Math.max(c.best||0,d); c.msg=`Last jump ${d.toFixed(1)} m`;} c.a0=null;}
   if(ride.crash){if(!c.crashT)c.crashT=c.t; if(c.t-c.crashT>2){Object.assign(ride,{crash:null,phi:0,dphi:0,th:0,dth:0,v:0,delta:0,air:false}); ride.y=T.height(ride.x,ride.z); c.crashT=0;}}
   c.line=`Best ${(c.best||0).toFixed(1)} m · ${Math.max(0,90-c.t).toFixed(0)} s left`+(c.msg?` · ${c.msg}`:''); if(c.t>=90)c.best?chDone(c,c.best,`${c.best.toFixed(1)} m`):chFail(c,'No jump landed');}},
 wheelie:{title:'Longest wheelie',goal:'On the base runway. Wheelie control is off. Lift the front and hold it: the distance with the front wheel up counts. You have 2 minutes.',
  init(){ride.aw=false;}, tick(c,dt){c.st='run'; c.t+=dt; const up=ride.th>0.06; if(up){c.cur=(c.cur||0)+ride.v*dt;} else if(c.cur){if(!ride.crash)c.best=Math.max(c.best||0,c.cur); c.cur=0;}
   if(ride.crash){c.cur=0; if(!c.crashT)c.crashT=c.t; if(c.t-c.crashT>1.5){Object.assign(ride,{crash:null,phi:0,dphi:0,th:0,dth:0,v:0,delta:0}); c.crashT=0;}}
   c.line=`Now ${(c.cur||0).toFixed(0)} m · best ${(c.best||0).toFixed(0)} m · ${Math.max(0,120-c.t).toFixed(0)} s left`; if(c.t>=120)c.best?chDone(c,c.best,`${c.best.toFixed(0)} m`):chFail(c,'No wheelie landed');}},
 bikevmax:{title:'Runway top speed',goal:'Superbike on the 3.2 km runway. Go as fast as you can and stay on the runway. The run ends at its far end.',
  tick(c,dt){c.st='run'; const [u,v]=rwy(ride.x,ride.z); c.best=Math.max(c.best||0,ride.v*3.6); c.line=`${Math.round(ride.v*3.6)} km/h · best ${Math.round(c.best)} km/h · ${Math.round(1600-u)} m left`;
   if(ride.crash)return chFail(c,'Crashed'); if(Math.abs(v)>24)return chFail(c,'Left the runway'); if(u>1580)chDone(c,c.best,`${Math.round(c.best)} km/h`);}},
 landspit:{title:'Spitfire landing',goal:'On final to the base runway. Touch down gently near the 150 m aiming point, on the centre line, and stop on the runway. Score out of 1000.',
  init(){chApproach(2500,140,58,0.3,false);}, tick(c,dt){chLanding(c,dt,{target:150,sink:2.5});}},
 land737:{title:'Airliner landing',goal:'On a 3° approach with flaps out. The PAPI lights left of the runway show two white and two red on the glide path. Touch down on the aiming-point blocks 400 m past the threshold, below 3 m/s, on the centre line, and stop on the runway. Score out of 1000.',
  init(){chApproach(6000,320,72,0.42,true);}, tick(c,dt){chLanding(c,dt,{target:400,sink:3});}},
 climb22:{title:'Time to 10,000 m',goal:'Raptor on the base runway. The clock starts when you move. Climb to 10,000 m above sea level as fast as you can.',
  tick(c,dt){if(c.st==='ready'&&ride.V>2){c.st='run'; c.t=0;} if(c.st!=='run')return; c.t+=dt; c.line=`${Math.round(ride.p[1])} m · ${c.t.toFixed(1)} s · Mach ${ride.M.toFixed(2)}`; if(ride.crash)return chFail(c,ride.crash.msg); if(ride.p[1]>=10000)chDone(c,c.t,`${c.t.toFixed(1)} s`);}},
 stagevy:{title:'Gravel stage',goal:'Berlina wagon on the 1.7 km gravel stage. The clock starts when you move. Pass every split marker; the run ends at the flag.',
  init(){chStageInit();}, tick(c,dt){chStage(c,dt,false);}},
 enduro:{title:'Enduro stage',goal:'KTM 450 on the 1.7 km gravel stage. The clock starts when you move. A fall costs you the time to pick the bike up. Pass every split marker.',
  init(){chStageInit();}, tick(c,dt){chStage(c,dt,true);}},
 gates:{title:'Low-level gates',goal:'Hornet at 150 m and 400 kn. Fly through the 12 gates in order as fast as you can. A missed gate adds 10 s. The next gate is orange.',
  init(){chGatesInit();}, tick(c,dt){chGates(c,dt);}},
 xwind:{title:'Crosswind landing',goal:'Airliner on a 6 km final with 20 kn of crosswind from the left, gusting. Crab into the wind, kick it straight just before touchdown, keep the upwind wing down. Aim for the blocks 400 m in; two white, two red on the PAPI. Score out of 1000.',
  init(){const r=AFB(); if(r){const spd=10.3; WIND_FIX={x:-r.s*spd,z:r.c*spd,gust:0.7,from:Math.atan2(r.s,r.c),spd}; ride.wind=windVec();} chApproach(6000,320,72,0.42,true); ride.q=qmul(qax([0,1,0],Math.asin(10.3/72)),ride.q);}, tick(c,dt){chLanding(c,dt,{target:400,sink:3});}},
 mach2:{title:'Mach 2 dash',goal:'Starfighter at 9,000 m and Mach 0.8. Reach Mach 2.0 as fast as you can (X lights the afterburner).',
  init(){ride.p=[ride.p[0],9000,ride.p[2]]; const f=qrot(ride.q,[1,0,0]); ride.v=f.map(q=>q*240); ride.lever=1; ride.jet.S.n=0.97;},
  tick(c,dt){c.st='run'; c.t+=dt; c.line=`Mach ${ride.M.toFixed(2)} · ${c.t.toFixed(1)} s · ${Math.round(ride.p[1])} m`; if(ride.crash)return chFail(c,ride.crash.msg); if(ride.M>=2)chDone(c,c.t,`${c.t.toFixed(1)} s`); if(c.t>600)chFail(c,'Out of time');}}};
// ---- course markers shared by the stage and gate challenges ----
let CHG=null; function chMarks(list,mk){if(!R)return; if(CHG)R.scene.remove(CHG); CHG=new THREE.Group(); list.forEach((p,i)=>{const m=mk(p,i); m.userData.i=i; CHG.add(m);}); R.scene.add(CHG);}
function chMarkState(cur){if(!CHG)return; for(const m of CHG.children){const i=m.userData.i; m.visible=i>=cur; const on=i===cur; m.traverse(o=>{if(o.material&&o.material.color&&o.userData.tint)o.material.color.setHex(on?0xff7a1a:0xf2f2f2);});}}
function chStageInit(){const g=T.grav, L=[0]; for(let i=1;i<g.length;i++)L.push(L[i-1]+Math.hypot(g[i][0]-g[i-1][0],g[i][1]-g[i-1][1])); const tot=L[L.length-1], cps=[];
 for(let k=1;k<=8;k++){const d=tot*k/8-(k===8?6:0); let i=1; while(i<L.length-1&&L[i]<d)i++; const t=(d-L[i-1])/(L[i]-L[i-1]), x=g[i-1][0]+(g[i][0]-g[i-1][0])*t, z=g[i-1][1]+(g[i][1]-g[i-1][1])*t; cps.push({x,z,h:Math.atan2(g[i][1]-g[i-1][1],g[i][0]-g[i-1][0]),d});}
 CH.cps=cps; CH.k=0; CH.splits=[];
 chMarks(cps,(p,i)=>{const G=new THREE.Group(), y=T.height(p.x,p.z), last=i===cps.length-1, mat=()=>{const m=new THREE.MeshLambertMaterial({color:0xf2f2f2}); return m;};
  for(const sd of [-1,1]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.12,4.5,8),mat()); pole.material.userData={}; pole.userData.tint=true; const ox=-Math.sin(p.h)*7*sd, oz=Math.cos(p.h)*7*sd; pole.position.set(p.x+ox,T.height(p.x+ox,p.z+oz)+2.25,p.z+oz); G.add(pole);}
  const ban=new THREE.Mesh(new THREE.BoxGeometry(0.3,last?1.2:0.6,14),new THREE.MeshLambertMaterial({color:last?0x111111:0xf2f2f2})); ban.userData.tint=!last; ban.position.set(p.x,y+4.4,p.z); ban.rotation.y=-p.h; G.add(ban); return G;});
 chMarkState(0);}
function chStage(c,dt,bike){const v=bike?ride:null, sp=bike?ride.v:Math.abs(veh.speed); if(c.st==='ready'&&sp>0.5){c.st='run'; c.t=0;} if(c.st!=='run'){c.line='Move off to start the clock'; return;}
 c.t+=dt; const p=veh.p, cp=c.cps[c.k];
 if(bike&&ride.crash){if(!c.crashT)c.crashT=c.t; if(c.t-c.crashT>2.5){Object.assign(ride,{crash:null,phi:0,dphi:0,th:0,dth:0,v:0,delta:0}); ride.y=T.height(ride.x,ride.z); c.crashT=0;}}
 if(Math.hypot(p[0]-cp.x,p[2]-cp.z)<16){c.splits.push(c.t); c.k++; chMarkState(c.k); if(c.k>=c.cps.length)return chDone(c,c.t,`${c.t.toFixed(2)} s`);}
 const nx=c.cps[c.k]; c.line=`${c.t.toFixed(1)} s · split ${c.k}/${c.cps.length-1} · ${Math.round(Math.hypot(p[0]-nx.x,p[2]-nx.z))} m to the next marker · ${Math.round(sp*3.6)} km/h`+(c.splits.length?` · last split ${c.splits[c.splits.length-1].toFixed(1)} s`:'');}
function chGatesInit(){const r=AFB(); if(!r)return; const yaw=Math.atan2(r.s,-r.c), x0=r.cx-600*r.c, z0=r.cz-600*r.s, gates=[];   // over the runway, flying back along the approach towards the middle of the world
 let x=x0, z=z0, h=Math.atan2(-r.s,-r.c), sd=1;
 const top=(ax,az,bx,bz)=>{let m=-1e9; for(let t=0;t<=1;t+=0.05){const px=ax+(bx-ax)*t, pz=az+(bz-az)*t; m=Math.max(m,T.height(px,pz));} return m;};
 for(let i=0;i<12;i++){let best=null; for(let k=-4;k<=4;k++){const hh=h+k*0.16*sd, D=1400, bx=x+Math.cos(hh)*D, bz=z+Math.sin(hh)*D; if(Math.hypot(bx-r.cx,bz-r.cz)<700)continue; const m=top(x,z,bx,bz)+Math.abs(k)*6+(i>0&&k===0?25:0)+(Math.abs(bx)>6800||Math.abs(bz)>6800?1e4:0); if(!best||m<best.m)best={m,hh,bx,bz};}
  sd=-sd; const y=Math.max(top(best.bx-Math.cos(best.hh)*300,best.bz-Math.sin(best.hh)*300,best.bx+Math.cos(best.hh)*300,best.bz+Math.sin(best.hh)*300),T.height(best.bx,best.bz))+55;
  gates.push({x:best.bx,y,z:best.bz,h:best.hh}); x=best.bx; z=best.bz; h=best.hh;}
 CH.gates=gates; CH.k=0; CH.pen=0; CH.R=32;
 const y0=Math.max(T.height(x0,z0),T.W.afb.h)+150; ride.q=qmul(qax([0,1,0],yaw),qax([0,0,1],0.03)); ride.ctl.gearDn=0; ride.gearPos=0; ride.p=[x0,y0,z0]; ride.v=[Math.cos(yaw)*205,0,-Math.sin(yaw)*205]; ride.w=[0,0,0]; ride.lever=0.85; if(ride.jet)ride.jet.S.n=0.9; ride.onGround=false;
 chMarks(gates,(g)=>{const G=new THREE.Group(), m=new THREE.Mesh(new THREE.TorusGeometry(CH.R,1.6,8,48),new THREE.MeshBasicMaterial({color:0xf2f2f2})); m.userData.tint=true; m.rotation.y=-g.h+Math.PI/2; m.position.set(g.x,g.y,g.z); G.add(m);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.8,0.8,g.y-CH.R-T.height(g.x,g.z),6),new THREE.MeshLambertMaterial({color:0x8a8f96})); pole.position.set(g.x,(g.y-CH.R+T.height(g.x,g.z))/2,g.z); G.add(pole); return G;});
 chMarkState(0);}
function chGates(c,dt){c.st='run'; c.t+=dt; if(ride.crash)return chFail(c,ride.crash.msg); const g=c.gates[c.k], p=ride.p, fx=Math.cos(g.h), fz=Math.sin(g.h), d=(p[0]-g.x)*fx+(p[2]-g.z)*fz;
 if(c.d!=null&&c.d<0&&d>=0){const lat=-(p[0]-g.x)*fz+(p[2]-g.z)*fx, vert=p[1]-g.y, ok=Math.hypot(lat,vert)<c.R; if(!ok)c.pen+=10; c.msg=ok?'Gate '+(c.k+1)+' clean':'Gate '+(c.k+1)+' missed · +10 s'; c.k++; c.d=null; chMarkState(c.k); if(c.k>=c.gates.length){const tot=c.t+c.pen; return chDone(c,tot,`${tot.toFixed(1)} s (${c.t.toFixed(1)} s flying + ${c.pen} s penalties)`);} return;}
 c.d=d; const n=c.gates[c.k], dx=n.x-p[0], dz=n.z-p[2], f=qrot(ride.q,[1,0,0]), brg=Math.atan2(f[0]*dz-f[2]*dx,f[0]*dx+f[2]*dz)*180/Math.PI, dy=n.y-p[1];
 c.line=`Gate ${c.k+1}/12 · ${(Math.hypot(dx,dz)/1000).toFixed(1)} km · ${Math.abs(brg)<4?'ahead':Math.round(Math.abs(brg))+'° '+(brg>0?'right':'left')} · ${Math.abs(dy)<15?'level':Math.round(Math.abs(dy))+' m '+(dy>0?'higher':'lower')} · ${c.t.toFixed(1)} s`+(c.pen?` · +${c.pen} s`:'')+(c.msg?` · ${c.msg}`:'');}
function chApproach(dist,hAgl,V,lever,flaps){const r=AFB(); if(!r)return; const u=-1600-dist, x=r.cx+u*r.c, z=r.cz+u*r.s, yaw=Math.atan2(-r.s,r.c), gs=Math.atan2(hAgl,dist);
 ride.q=qmul(qax([0,1,0],yaw),qax([0,0,1],-gs+0.04)); const f=qrot(ride.q,[1,0,0]); ride.p=[x,Math.max(T.W.afb.h+hAgl,T.height(x,z)+60),z]; ride.v=[Math.cos(yaw)*V*Math.cos(gs),-Math.sin(gs)*V,-Math.sin(yaw)*V*Math.cos(gs)]; ride.w=[0,0,0]; ride.lever=lever; ride.ctl.flaps=flaps; ride.ctl.gearDn=1; ride.gearPos=1; if(ride.jet)ride.jet.S.n=0.7; else ride.E.w=ride.P.gov*Math.PI/30*0.9; ride.onGround=false;}
function chLanding(c,dt,o){c.st='run'; c.t+=dt; const [u,v]=rwy(ride.p[0],ride.p[2]), agl=ride.p[1]-T.height(ride.p[0],ride.p[2]);
 if(ride.crash)return chFail(c,ride.crash.msg);
 if(!c.td){c.vy=ride.v[1]; if(ride.onGround){c.td={u:u+1600,v,sink:-c.vy}; if(Math.abs(v)>24||u<-1600)return chFail(c,'Touched down off the runway');}
  c.line=`${Math.round(agl)} m above · ${Math.round(ride.V/0.5144)} kn · ${(-ride.v[1]).toFixed(1)} m/s down · ${Math.round(-1600-u)} m to the threshold`; return;}
 c.line=`Touched down ${Math.round(c.td.u)} m in at ${c.td.sink.toFixed(1)} m/s · now ${Math.round(ride.V/0.5144)} kn`;
 if(Math.abs(v)>24)return chFail(c,'Ran off the runway');
 if(ride.V<2){const cl=x=>Math.max(0,Math.min(1,x)); const sS=Math.round(400*cl(1-(c.td.sink-0.6)/(o.sink-0.6))), sP=Math.round(300*cl(1-Math.abs(c.td.u-o.target)/400)), sC=Math.round(200*cl(1-Math.abs(c.td.v)/20)), sR=u<1600?100:0, tot=sS+sP+sC+sR;
  chDone(c,tot,`${tot} points · sink ${c.td.sink.toFixed(1)} m/s (${sS}) · touchdown ${Math.round(c.td.u)} m (${sP}) · centre line ${c.td.v.toFixed(1)} m (${sC}) · stopped on the runway (${sR})`);}}
function chDone(c,score,text){if(c.st==='done')return; c.st='done'; c.score=score; c.text=text; hooks.onChallenge&&hooks.onChallenge({id:CHID,score,text,seed:SEED});}
function chFail(c,why){if(c.st==='done')return; c.st='done'; c.fail=why; hooks.onChallenge&&hooks.onChallenge({id:CHID,fail:why});}
function chReset(){spawn(); CH={st:'ready',t:0}; const d=CHDEF[CHID]; if(d&&d.init)d.init(); camSnap=true;}
function chTick(dt){if(!CHID||!veh)return; const d=CHDEF[CHID]; if(!d)return; if(!CH){CH={st:'ready',t:0}; if(d.init)d.init(); camSnap=true;}
 if(CH.st!=='done')d.tick(CH,dt);
 chEl.style.display='block'; chEl.innerHTML=`<div style="font:700 16px Inter">${d.title}</div><div style="opacity:.8;font-size:13px;margin:4px 0 8px">${d.goal}</div>`+
  (CH.st==='done'?(CH.fail?`<div style="color:#ff8a7a;font-weight:700">${CH.fail}</div>`:`<div style="color:#8fe39a;font-weight:700">${CH.text}</div>`)+'<div style="opacity:.8;margin-top:6px">R tries again</div>':`<div style="font-variant-numeric:tabular-nums">${CH.line||(CH.st==='ready'?'Ready':'')}</div>`);}
// ---------- per-mode text: start screen, side panel, help (H) ----------
const KEYS={
 car:[['W / ↑','throttle'],['S / ↓','brake; hold at a standstill for reverse'],['A D / ← →','steer'],['Space','handbrake'],['E / Q','gear up / down (manual)'],['C','camera'],['R','recover (repairs the car)'],['I','systems panel (Holden, truck)'],['B','open the front (Holden, truck)'],['X','start / stop engine (Holden, truck)'],['V','next vehicle'],['M','world map'],['N','new world (free play)'],['O','time of day'],['P','pause'],['H','this help'],['Gamepad','left stick, triggers, A handbrake, bumpers shift, Y camera, B recover']],
 bike:[['W / ↑','throttle'],['S / ↓','front brake'],['Space','rear brake'],['A D / ← →','lean left / right (the rider countersteers for you)'],['E / Q','gear up / down'],['TC button','wheelie and stoppie control on / off'],['C','camera'],['R','pick the bike up'],['V','next bike'],['M','world map'],['N','new world (free play)'],['O','time of day'],['P','pause'],['H','this help'],['Gamepad','left stick lean, triggers throttle and brake']],
 plane:[['Shift / Ctrl','throttle up / down'],['W / S or ↑ ↓','pitch (S pulls the nose up; I swaps it)'],['A D / ← →','roll'],['Q / E','rudder; steers on the ground'],['F','flaps'],['G','landing gear up / down (not on the ground)'],['B or Space','wheel brakes (air brake in jets)'],['X','afterburner (jets with reheat)'],['T','thrust vectoring (fighters)'],['L','fly-by-wire limiter (fighters)'],['K','warning loudness: loud, normal, off'],['C','camera'],['R','recover in the air'],['V','next aircraft'],['M','world map'],['O','time of day'],['P','pause'],['H','this help'],['Gamepad','left stick pitch and roll, bumpers rudder, triggers throttle']]};
const keyHTML=k=>KEYS[k].map(([a,b])=>`<b>${a}</b><span>${b}</span>`).join('');
{const st=$('start'); if(st){const h=st.querySelector('h1'), p=st.querySelector('p'), kk=st.querySelector('.keys');
  if(KIND==='bike'){h.textContent='Ride'; p.textContent='Six motorcycles on engine-lab engines: superbikes, a naked bike, a cruiser and two motocross bikes. The bike leans by the real balance of gravity and cornering force; the rider countersteers to lean it. Wheelies and stoppies turn about the axles. The world outside the test area is generated from a seed: towns, roads and an air force base.';}
  if(KIND==='plane'){h.textContent='Fly'; p.textContent='Piston fighters and trainers, an RC jet, a Mach 2 interceptor, two modern fighters with fly-by-wire and thrust vectoring, and an airliner. Lift, stall, propeller and jet thrust, landing gear and the pilot’s g tolerance are all modelled. Take off from the desert airstrip or the air force base.';}
  if(kk)kk.innerHTML=keyHTML(KIND);
  // the start buttons go above the controls list, side by side, so a long list (aircraft) never pushes them off the screen
  {const g1=$('go'), g2=$('goQuiet'); if(kk&&g1&&g2){const row=document.createElement('div'); row.style.cssText='display:flex;gap:10px;flex-wrap:wrap'; g1.style.flex=g2.style.flex='1 1 200px'; kk.parentNode.insertBefore(row,kk); row.appendChild(g1); row.appendChild(g2);
   const lab=document.createElement('b'); lab.textContent='Controls (H shows them in game)'; lab.style.cssText='font-size:13px;margin-top:4px'; kk.parentNode.insertBefore(lab,kk);}}
  const go=$('go'); if(go)go.textContent=KIND==='plane'?'Start flying (sound on)':KIND==='bike'?'Start riding (sound on)':'Start driving (sound on)';}}
{const side=$('side'); if(side&&KIND!=='car'){const cards=[...side.querySelectorAll('.card')];
  for(const id of ['abs','auto','see','mouse'])if($(id)&&!(id==='see'&&KIND==='plane'))$(id).style.display='none';
  if(KIND==='plane'&&$('see')){const sync=()=>{$('see').textContent=S.see?'See-through skin (structure shown)':'Solid skin';}; sync(); $('see').addEventListener('click',()=>setTimeout(sync,0));}
  if(KIND==='plane'&&$('tc'))$('tc').style.display='none';
  if(KIND==='bike'&&$('tc')){const sync=()=>{$('tc').textContent=S.tc?'Wheelie control on':'Wheelie control off';}; sync(); $('tc').addEventListener('click',()=>setTimeout(sync,0));}
  const h2=cards[1]&&cards[1].querySelector('h2'); if(h2)h2.textContent=KIND==='plane'?'View and sound':'Rider aids and view';
  const guide=cards.find(c=>/Reading the grip display/.test(c.textContent)); if(guide)guide.innerHTML=KIND==='plane'?
   '<h2>Reading the instruments</h2><p style="margin:0;font-size:13px;color:var(--mute)">The ball shows the horizon: blue sky, brown ground; the ladder marks 10° of pitch. The bar on the left is the throttle, the bar on the right the angle of attack: green is normal, amber near the stall, red stalled. The big number is the airspeed in knots and the box beside it the throttle in percent. Jets show engine speed (N, %) and exhaust temperature. Fighters show the thrust-vectoring angle and Mach number. Warnings flash in the middle of the screen.</p>':
   '<h2>Reading the gauges</h2><p style="margin:0;font-size:13px;color:var(--mute)">The arc is the lean angle: the white needle is the bike, the blue dot the lean you ask for, the red marks the grip limit on this surface. The bar under it is the steering angle; it turns amber while the rider countersteers. The bottom bar is the tyre grip in use: past 100% the tyres slide.</p>';
  const how=side.querySelector('details.card'); if(how)how.innerHTML=KIND==='plane'?
   '<summary><b>How it works</b></summary><ul><li>Rigid body in six degrees of freedom. Forces from stability derivatives: lift with a stall and post-stall fall-off, induced drag, wave drag past the critical Mach number, damping in pitch, roll and yaw.</li><li>Piston engines run on the engine lab’s cycle model with a constant-speed propeller; thrust is the smaller of momentum-theory static thrust and η·P/V.</li><li>Jets run the engine lab’s gas-turbine model at your Mach number and height: spool inertia, fuel control, afterburner. Engines are calibrated to published thrust.</li><li>Thrust vectoring turns the thrust line at the nozzles; the lever arm to the centre of mass gives the moment.</li><li>Landing gear: spring-damper struts and tyres whose side force follows slip angle and load.</li><li>The pilot greys out under sustained high g and can black out (G-LOC).</li></ul>':
   '<summary><b>How it works</b></summary><ul><li>Lean balance: h·φ″ = g·sin φ − a·cos φ, with a = v²·tan δ ÷ L. A rider controller picks the steering angle that brings the lean to your target, so countersteer happens on its own.</li><li>Grip: a friction circle; braking and drive get only the grip that the corner leaves (cornering ABS and traction control).</li><li>Wheelies and stoppies turn about the axles: wheel-torque reaction plus inertial force at the centre of mass against the weight. The bike crashes when its tail hits the ground or it goes over the bars.</li><li>Engines are the engine lab’s models with a slipping launch clutch and a sequential gearbox.</li></ul>';}}
// graphics quality: high (shadows, full pixel ratio) or low (no shadows, 1× pixels) for slower computers
{const side=$('side'); const card=side&&[...side.querySelectorAll('.card')][1]; if(card&&R){const b=document.createElement('button'); b.className='btn'; const sync=()=>{b.textContent=S.gfx==='low'?'Graphics: low':'Graphics: high';}; sync();
  b.onclick=()=>{S.gfx=S.gfx==='low'?'high':'low'; save(); sync(); R.ren.setPixelRatio(S.gfx==='low'?1:Math.min(2,devicePixelRatio||1)); R.ren.shadowMap.enabled=S.gfx!=='low'; R.sun.castShadow=S.gfx!=='low'; R.scene.traverse(o=>{if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material]; for(const m of ms)m.needsUpdate=true;}}); const r=R.ren.domElement; R.ren.setSize(r.clientWidth,r.clientHeight,false);};
  const row=document.createElement('div'); row.className='row'; row.appendChild(b); card.appendChild(row);}}
// wind for the aircraft: calm, light or strong and gusty. Direction comes from the world seed (a crosswind challenge sets its own).
const WINDS=[['calm',0,0],['light',4,0.3],['strong',10,0.8]]; if(!(S.wind>=0&&S.wind<WINDS.length))S.wind=1;
const WDIR=((SEED*137.508)%360)*Math.PI/180;   // the direction the wind blows FROM, clockwise from north (−z)
let WIND_FIX=null;
function windVec(){if(WIND_FIX)return WIND_FIX; const w=WINDS[MODE==='challenge'?0:S.wind]; return {x:-Math.sin(WDIR)*w[1],z:Math.cos(WDIR)*w[1],gust:w[2],from:WDIR,spd:w[1]};}
{const side=$('side'); const card=side&&[...side.querySelectorAll('.card')][1]; if(card&&KIND==='plane'&&MODE!=='challenge'){const b=document.createElement('button'); b.className='btn'; const sync=()=>{b.textContent='Wind: '+WINDS[S.wind][0];}; sync();
  b.onclick=()=>{S.wind=(S.wind+1)%WINDS.length; save(); sync(); if(ride)ride.wind=windVec();}; const row=document.createElement('div'); row.className='row'; row.appendChild(b); card.appendChild(row);}}
// time of day: sun direction and colour, sky and fog, ambient light (O cycles it)
{const side=$('side'); const card=side&&[...side.querySelectorAll('.card')][1]; if(card&&R){const b=document.createElement('button'); b.className='btn'; const sync=()=>{b.textContent='Time: '+TODS[S.tod].name;}; sync();
  b.onclick=()=>{S.tod=(S.tod+1)%TODS.length; save(); applyTOD(); sync();}; const row=document.createElement('div'); row.className='row'; row.appendChild(b); card.appendChild(row); window.__todSync=sync;}}
// help overlay (H) and pause (P)
let PAUSED=false; const helpEl=document.createElement('div'); helpEl.style.cssText='position:absolute;right:16px;top:70px;max-width:min(420px,92vw);max-height:70vh;overflow:auto;padding:14px 16px;border-radius:14px;background:rgba(10,14,20,.86);color:#fff;font:14px/1.4 Inter,system-ui,sans-serif;z-index:8;display:none';
helpEl.innerHTML=`<div style="font:700 16px Inter;margin-bottom:8px">Controls</div><div style="display:grid;grid-template-columns:auto 1fr;gap:4px 12px">${keyHTML(KIND).replace(/<b>/g,'<b style="white-space:nowrap">')}</div><div style="opacity:.7;margin-top:8px">H closes this panel.</div>`;
{const host=$('msg')&&$('msg').parentNode; if(host)host.appendChild(helpEl);}
// pause stops the physics and the sound; a race against other people cannot pause, so there it only mutes
function setPause(on){if(MODE==='race'){if(AU&&AU.ctx)(on?AU.ctx.suspend():AU.ctx.resume()).catch(()=>{}); return;}
 PAUSED=on; if(AU&&AU.ctx)(on?AU.ctx.suspend():AU.ctx.resume()).catch(()=>{}); try{if(on&&window.speechSynthesis)speechSynthesis.cancel();}catch(_){}
 const m=$('msg'); if(m)m.innerHTML=on?'Paused<small>P carries on · H shows the controls · R resets</small>':''; if(!on)last=performance.now();}
const onVis=()=>{if(document.hidden&&$('start').hidden&&!PAUSED)setPause(true);}; document.addEventListener('visibilitychange',onVis);
async function begin(sound){hooks.onBegin&&hooks.onBegin();$('start').hidden=true; if(sound){try{AU=await startAudio();}catch(e){AU=null;} sendCfg();} $('gl').focus&&$('gl').focus();}
$('go').onclick=()=>begin(true); $('goQuiet').onclick=()=>begin(false); $('go').disabled=false; $('goQuiet').disabled=false; $('goQuiet').textContent='Start without sound';
// ---------- audio streams and HUD logs ----------
const STR={hs:[0,1,2,3].map(()=>new Float32Array(64)),pf:[0,1,2,3].map(()=>new Float32Array(64)),cv:[0,1,2,3].map(()=>new Float32Array(64)),ch:new Float32Array(64),sq:new Float32Array(64),sf:new Float32Array(64).fill(900)};
let ftLP=[0,0,0,0];
function resetLog(){ftLP=[0,0,0,0];}
function record(k){if(ride){for(let c=0;c<4;c++){STR.hs[c][k]=0;STR.pf[c][k]=800;STR.cv[c][k]=0;} STR.sq[k]=0;STR.ch[k]=0;STR.sf[k]=900;return;} const vr=veh.car.trav[0]>0.2?1.6:0.7; let sq=0,ch=0;
 for(let c=0;c<4;c++){const sh=veh.shocks[c], C=veh.C[c]; let tj=0; for(const t of sh.tubes)if(t.Q){const A=needleA(t)*0.65*Math.max(0.05,t.cov);tj+=Math.pow(Math.abs(t.Q)/A/25,2);}
  const j=Math.abs(sh.v)/vr; STR.hs[c][k]=Math.min(2.5,0.5*j*j+0.6*tj); STR.pf[c][k]=800+2400*Math.min(1.6,j)+300*Math.min(3,Math.sqrt(tj)); STR.cv[c][k]=sh.cav;
  if(C.Ft>0&&C.grip>0.8&&(C.surf===1||C.surf===4))sq=Math.max(sq,Math.pow((C.grip-0.8)/0.25,1.5)*Math.min(1,C.vslip/2));
  ftLP[c]+=(C.Ft-ftLP[c])*0.05; ch+=(C.Ft-ftLP[c]);}
 STR.sq[k]=Math.min(1.5,sq); STR.sf[k]=900*Math.sqrt(0.33/veh.car.rt); STR.ch[k]=Math.max(-3,Math.min(3,ch/(veh.car.m*9.81)*0.6));}
// ---------- HUD ----------
const gripC=$('grip'), mapC=$('map');
function prep(cv){const r=cv.getBoundingClientRect(),d=devicePixelRatio||1; if(cv.width!==Math.round(r.width*d)){cv.width=Math.round(r.width*d);cv.height=Math.round(r.height*d);} const x=cv.getContext('2d'); x.setTransform(d,0,0,d,0,0); x.clearRect(0,0,r.width,r.height); return [x,r.width,r.height];}
function drawGrip(){if(ride)return drawRide();const [x,W,H]=prep(gripC); const s=W/260; x.scale(s,s); const C=veh.C, pos=[[70,78],[190,78],[70,180],[190,180]], rr=30;
 // steering weight: falls as the front tyres' pneumatic trail collapses near the limit
 const sw=veh.steerWeight; x.fillStyle='rgba(0,0,0,.45)'; x.fillRect(40,10,180,14); x.fillStyle=sw>0.6?'#fff':sw>0.3?'#e8a317':'#e8251a'; x.fillRect(40,10,180*Math.max(0,Math.min(1,sw)),14);
 x.fillStyle='#fff'; x.font='600 12px Inter,sans-serif'; x.textAlign='center'; x.fillText('Steering weight',130,38);
 const sa=veh.delta/0.6; x.strokeStyle='#fff'; x.lineWidth=3; x.beginPath(); x.moveTo(130+sa*90,6); x.lineTo(130+sa*90,28); x.stroke();
 C.forEach((c,i)=>{const [cx,cy]=pos[i], g=c.Ft>0?c.grip:0, col=c.Ft<=0?'rgba(255,255,255,.35)':g>0.9?'#e8251a':g>0.7?'#e8a317':'#2fb35a';
  x.fillStyle='rgba(0,0,0,.35)'; x.beginPath(); x.arc(cx,cy,rr,0,TAU); x.fill(); x.strokeStyle=col; x.lineWidth=4; x.beginPath(); x.arc(cx,cy,rr,0,TAU); x.stroke();
  const D=Math.max(1,c.D||1), fx=c.Fyt/D, fy=c.Fl/D; x.fillStyle='#fff'; x.beginPath(); x.arc(cx+Math.max(-1.2,Math.min(1.2,fx))*rr,cy-Math.max(-1.2,Math.min(1.2,fy))*rr,5,0,TAU); x.fill();
  // wheel travel bar
  const tv=Math.max(0,Math.min(1,c.u/c.g.trav)), bx=i&1?cx+rr+8:cx-rr-16; x.fillStyle='rgba(0,0,0,.45)'; x.fillRect(bx,cy-rr,8,2*rr); x.fillStyle=tv>0.86?'#e8251a':'#fff'; x.fillRect(bx,cy+rr-2*rr*tv,8,2*rr*tv);
  if(c.flat){x.fillStyle='#e8251a';x.font='600 11px Inter';x.fillText('FLAT',cx,cy+rr+14);}});
 x.fillStyle='#fff'; x.font='12px Inter,sans-serif'; x.fillText('Grip used · wheel travel',130,226);}
let mapBase=null;
function drawMap(){if(T.W&&veh&&Math.max(Math.abs(veh.p[0]),Math.abs(veh.p[2]))>1000)return drawMapLocal(); const [x,W,H]=prep(mapC); const sc=W/2000, X=v=>(v+1000)*sc, Y=v=>(v+1000)*sc;
 if(!mapBase){mapBase=true;}
 x.fillStyle='rgba(222,196,150,.55)'; x.fillRect(X(440),0,W-X(440),H);
 const path=(P,closed,col,w)=>{x.strokeStyle=col;x.lineWidth=w;x.beginPath();P.forEach((p,i)=>i?x.lineTo(X(p[0]),Y(p[1])):x.moveTo(X(p[0]),Y(p[1])));if(closed)x.closePath();x.stroke();};
 path(T.circ,true,'#30343a',4); path(T.grav,false,'#9a8b70',3);
 x.fillStyle='#3a3d42'; x.beginPath(); x.arc(X(-120),Y(60),105*sc,0,TAU); x.fill();
 for(const k of ['whoops','jumps','wash','rocks']){const z=T.Z[k];x.fillStyle='rgba(120,80,40,.6)';x.fillRect(X(z.x0),Y(z.z0),(z.x1-z.x0)*sc,(z.z1-z.z0)*sc);}
 const e=qrot(veh.q,[1,0,0]), a=Math.atan2(e[2],e[0]); x.save(); x.translate(X(veh.p[0]),Y(veh.p[2])); x.rotate(a); x.fillStyle='#e8251a'; x.beginPath(); x.moveTo(8,0); x.lineTo(-6,5); x.lineTo(-6,-5); x.closePath(); x.fill(); x.restore();}
function drawMapLocal(){const [x,W,H]=prep(mapC), Rm=KIND==='plane'?4000:1500, sc=W/(2*Rm), cx=veh.p[0], cz=veh.p[2], X=v=>(v-cx)*sc+W/2, Y=v=>(v-cz)*sc+H/2, Wd=T.W;
 x.fillStyle=T.deserty(cx,cz)>0.5?'rgba(196,170,120,.55)':'rgba(90,120,70,.5)'; x.fillRect(0,0,W,H);
 x.fillStyle='rgba(120,140,110,.6)'; x.fillRect(X(-1000),Y(-1000),2000*sc,2000*sc);
 for(const r of Wd.roads){const p0=r.pts[0], pe=r.pts[r.pts.length-1]; if(Math.min(p0[0],pe[0])>cx+Rm+2000||Math.max(p0[0],pe[0])<cx-Rm-2000)continue; x.strokeStyle=r.surf===1?'#2b2e33':'#8a7a5e'; x.lineWidth=r.street?1.5:r.surf===1?2.5:1.5; x.beginPath(); r.pts.forEach((q,i)=>i?x.lineTo(X(q[0]),Y(q[1])):x.moveTo(X(q[0]),Y(q[1]))); x.stroke();}
 for(const r of Wd.paved){x.save(); x.translate(X(r.cx),Y(r.cz)); x.rotate(r.a); x.fillStyle='#2b2e33'; x.fillRect(-r.hu*sc,-r.hv*sc,2*r.hu*sc,Math.max(2,2*r.hv*sc)); x.restore();}
 x.font='600 10px Inter,sans-serif'; x.textAlign='center'; x.fillStyle='#fff'; for(const s of Wd.sites){const a=X(s.x), b=Y(s.z); if(a<-40||b<-20||a>W+40||b>H+20)continue; x.beginPath(); x.arc(a,b,2.5,0,TAU); x.fill(); if(s.big||s.type==='afb')x.fillText(s.name,a,b-5);}
 const e=qrot(veh.q,[1,0,0]), an=Math.atan2(e[2],e[0]); x.save(); x.translate(W/2,H/2); x.rotate(an); x.fillStyle='#e8251a'; x.beginPath(); x.moveTo(8,0); x.lineTo(-6,5); x.lineTo(-6,-5); x.closePath(); x.fill(); x.restore();}
// ---------- jet warning system: conditions, sounds, voice call-outs and a flashing panel ----------
const WARN_LIM={f18:{vmo:385,mmo:1.8,g:[7.5,-3],bank:null}, f22:{vmo:410,mmo:2.25,g:[9,-3],bank:null}, rcjet:{vmo:92,mmo:0.35,g:[10,-4],bank:null}, f104:{vmo:400,mmo:2.0,g:[7.3,-3],bank:null}, b737:{vmo:175,mmo:0.82,g:[2.5,-1],bank:35}};
const WMODE=['loud','normal','off']; if(!WMODE.includes(S.warn))S.warn='loud';
let warnState={}, warnSay=0, warnLast='', warnEl=null;
const c0Flaps=k=>!!k.ctl.flaps;
function warnTick(dt){if(!ride||!ride.jet||KIND!=='plane'){if(AU&&warnState.any){AU.post({type:'warn',on:{},drive:0});} warnState={}; if(warnEl)warnEl.style.display='none'; return;}
 const k=ride, P=k.P, L=WARN_LIM[k.key]||{vmo:300,mmo:0.9,g:[6,-2]}, agl=k.p[1]-T.height(k.p[0],k.p[2]), vs=k.v[1], eas=k.V*Math.sqrt((k.rho||1.225)/1.225);
 const up=qrot(k.q,[0,1,0]), right=qrot(k.q,[0,0,1]), bank=Math.abs(Math.atan2(right[1],up[1]))*57.3;
 const air=!k.onGround&&agl>3, nz=k.nz||1, J=k.jet.S, egt=J.p?J.p.egt:0;
 // look ahead along the flight path: terrain within 12 s and above us
 let terr=false; if(air&&k.V>25){for(let s=2;s<=12;s+=2){const x=k.p[0]+k.v[0]*s, z=k.p[2]+k.v[2]*s, y=k.p[1]+k.v[1]*s; if(y<T.height(x,z)+30){terr=true;break;}}}
 const on={stall:air&&k.stall||air&&k.alpha>P.amax-0.025&&k.V>15,
  overspeed:eas>L.vmo||k.M>L.mmo,
  pullup:air&&!k.crash&&(terr||(agl<450&&vs<-agl/7&&vs<-6)),
  sink:air&&agl<600&&vs<-35&&!terr,
  gload:air&&(nz>L.g[0]||nz<L.g[1]),
  bank:air&&L.bank!=null&&bank>L.bank,
  fire:air&&(egt>k.jet.e.egtMax*1.02||J.burst),
  master:air&&(!J.lit||J.burst),
  gear:air&&k.gearPos<0.98&&agl<250&&vs<-1.5&&(k.lever<0.45||c0Flaps(k))&&eas<k.vle*1.15,
  gearspd:air&&k.gearOver};
 on.any=Object.keys(on).some(q=>on[q]);
 const drive=S.warn==='off'?0:S.warn==='loud'?3.2:0.55;
 if(AU&&(on.any||warnState.any))AU.post({type:'warn',on,drive});
 warnState=on;
 // voice call-outs (the browser's speech voice), most urgent first
 const order=[['pullup','PULL UP'],['stall','STALL'],['fire','ENGINE FIRE'],['master','ENGINE FAILURE'],['gload','OVER G'],['gear','GEAR'],['overspeed','OVERSPEED'],['gearspd','GEAR SPEED'],['sink','SINK RATE'],['bank','BANK ANGLE']];
 const top=order.find(([q])=>on[q]);
 if(!warnEl){warnEl=document.createElement('div'); warnEl.style.cssText='position:absolute;left:50%;top:26%;transform:translateX(-50%);padding:8px 22px;border:4px solid #ff2a1a;border-radius:10px;color:#ff2a1a;background:rgba(0,0,0,.55);font:900 34px Inter,system-ui,sans-serif;letter-spacing:.06em;pointer-events:none;z-index:7;display:none'; const h=$('msg')&&$('msg').parentNode; if(h)h.appendChild(warnEl);}
 if(top){warnEl.style.display=(performance.now()%500<330)?'block':'none'; warnEl.textContent=order.filter(([q])=>on[q]).map(q=>q[1]).slice(0,3).join(' · ');} else warnEl.style.display='none';
 warnSay-=dt;
 if(top&&S.warn!=='off'&&(warnSay<=0||top[1]!==warnLast)&&window.speechSynthesis){try{speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(top[1]+(top[0]==='pullup'?', PULL UP':'')); u.rate=1.15; u.pitch=0.7; u.volume=1; speechSynthesis.speak(u);}catch(e){} warnSay=1.6; warnLast=top[1];}
 if(!top)warnLast='';}
// ---------- g on the pilot: grey-out and loss of consciousness above about 6–9 g (time-dependent), red-out under negative g ----------
let gEl=null, gs=0, rs=0, glocT=0;
function gTick(dt){if(!ride||KIND!=='plane'){if(gEl)gEl.style.opacity=0; return;}
 if(!gEl){gEl=document.createElement('div'); gEl.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:4;opacity:0'; const h=$('msg')&&$('msg').parentNode; if(h)h.appendChild(gEl);}
 const n=ride.onGround?1:(ride.nz||1), lim=ride.jet&&ride.P.fbw?6.5:5;   // a g-suit and straining raise the onset in the fighters
 gs=Math.max(0,Math.min(1.2,gs+(n>lim?(n-lim)/7:-0.35)*dt)); rs=Math.max(0,Math.min(1,rs+(n<-2?(-2-n)/3:-0.4)*dt));
 if(gs>1&&glocT<=0){glocT=5; const m=$('msg'); if(m)m.innerHTML='G-LOC<small>The pilot blacked out. Control returns in a few seconds.</small>';}
 if(glocT>0){glocT-=dt; ride.ctl.pitch=0; ride.ctl.roll=0; ride.ctl.yaw=0; if(glocT<=0){gs=0.6; const m=$('msg'); if(m&&!ride.crash)m.innerHTML='';}}
 const g=Math.min(1,gs), a=glocT>0?1:g*0.95;
 gEl.style.background=rs>0.05?`radial-gradient(circle, rgba(160,0,0,${rs*0.3}) 0%, rgba(140,0,0,${rs*0.85}) 70%)`:`radial-gradient(circle, rgba(0,0,0,0) ${Math.max(0,55-g*55)}%, rgba(0,0,0,${0.35+0.65*g}) ${Math.max(8,95-g*60)}%)`;
 gEl.style.opacity=Math.max(a,rs);}
function rideHud(){const k=ride, e=k.E.e, rpm=k.E.w*30/Math.PI; const su=$('spdU'); if(su)su.textContent=KIND==='plane'?'kn':'km/h';
 $('rpmI').style.width=Math.min(100,rpm/(e.redline*1.05)*100)+'%'; $('rpmRed').style.width=(100-e.redline/(e.redline*1.05)*100+4)+'%'; $('rpmT').textContent=Math.round(rpm/10)*10+' rpm';
 if(KIND==='bike'){ $('spd').textContent=Math.round(k.v*3.6); $('gear').textContent=k.gear;
  $('lamps').innerHTML=`<span class="lamp">Lean ${Math.round(Math.abs(k.phi)*57.3)}°</span><span class="lamp ${k.th>0.05||k.th<-0.03?'on':''}">${k.th<-0.03?'Stoppie':'Wheelie'} ${Math.round(Math.abs(k.th)*57.3)}°</span>`;
  $('surf').textContent=`Steering ${k.delta>=0?'right':'left'} ${(Math.abs(k.delta)*57.3).toFixed(1)}° ${Math.sign(k.delta)!==Math.sign(k.tgtLean-k.phi)&&Math.abs(k.tgtLean-k.phi)>0.05?'(countersteer)':''} · grip used ${Math.round(Math.min(1.5,k.muUse)*100)}%`;}
 else { const kn=k.V/0.5144; $('spd').textContent=Math.round(kn); $('gear').textContent=Math.round(k.lever*100); if(k.jet){const J=k.jet.S; $('rpmT').textContent=`N ${(J.n*100).toFixed(0)} % · EGT ${Math.round(J.p?J.p.egt:0)} °C`;}
  $('lamps').innerHTML=`<span class="lamp ${k.stall&&k.V>15?'on':''}">${k.stall&&k.V>15?'STALL':k.V<15?'AoA —':'AoA '+(k.alpha*57.3).toFixed(0)+'°'}</span><span class="lamp">${k.ctl.flaps?'Flaps':'Clean'}</span>${k.spoil?'<span class="lamp on">Spoilers</span>':''}<span class="lamp ${k.gearOver?'on':''}">${k.gearPos>0.98?'Gear down':k.gearPos<0.02?'Gear up':'Gear moving'}</span><span class="lamp">${k.onGround?'On ground':'Airborne'}</span>${k.P.tvc?`<span class="lamp ${(k.tvcOn||(k.tvcOn!==false&&k.P.tvc.on))?'on':''}">TVC ${Math.round(Math.abs(k.tvP||0)*57.3)}°</span>`:''}${k.P.fbw&&k.fbw===false?'<span class="lamp on">FBW limiter off</span>':''}${k.jet?`<span class="lamp">Mach ${k.M.toFixed(2)}</span>`+(k.jet.e.ab?`<span class="lamp ${k.jet.S.ab>0.05?'on':''}">${k.jet.S.ab>0.05?'Reheat':'Dry'}</span>`:''):''}`;
  const vs=k.v[1], wd=k.wind&&k.wind.spd?` · wind ${String(Math.round(k.wind.from*57.3+360)%360).padStart(3,'0')}° ${Math.round(k.wind.spd/0.5144)} kn`:''; $('surf').textContent=`Altitude ${Math.round(k.p[1]-T.height(k.p[0],k.p[2]))} m AGL · climb ${vs>=0?'+':''}${vs.toFixed(1)} m/s${wd} · `+(k.jet?`thrust ${k.thrust>2000?(k.thrust/1000).toFixed(1)+' kN':Math.round(k.thrust)+' N'}${k.jet.S.msg?' · '+k.jet.S.msg:''}`:`${Math.round(k.power/1000)} kW · thrust ${(k.thrust/1000).toFixed(1)} kN`);}
 $('msg').innerHTML=k.crash?`${k.crash.msg}<small>Press R (or B on a gamepad) to recover</small>`:'';}
function drawRide(){const [x,W,H]=prep(gripC); const s=W/260; x.scale(s,s); const k=ride; x.textAlign='center'; x.fillStyle='#fff'; x.font='600 12px Inter,sans-serif';
 if(KIND==='bike'){const cx=130,cy=120,r=80, lean=k.phi, max=Math.min(k.B.maxLean,Math.atan(k.B.mu));
  x.strokeStyle='rgba(0,0,0,.45)'; x.lineWidth=14; x.beginPath(); x.arc(cx,cy,r,Math.PI+0.2,-0.2); x.stroke();
  x.strokeStyle='#e8251a'; x.lineWidth=4; for(const sd of [-1,1]){const a=-Math.PI/2+sd*max; x.beginPath(); x.moveTo(cx+Math.cos(a)*(r-10),cy+Math.sin(a)*(r-10)); x.lineTo(cx+Math.cos(a)*(r+10),cy+Math.sin(a)*(r+10)); x.stroke();}
  const a=-Math.PI/2+lean; x.strokeStyle=k.muUse>0.9?'#e8251a':k.muUse>0.7?'#e8a317':'#fff'; x.lineWidth=5; x.beginPath(); x.moveTo(cx,cy); x.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r); x.stroke();
  const ta=-Math.PI/2+k.tgtLean; x.fillStyle='#2f7fd8'; x.beginPath(); x.arc(cx+Math.cos(ta)*r,cy+Math.sin(ta)*r,6,0,TAU); x.fill();
  x.fillStyle='#fff'; x.fillText('Lean angle · blue = asked for · red = grip limit',130,150);
  const sd=Math.max(-1,Math.min(1,k.delta/0.12)); x.fillStyle='rgba(0,0,0,.45)'; x.fillRect(40,170,180,12); x.fillStyle=Math.sign(k.delta)!==Math.sign(k.tgtLean-k.phi)&&Math.abs(k.tgtLean-k.phi)>0.05?'#e8a317':'#fff'; x.fillRect(130,170,sd*90,12);
  x.fillStyle='#fff'; x.fillText('Steering angle (amber = countersteer)',130,198); x.fillStyle='rgba(0,0,0,.45)'; x.fillRect(40,208,180,10); x.fillStyle=k.muUse>0.9?'#e8251a':'#2fb35a'; x.fillRect(40,208,180*Math.min(1,k.muUse),10); x.fillStyle='#fff'; x.fillText('Tyre grip used',130,232);}
 else { // artificial horizon
  const cx=130,cy=100,r=78, e=qrot(k.q,[1,0,0]), up=qrot(k.q,[0,1,0]), right=qrot(k.q,[0,0,1]), pitch=Math.asin(Math.max(-1,Math.min(1,e[1]))), bank=Math.atan2(right[1],up[1]);
  x.save(); x.beginPath(); x.arc(cx,cy,r,0,TAU); x.clip(); x.translate(cx,cy); x.rotate(bank); const off=pitch*57.3*2.2;
  x.fillStyle='#3f7fc4'; x.fillRect(-200,-300+off,400,300); x.fillStyle='#7a5532'; x.fillRect(-200,off,400,300); x.strokeStyle='#fff'; x.lineWidth=2; x.beginPath(); x.moveTo(-200,off); x.lineTo(200,off); x.stroke();
  for(let d=-30;d<=30;d+=10){if(!d)continue; const y=off-d*2.2; x.beginPath(); x.moveTo(-20,y); x.lineTo(20,y); x.stroke();} x.restore();
  x.strokeStyle='#e8a317'; x.lineWidth=4; x.beginPath(); x.moveTo(cx-45,cy); x.lineTo(cx-12,cy); x.lineTo(cx,cy+8); x.lineTo(cx+12,cy); x.lineTo(cx+45,cy); x.stroke();
  x.strokeStyle='#fff'; x.lineWidth=2; x.beginPath(); x.arc(cx,cy,r,0,TAU); x.stroke();
  const am=k.P.amax; x.fillStyle='rgba(0,0,0,.45)'; x.fillRect(236,20,14,160); const af=Math.max(0,Math.min(1,(k.alpha+0.05)/(am+0.1))); x.fillStyle=k.stall?'#e8251a':af>0.8?'#e8a317':'#2fb35a'; x.fillRect(236,180-160*af,14,160*af);
  x.fillStyle='#fff'; x.fillText('AoA',243,196); x.fillStyle='rgba(0,0,0,.45)'; x.fillRect(10,20,14,160); x.fillStyle='#fff'; x.fillRect(10,180-160*k.lever,14,160*k.lever); x.fillText('Thr',17,196);
  x.fillText(`${Math.round(k.V/0.5144)} kn · ${Math.round(k.p[1]-T.height(k.p[0],k.p[2]))} m`,130,200); if(k.stall&&k.V>15){x.fillStyle='#e8251a'; x.font='700 16px Inter'; x.fillText('STALL',130,226);}}}
function hudText(){if(ride)return rideHud();const sp=Math.abs(veh.speed)*3.6, e=veh.E.e, rpm=veh.E.w*30/Math.PI;
 $('spd').textContent=Math.round(sp); $('gear').textContent=veh.gear===-1?'R':veh.gear===0?'N':veh.gear;
 $('rpmI').style.width=Math.min(100,rpm/(e.redline*1.05)*100)+'%'; $('rpmRed').style.width=(100-e.redline/(e.redline*1.05)*100+4)+'%'; $('rpmT').textContent=Math.round(rpm/10)*10+' rpm';
 const absOn=veh.C.some(c=>c.abs<0.95), tcOn=veh.tcF<0.95;
 $('lamps').innerHTML=`<span class="lamp ${absOn?'on':''}">ABS${S.abs?'':' off'}</span><span class="lamp ${tcOn?'on':''}">TC${S.tc?'':' off'}</span><span class="lamp">${S.auto?'Auto':'Manual'}</span>`+(veh.sys?sysLamps():'');
 const s=veh.C.map(c=>T.SURF[c.surf].name); $('surf').textContent=`On ${[...new Set(s)].join(' / ')} · lateral ${(Math.abs(veh.ay)/9.81).toFixed(2)} g · slip angle ${(Math.abs(veh.slip)*57.3).toFixed(0)}°`;
 $('msg').innerHTML=veh.crash?`Crashed: ${veh.crash.msg}<small>${veh.sys?'Drive on with what still works, or press R to repair the car':'Press R (or B on a gamepad) to recover the vehicle'}</small>`:veh.C.some(c=>c.flat)?'<small>A tyre is flat. Press R to recover.</small>':'';}
// ---------- lap timing: start line, two split points, track limits ----------
let frozen=!!opts.frozen;
const TK=T.trk, KS=TK.kStart, SPL=[Math.round(KS+TK.m/3)%TK.m,Math.round(KS+2*TK.m/3)%TK.m];
function nearestK(x,z){const kx=Math.floor(x/8),kz=Math.floor(z/8); let best=-1,bd=1e9; for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const L=TK.grid.get((kx+a)+','+(kz+b)); if(L)for(const k of L){const d=(x-TK.X[k])**2+(z-TK.Z[k])**2; if(d<bd){bd=d;best=k;}}} return bd<900?best:-1;}
const fwdCross=(a,b,line)=>{if(a<0||b<0)return false; const m=TK.m, d=((b-a)%m+m+m/2)%m-m/2; if(d<=0||d>60)return false; const ra=((line-a)%m+m)%m; return ra>0&&ra<=d;};
let LP=null;
function lapReset(){LP={k:-1,lap:0,t0:null,split:[],valid:true,last:null,best:null,bestSplits:null,samples:[],sT:0,done:false,laps:[]};}
function lapTick(){if(MODE==='free'||MODE==='challenge'||!veh||!LP||ride)return; const k=nearestK(veh.p[0],veh.p[2]), t=veh.t;
 if(LP.t0!=null){ if(veh.C.every(c=>c.Ft<=0||c.surf===0||c.surf===2||c.surf===3))LP.valid=false;   // all four wheels off the asphalt and kerbs
  if(t-LP.sT>=0.1){LP.sT=t; const r=v=>Math.round(v*1000)/1000; LP.samples.push([r(t-LP.t0),r(veh.p[0]),r(veh.p[1]),r(veh.p[2]),r(veh.q[0]),r(veh.q[1]),r(veh.q[2]),r(veh.q[3]),r(veh.delta)]);}
  SPL.forEach((sk,i)=>{if(LP.split.length===i&&fwdCross(LP.k,k,sk))LP.split.push(t-LP.t0);});}
 if(fwdCross(LP.k,k,KS)){
  if(LP.t0!=null&&LP.split.length===2){const time=t-LP.t0, lap={lap:LP.lap,time,splits:[LP.split[0],LP.split[1]-LP.split[0],time-LP.split[1]],valid:LP.valid,car:S.car,samples:LP.samples};
   LP.last=lap; LP.laps.push({lap:lap.lap,time,valid:lap.valid}); if(lap.valid&&(!LP.best||time<LP.best.time)){LP.best=lap;}
   hooks.onLap&&hooks.onLap(lap); if(opts.laps&&LP.lap>=opts.laps){LP.done=true; hooks.onFinish&&hooks.onFinish({total:t-LP.tRace,laps:LP.laps});}}
  if(!LP.done){if(LP.tRace==null)LP.tRace=t; LP.lap++; LP.t0=t; LP.split=[]; LP.valid=true; LP.samples=[]; LP.sT=-1;}}
 if(k>=0)LP.k=k;}
function lapInfo(){if(!LP)return null; const cur=LP.t0!=null&&!LP.done?veh.t-LP.t0:null; let prog=0; if(LP.k>=0)prog=((LP.k-KS)%TK.m+TK.m)%TK.m/TK.m;
 return {lap:LP.lap,cur,split:LP.split.slice(),valid:LP.valid,last:LP.last&&{time:LP.last.time,splits:LP.last.splits,valid:LP.last.valid},best:LP.best&&{time:LP.best.time,splits:LP.best.splits},done:LP.done,progress:LP.lap+prog,speed:Math.abs(veh.speed)*3.6,gear:veh.gear};}
// ---------- other cars: ghost replays and live players (puppet vehicles drawn with the same models) ----------
const others=new Map();
function ghostify(root,op){root.traverse(o=>{if(!o.material)return; const ms=Array.isArray(o.material)?o.material:[o.material]; o.material=ms.length>1?ms.map(m=>{const c=m.clone();c.transparent=true;c.opacity=op;c.depthWrite=false;return c;}):(()=>{const c=ms[0].clone();c.transparent=true;c.opacity=op;c.depthWrite=false;return c;})(); o.castShadow=false;});}
function addOther(id,carKey,o){removeOther(id); const sp=gridSpawn(0), pv=createVehicle(carKey,T,[sp[0],0,sp[1]],sp[2],{}); placeVehicle(pv,[sp[0],0,sp[1]],sp[2]);
 let c3=null; if(R){c3=makeCar3D(CARS[carKey],pv,{ghost:o&&o.ghost?0.38:0}); linearize(c3.root); if(o&&o.ghost)ghostify(c3.root,0.38); R.scene.add(c3.root);}
 const it={id,car:carKey,pv,c3,buf:[],ghost:o&&o.ghost?o.ghost:null,label:o&&o.label||''}; others.set(id,it); return it;}
function removeOther(id){const it=others.get(id); if(!it)return; if(it.c3&&R)R.scene.remove(it.c3.root); others.delete(id);}
const qslerp=(a,b,f)=>{let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3], s=d<0?-1:1; const o=[a[0]+(s*b[0]-a[0])*f,a[1]+(s*b[1]-a[1])*f,a[2]+(s*b[2]-a[2])*f,a[3]+(s*b[3]-a[3])*f], n=Math.hypot(...o)||1; return o.map(v=>v/n);};
function poseOther(it,p,q,d,dt,sp){const pv=it.pv, dp=[p[0]-pv.p[0],p[2]-pv.p[2]], spd=sp!=null?sp:Math.hypot(dp[0],dp[1])/Math.max(1e-3,dt);
 pv.p=p.slice(); pv.q=q.slice(); pv.delta=d; for(const c of pv.C){c.q=null; c.w=spd/pv.car.rt;}}
function othersTick(dt){const now=performance.now();
 for(const it of others.values()){
  if(it.ghost){const S2=it.ghost, tl=LP&&LP.t0!=null&&!LP.done?veh.t-LP.t0:-1; if(tl<0||!S2.length){if(it.c3)it.c3.root.visible=false; continue;}
   let i=it.gi||0; while(i<S2.length-2&&S2[i+1][0]<tl)i++; while(i>0&&S2[i][0]>tl)i--; it.gi=i; const a=S2[i], b=S2[Math.min(S2.length-1,i+1)], f=b[0]>a[0]?Math.max(0,Math.min(1,(tl-a[0])/(b[0]-a[0]))):0;
   if(tl>S2[S2.length-1][0]){if(it.c3)it.c3.root.visible=false; continue;}
   const p=[a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f,a[3]+(b[3]-a[3])*f], q=qslerp([a[4],a[5],a[6],a[7]],[b[4],b[5],b[6],b[7]],f), sp=Math.hypot(b[1]-a[1],b[3]-a[3])/Math.max(1e-3,b[0]-a[0]);
   poseOther(it,p,q,a[8]+(b[8]-a[8])*f,dt,sp); if(it.c3){it.c3.root.visible=true; it.c3.update(it.pv,dt);} continue;}
  // live player: render 120 ms behind the newest state, interpolating between the two states around that time
  const B=it.buf; if(!B.length)continue; const tr=now-120; while(B.length>2&&B[1].at<=tr)B.shift();
  const a=B[0], b=B[1]||B[0], f=b.at>a.at?Math.max(0,Math.min(1.2,(tr-a.at)/(b.at-a.at))):0, s=a.s, s2=b.s;
  const p=[s.p[0]+(s2.p[0]-s.p[0])*f,s.p[1]+(s2.p[1]-s.p[1])*f,s.p[2]+(s2.p[2]-s.p[2])*f], q=qslerp(s.q,s2.q,Math.min(1,f));
  poseOther(it,p,q,s.d+(s2.d-s.d)*Math.min(1,f),dt,s2.v);
  s2.c&&s2.c.forEach((c,i)=>{const C=it.pv.C[i]; C.u=c[0]; C.s=c[1];}); if(s2.ax){it.pv.axles[0].p=s2.ax[0]; it.pv.axles[1].p=s2.ax[1];} it.pv.ctl.brk=s2.b||0; it.pv.E.w=s2.w||0;
  if(it.c3)it.c3.update(it.pv,dt);}}
function snapshot(){if(!veh)return null; const r=v=>Math.round(v*1000)/1000;
 return {p:veh.p.map(r),q:veh.q.map(v=>Math.round(v*1e4)/1e4),d:r(veh.delta),v:r(Math.abs(veh.speed)),c:veh.C.map(c=>[r(c.u),r(c.s||0)]),ax:veh.axles.map(a=>r(a.p||0)),b:veh.ctl.brk>0.05?1:0,w:Math.round(veh.E.w),lap:LP?LP.lap:0,prog:lapInfo()?Math.round(lapInfo().progress*1000)/1000:0};}
// ---------- main loop ----------
let last=performance.now(), hudT=0, acc=0, tickT=0;
// ---------- cockpit: shown in the cockpit view; its instruments are drawn while it is shown; the RC jet gets an FPV display ----------
let osdC=null, osdT=0, ckT=0;
function cockpitTick(dt){const cp=KIND==='plane'&&ride3&&ride3.cockpit; const on=!!(cp&&S.cam==='cockpit');
 if(cp&&cp.active!==on){cp.setActive(on); if(!on){HL.yaw=0; HL.pitch=0;} if(gripC)gripC.style.visibility=on?'hidden':'';}
 const osd=on&&cp.osd; if(osd&&!osdC){osdC=document.createElement('canvas'); osdC.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3'; const h=$('gl')&&$('gl').parentNode; if(h)h.appendChild(osdC);}
 if(osdC)osdC.style.display=osd?'block':'none'; if(!on)return; ckT+=dt;
 const info={agl:ride.p[1]-T.height(ride.p[0],ride.p[2]),wind:ride.wind,t:ckT};
 if(osd){osdT-=dt; if(osdT<=0){osdT=1/30; const r=osdC.getBoundingClientRect(), dpr=Math.min(2,window.devicePixelRatio||1), W=Math.round(r.width*dpr), H=Math.round(r.height*dpr); if(osdC.width!==W||osdC.height!==H){osdC.width=W; osdC.height=H;} drawOSD(osdC.getContext('2d'),W,H,ride,info,cp.st);}}
 else cp.update(ride,dt,info);}
function frame(now){const dtR=Math.min(0.05,(now-last)/1000); last=now; genTick(now/1000); placeTick(dtR); if($('start').hidden&&!PAUSED){warnTick(dtR); gTick(dtR); chTick(dtR); trafficTick(dtR); crashWatch(); skidTick(); softTick(dtR);} if(R){fxTick(dtR); if(!PAUSED&&!ride&&veh)sysFrame(dtR); headTick(); cockpitTick(dtR);}
 if(veh&&$('start').hidden&&!PAUSED){inputs(dtR);
  acc+=dtR; let M=Math.floor(acc/DT); acc-=M*DT; if(ride){acc=0;} if(M>500){M=500;acc=0;}
  const N=Math.max(1,Math.min(60,Math.round(dtR*1000))), t0=veh.t, evs=[]; let k=-1;
  if(ride){const sub=KIND==='bike'?1/1000:1/240; let left=dtR; while(left>1e-6){const h=Math.min(sub,left); (KIND==='bike'?bikeStep:planeStep)(ride,h); left-=h;} M=0;}
  for(let j=0;j<M;j++){vehicleStep(veh,DT); const kk=Math.floor(j*N/M); while(k<kk){k++;record(k);}
   for(let c=0;c<4;c++){const sh=veh.shocks[c]; if(sh.ev.length){for(const e of sh.ev){e.c=c;evs.push(e);} sh.ev.length=0;}}
   if(veh.events.length){for(const e of veh.events)if(e.k!=='shift')evs.push(e); veh.events.length=0;}}
  while(k<N-1){k++;record(k);}
  if(AU){const sd=M*DT||1e-3; AU.post({type:'frame',n:N,hs:STR.hs.map(a=>a.slice(0,N)),pf:STR.pf.map(a=>a.slice(0,N)),cv:STR.cv.map(a=>a.slice(0,N)),ch:STR.ch.slice(0,N),sq:STR.sq.slice(0,N),sf:STR.sf.slice(0,N),
   ev:evs.slice(-60).map(e=>({o:(e.t-t0)/sd*N,c:e.c,k:e.k,i:e.i||0,a:e.a})),sp:Math.abs(veh.speed),slow:1});
   if(ride&&ride.jet){const J=ride.jet; AU.post({type:'jet',...JETLAB.jetSound(J.e,J.S,J.C),where:S.cam==='cockpit'?'inside':S.cam==='chase'?'rear':'front',inside:S.cam==='cockpit'?1:0,vol:S.vol/100*0.9,agc:true,speed:ride.V*3.6,flyOn:0});} else
   AU.post({type:'eng',rpm:veh.E.w*30/Math.PI,blow:veh.E.blow,thr:veh.E.thrEff,cut:veh.E.cut?1:0,cyl:veh.sys&&veh.sys.mis>0?veh.sys.cyl:null,raw:veh.sys?veh.sys.exh:0,listen:S.cam==='cockpit'?'cabin':'chase'});}
  lapTick(); othersTick(dtR); if(hooks.onTick&&now-tickT>100){tickT=now;hooks.onTick(lapInfo());}
  if(R){car3.update(veh,ride?dtR:M*DT); camera(dtR);}
  if(now-hudT>50){hudT=now;hudText();drawGrip();drawMap();}}
 if(R){const v=$('view'), w=v.clientWidth, h=v.clientHeight; if(R.w!==w||R.h!==h){R.ren.setSize(w,h,false);R.cam.aspect=w/h;R.cam.updateProjectionMatrix();R.w=w;R.h=h;}
  if(veh&&!$('start').hidden){car3.update(veh,0);camera(dtR);} R.ren.render(R.scene,R.cam);}
 requestAnimationFrame(frame);}
spawn(); requestAnimationFrame(t=>{last=t;requestAnimationFrame(frame);});
API.snapshot=snapshot; API.lapInfo=lapInfo; API.addOther=addOther; API.removeOther=removeOther;
API.pushState=(id,s)=>{const it=others.get(id); if(!it)return; it.buf.push({at:performance.now(),s}); if(it.buf.length>8)it.buf.shift();};
API.release=()=>{frozen=false;}; API.freeze=()=>{frozen=true;}; API.respawn=g=>{if(g!=null)opts.grid=g; spawn();};
API.setCar=k=>{if(LIST.includes(k)){S.car=k;$('car').value=k;spawn();}}; API.car=()=>S.car; API.T=T;
API.sys=()=>veh&&veh.sys; API.bay=on=>{const D=det(); D&&D.openBonnet(on);}; API.panel=sysPanel; API.detail=det; API.softHit=im=>{if(SB)softHit(im);}; API.S=S; API.bayO=bayO;
API.begin=begin; API._veh=()=>veh; API._ride3=()=>ride3; API._soft=()=>SB&&{N:SB.N,B:SB.beams.length,M:SB.mem.length,skin:SB.skin?SB.skin.length:0,maxD:Math.max(...Array.from(SB.H).map((h,i)=>Math.abs(h-SB.X0[i])))}; API._place=(x,z,yaw)=>placeVehicle(veh,[x,0,z],yaw); API.cleanup=()=>{document.removeEventListener('visibilitychange',onVis); for(const it of [...others.keys()])removeOther(it); if(AU&&AU.ctx)AU.ctx.close().catch(()=>{}); if(R){R.ren.dispose();}};
