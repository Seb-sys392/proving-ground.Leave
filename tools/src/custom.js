// ===== Custom builds: any chassis, a rebuilt engine with its own ECU, gearing and suspension tuning =====
// The engine runs on the engine lab's cycle model (LAB). A build is plain data (saved per account); registerBuild()
// turns it into the same tables the stock cars use (ENGINES, ENG_MAPS, CARS, DRIVE, ENGINE_GEO, ENGINE_SND).

const TURBOS={none:null,
 small:{label:'Small (quick spool)',rpm0:1400,rpm1:2600,fall:5200,fallW:4200,lag:0.25},
 medium:{label:'Medium',rpm0:2300,rpm1:3800,fall:7000,fallW:5000,lag:0.45},
 large:{label:'Large (laggy, top-end)',rpm0:3300,rpm1:5200,fall:0,fallW:0,lag:0.8}};
const TYRES={street:{label:'Street',mu:0.95},sport:{label:'Sport',mu:1.05},semi:{label:'Semi-slick',mu:1.15},slick:{label:'Slick',mu:1.28},offroad:{label:'Off-road',mu:0.92}};
const MUFFLERS=['stock','sport','race'];
const ECU_RPM=n=>Array.from({length:8},(_,i)=>Math.round((n.idle||800)+(n.redline-(n.idle||800))*i/7));
const ECU_LOAD=[0.1,0.25,0.45,0.65,0.85,1];
const clampN=(x,a,b)=>Math.max(a,Math.min(b,x));

// A new build on a chassis, with the chassis' own engine (or the closest engine-lab engine) as the base.
const CHASSIS_ENGINE={tt:'coyote',ram:'cummins',wrangler:'lc70',rraptor:'coyote',hilux:'lc70',x3:'st765',wrc:'rs3'};
function newBuild(chassis,base){
 const car=CARS[chassis]; base=base||(LAB.ENGINES[chassis]?chassis:CHASSIS_ENGINE[chassis]||'coyote');
 const E=LAB.ENGINES[base], v=E.veh||{};
 const b={v:1,name:`${car.name.split('(')[0].trim()} build`,chassis,
  engine:{base,bore:E.bore||null,stroke:E.stroke||null,rod:E.rod||null,cr:E.cr,cam:'stock',fuel:E.diesel?'diesel':'gasoline',turbo:E.turbo?'stock':'none',boost:E.turbo?E.turbo.boost:0.8,
   redline:E.redline,cc:E.cc||null,muffler:(E.exhaust&&E.exhaust.muf)||'stock'},
  ecu:null,
  drive:{layout:(v.drive==='AWD'||v.drive==='FWD')?v.drive:'RWD',gears:(v.gears||[3.5,2.2,1.6,1.25,1.0,0.82]).slice(0,7),final:v.final||3.7,diff:'lsd',split:0.4},
  tune:{tyre:'sport',spring:[1,1],arb:[1,1],comp:[10,10],reb:[10,10],ballast:0,bias:0.64}};
 b.ecu=ecuDefaults(b); return b;}

// Engine definition for the lab model from a build: the base engine with the build's geometry, cams, fuel and turbo.
function buildEngineDef(b){
 const B=LAB.ENGINES[b.engine.base], g=b.engine, e=JSON.parse(JSON.stringify(B));
 e.ve=B.ve; e.knockCal=B.knockCal;
 if(e.type!=='rotary'){if(g.bore)e.bore=clampN(g.bore,B.bore*0.85,B.bore*1.15); if(g.stroke)e.stroke=clampN(g.stroke,B.stroke*0.8,B.stroke*1.25); if(g.rod)e.rod=clampN(g.rod,B.rod*0.85,B.rod*1.2);
  // breathing scales with valve area (bore²) against displacement: a bigger bore lifts the top end
  if(e.ve){const sb=e.bore/B.bore, ss=e.stroke/B.stroke; e.ve={...e.ve,rpm:e.ve.rpm*Math.sqrt(sb*sb/ss)};}}
 else if(g.cc)e.cc=clampN(g.cc,B.cc*0.7,B.cc*1.5);
 e.cr=clampN(g.cr||B.cr,6,e.diesel?23:15.5);
 e.redline=clampN(g.redline||B.redline,(B.idle||800)*3,B.redline*1.3); e.cut=e.redline;
 if(g.turbo&&g.turbo!=='none'&&!e.diesel){const T=g.turbo==='stock'&&B.turbo?B.turbo:TURBOS[g.turbo]||TURBOS.medium;
  e.turbo={...T,boost:clampN(g.boost||0.8,0.2,3.0)}; delete e.turbo.tqLim;}
 else if(!e.diesel)e.turbo=null;
 e.exhaust={...(B.exhaust||{}),muf:g.muffler||'stock'};
 e._fuel=e.diesel?'diesel':g.fuel||'gasoline'; e._cam=e.type==='4T'&&!e.diesel?g.cam||'stock':'stock';
 return e;}

// ECU tables: lambda and ignition advance over rpm × load, boost target over rpm. Defaults are a safe base map.
function ecuDefaults(b){const e=buildEngineDef(b), R=ECU_RPM(e), L=ECU_LOAD, fuel=e._fuel;
 const lam=R.map(()=>L.map(l=>e.diesel?1.6-0.25*l:l>0.8?(e.turbo?0.82:0.88):l>0.6?0.95:1.0));
 // advance: what the model picks at each point (near best torque), held back 2° as margin; diesels are fixed injection timing
 const spk=R.map(r=>L.map(l=>{if(e.diesel||e.type==='rotary'||e.type==='2T')return null; const c=LAB.engineCycle(e,{rpm:r,throttle:l,fuel,cam:e._cam,noTqLim:true});
  return Math.round(Math.max(0,c.spark+c.retard-2));}));
 const boost=R.map(r=>e.turbo?+e.turbo.boost.toFixed(2):0);
 return {rpm:R,load:L,lambda:lam,spark:spk,boost,knock:true,limiter:e.redline};}

function ecuLook(tab,R,L,rpm,load){if(!tab)return null; const ri=clampN((rpm-R[0])/(R[R.length-1]-R[0])*(R.length-1),0,R.length-1-1e-6), i=Math.floor(ri), fr=ri-i;
 let j=0; while(j<L.length-2&&L[j+1]<load)j++; const fl=clampN((load-L[j])/(L[j+1]-L[j]),0,1);
 const g=(a,c)=>{const v=tab[a][c]; return v==null?null:v;}; const a=g(i,j),b2=g(i,j+1),c=g(i+1,j),d=g(i+1,j+1); if(a==null)return null;
 return (a*(1-fl)+b2*fl)*(1-fr)+(c*(1-fl)+d*fl)*fr;}

// One operating point with the build's ECU: lambda, advance and boost come from the tables.
function buildPoint(b,e,rpm,thr,extra){const u=b.ecu, load=thr;
 const lam=ecuLook(u.lambda,u.rpm,u.load,rpm,load)||1, spk=ecuLook(u.spark,u.rpm,u.load,rpm,load);
 let boost=null; if(e.turbo){const R=u.rpm, ri=clampN((rpm-R[0])/(R[R.length-1]-R[0])*(R.length-1),0,R.length-1-1e-6), i=Math.floor(ri), tgt=u.boost[i]+(u.boost[i+1]-u.boost[i])*(ri-i);
  boost=Math.min(LAB.boostSteady(e,rpm,thr),clampN(tgt/e.turbo.boost,0,1))*(thr>0.15?1:thr/0.15);}
 return LAB.engineCycle(e,{rpm,throttle:Math.max(0.004,thr),lambda:lam,spark:spk==null?undefined:spk,fuel:e._fuel,cam:e._cam,boost:boost==null?undefined:boost,noTqLim:true,knockControl:u.knock!==false,...(extra||{})});}

// Full-throttle sweep: what a dyno run reports, point by point.
function dynoSweep(b,step){const e=buildEngineDef(b), out=[], r0=Math.max(1000,(e.idle||800)*1.3);
 for(let r=r0;r<=e.redline+1;r+=step||(e.redline>9000?250:e.redline>6000?200:100)){const c=buildPoint(b,e,r,1);
  out.push({rpm:r,tq:c.torque,kw:c.power/1000,lam:c.lam,spark:c.spark,retard:c.retard||0,knock:c.knock||0,egt:c.EGT,boost:(c.pman-1.013e5)/1e5,bsfc:c.bsfc,ve:c.ve});}
 return out;}

let BUILD_SEQ=0;
// Register a build as a drivable vehicle. Builds the torque, exhaust-pulse and manifold maps (≈0.3–1 s), in slices so the page stays responsive.
async function registerBuild(b,onProgress){
 const key='build'+(++BUILD_SEQ), e=buildEngineDef(b), B=LAB.ENGINES[b.engine.base];
 const R=[]; const dr=Math.max(250,Math.round(e.redline/28/50)*50); for(let r=500;r<=e.redline+dr;r+=dr)R.push(r);
 const TH=[0,0.03,0.08,0.15,0.25,0.4,0.6,0.8,1], tq=[],bl=[],pm=[];
 for(let i=0;i<R.length;i++){for(const t of TH){const c=buildPoint(b,e,R[i],t===0?0.004:t), pEO=c.pa&&c.EO!=null?c.pa[Math.min(c.pa.length-1,Math.round(c.EO))]:c.pexh*2;
   tq.push(+c.torque.toFixed(1)); bl.push(+(t===0?0.05:Math.max(0,(pEO-c.pexh)/1e5)).toFixed(2)); pm.push(+(c.pman/1e5).toFixed(3));}
  if(onProgress)onProgress((i+1)/R.length); await new Promise(r=>setTimeout(r,0));}
 ENG_MAPS[key]={R,TH,tq,bl,pm};
 const rot=e.type==='rotary', n=rot?e.rotors*2:e.cyl, litres=rot?e.cc*e.rotors/1000:Math.PI/4*e.bore*e.bore*e.stroke*e.cyl/1e6;
 ENGINES[key]={name:B.name,type:e.type,cyl:n,idle:e.idle||800,redline:e.redline,cut:e.redline,inertia:0.06+0.035*litres,
  fire:rot?Array.from({length:n},(_,k)=>k*720/n):e.fire,bank:rot?Array.from({length:n},(_,k)=>k%2):e.bank,exhaust:{banks:(e.exhaust.banks||[{L:2.5,pan:0,hdr:0}]),muf:e.exhaust.muf,intake:e.exhaust.intake||0.7,mech:e.exhaust.mech||0.8}};
 // 3D engine model and its sound
 ENGINE_GEO[key]=rot?{type:'rotary',rotors:e.rotors,cc:e.cc}:{type:e.type,layout:e.layout,cyl:e.cyl,bore:e.bore,stroke:e.stroke,rod:e.rod,cr:e.cr,bankAngle:e.bankAngle||(e.layout==='V'?90:0),fire:e.fire,bank:e.bank,valves:e.valves||null};
 ENGINE_GEO[key].base='lab_'+b.engine.base; ENGINE_GEO[key].baseBore=(B&&B.bore)||e.bore;   // the closed model of the base engine, scaled to the new bore
 ENGINE_SND[key]={banks:ENGINES[key].exhaust.banks,muf:e.exhaust.muf,intake:ENGINES[key].exhaust.intake,mech:ENGINES[key].exhaust.mech,idle:ENGINES[key].idle,redline:e.redline};
 // chassis with the tuning applied
 const base=CARS[b.chassis], t=b.tune, car=JSON.parse(JSON.stringify(base));
 car.name=b.name; car.m=base.m+(+t.ballast||0); car.fr=base.fr.map((f,a)=>f*Math.sqrt(clampN(t.spring[a],0.4,3)));
 car.arb=base.arb.map((v,a)=>v*clampN(t.arb[a],0,3)); car._clicks={comp:t.comp,reb:t.reb};
 const ty=TYRES[t.tyre]||TYRES.sport; if(car.tmu)car.tmu=base.tmu*ty.mu; car._grip=ty.mu;
 CARS[key]=car;
 const d=b.drive; DRIVE[key]={gears:d.gears.filter(x=>x>0.3).slice(0,8),rev:Math.max(2,d.gears[0]*0.9),final:clampN(d.final,1.5,8),diff:d.diff,drive:d.layout,split:clampN(d.split,0.1,0.9),
  shift:0.12,engine:key,brake:Math.round(1.6*car.m),bias:clampN(t.bias,0.4,0.8),auto:true};
 return key;}

// Engine-synth set-up for a build (same fields the world sends), without building the maps.
function buildSoundCfg(b){const e=buildEngineDef(b), rot=e.type==='rotary', n=rot?e.rotors*2:e.cyl, banks=(e.exhaust.banks||[{L:2.5,pan:0,hdr:0}]);
 return {fire:rot?Array.from({length:n},(_,k)=>k*720/n):e.fire,bank:rot?Array.from({length:n},(_,k)=>banks.length>1?k%2:0):(banks.length>1?e.bank:e.fire.map(()=>0)),
  banks,muf:e.exhaust.muf||'stock',intake:e.exhaust.intake||0.7,mech:e.exhaust.mech||0.8,cyl:n,redline:e.redline,idle:e.idle||800};}
// 3D engine preview for a build that is not registered yet
function previewEngine(b){const e=buildEngineDef(b);
 ENGINE_GEO.preview=e.type==='rotary'?{type:'rotary',rotors:e.rotors,cc:e.cc}:{type:e.type,layout:e.layout,cyl:e.cyl,bore:e.bore,stroke:e.stroke,rod:e.rod,cr:e.cr,bankAngle:e.bankAngle||(e.layout==='V'?90:0),fire:e.fire,bank:e.bank,valves:e.valves||null};
 return 'preview';}
