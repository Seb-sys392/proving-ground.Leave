// ===== Cockpits: the pilot's eye point, an interior, instruments drawn live on canvas textures, a conformal HUD =====
// Each aircraft gets the panel of its era: round gauges for the Spitfire and the Trojan, the F-104's steam gauges and
// reflector sight, MFDs and a head-up display for the F/A-18 and F-22, PFD / ND / EICAS screens for the 737, and an FPV
// camera with an on-screen display for the RC jet. Body frame: x forward, y up, z right (metres).
const CK_STYLE={spitfire:'six',trojan:'six',f104:'steam',f18:'glass',f22:'glass',b737:'eicas',rcjet:'fpv'};
const CK_CANOPY={spitfire:0.38,trojan:0.42,f104:0.48,f18:0.55,f22:0.55};          // canopy height above the sill (as modelled)
const CK_ASI={spitfire:[40,400,70,120,320,390],trojan:[40,300,60,100,220,280],f104:[0,800,0,0,0,710]};   // min, max, white from–to, yellow from, red line (kn)
const CK_RAD=Math.PI/180, CK_TAU=Math.PI*2;
const ckClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ckPad=(n,w)=>String(n).padStart(w,'0');

// ---- shared flight data, worked out once a frame from the aircraft state ----
function ckData(k,info,st){const q=k.q, ex=qrot(q,[1,0,0]), ey=qrot(q,[0,1,0]), ez=qrot(q,[0,0,1]), v=k.v||[0,0,0];
 const pitch=Math.asin(ckClamp(ex[1],-1,1)), bank=Math.atan2(-ez[1],ey[1]), hdg=(Math.atan2(ex[0],-ex[2])+CK_TAU)%CK_TAU;
 const gs=Math.hypot(v[0],v[2]), trk=gs>2?(Math.atan2(v[0],-v[2])+CK_TAU)%CK_TAU:hdg;
 let dh=hdg-(st.hdg0==null?hdg:st.hdg0); dh=((dh+Math.PI)%CK_TAU+CK_TAU)%CK_TAU-Math.PI; st.hdg0=hdg; st.rot=(st.rot||0)+((dh/Math.max(1e-3,info.dt||0.016))-(st.rot||0))*0.1;
 const n=k.onGround?1:(k.nz||1); st.gmax=Math.max(st.gmax||1,n); st.gmin=Math.min(st.gmin==null?1:st.gmin,n);
 const J=k.jet&&k.jet.S;
 return {k,ex,ey,ez,v,pitch,bank,hdg,trk,gs,kn:(k.V||0)/0.5144,alt:k.p[1]/0.3048,agl:(info.agl!=null?info.agl:k.p[1])/0.3048,vs:v[1]*196.85,M:k.M||0,
  n,alpha:(k.alpha||0)/CK_RAD,beta:(k.beta||0)/CK_RAD,rot:st.rot/CK_RAD,thr:k.lever||0,rpm:k.rpm||0,N:J?J.n*100:0,egt:J&&J.p?J.p.egt:0,thrust:k.thrust||0,
  gear:k.gearPos==null?1:k.gearPos,flaps:!!(k.ctl&&k.ctl.flaps),spoil:!!k.spoil,stall:!!k.stall&&(k.V||0)>15,ground:!!k.onGround,wind:info.wind||null,
  gmax:st.gmax,gmin:st.gmin,amax:(k.P.amax||0.3)/CK_RAD,ab:!!(k.jet&&k.jet.e&&k.jet.e.ab&&k.lever>0.92),t:info.t||0};}

// ---- 2D drawing helpers ----
function ckText(x,s,px,py,size,col,align,weight){x.font=`${weight||600} ${size}px Inter,Arial,sans-serif`; x.fillStyle=col||'#fff'; x.textAlign=align||'center'; x.textBaseline='middle'; x.fillText(s,px,py);}
function ckBezel(x,cx,cy,r){const g=x.createRadialGradient(cx,cy-r*0.3,r*0.2,cx,cy,r*1.12); g.addColorStop(0,'#3a3d42'); g.addColorStop(1,'#141517');
 x.fillStyle=g; x.beginPath(); x.arc(cx,cy,r*1.1,0,CK_TAU); x.fill(); x.fillStyle='#0b0c0d'; x.beginPath(); x.arc(cx,cy,r,0,CK_TAU); x.fill();
 for(const a of [0.785,2.356,3.927,5.498]){x.fillStyle='#55585e'; x.beginPath(); x.arc(cx+Math.cos(a)*r*1.0,cy+Math.sin(a)*r*1.0,r*0.05,0,CK_TAU); x.fill();}}
function ckGlass(x,cx,cy,r){const g=x.createLinearGradient(cx-r,cy-r,cx+r*0.3,cy+r*0.2); g.addColorStop(0,'rgba(255,255,255,0.10)'); g.addColorStop(0.5,'rgba(255,255,255,0.02)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle=g; x.beginPath(); x.arc(cx,cy,r,0,CK_TAU); x.fill();}
function ckNeedle(x,cx,cy,ang,len,w,col,tail){x.save(); x.translate(cx,cy); x.rotate(ang); x.fillStyle=col||'#f2f2f2'; x.beginPath(); x.moveTo(-(tail||len*0.15),-w); x.lineTo(len*0.92,-w*0.5); x.lineTo(len,0); x.lineTo(len*0.92,w*0.5); x.lineTo(-(tail||len*0.15),w); x.closePath(); x.fill(); x.restore();
 x.fillStyle='#222'; x.beginPath(); x.arc(cx,cy,w*1.6,0,CK_TAU); x.fill();}
// a dial: value v between min and max sweeps a0..a1 (radians, 0 = 12 o'clock, clockwise)
function ckDial(x,cx,cy,r,o,v){ckBezel(x,cx,cy,r); const A=u=>o.a0+(u-o.min)/(o.max-o.min)*(o.a1-o.a0)-Math.PI/2;
 for(const [f,t,c] of (o.arcs||[])){x.strokeStyle=c; x.lineWidth=r*0.07; x.beginPath(); x.arc(cx,cy,r*0.86,A(f),A(t)); x.stroke();}
 x.strokeStyle='#eee'; for(let u=o.min;u<=o.max+1e-6;u+=o.minor){const a=A(u), big=Math.abs(((u-o.min)/o.major)-Math.round((u-o.min)/o.major))<1e-6; x.lineWidth=big?3:1.5; const r0=r*(big?0.78:0.85);
  x.beginPath(); x.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0); x.lineTo(cx+Math.cos(a)*r*0.93,cy+Math.sin(a)*r*0.93); x.stroke();
  if(big&&o.label){const s=o.label(u); if(s!=null)ckText(x,s,cx+Math.cos(a)*r*0.62,cy+Math.sin(a)*r*0.62,r*0.17,'#eee');}}
 if(o.red!=null){const a=A(o.red); x.strokeStyle='#e02020'; x.lineWidth=4; x.beginPath(); x.moveTo(cx+Math.cos(a)*r*0.72,cy+Math.sin(a)*r*0.72); x.lineTo(cx+Math.cos(a)*r*0.95,cy+Math.sin(a)*r*0.95); x.stroke();}
 if(o.title)ckText(x,o.title,cx,cy-r*0.33,r*0.13,'#bbb',null,500); if(o.unit)ckText(x,o.unit,cx,cy+r*0.4,r*0.12,'#999',null,500);
 if(o.readout)ckText(x,o.readout,cx,cy+r*0.62,r*0.15,'#ffd36a',null,700);
 if(o.v2!=null)ckNeedle(x,cx,cy,A(ckClamp(o.v2,o.min,o.max)),r*0.55,r*0.04,'#e8a317');
 ckNeedle(x,cx,cy,A(ckClamp(v,o.min,o.max)),r*0.88,r*0.035,'#f4f4f4'); ckGlass(x,cx,cy,r);}
// attitude indicator: sky / ground ball, pitch lines every 5°, bank pointer
function ckADI(x,cx,cy,r,d,sq){x.save(); x.beginPath(); if(sq)x.rect(cx-r,cy-r,2*r,2*r); else x.arc(cx,cy,r,0,CK_TAU); x.clip(); x.translate(cx,cy); x.rotate(-d.bank); const ppd=r/25, off=d.pitch/CK_RAD*ppd;
 x.fillStyle='#2d76c8'; x.fillRect(-3*r,-4*r+off,6*r,4*r); x.fillStyle='#8a5a2b'; x.fillRect(-3*r,off,6*r,4*r);
 x.strokeStyle='#fff'; x.lineWidth=2; x.beginPath(); x.moveTo(-3*r,off); x.lineTo(3*r,off); x.stroke();
 for(let p=-60;p<=60;p+=5){if(!p)continue; const y=off-p*ppd; if(Math.abs(y)>r*1.2)continue; const w=p%10?r*0.12:r*0.28; x.beginPath(); x.moveTo(-w,y); x.lineTo(w,y); x.stroke(); if(!(p%10)){ckText(x,String(Math.abs(p)),-w-r*0.12,y,r*0.11,'#fff'); ckText(x,String(Math.abs(p)),w+r*0.12,y,r*0.11,'#fff');}}
 x.restore(); x.save(); x.translate(cx,cy);
 x.strokeStyle='#fff'; x.lineWidth=2; for(const b of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){const a=(b-90)*CK_RAD, l=b%30?0.08:0.13; x.beginPath(); x.moveTo(Math.cos(a)*r*(0.98-l),Math.sin(a)*r*(0.98-l)); x.lineTo(Math.cos(a)*r*0.98,Math.sin(a)*r*0.98); x.stroke();}
 x.rotate(-d.bank); x.fillStyle='#fff'; x.beginPath(); x.moveTo(0,-r*0.84); x.lineTo(-r*0.06,-r*0.72); x.lineTo(r*0.06,-r*0.72); x.fill(); x.restore();
 x.strokeStyle='#ffb52e'; x.lineWidth=Math.max(3,r*0.05); x.beginPath(); x.moveTo(cx-r*0.55,cy); x.lineTo(cx-r*0.16,cy); x.lineTo(cx,cy+r*0.1); x.lineTo(cx+r*0.16,cy); x.lineTo(cx+r*0.55,cy); x.stroke();
 x.fillStyle='#ffb52e'; x.beginPath(); x.arc(cx,cy,r*0.03,0,CK_TAU); x.fill();}
// compass card turned to the heading, lubber line at the top
function ckCompass(x,cx,cy,r,hdg,col,bug){x.save(); x.translate(cx,cy); x.rotate(-hdg); x.strokeStyle=col||'#eee'; x.fillStyle=col||'#eee';
 for(let d=0;d<360;d+=5){const a=d*CK_RAD-Math.PI/2, l=d%10?0.07:0.13; x.lineWidth=d%30?1.5:2.5; x.beginPath(); x.moveTo(Math.cos(a)*r*(0.95-l),Math.sin(a)*r*(0.95-l)); x.lineTo(Math.cos(a)*r*0.95,Math.sin(a)*r*0.95); x.stroke();
  if(!(d%30)){x.save(); x.rotate(d*CK_RAD); ckText(x,{0:'N',90:'E',180:'S',270:'W'}[d]||String(d/10),0,-r*0.66,r*(d%90?0.14:0.19),col||'#eee',null,700); x.restore();}}
 if(bug!=null){x.rotate(bug); x.fillStyle='#d64cf0'; x.fillRect(-r*0.05,-r*0.99,r*0.1,r*0.07);} x.restore();
 x.fillStyle='#ffb52e'; x.beginPath(); x.moveTo(cx,cy-r*0.98); x.lineTo(cx-r*0.06,cy-r*1.1); x.lineTo(cx+r*0.06,cy-r*1.1); x.fill();}
function ckLamp(x,px,py,w,h,on,txt,col){x.fillStyle=on?(col||'#2fe05a'):'#1c1f22'; x.fillRect(px-w/2,py-h/2,w,h); x.strokeStyle='#444'; x.lineWidth=2; x.strokeRect(px-w/2,py-h/2,w,h); ckText(x,txt,px,py,h*0.5,on?'#081008':'#555',null,800);}
function ckPanelBg(x,W,H,col){x.fillStyle=col||'#25292d'; x.fillRect(0,0,W,H); const g=x.createLinearGradient(0,0,0,H); g.addColorStop(0,'rgba(255,255,255,0.05)'); g.addColorStop(1,'rgba(0,0,0,0.25)'); x.fillStyle=g; x.fillRect(0,0,W,H);
 x.fillStyle='rgba(0,0,0,.35)'; for(const [a,b] of [[14,14],[W-14,14],[14,H-14],[W-14,H-14]]){x.beginPath(); x.arc(a,b,5,0,CK_TAU); x.fill();}}
function ckGearLamps(x,px,py,s,d){const g=d.gear, col=g>0.98?'#2fe05a':g>0.02?'#ff3b2a':null; for(const [dx,dy,t] of [[0,-s*0.7,'N'],[-s*0.75,s*0.35,'L'],[s*0.75,s*0.35,'R']])ckLamp(x,px+dx,py+dy,s*0.7,s*0.5,!!col,t,col||undefined); ckText(x,'GEAR',px,py+s*1.05,s*0.32,'#aaa');}

// ---- the panels ----
function ckSix(x,W,H,d,key){ckPanelBg(x,W,H,key==='spitfire'?'#1f1f1c':'#23272b'); const r=86, R1=128, R2=356, A=CK_ASI[key]||CK_ASI.trojan, k=d.k, e=k.E&&k.E.e;
 ckDial(x,140,R1,r,{min:A[0],max:A[1],a0:0,a1:5.6,major:A[1]>300?50:20,minor:A[1]>300?10:5,label:u=>u,arcs:[[A[2],A[3],'#ddd'],[A[3],A[4],'#2fa84f'],[A[4],A[5],'#e6c229']],red:A[5],title:'AIRSPEED',unit:'KNOTS'},d.kn);
 ckBezel(x,330,R1,r); ckADI(x,330,R1,r*0.92,d); ckGlass(x,330,R1,r);
 const alt=Math.max(0,d.alt); ckDial(x,520,R1,r,{min:0,max:1000,a0:0,a1:CK_TAU*0.999,major:100,minor:20,label:u=>u<1000?u/100:null,title:'ALT',unit:'FEET',readout:String(Math.round(alt/10)*10),v2:(alt/10000%1)*1000},alt%1000);
 // turn coordinator
 {const cx=140,cy=R2; ckBezel(x,cx,cy,r); x.save(); x.translate(cx,cy); x.rotate(ckClamp(d.rot/3,-1.6,1.6)*20*CK_RAD); x.strokeStyle='#fff'; x.lineWidth=5; x.beginPath(); x.moveTo(-r*0.6,0); x.lineTo(r*0.6,0); x.moveTo(0,0); x.lineTo(0,-r*0.25); x.stroke(); x.beginPath(); x.arc(0,0,r*0.1,0,CK_TAU); x.fillStyle='#fff'; x.fill(); x.restore();
  for(const s of [-1,1]){const a=s*20*CK_RAD; x.strokeStyle='#fff'; x.lineWidth=3; x.beginPath(); x.moveTo(cx+Math.cos(a)*r*0.65*s,cy+Math.sin(a)*r*0.65*s); x.lineTo(cx+Math.cos(a)*r*0.85*s,cy+Math.sin(a)*r*0.85*s); x.stroke();}
  x.fillStyle='#ddd'; x.fillRect(cx-r*0.5,cy+r*0.42,r,r*0.2); x.fillStyle='#111'; x.beginPath(); x.arc(cx+ckClamp(-d.beta/6,-1,1)*r*0.4,cy+r*0.52,r*0.085,0,CK_TAU); x.fill();
  x.fillStyle='#222'; x.fillRect(cx-r*0.11,cy+r*0.42,3,r*0.2); x.fillRect(cx+r*0.11-3,cy+r*0.42,3,r*0.2); ckText(x,'TURN COORDINATOR',cx,cy-r*0.55,r*0.11,'#bbb',null,500); ckGlass(x,cx,cy,r);}
 ckBezel(x,330,R2,r); ckCompass(x,330,R2,r*0.92,d.hdg); x.strokeStyle='#ffb52e'; x.lineWidth=4; x.beginPath(); x.moveTo(330,R2-26); x.lineTo(330,R2+26); x.moveTo(306,R2-4); x.lineTo(354,R2-4); x.moveTo(318,R2+22); x.lineTo(342,R2+22); x.stroke(); ckGlass(x,330,R2,r);
 // vertical speed: zero at 9 o'clock
 ckDial(x,520,R2,r,{min:-2000,max:2000,a0:-Math.PI*0.5-Math.PI*0.86,a1:-Math.PI*0.5+Math.PI*0.86,major:500,minor:100,label:u=>Math.abs(u/100),title:'VERTICAL SPEED',unit:'100 FT/MIN'},d.vs);
 const red=e?e.redline:3000, rmax=Math.ceil(red*1.15/500)*500;
 ckDial(x,712,R1,r*0.86,{min:0,max:rmax,a0:-2.4,a1:2.4,major:500,minor:100,label:u=>u%1000?null:u/100,red,arcs:[[red*0.6,red*0.95,'#2fa84f']],title:'RPM',unit:'x100'},d.rpm);
 if(key==='spitfire'){const sig=Math.min(1,(k.rho||1.225)/1.225*1.4); ckDial(x,712,R2,r*0.86,{min:-6,max:18,a0:-2.4,a1:2.4,major:6,minor:2,label:u=>u,arcs:[[-2,9,'#2fa84f']],red:16,title:'BOOST',unit:'LB/SQ IN'},-5+d.thr*20*sig);}
 else {const sig=(k.rho||1.225)/1.225; ckDial(x,712,R2,r*0.86,{min:10,max:50,a0:-2.4,a1:2.4,major:10,minor:2,label:u=>u,arcs:[[15,30,'#2fa84f']],red:45,title:'MANIFOLD',unit:'IN HG'},12+d.thr*30*sig);}
 ckDial(x,890,R1,r*0.7,{min:-4,max:10,a0:-2.4,a1:2.4,major:2,minor:1,label:u=>u,arcs:[[6,8,'#e6c229']],red:8,title:'G',v2:d.gmax,readout:d.n.toFixed(1)},d.n);
 ckGearLamps(x,890,R2-30,44,d); ckLamp(x,890,R2+80,120,34,d.flaps,'FLAPS DOWN','#e6c229'); if(d.stall)ckLamp(x,890,R2+124,120,34,true,'STALL','#ff3b2a');}

function ckSteam(x,W,H,d){ckPanelBg(x,W,H,'#1d2125'); const r=84, R1=128, R2=356;
 ckDial(x,140,R1,r,{min:80,max:850,a0:0,a1:5.5,major:100,minor:25,label:u=>u%200?null:u,red:710,title:'AIRSPEED',unit:'KNOTS',readout:'M '+d.M.toFixed(2)},d.kn);
 ckBezel(x,360,R1+10,r*1.18); ckADI(x,360,R1+10,r*1.1,d); ckGlass(x,360,R1+10,r*1.1);
 const alt=Math.max(0,d.alt); ckDial(x,580,R1,r,{min:0,max:1000,a0:0,a1:CK_TAU*0.999,major:100,minor:20,label:u=>u<1000?u/100:null,title:'ALT',unit:'FEET',readout:String(Math.round(alt/10)*10),v2:(alt/10000%1)*1000},alt%1000);
 ckDial(x,140,R2,r,{min:-6000,max:6000,a0:-Math.PI*0.5-Math.PI*0.86,a1:-Math.PI*0.5+Math.PI*0.86,major:2000,minor:500,label:u=>Math.abs(u/1000),title:'VERT VEL',unit:'1000 FT/MIN'},d.vs);
 ckBezel(x,360,R2+12,r*1.05); ckCompass(x,360,R2+12,r,d.hdg,'#eee',d.trk-d.hdg); ckGlass(x,360,R2+12,r);
 ckDial(x,580,R2,r,{min:-4,max:10,a0:-2.4,a1:2.4,major:2,minor:1,label:u=>u,arcs:[[6,7.33,'#e6c229']],red:7.33,title:'ACCEL',unit:'G',v2:d.gmax,readout:d.n.toFixed(1)},d.n);
 ckDial(x,780,R1,r*0.86,{min:0,max:110,a0:-2.6,a1:2.4,major:10,minor:5,label:u=>u%20?null:u,red:103,arcs:[[95,100,'#2fa84f']],title:'TACH',unit:'% RPM',readout:d.ab?'A/B':''},d.N);
 ckDial(x,780,R2,r*0.86,{min:0,max:1000,a0:-2.4,a1:2.4,major:200,minor:50,label:u=>u/100,red:925,title:'EXH TEMP',unit:'°C x100'},d.egt);
 // angle of attack tape and the gear
 const ax=930, y0=60, h=260, f=ckClamp(d.alpha/Math.max(5,d.amax*1.3),0,1); x.fillStyle='#0c0d0e'; x.fillRect(ax-22,y0,44,h); x.fillStyle=f>0.8?'#ff3b2a':f>0.6?'#e6c229':'#2fa84f'; x.fillRect(ax-18,y0+h*(1-f),36,h*f);
 ckText(x,'AOA',ax,y0-16,18,'#bbb'); ckText(x,d.alpha.toFixed(0)+'°',ax,y0+h+18,20,'#ffd36a',null,700);
 ckGearLamps(x,ax,420,40,d); if(d.stall)ckLamp(x,ax,480,110,30,true,'SHAKER','#ff3b2a');}

// a multifunction display frame with option buttons
function ckMFD(x,px,py,s,title){x.fillStyle='#16181a'; x.fillRect(px-14,py-14,s+28,s+28); x.fillStyle='#000'; x.fillRect(px,py,s,s); x.fillStyle='#3a3d40';
 for(let i=0;i<5;i++){const t=px+s*(0.1+0.2*i)-8; x.fillRect(t,py-12,16,8); x.fillRect(t,py+s+4,16,8); x.fillRect(px-12,t-px+py,8,16); x.fillRect(px+s+4,t-px+py,8,16);}
 ckText(x,title,px+s/2,py+16,16,'#5cff8a',null,700);}
function ckGlassPanel(x,W,H,d,key){ckPanelBg(x,W,H,'#2a2e33'); const s=290, G='#5cff8a', Y='#ffd36a', k=d.k;
 // left: engines
 {const px=30, py=40; ckMFD(x,px,py,s,'ENG'); const twin=((k.P&&k.P.jet&&k.P.jet.zs)||[0]).length>1||key==='f18'||key==='f22', n=twin?2:1;
  for(let i=0;i<n;i++){const cx=px+s*(n===1?0.5:0.3+0.4*i); for(const [lab,val,max,yy] of [['RPM',d.N,110,0.33],['EGT',d.egt,1000,0.66]]){const r=40, cy=py+s*yy;
    x.strokeStyle='#444'; x.lineWidth=8; x.beginPath(); x.arc(cx,cy,r,Math.PI*0.75,Math.PI*2.25); x.stroke(); x.strokeStyle=val/max>0.95?'#ff3b2a':G; x.beginPath(); x.arc(cx,cy,r,Math.PI*0.75,Math.PI*0.75+Math.PI*1.5*ckClamp(val/max,0,1)); x.stroke();
    ckText(x,lab,cx,cy-6,13,'#9a9'); ckText(x,lab==='RPM'?val.toFixed(0):String(Math.round(val)),cx,cy+12,18,'#fff',null,700);}}
  ckText(x,`THRUST ${(d.thrust/1000).toFixed(1)} kN`,px+s/2,py+s-38,16,G); ckText(x,`THROTTLE ${Math.round(d.thr*100)} %${d.ab?'  AB':''}`,px+s/2,py+s-16,16,d.ab?'#ff9a3c':G);}
 // centre: attitude over a heading arc
 {const px=W/2-s/2, py=40; ckMFD(x,px,py,s,'ADI'); x.save(); x.beginPath(); x.rect(px,py+26,s,s*0.58); x.clip(); ckADI(x,px+s/2,py+26+s*0.29,s*0.36,d,true); x.restore();
  x.save(); x.beginPath(); x.rect(px,py+s*0.68,s,s*0.32); x.clip(); ckCompass(x,px+s/2,py+s*1.12,s*0.42,d.hdg,G,d.trk-d.hdg); x.restore();
  ckText(x,ckPad(Math.round(d.hdg/CK_RAD)%360,3),px+s/2,py+s*0.72,18,'#fff',null,700);}
 // right: flight data
 {const px=W-30-s, py=40; ckMFD(x,px,py,s,'FLT DATA'); const rows=[['IAS',Math.round(d.kn)+' KT'],['MACH',d.M.toFixed(2)],['ALT',Math.round(d.alt)+' FT'],['RALT',d.agl<5000?Math.round(d.agl)+' FT':'—'],['VVI',(d.vs>=0?'+':'')+Math.round(d.vs)+' FPM'],['AOA',d.alpha.toFixed(1)+'°'],['G',d.n.toFixed(1)+'   MAX '+d.gmax.toFixed(1)],['GS',Math.round(d.gs/0.5144)+' KT']];
  rows.forEach(([a,b],i)=>{ckText(x,a,px+20,py+52+i*29,17,'#9a9','left',600); ckText(x,b,px+s-18,py+52+i*29,19,'#fff','right',700);});
  if(d.wind&&d.wind.spd)ckText(x,`WIND ${ckPad(Math.round(d.wind.from/CK_RAD+360)%360,3)}°/${Math.round(d.wind.spd/0.5144)}`,px+s/2,py+s-14,16,Y);}
 // bottom row: warnings and gear
 const by=H-72; ckGearLamps(x,120,by,30,d); ckLamp(x,280,by,110,30,d.flaps,'FLAPS','#e6c229'); ckLamp(x,410,by,110,30,d.stall,'AOA','#ff3b2a'); ckLamp(x,540,by,110,30,d.n>(k.P.gLim||8)*0.95,'OVER G','#ff3b2a');
 ckLamp(x,670,by,110,30,d.ab,'A/B','#ff9a3c'); ckLamp(x,800,by,110,30,d.spoil,'SPD BRK','#e6c229'); ckLamp(x,930,by,110,30,!!(k.P.fbw&&k.fbw===false),'FCS OFF','#ff3b2a');}

// 737: primary flight display, navigation display, engine display
function ckTape(x,px,py,w,h,val,step,ppu,fmt,left){x.save(); x.beginPath(); x.rect(px,py,w,h); x.clip(); x.fillStyle='#3a3f47'; x.fillRect(px,py,w,h); const cy=py+h/2;
 x.strokeStyle='#fff'; x.lineWidth=2; const v0=Math.floor((val-h/2/ppu)/step)*step;
 for(let u=v0;u<=val+h/2/ppu+step;u+=step){const y=cy-(u-val)*ppu; x.beginPath(); if(left){x.moveTo(px+w-12,y); x.lineTo(px+w,y);} else {x.moveTo(px,y); x.lineTo(px+12,y);} x.stroke();
  if(Math.round(u/step)%2===0)ckText(x,fmt(u),left?px+w-18:px+18,y,17,'#fff',left?'right':'left',600);}
 x.restore(); x.fillStyle='#000'; x.fillRect(px+(left?2:6),cy-17,w-8,34); x.strokeStyle='#fff'; x.strokeRect(px+(left?2:6),cy-17,w-8,34); ckText(x,fmt(val,true),px+w/2,cy,22,'#fff',null,700);}
function ckEicas(x,W,H,d){x.fillStyle='#1b1e22'; x.fillRect(0,0,W,H); const s=470, py=21, M='#d64cf0', G='#45e06a', C='#3fd5ff';
 for(const i of [0,1,2]){x.fillStyle='#0d0e10'; x.fillRect(20+i*512-8,py-8,s+16,s+16); x.fillStyle='#000'; x.fillRect(20+i*512,py,s,s);}
 // PFD
 {const px=20, cx=px+s/2, cy=py+s*0.46; x.save(); x.beginPath(); x.rect(px+80,py+50,s-160,s-120); x.clip(); ckADI(x,cx,cy,170,d,true); x.restore();
  ckTape(x,px+4,py+50,72,s-120,d.kn,10,3.2,(u,b)=>b?String(Math.round(u)):String(Math.round(u)),true);
  ckTape(x,px+s-82,py+50,78,s-120,d.alt,100,0.35,(u,b)=>b?String(Math.round(u/10)*10):String(Math.round(u)),false);
  ckText(x,`${(d.vs>=0?'+':'')}${Math.round(d.vs/50)*50}`,px+s-44,py+s-56,16,'#fff');
  x.save(); x.beginPath(); x.rect(px+80,py+s-66,s-160,60); x.clip(); ckCompass(x,cx,py+s+120,180,d.hdg,'#fff'); x.restore();
  ckText(x,(d.thr>0.9?'N1':d.thr<0.05?'IDLE':'SPEED')+'   '+(d.ground?'—':d.vs>300?'V/S':'ALT HOLD'),cx,py+22,17,G,null,700);
  if(d.agl<2500)ckText(x,String(Math.round(d.agl)),cx,cy+120,22,'#fff',null,700); if(d.stall)ckText(x,'STALL',cx,cy-70,30,'#ff3b2a',null,900);}
 // ND
 {const px=532, cx=px+s/2, cy=py+s*0.86, r=s*0.72; x.save(); x.beginPath(); x.rect(px,py,s,s); x.clip(); ckCompass(x,cx,cy,r,d.hdg,'#fff'); x.restore();
  x.strokeStyle='#fff'; x.lineWidth=3; x.beginPath(); x.moveTo(cx,cy-18); x.lineTo(cx,cy+18); x.moveTo(cx-16,cy); x.lineTo(cx+16,cy); x.stroke();
  const ta=d.trk-d.hdg; x.strokeStyle=M; x.lineWidth=2; x.setLineDash([10,6]); x.beginPath(); x.moveTo(cx,cy); x.lineTo(cx+Math.sin(ta)*r,cy-Math.cos(ta)*r); x.stroke(); x.setLineDash([]);
  x.fillStyle='#000'; x.fillRect(cx-36,py+4,72,30); x.strokeStyle='#fff'; x.strokeRect(cx-36,py+4,72,30); ckText(x,ckPad(Math.round(d.hdg/CK_RAD)%360,3),cx,py+19,20,'#fff',null,700);
  ckText(x,`GS ${Math.round(d.gs/0.5144)}  TAS ${Math.round(d.kn)}`,px+14,py+22,17,'#fff','left',600);
  if(d.wind&&d.wind.spd){const wa=d.wind.from-d.hdg; ckText(x,`${ckPad(Math.round(d.wind.from/CK_RAD+360)%360,3)}°/${Math.round(d.wind.spd/0.5144)}`,px+14,py+48,17,'#fff','left',600);
   x.save(); x.translate(px+40,py+86); x.rotate(wa+Math.PI); x.strokeStyle='#fff'; x.lineWidth=3; x.beginPath(); x.moveTo(0,-18); x.lineTo(0,18); x.moveTo(-7,10); x.lineTo(0,18); x.lineTo(7,10); x.stroke(); x.restore();}
  ckText(x,'TRK '+ckPad(Math.round(d.trk/CK_RAD)%360,3)+' MAG',px+s-14,py+22,16,G,'right',600);}
 // EICAS
 {const px=1044; const n1=d.k.jet?d.N:d.thr*100, eg=d.egt;
  for(const i of [0,1]){const cx=px+s*(0.27+0.46*i); for(const [lab,val,max,cy] of [['N1',n1,110,py+95],['EGT',eg,1000,py+245]]){const r=56; x.strokeStyle='#555'; x.lineWidth=4; x.beginPath(); x.arc(cx,cy,r,Math.PI,Math.PI*2.1); x.stroke();
    x.strokeStyle='#fff'; x.lineWidth=4; const a=Math.PI+ckClamp(val/max,0,1)*Math.PI*1.1; x.beginPath(); x.moveTo(cx,cy); x.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r); x.stroke();
    x.strokeStyle='#ff3b2a'; const rl=Math.PI+(lab==='N1'?104/110:950/1000)*Math.PI*1.1; x.beginPath(); x.moveTo(cx+Math.cos(rl)*(r-8),cy+Math.sin(rl)*(r-8)); x.lineTo(cx+Math.cos(rl)*(r+8),cy+Math.sin(rl)*(r+8)); x.stroke();
    x.strokeStyle='#fff'; x.lineWidth=1.5; x.strokeRect(cx-34,cy-38,68,26); ckText(x,lab==='N1'?val.toFixed(1):String(Math.round(val)),cx,cy-25,18,'#fff',null,700); ckText(x,lab,px+s/2,cy+18,15,C);}}
  const g=d.gear; ckText(x,'GEAR',px+70,py+330,16,C); for(const [i,t] of [[0,'L'],[1,'N'],[2,'R']]){const on=g>0.02; x.strokeStyle=g>0.98?G:on?'#e6c229':'#555'; x.lineWidth=2; x.strokeRect(px+30+i*56,py+346,48,32); ckText(x,g>0.98?'DN':on?'—':'UP',px+54+i*56,py+362,16,g>0.98?G:on?'#e6c229':'#aaa',null,700);}
  ckText(x,'FLAPS',px+s-110,py+330,16,C); x.strokeStyle='#fff'; x.strokeRect(px+s-130,py+346,40,110); x.fillStyle=G; const ff=d.flaps?0.6:0; x.fillRect(px+s-128,py+348,36,106*ff); ckText(x,d.flaps?'15':'UP',px+s-60,py+400,18,G,null,700);
  if(d.spoil)ckText(x,'SPEEDBRAKE EXT',px+s/2,py+s-18,17,'#e6c229',null,700); if(d.stall)ckText(x,'STALL',px+s/2,py+s-44,20,'#ff3b2a',null,900);}}

// ---- head-up display (and the simpler reflector sight), conformal: a mark sits on its real direction ----
function ckHud(x,W,H,d,hud,mode){x.clearRect(0,0,W,H); x.fillStyle='#000'; x.fillRect(0,0,W,H); const G='rgba(110,255,150,0.95)'; x.strokeStyle=G; x.fillStyle=G; x.lineWidth=2.2;
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const P=w=>{const bx=dot(w,d.ex), by=dot(w,d.ey), bz=dot(w,d.ez); if(bx<0.05)return null; const t=hud.D/bx; return [(bz*t/hud.W+0.5)*W,(0.5-(by*t-hud.dy)/hud.H)*H];};
 const dirW=(p,h)=>[Math.cos(p)*Math.sin(h),Math.sin(p),-Math.cos(p)*Math.cos(h)];
 const bore=P(d.ex);
 if(mode==='sight'){const r=W*0.16; x.lineWidth=2.5; x.beginPath(); x.arc(bore[0],bore[1],r,0,CK_TAU); x.stroke(); x.beginPath(); x.arc(bore[0],bore[1],3,0,CK_TAU); x.fill();
  for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){x.beginPath(); x.moveTo(bore[0]+a*r*0.35,bore[1]+b*r*0.35); x.lineTo(bore[0]+a*r*1.5,bore[1]+b*r*1.5); x.stroke();}
  const h0=P(dirW(0,d.hdg)), h1=P(dirW(0,d.hdg+0.02)); if(h0&&h1){const ux=h1[0]-h0[0], uy=h1[1]-h0[1], l=Math.hypot(ux,uy)||1; x.globalAlpha=0.5; x.beginPath(); x.moveTo(h0[0]-ux/l*W,h0[1]-uy/l*W); x.lineTo(h0[0]-ux/l*r*1.6,h0[1]-uy/l*r*1.6); x.moveTo(h0[0]+ux/l*r*1.6,h0[1]+uy/l*r*1.6); x.lineTo(h0[0]+ux/l*W,h0[1]+uy/l*W); x.stroke(); x.globalAlpha=1;}
  return;}
 // pitch ladder
 for(let p=-85;p<=85;p+=5){const c=P(dirW(p*CK_RAD,d.hdg)), c2=P(dirW(p*CK_RAD,d.hdg+0.01)); if(!c||!c2)continue; if(c[0]<-60||c[0]>W+60||c[1]<-40||c[1]>H+40)continue;
  let ux=c2[0]-c[0], uy=c2[1]-c[1]; const l=Math.hypot(ux,uy)||1; ux/=l; uy/=l; const nx=-uy, ny=ux;
  if(p===0){x.lineWidth=2.4; x.beginPath(); x.moveTo(c[0]-ux*W*0.6,c[1]-uy*W*0.6); x.lineTo(c[0]-ux*W*0.07,c[1]-uy*W*0.07); x.moveTo(c[0]+ux*W*0.07,c[1]+uy*W*0.07); x.lineTo(c[0]+ux*W*0.6,c[1]+uy*W*0.6); x.stroke(); continue;}
  if(p%5)continue; const a=W*0.07, b=W*0.2, tick=(p>0?1:-1)*W*0.025; x.lineWidth=2; x.setLineDash(p<0?[9,6]:[]);
  for(const s of [-1,1]){x.beginPath(); x.moveTo(c[0]+s*ux*a+nx*tick,c[1]+s*uy*a+ny*tick); x.lineTo(c[0]+s*ux*a,c[1]+s*uy*a); x.lineTo(c[0]+s*ux*b,c[1]+s*uy*b); x.stroke();}
  x.setLineDash([]); if(p%10===0){for(const s of [-1,1])ckText(x,String(Math.abs(p)),c[0]+s*ux*(b+18),c[1]+s*uy*(b+18),15,G,null,600);}}
 // waterline and flight-path marker
 if(bore){x.lineWidth=2.2; x.beginPath(); x.moveTo(bore[0]-26,bore[1]); x.lineTo(bore[0]-13,bore[1]); x.lineTo(bore[0]-6,bore[1]+9); x.lineTo(bore[0],bore[1]); x.lineTo(bore[0]+6,bore[1]+9); x.lineTo(bore[0]+13,bore[1]); x.lineTo(bore[0]+26,bore[1]); x.stroke();}
 const sp=Math.hypot(d.v[0],d.v[1],d.v[2]); if(sp>8){const f=P([d.v[0]/sp,d.v[1]/sp,d.v[2]/sp]); if(f){const fx=ckClamp(f[0],30,W-30), fy=ckClamp(f[1],30,H-30); x.lineWidth=2.4; x.beginPath(); x.arc(fx,fy,9,0,CK_TAU); x.moveTo(fx-9,fy); x.lineTo(fx-24,fy); x.moveTo(fx+9,fy); x.lineTo(fx+24,fy); x.moveTo(fx,fy-9); x.lineTo(fx,fy-19); x.stroke();
   if(d.gear>0.98){const am=d.amax*0.75, bx2=fx-34, top=fy-(8-d.alpha)*4, bot=fy-(6-d.alpha)*4; x.beginPath(); x.moveTo(bx2+6,top); x.lineTo(bx2,top); x.lineTo(bx2,bot); x.lineTo(bx2+6,bot); x.stroke();}}}
 // heading tape
 const hd=d.hdg/CK_RAD, ty=34; x.lineWidth=2; for(let h=Math.floor(hd/5)*5-30;h<=hd+30;h+=5){const px=W/2+(h-hd)*7; if(px<W*0.2||px>W*0.8)continue; x.beginPath(); x.moveTo(px,ty); x.lineTo(px,ty+(h%10?6:11)); x.stroke(); if(!(h%10))ckText(x,ckPad(((h%360)+360)%360/10,2),px,ty-12,15,G,null,600);}
 x.beginPath(); x.moveTo(W/2,ty+14); x.lineTo(W/2-6,ty+24); x.lineTo(W/2+6,ty+24); x.closePath(); x.stroke();
 // speed and altitude boxes
 const by=H*0.5; x.strokeRect(18,by-16,78,32); ckText(x,String(Math.round(d.kn)),57,by,22,G,null,700); x.strokeRect(W-104,by-16,86,32); ckText(x,String(Math.round(d.alt/10)*10),W-61,by,22,G,null,700);
 if(d.agl<5000)ckText(x,'R '+Math.round(d.agl),W-61,by+32,16,G,null,600); ckText(x,(d.vs>=0?'+':'')+Math.round(d.vs/100)*100,W-61,by-32,15,G,null,600);
 ckText(x,'α '+d.alpha.toFixed(1),24,by+48,16,G,'left',600); ckText(x,'M '+d.M.toFixed(2),24,H-66,16,G,'left',600); ckText(x,'G '+d.n.toFixed(1),24,H-44,16,G,'left',600); ckText(x,d.gmax.toFixed(1),24,H-22,15,G,'left',500);
 ckText(x,d.gear>0.98?'GEAR':'NAV',W-24,H-44,16,G,'right',700); if(d.ab)ckText(x,'AB',W-24,H-22,16,G,'right',700);
 if(d.stall||d.alpha>d.amax*0.92)ckText(x,'AOA',W/2,H*0.8,22,G,null,900);}

// ---- FPV on-screen display for the RC jet: white text over the camera picture ----
function drawOSD(x,W,H,k,info,st){const d=ckData(k,info||{},st||(st={})); x.clearRect(0,0,W,H); const s=Math.min(W,H)/620, F=v=>v*s;
 x.save(); x.shadowColor='rgba(0,0,0,.9)'; x.shadowBlur=F(3); x.strokeStyle='#fff'; x.fillStyle='#fff'; x.lineWidth=F(2);
 const cx=W/2, cy=H/2; x.beginPath(); x.moveTo(cx-F(18),cy); x.lineTo(cx-F(6),cy); x.moveTo(cx+F(6),cy); x.lineTo(cx+F(18),cy); x.moveTo(cx,cy-F(6)); x.lineTo(cx,cy-F(14)); x.stroke();
 x.save(); x.translate(cx,cy); x.rotate(-d.bank); const off=d.pitch/CK_RAD*F(8); x.beginPath(); x.moveTo(-F(140),off); x.lineTo(-F(40),off); x.moveTo(F(40),off); x.lineTo(F(140),off); x.stroke(); x.restore();
 for(const s2 of [-1,1]){x.beginPath(); x.moveTo(cx+s2*F(200),cy-F(70)); x.lineTo(cx+s2*F(200),cy+F(70)); x.stroke();}
 const T=(t,px,py,sz,al)=>ckText(x,t,px,py,F(sz),'#fff',al||'center',700);
 T(Math.round(d.kn*1.852)+' km/h',cx-F(210),cy,20,'right'); T(Math.round(d.agl*0.3048)+' m',cx+F(210),cy,20,'left'); T((d.vs>=0?'↑':'↓')+Math.abs(d.vs*0.00508).toFixed(1)+' m/s',cx+F(210),cy+F(28),15,'left');
 T(ckPad(Math.round(d.hdg/CK_RAD)%360,3)+'°',cx,F(36),20); T('THR '+Math.round(d.thr*100)+'%',F(24),H-F(60),17,'left'); T(d.n.toFixed(1)+' G',F(24),H-F(34),17,'left');
 const t=Math.max(0,(info&&info.t)||0); T(`${Math.floor(t/60)}:${ckPad(Math.floor(t%60),2)}`,W-F(24),H-F(34),17,'right'); T('LQ 99  RSSI -61',W-F(24),F(230),15,'right'); T('ARMED',F(24),F(120),15,'left');
 const v=12.6-3.2*Math.min(1,t/600)-0.4*d.thr; T(v.toFixed(1)+' V',W-F(24),H-F(60),17,'right'); if(d.stall)T('STALL',cx,cy+F(90),26);
 x.restore();}

// ---- the cockpit object ----
function makeCockpit(k,body){const G=k._geo, u=G.u, c=G.cockpit, key=k.key, style=CK_STYLE[key]||'six', V3=(a,b,cc)=>new THREE.Vector3(a,b,cc);
 const group=new THREE.Group(); group.name='cockpit'; group.visible=false; body.add(group);
 let eye; if(key==='b737')eye=V3(G.xN-0.085*G.L,1.02,-0.52); else if(style==='fpv')eye=V3(G.xN-0.03*G.L,c.top+0.015,0); else eye=V3(c.xc-0.17*u+0.04,c.top-0.03*u+(CK_CANOPY[key]||0.45)-0.2,0);
 // the pilot figure sits where the eye is, so the head is inside the canopy from outside too
 if(k._pilot&&k._pilot.length===2){const [tor,hd]=k._pilot, dy=hd.position.y-(eye.y+0.04); hd.position.set(eye.x-0.06,eye.y+0.04,0); tor.position.y-=dy/2; tor.scale.y=Math.max(0.3,tor.scale.y-dy);}
 const api={group,eye,style,pitch0:key==='b737'?-0.13:style==='six'?-0.1:style==='fpv'?0:-0.08,fov:key==='b737'?66:style==='fpv'?95:72,active:false,st:{}};
 if(style==='fpv'){api.osd=true; api.update=()=>{}; api.setActive=on=>{api.active=on;}; return api;}
 const mat=(col,r)=>new THREE.MeshStandardMaterial({color:col,roughness:r==null?0.8:r,metalness:0.1}), dark=mat(0x2a2d31), black=mat(0x121315,0.6), grey=mat(0x55595f,0.5);
 const box=(w,h,d,m,x,y,z,parent)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m); o.position.set(x,y,z); (parent||group).add(o); return o;};
 const PS={six:[0.62,0.31,0.55,-0.31,0,1024,512],steam:[0.66,0.33,0.6,-0.34,0,1024,512],glass:[0.70,0.35,0.62,-0.38,0,1024,512],eicas:[1.24,0.413,0.86,-0.36,0.34,1536,512]}[style];
 const [pw,ph,pdx,pdy,pdz,cw,chh]=PS, pc=V3(eye.x+pdx,eye.y+pdy,eye.z+pdz), tilt=Math.atan2(-pdy,pdx)*0.8;
 const cv=document.createElement('canvas'); cv.width=cw; cv.height=chh; const cx2=cv.getContext('2d'), tex=new THREE.CanvasTexture(cv); if(THREE.SRGBColorSpace)tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=4;
 const holder=new THREE.Group(); holder.position.copy(pc); holder.rotation.z=-tilt; group.add(holder);
 const face=new THREE.Mesh(new THREE.PlaneGeometry(pw,ph),new THREE.MeshBasicMaterial({map:tex,toneMapped:false})); face.rotation.y=-Math.PI/2; holder.add(face);
 box(0.03,ph+0.04,pw+0.04,black,0.017,0,0,holder);                                                    // panel back
 const topY=pc.y+ph/2*Math.cos(tilt), topX=pc.x+ph/2*Math.sin(tilt);
 box(0.32,0.035,pw+0.06,black,topX+0.13,topY+0.02,pc.z);                                              // glare shield
 // tub: side walls up to the sill, floor, seat
 const hw=key==='b737'?1.2:Math.max(0.3,c.hw*0.9), sill=key==='b737'?eye.y-0.28:Math.min(eye.y-0.14,c.top+0.02), floorY=key==='b737'?eye.y-1.05:Math.max(c.bot+0.15,eye.y-1.05);
 for(const s of [-1,1]){if(key==='b737'&&s>0)continue; box(pdx+0.7,sill-floorY,0.03,dark,eye.x+pdx/2-0.2,(sill+floorY)/2,eye.z*0+s*hw);}
 box(pdx+0.7,0.03,2*hw,dark,eye.x+pdx/2-0.2,floorY,0); box(0.12,0.75,0.5,grey,eye.x-0.32,eye.y-0.38,eye.z); box(0.45,0.1,0.48,grey,eye.x-0.1,eye.y-0.75,eye.z);
 // consoles with a few lit switches
 for(const s of [-1,1]){if(key==='b737')break; box(0.6,0.05,0.16,black,eye.x+0.05,sill-0.12,s*(hw-0.09)); for(let i=0;i<5;i++)box(0.02,0.02,0.02,mat(i%2?0xd9d9d9:0x9c2a1d,0.4),eye.x-0.15+i*0.09,sill-0.09,s*(hw-0.09));}
 // stick or yoke and the throttle
 const stick=new THREE.Group(), side=key==='f22';
 if(key==='b737'){stick.position.set(eye.x+0.42,floorY,eye.z); const col=box(0.05,eye.y-0.46-floorY,0.05,dark,0,(eye.y-0.46-floorY)/2,0,stick); const wheel=new THREE.Group(); wheel.position.set(0,eye.y-0.44-floorY,0); stick.add(wheel);
  const yk=new THREE.Mesh(new THREE.TorusGeometry(0.16,0.018,8,24,Math.PI*1.2),black); yk.rotation.y=Math.PI/2; yk.rotation.x=-Math.PI*0.1; wheel.add(yk); box(0.03,0.04,0.3,black,0,0,0,wheel); api.wheel=wheel;}
 else if(side){stick.position.set(eye.x+0.12,sill-0.1,hw-0.12); box(0.025,0.14,0.025,black,0,0.07,0,stick); box(0.05,0.04,0.04,black,0.005,0.15,0,stick);}
 else {stick.position.set(eye.x+0.32,floorY+0.02,eye.z); const L=Math.min(0.62,eye.y-0.32-floorY); box(0.03,L,0.03,dark,0,L/2,0,stick); const gr=new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.026,0.13,10),black); gr.position.y=L+0.05; stick.add(gr);
  if(key==='spitfire'){const ring=new THREE.Mesh(new THREE.TorusGeometry(0.08,0.012,8,20),black); ring.position.y=L+0.1; ring.rotation.y=Math.PI/2; stick.add(ring);}}
 group.add(stick);
 const thr=new THREE.Group(), tz=key==='b737'?0:-(hw-0.1); thr.position.set(eye.x+(key==='b737'?0.55:0.12),key==='b737'?eye.y-0.62:sill-0.12,tz); group.add(thr);
 for(const zz of key==='b737'?[-0.05,0.05]:[0]){box(0.02,0.16,0.02,grey,0,0.08,zz,thr); box(0.04,0.035,0.05,black,0,0.17,zz,thr);}
 if(key==='b737')box(0.5,0.25,0.3,black,eye.x+0.55,eye.y-0.75,0);
 // airliner flight deck: window posts, roof, overhead panel
 if(key==='b737'){const post=(x0,z0,x1,z1,y0,y1)=>{const p=new THREE.Mesh(new THREE.BoxGeometry(0.06,y1-y0,0.07),dark); p.position.set((x0+x1)/2,(y0+y1)/2,(z0+z1)/2); group.add(p);};
  const yb=sill+0.02, yt=eye.y+0.36; post(eye.x+1.12,0,eye.x+1.12,0,yb,yt); for(const s of [-1,1]){post(eye.x+1.0,s*0.62,eye.x+1.0,s*0.62,yb,yt); post(eye.x+0.62,s*1.05,eye.x+0.62,s*1.05,yb,yt-0.04); post(eye.x+0.05,s*1.22,eye.x+0.05,s*1.22,yb,yt-0.1);}
  box(1.9,0.04,2.6,dark,eye.x+0.1,yt+0.02,0); box(0.9,0.12,0.9,black,eye.x-0.1,yt-0.06,0); box(0.3,0.05,2.3,dark,eye.x+1.06,yb-0.01,0);}
 // head-up display or reflector sight on the glare shield
 let hud=null; const hudMode=style==='glass'?'hud':(key==='spitfire'||key==='f104')?'sight':null;
 if(hudMode){const D=pdx-0.1, hy=hudMode==='hud'?-0.05:-0.06, Wd=hudMode==='hud'?0.2:0.12, Hd=hudMode==='hud'?0.19:0.11, hc=document.createElement('canvas'); hc.width=512; hc.height=Math.round(512*Hd/Wd);
  const ht=new THREE.CanvasTexture(hc); const hm=new THREE.Mesh(new THREE.PlaneGeometry(Wd,Hd),new THREE.MeshBasicMaterial({map:ht,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
  hm.rotation.y=-Math.PI/2; hm.position.set(eye.x+D,eye.y+hy,eye.z); hm.renderOrder=5; group.add(hm);
  const gl=new THREE.Mesh(new THREE.PlaneGeometry(Wd*1.05,Hd*1.05),new THREE.MeshBasicMaterial({color:0x88aa99,transparent:true,opacity:0.08,depthWrite:false})); gl.rotation.y=-Math.PI/2; gl.position.copy(hm.position).add(V3(0.004,0,0)); group.add(gl);
  {const yb=topY+0.035, yt=eye.y+hy-Hd/2; if(yt>yb+0.005)box(0.08,yt-yb,hudMode==='hud'?Wd*0.7:0.06,black,eye.x+D+0.05,(yb+yt)/2,eye.z);}
  hud={cv:hc,x:hc.getContext('2d'),tex:ht,D,dy:hy,W:Wd,H:Hd,mode:hudMode};}
 for(const o of group.children)o.traverse(m=>{if(m.isMesh){m.castShadow=false; m.receiveShadow=false;}});
 let tP=0, tH=0;
 api.update=(kk,dt,info)=>{const d=ckData(kk,{...info,dt},api.st);
  stick.rotation.order='ZXY'; const cp=kk.ctl||{}; if(key==='b737'){stick.rotation.z=(cp.pitch||0)*0.22; api.wheel.rotation.x=(cp.roll||0)*0.9;} else {stick.rotation.z=(cp.pitch||0)*(side?0.2:0.28); stick.rotation.x=(cp.roll||0)*(side?0.2:0.26);}
  thr.rotation.z=-(d.thr-0.5)*1.0;
  tP-=dt; if(tP<=0){tP=1/15; const x=cx2; x.setTransform(1,0,0,1,0,0);
   if(style==='six')ckSix(x,cw,chh,d,key); else if(style==='steam')ckSteam(x,cw,chh,d); else if(style==='glass')ckGlassPanel(x,cw,chh,d,key); else ckEicas(x,cw,chh,d); tex.needsUpdate=true;}
  if(hud){tH-=dt; if(tH<=0){tH=1/30; ckHud(hud.x,hud.cv.width,hud.cv.height,d,hud,hud.mode); hud.tex.needsUpdate=true;}}};
 // airliner: the nose skin and the painted windows would block the view from inside
 api.setActive=on=>{api.active=on; group.visible=on; if(k._pilot)for(const o of k._pilot)o.visible=!on&&(o.userData.keep!==false);
  if(key==='b737'&&k._skin)for(const n of ['skin_fuselage','skin_windows']){const o=k._skin.getObjectByName(n); if(o)o.visible=!on;}};
 api.resetG=()=>{api.st.gmax=1; api.st.gmin=1;};
 return api;}
