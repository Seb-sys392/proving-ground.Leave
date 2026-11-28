// ===== Engine lab model (from the Engine combustion lab): rotary and piston cycles, cams, turbo, fuels, engine library =====
// Kept in its own namespace so its names do not clash with the driving world's engine core.
const LAB=(()=>{
// Single-zone Wankel chamber cycle model. Shaft angle a in degrees, 0 = overlap TDC (start of intake), 1080 = full cycle.
const FUELS={
 gasoline:{name:'Petrol (95 RON)',LHV:43.4e6,AFR:14.7,burn:1.0,cool:5,vol:0,ON:92,eta:0.95},
 e85:{name:'E85',LHV:29.2e6,AFR:9.8,burn:0.93,cool:18,vol:0,ON:104,eta:0.96},
 methanol:{name:'Methanol',LHV:19.9e6,AFR:6.45,burn:0.9,cool:30,vol:0,ON:108,eta:0.96},
 lpg:{name:'LPG (propane)',LHV:46.4e6,AFR:15.6,burn:1.06,cool:0,vol:0.04,ON:105,eta:0.96},
 hydrogen:{name:'Hydrogen',LHV:120e6,AFR:34.3,burn:0.45,cool:0,vol:0.296,ON:130,eta:0.98},
 diesel:{name:'Diesel',LHV:42.8e6,AFR:14.5,burn:1.0,cool:0,vol:0,ON:300,eta:0.98,ci:true}};
// port timing in shaft degrees relative to cycle: IO before 0 (BTDC), IC after intake BDC (270), EO before power BDC (810), EC after 1080 (ATDC)
const PORTS={
 side:{name:'Side port',IO:32,IC:50,EO:75,EC:48,vePeak:0.88,rpmPeak:5500,width:4200,veLow:0.66,redline:9000},
 bridge:{name:'Bridge port',IO:65,IC:62,EO:80,EC:62,vePeak:0.95,rpmPeak:7500,width:4200,veLow:0.55,redline:9500},
 peripheral:{name:'Peripheral port',IO:78,IC:70,EO:85,EC:75,vePeak:1.0,rpmPeak:8800,width:4300,veLow:0.45,redline:10500}};
const Rg=287, PA=1.013e5, TIN=300, TW=430;
function geometry(ccPerRotor){ // R/e = 7, b/R = 0.762 (13B proportions); Vd(face) = 3*sqrt3*R*e*b
  const Vd=ccPerRotor*1e-6, k=3*Math.sqrt(3)*(1/7)*0.762, R=Math.cbrt(Vd/k);
  return {Vd,R,e:R/7,b:0.762*R};
}
const gamma=T=>Math.min(1.40,Math.max(1.24,1.39-0.085*(T-300)/1500));
function VE(port,rpm,pman,ov){const P=Object.assign({},PORTS[port],ov||{});const w=rpm<P.rpmPeak?(P.wLo||P.width):(P.wHi||P.width);const x=(rpm-P.rpmPeak)/w;
  let v=P.veLow+(P.vePeak-P.veLow)*Math.exp(-x*x);
  // big overlap hurts at part throttle (exhaust backflow into low-pressure intake)
  v*=1-0.0011*(P.IO+P.EC-60)*Math.max(0,1-pman/PA);
  return Math.max(0.2,v);}
function cycle(o){ // o: {cc,rotors,cr,port,fuel,rpm,throttle,lambda,spark(optional deg BTDC)}
  const g=geometry(o.cc), F=FUELS[o.fuel], P=PORTS[o.port];
  const Vmin=g.Vd/(o.cr-1), w=o.rpm*2*Math.PI/60;
  const V=a=>Vmin+g.Vd/2*(1-Math.cos(2*a*Math.PI/540));
  const dVda=a=>g.Vd/2*Math.sin(2*a*Math.PI/540)*(2*Math.PI/540); // per degree
  const thr=Math.max(0.03,o.throttle);
  const pman=PA*(0.18+0.82*Math.pow(thr,0.85))/(1+0.35*(o.rpm/6000)*(1-thr));
  const pexh=PA*(1.04+0.18*Math.pow(o.rpm/9000,2)*(0.3+0.7*thr));
  const ve=VE(o.port,o.rpm,pman,o.veOverride);
  const Tin=TIN-F.cool;
  let mair=ve*pman*g.Vd/(Rg*Tin)*(1-F.vol);
  const lam=o.lambda, mfuel=mair/(F.AFR*lam);
  // residuals: clearance volume at exhaust pressure + overlap backflow
  const Tres=1000;
  let mres=pexh*Vmin/(Rg*Tres)*(1+0.0018*(P.IO+P.EC)*Math.max(0,pexh/pman-1)*(3000/Math.max(o.rpm,800)));
  const xr=Math.min(0.32,mres/(mair+mfuel+mres));
  const m=mair+mfuel+mres;
  const Tmix=(mair*Tin+mfuel*Tin+mres*Tres*1.0)/(m)*0.97+ (1-0.97)*TW;
  // burn duration (shaft deg)
  const lf=1+1.6*Math.max(0,lam-1.05)+0.8*Math.max(0,0.9-lam);
  const dur=78*F.burn*lf*(1+1.6*xr)*Math.pow(Math.max(o.rpm,800)/6000,0.12);
  let sparkBTDC=o.spark!=null?o.spark:Math.max(0,0.517*dur-15); // MBT-ish: CA50 ~15 deg ATDC
  const Qtot=mfuel*F.LHV*F.eta*Math.min(1,lam)*0.995;
  const IC=270+P.IC, EO=810-P.EO;
  const run=(spk)=>{
    const th0=540-spk; const step=0.5;
    let a=IC, Vc=V(a), T=Tmix, p=m*Rg*T/Vc, Qb=0, Qw=0, knock=0, Tu=T, pIC=p;
    const tr=[]; let pmax=0,Tmax=0,aPmax=0;
    const Up=w*(g.R/3+g.e);
    while(a<EO){
      const xb=a<th0?0:1-Math.exp(-5*Math.pow(Math.min(1,(a-th0)/dur),3));
      const a2=a+step, xb2=a2<th0?0:1-Math.exp(-5*Math.pow(Math.min(1,(a2-th0)/dur),3));
      const dQ=Qtot*(xb2-xb)*(T>2450?Math.max(0.35,1-(T-2450)/1400):1); // crude dissociation limit
      const A=2*Vc/g.b+4.2*g.R*g.b;
      const wgas=2.28*Up+(xb>0&&xb<0.999?0.00324*g.Vd*Tmix/(pIC*Vmin)*(p-pIC*Math.pow(V(IC)/Vc,1.35))*0.5:0);
      const h=0.6*Math.pow(Math.max(o.rpm,600)/6000,0.3)*3.26*Math.pow(g.b,-0.2)*Math.pow(p/1000,0.8)*Math.pow(T,-0.55)*Math.pow(Math.max(wgas,1),0.8);
      const dQw=h*A*(T-TW)*(step/(6*o.rpm)); // dt = deg/(6*rpm)
      const ga=gamma(T), cv=Rg/(ga-1);
      const Vn=V(a2), dV=Vn-Vc;
      T+= (dQ-dQw-p*dV)/(m*cv);
      Vc=Vn; p=m*Rg*T/Vc; Qb+=dQ; Qw+=dQw; a=a2;
      // knock: unburned end gas, Douaud-Eyzat ignition delay
      if(xb2<0.95){Tu=Tmix*Math.pow(p/pIC,(ga-1)/ga); const tau=17.68e-3*Math.pow((F.ON+5)/100,3.402)*Math.pow(p/PA,-1.7)*Math.exp(3800/Tu); knock+=(step/(6*o.rpm))/tau;}
      if(p>pmax){pmax=p;aPmax=a;} if(T>Tmax)Tmax=T;
      tr.push([a,p,T]);
    }
    return {tr,pmax,Tmax,aPmax,knock,Qw,TEO:T,pEO:p};
  };
  let r=run(sparkBTDC), retard=0;
  if(o.knockControl!==false&&F.ON<125&&pman>0.55*PA) while(r.knock>0.85 && retard<30){retard+=2;r=run(sparkBTDC-retard);} // knock control
  sparkBTDC-=retard;
  // full 0..1080 trace
  const N=1080, pa=new Float32Array(N), Ta=new Float32Array(N);
  const tau=18*Math.sqrt(Math.max(o.rpm,800)/6000);
  const gEO=gamma(r.TEO);
  for(let i=0;i<N;i++){
    const a=i; let p,T;
    if(a<IC){p=pman*(1-0.06*Math.sin(Math.PI*Math.min(1,a/270))*(o.rpm/9000)); T=Tmix;
      if(a<P.EC){const f=a/P.EC; p=pexh*(1-f)+p*f;}}
    else if(a<EO){const k=Math.min(r.tr.length-1,Math.max(0,Math.round((a-IC)/0.5)));p=r.tr[k][1];T=r.tr[k][2];}
    else {p=pexh+(r.pEO-pexh)*Math.exp(-(a-EO)/tau); T=r.TEO*Math.pow(p/r.pEO,(gEO-1)/gEO);
      if(a>1080-P.IO){const f=(a-(1080-P.IO))/P.IO; p=p*(1-f)+pman*f;}}
    pa[i]=p; Ta[i]=T;
  }
  // indicated work (net, incl. pumping) and torque contribution of one chamber
  let W=0; const tq=new Float32Array(N);
  for(let i=0;i<N;i++){const dv=dVda(i+0.5); W+=pa[i]*dv; tq[i]=(pa[i]-PA)*dv*180/Math.PI;} // N·m (J/rad), gauge vs crankcase
  const imep=W/g.Vd, N_=o.rpm/1000;
  const fmep=(0.75+0.09*N_+0.012*N_*N_)*1e5*(o.port==='peripheral'?1.05:1);
  const bmep=imep-fmep;
  const torque=bmep*g.Vd*o.rotors/(2*Math.PI);
  const power=torque*w;
  const fuelFlow=mfuel*o.rotors*o.rpm/60; // kg/s (one chamber firing per rotor per rev)
  const Wind=W*o.rotors*o.rpm/60;
  const effInd=W/(mfuel*F.LHV), effBrake=Math.max(0,bmep*g.Vd/(mfuel*F.LHV));
  const EGT=r.TEO*Math.pow(pexh/r.pEO,(gEO-1)/gEO)*1.04;
  return {g,pa,Ta,tq,V,IC,EO,IO:1080-P.IO,EC:P.EC,pman,pexh,ve,xr,dur,spark:sparkBTDC,retard,knock:r.knock,
    pmax:r.pmax,Tmax:r.Tmax,aPmax:r.aPmax,imep,fmep,bmep,torque,power,fuelFlow,effInd,effBrake,EGT,
    bsfc:power>0?fuelFlow/power*3.6e9:NaN,Qw:r.Qw,Qtot,mair,mfuel,Vmin};
}

// Camshaft profiles (changes from the engine's own timing, crank degrees). ovl = extra overlap.
const CAMS={stock:{dIVO:0,dIVC:0,dEVO:0,dEVC:0,ovl:0,peak:1,shift:0,widen:1,low:1,idle:0,lope:0,name:'Stock'},
 mild:{dIVO:8,dIVC:8,dEVO:8,dEVC:8,ovl:16,peak:1.03,shift:0.05,widen:0.95,low:0.93,idle:75,lope:0.25,name:'Mild street'},
 aggressive:{dIVO:20,dIVC:16,dEVO:16,dEVC:20,ovl:40,peak:1.07,shift:0.1,widen:0.88,low:0.82,idle:200,lope:0.7,name:'Aggressive'},
 race:{dIVO:32,dIVC:26,dEVO:26,dEVC:32,ovl:64,peak:1.11,shift:0.15,widen:0.8,low:0.7,idle:350,lope:1,name:'Race'}};
// Steady-state turbo boost (0..1 of maximum) for a diesel: turbine energy grows with rpm and fuel.
function boostSteady(e,rpm,thr){if(!e.turbo)return 0;const t=e.turbo,f=Math.min(1,Math.max(0,(rpm-t.rpm0)/(t.rpm1-t.rpm0)));const fall=t.fall?Math.max(0.3,1-Math.max(0,rpm-t.fall)/t.fallW):1;   // small turbos run out of breath at high rpm
  return Math.min(1,f*f*(3-2*f)*(0.15+0.85*Math.pow(Math.max(0,thr),0.8)))*fall;}
// Piston engine cycle (four-stroke and two-stroke) sharing the rotary model's physics. Index = crank degrees in one cycle.
function pistonCycle(e,o){ // e = engine definition, o = {rpm,throttle,lambda,fuel,cr,ve}
  const ci=!!e.diesel, F=FUELS[ci?'diesel':(o.fuel&&o.fuel!=='diesel'?o.fuel:'gasoline')], two=e.type==='2T', L=two?360:720, tdc=two?180:360;
  const B=e.bore/1000,S=e.stroke/1000,r=S/2,l=(e.rod||1.7*e.stroke)/1000,Ap=Math.PI/4*B*B,Vd=Ap*S,cr=o.cr||e.cr,Vc=Vd/(cr-1);
  const xpos=th=>r*(1-Math.cos(th))+l-Math.sqrt(l*l-(r*Math.sin(th))**2);
  const V=a=>Vc+Ap*xpos((a-tdc)*Math.PI/180);
  const dVda=a=>(V(a+0.25)-V(a-0.25))/0.5;
  const rpm=Math.max(400,o.rpm), w=rpm*2*Math.PI/60, Sp=2*S*rpm/60;
  const thr=Math.max(0.004,o.throttle);
  // diesel: no throttle plate, the pedal sets the fuel; air comes from the turbocharger
  const tb=(ci||e.turbo)?(o.boost!=null?o.boost:boostSteady(e,rpm,thr)):0;   // turbo boost, 0..1 of maximum
  const pman=ci?PA*(1+(e.turbo?e.turbo.boost:0)*tb):PA*(0.09+0.91*Math.pow(thr,0.8))/(1+0.35*(rpm/(e.redline*0.7))*(1-thr))*(1+(e.turbo?e.turbo.boost:0)*tb);
  const pexh=ci?PA*(1.03+0.08*Math.pow(rpm/e.redline,2)+0.85*(e.turbo?e.turbo.boost:0)*tb):PA*(1.03+0.15*Math.pow(rpm/e.redline,2)*(0.3+0.7*thr)+0.7*(e.turbo?e.turbo.boost:0)*tb);
  // breathing: fitted curve (asymmetric bell) or 2T expansion-chamber bell
  let v=o.ve||e.ve||{peak:0.95,rpm:e.pub?e.pub.Nmrpm:5000,wLo:3500,wHi:3000,low:0.6};
  const VV=e.valves?(o.cam&&CAMS[o.cam]&&!ci?{IVO:e.valves.IVO+CAMS[o.cam].dIVO,IVC:e.valves.IVC+CAMS[o.cam].dIVC,EVO:e.valves.EVO+CAMS[o.cam].dEVO,EVC:e.valves.EVC+CAMS[o.cam].dEVC}:e.valves):null;
  // camshaft profile: longer duration and more overlap move the breathing peak up the rev range and give up low-end
  const cam=(!two&&!ci&&o.cam)?CAMS[o.cam]:null;
  if(cam&&cam!==CAMS.stock)v={...v,peak:v.peak*cam.peak,rpm:v.rpm+cam.shift*e.redline,wLo:v.wLo*cam.widen,low:v.low*cam.low};
  const x=(rpm-v.rpm)/(rpm<v.rpm?v.wLo:v.wHi);
  let ve=v.low+(v.peak-v.low)*Math.exp(-x*x), qf=1;
  // overlap reversion: at low rpm and high vacuum, exhaust gas pushes back into the intake and steals charge
  if(cam&&cam.ovl>0)ve*=1-0.45*(cam.ovl/60)*Math.max(0,1-rpm/(0.5*e.redline))*Math.max(0,1-thr*1.2);
  if(ci){qf=ve; const xd=(rpm-0.55*e.redline)/(0.6*e.redline); ve=0.92-0.1*xd*xd;} // diesel: the fitted curve is the injection-pump fuel limit; breathing is a broad fixed curve
  if(two&&o.powerValve===false&&rpm<e.pipeRpm) ve*=0.8+0.2*Math.min(1,Math.max(0,(rpm-4000)/4000));
  const Tin=TIN-F.cool+((ci||e.turbo)?30*tb:0);   // compressor heating after the intercooler
  const mair=ve*pman*Vd/(Rg*Tin)*(1-F.vol);
  let lam=o.lambda||1, mfuel=mair/(F.AFR*lam);
  if(ci){const mMax=Math.min(mair/(F.AFR*(e.lamMin||1.4)),qf*mair/(F.AFR*(e.lamMin||1.4))); mfuel=mMax*(0.03+0.97*Math.min(3,thr)); lam=Math.min(25,mair/(F.AFR*mfuel));}
  const Tres=two?900:950;
  let xr;
  if(two){ // scavenging: poor delivery at low load/rpm leaves lots of residual gas
    const dr=Math.min(1.2,ve*pman/PA); xr=Math.min(0.6,Math.max(0.08,0.55-0.42*dr));
  } else {
    const ovl=(VV.IVO+VV.EVC);
    const mres=pexh*Vc/(Rg*Tres)*(1+0.0016*ovl*Math.max(0,pexh/pman-1)*(3000/rpm));
    xr=Math.min(0.32,mres/(mair+mfuel+mres));
  }
  const mres=xr/(1-xr)*(mair+mfuel), m=mair+mfuel+mres;
  const Tmix=(mair*Tin+mfuel*Tin+mres*Tres)/m;
  const lf=1+1.6*Math.max(0,lam-1.05)+0.8*Math.max(0,0.9-lam);
  let dur=(e.burn||45)*F.burn*lf*(1+1.4*xr)*Math.pow(rpm/6000,0.12);
  const spk0=Math.max(0,0.517*dur-8);   // CA50 ~8° ATDC (MBT)
  let spk=o.spark!=null?o.spark:spk0, durR=dur;
  // diesel: injection, ignition delay (Wolfer), then a fast premixed spike and a slow diffusion burn (Watson double Wiebe)
  let beta=0,dPre=7,dDif=50,idMs=0;
  if(ci){const ga=1.34, pT=pman*Math.pow(cr,ga)/1e5, TT=Tmix*Math.pow(cr,ga-1);
    idMs=0.44*Math.pow(pT,-1.19)*Math.exp(4650/TT); const idDeg=idMs*1e-3*6*rpm;
    const soi=o.soi!=null?o.soi:(e.soi||12)*(0.55+0.45*Math.min(1,thr))+1.5*rpm/1000;
    spk=soi-idDeg;                                 // start of combustion, degrees before TDC
    const phi=Math.min(1,1/lam); beta=Math.min(0.6,Math.max(0.04,1-0.926*Math.pow(phi,0.37)/Math.pow(Math.max(0.2,idMs),0.26)));
    dPre=6+0.5*idDeg; dDif=(40+50*phi)*Math.pow(rpm/2000,0.3); dur=dDif;}
  const xbF=(a,th0)=>{if(a<th0)return 0; if(!ci)return 1-Math.exp(-5*Math.pow(Math.min(1,(a-th0)/durR),3));
    const u=a-th0; return beta*(1-Math.exp(-5*Math.pow(Math.min(1,u/dPre),2.5)))+(1-beta)*(1-Math.exp(-5*Math.pow(Math.min(1,u/dDif),1.6)));};
  const Qtot=mfuel*F.LHV*F.eta*Math.min(1,lam);
  // port / valve timing in cycle degrees
  let IC,EO,IO,EC;
  if(two){EO=tdc+180-e.ports.EPO; EC=e.ports.EPO; IC=e.ports.TPO; IO=L-e.ports.TPO;} // transfers ~ intake
  else {IO=L-VV.IVO; IC=180+VV.IVC; EO=540-VV.EVO; EC=VV.EVC;}
  const run=(sp)=>{
    // a spark far from MBT lights a cooler, thinner charge (advanced) or a falling one (retarded): the burn is slower
    if(!ci)durR=dur*(1+(sp>spk0?0.008:0.004)*Math.abs(sp-spk0));
    const th0=tdc-sp, step=0.5; let a=IC, Vcur=V(a), T=Tmix, p=m*Rg*T/Vcur, Qw=0, knock=0, pIC=p;
    const tr=[]; let pmax=0,Tmax=0,aP=0,dpm=0;
    while(a<EO){
      const xb=xbF(a,th0), a2=a+step, xb2=xbF(a2,th0);
      const dQ=Qtot*(xb2-xb)*(T>2450?Math.max(0.35,1-(T-2450)/1400):1);
      const A=2*Ap*1.1+Math.PI*B*(Vcur-Vc)/Ap;
      const wg=2.28*Sp+(xb>0&&xb<0.999?0.00324*Vd*Tmix/(pIC*V(IC))*Math.max(0,p-pIC*Math.pow(V(IC)/Vcur,1.35)):0);
      const h=(e.htc||(ci?0.9:0.55))*3.26*Math.pow(B,-0.2)*Math.pow(p/1000,0.8)*Math.pow(T,-0.55)*Math.pow(Math.max(wg,0.5),0.8);
      const dQw=h*A*(T-TW)*(step/(6*rpm));
      const ga=gamma(T), cv=Rg/(ga-1), Vn=V(a2);
      const p0=p; T+=(dQ-dQw-p*(Vn-Vcur))/(m*cv); Vcur=Vn; p=m*Rg*T/Vcur; Qw+=dQw; a=a2; if(xb>0)dpm=Math.max(dpm,(p-p0)/step/1e5);
      if(!ci&&xb2<0.97&&a>IC+5){const Tu=Tmix*Math.pow(p/pIC,(ga-1)/ga);const tau=17.68e-3*Math.pow((F.ON+(e.knockBonus||0))/100,3.402)*Math.pow(p/PA,-1.7)*Math.exp(3800/Tu);knock+=(e.knockCal||1)*(step/(6*rpm))/tau;}
      if(p>pmax){pmax=p;aP=a;} if(T>Tmax)Tmax=T; tr.push([p,T]);
    }
    return {tr,pmax,Tmax,aP,knock,Qw,TEO:T,pEO:p,dpm};
  };
  let R_=run(spk), retard=0;
  if(o.knockControl!==false&&!ci&&F.ON<125&&pman>0.55*PA) while(R_.knock>0.85&&retard<25){retard+=2;R_=run(spk-retard);}
  spk-=retard;
  const pa=new Float32Array(L), Ta=new Float32Array(L), tau=(two?10:14)*Math.sqrt(rpm/6000), gEO=gamma(R_.TEO);
  for(let a=0;a<L;a++){let p,T;
    const inClosed=a>=IC&&a<EO;
    if(inClosed){const k=Math.min(R_.tr.length-1,Math.max(0,Math.round((a-IC)/0.5)));p=R_.tr[k][0];T=R_.tr[k][1];}
    else if(a>=EO){p=pexh+(R_.pEO-pexh)*Math.exp(-(a-EO)/tau);T=R_.TEO*Math.pow(p/R_.pEO,(gEO-1)/gEO);if(a>=IO){const f=(a-IO)/(L-IO);p=p*(1-f)+(two?pexh:pman)*f;}}
    else {p=two?pexh*0.98:pman*(1-0.05*Math.sin(Math.PI*Math.min(1,a/180))*(rpm/9000)); T=Tmix; if(a<EC&&!two){const f=a/EC;p=pexh*(1-f)+p*f;}}
    pa[a]=p;Ta[a]=T;}
  let W=0; const tq=new Float32Array(L);
  for(let a=0;a<L;a++){const dv=dVda(a+0.5);W+=pa[a]*dv;tq[a]=(pa[a]-PA)*dv*180/Math.PI;}
  // two-stroke at light load: heavy residual gas makes some cycles miss (four-stroking), which costs torque
  const miss=two?Math.min(0.4,Math.max(0,(xr-0.3)*1.8)):0;
  const imep=W/Vd*(1-miss), pmaxBar=R_.pmax/1e5;
  let fmep=(0.35+0.045*Sp+0.0012*Sp*Sp+0.003*pmaxBar)*1e5*(two?0.75:1);
  const bmep=imep-fmep, nr=two?1:2;
  const torque=bmep*Vd*e.cyl/(2*Math.PI*nr), power=torque*w;
  const shortCircuit=two?0.25:0; // carburetted 2T: fresh mixture lost out of the exhaust during scavenging
  const fuelFlow=mfuel/(1-shortCircuit)*e.cyl*rpm/60/nr;
  const EGT=R_.TEO*Math.pow(pexh/R_.pEO,(gEO-1)/gEO)*1.04;
  // measured at the header: at light load the small gas flow loses more of its heat in the port and manifold
  const flowLoad=Math.min(1,ve*pman/PA), EGTm=ci?EGT:TW+(EGT-TW)*(1-0.04-0.5*Math.pow(1-flowLoad,1.2));
  return {type:e.type,L,tdc,g:{Vd,R:r,e:0,b:B},pa,Ta,tq,V,IC,EO,IO,EC,pman,pexh,ve,xr,dur,spark:spk,retard,knock:R_.knock,
    pmax:R_.pmax,Tmax:R_.Tmax,aPmax:R_.aP,imep,fmep,bmep,torque,power,fuelFlow,effInd:W/(mfuel*F.LHV),effBrake:Math.max(0,bmep*Vd*(1-shortCircuit)/(mfuel*F.LHV)),
    EGT:EGTm,bsfc:power>0?fuelFlow/power*3.6e9:NaN,Qw:R_.Qw,Qtot,mair,mfuel,Vmin:Vc,diesel:ci,boost:tb,lam,dpdmax:R_.dpm,beta,idMs};
}
// One entry point for every engine. Rotary results gain the same descriptive fields as piston results.
function engineCycle(e,o){
  if(e.type==='rotary'){
    const c=cycle({cc:o.cc||e.cc,rotors:o.rotors||e.rotors,cr:o.cr||e.cr,port:o.port||e.port,fuel:o.fuel||'gasoline',lambda:o.lambda||1,rpm:o.rpm,throttle:o.throttle,veOverride:o.ve||e.ve,spark:o.spark,knockControl:o.knockControl});
    c.type='rotary';c.L=1080;c.tdc=540;return c;
  }
  // turbo petrol: the ECU trims boost (wastegate) so torque does not pass its limit: the flat torque plateau
  if(e.turbo&&!e.diesel&&e.turbo.tqLim&&!o.noTqLim){let c=pistonCycle(e,o);const lim=e.turbo.tqLim;
    if(c.torque>lim&&c.boost>0){let b0=0,b1=c.boost,t1=c.torque,t0=pistonCycle(e,{...o,boost:0}).torque;
      if(t0>=lim)return pistonCycle(e,{...o,boost:0});
      for(let k=0;k<4;k++){const b=b0+(b1-b0)*(lim-t0)/Math.max(1e-6,t1-t0);c=pistonCycle(e,{...o,boost:Math.max(0,Math.min(1,b))});
        if(Math.abs(c.torque-lim)<1)break; if(c.torque>lim){b1=b;t1=c.torque;}else{b0=b;t0=c.torque;}}}
    return c;}
  return pistonCycle(e,o);
}

// Engine library. Published figures (pub) are the calibration targets; ve is fitted to them.
// Firing offsets are crank degrees within one cycle (720 four-stroke, 360 two-stroke); banks map cylinders to exhaust pipes.
const ENGINES={
 passat:{di:true,group:'Cars',name:'Volkswagen Passat 206TSI R-Line (2017) — EA888 2.0 turbo four',type:'4T',layout:'inline',bankAngle:0,cyl:4,bore:82.5,stroke:92.8,rod:144,cr:9.3,
  turbo:{boost:1.3,rpm0:1250,rpm1:1750,tqLim:352,fall:4800,fallW:3800,lag:0.3},pub:{kW:206,kWrpm:6000,Nm:350,Nmrpm:3500,flat:[1700,0.97]},idle:720,redline:6800,cut:6800,
  valves:{IVO:18,IVC:46,EVO:44,EVC:14},burn:42,knockBonus:6,
  fire:[0,540,180,360],bank:[0,0,0,0], // firing order 1-3-4-2
  exhaust:{popK:0.02,banks:[{L:3.2,pan:0,hdr:0}],muf:'stock',intake:0.7,mech:0.5,bov:1},
  veh:{trans:'dct',transAmp:1,shiftT:0.1,drive:'AWD',wr:0.4,mu:1.1,mass:1650,gears:[3.40,2.75,1.77,1.18,0.86,0.69],final:3.45,rw:0.335,cda:0.29*2.2,grip:1.25,src:'approximate 6-speed DSG, 4MOTION'},
  note:'Direct-injection turbo four from the Golf R: flat 350 N·m from 1700 rpm, a muted four-cylinder thrum, turbo whoosh and a soft diverter-valve sigh when you lift.'},
 vy:{group:'Cars',name:'Holden VY Berlina (2002) — 3.8 Ecotec V6',type:'4T',layout:'V',bankAngle:90,cyl:6,bore:96.5,stroke:86.4,rod:145,cr:9.4,
  pub:{kW:152,kWrpm:5200,Nm:305,Nmrpm:3600},idle:700,redline:5600,cut:5700,
  valves:{IVO:8,IVC:52,EVO:52,EVC:10},burn:50,knockBonus:0,
  fire:[0,600,480,360,240,120],bank:[0,1,0,1,0,1], // split-pin crank, even 120° firing, order 1-6-5-4-3-2; odd cylinders on one bank
  exhaust:{trim:0.55,popK:0.05,banks:[{L:3.3,pan:0,hdr:0},{L:3.3,pan:0.05,hdr:0.55}],muf:'stock',intake:0.6,mech:0.8,xover:0.55},
  veh:{trans:'auto',transAmp:1.5,drive:'RWD',wr:0.48,mu:0.95,mass:1580,gears:[3.06,1.63,1.00,0.70],final:3.08,rw:0.33,cda:0.30*2.2,src:'4L60-E 4-speed auto ratios, treated as a manual'},
  note:'GM’s pushrod 3800 (Buick-designed), 90° with a split-pin crank so it fires evenly: the familiar smooth, droning Commodore V6.'},
 huracan:{di:true,group:'Cars',name:'Lamborghini Huracán LP610-4 / Audi R8 V10 — 5.2 FSI V10',type:'4T',layout:'V',bankAngle:90,cyl:10,bore:84.5,stroke:92.8,rod:154,cr:12.7,
  pub:{kW:449,kWrpm:8250,Nm:560,Nmrpm:6500},idle:950,redline:8500,cut:8700,valves:{IVO:30,IVC:58,EVO:54,EVC:24},burn:42,knockBonus:6,
  fire:[0,288,432,576,144,90,378,522,666,234],bank:[0,0,0,0,0,1,1,1,1,1], // shared crankpins: firing 90°, 54°, 90°, 54°… order 1-6-5-10-2-7-3-8-4-9
  exhaust:{popK:0.6,iGain:1.0,iRunHz:390,banks:[{L:2.0,pan:-0.35,hdr:0},{L:2.0,pan:0.35,hdr:0.1}],muf:'stock',intake:1,mech:0.8,xover:0.45,mufs:[['stock','Stock'],['sport','Sport valves open'],['gintani','Gintani-style']]},
  veh:{trans:'dct',transAmp:1,shiftT:0.06,drive:'AWD',wr:0.58,mu:1.25,mass:1553,gears:[3.13,2.59,1.96,1.57,1.24,1.03,0.84],final:3.36,rw:0.345,cda:0.33*1.9,grip:1.3,src:'approximate 7-speed DCT, AWD'},
  note:'Odd-firing V10: each bank fires evenly, but the two banks are 90° then 54° apart. Merged, that gives the hard, rasping V10 shriek.'},
 aventador:{group:'Cars',name:'Lamborghini Aventador LP700-4 — 6.5 V12',type:'4T',layout:'V',bankAngle:60,cyl:12,bore:95,stroke:76.4,rod:152,cr:11.8,
  pub:{kW:515,kWrpm:8250,Nm:690,Nmrpm:5500},idle:950,redline:8500,cut:8700,valves:{IVO:32,IVC:60,EVO:56,EVC:26},burn:42,knockBonus:6,
  fire:[0,240,480,120,600,360,420,660,180,540,300,60],bank:[0,0,0,0,0,0,1,1,1,1,1,1], // even 60°, order 1-12-4-9-2-11-6-7-3-10-5-8
  exhaust:{popK:0.7,iGain:1.0,iRunHz:360,banks:[{L:2.1,pan:-0.35,hdr:0},{L:2.1,pan:0.35,hdr:0.1}],muf:'stock',intake:1,mech:0.8,xover:0.3,mufs:[['stock','Stock'],['sport','Sport valves open'],['gintani','Gintani-style']]},
  veh:{trans:'manual',transAmp:1.2,shiftT:0.1,drive:'AWD',wr:0.57,mu:1.25,mass:1575,gears:[3.91,2.44,1.81,1.46,1.19,0.97,0.84],final:2.86,rw:0.35,cda:0.36*2.0,grip:1.3,src:'approximate 7-speed ISR, AWD'},
  note:'60° V12, even firing every 60°: a smooth, layered howl that hardens into a scream above 7000 rpm.'},
 rs3:{di:true,group:'Cars',name:'Audi RS3 (2017) — 2.5 TFSI turbo five',type:'4T',layout:'inline',bankAngle:0,cyl:5,bore:82.5,stroke:92.8,rod:144,cr:10.0,
  turbo:{boost:1.4,rpm0:1300,rpm1:1800,tqLim:482,fall:6000,fallW:3500,lag:0.6},pub:{kW:294,kWrpm:6500,Nm:480,Nmrpm:3500,flat:[1800,0.97]},idle:750,redline:7000,cut:7100,
  valves:{IVO:20,IVC:48,EVO:46,EVC:16},burn:42,knockBonus:6,
  fire:[0,144,576,288,432],bank:[0,0,0,0,0], // inline five, order 1-2-4-5-3, every 144°
  exhaust:{popK:0.5,banks:[{L:3.0,pan:0,hdr:0}],muf:'sport',intake:0.7,mech:0.5,bov:1},
  veh:{trans:'dct',transAmp:1,shiftT:0.08,drive:'AWD',wr:0.4,mu:1.15,mass:1510,gears:[3.56,2.53,1.68,1.14,0.86,0.69,0.56],final:4.47,rw:0.33,cda:0.32*2.2,grip:1.3,src:'approximate 7-speed DCT, quattro'},
  note:'The Audi five: firing every 144° gives the 2.5-order warble, the old Group B quattro sound, with turbo whoosh on top.'},
 sti:{group:'Cars',name:'Subaru Impreza WRX STI (2006) — EJ257 2.5 turbo boxer four',type:'4T',layout:'flat',bankAngle:180,cyl:4,bore:99.5,stroke:79,rod:130.5,cr:8.2,
  turbo:{boost:1.0,rpm0:2500,rpm1:3900,lag:0.5},
  pub:{kW:223.7,kWrpm:6000,Nm:406.75,Nmrpm:4000},idle:800,redline:7000,cut:7200,valves:{IVO:20,IVC:52,EVO:50,EVC:16},burn:50,
  fire:[0,180,360,540],bank:[0,0,1,1], // firing order 1-3-2-4: the right-hand pair (1, 3), then the left-hand pair (2, 4)
  // unequal-length headers: the right-hand runners cross under the engine to the turbo, so their pulses arrive late and bunched: the boxer rumble
  exhaust:{popK:0.08,banks:[{L:2.6,pan:-0.05,hdr:1.3,g:0.72},{L:2.6,pan:0.05,hdr:0}],xover:0,muf:'stock',intake:0.8,mech:0.9,mufs:[['stock','Stock'],['sport','Cat-back'],['race','Straight pipe']]},
  veh:{drive:'AWD',wr:0.42,mu:1.1,mass:1495,gears:[3.636,2.375,1.761,1.346,0.971,0.756],final:3.90,rw:0.32,cda:0.33*2.1,src:'6-speed manual, DCCD all-wheel drive'},
  note:'A flat-four with unequal-length headers: one pair of pulses arrives late at the turbo, so the exhaust lopes and burbles instead of buzzing. Big single turbo, so boost arrives late.'},
 vr5:{group:'Cars',name:'Volkswagen VR5 (2.3 20V) — 15° narrow-angle five',type:'4T',layout:'V',bankAngle:15,cyl:5,bore:81,stroke:90.2,rod:164,cr:10.8,
  pub:{kW:125,kWrpm:6200,Nm:220,Nmrpm:3300},idle:750,redline:6500,cut:6600,valves:{IVO:14,IVC:46,EVO:44,EVC:12},burn:46,knockBonus:2,
  fire:[0,144,576,288,432],bank:[0,1,0,1,0], // order 1-2-4-5-3 like an inline five; 1-3-5 on one bank, 2-4 on the other, one head
  exhaust:{banks:[{L:3.1,pan:0,hdr:0}],muf:'stock',intake:0.6,mech:0.7},
  veh:{drive:'FWD',wr:0.38,mu:1.0,mass:1350,gears:[3.78,2.12,1.36,1.03,0.86],final:3.94,rw:0.315,cda:0.31*2.1,src:'approximate 5-speed manual'},
  note:'Two staggered banks only 15° apart under one head: it fires like an inline five, so it has the five-cylinder warble in a very short block.'},
 jz2:{group:'Cars',name:'Toyota Supra RZ (JZA80) — 2JZ-GTE twin-turbo six',type:'4T',layout:'inline',bankAngle:0,cyl:6,bore:86,stroke:86,rod:142,cr:8.5,
  turbo:{boost:0.8,rpm0:1700,rpm1:3300,lag:0.55},pub:{kW:206,kWrpm:5600,Nm:451,Nmrpm:3600},idle:750,redline:6800,cut:7000,
  valves:{IVO:12,IVC:52,EVO:50,EVC:10},burn:44,knockBonus:2,
  fire:[0,480,240,600,120,360],bank:[0,0,0,0,0,0], // firing order 1-5-3-6-2-4
  exhaust:{popK:0.25,banks:[{L:3.4,pan:0,hdr:0}],muf:'stock',intake:0.7,mech:0.6,bov:1},
  veh:{drive:'RWD',wr:0.47,mu:1.05,mass:1510,gears:[3.827,2.360,1.685,1.312,1.000,0.793],final:3.266,rw:0.326,cda:0.31*1.95,src:'Getrag V160 6-speed'},
  note:'Iron-block straight six with sequential twin turbos: silky, even 120° firing, then the turbo whoosh as the second turbo comes in.'},
 lfa:{group:'Cars',name:'Lexus LFA — 1LR-GUE 4.8 V10',type:'4T',layout:'V',bankAngle:72,cyl:10,bore:88,stroke:79,rod:133,cr:12.0,
  pub:{kW:412,kWrpm:8700,Nm:480,Nmrpm:6800,flat:[3700,0.9]},idle:900,redline:9000,cut:9500,valves:{IVO:30,IVC:62,EVO:58,EVC:28},burn:44,knockBonus:6,
  fire:[0,72,144,216,288,360,432,504,576,648],bank:[0,1,0,1,0,1,0,1,0,1],
  exhaust:{popK:0.5,iGain:1.25,iRunHz:420,banks:[{L:2.6,pan:-0.35,hdr:0},{L:2.6,pan:0.35,hdr:0.15}],muf:'sport',intake:1.0,mech:0.8},
  veh:{trans:'manual',transAmp:1.1,shiftT:0.15,drive:'RWD',wr:0.52,mu:1.2,mass:1480,gears:[3.231,2.188,1.609,1.233,0.970,0.795],final:3.587,rw:0.35,cda:0.31*1.95,src:'LFA brochure ratios'},
  note:'Even-firing 72° V10, ten individual throttle bodies, Yamaha-tuned induction sound.'},
 f812:{di:true,group:'Cars',name:'Ferrari 812 Superfast — F140 GA 6.5 V12',type:'4T',layout:'V',bankAngle:65,cyl:12,bore:94,stroke:78,rod:136,cr:13.6,
  pub:{kW:588,kWrpm:8500,Nm:718,Nmrpm:7000,flat:[3500,0.8]},idle:850,redline:8900,cut:8900,valves:{IVO:32,IVC:64,EVO:60,EVC:30},burn:42,knockBonus:9,
  fire:[0,60,120,180,240,300,360,420,480,540,600,660],bank:[0,1,0,1,0,1,0,1,0,1,0,1],
  exhaust:{popK:0.5,iGain:0.83,iRunHz:400,banks:[{L:3.0,pan:-0.4,hdr:0},{L:3.0,pan:0.4,hdr:0.1}],muf:'sport',intake:0.7,mech:0.7},
  veh:{trans:'dct',transAmp:0.9,shiftT:0.06,drive:'RWD',wr:0.53,mu:1.2,mass:1630,gears:[3.08,2.19,1.63,1.29,1.03,0.84,0.69],final:4.74,rw:0.355,cda:0.32*2.0,src:'approximate'},
  note:'65° V12 firing every 60°: the smoothest, densest harmonic series of any layout here.'},
 f458:{di:true,group:'Cars',name:'Ferrari 458 Italia — F136 F 4.5 flat-plane V8',type:'4T',layout:'V',bankAngle:90,cyl:8,bore:94,stroke:81,rod:139,cr:12.5,
  pub:{kW:419,kWrpm:9000,Nm:540,Nmrpm:6000,flat:[3250,0.8]},idle:900,redline:9000,cut:9000,valves:{IVO:30,IVC:62,EVO:58,EVC:28},burn:44,knockBonus:6,
  fire:[0,540,180,360,90,630,270,450],bank:[0,0,0,0,1,1,1,1], // firing order 1-5-3-7-4-8-2-6, cylinders 1-4 bank A
  exhaust:{popK:0.5,iGain:0.38,iRunHz:380,banks:[{L:2.4,pan:-0.3,hdr:0},{L:2.4,pan:0.3,hdr:0.05}],muf:'sport',intake:0.7,mech:0.7},
  veh:{trans:'dct',transAmp:0.9,shiftT:0.06,drive:'RWD',wr:0.58,mu:1.2,mass:1485,gears:[3.08,2.19,1.63,1.29,1.03,0.84,0.69],final:5.1,rw:0.345,cda:0.33*1.95,src:'approximate'},
  note:'Flat-plane crank: each bank fires evenly every 180°, so the V8 screams instead of burbling.'},
 coyote:{group:'Cars',name:'Ford Mustang GT — Coyote Gen 3 5.0 cross-plane V8',type:'4T',layout:'V',bankAngle:90,cyl:8,bore:93,stroke:92.7,rod:150.7,cr:12.0,
  pub:{kW:343,kWrpm:7000,Nm:569,Nmrpm:4600},idle:700,redline:7500,cut:7500,valves:{IVO:18,IVC:58,EVO:56,EVC:16},burn:48,knockBonus:5,
  // firing order 1-5-4-8-6-3-7-2 at 90° intervals; Ford numbering: 1-4 right bank, 5-8 left bank
  fire:[0,630,450,180,90,360,540,270],bank:[0,0,0,0,1,1,1,1],
  exhaust:{popK:0.35,banks:[{L:3.4,pan:-0.7,hdr:0},{L:3.8,pan:0.7,hdr:0.35}],muf:'stock',intake:0.4,mech:0.6,xover:0.15},
  veh:{drive:'RWD',wr:0.47,mu:1.05,mass:1720,gears:[3.66,2.43,1.69,1.32,1.00,0.65],final:3.73,rw:0.34,cda:0.35*2.2,grip:0.9,src:'MT82 6-speed'},
  note:'Cross-plane crank: each bank fires unevenly (180-270-180-90°). Separate pipes keep that unevenness: the V8 burble.'},
 gt3:{di:true,group:'Cars',name:'Porsche 911 GT3 (992) — 4.0 flat-six',type:'4T',layout:'flat',bankAngle:180,cyl:6,bore:102,stroke:81.5,rod:136,cr:13.3,
  pub:{kW:375,kWrpm:8400,Nm:470,Nmrpm:6100},idle:850,redline:9000,cut:9000,valves:{IVO:28,IVC:60,EVO:56,EVC:26},burn:44,knockBonus:7,
  fire:[0,240,480,360,600,120],bank:[0,0,0,1,1,1], // firing order 1-6-2-4-3-5; cylinders 1-3 one bank
  exhaust:{popK:0.4,banks:[{L:2.0,pan:-0.15,hdr:0},{L:2.0,pan:0.15,hdr:0.05}],muf:'sport',intake:0.9,mech:0.9,xover:0.4},
  veh:{trans:'dct',transAmp:1,shiftT:0.06,drive:'RWD',wr:0.61,mu:1.25,mass:1418,gears:[3.75,2.38,1.72,1.34,1.11,0.96,0.84],final:4.5,rw:0.36,cda:0.33*1.95,src:'approximate'},
  note:'Boxer six with individual throttle bodies: smooth third-order note and a metallic intake rasp.'},
 s2000:{group:'Cars',name:'Honda S2000 (JDM) — F20C 2.0 inline-four',type:'4T',layout:'inline',bankAngle:0,cyl:4,bore:87,stroke:84,rod:153,cr:11.7,
  pub:{kW:184,kWrpm:8300,Nm:218,Nmrpm:7500},idle:850,redline:9000,cut:9000,valves:{IVO:26,IVC:58,EVO:54,EVC:24},burn:46,knockBonus:2,
  fire:[0,540,180,360],bank:[0,0,0,0], // firing order 1-3-4-2
  exhaust:{banks:[{L:2.8,pan:0,hdr:0}],muf:'stock',intake:0.8,mech:1.0},
  veh:{drive:'RWD',wr:0.5,mu:1.05,mass:1260,gears:[3.133,2.045,1.481,1.161,0.971,0.811],final:4.10,rw:0.315,cda:0.33*1.8,src:'S2000 6-speed'},
  note:'Four cylinders, 9000 rpm and VTEC: the second-order note climbs into a high howl.'},
 r26b:{group:'Cars',name:'Mazda 787B — R26B 4-rotor',type:'rotary',rotors:4,cc:654,port:'peripheral',cr:10.0,
  pub:{kW:515,kWrpm:9000,Nm:608,Nmrpm:6500},idle:1400,redline:9500,cut:9500,
  exhaust:{banks:[{L:1.4,pan:0,hdr:0}],muf:'race',intake:0.6,mech:0.6},
  veh:{trans:'straight',transAmp:1.3,drive:'RWD',wr:0.58,mu:1.7,mass:905,gears:[2.5,1.8,1.4,1.15,0.95],final:3.75,rw:0.355,cda:0.38*1.8,src:'approximate'},
  note:'Four rotors fire every 90° through a single straight-through pipe: the Le Mans shriek.'},
 rx7:{group:'Cars',name:'Mazda RX-7 — 13B 2-rotor (side port)',type:'rotary',rotors:2,cc:654,port:'side',cr:9.7,
  pub:null,idle:900,redline:9000,cut:9000,
  exhaust:{banks:[{L:2.2,pan:0,hdr:0}],muf:'stock',intake:1,mech:1},
  veh:{drive:'RWD',wr:0.5,mu:1.0,mass:1300,gears:[3.483,2.015,1.391,1.000,0.719],final:4.1,rw:0.31,cda:0.29*1.85,src:'RX-7 (FD)'},
  note:'The original simulator engine, with its adjustable ports, rotors and size.'},
 yz250:{group:'Motorcycles',name:'Yamaha YZ250 — 249 cc two-stroke single',type:'2T',layout:'single',cyl:1,bore:66.4,stroke:72,rod:125,cr:9.8,
  pub:{kW:35,kWrpm:8800,Nm:41.5,Nmrpm:7500},idle:1600,redline:9500,cut:10000,
  ports:{EPO:86,TPO:62},pipeRpm:8200,burn:40,knockBonus:4,fire:[0],bank:[0],
  exhaust:{banks:[{L:1.15,pan:0,hdr:0}],muf:'silencer',intake:0.5,mech:0.5,pipe:true},
  veh:{mass:103+75,gears:[2.13,1.73,1.43,1.22,1.05],final:3.0*3.43,rw:0.33,cda:0.6,src:'approximate',bike:true},
  note:'Reed-valve two-stroke with YPVS power valve and a tuned expansion chamber: ring-ding idle, savage mid-range hit.'},
 // ---------- motorcycles ----------
 r1:{name:'Yamaha YZF-R1 — 998 cc crossplane inline-four',type:'4T',layout:'inline',bankAngle:0,cyl:4,bore:79,stroke:50.9,rod:102,cr:13.0,group:'Motorcycles',
  pub:{kW:147,kWrpm:13500,Nm:112.4,Nmrpm:11500},idle:1250,redline:14000,cut:14000,valves:{IVO:38,IVC:66,EVO:62,EVC:32},burn:40,knockBonus:6,
  fire:[0,450,270,540],bank:[0,0,0,0], // crossplane crank: 270-180-90-180, firing order 1-3-2-4
  exhaust:{banks:[{L:1.7,pan:0,hdr:0}],muf:'sport',intake:0.9,mech:1.0,idleBody:0.9},
  veh:{mass:201+75,gears:[2.600,2.176,1.842,1.578,1.380,1.250],final:1.634*2.5625,rw:0.31,cda:0.33,src:'approximate',bike:true},
  note:'Crossplane crank: uneven 270-180-90-180° firing, so the four sounds like a V4 — a deep, gravelly howl.'},
 cbr250:{name:'Honda CBR250RR (MC22) — 249 cc inline-four',type:'4T',layout:'inline',bankAngle:0,cyl:4,bore:48.5,stroke:33.8,rod:75,cr:11.5,group:'Motorcycles',
  pub:{kW:33,kWrpm:15000,Nm:25,Nmrpm:12000},idle:1600,redline:19000,cut:19000,valves:{IVO:30,IVC:60,EVO:56,EVC:26},burn:34,knockBonus:4,
  fire:[0,180,540,360],bank:[0,0,0,0], // flat-plane crank, firing order 1-2-4-3
  exhaust:{banks:[{L:1.45,pan:0,hdr:0}],muf:'sport',intake:0.9,mech:1.1,whine:9,whineOrd:14}, // gear-driven cams: the MC22's famous whine
  veh:{mass:143+75,gears:[2.733,2.000,1.590,1.333,1.153,1.035],final:2.966*3.214,rw:0.29,cda:0.35,src:'approximate',bike:true},
  note:'A quarter-litre four that revs to 19 000 rpm, with gear-driven cams: a shrieking, F1-like wail over the whine of the cam gears.'},
 cbr600:{name:'Honda CBR600RR — 599 cc inline-four',type:'4T',layout:'inline',bankAngle:0,cyl:4,bore:67,stroke:42.5,rod:90,cr:12.2,group:'Motorcycles',
  pub:{kW:88,kWrpm:13500,Nm:66,Nmrpm:11250},idle:1300,redline:15000,cut:15000,valves:{IVO:36,IVC:64,EVO:60,EVC:30},burn:38,knockBonus:4,
  fire:[0,180,540,360],bank:[0,0,0,0], // flat-plane crank, firing order 1-2-4-3, every 180°
  exhaust:{banks:[{L:1.6,pan:0,hdr:0}],muf:'sport',intake:0.9,mech:1.0},
  veh:{mass:186+75,gears:[2.666,1.937,1.611,1.409,1.260,1.166],final:2.111*2.625,rw:0.305,cda:0.32,src:'approximate',bike:true},
  note:'Flat-plane supersport four, even firing to 15 000 rpm: the classic high-pitched scream.'},
 pani:{name:'Ducati 1299 Panigale — 1285 cc Superquadro L-twin',type:'4T',layout:'V',bankAngle:90,cyl:2,bore:116,stroke:60.8,rod:124,cr:12.6,group:'Motorcycles',
  pub:{kW:151,kWrpm:10500,Nm:144.6,Nmrpm:8750},idle:1300,redline:11500,cut:11500,valves:{IVO:40,IVC:70,EVO:66,EVC:34},burn:46,knockBonus:6,
  fire:[0,270],bank:[0,1], // 90° L-twin: fires 270° then 450°
  exhaust:{banks:[{L:1.5,pan:0,hdr:0}],muf:'sport',intake:0.9,mech:1.4},
  veh:{mass:190+75,gears:[2.467,1.765,1.421,1.200,1.045,0.957],final:1.77*2.533,rw:0.31,cda:0.33,src:'approximate',bike:true},
  note:'Huge 116 mm bores and a 270-450° firing gap: a deep, thumping bark, plus the dry-clutch and desmo-valve rattle.'},
 pv4:{name:'Ducati Panigale V4 — 1103 cc Desmosedici Stradale 90° V4',type:'4T',layout:'V',bankAngle:90,cyl:4,bore:81,stroke:53.5,rod:101.8,cr:14.0,group:'Motorcycles',
  pub:{kW:158.9,kWrpm:13500,Nm:121,Nmrpm:11250},idle:1200,redline:14500,cut:14900,valves:{IVO:38,IVC:66,EVO:62,EVC:32},burn:42,knockBonus:6,
  fire:[0,90,290,380],bank:[0,1,0,1], // 'Twin Pulse': the two left-hand cylinders fire 90° apart, then the two right-hand ones; crank pins offset 70°
  exhaust:{popK:0.9,banks:[{L:1.3,pan:-0.12,hdr:0},{L:1.3,pan:0.12,hdr:0.18}],xover:0.6,muf:'sport',intake:0.9,mech:1.2,idleBody:0.6,mufs:[['sport','Stock'],['race','Akrapovič race']]},
  veh:{mass:187+75,gears:[2.714,2.118,1.737,1.524,1.364,1.250],final:1.80*2.5625,rw:0.31,cda:0.30,trans:'bike',transAmp:1.2,shiftT:0.05,src:'6-speed, straight-cut primary 1.80, quickshifter',bike:true},
  note:'A MotoGP-style 90° V4 with a counter-rotating crank. The Twin Pulse firing order (0°, 90°, 290°, 380°) makes it sound like a big twin at low revs and a race bike at the top.'},
 m8:{name:'Harley-Davidson Milwaukee-Eight 107 — 1746 cc 45° V-twin',type:'4T',layout:'V',bankAngle:45,cyl:2,bore:100,stroke:111.1,rod:165,cr:10.0,group:'Motorcycles',
  pub:{kW:67,kWrpm:5000,Nm:145,Nmrpm:3250},idle:850,redline:5500,cut:5600,valves:{IVO:14,IVC:46,EVO:50,EVC:10},burn:52,knockBonus:2,
  fire:[0,315],bank:[0,1], // single crankpin: 315° then 405° — the 'potato-potato' idle
  exhaust:{popK:0.6,banks:[{L:1.8,pan:-0.25,hdr:0},{L:1.9,pan:0.25,hdr:0.2}],muf:'stock',intake:0.5,mech:0.9,xover:0.3},
  veh:{mass:380+75,gears:[3.34,2.31,1.72,1.39,1.18,1.00],final:3.4,rw:0.33,cda:0.6,src:'approximate',bike:true},
  note:'Both rods on one crankpin: firing 315° then 405°. At a slow idle you hear the famous uneven lope.'},
 st765:{name:'Triumph Street Triple 765 — 765 cc inline-triple',type:'4T',layout:'inline',bankAngle:0,cyl:3,bore:78,stroke:53.4,rod:105,cr:12.9,group:'Motorcycles',
  pub:{kW:95,kWrpm:11750,Nm:80,Nmrpm:9350},idle:1200,redline:12650,cut:12650,valves:{IVO:34,IVC:62,EVO:58,EVC:28},burn:42,knockBonus:4,
  fire:[0,240,480],bank:[0,0,0], // 120° crank, fires every 240°
  exhaust:{banks:[{L:1.6,pan:0,hdr:0}],muf:'sport',intake:1.0,mech:0.9},
  veh:{mass:166+75,gears:[2.73,2.00,1.65,1.42,1.26,1.15],final:1.82*2.875,rw:0.305,cda:0.4,src:'approximate',bike:true},
  note:'Three cylinders firing every 240°: a 1.5-order growl at low rpm and the triple’s intake howl up high.'},
 ktm450:{name:'KTM 450 SX-F — 450 cc four-stroke single',type:'4T',layout:'single',bankAngle:0,cyl:1,bore:95,stroke:63.4,rod:110,cr:13.0,group:'Motorcycles',
  pub:{kW:46,kWrpm:9500,Nm:52,Nmrpm:7500},idle:1800,redline:11500,cut:11800,valves:{IVO:40,IVC:68,EVO:64,EVC:34},burn:44,knockBonus:4,
  fire:[0],bank:[0],
  exhaust:{banks:[{L:1.25,pan:0,hdr:0}],muf:'mx4',body:0.75,intake:0.6,mech:0.6,mufs:[['mx4','Stock silencer'],['sport','Slip-on'],['race','Straight-through']]},
  veh:{mass:103+75,gears:[2.14,1.75,1.44,1.22,1.05],final:2.7*3.69,rw:0.33,cda:0.6,src:'approximate',bike:true},
  note:'One big cylinder firing every other turn: the deep motocross four-stroke thump.'},
 ktm125:{name:'KTM 125 SX — 125 cc two-stroke single',type:'2T',layout:'single',cyl:1,bore:54,stroke:54.5,rod:110,cr:10.5,group:'Motorcycles',
  pub:{kW:27,kWrpm:11500,Nm:23,Nmrpm:10500},idle:1900,redline:12500,cut:13000,
  ports:{EPO:98,TPO:65},pipeRpm:10500,burn:38,knockBonus:4,fire:[0],bank:[0],
  exhaust:{banks:[{L:0.95,pan:0,hdr:0}],muf:'silencer',intake:0.5,mech:0.4,pipe:true},
  veh:{mass:88+75,gears:[2.14,1.75,1.44,1.22,1.05],final:3.1*3.69,rw:0.32,cda:0.6,src:'approximate',bike:true},
  note:'Tiny, high-revving two-stroke with a short, sharp expansion chamber: the angry 12 000 rpm ring-ding.'},
 // ---------- diesels ----------
 cummins:{name:'Cummins 6BT 5.9 12-valve — turbo-diesel inline-six',type:'4T',layout:'inline',bankAngle:0,cyl:6,bore:102,stroke:120,rod:192,cr:17.5,group:'Diesels',
  diesel:true,turbo:{boost:1.35,rpm0:1000,rpm1:1900,lag:0.7},lamMin:1.35,soi:13,pLimit:200,jake:true,
  pub:{kW:119,kWrpm:2500,Nm:542,Nmrpm:1600},idle:750,redline:2800,cut:2900,valves:{IVO:16,IVC:40,EVO:56,EVC:14},burn:60,
  fire:[0,480,240,600,120,360],bank:[0,0,0,0,0,0], // firing order 1-5-3-6-2-4
  exhaust:{clatF:0.26,clatQ:2.6,clatDec:6,clatInj:0.35,mechF:0.55,banks:[{L:3.6,pan:0,hdr:0}],muf:'stock',intake:0.4,mech:0.8},
  veh:{trans:'truck',transAmp:1.3,drive:'RWD',wr:0.42,mu:0.9,mass:2600,gears:[5.61,3.04,1.67,1.00,0.75],final:3.54,rw:0.40,cda:1.15,src:'NV4500 5-speed (Dodge Ram 2500)'},
  note:'Mechanical injection pump and no pilot injection: the classic Cummins clatter and turbo whistle.'},
 lc70:{name:'Toyota LandCruiser 70 — 1VD-FTV 4.5 turbo-diesel V8',type:'4T',layout:'V',bankAngle:90,cyl:8,bore:86,stroke:96,rod:158,cr:16.8,group:'Diesels',
  diesel:true,turbo:{boost:1.0,rpm0:900,rpm1:1500,lag:0.5},lamMin:1.3,soi:6,pLimit:190,
  pub:{kW:151,kWrpm:3400,Nm:430,Nmrpm:2000,flat:[1300,0.85]},idle:650,redline:3800,cut:3900,valves:{IVO:12,IVC:38,EVO:52,EVC:10},burn:55,
  fire:[0,630,270,540,450,360,180,90],bank:[0,1,0,1,0,1,0,1], // firing order 1-8-7-3-6-5-4-2; odd cylinders on one bank
  exhaust:{clatF:0.33,clatQ:3,clatDec:4.5,clatInj:0.2,mechF:0.8,banks:[{L:3.4,pan:-0.15,hdr:0},{L:3.4,pan:0.15,hdr:0.35}],muf:'stock',intake:0.4,mech:0.7,xover:0.3},
  veh:{trans:'truck',transAmp:1,drive:'AWD',wr:0.45,mu:0.85,mass:2300,gears:[4.313,2.330,1.436,1.000,0.838],final:3.909,rw:0.39,cda:1.3,src:'VDJ79 5-speed'},
  note:'Cross-plane diesel V8 with common-rail injection: a lumpy, rumbling idle and a smooth surge of torque.'},
 tdi:{name:'Volkswagen 1.9 TDI (ALH) — turbo-diesel inline-four',type:'4T',layout:'inline',bankAngle:0,cyl:4,bore:79.5,stroke:95.5,rod:144,cr:19.5,group:'Diesels',
  diesel:true,clatter:1.0,turbo:{boost:1.0,rpm0:1300,rpm1:2000,lag:0.32},lamMin:1.3,soi:10,pLimit:175,
  pub:{kW:66,kWrpm:3750,Nm:210,Nmrpm:1900},idle:900,redline:4500,cut:4700,valves:{IVO:14,IVC:40,EVO:52,EVC:12},burn:55,
  fire:[0,540,180,360],bank:[0,0,0,0], // firing order 1-3-4-2
  exhaust:{clatF:0.42,clatQ:3.5,clatDec:4,clatInj:0.25,iG:0.045,banks:[{L:3.2,pan:0,hdr:0}],muf:'stock',intake:0.4,mech:0.7},
  veh:{trans:'manual',transAmp:1,drive:'FWD',wr:0.38,mu:0.95,mass:1250,gears:[3.78,2.12,1.36,0.97,0.76],final:3.39,rw:0.31,cda:0.65,src:'Golf Mk4 5-speed'},
  note:'Direct-injection four with a variable-vane turbo: the gruff 2000s diesel rattle, then a strong mid-range shove.'},
 // ---------- aircraft ----------
 merlin:{group:'Aircraft',name:'Rolls-Royce Merlin III (Spitfire Mk I) — 27 L supercharged V12',type:'4T',layout:'V',bankAngle:60,cyl:12,bore:137.2,stroke:152.4,rod:296,cr:6.0,
  turbo:{boost:0.83,rpm0:600,rpm1:2600},super:true,aircraft:true,prop:{ratio:0.477,blades:3,D:3.27},
  pub:{kW:977,kWrpm:3000,Nm:3250,Nmrpm:2700},idle:650,redline:3000,cut:3150,valves:{IVO:20,IVC:56,EVO:60,EVC:18},burn:58,knockBonus:8,
  fire:[0,240,480,120,600,360,420,660,180,540,300,60],bank:[0,0,0,0,0,0,1,1,1,1,1,1], // 1A 6B 4A 3B 2A 5B 6A 1B 3A 4B 5A 2B, every 60°
  exhaust:{popK:0.9,iGain:0.5,banks:[{L:0.35,pan:-0.6,hdr:0},{L:0.35,pan:0.6,hdr:0}],muf:'stacks',intake:0.4,mech:0.9,whine:2.5,whineOrd:26,mufs:[['stacks','Ejector stacks']]},
  veh:{mass:2700,gears:[1],final:1,rw:1,cda:1,aircraft:true,src:'aircraft'},
  note:'The Battle of Britain engine: 27 litres, gear-driven supercharger, six short ejector stacks per side. Crackling, rasping V12 with the supercharger whine on top.'},
 cyclone:{group:'Aircraft',name:'Wright R-1820 Cyclone 9 (B-17) — 29.9 L supercharged radial',type:'4T',layout:'radial',bankAngle:0,cyl:9,bore:155.6,stroke:174.6,rod:290,cr:6.45,
  turbo:{boost:0.6,rpm0:600,rpm1:2300},super:true,aircraft:true,prop:{ratio:0.5625,blades:3,D:3.53},
  pub:{kW:895,kWrpm:2500,Nm:3600,Nmrpm:2200},idle:600,redline:2500,cut:2650,valves:{IVO:20,IVC:60,EVO:62,EVC:16},burn:62,knockBonus:8,
  fire:[0,400,80,480,160,560,240,640,320],bank:[0,0,0,0,0,0,0,0,0], // 1-3-5-7-9-2-4-6-8: every other cylinder, 80° apart
  exhaust:{popK:0.8,iGain:0.5,banks:[{L:1.2,pan:0,hdr:0}],muf:'stacks',intake:0.4,mech:1.2,whine:1.5,whineOrd:21,mufs:[['stacks','Collector ring, open']]},
  veh:{mass:25000,gears:[1],final:1,rw:1,cda:1,aircraft:true,src:'aircraft'},
  note:'Nine air-cooled cylinders in a star around one crankpin, firing every other cylinder: the lumpy, clattering radial rumble of the B-17 and DC-3.'}
};

const VE_FIT={"lfa": {"peak": 0.9147326187648143, "rpm": 7511.669245601633, "wLo": 8522.025333909412, "wHi": 5981.61412949076, "low": 0.38657707422865367}, "f812": {"peak": 0.9713601792378618, "rpm": 7218.980883960519, "wLo": 8963.734431392024, "wHi": 5377.915086976943, "low": 0.2}, "f458": {"peak": 1.0582909407663919, "rpm": 6146.151347703395, "wLo": 2615.466046949317, "wHi": 3883.6898880522313, "low": 0.757084730524193}, "coyote": {"peak": 1.0036072032050367, "rpm": 5017.876493331683, "wLo": 5494.220464240866, "wHi": 2471.2273360040413, "low": 0.7394987207391752}, "gt3": {"peak": 1.023662606665954, "rpm": 6224.526644769782, "wLo": 5966.045949762432, "wHi": 6558.491491346334, "low": 0.4585726391519319}, "s2000": {"peak": 1.010457220566027, "rpm": 8021.465250970025, "wLo": 5399.869892740908, "wHi": 1611.4766731582877, "low": 0.5134144599479084}, "r26b": {"vePeak": 1.3329698914273558, "rpmPeak": 6859.964737972667, "wLo": 3910.685508555596, "wHi": 5608.79546252545, "veLow": 0.7056000095484077}, "yz250": {"peak": 0.8357064404080913, "rpm": 6626.264969726496, "wLo": 3217.9966892581433, "wHi": 6629.202354176388, "low": 0.2465806983026454}, "r1": {"peak": 0.9964197766811819, "rpm": 11635.739477575553, "wLo": 8717.494007702458, "wHi": 8125.058365231838, "low": 0.37916241397992634}, "cbr600": {"peak": 0.9884989019134083, "rpm": 12124.220151968213, "wLo": 4842.356481702764, "wHi": 2386.3838902584343, "low": 0.8411125159938819}, "pani": {"peak": 1.0115472219331056, "rpm": 9947.7767323103, "wLo": 9000, "wHi": 1802.5075288969126, "low": 0.6481892706104083}, "m8": {"peak": 0.7855149449589002, "rpm": 3709.6703152507716, "wLo": 7791.142258729501, "wHi": 4197.122182946402, "low": 0.20113449121879629}, "st765": {"peak": 0.93066318977701, "rpm": 9716.203622160481, "wLo": 7032.729812841837, "wHi": 8584.249615231838, "low": 0.6026751416647185}, "ktm450": {"peak": 1.015289769123774, "rpm": 7471.194750985779, "wLo": 1710.2943560192361, "wHi": 4880.600215381756, "low": 0.5}, "ktm125": {"peak": 0.9470291549417462, "rpm": 10568.028317543198, "wLo": 6572.149420081839, "wHi": 4899.80169555345, "low": 0.3439211391887491}, "cummins": {"peak": 0.5655509339892043, "rpm": 1409.433542446364, "wLo": 3438.5034766048193, "wHi": 2038.0947173573077, "low": 0.1}, "lc70": {"peak": 0.6182982259735433, "rpm": 2422.175040069329, "wLo": 3095.871823200713, "wHi": 4039.853991886158, "low": 0.5789611522068783}, "tdi": {"peak": 0.7190135173350453, "rpm": 1435.154749854993, "wLo": 883.7442137300968, "wHi": 4396.28514872354, "low": 0.1264197004178643}, "cbr250": {"peak": 0.9024527321426674, "rpm": 12034.517762144598, "wLo": 4505.664346232089, "wHi": 4096.439658547752, "low": 0.6308997540475401}, "passat": {"peak": 1.014939675712958, "rpm": 4288.295709667727, "wLo": 9000, "wHi": 2552.2610860040413, "low": 0.6335883247045503}, "vy": {"peak": 0.765763837575979, "rpm": 4109.430350715771, "wLo": 8837.467671430948, "wHi": 4368.90579531574, "low": 0.2}, "huracan": {"peak": 0.9695729879849868, "rpm": 6592.897299706237, "wLo": 4327.159394750774, "wHi": 7533.639636976942, "low": 0.41044602676312003}, "aventador": {"peak": 0.9513099992958169, "rpm": 5751.5805846044495, "wLo": 5856.097053885555, "wHi": 5282.420506472938, "low": 0.5315315190547552}, "rs3": {"peak": 1.1278262638603338, "rpm": 3254.3536563520533, "wLo": 5122.4754637805745, "wHi": 4241.859157104045, "low": 0.3849334941578738}, "vr5": {"peak": 0.8589241041016021, "rpm": 3396.8121548672207, "wLo": 2451.187046431183, "wHi": 7515.390720933646, "low": 0.3345978754169067}, "jz2": {"peak": 0.8895223505933105, "rpm": 3777.109284781074, "wLo": 5129.030021591122, "wHi": 2018.342535942793, "low": 0.5320943800565975}, "merlin": {"peak": 0.7971571203925006, "rpm": 2376.048031776721, "wLo": 5953.754287096672, "wHi": 2786.5477491267875, "low": 0.49937653475911686}, "cyclone": {"peak": 0.9030631409322861, "rpm": 1628.1961026409633, "wLo": 5822.628719382919, "wHi": 1839.6406501997262, "low": 0.7247696921881289}, "pv4": {"peak": 0.9705263419503618, "rpm": 11193.76421605208, "wLo": 6546.204009565576, "wHi": 8809.253327731838, "low": 0.36855653926312004}, "sti": {"peak": 0.9326061768232332, "rpm": 3409.168983975352, "wLo": 5574.297777260654, "wHi": 3778.204585891217, "low": 0.4758840374299325}};
for(const k in VE_FIT) if(ENGINES[k]) ENGINES[k].ve=VE_FIT[k];
const KNOCK_CAL={"passat": 0.296, "vy": 1.569, "huracan": 1.414, "aventador": 1.521, "rs3": 0.203, "sti": 0.49, "vr5": 1.009, "jz2": 0.588, "lfa": 1.851, "f812": 1.506, "f458": 1.217, "coyote": 1.023, "gt3": 1.153, "s2000": 1.471, "yz250": 0.814, "r1": 1.977, "cbr250": 3.33, "cbr600": 2.043, "pani": 1.662, "pv4": 1.887, "m8": 1.233, "st765": 1.666, "ktm450": 1.42, "ktm125": 0.694, "merlin": 1.158, "cyclone": 0.892}; // from knockcal.js: knock limit 3° past MBT at full throttle, peak-torque rpm
for(const k in KNOCK_CAL) if(ENGINES[k]) ENGINES[k].knockCal=KNOCK_CAL[k];
// Sound set-up for an engine: one event per cylinder (or rotor face) at its real crank angle.
return {FUELS,PORTS,CAMS,ENGINES,VE_FIT,KNOCK_CAL,pistonCycle,engineCycle,boostSteady,cycle,geometry};
})();
