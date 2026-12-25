// ===================== Suspension and bypass-shock model =====================
// Pure functions and plain objects: no DOM. Runs in the page and in Node for tests.
// Units SI. Shock travel s: 0 = full extension, S = full compression. v > 0 = compression.
const G=9.81, RHO=870, CDQ=0.65, PATM=1.013e5, PVAP=3e3;

// ---------- vehicle library ----------
// m total kg, wf front weight fraction, wb wheelbase, tf/tr track, h CG height, mu unsprung kg per wheel [f,r],
// fr ride frequency Hz [f,r], zc/zr damping ratio comp/reb at 0.25 m/s shaft, trav wheel travel m, sag fraction of travel at rest,
// mr shock motion ratio (shock/wheel), kt tyre rate N/m, rt tyre radius, arb anti-roll bar as fraction of wheel rate,
// axle 'ind' or 'solid', leaf (leaf-spring friction N), sh stock shock, bs bump stop type, live = electronic compression valve.
const CARS={
 passat:{group:'Cars',name:'Volkswagen Passat 206TSI R-Line (2017)',m:1650,wf:0.60,wb:2.79,tf:1.58,tr:1.57,h:0.55,mu:[46,40],fr:[1.35,1.55],zc:[0.24,0.24],zr:[0.38,0.40],trav:[0.17,0.18],sag:[0.38,0.40],mr:[0.95,0.72],kt:250e3,rt:0.335,arb:[0.6,0.3],axle:['ind','ind'],sh:{type:'twin',pd:32,rd:22,gas:5},bs:'rubber',note:'MacPherson struts and a multi-link rear. Twin-tube dampers set for a quiet, controlled ride.'},
 vy:{group:'Cars',name:'Holden VY Berlina wagon (2002)',m:1620,wf:0.53,wb:2.94,tf:1.57,tr:1.58,h:0.56,mu:[50,48],fr:[1.15,1.35],zc:[0.2,0.2],zr:[0.32,0.34],trav:[0.18,0.20],sag:[0.38,0.40],mr:[0.95,0.70],kt:230e3,rt:0.33,arb:[0.55,0.2],axle:['ind','ind'],sh:{type:'twin',pd:30,rd:20,gas:4},bs:'rubber',note:'MacPherson struts and a semi-trailing-arm rear. Soft twin-tube dampers. Try "Worn shocks": the mileage of an old Commodore.'},
 huracan:{group:'Cars',name:'Lamborghini Huracán LP610-4',m:1550,wf:0.43,wb:2.62,tf:1.67,tr:1.62,h:0.45,mu:[38,42],fr:[2.0,2.2],zc:[0.3,0.3],zr:[0.5,0.5],trav:[0.11,0.12],sag:[0.33,0.33],mr:[0.7,0.72],kt:300e3,rt:0.34,arb:[0.7,0.4],axle:['ind','ind'],sh:{type:'mono',pd:40,rd:14,gas:20},bs:'rubber',note:'Double wishbones all round with magnetorheological dampers, modelled here as a firm monotube.'},
 aventador:{group:'Cars',name:'Lamborghini Aventador LP700-4',m:1700,wf:0.43,wb:2.70,tf:1.72,tr:1.70,h:0.45,mu:[40,44],fr:[2.3,2.5],zc:[0.32,0.32],zr:[0.55,0.55],trav:[0.10,0.10],sag:[0.33,0.33],mr:[1.0,1.0],kt:310e3,rt:0.35,arb:[0.7,0.45],axle:['ind','ind'],sh:{type:'mono',pd:40,rd:14,gas:20},bs:'rubber',note:'Pushrod suspension with the springs and dampers laid flat inside the body: motion ratio about 1.'},
 rs3:{group:'Cars',name:'Audi RS3 sedan (2017)',m:1590,wf:0.60,wb:2.63,tf:1.55,tr:1.53,h:0.52,mu:[42,38],fr:[1.6,1.75],zc:[0.28,0.28],zr:[0.45,0.45],trav:[0.15,0.16],sag:[0.36,0.38],mr:[0.95,0.72],kt:270e3,rt:0.33,arb:[0.7,0.4],axle:['ind','ind'],sh:{type:'mono',pd:36,rd:22,gas:12},bs:'rubber',note:'MacPherson front, multi-link rear, sport monotubes.'},
 sti:{group:'Cars',name:'Subaru Impreza WRX STI (2006)',m:1495,wf:0.59,wb:2.54,tf:1.48,tr:1.48,h:0.52,mu:[42,40],fr:[1.6,1.7],zc:[0.28,0.28],zr:[0.45,0.45],trav:[0.17,0.18],sag:[0.36,0.38],mr:[0.95,0.80],kt:250e3,rt:0.32,arb:[0.6,0.5],axle:['ind','ind'],sh:{type:'mono',pd:36,rd:22,gas:10},bs:'rubber',note:'Inverted front struts and a strut rear. Long travel for a road car: a rally homologation special.'},
 vr5:{group:'Cars',name:'Volkswagen Golf Mk4 V5 (VR5)',m:1350,wf:0.62,wb:2.51,tf:1.51,tr:1.49,h:0.53,mu:[40,35],fr:[1.3,1.5],zc:[0.22,0.22],zr:[0.36,0.36],trav:[0.17,0.17],sag:[0.38,0.38],mr:[0.95,0.85],kt:240e3,rt:0.315,arb:[0.6,0.9],axle:['ind','ind'],sh:{type:'twin',pd:30,rd:20,gas:5},bs:'rubber',note:'Struts and a twist-beam rear axle (modelled as a stiff rear anti-roll bar).'},
 tdi:{group:'Cars',name:'Volkswagen Golf Mk4 1.9 TDI',m:1250,wf:0.63,wb:2.51,tf:1.51,tr:1.49,h:0.53,mu:[40,35],fr:[1.25,1.45],zc:[0.22,0.22],zr:[0.36,0.36],trav:[0.17,0.17],sag:[0.38,0.38],mr:[0.95,0.85],kt:230e3,rt:0.31,arb:[0.55,0.9],axle:['ind','ind'],sh:{type:'twin',pd:30,rd:20,gas:5},bs:'rubber',note:'Same chassis as the V5, lighter front, softer springs.'},
 jz2:{group:'Cars',name:'Toyota Supra RZ (JZA80)',m:1510,wf:0.53,wb:2.55,tf:1.52,tr:1.53,h:0.48,mu:[45,45],fr:[1.6,1.75],zc:[0.28,0.28],zr:[0.45,0.45],trav:[0.14,0.15],sag:[0.35,0.35],mr:[0.6,0.75],kt:270e3,rt:0.326,arb:[0.7,0.4],axle:['ind','ind'],sh:{type:'mono',pd:36,rd:20,gas:12},bs:'rubber',note:'Double wishbones front and rear.'},
 lfa:{group:'Cars',name:'Lexus LFA',m:1480,wf:0.48,wb:2.605,tf:1.58,tr:1.57,h:0.44,mu:[36,40],fr:[2.2,2.4],zc:[0.32,0.32],zr:[0.52,0.52],trav:[0.10,0.11],sag:[0.33,0.33],mr:[0.7,0.7],kt:300e3,rt:0.35,arb:[0.7,0.5],axle:['ind','ind'],sh:{type:'mono',pd:40,rd:14,gas:18},bs:'rubber',note:'Double wishbone front, multi-link rear, adjustable Sachs monotubes.'},
 f812:{group:'Cars',name:'Ferrari 812 Superfast',m:1630,wf:0.47,wb:2.72,tf:1.67,tr:1.63,h:0.45,mu:[40,44],fr:[1.9,2.1],zc:[0.3,0.3],zr:[0.5,0.5],trav:[0.11,0.12],sag:[0.33,0.33],mr:[0.7,0.7],kt:300e3,rt:0.355,arb:[0.7,0.45],axle:['ind','ind'],sh:{type:'mono',pd:40,rd:14,gas:18},bs:'rubber',note:'Magnetorheological dampers, modelled as a firm monotube.'},
 f458:{group:'Cars',name:'Ferrari 458 Italia',m:1485,wf:0.42,wb:2.65,tf:1.67,tr:1.61,h:0.44,mu:[38,42],fr:[1.9,2.1],zc:[0.3,0.3],zr:[0.5,0.5],trav:[0.11,0.12],sag:[0.33,0.33],mr:[0.7,0.7],kt:300e3,rt:0.345,arb:[0.7,0.45],axle:['ind','ind'],sh:{type:'mono',pd:40,rd:14,gas:18},bs:'rubber',note:'Double wishbones and magnetorheological dampers.'},
 coyote:{group:'Cars',name:'Ford Mustang GT (S550)',m:1720,wf:0.53,wb:2.72,tf:1.58,tr:1.65,h:0.53,mu:[50,50],fr:[1.6,1.6],zc:[0.27,0.27],zr:[0.44,0.44],trav:[0.15,0.17],sag:[0.36,0.38],mr:[0.95,0.70],kt:270e3,rt:0.34,arb:[0.8,0.35],axle:['ind','ind'],sh:{type:'mono',pd:36,rd:22,gas:12},bs:'rubber',note:'Double-ball-joint struts and an integral-link independent rear.'},
 gt3:{group:'Cars',name:'Porsche 911 GT3 (992)',m:1418,wf:0.39,wb:2.46,tf:1.62,tr:1.57,h:0.44,mu:[36,42],fr:[2.4,2.6],zc:[0.34,0.34],zr:[0.56,0.56],trav:[0.10,0.11],sag:[0.33,0.33],mr:[0.9,0.85],kt:320e3,rt:0.36,arb:[0.8,0.5],axle:['ind','ind'],sh:{type:'mono',pd:40,rd:16,gas:18},bs:'rubber',note:'Double wishbone front (from the RSR), multi-link rear, rear-engine weight bias.'},
 s2000:{group:'Cars',name:'Honda S2000',m:1260,wf:0.50,wb:2.40,tf:1.47,tr:1.51,h:0.46,mu:[38,38],fr:[1.9,2.0],zc:[0.3,0.3],zr:[0.5,0.5],trav:[0.12,0.13],sag:[0.34,0.34],mr:[0.7,0.7],kt:260e3,rt:0.315,arb:[0.8,0.5],axle:['ind','ind'],sh:{type:'mono',pd:36,rd:16,gas:12},bs:'rubber',note:'In-wheel double wishbones front and rear.'},
 rx7:{group:'Cars',name:'Mazda RX-7 (FD)',m:1300,wf:0.50,wb:2.425,tf:1.46,tr:1.46,h:0.45,mu:[38,38],fr:[1.6,1.7],zc:[0.28,0.28],zr:[0.46,0.46],trav:[0.13,0.14],sag:[0.35,0.35],mr:[0.7,0.7],kt:250e3,rt:0.31,arb:[0.7,0.5],axle:['ind','ind'],sh:{type:'mono',pd:36,rd:16,gas:12},bs:'rubber',note:'Double wishbones all round with Bilstein monotubes.'},
 r26b:{group:'Cars',name:'Mazda 787B (Le Mans 1991)',m:1000,wf:0.42,wb:2.66,tf:1.53,tr:1.43,h:0.30,mu:[30,34],fr:[3.8,4.0],zc:[0.4,0.4],zr:[0.65,0.65],trav:[0.06,0.07],sag:[0.33,0.33],mr:[1.0,1.0],kt:360e3,rt:0.33,arb:[0.8,0.5],axle:['ind','ind'],sh:{type:'coil',pd:46,rd:14,gas:14},bs:'rubber',note:'Group C prototype: pushrod coilovers, very stiff springs for ground effect, little travel.'},
 ram:{group:'Trucks and 4×4',name:'Dodge Ram 2500 Cummins (1998)',m:2600,wf:0.60,wb:3.43,tf:1.73,tr:1.73,h:0.80,mu:[105,115],fr:[1.4,1.75],zc:[0.22,0.22],zr:[0.36,0.36],trav:[0.20,0.22],sag:[0.35,0.30],mr:[0.9,0.9],kt:300e3,rt:0.40,arb:[0.4,0],axle:['solid','solid'],leaf:[0,900],sh:{type:'twin',pd:35,rd:22,gas:4},bs:'rubber',note:'Solid front axle on coils, solid rear axle on leaf springs: interleaf friction makes the rear stick, then let go.'},
 lc70:{group:'Trucks and 4×4',name:'Toyota LandCruiser 70 (VDJ79)',m:2300,wf:0.55,wb:3.18,tf:1.555,tr:1.57,h:0.78,mu:[100,100],fr:[1.4,1.6],zc:[0.22,0.22],zr:[0.36,0.36],trav:[0.22,0.24],sag:[0.33,0.30],mr:[0.9,0.9],kt:260e3,rt:0.39,arb:[0.3,0],axle:['solid','solid'],leaf:[0,700],sh:{type:'twin',pd:35,rd:20,gas:4},bs:'rubber',note:'Live axles front (coils) and rear (leaves). Built to carry a tonne, so it bounces when empty.'},
 wrangler:{group:'Trucks and 4×4',name:'Jeep Wrangler Rubicon (JL)',m:2150,wf:0.52,wb:3.01,tf:1.60,tr:1.60,h:0.75,mu:[95,95],fr:[1.15,1.3],zc:[0.22,0.22],zr:[0.38,0.38],trav:[0.22,0.25],sag:[0.33,0.33],mr:[0.9,0.9],kt:200e3,rt:0.42,arb:[0.45,0.15],axle:['solid','solid'],sh:{type:'mono',pd:36,rd:20,gas:10},bs:'rubber',note:'Solid axles on coils with 33-inch tyres. The front bar can be disconnected for crawling.'},
 rraptor:{group:'Trucks and 4×4',name:'Ford Ranger Raptor (2023)',m:2470,wf:0.55,wb:3.27,tf:1.71,tr:1.71,h:0.80,mu:[85,110],fr:[1.15,1.3],zc:[0.25,0.25],zr:[0.42,0.42],trav:[0.254,0.29],sag:[0.33,0.30],mr:[0.7,0.9],kt:220e3,rt:0.42,arb:[0.35,0],axle:['ind','solid'],sh:{type:'ibp',pd:63,rd:22,gas:14},bs:'rubber',live:true,note:'Fox 2.5 Live Valve internal-bypass dampers: holes in the inner tube soften the middle of the stroke; an electronic valve firms compression when the truck is airborne.'},
 raptorR:{group:'Trucks and 4×4',name:'Ford F-150 Raptor R (2023)',m:2900,wf:0.57,wb:3.70,tf:1.85,tr:1.85,h:0.85,mu:[95,130],fr:[1.05,1.2],zc:[0.25,0.25],zr:[0.42,0.42],trav:[0.33,0.36],sag:[0.32,0.30],mr:[0.65,0.85],kt:190e3,rt:0.47,arb:[0.3,0],axle:['ind','solid'],sh:{type:'ibp',pd:79,rd:25,gas:14},bs:'hydraulic',live:true,note:'Fox 3.1 internal-bypass Live Valve dampers on 37-inch tyres, with 13 in front and 14 in rear travel.'},
 tt:{group:'Desert racing',name:'Trophy Truck (Class TT, Baja 1000)',m:2700,wf:0.48,wb:3.175,tf:2.18,tr:2.16,h:0.85,mu:[120,165],fr:[0.95,1.0],zc:[0.25,0.25],zr:[0.45,0.45],trav:[0.66,0.84],sag:[0.30,0.28],mr:[0.6,0.75],kt:130e3,rt:0.50,arb:[0.15,0],axle:['ind','solid'],sh:{type:'bp5',pd:89,rd:25,gas:14},bs:'hydraulic',note:'26 in front and 33 in rear wheel travel, King 3.5-inch five-tube external bypass shocks with check valves, 39-inch tyres at low pressure.'},
 x3:{group:'Desert racing',name:'Can-Am Maverick X3 X rs Turbo RR',m:960,wf:0.40,wb:2.60,tf:1.73,tr:1.68,h:0.55,mu:[40,45],fr:[1.3,1.4],zc:[0.26,0.26],zr:[0.44,0.44],trav:[0.56,0.61],sag:[0.30,0.30],mr:[0.55,0.55],kt:90e3,rt:0.41,arb:[0.25,0.1],axle:['ind','ind'],sh:{type:'bp3',pd:63,rd:22,gas:14},bs:'hydraulic',note:'Side-by-side UTV with 22 in front and 24 in rear travel. Fitted here with aftermarket 2.5-inch three-tube bypass shocks.'},
 hilux:{group:'Desert racing',name:'Toyota Hilux Dakar (T1+)',m:2100,wf:0.55,wb:3.00,tf:2.00,tr:2.00,h:0.70,mu:[95,95],fr:[1.2,1.3],zc:[0.28,0.28],zr:[0.46,0.46],trav:[0.35,0.35],sag:[0.32,0.32],mr:[0.65,0.65],kt:180e3,rt:0.47,arb:[0.3,0.2],axle:['ind','ind'],sh:{type:'bp4',pd:63,rd:22,gas:14},bs:'hydraulic',note:'Rally-raid prototype: 350 mm of travel and two dampers per corner, modelled as one four-tube bypass.'},
 wrc:{group:'Desert racing',name:'Toyota GR Yaris Rally1 (gravel)',m:1420,wf:0.55,wb:2.63,tf:1.62,tr:1.62,h:0.45,mu:[45,45],fr:[1.6,1.7],zc:[0.3,0.3],zr:[0.5,0.5],trav:[0.27,0.27],sag:[0.38,0.38],mr:[0.95,0.95],kt:230e3,rt:0.34,arb:[0.5,0.4],axle:['ind','ind'],sh:{type:'bp3',pd:46,rd:16,gas:16},bs:'hydraulic',note:'MacPherson struts with long gravel travel and position-sensitive dampers, modelled as a three-tube bypass.'}
};

// body and linkage data: suspension type per axle, body style for the 3D model, overall length/height, ground clearance, paint, driven wheels
const BODY={
 passat:{susp:['mp','ml'],style:'sedan',len:4.77,ht:1.46,gc:0.14,paint:0x2c4a70,drive:'AWD'},
 vy:{susp:['mp','st'],style:'wagon',len:5.05,ht:1.48,gc:0.14,paint:0x8a1c22,drive:'RWD'},
 huracan:{susp:['dw','dw'],style:'super',len:4.46,ht:1.17,gc:0.12,paint:0xf2b705,drive:'AWD'},
 aventador:{susp:['push','push'],style:'super',len:4.78,ht:1.14,gc:0.12,paint:0x3f8f3a,drive:'AWD'},
 rs3:{susp:['mp','ml'],style:'sedan',len:4.48,ht:1.41,gc:0.13,paint:0x6b7a85,drive:'AWD'},
 sti:{susp:['mp','mp'],style:'sedan',len:4.47,ht:1.42,gc:0.15,paint:0x1d3e9e,drive:'AWD',wing:1},
 vr5:{susp:['mp','tb'],style:'hatch',len:4.15,ht:1.44,gc:0.14,paint:0x30343a,drive:'FWD'},
 tdi:{susp:['mp','tb'],style:'hatch',len:4.15,ht:1.44,gc:0.14,paint:0xb8bcc0,drive:'FWD'},
 jz2:{susp:['dw','dw'],style:'coupe',len:4.52,ht:1.27,gc:0.13,paint:0xc9c4b8,drive:'RWD',wing:1},
 lfa:{susp:['dw','ml'],style:'coupe',len:4.51,ht:1.22,gc:0.12,paint:0xd8d9db,drive:'RWD'},
 f812:{susp:['dw','ml'],style:'coupe',len:4.66,ht:1.28,gc:0.12,paint:0xc0141c,drive:'RWD'},
 f458:{susp:['dw','ml'],style:'super',len:4.53,ht:1.21,gc:0.11,paint:0xc0141c,drive:'RWD'},
 coyote:{susp:['mp','ml'],style:'coupe',len:4.79,ht:1.38,gc:0.13,paint:0x1f4f9a,drive:'RWD'},
 gt3:{susp:['dw','ml'],style:'911',len:4.57,ht:1.28,gc:0.12,paint:0x2a5d9e,drive:'RWD',wing:1},
 s2000:{susp:['dw','dw'],style:'roadster',len:4.14,ht:1.29,gc:0.13,paint:0xe3d300,drive:'RWD'},
 rx7:{susp:['dw','dw'],style:'coupe',len:4.29,ht:1.23,gc:0.13,paint:0xb5121b,drive:'RWD'},
 r26b:{susp:['push','push'],style:'proto',len:4.78,ht:1.0,gc:0.06,paint:0x1c9c4a,drive:'RWD'},
 ram:{susp:['solid','leaf'],style:'ute',len:5.6,ht:1.95,gc:0.2,paint:0xd0d3d6,drive:'RWD'},
 lc70:{susp:['solid','leaf'],style:'ute',len:5.2,ht:1.95,gc:0.24,paint:0xe9e6dc,drive:'AWD'},
 wrangler:{susp:['solid','solid'],style:'suv',len:4.88,ht:1.85,gc:0.27,paint:0xe36a1d,drive:'AWD'},
 rraptor:{susp:['dw','solid'],style:'ute',len:5.38,ht:1.93,gc:0.27,paint:0x5d6b74,drive:'AWD'},
 raptorR:{susp:['dw','solid'],style:'ute',len:5.9,ht:2.0,gc:0.3,paint:0x22282d,drive:'AWD'},
 tt:{susp:['dw','solid'],style:'tt',len:5.15,ht:1.96,gc:0.45,paint:0xd9531e,drive:'RWD'},
 x3:{susp:['dw','st'],style:'utv',len:3.4,ht:1.75,gc:0.4,paint:0xf2c200,drive:'AWD'},
 hilux:{susp:['dw','dw'],style:'tt',len:4.9,ht:1.9,gc:0.35,paint:0xd5001c,drive:'AWD'},
 wrc:{susp:['mp','mp'],style:'hatch',len:4.2,ht:1.5,gc:0.2,paint:0xe5e5e5,drive:'AWD',wing:1}};
for(const k in BODY){const b=BODY[k],c=CARS[k];Object.assign(c,b);
 c.anti=c.anti||c.susp.map((t,a)=>a?(t==='solid'||t==='leaf'?0.6:t==='st'?0.35:0.3):(t==='mp'?0.15:t==='solid'?0.2:0.28));}

// tyres and power: tyre friction (dry asphalt), cornering stiffness per unit load, sidewall height (m), power (kW), drag area (m²)
const TYRE={passat:[1.0,17,0.1,206,0.66],vy:[0.95,15,0.12,152,0.7],huracan:[1.15,22,0.07,449,0.68],aventador:[1.15,22,0.07,515,0.7],rs3:[1.08,19,0.08,294,0.66],sti:[1.05,18,0.09,224,0.7],
 vr5:[0.98,16,0.1,125,0.65],tdi:[0.95,16,0.1,66,0.65],jz2:[1.05,18,0.08,206,0.62],lfa:[1.12,21,0.07,412,0.62],f812:[1.12,21,0.07,588,0.66],f458:[1.12,21,0.07,419,0.64],
 coyote:[1.05,18,0.09,343,0.75],gt3:[1.2,23,0.07,375,0.68],s2000:[1.05,19,0.09,184,0.6],rx7:[1.05,18,0.09,188,0.6],r26b:[1.6,26,0.08,515,0.7],
 ram:[0.85,11,0.17,119,1.25],lc70:[0.85,11,0.17,151,1.3],wrangler:[0.88,11,0.19,209,1.2],rraptor:[0.9,12,0.19,292,1.15],raptorR:[0.9,11,0.21,522,1.25],
 tt:[0.95,10,0.23,600,1.5],x3:[0.95,10,0.2,145,1.1],hilux:[0.95,11,0.21,300,1.3],wrc:[1.05,17,0.12,380,0.8]};
for(const k in TYRE){const [mu,ka,sw,kW,cda]=TYRE[k];Object.assign(CARS[k],{tmu:mu,tka:ka,sw,kW,cda});}
const DIRT=['whoops','wash','rocks','rally','jump'];
// Magic Formula tyre (Pacejka), combined slip by the similarity method, load sensitivity, camber thrust, relaxation lengths
function tyreStep(sv,c,dt){
 const car=sv.car, Re=car.rt*0.97, d=c.a===0?sv.delta:0, cs=Math.cos(d), sn=Math.sin(d);
 const vx=sv.vx-sv.r*c.y, vy=sv.vy+sv.r*c.x, vl=vx*cs+vy*sn, vt=-vx*sn+vy*cs, Vr=Math.max(1.5,Math.abs(vl));
 const kap=(c.w*Re-vl)/Vr, alp=Math.atan2(vt,Vr), big=car.trav[0]>0.2;
 const sx=big?0.45:0.3, sy=big?0.9:0.55; c.kd+=(kap-c.kd)*Math.min(0.5,Vr*dt/sx); c.ad+=(alp-c.ad)*Math.min(0.5,Vr*dt/sy);
 const Fz=c.Ft, Fz0=c.Fz0; let Fl=0,Fy=0,grip=0;
 if(Fz>0){const surf=sv.road&&DIRT.includes(sv.road.kind)?(big?0.8:0.62):1, mu=(car.tmu||1)*surf*(c.flat?0.45:1)*Math.max(0.6,Math.min(1.25,1-0.1*(Fz/Fz0-1)));
  const D=mu*Fz, Ca=(car.tka||17)*Fz0*Math.sin(2*Math.atan(Fz/(1.6*Fz0)))*(surf<1?0.7:1), Ck=20*Fz, By=Ca/(1.3*D), Bx=Ck/(1.6*D);
  const nx=Bx*c.kd/1.0, ny=By*Math.tan(c.ad), n=Math.hypot(nx,ny);
  if(n>1e-6){const F=D*Math.sin(1.4*Math.atan(n-0.4*(n-Math.atan(n)))); Fl=F*nx/n; Fy=-F*ny/n;}
  const lean=c.lean||0; Fy+=0.7*Fz*Math.max(-0.12,Math.min(0.12,lean))*(surf<1?0.5:1);       // camber thrust: a leaning tyre pushes toward its lean
  const Fm=Math.hypot(Fl,Fy); if(Fm>D*1.05){Fl*=D*1.05/Fm;Fy*=D*1.05/Fm;} grip=Math.hypot(Fl,Fy)/D;
  Fl-=(c.flat?0.08:0.012)*Fz*Math.tanh(vl/0.5); c.D=D;} else c.D=1;
 // wheel spin: drive torque, brake (implicit, so a wheel can lock), tyre force on the rim
 let w=c.w+(c.Td-Fl*Re)/c.Iw*dt; const db=c.Tb/c.Iw*dt; w=Math.abs(w)<=db?0:w-Math.sign(w)*db;
 c.w=Math.max(-5,Math.min(w,(Math.abs(sv.vx)+8)*1.4/Re));
 c.Fl=Fl; c.Fyt=Fy; c.alpha=c.ad; c.kappa=c.kd; c.grip=grip; c.vslip=Math.hypot(c.kd*Vr,Math.tan(c.ad)*Vr);
 c.Fxb=Fl*cs-Fy*sn; c.Fyb=Fl*sn+Fy*cs;
}

// test-rig mode (the default): the vehicle holds its line and speed, like a car on a K&C rig or a rolling road.
// Cornering and braking are set as accelerations; each tyre takes its share in proportion to its load,
// and the Magic Formula says how much of its grip that uses (camber, load sensitivity and surface included).
function rigTyres(sv,dt){
 const car=sv.car, C=sv.C, k=sv.ctl, G_=9.81, crash=!!sv.crash;
 const axT=crash?-6:(k.ax||0), ayT=crash?0:(k.ay||0);
 sv.ax+=(axT-sv.ax)*Math.min(1,dt/0.15); sv.ay+=(ayT-sv.ay)*Math.min(1,dt/0.15);
 const vt=crash?0:k.vt; if(crash){sv.vx=Math.max(0,sv.vx+sv.ax*dt);} else sv.vx+= (vt-sv.vx)*Math.min(1,dt/1.5);
 sv.V=sv.vx; sv.vy=0; sv.r=0; sv.psi=0; sv.delta=0;
 const big=car.trav[0]>0.2, surf=sv.road&&DIRT.includes(sv.road.kind)?(big?0.8:0.62):1, Re=car.rt*0.97;
 for(let a=0;a<2;a++){const c0=C[2*a],c1=C[2*a+1], fz=c0.Ft+c1.Ft, ma=car.m*(a?1-car.wf:car.wf), bs=a?0.35:0.65;
  for(const c of [c0,c1]){const sh=fz>1?c.Ft/fz:0;
   c.Fyb=-sv.ay*ma*sh;      // lateral force to the right (ay > 0 = to the left)
   c.Fxb=sv.ax<0?sv.ax*car.m*bs*sh:(a===1||car.drive==='FWD'||car.drive==='AWD'?sv.ax*car.m*(car.drive==='FWD'?(a?0:1):car.drive==='RWD'?(a?1:0):(a?0.6:0.4))*sh:0);
   c.Fl=c.Fxb; c.Fyt=c.Fyb; c.w=sv.vx/Re;
   const Fz=c.Ft; if(Fz>1){const mu=(car.tmu||1)*surf*(c.flat?0.45:1)*Math.max(0.6,Math.min(1.25,1-0.1*(Fz/c.Fz0-1))), D=mu*Fz;
    // camber: a tyre leaning into the turn (top toward the centre of the turn) gains grip; leaning out loses it
    const lean=c.lean||0, into=-Math.sign(c.Fyb||1)*lean, Dc=D*(1+Math.max(-0.25,Math.min(0.1,0.9*into)));
    c.D=Dc; c.grip=Math.hypot(c.Fxb,c.Fyb)/Dc;
    const Ca=(car.tka||17)*c.Fz0*Math.sin(2*Math.atan(Fz/(1.6*c.Fz0)))*(surf<1?0.7:1), g=Math.min(0.999,c.grip);
    c.alpha=Math.abs(c.Fyb)>1?Math.sign(-c.Fyb)*Math.min(0.35,Math.tan(Math.asin(g)/1.4)*1.3*Dc/Ca):0; c.kappa=0;
    c.vslip=c.grip>0.85?(c.grip-0.85)*10:0;}
   else {c.D=1;c.grip=0;c.alpha=0;c.vslip=0;}}}
 // past the limit the tyre slides: report it (the run ends if the vehicle cannot hold the set cornering load)
 const lim=C.filter(c=>c.Ft>1);
 sv.slide=C.map(c=>c.Ft>1&&c.grip>1);
 const axG=[0,1].map(a=>{const c0=C[2*a],c1=C[2*a+1],D=(c0.Ft>1?c0.D:0)+(c1.Ft>1?c1.D:0),F=Math.abs(c0.Fyb)+Math.abs(c1.Fyb);return D>0?F/D:0;});
 sv.axleGrip=axG;
 if(!crash&&Math.abs(sv.ay)>1){if(Math.max(...axG)>1.05)sv.overT=(sv.overT||0)+dt; else sv.overT=0;
  if(sv.overT>0.6){const front=axG[0]>axG[1]; sv.crash={c:front?0:2,msg:front?'front tyres past their grip: the car understeered off the road':'rear tyres past their grip: the car spun'}; sv.events.push({t:sv.t,k:'crash',c:front?0:2,a:1});}}
}
// driver: speed control through engine power and brakes (with ABS), steering rate limit
function driver(sv,dt){
 const car=sv.car, k=sv.ctl, m=car.m, Re=car.rt*0.97, C=sv.C, crash=!!sv.crash;
 const drag=0.5*1.2*(car.cda||0.7)*sv.vx*Math.abs(sv.vx);
 let F=0; if(crash||k.brake)F=-1.3*m*G; else if(k.thr)F=1e9; else F=m*Math.max(-6,Math.min(4,1.5*(k.vt-sv.vx)))+drag;
 if(k.vt<0.3&&!k.thr&&sv.vx<0.5)F=-0.5*m*G;
 for(const c of C){c.Td=0;c.Tb=0;}
 if(F>0){const P=(car.kW||150)*1000*0.85, Ft=Math.min(F,P/Math.max(3,sv.vx),m*G*1.3), T=Ft*Re, dr=car.drive||'RWD';
  const sh=dr==='FWD'?[0.5,0.5,0,0]:dr==='RWD'?[0,0,0.5,0.5]:[0.2,0.2,0.3,0.3]; C.forEach((c,i)=>c.Td=T*sh[i]);}   // open differentials: equal torque left and right
 else {const B=-F*Re; C.forEach((c,i)=>{const share=(i<2?0.65:0.35)/2; if(c.kd<-0.12)c.abs=Math.max(0.15,c.abs-dt*10); else c.abs=Math.min(1,c.abs+dt*5); c.Tb=B*share*(sv.vx>2?c.abs:1);});}
 const smax=Math.min(0.55,Math.max(0.05,car.wb*1.2*G/Math.max(9,sv.vx*sv.vx)*1.6)), cmd=Math.max(-smax,Math.min(smax,k.steer*smax));
 sv.delta+=Math.max(-0.9*dt,Math.min(0.9*dt,cmd-sv.delta));
}
// bypass tube layouts: d = 'c' compression, 'r' rebound, 'b' both (internal holes, no check valve); a..b zone as a fraction of stroke; w = area weight
const LAYOUTS={
 bp3:[{d:'c',a:0.04,b:0.50,w:1},{d:'c',a:0.50,b:0.78,w:0.55},{d:'r',a:0.30,b:0.88,w:1}],
 bp4:[{d:'c',a:0.04,b:0.42,w:1},{d:'c',a:0.42,b:0.64,w:0.62},{d:'c',a:0.64,b:0.82,w:0.36},{d:'r',a:0.28,b:0.88,w:1}],
 bp5:[{d:'c',a:0.04,b:0.40,w:1},{d:'c',a:0.40,b:0.62,w:0.62},{d:'c',a:0.62,b:0.80,w:0.36},{d:'r',a:0.22,b:0.55,w:1},{d:'r',a:0.55,b:0.90,w:0.8}],
 ibp:[{d:'b',a:0.10,b:0.55,w:1},{d:'b',a:0.55,b:0.78,w:0.5}]
};
const TYPES={twin:'Twin-tube (stock)',mono:'Monotube',coil:'Adjustable coilover',ibp:'Internal bypass',bp3:'External bypass, 3 tubes',bp4:'External bypass, 4 tubes',bp5:'External bypass, 5 tubes'};
const isBypass=t=>t==='bp3'||t==='bp4'||t==='bp5'||t==='ibp';

// ---------- suspension geometry (front view, one side, y outward from the centre line, z up from the ground) ----------
// Each axle type is a real linkage solved for each position: it sets wheel centre, camber, shock length (so the motion
// ratio changes through the travel) and the instant centre (so the roll centre and the jacking force follow).
const SUSP={mp:'MacPherson strut',dw:'Double wishbone',ml:'Multi-link',st:'Semi-trailing arm',tb:'Twist beam',push:'Pushrod and rocker',solid:'Solid axle',leaf:'Solid axle on leaf springs'};
const P2=(y,z)=>({y,z}), sub=(a,b)=>P2(a.y-b.y,a.z-b.z), add=(a,b)=>P2(a.y+b.y,a.z+b.z), mul=(a,k)=>P2(a.y*k,a.z*k), len=a=>Math.hypot(a.y,a.z);
const rot=(a,t)=>P2(a.y*Math.cos(t)-a.z*Math.sin(t),a.y*Math.sin(t)+a.z*Math.cos(t));
function circX(c1,r1,c2,r2,near){const d=sub(c2,c1),D=len(d);if(D<1e-9)return null;const a=(r1*r1-r2*r2+D*D)/(2*D),h2=r1*r1-a*a;if(h2<0)return null;
 const h=Math.sqrt(h2),m=add(c1,mul(d,a/D)),o=P2(-d.z*h/D,d.y*h/D),p1=add(m,o),p2=sub(m,o);return len(sub(p1,near))<len(sub(p2,near))?p1:p2;}
function lineX(a1,a2,b1,b2){const r=sub(a2,a1),s=sub(b2,b1),den=r.y*s.z-r.z*s.y;if(Math.abs(den)<1e-9)return null;const t=((b1.y-a1.y)*s.z-(b1.z-a1.z)*s.y)/den;return add(a1,mul(r,t));}
const lean=e=>Math.atan2(e.y,e.z);
function axleType(car,a){return (car.susp||[])[a]||(car.axle[a]==='solid'?((car.leaf||[0,0])[a]?'leaf':'solid'):'dw');}
// build the linkage for axle a; returns a table over wheel travel u (0 = full droop .. trav = full bump)
function buildGeo(car,a,o){
 o=o||{}; const type=axleType(car,a), t2=(a?car.tr:car.tf)/2, rt=car.rt, trav=car.trav[a], sag=(o.sag!=null?o.sag:car.sag[a]), u0=sag*trav;
 const race=car.fr[a]>2.1, g0=(car.cam0!=null?car.cam0[a]:(car.axle[a]==='solid'?0:race?-2.2:car.trav[a]>0.2?-0.3:-1))*Math.PI/180;
 const W0=P2(t2,rt), big=trav>0.24, mrT=car.mr[a];
 const solid=type==='solid'||type==='leaf';
 // hard points at the design (static) position
 const Ll=Math.min(0.85,Math.max(0.28,(big?0.75:0.5)*t2)), kz=Math.max(0.16,0.42*rt);
 let H={}, f=mrT, rr=1, Es=2*mrT*trav+0.13-mrT*u0;
 const mk=()=>{
  if(type==='dw'||type==='ml'||type==='push'){
   const LO=P2(t2-0.05-0.2*rt,rt-kz), UO=P2(t2-0.05-0.3*rt,rt+kz*1.05), Lu=Ll*(big?0.9:type==='dw'?0.66:type==='ml'?0.8:0.72);
   const LI=P2(LO.y-Ll,LO.z+(big?0.02:0.015)), UI=P2(UO.y-Lu,UO.z-(big?0.02:0.04)*(type==='ml'?0.5:1));
   H={LO,UO,LI,UI,Ll,Lu,Kp:len(sub(UO,LO))};
   if(type==='push'){H.PL=add(LI,mul(sub(LO,LI),0.9));H.PL.z+=0.03;H.ra=0.11;H.A0=P2(UI.y+0.05,UO.z+0.1);const dd=sub(H.A0,H.PL),dn=mul(dd,1/len(dd));H.RP=sub(H.A0,mul(P2(dn.z,-dn.y),H.ra));
    H.th0=Math.atan2(H.A0.z-H.RP.z,H.A0.y-H.RP.y);H.Lp=len(dd);
    H.bAng=H.th0+1.9; H.B0=add(H.RP,P2(H.ra*rr*Math.cos(H.bAng),H.ra*rr*Math.sin(H.bAng))); H.sdir=P2(-0.42,0.91); H.SB=add(H.B0,mul(H.sdir,Es));}
   else{H.SL0=add(add(H.LI,mul(sub(LO,LI),f)),P2(0,0.03)); H.sdir=P2(-Math.sin(0.17),Math.cos(0.17)); H.SU=add(H.SL0,mul(H.sdir,Es));}}
  else if(type==='mp'){const LO=P2(t2-0.08-0.12*rt,rt-kz), LI=P2(LO.y-Math.min(0.5,Math.max(0.28,0.45*t2)),LO.z+0.012), Hs=0.3+0.9*trav+0.3*rt, T=P2(LO.y-Math.tan(0.22)*Hs,LO.z+Hs);
   H={LO,LI,T,Ll:len(sub(LO,LI))};}
  else if(type==='st'||type==='tb'){const le=type==='st'?(big?3:1.35):5;H={P:P2(t2-le,rt-0.04),le};H.SL0=P2(t2-0.14,rt+0.02);H.sdir=P2(-Math.sin(0.12),Math.cos(0.12));H.SU=add(H.SL0,mul(H.sdir,Es));}
  else {H={SL0:P2(t2-0.16,rt+0.03)};H.sdir=P2(-Math.sin(0.1),Math.cos(0.1));H.SU=add(H.SL0,mul(H.sdir,Es));H.hrc=type==='leaf'?rt+0.1:Math.max(rt*0.9,0.35);}
 };
 // pose of the linkage at parameter x (lower-arm angle, swing angle); returns points, or null
 const pose=x=>{const P={};
  if(type==='dw'||type==='ml'||type==='push'){const th0=Math.atan2(H.LO.z-H.LI.z,H.LO.y-H.LI.y), LO=add(H.LI,P2(H.Ll*Math.cos(th0+x),H.Ll*Math.sin(th0+x)));
   const UO=circX(H.UI,H.Lu,LO,H.Kp,pose.prevU||H.UO); if(!UO)return null; pose.prevU=UO;
   const e1=mul(sub(UO,LO),1/H.Kp), e10=mul(sub(H.UO,H.LO),1/H.Kp), dth=lean(e1)-lean(e10);
   const W=add(LO,rot(sub(W0,H.LO),-dth));
   Object.assign(P,{LI:H.LI,UI:H.UI,LO,UO,W,cam:g0+dth,IC:lineX(H.LI,LO,H.UI,UO)});
   if(type==='push'){const PL=add(H.LI,rot(sub(H.PL,H.LI),x)); const A=circX(H.RP,H.ra,PL,H.Lp,pose.prevA||H.A0); if(!A)return null; pose.prevA=A;
    const t=Math.atan2(A.z-H.RP.z,A.y-H.RP.y), B=add(H.RP,P2(H.ra*rr*Math.cos(t-H.th0+H.bAng),H.ra*rr*Math.sin(t-H.th0+H.bAng)));
    Object.assign(P,{PL,A,B,RP:H.RP,SB:H.SB,SL:B,SU:H.SB,L:len(sub(H.SB,B))});}
   else{const SL=add(H.LI,rot(sub(H.SL0,H.LI),x));Object.assign(P,{SL,SU:H.SU,L:len(sub(H.SU,SL))});}}
  else if(type==='mp'){const th0=Math.atan2(H.LO.z-H.LI.z,H.LO.y-H.LI.y), LO=add(H.LI,P2(H.Ll*Math.cos(th0+x),H.Ll*Math.sin(th0+x)));
   const e1=mul(sub(H.T,LO),1/len(sub(H.T,LO))), e10=mul(sub(H.T,H.LO),1/len(sub(H.T,H.LO))), dth=lean(e1)-lean(e10), W=add(LO,rot(sub(W0,H.LO),-dth));
   const e2=P2(e1.z,-e1.y); Object.assign(P,{LI:H.LI,LO,T:H.T,W,cam:g0+dth,IC:lineX(H.LI,LO,H.T,add(H.T,e2)),SL:add(LO,mul(e1,0.12)),SU:H.T,L:len(sub(H.T,LO))});}
  else if(type==='st'||type==='tb'){const W=add(H.P,rot(sub(W0,H.P),x)), SL=add(H.SL0,mul(sub(W,W0),f));Object.assign(P,{W,cam:g0-x,IC:H.P,SL,SU:H.SU,L:len(sub(H.SU,SL)),Pv:H.P});}
  else {const W=P2(W0.y,W0.z+x), SL=add(H.SL0,P2(0,x*f));Object.assign(P,{W,cam:0,IC:P2(0,H.hrc),SL,SU:H.SU,L:len(sub(H.SU,SL))});}
  return P;};
 const NAMES=['LI','UI','LO','UO','W','SL','SU','T','PL','A','B','RP','SB','Pv'];
 // sweep the linkage, then resample on a uniform travel grid
 const sweep=()=>{const pts=[]; const lo=-u0-0.15*trav, hi=trav-u0+0.15*trav;
  for(const dir of [1,-1]){let x=0, prev=null; pose.prevU=null; pose.prevA=null; const st=solid?0.002*Math.max(0.1,trav):0.002;
   for(let k=0;k<4000;k++){const P=pose(x); if(!P)break; const dz=P.W.z-W0.z; if(prev&&(dz-prev.dz)*dir<=0)break; P.dz=dz; P.x=x; if(dir>0||k>0)pts.push(P); prev=P; if(dz>hi||dz<lo)break; x+=dir*st;}}
  pts.sort((p,q)=>p.dz-q.dz); return pts;};
 make: for(let it=0;it<4;it++){mk(); const pts=sweep(); const i0=pts.findIndex(p=>p.dz>=0), p0=pts[Math.max(0,i0-1)], p1=pts[Math.min(pts.length-1,i0+1)], mr=(p0.L-p1.L)/(p1.dz-p0.dz);
  if(solid||type==='mp'||Math.abs(mr/mrT-1)<0.01)break; if(type==='push')rr*=mrT/mr; else f=Math.max(0.25,Math.min(1.05,f*mrT/mr));}
 const pts=sweep(), N=241, U=new Float32Array(N), Ls=new Float32Array(N), cam=new Float32Array(N), dy=new Float32Array(N), icY=new Float32Array(N), icZ=new Float32Array(N), pp={};
 const nm=NAMES.filter(n=>pts[0][n]); for(const n of nm)pp[n]=new Float32Array(N*2);
 let j=0;
 for(let i=0;i<N;i++){const u=-0.12*trav+1.24*trav*i/(N-1), dz=u-u0; while(j<pts.length-2&&pts[j+1].dz<dz)j++; const A=pts[j],B=pts[Math.min(pts.length-1,j+1)], t=B.dz>A.dz?Math.max(0,Math.min(1,(dz-A.dz)/(B.dz-A.dz))):0;
  const L=(p,q)=>p+(q-p)*t; U[i]=u; Ls[i]=L(A.L,B.L); cam[i]=L(A.cam,B.cam); dy[i]=L(A.W.y,B.W.y)-W0.y;
  const ica=A.IC||P2(-1e3,0), icb=B.IC||P2(-1e3,0); icY[i]=L(ica.y,icb.y); icZ[i]=L(ica.z,icb.z);
  for(const n of nm){pp[n][2*i]=L(A[n].y,B[n].y);pp[n][2*i+1]=L(A[n].z,B[n].z);}}
 // shock travel: 0 at full droop (u = 0), S at full bump (u = trav)
 const at=(arr,u)=>{const q=(u+0.12*trav)/(1.24*trav)*(N-1), i=Math.max(0,Math.min(N-2,Math.floor(q))), t=q-i;return arr[i]+(arr[i+1]-arr[i])*t;};
 const Lext=at(Ls,0), S=Lext-at(Ls,trav), sArr=new Float32Array(N), mrArr=new Float32Array(N), jArr=new Float32Array(N);
 for(let i=0;i<N;i++){sArr[i]=Lext-Ls[i];}
 for(let i=0;i<N;i++){const i0=Math.max(0,i-1),i1=Math.min(N-1,i+1);mrArr[i]=Math.max(0.05,(sArr[i1]-sArr[i0])/(U[i1]-U[i0]));
  const ycp=t2+dy[i], d=ycp-icY[i]; jArr[i]=Math.abs(d)<1e-3?0:icZ[i]/d;}
 const MR0=at(mrArr,u0);
 return {type,name:SUSP[type],solid,t2,rt,trav,u0,S,MR0,N,U,s:sArr,mr:mrArr,cam,dy,icY,icZ,j:jArr,pp,names:nm,at,g0,
  rc:(()=>{const i=Math.round((u0+0.12*trav)/(1.24*trav)*(N-1)), d=t2-icY[i]; return solid?icZ[i]:Math.abs(d)<1e-3?0:icZ[i]*t2/d;})()};
}
function geoAt(g,u){const q=(u-g.U[0])/(g.U[1]-g.U[0]), i=Math.max(0,Math.min(g.N-2,Math.floor(q))), t=Math.max(-2,Math.min(3,q-i)), L=a=>a[i]+(a[i+1]-a[i])*t;
 return {s:L(g.s),mr:g.mr[q<0?0:q>g.N-1?g.N-1:Math.round(q)]*0+L(g.mr),cam:L(g.cam),dy:L(g.dy),j:L(g.j),i,t};}
function geoPt(g,name,i,t){const a=g.pp[name]; if(!a)return null; return P2(a[2*i]+(a[2*i+2]-a[2*i])*t,a[2*i+1]+(a[2*i+3]-a[2*i+1])*t);}

// ---------- shock ----------
const orif=(A,dp)=>dp>0?CDQ*A*Math.sqrt(2*dp/RHO):0;
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
// piston valve force curve: bleed (laminar, viscosity-sensitive) up to the shim knee, then the shim stack (digressive)
function pistonF(pv,v,visc){const cl=pv.cls*visc;return v<pv.vk?cl*v:cl*pv.vk+pv.chs*(v-pv.vk);}
function pistonV(pv,F,visc){const cl=pv.cls*visc;return F<cl*pv.vk?F/cl:pv.vk+(F-cl*pv.vk)/pv.chs;}
// position-coverage of a bypass zone: ports are uncovered gradually as the piston (width pw) slides past them
function coverage(t,p,pw){return clamp((p-t.a)/pw+0.5,0,1)*clamp((t.b-p)/pw+0.5,0,1);}
function needleA(t){return t.Amax*Math.pow(1-0.95*t.clicks/t.nClicks,1.3);}
// build one shock for an axle (0 front, 1 rear). o: {type, worn, clicks...}
function buildShock(car,ax,o){
 o=o||{}; const type=o.type||car.sh.type, sh0=car.sh;
 const mc=car.m*(ax?1-car.wf:car.wf)/2-car.mu[ax];   // sprung mass per corner
 const fr=car.fr[ax]*(o.springK||1), kw=Math.pow(2*Math.PI*fr,2)*mc, MR=o.MR||car.mr[ax], trav=car.trav[ax], S=o.S||trav*MR;
 const pd=(isBypass(type)&&!isBypass(sh0.type)?Math.max(sh0.pd,46):sh0.pd)/1000, rd=sh0.rd/1000;
 const Ap=Math.PI/4*pd*pd, Arod=Math.PI/4*rd*rd, Aann=Ap-Arod;
 const cc=2*Math.sqrt(kw*mc), cw=x=>x*cc/(MR*MR);     // wheel critical damping -> shaft damping
 const curve=(z)=>{const c=cw(z);return {cls:2.2*c,vk:0.06,chs:0.62*c};};   // passes through c×0.25 m/s at 0.25 m/s
 const zc=car.zc[ax]*(o.dampK||1), zr=car.zr[ax]*(o.dampK||1);
 const sh={type,ax,S,MR,kw,mc,trav,Ap,Arod,Aann,pd,rd,pw:0.016/S,
  gas:{p0:(o.gas!=null?o.gas:type==='twin'?Math.min(5,sh0.gas):isBypass(type)?Math.max(12,sh0.gas):sh0.gas)*1e5+PATM,V0:Math.max(0.05e-3,Arod*S*4)},
  fric:type==='twin'?60:90, T:30, Tamb:25, C:1900*870*0.9*Ap*S+900*(0.8+1800*Ap*S), hA:8*Math.PI*(pd+0.012)*(S*1.6+0.1)*(isBypass(type)?1.8:1.2),
  base:type==='twin'?0.95:(type==='mono'?0.3:0.5), tShim:-1, inBot:false,
  tubes:[], pvC:curve(zc), pvR:curve(zr), live:0, worn:!!o.worn,
  bumpStart:0.86, bumpK:(isBypass(type)||car.bs==='hydraulic'?0.5:1)*kw/(MR*MR)*6, hydro:car.bs==='hydraulic'?{start:0.82,c:cw(zc)*3.5}:null,
  topK:kw/(MR*MR)*40, s:0, v:0, F:0, Fd:0, dp:0, cav:0, flowP:0, shimOpen:false, inBump:false, inTop:false, ev:[], lastTop:-1};
 sh.bumpLen=(1-sh.bumpStart)*S;
 if(isBypass(type)){
  const L=LAYOUTS[type]; sh.pvC.cls*=1.6; sh.pvC.chs*=2.8; sh.pvR.cls*=1.4; sh.pvR.chs*=2.2;    // the piston alone sets the firm (bottom-out / top-out) zones
  const dPort=Math.min(0.016,0.22*pd);
  sh.tubes=L.map((t,i)=>({i,d:t.d,a:t.a,b:t.b,w:t.w,Amax:0,clicks:t.d==='b'?0:8,nClicks:20,y:0,yd:0,open:0,Q:0,cov:0,
   As:Math.PI/4*dPort*dPort,dSeat:dPort,I:RHO*((t.b-t.a)*S+0.12)/(Math.PI/4*dPort*dPort*1.6),tc:-1,to:-1,Qn:0,lam:t.d==='b'?3:1.5,F0:0.45e5*Math.PI/4*dPort*dPort,kp:2500,mp:0.003,ymax:0.25*dPort,cp:1.4,check:t.d!=='b'}));
  // size the needles: each direction's first zone gives the target damping at 0.6 m/s with the clicker at 8 of 20
  for(const dir of ['c','r','b']){const ts=sh.tubes.filter(t=>t.d===dir); if(!ts.length)continue;
   for(const t of ts)t.Amax=1e-6*t.w;
   const t0=ts[0], p=(t0.a+t0.b)/2, v=0.6, tgt=pistonF(dir==='r'?curve(zr):curve(zc),v,1)*(dir==='b'?1.0:0.9);
   let lo=1e-8,hi=4e-3; for(let k=0;k<40;k++){const mid=Math.sqrt(lo*hi); for(const t of ts)t.Amax=mid*t.w;
    const F=staticForce(sh,p*S,dir==='r'?-v:v,30); if(Math.abs(F)>tgt)lo=mid; else hi=mid;}
   for(const t of ts)t.Amax=Math.sqrt(lo*hi)*t.w;}
 }
 if(type==='coil'){sh.fric=70;}
 if(o.worn){for(const pv of [sh.pvC,sh.pvR]){pv.cls*=0.45;pv.chs*=0.5;} sh.gas.p0=PATM+0.4e5; sh.fric*=0.6; sh.base*=0.5;}
 sh.pvC0={...sh.pvC}; sh.pvR0={...sh.pvR}; sh.gas0=sh.gas.p0;
 tune(sh,o);
 return sh;
}
// clickers: compression and rebound piston valving (0..20, 10 = as built), needle clicks per tube, gas pressure (bar gauge)
const clickMul=c=>Math.pow(2,((c==null?10:c)-10)/8);
function tune(sh,o){o=o||{};const mc=clickMul(o.comp),mr=clickMul(o.reb);
 sh.pvC={cls:sh.pvC0.cls*mc,vk:sh.pvC0.vk,chs:sh.pvC0.chs*mc}; sh.pvR={cls:sh.pvR0.cls*mr,vk:sh.pvR0.vk,chs:sh.pvR0.chs*mr};
 if(o.clicks)sh.tubes.forEach((t,i)=>{if(o.clicks[i]!=null&&t.check)t.clicks=o.clicks[i];});
 if(o.gas!=null)sh.gas.p0=o.gas*1e5+PATM;}
const viscOf=T=>clamp(Math.exp(-0.022*(T-40)),0.35,2.2);
const gasP=(sh,s)=>((sh.gas.p0)*Math.pow(sh.gas.V0/(sh.gas.V0-sh.Arod*clamp(s,0,sh.S)),1.1))*(sh.T+273)/313;
// effective flow area of tube t for pressure drop dp in the motion's direction. quasi = poppet at its equilibrium lift
function tubeArea(sh,t,cov,dir,dp,quasi){
 if(cov<=0)return 0;
 if(t.d==='b')return cov*needleA(t)*(sh.live&&dir>0?0.25:1);
 if((t.d==='c')!==(dir>0))return 0;
 const y=quasi?clamp((dp*t.As-t.F0)/t.kp,0,t.ymax):t.y; if(y<=0)return 0;
 const Av=Math.PI*t.dSeat*y, An=needleA(t)*(sh.live&&dir>0?0.3:1);
 return cov/Math.sqrt(1/(An*An)+1/(Av*Av));
}
// pressure drop across the piston: piston valve and open bypass paths share the flow. Returns dp (Pa), sets flow split.
function solveDp(sh,s,v,quasi){
 const dir=v>=0?1:-1, av=Math.abs(v), Q=sh.Aann*av, pv=dir>0?sh.pvC:sh.pvR, visc=viscOf(sh.T)*(sh.live&&dir>0?1.8:1), p=s/sh.S;
 if(av<1e-7){for(const t of sh.tubes){t.Q=0;t.cov=coverage(t,p,sh.pw);}return 0;}
 const covs=sh.tubes.map(t=>coverage(t,p,sh.pw)); for(let i=0;i<covs.length;i++)sh.tubes[i].cov=covs[i];
 let hi=pistonF(pv,av,visc)/sh.Aann, lo=0;
 const tq=(t,A,dp)=>{const k=RHO/(2*CDQ*CDQ*A*A),kl=2*RHO*t.lam/(CDQ*A);return (-kl+Math.sqrt(kl*kl+4*k*dp))/(2*k);};
 const flow=dp=>{let q=sh.Aann*pistonV(pv,dp*sh.Aann,visc);for(let i=0;i<sh.tubes.length;i++){const A=tubeArea(sh,sh.tubes[i],covs[i],dir,dp,quasi);if(A>0)q+=tq(sh.tubes[i],A,dp);}return q;};
 for(let k=0;k<26;k++){const m=(lo+hi)/2; if(flow(m)>Q)hi=m; else lo=m;}
 const dp=(lo+hi)/2; let qt=0;
 for(let i=0;i<sh.tubes.length;i++){const t=sh.tubes[i],A=tubeArea(sh,t,covs[i],dir,dp,quasi);t.Q=A>0?tq(t,A,dp):0;qt+=t.Q;}
 sh.flowP=Q-qt; return dp;
}
// damping force only (no gas, friction or stops), poppets at equilibrium: for the force–velocity and position charts
function staticForce(sh,s,v,Tover){const T0=sh.T;if(Tover!=null)sh.T=Tover;const dp=solveDp(sh,s,v,true);sh.T=T0;
 let d=dp; if(v>0){const pg=gasP(sh,s);d=Math.min(dp,(pg-PVAP)/(1-sh.base));} return Math.sign(v)*Math.max(0,d)*sh.Aann;}
// one time step of the shock: returns force along the shock (positive pushes it apart).
// Dynamic flow model: each bypass tube carries an oil column with inertia (dQ/dt = (dp - orifice loss)/I), solved implicitly.
// The piston valve takes whatever flow the tubes do not, so the pressure drop follows from the piston curve.
function pistonDp(sh,qp,visc){const pv=qp>=0?sh.pvC:sh.pvR;return Math.sign(qp)*pistonF(pv,Math.abs(qp)/sh.Aann,visc)/sh.Aann;}
function shockStep(sh,s,v,dt,t){
 sh.s=s; sh.v=v;
 const p=s/sh.S, Qd=sh.Aann*v, live=sh.live&&v>0, visc=viscOf(sh.T)*(live?1.8:1), pg=gasP(sh,s);
 for(const tb of sh.tubes)tb.cov=coverage(tb,p,sh.pw);
 // solve dp and every tube flow together: the tube flows rise with dp, the piston takes the rest, so g(dp) is monotone (bisection)
 const TA=sh.tubes.map(tb=>{let A=0; const An=needleA(tb)*(live?(tb.d==='b'?0.25:0.3):1);
   if(tb.cov>0){if(!tb.check)A=tb.cov*An; else if(tb.y>0){const Av=Math.PI*tb.dSeat*tb.y;A=tb.cov/Math.sqrt(1/(An*An)+1/(Av*Av));}}
   if(A<=0)return null; const k=RHO/(2*CDQ*CDQ*A*A), kl=2*RHO*tb.lam/(CDQ*A); return {k:k*dt,I:tb.I+kl*dt,I0:tb.I*tb.Q};});
 const tubeQ=(i,dp)=>{const c=TA[i]; if(!c)return 0; const B=c.I0+dp*dt; let Q=Math.sign(B)*(-c.I+Math.sqrt(c.I*c.I+4*c.k*Math.abs(B)))/(2*c.k);
   const d=sh.tubes[i].d; if(d==='c'&&Q<0)Q=0; if(d==='r'&&Q>0)Q=0; return Q;};
 let qa=Math.abs(Qd)+1e-4; for(const tb of sh.tubes)qa+=Math.abs(tb.Q);
 let hi=Math.abs(pistonDp(sh,qa,visc))+1e4, lo=-Math.abs(pistonDp(sh,-qa,visc))-1e4, dp=0, qt=0;
 for(let it=0;it<36;it++){dp=(lo+hi)/2; qt=0; for(let i=0;i<TA.length;i++)qt+=tubeQ(i,dp); if(dp-pistonDp(sh,Qd-qt,visc)>0)hi=dp; else lo=dp;}
 dp=(lo+hi)/2; qt=0; for(let i=0;i<TA.length;i++){sh.tubes[i].Qn=tubeQ(i,dp);qt+=sh.tubes[i].Qn;}
 for(const tb of sh.tubes)tb.Q=tb.Qn||0;
 sh.flowP=Qd-qt;
 // cavitation: in compression the rebound chamber pressure falls as dp rises; below vapour pressure the oil boils and the force stops rising
 let cav=0; const lim=(pg-PVAP)/(1-sh.base);
 if(dp>lim){cav=1-lim/dp;dp=lim;}
 sh.cav+=(cav-sh.cav)*Math.min(1,dt/0.004); sh.dp=dp;
 const Fd=dp*sh.Aann;
 // check-valve poppets: pressure opens them against their spring; each impact on the seat or the stop is a click
 for(const tb of sh.tubes){if(!tb.check)continue;
  const dpp=tb.cov>0.02?(tb.d==='c'?dp:-dp)*Math.min(1,tb.cov*3):0;
  const cpe=tb.cp*(1+0.6*tb.ymax/(tb.y+0.15*tb.ymax));            // squeeze film: the oil under the poppet cushions it near the seat
  const F=dpp*tb.As-(tb.F0+tb.kp*tb.y)-cpe*tb.yd;
  if(tb.y<=0&&F<=0){tb.y=0;tb.yd=0;}                    // resting on the seat
  else if(tb.y>=tb.ymax&&F>=0){tb.y=tb.ymax;tb.yd=0;}   // held open against the stop
  else{tb.yd+=F/tb.mp*dt; tb.y+=tb.yd*dt;
   if(tb.y<0){const vi=-tb.yd; tb.y=0; tb.yd=vi*0.3; if(vi>0.08&&t-tb.tc>0.003){tb.tc=t;sh.ev.push({t,k:'seat',i:tb.i,a:Math.min(1.5,vi/1.4)});}}
   else if(tb.y>tb.ymax){const vi=tb.yd; tb.y=tb.ymax; tb.yd=-vi*0.25; if(vi>0.08&&t-tb.to>0.003){tb.to=t;sh.ev.push({t,k:'stop',i:tb.i,a:Math.min(1.2,vi/2.2)});}}}
  tb.open=tb.y/tb.ymax;}
 // shim stack lifting off its seat (knee of the curve)
 const qp=Math.abs(sh.flowP), pv=sh.flowP>=0?sh.pvC:sh.pvR, shim=qp/sh.Aann>pv.vk*1.2;
 if(shim&&!sh.shimOpen&&t-sh.tShim>0.01){sh.tShim=t;sh.ev.push({t,k:'shim',a:Math.min(1,Math.abs(v)*1.5)});} if(qp/sh.Aann<pv.vk*0.9||shim)sh.shimOpen=shim;
 let F=Fd+(pg-PATM)*sh.Arod+sh.fric*Math.tanh(v/0.015);
 // bump stop (jounce bumper), hydraulic bump stop near full compression, then metal-to-metal
 const xb=s-sh.bumpStart*sh.S;
 if(xb>0){const x=Math.min(1.2,xb/sh.bumpLen); F+=sh.bumpK*xb*(1+6*x*x)+(v>0?sh.bumpK*0.02*v:0); if(!sh.inBump&&v>0.15)sh.ev.push({t,k:'bump',a:Math.min(2,v/1.5)}); sh.inBump=true;}
 else if(xb<-0.003)sh.inBump=false;
 if(s>sh.S){F+=sh.bumpK*40*(s-sh.S)+(v>0?sh.bumpK*0.2*v:0); if(!sh.inBot&&v>0.05)sh.ev.push({t,k:'bottom',a:Math.min(2,v/1.0)}); sh.inBot=true;} else if(s<sh.S-0.002)sh.inBot=false;
 if(sh.hydro){const xh=s-sh.hydro.start*sh.S; if(xh>0&&v>0)F+=sh.hydro.c*v*Math.min(1,xh/(0.04*sh.S));}
 // top-out (rebound stop)
 if(s<0){F+=sh.topK*s+(v<0?sh.topK*0.01*v:0); if(!sh.inTop&&v<-0.1){sh.ev.push({t,k:'top',a:Math.min(2,-v/1.2)});} sh.inTop=true;}
 else if(s>0.003)sh.inTop=false;
 // oil heating; 5× real time so fade shows within a minute or two
 sh.T+=5*dt*(Math.abs(Fd*v)-sh.hA*(1+0.4*(sh.wind||0))*(sh.T-sh.Tamb))/sh.C;
 sh.Fd=Fd; sh.F=F; return F;
}

// ---------- roads ----------
const DX=0.02;
function prng(seed){let s=seed>>>0;return ()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
const ROADS={smooth:'Smooth highway',iso:'Country road (ISO class C)',broken:'Broken road (ISO class E)',bumps:'Speed humps',potholes:'Potholes',kerbs:'Race-track kerbs',wash:'Washboard corrugations',whoops:'Desert whoops',rocks:'Rock garden',rally:'Gravel rally stage',jump:'Jump',step:'Step up and down',rig:'4-post shaker rig'};
function isoAdd(L,R,len,Gd,rnd,trackW){ // ISO 8608 random road by summed sinusoids, left/right coherence falls with wavenumber
 const N=len/DX|0, nk=160, n0=0.1, nmin=0.02, nmax=3;
 for(let k=0;k<nk;k++){const n=nmin*Math.pow(nmax/nmin,(k+rnd())/nk), dn=n*Math.log(nmax/nmin)/nk, amp=Math.sqrt(2*Gd*Math.pow(n/n0,-2)*dn);
  const ph=rnd()*6.283, coh=Math.exp(-n*trackW/1.2), ph2=ph+(1-coh)*(rnd()*6.283-3.14), w=6.283*n*DX;
  for(let i=0;i<N;i++){L[i]+=amp*Math.sin(w*i+ph);R[i]+=amp*Math.sin(w*i+ph2);}}
}
function buildRoad(kind,o){
 o=o||{}; const len=kind==='jump'?600:1000, N=len/DX|0, L=new Float32Array(N), R=new Float32Array(N), rnd=prng(o.seed||7), tw=o.track||1.6, k=o.size||1;
 const hump=(arr,x0,l,h,shape)=>{const i0=x0/DX|0,n=l/DX|0;for(let i=0;i<n;i++){const f=i/n;const y=shape==='sq'?(f<0.08?f/0.08:f>0.92?(1-f)/0.08:1):0.5-0.5*Math.cos(6.283*f);arr[(i0+i)%N]+=h*y;}};
 if(kind==='smooth')isoAdd(L,R,len,1e-6,rnd,tw);
 else if(kind==='iso')isoAdd(L,R,len,256e-6*k,rnd,tw);
 else if(kind==='broken')isoAdd(L,R,len,4096e-6*k,rnd,tw);
 else if(kind==='bumps'){isoAdd(L,R,len,4e-6,rnd,tw);for(let x=40,j=0;x<len-10;x+=55,j++){if(j%2){hump(L,x,0.45,0.075*k,'sq');hump(R,x,0.45,0.075*k,'sq');}else{hump(L,x,3.7,0.08*k);hump(R,x,3.7,0.08*k);}}}
 else if(kind==='potholes'){isoAdd(L,R,len,16e-6,rnd,tw);for(let x=30;x<len-10;x+=22+30*rnd()){const a=rnd()<0.7?L:R;hump(a,x,0.4+0.6*rnd(),-(0.04+0.05*rnd())*k,'sq');}}
 else if(kind==='kerbs'){isoAdd(L,R,len,2e-6,rnd,tw);for(let x=40;x<len-20;x+=70){for(let j=0;j<24;j++)hump(R,x+j*0.33,0.33,0.03*k);hump(L,x+40,0.3,0.09*k);}}
 else if(kind==='wash'){isoAdd(L,R,len,64e-6,rnd,tw);let x=0,ph=0;for(let i=0;i<N;i++){const lam=0.72*(1+0.08*Math.sin(i*DX/37));ph+=6.283*DX/lam;const a=0.022*k*(0.8+0.2*Math.sin(i*DX/11));L[i]+=a*Math.sin(ph);R[i]+=a*Math.sin(ph+0.4);}}
 else if(kind==='whoops'){isoAdd(L,R,len,64e-6,rnd,tw);let ph=0;for(let i=0;i<N;i++){const lam=8+1.2*Math.sin(i*DX/53);ph+=6.283*DX/lam;const a=0.32*k*(0.85+0.15*Math.sin(i*DX/23));const y=a*(0.5-0.5*Math.cos(ph));L[i]+=y;R[i]+=y*(0.92+0.08*Math.sin(i*DX/7));}}
 else if(kind==='rocks'){isoAdd(L,R,len,256e-6,rnd,tw);for(let x=5;x<len-5;x+=0.6+1.6*rnd()){hump(rnd()<0.5?L:R,x,0.25+0.6*rnd(),(0.05+0.2*rnd())*k);}}
 else if(kind==='rally'){isoAdd(L,R,len,800e-6*k,rnd,tw);for(let x=50;x<len-30;x+=60+60*rnd()){const h=(0.25+0.4*rnd())*k;hump(L,x,12+8*rnd(),h);hump(R,x,12+8*rnd(),h);}}
 else if(kind==='jump'){isoAdd(L,R,len,16e-6,rnd,tw);for(let x=100;x<len-60;x+=250){const H=0.8*k,l=7;for(let i=0;i<l/DX;i++){const f=i*DX/l, y=H*f*f*(1.5-0.5*f)/1;L[(x/DX|0)+i]+=y;R[(x/DX|0)+i]+=y;}}}
 else if(kind==='step'){isoAdd(L,R,len,2e-6,rnd,tw);for(let x=30;x<len-20;x+=40){for(let i=0;i<15/DX;i++){const f=Math.min(1,i/4);L[(x/DX|0)+i]+=0.06*k*f;R[(x/DX|0)+i]+=0.06*k*f;}}}
 return {kind,L,R,N,len};
}
function roadH(arr,N,x){let q=x/DX; q=((q%N)+N)%N; const i=q|0, f=q-i; return arr[i]*(1-f)+arr[(i+1)%N]*f;}
// tyre envelope: the rigid tyre rides on the highest point under its arc (it bridges a narrow pothole, climbs a step early)
const ENV=[-0.5,-0.36,-0.22,-0.1,0,0.1,0.22,0.36,0.5];
function roadEnv(arr,N,x,Rt){let m=-1e9;for(const f of ENV){const xi=f*Rt;const y=roadH(arr,N,x+xi)-(Rt-Math.sqrt(Rt*Rt-xi*xi));if(y>m)m=y;}return m;}
const RIG={heave:[1,1,1,1],pitch:[1,1,-1,-1],roll:[1,-1,1,-1],warp:[1,-1,-1,1]};

// ---------- vehicle ----------
// corners 0 FL, 1 FR, 2 RL, 3 RR. Body: z (up), th (pitch, nose down +), ph (roll, right side down +).
function createSim(car,o){
 o=o||{}; const sv={car,o,t:0,X:0,V:0,ax:0,ay:0,rig:'heave',rigT:0,rigF:0};
 const geo=[0,1].map(a=>buildGeo(car,a,{sag:o.sag&&o.sag[a]}));
 const shocks=[0,1,2,3].map(i=>buildShock(car,i>>1,Object.assign({},(o.ax||[])[i>>1],{S:geo[i>>1].S,MR:geo[i>>1].MR0})));
 const Wf=car.m*car.wf*G, Wr=car.m*(1-car.wf)*G, Wsf=Wf-2*car.mu[0]*G, Wsr=Wr-2*car.mu[1]*G;
 const ms=car.m-2*car.mu[0]-2*car.mu[1], df=car.wb*Wsr/(Wsf+Wsr);
 const x=[df,df,-(car.wb-df),-(car.wb-df)], y=[-car.tf/2,car.tf/2,-car.tr/2,car.tr/2];
 const Iyy=0.23*car.m*car.wb*car.wb*0.9, Ixx=0.14*ms*Math.pow((car.tf+car.tr)/2,2);
 const C=[0,1,2,3].map(i=>{const a=i>>1, sh=shocks[i], g=geo[a], W=(a?Wsr:Wsf)/2, coil=!g.solid;
  let u0=g.u0, q=geoAt(g,u0); const Fg=(gasP(sh,q.s)-PATM)*sh.Arod, ks=sh.kw/(g.MR0*g.MR0); sh.ks=ks;
  let Fpre=coil?(W/q.mr-Fg)-ks*q.s:W-sh.kw*u0-Fg*g.MR0;
  if(Fpre<0){Fpre=0; if(coil){const sNeed=(W/q.mr-Fg)/ks; let lo=0,hi=g.trav*1.1; for(let k=0;k<40;k++){const m=(lo+hi)/2; if(geoAt(g,m).s<sNeed)lo=m; else hi=m;} u0=(lo+hi)/2;} else u0=(W-Fg*g.MR0)/sh.kw;}
  return {a,sh,g,coil,x:x[i],y:y[i],sg:y[i]>0?1:-1,u0,Fpre,mu:car.mu[a],kt:car.kt,ct:1.2*Math.sqrt(car.kt*car.mu[a])*0.1,d0:(a?Wr:Wf)/2/car.kt,
   arb:(o.arbOff&&o.arbOff[a]?0:car.arb[a])*sh.kw, leaf:(car.leaf||[0,0])[a],
   zw:0,zwd:0,u:u0,ud:0,Fs:0,Ft:0,r:0,rd:0,air:false,airT:0,Fsh:0,q,J:0,Fy:0,
   w:0,kd:0,ad:0,Fl:0,Fyt:0,Fxb:0,Fyb:0,Td:0,Tb:0,abs:1,grip:0,alpha:0,kappa:0,vslip:0,lean:0,Fz0:(a?Wr:Wf)/2,Iw:0.55*0.6*car.mu[a]*car.rt*car.rt+0.3,flat:false,dmg:0,why:{arm:0,top:0,rim:0},rimHit:false,dRim:(car.sw||0.1)*0.85,kt0:car.kt};});
 const axles=[0,1].map(a=>({solid:car.axle[a]==='solid',m:2*car.mu[a],I:2*car.mu[a]*Math.pow((a?car.tr:car.tf)/2,2)*0.75,z:0,zd:0,p:0,pd:0,t:(a?car.tr:car.tf)}));
 Object.assign(sv,{geo,steer:0,vx:0,vy:0,r:0,psi:0,Yoff:0,delta:0,ctl:{vt:0,brake:0,thr:0,steer:0},crash:null,rims:0,Izz:0.25*car.m*car.wb*car.wb,shocks,C,axles,ms,Iyy,Ixx,z:0,zd:0,th:0,thd:0,ph:0,phd:0,acc:0,road:null,live:0,liveT:0,airAll:0,events:[]});
 return sv;
}
function setRoad(sv,road){sv.road=road;sv.X=0;for(const c of sv.C){c.rPrev=null;}}
function simStep(sv,dt){
 const car=sv.car, C=sv.C;
 sv.t+=dt;
 // road input under each tyre
 if(sv.road&&sv.road.kind==='rig'){sv.rigT+=dt;const T=40, f=0.5*Math.pow(50,(sv.rigT%T)/T); sv.rigF=f; sv.rigPh=(sv.rigPh||0)+6.283*f*dt;
  const a=Math.min(0.02*(sv.rigAmp||1),0.12*(sv.rigAmp||1)/(6.283*f)), sg=RIG[sv.rig]||RIG.heave;
  for(let i=0;i<4;i++){const r=a*sg[i]*Math.sin(sv.rigPh);C[i].rd=(r-C[i].r)/dt;C[i].r=r;}}
 else if(sv.road){sv.X+=(sv.vx*Math.cos(sv.psi)-sv.vy*Math.sin(sv.psi))*dt; const rd=sv.road;
  for(let i=0;i<4;i++){const c=C[i], r=roadEnv(i&1?rd.R:rd.L,rd.N,sv.X+c.x,car.rt); c.rd=c.rPrev==null?0:(r-c.rPrev)/dt; c.rPrev=r; c.r=r;}}
 // wheel positions from the axles
 for(let a=0;a<2;a++){const A=sv.axles[a]; if(A.solid){for(const i of [2*a,2*a+1]){const c=C[i];c.zw=A.z-c.y*A.p;c.zwd=A.zd-c.y*A.pd;}}}
 // suspension
 for(let i=0;i<4;i++){const c=C[i], zb=sv.z-c.x*sv.th-c.y*sv.ph, zbd=sv.zd-c.x*sv.thd-c.y*sv.phd;
  c.u=c.u0+c.zw-zb; c.ud=c.zwd-zbd;}
 // lateral tyre forces (steady cornering share by axle, split by tyre load) and anti-dive / anti-squat shares
 const dF=-car.m*sv.ax*car.h/car.wb;     // load moved to the front axle (braking positive)
 const rig=sv.road&&sv.road.kind==='rig';
 if(!rig&&sv.free){driver(sv,dt); for(const c of C)tyreStep(sv,c,dt);}
 else if(!rig)rigTyres(sv,dt);
 for(const c of C){c.Fy=rig?0:c.Fyb;}
 for(let i=0;i<4;i++){const c=C[i], sh=c.sh, q=geoAt(c.g,c.u); c.q=q; const mr=q.mr;
  const o=C[i^1], Farb=c.arb*(c.u-o.u);
  const Flf=c.leaf?c.leaf*Math.tanh(c.ud/0.004):0;            // leaf interleaf friction
  sh.wind=sv.road&&sv.road.kind!=='rig'?sv.V:0; const ne=sh.ev.length; c.Fsh=shockStep(sh,q.s,mr*c.ud,dt,sv.t);
  for(let e=ne;e<sh.ev.length;e++){const E=sh.ev[e], big=car.trav[0]>0.2; if(E.k==='bottom'){const vf=big?4:1.6, d=Math.max(0,E.a/vf-0.5); c.dmg+=d; c.why.arm+=d;}
   if(E.k==='top'){const v=E.a*1.2, vt=big?3:1.2; if(v>vt){const d=0.035*v/vt; c.dmg+=d; c.why.top+=d;}}}
  const Fsp=c.coil?mr*Math.max(0,c.Fpre+sh.ks*q.s):Math.max(0,c.Fpre+sh.kw*c.u);   // coil spring on the shock (rate at the wheel changes with the motion ratio) or a wheel-rate spring
  // linkage forces: the lateral tyre force acts through the instant centre (jacking); braking and drive forces through the side-view links (anti-dive, anti-squat)
  let J=-c.Fy*c.sg*q.j, an=car.anti[c.a]||0;
  if(!rig)J+=(c.a===0?-1:1)*(c.Fxb||0)*an*car.h/car.wb;
  c.lean=c.g.solid?sv.axles[c.a].p:(c.sg*q.cam+sv.ph);
  c.J=J; c.Fs=Fsp+Farb+Flf+mr*c.Fsh+J;
  // tyre: spring and a little damping, only while touching
  const d=c.d0+c.r-c.zw; let Ft=0; if(d>0)Ft=Math.max(0,c.kt*d+c.ct*(c.rd-c.zwd));
  // the sidewall bottoms out: the rim hits the road (a bang, a pinch flat if hard, and damage)
  const xr=d-c.dRim; if(xr>0){Ft+=c.kt0*12*xr+c.kt0*0.05*Math.max(0,c.rd-c.zwd);
   if(!c.rimHit){const vi=Math.max(0,c.rd-c.zwd); if(vi>0.4){sv.events.push({t:sv.t,k:'rim',c:i,a:Math.min(2,vi/2)});sv.rims++;}} c.rimHit=true;
   if(xr>(car.trav[0]>0.2?0.045:0.018)&&!c.flat){c.flat=true;c.kt=c.kt0*0.3;c.dRim=c.d0*0.6+0.01;sv.events.push({t:sv.t,k:'flat',c:i,a:1});sv.dmgMsg=sv.dmgMsg||('pinch flat on the '+['front left','front right','rear left','rear right'][i]+' tyre');}
   {const lim=car.trav[0]>0.2?0.07:0.035; if(xr>lim){const d=dt*40*(xr-lim)/0.01; c.dmg+=d; c.why.rim+=d;}}}
  else if(xr<-0.004)c.rimHit=false;
  if(Ft<=0&&!c.air){c.air=true;c.airT=0;} else if(Ft>0&&c.air){if(c.airT>0.06)sv.events.push({t:sv.t,k:'land',c:i,a:Math.min(2,Math.abs(c.zwd-c.rd)/2)});c.air=false;}
  if(c.air)c.airT+=dt; c.Ft=Ft;}
 // body
 let Fz=-sv.ms*G, Mth=-sv.ms*sv.ax*car.h, Mph=sv.ms*sv.ay*car.h;
 for(const c of C){Fz+=c.Fs;Mth+=-c.x*c.Fs;Mph+=-c.y*c.Fs;}
 const zdd=Fz/sv.ms; sv.acc=zdd+G*0;   // vertical acceleration of the body centre
 sv.zd+=zdd*dt; sv.thd+=Mth/sv.Iyy*dt; sv.phd+=Mph/sv.Ixx*dt;
 sv.z+=sv.zd*dt; sv.th+=sv.thd*dt; sv.ph+=sv.phd*dt;
 // planar motion: tyre forces, drag, yaw
 if(!rig&&!sv.free){sv.X+=0;}
 if(!rig&&sv.free){let Fx=0,Fy=0,Mz=0; for(const c of C){Fx+=c.Fxb;Fy+=c.Fyb;Mz+=c.x*c.Fyb-c.y*c.Fxb;}
  const drag=0.5*1.2*(car.cda||0.7)*sv.vx*Math.abs(sv.vx); Fx-=drag;
  sv.ax=Fx/car.m; sv.ay=-Fy/car.m;      // ay > 0 = acceleration to the left (body rolls to the right)
  sv.vx+=(Fx/car.m+sv.r*sv.vy)*dt; sv.vy+=(Fy/car.m-sv.r*sv.vx)*dt; sv.r+=Mz/sv.Izz*dt;
  if(sv.vx<0.05&&(sv.ctl.brake||sv.crash||sv.ctl.vt<0.3)){sv.vx=Math.max(0,sv.vx);sv.vy*=0.99;sv.r*=0.99;}
  sv.psi+=sv.r*dt; sv.Yoff+=(sv.vx*Math.sin(sv.psi)+sv.vy*Math.cos(sv.psi))*dt; sv.V=sv.vx;
  // damage: hard metal-to-metal bottoming, rim strikes and very hard landings bend parts; enough of it and the run ends
  if(Math.abs(sv.acc)>(car.trav[0]>0.2?16:9)*G)for(const c of C){c.dmg+=dt*30;c.why.arm+=dt*30;}
  for(let i=0;i<4;i++){const c=C[i]; if(c.dmg>=1&&!sv.crash){const nm=['front left','front right','rear left','rear right'][i];
   const w=c.why, part=w.top>=w.arm&&w.top>=w.rim?'shock top mount torn out':w.rim>=w.arm?'wheel rim and tyre destroyed':(c.g.solid?'axle housing bent':'lower arm bent');
   sv.crash={c:i,msg:`${nm} ${part}`+(sv.dmgMsg?`; ${sv.dmgMsg}`:'')}; sv.events.push({t:sv.t,k:'crash',c:i,a:1.5});
   c.sh.pvC.cls*=0.2;c.sh.pvR.cls*=0.2;}}}
 // unsprung
 for(let a=0;a<2;a++){const A=sv.axles[a], c0=C[2*a], c1=C[2*a+1];
  if(A.solid){const F0=c0.Ft-c0.Fs, F1=c1.Ft-c1.Fs; A.zd+=((F0+F1)/A.m-G)*dt; A.pd+=(-c0.y*F0-c1.y*F1)/A.I*dt; A.z+=A.zd*dt; A.p+=A.pd*dt;}
  else for(const c of [c0,c1]){c.zwd+=((c.Ft-c.Fs)/c.mu-G)*dt; c.zw+=c.zwd*dt;}}
 // electronic compression valve (Live Valve): firms up while airborne and just after landing
 if(car.live&&!sv.liveOff){const air=C.every(c=>c.air&&c.airT>0.04); if(air)sv.liveT=0.45; else sv.liveT=Math.max(0,sv.liveT-dt);
  const want=sv.liveT>0?1:(sv.ax<-4?1:0); if(want!==sv.live){sv.live=want;sv.events.push({t:sv.t,k:'live',c:-1,a:1});}
  for(const sh of sv.shocks)sh.live=sv.live;}
}
function launch(sv,V){sv.vx=V;sv.V=V;sv.ctl.vt=V;for(const c of sv.C){c.w=V/(sv.car.rt*0.97);c.kd=0;c.ad=0;}}
// settle at rest so the run starts in equilibrium
function settle(sv){const V=sv.V;sv.V=0;sv.ctl.vt=0;sv.ctl.brake=1;for(let k=0;k<12000;k++)simStep(sv,1/4000);sv.ctl.brake=0;sv.vx=sv.vy=sv.r=0;sv.V=V;launch(sv,V);for(const sh of sv.shocks){sh.ev.length=0;sh.T=30;}sv.events.length=0;}
if(typeof module!=='undefined')module.exports={launch,tyreStep,TYRE,buildGeo,geoAt,geoPt,SUSP,BODY,tune,clickMul,CARS,LAYOUTS,TYPES,ROADS,isBypass,buildShock,staticForce,shockStep,solveDp,gasP,needleA,coverage,buildRoad,roadH,roadEnv,createSim,setRoad,simStep,settle,viscOf};
