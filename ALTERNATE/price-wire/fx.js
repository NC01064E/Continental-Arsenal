// What a shot, a step and a breath leave behind: holes that suit what they are in, chips, splinters, dust that hangs, sparks, muzzle flashes and smoke, empty cases and magazines that bounce and stay, water, and the dust in the air.
// hunt.js says what happened and stage.js calls Fx.draw once a frame. Nearly all of it moves on the graphics chip: a chip or a puff is written once, when it starts, and its whole path is worked out from the clock after that.
// Feet and seconds. Nothing here changes where a round goes or what it does to anybody.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2, G = 32.2;
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dice = seed => { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  /* ---------- the plain math, checked by test/fx.test.mjs ---------- */
  /**
   * What a round does to each material. hole: how its hole is drawn. wide: the crater's radius in inches for a 9 mm; it grows with the cube root of the energy. pale: the color that was inside.
   * dust: its color, how many clouds, how many seconds they hang and how fast they sink. chips: how many, how long in inches, shape (0 lump, 1 splinter, 2 flake, 3 fiber, 4 glass), and color. sparks: how many. skips: how often what is left of the round goes on, whining. on: the sound of it.
   */
  const TAKES = {
    plaster: { hole: 4, wide: .85, pale: [.66, .64, .60], dust: { c: [.60, .58, .54], n: 5, hang: 3.4, sink: .22 }, chips: { n: 15, long: .30, shape: 0, c: [.60, .58, .54] }, sparks: 0, skips: 0, on: 'plaster' },
    stone: { hole: 0, wide: .62, pale: [.52, .50, .46], dust: { c: [.42, .40, .37], n: 4, hang: 2.0, sink: .35 }, chips: { n: 16, long: .32, shape: 0, c: [.40, .38, .35] }, sparks: 7, skips: .30, on: 'stone' },
    marble: { hole: 0, wide: .70, pale: [.74, .73, .70], dust: { c: [.62, .61, .58], n: 4, hang: 2.0, sink: .35 }, chips: { n: 16, long: .36, shape: 2, c: [.62, .61, .58] }, sparks: 5, skips: .28, on: 'stone' },
    brick: { hole: 0, wide: .85, pale: [.36, .15, .10], dust: { c: [.38, .20, .14], n: 5, hang: 2.6, sink: .3 }, chips: { n: 18, long: .34, shape: 0, c: [.34, .15, .10] }, sparks: 3, skips: .12, on: 'stone' },
    tile: { hole: 5, wide: 1.05, pale: [.70, .66, .58], dust: { c: [.58, .56, .52], n: 3, hang: 1.6, sink: .35 }, chips: { n: 17, long: .55, shape: 2, c: [.70, .71, .69] }, sparks: 2, skips: .12, on: 'tile' },
    asphalt: { hole: 6, wide: .60, pale: [.13, .13, .13], dust: { c: [.16, .155, .15], n: 3, hang: 1.4, sink: .4 }, chips: { n: 18, long: .20, shape: 0, c: [.07, .07, .075] }, sparks: 9, skips: .42, on: 'stone' },
    wood: { hole: 1, wide: .46, pale: [.40, .315, .22], dust: { c: [.42, .31, .20], n: 2, hang: 1.5, sink: .15 }, chips: { n: 15, long: 1.05, shape: 1, c: [.54, .36, .19] }, sparks: 0, skips: 0, on: 'wood' },
    metal: { hole: 2, wide: .36, pale: [.62, .62, .64], dust: { c: [.24, .24, .25], n: 1, hang: .7, sink: 0 }, chips: { n: 0, long: .1, shape: 0, c: [.3, .3, .3] }, sparks: 26, skips: .38, on: 'metal' },
    cloth: { hole: 3, wide: .30, pale: [.30, .28, .26], dust: { c: [.34, .31, .28], n: 3, hang: 2.4, sink: .08 }, chips: { n: 9, long: .42, shape: 3, c: [.32, .29, .27] }, sparks: 0, skips: 0, on: 'cloth' },
    paper: { hole: 8, wide: .36, pale: [.74, .71, .64], dust: { c: [.55, .53, .48], n: 1, hang: 1.2, sink: .1 }, chips: { n: 3, long: .6, shape: 5, c: [.72, .69, .62] }, sparks: 0, skips: 0, on: 'cloth' },
    glass: { hole: 7, wide: .60, pale: [.80, .86, .85], dust: { c: [.5, .52, .52], n: 1, hang: .7, sink: .4 }, chips: { n: 20, long: .45, shape: 4, c: [.30, .36, .35] }, sparks: 0, skips: 0, on: 'glass' },
    leaf: { hole: -1, wide: .3, pale: [.1, .2, .06], dust: { c: [.2, .24, .16], n: 1, hang: .8, sink: .2 }, chips: { n: 6, long: 1.3, shape: 5, c: [.06, .15, .045] }, sparks: 0, skips: 0, on: 'cloth' },
    rubber: { hole: 3, wide: .26, pale: [.06, .06, .06], dust: { c: [.10, .10, .10], n: 1, hang: .9, sink: .1 }, chips: { n: 4, long: .2, shape: 0, c: [.03, .03, .03] }, sparks: 0, skips: 0, on: 'cloth' },
    water: { hole: -1, wide: .3, pale: [0, 0, 0], dust: { c: [.5, .52, .54], n: 2, hang: .55, sink: 2.5 }, chips: { n: 0, long: .1, shape: 0, c: [0, 0, 0] }, sparks: 0, skips: .12, on: 'water', drops: 34 },
    /** Rammed earth: a soft crater, and a great deal of dust. */
    earthen: { hole: 4, wide: 1.0, pale: [.58, .38, .24], dust: { c: [.60, .43, .29], n: 5, hang: 2.6, sink: .24 }, chips: { n: 14, long: .30, shape: 0, c: [.52, .33, .21] }, sparks: 0, skips: .04, on: 'plaster' },
  };
  /** What the places are made of, as a round sees it. Painted things are whatever is under the paint. */
  const MADE = { terrazzo: 'marble', plaster: 'plaster', stucco: 'plaster', shutter: 'metal', posters: 'paper', rooms: 'glass', stone: 'stone', wetstone: 'stone', concrete: 'stone', marble: 'marble', darkmarble: 'marble', brick: 'brick', tile: 'tile', asphalt: 'asphalt', wood: 'wood', parquet: 'wood', panel: 'wood', brass: 'metal', steel: 'metal', chrome: 'metal', carpaint: 'metal', velvet: 'cloth', cloth: 'cloth', carpet: 'cloth', burlap: 'cloth', leather: 'cloth', paper: 'paper', bottle: 'glass', lamp: 'glass', neon: 'glass', screen: 'glass', leaf: 'leaf', rubber: 'rubber', water: 'water', wax: 'plaster', tadelakt: 'plaster', gebs: 'plaster', pise: 'earthen', earth: 'earthen', zellige: 'tile', cedar: 'wood', reed: 'wood', canvas: 'cloth', rug: 'cloth', board: 'stone', hinoki: 'wood', washi: 'paper', raked: 'earthen', bark: 'wood', rush: 'cloth', boulder: 'stone' };
  const SAID = { stone: 'stone', plaster: 'plaster', wood: 'wood', metal: 'metal', cloth: 'cloth', water: 'water', glass: 'glass', wall: 'plaster', crate: 'wood', desk: 'wood', drum: 'metal', door: 'metal', floor: 'stone', gel: 'cloth' };
  /** What no round gets to: the sky and the far town are pictures. And what lies deeper in a wall than the rest, in feet: a window's room is painted on its glass. */
  const FAR = ['sky', 'city', 'skyline'], DEEP = { rooms: .5 };
  /** What something is made of, from the drawing (m) and from what stops rounds there (is). */
  const kindOf = (m, is) => m === 'paint' || !MADE[m] ? SAID[is] ?? 'plaster' : MADE[m];
  /** The energy of a round in foot-pounds, from its grains and its speed in feet a second. */
  const energyOf = (grains, fps) => grains * fps * fps / 450240;
  /** How much bigger a round's crater is than a 9 mm's. */
  const bite = ftlb => clamp(Math.cbrt(Math.max(ftlb, 20) / 360), .5, 2.3);
  /** How much brighter each color gets where the fresh inside shows. Never more than 6 times, and then all three are held back alike, so dark wood tears pale and not yellow. */
  function paled(pale, was) { const by = pale.map((v, i) => v / Math.max(was[i], .01)), most = Math.min(1, 6 / Math.max(...by)); return by.map(v => Math.max(v * most, .25)); }
  /** Where something thrown is after t seconds in air that slows it by `drag` a second, falling at `g`. The same as in the shaders below. */
  const flown = (at, v, drag, g, t) => { const e = (1 - Math.exp(-drag * t)) / drag; return [at[0] + v[0] * e, at[1] + v[1] * e - g * (t - e) / drag, at[2] + v[2] * e]; };
  /** When it comes down to a height, in seconds, or most when it hasn't by then. */
  function lands(at, v, drag, g, low, most = 6) { if (at[1] <= low) return 0; let a = 0, b = most; if (flown(at, v, drag, g, most)[1] > low) return most; const top = v[1] > 0 ? Math.log(1 + drag * v[1] / g) / drag : 0; a = Math.min(top, most); for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (flown(at, v, drag, g, m)[1] > low) a = m; else b = m; } return (a + b) / 2; }
  /** The shape of a muzzle flash. Long barrels burn more of the powder inside, so less is left to burn outside; a suppressor hides nearly all of it. arms: how many tongues it has, from the slots of what is on the muzzle. long, ball: feet. */
  function flashOf({ kind = 'pistol', inches = kind === 'pistol' ? 4.5 : kind === 'shotgun' ? 18.5 : 16, ftlb = 400, hush = false } = {}) {
    const short = clamp(1.5 - inches / (kind === 'rifle' ? 20 : kind === 'shotgun' ? 26 : 9), .35, 1.4), big = clamp(Math.sqrt(ftlb / 900), .45, 1.7), much = hush ? .10 : clamp(short * big, .3, 1.8); return { long: (kind === 'shotgun' ? 1.5 : kind === 'rifle' ? 1.15 : .75) * much, ball: (kind === 'rifle' ? .30 : .24) * much ** .7, arms: hush ? 0 : kind === 'rifle' || kind === 'smg' ? 5 : kind === 'shotgun' ? 0 : 2, spread: kind === 'rifle' || kind === 'smg' ? .95 : .55, hot: hush ? .25 : 1 };
  }

  /** Where a point [x, y] of a weapon's drawing is, in front of your eye, when it is held as `o` says. The same turn as place() in show.js, which draws it. */
  function onGun(o, [x, y]) { const a = Math.cos(o.yaw), b = Math.sin(o.yaw), c = Math.cos(o.pitch ?? 0), s = Math.sin(o.pitch ?? 0), e = Math.cos(o.roll ?? 0), f = Math.sin(o.roll ?? 0), u = (x - o.mid[0]) * o.s, v = (o.mid[1] - y) * o.s; return [o.pos[0] + (a * e + b * s * f) * u + (b * s * e - a * f) * v, o.pos[1] + c * f * u + c * e * v, o.pos[2] + (a * s * f - b * e) * u + (b * f + a * s * e) * v]; }

  /* how lively a case is on each floor: [how much of its fall it keeps, how much it slides, how it sounds] */
  const FLOOR = { stone: [.46, .72, 'stone'], marble: [.50, .78, 'stone'], brick: [.42, .6, 'stone'], tile: [.50, .8, 'tile'], asphalt: [.36, .5, 'stone'], wood: [.38, .7, 'wood'], metal: [.50, .75, 'metal'], cloth: [.10, .25, 'cloth'], water: [.12, .3, 'water'], plaster: [.40, .6, 'stone'], paper: [.2, .5, 'cloth'], glass: [.45, .7, 'tile'], leaf: [.1, .3, 'cloth'], rubber: [.4, .5, 'cloth'], earthen: [.22, .4, 'cloth'] };
  const turnQ = (q, w, dt) => { const [x, y, z, s] = q, h = dt / 2, a = w[0] * h, b = w[1] * h, c = w[2] * h, o = [x + a * s + b * z - c * y, y + b * s + c * x - a * z, z + c * s + a * y - b * x, s - a * x - b * y - c * z], l = Math.hypot(...o); return o.map(v => v / l); };
  const axisOf = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)];      // where its long side points
  const yawQ = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
  /** One turn that lays x along `ahead` and y nearest to `up`. */
  function lookQ(ahead, up) { const x = unit(ahead), z = unit(cross(x, up)), y = cross(z, x), t = x[0] + y[1] + z[2]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; } const l = Math.hypot(...q); return q.map(v => v / l); }
  /**
   * Moves one loose thing (a case, a magazine) on by dt. b: { at, v, q, spin, half: half its length, r: how thick it is, still }. world: { floorAt(x, z), floor(x, z): a name in FLOOR, meets(from, way, most) }.
   * Gives the strength of a knock in feet a second when it struck something, or 0. It bounces, tips over onto its side, rolls or slides out, and then lies still for good.
   */
  function tumble(b, dt, world) {
    if (b.still) return 0; let hit = 0; const speed = len(b.v); b.v[1] -= G * dt; b.v = b.v.map(x => x * (1 - .12 * dt));
    if (speed > 2.5 && world.meets) { const way = b.v.map(x => x / (len(b.v) || 1)), w = world.meets(b.at, way, len(b.v) * dt + b.half); if (w && Math.abs(w.face[1]) < .5) { const n = w.face, k = dot(b.v, n); if (k < 0) { hit = -k; b.v = add(b.v, n, -k * 1.38).map(x => x * .8); b.spin = b.spin.map(x => -x * .6); } } }
    b.at = add(b.at, b.v, dt); const low = world.floorAt(b.at[0], b.at[2]), ax = axisOf(b.q), stands = b.r + b.half * Math.abs(ax[1]);
    if (b.at[1] - stands <= low && b.v[1] <= 0) {
      const [keeps, slides] = FLOOR[world.floor(b.at[0], b.at[2])] ?? FLOOR.stone, down = -b.v[1]; hit = Math.max(hit, down); b.at[1] = low + stands;
      if (down > 1.9) { b.v = [b.v[0] * slides, down * keeps * (b.bounce ?? 1), b.v[2] * slides]; b.n = (b.n ?? 0) + 1; const s = Math.sin(b.n * 7.7 + b.seed * 40), c = Math.cos(b.n * 5.1 + b.seed * 90); b.v[0] += s * down * .11; b.v[2] += c * down * .11; b.spin = [b.spin[0] * .5 + c * down * 2.6, b.spin[1] * .5 + s * down * 1.8, b.spin[2] * .5 - s * down * 2.6]; }
      else {      // it has stopped bouncing: it tips over, and rolls or slides to a stop
        b.v[1] = 0; hit = down > .8 ? hit : 0; const flat = yawQ(Math.atan2(-ax[2], ax[0])), k = 1 - Math.exp(-dt * 16), s = dot(b.q, flat) + b.q[3] * flat[3] < 0 ? -1 : 1, q = b.q.map((x, i) => mix(x, flat[i] * s, k)), l = Math.hypot(...q); b.q = q.map(x => x / l); b.at[1] = low + b.r + b.half * Math.abs(axisOf(b.q)[1]); const f = Math.exp(-dt * mix(9, b.rolls ? 1.7 : 5, slides)); b.v[0] *= f; b.v[2] *= f; b.spin = [0, b.spin[1] * f, 0]; b.rest = (b.rest ?? 0) + dt; if (Math.hypot(b.v[0], b.v[2]) < .06 && b.rest > .35 && Math.abs(axisOf(b.q)[1]) < .03) { b.still = true; b.q = flat; b.at[1] = low + b.r; }
      }
    }
    if (!b.still && b.v[1] !== 0) b.q = turnQ(b.q, b.spin, dt); return hit;
  }

  /** A poster is drawn as several flat pieces, one over the other. For a hole it is one sheet: { at: on its front, clip: how far the whole sheet goes on each way }, or null if this is no part of one. */
  function sheetOf(boxes, part, face) {
    const p = part?.box?.p; if (!p?.sways || p.m !== 'paper') return null; const l = boxes.filter(b => b.flat && b.p.m === 'paper' && b.p.hangs + '' === p.hangs + ''); if (l.length < 2) return null;
    const n = [0, 1, 2].reduce((a, b) => Math.abs(face[b]) > Math.abs(face[a]) ? b : a), lo = [0, 1, 2].map(k => Math.min(...l.map(b => b.lo[k]))), hi = [0, 1, 2].map(k => Math.max(...l.map(b => b.hi[k]))), at = [...part.at]; at[n] = face[n] > 0 ? hi[n] : lo[n];
    return { at, clip: axes(face).flatMap(w => { const k = [0, 1, 2].reduce((a, c) => Math.abs(w[c]) > Math.abs(w[a]) ? c : a); return w[k] > 0 ? [at[k] - lo[k], hi[k] - at[k]] : [hi[k] - at[k], at[k] - lo[k]]; }) };
  }
  /** What a small thing lands on near a point: the highest flat top there that is not above `under`, or the floor. boxes: from partsOf(). */
  function topOf(boxes, at, under, floorAt, wide = 9) {
    const l = boxes.filter(b => (['box', 'cyl', 'lathe'].includes(b.p.p) || b.p.p === 'extrude' && b.p.along === 'y') && (b.p.p === 'box' || !['bottle', 'glass', 'paper'].includes(b.p.m)) && b.hi[1] <= under && b.hi[0] > at[0] - wide && b.lo[0] < at[0] + wide && b.hi[2] > at[2] - wide && b.lo[2] < at[2] + wide && Math.min(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]) > .25).map(b => ({ lo: b.lo, hi: b.hi, r: b.p.p === 'cyl' || b.p.p === 'lathe' ? (b.hi[0] - b.lo[0]) / 2 : 0 }));
    return (x, z) => { let y = floorAt(x, z); for (const b of l) if (b.hi[1] > y && x > b.lo[0] && x < b.hi[0] && z > b.lo[2] && z < b.hi[2] && (!b.r || Math.hypot(x - b.lo[0] - b.r, z - b.lo[2] - b.r) < b.r)) y = b.hi[1]; return y; };
  }
  /* A cloud right in front of you is left out, or it would fill the view: from how wide it looks (its radius over how far it is) it begins to thin, and where it is gone. A phone's picture is narrow and its points are small, so there it is sooner */
  const CLOSE = [.28, .62], CLOSE2 = [.12, .27], HIDE = [.7, 1.5]; /* the last for smoke somebody hides in, on any screen */
  /**
   * How many points of the picture a cloud of dust or smoke touches: what it costs to draw. The same path and growth as in the shader. q: { kind, at, v, long, size, drag, pull, grow }, t: how old it is, ahead: which way you look, px: how many points a foot is wide at a foot away, close: CLOSE or CLOSE2.
   */
  function veil(q, t, eye, ahead, px, close = CLOSE) {
    if (t < 0 || t >= q.long) return 0; const p = flown(q.at, q.v, Math.max(q.drag, .01), q.pull, t), w = sub(p, eye), far = Math.max(len(w), .1), s = q.size * (1 + q.grow * (1 - Math.exp(-t * (q.kind < .5 ? 4 : 1.6)))), wide = s / far; if (wide >= (q.kind > 1.2 ? HIDE : close)[1] || ahead && dot(w, ahead) < -s) return 0; return 3 * (wide * px) ** 2;
  }
  /** The clouds that somebody goes away under: one where they stand and a ring round it that spreads. at: the floor under them. They are thicker than all (show over 1), so that nothing shows through their middle, and as wide and as lasting as guard.js says that they hide. */
  function hiding(at, small, d) { const n = small ? 4 : 7; return Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * TAU + d() * .6, o = i ? 1 : 0; return { kind: 1.3, at: [at[0] + Math.sin(a) * o * .9, at[1] + (i ? 1.2 + (i % 3) * 1.7 : 3), at[2] + Math.cos(a) * o * .9], v: [Math.sin(a) * 5.4 * o, .7 + .5 * d(), Math.cos(a) * 5.4 * o], long: 4.9 + .4 * d(), size: small ? 2.7 : 2.3, drag: 2.6, pull: -.05, grow: 1.05, show: small ? 3.6 : 3 }; }); }
  /** The most it will still touch from now on: a cloud grows until it is gone. */
  const veilTo = (q, t, ...v) => { let m = 0; for (const k of [.02, .3, .65, .95]) m = Math.max(m, veil(q, t + (q.long - t) * k, ...v)); return m; };
  /** The most points all dust and smoke together may touch, in millions: [as a rule, with more than four people within forty feet]. */
  const AIR = { big: [.70, .36], small: [.30, .18] };
  /** The height of a piece of uneven ground at a point. xs, zs: where its lines run, h: how high it is where they cross. */
  function highOf({ xs, zs, h }) {
    const on = (l, v) => { let a = 0, b = l.length - 1; while (b - a > 1) { const m = a + b >> 1; if (l[m] > v) b = m; else a = m; } return [a, clamp((v - l[a]) / (l[a + 1] - l[a]))]; }, W = xs.length;
    return (x, z) => { const [i, u] = on(xs, x), [j, v] = on(zs, z), q = j * W + i; return mix(mix(h[q], h[q + 1], u), mix(h[q + W], h[q + W + 1], u), v); };
  }
  /** Finds which part of a place is at a point on something solid: { i, m, tint, at: the point moved onto what is drawn, clip: how far its face goes on to each side } or null. */
  function partsOf(map) {
    const CELL = 4, cells = new Map(), key = (a, b) => a * 4096 + b, boxes = (map?.parts ?? []).map((p, i) => {
      let lo, hi, top = null; const grow = (l, r) => { lo = [0, 1, 2].map(k => Math.min(...l.map(q => q[k])) - r); hi = [0, 1, 2].map(k => Math.max(...l.map(q => q[k])) + r); };
      if (p.p === 'pierced') grow([p.at, p.to], 0); else if (p.p === 'relief') { top = highOf(p); grow([[p.xs[0], p.h.reduce((a, b) => Math.min(a, b)), p.zs[0]], [p.xs.at(-1), p.h.reduce((a, b) => Math.max(a, b)), p.zs.at(-1)]], 0); } else if (p.p === 'box' || p.p === 'arch') { if (p.turn) { const c = p.at.map((v, k) => (v + p.to[k]) / 2), h = p.at.map((v, k) => (p.to[k] - v) / 2), s = Math.abs(Math.sin(p.turn)), q = Math.abs(Math.cos(p.turn)); grow([[c[0] - h[0] * q - h[2] * s, p.at[1], c[2] - h[0] * s - h[2] * q], [c[0] + h[0] * q + h[2] * s, p.to[1], c[2] + h[0] * s + h[2] * q]], 0); } else grow([p.at, p.to], 0); } else if (p.p === 'cyl') { const r = Math.max(p.r, p.r1); grow([[p.at[0] - r, p.at[1], p.at[2] - r], [p.at[0] + r, p.at[1] + p.h, p.at[2] + r]], 0); } else if (p.p === 'rod') grow([p.a, p.b], p.r); else if (p.p === 'lathe') { const r = Math.max(...p.prof.map(q => q[0])), y = p.prof.map(q => q[1]); grow([[p.at[0] - r, p.at[1] + Math.min(...y), p.at[2] - r], [p.at[0] + r, p.at[1] + Math.max(...y), p.at[2] + r]], 0); } else if (p.q) grow(p.q, .01); else if (p.p === 'extrude') { const u = p.poly.map(q => q[0]), v = p.poly.map(q => q[1]), a = [Math.min(...u), Math.min(...v)], b = [Math.max(...u), Math.max(...v)], pick = (l, e) => p.along === 'y' ? [l[0], e, l[1]] : p.along === 'z' ? [l[0], l[1], e] : [e, l[1], l[0]]; grow([pick(a, p.from), pick(b, p.to)], 0); } else if (p.p === 'vault') grow([[p.x0, p.y, p.z0], [p.x1, p.y + p.rise, p.z1]], .3); else if (p.p === 'leaf') grow([[p.at[0] - p.r, p.at[1], p.at[2] - p.r], [p.at[0] + p.r, p.at[1] + p.h, p.at[2] + p.r]], 0); else return null;
      return { i, p, lo, hi, top, flat: p.p === 'box' && !p.turn || ['quad', 'pierced', 'relief'].includes(p.p) };
    }).filter(Boolean);
    for (const b of boxes) { if (b.p.p === 'sign' || FAR.includes(b.p.m)) continue; const e = DEEP[b.p.m] ?? .34, a0 = Math.floor((b.lo[0] - e) / CELL), a1 = Math.floor((b.hi[0] + e) / CELL), c0 = Math.floor((b.lo[2] - e) / CELL), c1 = Math.floor((b.hi[2] + e) / CELL); for (let a = a0; a <= a1; a++) for (let c = c0; c <= c1; c++) { const k = key(a, c); (cells.get(k) ?? cells.set(k, []).get(k)).push(b); } }
    function at(p, face) {
      const n = [0, 1, 2].reduce((a, b) => Math.abs(face[b]) > Math.abs(face[a]) ? b : a), s = Math.sign(face[n]) || 1, l = cells.get(key(Math.floor(p[0] / CELL), Math.floor(p[2] / CELL))) ?? []; let best = null, top = -Infinity;
      for (const b of l) { if (b.p.m === 'water' && face[1] < .5) continue; let out = false; for (let k = 0; k < 3; k++) if (k !== n && (p[k] < b.lo[k] - .01 || p[k] > b.hi[k] + .01)) out = true; if (out || b.p.p === 'pierced' && n !== 1 && b.p.holes.some(q => p[2 - n] > q[0] && p[2 - n] < q[2] && p[1] > q[1] && p[1] < q[3])) continue; const d = (s > 0 ? (b.top && n === 1 ? b.top(p[0], p[2]) : b.hi[n]) - p[n] : p[n] - b.lo[n]); if (d < -(DEEP[b.p.m] ?? .32) || d > .34) continue; const score = d - (b.flat ? 0 : b.p.m === 'paper' ? .2 : .06) + (b.p.m === 'water' ? .02 : 0); if (score > top) { top = score; best = { b, d }; } }
      if (!best) return null; const { b, d } = best, o = [...p]; if (b.flat) o[n] += s * d; const [u, v] = axes(face), side = w => { const k = [0, 1, 2].reduce((a, c) => Math.abs(w[c]) > Math.abs(w[a]) ? c : a), g = Math.sign(w[k]), e = b.p.p === 'quad' ? .01 : 0; if (!b.flat) return [9, 9]; let dn = o[k] - b.lo[k] - e, up = b.hi[k] - o[k] - e; if (b.p.p === 'pierced' && n !== 1) for (const q of b.p.holes) { const j = 2 - n, [c, a0, a1, h, h0, h1] = k === 1 ? [o[1], q[1], q[3], o[j], q[0], q[2]] : [o[j], q[0], q[2], o[1], q[1], q[3]]; if (h < h0 || h > h1) continue; if (a1 <= c) dn = Math.min(dn, c - a1); if (a0 >= c) up = Math.min(up, a0 - c); } return g > 0 ? [dn, up] : [up, dn]; };
      return { i: b.i, m: b.p.p === 'relief' ? 'asphalt' : b.p.m, tint: b.p.tint, at: o, clip: [...side(u), ...side(v)], long: b.flat ? [0, 1, 2].reduce((a, c) => b.hi[c] - b.lo[c] > b.hi[a] - b.lo[a] ? c : a) : 1, box: b };
    }
    return { at, boxes };
  }
  /** The two directions a hole's picture runs along on a face: across, and up. The shader works them out the same way. */
  const axes = n => { const s = Math.abs(n[1]) > .9 ? [1, 0, 0] : unit([n[2], 0, -n[0]]); return [s, cross(n, s)]; };

  /* How each kind of thing that can move does so. turn: how fast it swings (0: as a weight on a string of its length), damp: how soon it comes to rest, most and tops: how far its loose end goes, in parts of its length and in feet, takes: how easily it is pushed, twist: how much it turns while it swings, least: when it counts as still */
  const GIVES = {
    cloth: { turn: 5.2, damp: .19, most: .15, tops: .8, takes: 1, twist: .10, least: .006 }, hang: { turn: 0, damp: .075, most: .20, tops: .7, takes: .8, twist: .7, least: .006 },
    leaf: { turn: 8.5, damp: .12, most: .22, tops: .6, takes: 1.2, twist: .25, least: .006 }, paper: { turn: 12, damp: .24, most: .35, tops: .22, takes: 1.2, twist: .5, least: .004 }, rattle: { turn: 82, damp: .045, most: .02, tops: .02, takes: .9, twist: 0, least: .0008 },
  };
  /**
   * Everything in a place that can move a little, each as a damped spring: curtains, coats, lanterns, leaves, posters, wall grilles.
   * list: sways.list of the stage's mesh, [{ is, at, reach, parts }]. boxOf(part): { lo, hi, lit }: where a part is, and whether it shines (a lamp's light stays where it is, so lamps swing very little).
   * passes(), blast() and walks() push things. frame(dt, eye, most) gives what is moving, [[index, x, z, twist], ...]: x and z are how far the loose end is from where it hangs at rest, in feet, twist is in radians about the upright through its point. The list and its rows are used again in the next frame.
   */
  function stirring(list, boxOf, solids = []) {
    const things = list.map((s, i) => { const layers = s.is === 'paper' && s.parts.length > 1, k = layers ? { ...GIVES.paper, twist: 0 } : GIVES[s.is] ?? GIVES.hang, lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; let lit = false; for (const p of s.parts) { const b = boxOf(p); if (!b) continue; lit ||= !!b.lit; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], b.lo[a]); hi[a] = Math.max(hi[a], b.hi[a]); } } if (lo[0] > hi[0]) for (let a = 0; a < 3; a++) lo[a] = hi[a] = s.at[a]; const long = Math.max(s.reach, .3), w = k.turn || Math.sqrt(32.2 / Math.max(long, .7)); const free = Math.min(long * k.most, k.tops), top = lit ? Math.min(long * .04, .11) : free, mid = lo.map((v, a) => (v + hi[a]) / 2); return { i, k, lo, hi, mid, round: Math.sqrt(lo.reduce((q, v, a) => q + (hi[a] - v) ** 2, 0)) / 2 + 1.8, w, top, ease: k.takes * top / free, x: 0, z: 0, a: 0, vx: 0, vz: 0, va: 0, side: i % 2 ? 1 : -1, on: false, big: 0, at: s.at, reach: s.reach, whole: s.is === 'hang', slides: s.is === 'slide', firm: s.is === 'rattle' || s.is === 'leaf' || s.reach < .05, layers, words: !!s.words, room: roomBy(lo, hi, solids) }; }), awake = [], rows = [], out = [];
    const cells = new Map(), key = (x, z) => x * 4096 + z; for (const o of things) for (let x = Math.floor((o.lo[0] - 2.4) / 6); x <= Math.floor((o.hi[0] + 2.4) / 6); x++) for (let z = Math.floor((o.lo[2] - 2.4) / 6); z <= Math.floor((o.hi[2] + 2.4) / 6); z++) { const q = key(x, z), l = cells.get(q); if (l) l.push(o); else cells.set(q, [o]); }
    const off1 = (a, b, v) => v < a ? a - v : v > b ? v - b : 0, away = (o, x, y, z) => { const a = off1(o.lo[0], o.hi[0], x), b = off1(o.lo[1], o.hi[1], y), c = off1(o.lo[2], o.hi[2], z); return Math.sqrt(a * a + b * b + c * c); };
    /** hard: how fast its loose end leaves, in feet a second. A sheet of several layers never twists: its layers would bend through each other. And what has words painted on it stays: the stage draws words by themselves, where they are at rest, so the sheet would swing in front of them. */
    const push = (o, x, z, hard) => { if (o.words) return; const v = hard * o.ease; o.vx += x * v; o.vz += z * v; o.va += o.side * v * o.k.twist; if (!o.on) { o.on = true; awake.push(o); } };
    return {
      things, get awake() { return awake.length; },
      /** A round goes by, or through. */
      passes(from, way, far, ftlb = 360) {
        const k = bite(ftlb); for (const o of things) {
          const [mx, my, mz] = o.mid, u = mx - from[0], v = my - from[1], q0 = mz - from[2], s = clamp(u * way[0] + v * way[1] + q0 * way[2], 0, far), e0 = u - way[0] * s, e1 = v - way[1] * s, e2 = q0 - way[2] * s; if (e0 * e0 + e1 * e1 + e2 * e2 > o.round * o.round) continue;      // nowhere near
          let a = Math.max(0, s - o.round), b = Math.min(far, s + o.round); const d = t => away(o, from[0] + way[0] * t, from[1] + way[1] * t, from[2] + way[2] * t); for (let n = 0; n < 12; n++) { const m = (b - a) / 3; if (d(a + m) <= d(b - m)) b -= m; else a += m; } const t = (a + b) / 2, off = d(t); if (off > 1.8) continue;
          if (off < .05) push(o, way[0], way[2], 2.6 * k); else { const x = mx - from[0] - way[0] * t, z = mz - from[2] - way[2] * t, l = Math.sqrt(x * x + z * z) || 1, q = 1.1 * k * (1 - off / 1.8) ** 2; push(o, x / l * .6 + way[0] * .5, z / l * .6 + way[2] * .5, q); }
        }
      },
      /** The push of air from a muzzle. hard: 1 for a rifle. */
      blast(at, way, hard) { for (const o of things) { const d = away(o, at[0], at[1], at[2]); if (d > 7) continue; const x = o.mid[0] - at[0], y = o.mid[1] - at[1], z = o.mid[2] - at[2], l = Math.sqrt(x * x + y * y + z * z) || 1, q = 5 * hard * (.3 + .7 * Math.max(0, (x * way[0] + y * way[1] + z * way[2]) / l)) / (1 + d * d * .6); if (q > .05) push(o, x / l, z / l, q); } },
      /** Somebody goes by at a run. x, z: where, low: the floor, vx, vz: how fast. */
      walks(x, z, low, vx, vz, dt) { const fast = Math.hypot(vx, vz); if (fast < 4 || fast > 40) return; for (const o of cells.get(key(Math.floor(x / 6), Math.floor(z / 6))) ?? []) { if (o.lo[1] > low + 7 || o.hi[1] < low - .2) continue; const d = away(o, x, clamp(low + 3, o.lo[1], o.hi[1]), z); if (d < 2.2) push(o, vx / fast, vz / fast, (fast - 3) * 1.1 * (1 - d / 2.2) * dt); } },
      frame(dt, eye, most = 16) {
        for (let n = awake.length - 1; n >= 0; n--) {
          const o = awake[n], { w, k } = o; if (dt > 0) { const g = k.damp * w, q = w * Math.sqrt(1 - k.damp ** 2), e = Math.exp(-g * dt), c = Math.cos(q * dt) * e, s = Math.sin(q * dt) * e / q; for (const [p, v] of PAIRS) { const x = o[p], u = o[v]; o[p] = x * c + (u + g * x) * s; o[v] = u * c - (x * w * w + g * u) * s; } }
          o.big = Math.sqrt(o.x * o.x + o.z * o.z + (o.vx * o.vx + o.vz * o.vz) / w / w + (o.a * o.a + o.va * o.va / w / w) * .09); if (o.big < k.least) { o.x = o.z = o.a = o.vx = o.vz = o.va = 0; o.on = false; awake[n] = awake[awake.length - 1]; awake.pop(); } else o.far = eye ? away(o, eye[0], eye[1], eye[2]) + 4 : 4;
        }
        if (awake.length > most) awake.sort((a, b) => b.big / b.far - a.big / a.far); out.length = 0;
        for (const o of awake) { if (out.length >= most) break; const l = Math.sqrt(o.x * o.x + o.z * o.z), s = l > 1e-9 ? o.top * Math.tanh(l / o.top) / l : 0, r = rows[out.length] ??= [0, 0, 0, 0]; r[0] = o.i; r[1] = o.x * s; r[2] = o.z * s; r[3] = o.k.twist ? (o.top < .12 ? .08 : .5) * Math.tanh(o.a) : 0; if (o.room) held(o, r); out.push(r); } return out;
      },
    };
  }
  /** The same list, with words: true on what has something painted on it. The stage's own list leaves painted words out, because it draws them by themselves. */
  function worded(list, parts) { const on = new Set(parts.filter(p => p.p === 'sign' && p.sways).map(p => p.sways + p.hangs)); return list.map(s => ({ ...s, words: on.has(s.is + s.at) || s.is === 'gate' || s.is === 'slide' /* a leaf of a gate goes when the way opens, and not for a round, and a door that slides by itself likewise */ })); }
  /** How far a hanging thing can go before it meets something solid: [toward -x, +x, -z, +z], or null when nothing is near. solids: boxes that don't move. */
  function roomBy(lo, hi, solids) {
    const room = [9, 9, 9, 9], at = (k, f) => lo[k] + (hi[k] - lo[k]) * f;
    for (const b of solids) { if (b.hi[1] < lo[1] || b.lo[1] > hi[1] || b.hi[0] < lo[0] - 1 || b.lo[0] > hi[0] + 1 || b.hi[2] < lo[2] - 1 || b.lo[2] > hi[2] + 1) continue;
      for (const k of [0, 2]) { const j = 2 - k; if (![.15, .5, .85].some(f => at(1, f) > b.lo[1] && at(1, f) < b.hi[1]) || ![.2, .5, .8].some(f => at(j, f) > b.lo[j] && at(j, f) < b.hi[j])) continue; const a = lo[k] - b.hi[k], c = b.lo[k] - hi[k]; if (a > -.3 && a < 1 && b.lo[k] < lo[k] - .02) room[k] = Math.min(room[k], Math.max(a, 0)); if (c > -.3 && c < 1 && b.hi[k] > hi[k] + .02) room[k + 1] = Math.min(room[k + 1], Math.max(c, 0)); } }
    return room.some(v => v < 9) ? Object.assign(room, { wide: Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 2 }) : null;
  }
  /** Keeps a row out of what is behind the thing: flat on a wall it slaps back off it and hardly slides along it, with a little room it stops there. */
  function held(o, r) {
    const q = o.room; for (const [n, k] of [[1, 0], [2, 2]]) { const flat = q[k] < .06 || q[k + 1] < .06; if (r[n] < 0 && -r[n] > q[k]) r[n] = q[k] < .06 ? Math.min(-r[n] * .8, q[k + 1]) : -q[k]; else if (r[n] > 0 && r[n] > q[k + 1]) r[n] = q[k + 1] < .06 ? -Math.min(r[n] * .8, q[k]) : q[k + 1]; if (flat) { r[3 - n] *= .12; const most = Math.abs(r[n]) / Math.max(q.wide, .1); r[3] = clamp(r[3], -most, most); } }
  }
  /** How far a point of a hanging thing is from where it is at rest, when the thing is as a row of frame() says: [x, z]. The same sum as in the stage's shader. */
  function moved(o, r, p) { if (o.slides) return [r[1], r[2]]; const w = o.firm ? 0 : clamp(Math.abs(p[1] - o.at[1]) / o.reach), a = r[3] * (o.whole ? 1 : w), c = Math.cos(a), s = Math.sin(a), x = p[0] - o.at[0], z = p[2] - o.at[2]; return [c * x + s * z - x + r[1] * w, c * z - s * x - z + r[2] * w]; }
  const NIL = [0, 0], NONE = [], PAIRS = [['x', 'vx'], ['z', 'vz'], ['a', 'va']];

  /* ---------- blood ---------- */
  /** Its color where it lies thick, and what it never stays on. The stains: three spatters, two mists, drops that fell, a row flung off a blade, a pool, and what runs down a wall. */
  const BLOOD = [.062, .0036, .0030], SHEDS = new Set(['water', 'leaf']), STAIN = { spatter: 0, mist: 3, drip: 5, cast: 6, pool: 7, run: 8 };
  /** Follows a clot of drops through the air, a few hundredths of a second at a time, until it meets something: { at, face, box, v: how it came in, t: after how long, far: how far it flew }, or null. */
  function carried(from, v, meets, { drag = 1.3, most = 1.5, step = .04 } = {}) {
    let at = [...from], u = [...v], t = 0, far = 0; const e = Math.exp(-drag * step), f = (1 - e) / drag;
    while (t < most) { const to = flown(at, u, drag, G, step), w = sub(to, at), l = len(w); if (l > 1e-6) { const way = w.map(x => x / l), m = meets(at, way, l + .02); if (m && m.far <= l + .02) return { at: add(at, way, m.far), face: m.face, box: m.box, v: u, t: t + step * m.far / l, far: far + m.far }; } at = to; far += l; u = [u[0] * e, u[1] * e - G * f, u[2] * e]; t += step; }
    return null;
  }
  /**
   * The clots one wound throws. ftlb: the round's energy, out: it went through, cut: the way a blade went, [side, up, ahead], or true for a thrust. d: dice.
   * Each: v [side, up, ahead] in feet a second, kind, R: how wide it lands right here, opens: how much wider for every foot flown, much: how thick, main: the one that went on with the round.
   */
  function spray({ ftlb = 360, out = true, cut = null, much = 1 } = {}, d) {
    const l = [], r = () => d() * 2 - 1, k = bite(ftlb), put = (kind, v, R, opens, m, main = false) => l.push({ kind, v, R, opens, much: m * much, main }), any = () => STAIN.spatter + Math.floor(d() * 3), fine = () => STAIN.mist + Math.floor(d() * 2);
    if (cut) { if (Array.isArray(cut)) { for (let i = 0; i < 2; i++) { const s = 15 + 8 * d(); put(STAIN.cast, [cut[0] * s + r() * 2, cut[1] * s + 2 + r() * 2, cut[2] * s + 5 + 6 * d()], .42 + .3 * d(), .04, .9); } for (let i = 0; i < 2; i++) put(i ? fine() : any(), [cut[0] * 7 + r() * 4, cut[1] * 7 + r() * 3, 7 + 5 * d()], .15, .06, .8, !i); } else put(fine(), [r() * 3, r() * 3, -6 - 3 * d()], .13, .07, .7); }
    else {
      for (let i = 0; i < (k > 1.25 ? 2 : 1); i++) put(fine(), [r() * 3.5, r() * 3, -7 - 5 * d()], .15 * k ** .7, .09, .6);
      if (out) { put(any(), [r() * 1.6, 1 + r() * 1.6, 32 + 12 * d()], .20 * k ** .7, .13, 1, true); for (let i = 0, n = 2 + Math.round(1.6 * k); i < n; i++) put(d() < .55 ? any() : fine(), [r() * 8.5, r() * 7, 13 + 15 * d()], (.10 + .12 * d()) * k ** .5, .07, .85); }
    }
    for (let i = 0, n = 2 + Math.floor(d() * 3); i < n; i++) put(STAIN.drip, [r() * 1.7, r() * 1.2, r() * 1.7], .040 + .055 * d() ** 2, 0, 1); return l;
  }
  /** How a clot lies when it comes in at a slant: long: how many times longer than wide, turn: which way, in a face's own directions (axes). */
  function slant(v, face) { const w = unit(v), n = Math.abs(dot(w, face)), [s, u] = axes(face), x = dot(w, s), y = dot(w, u); return { long: 1 / Math.max(n, .28), turn: Math.hypot(x, y) < .05 ? 0 : Math.atan2(y, x) }; }
  /**
   * The shapes of eight stains, four beside each other in two rows, each n points wide. Two numbers a point: how far inside the edge it lies (.5 of 1: on it), and how thick the blood is there. The pool's first number falls from its middle to its rim, so it can grow.
   * A drop is long the way it flew, x, and drops far from the middle of a spatter point away from it.
   */
  const RIM = .02;
  function shapes(n, seed = 31) {
    const W = n * 4, px = new Uint8Array(W * n * 4), d = dice(seed), r = () => d() * 2 - 1, S = n * (.5 - RIM);
    const drop = (k, x, y, a, b, turn = 0, thick = 1) => { const X = (k % 4 + .5) * n + x * S, Y = (Math.floor(k / 4) + .5) * n + y * S, A2 = Math.max(a * S, .55), B2 = Math.max(b * S, .55), c = Math.cos(turn), s = Math.sin(turn), R = Math.max(A2, B2) + 7, x0 = Math.max(Math.floor(X - R), k % 4 * n), x1 = Math.min(Math.ceil(X + R), (k % 4 + 1) * n - 1), y0 = Math.max(Math.floor(Y - R), Math.floor(k / 4) * n), y1 = Math.min(Math.ceil(Y + R), (Math.floor(k / 4) + 1) * n - 1);
      for (let q = y0; q <= y1; q++) for (let p = x0; p <= x1; p++) { const u = p + .5 - X, v = q + .5 - Y, e = Math.hypot((u * c + v * s) / A2, (v * c - u * s) / B2), f = .5 + (1 - e) * Math.min(A2, B2) / 12, i = (q * W + p) * 2; if (f <= 0) continue; px[i] = Math.max(px[i], clamp(f) * 255); if (e < 1) px[i + 1] = Math.max(px[i + 1], clamp(Math.sqrt(1 - e * e) * thick) * 255); } };
    for (let k = 0; k < 3; k++) {        // spatters: a torn blot with spines, and a few hundred drops thrown out from it, small ones farthest
      const off = [r() * .1, r() * .1]; for (let i = 0; i < 7; i++) drop(k, off[0] + r() * .07, off[1] + r() * .07, .06 + .07 * d(), .05 + .05 * d(), d() * 3); for (let i = 0, m = 26 + k * 6; i < m; i++) { const a = d() * TAU, L = .12 + .36 * d() ** 2.2, b = .012 + .026 * d(), o = r() * .25; for (let s = .1; s < 1; s += .05 + .16 * d()) { const w = b * (1 - s) ** .6 * (.45 + .9 * d()), q = L * s * 1.25, e = a + o * s + r() * .05; if (d() < .16 + .3 * s) continue; drop(k, off[0] + Math.cos(e) * q, off[1] + Math.sin(e) * q, w * (1.1 + 1.6 * d()), w, a + o * s, .45 + .55 * d()); } }
      for (let i = 0; i < 300; i++) { const a = d() * TAU, q = .16 + .80 * d() ** (.75 + k * .2), b = (.0035 + .026 * d() ** 4.5) * (1.15 - .6 * q), z = 1 + 2.2 * q * d(); if (q + b * z > .98) continue; const x = off[0] * (1 - q) + Math.cos(a) * q, y = off[1] * (1 - q) + Math.sin(a) * q; drop(k, x, y, b * z, b, a, .45 + 14 * b); if (b > .012 && d() < .5) drop(k, x + Math.cos(a) * b * z * 1.5, y + Math.sin(a) * b * z * 1.5, b * .9, b * .3, a, .5); }
    }
    for (let k = 3; k < 5; k++) for (let i = 0; i < 560; i++) { const a = d() * TAU, q = Math.min(.97, Math.abs(r() + r() + r()) / 2.1 + .02 * d()), b = .0028 + .013 * d() ** 6; drop(k, Math.cos(a) * q, Math.sin(a) * q, b * (1 + q * d()), b, a, .35 + 16 * b); }
    { const m = 19; for (let i = 0; i < 9; i++) drop(5, r() * .06, r() * .06, .42 + .07 * d(), .40 + .07 * d(), d() * 3); for (let i = 0; i < m; i++) { const a = (i + r() * .9) / m * TAU, q = .44 + .05 * d(); drop(5, Math.cos(a) * q, Math.sin(a) * q, .035 + .075 * d() ** 2, .020 + .022 * d(), a + r() * .3, .9); if (d() < .5) { const f = .60 + .34 * d(); drop(5, Math.cos(a) * f, Math.sin(a) * f, .018 + .03 * d(), .014 + .014 * d(), a, .9); } } }
    for (let i = 0; i < 17; i++) { const x = -.92 + 1.82 * (i + .5 * d()) / 17, y = r() * .05 + .10 * x * x, b = .010 + .020 * d() ** 2; drop(6, x, y, b * (2 + 1.6 * d()), b, .2 * x, .9); drop(6, x + b * 3.6, y + .2 * x * b * 3, b * 1.4, b * .35, .2 * x, .6); if (d() < .6) drop(6, x + r() * .04, y + r() * .10, b * .9, b * .45, .2 * x, .7); }
    { const w = Array.from({ length: 5 }, (_, i) => [2 + i, (.16 - .022 * i) * (.5 + .5 * d()), d() * TAU]), X = 3.5 * n, Y = 1.5 * n; for (let q = 0; q < n; q++) for (let p = 0; p < n; p++) { const u = (n * 3 + p + .5 - X) / S, v = (n + q + .5 - Y) / S, a = Math.atan2(v, u), R = .74 * (1 + w.reduce((s, [f, m, o]) => s + m * Math.sin(a * f + o), 0)), f = clamp(1 - Math.hypot(u, v) / Math.min(R, .97)), i = ((n + q) * W + n * 3 + p) * 2; px[i] = f * 255; px[i + 1] = Math.min(1, f * 6) * 255; } }
    return px;
  }

  const core = { BLOOD, STAIN, carried, spray, slant, shapes, AIR, CLOSE, CLOSE2, veil, hiding, FAR, TAKES, MADE, SAID, FLOOR, kindOf, energyOf, bite, flown, lands, flashOf, tumble, lookQ, axisOf, partsOf, axes, G, onGun, paled, stirring, worded, moved, topOf, sheetOf }; if (typeof module === 'object') module.exports = core; root.FxCore = core;
  const { Show, Film } = root; if (!Show?.gl) return; const { gl } = Show;

  /* ---------- the programs ---------- */
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;precision highp sampler2DArray;precision highp sampler2DShadow;\n';
  /** What a place without light of its own to look up makes do with (the training rooms): one light for everything, and the shots and gun lights. */
  const PLAIN = `uniform vec3 uEye,uAll,uWayOf;uniform float uPre;uniform vec4 uPA[4],uPC[4];vec3 air(vec3 p){return uAll;}vec3 side(vec3 p){return uWayOf;}vec3 haze(vec3 c,vec3 p){return pow(1.-exp(-max(c,0.)*1.5*uPre),vec3(.8));}void extra(vec3 p,vec3 n,vec3 v,float a,vec3 f0,inout vec3 dif,inout vec3 spe){for(int i=0;i<4;i++){vec3 l=uPA[i].xyz-p;float d2=dot(l,l)+.15;l/=sqrt(d2);vec3 c=uPC[i].rgb/d2;dif+=c*max(dot(n,l)*.85+.15,0.);spe+=c*pow(max(dot(n,(l+v)/max(length(l+v),1e-5)),0.),24.)*f0*2.;}}`;
  /* the path of something light and small: thrown, slowed by the air, falling */
  const PATH = `vec3 path(vec3 a,vec3 v,float d,float g,float t,out vec3 now){float x=exp(-d*t),e=(1.-x)/d;now=v*x;now.y-=g*e;vec3 p=a+v*e;p.y-=g*(t-e)/d;return p;}`, HASH = 'float h1(float n){return fract(sin(n*127.1)*43758.5453);}';
  /* What every fragment ends with. One dot that is no number would spread through the glow until half the picture is black, so none gets out: a power is never taken of less than 0, and what is written stays between 0 and what the picture can hold. */
  const SAFE = 'float sq(float x){return x*x;}vec3 dir(vec3 v){return v/max(length(v),1e-5);}vec4 fit(vec4 c){return vec4(c.r>0.&&c.r<900.?c.r:c.r>=900.?900.:0.,c.g>0.&&c.g<900.?c.g:c.g>=900.?900.:0.,c.b>0.&&c.b<900.?c.b:c.b>=900.?900.:0.,c.a>0.?min(c.a,1.):0.);}';
  const EDGE = `uniform sampler2D uNoise;uniform sampler2D uDepth;uniform vec4 uSoft;
/* where smoke meets a wall it thins out, when the stage has a picture of how far away things are */
float thin(vec3 p,vec4 q,float soft){if(uSoft.x<.5)return 1.;float z=texture(uDepth,gl_FragCoord.xy*uSoft.yz).r*2.-1.,far=2.*420.*.12/(420.12-z*419.88);return clamp((far-q.w)/soft,0.,1.);}`;
  const SRC = {
    /* clouds, smoke, sparks, tongues of fire, drops of water. kind: 0 dust, 1 smoke, 2 a spark, 3 fire, 4 water, 5 the ball of a flash.
       The light of the place is worked out at the corners, as a cloud covers many points of the screen and they all get about the same. uLite: only what glows, for mirrors */
    soft: [gls => `${gls}layout(location=0)in vec4 aA;layout(location=1)in vec4 aV;layout(location=2)in vec4 aC;layout(location=3)in vec4 aK;layout(location=4)in vec4 aM;
uniform mat4 uP;uniform vec3 uRight,uUp;uniform vec2 uNow,uClose;uniform float uLite;uniform vec4 uBeA[2],uBeD[2];uniform vec3 uBeC[2];out vec2 vQ;out vec3 vP,vE,vHa,vHb;out vec4 vS;flat out vec3 vW;flat out vec4 vC,vK;flat out float vR;
const vec2 Q[6]=vec2[6](vec2(-1.,-1.),vec2(1.,-1.),vec2(1.,1.),vec2(-1.,-1.),vec2(1.,1.),vec2(-1.,1.));${PATH}${HASH}
void main(){float t=uNow.x-aA.w,k=t/aV.w;vQ=Q[gl_VertexID];vC=aC;vR=aM.x;vP=vE=vHa=vHb=vW=vec3(0.);vS=vK=vec4(0.);gl_Position=vec4(0.,0.,9.,1.);if(t<0.||k>=1.||aV.w<=0.)return;float kind=aK.x;if(uLite>.5&&(kind<1.5||kind>3.5&&kind<4.5))return;vec3 now,p=path(aA.xyz,aV.xyz,max(aK.y,.01),aK.z,t,now);
  if(p.y<aK.w){p.y=aK.w+(aK.w-p.y)*.22;now.y=abs(now.y)*.3;now.xz*=.6;}
  float far=length(uEye-p),px=far/uNow.y,s=aC.w*(1.+aM.y*(1.-exp(-t*(kind<.5?4.:1.6)))),show=aM.w;
  if(kind<1.5){vQ*=.87;/* 1.3: smoke to hide in, which thins out only right in front of your eyes */show*=1.-(kind>1.2?smoothstep(${HIDE[0]},${HIDE[1]},s/far):smoothstep(uClose.x,uClose.y,s/far));if(kind>.5){float w=t*.9;p+=vec3(sin(aM.x*41.+w*2.1+p.y*1.7),.0,cos(aM.x*67.+w*1.7+p.y*2.1))*.10*min(w,1.6)*(.4+aM.z);}float a=aM.x*43.+t*(h1(aM.x)-.5)*.7,c=cos(a),z=sin(a);vec2 q=vec2(vQ.x*c-vQ.y*z,vQ.x*z+vQ.y*c)*s;vP=p+uRight*q.x+uUp*q.y;show*=smoothstep(0.,kind>.5?.12:.02,k+.004)*pow(max(1.-k,0.),kind>.5?1.4:1.7)*smoothstep(.25,1.3,far);if(show<.004)return;}
  else if(kind>4.5){vP=p+(uRight*vQ.x+uUp*vQ.y)*s;show*=1.-k*.6;}
  else{vec3 ax=kind>2.5&&kind<3.5?aV.xyz/max(length(aV.xyz),1e-5):now/max(length(now),1e-5);float w=max(s,px*.62),l=kind>2.5&&kind<3.5?aM.z*(.55+.45*min(1.,k*3.)):max(s,length(now)*aM.z);show*=min(1.,s/w)*(kind<2.5?1.-k*k:1.-k*.5);vec3 e=cross(ax,uEye-p);e/=max(length(e),1e-5);if(kind>2.5&&kind<3.5)vP=p+ax*l*(vQ.y*.5+.5)+e*w*vQ.x;else vP=p-ax*l*.5*(1.-vQ.y)+e*w*vQ.x;}
  if(kind<1.5||kind>3.5&&kind<4.5){vE=air(p);vW=side(p);for(int i=0;i<2;i++){if(uBeD[i].w<=0.)continue;vec3 l=uBeA[i].xyz-vP;float d2=dot(l,l)+.5;l/=sqrt(d2);vE+=uBeC[i]*pow(max(dot(-l,uBeD[i].xyz),1e-4),uBeD[i].w)/(1.+d2*.0035)*.5;}vHb=haze(vec3(0.),vP);vHa=haze(vec3(1.),vP)-vHb;}
  vK=vec4(kind,k,show,s);gl_Position=uP*vec4(vP,1.);vS=gl_Position;}`,
      () => `in vec2 vQ;in vec3 vP,vE,vHa,vHb;in vec4 vS;flat in vec3 vW;flat in vec4 vC,vK;flat in float vR;out vec4 o;uniform vec3 uEye,uRight,uUp,uHot;uniform vec4 uGlA[4];uniform vec3 uGlC[4];${EDGE}
/* smoke by the light of a shot. It falls off fast, and the smoke in between takes its share (uGlA.w, a foot), so what is close to the muzzle glows and the rest stays gray */
vec3 glow(vec3 p){vec3 c=vec3(0.);for(int i=0;i<4;i++){if(uGlA[i].w<=0.)continue;vec3 l=uGlA[i].xyz-p;float d2=dot(l,l);c+=uGlC[i]*(.12/(d2+.12))*exp(-sqrt(d2)*uGlA[i].w);}return c;}
void main(){float kind=vK.x,k=vK.y,show=vK.z,r=length(vQ);
  if(kind<1.5){if(r>1.)discard;vec2 q=vQ*(kind>.5?.16:.21)+vec2(vR*7.3,vR*3.1);q+=(texture(uNoise,vQ*.09+vR*2.7+k*.05).rg-.5)*.22;float n=texture(uNoise,q).r*.62+texture(uNoise,q*2.7+.31).g*.38,a=(kind>.5?smoothstep(.05,1.05,(1.-r)*1.05+(n-.5)*1.5-.12*k):smoothstep(.04,1.,(1.-r)*1.10+(n-.5)*1.9-.18*k))*(1.-r*r)*show*thin(vP,vS,.30);/* more than all of it: smoke so thick that nothing shows through its middle */a=min(a,.965);if(a<.003)discard;
    vec3 V=dir(uEye-vP),N=dir(uRight*vQ.x+uUp*vQ.y+V*sqrt(max(1.-r*r,.02))*.8);o=fit(vec4((vC.rgb*(vE*max(1.+.75*dot(vW,N),.2)*(.72+.56*n)*1.15+glow(vP)*(.55+.9*n))*vHa+vHb)*a,a));return;}
  if(kind<2.5){float y=vQ.y*.5+.5,a=exp(-vQ.x*vQ.x*3.2)*smoothstep(0.,.25,y)*smoothstep(1.02,.86,y);vec3 c=mix(vec3(1.,.82,.50),vec3(1.,.30,.05),smoothstep(.05,.75,k+(1.-y)*.35));o=fit(vec4(c*vC.rgb*uHot*a*show*(26.*pow(max(1.-k,0.),1.6)+1.),0.));return;}
  if(kind<3.5){float y=vQ.y*.5+.5,n=texture(uNoise,vec2(vQ.x*.18+vR*5.,y*.30-k*.4+vR)).r,w=mix(.30,1.,pow(max(y,0.),.55))*(1.-smoothstep(.55,1.,y))+.10,x=abs(vQ.x)/w,a=max(0.,1.-x*x)*smoothstep(1.,.35,y+(n-.5)*.9)*smoothstep(-.02,.06,y);vec3 c=mix(vec3(1.,.78,.46),vec3(1.,.36,.09),smoothstep(.05,.85,y+x*.35));o=fit(vec4(c*vC.rgb*uHot*a*a*show*20.,0.));return;}
  if(kind<4.5){float a=max(0.,1.-r*r);o=fit(vec4(((vE*1.5+glow(vP)*.8)*(.7+.6*vQ.y)*vHa+vHb)*a*show,a*show*.5));return;}
  if(r>1.)discard;float a=atan(vQ.y,vQ.x),n=texture(uNoise,vec2(a*.35+vR*3.,r*.25+vR)).r,e=exp(-r*r*(5.+7.*n))*(1.-r);o=fit(vec4(mix(vec3(1.,.80,.50),vec3(1.,.42,.13),smoothstep(.0,.5,r))*vC.rgb*uHot*e*show*16.,0.));}`],
    /* chips, splinters, flakes, fibers, glass, and paper that flutters: small solid pieces with four corners, or flat ones when squeezed. They land and stay */
    bits: [`layout(location=0)in vec4 aA;layout(location=1)in vec4 aV;layout(location=2)in vec4 aC;layout(location=3)in vec4 aK;layout(location=4)in vec4 aM;
uniform mat4 uP;uniform vec3 uEye;uniform vec2 uNow;out vec3 vP;out float vB;flat out vec3 vN;flat out vec4 vC;flat out float vK;${PATH}${HASH}
mat3 turn(vec3 k,float a){float s=sin(a),c=cos(a),t=1.-c;return mat3(t*k.x*k.x+c,t*k.x*k.y+s*k.z,t*k.x*k.z-s*k.y,t*k.x*k.y-s*k.z,t*k.y*k.y+c,t*k.y*k.z+s*k.x,t*k.x*k.z+s*k.y,t*k.y*k.z-s*k.x,t*k.z*k.z+c);}
const vec3 C[4]=vec3[4](vec3(1.,1.,1.),vec3(-1.,-1.,1.),vec3(-1.,1.,-1.),vec3(1.,-1.,-1.));const int I[12]=int[12](0,1,2,0,3,1,0,2,3,1,3,2);
void main(){float t=uNow.x-aA.w;gl_Position=vec4(0.,0.,9.,1.);vP=vec3(0.);vB=1.;vN=vec3(0.);vC=aC;vK=aK.x;if(t<0.||aV.w<=0.||t>aV.w)return;float land=aK.z,g=aK.x>4.5?9.:32.2,d=max(aK.y,.01),m=min(t,land);vec3 now,p=path(aA.xyz,aV.xyz,d,g,m,now);float rest=0.;
  if(t>land){float after=t-land,up=-now.y*(aK.x>2.5?.0:.30),hop=2.*up/32.2,a=min(after,hop);p.xz+=now.xz*.45*(1.-exp(-a*5.))/5.;p.y=aK.w+max(0.,up*a-16.1*a*a);rest=smoothstep(hop*.6,hop+.05,after);}
  if(length(uEye-p)*.3>aC.w*uNow.y)return;float r1=h1(aM.x),r2=h1(aM.x+3.1),r3=h1(aM.x+5.7);if(aK.x>4.5&&t<land){float w=t*5.+r1*9.;p.xz+=vec2(sin(w),cos(w*.8))*.12*min(t,1.);}
  vec3 size=aC.w*vec3(1.,mix(.6,1.,r2)*aM.z,mix(.55,1.,r3)*aM.w);mat3 R=turn(vec3(0.,1.,0.),r1*6.28);vec3 k=normalize(vec3(r1-.5,r2-.5,r3-.5)+1e-3);float ang=aM.y*(land-m)*(1.-rest)+(aK.x>1.5||rest>0.?.0:.6*r2)+(t<land?0.:.10*r2);R=R*turn(k,ang);
  int f=gl_VertexID/3;vec3 a=R*(C[I[f*3]]*size),b=R*(C[I[f*3+1]]*size),c=R*(C[I[f*3+2]]*size),q=gl_VertexID%3==0?a:gl_VertexID%3==1?b:c;vec3 nn=cross(b-a,c-a);vN=nn/max(length(nn),1e-12);p.y+=min(abs(size.y),abs(size.x))*.55*step(land,t);vP=p+q*.6;vB=f==0?float(gl_VertexID%3==2):f==1?float(gl_VertexID%3==1):1.;gl_Position=uP*vec4(vP,1.);}`,
      gls => `in vec3 vP;in float vB;flat in vec3 vN;flat in vec4 vC;flat in float vK;out vec4 o;${gls}
/* glass lets light through and is not lit up by it as paint is, so right under a lamp it stays dark. That goes for the bright edge too: seen flat, a small piece is nearly all edge. uMid: half of what is usual in this place */
uniform float uMid;void main(){vec3 V=dir(uEye-vP),n=dot(vN,V)<0.?-vN:vN,dif=vec3(0.),spe=vec3(0.);bool glass=vK>3.5&&vK<4.5;extra(vP,n,V,glass?.02:.35,vec3(glass?.08:.04),dif,spe);vec3 E=air(vP+vec3(0.,.1,0.)),s=side(vP);vec3 c=vC.rgb*(E*max(1.+.85*dot(s,n),.12)+dif);if(glass){vec3 R=reflect(-V,n);float e=1.-smoothstep(.05,.05+max(1.6*fwidth(vB),.02),vB);float k=min(1.,uMid*3./max(dot(E,vec3(.2126,.7152,.0722)),1e-5));float w=max(dot(dir(s+vec3(0.,.6,0.)),R),0.);c=c*.34*k+E*min(1.,k*1.5)*(e*2.6+pow(max(w,0.),90.)*4.+(pow(max(w,0.),14.)*4.+.04+.4*min(vC.r,vC.b))*k);}o=fit(vec4(haze(c+spe*(glass?1.:.4),vP),1.));}`],
    /* what a round leaves in a surface. The hole is laid over the wall by brightening and darkening what is already there, so it takes the wall's own light, its shadows and its shine */
    holes: [`layout(location=0)in vec4 aA;layout(location=1)in vec4 aN;layout(location=2)in vec4 aL;layout(location=3)in vec4 aC;uniform mat4 uP;uniform vec3 uEye;uniform vec2 uNow;out vec2 vQ;out vec3 vP;flat out vec4 vN,vC,vL;flat out vec3 vS,vU;flat out vec2 vR;
const vec2 Q[6]=vec2[6](vec2(-1.,-1.),vec2(1.,-1.),vec2(1.,1.),vec2(-1.,-1.),vec2(1.,1.),vec2(-1.,1.));
void main(){gl_Position=vec4(0.,0.,9.,1.);vQ=vec2(0.);vP=vec3(0.);vN=aN;vC=aC;vL=aL;vS=vU=vec3(0.);vR=vec2(aA.w,1.);if(aA.w<=0.)return;vec3 n=aN.xyz,w=uEye-aA.xyz;float far=length(w);if(dot(w,n)<=0.||far>aA.w*uNow.y*1.1)return;vec3 s=abs(n.y)>.9?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x)),u=cross(n,s);vQ=Q[gl_VertexID]*aA.w*3.;vS=s;vU=u;vR.y=smoothstep(1.1,2.6,aA.w*uNow.y/far);vP=aA.xyz+n*.004+s*vQ.x+u*vQ.y;gl_Position=uP*vec4(vP,1.);gl_Position.z-=.00016*gl_Position.w;}`,
      gls => `in vec2 vQ;in vec3 vP;flat in vec4 vN,vC,vL;flat in vec3 vS,vU;flat in vec2 vR;out vec4 o;uniform sampler2D uNoise;${gls}
float lu(vec3 c){return dot(c,vec3(.3,.5,.2));}float no(vec2 p){return texture(uNoise,p).r;}float so(vec2 p){return textureLod(uNoise,p,1.7).r;}
/* paper round a hole: where it is torn open and shows its white inside (x), and which way that bit curls (y). Five tears of uneven length that wander and thin out */
vec2 rip(vec2 q,float sd){vec2 w=vec2(0.);for(int i=0;i<5;i++){float f=float(i),a=f*1.2566+sd*9.+(no(vec2(f*.37+sd,sd*.7))-.5)*2.2,l=no(vec2(f*.53+sd*2.,.2)),L=.80+2.2*l*l;vec2 d=vec2(cos(a),sin(a));float x=dot(q,d),y=dot(q,vec2(-d.y,d.x))+(no(vec2(x*.10+f*.31,sd))-.5)*.62*x,W=.44*(1.-x/L)*(.35+1.3*no(vec2(x*.30+f*.2,sd+f*.4)));float k=smoothstep(.05,-.03,abs(y)-W)*step(0.,x)*step(x,L);if(k>w.x)w=vec2(k,clamp(y/max(W,.03),-1.,1.));}return w;}
float edge(vec2 q,float sd){vec2 d=q/max(length(q),1e-3);return .46+(no(d*.11+sd)-.5)*.30+(no(d*.24+sd*2.)-.5)*.10;}
/* how deep it is here, in crater widths, and in b how much of the surface is gone */
float deep(vec2 q,int kind,float sd,out float b){float r=length(q),n=so(q*.17+sd),m=so(q*.52+sd*3.),j=r+(n-.5)*1.05+(m-.5)*.45;b=smoothstep(1.05,.93,j);
  if(kind==1){float w=no(vec2(q.x*1.1,q.y*.10)+sd);j=length(vec2(q.x*1.15,q.y*.42))+(w-.5)*1.1;b=smoothstep(1.,.85,j);return -b*(.25+.45*no(vec2(q.x*1.9,q.y*.16)+sd*2.))-.9*smoothstep(.5,.28,r);}
  if(kind==2){b=smoothstep(.74,.66,r+(n-.5)*.30+(m-.5)*.10);return -.80*exp(-r*r*3.2)+.14*exp(-sq((r-.86)*5.));}
  if(kind==8){float h=edge(q,sd);b=smoothstep(h+.05,h-.05,r);return -b*.4+.10*exp(-sq((r-h-.14)*6.));}
  if(kind==3){b=smoothstep(.75,.5,r+(no(vec2(atan(q.y,q.x)*1.3,.3)+sd)-.5)*.7);return -b*.7;}
  if(kind==4){b=smoothstep(1.03,.96,j);return -b*(.26+.30*(m-.3))-.9*smoothstep(.40,.30,r+(m-.5)*.1);}
  return -b*(.62*(1.-r*.55)+.62*(m-.45)+.16*(so(q*1.25+sd)-.5));}
void main(){if(vQ.x<-vL.x||vQ.x>vL.y||vQ.y<-vL.z||vQ.y>vL.w)discard;int kind=int(vN.w);float R=vR.x,sd=vC.w,b,bx,by;vec3 N=vN.xyz,V=dir(uEye-vP);vec2 q=vQ/R;if(fract(vN.w)>.25)q=q.yx;
  /* looked at from the side, the far wall of the hole shows and the near one doesn't */
  vec2 vt=vec2(dot(V,vS),dot(V,vU))/max(dot(V,N),.25);if(fract(vN.w)>.25)vt=vt.yx;float h0=deep(q,kind,sd,b);q+=vt*h0*.55;float h=deep(q,kind,sd,b),e=.09,hx=deep(q+vec2(e,0.),kind,sd,bx),hy=deep(q+vec2(0.,e),kind,sd,by);vec2 g=vec2(hx-h,hy-h)/e;if(fract(vN.w)>.25)g=g.yx;g=clamp(g,-1.7,1.7);vec3 n=dir(N-(vS*g.x+vU*g.y)*.85);
  float r=length(q),m=no(q*.5+sd),ang=atan(q.y,q.x);vec3 c=mix(vec3(1.),vC.rgb*(.72+.55*m),b);
  if(kind==1){float f=no(vec2(q.x*2.3,q.y*.12)+sd*5.);c=mix(vec3(1.),vC.rgb*(.45+.9*f),b);c*=1.-.93*smoothstep(.46,.34,r+(f-.5)*.12);}
  else if(kind==2){float ring=exp(-sq((r-.50)*7.));c=mix(vec3(1.),vC.rgb*(.42+.45*m),b);c+=ring*(.5+.5*vC.rgb*.4);c*=1.-.93*smoothstep(.40,.33,r);c*=1.-.35*smoothstep(2.,.8,r)*(1.-b)*(.4+m);}
  else if(kind==3){float fr=no(vec2(ang*2.1,r*.2)+sd);c=mix(vec3(1.),vec3(.12),b);c*=1.+.6*fr*exp(-sq((r-.85)*4.));c*=1.-.25*smoothstep(1.6,.7,r)*(1.-b);}
  else if(kind==8){vec2 w=rip(q,sd);float h=edge(q,sd),fi=no(q*.9+sd),ring=smoothstep(h+.30*fi+.10,h+.02,r);float tw=max(w.x,ring)*.96;c=mix(vec3(1.),vC.rgb*(.95+.35*fi),tw);c*=1.+.20*w.y*w.x;c*=1.-(.46-.34*tw)*smoothstep(1.35,.55,r+(m-.5)*.5);c=mix(c,vec3(.035),b);}      // the gray is what the round wipes off on the paper
  else if(kind==4){c*=1.-.90*smoothstep(.42,.33,r+(m-.5)*.1);float k=0.;for(int i=0;i<5;i++){float a=float(i)*1.2566+sd*9.+(no(vec2(float(i)*.17+sd,r*.10))-.5)*1.1,d=abs(sin((ang-a)*.5))*r*2.;k=max(k,smoothstep(.055,.01,d)*step(cos(ang-a),1.)*smoothstep(1.2+1.5*no(vec2(sd,float(i)*.31)),.9,r));}c*=1.-.55*k*(1.-b);}
  else if(kind==5||kind==7){float k=0.;for(int i=0;i<8;i++){float a=float(i)*.7854+sd*7.+(no(vec2(float(i)*.17+sd,r*.12))-.5)*1.3,d=abs(sin((ang-a)*.5))*r*2.;k=max(k,smoothstep(.07,.015,d)*smoothstep(1.4+1.6*no(vec2(sd*2.,float(i)*.31)),1.,r));}c=kind==5?c*(1.-.7*k*(1.-b)):mix(c,vC.rgb*.6,k*(1.-b));c*=1.-.85*smoothstep(.30,.22,r);}
  else c*=1.-.55*smoothstep(.34,.10,r+(m-.5)*.3);
  if(kind==0||kind>=4&&kind<7){float hal=exp(-max(r-.8,0.)*1.7)*(.35+1.1*m)*(1.-b)*smoothstep(3.,1.8,r);c*=mix(vec3(1.),clamp(vC.rgb,.6,2.6),.30*hal);}       // the powder that settled around it
  c*=1.-.55*b*clamp(-h*.9,0.,1.);vec3 A=air(vP+N*.35)*1.1,s=side(vP+N*.35),d1=vec3(0.),d0=vec3(0.),z=vec3(0.);extra(vP,n,V,.4,vec3(0.),d1,z);extra(vP,N,V,.4,vec3(0.),d0,z);float a=lu(A)+1e-5,E=(a*max(1.+.95*dot(s,n),.08)+lu(d1))/(a*max(1.+.95*dot(s,N),.10)+lu(d0));c=mix(vec3(1.),c*clamp(E,.12,2.6),vR.y);o=fit(vec4(min(c,vec3(9.))*.5,.5));}`],
    /* blood on things. Thin blood lets what is under it through and lies thick as dark red; both only change what is already there, so it takes the light, the grain and the shadows of the thing it is on. uGloss: the second time round, only the shine of what is still wet.
       A pool grows, what runs down a wall gets longer and slower, thin drops dry first, and rain washes it off (aM.w below 0) */
    stains: [`layout(location=0)in vec4 aA;layout(location=1)in vec4 aN;layout(location=2)in vec4 aL;layout(location=3)in vec4 aC;layout(location=4)in vec4 aM;uniform mat4 uP;uniform vec3 uEye;uniform vec2 uNow;out vec2 vQ,vT;out vec3 vP;flat out vec4 vN,vC,vL,vM;flat out float vF;
const vec2 Q[6]=vec2[6](vec2(-1.,-1.),vec2(1.,-1.),vec2(1.,1.),vec2(-1.,-1.),vec2(1.,1.),vec2(-1.,1.));
void main(){gl_Position=vec4(0.,0.,9.,1.);vQ=vT=vec2(0.);vP=vec3(0.);vN=aN;vC=aC;vL=aL;vM=aM;vF=0.;if(aA.w<=0.||uNow.x<aM.z)return;vec3 n=aN.xyz,w=uEye-aA.xyz;float far=length(w),big=aA.w*max(aM.y,1.);if(dot(w,n)<=0.||far>big*uNow.y)return;
  vec3 s=abs(n.y)>.9?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x)),u=cross(n,s);float c=cos(aM.x),z=sin(aM.x);vec3 d=s*c+u*z,e=u*c-s*z;vec2 q=Q[gl_VertexID];vec3 p=d*aA.w*(q.x*aM.y+(aN.w>7.5?aM.y:(aM.y-1.)*.45))+e*aA.w*q.y;
  vT=q;vQ=vec2(dot(p,s),dot(p,u));vF=smoothstep(1.,3.,big*uNow.y/far);vP=aA.xyz+n*.003+p;gl_Position=uP*vec4(vP,1.);gl_Position.z-=.00011*gl_Position.w;}`,
      gls => `in vec2 vQ,vT;in vec3 vP;flat in vec4 vN,vC,vL,vM;flat in float vF;out vec4 o;uniform sampler2D uNoise,uShapes;uniform float uGloss,uCell;uniform vec2 uNow;${gls}
float no(vec2 p){return texture(uNoise,p).r;}
void main(){int kind=int(vN.w+.01);float t=max(uNow.x-vM.z,0.),sd=vC.w,a=0.,th=0.;vec2 z=fwidth(vT);
  if(kind<8){vec2 g=texture(uShapes,(vec2(float(kind%4),float(kind/4))+clamp(vT+(vec2(no(vT*.55+sd),no(vT.yx*.55-sd))-.5)*(kind==5?.34:.16),-1.,1.)*${(.5 - RIM).toFixed(3)}+.5)/vec2(4.,2.)).rg;
    if(kind==7){float e=1.-.94*(1.-exp(-t/8.)),f=g.r+(no(vT*.23+sd)-.5)*.16*smoothstep(0.,.3,g.r),w=fwidth(f)*.8+.002;a=smoothstep(e-w,e+w,f);th=a*(.30+.70*smoothstep(e,e+.16,f));}
    else{float w=fwidth(g.r)*.75+.004,k=smoothstep(.9,2.4,max(z.x,z.y)*uCell*.5);a=smoothstep(.5-w,.5+w,g.r);th=mix(a*max(g.g,.14),g.g,k);a=mix(a,min(1.,g.g*1.7),k);th*=.45+1.1*no(vT*.8+sd*1.7);}}
  else{float x=vT.x*.5+.5,l=1.-exp(-t/3.6),y=vT.y+(no(vec2(x*.55+sd,sd*3.1))-.5)*1.3*x,e=.30*mix(1.15,.62,min(1.,x/l))+.20*exp(-sq((x-l+.035)*22.)),w=z.y*.8+.01;a=smoothstep(e+w,e-w,abs(y))*smoothstep(l,l-.02,x);th=a*(.42+.5*smoothstep(l-.12,l-.02,x))*(.7+.6*no(vec2(x*1.7,sd)));}
  if(vM.w<0.){float k=exp(-t/(kind==7?26.:10.));a*=k;th*=k*(kind==7?.6:.8);}th*=abs(vM.w);
  if(a<.004||vQ.x<-vL.x||vQ.x>vL.y||vQ.y<-vL.z||vQ.y>vL.w)discard;float dry=1.-exp(-t/(7.+95.*th));
  if(uGloss<.5){vec3 film=exp(-th*vec3(1.7,15.,17.)),deep=vC.rgb*mix(vec3(1.),vec3(.52,.80,.85),dry*.8);deep*=mix(1.,.40,smoothstep(.55,1.,th));/* where it lies deepest hardly any light comes back out */vec3 c=mix(film,min(deep,vec3(1.6)),1.-exp(-th*5.));o=fit(vec4(mix(vec3(1.),c,a*vF)*.5,.5));return;}
  float wet=(1.-.9*dry)*smoothstep(.10,.55,th);if(wet<.01)discard;vec3 N=vN.xyz,V=dir(uEye-vP),dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx);float D=dot(dx,r1),h=.006;vec3 n=dir(abs(D)*N-sign(D)*clamp(dFdx(th)*h,-1e-3,1e-3)*r1-sign(D)*clamp(dFdy(th)*h,-1e-3,1e-3)*r2+N*1e-9);
  vec3 q0=vec3(0.),spe=vec3(0.),R=reflect(-V,n);extra(vP,n,V,.014,vec3(.04),q0,spe);float fr=.04+.96*pow(clamp(1.-dot(n,V),0.,1.),5.);vec3 e=air(vP+R*2.2+N*.2);spe/=1.+dot(spe,vec3(.33))/(dot(e,vec3(.33))*9.+.02);vec3 c=spe+e*fr*1.15;o=fit(vec4((haze(c,vP)-haze(vec3(0.),vP))*a*wet*vF,0.));}`],
    /* empty cases and magazines. stuff: 0 brass, 1 the primer, 2 dark steel or plastic, 3 a red hull */
    loose: [`layout(location=0)in vec3 aP;layout(location=1)in vec4 aN;layout(location=2)in vec4 aA;layout(location=3)in vec4 aQ;layout(location=4)in vec4 aH;uniform mat4 uP;out vec3 vP,vN;flat out float vK;out float vX;
vec3 spin(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}void main(){vec3 s=vec3(aA.w,aH.xx);if(aH.z>.5)s=vec3(aA.w,aH.x,aH.w);vP=aA.xyz+spin(aQ,aP*s);vN=spin(aQ,aN.xyz/s);vK=aN.w;vX=aP.x;gl_Position=aA.w>0.?uP*vec4(vP,1.):vec4(0.,0.,9.,1.);}`,
      gls => `in vec3 vP,vN;flat in float vK;in float vX;out vec4 o;${gls}
void main(){vec3 V=dir(uEye-vP),n=dir(vN),R=reflect(-V,n),f0=vK<.5?vec3(.80,.63,.32):vK<1.5?vec3(.62,.58,.52):vec3(.05),al=vK<1.5?vec3(0.):vK<2.5?vec3(.030,.030,.033):vec3(.34,.025,.018);float a=vK<1.5?.07:.20;vec3 dif=vec3(0.),spe=vec3(0.);extra(vP,n,V,a,f0,dif,spe);vec3 E=air(vP+vec3(0.,.15,0.)),s=side(vP);
  /* a shiny round thing shows the light overhead as a bright band, and the floor as a dark one */
  float sky=mix(.05,.62,smoothstep(-.10,.45,R.y))*(.45+.55*smoothstep(1.,.45,R.y))+5.*pow(max(dot(dir(s+vec3(0.,.35,0.)),R),0.),26.)+.55*exp(-sq((R.y-.16)*8.)),fr=pow(clamp(1.-dot(n,V),0.,1.),5.);spe/=1.+dot(spe,vec3(.4))/(dot(E,vec3(.4))*2.5+.01);vec3 c=al*(E*max(1.+.8*dot(s,n),.15)+dif)+E*(f0+(1.-f0)*fr*.6)*sky*(vK<1.5?1.05:.8)+spe;o=fit(vec4(haze(c,vP),1.));}`],
    /* the small dark place under each of them */
    under: [`layout(location=2)in vec4 aA;layout(location=3)in vec4 aQ;layout(location=4)in vec4 aH;uniform mat4 uP;out vec2 vQ;flat out float vH;const vec2 Q[6]=vec2[6](vec2(-1.,-1.),vec2(1.,-1.),vec2(1.,1.),vec2(-1.,-1.),vec2(1.,1.),vec2(-1.,1.));
vec3 spin(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}void main(){vQ=Q[gl_VertexID];vec3 x=spin(aQ,vec3(1.,0.,0.));vec2 d=length(x.xz)>.01?normalize(x.xz):vec2(1.,0.);float up=aA.y-aH.x-aH.y,w=max(aH.x,aH.z>.5?aH.w:0.)*1.9+up*.35,l=aA.w*length(x.xz)*.5+w;vH=.62*exp(-up*9.);vec3 p=vec3(aA.x,aH.y+.006,aA.z);p.xz+=d*vQ.x*l+vec2(-d.y,d.x)*vQ.y*w;gl_Position=aA.w>0.&&vH>.02?uP*vec4(p,1.):vec4(0.,0.,9.,1.);gl_Position.z-=.0001*gl_Position.w;}`,
      () => `in vec2 vQ;flat in float vH;out vec4 o;void main(){vec2 q=vec2(max(abs(vQ.x)*1.25-.25,0.),vQ.y);float k=max(1.-dot(q,q),0.);o=fit(vec4(vec3((1.-vH*k*k)*.5),.5));}`],
    /* an open fire: five upright sheets that turn to face you, each a row of tongues. The noise rises along two crooked lines through its picture, so it never comes back to where it was (uRise: how far along) */
    fire: [gls => `${gls}uniform mat4 uP;uniform vec4 uFA,uFB;out vec2 vQ,vW;out vec3 vP,vHa;out vec4 vS;flat out vec2 vI;
const vec2 Q[6]=vec2[6](vec2(-1.,0.),vec2(1.,0.),vec2(1.,1.),vec2(-1.,0.),vec2(1.,1.),vec2(-1.,1.));
/* where a sheet stands (deep, wide), how wide and how high it is */
const vec4 S[5]=vec4[5](vec4(.26,.02,.94,.80),vec4(.05,-.17,.66,1.),vec4(-.10,.19,.62,.92),vec4(-.24,-.05,.72,.66),vec4(-.34,.10,.40,.52));
void main(){vec4 s=S[gl_InstanceID];vec2 q=Q[gl_VertexID];vec2 d=uEye.xz-uFA.xz;d/=max(length(d),1e-3);vec3 r=vec3(-d.y,0.,d.x);float w=(abs(r.x)*uFB.x+abs(r.z)*uFB.z)*.5*s.z,h=uFB.y*s.w*(.35+.65*sqrt(max(uFB.w,0.)));
  vP=uFA.xyz+vec3(s.x*uFB.x,0.,s.y*uFB.z)+r*w*q.x;vP.y+=h*q.y;vQ=q;vW=vec2(w,h);vI=vec2(float(gl_InstanceID)*.37+uFA.w,s.w);vHa=max(haze(vec3(1.),vP)-haze(vec3(0.),vP),vec3(0.));gl_Position=vS=uP*vec4(vP,1.);}`,
      () => `in vec2 vQ,vW;in vec3 vP,vHa;in vec4 vS;flat in vec2 vI;out vec4 o;uniform vec4 uFB,uRise;${EDGE}
void main(){float v=vQ.y,s=vI.x;vec2 p=vec2(vQ.x*vW.x,v*vW.y);
  float a=texture(uNoise,mat2(.851,.526,-.526,.851)*p*.17+vec2(s,s*.7)-uRise.xy).r-.5;p.x+=a*(.15+v*1.1);float x=p.x/vW.x;
  float n=texture(uNoise,mat2(.788,-.616,.616,.788)*p*vec2(.40,.26)+vec2(s*3.1,s)-uRise.zw).g-.5,tall=.30+1.05*texture(uNoise,vec2(p.x*.23+s*5.,uRise.x*.31+s)).b;
  float d=v/max(tall*(1.-.75*x*x),.04),f=1.-d+n*(.55+1.5*v),e=smoothstep(.02,.34,f)*smoothstep(1.02,.62,abs(x))*smoothstep(0.,.05,v)*smoothstep(1.,.80,v);if(e<.004)discard;
  float hot=clamp(f*(1.15-.75*v)+.10,0.,1.);vec3 c=mix(vec3(2.5,.5,.05),vec3(8.,2.9,.45),hot*hot*hot);float k=e*(.40+.26*hot)*thin(vP,vS,.18);o=fit(vec4(c*k*uFB.w*vHa,k*.8));}`],
    /* dust in the air: always around you, and only seen where light falls through it */
    motes: [gls => `${gls}uniform mat4 uP;uniform float uPre2;uniform vec2 uNow;uniform float uT2;uniform vec4 uConeA[6],uConeD[6];uniform vec3 uConeC[6];flat out vec3 vC;flat out float vS;${HASH}
void main(){float f=float(gl_VertexID),B=15.;vec3 s=vec3(h1(f*1.13+.7),h1(f*2.31+4.1),h1(f*3.77+9.2)),o=s*B+vec3(sin(uT2*.21+f),sin(uT2*.13+f*1.7)-uT2*.05,cos(uT2*.17+f*2.3))*.5,p=uEye+mod(o-uEye,vec3(B))-B*.5;float d=length(p-uEye);vC=vec3(0.);for(int i=0;i<6;i++){vec3 w=p-uConeA[i].xyz;float l=length(w),k=smoothstep(uConeD[i].w,mix(uConeD[i].w,1.,.4),dot(w,uConeD[i].xyz)/max(l,.01));vC+=uConeC[i]*k*uConeA[i].w/(l*l+4.);}
  vec3 v=(uEye-p)/max(d,1e-4),g=vec3(0.),z2=vec3(0.);extra(p,v,v,.6,vec3(0.),g,z2);vC=(vC+air(p)*.55+g*1.6)*uPre2;float r=mix(.0022,.0055,s.x*s.y),px=r*uNow.y/max(d,.3),z=max(px*2.,1.6);vS=min(1.,px*px*4./(z*z))*smoothstep(.5,1.6,d)*smoothstep(7.5,5.,d);gl_PointSize=min(z,7.);gl_Position=vS>.001?uP*vec4(p,1.):vec4(0.,0.,9.,1.);}`,
      () => `flat in vec3 vC;flat in float vS;out vec4 o;void main(){float r=length(gl_PointCoord*2.-1.);if(r>1.)discard;o=fit(vec4(vC*(1.-r*r)*vS,0.));}`],
  };
  const TEX = { uNoise: 13, uDepth: 14, uShapes: 14 };

  /* ---------- what the graphics chip keeps ---------- */
  const kits = new Map(); let gpu = null;
  /** Asks for the programs, and says whether they are ready. glsl: the light of the place they are for (Stage.glsl), or nothing for a plain one. */
  function ask(glsl = root.Stage?.glsl ?? PLAIN) {
    let K = kits.get(glsl); if (!K) kits.set(glsl, K = { asked: Object.entries(SRC).map(([k, [v, f]]) => [k, Show.begin(HEAD + (typeof v === 'function' ? v(glsl) : v), HEAD + SAFE + f(glsl))]), done: {} }); if (K.ready) return true; ready1();
    if (K.asked.some(([k, p]) => !K.done[k] && !Show.finished(p))) return false;
    for (const [k, p] of K.asked) if (!K.done[k]) { const g = Show.program(null, null, p); gl.useProgram(g.p); for (const [n, i] of Object.entries(TEX)) if (g.u[n]) gl.uniform1i(g.u[n], i); K.done[k] = g; } return K.ready = true;
  }
  const SOFT = 900, BITS = 1100, HOLES = 256, LOOSE = 96, STAINS = 320, LITTLE = () => !!root.matchMedia?.('(pointer: coarse)').matches;
  /** A picture of noise that repeats, the meshes, and room for everything that will ever fly. All of it is made before a fight. */
  function ready1() {
    if (gpu) return gpu; const N = 128, d = dice(77), px = new Uint8Array(N * N * 4), sum = new Float32Array(N * N * 4); for (const [cells, w] of [[8, .5], [16, .27], [32, .15], [64, .08]]) { const g = Float32Array.from({ length: cells * cells * 4 }, d), s = N / cells; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x / s, Y = y / s, a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v), i = (m, n, c) => g[(n % cells * cells + m % cells) * 4 + c]; for (let c = 0; c < 4; c++) sum[(y * N + x) * 4 + c] += w * mix(mix(i(a, b, c), i(a + 1, b, c), p), mix(i(a, b + 1, c), i(a + 1, b + 1, c), p), q); } }
    for (let i = 0; i < px.length; i++) px[i] = clamp((sum[i] - .5) * 1.9 + .5) * 255; const noise = gl.createTexture(); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, noise); gl.texStorage2D(gl.TEXTURE_2D, 8, gl.RGBA8, N, N); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.activeTexture(gl.TEXTURE0);
    /* the stains' shapes, once for all places: finer on a computer than on a phone */
    const cell = LITTLE() ? 192 : 384, pic = gl.createTexture(); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, pic); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RG8, cell * 4, cell * 2); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cell * 4, cell * 2, gl.RG, gl.UNSIGNED_BYTE, shapes(cell)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.activeTexture(gl.TEXTURE0);
    const ring = (n, vecs, first = 0) => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, n * vecs * 16, gl.DYNAMIC_DRAW); for (let i = 0; i < vecs; i++) { gl.enableVertexAttribArray(first + i); gl.vertexAttribPointer(first + i, 4, gl.FLOAT, false, vecs * 16, i * 16); gl.vertexAttribDivisor(first + i, 1); } gl.bindVertexArray(null); return { v, b, n, wide: vecs * 4 }; };
    /* round things: a line of [along, radius, stuff] turned about x. Along runs from the closed end, -.5, to the mouth, .5; the radius is 1 at the body */
    const M = 14, turned = prof => { const o = []; for (let i = 0; i < prof.length - 1; i++) { const [x0, r0] = prof[i], [x1, r1, k] = prof[i + 1], n = unit([r0 - r1, (x1 - x0) * 3 || (r1 > r0 ? -1e-4 : 1e-4), 0]); for (let j = 0; j < M; j++) { const a = j / M * TAU, b = (j + 1) / M * TAU, p = (x, r, t) => [x, Math.cos(t) * r, Math.sin(t) * r], m = t => [n[0] * .33, Math.cos(t) * n[1], Math.sin(t) * n[1], k], q = [[p(x0, r0, a), m(a)], [p(x1, r1, a), m(a)], [p(x1, r1, b), m(b)], [p(x0, r0, b), m(b)]]; for (const e of [0, 1, 2, 0, 2, 3]) o.push(...q[e][0], ...q[e][1]); } } return o; };
    const straight = turned([[-.5, 0, 1], [-.5, .42, 1], [-.5, 1.04, 0], [-.44, 1.04, 0], [-.43, .84, 0], [-.37, .84, 0], [-.35, 1, 0], [.5, .97, 0], [.5, .88, 0], [-.3, .80, 2]]), necked = turned([[-.5, 0, 1], [-.5, .45, 1], [-.5, 1, 0], [-.465, 1, 0], [-.46, .86, 0], [-.435, .86, 0], [-.42, 1, 0], [.22, .94, 0], [.33, .67, 0], [.5, .66, 0], [.5, .60, 0], [-.3, .58, 2]]), hull = turned([[-.5, 0, 1], [-.5, .28, 1], [-.5, 1.06, 0], [-.47, 1.06, 0], [-.465, 1.0, 0], [-.23, 1.0, 0], [-.228, .97, 3], [.44, .97, 3], [.5, .93, 3], [.5, .86, 3], [-.2, .84, 2]]);
    /* a magazine: a bent box, thinner at the top, with a base plate and lips. bend: how much it curves */
    const boxed = bend => { const o = [], P = 7, at = i => i / P - .5, mid = x => bend * (x * x * 2 - .5), sect = i => { const x = at(i), w = i > P - 1 ? .82 : 1; return [[x, -w, mid(x) - 1], [x, w, mid(x) - 1], [x, w, mid(x) + 1], [x, -w, mid(x) + 1]]; }, quad = (a, b, c, d) => { const n = unit(cross(sub(b, a), sub(d, a))); for (const e of [a, b, c, a, c, d]) o.push(...e, ...n, 2); }; for (let i = 0; i < P; i++) { const a = sect(i), b = sect(i + 1); for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; quad(a[j], a[k], b[k], b[j]); } } const a = sect(0).map(p => [p[0] - .02, p[1] * 1.16, mid(-.5) + (p[2] - mid(-.5)) * 1.12]), b = a.map(p => [p[0] + .055, p[1], p[2]]), e = sect(P); quad(a[3], a[2], a[1], a[0]); quad(b[0], b[1], b[2], b[3]); for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; quad(a[j], a[k], b[k], b[j]); } quad(e[0], e[1], e[2], e[3]); return o; };
    const loose = [straight, necked, hull, boxed(0), boxed(.55)].map(mesh => { const r = ring(LOOSE, 3, 2), b = gl.createBuffer(); gl.bindVertexArray(r.v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.bindVertexArray(null); return { ...r, count: mesh.length / 7 }; });
    return gpu = { noise, soft: ring(SOFT, 5), bits: ring(BITS, 5), holes: ring(HOLES, 4), stains: ring(STAINS, 5), pic, cell, loose, none: gl.createVertexArray() };
  }

  /* ---------- one place, and everything loose in it ---------- */
  /** A ring of things the chip draws. put() writes one over the oldest; only what is new goes to the chip. */
  function ringOf(n, wide) { const data = new Float32Array(n * wide); let next = 0, lo = n, hi = 0, most = 0; return { data, n, get count() { return most; }, put(...v) { data.set(v, next * wide); lo = Math.min(lo, next); hi = Math.max(hi, next + 1); next = (next + 1) % n; most = Math.max(most, next || n); return next ? next - 1 : n - 1; }, shift(i, by) { for (let k = 0; k < 3; k++) data[i * wide + k] += by[k]; lo = Math.min(lo, i); hi = Math.max(hi, i + 1); }, over(i, v) { data.set(v, i * wide); lo = Math.min(lo, i); hi = Math.max(hi, i + 1); most = Math.max(most, i + 1); }, send(b) { if (hi <= lo) return; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, lo * wide * 4, data, lo * wide, (hi - lo) * wide); lo = n; hi = 0; }, all() { lo = 0; hi = n; } }; }
  let owner = null;
  /**
   * Gets a place ready. map: from maps.js, or nothing (the training rooms). floorAt(x, z), floor(x, z): the floor's height and what it is; meets(from, way, most): what a line meets, { far, face }. house: what draws it, for part() and lamp().
   * sound(name, { at, … }): called for what lands, drips and breaks. calm(): true when things should move less.
   */
  function open({ map = null, floorAt = () => 0, floor = null, meets = null, house = null, sound = () => {}, calm = () => !!Film?.calm?.matches, seed = 1, cold = false, small = false } = {}) {
    const d = dice(seed), r1 = () => d() * 2 - 1, soft = ringOf(SOFT, 20), bits = ringOf(BITS, 20), holes = ringOf(HOLES, 16), stains = ringOf(STAINS, 20), db = dice(seed + 5), loose = Array.from({ length: 5 }, () => ringOf(LOOSE, 12)), live = [], marks = [], pinned = [], dusty = [], parts = partsOf(map), waits = [], floors = new Map(), LESS = small ? .5 : 1; let now = 0, was = null, heat = 0, wisp = 0, last = null, drip = 0, puffed = 0, air = -9, onGun = null, glows = -9;
    /** What the floor is made of at a place. */
    const floorOf = (x, z) => { const k = `${Math.floor(x * 2)},${Math.floor(z * 2)}`; let v = floors.get(k); if (v) return v; const y = floorAt(x, z), p = map ? parts.at([x, y, z], [0, 1, 0]) : null; v = p ? kindOf(p.m, 'stone') : kindOf(null, floor?.(x, z) ?? 'stone'); if (floors.size > 5000) floors.clear(); floors.set(k, v); return v; }, world = { floorAt, floor: floorOf, meets };
    const jitter = (way, wide) => unit([way[0] + r1() * wide, way[1] + r1() * wide, way[2] + r1() * wide]);
    const smokes = [], view = { px: 900, full: 1.3e6, ahead: null }, close = small ? CLOSE2 : CLOSE; let covered = 0, counted = -1, held2 = 0, crowd = 0;
    /* Is there room for one more cloud? The air holds only so much: what is left out makes the next one that fits a little thicker. first: the powder right where a round went in: it always comes, but in full air it is small */
    function tally() { counted = now; covered = 0; const eye = from2; for (let i = smokes.length - 1; i >= 0; i--) { const s = smokes[i]; if (now - s.t >= s.long) { smokes[i] = smokes[smokes.length - 1]; smokes.pop(); } else covered += Math.min(view.full, veilTo(s, now - s.t, eye ?? s.at, view.ahead, view.px, close)); } return covered; }
    function room(q, first) {
      if (counted !== now) tally(); const own = Math.min(view.full, veilTo(q, 0, from2 ?? q.at, view.ahead, view.px, close)), most = AIR[small ? 'small' : 'big'][crowd > 4 ? 1 : 0] * 1e6; if (covered + own > most && own > 1500) { if (!first) return false; q.size *= .5; q.grow *= .5; } covered += first ? Math.min(view.full, veilTo(q, 0, from2 ?? q.at, view.ahead, view.px, close)) : own; q.t = now; smokes.push(q); return true;
    }
    const cloud = (kind, at, v, long, c, size, { drag = 3, pull = 0, low = -99, grow = 1.5, sway = 0, show = .5, wait = 0, first = false } = {}) => { if (kind < 1.5) { const q = { kind, at, v, long, size, drag, pull, grow }; if (!room(q, first)) { held2 = Math.min(held2 + .25, .75); return -1; } size = q.size; grow = q.grow; show = Math.min(.95, show * (1 + held2)); held2 = 0; } if (kind > 1.5 && kind !== 4) glows = Math.max(glows, now + wait + long); return soft.put(...at, now + wait, ...v, long, ...c, size, kind, drag, pull, low, d() * 10, grow, sway, show); };
    function chip(at, v, c, size, shape, { drag = .5, spin = 14, long = 1e6, on = floorAt } = {}) { const g = shape === 5 ? 9 : G; let low = on(at[0], at[2]); let t = lands(at, v, drag, g, low + .012); const to = flown(at, v, drag, g, t), y = on(to[0], to[2]); if (Math.abs(y - low) > .05) { low = y; t = lands(at, v, drag, g, low + .012); } const form = [[.8, .75], [.09, .12], [.13, .8], [.05, .05], [.10, .75], [.012, .72]][shape]; bits.put(...at, now, ...v, long, ...c, size, shape, drag, t, low + .012, d() * 10, spin * (d() < .5 ? -1 : 1) * (.4 + d()), ...form); }
    const old = p => { const c = COLOR[p?.m] ?? [.4, .4, .4]; return !p ? c : DYED.has(p.m) ? p.tint ?? c : c.map((v, i) => v * (p.tint?.[i] ?? 1)); };

    const sways = house?.mesh?.sways, stir = sways?.list?.length ? stirring(worded(sways.list, map.parts), (at => i => at.get(i))(new Map(parts.boxes.map(b => [b.i, { lo: b.lo, hi: b.hi, lit: b.p.glow || b.p.m === 'lamp' }]))), parts.boxes.filter(b => !b.p.sways && !b.p.turn && (['box', 'quad', 'pierced'].includes(b.p.p) || ['extrude', 'arch'].includes(b.p.p) && Math.min(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]) < 1.5))) : null, gone2 = new WeakMap(), fires = (map?.fires ?? []).slice(0, 4).map((q, i) => ({ ...q, seed: i * .413 + .2, up: 0, next: 1 + d(), snap: 0 })); let swung = null, burn = 0, from2 = null;
    const fx = {
      map, house, stir, floorOf, live, close, small, get calm() { return calm(); }, wet: (x, z) => wet(x, z), get now() { return now; }, get heat() { return heat; }, get glows() { return now < glows || fires.length > 0; }, get sparks() { return now < glows; }, fires, warm: false,
      /** What is at a point on something solid: a name in TAKES, and the part. */
      what(at, face, is) { const p = map ? parts.at(at, face) : null; return { kind: kindOf(p?.m, is), part: p }; },
      /**
       * A round goes into something. at: where, way: which way it flew, face: the way the surface looks, is: what stopped it. ftlb: its energy. few: one of many pellets, or far away. Gives { kind, on, skips }: what it was, how it sounds, and whether the round went on.
       */
      impact(at, face, { way = face.map(v => -v), is, ftlb = 360, few = 1 } = {}) {
        const { kind, part } = fx.what(at, face, is), whole = kind === 'paper' ? sheetOf(parts.boxes, part, face) : null, T = TAKES[kind], k = bite(ftlb), R = T.wide / 12 * (T.hole === 8 ? ftlb > 900 ? .7 : 1 : k), spot = whole?.at ?? part?.at ?? at, out = face, bounce = unit(add(way, out, -2 * dot(way, out))), rest = calm() ? .35 : 1, some = few * LESS * rest, skips = d() < T.skips * (1 - .7 * Math.abs(dot(way, out)));
        if (T.hole >= 0) { const close = marks.reduce((n, m) => Math.max(n, 1 - len(sub(m, spot)) / (R * 2.2)), 0), was2 = old(part), dim = clamp(1 - close * 1.1, .12, 1), c = paled(T.pale, was2).map(v => mix(1, v, dim)), [u] = axes(face), side = part && T.hole === 1 && part.m !== 'panel' && Math.abs(u[part.long]) > .9 ? .5 : 0; const slot = holes.put(...spot, R * (.85 + d() * .35), ...face, T.hole + side, ...(whole?.clip ?? part?.clip ?? [9, 9, 9, 9]), ...c, d() * 7 + .1), hung = part && stir ? sways.of?.[part.i] ?? -1 : -1; for (let i = pinned.length - 1; i >= 0; i--) if (pinned[i].slot === slot && pinned[i].of === holes) pinned.splice(i, 1); if (hung >= 0 && !stir.things[hung].firm) pinned.push({ slot, hung, at: spot, x: 0, z: 0, of: holes }); marks.push(spot); if (marks.length > 90) marks.shift(); }
        const damp = out[1] > .5 && wet(spot[0], spot[2]), D = damp ? { ...T.dust, n: 1, hang: .7 } : T.dust, dyed = part && ['cloth', 'plaster', 'paper'].includes(kind) && part.tint ? D.c.map((v, i) => mix(v, part.tint[i], kind === 'cloth' ? .6 : .35)) : D.c, bit = part && ['cloth', 'paper'].includes(kind) && part.tint ? part.tint : T.chips.c;
        // the jet: a fast cone of powder straight out, and then what hangs there. On a phone, in quick fire (more than two hits in the last second and a half), only every second one adds its own: the hole, the chips and the sparks show the rest
        while (dusty.length && now - dusty[0].t > 1.6) dusty.shift(); const there = dusty.reduce((n, q) => n + (len(sub(q.at, spot)) < 3.5), 0), hangs = (D.n * (few < 1 ? .5 : 1) * (small ? .35 : 1) - 1) / (1 + there * .7), by = from2 ? clamp(len(sub(from2, spot)) / 10, .3, 1) : 1, jet = !small || dusty.length < 3 || d() < .45; dusty.push({ at: spot, t: now });   // where the air is full of dust already, a hit adds little that shows and costs as much. by: right in front of you a cloud would fill the view
        for (let i = jet ? 0 : 1, n = 1 + Math.max(0, Math.floor(hangs * by + d())); i < n; i++) { const v = jitter(i ? out : bounce, i ? .55 : .2), s = (i ? 2.2 + 4 * d() : 9) * k ** .5; cloud(0, add(spot, out, .02), v.map(x => x * s), (i ? D.hang : .5) * (.6 + .7 * d()), dyed, R * (i ? 2.1 : 1) * (small ? 1.12 : 1), { drag: i ? 5.5 : 9, pull: D.sink * 5.5, grow: i ? (4.6 + 2.4 * d()) * by ** .6 : 6, show: (i ? .62 + .16 * Math.min(1, there / 6) : .9) * rest * (few < 1 ? .7 : 1), low: -99, first: !i }); }
        for (let i = 0, n = Math.round(T.chips.n * some * clamp(k, .7, 1.5)); i < n; i++) { const v = jitter(d() < .3 ? bounce : out, .85), s = (3 + 13 * d() ** 2) * k ** .5, sh = T.chips.shape, z = T.chips.long / 24 * (.35 + d() ** 2 * 1.1) * k ** .5, light = .75 + .5 * d(); chip(add(spot, out, .03), v.map(x => x * s), bit.map(x => x * light), z, sh, { drag: sh === 3 || sh === 5 ? 3.4 : .7, spin: sh === 5 ? 5 : 16 }); }
        if (!calm()) for (let i = 0, n = Math.round((T.sparks + (skips ? 5 : 0)) * few * clamp(k, .6, 1.6)); i < n; i++) { const v = jitter(d() < .6 ? bounce : out, .55), s = (14 + 46 * d() ** 2) * k ** .4; cloud(2, add(spot, out, .02), v.map(x => x * s), .10 + .42 * d() ** 2, [1, 1, 1], .0045, { drag: 2.2, pull: G, low: floorAt(spot[0], spot[2]) + .01, grow: 0, sway: .016, show: .5 + d() }); }
        if (T.sparks > 3 && !calm()) cloud(5, add(spot, out, .03), [0, 0, 0], .035, [1, 1, 1], .10 * k, { show: T.sparks > 20 ? .5 : .16, grow: 0 });
        if (T.drops || damp) fx.splash(spot, k * few * (damp ? .6 : 1), Math.min(.8, few)); return { kind, on: T.on, skips, at: spot, part };
      },
      /** Steel on steel: a short fan of sparks where two blades touch. hard: 1 for a stroke that is met, less for one that is only held off. */
      clash(at, hard = 1) { if (calm()) return; const n = Math.round((small ? 12 : 24) * hard); for (let i = 0; i < n; i++) { const a = d() * TAU, up = d() * 1.3 - .35, s = (6 + 30 * d() ** 2) * hard ** .5, c = Math.sqrt(Math.max(0, 1 - Math.min(1, up * up))); cloud(2, at, [Math.cos(a) * c * s, up * s + 3, Math.sin(a) * c * s], .14 + .34 * d() ** 2, [1, 1, 1], .0045, { drag: 2.4, pull: G, low: floorAt(at[0], at[2]) + .01, grow: 0, sway: .016, show: .6 + d() }); } cloud(5, at, [0, 0, 0], .04, [1, 1, 1], .16 * hard, { show: .35, grow: 0 }); },
      /** Smoke somebody goes away under: a few big soft clouds that stand for about three seconds. */
      smother(at) { for (const q of hiding([at[0], floorAt(at[0], at[2]), at[2]], small, d)) { q.t = now; /* it has to hide what the rules hide, so the limit for dust does not make it smaller. It counts there, though: other dust waits meanwhile */ if (counted !== now) tally(); smokes.push(q); covered += Math.min(view.full, veilTo(q, 0, from2 ?? q.at, view.ahead, view.px, close)); soft.put(...q.at, now, ...q.v, q.long, .46, .47, .50, q.size, q.kind, q.drag, q.pull, -99, d() * 10, q.grow, .3, q.show); } },
      /** Water thrown up: by a round, or a foot. hard: 1 for a 9 mm, .3 for a walking step. */
      splash(at, hard = 1, few = 1) {
        const y = at[1] + .02; for (let i = 0, n = Math.round(30 * few * LESS); i < n; i++) { const a = d() * TAU, up = (4 + 11 * d()) * hard ** .6, o = (.6 + 2.6 * d()) * hard ** .5; cloud(4, [at[0], y, at[2]], [Math.cos(a) * o, up, Math.sin(a) * o], 1.2, [1, 1, 1], .007 + .013 * d() * hard ** .3, { drag: .8, pull: G, low: y - .03, grow: 0, sway: .012, show: .55 }); } cloud(0, [at[0], y + .1 * hard, at[2]], [0, 3.2 * hard ** .6, 0], .5, [.5, .53, .56], .14 * hard ** .5, { drag: 4, pull: 5, show: .20 * few, grow: 2 });
      },
      /** A foot coming down. on: the floor, from floorOf. run: hard enough to throw things up. */
      step(at, run, still = false) { const on = floorOf(at[0], at[2]); if (on === 'water' || map?.rain && wet(at[0], at[2])) fx.splash([at[0], floorAt(at[0], at[2]), at[2]], run ? .42 : .14, run ? .55 : .22); else if (run && !still && on !== 'marble' && on !== 'tile') cloud(0, [at[0], floorAt(at[0], at[2]) + .05, at[2]], [r1() * .5, .5, r1() * .5], 1.1, TAKES[on]?.dust.c ?? [.4, .4, .4], .12, { show: .07, grow: 3.4, drag: 4 }); return on; },
      /** Somebody is hit: the dust of their coat, and a short dark mist. lined: it was stopped. */
      body(at, way, { k = 1, lined = null, c = [.10, .10, .11], ftlb = 360, red = true } = {}) {
        const back = way.map(v => -v), s = bite(ftlb) * k ** .5, rest = calm() ? .4 : 1; for (let i = 0; i < 3; i++) cloud(0, add(at, back, .24), jitter(back, .7).map(v => v * (3 + 5 * d())), .7 + .7 * d(), c.map(v => v * .45 + .30), .10 * s, { drag: 6, pull: 1, grow: 4.5, show: .58 * rest });   /* it starts a hand's width out, as the shape a round is stopped by lies inside the coat */ for (let i = 0; i < 9 * k; i++) { const pale = .06 + .14 * d(); chip(add(at, back, .05), jitter(back, .9).map(v => v * (3 + 6 * d())), c.map(v => v * .8 + pale), .018 + .018 * d(), 5, { drag: 3.4, spin: 6 }); }
        if (lined) { if (!calm()) for (let i = 0; i < (lined === 'plate' || lined === 'helmet' ? 14 : 4); i++) cloud(2, add(at, back, .05), jitter(back, .9).map(v => v * (10 + 26 * d())), .10 + .2 * d(), [1, 1, 1], .004, { drag: 2.4, pull: G, low: floorAt(at[0], at[2]), grow: 0, sway: .015, show: .8 }); } else if (red) { cloud(0, add(at, back, .26), back.map(v => v * 2.4), .42, [.060, .007, .008], .09 * s, { drag: 6, pull: 2, grow: 3.6, show: .52 * rest }); cloud(0, add(at, way, .5), way.map(v => v * 4), .5, [.055, .006, .007], .07 * s, { drag: 6, pull: 2, grow: 4, show: .38 * rest * (ftlb > 700 ? 1.2 : .6) }); }
      },
      /** The stains there are, for tests and for counting. */
      stains: () => stains,
      /**
       * Blood lands on something. at, face: where, as for impact(). kind: one of STAIN. R: how wide, in feet, half across. v: how it came in; or turn and long. much: how thick, wait: in how many seconds.
       * Gives { slot, kind, R, clip, at, on }, or null where none stays: in water, on leaves, and past the edge of a small thing.
       */
      stain(at, face, kind, R, { v = null, turn = db() * TAU, long = 1, much = 1, wait = 0, is } = {}) {
        const { kind: on, part } = fx.what(at, face, is); if (SHEDS.has(on)) return null; if (part && !part.box.flat) { const b = part.box; R = Math.min(R, Math.min(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]) * .2); if (R < .015) return null; }
        if (v) ({ long, turn } = slant(v, face)); if (kind === STAIN.drip) long = Math.min(long, 2.2); const spot = part?.at ?? at, clip = part?.clip ?? [9, 9, 9, 9], under = old(part), c = BLOOD.map((x, i) => clamp(x / Math.max(under[i], .03), 0, 1.5)), rain = face[1] > .5 ? wet(spot[0], spot[2]) : wet(spot[0] + face[0] * .3, spot[2] + face[2] * .3), soaks = on === 'cloth' ? .72 : 1;
        const slot = stains.put(...spot, R, ...face, kind, ...clip, ...c, db() * 7 + .1, turn, long, now + wait, Math.max(.05, much * soaks) * (rain ? -1 : 1)), hung = part && stir ? sways.of?.[part.i] ?? -1 : -1; for (let i = pinned.length - 1; i >= 0; i--) if (pinned[i].slot === slot && pinned[i].of === stains) pinned.splice(i, 1); if (hung >= 0 && !stir.things[hung].firm) pinned.push({ slot, hung, at: spot, x: 0, z: 0, of: stains }); return { slot, kind, R, clip, at: spot, on };
      },
      /**
       * A wound throws blood: some back at whoever made it, more on with the round, and drops straight down. at: where it went in, way: which way. ftlb, out, much: as for spray(). cut: the way a blade went, in the place, or true for a thrust. panes: whole sheets of glass, which stop it.
       */
      bleed(at, way, { ftlb = 360, out = true, cut = null, much = 1, panes = null } = {}) {
        if (!meets) return 0; const side = unit(cross([0, 1, 0], Math.abs(way[1]) > .98 ? [0, 0, 1] : way)), up = cross(way, side), into = v => [0, 1, 2].map(i => side[i] * v[0] + up[i] * v[1] + way[i] * v[2]), local = Array.isArray(cut) ? [dot(cut, side), dot(cut, up), dot(cut, way)] : cut, k = bite(ftlb); let n = 0;
        const stops = (o, w, most) => { const m = meets(o, w, most); for (const p of panes ?? []) { if (p.broken) continue; let a = 0, b = m?.far ?? most; for (let i = 0; i < 3 && a <= b; i++) { const lo = p.at[i] - .01, hi = p.to[i] + .01; if (Math.abs(w[i]) < 1e-9) { if (o[i] < lo || o[i] > hi) b = -1; continue; } const x = (lo - o[i]) / w[i], y = (hi - o[i]) / w[i]; a = Math.max(a, Math.min(x, y)); b = Math.min(b, Math.max(x, y)); } if (a <= b && b >= 0) return { far: a, face: null }; } return m; };
        for (const q of spray({ ftlb, out, cut: local, much }, db)) {
          if (small && !q.main && q.kind !== STAIN.drip && db() < .35) continue; const v = into(q.v), hit = carried(at, v, stops); if (!hit?.face) continue;
          const R = Math.min(1.7, q.R + q.opens * hit.far), s = fx.stain(hit.at, hit.face, q.kind, R, { v: hit.v, much: q.much * Math.exp(-hit.far / 16), wait: hit.t, is: hit.box?.is }); if (!s) continue; n++;
          if (q.main && Math.abs(hit.face[1]) < .3 && hit.far < 5.5 && R > .22 && s.on !== 'cloth') { const [a, b] = axes(hit.face); for (let i = 0, m = 1 + Math.floor(db() * 2.4 * much * k ** .4); i < m; i++) { const x = (db() * 2 - 1) * s.R * .22, y = (db() * 2 - 1) * s.R * .16, L = Math.min((.35 + 1.2 * db()) * Math.sqrt(k), s.clip[2] + y - .03), w = .034 + .022 * db(); if (L < .15 || x < -s.clip[0] || x > s.clip[1] || y > s.clip[3]) continue; const p = add(add(s.at, a, x), b, y); fx.stain(p, hit.face, STAIN.run, w, { turn: -Math.PI / 2, long: L / 2 / w, much: .9, wait: hit.t + .25 + db() * .5, is: hit.box?.is }); } }
        }
        if (!calm()) for (let i = 0, m = Math.round((out ? 15 : 8) * much * LESS); i < m; i++) { const on = out && db() < .7 ? 1 : -1, v = into([(db() * 2 - 1) * 5, (db() * 2 - 1) * 4 + 1, on * (6 + 16 * db() * k ** .4)]), g = lands(at, v, 1.3, G, floorAt(at[0], at[2]), 1.2); chip(add(at, way, on > 0 ? .55 : -.1), v, BLOOD.map(x => x * 1.3), .006 + .012 * db() ** 2, 0, { drag: 1.3, long: Math.min(g, .22 + .5 * db()) }); }
        return n;
      },
      /** Every stain is gone. */
      clean() { stains.data.fill(0); stains.all(); for (let i = pinned.length - 1; i >= 0; i--) if (pinned[i].of === stains) pinned.splice(i, 1); },
      /** What gathers under somebody who lies there. */
      pool(x, z, R = 1.2) { return fx.stain([x, floorAt(x, z), z], [0, 1, 0], STAIN.pool, R, { long: 1 + .25 * db() }); },
      /** Drops from somebody who walks on, wounded. v: how they move, [x, z]. */
      trail(x, z, v = [0, 0], much = 1) { for (let i = 0, n = 1 + (db() < .4 * much); i < n; i++) { const a = x + (db() - .5) * .5, b = z + (db() - .5) * .5; fx.stain([a, floorAt(a, b), b], [0, 1, 0], STAIN.drip, .035 + .05 * db() * much, { v: [v[0], -13, v[1]], much: .9, wait: .25 }); } },
      /** A muzzle flash with its smoke. at: the muzzle, way: where it points. gun: { kind, inches, ftlb, hush }. mine: it is yours, close to your eye. */
      flash(at, way, gun = {}, { mine = false, up = [0, 1, 0] } = {}) {
        const lit = [], S = flashOf(gun), hot = S.hot * (calm() ? .3 : 1), last2 = .034, ftlb = gun.ftlb ?? 400, side = unit(cross(way, up)), over = cross(side, way), roll = d() * TAU, c = [1, 1, 1]; if (S.hot > .3 || d() < .35) {
          lit.push(cloud(5, add(at, way, .10 * S.long), [0, 0, 0], last2, c, S.ball * (.7 + .4 * d()) * (mine ? .7 : 1), { show: hot * (mine ? .26 : .8), grow: 0 })); for (let i = 0; i < (gun.hush ? 1 : 3); i++) lit.push(cloud(3, at, jitter(way, .16).map(v => v * 2), last2 * (.8 + .5 * d()), c, .085 * S.long * (.7 + .8 * d()) + .02, { drag: 1, grow: 0, sway: S.long * (.6 + .8 * d()), show: hot }));
          for (let i = 0; i < S.arms; i++) { const a = roll + i / S.arms * TAU + r1() * .25, k = .55 + .7 * d(), o = add(side.map(v => v * Math.cos(a)), over, Math.sin(a)), dir = unit(add(o.map(v => v * S.spread), way, .75)); lit.push(cloud(3, at, dir.map(v => v * 2), last2 * (.7 + .5 * d()), c, .040 * S.long * k + .010, { drag: 1, grow: 0, sway: S.long * .78 * k, show: hot * .8 })); }
          if (!calm()) for (let i = 0, n = Math.round((gun.kind === 'shotgun' ? 9 : 4) * S.hot * LESS); i < n; i++) cloud(2, at, jitter(way, .4).map(v => v * (22 + 40 * d())), .08 + .16 * d(), c, .004, { drag: 4, pull: G, low: floorAt(at[0], at[2]), grow: 0, sway: .012, show: .5 });
        }
        if (stir && !calm()) stir.blast(at, way, clamp(Math.sqrt(ftlb / 1300), .3, 1.5) * (gun.hush ? .25 : 1));
        if (mine) onGun = { at: [...at], lit, when: now }; const more = clamp(ftlb / 1300, .35, 1.6); const full = small ? 1 : 3, puffs = small ? (d() < (mine && heat < .15 ? 1 : .45) ? 1 : 0) : !mine ? 2 : heat > .7 ? 1 : heat > .3 ? 2 : full, each = small ? 1.45 : (full / puffs) ** .6;      // in a long burst the air is full of smoke already: fewer clouds, each a little thicker, look the same and cost a third
        for (let j = 0; j < puffs; j++) { const i = puffs === 1 ? Math.floor(d() * 3) : j, s = 2.5 + 7 * (2 - i) * d(); cloud(1, add(at, way, .15 + .2 * i), add(jitter(way, .22).map(v => v * s), [0, 1, 0], .3), (1.1 + 1.4 * d()) * more ** .4, [.44, .45, .48], (.07 + .05 * i) * more ** .3, { drag: 4.2, pull: -.9, grow: small ? 3 : 3.7, sway: .7, show: (mine ? .11 : .20) * each * more ** .5 * (gun.hush ? .8 : 1) }); }
      },
      /** Your gun kicks while its flash still burns, so the flames go where the muzzle goes. */
      pin(at) { if (!onGun || now - onGun.when > .06) { onGun = null; return; } const by = sub(at, onGun.at); for (const i of onGun.lit) soft.shift(i, by); onGun.at = [...at]; },
      /** An empty case, or a magazine, comes loose. form: 0 pistol case, 1 rifle case, 2 shotgun hull, 3 a straight magazine, 4 a bent one. size: [length, width, depth] in inches. */
      drop(form, at, v, { size, q = [0, 0, 0, 1], spin = [r1() * 30, r1() * 30, r1() * 30], bounce = 1, smokes = false } = {}) { const [l, w, z = w] = size.map(x => x / 12), b = { form, at: [...at], v: [...v], q, spin, half: l / 2, r: w / 2, deep: z / 2, long: l, seed: d(), bounce, rolls: form < 3, still: false }, R = loose[form]; b.i = R.put(...new Array(12).fill(0)); for (let i = live.length - 1; i >= 0; i--) if (live[i].form === form && live[i].i === b.i) live.splice(i, 1); live.push(b); place(b); if (smokes) for (let i = 0; i < 2; i++) cloud(1, at, v.map(x => x * .4), .5, [.45, .45, .47], .018, { drag: 3, pull: -.6, grow: 3, show: .10 }); return b; },
      /** The case of a round, thrown out of a gun to its right. shell: [length, width] in inches, and more than 0 when its neck is narrower. to: { at, way: where it goes, ahead: where the gun points, carry: how fast the shooter moves }. */
      eject(shell, kind, { at, way, ahead, carry = [0, 0, 0] }) { const [l, w, neck] = shell, s = (kind === 'rifle' || kind === 'smg' ? 12 : kind === 'shotgun' ? 8.5 : 9) * (.8 + .4 * d()), v = add(add(jitter(way, .16).map(x => x * s), carry), ahead, r1() * .8); return fx.drop(kind === 'shotgun' ? 2 : neck > 0 ? 1 : 0, at, v, { size: [l, w], q: lookQ(ahead, [0, 1, 0]), spin: add([r1() * 9, r1() * 9, r1() * 9], cross(ahead, way), 24 + 20 * d()), smokes: true }); },
      /** An empty magazine falls out of the grip. */
      magazine(kind, rounds, { at, ahead, carry = [0, 0, 0] }) { const pistol = kind === 'pistol', long = pistol ? clamp(2.6 + rounds * .115, 3.6, 6.5) : clamp(2.4 + rounds * .165, 3.2, 9.5); fx.drop(pistol || rounds < 21 ? 3 : 4, at, add(carry, [r1() * .5, -2.6, r1() * .5]), { size: [long, pistol ? .86 : .92, pistol ? 1.25 : 2.35], q: lookQ([0, 1, 0], ahead), spin: [r1() * 3, r1() * 2, r1() * 3], bounce: .55 }); },
      /** Smoke that curls from a hot barrel. add: how hot this shot made it, 0 to 1. */
      warmed(k) { heat = Math.min(1.6, heat + k); },
      /** Breath you can see, in the cold. at: a mouth. way: where it faces. hard: 0 to 1. */
      breath(at, way, hard = .3) { for (let i = 0; i < 3; i++) cloud(1, add(at, way, .02 + .03 * i), add(jitter(way, .18).map(v => v * (1.5 + 2 * hard)), [0, -1, 0], .25), 1.1 + .7 * d(), [.78, .80, .84], .055 + .02 * i, { drag: 3.2, pull: -.35, grow: 4.4, sway: .3, show: .26 + .16 * hard, wait: i * .09 }); },
      /** A glass somebody let go of reaches the floor: big pieces that stay close, splinters that fly, what was in it, and the ice, which slides on. v: how it came down. */
      spill(at, v = [0, 0, 0]) {
        const y = floorAt(at[0], at[2]), mid = [at[0], y + .07, at[2]], on = [v[0] * .35, 0, v[2] * .35]; for (let i = 0, n = Math.round(36 * LESS); i < n; i++) { const big = i % 5 === 0, u = jitter([0, .55, 0], 1); u[1] = Math.abs(u[1]); chip(add(mid, [r1() * .09, .02, r1() * .09]), add(u.map(x => x * (big ? .7 + 1.7 * d() : 1.5 + 5.5 * d())), on), [.30, .36, .35], big ? .055 + .05 * d() : .015 + .03 * d() ** 2, 4, { drag: .6 }); }
        for (let i = 0; i < 2; i++) { const a = d() * TAU, s = 1.6 + 2.2 * d(); chip(add(mid, [0, .03, 0]), add([Math.cos(a) * s, 1.1 + d(), Math.sin(a) * s], on), [.52, .58, .62], .055, 0, { drag: .9, spin: 7 }); } for (let i = 0, n = Math.round(16 * LESS); i < n; i++) cloud(4, mid, add(jitter([0, .7, 0], 1).map(x => Math.abs(x) * x / Math.abs(x || 1) * (1.5 + 4 * d())), on), 1, [1, 1, 1], .010 + .012 * d(), { drag: .8, pull: G, low: y - .03, grow: 0, sway: .014, show: .5 }); sound('bottle', { at: mid });
      },
      /** Bottles, glasses and bare lamps a round passes on its way: they break, and it goes on. Only where the stage can take a part away. Gives how many broke. */
      through(from, way, far, ftlb = 360) {
        if (!house?.part) return 0; breakable ??= parts.boxes.filter(b => !gone.has(b.i) && ['bottle', 'lamp'].includes(b.p.m) && ['lathe', 'cyl', 'rod'].includes(b.p.p) && Math.max(...b.hi.map((v, i) => v - b.lo[i])) < 1.7); let n = 0; for (const b of breakable) { if (gone.has(b.i) || n > 5) continue; let t0 = .3, t1 = far; for (let k = 0; k < 3 && t0 <= t1; k++) { const w = Math.abs(way[k]) < 1e-9 ? 1e-9 : way[k]; let a = (b.lo[k] - .02 - from[k]) / w, c = (b.hi[k] + .02 - from[k]) / w; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); } if (t0 > t1) continue; fx.shatter(b, add(from, way, (t0 + t1) / 2), way, ftlb); n++; } return n;
      },
      shatter(b, at, way, ftlb = 360) {
        gone.add(b.i); const lamp = b.p.m === 'lamp', mid = b.lo.map((v, i) => (v + b.hi[i]) / 2), size = b.hi.map((v, i) => v - b.lo[i]), c = lamp ? [.62, .60, .55] : (b.p.tint ?? [.16, .24, .15]).map(v => v * .8 + .05); house.part(b.i, { gone: true }); for (const o of parts.boxes) if (!gone.has(o.i) && (!lamp || o.p.m === b.p.m) && o.lo[0] >= b.lo[0] - .02 && o.hi[0] <= b.hi[0] + .02 && o.lo[2] >= b.lo[2] - .02 && o.hi[2] <= b.hi[2] + .02 && o.lo[1] >= b.lo[1] - .1 && o.hi[1] <= b.hi[1] + .25) { gone.add(o.i); house.part(o.i, { gone: true }); }      // what is on a bottle goes with it: neck, cap and label. A lamp's metal stays
        const on = topOf(parts.boxes.filter(o => !gone.has(o.i)), mid, b.lo[1] + .1, floorAt);   // the table it stood on, or the floor
        for (let i = 0, n = Math.round(38 * LESS); i < n; i++) { const big = i % 4 === 0, p = mid.map((v, k) => v + r1() * size[k] * .42), v = add(jitter([0, .3, 0], 1).map(x => x * (big ? .6 + 1.6 * d() : 1.5 + 6 * d())), way, big ? .5 + 1.5 * d() : 2 + 5 * d() * bite(ftlb)); chip(p, v, c, big ? .075 + .055 * d() : .018 + .037 * d() ** 2, 4, { drag: .6, on }); }   /* the big pieces stay close, the splinters fly */ if (!lamp) for (let i = 0; i < 16 * LESS; i++) cloud(4, mid, add(jitter([0, .5, 0], 1).map(x => x * (2 + 5 * d())), way, 4 * d()), 1.1, [1, 1, 1], .012 + .012 * d(), { drag: .8, pull: G, low: floorAt(mid[0], mid[2]), grow: 0, sway: .014, show: .5 }); cloud(0, mid, way.map(v => v * 1.5), .6, [.5, .5, .5], .10, { show: .14, grow: 3, drag: 5 });
        if (lamp) { const l = (map.lights ?? []).findIndex(q => q.is === 'globe' && len(sub(q.at, mid)) < .7); if (l >= 0) house.lamp?.(l); if (!calm()) { cloud(5, mid, [0, 0, 0], .05, [1, 1, 1], .5, { show: .5, grow: 0 }); for (let i = 0; i < 12; i++) cloud(2, mid, jitter([0, .3, 0], 1).map(x => x * (6 + 16 * d())), .3 + .5 * d(), [1, 1, 1], .005, { drag: 1.4, pull: G, low: floorAt(mid[0], mid[2]), grow: 0, sway: .018, show: .8 }); } } sound('bottle', { at: mid, lamp });
      },
      /** What moves in this frame, for f.sway: see stirring(). t: f.t. folk: everybody who could brush past something, [{ of, x, z, low }]: how fast they go is worked out from where they were. doors: rows of what somebody else moves (wits.js), so that the holes in it go with it. */
      sway(t, folk, eye, doors = null) {
        const carry = rows => { for (const h of pinned) { const r = rows.find(q => q[0] === h.hung) ?? doors?.find(q => q[0] === h.hung), [x, z] = r ? moved(stir.things[h.hung], r, h.at) : NIL; if (x !== h.x || z !== h.z) { h.of.shift(h.slot, [x - h.x, 0, z - h.z]); h.x = x; h.z = z; } } return rows; }; if (!stir) return NONE; if (calm()) return doors ? carry(NONE) : NONE; const dt = swung == null ? 0 : clamp(t - swung, 0, .1); swung = t; if (dt > 0) for (const q of folk) { const p = gone2.get(q.of); if (p) { stir.walks(q.x, q.z, q.low, (q.x - p[0]) / dt, (q.z - p[1]) / dt, dt); p[0] = q.x; p[1] = q.z; } else gone2.set(q.of, [q.x, q.z]); } return carry(stir.frame(dt, eye, small ? 8 : 16));
      },
      /** How the picture is taken in this frame, from draw(): what smoke costs depends on it. */
      sees(s) { view.px = s.F * s.h / 2; view.full = s.w * s.h; view.ahead = s.ahead ?? null; }, get covered() { let n = 0; for (const s of smokes) n += Math.min(view.full, veil(s, now - s.t, from2 ?? s.at, view.ahead, view.px, close)); return n; }, get crowd() { return crowd; },
      /** A round went from here to there: what hangs close to its way moves. */
      passes(from, way, far, ftlb) { if (stir && !calm()) stir.passes(from, way, far, ftlb); },
      /** Hands over what the picture is of. g: { late(f): called when the picture is about to be drawn, once everything in it is known; it gives your muzzle, { at, way }. busy: the barrel is not still. heads: [{ of, at, way, hard }], whose breath shows }. */
      frame(f, g = {}) { fx.f = f; fx.g = g; crowd = 0; if (f?.eye) for (const { of } of f.people ?? []) if (of?.at && !of.down && Math.hypot(of.at[0] - f.eye[0], of.at[2] - f.eye[2]) < 40) crowd++; return fx; },
      move(t, eye) { from2 = eye ?? from2;
        const dt = was == null ? 0 : clamp(t - was, 0, .1); was = now = t; if (fx.g?.late) fx.g.muzzle = fx.g.late(fx.f); if (!dt) return; const rest = calm();
        for (const b of live) { if (b.still) continue; let hard = 0; for (let k = 0, n = Math.max(1, Math.ceil(dt / .009)); k < n && !b.still; k++) hard = Math.max(hard, tumble(b, dt / n, world)); place(b); if (hard > 1.3 && (b.n ?? 0) < 7 && now - (b.rang ?? -9) > .035) { b.rang = now; const on = FLOOR[floorOf(b.at[0], b.at[2])]?.[2] ?? 'stone'; sound(b.form < 3 ? 'case' : 'mag', { at: [...b.at], on, form: b.form, size: clamp((b.long * 12 - .7) / 2), hard: clamp(hard / 14) }); if (on === 'water') fx.splash([b.at[0], floorAt(b.at[0], b.at[2]), b.at[2]], .05, .12); } }
        const m = fx.g?.muzzle; if (heat > .28 && m && !fx.g.busy && (wisp -= dt) < 0) { wisp = small ? .18 : .045; const k = clamp((heat - .28) / 1.1); cloud(1, m.at, [r1() * .15, .55 + .3 * k, r1() * .15], .9 + 1.0 * d(), [.46, .47, .50], .012 + .010 * k, { drag: .9, pull: -.5, grow: 5.5, sway: 1.3, show: (rest ? .05 : .10) + .13 * k }); } heat = Math.max(0, heat - dt * (heat > 1 ? .22 : .11));
        if (cold && !rest && now - puffed > .12) { puffed = now; for (const h of fx.g?.heads ?? []) { const long = mix(3.6, 1.5, h.hard ?? .2), k = (now + (h.seed ?? 0) * 7) / long; if (Math.floor(k) !== h.of.breathed) { const first = h.of.breathed == null; h.of.breathed = Math.floor(k); if (!first) fx.breath(h.at, h.way, h.hard ?? .2); } } }
        if (fires.length) { burn += dt * (rest ? .28 : 1); for (const q of fires) blaze(q, dt, eye, rest); }
        if (map && (drip -= dt) < 0 && meets) drips(eye);
      },
      send() { if (owner !== fx) { owner = fx; for (const r of [soft, bits, holes, stains, ...loose]) r.all(); } soft.send(gpu.soft.b); bits.send(gpu.bits.b); holes.send(gpu.holes.b); stains.send(gpu.stains.b); loose.forEach((r, i) => r.send(gpu.loose[i].b)); return { soft: soft.count, bits: bits.count, holes: holes.count, stains: stains.count, loose: loose.map(r => r.count) }; },
      /** The lamps that shine through the dust near you, six at most. */
      cones(eye, level) { if (!map?.lights) return []; if (now - air > .4 || !fx.near) { air = now; fx.near = map.lights.map((l, i) => ({ l, i, far: len(sub(l.at, eye)) })).filter(o => o.l.is === 'spot' && (o.l.wide ?? .5) < .9 && o.far < 34 && o.l.dir).sort((a, b) => a.far - b.far).slice(0, 6); } return fx.near.map(({ l }) => ({ at: l.at, dir: l.dir, wide: l.wide ?? .5, c: l.c.map(v => v * l.power * (level?.[l.g ?? 0] ?? 1) / (2 * Math.PI * (1 - Math.cos(l.wide ?? .5)))) })); },
    };
    const gone = new Set(); let breakable = null, edges = null, grates = null; const wet = (x, z) => (map?.rain?.boxes ?? []).some(b => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
    function place(b) { loose[b.form].over(b.i, [...b.at, b.long, ...b.q, b.r, floorAt(b.at[0], b.at[2]), b.form > 2 ? 1 : 0, b.deep]); }
    /** An open fire: how high it burns, with its lamps, and the sparks and the crackle it gives off now and then. */
    function blaze(q, dt, eye, rest) {
      q.up += (clamp(fx.f?.levels?.[q.g ?? 0] ?? 1) - q.up) * (dt > 0 && q.lit ? 1 - Math.exp(-dt * 3) : 1); q.lit = true; if (q.up < .1) return; const far = Math.hypot(q.at[0] - eye[0], q.at[1] - eye[1], q.at[2] - eye[2]); if (far > 46) return;
      const root2 = () => [q.at[0] + r1() * q.size[0] * .4, q.at[1] + .1 + d() * .5, q.at[2] + r1() * q.size[2] * .36];
      if ((q.next -= dt) < 0) { const burst = d() < .16; q.next = burst ? 1.5 + 3 * d() : .5 + 2.4 * d(); if (!rest) for (let i = 0, n = burst ? 5 : 1; i < n; i++) cloud(2, root2(), [r1() * .7, 2.4 + 2.6 * d(), r1() * .7], .5 + .9 * d(), [1, 1, 1], .0045, { drag: .7, pull: -2.2, grow: 0, sway: .02, show: .5 + .3 * d() }); if (burst) sound('ember', { at: q.at, hard: .5 + .5 * d() }); }
      if ((q.snap -= dt) < 0) { q.snap = .10 + .75 * d() ** 2; sound('ember', { at: q.at, hard: .08 + .32 * d() ** 2 }); }
    }
    /** The fires a view can see: [{ q, near }], near: 1 when it fills the picture. */
    fx.seen = (P, F) => fires.filter(q => q.up > .04).map(q => { const m = [q.at[0], q.at[1] + q.size[1] / 2, q.at[2]], R = Math.hypot(...q.size) / 2 + .2, c = [0, 1, 3].map(r => P[r] * m[0] + P[4 + r] * m[1] + P[8 + r] * m[2] + P[12 + r]), wide = r => Math.hypot(P[r], P[4 + r], P[8 + r]); return c[2] < -R || c[2] > 110 || Math.abs(c[0]) > c[2] + R * wide(0) || Math.abs(c[1]) > c[2] + R * wide(1) ? null : { q, near: q.size[1] * F / Math.max(c[2], .5) / 2 }; }).filter(Boolean);
    fx.rise = () => { const go = (s, a) => { const k = burn * s; return [k * Math.cos(a) % 1, k * Math.sin(a) % 1]; }; return [...go(.41, 2.124), ...go(.74, .907)]; };
    /** Drops that fall from the edge of a roof or a wet vault near you, and steam from every other cover in the road. */
    function drips(eye) {
      const rain = map.rain?.boxes, under = map.id === 'under'; if (!rain && !under) { drip = 1e9; return; } drip = rain ? .035 : .28; if (small) drip *= 2;
      let x, z; if (rain) { edges ??= rain.flatMap(b => [[b[0], b[2], b[0], b[3], -1, 0], [b[1], b[2], b[1], b[3], 1, 0], [b[0], b[2], b[1], b[2], 0, -1], [b[0], b[3], b[1], b[3], 0, 1]]); const e = edges[Math.floor(d() * edges.length)], u = d(); x = mix(e[0], e[2], u) + e[4] * .12; z = mix(e[1], e[3], u) + e[5] * .12; } else { x = eye[0] + r1() * 22; z = eye[2] + r1() * 22; }
      if (Math.hypot(x - eye[0], z - eye[2]) < 34) { const y = floorAt(x, z), top = meets([x, y + 3, z], [0, 1, 0], 30); if (top && top.far > 3 && top.far < 26) { const h = top.far + 3, t = Math.sqrt(2 * h / G); cloud(4, [x, y + h - .05, z], [0, -.1, 0], t * 1.02, [1, 1, 1], .011, { drag: .05, pull: G, low: y, grow: 0, sway: .02, show: .5 }); waits.push([now + t, () => { fx.splash([x, y, z], .07, .14); if (under) sound('drip', { at: [x, y, z] }); }]); } }
      for (let i = waits.length - 1; i >= 0; i--) if (waits[i][0] <= now) waits.splice(i, 1)[0][1]();
      if (rain) { grates ??= parts.boxes.filter(b => b.p.m === 'steel' && (b.flat || b.p.p === 'cyl') && b.hi[1] < .14 && b.hi[0] - b.lo[0] > .9 && b.hi[2] - b.lo[2] > .9 && b.hi[0] - b.lo[0] < 6 && b.hi[2] - b.lo[2] < 6).map(b => [(b.lo[0] + b.hi[0]) / 2, b.hi[1], (b.lo[2] + b.hi[2]) / 2, (b.hi[0] - b.lo[0]) / 2]).filter((_, i) => i % 2 === 0); const s = grates.length && d() < .22 && grates[Math.floor(d() * grates.length)]; if (s && Math.hypot(s[0] - eye[0], s[2] - eye[2]) < 60) cloud(1, [s[0] + r1() * .7 * s[3], s[1], s[2] + r1() * .7 * s[3]], [r1() * .2, 1.2 + d(), r1() * .2], 3.6 + 1.6 * d(), [2.1, 2.1, 2.15], .34, { drag: .35, pull: -.25, grow: 3.2, sway: 1, show: .30 }); /* more than white: steam passes on the light behind it */ }
    }
    return fx;
  }
  /**
   * What leaves a gun in your own hands: its flash and smoke, the case, and the old magazine. They wait for the end of the frame, when the gun has been put where you see it.
   * fx: from open(). held(): the weapon in your hands, as train.js has it. vel(): how fast you move, [x, z]. later(seconds, f), dice(): the game's own.
   * fired(w), dropped(w): what happened. late(f): for frame(); gives where your muzzle is.
   */
  function yours({ fx, held, vel, later, dice: roll }) {
    const wait = [];
    /** Where the muzzle and the port the cases leave by are, in this frame. train.js says so (f.muzzle, f.port) when it can; otherwise it is worked out from how the gun is drawn. The gun has a lens of its own, so both are moved to where you see them. */
    function gunNow(f, w) {
      const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw), cp = Math.cos(f.pitch), sp = Math.sin(f.pitch), L = root.House?.facing?.(f.yaw, f.pitch, f.roll) ?? { ahead: [sy * cp, sp, cy * cp], right: [cy, 0, -sy], up: [-sy * sp, cp, -cy * sp] }, k = (f.gunF ?? f.F) / f.F, inch = root.House?.FOOT ?? .816, put = m => { const far = m[2] / inch; return f.eye.map((x, i) => x + L.ahead[i] * far + L.right[i] * m[0] / m[2] * k * far + L.up[i] * m[1] / m[2] * k * far); };
      const fr = w.frame, long = fr ? fr[2] - fr[0] : 1, on = f.thing && fr ? x => put(onGun(f.thing, [x, 0])) : null, pistol = w.kind === 'pistol', guess = (a, u, r) => f.eye.map((x, i) => x + L.ahead[i] * a - L.up[i] * u + L.right[i] * r);
      return { L, muzzle: f.muzzle ?? { at: on ? on(fr[2]) : guess(pistol ? 1.9 : 2.6, .16, 0), way: L.ahead }, port: f.port ?? { at: on ? on(fr[0] + long * (pistol ? .42 : w.kind === 'shotgun' ? .44 : .46)) : guess(pistol ? 1.25 : .9, .2, .05) } };
    }
    return {
      fired(w) { wait.push(['shot', w]); }, dropped(w) { wait.push(['mag', w]); },
      late(f) {
        const w = held(); if (!w || w.blade) { wait.length = 0; return null; } const { muzzle, port, L } = gunNow(f, w), v = vel() ?? [0, 0], carry = [v[0], 0, v[1]]; fx.pin(muzzle.at);
        for (const [what, q] of wait.splice(0)) {
          if (what === 'shot') {
            fx.flash(muzzle.at, muzzle.way, { kind: q.kind, inches: q.inches, ftlb: q.rows?.[0]?.ftlb ?? 400, hush: q.hush }, { mine: true, up: L.up }); fx.warmed((q.kind === 'pistol' ? .085 : q.kind === 'shotgun' ? .30 : .12) * (q.hush ? 1.5 : 1)); if (!q.shell || q.loads === 'revolver') continue;
            const out = L.right.map((x, i) => x * .92 + L.up[i] * .5 - L.ahead[i] * (q.kind === 'rifle' ? -.12 : .22)), throwIt = () => { const n = gunNow(fx.f ?? f, q); fx.eject(q.shell, q.kind, { at: n.port.at, way: n.port.way ?? out, ahead: n.L.ahead, carry }); }; if (q.loads === 'self') throwIt(); else later(q.loads === 'bolt' ? .55 : .32, throwIt);
          } else { const mine = q.feed.how === 'mag' && root.Arms?.held && f.arms, at = L.up.map((x, i) => port.at[i] - x * (mine ? 2.4 : .32) - L.ahead[i] * (q.kind === 'pistol' ? .12 : -.12)), shell = q.shell ?? [1.29, .38]; if (q.feed.how === 'wheel') for (let i = 0; i < Math.min(q.feed.rounds, 8); i++) fx.drop(0, at.map(x => x + (roll() - .5) * .08), carry.map((x, k) => x + (k === 1 ? -1.5 : (roll() - .5) * 1.6)), { size: shell.slice(0, 2) }); else fx.magazine(q.kind, q.feed.rounds, { at, ahead: L.ahead, carry: mine ? [carry[0], 2.6, carry[2]] : carry }); }
        } return muzzle;
      },
    };
  }
  /* what the places' materials look like on average, for how much paler a hole is than what it is in. The same numbers as STUFF in stage.js, which wins when it is there */
  const COLOR = Object.fromEntries(Object.entries(root.Stage?.core?.STUFF ?? {}).map(([k, v]) => [k, v.c])), DYED = new Set(Object.entries(root.Stage?.core?.STUFF ?? {}).filter(([, v]) => v.dye).map(([k]) => k));

  /* ---------- a frame ---------- */
  /** Draws it all. s: what the stage hands over, written down at the top of e_stage.js. A place with no `glsl` and `tell` gets one plain light, from light(eye). */
  const PLUME = 2.4, BEND = .015;      // how far above the flames the air still trembles, in feet, and how much it bends light at most, in radians
  const leave = new Set();       // for measuring and for finding faults: what not to draw
  /** The sheets of every fire in view: fewer when one fills the picture. */
  function blazes(u, list, fx) { gl.uniform4fv(u.uRise, fx.rise()); gl.bindVertexArray(gpu.none); for (const { q, near } of list) { gl.uniform4f(u.uFA, ...q.at, q.seed); gl.uniform4f(u.uFB, ...q.size, q.up); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, near > .8 ? 3 : 5); } }
  function draw(fx, s) {
    if (!fx) return; const glsl = s.glsl ?? PLAIN; fx.sees(s); fx.move(s.t, s.eye); if (!ask(glsl)) { if (!fx.warm) return; while (!ask(glsl)); } const K = kits.get(glsl).done, n = fx.send(), px = s.F * s.h / 2, pre = s.pre ?? 1, hot = s.hot ? s.hot([1, 1, 1]) : [1, 1, 1].map(v => v * (s.mid ?? .3) * pre), least = fx.warm ? 1 : 0;
    const plain = u => { const l = s.light?.(s.eye) ?? { c: [.4, .4, .4], way: [0, .5, 0] }, a = new Float32Array(16), c = new Float32Array(16); (s.points ?? []).slice(0, 4).forEach((p, i) => { a.set(p.at, i * 4); c.set(p.c, i * 4); }); gl.uniform3fv(u.uEye, s.eye); if (u.uAll) gl.uniform3fv(u.uAll, l.c); if (u.uWayOf) gl.uniform3fv(u.uWayOf, l.way ?? [0, .5, 0]); if (u.uPre) gl.uniform1f(u.uPre, pre); if (u.uPA) gl.uniform4fv(u.uPA, a); if (u.uPC) gl.uniform4fv(u.uPC, c); };
    const lit = u => {
      const a = new Float32Array(16), c = new Float32Array(12), to = (s.mid ?? .3) * 14 / 147, thick = 1.6 + 2.4 * clamp(fx.heat); (s.points ?? []).slice(0, 4).forEach((q, i) => { a.set([...q.at, i ? 2 : thick], i * 4); c.set(q.c.map(v => v * to), i * 3); }); gl.uniform4fv(u.uGlA, a); gl.uniform3fv(u.uGlC, c);
      const b = new Float32Array(8), d = new Float32Array(8), e = new Float32Array(6); (s.lamps ?? []).slice(0, 2).forEach((q, i) => { b.set([...q.at, 1], i * 4); d.set([...q.dir, q.tight ?? 260], i * 4); e.set(q.c, i * 3); }); if (u.uBeA) { gl.uniform4fv(u.uBeA, b); gl.uniform4fv(u.uBeD, d); gl.uniform3fv(u.uBeC, e); }
    };
    const use = k => { const { p, u } = K[k]; gl.useProgram(p); (s.glsl ? s.tell : plain)(u); if (u.uGlA) lit(u); if (u.uCell) gl.uniform1f(u.uCell, gpu.cell); if (u.uLite) gl.uniform1f(u.uLite, 0); if (u.uP) gl.uniformMatrix4fv(u.uP, false, s.uP); if (u.uEye) gl.uniform3fv(u.uEye, s.eye); if (u.uRight) { gl.uniform3fv(u.uRight, s.right); gl.uniform3fv(u.uUp, s.up); } if (u.uNow) gl.uniform2f(u.uNow, s.t, px); if (u.uClose) gl.uniform2f(u.uClose, ...fx.close); if (u.uMid) gl.uniform1f(u.uMid, s.mid ?? .3); if (u.uHot) gl.uniform3fv(u.uHot, hot); if (u.uSoft) gl.uniform4f(u.uSoft, s.depth ? 1 : 0, 1 / s.w, 1 / s.h, 0); return u; };
    gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, gpu.noise); if (s.depth) { gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, s.depth); } gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    if ((n.bits || least) && !leave.has('bits')) { use('bits'); gl.bindVertexArray(gpu.bits.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, Math.max(least, n.bits)); }
    if ((n.loose.some(Boolean) || least) && !leave.has('loose')) { use('loose'); n.loose.forEach((c, i) => { if (!c && !least) return; const m = gpu.loose[i]; gl.bindVertexArray(m.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, Math.max(least, c)); }); }
    /* holes and small shadows change what is there: what is under them, times twice what they say */
    gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR); gl.depthMask(false);
    if ((n.stains || least) && !leave.has('stains')) { gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, gpu.pic); const u = use('stains'), m = Math.max(least, n.stains); gl.bindVertexArray(gpu.stains.v); gl.uniform1f(u.uGloss, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, m); if (!s.small || fx.warm) { gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1f(u.uGloss, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, m); gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR); } gl.bindTexture(gl.TEXTURE_2D, s.depth ?? null); }
    if ((n.holes || least) && !leave.has('holes')) { use('holes'); gl.bindVertexArray(gpu.holes.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.max(least, n.holes)); } if ((n.loose.some(Boolean) || least) && !leave.has('loose')) { use('under'); n.loose.forEach((c, i) => { if (!c && !least) return; gl.bindVertexArray(gpu.loose[i].v); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.max(least, c)); }); }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if ((n.soft || least) && !leave.has('soft')) { use('soft'); gl.bindVertexArray(gpu.soft.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.max(least, n.soft)); }
    if (fx.fires.length && !leave.has('fire')) { const l = fx.seen(s.uP, s.F); if (l.length || !K.fire.told) { const u = use('fire'); K.fire.told = true; blazes(u, l, fx); } }
    if (s.glsl && !leave.has('motes')) { const u = use('motes'), a = new Float32Array(24), c = new Float32Array(24), e = new Float32Array(18); fx.cones(s.eye, s.level).forEach((q, i) => { a.set([...q.at, 1], i * 4); c.set([...q.dir, Math.cos(q.wide)], i * 4); e.set(q.c, i * 3); }); gl.uniform4fv(u.uConeA, a); gl.uniform4fv(u.uConeD, c); gl.uniform3fv(u.uConeC, e); gl.uniform1f(u.uT2, s.t % 600); gl.uniform1f(u.uPre2, pre); gl.bindVertexArray(gpu.none); gl.drawArrays(gl.POINTS, 0, s.small ? 160 : 420); }
    gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  }
  /**
   * The flames and sparks once more, as a mirror shows them. (Not for the wet floor: its picture is so soft that a flash changed it by 1 in 255.) The stage calls it after it has drawn what stands in the mirror. It does nothing while nothing glows, nor on a phone.
   * s: { uP, eye: of the mirrored view, n: the way the mirror faces, right, up: yours, F, h, t, me: your own eye, hot, mid, pre, glsl: as for draw() }. The stage's stencil and picture stay as they are.
   */
  function mirror(fx, s) {
    const kit = fx && !fx.small && !leave.has('mirror') && kits.get(s.glsl ?? PLAIN); if (!kit?.ready) return false; fx.move(s.t, s.me ?? s.eye); const l = kit.done.fire.told ? fx.seen(s.uP, s.F) : [], shots2 = fx.sparks || fx.warm; if (!shots2 && !l.length) return false; const { p, u } = kit.done.soft, n = fx.send(), flip = d => add(d, s.n, -2 * dot(d, s.n)); 
    if (l.length) { const g = kit.done.fire; gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, gpu.noise); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(g.p); gl.uniformMatrix4fv(g.u.uP, false, s.uP); gl.uniform3fv(g.u.uEye, s.eye); gl.uniform4f(g.u.uSoft, 0, 0, 0, 0); blazes(g.u, l, fx); }
    if (!shots2 || !n.soft && !fx.warm) { gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true); return l.length > 0; }
    gl.useProgram(p); gl.uniformMatrix4fv(u.uP, false, s.uP); gl.uniform3fv(u.uEye, s.eye); gl.uniform3fv(u.uRight, flip(s.right)); gl.uniform3fv(u.uUp, flip(s.up)); gl.uniform2f(u.uNow, s.t, s.F * s.h / 2); gl.uniform3fv(u.uHot, s.hot ? s.hot([1, 1, 1]) : [1, 1, 1].map(v => v * (s.mid ?? .3) * (s.pre ?? 1))); gl.uniform1f(u.uLite, 1); gl.uniform2f(u.uClose, ...fx.close); gl.uniform4f(u.uSoft, 0, 0, 0, 0);
    gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, gpu.noise); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(gpu.soft.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.max(1, n.soft)); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true); return true;
  }
  /**
   * The air over an open fire trembles. This says where it does in the picture; the film bends what stands behind it. s: { uP, eye, F }, as for draw().
   * Gives { heat: [x, y, x, y], where the hot air begins and ends, 0 to 1 across and up the picture, warp: [half its width in heights of the picture, feet to such a height, 1 / how far off its near side is, how strongly] }, or null: no fire in view or within 34 feet, burnt down, reduced motion, or a phone.
   */
  function heat(fx, s) {
    if (!fx?.fires.length || fx.small || leave.has('heat') || fx.calm) return null; let best = null;
    for (const { q } of fx.seen(s.uP, s.F)) {
      const on = y => { const c = [0, 1, 3].map(r => s.uP[r] * q.at[0] + s.uP[4 + r] * (q.at[1] + y) + s.uP[8 + r] * q.at[2] + s.uP[12 + r]); return [c[0] / c[2] * .5 + .5, c[1] / c[2] * .5 + .5, c[2]]; }, a = on(q.size[1] * .5), b = on(q.size[1] + PLUME), far = Math.min(a[2], b[2]); if (far < 1.2 || best && far > best.far) continue;
      const dx = q.at[0] - s.eye[0], dz = q.at[2] - s.eye[2], l = Math.hypot(dx, dz) || 1, wide = (Math.abs(dz) * q.size[0] + Math.abs(dx) * q.size[2]) / l, deep = (Math.abs(dx) * q.size[0] + Math.abs(dz) * q.size[2]) / l, k = BEND * Math.min(s.F, 2.5) / 2 * Math.min(1, q.up) * clamp((34 - l) / 16); if (k <= 0) continue;
      best = { far, heat: [a[0], a[1], b[0], b[1]], warp: [(wide * .5 + .35) * s.F / (2 * a[2]), 2 * a[2] / s.F, 1 / Math.max(.3, a[2] - deep * .5 - .3), k] };
    }
    return best;
  }
  root.Fx = { ask, open, yours, draw, mirror, heat, core, PLAIN, leave };
})(globalThis);
