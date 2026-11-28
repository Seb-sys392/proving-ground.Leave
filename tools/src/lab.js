
const $=id=>document.getElementById(id);
const DT=1/8000, TAU=Math.PI*2, SLOWS=[1,2,5,10,20,50,100,200], CN=['FL','FR','RL','RR'], CNL=['front left','front right','rear left','rear right'];
const S={car:'tt',road:'whoops',size:1,kmh:70,slow:0,view:'3d',cam:'chase',col:'vel',listen:'shock',mic:0,vol:60,sel:0,axTab:0,setups:{},rig:'heave',grp:{}};
try{Object.assign(S,JSON.parse(localStorage.getItem('susplab')||'{}'));}catch(e){}
if(!CARS[S.car])S.car='tt'; if(!ROADS[S.road])S.road='whoops';
const save=()=>{try{localStorage.setItem('susplab',JSON.stringify(S))}catch(e){}};
let CAR=CARS[S.car], sv=null, road=null, roadKey='', paused=false, brakeOn=false, accOn=false, slalom=false;
const offroad=()=>CAR.trav[0]>0.2;
const VMAX=()=>CAR.trav[0]*CAR.mr[0]>0.25?3:CAR.trav[0]*CAR.mr[0]>0.14?2:1.2;
// ---------- set-up ----------
const defAx=a=>({type:CAR.sh.type,worn:false,comp:10,reb:10,gas:null,kf:1,sag:null,clicks:null});
function setup(){let s=S.setups[S.car]; if(!s){s={ax:[defAx(0),defAx(1)],arbOff:[0,0],live:true};S.setups[S.car]=s;} return s;}
const simOpts=su=>({ax:su.ax.map(a=>({type:a.type,worn:a.worn,springK:a.kf,gas:a.gas,comp:a.comp,reb:a.reb,clicks:a.clicks})),sag:su.ax.map(a=>a.sag),arbOff:su.arbOff});
function build(){
 const su=setup(), X=sv?sv.X:0, V=sv?sv.V:S.kmh/3.6;
 sv=createSim(CAR,simOpts(su));
 const key=S.road+'|'+S.size+'|'+CAR.tf;
 if(key!==roadKey){road=buildRoad(S.road==='rig'?'smooth':S.road,{track:CAR.tf,size:S.size,seed:11});if(S.road==='rig')road.kind='rig';roadKey=key;}
 setRoad(sv,road); sv.rig=S.rig; sv.rigAmp=S.size; sv.liveOff=!su.live; sv.V=S.road==='rig'?0:V; settle(sv); sv.X=X;
 for(const c of sv.C)c.rPrev=null;
 resetStats(); rebuildCar3D(); setupUI(); sendCfg(); chartsDirty=true;
}
// ---------- controls ----------
function seg(id,opts,get,set){const el=$(id);el.innerHTML=opts.map(([v,t])=>`<button type="button" data-v="${v}">${t}</button>`).join('');
 const sync=()=>{for(const b of el.children)b.setAttribute('aria-pressed',String(String(get())===b.dataset.v));};
 el.onclick=e=>{const b=e.target.closest('button');if(!b)return;set(b.dataset.v);sync();save();};sync();return sync;}
const groups=['Cars','Trucks and 4×4','Desert racing'];
$('car').innerHTML=groups.map(g=>`<optgroup label="${g}">`+Object.entries(CARS).filter(([k,c])=>c.group===g).map(([k,c])=>`<option value="${k}">${c.name}</option>`).join('')+'</optgroup>').join('');
$('car').value=S.car; $('car').onchange=()=>{S.car=$('car').value;CAR=CARS[S.car];S.axTab=0;save();carLabels();build();};
$('road').innerHTML=Object.entries(ROADS).map(([k,t])=>`<option value="${k}">${t}</option>`).join('');
$('road').value=S.road; $('road').onchange=()=>{S.road=$('road').value;if(S.road==='whoops'||S.road==='jump'||S.road==='rocks')S.size=offroad()?1:0.5;else S.size=1;$('size').value=S.size;save();build();roadLabels();};
const spdEl=$('spd'); spdEl.value=S.kmh; spdEl.oninput=()=>{S.kmh=+spdEl.value;roadLabels();save();};
const sizeEl=$('size'); sizeEl.value=S.size; let sizeT=0; sizeEl.oninput=()=>{S.size=+sizeEl.value;roadLabels();save();clearTimeout(sizeT);sizeT=setTimeout(build,250);};
const slowEl=$('slow'); slowEl.value=S.slow; slowEl.oninput=()=>{S.slow=+slowEl.value;roadLabels();save();};
seg('segRig',[['heave','Heave'],['pitch','Pitch'],['roll','Roll'],['warp','Warp']],()=>S.rig,v=>{S.rig=v;if(sv)sv.rig=v;});
function roadLabels(){$('oSpd').textContent=S.road==='rig'?'— (on the rig)':S.kmh+' km/h';$('oSize').textContent='×'+S.size.toFixed(2);
 $('oSlow').textContent=S.slow?`1/${SLOWS[S.slow]} of real time`:'Real time (1:1)'; $('rigWrap').hidden=S.road!=='rig'; spdEl.disabled=S.road==='rig';}
function carLabels(){const c=CAR, su=setup();
 $('spec').textContent=`${c.m} kg · ${(c.wf*100).toFixed(0)}% front · travel ${Math.round(c.trav[0]*1000)} / ${Math.round(c.trav[1]*1000)} mm · ${TYPES[su.ax[0].type]}`;
 $('note').textContent=c.note; spdEl.max=offroad()?160:220;}
const holdBtn=(id,on)=>{const b=$(id);b.addEventListener('contextmenu',e=>e.preventDefault());b.addEventListener('pointerdown',e=>{on(true);try{b.setPointerCapture(e.pointerId)}catch(_){}});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>on(false));};
holdBtn('brk',v=>brakeOn=v); holdBtn('acc',v=>accOn=v);
const slB=$('slalom'); slB.onclick=()=>{slalom=!slalom;slB.setAttribute('aria-pressed',String(slalom));slB.textContent=slalom?'Slalom on':'Slalom off';};
const pB=$('pause'); const syncP=()=>{pB.setAttribute('aria-pressed',String(paused));pB.textContent=paused?'Resume':'Pause';}; pB.onclick=()=>{paused=!paused;syncP();};
$('resetStats').onclick=()=>resetStats();
const typing=e=>['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)&&e.target.type!=='range';
addEventListener('keydown',e=>{if(typing(e))return;if(e.code==='KeyB')brakeOn=true;if(e.code==='KeyA')accOn=true;if(e.code==='Space'&&!e.repeat){paused=!paused;syncP();e.preventDefault();}});
addEventListener('keyup',e=>{if(e.code==='KeyB')brakeOn=false;if(e.code==='KeyA')accOn=false;});
const latEl=$('lat'); latEl.value=S.lat||0; const latLab=()=>$('oLat').textContent=(S.lat||0).toFixed(2)+' g'; latLab(); latEl.oninput=()=>{S.lat=+latEl.value;latLab();save();};
seg('segDir',[['left','Turning left'],['right','Turning right']],()=>S.latDir||'left',v=>{S.latDir=v;});
$('recover').onclick=()=>{sv.X+=30;build();};
for(const d of document.querySelectorAll('details.grp')){const g=d.dataset.g;if(S.grp&&S.grp[g]!=null)d.open=S.grp[g];d.addEventListener('toggle',()=>{S.grp[g]=d.open;save();});}
seg('segView',[['3d','3D'],['2d','2D']],()=>S.view,v=>{S.view=v;viewMode();});
seg('segCam',[['chase','Chase'],['side','Side'],['front','Front'],['shock','Shock']],()=>S.cam,v=>{S.cam=v;camPreset();});
seg('segSel',CN.map((n,i)=>[i,n]),()=>S.sel,v=>{S.sel=+v;resetHist();chartsDirty=true;if(S.cam==='shock')camPreset();});
seg('segAx',[[0,'Front'],[1,'Rear']],()=>S.axTab,v=>{S.axTab=+v;setupUI();});
seg('segLis',[['shock','Mic on a shock'],['cabin','In the cabin'],['out','Trackside']],()=>S.listen,v=>{S.listen=v;$('micWrap').hidden=v!=='shock';sendCfg();});
$('micWrap').hidden=S.listen!=='shock';
seg('segMic',[...CN.map((n,i)=>[i,n]),[-1,'All four']],()=>S.mic,v=>{S.mic=+v;sendCfg();});
const volEl=$('vol'); volEl.value=S.vol; const volLab=()=>$('oVol').textContent=S.vol+'%'; volLab(); volEl.oninput=()=>{S.vol=+volEl.value;volLab();save();sendCfg();};
// shock set-up panel
$('stype').innerHTML=Object.entries(TYPES).map(([k,t])=>`<option value="${k}">${t}</option>`).join('');
const AX=()=>setup().ax[S.axTab];
$('stype').onchange=()=>{const a=AX();a.type=$('stype').value;a.clicks=null;a.gas=null;save();carLabels();build();};
$('kf').oninput=()=>{AX().kf=+$('kf').value;kLab();};$('kf').onchange=()=>{save();build();};
$('sag').oninput=()=>{AX().sag=+$('sag').value;sagLab();};$('sag').onchange=()=>{save();build();};
$('gas').oninput=()=>{AX().gas=+$('gas').value;gasLab();for(const sh of axShocks())tune(sh,AX());save();chartsDirty=true;};
const wB=$('worn'); wB.onclick=()=>{AX().worn=!AX().worn;save();build();};
const aB=$('arb'); aB.onclick=()=>{const su=setup();su.arbOff[S.axTab]=su.arbOff[S.axTab]?0:1;save();build();};
const lB=$('live'); lB.onclick=()=>{const su=setup();su.live=!su.live;sv.liveOff=!su.live;if(!su.live){sv.live=0;for(const sh of sv.shocks)sh.live=0;}save();setupUI();};
$('mirror').onclick=()=>{const su=setup(),a=su.ax[S.axTab];su.ax[1-S.axTab]={...a,clicks:a.clicks?a.clicks.slice():null,sag:null,kf:a.kf};save();build();};
$('stock').onclick=()=>{delete S.setups[S.car];save();carLabels();build();};
const axShocks=()=>sv.shocks.filter(sh=>sh.ax===S.axTab);
const kLab=()=>{$('oK').textContent=`${(CAR.fr[S.axTab]*AX().kf).toFixed(2)} Hz ride frequency`;};
const sagLab=()=>$('oSag').textContent=Math.round((AX().sag!=null?AX().sag:CAR.sag[S.axTab])*100)+'% of travel';
const gasLab=()=>$('oGas').textContent=(AX().gas!=null?AX().gas:(axShocks()[0].gas0-1.013e5)/1e5).toFixed(1)+' bar';
function setupUI(){if(!sv)return;const a=AX(), su=setup(), sh=axShocks()[0];
 $('stype').value=a.type; $('kf').value=a.kf; $('sag').value=a.sag!=null?a.sag:CAR.sag[S.axTab]; $('gas').value=a.gas!=null?a.gas:((sh.gas0-1.013e5)/1e5);
 $('oK').textContent=`${(sh.kw/1000).toFixed(1)} N/mm at the wheel (${(CAR.fr[S.axTab]*a.kf).toFixed(2)} Hz)`; sagLab(); gasLab();
 wB.setAttribute('aria-pressed',String(a.worn)); wB.textContent=a.worn?'Worn shocks':'New shocks';
 const off=su.arbOff[S.axTab]; aB.setAttribute('aria-pressed',String(!off)); aB.textContent=off?'Anti-roll bar off':'Anti-roll bar on'; aB.hidden=!CAR.arb[S.axTab];
 lB.hidden=!CAR.live; lB.setAttribute('aria-pressed',String(su.live)); lB.textContent=su.live?'Live Valve on':'Live Valve off';
 const rows=[['comp','Compression (piston)','var(--comp)','Low and high speed shims'],['reb','Rebound (piston)','var(--reb)','Low and high speed shims']];
 let h=rows.map(([k,n,c,z])=>`<i class="dot" style="background:${c}"></i><span>${n}</span><span class="z">${z}</span><button data-k="${k}" data-d="-1" aria-label="${n} softer">−</button><b>${a[k]}/20</b><button data-k="${k}" data-d="1" aria-label="${n} firmer">+</button>`);
 sh.tubes.forEach((t,i)=>{const nm=t.d==='c'?'Compression tube '+(1+sh.tubes.filter((u,j)=>u.d==='c'&&j<i).length):t.d==='r'?'Rebound tube '+(1+sh.tubes.filter((u,j)=>u.d==='r'&&j<i).length):'Bypass holes '+(i+1);
  const col=t.d==='c'?'var(--comp)':t.d==='r'?'var(--reb)':'var(--gold)', z=`${Math.round(t.a*100)}–${Math.round(t.b*100)}% of stroke`;
  h.push(t.check?`<i class="dot" style="background:${col}"></i><span>${nm}</span><span class="z">${z}</span><button data-t="${i}" data-d="-1" aria-label="${nm} softer">−</button><b>${t.clicks}/20</b><button data-t="${i}" data-d="1" aria-label="${nm} firmer">+</button>`
   :`<i class="dot" style="background:${col}"></i><span>${nm}</span><span class="z">${z}</span><span></span><b style="font-weight:500;color:var(--mute)">fixed</b><span></span>`);});
 $('clk').innerHTML=h.join('');
 $('clk').querySelectorAll('button').forEach(b=>b.onclick=()=>{const d=+b.dataset.d;
  if(b.dataset.k){const k=b.dataset.k;const nv=Math.max(0,Math.min(20,a[k]+d));if(nv===a[k])return;a[k]=nv;}
  else{const i=+b.dataset.t;a.clicks=a.clicks||sh.tubes.map(t=>t.clicks);const nv=Math.max(0,Math.min(20,a.clicks[i]+d));if(nv===a.clicks[i])return;a.clicks[i]=nv;}
  for(const s2 of axShocks())tune(s2,a); save(); setupUI(); chartsDirty=true; adjClick();});
}
// ---------- statistics and logs ----------
const LOGN=1200; let LG=null, hist=null, st=null;
function resetStats(){LG={i:0,n:0,tr:[0,1,2,3].map(()=>new Float32Array(LOGN)),ty:[0,1,2,3].map(()=>new Float32Array(LOGN)),acc:new Float32Array(LOGN),pit:new Float32Array(LOGN),trail:[],fc:[[],[],[],[]]};
 st={acc2:0,ft:[0,0,0,0],ft2:[0,0,0,0],peak:0,bot:0,top:0,air:0,lastBot:-9,lastCav:[0,0,0,0],chLP:0,ftLP:[0,0,0,0]}; resetHist();}
function resetHist(){hist={b:new Float64Array(60),n:0};}
// ---------- simulation loop ----------
let last=performance.now(), stepAcc=0, chartsDirty=true, chartT=0;
const STR={hs:[0,1,2,3].map(()=>new Float32Array(64)),pf:[0,1,2,3].map(()=>new Float32Array(64)),cv:[0,1,2,3].map(()=>new Float32Array(64)),ch:new Float32Array(64),sq:new Float32Array(64),sf:new Float32Array(64).fill(900)};
function drive(dt){const k=sv.ctl;
 if(S.road==='rig'){k.vt=0;k.ax=0;k.ay=0;sv.vx=0;sv.V=0;sv.ax=0;sv.ay=0;return;}
 k.vt=S.kmh/3.6; k.ax=brakeOn?-0.9*9.81:accOn?0.4*9.81:0;
 const g=(S.lat||0)*9.81; k.ay=slalom?g*Math.sin(TAU*0.4*sv.t):g*(S.latDir==='right'?-1:1);}
function record(k){const vr=offroad()?1.6:0.7, dirt=['whoops','wash','rocks','rally','jump'].includes(S.road);
 let sq=0; for(const c of sv.C)if(c.Ft>0&&c.grip>0.8)sq=Math.max(sq,Math.pow((c.grip-0.8)/0.25,1.5)*Math.min(1,c.vslip/2)); STR.sq[k]=dirt?0:Math.min(1.5,sq); STR.sf[k]=900*Math.sqrt(0.33/CAR.rt);
 for(let c=0;c<4;c++){const sh=sv.shocks[c]; let tj=0; for(const t of sh.tubes)if(t.Q){const A=needleA(t)*0.65*Math.max(0.05,t.cov);tj+=Math.pow(Math.abs(t.Q)/A/25,2);}
  const j=Math.abs(sh.v)/vr; STR.hs[c][k]=Math.min(2.5,0.5*j*j+0.6*tj+(sh.shimOpen?0.04:0)); STR.pf[c][k]=800+2400*Math.min(1.6,j)+300*Math.min(3,Math.sqrt(tj)); STR.cv[c][k]=sh.cav;}
 STR.ch[k]=Math.max(-3,Math.min(3,st.chv||0));}
const ENG={rpm:800,thr:0,blow:0.3,key:''};
function engTick(dtR){const c=engineSoundCfg(S.car); if(!c)return; if(ENG.key!==S.car){ENG.key=S.car;ENG.rpm=c.idle;}
 const v=paused?0:Math.abs(sv.V||0), f=Math.min(1,v/30), cruise=c.idle+(0.3*c.redline-c.idle)*f;
 let tg=cruise, th=0.12+0.15*f; if(paused){tg=c.idle;th=0;} else if(accOn){tg=Math.min(0.72*c.redline,cruise+0.38*c.redline);th=1;} else if(brakeOn){tg=Math.max(c.idle,cruise*0.88);th=0;}
 ENG.rpm+=(tg-ENG.rpm)*Math.min(1,dtR/(tg>ENG.rpm?0.35:0.55)); ENG.thr+=(th-ENG.thr)*Math.min(1,dtR/0.08); ENG.blow=0.22+0.65*ENG.thr;
 if(AU&&AU.on)AU.post({type:'eng',rpm:ENG.rpm,blow:ENG.blow,thr:ENG.thr,cut:0,listen:S.listen==='cabin'?'cabin':'chase'});}
function frame(now){
 const dtR=Math.min(0.05,(now-last)/1000); last=now; engTick(dtR);
 const rate=paused?0:1/SLOWS[S.slow], simDt=dtR*rate; stepAcc+=simDt/DT; let M=Math.floor(stepAcc); stepAcc-=M; if(M>800){M=800;stepAcc=0;}
 const N=Math.max(1,Math.min(60,Math.round(dtR*1000))), t0=sv.t, evs=[]; let k=-1;
 const sel=S.sel;
 for(let j=0;j<M;j++){
  drive(DT); simStep(sv,DT);
  // chassis vibration for the cabin sound: body acceleration and tyre-force ripple, high-passed
  let ft=0; for(let c=0;c<4;c++){const C=sv.C[c];st.ftLP[c]+=(C.Ft-st.ftLP[c])*0.002;ft+=(C.Ft-st.ftLP[c]);}
  st.chLP+=(sv.acc-st.chLP)*0.003; st.chv=(sv.acc-st.chLP)/9.81*0.6+ft/(CAR.m*9.81)*0.5;
  if(sv.C.every(c=>c.air))st.air+=DT;
  if((j&3)===0){const sh=sv.shocks[sel],vm=VMAX(),b=Math.floor((sh.v/vm*0.5+0.5)*60);if(b>=0&&b<60){hist.b[b]++;hist.n++;}}
  if(sv.t-(LG.tl||0)>=0.005){LG.tl=sv.t; const i=LG.i;
   for(let c=0;c<4;c++){const C=sv.C[c];LG.tr[c][i]=C.u/C.sh.trav*100;LG.ty[c][i]=C.Ft/1000; st.peak=Math.max(st.peak,C.u/C.sh.trav);
    st.ft[c]+=(C.Ft-st.ft[c])*0.0017; st.ft2[c]+=(C.Ft*C.Ft-st.ft2[c])*0.0017;}
   LG.acc[i]=sv.acc; LG.pit[i]=sv.th*57.3; LG.i=(i+1)%LOGN; LG.n=Math.min(LOGN,LG.n+1); st.acc2+=(sv.acc*sv.acc-st.acc2)*0.0017;
   const sh=sv.shocks[sel]; LG.trail.push([sh.v,sh.Fd]); if(LG.trail.length>160)LG.trail.shift();
   for(let c=0;c<4;c++){const C=sv.C[c],D=Math.max(1,C.D||1);LG.fc[c].push([C.Fyt/D,C.Fl/D]);if(LG.fc[c].length>90)LG.fc[c].shift();}}
  const kk=Math.floor(j*N/M); while(k<kk){k++;record(k);}
  for(let c=0;c<4;c++){const sh=sv.shocks[c]; if(sh.ev.length){for(const e of sh.ev){e.c=c;evs.push(e);if(e.k==='bump'||e.k==='bottom'){st.bot++;st.lastBot=performance.now();}if(e.k==='top')st.top++;} sh.ev.length=0;}}
  if(sv.events.length){for(const e of sv.events)evs.push(e);sv.events.length=0;}
 }
 while(k<N-1){k++;if(paused){for(let c=0;c<4;c++){STR.hs[c][k]=0;STR.cv[c][k]=0;}STR.ch[k]=0;STR.sq[k]=0;}else record(k);}
 if(AU&&AU.on){const ev=evs.slice(-80).map(e=>({o:simDt>0?(e.t-t0)/simDt*N:0,c:e.c,k:e.k,i:e.i||0,a:e.a}));
  AU.post({type:'frame',n:N,hs:STR.hs.map(a=>a.slice(0,N)),pf:STR.pf.map(a=>a.slice(0,N)),cv:STR.cv.map(a=>a.slice(0,N)),ch:STR.ch.slice(0,N),sq:STR.sq.slice(0,N),sf:STR.sf.slice(0,N),ev,sp:paused?0:sv.V,slow:SLOWS[S.slow]});}
 readouts(now); render(dtR*rate);
 if(now-chartT>90||chartsDirty){chartT=now;charts();chartsDirty=false;}
 drawCut(dtR);
 requestAnimationFrame(frame);
}
// ---------- readouts ----------
let roT=0;
function readouts(now){if(now-roT<120)return;roT=now;
 $('rSpd').textContent=Math.round(sv.V*3.6); $('rRide').textContent=Math.sqrt(st.acc2).toFixed(2);
 let g=0;for(let c=0;c<4;c++){const m=Math.max(1,st.ft[c]),v=Math.max(0,st.ft2[c]-m*m);g+=Math.sqrt(v)/m;} $('rGrip').textContent=Math.round(g/4*100)+'%';
 $('rTrav').textContent=Math.round(st.peak*100)+'%'; $('rBot').textContent=st.bot; $('rTop').textContent=st.top; $('rAir').textContent=st.air.toFixed(1)+' s';
 $('rLat').textContent=(Math.abs(sv.ay)/9.81).toFixed(2)+' g'; $('rLong').textContent=(sv.ax/9.81).toFixed(2)+' g'; $('rRim').textContent=sv.rims; $('rBeta').textContent=sv.axleGrip?sv.axleGrip.map(x=>Math.round(x*100)+'%').join(' / '):'—';
 $('recover').hidden=!sv.crash;
 const w=[]; if(sv.crash)w.push(`<span class="alarm">Crashed: ${sv.crash.msg}. The vehicle stopped.</span>`); else if(sv.dmgMsg)w.push(`<span class="alarm">Damage: ${sv.dmgMsg}</span>`);
 const dm=Math.max(...sv.C.map(c=>c.dmg)); if(!sv.crash&&dm>0.2)w.push(`<span class="alarm">Suspension damage ${Math.round(dm*100)}%: slow down</span>`);
 const ag=sv.axleGrip||[0,0]; if(!sv.crash&&Math.max(...ag)>0.85)w.push(`<span class="alarm">${ag[0]>ag[1]?'Front':'Rear'} tyres at ${Math.round(Math.max(...ag)*100)}% of their grip: ${ag[0]>ag[1]?'understeer':'oversteer'} is close</span>`);
 if(now-st.lastBot<900)w.push('<span class="alarm">Bottoming: the bump stops are taking the hit</span>');
 sv.shocks.forEach((sh,c)=>{if(sh.cav>0.15)w.push(`<span class="alarm">Cavitation in the ${CN[c]} shock: the oil is boiling behind the piston</span>`);});
 const hot=Math.max(...sv.shocks.map(s=>s.T)); if(hot>110)w.push(`<span class="alarm">Oil at ${Math.round(hot)} °C: the damping is fading</span>`); else if(hot>75)w.push(`<span style="color:var(--mute)">Oil warming: ${Math.round(hot)} °C</span>`);
 if(sv.C.every(c=>c.air))w.push('<span style="color:var(--mute)">All four wheels in the air</span>');
 if(sv.live)w.push('<span style="color:var(--mute)">Live Valve: compression firm</span>');
 if(S.road==='rig')$('rigF').textContent=`Post frequency now ${sv.rigF.toFixed(1)} Hz. Body resonance near ${CAR.fr[0].toFixed(1)} Hz, wheel hop near ${(Math.sqrt((CAR.kt+axShocks()[0].kw)/CAR.mu[0])/TAU).toFixed(0)} Hz.`;
 $('warn').innerHTML=w.join(' · ')||'<span style="color:var(--mute)">All shocks working normally</span>';
 // shock data table
 const sh=sv.shocks[S.sel], C=sv.C[S.sel], pg=gasP(sh,sh.s), qt=sh.tubes.reduce((a,t)=>a+Math.abs(t.Q),0), qa=Math.abs(sh.Aann*sh.v)+1e-9;
 const act=sh.tubes.filter(t=>t.cov>0.5).map(t=>t.d==='c'?'C':t.d==='r'?'R':'B').join(', ')||'none (piston only)';
 const rows=[['Shock',`${CNL[S.sel]} · ${TYPES[sh.type]} · ${Math.round(sh.pd*1000)} mm piston, ${Math.round(sh.S*1000)} mm stroke`],['Shaft position',`${Math.round(sh.s/sh.S*100)}% of stroke`],['Shaft speed',`${sh.v>=0?'compression':'rebound'} ${Math.abs(sh.v).toFixed(2)} m/s`],
  ['Damping force',`${Math.round(sh.Fd)} N`],['Total shock force (with gas, stops)',`${Math.round(sh.F)} N`],['Tubes uncovered here',act],
  ['Flow through the tubes',sh.tubes.length?`${Math.round(Math.min(1,qt/qa)*100)}% (${(qt*1000).toFixed(2)} L/s)`:'— (no bypass)'],['Gas pressure',`${((pg-1.013e5)/1e5).toFixed(1)} bar`],['Cavitation',sh.cav>0.01?`${Math.round(sh.cav*100)}%`:'none'],
  ['Suspension',`${C.g.name} · roll centre ${Math.round(sv.geo[C.a].rc*1000)} mm`],['Motion ratio now',`${(C.q?C.q.mr:0).toFixed(2)} (static ${C.g.MR0.toFixed(2)})`],
  ['Camber to the road',`${(C.g.solid?(C.sg*sv.axles[C.a].p*57.3):((C.q?C.q.cam:0)*57.3-C.sg*sv.ph*57.3)).toFixed(1)}°`],['Track change',`${Math.round((C.q?C.q.dy:0)*1000)} mm`],['Jacking and anti-pitch force',`${Math.round(C.J)} N`],
  ['Tyre',C.Ft>0?`${(C.Ft/1000).toFixed(1)} kN load · slip angle ${(C.alpha*57.3).toFixed(1)}° · slip ratio ${(C.kappa*100).toFixed(0)}%${C.flat?' · FLAT':''}`:'in the air'],['Tyre forces',`lateral ${(C.Fyt/1000).toFixed(1)} kN · longitudinal ${(C.Fl/1000).toFixed(1)} kN · grip used ${Math.round(C.grip*100)}%`],
  ['Oil temperature',`${sh.T.toFixed(0)} °C (bleed damping ×${viscOf(sh.T).toFixed(2)})`]];
 $('sdata').innerHTML=rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
}
// ---------- colours ----------
const probe=document.createElement('i');probe.style.display='none';document.body.appendChild(probe);
const cssC={};let cssTh='';
const css=n=>{const th=(document.documentElement.dataset.theme||'')+matchMedia('(prefers-color-scheme: dark)').matches;if(th!==cssTh){cssTh=th;for(const k in cssC)delete cssC[k];}
 if(!cssC[n]){probe.style.color=`var(${n})`;cssC[n]=getComputedStyle(probe).color;}return cssC[n];};
function heatA(x){x=Math.max(0,Math.min(1,x));const s=[[0,[40,70,160]],[0.3,[60,150,220]],[0.55,[240,200,40]],[0.78,[232,60,26]],[1,[255,245,230]]];
 for(let i=1;i<s.length;i++)if(x<=s[i][0]){const [a,ca]=s[i-1],[b,cb]=s[i];const f=(x-a)/(b-a);return ca.map((c,j)=>Math.round(c+(cb[j]-c)*f));}return [255,245,230];}
const heat=x=>`rgb(${heatA(x).join(',')})`;
// ---------- charts ----------
function fig(id){return {c:$(id),w:0,h:0};}
function prep(f){const r=f.c.getBoundingClientRect(),d=devicePixelRatio||1;if(r.width<10||r.height<10)return null;
 if(Math.abs(f.w-r.width)>0.5||Math.abs(f.h-r.height)>0.5){f.c.width=Math.round(r.width*d);f.c.height=Math.round(r.height*d);f.w=r.width;f.h=r.height;}
 const x=f.c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,f.w,f.h);return x;}
const nice=(lo,hi,n)=>{const sp=(hi-lo)/n,p=Math.pow(10,Math.floor(Math.log10(sp))),m=sp/p,st=(m<1.5?1:m<3?2:m<7?5:10)*p,o=[];for(let v=Math.ceil(lo/st)*st;v<=hi+1e-9;v+=st)o.push(Math.abs(v)<1e-9?0:v);return o;};
function axes(f,o){const x=prep(f);if(!x)return null;const L=o.left||46,R=o.right||10,T=8,B=24,w=f.w-L-R,h=f.h-T-B;
 const X=v=>L+(v-o.x0)/(o.x1-o.x0)*w, Y=v=>T+h-(v-o.y0)/(o.y1-o.y0)*h;
 x.font='12px Inter,sans-serif';x.strokeStyle=css('--line');x.fillStyle=css('--mute');x.lineWidth=1;
 const small=f.w<360;
 for(const v of nice(o.y0,o.y1,small?3:4)){x.beginPath();x.moveTo(L,Y(v));x.lineTo(L+w,Y(v));x.stroke();x.textAlign='right';x.textBaseline='middle';x.fillText((o.yf||String)(v),L-5,Y(v));}
 for(const v of nice(o.x0,o.x1,small?3:5)){x.textAlign='center';x.textBaseline='top';x.fillText((o.xf||String)(v),X(v),T+h+5);}
 if(o.zero){x.strokeStyle=css('--mute');x.beginPath();x.moveTo(L,Y(0));x.lineTo(L+w,Y(0));x.stroke();x.beginPath();x.moveTo(X(0),T);x.lineTo(X(0),T+h);x.stroke();}
 return {x,X,Y,L,T,w,h};}
const line=(a,pts,col,lw,dash)=>{const x=a.x;x.strokeStyle=col;x.lineWidth=lw||2;x.setLineDash(dash||[]);x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();x.setLineDash([]);};
const dot=(a,px,py,col,r)=>{a.x.fillStyle=col;a.x.beginPath();a.x.arc(px,py,r||5,0,TAU);a.x.fill();a.x.strokeStyle=css('--panel');a.x.lineWidth=2;a.x.stroke();};
const FG={FC:fig('cFC'),G:fig('cG'),FV:fig('cFV'),FP:fig('cFP'),H:fig('cH'),TR:fig('cTr'),TY:fig('cTy'),B:fig('cB')};
const kN=v=>Math.abs(v)>=1000?(v/1000).toFixed(Math.abs(v)>=10000?0:1)+'k':Math.round(v);
let fvCache={key:'',cur:null,firm:null,yM:1};
function charts(){
 const sh=sv.shocks[S.sel], vm=VMAX(), comp=css('--comp'), reb=css('--reb'), ink=css('--ink'), mute=css('--mute');

 // geometry through the travel
 {const C=sv.C[S.sel], g=C.g, N=g.N, xs=[], cm=[], mrs=[], dys=[]; for(let i=0;i<N;i+=3){const u=g.U[i]; if(u<0||u>g.trav)continue; xs.push(u/g.trav*100); cm.push(g.solid?0:g.cam[i]*57.3); mrs.push(g.mr[i]); dys.push(g.dy[i]*1000);}
  const cmin=Math.min(-1,...cm), cmax=Math.max(1,...cm), lo=Math.floor(cmin-0.5), hi=Math.ceil(cmax+0.5), mM=Math.max(1.2,...mrs)*1.1, dM=Math.max(20,...dys.map(Math.abs))*1.1;
  const a=axes(FG.G,{x0:0,x1:100,y0:lo,y1:hi,yf:v=>v+'°',xf:v=>v+'%',right:60});
  if(a&&xs.length){const Ym=v=>a.T+a.h-v/mM*a.h, Yd=v=>a.T+a.h/2-v/dM*a.h/2;
   line(a,xs.map((v,i)=>[a.X(v),a.Y(cm[i])]),ink,2.4); line(a,xs.map((v,i)=>[a.X(v),Ym(mrs[i])]),reb,2.2); line(a,xs.map((v,i)=>[a.X(v),Yd(dys[i])]),mute,1.6,[6,4]);
   const q=C.q||geoAt(g,C.u), un=Math.max(0,Math.min(100,C.u/g.trav*100)); dot(a,a.X(un),a.Y(g.solid?0:q.cam*57.3),ink); dot(a,a.X(un),Ym(q.mr),reb,4);
   a.x.fillStyle=reb;a.x.textAlign='left';a.x.textBaseline='middle';for(const v of nice(0,mM,3))a.x.fillText('MR '+v.toFixed(1),a.L+a.w+4,Ym(v));
   a.x.fillStyle=mute;a.x.textBaseline='top';a.x.fillText('droop',a.L+4,a.T+a.h-16);a.x.textAlign='right';a.x.fillText('bump',a.L+a.w-4,a.T+a.h-16);
   legendC(a,['camber','motion ratio','track change'],[ink,reb,mute],[[],[],[6,4]]);}
  $('capG').textContent=`${CNL[S.sel]}: ${g.name}. Camber (dark, degrees to the body${g.solid?'; a solid axle keeps the wheels square to the axle':''}), motion ratio (red, right scale) and track change (dashed, ±${Math.round(dM)} mm) from full droop to full bump; dot = now.`;}
 // force–velocity at this position
 const key=S.sel+'|'+Math.round(sh.s/sh.S*100)+'|'+Math.round(sh.T/3)+'|'+sh.live+'|'+sh.tubes.map(t=>t.clicks).join(',')+sh.pvC.cls.toFixed(0)+sh.pvR.cls.toFixed(0)+sh.gas.p0;
 if(key!==fvCache.key||chartsDirty){const vs=[];for(let i=-40;i<=40;i++)vs.push(i/40*vm);
  fvCache.cur=vs.map(v=>[v,staticForce(sh,sh.s,v)]); fvCache.firm=vs.map(v=>[v,staticForce(sh,0.93*sh.S,v)]);
  fvCache.yM=Math.max(...fvCache.firm.map(p=>Math.abs(p[1])),...fvCache.cur.map(p=>Math.abs(p[1])))*1.1; fvCache.key=key;}
 const yM=fvCache.yM;
 let a=axes(FG.FV,{x0:-vm,x1:vm,y0:-yM,y1:yM,zero:true,yf:kN,xf:v=>v+' m/s'});
 if(a){line(a,fvCache.firm.map(p=>[a.X(p[0]),a.Y(p[1])]),mute,1.4,[5,4]);
  line(a,fvCache.cur.filter(p=>p[0]>=0).map(p=>[a.X(p[0]),a.Y(p[1])]),comp,2.4); line(a,fvCache.cur.filter(p=>p[0]<=0).map(p=>[a.X(p[0]),a.Y(p[1])]),reb,2.4);
  const tr=LG.trail; if(tr.length>1)line(a,tr.map(p=>[a.X(Math.max(-vm,Math.min(vm,p[0]))),a.Y(Math.max(-yM,Math.min(yM,p[1])))]),ink,1.2);
  dot(a,a.X(Math.max(-vm,Math.min(vm,sh.v))),a.Y(Math.max(-yM,Math.min(yM,sh.Fd))),ink);
  a.x.fillStyle=mute;a.x.textAlign='left';a.x.textBaseline='top';a.x.fillText(sh.tubes.length?'dashed = bottom-out zone':'dashed = near full compression',a.L+6,a.T+2);}
 $('capFV').textContent=`${CNL[S.sel]} shock at ${Math.round(sh.s/sh.S*100)}% of stroke. Compression (blue) up, rebound (red) down; dot and trail = now.`;
 // force through the stroke
 const vt=offroad()?1:0.5; if(!fvCache.fp||fvCache.fpKey!==key.split('|').slice(2).join('|')+S.sel){const ps=[];for(let i=0;i<=60;i++){const p=i/60;ps.push([p,staticForce(sh,p*sh.S,vt),staticForce(sh,p*sh.S,-vt)]);}fvCache.fp=ps;fvCache.fpKey=key.split('|').slice(2).join('|')+S.sel;}
 const ps=fvCache.fp, fM=Math.max(...ps.map(p=>Math.max(p[1],-p[2])))*1.15;
 a=axes(FG.FP,{x0:0,x1:100,y0:-fM,y1:fM,zero:false,yf:kN,xf:v=>v+'%'});
 if(a){for(const t of sh.tubes){const col=t.d==='c'?comp:t.d==='r'?reb:css('--gold');a.x.globalAlpha=0.16;a.x.fillStyle=col;
   const y0=t.d==='r'?a.Y(0):a.T, y1=t.d==='c'?a.Y(0):a.T+a.h; a.x.fillRect(a.X(t.a*100),y0,a.X(t.b*100)-a.X(t.a*100),y1-y0);a.x.globalAlpha=1;}
  a.x.strokeStyle=mute;a.x.beginPath();a.x.moveTo(a.L,a.Y(0));a.x.lineTo(a.L+a.w,a.Y(0));a.x.stroke();
  line(a,ps.map(p=>[a.X(p[0]*100),a.Y(p[1])]),comp,2.4); line(a,ps.map(p=>[a.X(p[0]*100),a.Y(p[2])]),reb,2.4);
  const px=a.X(Math.max(0,Math.min(1,sh.s/sh.S))*100); a.x.strokeStyle=ink;a.x.setLineDash([4,3]);a.x.beginPath();a.x.moveTo(px,a.T);a.x.lineTo(px,a.T+a.h);a.x.stroke();a.x.setLineDash([]);
  a.x.fillStyle=mute;a.x.textAlign='left';a.x.textBaseline='top';a.x.fillText('extended',a.L+4,a.T+2);a.x.textAlign='right';a.x.fillText('compressed',a.L+a.w-4,a.T+2);}
 $('capFP').textContent=`Force at ±${vt} m/s shaft speed at each position; shaded bands = bypass zones (blue compression, red rebound).`;
 // histogram
 const hm=Math.max(1,...hist.b), hN=Math.max(1,hist.n);
 a=axes(FG.H,{x0:-vm,x1:vm,y0:0,y1:Math.max(1,Math.ceil(hm/hN*100*1.15)),yf:v=>v+'%',xf:v=>v+''});
 if(a){const bw=a.w/60; for(let i=0;i<60;i++){const v=((i+0.5)/60-0.5)*2*vm, h=hist.b[i]/hN*100; a.x.fillStyle=v>=0?comp:reb; a.x.fillRect(a.L+i*bw+0.5,a.Y(h),bw-1,a.Y(0)-a.Y(h));}
  const ls=offroad()?0.3:0.075; let q=[0,0,0,0]; for(let i=0;i<60;i++){const v=((i+0.5)/60-0.5)*2*vm;q[v<0?(v<-ls?0:1):(v<ls?2:3)]+=hist.b[i];}
  a.x.strokeStyle=mute;a.x.setLineDash([3,3]);for(const v of [-ls,ls]){a.x.beginPath();a.x.moveTo(a.X(v),a.T);a.x.lineTo(a.X(v),a.T+a.h);a.x.stroke();}a.x.setLineDash([]);
  a.x.font='12px Inter,sans-serif';a.x.fillStyle=ink;a.x.textBaseline='top';const pc=i=>Math.round(q[i]/hN*100)+'%';
  a.x.textAlign='left';a.x.fillText('high '+pc(0),a.L+4,a.T+2);a.x.textAlign='right';a.x.fillText('high '+pc(3),a.L+a.w-4,a.T+2);
  a.x.textAlign='center';a.x.fillText('low '+pc(1)+' | '+pc(2),a.X(0),a.T+18);}
 $('capH').textContent=`${CNL[S.sel]} shaft speed (m/s), rebound left, compression right. Low and high speed split at ${offroad()?0.3:0.075} m/s.`;
 // time traces
 const n=LG.n, idx=i=>(LG.i-n+i+LOGN)%LOGN, tx=(a,i)=>a.X(-6+i/(LOGN-1)*6*(LOGN/LOGN));
 const XS=i=>-(n-1-i)*0.005, cols=[ink,ink,reb,reb], dsh=[[],[5,4],[],[5,4]];

 // friction circle
 {a=axes(FG.FC,{x0:-1.3,x1:1.3,y0:-1.3,y1:1.3,zero:true,yf:v=>v.toFixed(1),xf:v=>v.toFixed(1),left:40});
  if(a){const cx=a.X(0),cy=a.Y(0),rx=a.X(1)-cx,ry=cy-a.Y(1); a.x.strokeStyle=mute;a.x.setLineDash([5,4]);a.x.beginPath();a.x.ellipse(cx,cy,rx,ry,0,0,TAU);a.x.stroke();a.x.setLineDash([]);
   for(let c=0;c<4;c++){const tr=LG.fc[c]; if(tr.length>1)line(a,tr.map(p=>[a.X(p[0]),a.Y(p[1])]),cols[c],1.2,dsh[c]); const p=tr[tr.length-1]; if(p)dot(a,a.X(p[0]),a.Y(p[1]),cols[c],4);}
   a.x.fillStyle=mute;a.x.font='12px Inter,sans-serif';a.x.textAlign='left';a.x.textBaseline='top';a.x.fillText('drive',cx+4,a.T+2);a.x.textBaseline='bottom';a.x.fillText('brake',cx+4,a.T+a.h-2);a.x.textAlign='right';a.x.fillText('right →',a.L+a.w-2,cy-3);
   legendC(a,['FL','FR','RL','RR'],cols,dsh);}}
 a=axes(FG.TR,{x0:-6,x1:0,y0:-10,y1:110,yf:v=>v+'%',xf:v=>v+' s'});
 if(a&&n>1){a.x.strokeStyle=mute;a.x.setLineDash([3,3]);a.x.beginPath();a.x.moveTo(a.L,a.Y(86));a.x.lineTo(a.L+a.w,a.Y(86));a.x.stroke();a.x.setLineDash([]);
  for(let c=0;c<4;c++){const pts=[];for(let i=0;i<n;i+=2)pts.push([a.X(XS(i)),a.Y(LG.tr[c][idx(i)])]);line(a,pts,cols[c],1.6,dsh[c]);}
  legendC(a,['FL','FR','RL','RR'],cols,dsh);}
 let tyM=0; for(let c=0;c<4;c++)for(let i=0;i<n;i+=4)tyM=Math.max(tyM,LG.ty[c][idx(i)]); tyM=Math.max(5,Math.ceil(tyM*1.1/5)*5);
 a=axes(FG.TY,{x0:-6,x1:0,y0:0,y1:tyM,yf:v=>v+' kN',xf:v=>v+' s',left:52});
 if(a&&n>1){for(let c=0;c<4;c++){const pts=[];for(let i=0;i<n;i+=2)pts.push([a.X(XS(i)),a.Y(LG.ty[c][idx(i)])]);line(a,pts,cols[c],1.6,dsh[c]);} legendC(a,['FL','FR','RL','RR'],cols,dsh);}
 let aM=2; for(let i=0;i<n;i+=4)aM=Math.max(aM,Math.abs(LG.acc[idx(i)])); aM=Math.ceil(aM*1.1);
 let pM=1; for(let i=0;i<n;i+=4)pM=Math.max(pM,Math.abs(LG.pit[idx(i)])); pM=Math.ceil(pM*1.2);
 a=axes(FG.B,{x0:-6,x1:0,y0:-aM,y1:aM,yf:v=>v+'',xf:v=>v+' s',right:34});
 if(a&&n>1){const p1=[],p2=[];for(let i=0;i<n;i+=2){p1.push([a.X(XS(i)),a.Y(LG.acc[idx(i)])]);p2.push([a.X(XS(i)),a.T+a.h/2-LG.pit[idx(i)]/pM*a.h/2]);}
  line(a,p1,ink,1.6);line(a,p2,reb,1.6); a.x.fillStyle=reb;a.x.textAlign='left';a.x.textBaseline='middle';for(const v of [-pM,0,pM])a.x.fillText(v+'°',a.L+a.w+4,a.T+a.h/2-v/pM*a.h/2);
  a.x.fillStyle=mute;a.x.textBaseline='top';a.x.fillText('m/s²',a.L+4,a.T+2);}
}
function legendC(a,names,cols,dsh){const x=a.x;x.font='12px Inter,sans-serif';x.textBaseline='middle';let px=a.L+6;const py=a.T+10;
 names.forEach((n,i)=>{x.strokeStyle=cols[i];x.lineWidth=2;x.setLineDash(dsh[i]);x.beginPath();x.moveTo(px,py);x.lineTo(px+18,py);x.stroke();x.setLineDash([]);x.fillStyle=css('--ink');x.textAlign='left';x.fillText(n,px+22,py);px+=30+x.measureText(n).width;});}
// ---------- shock cutaway ----------
const CF=fig('cut'); let flowPh=[0,0,0,0,0,0,0], pistPh=0;
function pCol(p){return heat(Math.log(Math.max(2e3,p)/2e3)/Math.log(3e7/2e3));}
function drawCut(dtR){
 const x=prep(CF); if(!x)return; const W=CF.w,H=CF.h, sh=sv.shocks[S.sel], ink=css('--ink'), mute=css('--mute'), line_=css('--line'), panel=css('--panel');
 const comp=css('--comp'), reb=css('--reb'), gold=css('--gold');
 const Lb=sh.S+0.07, Eext=2*sh.S+0.07+0.06, k=(H-56)/Eext, x0=Math.max(150,W*0.42), bw=Math.min(78,Math.max(46,sh.pd*k*1.1)), rw=Math.max(10,bw*sh.rd/sh.pd);
 const yT=30, yB=yT+Lb*k, s=Math.max(-0.01,Math.min(sh.S*1.01,sh.s)), yP=yT+(Lb-0.035-s)*k, yEye=yT+(Eext-0.06-s)*k;
 const pg=gasP(sh,sh.s), dp=sh.dp, pc=dp>=0?pg+sh.base*dp:pg, pr=pc-dp;
 x.font='12px Inter,sans-serif'; x.lineJoin='round';
 // reservoir (bypass, coilover): nitrogen above a floating piston
 const hasRes=sh.type!=='twin'&&sh.type!=='mono';
 const rx=x0-bw/2-46, rwid=30, ry0=yT+6, rh=Math.min(Lb*k*0.55,170);
 if(hasRes){const ifp=Math.min(0.85,0.35+0.5*(sh.Arod*Math.max(0,sh.s))/(sh.gas.V0*0.9)); const yi=ry0+rh*(1-ifp);
  x.fillStyle=css('--gas');x.globalAlpha=0.55;x.fillRect(rx,ry0,rwid,yi-ry0);x.globalAlpha=1; x.fillStyle=pCol(pc);x.fillRect(rx,yi,rwid,ry0+rh-yi);
  x.fillStyle=ink;x.fillRect(rx-1,yi-3,rwid+2,6); x.strokeStyle=ink;x.lineWidth=2;x.strokeRect(rx,ry0,rwid,rh);
  x.beginPath();x.moveTo(rx+rwid,ry0+rh-10);x.lineTo(x0-bw/2,ry0+rh-10);x.stroke();
  lab(x,'Nitrogen',rx-4,ry0+10,'right',mute);lab(x,'reservoir',rx-4,ry0+25,'right',mute);}
 // body tube and chambers
 x.fillStyle=pCol(pc);x.fillRect(x0-bw/2,yT,bw,yP-yT);
 x.fillStyle=pCol(pr);x.fillRect(x0-bw/2,yP,bw,yB-yP);
 if(sh.cav>0.05){x.fillStyle='rgba(255,255,255,0.85)';for(let i=0;i<Math.round(sh.cav*40);i++){const bx=x0-bw/2+4+Math.random()*(bw-8),by=yP+4+Math.random()*Math.min(60,yB-yP-8);x.beginPath();x.arc(bx,by,1.5+Math.random()*2.5,0,TAU);x.fill();}}
 if(!hasRes&&sh.type==='mono'){const yi=yT+12+Math.max(0,sh.s)*k*0.2;x.fillStyle=css('--gas');x.globalAlpha=0.55;x.fillRect(x0-bw/2,yT,bw,yi-yT);x.globalAlpha=1;x.fillStyle=ink;x.fillRect(x0-bw/2,yi-3,bw,6);}
 if(sh.type==='twin'){x.strokeStyle=ink;x.lineWidth=1;x.strokeRect(x0-bw/2-9,yT+4,bw+18,Lb*k-4);}
 x.strokeStyle=ink;x.lineWidth=3;x.strokeRect(x0-bw/2,yT,bw,Lb*k);
 // shaft, bump stop, eye
 x.fillStyle=css('--mute');x.fillRect(x0-rw/2,yP,rw,yEye-yP);
 const bsH=sh.bumpLen*k, bsY=yEye-14-bsH; x.fillStyle=ink;x.globalAlpha=0.75;x.fillRect(x0-rw*1.4,bsY,rw*2.8,bsH);x.globalAlpha=1;
 x.strokeStyle=ink;x.lineWidth=3;x.beginPath();x.arc(x0,yEye,11,0,TAU);x.stroke();
 // piston with shim stack; dots for flow through it
 x.fillStyle=ink;x.fillRect(x0-bw/2+2,yP-7,bw-4,14);
 const fp=sh.flowP/sh.Aann; pistPh+=fp*dtR*120; x.fillStyle=panel;
 for(let i=0;i<3;i++){const px=x0-bw/2+8+i*(bw-16)/2, py=yP-7+((pistPh*6+i*5)%14+14)%14; if(Math.abs(fp)>0.005){x.beginPath();x.arc(px,py,2,0,TAU);x.fill();}}
 x.strokeStyle=sh.shimOpen?css('--red'):mute;x.lineWidth=2;for(let i=0;i<3;i++){const yy=yP+(fp>=0?-9-i*2.5:9+i*2.5);x.beginPath();x.moveTo(x0-bw*0.3,yy);x.lineTo(x0+bw*0.3,yy);x.stroke();}
 // bypass tubes on the right
 const portY=q=>yT+(Lb-0.035-q*sh.S)*k;
 sh.tubes.forEach((t,i)=>{const tx=x0+bw/2+16+i*18, ya=portY(t.a), yb=portY(t.b), col=t.d==='c'?comp:t.d==='r'?reb:gold, fl=Math.abs(t.Q)>1e-6;
  x.globalAlpha=fl?1:0.38; x.strokeStyle=col;x.lineWidth=7;x.beginPath();x.moveTo(x0+bw/2,yb);x.lineTo(tx,yb);x.lineTo(tx,ya);x.lineTo(x0+bw/2,ya);x.stroke();
  if(fl){flowPh[i]=(flowPh[i]+t.Q*dtR*4e4)%1000; x.strokeStyle=panel;x.lineWidth=2;x.setLineDash([4,7]);x.lineDashOffset=-flowPh[i];x.beginPath();x.moveTo(x0+bw/2,yb);x.lineTo(tx,yb);x.lineTo(tx,ya);x.lineTo(x0+bw/2,ya);x.stroke();x.setLineDash([]);x.lineDashOffset=0;}
  x.globalAlpha=1;
  // port coverage marks
  x.fillStyle=ink;for(const yy of [ya,yb])x.fillRect(x0+bw/2-2,yy-3,5,6);
  // check valve: seat line and poppet lifted by y
  if(t.check){const ym=(ya+yb)/2, lift=t.open*9, dir=t.d==='c'?1:-1; x.strokeStyle=ink;x.lineWidth=2;x.beginPath();x.moveTo(tx-6,ym-dir*5);x.lineTo(tx+6,ym-dir*5);x.stroke();
   x.fillStyle=t.open>0.02?col:ink;x.beginPath();x.moveTo(tx-5,ym-dir*5+dir*lift);x.lineTo(tx+5,ym-dir*5+dir*lift);x.lineTo(tx,ym+dir*3+dir*lift);x.closePath();x.fill();
   // needle knob with its click count
   x.fillStyle=ink;x.beginPath();x.arc(tx,yb-14,6,0,TAU);x.fill();x.fillStyle=mute;x.textAlign='center';x.textBaseline='bottom';x.fillText(t.clicks,tx,yb-22);}
  x.fillStyle=col;x.textAlign='center';x.textBaseline='bottom';x.font='600 12px Inter,sans-serif';x.fillText((t.d==='c'?'C':t.d==='r'?'R':'B')+(i+1),tx,yb-(t.check?36:10));x.font='12px Inter,sans-serif';
 });
 // labels on the left with leader lines
 const lx=Math.max(8,x0-bw/2-150), ll=(txt,y,tx)=>{x.strokeStyle=line_;x.lineWidth=1;x.beginPath();x.moveTo(lx+textW(x,txt)+4,y);x.lineTo(tx,y);x.stroke();lab(x,txt,lx,y,'left',ink);};
 const resBot=hasRes?ry0+rh+12:-1, okY=y=>y>resBot;
 const yc=(yT+yP)/2; if(yP-yT>34&&okY(yc))ll('Compression chamber',yc,x0-bw/2); else if(yP-yT>34&&okY(yP-18))ll('Compression chamber',yP-18,x0-bw/2);
 if(okY(yP))ll('Piston and shims',yP,x0-bw/2);
 if(yB-yP>34&&okY(yP+22))ll('Rebound chamber',Math.min(yB-12,(yP+yB)/2),x0-bw/2);
 ll('Bump stop',bsY+bsH/2,x0-rw*1.4); if(bsY-yB>40)ll('Shaft',(bsY+yB)/2,x0-rw/2);
 // pressure scale
 x.textAlign='left';x.textBaseline='bottom';x.fillStyle=mute;x.fillText(`Above piston ${((pc-1.013e5)/1e5).toFixed(0)} bar · below ${((pr-1.013e5)/1e5).toFixed(0)} bar`,8,H-4);
}
const textW=(x,t)=>x.measureText(t).width;
function lab(x,t,px,py,al,col){x.fillStyle=col;x.textAlign=al;x.textBaseline='middle';x.fillText(t,px,py);}
// ---------- 3D ----------
let R3=null, G3=null;
const orbit={th:-2.5,ph:0.32,dist:8,tx:0,ty:0.8,tz:0};
function init3D(){
 try{
  if(typeof THREE==='undefined')throw new Error('no three');
  const cv=$('gl'), ren=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true}); ren.setPixelRatio(Math.min(2,devicePixelRatio||1)); ren.outputColorSpace=THREE.LinearSRGBColorSpace; if('useLegacyLights' in ren)ren.useLegacyLights=true;
  const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(40,1,0.05,400);
  scene.add(new THREE.HemisphereLight(0xffffff,0x445566,0.75)); const dl=new THREE.DirectionalLight(0xffffff,0.85); dl.position.set(4,9,5); scene.add(dl);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.MeshStandardMaterial({color:0x6f7a70,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-0.6;scene.add(ground);
  // road ribbon: vertices follow both wheel tracks; stripes show it moving
  const NX=220, NZ=9, rg=new THREE.BufferGeometry(), pos=new Float32Array(NX*NZ*3), colr=new Float32Array(NX*NZ*3), ix=[];
  for(let i=0;i<NX-1;i++)for(let j=0;j<NZ-1;j++){const a=i*NZ+j,b=a+1,c=a+NZ,d=c+1;ix.push(a,c,b,b,c,d);}
  rg.setAttribute('position',new THREE.BufferAttribute(pos,3));rg.setAttribute('color',new THREE.BufferAttribute(colr,3));rg.setIndex(ix);
  const roadM=new THREE.Mesh(rg,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.95,side:THREE.DoubleSide})); scene.add(roadM);
  const posts=[0,1,2,3].map(()=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,0.6,24),new THREE.MeshStandardMaterial({color:0x8a9097,metalness:0.6,roughness:0.4}));scene.add(m);return m;});
  R3={ren,scene,cam,roadM,rg,pos,colr,NX,NZ,posts,ground};
  // orbit controls
  const pts=new Map(); let pd0=0;
  cv.addEventListener('pointerdown',e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);try{cv.setPointerCapture(e.pointerId)}catch(_){}});
  cv.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;const p=pts.get(e.pointerId);
   if(pts.size===1){orbit.th+=(e.clientX-p[0])*0.008;orbit.ph=Math.max(-0.1,Math.min(1.45,orbit.ph+(e.clientY-p[1])*0.006));}
   pts.set(e.pointerId,[e.clientX,e.clientY]); if(pts.size===2){const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pd0)orbit.dist=Math.max(0.6,Math.min(60,orbit.dist*pd0/d));pd0=d;}});
  const up=e=>{pts.delete(e.pointerId);pd0=0;}; cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('wheel',e=>{e.preventDefault();orbit.dist=Math.max(0.6,Math.min(60,orbit.dist*Math.exp(e.deltaY*0.001)));},{passive:false});
 }catch(err){R3=null;S.view='2d';$('segView').hidden=true;$('segCam').hidden=true;}
 viewMode();
}
function viewMode(){const d3=S.view==='3d'&&R3; $('gl').hidden=!d3; $('side').hidden=!!d3; $('segCam').hidden=!d3;
 $('tip').textContent=d3?'Drag to orbit · scroll or pinch to zoom · B = brake · A = accelerate · Space = pause':(R3?'':'3D view unavailable (no WebGL or the 3D library did not load): 2D view. ')+'B = brake · A = accelerate · Space = pause';
 legend();}
function legend(){const c=S.col;$('hud').innerHTML=`<span class="key"><i style="background:var(--comp)"></i>Compression</span><span class="key"><i style="background:var(--reb)"></i>Rebound</span><span class="key"><i style="background:var(--gold)"></i>Bypass holes</span><span class="key" style="color:var(--mute)">Shock colour = shaft speed; lit tube = check valve open</span>`;}
const V3=(x,y,z)=>new THREE.Vector3(x,y,z), UP=()=>V3(0,1,0), P2=(y,z)=>({y,z});
function orientBetween(m,A,B,base){const d=B.clone().sub(A),L=d.length();m.position.copy(A).addScaledVector(d,0.5);if(L>1e-6)m.quaternion.setFromUnitVectors(UP(),d.clone().divideScalar(L));m.scale.set(1,Math.max(1e-3,L/base),1);}

// lofted body built from the side profile (PROF) with rounded sections; returns lower body, glasshouse, cage rails and lamps
let G3_shell=null, G3_user=null;
const BELT={sedan:0.56,wagon:0.56,hatch:0.58,coupe:0.54,super:0.52,'911':0.52,roadster:0.62,proto:0.56,ute:0.64,suv:0.63,tt:0.6,utv:0.45};
function buildLoft(Wmax){
 const car=CAR, P=PROF[car.style]||PROF.sedan, xF=sv.C[0].x, xR=sv.C[2].x, wb=xF-xR, L=car.len||wb+1.5, oh=Math.max(0.3,L-wb), xFront=xF+oh*(OHF[car.style]||0.5);
 const sill=(car.gc||0.14)-car.h, top=(car.ht||1.4)-car.h, H=top-sill, tops=P.filter(p=>p[1]>0), bf=BELT[car.style]||0.56;
 const topAt=f=>{for(let i=1;i<tops.length;i++)if(f<=tops[i][0]){const [f0,y0]=tops[i-1],[f1,y1]=tops[i];return y0+(y1-y0)*(f-f0)/Math.max(1e-6,f1-f0);}return tops[tops.length-1][1];};
 const rA=car.rt+(offroad()?0.1:0.04), cy=car.rt-car.h, NS=90, NR=28, sup=(t,n)=>Math.sign(t)*Math.pow(Math.abs(t),2/n);
 const lowP=[], glP=[];
 for(let k=0;k<=NS;k++){const f=k/NS, x=xFront-f*L, yt=sill+topAt(f)*H, yb0=sill+Math.min(topAt(f),bf)*H;
  let ybot=sill; for(const xa of [xF,xR]){const dx=x-xa; if(Math.abs(dx)<rA){ybot=Math.max(ybot,Math.min(yb0-0.06,cy+Math.sqrt(rA*rA-dx*dx)));}}
  const e=Math.max(0,(Math.abs(f-0.5)-0.3)/0.2), w=Wmax/2*(1-0.16*e*e-0.06*(f<0.5?e:0)), end=f<0.012||f>0.988;
  // lower body: rounded rectangle (superellipse) from the arch line to the belt line
  const yc=(ybot+yb0)/2, hy=Math.max(0.01,(yb0-ybot)/2), sideOff=Math.max(0,(ybot-sill)); // inside the arch only the outer skin is kept
  const ring=[]; for(let j=0;j<NR;j++){const t=j/NR*TAU, cz=Math.cos(t), sy=Math.sin(t), z=w*(end?0.85:1)*sup(cz,5), y=yc+hy*sup(sy,4); ring.push([x,y,z]);} lowP.push(ring);
  // glasshouse: narrower toward the roof (tumblehome)
  const gh=Math.max(0.0,yt-yb0), g=[]; for(let j=0;j<NR;j++){const t=j/NR*TAU, cz=Math.cos(t), sy=Math.sin(t), yy=yb0+gh*(0.5+0.5*sup(sy,4)), tum=1-0.24*(yy-yb0)/Math.max(0.05,H*(1-bf)); g.push([x,yy,w*0.94*tum*sup(cz,4)]);} glP.push(g);}
 const mk=rings=>{const N=rings.length, pos=new Float32Array(N*NR*3), idx=[]; rings.forEach((r,i)=>r.forEach((p,j)=>{pos.set(p,(i*NR+j)*3);}));
  for(let i=0;i<N-1;i++)for(let j=0;j<NR;j++){const a0=i*NR+j,a1=i*NR+(j+1)%NR,b0=a0+NR,b1=a1+NR;idx.push(a0,b0,a1,a1,b0,b1);}
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setIndex(idx); g.computeVertexNormals(); return g;};
 const lower=mk(lowP), glass=mk(glP);
 // roll cage rails along the glasshouse corners (UTV, trophy truck)
 const cage=[], fr=P.filter(p=>p[1]>bf+0.2); if(fr.length>1){const fa=fr[0][0], fb=fr[fr.length-1][0], xa=xFront-fa*L, xb=xFront-fb*L, yr=top, yl=sill+bf*H;
  for(const z of [-1,1]){const zz=z*Wmax*0.4; cage.push([V3(xa,yl,zz*1.1),V3(xa-0.1,yr,zz)],[V3(xb,yl,zz*1.1),V3(xb+0.05,yr,zz)],[V3(xa-0.1,yr,zz),V3(xb+0.05,yr,zz)]);}
  cage.push([V3(xa-0.1,yr,-Wmax*0.4),V3(xa-0.1,yr,Wmax*0.4)],[V3(xb+0.05,yr,-Wmax*0.4),V3(xb+0.05,yr,Wmax*0.4)]);}
 const yl=sill+bf*H*0.85, lamps=[[xFront-0.06,yl,-Wmax*0.3,0xfff6dc],[xFront-0.06,yl,Wmax*0.3,0xfff6dc],[xFront-L+0.06,yl+0.03,-Wmax*0.32,0xff2a1a],[xFront-L+0.06,yl+0.03,Wmax*0.32,0xff2a1a]];
 return {lower,glass,cage,lamps,xFront,L,sill,top};}
// a body model of your own (.glb / .gltf): scaled to this vehicle's length and set on its wheelbase
function fitUser(){if(!G3_user||!G3)return; const o=G3_user.obj, car=CAR; o.scale.set(1,1,1); o.rotation.set(0,G3_user.rot,0); o.position.set(0,0,0); o.updateMatrixWorld(true);
 const b=new THREE.Box3().setFromObject(o), sz=new THREE.Vector3(); b.getSize(sz); const len=Math.max(sz.x,sz.z), k=(car.len||car.wb+1.5)/len;
 if(sz.z>sz.x){G3_user.rot+=Math.PI/2;o.rotation.y=G3_user.rot;o.updateMatrixWorld(true);b.setFromObject(o);}
 o.scale.setScalar(k); o.updateMatrixWorld(true); b.setFromObject(o); const c=new THREE.Vector3(); b.getCenter(c);
 const xF=sv.C[0].x, xR=sv.C[2].x; o.position.set((xF+xR)/2-c.x,(car.gc||0.14)-car.h-b.min.y,-c.z);
 const see=S.see!==false; o.traverse(m=>{if(m.isMesh){const ms=Array.isArray(m.material)?m.material:[m.material];ms.forEach(q=>{q.transparent=see;q.opacity=see?0.45:1;q.depthWrite=!see;});}});}
function rebuildCar3D(){
 if(!R3)return; try{rebuildCar3D_();}catch(e){console.error(e);R3=null;viewMode();}
}
// body side profile: fractions from the front bumper (0) to the rear (1), height above the sill; wheel arches cut over each axle
const PROF={sedan:[[0,0],[0,0.36],[0.02,0.46],[0.23,0.53],[0.33,0.6],[0.45,0.98],[0.68,1],[0.83,0.66],[0.97,0.6],[1,0.5],[1,0]],
 wagon:[[0,0],[0,0.36],[0.02,0.46],[0.22,0.53],[0.32,0.6],[0.42,0.98],[0.93,0.96],[0.99,0.7],[1,0.5],[1,0]],
 hatch:[[0,0],[0,0.38],[0.03,0.48],[0.24,0.56],[0.37,0.98],[0.82,0.98],[0.97,0.74],[1,0.5],[1,0]],
 coupe:[[0,0],[0,0.3],[0.03,0.42],[0.3,0.52],[0.44,0.95],[0.63,1],[0.88,0.62],[1,0.55],[1,0]],
 super:[[0,0],[0,0.25],[0.05,0.36],[0.3,0.55],[0.42,0.98],[0.58,1],[0.86,0.7],[1,0.62],[1,0]],
 '911':[[0,0],[0,0.3],[0.05,0.4],[0.3,0.5],[0.42,0.95],[0.55,1],[0.86,0.62],[0.97,0.55],[1,0.45],[1,0]],
 roadster:[[0,0],[0,0.3],[0.03,0.42],[0.36,0.55],[0.46,0.92],[0.51,0.62],[0.97,0.6],[1,0.5],[1,0]],
 proto:[[0,0],[0,0.2],[0.1,0.35],[0.35,0.5],[0.45,0.95],[0.6,1],[0.75,0.62],[0.95,0.66],[1,0.72],[1,0]],
 ute:[[0,0],[0,0.45],[0.02,0.55],[0.2,0.6],[0.29,0.63],[0.37,1],[0.55,1],[0.58,0.63],[1,0.63],[1,0]],
 suv:[[0,0],[0,0.45],[0.03,0.55],[0.2,0.62],[0.27,0.66],[0.33,1],[0.95,1],[1,0.6],[1,0]],
 tt:[[0,0],[0,0.3],[0.05,0.5],[0.3,0.6],[0.42,1],[0.6,1],[0.64,0.62],[1,0.62],[1,0.2],[1,0]],
 utv:[[0,0],[0,0.3],[0.15,0.4],[0.3,0.45],[0.35,0.98],[0.82,1],[0.86,0.45],[1,0.4],[1,0]]};
const OHF={sedan:0.55,wagon:0.5,hatch:0.6,coupe:0.52,super:0.45,'911':0.4,roadster:0.5,proto:0.5,ute:0.42,suv:0.45,tt:0.48,utv:0.5};
function bodyOutline(){const car=CAR, P=PROF[car.style]||PROF.sedan, xF=sv.C[0].x, xR=sv.C[2].x, wb=xF-xR, oh=Math.max(0.3,(car.len||wb+1.5)-wb), xFront=xF+oh*(OHF[car.style]||0.5), L=car.len||wb+1.5;
 const sill=(car.gc||0.14)-car.h, top=(car.ht||1.4)-car.h, pts=P.map(([f,y])=>[xFront-f*L,sill+y*(top-sill)]);
 const rA=car.rt+(offroad()?0.1:0.04), cy=car.rt-car.h;
 for(const xa of [xR,xF]){const dy=sill-cy; if(rA>dy){const w=Math.sqrt(rA*rA-dy*dy), a1=Math.atan2(dy,-w), a2=Math.atan2(dy,w);
  pts.push([xa-w,sill]); for(let k=1;k<16;k++){const t=a1+(a2-a1+(a2<a1?0:-TAU))*k/16; pts.push([xa+rA*Math.cos(t),cy+rA*Math.sin(t)]);} pts.push([xa+w,sill]);}}
 return pts;}
function rebuildCar3D_(){
 const sc=R3.scene; if(G3)sc.remove(G3.root);
 const car=CAR, root=new THREE.Group(); sc.add(root);
 const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,metalness:0.3,roughness:0.55},o||{}));
 const big=offroad(), Wc=Math.max(car.tf,car.tr)+(big?0.3:0.22);
 const body=new THREE.Group(); root.add(body);
 // lofted body: rounded cross-sections along the length, a plan view that tapers at both ends, tumblehome on the glasshouse
 const L3=buildLoft(Wc), paint=car.paint||0xcfd3d6, see=S.see!==false;
 const pm=M(paint,{metalness:0.55,roughness:0.3,transparent:see,opacity:see?0.42:1,depthWrite:!see,side:THREE.DoubleSide});
 const gmat=new THREE.MeshStandardMaterial({color:0x1a2a35,metalness:0.2,roughness:0.08,transparent:true,opacity:see?0.35:0.75,depthWrite:false,side:THREE.DoubleSide});
 const shell=new THREE.Mesh(L3.lower,pm), glass=L3.glass?new THREE.Mesh(L3.glass,car.style==='utv'?pm:gmat):null; body.add(shell); if(glass&&car.style!=='utv')body.add(glass);
 if(car.style==='utv'||car.style==='tt'){for(const r of L3.cage){const m=new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.022,1,8),M(0x2a2f35,{metalness:0.6}));orientBetween(m,r[0],r[1],1);body.add(m);}}
 for(const [x,y,z,col] of L3.lamps){const m=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.05,0.16),new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:0.6}));m.position.set(x,y,z);body.add(m);}
 G3_shell={shell,glass,pm,gmat};
 if(G3_user){body.add(G3_user.obj);fitUser();shell.visible=false;if(glass)glass.visible=false;}
 if(car.wing){const xR=sv.C[2].x-0.25, w=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.03,Wc*0.85),M(0x202428)); w.position.set(xR,(car.ht||1.3)-car.h+0.12,0); body.add(w);}
 // body panels are not drawn: only the structural frame (their mass stays in the model)
 for(const o of body.children)o.visible=false; const FR=makeFrame(car,sv.C); body.add(FR);
 const corners=[], gm=M(0x3a4048,{metalness:0.6,roughness:0.4}), lk=M(0x2b3035,{metalness:0.5,roughness:0.5});
 const cyl=(r,m)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,1,10),m||gm);root.add(o);return o;};
 for(let i=0;i<4;i++){const c=sv.C[i], sh=c.sh, g=c.g, tyreW=big?0.34:Math.min(0.3,0.2+0.03*car.rt/0.33);
  // wheel: lathe-turned tyre with rounded shoulders, rim and spokes; spins inside a group that steers and cambers
  const wheel=new THREE.Group(), spin=new THREE.Group(); wheel.add(spin); wheel.rotation.order='YXZ';
  const R=car.rt, w=tyreW/2, prof=[[R*0.66,-w],[R*0.93,-w],[R*0.985,-w*0.8],[R,-w*0.45],[R,w*0.45],[R*0.985,w*0.8],[R*0.93,w],[R*0.66,w]].map(p=>new THREE.Vector2(p[0],p[1]));
  const tyre=new THREE.Mesh(new THREE.LatheGeometry(prof,40),M(0x1b1e22,{roughness:0.92,side:THREE.DoubleSide,transparent:true,opacity:1})); tyre.rotation.x=Math.PI/2; spin.add(tyre);
  const rim=new THREE.Mesh(new THREE.CylinderGeometry(R*0.66,R*0.66,tyreW*0.9,28,1,true),M(0xb9c2cc,{metalness:0.8,roughness:0.3,side:THREE.DoubleSide})); rim.rotation.x=Math.PI/2; spin.add(rim);
  const face=new THREE.Mesh(new THREE.CylinderGeometry(R*0.2,R*0.2,tyreW*0.5,16),M(0x8d969e,{metalness:0.8})); face.rotation.x=Math.PI/2; spin.add(face);
  for(let k=0;k<5;k++){const sp=new THREE.Mesh(new THREE.BoxGeometry(R*0.5,R*0.1,0.03),M(0xc9d0d6,{metalness:0.8,roughness:0.25})); sp.position.set(Math.cos(k*TAU/5)*R*0.4,Math.sin(k*TAU/5)*R*0.4,c.sg*tyreW*0.3); sp.rotation.z=k*TAU/5; spin.add(sp);}
  root.add(wheel);
  const r=Math.max(0.022,sh.pd/2+0.006)*(big?1:1.35), bodyL=sh.S+0.07;
  const sBody=cyl(r,M(0x9aa3ab,{metalness:0.7,roughness:0.35})), sShaft=cyl(Math.max(0.008,sh.rd/2*1.3),M(0xe8ecef,{metalness:0.9,roughness:0.15}));
  const res=(sh.type!=='twin'&&sh.type!=='mono')?cyl(r*0.7,M(0xd9a21b,{metalness:0.6,roughness:0.35})):null;
  const helix=new THREE.Curve(); helix.getPoint=function(t){const a=t*TAU*7;return V3(Math.cos(a)*r*1.9,t,Math.sin(a)*r*1.9);};
  const springMat=M(car.group==='Desert racing'?0x2a2f35:0xc23b22,{metalness:0.4,roughness:0.5}), spring=new THREE.Mesh(new THREE.TubeGeometry(helix,160,Math.max(0.006,r*0.18),6,false),springMat); root.add(spring);
  const tubes=sh.tubes.map(t=>{const col=t.d==='c'?0x2f7fd8:t.d==='r'?0xe8251a:0xd9a21b;return cyl(r*0.28,M(col,{emissive:col,emissiveIntensity:0,metalness:0.5,roughness:0.4}));});
  const K={c,sh,g,sg:c.sg,wheel,spin,sBody,sShaft,res,spring,tubes,r,bodyL,spinA:0,links:[]};
  const sp=big?0.26:0.17;
  if(g.type==='dw'||g.type==='ml'||g.type==='push'){K.links=[['LI',-sp,'LO',0],['LI',sp,'LO',0],['UI',-sp*0.8,'UO',0],['UI',sp*0.8,'UO',0],['LO',0,'UO',0,0.03]]; if(g.type==='push')K.links.push(['PL',0,'A',0],['RP',0,'A',0,0.018],['RP',0,'B',0,0.018],['A',0,'B',0,0.012]);}
  else if(g.type==='mp')K.links=[['LI',-sp,'LO',0],['LI',sp,'LO',0]];
  K.lm=K.links.map(l=>cyl(l[4]||(big?0.03:0.018),lk));
  if(g.type==='st'||g.type==='tb'){K.arm=cyl(big?0.04:0.03,lk);}
  if(g.solid){K.ll=[cyl(0.025,lk),cyl(0.02,lk)]; if(g.type==='leaf'){K.leaf=[0,1,2].map(()=>{const m=new THREE.Mesh(new THREE.BoxGeometry(0.07,1,0.014),M(0x30353a));root.add(m);return m;});}
   else {const hx=new THREE.Curve(); hx.getPoint=function(t){const a=t*TAU*6;return V3(Math.cos(a)*0.07,t,Math.sin(a)*0.07);}; K.coil=new THREE.Mesh(new THREE.TubeGeometry(hx,120,0.009,6,false),springMat); root.add(K.coil); spring.visible=false;}}
  corners.push(K);}
 const beams=[0,1].map(a=>{const g=sv.geo[a]; if(g.solid)return {beam:cyl(car.rt*0.16,gm),pan:cyl(0.02,lk)}; if(g.type==='tb')return {beam:cyl(0.04,lk)}; return null;});
 G3={root,body,corners,beams,eng:FR.engine||null}; camPreset();
}
function camPreset(){const big=CAR.wb;
 if(S.cam==='chase'){orbit.th=-2.55;orbit.ph=0.3;orbit.dist=big*2.6;}
 else if(S.cam==='side'){orbit.th=-Math.PI/2;orbit.ph=0.06;orbit.dist=big*2.2;}
 else if(S.cam==='front'){orbit.th=0;orbit.ph=0.08;orbit.dist=big*1.7;}
 else {const c=sv.C[S.sel];   // from inside the car, looking out at the shock: the wheel is behind it
  orbit.th=c.y>0?-Math.PI/2+(c.x>0?-0.6:0.6):Math.PI/2+(c.x>0?0.6:-0.6);orbit.ph=0.32;orbit.dist=Math.max(1.4,c.sh.S*6);}}
let roadT=0;
function render(simDt){
 if(S.view==='2d'||!R3){drawSide();return;}
 try{render3D(simDt);}catch(e){console.error(e);R3=null;viewMode();}
}
function render3D(simDt){
 if(G3&&G3.eng)G3.eng.step(ENG.rpm*Math.PI/30*(simDt||0));   // the engine turns at the rig's engine speed (slowed with the slow-motion setting)
 const R=R3, el=$('bay'), w=el.clientWidth, h=el.clientHeight; if(R.w!==w||R.h!==h){R.ren.setSize(w,h,false);R.cam.aspect=w/h;R.cam.updateProjectionMatrix();R.w=w;R.h=h;}
 const car=CAR, rig=S.road==='rig';
 // road
 R.roadM.visible=!rig; R.posts.forEach(p=>p.visible=rig); R.ground.position.y=rig?-0.45:-0.6;
 if(!rig){const x0=-14,x1=46,W2=Math.max(car.tf,car.tr)/2+1.1, dirt=['whoops','wash','rocks','rally','jump'].includes(S.road), base=dirt?[0.55,0.44,0.33]:[0.33,0.35,0.37], alt=dirt?[0.6,0.49,0.37]:[0.42,0.44,0.46];
  for(let i=0;i<R.NX;i++){const xr=x0+(x1-x0)*i/(R.NX-1), X=sv.X+xr, hl=roadH(road.L,road.N,X), hr=roadH(road.R,road.N,X), st=((Math.floor(X/2.5)%2)+2)%2;
   for(let j=0;j<R.NZ;j++){const z=-W2+2*W2*j/(R.NZ-1), f=Math.max(0,Math.min(1,(z/(car.tf/2)+0.5))), y=hl*(1-f)+hr*f, q=(i*R.NZ+j)*3;
    R.pos[q]=xr;R.pos[q+1]=y;R.pos[q+2]=z; const cc=st?alt:base; const edge=Math.abs(Math.abs(z)-W2)<0.01?0.8:1; R.colr[q]=cc[0]*edge;R.colr[q+1]=cc[1]*edge;R.colr[q+2]=cc[2]*edge;}}
  R.rg.attributes.position.needsUpdate=true;R.rg.attributes.color.needsUpdate=true;R.rg.computeVertexNormals();}
 if(!G3)return;
 // body; the whole vehicle yaws by its body slip angle (nose against the direction of travel)
 G3.root.rotation.y=rig?0:Math.atan2(sv.vy,Math.max(0.5,sv.vx)); G3.root.updateMatrixWorld(true);
 G3.body.position.set(0,car.h+sv.z,0); G3.body.rotation.set(sv.ph,0,-sv.th); G3.body.updateMatrixWorld(true);
 const comp=new THREE.Color(0x2f7fd8), reb=new THREE.Color(0xe8251a), grey=new THREE.Color(0x9aa3ab), tmp=new THREE.Color(), vr=offroad()?1.5:0.6;
 const bq=G3.body.quaternion, steer=-sv.delta;
 const qS=new THREE.Quaternion(), qC=new THREE.Quaternion(), XA=V3(1,0,0), YA=V3(0,1,0);
 G3.body.updateMatrix(); const lw=(K,p,dx)=>V3(K.c.x+(dx||0),p.z-car.h,K.sg*p.y).applyMatrix4(G3.body.matrix);
 for(let i=0;i<4;i++){const K=G3.corners[i], c=K.c, sh=K.sh, g=K.g, q=c.q||geoAt(g,c.u), gi=q.i, gt=q.t, P=n=>geoPt(g,n,gi,gt);
  let H, SU, SL;
  qS.setFromAxisAngle(YA,c.a===0?steer:0);
  if(g.solid){const A=sv.axles[c.a]; H=V3(c.x,car.rt+c.zw,c.y); qC.setFromAxisAngle(XA,A.p); K.wheel.quaternion.copy(qC).multiply(qS);
   SL=V3(c.x,car.rt+c.zw+0.03,K.sg*(Math.abs(c.y)-0.16)); SU=lw(K,P('SU'));
   const dirL=c.a===0?-1:1, ax=V3(c.x,car.rt+c.zw-0.09,K.sg*(Math.abs(c.y)-0.32));
   orientBetween(K.ll[0],ax,lw(K,P2(Math.abs(c.y)-0.36,car.rt-0.06),dirL*0.8*(offroad()?1.3:1)),1);
   orientBetween(K.ll[1],V3(c.x,car.rt+c.zw+0.13,K.sg*0.22),lw(K,P2(0.3,car.rt+0.2),dirL*0.55),1);
   if(K.leaf){const yl=K.sg*(Math.abs(c.y)-0.25), axp=V3(c.x,car.rt+c.zw-0.02,yl), f=lw(K,P2(Math.abs(c.y)-0.25,car.rt+0.06),0.75), b=lw(K,P2(Math.abs(c.y)-0.25,car.rt+0.0),-0.75);
    K.leaf.forEach((m,k)=>{const off=V3(0,-0.016*k,0), s=1-0.22*k; const A1=axp.clone().add(off).lerp(f,0), B1=axp.clone().add(off).lerp(k%2?b:f,s);orientBetween(m,A1,B1,1);});}
   if(K.coil){const base=V3(c.x,car.rt+c.zw+0.04,K.sg*(Math.abs(c.y)-0.36)); orientBetween(K.coil,base,lw(K,P2(Math.abs(c.y)-0.36,car.rt+0.42+(offroad()?0.15:0))),1);}}
  else{const W=P('W'); H=lw(K,W); qC.setFromAxisAngle(XA,K.sg*q.cam); K.wheel.quaternion.copy(bq).multiply(qS).multiply(qC);
   SU=lw(K,P('SU')); SL=lw(K,P('SL'));
   K.links.forEach((l,j)=>{const a=P(l[0]),b=P(l[2]); if(a&&b)orientBetween(K.lm[j],lw(K,a,l[1]),lw(K,b,l[3]),1);});
   if(K.arm){const piv=lw(K,P2(Math.max(0.15,g.t2-0.4),car.rt-0.02),c.a===1?0.55:-0.55); orientBetween(K.arm,H,piv,1);}}
  K.wheel.position.copy(H); const tm=K.spin.children[0].material, close=S.cam==='shock'; if(tm.opacity!==(close?0.25:1)){tm.opacity=close?0.25:1;tm.depthWrite=!close;} K.spinA-=simDt*c.w; K.spin.rotation.z=K.spinA;
  if(rig){R.posts[i].position.set(c.x,c.r-c.d0-0.3,c.y);}
  // shock: body tube at the chassis end (at the knuckle end for a strut), shaft to the other end
  const strut=g.type==='mp', U=strut?SL:SU, Lw=strut?SU:SL, d=U.clone().sub(Lw), len=d.length(), u=d.clone().divideScalar(len);
  orientBetween(K.sBody,U.clone().addScaledVector(u,-K.bodyL),U,1);
  orientBetween(K.sShaft,Lw,U.clone().addScaledVector(u,-0.02),1);
  orientBetween(K.spring,(strut?U:Lw).clone().addScaledVector(u,strut?0.06:0.05),(strut?SU:U).clone().addScaledVector(u,strut?-0.04:-0.05),1);
  if(strut)orientBetween(K.spring,SU.clone().addScaledVector(u,-0.04-len*0.45),SU.clone().addScaledVector(u,-0.04),1);
  const side=V3(0,0,1).cross(u).normalize(); if(side.lengthSq()<1e-6)side.set(1,0,0); const side2=u.clone().cross(side).normalize();
  if(K.res){const o=side2.clone().multiplyScalar(-K.r*2.6), a0=U.clone().addScaledVector(u,-0.02).add(o); orientBetween(K.res,a0.clone().addScaledVector(u,-(0.5*sh.S+0.08)),a0,1);}
  sh.tubes.forEach((t,j)=>{const m=K.tubes[j], off=side.clone().multiplyScalar(K.r*(1.45+0.42*j)).addScaledVector(side2,K.r*0.36*((j%2)?1:-1));
   const pa=U.clone().addScaledVector(u,-(K.bodyL-0.035-t.a*sh.S)).add(off), pb=U.clone().addScaledVector(u,-(K.bodyL-0.035-t.b*sh.S)).add(off); orientBetween(m,pa,pb,1);
   m.material.emissiveIntensity=t.check?Math.min(1,t.open*1.4):Math.min(1,Math.abs(t.Q)*3000);});
  const x=Math.max(-1,Math.min(1,sh.v/vr)); tmp.copy(grey).lerp(x>0?comp:reb,Math.min(1,Math.abs(x)*1.2)); K.sBody.material.color.copy(tmp);
  K.sBody.material.emissive.setRGB(sh.cav>0.1?0.5*sh.cav:0,0,0);}
 for(let a=0;a<2;a++){const B=G3.beams[a]; if(!B)continue; const c0=sv.C[2*a],c1=sv.C[2*a+1];
  if(sv.geo[a].solid){orientBetween(B.beam,V3(c0.x,car.rt+c0.zw,c0.y*0.9),V3(c1.x,car.rt+c1.zw,c1.y*0.9),1);
   orientBetween(B.pan,V3(c0.x+(a?0.25:-0.25),car.rt+c0.zw+0.08,c0.y*0.75),V3(c1.x+(a?0.25:-0.25),car.rt+0.1-car.h,c1.y*0.72).applyMatrix4(G3.body.matrix),1);}
  else {const xb=c0.x+(a?0.3:-0.3), q0=c0.q||geoAt(c0.g,c0.u), q1=c1.q||geoAt(c1.g,c1.u);
   const p0=V3(xb,car.rt+c0.zw*0.6,c0.y*0.8), p1=V3(xb,car.rt+c1.zw*0.6,c1.y*0.8); orientBetween(B.beam,p0,p1,1);}}
 // camera
 let tg; if(S.cam==='shock'){const K=G3.corners[S.sel]; tg=G3.root.localToWorld(K.sBody.position.clone());} else tg=V3(0,car.h*0.8+sv.z*0.5,0);
 orbit.tx+=(tg.x-orbit.tx)*0.2;orbit.ty+=(tg.y-orbit.ty)*0.2;orbit.tz+=(tg.z-orbit.tz)*0.2;
 R.cam.position.set(orbit.tx+orbit.dist*Math.cos(orbit.ph)*Math.cos(orbit.th),orbit.ty+orbit.dist*Math.sin(orbit.ph),orbit.tz+orbit.dist*Math.cos(orbit.ph)*Math.sin(orbit.th));
 R.cam.lookAt(orbit.tx,orbit.ty,orbit.tz); R.ren.render(R.scene,R.cam);
}
// ---------- 2D side and front view ----------
const SF=fig('side');
function drawSide(){const x=prep(SF); if(!x)return; const W=SF.w,H=SF.h, car=CAR, ink=css('--ink'), mute=css('--mute'), comp=css('--comp'), reb=css('--reb');
 const span=car.wb+car.rt*2+2.6, k=Math.min(W*0.92/span,(H*0.62)/(car.h*2.6+0.8)), gy=H*0.78, cx=W*0.48, X=v=>cx+v*k, Y=v=>gy-v*k, rig=S.road==='rig', vr=offroad()?1.5:0.6;
 // road (left track) under the car, seen from the left side: front to the right
 x.fillStyle=css('--line');x.beginPath();x.moveTo(0,H);for(let px=0;px<=W;px+=3){const xr=(px-cx)/k;const hgt=rig?0:roadH(road.L,road.N,sv.X+xr);x.lineTo(px,Y(hgt));}x.lineTo(W,H);x.closePath();x.fill();
 if(!rig){x.strokeStyle=mute;x.lineWidth=1;x.beginPath();for(let px=0;px<=W;px+=3){const xr=(px-cx)/k;const hgt=roadH(road.R,road.N,sv.X+xr);px?x.lineTo(px,Y(hgt)):x.moveTo(px,Y(hgt));}x.stroke();}
 const cs=Math.cos(sv.th), sn=Math.sin(sv.th), bp=(bx,by)=>[X(bx*cs+by*sn),Y(car.h+sv.z+by*cs-bx*sn)];
 x.strokeStyle=ink;x.lineWidth=2;x.fillStyle=css('--panel');x.globalAlpha=0.55;x.beginPath();bodyOutline().forEach((p,i)=>{const q=bp(p[0],p[1]);i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]);});x.closePath();x.fill();x.globalAlpha=1;x.stroke();
 for(const i of [0,2]){const c=sv.C[i], sh=c.sh, wx=X(c.x), wy=Y(car.rt+c.zw);
  if(rig){x.fillStyle=mute;x.fillRect(wx-car.rt*k*0.6,Y(c.r-c.d0),car.rt*k*1.2,H);}
  x.fillStyle=ink;x.beginPath();x.arc(wx,wy,car.rt*k,0,TAU);x.fill();x.fillStyle=mute;x.beginPath();x.arc(wx,wy,car.rt*k*0.6,0,TAU);x.fill();
  const q_=c.q||geoAt(c.g,c.u), su=geoPt(c.g,'SU',q_.i,q_.t), top=bp(c.x,su.z-car.h), v=Math.max(-1,Math.min(1,sh.v/vr));
  x.strokeStyle=v>0?comp:reb;x.globalAlpha=0.35+0.65*Math.abs(v);x.lineWidth=Math.max(6,sh.pd*k*1.2);x.beginPath();x.moveTo(wx,wy-car.rt*k*0.15);x.lineTo(top[0],top[1]);x.stroke();x.globalAlpha=1;
  // travel bar
  const tv=c.u/sh.trav, bx=wx+car.rt*k+10, bh=60; x.strokeStyle=ink;x.lineWidth=1;x.strokeRect(bx,wy-bh,8,bh);x.fillStyle=tv>0.86?css('--red'):ink;x.fillRect(bx,wy-bh*Math.max(0,Math.min(1,tv)),8,bh*Math.max(0,Math.min(1,tv)));
  x.fillStyle=mute;x.font='12px Inter,sans-serif';x.textAlign='left';x.textBaseline='bottom';x.fillText(CN[i]+' '+Math.round(tv*100)+'%',bx-4,wy-bh-4);}
 // front view inset (roll)
 const iw=Math.min(300,W*0.42), ih=iw*0.7, ix=W-iw-10, iy=36, kk=iw/(Math.max(car.tf,car.tr)+1.2), fcx=ix+iw/2, fgy=iy+ih-8, FX=v=>fcx+v*kk, FY=v=>fgy-v*kk;
 x.strokeStyle=css('--line');x.strokeRect(ix,iy,iw,ih); x.fillStyle=mute;x.font='12px Inter,sans-serif';x.textAlign='left';x.textBaseline='top';x.fillText('Front axle from the front: linkage, camber, roll',ix+6,iy+4);
 const cp=Math.cos(sv.ph), sp_=Math.sin(sv.ph), zb=sv.z-sv.C[0].x*sv.th;
 const fb=(Y,Z)=>{const z=Z-car.h;return [FX(Y*cp+z*sp_),FY(car.h+zb+z*cp-Y*sp_)];};   // body-fixed point (lateral Y, height Z) seen from the front, rolled
 const seg2=(p,q,col,w)=>{x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1]);x.stroke();};
 x.strokeStyle=ink;x.lineWidth=1.5;x.beginPath();[[-car.tf/2+0.25,car.gc||0.14],[car.tf/2-0.25,car.gc||0.14],[car.tf/2-0.25,(car.ht||1.4)*0.55],[-car.tf/2+0.25,(car.ht||1.4)*0.55]].forEach((p,i)=>{const q=fb(p[0],p[1]);i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]);});x.closePath();x.stroke();
 const A=sv.axles[0];
 for(const i of [0,1]){const c=sv.C[i], g=c.g, q=c.q||geoAt(g,c.u), P=n=>{const p=geoPt(g,n,q.i,q.t);return p?fb(c.sg*p.y,p.z):null;};
  let Wc, cam;
  if(g.solid){Wc=[FX(c.y),FY(car.rt+c.zw)]; cam=-A.p;} else {Wc=P('W'); cam=-(c.sg*q.cam)+sv.ph;
   for(const [m,n] of [['LI','LO'],['UI','UO'],['LO','UO'],['LI','LO']]){const p1=P(m),p2=P(n); if(p1&&p2)seg2(p1,p2,mute,2);}
   const T=P('T'),LO=P('LO'); if(T&&LO)seg2(LO,T,mute,3);}
  const SU=P('SU'), SL=g.solid?[FX(c.sg*(Math.abs(c.y)-0.16)),FY(car.rt+c.zw+0.03)]:P('SL'); if(SU&&SL)seg2(SL,SU,(c.sh.v>0?comp:reb),3);
  // tyre, tilted by camber (and body roll)
  x.save();x.translate(Wc[0],Wc[1]);x.rotate(cam);x.fillStyle=ink;x.globalAlpha=0.85;x.fillRect(-0.12*kk,-car.rt*kk,0.24*kk,2*car.rt*kk);x.globalAlpha=1;x.restore();}
 if(sv.geo[0].solid){const c0=sv.C[0],c1=sv.C[1];seg2([FX(c0.y),FY(car.rt+c0.zw)],[FX(c1.y),FY(car.rt+c1.zw)],mute,4);}
 // roll centre
 const rc=sv.geo[0].rc, rcp=fb(0,rc); x.fillStyle=css('--red');x.beginPath();x.arc(rcp[0],rcp[1],3.5,0,TAU);x.fill();x.fillStyle=mute;x.textAlign='left';x.textBaseline='middle';x.fillText('roll centre',rcp[0]+6,rcp[1]);
}
// ---------- sound ----------
let AU=null;
function sendCfg(){if(!AU||!AU.on)return; const tf=sv.shocks.map((sh,c)=>sh.tubes.length?sh.tubes.map((t,i)=>(1300+230*i+(c&1?40:0)+(c>1?-60:0))*Math.sqrt(60/Math.max(30,sh.pd*1000))):[3000]);
 AU.post({type:'cfg',listen:S.listen,corner:S.listen==='shock'?S.mic:-1,vol:S.vol/100*0.9,tf,big:Math.sqrt(Math.max(1,CAR.m/1500))});
 const ec=engineSoundCfg(S.car); if(ec)AU.post(Object.assign({type:'ecfg',listen:S.listen==='cabin'?'cabin':'chase',vol:S.vol/100*(S.listen==='shock'?0.25:S.listen==='out'?0.75:0.55)*(S.engSnd===false?0:1)},ec));}
function adjClick(){if(AU&&AU.on)AU.post({type:'ev',e:{k:'adj',c:-1,a:1}});}
// shock sounds and engine sound mixed in one processor (same scheme as the proving ground)
function labSynth(sr,A,B){A=A||shockSynth;B=B||engSynth; const a=A(sr), b=B(sr), tl=new Float32Array(4096), tr=new Float32Array(4096);
 return {msg(m){if(m.type==='eng'||m.type==='ecfg')b.msg(m); else a.msg(m);}, proc(L,R,n){a.proc(L,R,n); b.proc(tl,tr,n); for(let i=0;i<n;i++){L[i]=Math.tanh(L[i]+tl[i]); if(R)R[i]=Math.tanh(R[i]+tr[i]);}}};}
async function startAudio(){
 const Ctx=window.AudioContext||window.webkitAudioContext; if(!Ctx)throw new Error('no audio');
 const ctx=new Ctx(); await ctx.resume(); let post=null, node=null;
 try{const src='const S=('+shockSynth.toString()+'),E=('+engSynth.toString()+'),W=('+labSynth.toString()+');'+`class P extends AudioWorkletProcessor{constructor(){super();this.s=W(sampleRate,S,E);this.port.onmessage=e=>this.s.msg(e.data);}process(i,o){const L=o[0][0],R=o[0][1]||null;this.s.proc(L,R,L.length);return true;}}registerProcessor('shock-synth',P);`;
  const url=URL.createObjectURL(new Blob([src],{type:'application/javascript'})); await ctx.audioWorklet.addModule(url);
  node=new AudioWorkletNode(ctx,'shock-synth',{numberOfInputs:0,outputChannelCount:[2]}); node.connect(ctx.destination); post=m=>node.port.postMessage(m);}
 catch(e){const syn=labSynth(ctx.sampleRate); node=ctx.createScriptProcessor(1024,0,2); node.onaudioprocess=ev=>{syn.proc(ev.outputBuffer.getChannelData(0),ev.outputBuffer.getChannelData(1),ev.outputBuffer.length);}; node.connect(ctx.destination); post=m=>syn.msg(m);}
 return {ctx,node,post,on:true};}
const sB=$('sndBtn');
sB.onclick=async()=>{try{if(!AU){sB.textContent='Starting…';AU=await startAudio();}else if(AU.on){AU.on=false;await AU.ctx.suspend();}else{await AU.ctx.resume();AU.on=true;}}
 catch(e){AU=null;sB.textContent='Sound unavailable';return;}
 sB.setAttribute('aria-pressed',String(!!(AU&&AU.on)));sB.textContent=AU&&AU.on?'Sound on':'Sound off'; sendCfg();};
// ---------- your own body model ----------
const see=$('see'); const syncSee=()=>{see.setAttribute('aria-pressed',String(S.see!==false));see.textContent=S.see!==false?'See-through body':'Solid body';}; syncSee();
see.onclick=()=>{S.see=S.see===false;syncSee();save();rebuildCar3D();};
$('glbBtn').onclick=()=>$('glb').click();
$('glb').onchange=e=>{const f=e.target.files[0]; if(!f)return; if(!R3||!THREE.GLTFLoader){$('glbMsg').textContent='The 3D view or its model loader is not available here.';return;}
 f.arrayBuffer().then(buf=>{new THREE.GLTFLoader().parse(buf,'',g=>{G3_user={obj:g.scene,rot:0,name:f.name};$('glbMsg').textContent=`${f.name} fitted to this vehicle's length`;$('glbClr').hidden=false;$('glbRot').hidden=false;rebuildCar3D();},err=>{$('glbMsg').textContent='Could not read that file: use a .glb (binary glTF).';});});};
$('glbRot').onclick=()=>{if(G3_user){G3_user.rot+=Math.PI;fitUser();}};
$('glbClr').onclick=()=>{if(G3_user&&G3)G3.body.remove(G3_user.obj);G3_user=null;$('glbMsg').textContent='';$('glbClr').hidden=true;$('glbRot').hidden=true;rebuildCar3D();};
// ---------- start ----------
roadLabels(); init3D(); build(); carLabels(); requestAnimationFrame(t=>{last=t;requestAnimationFrame(frame);});
addEventListener('resize',()=>{chartsDirty=true;});

API.cleanup=()=>{try{if(AU&&AU.ctx)AU.ctx.close();}catch(e){} try{if(R3&&R3.ren)R3.ren.dispose();}catch(e){}};
