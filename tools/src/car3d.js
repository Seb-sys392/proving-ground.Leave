// ===== 3D vehicle model (three.js r128). Original designs built from car-design rules, not copies of any production car. =====
// Body: stations along the length; each has a side-profile (sill, beltline, hood/deck, glasshouse), a plan width with fender
// shoulders over the wheels, and a rounded cross-section with tumble-under below the shoulder and tumblehome above the belt.
// Glass and pillars come from the same glasshouse surface. Wheels: real tyre section (sidewall, shoulder, tread), multi-part rims,
// brake discs and callipers. Suspension: the real linkage, springs and shocks from the model.
const DESIGN={
 // fractions of overall length from the nose: ws0 windscreen base, ws1 roof front, r1 roof rear, bl backlight base (deck starts), heights as fractions of (height - clearance)
 coupe:{ws0:0.3,ws1:0.455,r1:0.56,bl:0.95,nose:0.27,cowl:0.5,belt:0.54,deck:0.6,tail:0.52,roofCrown:0.03,haunch:[0.035,0.07],tumble:0.3,rake:0.012,flare:'body',lights:'sport'},
 wagon:{ws0:0.295,ws1:0.42,r1:0.95,bl:0.985,nose:0.37,cowl:0.58,belt:0.585,deck:0.6,tail:0.55,roofCrown:0.02,haunch:[0.01,0.012],tumble:0.14,rake:0,flare:'body',lights:'family',rails:true},
 truck:{ws0:0.34,ws1:0.43,r1:0.56,bl:0.6,nose:0.4,cowl:0.58,belt:0.62,deck:0.58,tail:0.54,roofCrown:0.02,haunch:[0.08,0.1],tumble:0.17,rake:0,flare:'body',lights:'race',bed:true}};
function makeCar3D(car,veh,opts){
 opts=opts||{}; const V3=(x,y,z)=>new THREE.Vector3(x,y,z), TAU=Math.PI*2, big=car.trav[0]>0.2;
 const style=car.style==='tt'?'truck':car.style==='wagon'?'wagon':'coupe', Dz=DESIGN[style];
 const root=new THREE.Group(), body=new THREE.Group(); root.add(body);
 const see=!!opts.see;
 const paint=new THREE.MeshPhysicalMaterial({color:car.paint||0xcfd3d6,metalness:0.45,roughness:0.32,clearcoat:1,clearcoatRoughness:0.06,side:THREE.DoubleSide,transparent:see,opacity:see?0.33:1,depthWrite:!see});
 const glass=new THREE.MeshPhysicalMaterial({color:0x0d1418,metalness:0.1,roughness:0.04,clearcoat:1,transparent:true,opacity:see?0.25:0.86,side:THREE.DoubleSide,depthWrite:false});
 const trim=new THREE.MeshStandardMaterial({color:0x15181b,metalness:0.3,roughness:0.6}), chrome=new THREE.MeshStandardMaterial({color:0xd8dde2,metalness:1,roughness:0.12});
 const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,metalness:0.3,roughness:0.55},o||{}));
 const orient=(m,A,B)=>{const d=B.clone().sub(A),L=d.length();m.position.copy(A).addScaledVector(d,0.5);if(L>1e-6)m.quaternion.setFromUnitVectors(V3(0,1,0),d.divideScalar(L));m.scale.set(1,Math.max(1e-3,L),1);};
 const cyl=(r,m,par)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,1,10),m);(par||root).add(o);o.castShadow=true;return o;};
 // ---------- body ----------
 const C=veh.C, xF=C[0].x, xR=C[2].x, wb=xF-xR, L=car.len||wb+1.5, ohf={coupe:0.44,wagon:0.5,truck:0.5}[style], xFront=xF+(L-wb)*ohf;
 const gc=car.gc||0.14, Hh=(car.ht||1.4)-gc, sillY=gc-car.h, Y=fr=>sillY+fr*Hh, roofY=Y(1), tw=Math.max(car.tf,car.tr);
 const Wb=tw+(big?0.42:0.24);                               // body width over the wheels: track + tyre + clearance
 const fx=x=>(xFront-x)/L;                                   // x → fraction from the nose
 const ss=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t);};
 const topLine=f=>{ // hood → windscreen → roof → rear glass → deck → tail
  if(f<Dz.ws0)return Y(Dz.nose+(Dz.cowl-Dz.nose)*Math.pow(f/Dz.ws0,0.55));
  if(f<Dz.ws1){const t=(f-Dz.ws0)/(Dz.ws1-Dz.ws0), v=t<0.86?t*0.94/0.86*0.98:0.94*0.98+(0.98-0.94*0.98)*(1-Math.pow(1-(t-0.86)/0.14,2)); return Y(Dz.cowl+(1-Dz.cowl)*v/0.98*0.98);}
  if(f<Dz.r1)return Y(1-0.02*Math.pow((f-(Dz.ws1+Dz.r1)/2)/((Dz.r1-Dz.ws1)/2),2));
  if(f<Dz.bl)return Y(0.98+(Dz.deck-0.98)*ss(Dz.r1,Dz.bl,f));
  return Y(Dz.deck+(Dz.tail-Dz.deck)*ss(Dz.bl,1,f));};
 const beltLine=f=>{const t=topLine(f); if(f<Dz.ws0||f>Dz.bl)return t; return Math.min(t,Y(Dz.belt+Dz.rake*(f-Dz.ws0)*4));};
 const bottomLine=f=>sillY+0.05*Math.pow(Math.max(0,1-f/0.08),2)*Hh*0.6+0.07*Math.pow(Math.max(0,(f-0.9)/0.1),2)*Hh*0.6;
 const rA=car.rt+(style==='truck'?0.24:big?0.12:0.045), wcY=car.rt-car.h;
 const EN={coupe:[0.18,0.12,0.6,0.06],wagon:[0.13,0.06,0.42,0.05],truck:[0.07,0.03,0.22,0.03]}[style];   // plan taper nose/tail, end shrink, end length
 const planW=(f,x)=>{let w=Wb/2; const nose=Math.max(0,1-f/0.12), tail=Math.max(0,(f-0.9)/0.1); w*=1-EN[0]*nose*nose-EN[1]*tail*tail;
  for(const [xa,k] of [[xF,0],[xR,1]])w+=Dz.haunch[k]*Math.exp(-Math.pow((x-xa)/(rA*1.4),2));      // shoulders over the wheels
  return w;};
 const NS=170, NH=22, lowRings=[], ghRings=[], ghMeta=[], halves=[], stX=[];
 for(let k=0;k<=NS;k++){const f=k/NS, x=xFront-f*L, top=topLine(f), belt=beltLine(f), w=planW(f,x);
  // wings rise over each wheel (fender line at least 7 cm above the arch); the bonnet and deck can sit lower between them
  let beltS=belt; for(const xa of [xF,xR]){const g=Math.exp(-Math.pow((x-xa)/(rA*1.7),2)); beltS=Math.max(beltS,(wcY+rA+(style==='truck'?0.02:0.07))*g+belt*(1-g));}
  let bot=bottomLine(f); for(const xa of [xF,xR]){const dx=x-xa; if(Math.abs(dx)<rA){bot=Math.max(bot,Math.min(beltS-0.12,wcY+Math.sqrt(rA*rA-dx*dx)));}}
  // lower body half-section: bottom centre → sill → tumble-under → shoulder → belt → hood/deck crown → centre
  const hy=beltS-bot, half=[]; half.push([bot,0]);
  for(let i=0;i<=NH;i++){const t=i/NH, y=bot+hy*t, prof=style==='wagon'?0.9+0.1*Math.sin(Math.min(1,t/0.5)*Math.PI/2)-0.045*ss(0.7,1,t):0.86+0.14*Math.pow(Math.sin(Math.min(1,t/0.64)*Math.PI/2),0.7)-0.065*ss(0.66,1,t)-0.012*Math.exp(-Math.pow((t-0.645)/0.02,2)); half.push([y,w*prof]);}   // tumble-under, shoulder crease, tuck to the belt
  const crown=(f<Dz.ws0||f>Dz.bl)?(top-beltS)+0.03:(belt-beltS);
  for(let i=1;i<=10;i++){const t=i/10; half.push([beltS+crown*Math.sin(t*Math.PI/2),w*0.935*Math.cos(t*Math.PI/2*0.985)]);}
  const eN=Math.max(0,1-f/EN[3]), eT=Math.max(0,(f-(1-EN[3]))/EN[3]), e=Math.max(eN,eT), shr=1-EN[2]*e*e*(e>0?1:0), ymid=(bot+beltS)/2;
  const xs_=x+(eN>0?-0.12*eN*eN:0)+(eT>0?0.08*eT*eT:0);
  const ring=[]; for(const [y,z] of half)ring.push([xs_,ymid+(y-ymid)*shr,z*shr]); for(let i=half.length-1;i>=0;i--)ring.push([xs_,ymid+(half[i][0]-ymid)*shr,-half[i][1]*shr]);
  lowRings.push(ring); halves.push(half.map(([y,z])=>[ymid+(y-ymid)*shr,z*shr])); stX.push(xs_);
  // glasshouse between the windscreen base and the backlight base
  const ghH=Math.max(0,top-belt);
  const g=[]; const NG=16; for(let i=0;i<=NG;i++){const t=i/NG; const y=belt+ghH*Math.min(1,t/0.8), side=t<0.8; const gw=w*0.93-({coupe:0.035,wagon:0.055,truck:0.06}[style]), zz=side?gw*(1-Dz.tumble*t/0.8*0.6):gw*(1-Dz.tumble*0.6)*Math.cos((t-0.8)/0.2*Math.PI/2*0.98); g.push([x,side?y:top+Dz.roofCrown*Hh*Math.sin((t-0.8)/0.2*Math.PI/2),zz]);}
  const gr=[]; for(const p of g)gr.push(p); for(let i=g.length-1;i>=0;i--)gr.push([g[i][0],g[i][1],-g[i][2]]);
  ghRings.push(gr); ghMeta.push(f);}
 const loft=(rings,cls)=>{const N=rings.length, R=rings[0].length, pos=new Float32Array(N*R*3), idx=[[],[]];
  rings.forEach((r,i)=>r.forEach((p,j)=>pos.set(p,(i*R+j)*3)));
  for(let i=0;i<N-1;i++)for(let j=0;j<R-1;j++){const a0=i*R+j,a1=a0+1,b0=a0+R,b1=b0+1, c=cls?cls(i,j,R):0; idx[c].push(a0,b0,a1,a1,b0,b1);}
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setIndex(idx[0].concat(idx[1])); g.addGroup(0,idx[0].length,0); g.addGroup(idx[0].length,idx[1].length,1); g.computeVertexNormals(); return g;};
 const fC=0.62, kC=Math.round(fC*NS), xC=xFront-fC*L, openRear=style==='truck';
 const lower=new THREE.Mesh(loft(openRear?lowRings.slice(0,kC+1):lowRings),[paint,trim]);
 if(openRear){const r=lowRings[kC], sh=new THREE.Shape(); r.forEach((p,i)=>i?sh.lineTo(-p[2],p[1]):sh.moveTo(-p[2],p[1]));
  const cap=new THREE.Mesh(new THREE.ShapeGeometry(sh),paint); cap.rotation.y=Math.PI/2; cap.position.x=r[0][0]; body.add(cap);} lower.castShadow=true; body.add(lower);
 // glasshouse: glass everywhere except the roof panel, A/B/C pillars and the rails
 const ghKeep=ghMeta.map(f=>f>=Dz.ws0-0.002&&f<=Dz.bl+0.002);
 const rings2=ghRings.filter((_,i)=>ghKeep[i]), meta2=ghMeta.filter((_,i)=>ghKeep[i]);
 if(rings2.length>2){const NGp=17, fb=(Dz.ws1+Dz.r1)/2-0.01;
  const cls=(i,j,R)=>{const f=meta2[i], s=Math.min(j,R-2-j)/(NGp-1);   // s: 0 at the belt, 1 at the roof centre
   if(s>0.82)return f>Dz.ws1+0.01&&f<Dz.r1-0.01?0:1;                       // roof panel (glass at the windscreen and backlight)
   if(s>0.74)return 0;                                                     // roof rail
   if(f<Dz.ws0+0.025)return 0;                                             // A-pillar root
   if(Math.abs(f-fb)<0.012)return 0;                                       // B-pillar
   if(style!=='wagon'&&f>Dz.r1-0.03)return 0;                              // C-pillar (fastback / cab)
   if(style==='wagon'&&f>Dz.r1+0.005)return 0;                             // D-pillar
   if(s<0.06)return 0;                                                     // window line trim
   return 1;};
  const gh=new THREE.Mesh(loft(rings2,cls),[paint,glass]); gh.castShadow=true; body.add(gh);}

 // ---- details that make it read as a finished product ----
 const atF=f=>Math.max(0,Math.min(NS,Math.round(f*NS)));
 const sideAt=(f,t)=>{const k=atF(f), h=halves[k], i=Math.max(1,Math.min(NH+1,Math.round(1+t*NH))); return [stX[k],h[i][0],h[i][1]];};
 const strip=(pts,s,col,wid)=>{for(let i=0;i<pts.length-1;i++){const a=V3(pts[i][0],pts[i][1],s*(pts[i][2]+0.002)),b=V3(pts[i+1][0],pts[i+1][1],s*(pts[i+1][2]+0.002));const m=new THREE.Mesh(new THREE.BoxGeometry(wid,1,wid),col);orient(m,a,b);body.add(m);}};
 const seam=new THREE.MeshBasicMaterial({color:0x0b0c0e});
 // dark wheel wells: a liner inside each arch so you never see through the body
 const liner=new THREE.MeshStandardMaterial({color:0x0e0f11,roughness:0.95,side:THREE.DoubleSide});
 for(const xa of (openRear?[xF]:[xF,xR]))for(const s2 of [-1,1]){const dep=0.16, g=new THREE.CylinderGeometry(rA*0.98,rA*0.98,dep,28,1,true,Math.PI*0.5,Math.PI); const m=new THREE.Mesh(g,liner);
  m.rotation.x=Math.PI/2; m.rotation.z=Math.PI; m.position.set(xa,wcY,s2*(planW(fx(xa),xa)-dep/2-0.015)); body.add(m);}   // shallow: only inside the arch lip
 for(const s2 of [-1,1]){
  // door shut lines and the bonnet line
  const fd0=Dz.ws0+0.015, fd1=style==='wagon'?(Dz.ws1+Dz.r1)/2+0.06:Dz.r1-0.035;
  for(const f of style==='wagon'?[fd0,(Dz.ws1+Dz.r1)/2-0.005,fd1]:[fd0,fd1]){const P=[];for(let t=0.08;t<=0.98;t+=0.1)P.push(sideAt(f,t));strip(P,s2,seam,0.006);}
  const hood=[];for(let f=0.02;f<=Dz.ws0-0.01;f+=0.02)hood.push(sideAt(f,0.985));strip(hood,s2,seam,0.005);
  // window surround and sill skirt
  const dlo=[];for(let f=Dz.ws0+0.01;f<=(style==='wagon'?Dz.r1:Dz.r1-0.03);f+=0.02)dlo.push(sideAt(f,1));strip(dlo,s2,trim,0.018);
  const sk=[];for(let f=fx(xF)+0.07;f<=(openRear?fC-0.02:fx(xR)-0.07);f+=0.03)sk.push(sideAt(f,0.04));strip(sk,s2,trim,0.035);
  // flush door handle
  if(style!=='truck'){const hp=sideAt(fd0+0.11,0.8); const hd=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.018,0.01),style==='truck'?trim:chrome); hd.position.set(hp[0],hp[1],s2*(hp[2]+0.004)); body.add(hd);}}
 // exhausts and rear diffuser
 const exM=new THREE.MeshStandardMaterial({color:0xb8bec4,metalness:1,roughness:0.2}), exIn=new THREE.MeshBasicMaterial({color:0x050505});
 const exZ=style==='coupe'?[-0.06,0.06]:style==='wagon'?[-Wb*0.32]:[-Wb*0.36,Wb*0.36];
 for(const z of exZ){const r=style==='coupe'?0.045:0.04, t=new THREE.Mesh(new THREE.CylinderGeometry(r,r,0.14,20,1,true),exM); t.rotation.z=Math.PI/2; t.position.set(xFront-L+0.04,style==='truck'?wcY+0.3:bottomLine(1)+0.07,z); body.add(t);
  const ci=new THREE.Mesh(new THREE.CircleGeometry(r*0.85,20),exIn); ci.rotation.y=-Math.PI/2; ci.position.set(xFront-L-0.02,style==='truck'?wcY+0.3:bottomLine(1)+0.07,z); body.add(ci);}
 if(style!=='truck')for(let k=-2;k<=2;k++){const fin=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.06,0.008),trim);fin.position.set(xFront-L+0.16,bottomLine(1)+0.04,k*Wb*0.09);body.add(fin);}
 // number-plate panels (blank), front intakes
 const plate=new THREE.MeshStandardMaterial({color:0xf2f2ee,roughness:0.6});
 if(style!=='truck')for(const [x,y,ry] of [[xFront-0.02,bottomLine(0)+0.13,Math.PI/2],[xFront-L+0.015,beltLine(0.99)-0.17,-Math.PI/2]]){const p=new THREE.Mesh(new THREE.PlaneGeometry(0.42,0.1),plate);p.position.set(x,y,0);p.rotation.y=ry;body.add(p);}
 if(style==='coupe')for(const z of [-1,1]){const wN0=planW(0.03,xFront-0.03*L), it=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.11,wN0*0.42),trim);it.position.set(xFront-0.03,bottomLine(0)+0.11,z*wN0*0.62);body.add(it);}
 // soft contact shadow so the car sits on the ground
 const sh=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d'),g=x.createRadialGradient(64,64,10,64,64,64);g.addColorStop(0,'rgba(0,0,0,0.55)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(cv);})();
 const blob=new THREE.Mesh(new THREE.PlaneGeometry(L*1.1,Wb*1.25),new THREE.MeshBasicMaterial({map:sh,transparent:true,depthWrite:false})); blob.rotation.x=-Math.PI/2; blob.position.set((xF+xR)/2,-car.h+0.025,0); root.add(blob);
 // lamps, grille, splitter, mirrors, wing, rails, light bar, bed
 const lamp=(x,y,z,sx,sy,sz,col,e)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:e,metalness:0.2,roughness:0.15}));m.scale.set(sx,sy,sz);m.position.set(x,y,z);body.add(m);return m;};
 const fN=0.012, xN=xFront-fN*L, yH=(beltLine(0.03)+bottomLine(0.03))/2+0.04, wN=planW(0.03,xFront-0.03*L);

 // front surface x at a given lateral offset and height: the first station whose section reaches that point
 const surfX=(zq,yq,rear)=>{for(let k0=0;k0<=NS;k0++){const k=rear?NS-k0:k0;const h=halves[k]; for(let i=1;i<h.length;i++){const [y0,z0]=h[i-1],[y1,z1]=h[i]; if((y0-yq)*(y1-yq)<=0){const t=(yq-y0)/((y1-y0)||1e-9); if(z0+(z1-z0)*t>=zq)return stX[k];}}} return xFront;};
 const housing=new THREE.MeshPhysicalMaterial({color:0x101418,metalness:0.6,roughness:0.15,clearcoat:1});
 const heads=[-1,1].map(s=>{const g=new THREE.Group(); const hz=s*wN*0.6, hx=surfX(Math.abs(hz),yH)-0.035, hh=Dz.lights==='sport'?0.05:style==='truck'?0.035:0.07;
  if(Dz.lights==='family'){const W=wN*0.34, Hh2=0.11, lens=new THREE.MeshPhysicalMaterial({color:0xe9eef2,metalness:0,roughness:0.05,transmission:0,transparent:true,opacity:0.35,clearcoat:1});
   const hx2=surfX(Math.abs(s*wN*0.66),yH)-0.01, back=new THREE.Mesh(new THREE.BoxGeometry(0.06,Hh2,W),new THREE.MeshStandardMaterial({color:0x2a2d30,metalness:0.9,roughness:0.25})); back.position.set(hx2-0.02,yH,s*wN*0.66); body.add(back);
   for(const dz of [-W*0.25,W*0.22]){const bw=new THREE.Mesh(new THREE.SphereGeometry(dz<0?0.048:0.04,16,10,0,Math.PI),chrome); bw.rotation.y=-Math.PI/2; bw.position.set(hx2+0.008,yH+0.002,s*wN*0.66+s*dz); body.add(bw);}
   const ind=new THREE.Mesh(new THREE.BoxGeometry(0.02,Hh2*0.8,W*0.18),new THREE.MeshStandardMaterial({color:0xffa31a,emissive:0xff8c00,emissiveIntensity:0.15})); ind.position.set(hx2+0.004,yH,s*(wN*0.66+W*0.44)); body.add(ind);
   const ln=new THREE.Mesh(new THREE.BoxGeometry(0.012,Hh2,W*1.08),lens); ln.position.set(hx2+0.02,yH,s*wN*0.66+s*W*0.04); body.add(ln); return back;}
  const hs=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),housing); if(style==='truck')hs.scale.set(0.05,0.035,0.15); else hs.scale.set(0.07,hh,0.19); hs.position.set(hx,yH,hz); body.add(hs);
  const led=new THREE.Mesh(new THREE.BoxGeometry(0.01,0.01,0.3),new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xeaf4ff,emissiveIntensity:1.6})); led.position.set(hx+0.05,yH+hh*0.55,hz); led.rotation.x=s*0.15; body.add(led);
  for(const dz of [-0.05,0.05]){const pj=new THREE.Mesh(new THREE.CylinderGeometry(0.028,0.028,0.02,16),new THREE.MeshStandardMaterial({color:0xdde6ee,metalness:1,roughness:0.05,emissive:0x8899aa,emissiveIntensity:0.3})); pj.rotation.z=Math.PI/2; pj.position.set(hx+0.045,yH-hh*0.15,hz+dz); body.add(pj);}
  return hs;});
 const tails=style==='wagon'?[-1,1].map(s=>{const m=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.5,0.16),new THREE.MeshStandardMaterial({color:0xc8140c,emissive:0xff1e10,emissiveIntensity:0.5,metalness:0.2,roughness:0.15}));
   const z=planW(0.99,xFront-0.99*L)*0.9-0.06; m.position.set(surfX(z,beltLine(0.99)-0.08,true)+0.005,beltLine(0.99)-0.08,s*z); body.add(m); return m;}):[-1,1].map(s=>lamp(xFront-L+0.03,beltLine(0.985)-0.06,s*planW(0.985,xFront-0.985*L)*0.62,0.025,0.03,0.2,0xff1e10,0.5));
 const tailBar=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.018,planW(0.985,xFront-0.985*L)*1.1),new THREE.MeshStandardMaterial({color:0xff1e10,emissive:0xff1e10,emissiveIntensity:0.5})); tailBar.position.set(xFront-L+0.025,beltLine(0.985)-0.06,0); body.add(tailBar); if(style==='wagon')tailBar.visible=false;
 if(style==='wagon'){const gx=surfX(wN*0.25,yH)+0.0, gw=wN*0.62; const gb=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.1,gw),trim); gb.position.set(gx-0.01,yH,0); body.add(gb);
  for(const y of [-0.052,0.052]){const r=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.012,gw+0.02),chrome); r.position.set(gx+0.004,yH+y,0); body.add(r);}
  for(const y of [-0.02,0.0,0.02]){const r=new THREE.Mesh(new THREE.BoxGeometry(0.01,0.006,gw*0.96),chrome); r.position.set(gx+0.002,yH+y,0); body.add(r);}
  const slot=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.07,wN*0.9),trim); slot.position.set(surfX(wN*0.45,bottomLine(0)+0.12),bottomLine(0)+0.12,0); body.add(slot);
  for(const s2 of [-1,1]){const P=[];for(let f=fx(xF)+(rA+0.06)/L;f<=fx(xR)-(rA+0.06)/L;f+=0.02)P.push(sideAt(f,0.45)); strip(P,s2,trim,0.04);}}
 const grille=new THREE.Mesh(new THREE.BoxGeometry(0.04,Dz.lights==='race'?0.25:0.12,wN*(Dz.lights==='sport'?1.3:1.0)),trim); grille.position.set(xN-0.01,bottomLine(0.02)+0.12,0); body.add(grille); if(style==='wagon')grille.visible=false;
 if(style==='coupe'){const sp=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.015,wN*1.45),trim);sp.position.set(xFront-0.07,bottomLine(0)+0.02,0);body.add(sp);
  const dif=new THREE.Mesh(new THREE.BoxGeometry(0.25,0.03,Wb*0.7),trim);dif.position.set(xFront-L+0.12,bottomLine(1)+0.02,0);body.add(dif);}
 for(const s of [-1,1]){const fm=Dz.ws0+0.05, xm=xFront-fm*L, zb=planW(fm,xm)*0.93, yb=beltLine(fm), big2=style==='truck';
  const hsg=new THREE.Mesh(new THREE.BoxGeometry(0.09,big2?0.16:0.11,big2?0.2:0.17),style==='wagon'?trim:paint); hsg.position.set(xm-0.03,yb+0.08,s*(zb+0.13)); hsg.rotation.y=s*0.12; body.add(hsg);
  const mg=new THREE.Mesh(new THREE.PlaneGeometry(big2?0.18:0.15,big2?0.14:0.09),new THREE.MeshStandardMaterial({color:0x9fb0bd,metalness:1,roughness:0.05})); mg.rotation.y=-Math.PI/2+s*0.12; mg.position.set(xm-0.076,yb+0.08,s*(zb+0.13)); body.add(mg);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.03,0.08),trim); arm.position.set(xm-0.02,yb+0.04,s*(zb+0.04)); body.add(arm);}
 if(car.wing&&style==='coupe'){const shp=new THREE.Shape(); const c=0.3; [[0,0],[0.25,0.035],[0.6,0.04],[1,0.01],[1,-0.004],[0.6,0.006],[0.25,0.0],[0,0]].forEach((p,i)=>i?shp.lineTo(-p[0]*c,p[1]*c*3):shp.moveTo(0,0));
  const wg=new THREE.ExtrudeGeometry(shp,{depth:Wb*0.82,bevelEnabled:false}); wg.translate(0,0,-Wb*0.41); const wing=new THREE.Mesh(wg,trim); wing.position.set(xFront-0.88*L+0.15,roofY-0.06,0); wing.rotation.z=-0.08; body.add(wing);
  for(const s of [-1,1]){const st=new THREE.Mesh(new THREE.BoxGeometry(0.05,1,0.015),trim);orient(st,V3(xFront-0.9*L,beltLine(0.9)+0.01,s*Wb*0.28),V3(xFront-0.88*L+0.05,roofY-0.05,s*Wb*0.28));body.add(st);}
  for(const s of [-1,1]){const ep=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.1,0.012),trim);ep.position.set(xFront-0.88*L,roofY-0.04,s*Wb*0.41);body.add(ep);}}
 if(Dz.rails)for(const s of [-1,1]){const r=new THREE.Mesh(new THREE.BoxGeometry((Dz.r1-Dz.ws1)*L*0.95,0.03,0.03),trim);r.position.set(xFront-(Dz.ws1+Dz.r1)/2*L,roofY+Dz.roofCrown*Hh*0.4+0.03,s*Wb/2*0.62);body.add(r);}
 if(style==='truck'){const lb=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.08,Wb*0.7),trim);lb.position.set(xFront-Dz.ws1*L-0.05,roofY+0.08,0);body.add(lb);
  for(let k=0;k<8;k++){const l=lamp(xFront-Dz.ws1*L-0.005,roofY+0.08,(-0.31+k*0.089)*Wb,0.012,0.03,0.03,0xffffff,0.8);}

  // ---- race-truck hardware: tube bumpers, skid plate, roof scoop, fuel cell, chase lights, number boards ----
  const tb=M(0x1c1f23,{metalness:0.7,roughness:0.35}), yb0=bottomLine(0)+0.05, xn=xFront+0.04, hw=Wb*0.36;
  for(const y of [yb0+0.08,yb0+0.32])orient(cyl(0.03,tb,body),V3(xn,y,-hw),V3(xn,y,hw));
  for(const z of [-hw,-hw*0.35,hw*0.35,hw])orient(cyl(0.026,tb,body),V3(xn,yb0+0.06,z),V3(xn-0.12,yb0+0.38,z*0.95));
  const skid=new THREE.Mesh(new THREE.BoxGeometry(0.75,0.012,Wb*0.5),M(0x9aa1a8,{metalness:0.9,roughness:0.3})); skid.position.set(xFront-0.3,yb0-0.04,0); skid.rotation.z=0.28; body.add(skid);
  const xr=xFront-L-0.06; for(const y of [beltLine(0.99)-0.42,beltLine(0.99)-0.12])orient(cyl(0.03,tb,body),V3(xr,y,-Wb*0.4),V3(xr,y,Wb*0.4));
  for(const z of [-Wb*0.4,Wb*0.4])orient(cyl(0.03,tb,body),V3(xr,beltLine(0.99)-0.44,z),V3(xr,beltLine(0.99)-0.1,z));
  const amber=new THREE.MeshStandardMaterial({color:0xffa31a,emissive:0xff8c00,emissiveIntensity:0.9}); const ch=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.05,Wb*0.6),amber); ch.position.set(xr-0.03,beltLine(0.99)-0.12,0); body.add(ch);
  const scoop=new THREE.Mesh(new THREE.BoxGeometry(0.55,0.11,0.42),paint); scoop.position.set(xFront-(Dz.ws1+0.03)*L-0.25,roofY+0.05,0); body.add(scoop);
  const smouth=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.07,0.36),trim); smouth.position.set(xFront-(Dz.ws1+0.03)*L+0.03,roofY+0.05,0); body.add(smouth);
  const cell=new THREE.Mesh(new THREE.BoxGeometry(0.55,0.42,Wb*0.62),M(0x2b2f34,{metalness:0.5,roughness:0.5})); cell.position.set(xC-0.33,beltLine(fC)+0.19,0); body.add(cell);
  const nb=(()=>{const cv=document.createElement('canvas');cv.width=256;cv.height=192;const x=cv.getContext('2d');x.fillStyle='#f4f4f0';x.fillRect(0,0,256,192);x.fillStyle='#111';x.font='bold 150px Arial,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('17',128,104);return new THREE.CanvasTexture(cv);})();
  for(const s2 of [-1,1]){const fb_=(Dz.ws0+Dz.r1)/2+0.01, p=sideAt(fb_,0.6); p[2]=Math.max(...[-0.03,0,0.03].flatMap(df=>[0.48,0.6,0.72].map(t=>sideAt(fb_+df,t)[2])))+0.012; const b=new THREE.Mesh(new THREE.PlaneGeometry(0.4,0.3),new THREE.MeshStandardMaterial({map:nb,roughness:0.6})); b.position.set(p[0],p[1],s2*(p[2]+0.006)); if(s2<0)b.rotation.y=Math.PI; body.add(b);}
  const cm=M(0x1c1f23,{metalness:0.6,roughness:0.4});
  // open tube frame behind the cab: lower and upper rails, uprights, diagonals, rear hoop, roof stays, cross members
  const xe=xFront-L+0.05, yl=wcY+0.18, yu=beltLine(fC), zl=0.55, zu=Wb*0.34, zt=planW(0.985,xFront-0.985*L)*0.62, yh=beltLine(0.985)+0.12;
  const T=(a,b,r)=>orient(cyl(r||0.026,cm,body),a,b), xs=[xC,xC-(xC-xe)*0.33,xC-(xC-xe)*0.66,xe];
  for(const s of [-1,1]){T(V3(xC,yl,s*zl),V3(xe,yl,s*zl),0.032); T(V3(xC,yu,s*zu),V3(xe+0.25,yu,s*zu),0.03);
   xs.slice(0,3).forEach((x,i)=>{T(V3(x,yl,s*zl),V3(x-(i?0:0.05),yu,s*zu)); if(i<2)T(V3(x,yl,s*zl),V3(xs[i+1],yu,s*zu),0.022);});
   T(V3(xe,yl,s*zl),V3(xe,yh,s*zt),0.03); T(V3(xe+0.25,yu,s*zu),V3(xe,yu,s*zt));
   T(V3(xC+0.02,roofY-0.06,s*Wb*0.3),V3(xe+0.05,yh,s*zt),0.03);}
  T(V3(xe,yh,-zt),V3(xe,yh,zt),0.03); T(V3(xe,yl,-zl),V3(xe,yl,zl),0.03);
  for(const x of xs.slice(1,3)){T(V3(x,yl,-zl),V3(x,yl,zl),0.024); T(V3(x,yu,-zu),V3(x,yu,zu),0.024);}
  const tray=new THREE.Mesh(new THREE.BoxGeometry((xC-xs[2])*0.98,0.02,zu*1.9),M(0x2a2e33,{metalness:0.6,roughness:0.6})); tray.position.set((xC+xs[2])/2,yu-0.02,0); body.add(tray);
  for(const dz of [-0.24,0.24]){const sp=new THREE.Group(); const tr=new THREE.Mesh(new THREE.TorusGeometry(car.rt*0.72,car.rt*0.26,12,28),M(0x15171a,{roughness:0.9})); sp.add(tr);
   const rim=new THREE.Mesh(new THREE.CylinderGeometry(car.rt*0.45,car.rt*0.45,car.rt*0.5,20),M(0x1d2024,{metalness:0.7})); rim.rotation.x=Math.PI/2; sp.add(rim);
   sp.rotation.x=Math.PI/2; sp.position.set(xs[1]-0.15,yu+car.rt*0.27,dz*Wb); body.add(sp);}}

 if(style==='coupe'){const f=fx(xR+rA+0.2), p=sideAt(f,0.5); for(const s2 of [-1,1]){const it=new THREE.Mesh(new THREE.BoxGeometry(0.26,0.11,0.03),trim); it.position.set(p[0],p[1],s2*(p[2]-0.005)); body.add(it);}
  const ci=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.09,Wb*0.34),trim); ci.position.set(xFront-0.04,bottomLine(0)+0.1,0); body.add(ci);
  const rg=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.07,Wb*0.5),trim); rg.position.set(xFront-L+0.01,beltLine(0.985)-0.16,0); body.add(rg);}
 // fender flares (moulded plastic on the truck, body colour on the others)
 if(Dz.flare==='plastic')for(const xa of [xF,xR])for(const s of [-1,1]){const fl=new THREE.Mesh(new THREE.TorusGeometry(rA+0.02,Dz.flare==='plastic'?0.07:0.022,8,28,Math.PI*1.05),Dz.flare==='plastic'?trim:paint);
  fl.position.set(xa,wcY,s*(planW(fx(xa),xa)-0.02)); fl.rotation.z=-0.025; fl.scale.set(1,1,Dz.flare==='plastic'?2.2:1.2); body.add(fl);}
 // body panels are not drawn: only the structural frame (their mass stays in the vehicle model)
 body.visible=false; const frame=makeFrame(car,C); root.add(frame); if(veh.sys)frame.cage=makeCage(car,C);
 // ---------- wheels: tyre section, tread, rim, brake ----------
 const tread=(()=>{const cv=document.createElement('canvas'); cv.width=256; cv.height=64; const x=cv.getContext('2d'); x.fillStyle='#1a1c1f'; x.fillRect(0,0,256,64); x.fillStyle='#0b0c0d';
  if(big){for(let k=0;k<16;k++){const xx=k*16; x.fillRect(xx+2,(k%2)*6+2,10,22); x.fillRect(xx+6,(k%2)*6+36,10,22);} }
  else{for(const y of [14,28,36,50])x.fillRect(0,y,256,3); for(let k=0;k<32;k++){x.fillRect(k*8,0,2,13);x.fillRect(k*8+4,52,2,12);}}
  const t=new THREE.CanvasTexture(cv); t.wrapS=THREE.RepeatWrapping; t.repeat.set(big?3:6,1); return t;})();
 const rubber=M(0x17191c,{roughness:0.88,metalness:0}), treadM=new THREE.MeshStandardMaterial({map:tread,roughness:0.95,metalness:0});
 const rimCol={coupe:0x3b3f45,wagon:0xc9ced4,truck:0x16181b}[style], rimM=new THREE.MeshStandardMaterial({color:rimCol,metalness:0.85,roughness:0.28}), discM=M(0x8c9196,{metalness:0.9,roughness:0.35}), calM=M({coupe:0xf2b705,wagon:0x8c9196,truck:0xb01a14}[style],{metalness:0.3,roughness:0.4});
 const K=C.map(c=>{const sh=c.sh, g=c.g, front=c.a===0, R=car.rt;
  const sw=style==='coupe'?(front?0.255:0.305):style==='wagon'?0.215:0.345, rr=style==='coupe'?0.254:style==='wagon'?0.203:0.216, wv=sw/2;   // section width and rim radius (20 in, 16 in, 17 in)
  const wheel=new THREE.Group(), spin=new THREE.Group(); wheel.add(spin); root.add(wheel);
  // tyre: sidewalls by lathe (bulge and shoulder radius), tread band with pattern
  const Hs=R-rr, prof=[[rr,-wv*0.88],[rr+Hs*0.35,-wv*0.98],[rr+Hs*0.75,-wv],[R-0.02,-wv*0.94],[R-0.004,-wv*0.82]].map(p=>new THREE.Vector2(p[0],p[1]));
  const side=new THREE.LatheGeometry(prof,48); for(const zs of [1,-1]){const m=new THREE.Mesh(side,rubber); m.rotation.x=Math.PI/2; if(zs<0)m.scale.y=-1; m.castShadow=true; spin.add(m);}
  const band=new THREE.Mesh(new THREE.CylinderGeometry(R,R,sw*0.84,64,1,true),treadM); band.rotation.x=Math.PI/2; band.castShadow=true; spin.add(band);
  if(big){for(let k=0;k<26;k++){const lug=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.016,sw*0.38),rubber);const a=k/26*TAU;lug.position.set(Math.cos(a)*R,Math.sin(a)*R,(k%2?1:-1)*sw*0.2);lug.rotation.z=a;spin.add(lug);}}
  // rim: barrel, lip, spokes (design per vehicle), hub, lug nuts or centre lock
  const out=c.sg, face=out*wv*0.62;
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(rr*0.97,rr*0.97,sw*0.86,40,1,true),new THREE.MeshStandardMaterial({color:0x2a2d31,metalness:0.8,roughness:0.4,side:THREE.DoubleSide})); barrel.rotation.x=Math.PI/2; spin.add(barrel);
  const lip=new THREE.Mesh(new THREE.TorusGeometry(rr*0.99,0.009,8,48),rimM); lip.position.z=out*wv*0.8; spin.add(lip);
  const nsp=style==='coupe'?10:style==='wagon'?6:8;
  for(let k=0;k<nsp;k++){const a=k/nsp*TAU+(style==='coupe'?(k%2?0.09:-0.09):0), sp=new THREE.Mesh(new THREE.BoxGeometry(rr*0.78,style==='wagon'?rr*0.2:rr*0.1,0.02),rimM);
   sp.position.set(Math.cos(a)*rr*0.5,Math.sin(a)*rr*0.5,face+out*0.012); sp.rotation.z=a; sp.rotation.y=-out*0.12*Math.cos(0); spin.add(sp);}
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(rr*0.2,rr*0.22,0.04,24),rimM); hub.rotation.x=Math.PI/2; hub.position.z=face+out*0.01; spin.add(hub);
  if(style==='coupe'){const nut=new THREE.Mesh(new THREE.CylinderGeometry(rr*0.09,rr*0.09,0.03,6),chrome);nut.rotation.x=Math.PI/2;nut.position.z=face+out*0.035;spin.add(nut);}
  else for(let k=0;k<(style==='truck'?8:5);k++){const a=k/(style==='truck'?8:5)*TAU, n=new THREE.Mesh(new THREE.CylinderGeometry(0.011,0.011,0.025,6),chrome);n.rotation.x=Math.PI/2;n.position.set(Math.cos(a)*rr*0.13,Math.sin(a)*rr*0.13,face+out*0.03);spin.add(n);}
  if(style==='truck'){const bl=new THREE.Mesh(new THREE.TorusGeometry(rr*1.02,0.016,8,48),rimM);bl.position.z=out*wv*0.86;spin.add(bl);
   for(let k=0;k<24;k++){const a=k/24*TAU,b=new THREE.Mesh(new THREE.CylinderGeometry(0.006,0.006,0.02,6),chrome);b.rotation.x=Math.PI/2;b.position.set(Math.cos(a)*rr*1.02,Math.sin(a)*rr*1.02,out*wv*0.9);spin.add(b);}}
  // brake: disc turns with the wheel, calliper stays with the upright
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(rr*0.86,rr*0.86,0.028,40),discM); disc.rotation.x=Math.PI/2; disc.position.z=-out*0.02; spin.add(disc);
  const cal=new THREE.Mesh(new THREE.BoxGeometry(rr*0.55,rr*0.28,0.07),calM); cal.position.set(-rr*0.42*(front?1:-1),rr*0.55,-out*0.01); cal.rotation.z=(front?1:-1)*0.6; wheel.add(cal);
  const r=Math.max(0.022,sh.pd/2+0.006)*(big?1:1.35), bodyL=sh.S+0.07;
  const sBody=cyl(r,M(0x9aa3ab,{metalness:0.7,roughness:0.35})), sShaft=cyl(Math.max(0.008,sh.rd/2*1.3),M(0xe8ecef,{metalness:0.9,roughness:0.15}));
  const res=(sh.type!=='twin'&&sh.type!=='mono')?cyl(r*0.7,M(0xd9a21b,{metalness:0.6,roughness:0.35})):null;
  const helix=new THREE.Curve(); helix.getPoint=function(t){const a=t*TAU*7;return V3(Math.cos(a)*r*1.9,t-0.5,Math.sin(a)*r*1.9);};   // centred, so orient() puts it between its two seats
  const spring=new THREE.Mesh(new THREE.TubeGeometry(helix,160,Math.max(0.006,r*0.18),6,false),M(style==='truck'?0x2a2f35:0xc23b22,{metalness:0.4,roughness:0.5})); root.add(spring);
  const tubes=sh.tubes.map(t=>{const col=t.d==='c'?0x2f7fd8:t.d==='r'?0xe8251a:0xd9a21b;return cyl(r*0.28,M(col,{emissive:col,emissiveIntensity:0,metalness:0.5,roughness:0.4}));});
  const spn=big?0.26:0.17, lk=M(0x2b3035,{metalness:0.5,roughness:0.5}); let links=[];
  if(g.type==='dw'||g.type==='ml'||g.type==='push')links=[['LI',-spn,'LO',0],['LI',spn,'LO',0],['UI',-spn*0.8,'UO',0],['UI',spn*0.8,'UO',0],['LO',0,'UO',0,0.03]];
  else if(g.type==='mp')links=[['LI',-spn,'LO',0],['LI',spn,'LO',0]];
  const pushR=g.type==='push'?[cyl(0.012,M(0xd8dde2,{metalness:0.9,roughness:0.2})),cyl(0.016,lk),cyl(0.016,lk),cyl(0.016,lk)]:null;
  const lm=links.map(l=>cyl(l[4]||(big?0.03:0.018),lk)), arm=(g.type==='st'||g.type==='tb')?cyl(big?0.04:0.03,lk):null, ll=g.solid?[cyl(0.03,lk),cyl(0.025,lk)]:null;
  return {c,sh,g,wheel,spin,sBody,sShaft,res,spring,tubes,links,lm,arm,ll,pushR,r,bodyL,spinA:0};});
 const gm=M(0x3a4048,{metalness:0.6,roughness:0.4});
 const beams=[0,1].map(a=>veh.geo[a].solid?{beam:cyl(car.rt*0.16,gm),pan:cyl(0.022,gm),pumpkin:(()=>{const m=new THREE.Mesh(new THREE.SphereGeometry(car.rt*0.42,16,12),gm);root.add(m);return m;})()}:null);
 const qS=new THREE.Quaternion(), qC=new THREE.Quaternion(), XA=V3(1,0,0), YA=V3(0,1,0), grey=new THREE.Color(0x9aa3ab), cc=new THREE.Color(0x2f7fd8), rc=new THREE.Color(0xe8251a), tmp=new THREE.Color(), P2=(y,z)=>({y,z});
 function update(veh,dt){
  if(frame.engine&&veh.E)frame.engine.step(veh.E.w*dt);
  root.position.set(veh.p[0],veh.p[1],veh.p[2]); root.quaternion.set(veh.q[1],veh.q[2],veh.q[3],veh.q[0]);
  const lw=(k,p,dx)=>V3(k.c.x+(dx||0),p.z-car.h,k.c.sg*p.y+(k.c.dz||0)), brk=veh.ctl&&veh.ctl.brk>0.05;
  tails.forEach(m=>m.material.emissiveIntensity=brk?3:0.5); tailBar.material.emissiveIntensity=brk?3:0.5;
  for(const k of K){const c=k.c, g=k.g, sh=k.sh, q=c.q||geoAt(g,c.u), P=n=>geoPt(g,n,q.i,q.t); let H,SU,SL; qS.setFromAxisAngle(YA,c.a===0?-veh.delta:0);
   if(g.solid){const A=veh.axles[c.a]; H=V3(c.x,car.rt-car.h+c.s,c.y); qC.setFromAxisAngle(XA,A.p); k.wheel.quaternion.copy(qC).multiply(qS);
    SL=V3(c.x,car.rt-car.h+c.s+0.03,c.sg*(Math.abs(c.y)-0.16)); SU=lw(k,P('SU'));
    const dirL=c.a===0?-1:1; orient(k.ll[0],V3(c.x,car.rt-car.h+c.s-0.09,c.sg*(Math.abs(c.y)-0.32)),lw(k,P2(Math.abs(c.y)-0.36,car.rt-0.06),dirL*0.8*(big?1.4:1)));
    orient(k.ll[1],V3(c.x,car.rt-car.h+c.s+0.13,c.sg*0.22),lw(k,P2(0.3,car.rt+0.22),dirL*0.6*(big?1.4:1)));}
   else{H=lw(k,P('W')); qC.setFromAxisAngle(XA,c.sg*q.cam); k.wheel.quaternion.copy(qS).multiply(qC); SU=lw(k,P('SU')); SL=lw(k,P('SL'));
    k.links.forEach((l,j)=>{const a=P(l[0]),b=P(l[2]); if(a&&b)orient(k.lm[j],lw(k,a,l[1]),lw(k,b,l[3]));});
    if(k.arm)orient(k.arm,H,lw(k,P2(Math.max(0.15,g.t2-0.4),car.rt-0.02),c.a===1?0.55:-0.55));
    if(k.pushR){const PL=P('PL'),A=P('A'),B=P('B'),RP=P('RP'); if(PL&&A&&B&&RP){orient(k.pushR[0],lw(k,PL),lw(k,A)); orient(k.pushR[1],lw(k,RP),lw(k,A)); orient(k.pushR[2],lw(k,RP),lw(k,B)); orient(k.pushR[3],lw(k,A),lw(k,B));}}}
   if(k.mounts){const m=k.mounts(H); SU=m[0]; SL=m[1];} k.wheel.position.copy(H); k.spinA-=dt*c.w; k.spin.rotation.z=k.spinA;
   const strut=g.type==='mp', U=strut?SL:SU, Lw=strut?SU:SL, d=U.clone().sub(Lw), len=d.length(), u=d.clone().divideScalar(len);
   orient(k.sBody,U.clone().addScaledVector(u,-k.bodyL),U); orient(k.sShaft,Lw,U.clone().addScaledVector(u,-0.02));
   if(strut)orient(k.spring,SU.clone().addScaledVector(u,0.04),SU.clone().addScaledVector(u,0.04+len*0.45));   // strut: the spring hangs below the top mount, round the strut body
   else orient(k.spring,Lw.clone().addScaledVector(u,0.05),U.clone().addScaledVector(u,-0.05));
   const side=V3(0,0,1).cross(u).normalize(); if(side.lengthSq()<1e-6)side.set(1,0,0); const side2=u.clone().cross(side).normalize();
   if(k.res){const off=side2.clone().multiplyScalar(-k.r*2.6), a0=U.clone().addScaledVector(u,-0.02).add(off); orient(k.res,a0.clone().addScaledVector(u,-(0.5*sh.S+0.08)),a0);}
   sh.tubes.forEach((t,j)=>{const m=k.tubes[j], off=side.clone().multiplyScalar(k.r*(1.45+0.42*j)).addScaledVector(side2,k.r*0.36*((j%2)?1:-1));
    orient(m,U.clone().addScaledVector(u,-(k.bodyL-0.035-t.a*sh.S)).add(off),U.clone().addScaledVector(u,-(k.bodyL-0.035-t.b*sh.S)).add(off));
    m.material.emissiveIntensity=t.check?Math.min(1,t.open*1.4):Math.min(1,Math.abs(t.Q)*3000);});
   const x=Math.max(-1,Math.min(1,sh.v/(big?1.5:0.6))); tmp.copy(grey).lerp(x>0?cc:rc,Math.min(1,Math.abs(x)*1.2)); k.sBody.material.color.copy(tmp);}
  for(let a=0;a<2;a++){const B=beams[a]; if(!B)continue; if(skinS.det&&skinS.det.hideBeam){B.beam.visible=B.pan.visible=B.pumpkin.visible=false; continue;} const c0=C[2*a],c1=C[2*a+1], A0=V3(c0.x,car.rt-car.h+c0.s,c0.y*0.9), A1=V3(c1.x,car.rt-car.h+c1.s,c1.y*0.9);
   orient(B.beam,A0,A1); B.pumpkin.position.copy(A0).lerp(A1,0.5); orient(B.pan,V3(c0.x+(a?0.25:-0.25),car.rt-car.h+c0.s+0.08,c0.y*0.75),V3(c1.x+(a?0.25:-0.25),car.rt+0.12-car.h,c1.y*0.72));}
 }
 // ---- skin: a body lofted through measurements of a reference model (tools/car_skin.py), on the cars that have one. It hangs
 //      in the frame group so the soft body bends it; the frame hides under it and "see-through" shows it again ----
 const skinS={on:false,see:!!opts.see,mats:[],sk:null}, ckey=Object.keys(CARS).find(k=>CARS[k]===car);
 const applySee=()=>{if(!skinS.on)return; for(const o of frame.children)if(o!==skinS.sk)o.visible=skinS.see;
  for(const m of skinS.mats){const op=opts.ghost?opts.ghost:skinS.see?0.25:1; m.transparent=op<1; m.opacity=op; m.depthWrite=op>=1; m.needsUpdate=true;}};
 if(ckey&&THREE.GLTFLoader&&typeof fetch!=='undefined')carSkinIndex().then(ix=>ix&&ix[ckey]?new THREE.GLTFLoader().loadAsync('/models/cars/'+ckey+'.glb'):null).then(g=>{
  if(!g||!g.scene||!g.scene.isObject3D)return; const sk=g.scene;
  if(sk.children.some(o=>o.name==='eng_block')){sk.name='skin'; for(const o of frame.children)o.visible=false; frame.add(sk); if(frame.engine)frame.engine.group.visible=false; skinS.det=frame.detail=makeDetail(sk,car,veh,root,K,opts); return;} sk.name='skin'; skinS.sk=sk;
  const pc=new THREE.Color(car.paint||0xcfd3d6).convertSRGBToLinear(), seen=new Set();
  sk.traverse(o=>{if(!o.isMesh)return; o.castShadow=true; o.receiveShadow=true; for(const m of [].concat(o.material)){if(seen.has(m))continue; seen.add(m); m.__lin=1; m.side=THREE.DoubleSide;
   if(m.name==='paint'){m.color.copy(pc); m.metalness=0.15; m.roughness=0.5;} if(m.name==='glass'){m.roughness=0.08; m.metalness=0.5;} skinS.mats.push(m);}});   // low-poly look: matte paint; facet edges come from the GLB normals
  frame.add(sk); skinS.on=true; applySee();}).catch(()=>{});
 return {root,update,body,detail:()=>skinS.det||null,setSee:on=>{skinS.see=!!on; if(skinS.det)skinS.det.setSee(on); else applySee();}};
}
let CAR_SKIN_IDX=null;
function carSkinIndex(){if(!CAR_SKIN_IDX)CAR_SKIN_IDX=Promise.resolve().then(()=>fetch('/models/cars/index.json')).then(r=>r&&r.ok?r.json():{}).catch(()=>({})); return CAR_SKIN_IDX;}
// a soft sky for reflections on paint, glass and metal
function makeEnvironment(ren){const sc=new THREE.Scene(), g=new THREE.SphereGeometry(50,32,16), col=[]; const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const y=p.getY(i)/50; const c=y>0?[0.55+0.35*(1-y),0.7+0.25*(1-y),0.95]:[0.42,0.38,0.32]; col.push(...c);}
 g.setAttribute('color',new THREE.Float32BufferAttribute(col,3)); sc.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide})));
 const sun=new THREE.Mesh(new THREE.SphereGeometry(4,16,8),new THREE.MeshBasicMaterial({color:0xffffff})); sun.position.set(30,35,15); sc.add(sun);
 const pm=new THREE.PMREMGenerator(ren); const t=pm.fromScene(sc,0.02).texture; pm.dispose(); return t;}
