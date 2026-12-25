// ===== Free-driving vehicle: rigid body in 3D, suspension corners, Magic Formula tyres on terrain, drivetrain =====
// Frames: world x east, y up, z south. Body frame x forward, y up, z right (three.js-compatible).
// Reuses from the suspension lab (model.js): CARS, buildGeo/geoAt (linkages), buildShock/shockStep (hydraulics, bypass valves), gasP.
// Reuses from the engine lab (enginecore.js + engmaps.js): ENGINES, createEngine, engineTorque.
const V3_=(x,y,z)=>[x,y,z], vadd=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], vmul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], vcross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], vlen=a=>Math.hypot(a[0],a[1],a[2]), vnorm=a=>{const l=vlen(a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
function qrot(q,v){const [w,x,y,z]=q, ix=w*v[0]+y*v[2]-z*v[1], iy=w*v[1]+z*v[0]-x*v[2], iz=w*v[2]+x*v[1]-y*v[0], iw=-x*v[0]-y*v[1]-z*v[2];
 return [ix*w+iw*-x+iy*-z-iz*-y, iy*w+iw*-y+iz*-x-ix*-z, iz*w+iw*-z+ix*-y-iy*-x];}
const qconj=q=>[q[0],-q[1],-q[2],-q[3]], qmul=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
const qyaw=t=>[Math.cos(t/2),0,Math.sin(t/2),0];
// drivetrains of the three world vehicles
const DRIVE={gt3:{gears:[3.75,2.38,1.72,1.34,1.11,0.96,0.84],rev:3.4,final:4.5,diff:'lsd',drive:'RWD',shift:0.06,engine:'gt3',brake:2600},
 vy:{gears:[3.06,1.63,1.00,0.70],rev:2.3,final:3.08,diff:'open',drive:'RWD',shift:0.25,engine:'vy',brake:2200,auto:true},
 tt:{gears:[2.48,1.48,1.00],rev:2.1,final:4.56,diff:'locked',drive:'RWD',shift:0.18,engine:'tt',brake:4200,auto:true}};
function createVehicle(key,terrain,pos,yaw,opts){
 opts=opts||{}; const car=CARS[key], dt0=DRIVE[key], G=9.81;
 const geo=[0,1].map(a=>buildGeo(car,a,{}));
 const shocks=[0,1,2,3].map(i=>buildShock(car,i>>1,{S:geo[i>>1].S,MR:geo[i>>1].MR0}));
 if(car._clicks)shocks.forEach((sh,i)=>tune(sh,{comp:car._clicks.comp[i>>1],reb:car._clicks.reb[i>>1]}));   // damper clickers from a custom build
 const Wf=car.m*car.wf*G, Wr=car.m*(1-car.wf)*G, Wsf=Wf-2*car.mu[0]*G, Wsr=Wr-2*car.mu[1]*G, ms=car.m-2*car.mu[0]-2*car.mu[1], df=car.wb*Wsr/(Wsf+Wsr);
 const xs=[df,df,-(car.wb-df),-(car.wb-df)], zs=[-car.tf/2,car.tf/2,-car.tr/2,car.tr/2];
 const C=[0,1,2,3].map(i=>{const a=i>>1, sh=shocks[i], g=geo[a], W=(a?Wsr:Wsf)/2, coil=!g.solid; let u0=g.u0, q=geoAt(g,u0);
  const Fg=(gasP(sh,q.s)-1.013e5)*sh.Arod, ks=sh.kw/(g.MR0*g.MR0); sh.ks=ks; let Fpre=coil?(W/q.mr-Fg)-ks*q.s:W-sh.kw*u0-Fg*g.MR0; if(Fpre<0)Fpre=0;
  return {i,a,sh,g,coil,x:xs[i],y:zs[i],sg:zs[i]>0?1:-1,u0,u:u0,ud:0,s:0,Vw:0,Fpre,mu:car.mu[a],kt:car.kt,kt0:car.kt,ct:0.12*Math.sqrt(car.kt*car.mu[a]),Fz0:(a?Wr:Wf)/2,
   arb:car.arb[a]*sh.kw,leaf:(car.leaf||[0,0])[a],q,Fs:0,Ft:0,d:0,dPrev:0,air:true,airT:0,w:0,kd:0,ad:0,Fl:0,Fyt:0,grip:0,D:1,Td:0,Tb:0,abs:1,lean:0,J:0,
   Iw:0.55*0.6*car.mu[a]*car.rt*car.rt+0.3,flat:false,dmg:0,dRim:(car.sw||0.1)*0.85,rimHit:false,surf:0,mz:0,vslip:0,W:[0,0,0],n:[0,1,0]};});
 const axles=[0,1].map(a=>({solid:geo[a].solid,m:2*car.mu[a],I:2*car.mu[a]*Math.pow((a?car.tr:car.tf)/2,2)*0.75,z:0,Vz:0,p:0,wp:0}));
 const E=createEngine(dt0.engine);
 const veh={key,car,dt0,geo,shocks,C,axles,E,terrain,ms,M:car.m-0.5*(2*car.mu[0]+2*car.mu[1]),
  I:[0.14*ms*Math.pow((car.tf+car.tr)/2,2), 0.25*car.m*car.wb*car.wb, 0.2*car.m*car.wb*car.wb],
  p:[pos[0],0,pos[2]], v:[0,0,0], q:qyaw(yaw||0), w:[0,0,0], t:0, gear:1, shiftT:0, clutch:1, ctl:{thr:0,brk:0,steer:0,hand:0,clutch:0,up:0,dn:0},
  delta:0, abs:opts.abs!==false, tc:opts.tc!==false, tcF:1, lastUp:-9, auto:dt0.auto!==false||opts.auto, events:[], crash:null, rims:0, ax:0, ay:0, speed:0, slip:0, rolled:0, steerWeight:1, revT:0};
 veh.sys=typeof createSystems==='function'&&!opts.nosys?createSystems(veh):null;   // engine bay parts (cars that have them)
 veh.hull=hullPoints(car,xs); veh.hull0=veh.hull.map(b=>b.slice()); veh.impacts=[];
 // set on the ground at static ride height
 const h=terrain.height(pos[0],pos[2]); veh.p[1]=h+car.h+0.02;
 return veh;
}
// body collision points (body frame, from the vehicle's real length, height, ground clearance and width)
function hullPoints(car,xs){const wb=xs[0]-xs[2], L=car.len||wb+1.5, ohf=(L-wb)*({sedan:0.55,wagon:0.5,coupe:0.52,'911':0.4,tt:0.43,ute:0.42}[car.style]||0.5);
 const xF=xs[0]+ohf, xR=xF-L, w=(Math.max(car.tf,car.tr)+0.2)/2, sill=(car.gc||0.14)-car.h, belt=sill+0.55*((car.ht||1.4)-(car.gc||0.14)), roof=(car.ht||1.4)-car.h, rf=xF-0.42*L, rr=xF-0.66*L, P=[];
 for(const z of [-w,w]){P.push([xF,sill+0.12,z*0.8],[xF-0.05,belt,z*0.9],[xR,sill+0.15,z*0.85],[xR+0.05,belt,z*0.9],[rf,roof,z*0.75],[rr,roof,z*0.75],[(xF+xR)/2,sill,z],[(xF+xR)/2,belt,z]);}
 P.push([xs[0],sill,0],[(xs[0]+xs[2])/2,sill,0],[xs[2],sill,0],[xF,sill+0.12,0],[xR,sill+0.15,0]); return P;}
const bodyPt=(veh,b)=>vadd(veh.p,qrot(veh.q,b));
const ptVel=(veh,b)=>vadd(veh.v,qrot(veh.q,vcross(veh.w,b)));
function vehicleStep(veh,dt){
 const car=veh.car, C=veh.C, T=veh.terrain, G=9.81, k=veh.ctl, Re=car.rt*0.97, dt0=veh.dt0;
 veh.t+=dt;
 const ex=qrot(veh.q,[1,0,0]), ey=qrot(veh.q,[0,1,0]), ez=qrot(veh.q,[0,0,1]);
 // ---- driver inputs: steering (speed-sensitive lock, rate-limited), gears ----
 const sp=vdot(veh.v,ex); veh.speed=sp;
 const lock=Math.min(0.6,Math.max(0.07,0.6/(1+sp*sp/350)));
 const SY=veh.sys, sR=2.2*(SY?(0.3+0.7*SY.ps+0.35*(1-SY.ps)*Math.min(1,Math.abs(sp)/14))*SY.rackK:1);   // no steering assist: slow and heavy, worst when parking
 veh.delta+=Math.max(-sR*dt,Math.min(sR*dt,k.steer*lock-veh.delta));
 // ---- solid axles and independent corners: wheel travel along the body's up axis ----
 for(let a=0;a<2;a++){const A=veh.axles[a]; if(A.solid)for(const c of [C[2*a],C[2*a+1]]){c.s=A.z-c.y*A.p;}}
 for(const c of C){c.u=c.u0+c.s;}
 // ---- drivetrain: engine through the clutch, gearbox and differential to the driven wheels ----
 const E=veh.E, e=E.e, rpm=E.w*30/Math.PI;
 const ratio=veh.gear===-1?-dt0.rev*dt0.final:veh.gear===0?0:dt0.gears[veh.gear-1]*dt0.final;
 // driven axles: rear, front, or both through a centre coupling (fs = front share of drive torque)
 const fs=dt0.drive==='FWD'?1:dt0.drive==='AWD'?(dt0.split!=null?dt0.split:0.4):0, wF=(C[0].w+C[1].w)/2, wR=(C[2].w+C[3].w)/2;
 const wIn=(fs*wF+(1-fs)*wR)*ratio, dA=fs===1?[0,1]:[2,3];
 let thr=k.thr; if(veh.shiftT>0){veh.shiftT-=dt;thr=0;}
 // traction control: trims the throttle as the driven wheels start to spin
 if(veh.tc){const kx=Math.max(fs<1?Math.max(C[2].kd,C[3].kd):-1,fs>0?Math.max(C[0].kd,C[1].kd):-1); veh.tcF+=((kx>0.1?Math.max(0.05,1-(kx-0.1)*5):1)-veh.tcF)*Math.min(1,dt*(kx>0.1?40:6)); thr*=veh.tcF;}
 // automatic clutch: slips to launch, locks once the speeds match, opens below stall and during shifts
 const slipAllowed=Math.abs(wIn)<E.w*0.98||rpm<e.idle*1.4;
 let engage=veh.gear===0||veh.shiftT>0?0:Math.min(1,Math.max(0,(rpm-e.idle*1.02)/(e.idle*0.9)));
 if(!slipAllowed&&(!SY||SY.on))engage=1; if(SY&&!SY.on)engage=0; if(k.clutch)engage=0; veh.clutch=engage;
 if(!veh.TcMax)veh.TcMax=Math.max(250,1.6*ENG_MAPS[E.key].tq.reduce((m,x)=>Math.max(m,x),0));
 const Teng=SY?sysEngine(SY,E,thr,dt):engineTorque(E,thr,dt), Tcmax=veh.TcMax*engage*(SY?SY.grip:1);
 let Tc=ratio!==0?Math.max(-Tcmax,Math.min(Tcmax,150*(E.w-wIn))):0;
 E.w+=(Teng-Tc)/e.inertia*dt; if(SY){if(E.w<0)E.w=0; veh.TcNow=Tc; veh.wIn=wIn;} else if(E.w<e.idle*0.4*Math.PI/30)E.w=e.idle*0.4*Math.PI/30;
 const Tdiff=Tc*ratio*0.92;
 for(const c of C){c.Td=0;c.Tb=0;}
 if(fs<1){C[2].Td=Tdiff*(1-fs)/2; C[3].Td=Tdiff*(1-fs)/2;} if(fs>0){C[0].Td+=Tdiff*fs/2; C[1].Td+=Tdiff*fs/2;}
 // all-wheel drive: a viscous centre coupling resists front/rear speed difference
 if(fs>0&&fs<1){const tq=Math.max(-600,Math.min(600,400*(wF-wR)));C[0].Td-=tq/2;C[1].Td-=tq/2;C[2].Td+=tq/2;C[3].Td+=tq/2;}
 // locked or limited-slip differential on the main driven axle: a coupling torque resists the speed difference
 if(dt0.diff!=='open'){const [i0,i1]=dA, lim=dt0.diff==='locked'?1e5:120+0.5*Math.abs(Tdiff), tq=Math.max(-lim,Math.min(lim,2500*(C[i0].w-C[i1].w)));C[i0].Td-=tq;C[i1].Td+=tq;}
 // brakes with ABS; handbrake locks the rears
 const B=k.brk*1.25*car.m*G*Re;
 C.forEach((c,i)=>{const bf=dt0.bias||0.64, share=(i<2?bf:1-bf)/2; if(veh.abs&&(!SY||SY.absOK)&&c.kd<-0.14&&Math.abs(sp)>2)c.abs=Math.max(0.2,c.abs-dt*8); else c.abs=Math.min(1,c.abs+dt*10); c.Tb=B*share*(veh.abs?c.abs:1); if(SY)c.Tb*=SY.bf[i<2?0:1]*(0.38+0.62*SY.vac);
  if(i>=2&&k.hand)c.Tb+=car.m*G*0.8*Re;});
 // gears: automatic or manual; brake held at a standstill selects reverse
 if(SY&&SY.limp&&veh.gear>0&&veh.gear!==3&&veh.shiftT<=0){veh.gear=3; veh.shiftT=dt0.shift;}   // gearbox wiring lost: hydraulics hold third
 if(veh.shiftT<=0&&!(SY&&SY.limp&&veh.gear===3&&!(Math.abs(sp)<0.4&&k.brk>0.5))){const red=e.redline;
  if(veh.auto&&veh.gear>0){if(rpm>red*0.94&&veh.gear<dt0.gears.length&&k.thr>0.2){shift(veh,1);veh.lastUp=veh.t;} else if(veh.gear>1&&veh.t-veh.lastUp>1.5&&rpm<(k.thr>0.6?red*0.42:red*0.3))shift(veh,-1);}
  if(k.up){k.up=0;shift(veh,1);} if(k.dn){k.dn=0;shift(veh,-1);}
  if(veh.gear>=1&&Math.abs(sp)<0.4&&k.brk>0.5&&k.thr<0.05){veh.revT+=dt; if(veh.revT>0.6){veh.gear=-1;veh.revT=0;}}
  else if(veh.gear===-1&&Math.abs(sp)<0.4&&k.thr>0.2&&!k.rev){veh.gear=1;} else veh.revT=0;}
 // ---- each corner: geometry, suspension forces, terrain contact, tyre forces ----
 let F=[0,-veh.ms*G,0], Tq=[0,0,0];
 const addF=(f,at)=>{F=vadd(F,f); const r=vsub(at,veh.p); Tq=vadd(Tq,vcross(r,f));};
 for(let i=0;i<4;i++){const c=C[i], sh=c.sh, g=c.g, q=geoAt(g,c.u); c.q=q; const mr=q.mr;
  const bA=[c.x,car.rt-car.h,c.y], A=bodyPt(veh,bA), vA=ptVel(veh,bA);
  // wheel centre and its velocity
  const W=vadd(A,vmul(ey,c.s)), vW=vadd(vA,vmul(ey,c.ud)); c.W=W;
  // terrain: rigid tyre arc riding over the ground ahead and behind (envelope), contact normal
  const steer=(c.a===0?veh.delta:0)+(c.toe||0), hd=vnorm(vadd(vmul(ex,Math.cos(steer)),vmul(ez,Math.sin(steer)))), hx=[hd[0],0,hd[2]], hl=vlen(hx)||1;
  let gm=-1e9; for(const f of [-0.45,-0.25,-0.1,0,0.1,0.25,0.45]){const xi=f*car.rt, gx=W[0]+hx[0]/hl*xi, gz=W[2]+hx[2]/hl*xi, gy=T.height(gx,gz)-(car.rt-Math.sqrt(car.rt*car.rt-xi*xi)); if(gy>gm)gm=gy;}
  const n=T.normal(W[0],W[2]); c.n=n; c.surf=T.surface(W[0],W[2]);
  const d=(gm+car.rt-W[1])*n[1]; const dd=(d-c.dPrev)/dt; c.dPrev=d; c.d=d;
  let Fn=0; if(d>0)Fn=Math.max(0,c.kt*d+c.ct*dd);
  const xr=d-c.dRim; if(xr>0){Fn+=c.kt0*12*xr; if(!c.rimHit&&dd>0.4){veh.events.push({t:veh.t,k:'rim',c:i,a:Math.min(2,dd/2)});veh.rims++;} c.rimHit=true; if(xr>(car.trav[0]>0.2?0.045:0.018)&&!c.flat){c.flat=true;c.kt=c.kt0*0.3;c.dRim=0.03;veh.events.push({t:veh.t,k:'flat',c:i,a:1});}} else if(xr<-0.004)c.rimHit=false;
  if(Fn<=0&&!c.air){c.air=true;c.airT=0;} else if(Fn>0&&c.air){if(c.airT>0.06)veh.events.push({t:veh.t,k:'land',c:i,a:Math.min(2,dd/2)});c.air=false;} if(c.air)c.airT+=dt;
  c.Ft=Fn;
  // tyre frame on the ground plane
  const hp=vnorm(vsub(hd,vmul(n,vdot(hd,n)))), lp=vnorm(vcross(hp,n));
  const vl=vdot(vW,hp), vt=vdot(vW,lp), Vr=Math.max(1.5,Math.abs(vl));
  const kap=(c.w*Re-vl)/Vr, alp=Math.atan2(vt,Vr), big=car.trav[0]>0.2;
  c.kd+=(kap-c.kd)*Math.min(0.5,Vr*dt/(big?0.45:0.3)); c.ad+=(alp-c.ad)*Math.min(0.5,Vr*dt/(big?0.9:0.55));
  const S_=T.SURF[c.surf], mu0=(car.tmu||1)*(big?S_.muO:S_.muR)*(c.flat?0.45:1);
  let Fl=0,Fy=0,grip=0,mz=0;
  // lean of the tyre (top toward the right is +): body roll plus linkage camber, or the solid axle's tilt
  const roll=Math.asin(Math.max(-1,Math.min(1,vdot(ey,lp))));
  c.lean=roll+(g.solid?veh.axles[c.a].p:c.sg*q.cam);
  if(Fn>0){const mu=mu0*Math.max(0.6,Math.min(1.25,1-0.1*(Fn/c.Fz0-1))), D=mu*Fn, Ca=(car.tka||17)*c.Fz0*Math.sin(2*Math.atan(Fn/(1.6*c.Fz0)))*(S_.muR<0.9?0.7:1), Ck=20*Fn, By=Ca/(1.3*D), Bx=Ck/(1.6*D);
   const nx=Bx*c.kd, ny=By*Math.tan(c.ad), nn=Math.hypot(nx,ny);
   if(nn>1e-6){const Fm=D*Math.sin(1.4*Math.atan(nn-0.4*(nn-Math.atan(nn)))); Fl=Fm*nx/nn; Fy=-Fm*ny/nn;}
   Fy+=0.7*Fn*Math.max(-0.12,Math.min(0.12,c.lean))*(S_.muR<0.9?0.5:1);
   const Fm2=Math.hypot(Fl,Fy); if(Fm2>D*1.05){Fl*=D*1.05/Fm2;Fy*=D*1.05/Fm2;} grip=Math.hypot(Fl,Fy)/D; c.D=D;
   Fl-=(c.flat?0.08:S_.rr)*Fn*Math.tanh(vl/0.5);
   // aligning moment (pneumatic trail falls as the tyre nears the limit): this is what makes the steering go light
   const trail=0.035*car.rt/0.33*Math.max(0,1-Math.pow(Math.min(1,Math.abs(Math.tan(c.ad))*By/1.6),1.2)); mz=-Fy*trail;}
  else c.D=1;
  c.mz=mz; c.grip=grip; c.vslip=Math.hypot(c.kd*Vr,Math.tan(c.ad)*Vr);
  // wheel spin
  let wv=c.w+(c.Td-Fl*Re)/c.Iw*dt; const db=c.Tb/c.Iw*dt; wv=Math.abs(wv)<=db?0:wv-Math.sign(wv)*db; c.w=Math.max(-30,Math.min(wv,(Math.abs(sp)+10)*1.5/Re));
  c.Fl=Fl; c.Fyt=Fy;
  const Ftw=vadd(vadd(vmul(n,Fn),vmul(hp,Fl)),vmul(lp,Fy));      // tyre force on the wheel, world
  // the wheel slides only along the body's up axis; the rest goes into the body at the contact patch
  const Fu=vdot(Ftw,ey), Fperp=vsub(Ftw,vmul(ey,Fu)), Cp=vsub(W,vmul(n,car.rt-Math.max(0,d)));
  addF(Fperp,Cp);
  // suspension along the body's up axis
  const o=C[i^1], Farb=c.arb*(c.u-o.u), Flf=c.leaf?c.leaf*Math.tanh(c.ud/0.004):0;
  sh.wind=Math.abs(sp); const ne=sh.ev.length; const Fsh=shockStep(sh,q.s,mr*c.ud,dt,veh.t); c.Fsh=Fsh;
  for(let e2=ne;e2<sh.ev.length;e2++){const Ev=sh.ev[e2]; if(Ev.k==='bottom'){const vf=big?4:1.6;c.dmg+=Math.max(0,Ev.a/vf-0.5);} if(Ev.k==='top'){const v=Ev.a*1.2,vt2=big?3:1.2; if(v>vt2)c.dmg+=0.035*v/vt2;}}
  const Fsp=c.coil?mr*Math.max(0,c.Fpre+sh.ks*q.s):Math.max(0,c.Fpre+sh.kw*c.u);
  const Fyb=vdot(Ftw,ez), Fxb=vdot(Ftw,ex); let J=-Fyb*c.sg*q.j+(c.a===0?-1:1)*Fxb*(car.anti[c.a]||0)*car.h/car.wb;
  c.J=J; c.Fs=Fsp+Farb+Flf+mr*Fsh+J; c.Fu=Fu;
  addF(vmul(ey,c.Fs),A);
  if(c.mz)Tq=vadd(Tq,vmul(n,c.mz));
 }

 // ---- body against the ground and the trees: penalty springs with Coulomb friction; hard hits do damage ----
 // impacts for the soft body: where (body frame), which way the structure is pushed (body frame) and how fast it closed
 const hitRec=(b,n,vn,key)=>{if(vn>-2.2)return; const tk=key==null?b:veh, tn='_t'+(key==null?'':key); if(veh.t-(tk[tn]||-9)<0.3)return; tk[tn]=veh.t;
  veh.impacts.push({b:b.slice(),n:qrot(qconj(veh.q),n),v:-vn,t:veh.t}); if(veh.impacts.length>48)veh.impacts.shift();};
 {const kB=car.m*G/0.025, cB=2*0.5*Math.sqrt(kB*car.m/4), mu=0.55; let scr=0;
  for(const b of veh.hull){const P=bodyPt(veh,b), h=T.height(P[0],P[2]), pen=h-P[1]; if(pen<=0)continue; const n=T.normal(P[0],P[2]), vP=ptVel(veh,b), vn=vdot(vP,n);
   const Fn=Math.max(0,kB*pen*n[1]-cB*vn); const vt=vsub(vP,vmul(n,vn)), vtl=vlen(vt); let Fc=vmul(n,Fn); if(vtl>0.01)Fc=vadd(Fc,vmul(vt,-mu*Fn/Math.max(vtl,0.4)));
   addF(Fc,P); if(vtl>1.5)scr=Math.max(scr,vtl); hitRec(b,n,vn);
   if(vn<-2.5&&veh.t-(veh.tHit||0)>0.15){veh.tHit=veh.t;veh.events.push({t:veh.t,k:'crash',c:-1,a:Math.min(2,-vn/5)}); if(vn<-7&&!veh.crash)veh.crash={c:0,msg:b[1]>0.3?'the roof hit the ground':'the body hit the ground hard'};}}
  if(scr>0&&veh.t-(veh.tScr||0)>0.06){veh.tScr=veh.t;veh.events.push({t:veh.t,k:'scrape',c:-1,a:Math.min(1.5,scr/8)});}
  // trees: vertical trunks against the body's footprint (a rectangle in the body frame) and the wheels
  const near=T.treesNear(veh.p[0],veh.p[2]);
  if(near.length){const hL=(car.len||car.wb+1.5)/2, hW=(Math.max(car.tf,car.tr)+0.3)/2, xc=(veh.hull[0][0]+veh.hull[2][0])/2, qi=qconj(veh.q);
   for(const tr of near){const r=0.28*tr[2]+0.05, rel=qrot(qi,vsub([tr[0],veh.p[1],tr[1]],veh.p)), lx=rel[0]-xc, lz=rel[2];
    const px=hL+r-Math.abs(lx), pz=hW+r-Math.abs(lz); if(px<=0||pz<=0)continue;
    const nb=px<pz?[Math.sign(lx),0,0]:[0,0,Math.sign(lz)], pen=Math.min(px,pz), cb=px<pz?[xc+Math.sign(lx)*hL,0,lz]:[lx+xc,0,Math.sign(lz)*hW];
    const n=qrot(veh.q,nb).map(v=>-v); n[1]=0; const nl=Math.hypot(n[0],n[2])||1; n[0]/=nl; n[2]/=nl;   // push the body away from the trunk
    const P=bodyPt(veh,cb), vP=ptVel(veh,cb), vn=vdot(vP,n), F=Math.max(0,8*kB*pen-3*cB*vn); addF(vmul(n,F),P); hitRec(cb,n,vn,'tree');
    if(vn<-2&&veh.t-(veh.tHit||0)>0.2){veh.tHit=veh.t;veh.events.push({t:veh.t,k:'crash',c:-1,a:Math.min(2,-vn/4)}); if(vn<-5&&!veh.crash)veh.crash={c:0,msg:`hit a tree at ${Math.round(-vn*3.6)} km/h`};}}}}
 // buildings and structures: box footprints. Body corners inside a box are pushed out through the nearest face; box corners inside the body footprint too.
  const obs=T.obstNear?T.obstNear(veh.p[0],veh.p[2]):null;
  if(obs&&obs.length){const kB=car.m*G/0.025, cB=2*0.5*Math.sqrt(kB*car.m/4), hL=(car.len||car.wb+1.5)/2, hW=(Math.max(car.tf,car.tr)+0.3)/2, xc=(veh.hull[0][0]+veh.hull[2][0])/2, qi=qconj(veh.q);
   for(const o of obs){if(veh.p[1]>o.ytop+2||veh.p[1]<o.y0-4)continue;
    for(const b of veh.hull){const P=bodyPt(veh,b); if(P[1]>o.ytop||P[1]<o.y0-0.5)continue; const dx=P[0]-o.cx, dz=P[2]-o.cz, lu=dx*o.c+dz*o.s, lv=-dx*o.s+dz*o.c, pu=o.hu-Math.abs(lu), pv=o.hv-Math.abs(lv); if(pu<=0||pv<=0)continue;
     const n=pu<pv?[Math.sign(lu)*o.c,0,Math.sign(lu)*o.s]:[-Math.sign(lv)*o.s,0,Math.sign(lv)*o.c], pen=Math.min(pu,pv,0.5), vP=ptVel(veh,b), vn=vdot(vP,n), F=Math.max(0,8*kB*pen-3*cB*vn); addF(vmul(n,F),P); hitRec(b,n,vn);
     if(vn<-2&&veh.t-(veh.tHit||0)>0.2){veh.tHit=veh.t;veh.events.push({t:veh.t,k:'crash',c:-1,a:Math.min(2,-vn/4)}); if(vn<-5&&!veh.crash)veh.crash={c:0,msg:`hit a building at ${Math.round(-vn*3.6)} km/h`};}}
    for(const [su,sv] of [[1,1],[1,-1],[-1,1],[-1,-1]]){const wx=o.cx+su*o.hu*o.c-sv*o.hv*o.s, wz=o.cz+su*o.hu*o.s+sv*o.hv*o.c, rel=qrot(qi,vsub([wx,veh.p[1],wz],veh.p)), lx=rel[0]-xc, lz=rel[2];
     const px=hL-Math.abs(lx), pz=hW-Math.abs(lz); if(px<=0||pz<=0)continue;
     const nb=px<pz?[Math.sign(lx),0,0]:[0,0,Math.sign(lz)], pen=Math.min(px,pz,0.5), cb=px<pz?[xc+Math.sign(lx)*hL,0,lz]:[lx+xc,0,Math.sign(lz)*hW];
     const n=qrot(veh.q,nb).map(q=>-q); n[1]=0; const nl=Math.hypot(n[0],n[2])||1; n[0]/=nl; n[2]/=nl; const P=bodyPt(veh,cb), vP=ptVel(veh,cb), vn=vdot(vP,n), F=Math.max(0,8*kB*pen-3*cB*vn); addF(vmul(n,F),P); hitRec(cb,n,vn,'box');}}}
 // ---- unsprung motion along the body's up axis (absolute velocity, so the body's own motion is accounted for) ----
 const gU=-G*ey[1];
 for(let a=0;a<2;a++){const A=veh.axles[a], c0=C[2*a], c1=C[2*a+1];
  if(A.solid){const F0=c0.Fu-c0.Fs, F1=c1.Fu-c1.Fs; A.Vz+=((F0+F1)/A.m+gU)*dt; A.wp+=(-c0.y*F0-c1.y*F1)/A.I*dt;}
  else for(const c of [c0,c1]){c.Vw+=((c.Fu-c.Fs)/c.mu+gU)*dt;}}
 // ---- body ----
 const vv=vlen(veh.v); F=vadd(F,vmul(veh.v,-0.5*1.2*(car.cda||0.7)*vv));
 veh.v=vadd(veh.v,vmul(F,dt/veh.M)); veh.p=vadd(veh.p,vmul(veh.v,dt));
 const tb=qrot(qconj(veh.q),Tq), I=veh.I, w=veh.w;   // body frame: I = [roll x, yaw y, pitch z]
 const Iw=[I[0]*w[0],I[1]*w[1],I[2]*w[2]], gyro=vcross(w,Iw);
 veh.w=[w[0]+(tb[0]-gyro[0])/I[0]*dt, w[1]+(tb[1]-gyro[1])/I[1]*dt, w[2]+(tb[2]-gyro[2])/I[2]*dt];
 const dq=qmul(veh.q,[0,veh.w[0],veh.w[1],veh.w[2]]); veh.q=[veh.q[0]+0.5*dq[0]*dt,veh.q[1]+0.5*dq[1]*dt,veh.q[2]+0.5*dq[2]*dt,veh.q[3]+0.5*dq[3]*dt];
 const ql=Math.hypot(...veh.q); veh.q=veh.q.map(x=>x/ql);
 // travel rates: wheel absolute speed minus the attachment point's speed along the (new) up axis
 const ey2=qrot(veh.q,[0,1,0]);
 for(let a=0;a<2;a++){const A=veh.axles[a], c0=C[2*a], c1=C[2*a+1];
  if(A.solid){const vA0=vdot(ptVel(veh,[c0.x,car.rt-car.h,0]),ey2); const rollB=veh.w[0];
   const zd=A.Vz-vA0, pd=A.wp-rollB; A.z+=zd*dt; A.p+=pd*dt; for(const c of [c0,c1]){c.ud=zd-c.y*pd;}}
  else for(const c of [c0,c1]){const vA=vdot(ptVel(veh,[c.x,car.rt-car.h,c.y]),ey2); c.ud=c.Vw-vA; c.s+=c.ud*dt;}}
 // ---- readouts ----
 veh.ax=vdot(F,ex)/veh.M; veh.ay=vdot(F,ez)/veh.M;
 {const tr0=0.035*car.rt/0.33, fy=Math.abs(C[0].Fyt)+Math.abs(C[1].Fyt); veh.steerWeight=fy>300?Math.max(0,Math.min(1,(Math.abs(C[0].mz)+Math.abs(C[1].mz))/(tr0*fy))):1;}
 veh.slip=Math.atan2(vdot(veh.v,ez),Math.max(0.5,Math.abs(vdot(veh.v,ex))));
 if(ey2[1]<0.25)veh.rolled+=dt; else veh.rolled=0;
 if(!veh.crash){for(const c of C)if(c.dmg>=1){veh.crash={c:c.i,msg:`${['front left','front right','rear left','rear right'][c.i]} ${c.g.solid?'axle housing bent':'suspension arm bent'}`};veh.events.push({t:veh.t,k:'crash',c:c.i,a:1.5});c.sh.pvC.cls*=0.2;c.sh.pvR.cls*=0.2;}
  if(veh.rolled>1.2){veh.crash={c:0,msg:'rolled over'};}}
}
function shift(veh,d){const n=veh.dt0.gears.length; if(veh.gear===-1){if(d>0){veh.gear=1;veh.shiftT=veh.dt0.shift;}return;}
 const g=Math.max(1,Math.min(n,veh.gear+d)); if(g===veh.gear)return;
 const sp=Math.abs(vdot(veh.v,qrot(veh.q,[1,0,0]))), rpmNew=sp/(veh.car.rt*0.97)*veh.dt0.gears[g-1]*veh.dt0.final*30/Math.PI; if(d<0&&rpmNew>veh.E.e.redline*0.97)return;
 veh.gear=g; veh.shiftT=veh.dt0.shift; veh.events.push({t:veh.t,k:'shift',c:-1,a:1});}
// put the vehicle back on its wheels at a place, settled at rest
function placeVehicle(veh,pos,yaw){const T=veh.terrain, car=veh.car; veh.q=qyaw(yaw); veh.v=[0,0,0]; veh.w=[0,0,0];
 veh.p=[pos[0],T.height(pos[0],pos[2])+car.h+0.03,pos[2]]; veh.crash=null; veh.rolled=0; veh.gear=1; veh.delta=0;
 if(veh.hull0){veh.hull=veh.hull0.map(b=>b.slice()); veh.impacts=[]; veh.softReset=true;} if(veh.sys)sysReset(veh.sys);   // recovering repairs the body
 for(const c of veh.C){c.s=0;c.ud=0;c.Vw=0;c.w=0;c.kd=0;c.ad=0;c.dmg=0;c.toe=0;c.flat=false;c.kt=c.kt0;c.dRim=(car.sw||0.1)*0.85;c.dPrev=0;c.sh.T=30;c.sh.tubes.forEach(t=>{t.Q=0;t.y=0;t.yd=0;});}
 for(const A of veh.axles){A.z=0;A.Vz=0;A.p=0;A.wp=0;}
 for(const sh of veh.shocks){sh.pvC={...sh.pvC0};sh.pvR={...sh.pvR0};}
 const k=veh.ctl; const s=[k.thr,k.brk]; k.thr=0;k.brk=1; for(let i=0;i<6000;i++)vehicleStep(veh,1/4000); k.thr=s[0];k.brk=s[1]; veh.gear=1; veh.revT=0; veh.tcF=1;
 for(const sh of veh.shocks)sh.ev.length=0; veh.events.length=0;}
if(typeof module!=='undefined')module.exports={createVehicle,vehicleStep,placeVehicle,DRIVE,qrot,qyaw};
