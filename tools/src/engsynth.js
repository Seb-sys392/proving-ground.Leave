// ===== Engine sound for the driving world (self-contained, AudioWorklet-safe) =====
// Same idea as the engine lab: each cylinder fires at its real crank angle and sends a pressure pulse into its own
// exhaust bank; the bank pipe rings (comb filter at 2L/c), the muffler takes the top off, intake and valvetrain add detail.
// Pulse strength comes from the cycle model's exhaust-valve-opening pressure (the 'blow' map).
function engSynth(sr){
 const cfg={fire:[0,240,480,360,600,120],bank:[0,0,0,1,1,1],banks:[{L:2,pan:-0.2,hdr:0},{L:2,pan:0.2,hdr:0.05}],muf:'sport',intake:0.8,mech:0.8,cyl:6,listen:'chase',vol:0.6,xover:0.3,redline:8000};
 let seed=97531; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const bq=()=>({b0:0,b1:0,b2:0,a1:0,a2:0,x1:0,x2:0,y1:0,y2:0});
 const coef=(f,t,fc,q)=>{fc=Math.max(15,Math.min(fc,sr*0.45));const w=2*Math.PI*fc/sr,al=Math.sin(w)/(2*q),cs=Math.cos(w),a0=1+al;
  if(t==='lp'){f.b0=(1-cs)/2/a0;f.b1=(1-cs)/a0;f.b2=f.b0;}else if(t==='hp'){f.b0=(1+cs)/2/a0;f.b1=-(1+cs)/a0;f.b2=f.b0;}else{f.b0=al/a0;f.b1=0;f.b2=-al/a0;}
  f.a1=-2*cs/a0;f.a2=(1-al)/a0;};
 const run=(f,x)=>{const y=f.b0*x+f.b1*f.x1+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y;};
 const NB=2, DL=8192, dl=[new Float32Array(DL),new Float32Array(DL)], wi=[0,0], pul=[[],[]];
 const mufA=[bq(),bq()], mufB=[bq(),bq()], body=[bq(),bq()], inBP=bq(), inLP=bq(), tick=bq(), cabL=bq(), cabR=bq(), hpL=bq(), hpR=bq();
 let th=0, rpm=800, rpmT=800, blow=0.5, blowT=0.5, thr=0, thrT=0, cut=0, lastTh=0,cylA=null, inEnv=0, pops=0, lis='';
 function setup(){const m=cfg.muf; for(let b=0;b<NB;b++){coef(mufA[b],'lp',m==='race'?5200:m==='sport'?2000:850,0.7);coef(mufB[b],'lp',m==='race'?9000:m==='sport'?3600:1500,0.6);coef(body[b],'bp',m==='race'?160:110,1.2);}
  coef(inLP,'lp',2500,0.7); coef(tick,'bp',6500,3); coef(hpL,'hp',25,0.7);coef(hpR,'hp',25,0.7);
  const cab=cfg.listen==='cabin'; coef(cabL,'lp',cab?700:12000,0.7);coef(cabR,'lp',cab?700:12000,0.7); lis=cfg.listen;}
 setup();
 function msg(m){if(m.type==='ecfg'){Object.assign(cfg,m);setup();return;} if(m.type==='eng'){rpmT=m.rpm;blowT=m.blow;thrT=m.thr;cut=m.cut;cylA=m.cyl||null;if(cfg.listen!==m.listen&&m.listen){cfg.listen=m.listen;setup();}}}
 function proc(L,R,n){
  const cab=cfg.listen==='cabin';
  for(let i=0;i<n;i++){
   rpm+=(rpmT-rpm)*0.002; blow+=(blowT-blow)*0.003; thr+=(thrT-thr)*0.003;
   const dth=rpm/60*360/sr; th+=dth; if(th>=720)th-=720;
   // fire each cylinder when the crank passes its exhaust-valve opening
   for(let c=0;c<cfg.fire.length;c++){const a=(cfg.fire[c]+180)%720; const crossed=(lastTh<=a&&th>a)||(lastTh>th&&(a>lastTh||a<=th));
    if(crossed){const b=cfg.bank[c]||0, len=Math.max(8,Math.round(70/dth)), A=(cut?0.08:Math.pow(Math.max(0.02,blow),0.75))*(0.94+0.12*rnd())*(cylA?0.04+0.96*(cylA[c]==null?1:cylA[c]):1);
     pul[b].push({n:0,len,A,d:Math.round((cfg.banks[b]?cfg.banks[b].hdr:0)*0.004*sr)}); inEnv=1;}}
   lastTh=th;
   // overrun crackle: unburnt fuel lighting in a hot open exhaust
   if(thr<0.04&&rpm>cfg.redline*0.45&&cfg.muf!=='stock'&&rnd()<0.0006*(cfg.muf==='race'?2:1))pops=0.7+0.6*rnd();
   let outL=0,outR=0;
   for(let b=0;b<NB;b++){let x=0; const P=pul[b];
    for(let k=P.length-1;k>=0;k--){const p=P[k]; if(p.d>0){p.d--;continue;} const f=p.n/p.len; x+=p.A*Math.sin(Math.PI*f)*Math.sin(Math.PI*f)*(1-0.6*f); if(++p.n>=p.len)P.splice(k,1);}
    if(pops>0.01&&b===0){x+=pops*(rnd()*2-1);pops*=0.985;}
    // pipe: the pulse and its reflections from the open end (comb filter), muffler low-pass, shell resonance
    const D=Math.max(4,Math.min(DL-2,Math.round(2*(cfg.banks[b]?cfg.banks[b].L:2)/520*sr))), g=cfg.muf==='race'?0.55:cfg.muf==='sport'?0.45:0.3;
    const y=x-g*dl[b][(wi[b]-D+DL)%DL]; dl[b][wi[b]]=y; wi[b]=(wi[b]+1)%DL;
    let o=run(mufB[b],run(mufA[b],y))+run(body[b],y)*0.4;
    const pan=cfg.banks[b]?cfg.banks[b].pan:0; outL+=o*(0.5-pan*0.5); outR+=o*(0.5+pan*0.5);}
   // intake roar and valvetrain tick
   inEnv*=0.996; const w=rnd()*2-1; if((i&31)===0)coef(inBP,'bp',260+rpm*0.05,1.4); const ii=run(inLP,run(inBP,w))*inEnv*thr*cfg.intake*0.6;
   const tk=run(tick,w*(rnd()<rpm/60*cfg.cyl/sr*0.5?1:0))*0.05*cfg.mech;
   let l=outL*1.6+ii+tk, r=outR*1.6+ii+tk;
   l=run(cabL,run(hpL,l))*(cab?1.6:1); r=run(cabR,run(hpR,r))*(cab?1.6:1);
   L[i]=cfg.vol*Math.tanh(l*0.9); if(R)R[i]=cfg.vol*Math.tanh(r*0.9);
  }
 }
 return {msg,proc};
}
if(typeof module!=='undefined')module.exports={engSynth};
