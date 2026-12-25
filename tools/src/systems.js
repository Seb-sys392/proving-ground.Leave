// ===== Vehicle systems: every part in the engine bay as a working component that can break, and take others with it =====
// First vehicle: Holden VY 3.8 V6 automatic. Positions are in the body frame (x forward, y up, z right) and match the part names in
// public/models/cars/vy.glb. The physics:
//  - damage: the soft body gives a displacement field. A part takes damage from the strain across its own size, from being squeezed
//    against the part behind it (a gap closes: radiator into fans into engine), and hoses and cables from being stretched. Damage only grows.
//  - cooling: heat into the metal and coolant, thermostat, pump flow, radiator effectiveness (NTU) with ram air and two fans, leaks
//    through an orifice under system pressure, boiling point against pressure, steam at the sensor, head gasket.
//  - air, fuel, spark: restriction, unmetered air, pump flow against battery voltage, injector limit, closed-loop trims with limits,
//    lambda → torque, one strength per cylinder, waste-spark coil pairs.
//  - electrics: battery (charge, internal resistance), belt-driven alternator, loads. Low voltage slows the pump and weakens the spark.
//  - oil: level, temperature, pressure against speed and viscosity; low pressure wears the bearings until the engine seizes.
//  - ECU: reads the sensors (not the truth), sets OBD-II codes, falls back to default tables, retards when hot, holds third gear in limp mode.
// Healthy, every factor is exactly 1: the car drives as the engine map says. Rates are engineering estimates, not Holden data.
const SYSDEF={vy:{
 // p: centre, h: half sizes, tol: [crush where damage starts, crush where the part is finished] in metres, g: impact speed (m/s) it survives
 parts:{
  condenser:{n:'A/C condenser',p:[2.075,-0.02,0],h:[0.012,0.19,0.33],tol:[0.02,0.12],s:'cooling'},
  radiator:{n:'Radiator',p:[2.015,-0.02,0],h:[0.026,0.23,0.39],tol:[0.018,0.13],s:'cooling'},
  fan_L:{n:'Fan (left)',p:[1.96,-0.02,-0.168],h:[0.04,0.15,0.15],tol:[0.02,0.08],s:'cooling'},
  fan_R:{n:'Fan (right)',p:[1.96,-0.02,0.168],h:[0.04,0.15,0.15],tol:[0.02,0.08],s:'cooling'},
  overflow:{n:'Coolant bottle',p:[1.86,0.115,0.51],h:[0.10,0.09,0.075],tol:[0.03,0.12],s:'cooling'},
  airbox:{n:'Air box and filter',p:[1.865,0.10,-0.525],h:[0.12,0.10,0.11],tol:[0.03,0.14],s:'intake'},
  battery:{n:'Battery',p:[1.605,0.235,-0.552],h:[0.12,0.10,0.09],tol:[0.025,0.11],g:17,s:'electrical'},
  fusebox:{n:'Fuse and relay box',p:[1.165,0.29,-0.525],h:[0.09,0.05,0.08],tol:[0.03,0.12],g:22,s:'electrical'},
  pcm:{n:'Engine computer (PCM)',p:[0.84,-0.05,-0.685],h:[0.10,0.08,0.02],tol:[0.03,0.10],g:26,s:'electrical',note:'Behind the passenger kick panel on the V6.'},
  abs:{n:'ABS unit',p:[1.60,0.185,0.535],h:[0.07,0.05,0.05],tol:[0.03,0.11],g:22,s:'brakes'},
  booster:{n:'Brake booster',p:[1.085,0.205,0.365],h:[0.05,0.12,0.12],tol:[0.03,0.12],s:'brakes'},
  master_cyl:{n:'Brake master cylinder',p:[1.205,0.22,0.365],h:[0.08,0.06,0.04],tol:[0.03,0.10],s:'brakes'},
  ps_res:{n:'Power steering reservoir',p:[1.72,0.215,0.395],h:[0.04,0.06,0.04],tol:[0.03,0.11],s:'steering'},
  steer_rack:{n:'Steering rack',p:[1.255,-0.24,0],h:[0.03,0.03,0.45],tol:[0.05,0.20],s:'steering'},
  fuel_tank:{n:'Fuel tank',p:[-1.08,-0.245,0],h:[0.22,0.10,0.46],tol:[0.06,0.22],s:'fuel'},
  fuel_filter:{n:'Fuel filter',p:[-0.55,-0.33,0.325],h:[0.06,0.03,0.03],tol:[0.04,0.14],s:'fuel'},
  exh_front:{n:'Exhaust front pipes',p:[0.9,-0.33,0],h:[0.25,0.05,0.2],tol:[0.05,0.2],s:'exhaust'},
  cat:{n:'Catalytic converter',p:[0.45,-0.365,-0.11],h:[0.16,0.05,0.07],tol:[0.04,0.16],s:'exhaust'},
  muffler:{n:'Muffler',p:[-2.02,-0.20,-0.46],h:[0.2,0.08,0.14],tol:[0.06,0.25],s:'exhaust'},
  headlamp_L:{n:'Headlamp (left)',p:[2.03,0.165,-0.54],h:[0.16,0.08,0.18],tol:[0.02,0.08],g:14,s:'electrical'},
  headlamp_R:{n:'Headlamp (right)',p:[2.03,0.165,0.54],h:[0.16,0.08,0.18],tol:[0.02,0.08],g:14,s:'electrical'},
  // on the engine (they move with it; a hit from in front reaches the belt drive first)
  belt:{n:'Drive belt',p:[1.705,0.0,0],h:[0.015,0.14,0.22],eng:1,front:[0.0,0.05],s:'engine'},
  water_pump:{n:'Water pump',p:[1.68,0.035,0.03],h:[0.03,0.06,0.06],eng:1,front:[0.03,0.13],s:'cooling'},
  alternator:{n:'Alternator',p:[1.625,0.115,0.225],h:[0.06,0.07,0.07],eng:1,front:[0.05,0.16],s:'electrical'},
  ps_pump:{n:'Power steering pump',p:[1.64,0.105,-0.215],h:[0.05,0.05,0.05],eng:1,front:[0.05,0.16],s:'steering'},
  sens_crank:{n:'Crank sensor',p:[1.675,-0.05,0.062],h:[0.02,0.02,0.02],eng:1,front:[0.05,0.12],s:'electrical'},
  sens_ect:{n:'Coolant temperature sensor',p:[1.63,0.095,0.035],h:[0.02,0.01,0.01],eng:1,front:[0.05,0.13],s:'cooling'},
  maf:{n:'Air flow sensor (MAF)',p:[1.657,0.167,-0.022],h:[0.03,0.04,0.04],eng:1,front:[0.03,0.10],s:'intake'},
  throttle:{n:'Throttle body',p:[1.60,0.165,-0.02],h:[0.03,0.05,0.05],eng:1,front:[0.09,0.2],s:'intake'},
  coil_pack:{n:'Coil pack',p:[1.455,0.23,-0.21],h:[0.1,0.04,0.05],eng:1,front:[0.12,0.3],top:[0.06,0.16],s:'ignition'},
  eng_intake:{n:'Intake manifold',p:[1.39,0.15,0],h:[0.18,0.05,0.1],eng:1,front:[0.16,0.34],top:[0.07,0.2],s:'intake'},
  fuel_rail:{n:'Fuel rail and injectors',p:[1.40,0.118,0],h:[0.16,0.02,0.15],eng:1,front:[0.14,0.32],top:[0.08,0.2],s:'fuel'},
  sump:{n:'Oil sump',p:[1.385,-0.28,0],h:[0.21,0.07,0.1],eng:1,under:[0.02,0.12],front:[0.2,0.4],s:'engine'},
  gearbox:{n:'Automatic gearbox',p:[0.8,-0.15,0],h:[0.3,0.12,0.12],tol:[0.06,0.25],s:'gearbox'},
  sens_o2:{n:'Oxygen sensor',p:[1.05,-0.27,-0.195],h:[0.02,0.02,0.02],tol:[0.04,0.12],s:'exhaust'}},
 // hoses, pipes and cables: [from, to, slack before it hurts, stretch that pulls it off]
 lines:{
  hose_upper:{n:'Top radiator hose',a:'engine',b:'radiator',pa:[1.662,0.116,0.122],pb:[1.965,0.15,0.362],sl:[0.05,0.13],s:'cooling'},
  hose_lower:{n:'Bottom radiator hose',a:'engine',b:'radiator',pa:[1.672,-0.012,-0.065],pb:[1.965,-0.185,-0.362],sl:[0.05,0.13],s:'cooling'},
  hose_heat_in:{n:'Heater hoses',a:'engine',b:'body',pa:[1.20,0.095,-0.085],pb:[1.02,0.08,-0.22],sl:[0.06,0.16],s:'cooling'},
  intake_duct:{n:'Intake duct',a:'engine',b:'airbox',pa:[1.686,0.167,-0.022],pb:[1.815,0.16,-0.415],sl:[0.05,0.12],s:'intake'},
  hose_vac:{n:'Vacuum hose to booster',a:'engine',b:'booster',pa:[1.215,0.16,0.03],pb:[1.16,0.235,0.33],sl:[0.06,0.16],s:'intake'},
  cable_pos:{n:'Battery cables',a:'battery',b:'engine',pa:[1.69,0.34,-0.5],pb:[1.26,-0.14,-0.12],sl:[0.10,0.24],s:'electrical'},
  loom_eng:{n:'Engine wiring loom',a:'fusebox',b:'engine',pa:[1.17,0.27,-0.44],pb:[1.61,0.19,-0.085],sl:[0.07,0.2],s:'electrical'},
  loom_front:{n:'Front wiring loom',a:'body',b:'radiator',pa:[1.36,0.28,-0.625],pb:[2.07,0.205,0.36],sl:[0.12,0.3],s:'electrical'},
  fuel_line:{n:'Fuel line',a:'fuel_tank',b:'engine',pa:[-1.0,-0.31,0.3],pb:[1.225,0.118,0.15],sl:[0.10,0.25],s:'fuel'},
  brake_lines:{n:'Brake pipes',a:'master_cyl',b:'abs',pa:[1.17,0.19,0.387],pb:[1.58,0.238,0.52],sl:[0.05,0.14],s:'brakes'},
  hose_ps:{n:'Power steering hose',a:'ps_res',b:'engine',pa:[1.72,0.167,0.385],pb:[1.665,0.075,-0.2],sl:[0.06,0.17],s:'steering'}},
 // front-to-rear stacks: when a gap closes the parts crush each other. The engine is the anvil.
 stacks:[['condenser','radiator','fan_L','ENGINE'],['condenser','radiator','fan_R','ENGINE'],['headlamp_L','airbox','battery'],['headlamp_R','overflow','abs']],
 engine:{front:1.72,mounts:[[1.40,-0.21,0.215],[1.40,-0.21,-0.215],[0.70,-0.27,0]],fire:1.16,wall:1.03},
 coil:[0,1,2,0,1,2]}};   // waste spark: cylinders 1–4, 2–5 and 3–6 share a coil

function createSystems(veh){const D=SYSDEF[veh.key]; if(!D)return null;
 const S={D,P:{},veh,dirty:1,acc:0}; for(const [k,d] of Object.entries(D.parts))S.P[k]={...d,k,d:0,u:[0,0,0],sq:0}; for(const [k,d] of Object.entries(D.lines))S.P[k]={...d,k,line:1,d:0,u:[0,0,0]};
 sysReset(S); return S;}
function sysReset(S){for(const c of Object.values(S.P)){c.d=0; c.u=[0,0,0]; c.sq=0;} S.engU=[0,0,0]; S.lat=0; S.dirty=1;
 S.on=true; S.ign=true; S.crank=0; S.cool=9.8; S.res=1.0; S.Tw=364; S.Tm=370; S.Te=364; S.boil=0; S.press=0.9; S.oil=4.7; S.To=366; S.pOil=300; S.wear=0; S.seized=false; S.gasket=0;
 S.fuel=45; S.rail=1; S.fuelLeak=0; S.vap=0; S.fire=0; S.fireT=0; S.soc=0.95; S.V=14.1; S.alt=0; S.atf=9; S.Tatf=350; S.psf=1; S.bf=[1,1]; S.vac=1; S.fanCmd=0;
 S.lam=1; S.trim=0; S.lt=0; S.mAir=0.01; S.pUp=1; S.cyl=[1,1,1,1,1,1]; S.mis=0; S.bat=1; S.dtc=new Map(); S.pend={}; S.mil=0; S.limp=false; S.fac=1; S.fric=1; S.dT=0; S.thrMax=1; S.thrMin=0; S.fuelRate=0; S.msg=''; S.steam=0; S.smoke=0; S.heat=0; S.log=[]; S.t=0; S.ph=0; S.stall=0; S.ps=1; S.rackK=1; S.grip=1; S.absOK=true; S.ecu=true; S.batOK=true; S.vl=0; S.vlT=0; S.sum=6; S.lt_=1; S.prime=0; S.shake=0; S.fanSpin=[0,0]; S.fpush=0; S.exh=0; S.leakQ=0; S.fuelDrip=0; S.lastImp=null;}
const sat=(x,a,b)=>Math.max(0,Math.min(1,(x-a)/((b-a)||1e-9)));

// ---------- damage from the deformed structure: disp(x,y,z) → how far that point has moved ----------
function sysDamage(S,disp){const D=S.D, P=S.P, E=D.engine, L=v=>Math.hypot(v[0],v[1],v[2]), grow=(c,x)=>{if(x>c.d+0.005){const was=c.d; c.d=Math.min(1,x); S.dirty=1; if(was<0.08&&c.d>=0.08)S.log.push({t:S.t,k:c.k,m:c.n+(c.line?' damaged':' hit')});}};
 const EU=[0,0,0]; for(const m of E.mounts){const u=disp(...m); for(let k=0;k<3;k++)EU[k]+=u[k]/3;}
 for(const k in P){const c=P[k]; if(c.line||c.eng)continue; const u=disp(...c.p); c.u=u; let m=0;
  for(let a=0;a<3;a++)for(const s of [-1,1]){const q=c.p.slice(); q[a]+=s*c.h[a]; const v=disp(...q); m=Math.max(m,Math.hypot(v[0]-u[0],v[1]-u[1],v[2]-u[2]));}
  c.st=m; c.sq=0;}
 // stacks: a closed gap crushes both neighbours (and the engine takes a third of what reaches it)
 let push=0; for(const st of D.stacks){for(let i=0;i<st.length-1;i++){const a=P[st[i]], eng=st[i+1]==='ENGINE', b=eng?null:P[st[i+1]], xb=eng?E.front+EU[0]:b.p[0]+b.h[0]+b.u[0], still=Math.max(0,(eng?E.front:b.p[0]+b.h[0])-(a.p[0]-a.h[0])), ov=xb-(a.p[0]-a.h[0]+a.u[0])-still;
   if(ov<=0)continue; if(eng){push=Math.max(push,ov); a.sq=Math.max(a.sq,ov*0.7); a.u=[a.u[0]+ov*0.7,a.u[1],a.u[2]];} else{a.sq=Math.max(a.sq,ov*0.5); b.sq=Math.max(b.sq,ov*0.5); b.u=[b.u[0]-ov*0.5,b.u[1],b.u[2]]; a.u=[a.u[0]+ov*0.5,a.u[1],a.u[2]];}}}
 S.engU=[Math.min(EU[0],0)-push*0.3+Math.max(EU[0],0),EU[1],EU[2]]; S.fpush=Math.max(S.fpush||0,push); const eu=S.engU;
 const wall=(E.wall+disp(E.wall,0.05,0)[0])-(E.fire+eu[0]); const topU=disp(1.4,0.40,0), top=Math.max(0,-(topU[1]-eu[1])-0.10), und=disp(1.385,-0.33,0), under=Math.max(0,und[1]-eu[1]);
 for(const k in P){const c=P[k]; if(c.line)continue; let x=0; if(c.eng){c.u=eu; if(c.front)x=Math.max(x,sat(push,c.front[0],c.front[1])); if(c.top)x=Math.max(x,sat(top,c.top[0],c.top[1])); if(c.under)x=Math.max(x,sat(under,c.under[0],c.under[1]));}
  else{x=sat(Math.max(c.st,c.sq),c.tol[0],c.tol[1]);} grow(c,x);}
 if(wall>0.02)grow(P.coil_pack,sat(wall,0.02,0.15));
 for(const k in P){const c=P[k]; if(!c.line)continue; const U=(n,p)=>n==='engine'?eu:n==='body'?disp(...p):P[n].u, a=U(c.a,c.pa), b=U(c.b,c.pb), v0=[c.pb[0]-c.pa[0],c.pb[1]-c.pa[1],c.pb[2]-c.pa[2]], v=[v0[0]+b[0]-a[0],v0[1]+b[1]-a[1],v0[2]+b[2]-a[2]], mid=[(c.pa[0]+c.pb[0])/2,(c.pa[1]+c.pb[1])/2,(c.pa[2]+c.pb[2])/2], um=disp(...mid);
  const stretch=Math.max(0,L(v)-L(v0)), shear=Math.hypot(um[0]-(a[0]+b[0])/2,um[1]-(a[1]+b[1])/2,um[2]-(a[2]+b[2])/2)*0.35, move=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])*0.35; c.ua=a; c.ub=b; grow(c,sat(Math.max(stretch,shear,move),c.sl[0],c.sl[1]));}}
// the jolt itself: brittle parts have an impact speed they survive
function sysShock(S,v){for(const k in S.P){const c=S.P[k]; if(c.g&&v>c.g){const x=Math.min(1,(v-c.g)/14); if(x>c.d){c.d=x; S.dirty=1;}}}}
function sysFault(S,k,x){const c=S.P[k]; if(c){c.d=Math.max(0,Math.min(1,x)); S.dirty=1;}}
function sysRepair(S,k){const c=S.P[k]; if(!c)return; c.d=0; S.dirty=1; if(/hose_(up|lo|he)|radiator|overflow|water_pump/.test(k))S.cool=9.8; if(k==='battery'){S.soc=0.95;} if(k==='sump')S.oil=4.7; if(/^ps_|hose_ps/.test(k))S.psf=1; if(/brake|master|abs/.test(k))S.bf=[1,1]; if(k==='gearbox'||k==='radiator')S.atf=9;}

const OBD={P0101:'Air flow sensor signal out of range',P0102:'Air flow sensor: no signal',P0117:'Coolant sensor reads too hot',P0118:'Coolant sensor: open circuit',P0121:'Throttle position out of range',P0128:'Coolant below thermostat temperature',P0135:'Oxygen sensor circuit',P0171:'Mixture too lean',P0172:'Mixture too rich',P0201:'Injector circuit open',P0217:'Engine overheating',P0230:'Fuel pump circuit',P0300:'Random misfire',P0301:'Misfire, cylinder 1',P0302:'Misfire, cylinder 2',P0303:'Misfire, cylinder 3',P0304:'Misfire, cylinder 4',P0305:'Misfire, cylinder 5',P0306:'Misfire, cylinder 6',P0335:'Crank sensor: no signal',P0351:'Ignition coil 1–4 circuit',P0352:'Ignition coil 2–5 circuit',P0353:'Ignition coil 3–6 circuit',P0480:'Cooling fan 1 circuit',P0481:'Cooling fan 2 circuit',P0522:'Oil pressure low',P0562:'System voltage low',P0601:'Engine computer fault',P0750:'Shift solenoid circuit',P0894:'Gearbox slipping'};
const lamTq=l=>{const X=[0.5,0.6,0.7,0.8,0.88,1.0,1.1,1.2,1.3,1.4,1.5], Y=[0,0.55,0.85,0.97,1.0,0.96,0.87,0.72,0.45,0.15,0]; if(l<=X[0]||l>=X[10])return 0; let i=0; while(l>X[i+1])i++; return Y[i]+(Y[i+1]-Y[i])*(l-X[i])/(X[i+1]-X[i]);};
// boiling point of 50 % glycol coolant (K) at gauge pressure p (bar): 108 °C open, about 128 °C at 1.1 bar
const Tboil=p=>381+18.5*Math.max(0,p);

// ---------- 100 Hz: temperatures, pressures, levels, voltages, and what the ECU makes of them ----------
function sysTick(S,dt){const v=S.veh, P=S.P, E=v.E, e=E.e, d=k=>P[k].d, rpm=E.w*30/Math.PI, run=S.on&&rpm>200, sp=Math.abs(v.speed||0), thr=E.thrEff||0; S.t+=dt;
 const beltOn=d('belt')<0.6&&d('water_pump')<0.95, bw=beltOn?rpm:0, amb=298;
 // ---- electrics ----
 const cab=1-sat(d('cable_pos'),0.5,1), front=1-sat(d('loom_front'),0.5,1), main=1-sat(d('fusebox'),0.55,1); S.batOK=d('battery')<0.85&&cab>0.05;
 const ecuP=S.ign&&main>0.05&&d('pcm')<0.8, night=S.lights?1:0; let load=S.ign?(ecuP?9:2)+(S.pumpOn?7:0)+night*11:0.05;
 const fN=[d('fan_L')<0.5&&front>0.05&&main>0.05,d('fan_R')<0.5&&front>0.05&&main>0.05]; if(S.fanCmd)load+=(fN[0]?14:0)+(fN[1]?14:0); if(S.crank>0)load+=S.batOK?170:0;
 const altMax=beltOn?120*sat(bw,150,1900)*(1-sat(d('alternator'),0.2,0.9)):0, want=S.batOK?load+Math.min(30,(1-S.soc)*160):load; S.alt=run?Math.min(altMax,want):0;
 const net=S.alt-load, Voc=11.7+1.1*S.soc, R=0.018+0.04*d('battery'); let Vn=S.batOK?(S.alt>=want-0.1?14.1:Voc+net*R):S.alt>0?13.0*Math.min(1,S.alt/load)*0.93:0; if(S.batOK&&S.soc<=0.02&&net<0)Vn=6; S.V+=(Vn-S.V)*Math.min(1,dt*12); if(S.batOK)S.soc=Math.max(0,Math.min(1,S.soc+net*dt/(60*3600)*(S.fast||1)));
 // ---- ECU supply and limp states ----
 S.ecu=ecuP&&S.V>7.5; const loom=1-sat(d('loom_eng'),0.45,1);
 // ---- fuel ----
 S.pumpOn=S.ecu&&(run||S.crank>0||S.prime>0); if(S.prime>0)S.prime-=dt; const lk=sat(d('fuel_line'),0.35,1)+sat(d('fuel_rail'),0.35,1)*0.8, pumpQ=S.pumpOn&&S.fuel>0.3&&d('fuel_tank')<0.98?0.034*Math.pow(Math.min(1.05,S.V/13.6),1.5)*(1-0.9*sat(d('fuel_filter'),0.3,1)):0, need=S.mAir/14.7/Math.max(0.6,S.lam), leakQ=lk*0.05*Math.max(0,S.rail);
 const railT=Math.min(1,pumpQ/Math.max(1e-4,need+lk*0.05)); S.rail+=(railT-S.rail)*Math.min(1,dt*(railT<S.rail?6:4)); S.fuelLeak=S.pumpOn?leakQ:0; const tankL=sat(d('fuel_tank'),0.3,1)*0.12; S.fuel=Math.max(0,S.fuel-(S.fuelRate+S.fuelLeak+tankL)*dt/0.745); S.fuelDrip=S.fuelLeak+tankL;
 // ---- air: restriction in front of the throttle, hot air when the duct is off, unmetered air after the sensor ----
 const box=d('airbox'), duct=d('intake_duct'), off=duct>0.6; const open=Math.max(0.1,1-0.85*sat(off?0:Math.max(box,0.8*duct),0.15,1)); const pman=Math.max(0.05,E.pman||0.3);
 const m0=run?pman*1.013e5/(287*318)*3.791e-3*rpm/120*0.88:0; let m=m0*S.pUp; const dp=2600*Math.pow(m/0.145,2)/(open*open); S.pUp+=((1-Math.min(0.75,(dp-2600*Math.pow(m/0.145,2))/1.013e5))*(off?0.95:1)*(1-0.3*sat(S.steam,0.4,1)*(off?1:0))-S.pUp)*Math.min(1,dt*15);
 const vl=0.0034*(1.013-Math.min(1.013,pman))*(1.6*sat(d('hose_vac'),0.4,1)+2.2*sat(d('eng_intake'),0.2,1)); S.vl=run?vl:0; const mA=m+S.vl; S.mAir=mA;
 // ---- what the ECU believes, and its mixture control ----
 const mafOK=d('maf')<0.5&&loom>0.3, o2OK=d('sens_o2')<0.5&&d('exh_front')<0.8&&main>0.05, ectOK=d('sens_ect')<0.5&&loom>0.3; const est=mafOK?m*(1+0.10*sat(d('maf'),0.1,0.5)):m0*0.93*(0.9+0.1*S.pUp);
 const rich=thr>0.75||S.hotE; const tgt=rich?0.88:1.0, closed=o2OK&&!rich&&S.ecu&&run&&S.Te>330; const inj=S.rail<0.98?Math.sqrt(Math.max(0,S.rail)):1; const base=est/Math.max(1e-5,mA)*inj;   // fuel delivered against fuel needed, before trims
 if(closed){const err=tgt/Math.max(0.05,base*(1+S.trim+S.lt))*1.0; const lamN=1/Math.max(0.05,base*(1+S.trim+S.lt)); S.trim=Math.max(-0.16,Math.min(0.16,S.trim+(lamN-1)*dt*1.6)); if(Math.abs(S.trim)>0.05)S.lt=Math.max(-0.12,Math.min(0.12,S.lt+S.trim*dt*0.12)); else S.lt*=1-dt*0.01;} else S.trim*=Math.exp(-dt*2);
 S.lam=run?tgt/Math.max(0.05,base*(1+S.trim+S.lt)):tgt; S.tgt=tgt;
 // ---- spark: one strength for each cylinder ----
 const crankS=d('sens_crank')<0.5&&loom>0.12, spk=sat(S.V,7.5,10.5), coil=d('coil_pack'); let sum=0; S.lean=S.lam>1.35;
 for(let i=0;i<6;i++){let c=spk*(coil>0.25+0.25*S.D.coil[i]?0:1)*(loom<0.6&&i%2===1?0:1)*(loom<0.3?0:1); if(S.gasket>0.05&&(i===2||i===3))c*=1-S.gasket; S.cyl[i]=c; sum+=c;}
 const drive=S.ecu&&crankS&&!S.seized&&S.ign; const lt=lamTq(S.lam)/lamTq(tgt); S.mis=run&&drive?6-sum+(lt<0.35?2:0):0;
 // ---- heat, coolant, boiling ----
 S.fuelRate=run&&drive&&!E.cut&&!E.dfco&&lt>0?mA/14.7/S.lam*(S.lam<1?1:1):0; const Qf=S.fuelRate*43.4e6*Math.min(1,S.lam), Qc=Qf*(0.27+0.07*Math.exp(-rpm/1800))*(S.lam>1.05?1.12:1)+(run?900:0);
 const lv=S.cool/9.8, pump=beltOn&&run?(1-0.85*sat(d('water_pump'),0.2,0.9))*Math.min(1,rpm/3000):0, flow=2.6*pump*sat(lv,0.22,0.62)*(1-0.6*S.boil)*(1-sat(d('hose_upper'),0.7,1))*(1-sat(d('hose_lower'),0.7,1));   // kg/s through the block at 3000 rpm
 const stat=sat(S.Tw,362,373), hAw=(run?700+3000*Math.sqrt(Math.min(1,flow/2.6)):260)*sat(lv,0.05,0.75), Qmw=hAw*(S.Tm-S.Tw);
 const block=1-0.8*sat(d('radiator'),0.1,1), fanF=S.fanCmd?((fN[0]?1:0)+(fN[1]?1:0))/2*sat(S.V,7,13):0; S.fanSpin=[fN[0]&&S.fanCmd?fanF||0.5:0,fN[1]&&S.fanCmd?fanF||0.5:0];
 const va=Math.max(sp*0.22*(1-0.5*sat(d('condenser'),0.2,1)),3.1*fanF,0.10), mdA=1.16*va*0.289*block, wR=flow*stat, Cmin=Math.max(1,Math.min(mdA*1006,wR*3600+1)), Cmax=Math.max(mdA*1006,wR*3600+1), NTU=1950*Math.pow(va/3,0.55)*block/Cmin, Cr=Cmin/Cmax, eps=1-Math.exp((Math.pow(NTU,0.22)/Cr)*(Math.exp(-Cr*Math.pow(NTU,0.78))-1)), Qr=wR>0.002?eps*Cmin*(S.Tw-amb)*sat(lv,0.15,0.6):0, Qair=(9+2.2*Math.sqrt(sp))*(S.Tm-amb)*1.1;
 const mc=Math.max(0.4,S.cool)*1.05*3500; let Tw=S.Tw+(Qmw-Qr)*dt/mc; S.Tm+=(Qc-Qmw-Qair-(S.To<S.Tm?70*(S.Tm-S.To):0))*dt/62e3; S.To+=((S.To<S.Tm?70*(S.Tm-S.To):0)+(run?0.25*Tfr(rpm)*E.w:0)-(16+1.6*sp)*(S.To-amb)*0.55)*dt/(9500+1900*S.oil);
 // leaks: orifice flow under system pressure; a holed system also loses its pressure, so it boils sooner
 const hole=sat(d('radiator'),0.06,0.9)*70+sat(d('hose_upper'),0.3,1)*300+sat(d('hose_lower'),0.3,1)*300+sat(d('hose_heat_in'),0.35,1)*90+sat(d('water_pump'),0.35,1)*120+sat(d('overflow'),0.3,1)*3+S.gasket*3;   // mm²
 const pT=S.cool>0.3?Math.max(0,Math.min(1.1,(Tw-330)/42))/(1+hole/14):0; S.press+=(pT-S.press)*Math.min(1,dt*1.5); const head=sat(lv,0,0.12), qL=0.62*hole*1e-6*Math.sqrt(2*1040*(S.press*1e5+1500*head+(pump*2.5e4)*(hole>0?1:0)))*head; S.cool=Math.max(0,S.cool-qL*dt); S.leakQ=qL;
 const Tb=Tboil(S.press); if(Tw>Tb){const ex=(Tw-Tb)*mc; Tw=Tb; S.cool=Math.max(0,S.cool-ex/2.1e6); S.boil+=(Math.min(1,ex/dt/30e3)-S.boil)*Math.min(1,dt*3);} else S.boil*=Math.exp(-dt*0.8); S.Tw=Tw;
 S.steam+=((S.Tw>360?Math.min(1,qL*3+S.boil):0)-S.steam)*Math.min(1,dt*1.5);
 // the sensor sits in coolant; when the level is under it the reading drops, although the engine is hotter than ever
 const wet=sat(lv,0.25,0.5), Tsens=wet*S.Tw+(1-wet)*(0.35*S.Tm+0.65*340); S.Te+=(Tsens-S.Te)*Math.min(1,dt*0.5); const ect=ectOK?S.Te-273:-40;
 S.fanCmd=S.ecu&&(ectOK?(S.fanCmd?ect>97:ect>104):run)?1:0;                                   // sensor lost: the ECU runs the fans all the time
 S.hotE=ectOK&&ect>112; if(S.Tm>428)S.gasket=Math.min(1,S.gasket+dt*(S.Tm-428)*0.0011); if(S.gasket>0)S.cool=Math.max(0,S.cool-S.gasket*0.02*dt*(run?1:0));
 S.smoke+=(((run?S.gasket*0.8:0)+(S.lam<0.75&&run?0.3:0)+S.wear*0.4*(run?1:0))-S.smoke)*Math.min(1,dt*2);
 // ---- oil ----
 const visc=Math.exp(-(S.To-366)*0.022), oilL=sat(d('sump'),0.08,1)*0.9; S.oil=Math.max(0,S.oil-oilL*dt*(run?0.35:0.15)); const oa=sat(S.oil,0.7,2.4)*(1-0.3*Math.min(1,Math.abs(v.ay||0)/12)*sat(3.6-S.oil,0,1.5)); S.pOil+=((run?Math.min(420,(60+0.165*rpm)*Math.pow(visc,0.45)*(1-0.5*S.wear))*oa:0)-S.pOil)*Math.min(1,dt*3);
 if(run){const req=35+0.035*rpm; if(S.pOil<req)S.wear=Math.min(1,S.wear+dt*(1-S.pOil/req)*rpm/3000*0.045); if(S.Tm>455)S.wear=Math.min(1,S.wear+dt*(S.Tm-455)*0.0011);} if(S.wear>=1&&!S.seized){S.seized=true; S.log.push({t:S.t,k:'engine',m:'The engine seized'}); v.events.push({t:v.t,k:'crash',c:-1,a:1.2});}
 // ---- gearbox: its fluid cooler is inside the radiator end tank ----
 const al=sat(d('radiator'),0.45,1)*0.045+sat(d('gearbox'),0.2,1)*0.25; S.atf=Math.max(0,S.atf-al*dt); const slipP=Math.abs(v.TcNow||0)*Math.max(0,E.w-Math.abs(v.wIn||0)); S.Tatf+=((slipP*0.8+400)-(6+sp*0.6+(wR>0.05?45*block:0))*(S.Tatf-Math.max(amb,wR>0.05?S.Tw-20:amb)))*dt/24e3; S.grip=sat(S.atf,2.0,6.0)*(1-0.5*sat(S.Tatf,420,460));
 S.limp=S.ecu&&loom<0.75;
 // ---- brakes and steering ----
 // booster: a check valve keeps the vacuum; the engine refills it; each press of the pedal uses some; a split hose or diaphragm empties it
 const vt=run?sat(1.013-pman,0.1,0.45):0, vbad=d('booster')>0.7||d('hose_vac')>0.6; if(vbad)S.vac=Math.max(0,S.vac-dt*1.2); else{if(vt>S.vac)S.vac=Math.min(vt,S.vac+dt*1.5); if(!run&&v.ctl.brk>0.1&&!S.bk)S.vac=Math.max(0,S.vac-0.28);}
 S.bk=v.ctl.brk>0.1; const bl=sat(d('brake_lines'),0.4,1)+sat(d('master_cyl'),0.4,1); if(bl>0&&v.ctl.brk>0.05)S.bf[0]=Math.max(0,S.bf[0]-bl*dt*0.35); if(d('master_cyl')>0.75||d('abs')>0.85)if(v.ctl.brk>0.05)S.bf[1]=Math.max(0,S.bf[1]-dt*0.25);
 S.absOK=S.ecu&&d('abs')<0.35&&main>0.3&&S.V>9.5; if(d('hose_ps')>0.4||d('ps_res')>0.4)S.psf=Math.max(0,S.psf-dt*0.12*(run?1:0.2)); S.ps=beltOn&&run&&d('ps_pump')<0.6?S.psf:0; S.rackK=1-0.6*sat(d('steer_rack'),0.2,1);
 // ---- fire: a fuel leak in the bay against hot exhaust ----
 S.vap+=((S.fuelLeak>0.002?Math.min(1,S.fuelLeak*40):0)-S.vap)*Math.min(1,dt*0.4); if(S.vap>0.25&&(S.Tm>375||run)&&!S.fire){S.fireT+=dt*S.vap; if(S.fireT>18){S.fire=0.05; S.log.push({t:S.t,k:'fuel_rail',m:'Fuel reached the hot exhaust: engine fire'});}} if(S.fire){S.fire=Math.min(1,S.fire+dt*(S.fuelLeak>0.001?0.06:-0.03)); if(S.fire<=0)S.fire=0; else for(const k of ['hose_vac','loom_eng','hose_upper','hose_heat_in','intake_duct'])if(P[k].d<1){P[k].d=Math.min(1,P[k].d+dt*S.fire*0.05); S.dirty=1;}}
 // ---- totals for the engine torque ----
 const heatK=S.ecu&&ectOK?1-0.012*Math.max(0,Math.min(25,ect-108)):1, vis=1+0.35*sat(visc,1.2,6)+1.6*S.wear*S.wear+0.6*sat(S.Tm,435,480); S.lt_=lt; S.fac=drive?S.pUp*lt*(sum/6)*heatK*(S.V<9.5?0.9:1):0; S.sum=sum; S.fric=vis; S.dT=(beltOn?0:-6); S.thrMin=d('throttle')>0.3?0.10*sat(d('throttle'),0.3,1):0; S.thrMax=1-0.75*sat(d('throttle'),0.3,1); S.vlT=run?S.vl/0.145*305:0; if(S.exh==null)S.exh=0; S.exh=sat(Math.max(d('exh_front'),d('cat')*0.6),0.25,1);
 if(d('cat')>0.4)S.fac*=1-0.45*sat(d('cat'),0.4,1)*Math.min(1,m/0.1);
 // the driver turns the key again when the pedal is down and the engine has stopped
 if(!S.on&&!S.seized&&S.ign&&S.crank<=0&&v.ctl.thr>0.3){S.autoC+=dt; if(S.autoC>0.5){S.autoC=-3; sysStart(S);}}
 sysECU(S,dt,{rpm,run,ect,ectOK,mafOK,o2OK,loom,crankS,closed,coil,fN,front,lt,drive});}
function Tfr(rpm){const Sp=2*0.0864*rpm/60; return (0.35+0.045*Sp+0.0012*Sp*Sp+0.105)*1e5*3.791e-3/(4*Math.PI);}
function sysECU(S,dt,o){const on={}; const set=(c,cond,wait)=>{if(cond&&S.ecu){S.pend[c]=(S.pend[c]||0)+dt; if(S.pend[c]>(wait||0.6)&&!S.dtc.has(c))S.dtc.set(c,S.t);} else S.pend[c]=0;}, P=S.P;
 set('P0102',!o.mafOK); set('P0101',o.mafOK&&P.maf.d>0.15,3); set('P0118',!o.ectOK); set('P0217',o.ectOK&&o.ect>118,2); set('P0335',!o.crankS&&(S.crank>0||o.rpm>150),0.5); set('P0171',o.run&&S.trim+S.lt>0.2,3); set('P0172',o.run&&S.trim+S.lt<-0.2,3);
 set('P0135',!o.o2OK,2); set('P0121',P.throttle.d>0.3,1); set('P0201',o.loom<0.6,1); set('P0230',S.pumpOn&&S.rail<0.45,2); set('P0480',!o.fN[0],2); set('P0481',!o.fN[1],2); set('P0522',o.run&&S.pOil<60,2); set('P0562',S.V<11.2&&o.run,3); set('P0750',S.limp,1.5); set('P0894',S.grip<0.7&&o.run,2); for(let i=0;i<3;i++)set('P035'+(i+1),o.coil>0.25+0.25*i,1);
 const dead=S.cyl.map((c,i)=>c<0.5?i:-1).filter(i=>i>=0); if(o.run&&o.drive){if(S.lt_<0.35)set('P0300',true,1.5); else for(const i of dead)set('P030'+(i+1),true,1.5);}
 S.mil=!S.ign?0:!S.ecu?0:S.mis>0.5?2:S.dtc.size?1:0;}

// ---------- every physics step: crank torque with the parts as they are ----------
function sysEngine(S,E,thr,dt){S.acc+=dt; if(S.acc>=0.01){const v=S.veh, imp=v.impacts; if(imp&&imp.length){const L=imp[imp.length-1]; if(L!==S.lastImp){for(let i=imp.length-1;i>=0&&imp[i]!==S.lastImp;i--)sysShock(S,imp[i].v); S.lastImp=L;}} sysTick(S,S.acc); S.acc=0;}
 const rpm=E.w*30/Math.PI; const t=Math.max(S.thrMin,Math.min(thr,S.thrMax)), tf=Tfr(rpm);
 if(S.seized){E.T=-900*Math.sign(E.w); E.blow=0; E.pman=1.013; E.thrEff=0; if(E.w<20)S.on=false; return E.T;}
 if(S.crank>0){S.crank-=dt; const k=sat(S.V,6,11)*(S.batOK?1:0)*(rpm<420?1:0); if(S.fac>0.25&&S.rail>0.3&&rpm>170){S.on=true;} if(S.crank<=0&&rpm<300)S.on=false; if(!S.on){E.T=(170*k*(1-rpm/420))-tf*2.2*Math.min(1,E.w/6); E.blow=0.03; E.thrEff=0; E.pman=0.9; return E.T;}}
 if(!S.on){E.T=-(tf*1.6+30*Math.min(1,rpm/600))*Math.min(1,E.w/4); E.blow=0; E.pman=1.013-0.5*Math.min(1,rpm/2000)*(1-t); E.thrEff=0; E.cut=false; E.dfco=false; return E.T;}
 const T0=engineTorque(E,t,dt), burn=E.cut||E.dfco?0:1; let T=T0; const f=S.fac+(S.vlT&&burn?0:0);
 if(f!==1||S.fric!==1||S.dT||S.vlT){const ind=burn?T0+tf:0; T=(burn?ind*f:T0+tf)-tf*S.fric-S.dT*(rpm>300?1:0)+(burn?S.vlT*Math.min(1,f):0);}
 // a dead cylinder leaves a hole in every second turn: the crank slows and the car shakes
 S.ph=(S.ph+E.w*dt/2)%(2*Math.PI); if(S.mis>0.2&&burn){const i=Math.floor(S.ph/(2*Math.PI)*6)%6; T+=((S.cyl[[0,5,4,3,2,1][i]]||0)-S.sum/6)*Math.max(0,T0+tf)*0.9; S.shake=S.mis/6;} else S.shake=0;
 if(rpm<260&&S.crank<=0){S.on=false; S.stall=S.t; S.log.push({t:S.t,k:'engine',m:sysWhy(S)});}
 E.T=T; if(burn)E.blow=Math.max(0.02,E.blow*(0.1+0.9*Math.min(1.1,S.fac*6/Math.max(1,S.sum||1)))); return T;}
function sysWhy(S){const d=k=>S.P[k].d; if(S.seized)return 'The engine seized'; if(!S.ign)return 'Ignition off'; if(!S.ecu)return S.V<=7.5?'Stalled: no voltage for the engine computer':'Stalled: the engine computer is dead'; if(d('sens_crank')>=0.5||d('loom_eng')>=0.9)return 'Stalled: no crank signal, so no spark and no fuel'; if(S.fuel<0.4)return 'Stalled: out of fuel'; if(S.rail<0.4)return 'Stalled: no fuel pressure'; if(S.pUp<0.5)return 'Stalled: no air'; return 'The engine stalled';}
function sysStart(S){if(S.on||S.seized)return; S.ign=true; S.prime=1.5; S.crank=2.2; S.log.push({t:S.t,k:'engine',m:S.batOK&&S.V>8?'Cranking':'Click. The battery does not turn the starter'});}
function sysKey(S){if(S.on){S.ign=false; S.on=false;} else sysStart(S);}
// a short state for the dashboard, the panel and other tools
function sysView(S){return {ect:S.P.sens_ect.d<0.5?S.Te-273:null,metal:S.Tm-273,cool:S.cool,pOil:S.pOil,oilT:S.To-273,V:S.V,soc:S.soc,fuel:S.fuel,rail:S.rail,lam:S.lam,trim:S.trim+S.lt,mil:S.mil,limp:S.limp,on:S.on,atf:S.atf,ps:S.ps,vac:S.vac,bf:S.bf,codes:[...S.dtc.keys()],power:S.fac};}
if(typeof module!=='undefined')module.exports={SYSDEF,createSystems,sysReset,sysDamage,sysShock,sysFault,sysRepair,sysTick,sysEngine,sysStart,sysKey,sysView,OBD};
