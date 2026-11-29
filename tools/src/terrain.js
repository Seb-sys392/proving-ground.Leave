// ===== Terrain: a 2 km square world. Coarse height grid (hills, circuit plateau) plus analytic detail (whoops, jumps, washboard, rocks) =====
// height(x,z), normal(x,z), surface(x,z) are cheap enough to call for every tyre at every physics step.
const SURF=[{name:'Grass',muR:0.55,muO:0.65,rr:0.03,col:[0.36,0.47,0.27]},{name:'Asphalt',muR:1.0,muO:0.9,rr:0.012,col:[0.24,0.25,0.27]},
 {name:'Gravel',muR:0.62,muO:0.8,rr:0.025,col:[0.55,0.5,0.42]},{name:'Sand',muR:0.55,muO:0.78,rr:0.045,col:[0.82,0.7,0.5]},{name:'Kerb',muR:0.9,muO:0.85,rr:0.015,col:[0.75,0.2,0.18]}];
function createTerrain(opts){ opts=opts||{};
 const N=1001, S0=-1000, D=2, H=new Float32Array(N*N), SF=new Uint8Array(N*N);
 const plateau=(x,z)=>{const r=Math.hypot(x+150,z)/460;return r<1?0:Math.min(1,(r-1)*2.5);};
 const hills=(x,z)=>9*Math.sin(x/170+1)*Math.cos(z/210)+5*Math.sin((x+z)/95)+2.5*Math.sin((x*0.7-z)/41)+1.2*Math.cos(z/23+x/31);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=S0+i*D,z=S0+j*D, p=plateau(x,z); let h=hills(x,z)*p; if(x>420)h=h*Math.max(0,1-(x-420)/60)+(x>480?0:0); H[j*N+i]=h; SF[j*N+i]=x>440?3:0;}
 // circuit: a closed loop of straights and corners on the plateau (asphalt, kerbs on the corners)
 const ctrl=[[-500,-300],[100,-320],[230,-250],[250,-120],[120,-40],[150,120],[260,230],[150,330],[-200,330],[-330,240],[-420,60],[-560,-60],[-560,-220]];
 const circ=[]; for(let k=0;k<ctrl.length;k++){const P0=ctrl[(k-1+ctrl.length)%ctrl.length],P1=ctrl[k],P2=ctrl[(k+1)%ctrl.length],P3=ctrl[(k+2)%ctrl.length];
  for(let t=0;t<1;t+=0.02){const t2=t*t,t3=t2*t;circ.push([0.5*((2*P1[0])+(-P0[0]+P2[0])*t+(2*P0[0]-5*P1[0]+4*P2[0]-P3[0])*t2+(-P0[0]+3*P1[0]-3*P2[0]+P3[0])*t3),0.5*((2*P1[1])+(-P0[1]+P2[1])*t+(2*P0[1]-5*P1[1]+4*P2[1]-P3[1])*t2+(-P0[1]+3*P1[1]-3*P2[1]+P3[1])*t3)]);}}
 // gravel stage: a winding road from the circuit out through the hills to the desert
 const gctl=[[-690,-100],[-700,-420],[-520,-630],[-200,-610],[40,-740],[330,-660],[470,-480]];   const grav=[];   // starts west of the circuit and never meets it const grav=[];
 for(let k=0;k<gctl.length-1;k++){const P0=gctl[Math.max(0,k-1)],P1=gctl[k],P2=gctl[k+1],P3=gctl[Math.min(gctl.length-1,k+2)];
  for(let t=0;t<1;t+=0.02){const t2=t*t,t3=t2*t;grav.push([0.5*((2*P1[0])+(-P0[0]+P2[0])*t+(2*P0[0]-5*P1[0]+4*P2[0]-P3[0])*t2+(-P0[0]+3*P1[0]-3*P2[0]+P3[0])*t3),0.5*((2*P1[1])+(-P0[1]+P2[1])*t+(2*P0[1]-5*P1[1]+4*P2[1]-P3[1])*t2+(-P0[1]+3*P1[1]-3*P2[1]+P3[1])*t3)]);}}
 const paint=(path,w,surf,closed,kerb)=>{const n=path.length;for(let k=0;k<n-(closed?0:1);k++){const a=path[k],b=path[(k+1)%n], L=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(let s=0;s<=L;s+=1){const x=a[0]+(b[0]-a[0])*s/L, z=a[1]+(b[1]-a[1])*s/L, nx=-(b[1]-a[1])/L, nz=(b[0]-a[0])/L;
   for(let o=-w/2-2;o<=w/2+2;o+=1){const px=x+nx*o,pz=z+nz*o, i=Math.round((px-S0)/D), j=Math.round((pz-S0)/D); if(i<0||j<0||i>=N||j>=N)continue;
    if(Math.abs(o)<=w/2)SF[j*N+i]=surf; else if(kerb&&SF[j*N+i]!==surf)SF[j*N+i]=4;}}}};
 paint(circ,12,1,true,false); paint(grav,9,2,false,false);
 const RWY=[];for(let z=-980;z<=980;z+=4)RWY.push([930,z]); paint(RWY,30,1,false,false);   // desert airstrip for the planes
 // circuit resampled every 0.5 m by arc length: smooth edges, curvature, kerb placement (corners only, both sides, with ramped ends)
 const trk=(()=>{const ds=0.5, X=[],Zc=[]; const n=circ.length; let carry=0;
  for(let k=0;k<n;k++){const a=circ[k],b=circ[(k+1)%n],L=Math.hypot(b[0]-a[0],b[1]-a[1]); let s0=carry; while(s0<L){X.push(a[0]+(b[0]-a[0])*s0/L);Zc.push(a[1]+(b[1]-a[1])*s0/L);s0+=ds;} carry=s0-L;}
  const m=X.length, nx=new Float32Array(m), nz=new Float32Array(m), kap=new Float32Array(m), th=new Float32Array(m), kerb=new Float32Array(m);
  for(let k=0;k<m;k++){const p=(k+m-2)%m,q=(k+2)%m, dx=X[q]-X[p], dz=Zc[q]-Zc[p], L=Math.hypot(dx,dz)||1; nx[k]=-dz/L; nz[k]=dx/L; th[k]=Math.atan2(dz,dx);}
  const W=12; for(let k=0;k<m;k++){let d=th[(k+W)%m]-th[(k-W+m)%m]; d=Math.atan2(Math.sin(d),Math.cos(d)); kap[k]=d/(2*W*ds);}
  const on=new Uint8Array(m); for(let k=0;k<m;k++)if(Math.abs(kap[k])>1/140)on[k]=1;
  const dil=new Uint8Array(m), R=Math.round(10/ds); for(let k=0;k<m;k++)if(on[k])for(let j=-R;j<=R;j++)dil[(k+j+m)%m]=1;
  // remove runs shorter than 14 m; ramp the ends over 3 m
  let st=-1; for(let k=0;k<m;k++)if(!dil[k]){st=k;break;}
  if(st>=0){let k=st; for(let c=0;c<m;c++){const i=(st+c)%m; if(dil[i]&&!dil[(i-1+m)%m]){let e=0; while(dil[(i+e)%m]&&e<m)e++; const len=e*ds, rmp=Math.round(3/ds);
     for(let j=0;j<e;j++)kerb[(i+j)%m]=len<14?0:Math.min(1,Math.min(j,e-1-j)/rmp);}}}
  const grid=new Map(); for(let k=0;k<m;k++){const key=Math.floor(X[k]/8)+','+Math.floor(Zc[k]/8); if(!grid.has(key))grid.set(key,[]); grid.get(key).push(k);}
  return {ds,m,X,Z:Zc,nx,nz,kap,kerb,grid,len:m*ds,kStart:Math.round(120/ds)};})();
 // mark the cells near kerbs so the fine lookup runs only there
 for(let k=0;k<trk.m;k++)if(trk.kerb[k]>0)for(const sd of [-1,1])for(let o=5;o<=9;o+=1){const px=trk.X[k]+trk.nx[k]*o*sd, pz=trk.Z[k]+trk.nz[k]*o*sd, i=Math.round((px-S0)/D), j=Math.round((pz-S0)/D); if(i>=0&&j>=0&&i<N&&j<N)SF[j*N+i]=4;}
 const trkLocal=(x,z)=>{const kx=Math.floor(x/8),kz=Math.floor(z/8); let best=-1,bd=1e9; for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const L=trk.grid.get((kx+a)+','+(kz+b)); if(L)for(const k of L){const d=(x-trk.X[k])**2+(z-trk.Z[k])**2; if(d<bd){bd=d;best=k;}}}
  if(best<0)return null; return {k:best,o:(x-trk.X[best])*trk.nx[best]+(z-trk.Z[best])*trk.nz[best]};};
 // kerb cross-section (m from the track centre → height): ramps up from the asphalt edge, flat top, small drop at the outer edge
 const KP=[[6,0],[6.3,0.04],[7.25,0.055],[7.5,0.025],[7.6,0]];
 const kerbH=o=>{o=Math.abs(o); if(o<=KP[0][0]||o>=KP[KP.length-1][0])return 0; for(let i=1;i<KP.length;i++)if(o<=KP[i][0]){const t=(o-KP[i-1][0])/(KP[i][0]-KP[i-1][0]);return KP[i-1][1]+(KP[i][1]-KP[i-1][1])*t;} return 0;};
 // smooth the gravel road across its width so it is drivable (crests stay)
 // skid pad
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=S0+i*D,z=S0+j*D; if(Math.hypot(x+120,z-60)<105){SF[j*N+i]=1;H[j*N+i]=0;}}
 // desert features (analytic detail): lanes running north–south
 const Z={whoops:{x0:560,x1:590,z0:-420,z1:0},jumps:{x0:560,x1:590,z0:40,z1:460},wash:{x0:680,x1:700,z0:-420,z1:420},rocks:{x0:780,x1:860,z0:-300,z1:-120}};
 const rk=[]; {let s=99; const r=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;}; for(let k=0;k<420;k++)rk.push([Z.rocks.x0+r()*(Z.rocks.x1-Z.rocks.x0),Z.rocks.z0+r()*(Z.rocks.z1-Z.rocks.z0),0.4+r()*0.9,0.12+r()*0.42]);}
 const rkGrid=new Map(); for(const q of rk){const key=Math.floor(q[0]/4)+','+Math.floor(q[1]/4);if(!rkGrid.has(key))rkGrid.set(key,[]);rkGrid.get(key).push(q);}
 const inZ=(z,x,y)=>x>=z.x0&&x<=z.x1&&y>=z.z0&&y<=z.z1;
 const edge=(z,x,y,w)=>Math.min(1,(x-z.x0)/w,(z.x1-x)/w,(y-z.z0)/w,(z.z1-y)/w);
 function detail(x,z){let h=0;
  if(inZ(Z.whoops,x,z)){const ph=(z-Z.whoops.z0)/8; h+=0.4*Math.max(0,edge(Z.whoops,x,z,4))*(0.5-0.5*Math.cos(2*Math.PI*ph))*(0.85+0.15*Math.sin(z/23));}
  if(inZ(Z.jumps,x,z)){const L=90, f=((z-Z.jumps.z0)%L+L)%L; if(f<11){const t=f/11; h+=1.3*Math.max(0,edge(Z.jumps,x,z,3))*t*t*(1.5-0.5*t);}}   // kicker, then a drop (driving north to south)
  if(inZ(Z.wash,x,z)){h+=0.022*Math.max(0,edge(Z.wash,x,z,3))*Math.sin(2*Math.PI*z/0.75+0.4*Math.sin(z/9));}
  if(inZ(Z.rocks,x,z)){const kx=Math.floor(x/4),kz=Math.floor(z/4);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const L=rkGrid.get((kx+a)+','+(kz+b));if(L)for(const q of L){const d=Math.hypot(x-q[0],z-q[1])/q[2];if(d<1)h=Math.max(h,q[3]*Math.sqrt(1-d*d));}}}
  return h;}
 // the wider world beyond the 2 km square: farmland hills to the west, dunes to the east, a ring of mountains far out
 const EXT=8000, sst=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
 const deserty=(x,z)=>sst(200,900,x)*(1-sst(5200,6400,Math.hypot(x,z)));
 function outer(x,z){const r=Math.hypot(x,z), dw=deserty(x,z);
  const hillsW=30*Math.sin(x/430+0.3)*Math.cos(z/510)+14*Math.sin((x-z)/260)+6*Math.sin(x/97+z/133)+20;
  const dunes=6+7*Math.sin(x/70+1.3*Math.sin(z/110))+4*Math.sin((x+z)/37+Math.sin(x/53));
  const ridge=1-Math.abs(Math.sin(x/640+0.7)*Math.cos(z/770+0.4)), mt=sst(3000,6200,r)*(380+520*ridge*ridge)+sst(2200,3400,r)*90*Math.sin(x/310)*Math.cos(z/280);
  const mesa=x>1500&&x<4000?sst(260,200,Math.hypot(x-2600,z+1900))*120:0;   // a flat-topped mesa in the desert to fly around
  return hillsW*(1-dw)+dunes*dw+mt+mesa;}
 const W=opts.seed!=null&&opts.seed!==false?genWorld(opts.seed,{outer,deserty,sst}):null;   // towns, roads, the air force base
 function base(x,z){const fx=(x-S0)/D, fz=(z-S0)/D, cx=Math.max(0,Math.min(N-1.0001,fx)), cz=Math.max(0,Math.min(N-1.0001,fz)), i=Math.floor(cx), j=Math.floor(cz), u=cx-i, v=cz-j;
  const hIn=(H[j*N+i]*(1-u)+H[j*N+i+1]*u)*(1-v)+(H[(j+1)*N+i]*(1-u)+H[(j+1)*N+i+1]*u)*v;
  const d=Math.max(Math.abs(x),Math.abs(z))-1000; if(d<=0)return hIn; const w=sst(0,400,d), h=hIn*(1-w)+outer(x,z)*w; if(!W)return h;
  const hp=W.padH(x,z,h), q=W.nearRoad(x,z); if(!q)return hp;
  // roads lie on the same 50 m triangles the distant ground is drawn with, so the drawn road and the driven road agree
  const hr=coarse(x,z), hw=q.r.w/2; if(q.d<=hw)return hr; return hr+(hp-hr)*sst(hw,hw+8,q.d);}
 function prePad(x,z){const fx=(x-S0)/D, fz=(z-S0)/D, cx=Math.max(0,Math.min(N-1.0001,fx)), cz=Math.max(0,Math.min(N-1.0001,fz)), i=Math.floor(cx), j=Math.floor(cz), u=cx-i, v=cz-j;
  const hIn=(H[j*N+i]*(1-u)+H[j*N+i+1]*u)*(1-v)+(H[(j+1)*N+i]*(1-u)+H[(j+1)*N+i+1]*u)*v, d=Math.max(Math.abs(x),Math.abs(z))-1000; if(d<=0)return hIn; const w=sst(0,400,d); return W.padH(x,z,hIn*(1-w)+outer(x,z)*w);}
 function coarse(x,z){const st=50, gi=Math.floor(x/st), gj=Math.floor(z/st), u=x/st-gi, v=z/st-gj, x0=gi*st, z0=gj*st;   // same split as the drawn mesh: triangles (a,b,c) and (b,d,c)
  if(u+v<=1){const ha=prePad(x0,z0), hb=prePad(x0+st,z0), hc=prePad(x0,z0+st); return ha+u*(hb-ha)+v*(hc-ha);}
  const hb=prePad(x0+st,z0), hc=prePad(x0,z0+st), hd=prePad(x0+st,z0+st); return hd+(1-u)*(hc-hd)+(1-v)*(hb-hd);}
 const kerbAt=(x,z)=>{const i=Math.round((x-S0)/D), j=Math.round((z-S0)/D); if(i<0||j<0||i>=N||j>=N||SF[j*N+i]!==4)return null; return trkLocal(x,z);};
 const height=(x,z)=>{let h=base(x,z)+(x>540&&x<1000&&Math.abs(z)<1000&&!(Math.abs(x-930)<28)?detail(x,z):0); const q=kerbAt(x,z); if(q){const r=trk.kerb[q.k]; if(r>0)h+=r*kerbH(q.o);} return h;};
 const normal=(x,z)=>{const e=0.25, hx=height(x+e,z)-height(x-e,z), hz=height(x,z+e)-height(x,z-e); const n=[-hx/(2*e),1,-hz/(2*e)], l=Math.hypot(...n); return [n[0]/l,n[1]/l,n[2]/l];};
 const surfOut=(x,z)=>{if(W){const s=W.surf(x,z); if(s>=0)return s;} return deserty(x,z)>0.5?3:0;};
 const surface0=(x,z)=>{const i=Math.round((x-S0)/D), j=Math.round((z-S0)/D); if(i<0||j<0||i>=N||j>=N)return surfOut(x,z); return SF[j*N+i];};
 const surface=(x,z)=>{const i=Math.round((x-S0)/D), j=Math.round((z-S0)/D); if(i<0||j<0||i>=N||j>=N)return surfOut(x,z); const sf=SF[j*N+i]; if(sf!==4)return sf;
  const q=trkLocal(x,z); if(!q)return 0; const o=Math.abs(q.o); return o<=6?1:(o<=7.6&&trk.kerb[q.k]>0)?4:0;};
 // trees on the grass, kept 14 m clear of every road, the skid pad and the desert
 const trees=[]; {let s=12345; const r=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;}; let tries=0;
  while(trees.length<700&&tries<30000){tries++; const x=-980+r()*1400, z=-980+r()*1960; let ok=Math.hypot(x+120,z-60)>125;
   for(let a=0;a<8&&ok;a++){const ang=a/8*Math.PI*2; for(const d of [0,7,14]){const s2=surface0(x+Math.cos(ang)*d,z+Math.sin(ang)*d); if(s2!==0){ok=false;break;}}}
   if(ok)trees.push([x,z,0.7+r()*0.8]);}
  tries=0; while(trees.length<5200&&tries<40000){tries++; const x=-6500+r()*7200, z=-6500+r()*13000; if(Math.max(Math.abs(x),Math.abs(z))<1120||deserty(x,z)>0.2||(W&&W.blocked(x,z)))continue; const f=Math.sin(x/380)*Math.cos(z/290)+0.4*Math.sin((x+z)/170); if(f<0.15)continue; if(base(x,z)>330)continue; trees.push([x,z,0.9+r()*1.1]);}}
 const treeGrid=new Map(); for(const q of trees){const k=Math.floor(q[0]/10)+','+Math.floor(q[1]/10); if(!treeGrid.has(k))treeGrid.set(k,[]); treeGrid.get(k).push(q);}
 const treesNear=(x,z)=>{const kx=Math.floor(x/10),kz=Math.floor(z/10),o=[];for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const L=treeGrid.get((kx+a)+','+(kz+b));if(L)o.push(...L);}return o;};
 const onPath=(P,k)=>{const a=P[k],b=P[k+1];return [a[0],a[1],Math.atan2(-(b[1]-a[1]),b[0]-a[0])];};   // yaw turns body x toward (cos, -sin)
 const SPAWN={circuit:(()=>{const k=trk.kStart-Math.round(16/trk.ds), o=-2.8, x=trk.X[k]+trk.nx[k]*o, z=trk.Z[k]+trk.nz[k]*o, b=k+4; return [x,z,Math.atan2(-(trk.Z[b]-trk.Z[k]),trk.X[b]-trk.X[k])];})(),skidpad:[-120,60-55,0],gravel:onPath(grav,3),whoops:[575,-450,-Math.PI/2],jumps:[575,10,-Math.PI/2],wash:[690,-450,-Math.PI/2],rocks:[770,-320,-Math.PI/2*0.8],runway:[930,-960,-Math.PI/2]};
 if(W){for(const p of W.prims)p.y=base(p.ax,p.az)+p.dy; for(const o of W.obst){o.y0=base(o.ax,o.az); o.ytop=o.y0+o.y1;} for(const r of W.rotors)r.y=base(r.x,r.z)+r.hub; for(const l of W.lights)l[3]=base(l[0],l[1])+l[2]; for(const p of W.parked)p.y=base(p.x,p.z); Object.assign(SPAWN,W.SPAWN);}
 const DYN=[];   // moving obstacles near the player (traffic), refreshed each frame by the world
 const obstNear=(x,z)=>{const s=W?W.obstNear(x,z):[]; return DYN.length?s.concat(DYN):s;};
 return {W,DYN,obstNear,EXT,outer,deserty,trees,treesNear,height,normal,surface,SURF,N,S0,D,H,SF,circ,grav,Z,rk,SPAWN,base,trk,KP,kerbH};
}
if(typeof module!=='undefined')module.exports={createTerrain,SURF};
