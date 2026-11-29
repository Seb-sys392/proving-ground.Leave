// ===== Engine models from the engine lab: real bore, stroke, rod, bank angle, firing order and valve timing, animated from the crank =====
// The engine lab draws each engine in bore units (bore = 1); here the same parts are scaled to metres (bore/1000).
// Local axes: crank along +z (flywheel at +z), cylinders in the x–y plane, y up. Returns {group, step(dRad), len, ht, wid}.
const ENGINE_GEO={"passat":{"type":"4T","layout":"inline","cyl":4,"bore":82.5,"stroke":92.8,"rod":144,"cr":9.3,"bankAngle":0,"fire":[0,540,180,360],"bank":[0,0,0,0],"valves":{"IVO":18,"IVC":46,"EVO":44,"EVC":14}},"vy":{"type":"4T","layout":"V","cyl":6,"bore":96.5,"stroke":86.4,"rod":145,"cr":9.4,"bankAngle":90,"fire":[0,600,480,360,240,120],"bank":[0,1,0,1,0,1],"valves":{"IVO":8,"IVC":52,"EVO":52,"EVC":10}},"huracan":{"type":"4T","layout":"V","cyl":10,"bore":84.5,"stroke":92.8,"rod":154,"cr":12.7,"bankAngle":90,"fire":[0,288,432,576,144,90,378,522,666,234],"bank":[0,0,0,0,0,1,1,1,1,1],"valves":{"IVO":30,"IVC":58,"EVO":54,"EVC":24}},"aventador":{"type":"4T","layout":"V","cyl":12,"bore":95,"stroke":76.4,"rod":152,"cr":11.8,"bankAngle":60,"fire":[0,240,480,120,600,360,420,660,180,540,300,60],"bank":[0,0,0,0,0,0,1,1,1,1,1,1],"valves":{"IVO":32,"IVC":60,"EVO":56,"EVC":26}},"rs3":{"type":"4T","layout":"inline","cyl":5,"bore":82.5,"stroke":92.8,"rod":144,"cr":10,"bankAngle":0,"fire":[0,144,576,288,432],"bank":[0,0,0,0,0],"valves":{"IVO":20,"IVC":48,"EVO":46,"EVC":16}},"sti":{"type":"4T","layout":"flat","cyl":4,"bore":99.5,"stroke":79,"rod":130.5,"cr":8.2,"bankAngle":180,"fire":[0,180,360,540],"bank":[0,0,1,1],"valves":{"IVO":20,"IVC":52,"EVO":50,"EVC":16}},"vr5":{"type":"4T","layout":"V","cyl":5,"bore":81,"stroke":90.2,"rod":164,"cr":10.8,"bankAngle":15,"fire":[0,144,576,288,432],"bank":[0,1,0,1,0],"valves":{"IVO":14,"IVC":46,"EVO":44,"EVC":12}},"jz2":{"type":"4T","layout":"inline","cyl":6,"bore":86,"stroke":86,"rod":142,"cr":8.5,"bankAngle":0,"fire":[0,480,240,600,120,360],"bank":[0,0,0,0,0,0],"valves":{"IVO":12,"IVC":52,"EVO":50,"EVC":10}},"lfa":{"type":"4T","layout":"V","cyl":10,"bore":88,"stroke":79,"rod":133,"cr":12,"bankAngle":72,"fire":[0,72,144,216,288,360,432,504,576,648],"bank":[0,1,0,1,0,1,0,1,0,1],"valves":{"IVO":30,"IVC":62,"EVO":58,"EVC":28}},"f812":{"type":"4T","layout":"V","cyl":12,"bore":94,"stroke":78,"rod":136,"cr":13.6,"bankAngle":65,"fire":[0,60,120,180,240,300,360,420,480,540,600,660],"bank":[0,1,0,1,0,1,0,1,0,1,0,1],"valves":{"IVO":32,"IVC":64,"EVO":60,"EVC":30}},"f458":{"type":"4T","layout":"V","cyl":8,"bore":94,"stroke":81,"rod":139,"cr":12.5,"bankAngle":90,"fire":[0,540,180,360,90,630,270,450],"bank":[0,0,0,0,1,1,1,1],"valves":{"IVO":30,"IVC":62,"EVO":58,"EVC":28}},"coyote":{"type":"4T","layout":"V","cyl":8,"bore":93,"stroke":92.7,"rod":150.7,"cr":12,"bankAngle":90,"fire":[0,630,450,180,90,360,540,270],"bank":[0,0,0,0,1,1,1,1],"valves":{"IVO":18,"IVC":58,"EVO":56,"EVC":16}},"gt3":{"type":"4T","layout":"flat","cyl":6,"bore":102,"stroke":81.5,"rod":136,"cr":13.3,"bankAngle":0,"fire":[0,240,480,360,600,120],"bank":[0,0,0,1,1,1],"valves":{"IVO":28,"IVC":60,"EVO":56,"EVC":26}},"s2000":{"type":"4T","layout":"inline","cyl":4,"bore":87,"stroke":84,"rod":153,"cr":11.7,"bankAngle":0,"fire":[0,540,180,360],"bank":[0,0,0,0],"valves":{"IVO":26,"IVC":58,"EVO":54,"EVC":24}},"r26b":{"type":"rotary","rotors":4,"cc":654},"rx7":{"type":"rotary","rotors":2,"cc":654},"lc70":{"type":"4T","layout":"V","cyl":8,"bore":86,"stroke":96,"rod":158,"cr":16.8,"bankAngle":90,"fire":[0,630,270,540,450,360,180,90],"bank":[0,1,0,1,0,1,0,1],"valves":{"IVO":12,"IVC":38,"EVO":52,"EVC":10}},"tdi":{"type":"4T","layout":"inline","cyl":4,"bore":79.5,"stroke":95.5,"rod":144,"cr":19.5,"bankAngle":0,"fire":[0,540,180,360],"bank":[0,0,0,0],"valves":{"IVO":14,"IVC":40,"EVO":52,"EVC":12}},"tt":{"type":"4T","layout":"V","cyl":8,"bore":104.8,"stroke":101.6,"rod":155,"cr":12.5,"bankAngle":90,"fire":[0,630,450,180,90,360,540,270],"bank":[0,0,0,0,1,1,1,1],"valves":{"IVO":32,"IVC":66,"EVO":62,"EVC":30}},"wrangler":{"type":"4T","layout":"V","cyl":6,"bore":96,"stroke":83,"rod":152,"cr":11.3,"bankAngle":60,"fire":[0,120,240,360,480,600],"bank":[0,1,0,1,0,1],"valves":{"IVO":10,"IVC":50,"EVO":50,"EVC":10}},"rraptor":{"type":"4T","layout":"V","cyl":6,"bore":85.3,"stroke":86,"rod":150,"cr":9.8,"bankAngle":60,"fire":[0,120,240,360,480,600],"bank":[0,1,0,1,0,1],"valves":{"IVO":10,"IVC":50,"EVO":50,"EVC":10}},"hilux":{"type":"4T","layout":"V","cyl":6,"bore":94,"stroke":83,"rod":147,"cr":10.4,"bankAngle":60,"fire":[0,120,240,360,480,600],"bank":[0,1,0,1,0,1],"valves":{"IVO":10,"IVC":50,"EVO":50,"EVC":10}},"x3":{"type":"4T","layout":"inline","cyl":3,"bore":74,"stroke":69.7,"rod":118,"cr":8.4,"bankAngle":0,"fire":[0,240,480],"bank":[0,0,0],"valves":{"IVO":20,"IVC":55,"EVO":55,"EVC":20}},"wrc":{"type":"4T","layout":"inline","cyl":4,"bore":83,"stroke":73.9,"rod":136,"cr":11,"bankAngle":0,"fire":[0,540,180,360],"bank":[0,0,0,0],"valves":{"IVO":25,"IVC":60,"EVO":55,"EVC":25}},"ram":{"type":"4T","layout":"inline","cyl":6,"bore":102,"stroke":120,"rod":192,"cr":17.5,"bankAngle":0,"fire":[0,480,240,600,120,360],"bank":[0,0,0,0,0,0],"valves":{"IVO":16,"IVC":40,"EVO":56,"EVC":14}}};
// Closed engines for the vehicles: modelled in Blender from the same numbers (tools/blender_engines.py) and loaded as glTF.
// The cutaway stays in the engine lab; in a vehicle the closed model replaces it once it has loaded, and its crank pulley turns.
let ENG_IDX=null; const ENG_GLB={};
function engineGLB(key){if(!THREE.GLTFLoader||typeof fetch==='undefined')return Promise.resolve(null);
 ENG_IDX=ENG_IDX||Promise.resolve().then(()=>fetch('/models/engines/index.json')).then(r=>r&&r.ok?r.json():{}).catch(()=>({}));
 return ENG_IDX.then(ix=>{const G=ENGINE_GEO[key]||{}, f=ix[key]||(G.base&&ix[G.base]); if(!f)return null; return ENG_GLB[f]=ENG_GLB[f]||Promise.resolve().then(()=>new THREE.GLTFLoader().loadAsync('/models/engines/'+f+'.glb')).then(g=>(g&&g.scene&&g.scene.isObject3D)?g.scene:null).catch(()=>null);}).catch(()=>null);}
function closeEngine(key,group,eng){const st={pulley:null,q0:null}, qz=new THREE.Quaternion(), Z=new THREE.Vector3(0,0,1);
 engineGLB(key).then(sc=>{if(!sc)return; const m=sc.clone(true); m.traverse(o=>{if(o.isMesh){o.castShadow=true; o.receiveShadow=true;} if(!st.pulley&&/^pulley/.test(o.name)){st.pulley=o; st.q0=o.quaternion.clone();}});
  const G=ENGINE_GEO[key]||{}; if(G.base&&G.baseBore&&G.bore)m.scale.setScalar(G.bore/G.baseBore);
  m.name='closedEngine'; group.add(m); eng.visible=false; st.model=m;}).catch(()=>{});
 return a=>{if(st.pulley){qz.setFromAxisAngle(Z,-a); st.pulley.quaternion.copy(qz).multiply(st.q0);}};}
function makeEngine3D(key,opts){
 const E=ENGINE_GEO[key]; if(!E)return null; const TAU=Math.PI*2, D2R=Math.PI/180;
 const MAT=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,metalness:0.55,roughness:0.42},o||{}));
 const group=new THREE.Group(), eng=new THREE.Group(); group.add(eng);
 const mSteel=MAT(0xd4d9de,{metalness:0.85,roughness:0.25}), mDark=MAT(0x2b3036,{metalness:0.3,roughness:0.6});
 let alpha=0;
 if(E.type==='rotary'){ // Wankel: epitrochoid housing, three-flank rotor on the eccentric; R/e = 7, b/R = 0.762 (13B proportions)
  const Vd=E.cc*1e-6, R=Math.cbrt(Vd/(3*Math.sqrt(3)*0.762/7)), e=R/7, b=0.762*R, plate=0.045, pitch=b+2*plate+0.01;
  const troch=[]; for(let i=0;i<=96;i++){const t=i/96*TAU; troch.push(new THREE.Vector2(e*Math.cos(3*t)+(R+0.006)*Math.cos(t),e*Math.sin(3*t)+(R+0.006)*Math.sin(t)));}
  const outer=new THREE.Shape(); outer.absarc(0,0,R*1.45,0,TAU,false); outer.holes.push(new THREE.Path(troch));
  const mHous=MAT(0x9aa3ab,{transparent:true,opacity:0.28,depthWrite:false}), mPlate=MAT(0x7d868f,{transparent:true,opacity:0.18,depthWrite:false}), mRot=MAT(0x55606a,{metalness:0.7,roughness:0.35});
  // rotor: three flanks, each an arc through two apexes with a gentle bulge
  const rs=new THREE.Shape(), ap=k=>[R*0.985*Math.cos(k*TAU/3+Math.PI/2),R*0.985*Math.sin(k*TAU/3+Math.PI/2)];
  for(let k=0;k<3;k++){const A=ap(k),B=ap(k+1); if(!k)rs.moveTo(A[0],A[1]); const mx=(A[0]+B[0])/2, my=(A[1]+B[1])/2, nl=Math.hypot(mx,my); rs.quadraticCurveTo(mx+mx/nl*e*1.6,my+my/nl*e*1.6,B[0],B[1]);}
  const rotG=new THREE.ExtrudeGeometry(rs,{depth:b*0.96,bevelEnabled:false,curveSegments:24}); rotG.translate(0,0,-b*0.48);
  const housG=new THREE.ExtrudeGeometry(outer,{depth:b,bevelEnabled:false,curveSegments:48}); housG.translate(0,0,-b/2);
  const plateG=new THREE.CylinderGeometry(R*1.45,R*1.45,plate,48); plateG.rotateX(Math.PI/2);
  const sets=[], ph=E.rotors===2?[0,180]:E.rotors===3?[0,120,240]:[0,180,90,270];
  for(let i=0;i<E.rotors;i++){const s=new THREE.Group(); s.position.z=-i*pitch; eng.add(s);
   s.add(new THREE.Mesh(housG,mHous)); for(const z of [-b/2-plate/2,b/2+plate/2]){const p=new THREE.Mesh(plateG,mPlate); p.position.z=z; s.add(p);}
   const rot=new THREE.Mesh(rotG,mRot); s.add(rot); const lobe=new THREE.Mesh(new THREE.CylinderGeometry(R*0.32,R*0.32,b*0.9,24),mSteel); lobe.rotation.x=Math.PI/2; s.add(lobe);
   sets.push({rot,lobe,ph:ph[i]*D2R});}
  const zMin=-(E.rotors-1)*pitch-b/2-plate-0.05, zMax=b/2+plate+0.06;
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(R*0.16,R*0.16,zMax-zMin+0.1,20),mSteel); shaft.rotation.x=Math.PI/2; shaft.position.z=(zMin+zMax)/2; eng.add(shaft);
  const fly=new THREE.Mesh(new THREE.CylinderGeometry(R*1.3,R*1.3,0.03,40),mDark); fly.rotation.x=Math.PI/2; fly.position.z=zMax; eng.add(fly);
  eng.position.z=-(zMin+zMax)/2;
  const turn=opts&&opts.closed?closeEngine(key,group,eng):null;
  const step=d=>{alpha+=d; if(turn)turn(alpha); if(!eng.visible)return; for(const s of sets){const a=alpha+s.ph; s.rot.position.set(e*Math.cos(a),e*Math.sin(a),0); s.rot.rotation.z=a/3; s.lobe.position.set(e*Math.cos(a),e*Math.sin(a),0);} fly.rotation.y=-alpha;};
  step(0); return {group,step,len:zMax-zMin,ht:R*2.9,wid:R*2.9};}
 // piston engine, in bore units, scaled at the end
 const U=E.bore/1000, s=E.stroke/E.bore, r=s/2, l=E.rod/E.bore, CH=0.32, clr=s/(E.cr-1), head=r+l+CH+clr, four=E.type==='4T', L=four?720:360;
 const pin=t=>r*Math.cos(t)+Math.sqrt(l*l-r*r*Math.sin(t)*Math.sin(t));
 const mBlock=MAT(0x8f99a3,{transparent:true,opacity:0.22,depthWrite:false,metalness:0.2,roughness:0.3}), mHead=MAT(0x6d7680,{transparent:true,opacity:0.45,depthWrite:false});
 const mPist=MAT(0xb5bcc4,{metalness:0.75,roughness:0.3}), mRod=MAT(0x8a939c,{metalness:0.8,roughness:0.3}), mIn=MAT(0x9fb8d6,{metalness:0.8,roughness:0.3}), mEx=MAT(0x7a6a5c,{metalness:0.7,roughness:0.4});
 const linerLen=head-(l-r+CH-0.75);
 const linerG=new THREE.CylinderGeometry(0.54,0.54,linerLen,28,1,true), gasG=new THREE.CylinderGeometry(0.5,0.5,1,28); gasG.translate(0,0.5,0);
 const pistG=new THREE.CylinderGeometry(0.49,0.49,0.62,28), rodG=new THREE.BoxGeometry(0.16,1,0.12); rodG.translate(0,0.5,0);
 const webG=new THREE.BoxGeometry(0.7,r+0.42,0.13); webG.translate(0,(r+0.42)/2-0.27,0);
 const cpinG=new THREE.CylinderGeometry(0.13,0.13,0.5,16); cpinG.rotateX(Math.PI/2);
 const headG=new THREE.BoxGeometry(1.35,0.5,1.2), valveG=new THREE.CylinderGeometry(0.17,0.17,0.04,20), stemG=new THREE.CylinderGeometry(0.03,0.03,0.55,8); stemG.translate(0,0.3,0);
 const V=E.valves||{IVO:10,IVC:50,EVO:50,EVC:10};
 // cycle angle a: 0 = firing TDC. Power 0–180, exhaust 180–360, intake 360–540, compression 540–720 (two-stroke: power then scavenge)
 const EO=four?180-V.EVO:110, EC=four?360+V.EVC:250, IO=four?360-V.IVO:125, IC=four?540+V.IVC:235;
 const inR=(a,o,c)=>{const d=((c-o)%L+L)%L; return ((a-o)%L+L)%L<d;};
 const gasCol=a=>four?(a<180?[0.95,0.45,0.12]:a<360?[0.55,0.57,0.6]:a<540?[0.18,0.5,0.85]:[0.91,0.64,0.09]):(a<110?[0.95,0.45,0.12]:a<250?[0.25,0.7,0.66]:[0.91,0.64,0.09]);
 const pitch=1.3, off=E.layout==='flat'?0.6:E.layout==='V'?0.45:0, nb=[0,0], cyls=[]; let zMin=0;
 E.fire.forEach((f,k)=>{const bank=E.bank[k]||0, j=nb[bank]++;
  const psi=E.layout==='radial'?-k*TAU/E.cyl:E.layout==='V'?(bank?1:-1)*(E.bankAngle||90)/2*D2R:E.layout==='flat'?(bank?1:-1)*Math.PI/2:0;
  const cg=new THREE.Group(); cg.rotation.z=psi; const z=E.layout==='radial'?0:-j*pitch-(bank?off:0); cg.position.z=z; zMin=Math.min(zMin,z);
  const liner=new THREE.Mesh(linerG,mBlock); liner.position.y=head-linerLen/2; liner.renderOrder=3; cg.add(liner);
  const hd=new THREE.Mesh(headG,mHead); hd.position.y=head+0.25; hd.renderOrder=4; cg.add(hd);
  const gasM=new THREE.MeshBasicMaterial({color:0x888888,transparent:true,opacity:0.85}), gas=new THREE.Mesh(gasG,gasM); cg.add(gas);
  const pist=new THREE.Mesh(pistG,mPist); cg.add(pist); const rod=new THREE.Mesh(rodG,mRod); rod.scale.y=l; cg.add(rod);
  const webs=[-0.2,0.2].map(zz=>{const w=new THREE.Mesh(webG,mSteel); w.position.z=zz; cg.add(w); return w;});
  const cpin=new THREE.Mesh(cpinG,mSteel); cg.add(cpin);
  const spark=new THREE.Mesh(new THREE.SphereGeometry(0.13,12,8),new THREE.MeshBasicMaterial({color:0xfff2a8})); spark.position.y=head-0.08; spark.visible=false; cg.add(spark);
  const valves=[]; if(four)for(const [x,mm,kind] of [[-0.24,mIn,'in'],[0.24,mEx,'ex']]){const vg=new THREE.Group(); vg.add(new THREE.Mesh(valveG,mm)); vg.add(new THREE.Mesh(stemG,mSteel)); vg.position.set(x,head-0.03,0); cg.add(vg); valves.push({vg,kind});}
  eng.add(cg); cyls.push({cg,gas,gasM,pist,rod,webs,cpin,spark,valves,off:f});});
 const zMax=0.8; zMin-=0.6;
 const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.16,zMax-zMin,20),mSteel); shaft.rotation.x=Math.PI/2; shaft.position.z=(zMin+zMax)/2; eng.add(shaft);
 const fly=new THREE.Mesh(new THREE.CylinderGeometry(r+0.9,r+0.9,0.12,40),mDark); fly.rotation.x=Math.PI/2; fly.position.z=zMax; eng.add(fly);
 const mark=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.13,0.1),MAT(0xe8251a,{metalness:0.2})); mark.position.set(r+0.5,0.065,0); fly.add(mark);
 eng.position.z=-(zMin+zMax)/2; eng.scale.setScalar(U); eng.position.multiplyScalar(U);
 const turn=opts&&opts.closed?closeEngine(key,group,eng):null;
 const step=d=>{alpha+=d; if(turn)turn(alpha); if(!eng.visible)return; const deg=alpha/D2R;
  for(const C of cyls){const a=(((deg-C.off)%L)+L)%L, th=a*D2R, py=pin(th), px=r*Math.sin(th), co=Math.cos(th);
   C.pist.position.y=py; C.cpin.position.set(px,r*co,0); C.rod.position.set(px,r*co,0); C.rod.rotation.z=Math.atan2(px,py-r*co);
   const wa=Math.atan2(-px,r*co); for(const w of C.webs)w.rotation.z=wa;
   const crown=py+CH; C.gas.position.y=crown; C.gas.scale.y=Math.max(0.01,head-crown); const g=gasCol(a); C.gasM.color.setRGB(g[0],g[1],g[2]);
   C.spark.visible=a>L-14||a<4;
   for(const Vv of C.valves){const o=Vv.kind==='in'?IO:EO, c=Vv.kind==='in'?IC:EC, dur=((c-o)%L+L)%L, f=((a-o)%L+L)%L; Vv.vg.position.y=head-0.03-(f<dur?0.13*Math.sin(Math.PI*f/dur):0);}}
  fly.rotation.y=-alpha;};
 step(0);
 const ext=E.layout==='flat'?2*(head+0.6):E.layout==='V'?2*(head+0.6)*Math.sin(Math.max(0.3,E.bankAngle/2*D2R))+1:1.6;
 return {group,step,len:(zMax-zMin)*U,ht:(head+0.9+(E.layout==='flat'?0:r+0.9))*U*(E.layout==='flat'?0.9:1),wid:ext*U};}

// exhaust and rev data for the engine sound (from the engine lab; estimates for the vehicles it does not have)
const ENGINE_SND={"passat":{"banks":[{"L":3.2,"pan":0,"hdr":0}],"muf":"stock","intake":0.7,"mech":0.5,"idle":720,"redline":6800},"vy":{"banks":[{"L":3.3,"pan":0,"hdr":0},{"L":3.3,"pan":0.05,"hdr":0.55}],"muf":"stock","intake":0.6,"mech":0.8,"idle":700,"redline":5600},"huracan":{"banks":[{"L":2,"pan":-0.35,"hdr":0},{"L":2,"pan":0.35,"hdr":0.1}],"muf":"stock","intake":1,"mech":0.8,"idle":950,"redline":8500},"aventador":{"banks":[{"L":2.1,"pan":-0.35,"hdr":0},{"L":2.1,"pan":0.35,"hdr":0.1}],"muf":"stock","intake":1,"mech":0.8,"idle":950,"redline":8500},"rs3":{"banks":[{"L":3,"pan":0,"hdr":0}],"muf":"sport","intake":0.7,"mech":0.5,"idle":750,"redline":7000},"sti":{"banks":[{"L":2.6,"pan":-0.05,"hdr":1.3,"g":0.72},{"L":2.6,"pan":0.05,"hdr":0}],"muf":"stock","intake":0.8,"mech":0.9,"idle":800,"redline":7000},"vr5":{"banks":[{"L":3.1,"pan":0,"hdr":0}],"muf":"stock","intake":0.6,"mech":0.7,"idle":750,"redline":6500},"jz2":{"banks":[{"L":3.4,"pan":0,"hdr":0}],"muf":"stock","intake":0.7,"mech":0.6,"idle":750,"redline":6800},"lfa":{"banks":[{"L":2.6,"pan":-0.35,"hdr":0},{"L":2.6,"pan":0.35,"hdr":0.15}],"muf":"sport","intake":1,"mech":0.8,"idle":900,"redline":9000},"f812":{"banks":[{"L":3,"pan":-0.4,"hdr":0},{"L":3,"pan":0.4,"hdr":0.1}],"muf":"sport","intake":0.7,"mech":0.7,"idle":850,"redline":8900},"f458":{"banks":[{"L":2.4,"pan":-0.3,"hdr":0},{"L":2.4,"pan":0.3,"hdr":0.05}],"muf":"sport","intake":0.7,"mech":0.7,"idle":900,"redline":9000},"coyote":{"banks":[{"L":3.4,"pan":-0.7,"hdr":0},{"L":3.8,"pan":0.7,"hdr":0.35}],"muf":"stock","intake":0.4,"mech":0.6,"idle":700,"redline":7500},"gt3":{"banks":[{"L":2,"pan":-0.15,"hdr":0},{"L":2,"pan":0.15,"hdr":0.05}],"muf":"sport","intake":0.9,"mech":0.9,"idle":850,"redline":9000},"s2000":{"banks":[{"L":2.8,"pan":0,"hdr":0}],"muf":"stock","intake":0.8,"mech":1,"idle":850,"redline":9000},"r26b":{"banks":[{"L":1.8,"pan":0,"hdr":0},{"L":1.8,"pan":0.05,"hdr":0.02}],"muf":"race","intake":0.9,"mech":0.6,"idle":1400,"redline":9500},"rx7":{"banks":[{"L":1.8,"pan":0,"hdr":0},{"L":1.8,"pan":0.05,"hdr":0.02}],"muf":"sport","intake":0.9,"mech":0.6,"idle":900,"redline":9000},"lc70":{"banks":[{"L":3.4,"pan":-0.15,"hdr":0},{"L":3.4,"pan":0.15,"hdr":0.35}],"muf":"stock","intake":0.4,"mech":0.7,"idle":650,"redline":3800},"tdi":{"banks":[{"L":3.2,"pan":0,"hdr":0}],"muf":"stock","intake":0.4,"mech":0.7,"idle":900,"redline":4500},"tt":{"banks":[{"L":1.6,"pan":-0.6,"hdr":0},{"L":1.6,"pan":0.6,"hdr":0.25}],"muf":"race","intake":0.8,"mech":1,"idle":1100,"redline":7300},"ram":{"banks":[{"L":3.6,"pan":0,"hdr":0}],"muf":"stock","intake":0.4,"mech":0.8,"idle":750,"redline":2800},"wrangler":{"banks":[{"L":2.6,"pan":-0.1,"hdr":0},{"L":2.6,"pan":0.1,"hdr":0.3}],"muf":"stock","intake":0.6,"mech":0.7,"idle":650,"redline":6400},"rraptor":{"banks":[{"L":2.4,"pan":-0.1,"hdr":0},{"L":2.4,"pan":0.1,"hdr":0.2}],"muf":"sport","intake":0.7,"mech":0.7,"idle":700,"redline":6000},"hilux":{"banks":[{"L":1.6,"pan":-0.3,"hdr":0},{"L":1.6,"pan":0.3,"hdr":0.1}],"muf":"race","intake":0.9,"mech":1,"idle":1000,"redline":6500},"x3":{"banks":[{"L":1.4,"pan":0,"hdr":0}],"muf":"sport","intake":1,"mech":0.9,"idle":1300,"redline":8000},"wrc":{"banks":[{"L":1.2,"pan":0,"hdr":0}],"muf":"race","intake":1,"mech":1,"idle":1200,"redline":8500}};
// engine-synth configuration for a vehicle: real firing order and banks; a rotor fires once per eccentric-shaft turn
function engineSoundCfg(key){const g=ENGINE_GEO[key], d=ENGINE_SND[key]; if(!g||!d)return null;
 if(g.type==='rotary'){const n=g.rotors*2; return {fire:Array.from({length:n},(_,k)=>k*720/n),bank:Array.from({length:n},(_,k)=>k%2&&d.banks.length>1?1:0),banks:d.banks,muf:d.muf,intake:d.intake,mech:d.mech,cyl:n,redline:d.redline,idle:d.idle};}
 return {fire:g.fire,bank:d.banks.length>1?g.bank:g.fire.map(()=>0),banks:d.banks,muf:d.muf,intake:d.intake,mech:d.mech,cyl:g.cyl,redline:d.redline,idle:d.idle};}
if(typeof module!=='undefined')module.exports={makeEngine3D,ENGINE_GEO,ENGINE_SND,engineSoundCfg};
