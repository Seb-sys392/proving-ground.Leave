// ===== Gas turbines from the engine lab (Brayton cycle, spool dynamics, FADEC) and the jet sound synthesiser =====
const JETLAB=(()=>{
const JFUEL={kerosene:{name:'Kerosene (Jet A-1)',LHV:43.1e6,rho:0.80},propane:{name:'Propane (gas)',LHV:46.35e6,rho:0.51}};
const JCPC=1005,JCPT=1150,JGT=1.333,JCPA=1240,JGA=1.30,JR=287;
function isaAt(h){const T=h<11000?288.15-0.0065*h:216.65, p=h<11000?101325*Math.pow(T/288.15,5.2559):22632*Math.exp(-(h-11000)/6341.6);return {T,p,a:Math.sqrt(1.4*JR*T)};}
const JETS={
 kj66:{type:'jet',kind:'micro',group:'Jet engines',custom:true,name:'Custom micro turbine (KJ-66 base) — your design',
  note:'The classic home-built turbojet: a turbocharger compressor wheel, an annular combustor and an axial turbine on one shaft. Change the design below and see where it self-sustains.',
  Nmax:117000,idle:0.32,wheel:66,sigma:0.72,etaC:0.74,etaT:0.80,etaB:0.88,piB:0.93,T4max:1030,egtMax:750,Lf:0.02,La:0.0005,mexp:1.25,phi:0.32,
  nozzle:'conv',Cv:0.95,fuel:'kerosene',fuels:['kerosene','propane'],bl:{comp:12,turb:23},crankT:2.5,startT:5,spoolT:3.2,startN:0.11,lightN:0.09,cutN:0.30,acc:0.35,dec:0.45,
  Mmax:0.4,altMax:3000,dia:0.11,len:0.24,pub:{F:75,rpm:117000,egt:570,src:'GTBA KJ-66 data: 75 N at 117,000 rpm, 570 °C'}},
 p100:{type:'jet',kind:'micro',group:'Jet engines',name:'JetCat P100-RX — 100 N model-aircraft turbojet',
  note:'A commercial model-jet turbine: radial compressor, axial turbine, 154,000 rpm. Kerosene start, ECU-controlled.',
  Nmax:154000,idle:0.26,pr:2.9,mdot:0.23,wheel:60,etaC:0.75,etaT:0.80,etaB:0.92,piB:0.94,T4d:1090,T4max:1180,egtMax:780,Lf:0.016,La:0.0003,mexp:1.25,
  nozzle:'conv',Cv:0.95,fuel:'kerosene',bl:{comp:12,turb:25},crankT:2.5,startT:5,spoolT:2.6,startN:0.08,lightN:0.07,cutN:0.25,acc:0.35,dec:0.45,
  Mmax:0.5,altMax:4000,dia:0.097,len:0.241,pub:{F:100,rpm:154000,sfc:0.187,src:'JetCat: 100 N at 154,000 rpm, SFC 0.187 kg/(N·h), PR 2.9, 0.23 kg/s'}},
 j79:{type:'jet',kind:'turbojet',group:'Jet engines',name:'General Electric J79-GE-17 (F-4 Phantom II) — afterburning turbojet',
  note:'17-stage axial compressor with variable stators, 3-stage turbine, afterburner and a variable convergent–divergent nozzle.',
  Nmax:7460,idle:0.66,pr:13.5,mdot:77,dInlet:0.80,etaC:0.85,etaT:0.88,etaB:0.99,piB:0.95,T4d:1210,T4max:1250,T4start:1000,egtMax:680,Lf:0.012,La:0.002,mexp:1.7,
  nozzle:'cd',Cv:0.98,fuel:'kerosene',ab:{T:2000,eta:0.90},bl:{comp:22,turb:70},crankT:7,startT:10,spoolT:5.0,startN:0.18,lightN:0.12,cutN:0.45,acc:0.25,dec:0.4,
  Mmax:2.0,altMax:18000,dia:0.99,len:5.3,pub:{F:52900,Fab:79300,sfc:87,sfcAb:200,src:'52.9 kN dry, 79.3 kN reheat; OPR 13.5; 77 kg/s; TIT 1210 K; SFC 87 / 200 kg/(h·kN)'}},
 cfm56:{type:'jet',kind:'turbofan',group:'Jet engines',name:'CFM International CFM56-7B27 (Boeing 737NG) — high-bypass turbofan',
  note:'A 61-inch fan with a 3-stage booster on the low-pressure spool; a 9-stage compressor and single-stage turbine on the high-pressure spool. Most thrust comes from the fan.',
  Nmax:5175,N2max:14460,idle:0.21,n2idle:0.60,pr:32.8,fpr:1.62,bpr:5.1,mdot:355,dFan:1.55,etaC:0.88,etaF:0.92,etaT:0.925,etaB:0.995,piB:0.95,T4d:1590,T4max:1640,T4start:1150,egtMax:950,egtF:0.6,
  Lf:0.008,La:0.0015,mexp:1.15,nozzle:'conv',Cv:0.985,fuel:'kerosene',bl:{fan:24,comp:38,turb:130},crankT:12,startT:20,spoolT:7.0,startN:0.07,lightN:0.06,cutN:0.17,acc:0.22,dec:0.4,
  Mmax:0.85,altMax:12500,dia:2.0,len:2.5,pub:{F:121400,sfc:37,src:'121.4 kN (27,300 lbf) take-off; BPR 5.1; OPR 32.8; N1 100% = 5175 rpm, N2 100% = 14,460 rpm'}},
 f404:{type:'jet',kind:'turbofan',group:'Jet engines',name:'General Electric F404-GE-402 (F/A-18 Hornet) — afterburning low-bypass turbofan',
  note:'A 3-stage fan, 7-stage compressor, single-stage turbines on each spool, a mixed-flow afterburner and a variable nozzle. Bypass ratio 0.34.',
  Nmax:13270,N2max:17700,idle:0.62,n2idle:0.72,pr:26,fpr:4.3,bpr:0.34,mdot:66,dFan:0.71,etaC:0.87,etaF:0.89,etaT:0.91,etaB:0.995,piB:0.95,T4d:1725,T4max:1700,T4start:1100,egtMax:950,egtF:0.8,
  Lf:0.01,La:0.002,mexp:1.5,nozzle:'cd',Cv:0.98,fuel:'kerosene',ab:{T:3350,eta:0.9},bl:{fan:16,comp:30,turb:80},crankT:8,startT:12,spoolT:4.0,startN:0.12,lightN:0.1,cutN:0.4,acc:0.3,dec:0.45,
  Mmax:1.8,altMax:15000,dia:0.89,len:4.03,pub:{F:48900,Fab:79200,src:'48.9 kN (11,000 lbf) dry, 79.2 kN (17,750 lbf) reheat; BPR 0.34; OPR 26; 66 kg/s. Afterburner temperature is set high here to stand in for the mixed bypass flow.'}},
 f119:{type:'jet',kind:'turbofan',group:'Jet engines',name:'Pratt & Whitney F119-PW-100 (F-22 Raptor) — afterburning turbofan, 2-D vectoring nozzle',
  note:'3-stage fan, 6-stage compressor, counter-rotating single-stage turbines, and a two-dimensional nozzle that vectors ±20° in pitch. Enough dry thrust to cruise above Mach 1.',
  Nmax:10800,N2max:15800,idle:0.62,n2idle:0.72,pr:35,fpr:4.9,bpr:0.3,mdot:140,dFan:0.9,etaC:0.87,etaF:0.89,etaT:0.91,etaB:0.995,piB:0.95,T4d:1975,T4max:2060,T4start:1150,egtMax:1120,egtF:0.8,
  Lf:0.01,La:0.002,mexp:1.5,nozzle:'cd',Cv:0.98,fuel:'kerosene',ab:{T:2500,eta:0.9},bl:{fan:18,comp:34,turb:90},crankT:8,startT:12,spoolT:4.5,startN:0.12,lightN:0.1,cutN:0.4,acc:0.3,dec:0.45,
  Mmax:2.25,altMax:20000,dia:1.13,len:5.16,pub:{F:116000,Fab:156000,src:'About 116 kN (26,000 lbf) dry and 156 kN (35,000 lbf) reheat (public figures); BPR about 0.3; OPR about 35.'}}
};
for(const k in JETS){const j=JETS[k];j.veh={gears:[1],final:1,rw:0.3,cda:1,mass:1000};j.exhaust={muf:'stock',banks:[{L:1,pan:0,hdr:0}],intake:0};j.redline=j.Nmax;}
// custom micro turbine: pressure ratio and air flow follow from the wheel size and speed
function jetDerive(e){if(!e.custom)return;const U=Math.PI*e.wheel/1000*e.Nmax/60, dT=e.sigma*U*U/JCPC;
 e.pr=Math.pow(1+e.etaC*dT/288.15,3.5); const Di=0.7*e.wheel/1000, Dh=0.3*e.wheel/1000; e.mdot=1.2*Math.PI/4*(Di*Di-Dh*Dh)*e.phi*U; e.T4d=e.T4max-60; e.tip=U;}
function jetComp(e,nc,tau,eta0){const eta=eta0*(nc<=1?1-0.32*(1-nc)*(1-nc):1-0.9*(nc-1)*(nc-1)), t=tau*nc*nc; return {eta,t,pr:Math.pow(1+eta*t,3.5)};}
// one operating point. o: {n (main spool, 0..1.1 of 100%), M, h, f (fuel/air, omitted = steady state), ab (0..1)}
function jetPoint(e,o){
 const A=isaAt(o.h||0), M=o.M||0, Tt2=A.T*(1+0.2*M*M), rec=M>1?1-0.075*Math.pow(M-1,1.35):1, pt2=A.p*Math.pow(1+0.2*M*M,3.5)*rec, V0=M*A.a;
 const th=Math.sqrt(Tt2/288.15), dl=pt2/101325, n=Math.max(0.005,o.n), nc=n/th, F=JFUEL[o.fuel||e.fuel]||JFUEL.kerosene;
 const D=jetDesign(e); let mdot, mcore, Pc, T13=Tt2, prf=1, T3, pr, etaC, n2=n;
 if(e.kind==='turbofan'){
  n2=n<e.idle?e.n2idle*Math.pow(n/e.idle,0.55):e.n2idle+(1-e.n2idle)*Math.pow((n-e.idle)/(1-e.idle),0.62);
  const n2c=n2/th, fc=jetComp(e,nc,D.tauF,e.etaF), cc=jetComp(e,n2c,D.tauC,e.etaC);
  prf=fc.pr; T13=Tt2*(1+fc.t); T3=Math.max(T13+1,Tt2*(1+cc.t)); pr=cc.pr; etaC=cc.eta;
  mdot=e.mdot*Math.pow(nc,e.mexp)*dl/th; mcore=Math.min(0.6*mdot,D.mcd*Math.pow(n2c,3.1)*dl/th);
  Pc=mdot*JCPC*(T13-Tt2)+mcore*JCPC*(T3-T13);
 } else {const cc=jetComp(e,nc,D.tauC,e.etaC); T3=Tt2*(1+cc.t); pr=cc.pr; etaC=cc.eta; mdot=e.mdot*Math.pow(nc,e.mexp)*dl/th; mcore=mdot; Pc=mdot*JCPC*(T3-Tt2);}
 const ns=e.kind==='turbofan'?n2:n;   // the core spool sets the turbine's working
 const Ploss=D.Pcd*(e.Lf*Math.pow(n,2.2)+e.La*Math.min(1,n)), etaT=e.etaT*(1-0.25*Math.pow(1-Math.min(1,ns),2)), etaM=0.99, LHV=F.LHV*e.etaB;
 // combustor pressure loss grows with the square of the flow velocity
 const mcc=mcore*th/dl/D.mcd, piB=1-(1-e.piB)*Math.min(1.3,mcc*mcc), pt3=pt2*pr, pt4=pt3*piB;
 // turbine–nozzle matching: the nozzle (fixed throat area) must pass the core gas. That sets the turbine exit
 // pressure pt5, so the turbine can only expand from pt4 down to pt5. At low speed the available expansion is tiny:
 // the turbine then needs a very hot gas to drive the compressor, and below some speed it cannot (self-sustaining speed).
 const k=(JGT-1)/JGT, flowF=npr=>{const crit=1.8506;const x=Math.min(npr,crit);return Math.sqrt(2*JGT/(JGT-1)*(Math.pow(x,-2/JGT)-Math.pow(x,-(JGT+1)/JGT)))*(npr>crit?npr/crit*crit:npr)/npr;};
 const capacity=(pt5,T5)=>D.A8*pt5*flowF(pt5/A.p)/Math.sqrt(JR*Math.max(200,T5));
 let f, T4, dTt, pt5, sustain=true;
 const atP5=(p5,T4g)=>{const prt=Math.min(0.9999,p5/pt4), d=etaT*(1-Math.pow(prt,k)); return d;};
 if(o.f==null){ // steady: find T4 and pt5 so that turbine power = compressor power + losses AND the nozzle passes the flow
  const resid=p5=>{const d=Math.max(1e-5,atP5(p5));let ff=0.01,t4=0;for(let q=0;q<3;q++){t4=(Pc+Ploss)/(etaM*mcore*(1+ff)*JCPT*d);ff=Math.max(0,(JCPT*t4-JCPC*T3)/(LHV-JCPT*t4));}
   return {r:capacity(p5,t4*(1-d))-mcore*(1+ff),t4,ff,d};};
  const lo=A.p*1.00005, hi=Math.max(lo*1.0001,pt4*0.99995); let a0=lo, ra=resid(a0), found=null;
  for(let q=1;q<=48;q++){const b0=lo+(hi-lo)*Math.pow(q/48,1.6), rb=resid(b0); if(ra.r<0&&rb.r>=0){found=[a0,b0];break;} a0=b0; ra=rb;}
  if(found){let [x0,x1]=found;for(let q=0;q<26;q++){const xm=0.5*(x0+x1);if(resid(xm).r<0)x0=xm;else x1=xm;} const R=resid(0.5*(x0+x1)); pt5=0.5*(x0+x1); T4=R.t4; f=R.ff; dTt=R.d;}
  else {sustain=false; pt5=lo; dTt=Math.max(1e-4,atP5(lo)); T4=Math.min(5000,(Pc+Ploss)/(etaM*mcore*JCPT*dTt)); f=Math.max(0,(JCPT*T4-JCPC*T3)/(LHV-JCPT*T4));}
  if(T4>2300)sustain=false;
 } else { // transient: the fuel sets T4; the nozzle sets pt5; the power balance is left over and spins the shaft up or down
  f=Math.max(0,o.f); const fb=Math.min(f,0.064)-0.4*Math.max(0,f-0.064); T4=Math.max(T3*0.9,(JCPC*T3+fb*LHV)/(JCPT*(1+f))); const mg0=mcore*(1+f);   /* past stoichiometric the extra fuel cannot burn */
  let x0=A.p*1.00005, x1=Math.max(x0*1.0001,pt4*0.99995);
  for(let q=0;q<28;q++){const xm=0.5*(x0+x1), d=atP5(xm); if(capacity(xm,T4*(1-d))<mg0)x0=xm; else x1=xm;}
  pt5=0.5*(x0+x1); dTt=atP5(pt5);}
 const mg=mcore*(1+f), Pt=etaM*mg*JCPT*T4*dTt, T5=T4*(1-dTt);
 // afterburner (reheat): extra fuel burned in the jet pipe; the nozzle opens to keep the turbine's back pressure
 let T7=T5, fab=0, pt7=pt5*(1-0.02*Math.min(1.3,mcc*mcc)), cpJ=JCPT, gJ=JGT;
 if(e.ab&&o.ab>0){T7=T5+o.ab*(e.ab.T-T5); fab=Math.max(0,(JCPA*T7-JCPT*T5)/(e.ab.eta*F.LHV-JCPA*T7)); pt7=pt5*(1-(0.02+0.04*o.ab)*Math.min(1.3,mcc*mcc)); cpJ=JCPT+(JCPA-JCPT)*o.ab; gJ=JGT+(JGA-JGT)*o.ab;}
 const mj=mg*(1+fab);
 const noz=(pt,Tt,cp,gm,m,cd)=>{const kk=(gm-1)/gm, npr=Math.max(1.0001,pt/A.p), crit=Math.pow((gm+1)/2,gm/(gm-1));let V,Fg,Ae,Te;
  if(cd||npr<=crit){V=e.Cv*Math.sqrt(2*cp*Tt*(1-Math.pow(npr,-kk)));Te=Tt-V*V/(2*cp);Ae=m/(A.p/(JR*Te)*Math.max(1,V));Fg=m*V;}
  else {Te=Tt*2/(gm+1);V=e.Cv*Math.sqrt(gm*JR*Te);const pe=pt/crit;Ae=m/(pe/(JR*Te)*V);Fg=m*V+Ae*(pe-A.p);}
  return {V,Fg,Ae,Te,npr,choked:!cd&&npr>crit};};
 const J=noz(pt7,T7,cpJ,gJ,mj,e.nozzle==='cd'); let Fg=J.Fg, B=null;
 if(e.kind==='turbofan'){B=noz(pt2*prf*(1-0.015*nc*nc),T13,JCPC,1.4,mdot-mcore,false);Fg+=B.Fg;}
 const Fn=Fg-mdot*V0, wf=mcore*f+mg*fab, ke=0.5*mj*J.V*J.V+(B?0.5*(mdot-mcore)*B.V*B.V:0)-0.5*mdot*V0*V0;
 const egt=(e.egtF?T4*(1-dTt*e.egtF):T5)-273.15;
 const pts=[['0',A.T,A.p],['2',Tt2,pt2],...(e.kind==='turbofan'?[['13',T13,pt2*prf]]:[]),['3',T3,pt3],['4',T4,pt4],['5',T5,pt5],...(o.ab>0?[['7',T7,pt7]]:[]),['9',J.Te,A.p]];
 return {n,n2,nc,M,V0,Tt2,pt2,p0:A.p,T0:A.T,mdot,mcore,bpr:e.kind==='turbofan'?(mdot-mcore)/mcore:0,pr,prf,etaC,T3,pt3,T4,pt4,T5,pt5,T7,f,fab,wf,Pc,Pt,Ploss,
  sustain,piB,Fn,Fg,Vj:J.V,Aj:J.Ae,Tj:J.Te,choked:J.choked,npr:J.npr,Vb:B?B.V:0,Ab:B?B.Ae:0,egt,tsfc:Fn>1?wf/Fn*1e6:NaN,etaTh:wf>0?ke/(wf*F.LHV):0,etaP:Fn>0&&V0>1?Fn*V0/ke:0,pts,dTt};}
// design constants: the turbine's temperature drop that balances the compressor at 100 % and the design T4
function jetDesign(e){if(e._d&&e._d.v===e._v)return e._d; jetDerive(e);
 const tauC=(Math.pow(e.pr,0.2857)-1)/e.etaC, tauF=e.fpr?(Math.pow(e.fpr,0.2857)-1)/e.etaF:0;
 const d={v:e._v,tauC,tauF,kt:0.3,Pcd:1,mcd:e.kind==='turbofan'?e.mdot/(1+e.bpr):e.mdot}; e._d=d;
 const T13=288.15*(1+tauF), T3=288.15*(1+tauC);
 const Pc=e.kind==='turbofan'?e.mdot*JCPC*(T13-288.15)+d.mcd*JCPC*(T3-T13):e.mdot*JCPC*(T3-288.15); d.Pcd=Pc;
 const LHV=JFUEL[e.fuel].LHV*e.etaB, f=(JCPT*e.T4d-JCPC*T3)/(LHV-JCPT*e.T4d), P=Pc*(1+e.Lf+e.La);
 d.kt=P/(0.99*d.mcd*(1+f)*JCPT*e.T4d);
 { const prt=Math.pow(Math.max(0.02,1-d.kt/e.etaT),JGT/(JGT-1)), pt5=101325*e.pr*e.piB*prt, T5=e.T4d*(1-d.kt), mg=d.mcd*(1+f), npr=pt5/101325, crit=1.8506, x=Math.min(npr,crit);
   const ff=Math.sqrt(2*JGT/(JGT-1)*(Math.pow(x,-2/JGT)-Math.pow(x,-(JGT+1)/JGT)))*(npr>crit?npr/crit*crit:npr)/npr;
   d.A8=mg*Math.sqrt(JR*T5)/(pt5*ff); }

 return d;}
// ---- engine control and spool dynamics ----
const jFfromT4=(T4,T3,LHV)=>Math.max(0,(JCPT*T4-JCPC*T3)/(LHV-JCPT*T4));
// steady-state table at one flight condition, the self-sustaining speed and the rotor inertia (from the spool-up time)
function jetSetup(e,c){
 const M=c.M||0,h=c.h||0,fuel=c.fuel||e.fuel,LHV=JFUEL[fuel].LHV*e.etaB, N=111, T={n:[],f:[],T4:[],T3:[],F:[],wf:[],pr:[],mc:[],ok:[],Pr:[]};
 for(let i=0;i<N;i++){const n=Math.max(0.01,i/100), p=jetPoint(e,{n,M,h,fuel});
  T.n.push(n);T.f.push(p.f);T.T4.push(p.T4);T.T3.push(p.T3);T.F.push(p.Fn);T.wf.push(p.wf);T.pr.push(p.pr);T.mc.push(p.mdot*Math.sqrt(p.Tt2/288.15)/(p.pt2/101325));T.ok.push(p.sustain&&p.T4<=e.T4max);T.Pr.push(p.Pc+p.Ploss);}
 let self=1.1; for(let i=1;i<=95;i++){let good=true;for(let j=i;j<=95;j++)if(!T.ok[j]){good=false;break;} if(good){self=T.n[i];break;}}
 const idle=Math.min(0.97,Math.max(e.idle,e.custom?self*1.12:0)), at=(arr,n)=>{const x=Math.max(0,Math.min(N-1.001,n*100)),i=Math.floor(x),f=x-i;return arr[i]+(arr[i+1]-arr[i])*f;};
 const wd=2*Math.PI*e.Nmax/60;
 // spool-up time from idle to 98 % with the acceleration fuel schedule and unit inertia, then scale
 let t1=0; for(let n=idle;n<0.98;n+=0.004){const f=Math.min(at(T.f,n)*(1+e.acc),jFfromT4(e.T4max*1.03,at(T.T3,n),LHV)), p=jetPoint(e,{n,M,h,fuel,f}), dP=Math.max(1e-3,p.Pt-p.Pc-p.Ploss); t1+=0.004*wd*wd*n/dP;}
 const I=e.spoolT/Math.max(1e-9,t1);
 // starter power: sized so that cranking (no fuel) reaches the cut-out speed in about e.crankT seconds
 const cr=[]; for(let n=0.005;n<=e.lightN+1e-9;n+=0.005){const p=jetPoint(e,{n,M,h,fuel,f:0});cr.push([n,p.Pc+p.Ploss-p.Pt]);}
 const tCrank=Pst=>{let t=0;for(const [n,Pn] of cr){const nf=e.cutN*1.5,Ps=Pst*Math.max(0,1-n/nf)*n,dP=Ps-Pn;if(dP<=0)return 1e9;t+=0.005*I*wd*wd*n/dP;}return t;};
 let lo=1e-6,hi=1e9; for(let q=0;q<60;q++){const m=Math.sqrt(lo*hi);if(tCrank(m)>(e.crankT||3))lo=m;else hi=m;}
 return {M,h,fuel,LHV,T,at,self,idle,I,wd,Pst:hi,Fmax:at(T.F,1),Fidle:at(T.F,idle)};}
function jetNew(){return {n:0,f:0,lit:false,starting:false,starter:false,ign:false,ab:0,abCmd:false,abT:0,surgeT:0,surgeN:0,abN:0,lightN:0,msg:'',dmg:0,burst:false,
 cut:0,trail:[],hist:[],histT:0,p:null,lever:0,fadec:true,prDyn:0,mcDyn:0,acc:0};}
function jetStart(J){if(J.lit||J.starting)return; if(J.burst){J.burst=false;J.dmg=0;} J.starting=true;J.starter=true;J.ign=true;J.msg='';}
function jetStop(J){J.lit=false;J.starting=false;J.starter=false;J.ign=false;J.abCmd=false;}
function jetStep(J,e,C,dt,lever){
 const at=C.at, T=C.T, n=Math.max(0.005,J.n), fss=at(T.f,n), T3=at(T.T3,n), dTp=J.p&&J.p.dTt>0?J.p.dTt:0.1, T4egt=(e.egtMax+273.15)/(1-dTp*(e.egtF||1)), fT4=jFfromT4(Math.min(e.T4max*1.03,Math.max(T3+100,T4egt*0.995)),T3,C.LHV);
 let f=0; const SM=e.kind==='micro'?0.3:0.22, T4ss0=at(T.T4,n), fSurge=jFfromT4(Math.max(T3+50,T4ss0*Math.pow(1+0.75*SM,2)),T3,C.LHV);
 if(J.lit){
  if(J.fadec){
   let nt;
   if(J.starting){ // start schedule: fuel trimmed for a steady acceleration to idle, held under the start temperature limit
    const aT=(C.idle-e.lightN)/(e.startT||6), fmax=jFfromT4(e.T4start||e.T4max*0.92,T3,C.LHV), fmin=n>=C.self?fss*1.03:jFfromT4(T3+120,T3,C.LHV);
    if(!(J.fs>0))J.fs=jFfromT4(T3+250,T3,C.LHV);
    J.fs=Math.max(fmin,Math.min(fmax,fSurge,J.fs+dt*J.fs*1.5*(aT-J.acc)/Math.max(1e-3,aT))); f=J.fs;}
   else {if(e.kind==='turbofan'){const Ft=C.Fidle+lever*(C.Fmax-C.Fidle);nt=C.idle;for(let i=Math.round(C.idle*100);i<=100;i++){if(T.F[i]>=Ft){const a=T.F[i-1],b=T.F[i];nt=(i-1+(Ft-a)/Math.max(1e-6,b-a))/100;break;}nt=1;}}
    else nt=C.idle+lever*(1-C.idle);
    if(J.abCmd)nt=1;
    const u=Math.max(-e.dec,Math.min(e.acc,6*(nt-n))); f=Math.min(fss*(1+u),fT4,fSurge); f=Math.max(f,Math.min(fss*(1-e.dec),fT4));}
  } else { // manual fuel valve: the lever sets a fuel flow. The valve is calibrated so that each position gives the fuel the engine
   // needs to run steadily at a matching speed (idle at 0, full speed at 100%). It has a minimum-flow stop at idle fuel and a lean stop
   // that keeps the flame alight. Move it slowly and the engine follows; open it faster than the spool can follow and the extra fuel
   // overheats the gas and pushes the compressor into surge.
   const nl=C.idle+Math.max(0,Math.min(1,lever))*(1-C.idle), wf=at(T.wf,nl);
   f=wf/Math.max(1e-6,jetPoint(e,{n,M:C.M,h:C.h,fuel:C.fuel,f:0}).mcore); if(n>=C.idle*0.9)f=Math.max(f,0.5*fss);}
 }
 // afterburner: lights a moment after it is selected at full dry power
 if(e.ab){const want=J.abCmd&&J.lit&&n>0.96; if(want){J.abT+=dt; if(J.abT>0.45&&J.ab<0.01)J.abN++; if(J.abT>0.45)J.ab=Math.min(1,J.ab+dt/0.6);} else {J.abT=0;J.ab=Math.max(0,J.ab-dt/0.3);}}
 const p=jetPoint(e,{n,M:C.M,h:C.h,fuel:C.fuel,f,ab:J.ab});
 // compressor operating point: extra fuel makes the turbine 'push back', raising the pressure ratio towards surge
 const T4ss=at(T.T4,n), prSS=at(T.pr,n), mcSS=at(T.mc,n), rat=J.lit&&T4ss>0?Math.max(0.6,p.T4/T4ss):1, prD=1+(prSS-1)*Math.sqrt(rat);
 J.prDyn=prD; J.mcDyn=mcSS*(1-0.25*(Math.sqrt(rat)-1));
 if(J.surgeT>0)J.surgeT-=dt; else if(J.lit&&n>0.15&&prD>1+(prSS-1)*(1+SM)*1.0+0.0){J.surgeT=0.18;J.surgeN++;}
 let Pt=p.Pt; const sg=J.surgeT>0;
 if(sg)Pt*=0.35;
 // starter: torque falls to zero at its free speed
 let Pst=0; if(J.starter){const nf=e.cutN*1.5; Pst=C.Pst*Math.max(0,1-n/nf)*n; /* starter torque: highest at standstill, falling with speed */ if(n>=(J.cutN||Math.max(e.cutN,Math.min(C.idle*0.97,C.self*1.1)))||n>=C.idle*0.97){J.starter=false;}}
 if(J.starting&&!J.lit&&n>=e.lightN){ if(J.fadec||lever>0.02){J.lit=true;J.lightN++;J.fs=0;} }
 if(J.starting&&J.lit&&!J.starter&&n>=C.idle*0.97){J.starting=false;J.ign=false;}
 if(J.starting&&!J.starter&&!J.lit){J.starting=false;J.ign=false;J.msg='No light-off: the fuel valve was shut. Open it a little during the start.';}
 // hung start: the starter cut out below the self-sustaining speed
 if(J.starting&&J.lit&&!J.starter&&n<C.idle*0.97&&J.acc<-1e-3&&n<C.self){J.msg='Hung start: the starter cut out below the self-sustaining speed, so the turbine cannot drive the compressor by itself.';J.lit=false;J.starting=false;J.ign=false;}
 // roll-back: below the self-sustaining speed the engine cannot hold itself up
 if(J.lit&&!J.starting&&!J.starter&&n<C.self*0.92&&J.acc<0){J.lit=false;J.msg='Roll-back: the engine fell below its self-sustaining speed and ran down. Press Start.';}
 // flame-out: too little fuel for the flame to hold
 if(J.lit&&!J.starting&&f<0.45*fss&&f<0.012){J.lit=false;J.msg='Flame-out: the mixture went too lean. Press Start to relight.';}
 const P=Pt+Pst-p.Pc-p.Ploss, dn=Math.max(-0.5*J.n,P/(C.I*C.wd*C.wd*n)*dt); J.acc=dn/dt;
 J.n=Math.max(0,J.n+dn); if(J.n<0.004&&!J.starter)J.n=Math.max(0,J.n-dt*0.01);
 if(J.lit&&p.T4>e.T4max*1.1){J.dmg=Math.min(1,J.dmg+dt*0.05*(p.T4/e.T4max-1.1)/0.1); if(J.dmg>=1&&!J.burst){J.burst=true;J.lit=false;J.starting=false;J.starter=false;J.msg='Turbine failure: the blades over-heated and failed. Press Start to rebuild the engine.';}}
 if(J.n>1.22&&!J.burst){J.burst=true;J.lit=false;J.starting=false;J.starter=false;J.msg='Overspeed: the turbine disc burst. Press Start to rebuild the engine.';J.n*=0.6;}
 J.f=f; J.p=p; J.Fn=sg?p.Fn*0.25:p.Fn; J.sg=sg;
 J.histT+=dt; if(J.histT>0.1){J.histT=0;J.hist.push([J.n,p.egt,J.Fn,f>0?p.T4:0]);if(J.hist.length>300)J.hist.shift();J.trail.push([J.mcDyn,J.prDyn]);if(J.trail.length>30)J.trail.shift();}
 return J;}
// what the sound synthesiser needs from the engine state
function jetSound(e,J,C){const p=J.p||{Vj:0,Aj:0.01,Vb:0,Ab:0.01,mdot:0,T4:300,wf:0,n2:0}, n=J.n, n2=e.kind==='turbofan'?(p.n2||0):n;
 const a0=Math.sqrt(1.4*287*(C?isaAt(C.h).T:288)), Utip=Math.PI*(e.dFan||e.dInlet||e.wheel/1000||0.5)*e.Nmax*n/60, Vax=e.kind==='turbofan'?160*n+20:120*n, tip=Math.sqrt(Utip*Utip+Vax*Vax)/a0;
 const wfMax=C?C.at(C.T.wf,1):1;
 return {n1:n,n2,N1:e.Nmax,N2:e.N2max||e.Nmax,kind:e.kind,micro:e.kind==='micro'?1:0,bFan:e.bl.fan||0,bComp:e.bl.comp,bTurb:e.bl.turb,tipM:tip,
  Vj:J.lit||n>0.02?p.Vj:0,Dj:Math.sqrt(4*Math.max(1e-5,p.Aj)/Math.PI),Vb:p.Vb||0,Db:Math.sqrt(4*Math.max(1e-4,p.Ab||0)/Math.PI),
  wf:J.lit?Math.min(3,p.wf/Math.max(1e-6,wfMax)):0,lit:J.lit?1:0,ab:J.ab,abN:J.abN,surgeN:J.surgeN,lightN:J.lightN,starter:J.starter?1:0,ign:J.ign&&J.starting?1:0,
  gain:e.kind==='micro'?5:1,cabinK:e.kind==='turbofan'?'airliner':'fighter',off:n<0.002&&!J.starter?1:0};}
return {JETS,JFUEL,isaAt,jetPoint,jetDesign,jetSetup,jetNew,jetStart,jetStop,jetStep,jetSound};})();
// jet synthesiser (passed into the audio worklet as a value, so it must not use outside names)
function createJetSynth(sr){
  const S={n1:0,n2:0,N1:0,N2:0,kind:'turbojet',bFan:0,bComp:20,bTurb:60,tipM:0,Vj:0,Dj:0.5,Vb:0,Db:1,wf:0,heat:0,lit:0,ab:0,abN:0,surgeN:0,starter:0,
    ign:0,where:'side',vol:0.5,agc:true,flyOn:0,flyN:0,flyX0:0,flyV:0,flyD:60,inside:0,cabinK:'airliner',micro:0,flame:0,speed:0,off:0,lightN:0,dmg:0};
  let seed=24681; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const bq=()=>({b0:0,b1:0,b2:0,a1:0,a2:0,x1:0,x2:0,y1:0,y2:0});
  const coef=(f,t,fc,q)=>{fc=Math.max(10,Math.min(fc,sr*0.45));const w=2*Math.PI*fc/sr,al=Math.sin(w)/(2*q),cs=Math.cos(w),a0=1+al;
    if(t==='lp'){f.b0=(1-cs)/2/a0;f.b1=(1-cs)/a0;f.b2=f.b0;} else if(t==='hp'){f.b0=(1+cs)/2/a0;f.b1=-(1+cs)/a0;f.b2=f.b0;} else {f.b0=al/a0;f.b1=0;f.b2=-al/a0;}
    f.a1=-2*cs/a0;f.a2=(1-al)/a0;};
  const run=(f,x)=>{const y=f.b0*x+f.b1*f.x1+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y;};
  const pk=[0,0,0,0,0,0,0], pinkOf=w=>{pk[0]=0.99886*pk[0]+w*0.0555179;pk[1]=0.99332*pk[1]+w*0.0750759;pk[2]=0.969*pk[2]+w*0.153852;pk[3]=0.8665*pk[3]+w*0.3104856;pk[4]=0.55*pk[4]+w*0.5329522;pk[5]=-0.7616*pk[5]-w*0.016898;
    const p=(pk[0]+pk[1]+pk[2]+pk[3]+pk[4]+pk[5]+pk[6]+w*0.5362)*0.11;pk[6]=w*0.115926;return p;};
  // filters
  const jA=bq(),jB=bq(),jC=bq(),bA=bq(),bB=bq(),cA=bq(),cB=bq(),rA=bq(),rB=bq(),fA=bq(),fB=bq(),abA=bq(),abB=bq(),ckH=bq(),stA=bq(),igA=bq(),igB=bq(),thA=bq(),cabLP=bq(),cabLP2=bq(),inA=bq(),inB=bq(),wn=bq();
  coef(ckH,'hp',1500,0.7);coef(igA,'bp',3200,2);coef(igB,'hp',1800,0.7);coef(thA,'lp',120,0.8);coef(abA,'bp',140,0.6);coef(abB,'lp',900,0.7);coef(wn,'bp',600,0.5);
  // tone bank: blade-passing and buzz-saw partials, phasor oscillators retuned every block
  const NP=80, pc=new Float64Array(NP), ps=new Float64Array(NP), pa=new Float32Array(NP), pg=new Float32Array(NP), pr=new Float64Array(NP), pi_=new Float64Array(NP);
  for(let k=0;k<NP;k++){pc[k]=Math.cos(k);ps[k]=Math.sin(k);pg[k]=0.35+0.65*rnd();}
  const bz=new Float32Array(NP); for(let k=0;k<NP;k++)bz[k]=Math.pow(rnd(),1.6);   // buzz-saw: blade-to-blade shock differences give every shaft order its own fixed level
  let am1=0,am2=0,am3=0, crk=0, crkLP=0, thump=0, thPh=0, surge=0, abSeen=0, sgSeen=0, igT=0, igE=0, lgSeen=0, lightE=0, stPh=0, stE=0, abFl=0, abE=0;
  let agcMs=1e-4, agcG=1, pkEnv=0; const kMs=1-Math.exp(-1/(sr*0.35)), kUp=1-Math.exp(-1/(sr*1.4)), kDn=1-Math.exp(-1/(sr*0.25)), kPkR=1-Math.exp(-1/(sr*0.12));
  const FB=new Float32Array(Math.ceil(sr*3)); let fbI=0, flyX=0, flyN=-1, flyLP=0, flyLP2=0;
  const sm={Vj:0,Vb:0,n1:0,n2:0,wf:0,heat:0,ab:0,tip:0,lit:0,st:0}; const kSm=1-Math.exp(-1/(sr*0.05));
  let blk=0, th=90, theta=90;
  function dirW(t){const r=t*Math.PI/180, front=Math.pow(Math.max(0,Math.cos(r/2)),3), jet=0.12+0.88*Math.exp(-Math.pow((t-145)/38,2)), side=0.6+0.4*Math.sin(r);return {front,jet,side};}
  function set(p){Object.assign(S,p);}
  function retune(){
    th=S.where==='front'?20:S.where==='rear'?150:S.where==='inside'?100:90;
    const Vj=Math.max(1,sm.Vj), fp=Math.max(30,(S.where==='rear'?0.09:S.where==='front'?0.25:0.18)*Vj/Math.max(0.02,S.Dj));
    coef(jA,'bp',fp,0.42);coef(jB,'lp',fp*3.2,0.6);coef(jC,'hp',fp*0.25,0.6);
    const fb=Math.max(30,0.2*Math.max(1,sm.Vb)/Math.max(0.05,S.Db)); coef(bA,'bp',fb,0.45);coef(bB,'lp',fb*3,0.6);
    coef(cA,'bp',S.micro?900:260,0.55);coef(cB,'lp',S.micro?4000:1100,0.7);            // combustion roar
    const fi=Math.max(200,S.micro?6000:2400)*(0.5+0.5*Math.max(sm.n1,sm.n2)); coef(inA,'bp',fi,0.6);coef(inB,'hp',300,0.7);   // intake rush
    coef(stA,'bp',S.micro?2600:4200,3);
    coef(cabLP,'lp',S.cabinK==='fighter'?1800:1200,0.6);coef(cabLP2,'lp',S.cabinK==='fighter'?2600:1700,0.6);
    // tones
    const f1=S.N1*sm.n1/60, f2=(S.kind==='turbofan'?S.N2*sm.n2:S.N1*sm.n1)/60, nyq=sr*0.45;
    let k=0; const put=(f,a)=>{if(k>=NP)return;if(f>40&&f<nyq&&a>1e-6){const w=2*Math.PI*f/sr;pr[k]=Math.cos(w);pi_[k]=Math.sin(w);pa[k]=a;}else pa[k]=0;k++;};
    if(S.kind==='turbofan'){const B=S.bFan, tip=sm.tip, sub=2*Math.pow(Math.min(1.3,tip),2);
      for(let h=1;h<=3;h++)put(B*f1*h,0.012*sub/h*(h===1?1:0.6));
      const bzA=Math.max(0,tip-0.97)*0.9;   // supersonic fan tips: a shock rides on every blade, each a little different
      for(let o=1;o<=Math.min(NP-12,2*B);o++)if(o%B)put(o*f1,bzA*0.006*bz[o]*Math.exp(-o/(B*0.9)));}
    const Bc=S.bComp, cmp=4*Math.pow(Math.max(S.kind==='turbofan'?sm.n2:sm.n1,0.01),1.5);
    put(Bc*f2,0.006*cmp); put(2*Bc*f2,0.0025*cmp); put((Bc+1)*f2,0.0012*cmp);
    if(S.micro){for(let h=1;h<=6;h++)put(h*f2,0.003*cmp/h*(h===2?1.5:1));}   // small, fast rotor: shaft-order scream
    put(S.bTurb*(S.kind==='turbofan'?f1:f2),0.002*cmp);
    while(k<NP){pa[k]=0;k++;}
  }
  function proc(outL,outR,n){
    for(let i=0;i<n;i++){
      if(((blk++)&63)===0){retune();for(let k=0;k<NP;k++){const m=Math.hypot(pc[k],ps[k])||1;pc[k]/=m;ps[k]/=m;}}
      sm.Vj+=(S.Vj-sm.Vj)*kSm; sm.Vb+=(S.Vb-sm.Vb)*kSm; sm.n1+=(S.n1-sm.n1)*kSm; sm.n2+=(S.n2-sm.n2)*kSm; sm.wf+=(S.wf-sm.wf)*kSm; sm.heat+=(S.heat-sm.heat)*kSm;
      sm.ab+=(S.ab-sm.ab)*kSm*0.5; sm.tip+=(S.tipM-sm.tip)*kSm; sm.lit+=((S.lit?1:0)-sm.lit)*kSm*0.3; sm.st+=((S.starter?1:0)-sm.st)*kSm*0.2;
      // where the listener is relative to the engine axis (changes continuously during a fly-by)
      let t=th; if(S.flyOn){const d=Math.max(1,S.flyD), x=flyX; t=Math.acos(Math.max(-1,Math.min(1,-x/Math.sqrt(d*d+x*x))))*180/Math.PI;}
      theta=t; const W=dirW(theta);
      const w=rnd()*2-1, p=pinkOf(w);
      am1+=(rnd()*2-1-am1)*0.0009; am2+=(rnd()*2-1-am2)*0.0003; am3+=(rnd()*2-1-am3)*0.004;
      // jet mixing noise: amplitude ∝ D·U^4 (Lighthill's eighth-power law)
      const uj=sm.Vj/300, ub=sm.Vb/300;
      let jet=run(jB,run(jA,run(jC,w)))*S.Dj*uj*uj*uj*uj*(1+0.25*am1);
      let byp=S.Vb>1?run(bB,run(bA,w))*S.Db*0.55*ub*ub*ub*ub*(1+0.2*am2):0;
      let y=(jet*1.6+byp)*W.jet;
      // crackle: hot, fast jets shed intermittent sharp shocklets
      const ck=Math.max(0,sm.Vj/560-1); if(ck>0&&rnd()<ck*0.0025*(0.4+W.jet))crk=(0.5+rnd())*Math.min(1.6,ck*1.5);
      if(crk>0.002){crkLP+=((rnd()<0.5?1:-0.3)*crk-crkLP)*0.7;y+=run(ckH,crkLP)*S.Dj*uj*uj*uj*0.35*W.jet;crk*=Math.exp(-1/(sr*0.00035));}
      // combustion roar: grows with the heat release; afterburner adds a deep flickering roar
      y+=run(cB,run(cA,p))*sm.wf*0.05*(0.6+0.4*W.jet)*(1+0.5*am3);
      if(sm.ab>0.01){abFl+=(rnd()*2-1-abFl)*0.01; y+=run(abB,run(abA,w))*sm.ab*S.Dj*1.4*(1+0.6*abFl)*(0.3+0.7*W.jet);}
      // intake and fan broadband rush
      const nn=Math.max(sm.n1,S.kind==='turbofan'?sm.n1:sm.n2), rush=run(inB,run(inA,w))*nn*nn*0.04*(S.kind==='turbofan'?2.2:1)*(0.4+0.6*W.front);
      y+=rush;
      // tones (blade passing, compressor whine, buzz-saw), forward arc
      let tn=0; for(let k=0;k<NP;k++){if(pa[k]===0)continue;const c=pc[k]*pr[k]-ps[k]*pi_[k];ps[k]=ps[k]*pr[k]+pc[k]*pi_[k];pc[k]=c;tn+=ps[k]*pa[k]*pg[k];}
      y+=tn*(1+0.3*am3)*(0.25+0.95*W.front)*(S.micro?1.6:1);
      // starter: air-turbine (big engines) or electric motor (micro) whine plus air rush
      if(sm.st>0.002){const fst=S.micro?12*Math.max(0.02,sm.n1)*S.N1/60:120*Math.max(0.02,S.kind==='turbofan'?sm.n2:sm.n1)*(S.kind==='turbofan'?S.N2:S.N1)/60;stPh+=2*Math.PI*Math.min(sr*0.4,fst)/sr;if(stPh>1e5)stPh-=2*Math.PI*1e4;
        y+=sm.st*(0.003*Math.sin(stPh)+0.0015*Math.sin(2.01*stPh)+0.006*run(stA,w));}
      // igniters: a sharp snap about twice a second while starting
      if(S.ign){igT-=1/sr;if(igT<=0){igT=S.micro?0.12:0.55+0.1*rnd();igE=1;}} if(igE>0.002){y+=run(igB,run(igA,w*igE))*0.09;igE*=Math.exp(-1/(sr*0.004));}
      // light-off and afterburner light: a soft 'whump'; surge: a bang
      if(S.lightN!==lgSeen){lgSeen=S.lightN;lightE=Math.max(lightE,S.micro?0.6:0.8);}
      if(S.abN!==abSeen){abSeen=S.abN;thump=Math.max(thump,1.2);}
      if(S.surgeN!==sgSeen){sgSeen=S.surgeN;surge=1;thump=Math.max(thump,1.6);}
      if(lightE>0.002){y+=run(thA,w)*lightE*0.5*(S.micro?0.3:1);lightE*=Math.exp(-1/(sr*0.35));}
      if(thump>0.002){thPh+=2*Math.PI*(S.micro?90:45)/sr;y+=thump*(0.35*Math.sin(thPh)+0.4*run(thA,w))*(S.micro?0.4:1.2);thump*=Math.exp(-1/(sr*0.12));}
      if(surge>0.002){y+=surge*w*0.6*(S.micro?0.5:1);surge*=Math.exp(-1/(sr*0.03));}
      // inside: cabin or cockpit walls take the top off; buzz-saw and low roar come through
      if(S.inside){const a=run(cabLP2,run(cabLP,y))*1.6, v=S.speed/250; y=a+run(wn,p)*0.02*v*v+tn*0.4;}
      y*=(1-S.off)*(S.gain||1);
      let z=y*0.42;
      if(S.agc){agcMs+=(z*z-agcMs)*kMs;const lvl=Math.sqrt(agcMs)+1e-5;const want=Math.min(8,Math.max(0.5,Math.pow(0.11/lvl,0.7)));agcG+=(want-agcG)*(want>agcG?kUp:kDn);z*=agcG;
        const a=Math.abs(z);pkEnv=a>pkEnv?a:pkEnv+(a-pkEnv)*kPkR;if(pkEnv>0.55)z*=0.55/pkEnv;}
      let zL=z, zR=z;
      FB[fbI]=z;
      if(S.flyOn){if(S.flyN!==flyN){flyN=S.flyN;flyX=S.flyX0;} flyX+=S.flyV/sr;
        const d=Math.max(1,S.flyD), r1=Math.sqrt(d*d+flyX*flyX), r2=Math.sqrt(d*d+flyX*flyX+4*1.6*Math.min(d,30));
        const rd=r=>{const q=fbI-r/343*sr,i0=Math.floor(q),f=q-i0,L=FB.length;return FB[(i0%L+L)%L]*(1-f)+FB[((i0+1)%L+L)%L]*f;};
        const yy=rd(r1)*(d/r1)+0.5*rd(r2)*(d/r2), a=1-Math.exp(-2*Math.PI*Math.min(18000,20000/(1+r1/60))/sr); flyLP+=(yy-flyLP)*a; flyLP2+=(flyLP-flyLP2)*a;
        const pan=0.6*Math.max(-1,Math.min(1,flyX/r1)); zL=flyLP2*Math.sqrt(1-pan)*1.2; zR=flyLP2*Math.sqrt(1+pan)*1.2;}
      fbI=(fbI+1)%FB.length;
      outL[i]=S.vol*Math.tanh(zL); if(outR)outR[i]=S.vol*Math.tanh(zR);
    }
  }
  return {set,proc,state:S};
}
