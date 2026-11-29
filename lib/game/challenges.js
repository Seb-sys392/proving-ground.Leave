// Challenge list shared by the challenges page and the challenge runner. The objective logic runs in the world controller.
export const CHALLENGES = [
  { id: 'drag400', medals: [12.6, 11.9, 11.45], kind: 'car', car: 'gt3', title: 'Quarter mile', vehicle: 'Porsche 911 GT3', place: 'Air force base runway', better: 'min', unit: 's', fmt: (v) => v.toFixed(3) + ' s',
    blurb: 'Standing start over 402 m. Launch control is you: too much throttle and the rears spin, too little and you bog.' },
  { id: 'jump', medals: [12, 25, 40], kind: 'car', car: 'tt', title: 'Desert jump', vehicle: 'Trophy Truck', place: 'Desert jumps', better: 'max', unit: 'm', fmt: (v) => v.toFixed(1) + ' m',
    blurb: '90 seconds on the jumps. The longest landed jump counts. 33 inches of rear travel will save you, mostly.' },
  { id: 'bikejump', medals: [10, 17, 22], kind: 'bike', ride: 'ktm450', title: 'Motocross jump', vehicle: 'KTM 450 four-stroke', place: 'Desert jumps', better: 'max', unit: 'm', fmt: (v) => v.toFixed(1) + ' m',
    blurb: '90 seconds on the desert jumps. Hit the face at speed and keep the throttle on; land harder than 9 m/s and the jump does not count.' },
  { id: 'wheelie', medals: [80, 300, 800], kind: 'bike', ride: 'r1', title: 'Longest wheelie', vehicle: 'Yamaha YZF-R1', place: 'Air force base runway', better: 'max', unit: 'm', fmt: (v) => Math.round(v) + ' m',
    blurb: 'Wheelie control off. Hold the front up with the throttle; the balance point is about 63°. Loop it and the run does not count.' },
  { id: 'bikevmax', medals: [260, 290, 305], kind: 'bike', ride: 'r1', title: 'Runway top speed', vehicle: 'Yamaha YZF-R1', place: 'Air force base runway', better: 'max', unit: 'km/h', fmt: (v) => Math.round(v) + ' km/h',
    blurb: '3.2 km of runway. Short-shift and the front stays down; tuck in and drag falls. Stay on the asphalt.' },
  { id: 'stagevy', medals: [110, 92, 80], kind: 'car', car: 'vy', title: 'Gravel stage', vehicle: 'Holden VY Berlina wagon', place: 'Gravel stage, 1.7 km', better: 'min', unit: 's', fmt: (v) => v.toFixed(2) + ' s',
    blurb: 'A family wagon on loose gravel. Brake in a straight line, let the rear step out a little, and pass all eight split markers.' },
  { id: 'enduro', medals: [115, 95, 82], kind: 'bike', ride: 'ktm450', title: 'Enduro stage', vehicle: 'KTM 450 four-stroke', place: 'Gravel stage, 1.7 km', better: 'min', unit: 's', fmt: (v) => v.toFixed(2) + ' s',
    blurb: 'Same stage, two wheels. The front washes out if you brake while leaned over. A fall costs about 3 s to pick the bike up.' },
  { id: 'landspit', medals: [500, 750, 900], kind: 'plane', ride: 'spitfire', title: 'Spitfire landing', vehicle: 'Supermarine Spitfire Mk I', place: 'Air force base, short final', better: 'max', unit: 'points', fmt: (v) => Math.round(v) + ' / 1000',
    blurb: 'A tail-dragger with a long nose. Touch down gently near the 150 m mark, on the centre line, and stop on the runway.' },
  { id: 'land737', medals: [500, 750, 900], kind: 'plane', ride: 'b737', title: 'Airliner landing', vehicle: 'Twin-jet airliner', place: 'Air force base, 6 km final', better: 'max', unit: 'points', fmt: (v) => Math.round(v) + ' / 1000',
    blurb: '62 tonnes on a 3° glide path. Manage the energy early: a jet is slow to spool and slow to slow down.' },
  { id: 'climb22', medals: [150, 100, 80], kind: 'plane', ride: 'f22', title: 'Time to 10,000 m', vehicle: 'Raptor-type fighter', place: 'Air force base runway', better: 'min', unit: 's', fmt: (v) => v.toFixed(1) + ' s',
    blurb: 'Two F119s and 157 kN each in reheat. Rotate, accelerate low, then pull up at the right speed. The g limiter and your pilot both have a say.' },
  { id: 'xwind', medals: [450, 700, 880], kind: 'plane', ride: 'b737', title: 'Crosswind landing', vehicle: 'Twin-jet airliner', place: 'Air force base, 20 kn crosswind', better: 'max', unit: 'points', fmt: (v) => Math.round(v) + ' / 1000',
    blurb: 'The same airliner approach with 20 kn of gusting wind from the left. Crab down the approach, de-crab in the flare, land on the centre line.' },
  { id: 'gates', medals: [110, 90, 78], kind: 'plane', ride: 'f18', title: 'Low-level gates', vehicle: 'Hornet-type fighter', place: 'Hills round the base', better: 'min', unit: 's', fmt: (v) => v.toFixed(1) + ' s',
    blurb: 'Twelve gates 55 m above the ground, 1.4 km apart. Fly through them in order. A missed gate adds 10 s; the ground adds a lot more.' },
  { id: 'mach2', medals: [300, 240, 200], kind: 'plane', ride: 'f104', title: 'Mach 2 dash', vehicle: 'Starfighter-type', place: 'In the air, 9,000 m', better: 'min', unit: 's', fmt: (v) => v.toFixed(1) + ' s',
    blurb: 'From Mach 0.8 to Mach 2.0. Light the afterburner, unload the wing and push through the transonic drag rise.' },
];
export const challengeById = (id) => CHALLENGES.find((c) => c.id === id);
// medals: bronze, silver, gold thresholds. Gold times and distances come from test runs of the same physics with a careful (not perfect) pilot.
export const MEDALS = ['bronze', 'silver', 'gold'];
export const MEDAL_COL = { bronze: '#c98a4b', silver: '#c9ced6', gold: '#f2c230' };
export function medalFor(c, score) {
  if (score == null || !c.medals) return null; let m = null;
  c.medals.forEach((t, i) => { if (c.better === 'min' ? score <= t : score >= t) m = MEDALS[i]; });
  return m;
}
export const isBetter = (c, a, b) => (c.better === 'min' ? a < b : a > b);
