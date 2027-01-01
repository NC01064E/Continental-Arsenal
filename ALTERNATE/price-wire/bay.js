// The city you ride through after the hotel: how the way runs, what drives on it, who comes out of which side street, where a blade may be drawn, and how it sounds. Everything here is plain math; bay-draw.js draws it, ride.js has the rules, moto.js the machine.
// All of it is made up: no street, no bridge, no sign is a real one. Feet and seconds; x right, y up, z ahead, and the way always goes on toward larger z. People drive on the left, so slow lanes are on the left.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, near = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt)), TAU = Math.PI * 2, turnTo = a => Math.atan2(Math.sin(a), Math.cos(a)), len = a => Math.hypot(a[0], a[1], a[2]);
  const dice = seed => { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  /* ---------- the way ---------- */
  const LONG = 21500, YARD = { from: 18560, to: 21250, back: 20260, turn: 960 }, TUNNEL = [9360, 11980], SPAN = [12900, 16300], LANE = [0, 1500], CROSS = [1500, 2460], FORK = [16200, 17000];
  /* Corners of the line in the middle of the road; the corners are rounded below. */
  const LINE = [[-600, 0], [300, 0], [560, 24], [860, -12], [1180, 10], [1460, 0], [2500, 0], [3000, 20], [3900, 60], [4700, 300], [5600, 180], [6500, -120], [7400, 60], [8300, 380], [9200, 300], [10200, -60], [11200, -200], [12000, 60], [12800, 160], [14500, 130], [16200, 170], [17000, 40], [17620, -60], [18200, -60], [23400, -60]];
  const HIGH = [[-600, 0], [2920, 0], [3900, 48], [6000, 48], [6600, 64], [7100, 64], [7800, 48], [9000, 44], [9900, 12], [11500, 12], [13250, 88], [16100, 88], [17760, 2], [23400, 2]];
  const WIDE = [[-600, 14], [1380, 14], [1520, 44], [2440, 44], [2600, 30], [2900, 28], [3100, 22], [3780, 22], [4000, 27], [9200, 27], [9380, 25], [11960, 25], [12200, 28], [16150, 28], [16480, 22], [16900, 22], [17080, 34], [18280, 34], [18440, 22], [18580, 22], [18700, 72], [21080, 72], [21240, 15], [23400, 15]];
  const STEP = 10, Z0 = -600, COUNT = 2401, read = (l, z) => { let i = 0; while (i < l.length - 2 && z > l[i + 1][0]) i++; return mix(l[i][1], l[i + 1][1], clamp((z - l[i][0]) / (l[i + 1][0] - l[i][0]))); };
  /** A line with its corners rounded: each place is the mean of what lies around it. */
  function rounded(l, soft) { const raw = Float64Array.from({ length: COUNT }, (_, i) => read(l, Z0 + i * STEP)), out = new Float64Array(COUNT); for (let i = 0; i < COUNT; i++) { const s = soft(Z0 + i * STEP) / STEP, r = Math.ceil(s * 3.2); let a = 0, w = 0; for (let k = -r; k <= r; k++) { const g = Math.exp(-k * k / (2 * s * s)); a += raw[clamp(i + k, 0, COUNT - 1)] * g; w += g; } out[i] = a / w; } return out; }
  const slope = a => { const o = new Float64Array(COUNT); for (let i = 0; i < COUNT; i++) o[i] = (a[Math.min(COUNT - 1, i + 1)] - a[Math.max(0, i - 1)]) / (2 * STEP); return o; };
  const X = rounded(LINE, z => mix(46, 175, smooth(1500, 3400, z)) * mix(1, .55, smooth(17500, 18300, z))), X1 = slope(X), X2 = slope(X1), Y = rounded(HIGH, () => 105), Y1 = slope(Y), W = rounded(WIDE, z => z < 1500 || z > 18350 ? 14 : 34), at = (a, z) => { const f = clamp((z - Z0) / STEP, 0, COUNT - 1.001), i = f | 0; return a[i] + (a[i + 1] - a[i]) * (f - i); };
  const mid = z => at(X, z), wide = z => at(W, z), deck = z => at(Y, z);
  /** How the way lies at a place: { mid, yaw, bend, climb, wide, wet }. Under a roof it is hardly wet. */
  const way = z => { const d = at(X1, z); return { mid: at(X, z), yaw: Math.atan(d), bend: at(X2, z) / (1 + d * d) ** 1.5, climb: at(Y1, z), wide: at(W, z), wet: wet(z) }; };
  /** Where the sky is open, 0 to 1. */
  const open = z => (1 - smooth(TUNNEL[0] - 20, TUNNEL[0] + 40, z) * (1 - smooth(TUNNEL[1] - 40, TUNNEL[1] + 20, z))) * (1 - smooth(YARD.from - 20, YARD.from + 40, z)), wet = z => mix(.35, 1, open(z));
  /** The road the others stay on, where you leave it: how far to the right of yours, and how high. */
  const fork = z => 210 * smooth(FORK[0], FORK[1], z), mainY = z => deck(z) + 46 * smooth(16760, 17600, z);
  /** The ground: the road as wide as it is and a little more, and the city or the water below. */
  const height = (x, z) => Math.abs(x - mid(z)) < wide(z) + 20 ? deck(z) : z > 12300 && z < 16900 ? -14 : 0;
  const kind = () => 'rock';
  const STRETCHES = [
    { id: 'lane', name: 'Lantern Lane', from: -90, to: 1500, say: 'Narrow and wet. Find out how it leans.' }, { id: 'crossing', name: 'The Umbrella Crossing', from: 1500, to: 2560, say: 'All lights are red for everybody but you.' }, { id: 'climb', name: 'The Climb', from: 2560, to: 3900, say: 'Keep between the cars. They keep to their lanes.' },
    { id: 'high', name: 'The High Road', from: 3900, to: 9360, say: 'Between the towers, over the trains.' }, { id: 'tunnel', name: 'The Long Light', from: 9360, to: 11980, say: 'Under the hill. Everything you hear comes twice.' }, { id: 'span', name: 'The Harbor Span', from: 11980, to: 16300, say: 'Nothing to hide behind but the traffic.' },
    { id: 'docks', name: 'The Docks', from: 16300, to: 18500, say: 'The others drive on. You do not.' }, { id: 'yard', name: 'The Sleeping Yard', from: 18500, to: 21250, say: 'Two hundred trains, turned down for the night.' }, { id: 'wash', name: 'The Washing Hall', from: 21250, to: 22500, say: 'Through the water, and gone.' }];

  /* ---------- where they come from ---------- */
  /* Alleys, feeder roads, bays in the tunnel wall, gaps between the containers: the rail is open there. side: -1 left. long: how much of the edge is open. */
  const MOUTHS = [[640, -1], [800, 1], [1010, -1], [1240, 1], [4760, -1, 180], [5900, 1, 180], [7000, -1, 180], [8300, 1, 180], [10080, -1, 110], [10760, 1, 110], [11420, -1, 110], [17120, -1], [17330, 1], [17540, -1], [17780, 1], [18020, -1]].map(([z, side, long = 24]) => ({ z, side, long }));
  /** Where somebody new begins: out of an opening ahead of you, or from behind, where only your mirrors see them. In the yard: out of the next aisle but one, behind a train. */
  function arrive(h, d, best = false, men = [], kind = 'rider') {
    const taken = (x, z) => men.some(m => !m.down && m.h && Math.hypot(m.h.x - x, m.h.z - z) < 26); if (h.z > YARD.from - 60) { const side = d() < .5 ? -1 : 1, z = Math.max(YARD.from + 190, h.z + (best ? 150 : d() < .5 ? 130 : -130)); return { x: mid(z) + side * ROWS.aisle, z, yaw: 0, v: Math.max(20, z > h.z ? h.v - 8 : h.v + 16), side: 0 }; }
    /* whoever has a blade in the hand comes up from behind: you hear the engine and see the lamp in your mirror before anything else */ if (kind === 'blade') for (let i = 0; i < 6; i++) { const z = Math.max(20, h.z - 118 - d() * 40 - i * 14), W1 = way(z), x = W1.mid + (d() < .5 ? -1 : 1) * W1.wide * .55; if (!taken(x, z)) return { x, z, yaw: W1.yaw, v: h.v + 32, side: 0 }; }
    const l = MOUTHS.filter(m => m.z - h.z > 50 + h.v * .8 && m.z - h.z < 190 + h.v * 1.3), m = l.length && d() < .72 ? l[Math.floor(d() * l.length)] : null; if (m) { const alley = m.long < 60, z = m.z - (alley ? 0 : m.long * .86), W1 = way(z), x = W1.mid + m.side * (W1.wide + (alley ? 15 : 9)); if (!taken(x, z)) return { x, z, yaw: W1.yaw - m.side * (alley ? .85 : .05), v: alley ? 12 : Math.max(40, h.v - 6), side: m.side }; }
    for (let i = 0; ; i++) { const z = Math.max(40, h.z - mix(130, 220, d()) - i * 16), W1 = way(z), x = W1.mid + mix(-.7, .7, d()) * (W1.wide - 3); if (i > 5 || !taken(x, z)) return { x, z, yaw: W1.yaw, v: h.v + 24, side: 0 }; }
  }
  /** How fast this part of the way wants to be ridden, as a share of the machine's own fast pace: slowly through the lane, on and on over the bridge. */
  const PACES = [[-600, .60], [1400, .60], [1700, .84], [2500, .88], [3400, 1.04], [5000, 1.14], [15600, 1.16], [16700, .88], [18300, .84], [18700, .84], [23400, .84]], pace = z => read(PACES, z);
  /** The free ways between the rows of trains, from the middle of the hall; null anywhere else. */
  const aisles = z => z > YARD.from + 60 && z < YARD.to - 40 ? AISLES : null;
  /** A blade is only for where there is ground on both sides: never up on the High Road, in the tunnel or on the bridge. */
  const steel = h => !(h.z > 2900 && h.z < 16650);

  /* ---------- the trains in the yard ---------- */
  /* Four rows, between them aisles wide enough for two machines. Every row is the same again after 320 feet, and the hall after 960, so the yard can be as long as the last duel needs. Each row glides, about as fast as somebody walks. */
  const ROWS = { at: [-51, -17, 17, 51], aisle: 34, half: 4.9, high: 12.6, long: 198, every: 320, speed: [5.5, -4.2, 6.4, -5], shift: [40, 210, 120, 300] }, AISLES = [-62, -34, 0, 34, 62];
  /** The trains near a place at a moment: { x, z, row, n }. */
  function trains(t, z, r = 520) { const l = []; for (const [i, x] of ROWS.at.entries()) { const s = ROWS.shift[i] + ROWS.speed[i] * t; for (let n = Math.floor((z - r - s) / ROWS.every); n <= (z + r - s) / ROWS.every; n++) { const c = s + n * ROWS.every; if (c - ROWS.long / 2 > YARD.from + 70 && c + ROWS.long / 2 < YARD.to - 60 && Math.abs(c - z) < r + ROWS.long / 2) l.push({ x: mid(c) + x, z: c, row: i, n: ((n % 3) + 3) % 3 }); } } return l; }

  /* ---------- the traffic ---------- */
  /* half the width, half the length, how high */
  const CARS = [{ is: 'box', hx: 2.45, hz: 5.6, high: 6.1 }, { is: 'sedan', hx: 2.95, hz: 7.6, high: 4.7 }, { is: 'hatch', hx: 2.8, hz: 6.5, high: 5.0 }, { is: 'truck', hx: 3.7, hz: 13.5, high: 10.8 }, { is: 'cab', hx: 2.9, hz: 7.4, high: 5.0 }], LANES = [-.72, -.24, .24, .72], PACE = [50, 55, 60, 66], ZONE = [2620, 17500];
  function traffic(seed, many) { const d = dice(seed * 977 + 3), l = []; for (let i = 0; i < many; i++) l.push({ id: i, z: 0, off: 0, lane: 0, x: 0, y: 0, yaw: 0, v: 0, want: 0, kind: 0, seed: d(), coat: 0, gone: true, hazard: 0, shy: 0, brake: 0, born: 0, roll: 0 }); l.d = d; return l; }
  /** Puts a car at a place in a lane, if there is room. */
  function enter(c, l, z, t) { const lane = Math.floor(l.d() * 4), k = l.d(); if (l.some(o => o !== c && !o.gone && o.lane === lane && Math.abs(o.z - z) < 88)) return false; c.kind = k < .24 ? 0 : k < .50 ? 1 : k < .72 ? 2 : k < .86 && lane < 2 ? 3 : 4; Object.assign(c, { lane, z, off: LANES[lane] * wide(z), v: PACE[lane], want: PACE[lane] * mix(.92, 1.08, l.d()) * (c.kind === 3 ? .92 : 1), coat: Math.floor(l.d() * 6), gone: false, hazard: 0, shy: 0, brake: 0, born: t, seed: l.d(), hurt: null }); return true; }
  /** One moment of what drives and glides here by itself, and what it does to you when you touch it. */
  function tick(dt, job, { say, wounded }) {
    const R = job.ride, h = R.h, L = R.land, t = job.t, l = R.cars ??= traffic(h.seed ?? 1, 15), boxes = L.moving, loud = job.men.some(m => !m.down && m.token) || t - (R.fired ?? -9) < 1.5; if (R.shots !== R.shotsWere) { R.shotsWere = R.shots; R.fired = t; } let n = 0; const box = q => { boxes[n] ??= {}; Object.assign(boxes[n++], q); };
    if (h.z < ZONE[1] + 500) for (const c of l) {
      if (c.gone || c.z < h.z - 340 || c.z > ZONE[1] || c.z > h.z + 2300) { c.gone = true; if (h.z > 700 && h.z < 15300) { const z = h.z < 1700 ? mix(ZONE[0], ZONE[0] + 1500, l.d()) : Math.max(ZONE[0] + 20, h.z + mix(1050, 1750, l.d())); if (z < 16000) enter(c, l, z, t); } if (c.gone) continue; }
      // they keep their lane and their distance; somebody shoots: the warning lights go on and they ease off. Your horn: they give you a little more room
      let ahead = 1e9, slow = 0; for (const o of l) if (o !== c && !o.gone && o.lane === c.lane && o.z > c.z && o.z - c.z < ahead) { ahead = o.z - c.z - CARS[o.kind].hz - CARS[c.kind].hz; slow = o.v; } const dy = h.z - c.z; if (dy > 0 && Math.abs(h.x - c.x) < 4.5 && dy < ahead) { ahead = dy - CARS[c.kind].hz - 3; slow = h.v; } const near1 = Math.abs(h.z - c.z) < 230; c.hazard = loud && near1 || c.hurt?.tires.some(q => q?.low > .03) ? 3 : Math.max(0, c.hazard - dt); c.shy = Math.max(0, c.shy - dt); let want = c.want - (c.hazard > 0 ? 9 : 0) + (c.shy > 0 ? 8 : 0); if (ahead < 70) want = Math.min(want, slow - (ahead < 26 ? 8 : 0)); const v0 = c.v; c.v = Math.max(0, c.v + clamp(want - c.v, -22 * dt, 7 * dt)); c.brake = near(c.brake, c.v < v0 - .5 * dt && want < c.v - 1 ? 1 : 0, 8, dt);
      const W1 = way(c.z), off = LANES[c.lane] * W1.wide + (c.shy > 0 ? Math.sign(LANES[c.lane]) * 2.2 : 0) + fork(c.z); c.off = near(c.off, off, 1.6, dt); if (c.z > FORK[0]) c.off = near(c.off, off, 6, dt); const s = (at(X1, c.z) + (fork(c.z + 5) - fork(c.z - 5)) / 10); c.z += c.v * dt / Math.sqrt(1 + s * s); c.x = mid(c.z) + c.off; c.yaw = Math.atan(s); c.y = c.z > FORK[0] ? mainY(c.z) : deck(c.z); c.climb = at(Y1, c.z); c.roll = (c.roll + c.v * dt / 1.05) % TAU;
      const K = CARS[c.kind]; if (Math.abs(c.z - h.z) < 700) box({ x: c.x, z: c.z, yaw: c.yaw, hx: K.hx, hz: K.hz, y0: c.y - 1, y1: c.y + K.high, v: c.v, off: c.off, is: 'metal', car: c, rows: false });
    } else l.length = 0;
    if (h.z > YARD.from - 700) for (const q of trains(t, h.z, 560)) box({ x: q.x, z: q.z, yaw: 0, hx: ROWS.half, hz: ROWS.long / 2, y0: 0, y1: ROWS.high + 2, v: ROWS.speed[q.row], off: q.x - mid(q.z), is: 'metal', car: null, rows: true }); boxes.length = n;
    // nobody left the yard yet, and its end is near: everything goes back by one turn of the hall, which looks the same there
    R.slid = 0; const left = job.wave < job.waves || job.men.some(m => !m.down); if (h.z > YARD.back && left && !job.done) { const by = -YARD.turn, move = q => { q.z += by; }; R.slid = by; move(h); for (const m of job.men) { if (m.faded) continue; if (m.h && m.h !== h) move(m.h); if (m.doll) for (const p of m.doll.p) p[2] += by; m.at = [m.at[0], m.at[1], m.at[2] + by]; for (const p of [m.chest, m.headAt, m.muzzle]) if (p) p[2] += by; } for (const q of R.loose) if (!job.men.some(m => m.h === q)) move(q); R.turns = (R.turns ?? 0) + 1; }
    // what you ran into
    for (const q of h.hits.splice(0)) { say('bump', { on: q.is, hard: q.hard, side: q.side, at: [q.x, h.y + 1.6, q.z], by: null }); if (q.is !== 'rail' && q.side === 0) R.shaken = t; if (q.hard > 9) wounded('leg', Math.min(24, 3 + q.hard * .42), null, null); } for (const m of job.men) if (m.h?.hits?.length) { const q = m.h.hits.at(-1); m.h.hits.length = 0; say('bump', { on: q.is, hard: q.hard, side: q.side, at: [q.x, m.h.y + 1.6, q.z], by: m.id }); }
    const r = job.map.rooms[0]; r.open = open(h.z); r.echo = mix(1, .25, r.open);
  }
  /** Your horn: whoever drives in front of you moves over a little. */
  const horn = R => { let n = 0; for (const c of R.cars ?? []) if (!c.gone && c.z > R.h.z && c.z - R.h.z < 260 && Math.abs(c.x - R.h.x) < 14) { c.shy = 3; n++; } return n; };

  /* ---------- rails and walls, for a round that goes past ---------- */
  const edgeHigh = z => z < LANE[1] - 60 ? 26 : z < 2900 ? 0 : z < 3000 ? 3.2 : z > TUNNEL[0] && z < TUNNEL[1] ? 18 : z > YARD.from ? 38 : z > 17080 && z < 18450 ? 17 : 3.2;
  /** Where a line meets the edge of the road: { far, is, face }, or null. */
  function edge(from, d, most) { const out = s => { const z = from[2] + d[2] * s, x = from[0] + d[0] * s; return Math.abs(x - mid(z)) - wide(z) - .8; }; if (out(0) > 0) return null; for (let s = 0; s < Math.min(most, 420); s += 9) { if (out(s + 9) < 0) continue; let a = s, b = s + 9; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (out(m) < 0) a = m; else b = m; } const z = from[2] + d[2] * b, y = from[1] + d[1] * b, side = Math.sign(from[0] + d[0] * b - mid(z)); if (b > most || y > deck(z) + edgeHigh(z) || MOUTHS.some(m => m.side === side && z > m.z - m.long && z < m.z + 14)) return null; const yaw = way(z).yaw; return { far: b, is: z > 2900 && edgeHigh(z) < 4 ? 'metal' : 'stone', face: [-side * Math.cos(yaw), 0, side * Math.sin(yaw)], out: false }; } return null; }

  /* ---------- who comes, and when ---------- */
  /* at: feet along the way. h: the helicopter, before all others. r: riders with a pistol. b: riders with a blade. best: the last one. */
  const WAVES = {
    quiet: [{ at: 330, r: 1, b: 1 }, { at: 4150, r: 2 }, { at: 9500, r: 2 }, { at: 13000, h: 1 }, { at: 16850, r: 1, b: 1 }, { at: 18720, r: 1, best: 1 }],
    open: [{ at: 330, r: 1, b: 2 }, { at: 1650, r: 2 }, { at: 4150, r: 4 }, { at: 6700, r: 3 }, { at: 9500, r: 4 }, { at: 13000, r: 2, h: 1 }, { at: 16850, r: 1, b: 2 }, { at: 18720, r: 1, b: 1, best: 1 }],
    worldwide: [{ at: 330, r: 1, b: 2 }, { at: 1650, r: 3, b: 1 }, { at: 4150, r: 5 }, { at: 6700, r: 5 }, { at: 9500, r: 4 }, { at: 13000, r: 3, h: 1 }, { at: 16850, r: 2, b: 2 }, { at: 18720, r: 2, b: 1, best: 1 }] };
  /** How many at once, how many shoot at once, and how long they show it before they do. */
  /* tough: light armor under the cloth. often, pause: how gladly somebody with a blade comes close, and how long nobody does after that: the last one, the others. */
  const FAIR = { quiet: { crew: 1, most: 2, shooters: 1, tell: 1.25, wide: 1.7, rest: [2.4, 3.8], blades: 1, burst: [1, 1], tough: 1, often: .8, pause: [6, 9] }, open: { crew: 2, most: 4, shooters: 2, tell: .85, wide: .72, rest: [.8, 1.5], blades: 1, burst: [1, 2], tough: 1.15, often: .95, pause: [4.5, 5.5] }, worldwide: { crew: 2, most: 5, shooters: 3, tell: .70, wide: .53, rest: [.7, 1.4], blades: 1, burst: [2, 3], tough: 1.25, often: 1, pause: [3.5, 4] } };
  const calls = { come: ['There! The white one!', 'It is them. Go.', 'Close the road!'], aim: ['Steady…', 'Now!', 'I have them!', 'Hold it level!'], blade: ['Beside you!', 'My turn.', 'Closer!'], cross: ['Over! Go over!', 'Cut in front!'], load: ['Empty!', 'Reloading!'], split: ['Take the left!', 'I have the right!', 'Both sides!'], less: ['One is down!', 'Leave the bike!', 'Stay on them!'], hit: ['Ah!', 'I am hit!'], best: ['Only the two of us now.', 'You ride well. So do I.'], enough: ['Enough. I am going home.', 'Not in this rain!', 'Let it go!'] };
  const names = [['Ren', 'Sora', 'Kei', 'Haru'], ['Nagi', 'Michi', 'Aoi', 'Yuki']];

  /* ---------- how it sounds ---------- */
  /** Rain on the street, the city far off, and a slow piece for the ride: plucked strings over a low pulse. It was written for this game, note by note, below. */
  function voices(Din) {
    if (Din.PLACES.bay) return; const { dice: D, sift, even, blank, sidesOf } = Din.kit, BEAT = .625, BARS = 12;
    /* D, E flat, G, A, B flat. [beat, step in the scale, how loud], for three phrases of four bars; the last one answers the first an octave lower. */
    const SCALE = [0, 1, 5, 7, 8], hz = n => 73.42 * 2 ** ((Math.floor(n / 5) * 12 + SCALE[((n % 5) + 5) % 5]) / 12), TUNE = [[0, 13, .8], [1.5, 12, .5], [2, 10, .7], [5, 11, .6], [6.5, 10, .5], [7, 8, .7], [8, 13, .7], [9.5, 14, .5], [10, 13, .7], [13, 10, .8], [15, 8, .4], [16, 15, .8], [17.5, 14, .5], [18, 13, .7], [20.5, 11, .5], [21, 12, .7], [24, 10, .8], [26, 8, .5], [27, 7, .5], [28, 8, .8], [32, 8, .8], [33.5, 7, .5], [34, 5, .7], [37, 6, .6], [38.5, 5, .5], [39, 3, .7], [40, 8, .6], [42, 10, .5], [44, 5, .9]], LOW = [0, 0, 3, 3, 0, 0, 2, 2, 0, 0, 3, 0];
    Din.LOOPS['night ride'] = { *make(c) {
      const secs = BEAT * 4 * BARS, b = blank(c, secs, 24000), rate = b.sampleRate, n = b.length, S = sidesOf(b), r = D(4021), put = (i, v, side) => { const k = ((i % n) + n) % n; S[0][k] += v * Math.cos(side * 1.5708); if (S[1]) S[1][k] += v * Math.sin(side * 1.5708); };
      /* a string: noise that goes round and round and loses its edge */ const pluck = (when, f, loud, side, soft = .5, long = 2.6) => { const L = Math.max(2, Math.round(rate / f)), s = new Float32Array(L), at0 = Math.round(when * rate); let last = 0; for (let i = 0; i < L; i++) { const v = r() * 2 - 1; s[i] = last = last * soft + v * (1 - soft); } const N = Math.round(long * rate), keep = .9965 ** (220 / f); for (let i = 0; i < N; i++) { const k = i % L, y = s[k]; s[k] = (y * .5 + s[(k + 1) % L] * .5) * keep; put(at0 + i, y * loud * Math.min(1, i / 30) * Math.min(1, (N - i) / 900), side); } };
      for (const [i, [t, s, l]] of TUNE.entries()) { pluck(t * BEAT, hz(s), l * .62, .36 + .28 * r(), .45); if (i % 3 === 0) pluck(t * BEAT + .012, hz(s - 5), l * .22, .6, .7); yield; } for (const [i, [t, s, l]] of TUNE.entries()) if (i % 2 === 0) { pluck(t * BEAT + BEAT * .75, hz(s), l * .16, .8, .75, 1.6); pluck(t * BEAT + BEAT * 1.5, hz(s), l * .08, .2, .85, 1.2); yield; }
      for (let bar = 0; bar < BARS; bar++) { const f = hz(LOW[bar] - 5); for (const [q, l] of [[0, 1], [1.5, .5], [2, .75], [3.25, .45]]) { const a = Math.round((bar * 4 + q) * BEAT * rate), N = Math.round(.55 * rate); for (let i = 0; i < N; i++) { const t = i / rate, e = Math.min(1, t * 90) * Math.exp(-t * 6.5); put(a + i, l * .34 * e * (Math.sin(TAU * f * t) + .28 * Math.sin(TAU * f * 2 * t)), .5); } } yield; for (let q = 0; q < 8; q++) { const a = Math.round((bar * 4 + q * .5) * BEAT * rate), N = Math.round(.05 * rate), g = (q % 2 ? .055 : .025) * (.8 + .4 * r()); let y = 0; for (let i = 0; i < N; i++) { const v = r() * 2 - 1; y = v - y * .6; put(a + i, y * g * Math.exp(-i / rate * 70), .5 + (q % 4 - 1.5) * .12); } } if (bar % 2 === 0) { const a = Math.round(bar * 4 * BEAT * rate), N = Math.round(.4 * rate); let p = 0; for (let i = 0; i < N; i++) { const t = i / rate; p += TAU * (44 + 70 * Math.exp(-t * 26)) / rate; put(a + i, .5 * Math.sin(p) * Math.exp(-t * 9), .5); } } yield; }
      for (const x of S) { sift(x, rate, 'high', 34, .7); yield; } return even(b, .1); }, hz: 9000 };
    Din.PLACES.bay = { beds: [{ name: 'rain street', level: .17 }, { name: 'low', level: .22 }, { name: 'night ride', level: .20 }], now: [] }; Din.ROOMS.bay = { secs: 1.9, top: 2300, end: 420, taps: [[.045, .5], [.11, .4], [.23, .3]], level: .30, open: true };
  }

  /* how high above the road it keeps: beside the railing on the bridge, over the cranes at the docks; and where the roof begins that it can't follow under */
  const heli = { high: z => mix(16, 46, smooth(16050, 16700, z)), till: YARD.from - 240 };
  const place = { id: 'bay', heli, name: 'Low Cloud', place: 'Out of the garage, into the rain', say: 'A white courier machine, four miles of wet road, and everybody who was not in the hotel. It ends among the sleeping trains.', LONG, mid, wide, deck, lane: mid, way, open, STRETCHES, height, kind, things: () => ({ list: [], logs: [] }), walls: () => [], posts: () => [], WAVES, FAIR, calls, names, best: 'blade', lastly: 'The one who sent the others', freely: 'Nobody left. The washing hall is ahead.', arrive, steel, pace, aisles, tick, horn, edge, trains, WIND: [2, 0, -3], look: (x, z) => [height(x, z), 0, 0], dust: () => [.34, .37, .42], voices, light: () => ({ sun: [0, 1, 0], sunC: [.5, .5, .55], skyC: [.1, .11, .14] }), menu: [[2.6, 13, 3.6, 2.4], [.7, 10.5, 3.2, 2.6], [-2.5, 11, 5.0, 2.4]], start: { x: 0, z: 14, yaw: 0 }, end: { x: mid(21460), z: 21460 } };
  const core = { place, pace, aisles, PACES, LONG, YARD, TUNNEL, SPAN, FORK, MOUTHS, ROWS, CARS, LANES, trains, fork, mainY, deck, mid, wide, way, open, wet, edgeHigh, dice };
  if (typeof module === 'object') module.exports = core; root.Bay = core;
})(globalThis);
