// ===== Bikes and planes: their own physics, the engine-lab engines, frame-style 3D models =====
// Both expose the same small interface the world uses: step(dt,input), a vehicle-like pose object (p,q,v,t,speed,car,E,...),
// a 3D root with update(), hud(), and recover(). Coordinates match the cars: x forward, y up, z right; quaternion [w,x,y,z].

// --- a stock engine-lab engine as a runtime engine (maps, sound, 3D model), cached per engine ---
const LABKEYS={};
function registerLabEngine(base){
 if(LABKEYS[base])return LABKEYS[base];
 const e=JSON.parse(JSON.stringify(LAB.ENGINES[base])); e.ve=LAB.ENGINES[base].ve; e.knockCal=LAB.ENGINES[base].knockCal;
 const key='lab_'+base, R=[], dr=Math.max(100,Math.round(e.redline/30/50)*50); for(let r=Math.max(300,Math.round(e.idle*0.6));r<=e.redline+dr;r+=dr)R.push(r);
 const TH=[0,0.03,0.08,0.15,0.25,0.4,0.6,0.8,1], tq=[],bl=[],pm=[];
 for(const r of R)for(const t of TH){const c=LAB.engineCycle(e,{rpm:r,throttle:t===0?0.004:t}), pEO=c.pa&&c.EO!=null?c.pa[Math.min(c.pa.length-1,Math.round(c.EO))]:c.pexh*2;
  tq.push(+c.torque.toFixed(1)); bl.push(+(t===0?0.05:Math.max(0,(pEO-c.pexh)/1e5)).toFixed(2)); pm.push(+(c.pman/1e5).toFixed(3));}
 ENG_MAPS[key]={R,TH,tq,bl,pm};
 const litres=Math.PI/4*e.bore*e.bore*e.stroke*e.cyl/1e6, banks=(e.exhaust&&e.exhaust.banks)||[{L:1.5,pan:0,hdr:0}];
 ENGINES[key]={name:e.name,type:e.type,cyl:e.cyl,idle:e.idle,redline:e.redline,cut:e.cut||e.redline,inertia:(e.veh&&e.veh.bike?0.012:0.08)+0.03*litres,
  fire:e.fire,bank:banks.length>1?e.bank:e.fire.map(()=>0),exhaust:{banks,muf:e.exhaust.muf||'stock',intake:e.exhaust.intake||0.8,mech:e.exhaust.mech||0.8}};
 ENGINE_GEO[key]={type:e.type,layout:e.layout,cyl:e.cyl,bore:e.bore,stroke:e.stroke,rod:e.rod,cr:e.cr,bankAngle:e.bankAngle||(e.layout==='V'?90:0),fire:e.fire,bank:e.bank,valves:e.valves||null};
 ENGINE_SND[key]={banks,muf:ENGINES[key].exhaust.muf,intake:ENGINES[key].exhaust.intake,mech:ENGINES[key].exhaust.mech,idle:e.idle,redline:e.redline};
 return LABKEYS[base]=key;}

const Q=(w,x,y,z)=>[w,x,y,z], qn=q=>{const n=Math.hypot(...q)||1;return q.map(v=>v/n);};
const qax=(ax,a)=>{const s=Math.sin(a/2);return [Math.cos(a/2),ax[0]*s,ax[1]*s,ax[2]*s];};

// ===================== BIKES =====================
// Point-mass-plus-lean model: lean balance h·φ'' = g·sinφ − a·cosφ with a = v²·tanδ/L. A rider controller picks the
// steer angle that brings the lean to the target, so countersteer appears by itself. Tyre grip limits the lean;
// past it the bike low-sides. Pitch: wheelies about the rear contact, stoppies about the front.
const BIKES={
 r1:{name:'Yamaha YZF-R1 (superbike)',engine:'r1',wb:1.405,h:0.66,b:0.69,rake:24,mu:1.3,maxLean:0.95,style:'sport'},
 pv4:{name:'Ducati Panigale V4',engine:'pv4',wb:1.469,h:0.66,b:0.70,rake:24.5,mu:1.3,maxLean:0.95,style:'sport'},
 st765:{name:'Triumph Street Triple 765 (naked)',engine:'st765',wb:1.405,h:0.70,b:0.68,rake:23.9,mu:1.2,maxLean:0.9,style:'naked'},
 m8:{name:'Harley-Davidson cruiser (M8 107)',engine:'m8',wb:1.695,h:0.62,b:0.82,rake:29,mu:1.0,maxLean:0.55,style:'cruiser'},
 ktm450:{name:'KTM 450 SX-F (motocross)',engine:'ktm450',wb:1.485,h:0.78,b:0.70,rake:26.5,mu:1.05,maxLean:0.85,style:'mx'},
 yz250:{name:'Yamaha YZ250 (two-stroke motocross)',engine:'yz250',wb:1.485,h:0.78,b:0.70,rake:26.5,mu:1.05,maxLean:0.85,style:'mx'}};

function createBike(key,T,pos,yaw){
 const B=BIKES[key], ek=registerLabEngine(B.engine), L=LAB.ENGINES[B.engine], V=L.veh, E=createEngine(ek);
 const m=V.mass, rw=V.rw||0.31;
 const car={name:B.name,len:B.wb+0.7,ht:1.25,h:B.h,wb:B.wb,tf:0.5,tr:0.5,rt:rw,style:'bike',m};
 const k={key,B,T,E,V,m,rw,car,x:pos[0],z:pos[2],y:0,vy:0,psi:yaw||0,v:0,phi:0,dphi:0,delta:0,th:0,dth:0,gear:1,shiftT:0,air:false,crash:null,t:0,slip:0,
  ctl:{thr:0,brk:0,steer:0,hand:0,up:0,dn:0},tgtLean:0,muUse:0,front:0,rear:0};
 {const St=BIKE_STYLE[B.style]||BIKE_STYLE.sport, dx=-0.16, dy=St.seat-rw; let t=0; while(t<2.2&&dx*Math.sin(t)+dy*Math.cos(t)>-rw+0.02)t+=0.005; k.tailStrike=t;}
 k.y=T.height(k.x,k.z); placePose(k); return k;}
// pose: yaw, then pitch, then lean. A wheelie turns about the rear axle and a stoppie about the front axle,
// so the tyre stays on the ground (it rolls round under the axle). Lying on its side, the bike rests on its bars, pegs and engine (about 0.3 m).
function placePose(k){const B=k.B, qY=qax([0,1,0],k.psi), qP=qax([0,0,1],k.th), qR=qax([1,0,0],k.phi);
 k.q=qn(qmul(qmul(qY,qP),qR)); const f=[Math.cos(k.psi),0,-Math.sin(k.psi)];
 const lie=Math.max(B.h*Math.cos(k.phi),0.38*Math.min(1,Math.abs(Math.sin(k.phi))*1.2)), p0=[k.x,k.y+lie,k.z];
 if(Math.abs(k.th)>1e-5){const q0=qn(qmul(qY,qR)), C=k.th>0?[-B.b,-B.h+k.rw,0]:[B.wb-B.b,-B.h+(BIKE_STYLE[B.style]||BIKE_STYLE.sport).rF,0], c0=qrot(q0,C), c1=qrot(k.q,C);   // the tyre contact before and after pitching
  k.p=[p0[0]+c0[0]-c1[0],p0[1]+c0[1]-c1[1],p0[2]+c0[2]-c1[2]];} else k.p=p0;
 k.vel=[f[0]*k.v,k.vy,f[2]*k.v];}
function bikeStep(k,dt){const B=k.B, g=9.81, c=k.ctl, E=k.E, e=E.e, L=B.wb, V=k.V;
 k.t+=dt; const T=k.T, f=[Math.cos(k.psi),0,-Math.sin(k.psi)];
 const surf=T.surface(k.x,k.z), sm=(T.SURF[surf]&&T.SURF[surf].muR)||0.6, mu=B.mu*(B.style==='mx'?Math.max(sm,0.75):sm);
 if(k.crash){ // sliding on its side
  k.v*=Math.max(0,1-dt*1.6); k.phi+=(Math.sign(k.phi||1)*1.45-k.phi)*Math.min(1,dt*6); k.th+=(0-k.th)*Math.min(1,dt*5); k.dth=0; k.x+=f[0]*k.v*dt; k.z+=f[2]*k.v*dt; k.y=T.height(k.x,k.z); E.w+=(e.idle*Math.PI/30-E.w)*dt; engineTorque(E,0,dt); placePose(k); return;}
 // ---- engine, clutch and gearbox ----
 const rpm=E.w*30/Math.PI, ratio=V.gears[k.gear-1]*V.final, wWheel=k.v/k.rw, wIn=wWheel*ratio;
 let thr=c.thr; if(k.shiftT>0){k.shiftT-=dt;thr=0;}
 // the rider slips the clutch: it only takes full torque once the engine is above a launch rpm that rises with throttle
 const rL=e.idle+(0.2+0.35*thr)*(e.redline-e.idle), engage=Math.min(1,Math.max(0,(rpm-e.idle*1.1)/Math.max(200,rL-e.idle*1.1)));
 const Teng=engineTorque(E,thr,dt), TcMax=1.4*Math.max(...ENG_MAPS[E.key].tq)*engage*engage;
 const Tc=Math.max(-TcMax,Math.min(TcMax,40*(E.w-wIn)));
 E.w+=(Teng-Tc)/e.inertia*dt; E.w=Math.max(e.idle*0.5*Math.PI/30,Math.min(e.redline*1.03*Math.PI/30,E.w));
 // automatic shifting unless the rider shifts
 if(k.shiftT<=0){if(c.up){c.up=0;if(k.gear<V.gears.length){k.gear++;k.shiftT=0.06;}} if(c.dn){c.dn=0;if(k.gear>1){k.gear--;k.shiftT=0.06;}}
  if(k.auto!==false){if(rpm>e.redline*0.96&&k.gear<V.gears.length&&thr>0.3){k.gear++;k.shiftT=0.05;} else if(k.gear>1&&rpm<e.redline*0.45&&thr<0.9){const nr=k.v/k.rw*V.gears[k.gear-2]*V.final*30/Math.PI; if(nr<e.redline*0.85){k.gear--;k.shiftT=0.05;}}}}
 // ---- longitudinal: drive, brakes, drag, load transfer, wheelie and stoppie ----
 let Fdrive=Tc*ratio*0.95/k.rw; if(k.aw!==false&&k.th>0.06){const cut=Math.max(0,1-(k.th-0.06)/0.1); Fdrive*=cut; if(cut<1)E.w-=(1-cut)*E.w*0.02;}   // wheelie control (like the electronics on a modern bike)
 let Fbrk=c.brk*k.m*g*1.15; if(k.aw!==false&&k.th<-0.06)Fbrk*=Math.max(0.5,1-(-k.th-0.06)*4);   // rear-lift control eases the front brake as the rear wheel rises
 const Frear=(c.hand?0.6:0.3)*c.brk*0+(c.hand?k.m*g*0.5:0);
 const drag=0.5*1.2*(V.cda||0.35)*k.v*k.v+k.m*g*0.015;
 const lat=k.v*k.v*Math.tan(k.delta)/L, latUse=Math.abs(lat)/(mu*g);
 const longCap=0.97*mu*k.m*g*Math.sqrt(Math.max(0,1-latUse*latUse));   // cornering ABS and traction control: drive and brakes get only the grip the corner leaves
 let Fx=Math.max(-longCap,Math.min(longCap,(k.v>0.2?Fdrive:Math.max(0,Fdrive))-(k.v>0.05?Fbrk+Frear:0)))-drag*Math.sign(k.v);
 if(k.v<0.3&&Fx<0&&c.thr<0.05)Fx=-k.v*k.m/dt;   // brakes hold the bike at a standstill
 const ax=Fx/k.m; k.v=Math.max(0,k.v+ax*dt);
 k.muUse=Math.min(1.5,Math.hypot(ax/(mu*g),latUse)); k.slip=latUse;
 // pitch: the tyres are round, so a wheelie turns about the rear AXLE (the tyre rolls back under it) and a stoppie about the front axle.
 // Moment about the axle = wheel torque reaction (F·r) + the inertial force at the CG (m·a × its height above the axle) − weight × its horizontal arm.
 const rF=(BIKE_STYLE[B.style]||BIKE_STYLE.sport).rF, hR=B.h-k.rw, hF=B.h-rF, bF=L-B.b;
 const IpR=k.m*(0.12+B.b*B.b+hR*hR), IpF=k.m*(0.12+bF*bF+hF*hF);
 if(k.th>=0){const t=k.th, Fd=(Fdrive>0?Math.min(Fdrive,mu*k.m*g):0), Mw=Fd*(k.rw+hR*Math.cos(t)+B.b*Math.sin(t))-k.m*g*(B.b*Math.cos(t)-hR*Math.sin(t))-(t>0?k.dth*k.m*0.3:0);
  if(t>0||Mw>0){k.dth+=Mw/IpR*dt; k.th+=k.dth*dt; if(k.th<0){k.th=0;k.dth=Math.max(0,-k.dth*0.15);}}}
 if(k.th<=0){const a=-k.th, Fb=(Fbrk>0?Math.min(Fbrk,mu*k.m*g*1.05):0), Ms=-Fb*(rF+hF*Math.cos(a)+bF*Math.sin(a))+k.m*g*(bF*Math.cos(a)-hF*Math.sin(a))-(k.th<0?k.dth*k.m*0.3:0);
  if(k.th<0||Ms<0){k.dth+=Ms/IpF*dt; k.th+=k.dth*dt; if(k.th>0){k.th=0;k.dth=0;}}}
 if(k.th>k.tailStrike){k.crash={msg:'Looped it: the tail hit the ground'};}
 if(-k.th>Math.atan2(bF,hF)+0.3){k.crash={msg:'Went over the bars'};}
 // ---- steering, lean and grip ----
 const maxL=Math.min(B.maxLean,Math.atan(mu*0.8))*(1-0.75*Math.min(1,c.brk));   // under braking the rider stands the bike up
 const lr=5; k.tgtLean+=Math.max(-dt*lr,Math.min(dt*lr,c.steer*maxL-k.tgtLean)); const tgt=k.tgtLean;
 let delta;
 if(k.v<2.5){delta=c.steer*0.55*(1-k.v/3.5); k.phi+=(0-k.phi)*Math.min(1,dt*4); k.dphi=0;}   // walking pace: the rider's feet hold it up
 else{const want=20*(tgt-k.phi)-9*k.dphi, aReq=(g*Math.sin(k.phi)-B.h*want)/Math.max(0.2,Math.cos(k.phi));
  delta=Math.atan(Math.max(-mu*g*1.04,Math.min(mu*g*1.04,aReq))*L/(k.v*k.v));}
 const dmax=k.v<5?0.6:Math.max(0.03,0.6*5/k.v); delta=Math.max(-dmax,Math.min(dmax,delta)); k.delta+=(delta-k.delta)*Math.min(1,dt*30);
 if(k.v>=2.5){const a=k.v*k.v*Math.tan(k.delta)/L; k.dphi+=(g*Math.sin(k.phi)-a*Math.cos(k.phi))/B.h*dt; k.phi+=k.dphi*dt;
  if(Math.abs(a)>mu*g*1.1&&k.v>6)k.crash={msg:'Low-side: the tyres ran out of grip'}; if(Math.abs(k.phi)>1.25)k.crash={msg:k.muUse>0.9?'Low-side: the tyres ran out of grip':'Fell over'};}
 if(k.th<-0.02)k.delta*=0.5;
 // ---- yaw and position, terrain following and jumps ----
 k.psi-=k.v*Math.tan(k.delta)/L*dt*(k.th>0.05?0.2:1);
 k.x+=f[0]*k.v*dt; k.z+=f[2]*k.v*dt;
 const gy=T.height(k.x,k.z);
 if(k.air){k.vy-=g*dt; k.y+=k.vy*dt; if(k.y<=gy){k.air=false; if(k.vy<-9)k.crash={msg:'Landed too hard'}; k.y=gy; k.vy=0;}}
 else{const prev=k.y; k.y=gy; const vyN=(gy-prev)/dt; if(vyN<k.vy-3&&k.v>6){k.air=true; k.y=prev; } k.vy=vyN; if(!k.air&&k.v>8&&k.vy>4)k.air=false;}
 if(k.air&&!k.lastAir)k.vy=Math.max(k.vy,0); k.lastAir=k.air;
 // buildings and structures: a bike that rides into one stops there and the rider is thrown off
 if(T.obstNear)for(const o of T.obstNear(k.x,k.z)){if(k.y>o.ytop||k.y<o.y0-3)continue; const dx=k.x-o.cx, dz=k.z-o.cz, lu=dx*o.c+dz*o.s, lv=-dx*o.s+dz*o.c, pu=o.hu+0.45-Math.abs(lu), pv=o.hv+0.45-Math.abs(lv); if(pu<=0||pv<=0)continue;
  if(pu<pv){k.x+=Math.sign(lu)*pu*o.c; k.z+=Math.sign(lu)*pu*o.s;} else {k.x-=Math.sign(lv)*pv*o.s; k.z+=Math.sign(lv)*pv*o.c;}
  if(k.v>3)k.crash={msg:`Hit a building at ${Math.round(k.v*3.6)} km/h`}; k.v=0;}
 placePose(k);}

// ---- bike model: a real chassis layout from the bike's dimensions. Steering axis from rake and fork offset, triple clamps,
// fork legs to the front axle, frame spars from the headstock to the swingarm pivot, subframe, swingarm and shock, chain drive,
// exhaust, the engine-lab engine on its mounts, and a rider whose hands stay on the bars and whose feet stay on the pegs.
// Bodywork is not drawn (as for the cars); its mass is in the bike model.
const BIKE_STYLE={
 sport:  {rF:0.30,wF:0.12,wR:0.19,hh:0.83,seat:0.83,sw:0.58,pegX:-0.02,pegY:0.37,pegZ:0.17,torso:0.88,bars:'clip',cyl:-0.45,cy:0.40,off:0.03,frame:'spar',col:0x9aa3ab},
 naked:  {rF:0.30,wF:0.12,wR:0.18,hh:0.85,seat:0.83,sw:0.56,pegX:-0.02,pegY:0.35,pegZ:0.17,torso:0.42,bars:'tube',cyl:-0.4,cy:0.40,off:0.03,frame:'trellis',col:0xb3261e},
 cruiser:{rF:0.33,wF:0.13,wR:0.18,hh:0.86,seat:0.68,sw:0.60,pegX:null,pegY:0.32,pegZ:0.26,torso:-0.08,bars:'pull',cyl:0,cy:0.36,off:0.05,frame:'cradle',col:0x1c1d20},
 mx:     {rF:0.355,wF:0.08,wR:0.11,hh:1.02,seat:0.95,sw:0.58,pegX:0.02,pegY:0.40,pegZ:0.18,torso:0.3,bars:'wide',cyl:-0.2,cy:0.43,off:0.022,frame:'mx',col:0xe8641e}};
function bike3D(k){
 const B=k.B, Y=BIKE_STYLE[B.style]||BIKE_STYLE.sport, root=new THREE.Group(), body=new THREE.Group(); root.add(body);
 const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,metalness:0.6,roughness:0.4},o||{}));
 const frameM=M(Y.col,{metalness:0.55,roughness:0.35}), dark=M(0x1d1f22,{roughness:0.7}), chrome=M(0xd8dde2,{metalness:1,roughness:0.15}), rubber=M(0x151617,{roughness:0.95,metalness:0}),
  gold=M(0xb08a2a,{metalness:0.9,roughness:0.25}), alu=M(0xb9c0c7,{metalness:0.85,roughness:0.3}), pipeM=M(0x8a7b6a,{metalness:0.85,roughness:0.35}), suit=M(0x2a2f36,{roughness:0.8,metalness:0}), helmM=M(0xe8251a,{roughness:0.3,metalness:0.2}), skin=M(0x202326,{roughness:0.9,metalness:0});
 const V3=(x,y,z)=>new THREE.Vector3(x,y,z), Y0=V3(0,1,0);
 const T=(g,a,b,r,m,seg)=>{const d=b.clone().sub(a), L=d.length(); if(L<1e-4)return null; const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,L,seg||10),m||frameM); o.position.copy(a).addScaledVector(d,0.5); o.quaternion.setFromUnitVectors(Y0,d.divideScalar(L)); o.castShadow=true; g.add(o); return o;};
 const place=(o,a,b)=>{const d=b.clone().sub(a), L=d.length(); o.position.copy(a).addScaledVector(d,0.5); if(L>1e-6)o.quaternion.setFromUnitVectors(Y0,d.divideScalar(L)); o.scale.set(1,Math.max(1e-3,L),1);};
 const ball=(g,p,r,m)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(r,12,8),m||frameM); o.position.copy(p); g.add(o); return o;};
 const h=B.h, gy=-h, rR=k.rw, rF=Y.rF, xR=-B.b, xF=B.wb-B.b, yRw=gy+rR, yFw=gy+rF;   // body frame: origin at the CG, ground at y = -h
 // ---- wheels ----
 const wheel=(r,w,front)=>{const g=new THREE.Group(), rim=r-w*0.85;
  const tyre=new THREE.Mesh(new THREE.TorusGeometry(r-w/2,w/2,14,48),rubber); g.add(tyre);
  const lip=new THREE.Mesh(new THREE.TorusGeometry(rim,0.012,8,40),B.style==='mx'||B.style==='cruiser'?chrome:dark); g.add(lip);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,front?0.12:0.16,16),alu); hub.rotation.x=Math.PI/2; g.add(hub);
  if(B.style==='mx'||B.style==='cruiser'){for(let i=0;i<32;i++){const a=i/32*Math.PI*2, zs=(i%2?1:-1)*0.045, p0=V3(0,0,zs), p1=V3(Math.cos(a)*rim,Math.sin(a)*rim,zs*0.2); T(g,p0,p1,0.0025,chrome,4);}}
  else for(let i=0;i<5;i++){const a=i/5*Math.PI*2; T(g,V3(Math.cos(a)*0.05,Math.sin(a)*0.05,0),V3(Math.cos(a+0.25)*rim,Math.sin(a+0.25)*rim,0),0.012,dark,6);}
  const discs=front&&B.style!=='mx'?[-0.075,0.075]:[front?-0.06:0.07];
  for(const z of discs){const d=new THREE.Mesh(new THREE.CylinderGeometry(front?(B.style==='mx'?0.13:0.16):0.11,front?(B.style==='mx'?0.13:0.16):0.11,0.005,36),chrome); d.rotation.x=Math.PI/2; d.position.z=z; g.add(d);}
  return {g,discs};};
 const RW=wheel(rR,Y.wR,false), FW=wheel(rF,Y.wF,true);
 // ---- steering geometry: axis from rake and offset; trail follows ----
 const rk=B.rake*Math.PI/180, dir=V3(-Math.sin(rk),Math.cos(rk),0), nrm=V3(Math.cos(rk),Math.sin(rk),0), AF=V3(xF,yFw,0);
 const axisPt=AF.clone().addScaledVector(nrm,-Y.off);                       // a point on the steering axis level with the axle
 const tAt=y=>(y-axisPt.y)/dir.y, onAxis=y=>axisPt.clone().addScaledVector(dir,tAt(y));
 const head=onAxis(gy+Y.hh), hd0=head.clone().addScaledVector(dir,-0.1), hd1=head.clone().addScaledVector(dir,0.1);
 T(body,hd0,hd1,0.034,frameM);                                              // headstock
 // fork: a group that turns about the steering axis (legs, clamps, axle, front wheel, brake callipers, bars)
 const fork=new THREE.Group(); fork.position.copy(head); body.add(fork); const L=p=>p.clone().sub(head);
 const fz=B.style==='mx'?0.11:0.1, legTop=hd1.clone().addScaledVector(dir,0.05).addScaledVector(nrm,Y.off), legBot=hd0.clone().addScaledVector(dir,-0.04).addScaledVector(nrm,Y.off);
 for(const s of [-1,1]){const top=L(legTop).add(V3(0,0,s*fz)), ax=L(AF).add(V3(0,0,s*fz)), mid=top.clone().lerp(ax,B.style==='cruiser'?0.45:0.5);
  T(fork,top,mid,B.style==='cruiser'?0.022:0.027,B.style==='cruiser'?chrome:gold); T(fork,mid,ax,B.style==='cruiser'?0.028:0.022,B.style==='cruiser'?alu:dark);   // upside-down (or conventional) fork tubes
  if(B.style!=='mx'||s>0){const cal=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.05,0.035),dark); cal.position.copy(ax).add(V3(-0.07,0.11,s>0&&B.style==='mx'?0:-s*0.005)); fork.add(cal);}}
 T(fork,L(AF).add(V3(0,0,-fz-0.02)),L(AF).add(V3(0,0,fz+0.02)),0.012,alu);  // front axle
 for(const p of [legTop,legBot]){const c=L(p.clone().addScaledVector(nrm,-Y.off)); T(fork,c.clone().add(V3(0,0,-fz-0.03)),c.clone().add(V3(0,0,fz+0.03)),0.02,alu);   // triple clamps
  T(fork,c,c.clone().addScaledVector(nrm,Y.off),0.02,alu);}
 FW.g.position.copy(L(AF)); fork.add(FW.g);
 // handlebars and grips (in the fork group, so they turn)
 const tc=L(legTop.clone().addScaledVector(nrm,-Y.off)), grips=[];
 for(const s of [-1,1]){let a,b;
  if(Y.bars==='clip'){a=L(legBot).add(V3(0,0.05,s*fz)); b=a.clone().add(V3(-0.1,-0.02,s*0.2));}
  else if(Y.bars==='tube'){a=tc.clone().add(V3(0,0.08,0)); b=tc.clone().add(V3(-0.08,0.12,s*0.37)); T(fork,tc,a,0.014,dark);}
  else if(Y.bars==='pull'){a=tc.clone().add(V3(0.02,0.14,s*0.08)); b=tc.clone().add(V3(-0.32,0.2,s*0.4)); T(fork,tc.clone().add(V3(0,0,s*0.08)),a,0.016,chrome); }
  else {a=tc.clone().add(V3(0.0,0.1,0)); b=tc.clone().add(V3(-0.06,0.16,s*0.4)); T(fork,tc,a,0.014,dark);}
  T(fork,Y.bars==='clip'?a:a.clone().setZ(0),b,0.011,Y.bars==='pull'?chrome:dark); const g=b.clone().add(V3(-0.02,0,s*0.05)); T(fork,b,g,0.017,skin); grips.push(g.clone().add(head));}
 // ---- swingarm pivot and engine ----
 const xP=xR+Y.sw*Math.cos(0.12), yP=yRw+Y.sw*Math.sin(0.12), pivot=V3(xP,yP,0), cx=(xF+xR)/2+(B.style==='cruiser'?0.02:0.04), cy=gy+Y.cy;
 const EM=makeEngine3D(k.E.key,{closed:true}); let eTop=cy+0.25, eFront=cx+0.2, eRear=cx-0.2, eW=0.3;
 if(EM){EM.group.position.set(cx,cy,0); EM.group.rotation.z=Y.cyl; body.add(EM.group); k.EM=EM; eTop=cy+EM.ht*0.62; eW=Math.min(0.3,EM.wid*0.5);
  const cr=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.2,Math.max(0.2,Math.min(0.42,EM.len*1.1))),dark); cr.position.set(cx-0.06,cy-0.07,0); body.add(cr);   // crankcase and gearbox
  eRear=cx-0.25; eFront=cx+0.17;}
 // ---- frame ----
 const sz=B.style==='mx'?0.11:0.12, spTop=V3(xP+0.02,yP+0.2,0), sp=[];
 for(const s of [-1,1]){const h0=hd1.clone().add(V3(-0.04,-0.02,s*0.05)), h1=hd0.clone().add(V3(-0.02,0.01,s*0.05)), pT=spTop.clone().setZ(s*sz), pB=pivot.clone().add(V3(0,-0.08,s*sz));
  T(body,pT,pB,0.03,frameM);                                                      // pivot plate
  if(Y.frame==='spar'||Y.frame==='mx'){const m=h0.clone().lerp(pT,0.5).add(V3(0,0.03,s*0.1)); T(body,h0,m,0.035,frameM); T(body,m,pT,0.035,frameM); T(body,h1,m.clone().add(V3(0,-0.1,0)),0.026,frameM); T(body,m.clone().add(V3(0,-0.1,0)),pT.clone().add(V3(0,-0.12,0)),0.026,frameM); sp.push(m);}
  else if(Y.frame==='trellis'){const up=[h0,h0.clone().lerp(pT,0.33).add(V3(0,0.02,s*0.07)),h0.clone().lerp(pT,0.66).add(V3(0,0,s*0.08)),pT], lo=[h1,h1.clone().lerp(pB,0.33).add(V3(0,0,s*0.08)),h1.clone().lerp(pB,0.66).add(V3(0,0,s*0.08)),pB];
   for(let i=0;i<3;i++){T(body,up[i],up[i+1],0.014); T(body,lo[i],lo[i+1],0.014); T(body,up[i],lo[i+1],0.012); T(body,up[i+1],lo[i+1],0.012);} sp.push(up[1]);}
  else{ // cruiser: backbone over the engine and a double down-tube cradle under it
   const bb=V3(xP-0.15,yP+0.3,s*0.06); T(body,h0,bb,0.022); T(body,bb,pT,0.022);
   const d0=h1.clone().add(V3(0.02,-0.02,s*0.02)), d1=V3(eFront+0.1,gy+0.16,s*0.12), d2=V3(xP+0.05,gy+0.16,s*0.12); T(body,d0,d1,0.02); T(body,d1,d2,0.02); T(body,d2,pB,0.02); sp.push(bb);}
  if(Y.frame==='mx'){const d1=V3(eFront+0.06,gy+0.12,s*0.06); if(s>0){T(body,h1.clone().setZ(0),V3(eFront+0.12,cy+0.05,0),0.022);} T(body,V3(eFront+0.12,cy+0.05,0),d1,0.018); T(body,d1,pB,0.018);}
  // subframe to the seat; peg bracket from the pivot plate
  const tail=V3(xR+0.12,gy+Y.seat+0.02,s*0.08); T(body,pT,tail,0.016); T(body,pB.clone().lerp(pT,0.4),tail.clone().add(V3(0.05,-0.12,0)),0.013);
  const peg=V3(Y.pegX!=null?xP+Y.pegX:xF-0.45,gy+Y.pegY,s*Y.pegZ); T(body,Y.pegX!=null?pB.clone().lerp(pT,0.3):d2orFront(s),peg.clone().setZ(s*(Y.pegZ-0.06)),0.014,alu); T(body,peg.clone().setZ(s*(Y.pegZ-0.06)),peg.clone().setZ(s*(Y.pegZ+0.06)),0.012,dark);}
 function d2orFront(s){return V3(eFront+0.1,gy+0.16,s*0.12);}
 T(body,V3(xR+0.12,gy+Y.seat+0.02,-0.08),V3(xR+0.12,gy+Y.seat+0.02,0.08),0.014); T(body,spTop.clone().setZ(-sz),spTop.clone().setZ(sz),0.016);
 // engine mounts: from the spars (or cradle) to the cylinder head and the crankcase rear
 for(const m of sp){T(body,m,V3(Math.min(m.x,eFront),Math.min(m.y,eTop),Math.sign(m.z)*eW*0.6),0.012,alu);}
 for(const s of [-1,1])T(body,pivot.clone().add(V3(0,0.06,s*sz)),V3(eRear+0.04,cy-0.02,s*0.1),0.014,alu);
 // ---- swingarm (turns about the pivot), rear wheel, shock, chain ----
 const arm=new THREE.Group(); arm.position.copy(pivot); body.add(arm); const ra=V3(xR,yRw,0).sub(pivot);
 for(const s of [-1,1]){T(arm,V3(0,0,s*(sz-0.02)),ra.clone().setZ(s*(Y.wR/2+0.04)),B.style==='cruiser'?0.022:0.028,B.style==='cruiser'?chrome:alu); if(B.style==='sport')T(arm,V3(-0.05,0.06,s*(sz-0.02)),ra.clone().add(V3(0.2,0.02,s*(Y.wR/2+0.04))),0.016,alu);}
 T(arm,V3(-0.12,0,-sz+0.02),V3(-0.12,0,sz-0.02),0.02,alu); T(arm,ra.clone().setZ(-Y.wR/2-0.06),ra.clone().setZ(Y.wR/2+0.06),0.012,alu);
 RW.g.position.copy(ra); arm.add(RW.g);
 const spr=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,0.006,24),dark); spr.rotation.x=Math.PI/2; spr.position.copy(ra).setZ(-Y.wR/2-0.03); arm.add(spr);
 const fsp=V3(cx-0.14,cy-0.02,-Y.wR/2-0.03), chainA=T(body,fsp.clone().add(V3(0,0.035,0)),pivot.clone().add(ra).add(V3(0,0.095,-Y.wR/2-0.03)),0.005,dark), chainB=T(body,fsp.clone().add(V3(0,-0.035,0)),pivot.clone().add(ra).add(V3(0,-0.095,-Y.wR/2-0.03)),0.005,dark);
 const shockTop=spTop.clone().add(V3(0.02,0.02,0)), shockBody=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,1,12),gold), shockSpring=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,1,12,1,true),M(0xd9a21b,{metalness:0.5,roughness:0.4,wireframe:true}));
 body.add(shockBody); body.add(shockSpring); const shockLow=V3(-0.2,-0.04,0);   // on the swingarm, near the pivot
 // ---- exhaust: headers from the cylinder head, under the engine, to the silencer ----
 const exS=B.style==='cruiser'?1:B.style==='mx'?1:-1, ex0=V3(eFront+0.04,cy+0.05,0), ex1=V3(eFront,gy+0.14,0), ex2=V3(xP-0.05,gy+0.17,exS*0.08), ex3=V3(xR+0.25,gy+(B.style==='cruiser'?0.28:B.style==='mx'?0.6:0.3),exS*0.17), ex4=V3(xR-0.05,gy+(B.style==='cruiser'?0.3:B.style==='mx'?0.68:0.38),exS*0.2);
 T(body,ex0,ex1,0.022,pipeM); T(body,ex1,ex2,0.026,pipeM); T(body,ex2,ex3,0.026,pipeM); T(body,ex3,ex4,B.style==='sport'?0.06:0.05,M(0x2b2f34,{metalness:0.7,roughness:0.3})); T(body,ex3,V3(ex3.x,ex3.y+0.12,exS*0.1),0.01,alu);
 // ---- rider: hips on the seat, feet on the pegs, hands on the grips (two-segment limbs solved each frame) ----
 const sx=xR+(B.style==='cruiser'?0.5:0.55), hip=V3(sx,gy+Y.seat+0.08,0), torsoLen=0.52, tilt=Y.torso, sh=hip.clone().add(V3(Math.sin(tilt)*torsoLen,Math.cos(tilt)*torsoLen,0));
 const torso=T(body,hip,sh,0.15,suit,14); ball(body,hip,0.16,suit); ball(body,sh,0.15,suit);
 const neck=sh.clone().add(V3(Math.sin(tilt*0.6)*0.14,Math.cos(tilt*0.6)*0.14,0)); T(body,sh,neck,0.05,suit); ball(body,neck.clone().add(V3(0.03,0.08,0)),0.135,helmM);
 const ik=(A,C,l1,l2,pole)=>{const d=C.clone().sub(A), dl=Math.min(l1+l2-1e-3,Math.max(1e-3,d.length())); d.normalize(); const a=(l1*l1-l2*l2+dl*dl)/(2*dl), hh=Math.sqrt(Math.max(0,l1*l1-a*a)); const p=pole.clone().addScaledVector(d,-pole.dot(d)).normalize(); return A.clone().addScaledVector(d,a).addScaledVector(p,hh);};
 const limb=(r)=>{const a=new THREE.Mesh(new THREE.CylinderGeometry(r,r*0.85,1,10),suit), b=new THREE.Mesh(new THREE.CylinderGeometry(r*0.85,r*0.7,1,10),suit), j=new THREE.Mesh(new THREE.SphereGeometry(r*0.95,10,8),suit); body.add(a); body.add(b); body.add(j); return {a,b,j};};
 const legs=[-1,1].map(s=>{const lb=limb(0.075), hp=hip.clone().add(V3(0,-0.02,s*0.15)), ft=V3(Y.pegX!=null?xP+Y.pegX:xF-0.45,gy+Y.pegY+0.04,s*(Y.pegZ+0.02)); const kn=ik(hp,ft,0.45,0.47,V3(1,0.4,s*0.6));
  place(lb.a,hp,kn); place(lb.b,kn,ft); lb.j.position.copy(kn); const boot=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.08,0.09),skin); boot.position.copy(ft).add(V3(0.04,0,0)); body.add(boot); return lb;});
 const arms=[-1,1].map(s=>({lb:limb(0.05),sh:sh.clone().add(V3(0,-0.05,s*0.2)),s}));
 const qf=new THREE.Quaternion(), tmp=V3(0,0,0);
 let spin=0;
 function update(kk,dt){root.position.set(kk.p[0],kk.p[1],kk.p[2]); root.quaternion.set(kk.q[1],kk.q[2],kk.q[3],kk.q[0]);
  qf.setFromAxisAngle(dir,-kk.delta); fork.quaternion.copy(qf);
  spin-=kk.v*dt; RW.g.rotation.z=spin/rR; FW.g.rotation.z=spin/rF;
  // shock between the frame and the swingarm
  const lo=shockLow.clone().applyQuaternion(arm.quaternion).add(pivot); place(shockBody,shockTop,shockTop.clone().lerp(lo,0.55)); place(shockSpring,shockTop.clone().lerp(lo,0.1),shockTop.clone().lerp(lo,0.75));
  // hands follow the grips as the bars turn
  for(const A of arms){const g=grips[A.s>0?1:0].clone().sub(head).applyQuaternion(qf).add(head); const el=ik(A.sh,g,0.3,0.31,V3(-0.5,-0.35,A.s)); place(A.lb.a,A.sh,el); place(A.lb.b,el,g); A.lb.j.position.copy(el);}
  if(k.EM)k.EM.step(kk.E.w*dt);}
 update(k,0);
 return {root,update};}

// ===================== PLANES =====================
// Rigid body with stability derivatives (standard aircraft axes inside, converted to the world's axes).
// Lift: linear to the stall, then a flat-plate fall-off; induced drag k·CL²; wave drag past the critical Mach number.
// Piston planes: constant-speed propeller, thrust = the smaller of momentum-theory static thrust and η·P/V.
// Jets: the engine lab's gas-turbine model (Brayton cycle, spool inertia, FADEC, afterburner) at the plane's Mach number and height.
// Geometry: len, b (span), c (mean chord), taper, swp (leading-edge sweep, deg), dih (dihedral, rad), cock (cockpit, fraction of length from the nose).
// Fuselage tables (prof: fraction from the nose, half-width, top, bottom in metres). F-104 and F/A-18 measured from reference
// models with tools/air_profile.py (F-104 by Mikhail_Zelenov, F/A-18E by Jeyhun1985, CC BY 4.0) and smoothed by hand.
const PLANES={
 spitfire:{prof:[[0, 0.3, 0.32, -0.33], [0.06, 0.38, 0.4, -0.44], [0.15, 0.42, 0.44, -0.55], [0.27, 0.44, 0.46, -0.7], [0.38, 0.44, 0.48, -0.72], [0.48, 0.41, 0.45, -0.66], [0.6, 0.33, 0.4, -0.52], [0.72, 0.24, 0.35, -0.36], [0.84, 0.15, 0.3, -0.18], [0.94, 0.08, 0.27, -0.04], [1.0, 0.04, 0.25, 0.04]],name:'Spitfire Mk I (Merlin III)',engine:'merlin',m:2700,S:22.48,b:11.23,c:2.13,CLa:4.6,CL0:0.12,amax:0.27,CD0:0.022,e:0.85,
  Cma:-0.55,Cmq:-14,Cmde:-1.25,Cm0:0.02,Clb:-0.07,Clp:-0.45,Clda:0.16,Clr:0.1,Cnb:0.085,Cnr:-0.13,Cndr:0.075,Cyb:-0.45,I:[11500,26500,15500],prop:3.28,gearR:0.477,gov:2850,
  gear:[[0.45,-1.95,-0.87],[0.45,-1.95,0.87],[-5.9,-0.95,0]],gearTop:0.42,tail:true,vr:38,len:9.12,ht:3.86,sweep:'ellipse',dih:0.065,cock:0.38,Mc:0.75,cdw:0.03},
 trojan:{prof:[[0, 0.7, 0.7, -0.7], [0.08, 0.72, 0.72, -0.72], [0.16, 0.68, 0.64, -0.72], [0.28, 0.6, 0.58, -0.75], [0.4, 0.55, 0.6, -0.75], [0.52, 0.5, 0.55, -0.7], [0.65, 0.4, 0.48, -0.55], [0.78, 0.28, 0.42, -0.35], [0.9, 0.16, 0.38, -0.15], [1.0, 0.06, 0.35, 0.02]],name:'Radial trainer (Cyclone 9)',engine:'cyclone',m:3600,S:25.9,b:12.22,c:2.2,CLa:4.8,CL0:0.2,amax:0.28,CD0:0.03,e:0.8,
  Cma:-0.7,Cmq:-16,Cmde:-1.3,Cm0:0.03,Clb:-0.09,Clp:-0.5,Clda:0.17,Clr:0.1,Cnb:0.1,Cnr:-0.15,Cndr:0.08,Cyb:-0.5,I:[17000,36000,22000],prop:3.05,gearR:0.5625,gov:2500,
  gear:[[2.6,-1.75,0],[-0.45,-1.85,-1.6],[-0.45,-1.85,1.6]],tail:false,vr:40,len:10.06,ht:3.86,sweep:'taper',taper:0.55,swp:4,dih:0.08,cock:0.36,Mc:0.7,cdw:0.03},
 rcjet:{prof:[[0, 0.01, 0.01, -0.01], [0.08, 0.045, 0.05, -0.04], [0.2, 0.07, 0.09, -0.07], [0.35, 0.08, 0.11, -0.08], [0.5, 0.085, 0.1, -0.085], [0.7, 0.075, 0.08, -0.075], [0.88, 0.065, 0.065, -0.065], [1.0, 0.06, 0.06, -0.06]],name:'RC jet (JetCat P100 micro turbine)',jet:{engine:'p100',n:1,inside:true},fus:'jet',tailS:0.9,finS:1,m:13,S:0.95,b:2.0,c:0.5,CLa:4.2,CL0:0.05,amax:0.25,CD0:0.03,e:0.8,
  Cma:-0.7,Cmq:-20,Cmde:-1.0,Cm0:0.01,Clb:-0.06,Clp:-0.7,Clda:0.14,Clr:0.08,Cnb:0.08,Cnr:-0.22,Cndr:0.06,Cyb:-0.4,I:[0.8,2.5,1.9],thr:[0.4,0.45,0.6],
  gear:[[0.55,-0.2,0],[-0.1,-0.21,-0.3],[-0.1,-0.21,0.3]],tail:false,vr:18,len:2.0,ht:0.5,sweep:'taper',taper:0.4,swp:30,dih:0.03,cock:0.25,Mc:0.6,cdw:0.03},
 f104:{prof:[[0, 0.02, 0.0, -0.04], [0.06, 0.09, 0.07, -0.1], [0.12, 0.21, 0.17, -0.21], [0.185, 0.35, 0.33, -0.35], [0.25, 0.47, 0.52, -0.46], [0.31, 0.52, 0.62, -0.55], [0.37, 0.56, 0.64, -0.58], [0.43, 0.58, 0.64, -0.56], [0.55, 0.6, 0.66, -0.55], [0.68, 0.6, 0.66, -0.5], [0.8, 0.58, 0.62, -0.46], [0.86, 0.52, 0.56, -0.43], [0.93, 0.45, 0.47, -0.41], [1.0, 0.42, 0.42, -0.4]],name:'Starfighter-type (J79 with reheat)',jet:{engine:'j79',n:1,inside:true},fus:'jet',tailS:0.62,finS:0.9,m:9400,S:18.2,b:6.68,c:2.91,CLa:3.4,CL0:0.04,amax:0.27,CD0:0.022,e:0.75,
  Cma:-0.5,Cmq:-22,Cmde:-1.1,Cm0:0.01,Clb:-0.05,Clp:-0.4,Clda:0.08,Clr:0.05,Cnb:0.15,Cnr:-0.5,Cndr:0.05,Cyb:-0.8,I:[12000,81000,79000],
  gear:[[4.6,-1.6,0],[-0.55,-1.65,-1.3],[-0.55,-1.65,1.3]],tail:false,vr:92,flapCL:0.55,len:16.7,ht:4.1,sweep:'taper',taper:0.4,swp:27,dih:-0.17,wy:0.05,cock:0.27,tTail:true,Mc:0.9,cdw:0.042},
 f18:{prof:[[0, 0.03, -0.3, -0.4], [0.06, 0.3, 0.08, -0.58], [0.12, 0.38, 0.3, -0.62], [0.18, 0.42, 0.52, -0.64], [0.25, 0.46, 0.66, -0.64], [0.31, 0.48, 0.7, -0.6], [0.37, 0.52, 0.66, -0.58], [0.43, 0.7, 0.6, -0.62], [0.5, 0.95, 0.5, -0.8], [0.56, 1.15, 0.45, -0.95], [0.62, 1.15, 0.45, -0.95], [0.7, 1.1, 0.42, -0.8], [0.8, 1.05, 0.42, -0.65], [0.9, 0.95, 0.3, -0.45], [1.0, 0.88, 0.2, -0.3]],name:'Hornet-type strike fighter (2 × F404)',jet:{engine:'f404',n:2,inside:true,zs:[-0.48,0.48]},fus:'jet',fusW:1.35,tailS:0.8,finS:0.85,twin:{z:1.05,cant:0.35},lex:true,fbw:true,
  tvc:{p:0.17,y:0.17,on:false,name:'HARV paddles'},gLim:7.5,m:15000,S:37.16,b:11.43,c:3.51,CLa:4.3,CL0:0.06,amax:0.6,CD0:0.022,e:0.8,flapCL:0.45,
  Cma:-0.2,Cmq:-18,Cmde:-1.1,Cm0:0.0,Clb:-0.06,Clp:-0.55,Clda:0.1,Clr:0.06,Cnb:0.14,Cnr:-0.45,Cndr:0.07,Cyb:-0.9,I:[23000,169000,151000],
  gear:[[5.4,-1.9,0],[-0.6,-1.95,-1.55],[-0.6,-1.95,1.55]],tail:false,vr:72,len:17.07,ht:4.66,sweep:'taper',taper:0.35,swp:26,dih:-0.05,wy:-0.1,cock:0.18,Mc:0.88,cdw:0.06},
 f22:{prof:[[0, 0.02, 0.02, -0.02], [0.07, 0.35, 0.3, -0.25], [0.15, 0.6, 0.5, -0.4], [0.23, 0.8, 0.78, -0.5], [0.32, 1.25, 0.75, -0.62], [0.45, 1.55, 0.62, -0.66], [0.6, 1.6, 0.6, -0.64], [0.75, 1.5, 0.55, -0.58], [0.88, 1.3, 0.47, -0.5], [1.0, 1.15, 0.42, -0.44]],name:'Raptor-type air-superiority fighter (2 × F119, thrust vectoring)',jet:{engine:'f119',n:2,inside:true,zs:[-0.62,0.62]},fus:'jet',fusW:1.55,tailS:0.85,finS:0.8,twin:{z:1.35,cant:0.48},fbw:true,
  tvc:{p:0.35,y:0,on:true,name:'2-D vectoring nozzles'},gLim:9,m:26000,S:78.04,b:13.56,c:6.0,CLa:3.6,CL0:0.04,amax:0.62,CD0:0.0135,e:0.8,flapCL:0.3,
  Cma:-0.18,Cmq:-16,Cmde:-0.9,Cm0:0.0,Clb:-0.05,Clp:-0.5,Clda:0.09,Clr:0.05,Cnb:0.13,Cnr:-0.4,Cndr:0.06,Cyb:-0.9,I:[70000,420000,370000],
  gear:[[6.0,-2.0,0],[-0.5,-2.05,-2.0],[-0.5,-2.05,2.0]],tail:false,vr:75,len:18.92,ht:5.08,sweep:'taper',taper:0.18,swp:42,dih:-0.06,wy:0,cock:0.17,Mc:0.97,cdw:0.016},
 b737:{prof:[[0, 0.12, -0.25, -0.55], [0.02, 0.9, 0.55, -1.4], [0.05, 1.45, 1.3, -1.75], [0.1, 1.84, 1.75, -1.88], [0.15, 1.88, 1.88, -1.88], [0.62, 1.88, 1.88, -1.88], [0.72, 1.75, 1.86, -1.45], [0.82, 1.35, 1.8, -0.75], [0.92, 0.75, 1.72, 0.1], [1.0, 0.22, 1.65, 0.85]],name:'Twin-jet airliner (2 × CFM56-7B)',jet:{engine:'cfm56',n:2,pos:[[0.9,-1.85,-4.9],[0.9,-1.85,4.9]]},fus:'tube',tailS:1,finS:1.05,m:62000,S:124.6,b:35.8,c:3.9,CLa:5.0,CL0:0.25,amax:0.26,CD0:0.022,e:0.8,
  Cma:-1.0,Cmq:-20,Cmde:-1.6,Cm0:0.02,Clb:-0.12,Clp:-0.45,Clda:0.12,Clr:0.1,Cnb:0.15,Cnr:-0.2,Cndr:0.09,Cyb:-0.9,I:[1.3e6,4.2e6,3.0e6],
  gear:[[13.5,-2.95,0],[-1.2,-3.0,-2.9],[-1.2,-3.0,2.9]],tail:false,vr:70,len:39.5,ht:12.5,sweep:'taper',taper:0.28,swp:27,dih:0.1,cock:0.04,cockY:0.5,Mc:0.78,cdw:0.025}};

function createPlane(key,T,pos,yaw,air){
 const P=PLANES[key], u=P.len/9.5;
 let E, jet=null, L=null;
 if(P.jet){const e=JETLAB.JETS[P.jet.engine], C=JETLAB.jetSetup(e,{M:0,h:0}), S=JETLAB.jetNew(); S.lit=true; S.n=air?0.95:C.idle;
  jet={e,C,S,acc:0}; E={key:null,jet:true,e:{idle:Math.round(C.idle*100),redline:100,cut:105,inertia:1},w:S.n*100*Math.PI/30,T:0,blow:0,thrEff:0,cut:false};}
 else {const ek=registerLabEngine(P.engine); E=createEngine(ek); L=LAB.ENGINES[P.engine];}
 const car={name:P.name,len:P.len,ht:P.ht,h:1.9*u,wb:4*u,tf:2*u,tr:2*u,rt:0.35*u,style:'plane',m:P.m};
 const k={key,P,T,E,jet,car,u,m:P.m,p:[pos[0],0,pos[2]],v:[0,0,0],q:qax([0,1,0],yaw||0),w:[0,0,0],t:0,ctl:{thr:0,brk:0,steer:0,hand:0,pitch:0,roll:0,yaw:0,up:0,dn:0},
  lever:air?0.8:0,ab:false,de:0,da:0,dr:0,alpha:0,beta:0,V:0,M:0,stall:false,onGround:true,crash:null,gearF:P.gear.map(()=>0),gearPos:air?0:1,propA:0,speed:0,gear:1,rpm:0,thrust:0,power:0};
 const h=T.height(pos[0],pos[2]);
 if(air){k.p[1]=h+(P.jet&&P.m>5000?3000:600); const f=qrot(k.q,[1,0,0]), v0=P.jet?(P.m>30000?180:P.m>5000?220:45):95; k.v=f.map(x=>x*v0); k.onGround=false; if(!P.jet)E.w=P.gov*Math.PI/30;}
 else{const gy=Math.max(...P.gear.map(g=>-g[1])); const pitch=P.tail?Math.atan2(P.gear[0][1]-P.gear[2][1],P.gear[0][0]-P.gear[2][0]):0; k.q=qmul(qax([0,1,0],yaw||0),qax([0,0,1],-pitch)); k.p[1]=h+gy+0.02;}
 k.ctl.gearDn=air?0:1; k.vle=P.vle||(P.m<50?40:P.jet?(P.m>30000?139:132):72); k.gearT=P.m<50?1.5:P.m>30000?10:P.jet?6:8;
 k.vel=k.v; return k;}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function planeStep(k,dt){const P=k.P, T=k.T, c=k.ctl, g=9.81, E=k.E, u=k.u; k.t+=dt;
 if(k.crash){k.v=k.v.map(x=>x*Math.max(0,1-dt*2)); k.w=k.w.map(x=>x*Math.max(0,1-dt*3)); k.p=k.p.map((x,i)=>x+k.v[i]*dt); const gh=T.height(k.p[0],k.p[2]); if(k.p[1]<gh+0.6*u)k.p[1]=gh+0.6*u; E.w+=(0-E.w)*dt; if(k.jet)k.jet.S.lit=false; k.speed=Math.hypot(...k.v); k.V=k.speed; k.vel=k.v; return;}
 // controls move the surfaces at a finite rate. Positive de = trailing edge down (nose-down moment); the stick pulls it up.
 const rate=(x,t,r)=>x+Math.max(-r*dt,Math.min(r*dt,t-x));
 // fly-by-wire: the pitch command is cut back as the angle of attack or the load factor reaches its limit (L turns the limiter off)
 let pc=c.pitch; if(P.fbw&&k.fbw!==false&&pc>0){const tv=P.tvc&&(k.tvcOn||(k.tvcOn!==false&&P.tvc.on)), aL=tv?1.05:P.amax*0.92, gL=P.gLim||8;
  pc*=Math.min(1,Math.max(0,(aL-(k.alpha||0))/0.12))*Math.min(1,Math.max(0,(gL-(k.nz||1))/1.5));}
 const th=P.thr||[1,1,1]; k.de=rate(k.de,-pc*0.42*th[0],2.2); k.da=rate(k.da,c.roll*0.3*th[1],2.5); k.dr=rate(k.dr,c.yaw*0.4*th[2],2.0); k.lever=Math.max(0,Math.min(1,k.lever));
 // air data in standard axes (x fwd, y right, z down)
 // wind: k.wind = {x, z (m/s at 10 m), gust (0..1)}. Mean wind follows a log profile over the ground (roughness 5 cm);
 // gusts are first-order filtered noise (time constant 2 s horizontal, 1 s vertical) with a strength set by the gust factor. The air moves; the plane flies in it.
 let va=k.v; if(k.wind&&(k.wind.x||k.wind.z)){const W=k.wind, agl=Math.max(0.5,k.p[1]-T.height(k.p[0],k.p[2])), f=Math.min(1.6,Math.max(0,Math.log(agl/0.05)/Math.log(10/0.05))), sp=Math.hypot(W.x,W.z), sg=sp*(0.08+0.22*(W.gust||0));
  const gs=k.gs||(k.gs=[0,0,0]); for(let i=0;i<3;i++){const tau=i===1?1:2, s=i===1?sg*0.5*Math.min(1,agl/50+0.2):sg; let n=0; for(let j=0;j<4;j++)n+=Math.random(); n=(n-2)*1.732; gs[i]+=-gs[i]/tau*dt+s*Math.sqrt(2*dt/tau)*n;}
  k.windNow=[W.x*f+gs[0],gs[1],W.z*f+gs[2]]; va=[k.v[0]-k.windNow[0],k.v[1]-k.windNow[1],k.v[2]-k.windNow[2]];}
 const vb=qrot(qconj(k.q),va), uu=vb[0], vS=vb[2], wS=-vb[1], V=Math.max(0.1,Math.hypot(uu,vS,wS));
 const alt=k.p[1], A=JETLAB.isaAt(Math.max(0,alt)), rho=A.p/(287.05*A.T), qb=0.5*rho*V*V, M=V/A.a;
 const a=Math.atan2(wS,Math.max(0.1,uu)), b=Math.asin(Math.max(-1,Math.min(1,vS/V)));
 const p=k.w[0], qS=k.w[2], r=-k.w[1], ph=p*P.b/(2*V), qh=qS*P.c/(2*V), rh=r*P.b/(2*V);
 // lift with stall: linear part, then a smooth drop toward flat-plate lift
 const as=P.amax+(c.flaps?0.02:0), CLa=P.CLa/Math.sqrt(Math.max(0.3,Math.abs(1-Math.min(M,0.95)*Math.min(M,0.95))))*(M>1.05?0.6:1);   // Prandtl–Glauert, then the supersonic drop
 const lin=P.CL0+CLa*a, CLmax=P.CL0+CLa*as, post=1.05*Math.sin(2*a);
 const sb=Math.min(1,Math.max(0,(Math.abs(a)-as)/0.08)); let CL=Math.abs(a)<as?lin:(1-sb)*Math.sign(a)*CLmax+sb*post; k.stall=Math.abs(a)>as;
 CL+=c.flaps?(P.flapCL||0.35):0;
 // airliner ground spoilers: they deploy on their own once the wheels are down and the thrust levers are at idle, dumping lift onto the brakes
 k.spoil=P.m>30000&&k.onGround&&k.lever<0.05&&k.V>15; if(k.spoil)CL*=0.25;
 const mw=M<P.Mc?0:M<1.1?Math.pow((M-P.Mc)/(1.1-P.Mc),2):1-0.3*Math.min(1,(M-1.1)/0.9);   // wave drag: rises past the critical Mach number, peaks just above Mach 1
 const CD=P.CD0+P.cdw*mw+(c.flaps?0.03:0)+0.02*k.gearPos+CL*CL/(Math.PI*(P.b*P.b/P.S)*P.e)+(k.stall?0.6*Math.sin(Math.abs(a)):0)+(c.brk>0.5&&P.jet&&!k.onGround?0.04:0)+(k.spoil?0.08:0);
 const Lf=qb*P.S*CL, D=qb*P.S*CD, Y=qb*P.S*(P.Cyb*b);
 let X=-D*Math.cos(a)+Lf*Math.sin(a), Z=-Lf*Math.cos(a)-D*Math.sin(a);
 // moments (standard axes); a stalled wing drops one side
 const Lm=qb*P.S*P.b*(P.Clb*b+P.Clp*ph+P.Clr*rh+P.Clda*k.da+(k.stall?0.04*Math.sin(k.t*1.3):0));
 const Mm=qb*P.S*P.c*(P.Cm0+P.Cma*a+P.Cmq*qh+P.Cmde*k.de);
 const Nm=qb*P.S*P.b*(P.Cnb*b+P.Cnr*rh+P.Cndr*k.dr-0.01*ph);
 let thrust;
 if(k.jet){ // gas turbine at this Mach number and height; the FADEC follows the lever; X selects the afterburner
  const J=k.jet; J.acc+=dt; J.S.abCmd=k.ab&&!!J.e.ab;
  if(J.acc>=1/60){J.C.M=Math.min(M,2.2); J.C.h=Math.max(0,Math.min(18000,alt)); if(!J.S.lit&&!J.S.starting&&!J.S.burst&&k.lever>0.02)JETLAB.jetStart(J.S); JETLAB.jetStep(J.S,J.e,J.C,J.acc,k.lever); J.acc=0;}
  thrust=Math.max(0,J.S.Fn||0)*P.jet.n; E.w=J.S.n*100*Math.PI/30; E.thrEff=k.lever; k.power=0; k.propA+=J.S.n*dt*40;}
 else { // engine and propeller: the governor holds rpm; power follows the lever and falls with air density above the supercharger's rated height
  const e=E.e, rpmT=k.lever<0.05?e.idle:Math.max(e.idle,P.gov*(0.75+0.25*k.lever)); E.w+=((rpmT*Math.PI/30)-E.w)*Math.min(1,dt*2.5);
  const Tq=engineTorque(E,k.lever,dt), sig=Math.min(1,rho/1.225/0.72);
  const Pw=Math.max(0,Tq*E.w)*sig, Aprop=Math.PI*P.prop*P.prop/4, Tstat=0.85*Math.pow(Pw,2/3)*Math.pow(2*rho*Aprop,1/3);
  thrust=Math.min(Tstat,0.82*Pw/Math.max(1,uu))*(M>0.7?Math.max(0.2,1-(M-0.7)*3):1); k.power=Pw; k.propA+=E.w*P.gearR*dt;}
 // thrust vectoring: the nozzles turn the thrust line. Pitch (and differential pitch for roll) and yaw, rate-limited at 60°/s.
 let tvF=[0,0], tvM=[0,0,0];
 if(P.tvc&&k.tvcOn!==false&&(k.tvcOn||P.tvc.on)&&k.jet){const r=1.05*dt, tp=c.pitch*P.tvc.p, ty=c.yaw*(P.tvc.y||0), tr=c.roll*P.tvc.p*0.5;
  k.tvP=(k.tvP||0)+Math.max(-r,Math.min(r,tp-(k.tvP||0))); k.tvY=(k.tvY||0)+Math.max(-r,Math.min(r,ty-(k.tvY||0))); k.tvR=(k.tvR||0)+Math.max(-r,Math.min(r,tr-(k.tvR||0)));
  const e=k.jet.e, xn=-(P.len*0.64)+0.1*u, zs=P.jet.zs||[0], Te=thrust/zs.length;
  for(const ze of zs){const dp=k.tvP+(ze?Math.sign(ze)*k.tvR:0), Fy=-Te*Math.sin(dp), Fz=-Te*Math.sin(k.tvY); thrust-=Te*(1-Math.cos(dp)*Math.cos(k.tvY));
   tvF[0]+=Fy; tvF[1]+=Fz; tvM[0]+=-ze*Fy; tvM[1]+=-xn*Fz; tvM[2]+=xn*Fy;}}
 else{k.tvP=(k.tvP||0)*0.9; k.tvY=(k.tvY||0)*0.9; k.tvR=(k.tvR||0)*0.9;}
 X+=thrust; k.thrust=thrust;
 // to world axes: forces (X, -Z, Y), moments (L, -N, M)
 const Fb=[X,-Z+tvF[0],Y+tvF[1]], Mb=[Lm+tvM[0],-Nm+tvM[1],Mm+tvM[2]];
 let F=qrot(k.q,Fb); F[1]-=k.m*g;
 // landing gear: spring-damper contacts with rolling friction, brakes, tailwheel/nosewheel steering
 // retractable gear: it moves in gearT seconds, cannot come up with weight on the wheels, and only takes load when locked down
 if(k.onGround)c.gearDn=1; k.gearPos+=Math.max(-dt/k.gearT,Math.min(dt/k.gearT,(c.gearDn?1:0)-k.gearPos)); const locked=k.gearPos>0.98;
 k.gearOver=k.gearPos>0.02&&k.V>k.vle;
 let Mg=[0,0,0]; k.onGround=false; const wW=qrot(k.q,k.w);
 P.gear.forEach((gp,i)=>{if(!locked){k.gearF[i]=0;return;}const wp=qrot(k.q,gp), pt=[k.p[0]+wp[0],k.p[1]+wp[1],k.p[2]+wp[2]], gh=T.height(pt[0],pt[2]), pen=gh-pt[1];
  if(pen<=0){k.gearF[i]=0;return;} k.onGround=true;
  const cw=cross(wW,wp), vp=[k.v[0]+cw[0],k.v[1]+cw[1],k.v[2]+cw[2]];
  const kk=k.m*g*12/(P.gear.length*u), Fn=Math.max(0,kk*pen-k.m*3.5/Math.sqrt(u)*vp[1]); k.gearF[i]=Fn;
  const fwd=qrot(k.q,[1,0,0]), fl=Math.hypot(fwd[0],fwd[2])||1, fx=[fwd[0]/fl,0,fwd[2]/fl], sd=[-fx[2],0,fx[0]];
  const vf=vp[0]*fx[0]+vp[2]*fx[2], vs=vp[0]*sd[0]+vp[2]*sd[2], steerWheel=(P.tail&&i===2)||(!P.tail&&i===0);
  const mu=0.8, brake=(!steerWheel&&c.brk>0.05)?c.brk*0.5:0.02, Ffwd=-Math.sign(vf)*Math.min(Math.abs(vf)*k.m*2,mu*Fn*brake);
  const steerAng=steerWheel?-c.yaw*0.35*Math.max(0,1-Math.abs(vf)/30):0, slip=Math.atan2(vs+vf*steerAng,Math.max(1.5,Math.abs(vf))), Fside=-Fn*Math.max(-mu,Math.min(mu,9*slip));   // a tyre: side force grows with slip angle and with the load on that wheel
  const Fw=[fx[0]*Ffwd+sd[0]*Fside,Fn,fx[2]*Ffwd+sd[2]*Fside]; F=F.map((x,j)=>x+Fw[j]);
  const m=cross(wp,Fw); Mg=Mg.map((x,j)=>x+m[j]);
  if(Fn>k.m*g*6){if(!k.crash)(k.impacts=k.impacts||[]).push({b:gp.slice(),n:qrot(qconj(k.q),[0,1,0]),v:Math.max(0,-vp[1])+0.1*Math.hypot(vp[0],vp[2]),t:k.t}); k.crash={msg:'Hit the ground too hard'};}});
 // a nose, wing tip or belly touching the ground
 const gd=Math.max(...P.gear.map(g=>-g[1])), ty=Math.max(-0.85*gd,(P.wy!=null?P.wy:-0.45)*u+P.b/2*Math.tan(P.dih||0));
 for(const bp of [[P.len*0.45,0,0],[0,ty,P.b/2],[0,ty,-P.b/2],[0,-(locked?0.8:0.3)*gd,0]]){const wp=qrot(k.q,bp), pt=[k.p[0]+wp[0],k.p[1]+wp[1],k.p[2]+wp[2]]; if(pt[1]<T.height(pt[0],pt[2])-0.05*u&&Math.hypot(...k.v)>4){const vn=-k.v[1], vt=Math.hypot(k.v[0],k.v[2]); (k.impacts=k.impacts||[]).push({b:bp.slice(),n:qrot(qconj(k.q),[0,1,0]),v:Math.max(0,vn)+0.15*vt,t:k.t});} if(pt[1]<T.height(pt[0],pt[2])-0.05*u&&Math.hypot(...k.v)>4)k.crash={msg:!locked?'Landed with the gear up':bp[0]>1?(P.jet?'Nose hit the ground':'Propeller strike'):'Wing or belly hit the ground'};}
 // buildings, masts, turbines and parked aircraft: any part of the plane inside one is a crash (a slow nudge on the ground just stops it)
 if(T.obstNear){const pts=[[0,0,0],[P.len*0.4,0,0],[-P.len*0.55,0.3*u,0],[0,0,P.b/2],[0,0,-P.b/2]];
  for(const o of T.obstNear(k.p[0],k.p[2]).concat(T.obstNear(k.p[0]+k.v[0]*0.1,k.p[2]+k.v[2]*0.1))){for(const bp of pts){const wp=qrot(k.q,bp), x=k.p[0]+wp[0], y=k.p[1]+wp[1], z=k.p[2]+wp[2]; if(y>o.ytop||y<o.y0-1)continue;
   const dx=x-o.cx, dz=z-o.cz, lu=dx*o.c+dz*o.s, lv=-dx*o.s+dz*o.c; if(Math.abs(lu)>o.hu||Math.abs(lv)>o.hv)continue;
   if(Math.hypot(...k.v)>6){const V=Math.hypot(...k.v); (k.impacts=k.impacts||[]).push({b:bp.slice(),n:qrot(qconj(k.q),k.v.map(q=>-q/V)),v:V,t:k.t}); k.crash={msg:'Flew into a structure'};} else {k.v=k.v.map(q=>-q*0.2);} break;}}}
 // integrate
 k.v=k.v.map((x,i)=>x+F[i]/k.m*dt); k.p=k.p.map((x,i)=>x+k.v[i]*dt);
 const Mgb=qrot(qconj(k.q),Mg), Mt=[Mb[0]+Mgb[0],Mb[1]+Mgb[1],Mb[2]+Mgb[2]];
 const I=P.I, wv=k.w, Iw=[I[0]*wv[0],I[1]*wv[1],I[2]*wv[2]], gyro=cross(wv,Iw);
 k.w=k.w.map((x,i)=>x+(Mt[i]-gyro[i])/I[i]*dt);
 const wq=[0,k.w[0],k.w[1],k.w[2]], dq=qmul(k.q,wq); k.q=qn(k.q.map((x,i)=>x+0.5*dq[i]*dt));
 k.nz=-Z/(k.m*g); k.alpha=a; k.beta=b; k.V=V; k.M=M; k.rho=rho; k.speed=uu; k.vel=k.v; k.rpm=E.w*30/Math.PI;}

// ---- plane model: fuselage truss (formers and longerons), wing spars with a carry-through and ribs, fin and tailplane rooted on
// the fuselage structure, hinged control surfaces, engine on bearers (or jet engines in the fuselage / on pylons), gear legs from
// the wing spar or the fuselage keel, and a pilot in the cockpit. Skins are not drawn (as for the cars); their mass is in the model.
const sst2=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
// Horizontal tails from published data: s = semi-span from the centreline (m), c = chord at the centreline (m), le = leading-edge
// set-back at the tip and tip = tip chord (fractions of c), te = root trailing edge ahead of the tail end (m), h = hinge or pivot
// (fraction of c), stab = all-moving. F-22: 8.84 m span, 12.6 m² (136 ft²); F/A-18: about 6.6 m, 8.2 m²; F-104: 3.6 m, 4.5 m²
// on top of the fin, pivoted aft of mid-chord; 737-800: 14.35 m, 32.8 m². Visual only: the flight model uses its own derivatives.
const TAILS={f22:{s:4.42,c:3.69,le:0.9,tip:0.3,te:-0.6,h:0.45,stab:true},f18:{s:3.3,c:3.09,le:0.69,tip:0.35,te:-0.3,h:0.45,stab:true},
 f104:{s:1.82,c:1.76,le:0.35,tip:0.4,h:0.55,stab:true},b737:{s:7.18,c:5.77,le:0.72,tip:0.27,te:2.0,h:0.75}};
function plane3D(k){
 const P=k.P, u=k.u, root=new THREE.Group(), body=new THREE.Group(); root.add(body);
 const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,metalness:0.55,roughness:0.45},o||{}));
 const alu=M(0xb9c0c7), dark=M(0x2a2e33), ctrl=M(0xe8a317,{metalness:0.3}), rubber=M(0x151617,{roughness:0.95,metalness:0}), hot=M(0x8a5a3a,{metalness:0.8,roughness:0.35}), suit=M(0x4a5a3a,{roughness:0.8,metalness:0}), helm=M(0xd8d8d0,{roughness:0.4,metalness:0.1});
 const V3=(x,y,z)=>new THREE.Vector3(x,y,z), Y0=V3(0,1,0), rr=v=>v*u;
 const members=[]; body.members=members;   // structure members fixed to the airframe, kept for the soft body
 const T=(g,a,b,r,m)=>{const d=b.clone().sub(a), L=d.length(); if(L<1e-4)return; const o=new THREE.Mesh(new THREE.CylinderGeometry(r*u,r*u,L,8,g===body?Math.max(1,Math.min(24,Math.round(L/(0.15*Math.max(u,0.25))))):1),m||alu); o.position.copy(a).addScaledVector(d,0.5); o.quaternion.setFromUnitVectors(Y0,d.divideScalar(L)); o.castShadow=true; g.add(o); if(g===body)members.push({A:a.clone(),B:b.clone(),o,L}); return o;};
 const L=P.len, xN=L*0.36, xT=xN-L, hb=P.b/2, tp=P.taper||0.55, cr=2*P.c/(1+tp), tsw=Math.tan((P.swp||0)*Math.PI/180), fus=P.fus||'prop';
 // ---- fuselage cross-sections: half width, half height and centre height along the length (f = 0 at the nose) ----
 // a measured profile (half width, top, bottom in metres at fractions of the length) when the aircraft has one, smoothed (Catmull-Rom)
 const profAt=(f,j)=>{const T=P.prof; let i=0; while(i<T.length-2&&T[i+1][0]<f)i++; const p1=T[i],p2=T[i+1],p0=T[Math.max(0,i-1)],p3=T[Math.min(T.length-1,i+2)], t=(f-p1[0])/((p2[0]-p1[0])||1), t2=t*t, t3=t2*t;
  return 0.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3);};
 const sec=f=>{f=Math.max(0,Math.min(1,f)); let w,hh,yc=0;
  if(fus==='tube'){const R=0.45*u, n=f<0.11?Math.sqrt(1-Math.pow(1-f/0.11,2)):1, t=f>0.68?(f-0.68)/0.32:0; w=R*n*(1-0.82*t); hh=R*n*(1-0.7*t); yc=R*0.62*t;}
  else if(fus==='jet'){const R=0.45*u, n=f<0.24?Math.pow(Math.max(0.02,f/0.24),0.75):1, t=f>0.9?(f-0.9)/0.1:0, wf=P.fusW?1+(P.fusW-1)*sst2(0.25,0.55,f):1; w=R*n*(1-0.15*t)*wf; hh=R*n*(1-0.15*t)*(P.fusW?0.78:1); yc=0;}
  else {w=0.48*u*Math.sin(Math.PI*Math.min(1,0.15+f)*0.95)*(f<0.1?0.8:1); hh=0.62*u*Math.sin(Math.PI*Math.min(1,0.12+f)*0.9);}
  if(P.prof){const top=profAt(f,2), bt=profAt(f,3); w=profAt(f,1); hh=Math.max(0.005,(top-bt)/1.9); yc=bt+hh; return {x:xN-f*L,w:Math.max(0.004,w),hh,yc};}
  return {x:xN-f*L,w:Math.max(0.1*u,w),hh:Math.max(0.1*u,hh),yc};};
 const fOf=x=>(xN-x)/L, top=x=>{const q=sec(fOf(x)); return q.yc+q.hh*0.9;}, bot=x=>{const q=sec(fOf(x)); return q.yc-q.hh;}, halfW=x=>sec(fOf(x)).w;
 const N=fus==='prop'?14:22, rings=[];
 for(let i=0;i<=N;i++){const q=sec(i/N), pts=[V3(q.x,q.yc+q.hh*0.9,-q.w),V3(q.x,q.yc+q.hh*0.9,q.w),V3(q.x,q.yc-q.hh,q.w),V3(q.x,q.yc-q.hh,-q.w)];
  for(let j=0;j<4;j++)T(body,pts[j],pts[(j+1)%4],0.012); if(rings.length){const pv=rings[rings.length-1]; for(let j=0;j<4;j++)T(body,pv[j],pts[j],0.016); T(body,pv[0],pts[2],0.008);} rings.push(pts);}
 const lon=(j,x)=>{for(let i=0;i<N;i++){const a=rings[i][j], b=rings[i+1][j]; if(x<=a.x&&x>=b.x)return a.clone().lerp(b,(a.x-x)/((a.x-b.x)||1e-9));} return rings[N][j].clone();};   // a point on longeron j at x
 const xc=xN-L*P.cock;
 // canopy / flight-deck frame on the top longerons, and a pilot
 {const yT=top(xc), w=halfW(xc), cy=yT+0.42*u*(fus==='tube'?0.35:1); const a=lon(0,xc+0.35*u), b=lon(1,xc+0.35*u), c=lon(0,xc-0.9*u), d=lon(1,xc-0.9*u), apex=V3(xc,cy,0), back=V3(xc-0.85*u,yT+0.05*u,0);
  if(fus!=='tube'){T(body,a,apex,0.012,dark); T(body,b,apex,0.012,dark); T(body,apex,back,0.012,dark); T(body,c,back,0.01,dark); T(body,d,back,0.01,dark); T(body,c,apex,0.008,dark); T(body,d,apex,0.008,dark);}
  if(P.m>50&&fus!=='tube'){const seat=V3(xc-0.25*u,bot(xc)+0.45*u,0), sh=V3(seat.x+0.08*u,yT+0.12*u,0);
   const tor=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.2,1,10),suit); tor.position.copy(seat.clone().lerp(sh,0.5)); tor.scale.y=sh.distanceTo(seat); body.add(tor);
   const hd=new THREE.Mesh(new THREE.SphereGeometry(0.13,14,10),helm); hd.position.copy(sh).add(V3(0.04,0.2,0)); body.add(hd); (k._pilot=k._pilot||[]).push(tor,hd); T(body,seat,V3(seat.x,bot(seat.x),0),0.02,dark);}}
 // ---- wing: spars with a carry-through box across the fuselage, ribs, ailerons on span-wise hinges ----
 // elliptical wing (Spitfire): chord = c0·√(1 − (z/semi-span)²) measured from the centreline, with a straight quarter-chord line
 // (the main spar), so the leading edge curves back gently and the trailing edge more; c0 = 4S/(πb) gives the wing area
 const zr=halfW(0)*0.98, c0=4*P.S/(Math.PI*P.b), xqc=0.25*P.c-0.5*c0;
 const chordAt=s=>P.sweep==='ellipse'?Math.max(0.09*c0,c0*Math.sqrt(Math.max(0,1-Math.pow((zr+s*(hb-zr))/hb,2)))):cr*(1-(1-tp)*s), leAt=s=>P.sweep==='ellipse'?xqc+0.25*chordAt(s):0.3*cr-s*hb*tsw;
 const y0=(P.wy!=null?P.wy:-0.45)*u, sOf=z=>Math.max(0,(Math.abs(z)-zr)/(hb-zr)), yW=s=>y0+s*(hb-zr)*Math.tan(P.dih||0), zOf=s=>zr+s*(hb-zr);
 const spF=s=>V3(leAt(s)-0.12*chordAt(s),yW(s),0), spR=s=>V3(leAt(s)-0.68*chordAt(s),yW(s),0);
 for(const sd of [-1,1]){let pr=null; for(let i=0;i<=10;i++){const s=i/10, ch=chordAt(s), z=sd*zOf(s), le=leAt(s), te=le-ch, yy=yW(s);
   const a=V3(le,yy,z), b=V3(te,yy,z), f=spF(s).setZ(z), r=spR(s).setZ(z); T(body,a,b,0.01); T(body,f,f.clone().add(V3(0,0.05*ch,0)),0.008); T(body,r,r.clone().add(V3(0,0.04*ch,0)),0.008);
   if(pr){T(body,pr[0],a,0.012); T(body,pr[2],f,0.024); T(body,pr[3],r,0.018); T(body,pr[1],b,0.01);} pr=[a,b,f,r];}
  const s0=0.55, s1=0.95, h0=V3(leAt(s0)-chordAt(s0)*0.72,yW(s0),sd*zOf(s0)), h1=V3(leAt(s1)-chordAt(s1)*0.72,yW(s1),sd*zOf(s1));
  const ai=new THREE.Group(); ai.position.copy(h0); const ax=h1.clone().sub(h0), axL=ax.length(); ax.normalize(); ai.userData.axis=ax;
  const box=new THREE.Mesh(new THREE.BoxGeometry(0.26*chordAt(0.75),0.02*u,axL),ctrl); const mid=new THREE.Group(); mid.rotation.y=Math.atan2(sd*ax.x,sd*ax.z); box.position.set(-0.13*chordAt(0.75),0,sd*axL/2); mid.add(box); ai.add(mid); body.add(ai); (k._ail=k._ail||[]).push([ai,sd]);
  if(P.m>30000){const fl=new THREE.Mesh(new THREE.BoxGeometry(0.22*chordAt(0.25),0.02*u,(s0-0.02)*(hb-zr)),ctrl); fl.position.set(leAt(0.27)-chordAt(0.27)*0.86,yW(0.27),sd*zOf(0.27)); fl.rotation.y=-sd*Math.atan(tsw)*0; body.add(fl); (k._flap=k._flap||[]).push(fl);}}
 T(body,spF(0).setZ(-zr),spF(0).setZ(zr),0.03); T(body,spR(0).setZ(-zr),spR(0).setZ(zr),0.022);    // carry-through
 for(const sd of [-1,1])for(const p of [spF(0).setZ(sd*zr),spR(0).setZ(sd*zr)]){const lo=lon(sd>0?2:3,p.x); T(body,p,lo,0.016);}   // wing roots bolted to the lower longerons
 // ---- tail: fin rooted on the top longerons, tailplane through the fuselage (or on the fin top) ----
 const fs=P.finS||1, ts=P.tailS||1, fc=1.0*u*fs, fh=1.35*u*fs, xf0=xT+0.25*u+fc, xf1=xT+0.15*u, yf0=top(xf0), yf1=top(xf1), ruds=[];
 const finAt=(z0,cant)=>{const yb=Math.max(yf0,yf1), F=(x,y)=>V3(x,y,z0+Math.sin(cant)*(y-yb)*Math.sign(z0||1)), Fy=(x,y)=>{const p=F(x,yb+(y-yb)*Math.cos(cant)); return p;};
  const LE=[V3(xf0,z0?yb:yf0,z0),Fy(xf1+fc*0.55,yb+fh)], TE=[V3(xf1,z0?yb:yf1,z0),Fy(xf1+0.05*u,yb+fh)];
  T(body,LE[0],LE[1],0.02); T(body,LE[1],TE[1],0.015); T(body,TE[0],TE[1],0.018); T(body,LE[0],TE[0],0.015); T(body,LE[0].clone().lerp(LE[1],0.5),TE[0].clone().lerp(TE[1],0.5),0.01);
  const rud=new THREE.Group(); rud.position.copy(TE[0]); rud.rotation.x=z0?Math.sign(z0)*cant:0; body.add(rud); const rh=TE[1].distanceTo(TE[0]), rb=new THREE.Mesh(new THREE.BoxGeometry(0.4*u*fs,rh*0.92,0.03*u),ctrl); rb.position.set(-0.2*u*fs,rh*0.5,0);
  const piv=new THREE.Group(); piv.add(rb); rud.add(piv); ruds.push(piv); (k._fins=k._fins||[]).push({LE:LE.map(v=>v.toArray()),TE:TE.map(v=>v.toArray()),z0,cant,rw:0.4*u*fs,piv:rud,pivRot:rud.rotation.x}); return {LE,TE};};
 let finTE, finLE;
 if(P.twin){for(const sd of [-1,1]){const z0=sd*Math.min(P.twin.z,halfW(xf0)*0.95); for(const x of [xf0,xf1])T(body,lon(sd>0?1:0,x),V3(x,Math.max(yf0,yf1),z0),0.014); const f=finAt(z0,P.twin.cant); finTE=f.TE; finLE=f.LE;}
  T(body,V3(xf0,Math.max(yf0,yf1),-Math.min(P.twin.z,halfW(xf0)*0.95)),V3(xf0,Math.max(yf0,yf1),Math.min(P.twin.z,halfW(xf0)*0.95)),0.014);}
 else {for(const x of [xf0,xf1])T(body,lon(0,x),lon(1,x),0.012); const f=finAt(0,0); finTE=f.TE; finLE=f.LE;}
 // leading-edge extensions (Hornet): strakes from the wing root forward along the fuselage
 if(P.lex)for(const sd of [-1,1]){const r0=V3(leAt(0),(P.wy||0)*u,sd*halfW(leAt(0))), r1=V3(xN-L*0.3,(P.wy||0)*u+0.1*u,sd*halfW(xN-L*0.3)*0.9), r2=V3(leAt(0)+0.5*(r1.x-leAt(0)),(P.wy||0)*u,sd*(halfW(leAt(0))+0.55*u));
  T(body,r0,r2,0.014); T(body,r2,r1,0.014); T(body,r0,r1,0.01); (k._lex=k._lex||[]).push([r0.toArray(),r2.toArray(),r1.toArray()]);}
 // horizontal tail: real planforms for the jets (TAILS); the F-104, F/A-18 and F-22 have all-moving stabilators, the others a fixed
 // tailplane with an elevator behind the hinge line
 const HT=TAILS[k.key]||null, tc=HT?HT.c:0.75*u*ts, span=HT?HT.s:1.6*u*ts, leF=HT?HT.le:0.45, tipF=HT?HT.tip:0.5, hinge=HT?HT.h:0.72, stab=!!(HT&&HT.stab);
 const tY=P.tTail?finTE[1].y-0.02*u:sec(fOf(xT+0.6*u)).yc+0.1*u, tx0=P.tTail?finLE[1].x-0.05*u:(HT&&HT.te!=null?xT+HT.te+tc:xT+0.95*u*ts+0.3*u), xh=tx0-tc*hinge;
 const tl=[V3(tx0,tY,0),V3(tx0-tc,tY,0)], el=new THREE.Group(); el.position.set(xh,tY,0); body.add(el);
 const G0=stab?el:body, Lc=v=>stab?v.clone().sub(el.position):v;
 for(const sd of [-1,1]){const tipLE=V3(tx0-tc*leF,tY+0.02*u,sd*span), tipTE=V3(tipLE.x-tc*tipF,tY+0.02*u,sd*span*0.98);
  T(G0,Lc(tl[0]),Lc(tipLE),0.02); T(G0,Lc(tipLE),Lc(tipTE),0.012); T(G0,Lc(tl[1]),Lc(tipTE),0.015);
  if(stab){T(el,V3(0,0,0),Lc(V3(tipLE.x-tc*tipF*hinge,tY+0.02*u,sd*span*0.95)),0.016);}   // the pivot spar
  else {const tipH=tipTE.x+(1-hinge)*tc*tipF; T(body,V3(xh,tY,0),V3(tipH,tY+0.02*u,sd*span*0.97),0.012);
   const eb=new THREE.Mesh(new THREE.BoxGeometry((1-hinge)*tc,0.025*u,span*0.92),ctrl); eb.position.set(-(1-hinge)*tc/2,0.01*u,sd*span*0.5); el.add(eb);}}
 T(G0,Lc(tl[0]),Lc(tl[1]),0.015); if(!P.tTail){for(const x of [tl[0].x,tl[1].x])for(const j of [2,3])T(body,V3(x,tY,0),lon(j,x).setY(tY),0.012);}
 const spinners=[], flames=[];
 if(P.jet){ // gas turbines: casing rings and stringers, spinning fan or compressor face, nozzle, afterburner flame
  const e=JETLAB.JETS[P.jet.engine], D=e.dFan?e.dFan*1.22:e.dia*1.05, Ln=e.len;
  const pos=P.jet.pos||(P.jet.zs||[0]).map(zz=>[xT+Ln/2+0.15*u,sec(fOf(xT+Ln/2)).yc,zz]); k._nozzles=[];
  for(const ps of pos){const g=new THREE.Group(); g.position.set(ps[0],ps[1],ps[2]); body.add(g); (k._jetG=k._jetG||[]).push(g); const R=D/2, x0=Ln/2, x1=-Ln/2; (k._jets=k._jets||[]).push({pos:ps.slice(),D,Ln,inside:!!P.jet.inside});
   const ring=(x,r)=>{const o=new THREE.Mesh(new THREE.TorusGeometry(r,0.02*D,6,28),dark); o.rotation.y=Math.PI/2; o.position.x=x; g.add(o);};
   ring(x0,R); ring(0,R*0.95); ring(x1,R*0.75);
   for(let i=0;i<8;i++){const a=i/8*Math.PI*2, c0=Math.cos(a), s0=Math.sin(a); const tb=(p0,p1)=>{const d=p1.clone().sub(p0), l=d.length(), o=new THREE.Mesh(new THREE.CylinderGeometry(0.012*D,0.012*D,l,5),dark); o.position.copy(p0).addScaledVector(d,0.5); o.quaternion.setFromUnitVectors(Y0,d.normalize()); g.add(o);};
    tb(V3(x0,R*c0,R*s0),V3(0,R*0.95*c0,R*0.95*s0)); tb(V3(0,R*0.95*c0,R*0.95*s0),V3(x1,R*0.75*c0,R*0.75*s0));}
   const fan=new THREE.Group(); fan.position.x=x0-0.05*D; g.add(fan); const nb=e.bl&&e.bl.fan?e.bl.fan:Math.min(16,e.bl.comp);
   for(let i=0;i<nb;i++){const bl=new THREE.Mesh(new THREE.BoxGeometry(0.01*D,R*0.8,0.09*D),alu); bl.position.y=R*0.5; const h=new THREE.Group(); h.rotation.x=i/nb*Math.PI*2; bl.rotation.y=0.5; h.add(bl); fan.add(h);}
   const cone=new THREE.Mesh(new THREE.ConeGeometry(R*0.3,R*0.6,16),dark); cone.rotation.z=-Math.PI/2; cone.position.x=0.25*D; fan.add(cone); spinners.push(fan);
   const nzG=new THREE.Group(); nzG.position.x=x1; g.add(nzG); const nz=new THREE.Mesh(new THREE.CylinderGeometry(R*0.72,R*0.62,0.2*Ln,20,1,true),hot); nz.rotation.z=Math.PI/2; nz.position.x=-0.1*Ln; nzG.add(nz); k._nozzles.push([nzG,ps[2]]);
   const fl=new THREE.Mesh(new THREE.ConeGeometry(R*0.6,Ln*1.1,16,1,true),new THREE.MeshBasicMaterial({color:0xff8a3a,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
   fl.rotation.z=Math.PI/2; fl.position.x=-0.2*Ln-Ln*0.55; nzG.add(fl); flames.push(fl);
   if(P.jet.inside){for(const sd of [-1,1])for(const x of [x0*0.6,x1*0.6]){const a=V3(ps[0]+x,ps[1],sd*R*0.95), b=lon(sd>0?1:0,ps[0]+x); T(body,a,b,0.012,dark);}}   // engine mounts to the fuselage
   else{const s=sOf(ps[2]), le=V3(leAt(s),yW(s),ps[2]), le2=V3(leAt(s)-0.45*chordAt(s),yW(s),ps[2]);     // pylon: nacelle top to the wing front spar and leading edge
    T(body,V3(ps[0]+0.25*Ln,ps[1]+R,ps[2]),le,0.05,dark); T(body,V3(ps[0]-0.35*Ln,ps[1]+R*0.9,ps[2]),le2,0.05,dark); T(body,V3(ps[0]+0.25*Ln,ps[1]+R,ps[2]),V3(ps[0]-0.35*Ln,ps[1]+R*0.9,ps[2]),0.04,dark);}}}
 else { // piston engine on its bearers, crank along the fuselage, and the propeller
  const EM=makeEngine3D(k.E.key,{closed:true}), xe=xN-(EM?EM.len/2:0.8)-0.3; if(EM){EM.group.rotation.y=Math.PI/2; EM.group.position.set(xe,0.05,0); body.add(EM.group); k.EM=EM;}
  const xfw=xN-L*0.2; for(const sd of [-1,1]){T(body,V3(xN-0.15,-0.22,sd*0.3),lon(sd>0?2:3,xfw),0.02,dark); T(body,V3(xN-0.15,0.25,sd*0.3),lon(sd>0?1:0,xfw),0.02,dark); T(body,V3(xN-0.15,-0.22,sd*0.3),V3(xN-0.15,0.25,sd*0.3),0.02,dark);}
  T(body,V3(xN-0.15,0.25,-0.3),V3(xN-0.15,0.25,0.3),0.02,dark); T(body,V3(xN-0.15,-0.22,-0.3),V3(xN-0.15,-0.22,0.3),0.02,dark);
  const prop=new THREE.Group(); prop.position.set(xN+0.15,0.05,0); body.add(prop); T(body,V3(xN-0.15,0.05,0),V3(xN+0.15,0.05,0),0.06,dark);   // prop shaft from the reduction gear
  for(let i=0;i<3;i++){const bl=new THREE.Mesh(new THREE.BoxGeometry(0.06,P.prop/2,0.2),dark); bl.position.y=P.prop/4+0.1; const g=new THREE.Group(); g.rotation.x=i/3*Math.PI*2; bl.rotation.y=0.35; g.add(bl); prop.add(g);
   const tip=new THREE.Mesh(new THREE.BoxGeometry(0.061,0.12,0.2),ctrl); tip.position.y=P.prop/2+0.04; tip.rotation.y=0.35; g.add(tip);}
  const spin=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.5,16),M(0xe8251a)); spin.rotation.z=-Math.PI/2; spin.position.x=0.22; prop.add(spin);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(P.prop/2,48),new THREE.MeshBasicMaterial({color:0x222222,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false})); disc.rotation.y=Math.PI/2; prop.add(disc);
  k._prop=prop; k._disc=disc;}
 // ---- landing gear: legs from the wing front spar (outboard) or the fuselage keel (inboard), axle, wheels, torque link ----
 const gearG=[];
 P.gear.forEach((gp,i)=>{const small=P.tail&&i===2, rc=P.m<50, wr=rc?(i===0?0.032:0.038):(small?0.15:0.32)*u*(P.m>30000?0.6:1),   // model jet: 64 mm nose and 76 mm main wheels
   w=V3(gp[0],gp[1]+wr,gp[2]); let topP;
  // Spitfire-style: the leg pivots on the wing root right beside the fuselage and splays outward to the wheel (it retracts outward into the wing)
  if(P.gearTop&&Math.abs(gp[2])>0.05){const zt=Math.max(P.gearTop,halfW(gp[0])*0.98); topP=V3(spF(0).x,yW(0),Math.sign(gp[2])*zt);}
  else if(Math.abs(gp[2])>halfW(gp[0])*1.05&&Math.abs(gp[2])<hb){const s=sOf(gp[2]); topP=V3(spF(s).x,yW(s),gp[2]*0.92);} else topP=V3(gp[0],bot(gp[0])+0.02*u,Math.sign(gp[2])*Math.min(Math.abs(gp[2])*0.7,halfW(gp[0])*0.7));
  // the leg folds about its top: main legs inward (Spitfire outward) into the wing or the fuselage, the nose leg forward, a tail wheel backward
  const G=new THREE.Group(); G.position.copy(topP); body.add(G); const r=v=>v.clone().sub(topP), wl=r(w);
  const side=Math.abs(gp[2])>0.05, sgn=Math.sign(gp[2])||1; G.userData={axis:side?new THREE.Vector3(1,0,0):new THREE.Vector3(0,0,1),ang:side?(k.key==='spitfire'?-sgn:sgn)*1.55:(gp[0]>0?1.55:-1.55)};
  const lr=rc?0.008:small?0.03:0.045; T(G,V3(0,0,0),wl,lr,rc?alu:dark); T(G,wl.clone().multiplyScalar(0.3),V3((i===0&&!P.tail?-0.3:0.3)*u,0,-topP.z*0.2),rc?0.003:0.02,dark);   // leg and drag brace
  const tw=rc?0.016:(small?0.06:0.12)*u*(P.m>30000?0.5:1); T(G,wl.clone().add(V3(0,0,-tw)),wl.clone().add(V3(0,0,tw)),rc?0.003:0.02,dark);
  const pairs=P.m>30000?[-1,1]:[0]; for(const sz of pairs){const wh=new THREE.Mesh(new THREE.TorusGeometry(wr*(rc?0.66:0.72),wr*(rc?0.34:0.28),10,24),rubber); wh.position.copy(wl).add(V3(0,0,sz*tw)); G.add(wh); const hub=new THREE.Mesh(new THREE.CylinderGeometry(wr*0.45,wr*0.45,wr*0.4,14),alu); hub.rotation.x=Math.PI/2; hub.position.copy(wh.position); G.add(hub);}
  gearG.push(G);});
 // the airframe's shape, for building its skin (tools/blender_aircraft.py reads this through the export below)
 k._geo={key:k.key,u,L,xN,xT,hb,zr,y0,dih:P.dih||0,sweep:P.sweep||'taper',fus,tTail:!!P.tTail,twin:!!P.twin,m:P.m,cock:P.cock,cockY:P.cockY||null,prop:P.prop||0,
  sections:Array.from({length:65},(_,i)=>{const q=sec(i/64); return [q.x,q.w,q.hh,q.yc];}),
  wing:Array.from({length:33},(_,i)=>{const s=i/32; return [s,zOf(s),leAt(s),chordAt(s),yW(s)];}),
  ail:[0.55,0.95,0.72], flap:P.m>30000?[0.0,0.53,0.75]:null,
  fins:(k._fins||[]).map(f=>({LE:f.LE,TE:f.TE,z0:f.z0,cant:f.cant,rw:f.rw})), tail:{tx0,tc,span,tY,hinge,le:leF,tip:tipF,stab},
  lex:k._lex||[], jets:(k._jets||[]).map(j=>({pos:j.pos,D:j.D,Ln:j.Ln,inside:j.inside})), cockpit:{xc,top:top(xc),hw:halfW(xc),bot:bot(xc)},
  gear:P.gear, tail_wheel:!!P.tail};
 k._parts={body,ail:k._ail,el,ruds,flaps:k._flap||[],gearG};
 // ---- skin: modelled in Blender over this shape (tools/blender_aircraft.py). Once it loads it covers the frame, its control
 //      surfaces hang on this model's hinges, and "see-through" shows the structure inside again ----
 const skinState={on:false,see:false,root:null,mats:[]};
 const frameParts=[]; body.traverse(o=>{if(o.isMesh&&o!==body)frameParts.push(o);});
 const applySee=()=>{const on=skinState.on, see=skinState.see; for(const o of frameParts)o.visible=!!(!on||see||o.userData.keep); if(k.EM&&k.EM.group&&k.key!=='trojan')k.EM.group.visible=!on||see;   // the closed engine model arrives later, so the whole group is switched
  for(const m of skinState.mats){m.transparent=see||m.userData.glass; m.opacity=see?0.2:(m.userData.glass?m.userData.op:1); m.depthWrite=!see&&!m.userData.glass; m.needsUpdate=true;}};
 k._skinReady=(typeof fetch!=='undefined'&&THREE.GLTFLoader)?Promise.resolve().then(()=>new THREE.GLTFLoader().loadAsync('/models/aircraft/'+k.key+'.glb')).then(g=>{
  if(!g||!g.scene||!g.scene.isObject3D)return false; const sk=g.scene; sk.name='skin';
  // kept outside the skin: gear, propeller, pilot, airliner engines in their nacelles, fighter nozzles; the Trojan's radial shows in its open cowl
  const jetKeep=(k._jetG||[]).map((g,i)=>(k._jets[i]&&!k._jets[i].inside)?g:null).concat((k._nozzles||[]).map(n=>n[0]));
  const keepRoots=new Set([...gearG,k._prop,k.key==='trojan'&&k.EM&&k.EM.group,...jetKeep,...(k._pilot||[])].filter(Boolean));
  for(const o of frameParts){let p=o; while(p&&p!==body){if(keepRoots.has(p)){o.userData.keep=true;break;} p=p.parent;}}
  body.add(sk); 
  const seen=new Set(); sk.traverse(o=>{if(o.isMesh){o.castShadow=true; o.receiveShadow=true; for(const m of [].concat(o.material)){if(seen.has(m))continue; seen.add(m); m.side=THREE.DoubleSide; m.userData.glass=m.transparent||m.opacity<1; m.userData.op=m.opacity; skinState.mats.push(m);}}});
  // control surfaces onto the hinges, set to neutral first so they keep their place
  for(const [ai] of k._ail)ai.quaternion.identity(); el.rotation.z=0; for(const r of ruds)r.rotation.y=0; for(const f of (k._flap||[]))f.rotation.z=0; root.updateMatrixWorld(true);
  const base=n=>n.replace(/[._]?\d{3}$/,''); sk.traverse(o=>{o.name=base(o.name);});   // Blender may add .001 style suffixes
  const hang=(name,piv)=>{const o=sk.getObjectByName(name); if(o&&piv)piv.attach(o);};
  for(const [ai,sd] of k._ail)hang((sd!=null?sd:ai.position.z)<0?'ctl_ail_L':'ctl_ail_R',ai); hang('ctl_elev',el); ruds.forEach((r,i)=>hang('ctl_rud_'+i,r));
  k._flapPiv=(k._flap||[]).map(f=>{const g=new THREE.Group(); g.position.copy(f.position); body.add(g); hang(f.position.z<0?'ctl_flap_L':'ctl_flap_R',g); return [g,f];});
  skinState.on=true; skinState.root=sk; k._skin=sk; applySee(); return true;}).catch(e=>{console.warn('skin',e);return false;}):Promise.resolve(false);
 k._setSee=on=>{skinState.see=!!on; applySee();};
 k._cockpit=makeCockpit(k,body);
 const q=new THREE.Quaternion();
 function update(kk,dt){root.position.set(kk.p[0],kk.p[1],kk.p[2]); root.quaternion.set(kk.q[1],kk.q[2],kk.q[3],kk.q[0]);
  const gp=kk.gearPos==null?1:kk.gearPos; for(const G of gearG){G.quaternion.setFromAxisAngle(G.userData.axis,(1-gp)*G.userData.ang); G.visible=gp>0.04; const sc=gp>0.3?1:0.4+2*gp; G.scale.setScalar(sc);}
  if(k._prop){k._prop.rotation.x=-kk.propA; k._disc.material.opacity=kk.rpm>1200?0.1:0;}
  for(const s of spinners)s.rotation.x=-kk.propA;
  const ab=kk.jet?kk.jet.S.ab||0:0; for(const f of flames){f.material.opacity=ab*0.75; f.scale.set(1,0.4+0.6*ab,1);}
  // ailerons on their span-wise hinges: the right one goes up for a roll to the right
  for(const [ai] of k._ail){q.setFromAxisAngle(ai.userData.axis,-kk.da); ai.quaternion.copy(q);}
  // elevator: positive de = trailing edge down. Pulling back gives negative de, so the trailing edge goes up.
  el.rotation.z=kk.de; for(const r of ruds)r.rotation.y=kk.dr;
  if(k._nozzles)for(const [g,zz] of k._nozzles){g.rotation.z=-(kk.tvP||0)-(kk.tvR||0)*Math.sign(zz||0); g.rotation.y=-(kk.tvY||0);}
  if(k._flap)for(const f of k._flap)f.rotation.z=kk.ctl.flaps?-0.35:0;
  if(k._flapPiv)for(const [g,f] of k._flapPiv)g.rotation.z=f.rotation.z;
  if(k.EM)k.EM.step(kk.E.w*dt);}
 return {root,update,setSee:on=>k._setSee&&k._setSee(on),skinReady:k._skinReady,cockpit:k._cockpit};}
