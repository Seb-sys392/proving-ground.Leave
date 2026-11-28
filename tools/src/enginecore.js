// ===== Engine cycle model, taken from the Engine combustion lab (piston engines) =====
// Single-zone first-law cycle: slider-crank volume, Wiebe burn, Woschni-type wall heat, residual gas, friction (FMEP).
// Used offline (Node) to build each engine's torque and exhaust-pulse maps for the driving world, and in the page.
const Rg=287, PA=1.013e5, TIN=300, TW=430;
const gamma=T=>Math.min(1.40,Math.max(1.24,1.39-0.085*(T-300)/1500));
const FUELS={gasoline:{name:'Petrol (95 RON)',LHV:43.4e6,AFR:14.7,burn:1.0,cool:5,vol:0,ON:92,eta:0.95},
 e85:{name:'E85',LHV:29.2e6,AFR:9.8,burn:0.93,cool:18,vol:0,ON:104,eta:0.96},
 methanol:{name:'Methanol',LHV:19.9e6,AFR:6.45,burn:0.9,cool:30,vol:0,ON:108,eta:0.96}};
function pistonCycle(e,o){
  const F=FUELS[o.fuel||'gasoline'], two=e.type==='2T', L=two?360:720, tdc=two?180:360;
  const B=e.bore/1000,S=e.stroke/1000,r=S/2,l=(e.rod||1.7*e.stroke)/1000,Ap=Math.PI/4*B*B,Vd=Ap*S,cr=o.cr||e.cr,Vc=Vd/(cr-1);
  const xpos=th=>r*(1-Math.cos(th))+l-Math.sqrt(l*l-(r*Math.sin(th))**2);
  const V=a=>Vc+Ap*xpos((a-tdc)*Math.PI/180);
  const dVda=a=>(V(a+0.25)-V(a-0.25))/0.5;
  const rpm=Math.max(400,o.rpm), w=rpm*2*Math.PI/60, Sp=2*S*rpm/60;
  const thr=Math.max(0.004,o.throttle);
  const pman=PA*(0.09+0.91*Math.pow(thr,0.8))/(1+0.35*(rpm/(e.redline*0.7))*(1-thr));
  const pexh=PA*(1.03+0.15*Math.pow(rpm/e.redline,2)*(0.3+0.7*thr));
  let v=o.ve||e.ve||{peak:0.95,rpm:e.pub?e.pub.Nmrpm:5000,wLo:3500,wHi:3000,low:0.6};
  const VV=e.valves;
  const x=(rpm-v.rpm)/(rpm<v.rpm?v.wLo:v.wHi);
  let ve=v.low+(v.peak-v.low)*Math.exp(-x*x);
  const Tin=TIN-F.cool;
  const mair=ve*pman*Vd/(Rg*Tin)*(1-F.vol);
  let lam=o.lambda||1, mfuel=mair/(F.AFR*lam);
  const Tres=950;
  const ovl=(VV.IVO+VV.EVC);
  const mres0=pexh*Vc/(Rg*Tres)*(1+0.0016*ovl*Math.max(0,pexh/pman-1)*(3000/rpm));
  const xr=Math.min(0.32,mres0/(mair+mfuel+mres0));
  const mres=xr/(1-xr)*(mair+mfuel), m=mair+mfuel+mres;
  const Tmix=(mair*Tin+mfuel*Tin+mres*Tres)/m;
  const lf=1+1.6*Math.max(0,lam-1.05)+0.8*Math.max(0,0.9-lam);
  const dur=(e.burn||45)*F.burn*lf*(1+1.4*xr)*Math.pow(rpm/6000,0.12);
  const spk0=Math.max(0,0.517*dur-8);
  let spk=o.spark!=null?o.spark:spk0, durR=dur;
  const xbF=(a,th0)=>a<th0?0:1-Math.exp(-5*Math.pow(Math.min(1,(a-th0)/durR),3));
  const Qtot=mfuel*F.LHV*F.eta*Math.min(1,lam);
  const IO=L-VV.IVO, IC=180+VV.IVC, EO=540-VV.EVO, EC=VV.EVC;
  const run=(sp)=>{
    durR=dur*(1+(sp>spk0?0.008:0.004)*Math.abs(sp-spk0));
    const th0=tdc-sp, step=0.5; let a=IC, Vcur=V(a), T=Tmix, p=m*Rg*T/Vcur, Qw=0, knock=0, pIC=p;
    let pmax=0,Tmax=0;
    while(a<EO){
      const xb=xbF(a,th0), a2=a+step, xb2=xbF(a2,th0);
      const dQ=Qtot*(xb2-xb)*(T>2450?Math.max(0.35,1-(T-2450)/1400):1);
      const A=2*Ap*1.1+Math.PI*B*(Vcur-Vc)/Ap;
      const wg=2.28*Sp+(xb>0&&xb<0.999?0.00324*Vd*Tmix/(pIC*V(IC))*Math.max(0,p-pIC*Math.pow(V(IC)/Vcur,1.35)):0);
      const h=(e.htc||0.55)*3.26*Math.pow(B,-0.2)*Math.pow(p/1000,0.8)*Math.pow(T,-0.55)*Math.pow(Math.max(wg,0.5),0.8);
      const dQw=h*A*(T-TW)*(step/(6*rpm));
      const ga=gamma(T), cv=Rg/(ga-1), Vn=V(a2);
      T+=(dQ-dQw-p*(Vn-Vcur))/(m*cv); Vcur=Vn; p=m*Rg*T/Vcur; Qw+=dQw; a=a2;
      if(xb2<0.97&&a>IC+5){const Tu=Tmix*Math.pow(p/pIC,(ga-1)/ga);const tau=17.68e-3*Math.pow((F.ON+(e.knockBonus||0))/100,3.402)*Math.pow(p/PA,-1.7)*Math.exp(3800/Tu);knock+=(e.knockCal||1)*(step/(6*rpm))/tau;}
      if(p>pmax)pmax=p; if(T>Tmax)Tmax=T;
    }
    return {pmax,Tmax,knock,TEO:T,pEO:p,VEO:Vcur};
  };
  let R_=run(spk), retard=0;
  if(o.knockControl!==false&&pman>0.55*PA) while(R_.knock>0.85&&retard<25){retard+=2;R_=run(spk-retard);}
  spk-=retard;
  // indicated work: closed part from the run, pumping loop from manifold and exhaust pressures
  // (equivalent to integrating the full trace; the gas-exchange strokes are at pexh and pman)
  let W=0; {const th0=tdc-spk; durR=dur*(1+(spk>spk0?0.008:0.004)*Math.abs(spk-spk0));
    let a=IC,Vcur=V(a),T=Tmix,p=m*Rg*T/Vcur,pIC=p;
    while(a<EO){const xb=xbF(a,th0),a2=a+0.5,xb2=xbF(a2,th0),dQ=Qtot*(xb2-xb)*(T>2450?Math.max(0.35,1-(T-2450)/1400):1);
      const A=2*Ap*1.1+Math.PI*B*(Vcur-Vc)/Ap, wg=2.28*Sp+(xb>0&&xb<0.999?0.00324*Vd*Tmix/(pIC*V(IC))*Math.max(0,p-pIC*Math.pow(V(IC)/Vcur,1.35)):0);
      const hh=(e.htc||0.55)*3.26*Math.pow(B,-0.2)*Math.pow(p/1000,0.8)*Math.pow(T,-0.55)*Math.pow(Math.max(wg,0.5),0.8), dQw=hh*A*(T-TW)*(0.5/(6*rpm));
      const ga=gamma(T),cv=Rg/(ga-1),Vn=V(a2); const pm=p; T+=(dQ-dQw-p*(Vn-Vcur))/(m*cv); p=m*Rg*T/Vn; W+=0.5*(pm+p)*(Vn-Vcur); Vcur=Vn; a=a2;}
    W+=(pman-pexh)*Vd;}
  const imep=W/Vd, pmaxBar=R_.pmax/1e5;
  const fmep=(0.35+0.045*Sp+0.0012*Sp*Sp+0.003*pmaxBar)*1e5;
  const bmep=imep-fmep;
  const torque=bmep*Vd*e.cyl/(4*Math.PI), power=torque*w;
  return {pman,pexh,ve,torque,power,fmep,imep,pEO:R_.pEO,TEO:R_.TEO,pmax:R_.pmax,spark:spk,retard,mfuel,Vd};
}
// Engines used in the driving world (published peaks are the calibration targets; ve is fitted to them)
const ENGINES={
 gt3:{name:'Porsche 911 GT3 (992) 4.0 flat-six',type:'4T',layout:'flat',cyl:6,bore:102,stroke:81.5,rod:136,cr:13.3,
  pub:{kW:375,kWrpm:8400,Nm:470,Nmrpm:6100},idle:850,redline:9000,cut:9000,valves:{IVO:28,IVC:60,EVO:56,EVC:26},burn:44,knockBonus:7,knockCal:1.153,
  ve:{peak:1.023662606665954,rpm:6224.526644769782,wLo:5966.045949762432,wHi:6558.491491346334,low:0.4585726391519319},
  fire:[0,240,480,360,600,120],bank:[0,0,0,1,1,1],exhaust:{banks:[{L:2.0,pan:-0.15,hdr:0},{L:2.0,pan:0.15,hdr:0.05}],muf:'sport',intake:0.9,mech:0.9,xover:0.4},inertia:0.16},
 vy:{name:'Holden 3.8 Ecotec V6',type:'4T',layout:'V',cyl:6,bore:96.5,stroke:86.4,rod:145,cr:9.4,
  pub:{kW:152,kWrpm:5200,Nm:305,Nmrpm:3600},idle:700,redline:5600,cut:5700,valves:{IVO:8,IVC:52,EVO:52,EVC:10},burn:50,knockBonus:0,knockCal:1.569,
  ve:{peak:0.765763837575979,rpm:4109.430350715771,wLo:8837.467671430948,wHi:4368.90579531574,low:0.2},
  fire:[0,600,480,360,240,120],bank:[0,1,0,1,0,1],exhaust:{banks:[{L:3.3,pan:0,hdr:0},{L:3.3,pan:0.05,hdr:0.55}],muf:'stock',intake:0.6,mech:0.8,xover:0.55},inertia:0.2},
 tt:{name:'Trophy Truck 7.0 L race V8 (cross-plane)',type:'4T',layout:'V',cyl:8,bore:104.8,stroke:101.6,rod:155,cr:12.5,
  pub:{kW:640,kWrpm:6800,Nm:960,Nmrpm:5200},idle:1100,redline:7300,cut:7300,valves:{IVO:32,IVC:66,EVO:62,EVC:30},burn:44,knockBonus:10,knockCal:1.0,
  ve:null,fire:[0,630,450,180,90,360,540,270],bank:[0,0,0,0,1,1,1,1],exhaust:{banks:[{L:1.6,pan:-0.6,hdr:0},{L:1.6,pan:0.6,hdr:0.25}],muf:'race',intake:0.8,mech:1.0,xover:0.1},inertia:0.22,fuel:'methanol'}
};
if(typeof module!=='undefined')module.exports={pistonCycle,ENGINES,FUELS};
