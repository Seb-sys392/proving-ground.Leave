// ===================== Shock sound synthesis =====================
// Self-contained (no outside names) so it can run inside an AudioWorklet from its own source text.
// The physics sends, once per frame: 1 kHz control streams (oil-jet level and pitch, cavitation per shock, chassis vibration)
// and timed events (check-valve seat and stop impacts, shim lift, bump stop, top-out, landing, adjuster clicks).
// Events excite banks of modal resonators: each struck part rings at its own modes and dies away.
function shockSynth(sr){
 const RB=8192, NS=15, ring=new Float32Array(RB*NS); let wPos=0, rPos=-1, started=false;
 const evq=[]; const V=[]; const MAXV=48;
 const cfg={listen:'shock',corner:0,vol:0.6,tf:[[2900,3300,3700,4100,4500],[2950,3350,3750,4150,4550],[2850,3250,3650,4050,4450],[3000,3400,3800,4200,4600]],big:1};
 let seed=13579; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const bq=()=>({b0:0,b1:0,b2:0,a1:0,a2:0,x1:0,x2:0,y1:0,y2:0});
 const coef=(f,t,fc,q)=>{fc=Math.max(15,Math.min(fc,sr*0.45));const w=2*Math.PI*fc/sr,al=Math.sin(w)/(2*q),cs=Math.cos(w),a0=1+al;
  if(t==='lp'){f.b0=(1-cs)/2/a0;f.b1=(1-cs)/a0;f.b2=f.b0;}else if(t==='hp'){f.b0=(1+cs)/2/a0;f.b1=-(1+cs)/a0;f.b2=f.b0;}else{f.b0=al/a0;f.b1=0;f.b2=-al/a0;}
  f.a1=-2*cs/a0;f.a2=(1-al)/a0;};
 const run=(f,x)=>{const y=f.b0*x+f.b1*f.x1+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y;};
 const pk=[0,0,0,0,0,0,0]; const pink=w=>{pk[0]=0.99886*pk[0]+w*0.0555179;pk[1]=0.99332*pk[1]+w*0.0750759;pk[2]=0.969*pk[2]+w*0.153852;pk[3]=0.8665*pk[3]+w*0.3104856;pk[4]=0.55*pk[4]+w*0.5329522;pk[5]=-0.7616*pk[5]-w*0.016898;const p=(pk[0]+pk[1]+pk[2]+pk[3]+pk[4]+pk[5]+pk[6]+w*0.5362)*0.11;pk[6]=w*0.115926;return p;};
 // per-corner filters: oil hiss (two band-passes), cavitation crackle; bus filters
 const H1=[bq(),bq(),bq(),bq()], H2=[bq(),bq(),bq(),bq()], CV=[bq(),bq(),bq(),bq()], cvE=[0,0,0,0];
 for(const f of CV)coef(f,'bp',4800,2.5);
 const SQ1=bq(),SQ2=bq(); let sqA=0,sqM=0;
 const cLPl=bq(),cLPr=bq(), chLP=bq(), chHP=bq(), chLP2=bq(), rdLP=bq(), rdHP=bq(), wnBP=bq(), hLPl=bq(), hLPr=bq();
 let lis='';
 function setListen(){lis=cfg.listen; const cab=lis==='cabin';
  coef(cLPl,'lp',cab?1400:lis==='out'?7000:16000,0.7);coef(cLPr,'lp',cab?1400:lis==='out'?7000:16000,0.7);
  coef(hLPl,'lp',cab?900:12000,0.7);coef(hLPr,'lp',cab?900:12000,0.7);
  coef(chLP,'lp',cab?220:400,0.7);coef(chLP2,'lp',cab?160:600,0.7);coef(chHP,'hp',22,0.7);
  coef(rdLP,'lp',cab?450:1400,0.6);coef(rdHP,'hp',40,0.7);coef(wnBP,'bp',cab?700:1800,0.5);}
 setListen();
 // modal sets: [freq multiplier or Hz, decay s, gain]; 'rel' sets scale with the tube's ring frequency
 // modal sets: [freq multiplier or Hz, decay s, gain]; 'rel' sets scale with the tube's pitch.
 // Everything inside a shock is under oil and inside a thick body, so impacts are short, dull knocks, not rings.
 const MODES={
  seat:{rel:1,m:[[1,0.0028,1],[1.6,0.0019,0.55],[2.7,0.0012,0.3]],nb:0.0012,nz:0.8,g:0.16},
  stop:{rel:0.75,m:[[1,0.0022,1],[1.7,0.0014,0.45]],nb:0.001,nz:0.8,g:0.07},
  shim:{rel:0,m:[[2600,0.0015,1]],nb:0.0015,nz:1,g:0.015},
  bump:{rel:0,m:[[62,0.05,1],[135,0.03,0.5],[300,0.015,0.25]],nb:0.008,nz:0.6,g:0.45},
  bottom:{rel:0,m:[[70,0.06,1],[420,0.03,0.5],[1130,0.018,0.35],[2350,0.01,0.2]],nb:0.004,nz:0.6,g:0.6},
  top:{rel:0,m:[[110,0.03,0.7],[780,0.014,0.6],[1650,0.008,0.3]],nb:0.003,nz:0.6,g:0.3},
  land:{rel:0,m:[[45,0.09,1],[92,0.05,0.5],[210,0.025,0.25]],nb:0.012,nz:0.5,g:0.6},
  rim:{rel:0,m:[[160,0.06,1],[510,0.035,0.6],[1380,0.02,0.4],[2900,0.012,0.2]],nb:0.004,nz:0.6,g:0.55},
  flat:{rel:0,m:[[90,0.12,1],[240,0.06,0.4]],nb:0.08,nz:0.9,g:0.35},
  crash:{rel:0,m:[[55,0.2,1],[180,0.12,0.7],[620,0.08,0.5],[1700,0.05,0.4]],nb:0.2,nz:0.9,g:0.8},
  scrape:{rel:0,m:[[900,0.01,0.6],[2300,0.006,0.4]],nb:0.03,nz:1,g:0.25},
  live:{rel:0,m:[[1300,0.004,1],[3200,0.0025,0.5]],nb:0.0006,nz:0.5,g:0.08},
  adj:{rel:0,m:[[2400,0.003,0.5],[5500,0.002,1],[8800,0.0015,0.6]],nb:0.0003,nz:0.3,g:0.2}};
 const knockLP=[bq(),bq()]; coef(knockLP[0],'lp',3800,0.7); coef(knockLP[1],'lp',3800,0.7);
 function trigger(e){
  const M=MODES[e.k]; if(!M)return; if(V.length>=MAXV)V.shift();
  const c=e.c==null?-1:e.c, f0=M.rel?((cfg.tf[c<0?0:c]||cfg.tf[0])[e.i||0]||3000)*M.rel*(0.985+0.03*rnd()):0, big=e.k==='bump'||e.k==='bottom'||e.k==='land'?cfg.big:1;
  const md=M.m.map(([f,d,g])=>{const fr=(M.rel&&f<50?f*f0:f)/Math.sqrt(big); const w=2*Math.PI*Math.min(fr,sr*0.45)/sr, r=Math.exp(-1/(d*Math.sqrt(big)*sr));
   return {c1:2*r*Math.cos(w),c2:-r*r,g:g*Math.sin(w)*(0.9+0.2*rnd()),y1:0,y2:0};});
  V.push({md,c,a:(e.a||0.5)*M.g,nz:M.nz||0.5,nb:Math.max(1,Math.round(M.nb*sr)),n:0,life:Math.round(Math.max(...M.m.map(q=>q[1]))*7*Math.sqrt(big)*sr),k:e.k});
 }
 function msg(m){
  if(m.type==='cfg'){Object.assign(cfg,m); if(cfg.listen!==lis)setListen(); return;}
  if(m.type==='ev'){trigger(m.e);return;}   // immediate (adjuster clicks)
  if(m.type!=='frame')return;
  const n=m.n, base=wPos;
  for(let k=0;k<n;k++){const j=(wPos%RB);
   for(let c=0;c<4;c++){ring[c*RB+j]=m.hs[c][k];ring[(4+c)*RB+j]=m.pf[c][k];ring[(8+c)*RB+j]=m.cv[c][k];}
   ring[12*RB+j]=m.ch[k]; ring[13*RB+j]=m.sq?m.sq[k]:0; ring[14*RB+j]=m.sf?m.sf[k]:900; wPos++;}
  for(const e of m.ev){e.pos=base+e.o; evq.push(e);}
  evq.sort((a,b)=>a.pos-b.pos);
  if(!started&&wPos>60){started=true;rPos=wPos-60;}
  spd=m.sp; slow=m.slow||1;
 }
 let spd=0, slow=1, blk=0, agc=1, env=0;
 const rd=(s,p)=>{const i=Math.floor(p),f=p-i,a=ring[s*RB+(((i%RB)+RB)%RB)],b=ring[s*RB+((((i+1)%RB)+RB)%RB)];return a+(b-a)*f;};
 const sm={hs:[0,0,0,0],pf:[1500,1500,1500,1500],cv:[0,0,0,0]};
 function proc(L,R,n){
  const step=1000/sr, cab=lis==='cabin', out=lis==='out', sel=cfg.corner;
  for(let i=0;i<n;i++){
   let hsv=[0,0,0,0], pfv=sm.pf, cvv=[0,0,0,0], ch=0, sq=0, sf=900;
   if(started){
    const lag=wPos-rPos; if(lag>300)rPos=wPos-80; if(lag>2)rPos+=step*(lag>120?1.02:lag<40?0.98:1);
    for(let c=0;c<4;c++){hsv[c]=rd(c,rPos);pfv[c]=rd(4+c,rPos);cvv[c]=rd(8+c,rPos);} ch=rd(12,rPos); sq=rd(13,rPos); sf=rd(14,rPos);
    while(evq.length&&evq[0].pos<=rPos)trigger(evq.shift());
   }
   if(((blk)&31)===0){coef(SQ1,'bp',sf*(1+0.04*sqM),9);coef(SQ2,'bp',sf*2.03*(1+0.04*sqM),12);}
   if(((blk++)&31)===0)for(let c=0;c<4;c++){sm.pf[c]+=(pfv[c]-sm.pf[c])*0.5;coef(H1[c],'bp',sm.pf[c],1.1);coef(H2[c],'bp',sm.pf[c]*2.4,1.6);}
   // corner gains and panning
   let cl=0,cr=0,hl=0,hr=0;
   for(let c=0;c<4;c++){
    const g=out?0.6:cab?0.55:(sel<0?0.6:(c===sel?1:0.1)), pan=(c&1)?0.75:0.25;
    sm.hs[c]+=(hsv[c]-sm.hs[c])*0.02;
    const w=rnd()*2-1, h=(run(H1[c],w)*0.8+run(H2[c],w)*0.45)*sm.hs[c]*0.22*g;
    // cavitation: vapour bubbles collapse in random sharp crackles
    if(cvv[c]>0.01&&rnd()<cvv[c]*0.006)cvE[c]=0.6+0.8*rnd(); let cx=0; if(cvE[c]>0.01){cx=run(CV[c],(rnd()*2-1)*cvE[c])*0.5*g;cvE[c]*=0.993;}
    hl+=(h+cx)*Math.sqrt(1-pan); hr+=(h+cx)*Math.sqrt(pan);}
   // struck parts
   for(let v=V.length-1;v>=0;v--){const o=V[v]; let x=0;
    if(o.n<o.nb){const env=1-o.n/o.nb; x=o.a*((o.n===0?(1-o.nz):0)+o.nz*env*(rnd()*2-1));}
    let y=0; for(const q of o.md){const z=q.c1*q.y1+q.c2*q.y2+q.g*x; q.y2=q.y1; q.y1=z; y+=z;}
    const c=o.c, g=o.k==='adj'?0.8:c<0?0.7:(out?0.6:cab?(o.k==='land'||o.k==='bump'||o.k==='bottom'?1.2:0.5):(sel<0?0.6:(c===sel?1:0.12)));
    const pan=c<0?0.5:(c&1)?0.75:0.25; cl+=y*g*Math.sqrt(1-pan); cr+=y*g*Math.sqrt(pan);
    if(++o.n>o.life)V.splice(v,1);}
   // chassis vibration and road roar
   const chs=run(chLP2,run(chLP,run(chHP,ch)))*(cab?1.4:out?0.5:0.25);
   const w2=rnd()*2-1, p=pink(w2), sp=spd/slow>0?spd:0, rr=run(rdHP,run(rdLP,p))*Math.pow(Math.min(1.5,sp/30),1.4)*(cab?0.35:out?0.25:0.06);
   const wind=run(wnBP,w2)*Math.pow(sp/45,2)*(cab?0.05:0.015);
   // tyre squeal: the tread stick-slips near the grip limit, a wavering whistle
   sqA+=(sq-sqA)*0.0015; sqM+=((rnd()*2-1)-sqM)*0.002; const sql=sqA>0.01?(run(SQ1,w2)*1.0+run(SQ2,w2)*0.5)*sqA*(cab?0.35:out?0.6:0.25)*(1+0.5*sqM):0;
   cl=run(knockLP[0],cl); cr=run(knockLP[1],cr);
   let l=run(cLPl,cl)+run(hLPl,hl)*0.6+chs+rr+wind+sql, r=run(cLPr,cr)+run(hLPr,hr)*0.6+chs+rr+wind+sql;
   // limiter
   const a=Math.max(Math.abs(l),Math.abs(r)); env=a>env?a:env*0.9997; const g=env>0.8?0.8/env:1; agc+=(g-agc)*(g<agc?0.3:0.0005);
   L[i]=cfg.vol*Math.tanh(l*agc*1.2); if(R)R[i]=cfg.vol*Math.tanh(r*agc*1.2);
  }
 }
 return {msg,proc};
}
if(typeof module!=='undefined')module.exports={shockSynth};
