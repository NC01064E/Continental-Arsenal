/* din.js: what you hear in the five places and from the people in them. Web Audio only, made here, nothing sampled. foley.js makes what is in
   your own hands: your shots, brass, bolts, coins and heartbeat. This makes everything that has a place around you.

   const din = Din(ctx, out);
   await din.place('street', { rooms, spots });      // builds the rain and starts it; can be called while the first page is up
   din.ear({ at, yaw, room, hurt, focus });          // every frame: where you stand and which way you face. It also calls the next drip or siren
   din.play('shot', { gun: 'rifle', at: [x, y, z], through: .4 });

   Every sound takes { at, through, gain, seed, wait }:
     at       where it is, in feet. Without it the sound is right here, in the middle
     through  how much wall is in between, 0 to 1
     wait     seconds until it happens. Sound also takes its real time to arrive: 90 feet away is 80 ms late
   Every sound is fully scheduled when the call returns, frees its own nodes when it is over, and there are never more than 40 at once:
   past that the quietest one gives way. Nothing here sets a timer except place(), which rests between pieces of its work. */
(root => {
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x)), mix = (a, b, x) => a + (b - a) * x, TAU = Math.PI * 2;
  const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 2 ** 32; };
  const MOST = 40, SOUND = 1125;      // voices at once, and how fast sound goes, in feet a second

  /* ---------- where a sound is ---------- */
  /**
   * How a sound at `at` reaches you. reach: how many feet away it has lost half; a step 15, a shot 70. { far, gain, wet, hz, late, side, ears: [left, right] }. ear: { at: [x, y, z], yaw }.
   * gain: how loud, 1 at arm's length. wet: how much of it comes back from the walls, which falls off far less. hz: what is left of its top after the air, the wall and your own head.
   * Each ear: { late, gain, dull }. The far ear hears it up to .65 ms later, softer, and with less top, which is how you know the side.
   */
  function hear(ear, at, through = 0, reach = 12) {
    if (!at) return { far: 0, gain: 1, wet: .35, hz: 20000, late: 0, side: 0, ears: [{ late: 0, gain: 1, dull: 0 }, { late: 0, gain: 1, dull: 0 }] };
    const d = [0, 1, 2].map(i => at[i] - ear.at[i]), far = Math.hypot(...d), flat = Math.hypot(d[0], d[2]), a = Math.atan2(d[0], d[2]) - ear.yaw, close = clamp(flat / 2.5), side = Math.sin(a) * close, behind = clamp(-Math.cos(a)) * close, wall = clamp(through);
    const gain = reach / (reach + far) * mix(1, .34, wall), hz = Math.max(260, 20000 / (1 + (far / 46) ** 1.25) * .022 ** wall * mix(1, .52, behind)), one = s => { const away = clamp(-s); return { late: away * .00065, gain: Math.min(1.22, Math.cos((1 - s * .82) * Math.PI / 4) * Math.SQRT2), dull: -13 * away }; };
    return { far, gain, wet: Math.sqrt(reach / (reach + far)) * mix(1, .5, wall), hz, late: far > 12 ? far / SOUND : 0, side, ears: [one(-side), one(side)] };
  }
  /**
   * The page's own music in the club. level 0: outside the hall, with the doors shut. 1: on the dance floor.
   * { hz, q }: a lowpass in its way. low: a low shelf at 110 Hz, in dB, as the bass comes through a wall and little else does. gain: how loud, against how loud it plays now. Move all four over about .25 s.
   */
  function duck(level) { const l = clamp(level); return { hz: Math.round(150 * (18000 / 150) ** (l ** 1.35)), q: mix(.9, .5, l), low: mix(5, 0, l), gain: mix(.40, 1, l ** .85) }; }

  /* ---------- the raw material, worked out once ---------- */
  /* Each maker is a generator that stops for breath every few milliseconds of work, so that place() can let the page draw in between. stock() runs one straight through. */
  const built = new WeakMap(), shelf = ctx => { if (!built.has(ctx)) built.set(ctx, {}); return built.get(ctx); }, all = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } }, stock = (ctx, name, make) => shelf(ctx)[name] ??= all(make(ctx));
  const blank = (ctx, secs, rate = ctx.sampleRate, sides = 2) => ctx.createBuffer(sides, Math.round(secs * rate), rate), sidesOf = b => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
  /** Runs a two-pole filter over a loop, twice around, so that its end leads into its beginning. */
  function sift(x, rate, kind, hz, q = .707, out = x) {
    const w = TAU * Math.min(hz, rate * .45) / rate, c = Math.cos(w), s = Math.sin(w) / 2 / q, a0 = 1 + s, [b0, b1, b2] = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [s, 0, -s], src = out === x ? Float32Array.from(x) : x, n = x.length; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let k = n - Math.min(n, 9000); k < n; k++) { const v = src[k], y = (b0 * v + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - s) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; }
    for (let k = 0; k < n; k++) { const v = src[k], y = (b0 * v + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - s) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; out[k] = y; } return out;
  }
  /** Brings a buffer to a steady loudness (rms), or to a peak, so that levels mean the same for all of them. */
  function even(b, to, peak) { let top = 0, sum = 0; for (const d of sidesOf(b)) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > top) top = a; sum += a * a; } const k = to / (peak ? top : Math.sqrt(sum / b.length / b.numberOfChannels) || 1); for (const d of sidesOf(b)) for (let i = 0; i < d.length; i++) d[i] *= k; return b; }
  function* noise(ctx) { const b = blank(ctx, 2); sidesOf(b).forEach((d, c) => { const r = dice(11 + c); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }); return b; }
  /** Rain, seconds long and without a seam: the hiss of all of it, and the drops near enough to hear one by one. on: what it falls on. */
  const RAIN = { street: { hz: 2600, low: 260, drops: 420, body: .75, from: 900, to: 4200, ring: .004 }, glass: { hz: 1500, low: 180, drops: 90, body: .5, from: 700, to: 2300, ring: .007 }, awning: { hz: 620, low: 90, drops: 130, body: .32, from: 150, to: 520, ring: .016 } };
  function* rainOn(ctx, on) {
    const { hz, low, drops, body, from, to, ring } = RAIN[on], secs = 5.6, b = blank(ctx, secs), rate = b.sampleRate, n = b.length, d = sidesOf(b), roll = dice(on.length * 97 + 5);
    for (const [c, x] of d.entries()) { const r = dice(301 + c + drops), slow = [3, 5, 8].map(k => [k, r() * TAU, .05 + .05 * r()]); let gust = 1; for (let i = 0; i < n; i++) { if (i % 64 === 0) { gust = 1; for (const [k, p, a] of slow) gust += a * Math.sin(TAU * k * i / n + p); } x[i] = (r() * 2 - 1) * gust; } yield; sift(x, rate, 'low', hz, .5); yield; sift(x, rate, 'low', hz * 1.9, .5); yield; sift(x, rate, 'high', low, .6); let sum = 0; for (let i = 0; i < n; i++) sum += x[i] * x[i]; const k = body / Math.sqrt(sum / n) * .1; for (let i = 0; i < n; i++) x[i] *= k; yield; }
    for (let m = 0; m < drops * secs; m++) { if (m % 50 === 0) yield; const at = Math.floor(roll() * n), big = .04 + .15 * roll() ** 6, f = from * (to / from) ** roll(), side = roll(), l = Math.cos(side * Math.PI / 2) * big, r = Math.sin(side * Math.PI / 2) * big, len = Math.ceil(ring * 5 * rate), w = TAU * f / rate, fall = 1 / (ring * (.6 + .9 * roll()) * rate); for (let i = 0; i < len; i++) { const v = Math.sin(w * i * (1 + i * fall * .04)) * Math.exp(-i * fall) * Math.min(1, i / 9), k = (at + i) % n; d[0][k] += v * l; d[1][k] += v * r; } }
    return even(b, .1);
  }
  /** Water running: a fountain, or a gutter. Bubbles, each one a short note that climbs as it closes. */
  function* waterOf(ctx, { many, low, high, seed }) {
    const secs = 4.7, b = blank(ctx, secs), rate = b.sampleRate, n = b.length, d = sidesOf(b), roll = dice(seed);
    for (let m = 0; m < many * secs; m++) { if (m % 20 === 0) yield; const at = Math.floor(roll() * n), f = low * (high / low) ** (roll() ** 1.4), long = clamp(9 / f, .004, .05), loud = (.2 + roll()) * (low / f) ** .35, side = .25 + .5 * roll(), rise = .15 + .5 * roll(), len = Math.ceil(long * 4.5 * rate), l = Math.cos(side * Math.PI / 2) * loud, r = Math.sin(side * Math.PI / 2) * loud; let p = 0; for (let i = 0; i < len; i++) { const u = i / len; p += TAU * f * (1 + rise * u) / rate; const v = Math.sin(p) * Math.exp(-u * 4.5) * Math.min(1, i / 24), k = (at + i) % n; d[0][k] += v * l; d[1][k] += v * r; } }
    for (const [c, x] of d.entries()) { yield; const air = new Float32Array(n), r = dice(seed + 9 + c); for (let i = 0; i < n; i++) air[i] = r() * 2 - 1; yield; sift(air, rate, 'band', high * .8, .5); for (let i = 0; i < n; i++) x[i] += air[i] * .42; yield; sift(x, rate, 'low', high * 1.5, .6); } return even(b, .1);
  }
  /** Vowels: where a mouth rings, in Hz. The middle one is turned over below, or it would cancel the first one in between them. */
  const VOWELS = [[740, 1180, 2400], [560, 1750, 2450], [480, 840, 2300], [330, 2100, 2800], [620, 960, 2250], [680, 1060, 2500]], TALK = 16000;
  /**
   * People talking, none of whom can be made out: each a voice of its own, with syllables, sentences and pauses. It is made at 16 kHz, as a room full of people has nothing above that worth hearing.
   * A generator, one person at a time, so that place() can rest in between. afraid: shouts instead of talk, higher, longer, and all at once.
   */
  function* talkers(ctx, { many, secs, seed, afraid = false }) {
    const b = blank(ctx, secs, TALK), n = b.length, d = sidesOf(b), roll = dice(seed);
    for (let m = 0; m < many; m++) {
      const high = roll() < .45, base = (high ? 175 : 98) * (1 + .28 * roll()) * (afraid ? 1.45 : 1), size = high ? 1.16 : 1, side = .12 + .76 * roll(), loud = (.35 + roll()) * (roll() < .2 ? 1.6 : 1), l = Math.cos(side * Math.PI / 2) * loud, r = Math.sin(side * Math.PI / 2) * loud, voice = new Float32Array(n);
      let at = Math.floor(roll() * n), left = n * (afraid ? 1.1 : .92), pitch = base, phase = 0; const y = [[0, 0], [0, 0], [0, 0]], from = [...VOWELS[0]];
      while (left > 0) {      // a sentence: some syllables, then a breath
        const words = 3 + Math.floor(roll() * (afraid ? 3 : 9)); for (let s = 0; s < words && left > 0; s++) {
          const long = Math.floor((afraid ? .24 + .34 * roll() : .10 + .16 * roll()) * TALK), v = VOWELS[Math.floor(roll() * VOWELS.length)], top = base * (1.18 - .32 * s / words + .16 * roll()) * (afraid ? 1.1 : 1), puff = roll() < .45 ? .05 + .07 * roll() : 0, say = .55 + .45 * roll(); let g = [], k = 0;
          for (let i = 0; i < long; i++) {
            if (i % 40 === 0) { const u = i / long; pitch += (top - pitch) * .09; for (let f = 0; f < 3; f++) from[f] += (v[f] * size - from[f]) * .11; g = from.map((f, j) => { const w = TAU * f / TALK, q = [3.6, 6, 7][j], a = Math.sin(w) / 2 / q; return [2 * Math.cos(w) / (1 + a), (1 - a) / (1 + a), a / (1 + a) * [1, -.85, .34][j] * q * .55]; }); k = Math.sin(Math.PI * Math.min(1, u * 1.04)) ** .7 * say; }
            phase += pitch / TALK; if (phase >= 1) phase -= 1; const open = phase < .6 ? Math.sin(Math.PI * phase / .6) ** 2 : 0, src = (open - .3) * k + (roll() - .5) * (k * .10 + (i < puff * TALK ? .5 * say : 0)); let out = 0; for (let f = 0; f < 3; f++) { const [a1, a2, gain] = g[f], z = y[f], w = src + a1 * z[0] - a2 * z[1]; out += gain * (w - z[1]); z[1] = z[0]; z[0] = w; } voice[(at + i) % n] += out;
          }
          at = (at + long) % n; left -= long; const rest = Math.floor((.01 + .05 * roll()) * TALK); at = (at + rest) % n; left -= rest;
        }
        const pause = Math.floor((afraid ? .1 + .5 * roll() : .3 + 1.3 * roll()) * TALK); at = (at + pause) % n; left -= pause;
      }
      const dull = Math.exp(-TAU * (900 + 2200 * roll()) / TALK); let a = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { a = voice[i] * (1 - dull) + a * dull; if (k) { d[0][i] += a * l; d[1][i] += a * r; } } yield;
    }
    for (const x of d) { sift(x, TALK, 'high', 130, .6); sift(x, TALK, 'low', 3400, .6); } even(b, .1); return b;
  }
  /** A sheet of glass coming down: it gives way, hangs in the air, and lands about half a second later in pieces, which go on sliding and settling. */
  function* shards(ctx, big) {
    const secs = big ? 2.3 : 1.5, b = blank(ctx, secs), rate = b.sampleRate, n = b.length, d = sidesOf(b), roll = dice(big ? 77 : 41), many = big ? 460 : 170, falls = big ? .56 : .40;
    for (let m = 0; m < many; m++) {
      if (m % 12 === 0) yield; const u = roll(), first = u < .36, at = first ? .07 * roll() ** 2 : u < .80 ? falls + (roll() + roll() + roll() - 1.5) * .17 : falls + .1 + (secs - falls - .35) * roll() ** 1.7, size = roll() ** 1.6, f = mix(4600, 900, size) * (1 + .25 * (roll() - .5)), ring = mix(.007, .042, size) * (.6 + roll()), loud = (first ? .80 : u < .80 ? .75 : .30 * (1 - at / secs) + .05) * (.12 + .88 * roll() ** 3), side = .15 + .7 * roll(), parts = [[1, 1], [1.59 + .2 * roll(), .6], [2.61 + .3 * roll(), .28]].filter(([k]) => f * k < 9000), len = Math.min(n - Math.floor(Math.max(0, at) * rate), Math.ceil(ring * 5 * rate)), s0 = Math.floor(Math.max(0, at) * rate), l = Math.cos(side * Math.PI / 2) * loud, r = Math.sin(side * Math.PI / 2) * loud;
      for (const [k, g] of parts) { const w = TAU * f * k / rate, c = 2 * Math.cos(w), fall = Math.exp(-(k ** .7) / ring / rate); let y1 = Math.sin(-w), y2 = Math.sin(-2 * w), e = g; for (let i = 0; i < len; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; e *= fall; const v = y * e * Math.min(1, i / 14); d[0][s0 + i] += v * l; d[1][s0 + i] += v * r; } }
    }
    d.forEach((x, c) => { const r = dice(5 + c); let a = 0; const k = 1 - Math.exp(-TAU * 1500 / rate); for (let i = 0; i < n; i++) { const t = i / rate, e = 1.3 * Math.min(1, t / .0006) * Math.exp(-t / .03) + .30 * Math.exp(-(((t - falls) / .13) ** 2)) + .05 * Math.exp(-(((t - falls - .35) / .3) ** 2)); a += k * (r() * 2 - 1 - a); x[i] = (x[i] + a * e * 3.4) * Math.min(1, (n - i) / rate / .25); } let y = 0; const s = 1 - Math.exp(-TAU * 5200 / rate); for (let i = 0; i < n; i++) x[i] = y += s * (x[i] - y); }); return even(b, .5, true);
  }
  /** How each place answers a sound. secs: how long. top, end: how high its echo reaches, at first and at last. taps: the first few walls, [seconds, level]. */
  const ROOMS = {
    depths: { secs: 2.1, top: 2700, end: 380, taps: [[.012, .65], [.029, .52], [.054, .45], [.091, .32]], level: .72 },
    club: { secs: .95, top: 2200, end: 420, taps: [[.013, .5], [.027, .4], [.044, .3]], level: .55 }, hotel: { secs: 2.3, top: 3600, end: 700, taps: [[.019, .6], [.034, .5], [.058, .42], [.083, .3]], level: .85 }, glass: { secs: 1.7, top: 4400, end: 1100, taps: [[.008, .7], [.015, .6], [.024, .5], [.037, .4]], level: .75 },
    under: { secs: 3.9, top: 2300, end: 300, taps: [[.011, .7], [.026, .55], [.061, .5], [.118, .42], [.19, .3]], level: 1 }, street: { secs: 1.5, top: 1900, end: 300, taps: [[.052, .9], [.117, .7], [.203, .5], [.34, .3]], level: .8, open: true }, medina: { secs: 1.1, top: 2900, end: 480, taps: [[.021, .7], [.047, .5], [.092, .34], [.16, .2]], level: .6, open: true },
    /** Any small room: the walls are so near that the echo is one hard slap, and gone. */
    near: { secs: .42, top: 2900, end: 650, taps: [[.004, .7], [.0075, .6], [.012, .5], [.019, .35]], level: .9 },
  };
  /** How small a room sounds, 1 for a cupboard to 0 for a hall, from its size in cubic feet. */
  const small = r => { if (!r || r.x1 == null || r.open) return 0; const top = Math.min((r.top ?? 12) - (r.floor ?? 0), 40), size = (r.x1 - r.x0) * (r.z1 - r.z0) * Math.max(top, 7); return clamp(1 - (Math.log(Math.max(size, 900)) - Math.log(2200)) / Math.log(12)); };
  function* answer(ctx, id) {
    const { secs, top, end, taps, open } = ROOMS[id] ?? ROOMS.hotel, b = blank(ctx, secs), rate = b.sampleRate, n = b.length;
    for (const [c, d] of sidesOf(b).entries()) {
      yield; const roll = dice(501 + c * 7); let a = 0, e = 0, deep = 0, mud = 0, k = 0; const slow = 1 - Math.exp(-TAU * 130 / rate); for (let i = 0; i < n; i++) { const x = i / n; if (i % 64 === 0) k = 1 - Math.exp(-TAU * (end + (top - end) * (1 - x) ** 4) / rate); a += k * (roll() * 2 - 1 - a); e += k * (a - e); deep += slow * (e - deep); mud += slow * (e - deep - mud); d[i] = (e - deep - mud) * Math.exp(-6.2 * x) * Math.min(1, i / rate / (open ? .12 : .018)) * Math.min(1, (1 - x) * 5) * (open ? .4 : 1); }
      for (const [s, level] of taps) { const at = Math.floor(s * (c ? 1.07 : 1) * rate), len = Math.floor((open ? .03 : .007) * rate); let q = 0; for (let i = 0; i < len * 3 && at + i < n; i++) { q += k * 3 * (roll() * 2 - 1 - q); d[at + i] += q * level * .9 * Math.exp(-i / len) * Math.min(1, i / 30); } }
    } return b;
  }
  /** Tape-like warmth: driven harder, a low note growls instead of getting louder. */
  const WARM = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(1.6 * (i / 128 - 1)) / Math.tanh(1.6));

  /* ---------- the sounds ---------- */
  /** What another person's gun is made of. k: how high it speaks. loud. long: seconds until it is over. deep: its chest. sharp: its edge. */
  const GUNS = { pistol: { k: 1.12, loud: .80, long: .34, deep: .75, sharp: .85 }, smg: { k: 1.28, loud: .70, long: .27, deep: .6, sharp: .8 }, rifle: { k: .92, loud: 1, long: .52, deep: .95, sharp: 1.15 }, shotgun: { k: .68, loud: .95, long: .60, deep: 1.3, sharp: .75 } };
  /** What a floor sounds like under a leather sole: [Hz of its knock, how long that rings, how hard], how much scuff, and how deep the weight is. */
  const FLOORS = { stone: { knock: [[1150, .012, .5], [1980, .007, .34], [420, .018, .4]], scuff: .10, hz: 1500, deep: 1 }, wood: { knock: [[260, .035, .46], [540, .024, .34], [980, .010, .18]], scuff: .06, hz: 900, deep: 1.25 }, metal: { knock: [[310, .11, .3], [835, .08, .23], [1510, .05, .16]], scuff: .06, hz: 1400, deep: .8 }, carpet: { knock: [[180, .012, .25]], scuff: .07, hz: 420, deep: .8 }, water: { knock: [[380, .012, .2]], scuff: .30, hz: 900, deep: .9, wet: true } };
  Object.assign(FLOORS, {
    marble: { knock: [[1040, .018, .46], [1830, .011, .30], [390, .022, .40]], scuff: .06, hz: 1300, deep: 1 }, tile: { knock: [[1260, .010, .50], [2150, .006, .30], [470, .014, .36]], scuff: .08, hz: 1600, deep: .85 }, brick: { knock: [[880, .009, .40], [1500, .005, .22], [330, .016, .42]], scuff: .16, hz: 1200, deep: 1 },
    asphalt: { knock: [[620, .007, .30], [1150, .004, .16], [260, .014, .40]], scuff: .24, hz: 1450, deep: 1.05 }, leaf: { knock: [[210, .010, .16]], scuff: .30, hz: 1300, deep: .7 }, glass: { knock: [[1180, .010, .34], [2300, .007, .20], [420, .014, .3]], scuff: .30, hz: 2300, deep: .8 } });
  FLOORS.earthen = { knock: [[330, .012, .24], [690, .005, .10], [170, .016, .30]], scuff: .22, hz: 1050, deep: .95 }; FLOORS.concrete = FLOORS.plaster = FLOORS.stone; FLOORS.cloth = FLOORS.rubber = FLOORS.carpet; FLOORS.paper = FLOORS.leaf;
  /** What is on the feet. leather: a hard sole. soft: rubber, which takes the edge off and squeaks a little when it turns. heel: small and hard, so higher. boot: thick and heavy. [how high, how hard the knock, how much scuff, how deep] */
  const SHOES = { leather: [1, 1, 1, 1], soft: [.72, .42, 1.25, .95], heel: [1.42, 1.12, .55, .45], boot: [.80, .72, 1.3, 1.3] };
  const SOUNDS = {
    /** Someone else's shot. gun: pistol, smg, rifle or shotgun. hush: through a suppressor. The echo is the place's own. */
    shot: { reach: ({ hush }) => hush ? 18 : 70, len: ({ gun = 'pistol', hush }) => hush ? .30 : (GUNS[gun] ?? GUNS.pistol).long, first: 9, loud: ({ hush }) => hush ? .35 : 1, wet: ({ hush }) => hush ? .35 : 1.15, make(v, { gun = 'pistol', hush = false }) {
      const G = GUNS[gun] ?? GUNS.pistol, k = v.vary(G.k, .035), n = G.long;
      if (hush) { v.tone('sine', [[0, 185 * k], [.09, 70 * k]], [[0, 0], [.004, .21 * G.deep], [.10, .012], [.14, 0]]); v.air([[0, 0], [.002, .34], [.022, .15], [.15, .010], [.27, 0]], v.filter('bandpass', [[0, 1250 * k], [.2, 460 * k]], .7)); const m = v.metal([[1650 * k, .025, .030], [2700 * k, .016, .018], [620 * k, .03, .03]]); v.hit(m, v.vary(.043, .1), 1, .3); v.hit(m, v.vary(.083, .1), .7, .3); return; }
      const out = v.warm(v.level(G.loud * .40)); v.push(v.filter('highpass', 60, .7, out), 0, .50 * G.sharp, mix(.45, 1.0, G.deep / 1.3));       // the wave itself
      v.air([[0, 0], [.0008, .80 * G.sharp], [.014, .46], [.05, .05], [.08, 0]], v.filter('lowpass', [[0, 5600], [.06, 1900]], .5, v.filter('highpass', 500, .6, out)));       // its torn edge
      v.air([[0, 0], [.002, 2.1], [.034, 1.2], [.12, .42], [n * .9, 0]], v.filter('bandpass', [[0, 1500 * k], [.05, 980 * k], [n * .9, 430 * k]], .75, out));       // the blast: most of what you hear
      const warm = v.warm(v.level(.27, v.filter('highpass', 45, .7, out))); v.tone('sine', [[0, 230 * k], [.035, 118 * k], [n * .5, 58 * k]], [[0, 0], [.004, .5 * G.deep], [.05, .24 * G.deep], [n * .5, .004], [n * .6, 0]], warm);       // and its chest
      v.air([[0, 0], [.004, .8 * G.deep], [.05, .32 * G.deep], [n * .5, .05], [n * .95, 0]], v.filter('lowpass', [[0, 900 * k], [n * .5, 380 * k], [n, 190 * k]], .7, warm));
      if (gun !== 'shotgun') { const m = v.metal([[980 * k, .03, .035], [1720 * k, .02, .026]], out); v.hit(m, v.vary(.046, .12), 1, .4); } } },
    /** A round going past. near: how close it came, in feet. sonic: faster than sound, which a rifle's is, and then `crack` comes with it. Its place is where it passed you. */
    whiz: { len: () => .30, first: 8, loud: () => .5, wet: () => .10, make(v, { near = 3 }) { const k = v.vary(1, .12), g = 1 / (1 + near / 3.2), at = .055; const by = l => [[0, 0], [at * .45, l * .22], [at, l], [at + .04, l * .55], [.17, l * .10], [.28, 0]]; v.air(by(1.15 * g), v.filter('bandpass', [[0, 2500 * k], [at, 2050 * k], [at + .05, 1050 * k], [.28, 700 * k]], 2.4)); v.air(by(.85 * g), v.filter('bandpass', [[0, 1300 * k], [at, 1080 * k], [at + .05, 560 * k], [.28, 420 * k]], 5)); v.air(by(.55 * g), v.filter('lowpass', 420, .7), .5); } },
    /** The snap of a round faster than sound: a tiny clap of thunder right by your ear. */
    crack: { len: () => .11, first: 8, loud: () => .6, wet: () => .6, make(v, { near = 3 }) { const g = 1 / (1 + near / 5), k = v.vary(1, .08), out = v.filter('lowpass', 5200, .5, v.level(g)); v.push(out, 0, .52, .16); v.push(out, .0006, -.36, .22); v.air([[0, 0], [.0006, .80], [.008, .30], [.05, .03], [.10, 0]], v.filter('bandpass', [[0, 2600 * k], [.05, 1000 * k]], .7, out)); } },
    /** Where a round ends. on: stone, tile, plaster, wood, metal, glass, cloth or water. skips: it goes on from there, whining; one in five off something hard does when nobody says. hard: a bigger round, 0 to 1. */
    hit: { reach: () => 16, len: ({ on }) => on === 'metal' ? .5 : .42, first: 5, loud: () => .35, wet: () => .5, make(v, { on = 'stone', skips = (on === 'metal' || on === 'stone') && v.roll() < .2, hard = .35 }) {
      const k = v.vary(1, .1) * mix(1.06, .86, clamp(hard)), slap = (l, hz, s) => v.air([[0, 0], [.0012, l], [.012, l * .3], [s, l * .01], [s + .02, 0]], v.filter('lowpass', [[0, hz * k], [s, hz * .3]], .6)), low = (l, hz) => v.tone('sine', [[0, hz * k], [.07, hz * .45 * k]], [[0, 0], [.003, l], [.08, l * .03], [.10, 0]]);
      if (on === 'wood') { low(.13, 210); slap(.42, 1700, .07); v.hit(v.metal([[340 * k, .035, .16], [615 * k, .024, .13], [1240 * k, .012, .08]]), 0, 1, .5); v.hit(v.metal([[1500 * k, .010, .05], [2100 * k, .008, .03]]), v.vary(.05, .3), 1, .25); }
      else if (on === 'metal') { slap(.24, 2600, .04); v.hit(v.metal([[560 * k, .20, .070], [1130 * k, .16, .055], [1870 * k, .10, .042], [2790 * k, .05, .024]]), 0, 1, .25); }
      else if (on === 'glass') { slap(.20, 3000, .03); const m = v.metal([[2100 * k, .04, .13], [3180 * k, .03, .09], [4300 * k, .018, .045]]); v.hit(m, 0, 1, .15); for (let i = 0; i < 4; i++) v.hit(m, v.vary(.05 + .05 * i, .4), .22, .15); }
      else if (on === 'cloth') { low(.17, 150); slap(.34, 700, .08); }
      else if (on === 'water') { low(.10, 170); slap(.34, 1500, .13); for (let i = 0; i < 5; i++) { const s = v.vary(.04 + .055 * i, .35), hz = v.vary(620, .4); v.tone('sine', [[s, hz], [s + .05, hz * 1.55]], [[s, 0], [s + .004, .05 * .8 ** i], [s + .05, .001], [s + .06, 0]]); } }
      else if (on === 'tile') { low(.13, 175); slap(.46, 2300, .06); const c = v.metal([[v.vary(1250, .12), .016, .06], [v.vary(1950, .12), .012, .045], [v.vary(2700, .12), .008, .018]]); for (let i = 0, s = .03; i < 9; i++, s += v.vary(.038, .6)) v.hit(c, s, v.vary(.8, .5) * .82 ** i, .3); }
      else { low(on === 'plaster' ? .11 : .15, on === 'plaster' ? 190 : 165); slap(on === 'plaster' ? .45 : .58, on === 'plaster' ? 1300 : 2300, .08); const c = v.metal([[v.vary(760, .15), .012, .035], [v.vary(1280, .15), .008, .026]]); for (let i = 0, s = .06; i < 6; i++, s += v.vary(.045, .5)) v.hit(c, s, v.vary(.7, .5) * .76 ** i, .5); }
      if (skips) { const f = v.vary(1500, .2); v.tone('triangle', [[.006, f * 1.25], [.12, f], [.38, f * .52]], [[.006, 0], [.02, .035], [.14, .018], [.36, .001], [.39, 0]], v.filter('lowpass', 2200, .6)); v.air([[.006, 0], [.02, .16], [.12, .06], [.36, 0]], v.filter('bandpass', [[.006, f * 1.3], [.38, f * .55]], 7)); } } },
    /**
     * What the place gives back of a shot of yours: only the walls, never the shot itself, which foley.js makes in your hands. ftlb: its energy. In a small room it is a hard slap, in a tunnel it rolls on for seconds.
     */
    tail: { far: true, len: () => .30, first: 7, loud: ({ hush }) => hush ? .10 : .75, wet: ({ hush }) => hush ? .5 : 1.5, make(v, { ftlb = 400, gun = 'pistol', hush = false }) { const G = GUNS[gun] ?? GUNS.pistol, k = v.vary(G.k, .03), big = clamp(Math.log2(Math.max(ftlb, 60) / 60) / 5), l = mix(.55, 1, big); if (hush) { v.air([[0, 0], [.003, .5], [.06, .1], [.2, 0]], v.filter('lowpass', 900, .6)); return; } v.air([[0, 0], [.002, 1.5 * l], [.03, .8 * l], [.12, .2 * l], [.28, 0]], v.filter('bandpass', [[0, 1100 * k], [.25, 420 * k]], .6)); v.air([[0, 0], [.004, 1.3 * l * G.deep], [.08, .4 * l], [.29, 0]], v.filter('lowpass', [[0, 520 * k], [.29, 160]], .7)); v.tone('sine', [[0, 150 * k], [.2, 58 * k]], [[0, 0], [.005, .5 * l * G.deep], [.2, 0]]); } },
    /** An empty case reaching the floor, once: each bounce is its own. form: 0 a pistol's, 1 a rifle's, 2 a shotgun's hull, which is plastic. size, hard: 0 to 1. Brass is bright in life; this keeps its note and leaves out the needle. */
    case: { reach: () => 9, len: () => .30, first: 0, loud: () => .07, wet: () => .8, make(v, { on = 'stone', form = 0, size = .3, hard = .5 }) {
      const l = mix(.25, 1, clamp(hard)) * .42, k = v.vary(1, .07), hz = mix(2350, 1350, clamp(size * .7 + (form === 1 ? .3 : 0))) * k, soft = on === 'cloth' || on === 'water', dull = { wood: .55, metal: 1.1, cloth: .10, water: .12, tile: 1.15 }[on] ?? 1;
      if (form === 2) { v.hit(v.metal([[520 * k, .020, .5], [980 * k, .014, .34], [1750 * k, .012, .12]]), 0, l * (soft ? .25 : 1), .7); if (!soft) v.hit(v.metal([[1900 * k, .03, .07]]), .004, l, .4); return; }
      v.hit(v.metal([[hz, .085, .34], [hz * 1.012, .07, .16], [hz * 1.61, .040, .13], [hz * .52, .03, .10]]), 0, l * dull, .40); if (on === 'wood') v.hit(v.metal([[310 * k, .03, .34], [560 * k, .02, .24]]), 0, l, .8); if (on === 'metal') v.hit(v.metal([[430 * k, .09, .18], [910 * k, .06, .12]]), 0, l, .6); if (soft) v.air([[0, 0], [.004, .5 * l], [.05, 0]], v.filter('lowpass', on === 'water' ? 1300 : 480, .6)); v.air([[0, 0], [.001, .30 * l * Math.min(dull, 1)], [.012, 0]], v.filter('lowpass', 1500, .6)); if (on === 'water') v.tone('sine', [[.01, 900 * k], [.06, 1400 * k]], [[.01, 0], [.014, .28 * l], [.06, 0]]); } },
    /** An empty magazine reaching the floor: a clatter with some weight in it. size: 0 a pistol's, 1 a long rifle's. */
    mag: { reach: () => 13, len: () => .42, first: 2, loud: () => .11, wet: () => .7, make(v, { on = 'stone', size = .5, hard = .6 }) { const l = mix(.3, 1, clamp(hard)) * .34, k = v.vary(mix(1.15, .82, clamp(size)), .06), soft = on === 'cloth' || on === 'water', body = v.metal([[290 * k, .030, .27], [640 * k, .026, .22], [1180 * k, .018, .12], [1890 * k, .012, .04]]); for (const [s, a] of soft ? [[0, .35]] : [[0, 1], [v.vary(.045, .2), .55], [v.vary(.10, .2), .30]]) v.hit(body, s, a * l, soft ? 1.6 : .6); v.tone('sine', [[0, 140 * k], [.06, 70]], [[0, 0], [.005, .40 * l], [.07, 0]]); v.air([[0, 0], [.004, .5 * l], [.05, .05], [.12, 0]], v.filter('lowpass', soft ? 500 : 1200, .6)); if (!soft) v.hit(v.metal([[1450 * k, .05, .08], [2050 * k, .03, .04]]), .012, l, .5); } },
    /** A bottle, a glass or a bulb going, and its pieces reaching the floor. lamp: a bulb, which pops first. */
    bottle: { reach: () => 18, len: () => .95, first: 5, loud: () => .30, wet: () => .6, make(v, { lamp = false }) { v.play(stock(v.ctx, 'shards', c => shards(c, false)), [[0, .55], [.55, .4], [.94, 0]], v.filter('lowpass', 5200, .5), v.vary(1.32, .10)); v.air([[0, 0], [.002, lamp ? .5 : .45], [.02, .12], [.07, 0]], v.filter('lowpass', lamp ? 1200 : 1900, .6)); if (lamp) v.tone('sine', [[0, 260], [.05, 90]], [[0, 0], [.003, .16], [.06, 0]]); else for (let i = 0; i < 3; i++) { const s = v.vary(.36 + .07 * i, .2), hz = v.vary(560, .4); v.tone('sine', [[s, hz], [s + .05, hz * 1.5]], [[s, 0], [s + .004, .06], [s + .05, 0]]); } } },
    /** What you are wearing: cloth against cloth, a strap, a full pouch. hard: a slow turn 0, a sprint 1. */
    gear: { mine: true, len: () => .30, first: 0, loud: () => .05, wet: () => 0, make(v, { hard = .4 }) { const h = clamp(hard), k = v.vary(1, .15), l = mix(.35, 1, h) * .55, n = mix(.24, .15, h); v.air([[0, 0], [n * .35, .60 * l], [n * .6, .22 * l], [n, .34 * l * v.roll()], [.29, 0]], v.filter('bandpass', [[0, 620 * k], [n, 1050 * k], [.29, 520 * k]], .8), .9); if (h > .35 && v.roll() < .7) v.hit(v.metal([[260 * k, .020, .34], [540 * k, .014, .22], [1150 * k, .010, .10]]), v.vary(.05, .5), h * .4, 1.1); if (h > .6 && v.roll() < .35) v.hit(v.metal([[1320 * k, .03, .07], [1980 * k, .02, .035]]), v.vary(.09, .4), h * .7, .5); } },
    /** A sheet of glass going. big: a shop window; otherwise a pane or a case. */
    pane: { reach: () => 26, len: ({ big }) => big ? 2.3 : 1.5, first: 7, loud: ({ big }) => big ? .7 : .5, wet: () => .55, make(v, { big = false }) { v.play(stock(v.ctx, big ? 'shards!' : 'shards', c => shards(c, big)), [[0, .84], [big ? 2.2 : 1.4, .84], [big ? 2.29 : 1.49, 0]], v.main, v.vary(1, .07)); v.tone('sine', [[0, 150], [.08, 70]], [[0, 0], [.003, big ? .16 : .08], [.09, .002], [.1, 0]]); } },
    /** One step. on: a floor. shoe: what is on the foot. wet: rain is lying on it. run: harder, and all at once; a walk comes down on the heel and rolls. */
    step: { reach: () => 15, len: ({ on, wet }) => wet || (FLOORS[on] ?? FLOORS.stone).wet ? .34 : .24, first: 1, loud: ({ run }) => run ? .16 : .08, wet: () => .7, make(v, { on = 'stone', run = false, shoe = 'leather', wet = false }) {
      const F0 = FLOORS[on] ?? FLOORS.stone, [high, hard, rub, deep] = SHOES[shoe] ?? SHOES.leather, F = { ...F0, knock: F0.knock.map(([hz, s, l]) => [hz * high, s, l * hard]), scuff: F0.scuff * rub, deep: F0.deep * deep, wet: F0.wet || wet }, pool = F0.wet ? 1 : .5, k = v.vary(1, .09), g = run ? 1.05 : .56, knock = v.metal(F.knock.map(([hz, s, l]) => [hz * k * v.vary(1, .05), s, l * .44 * g])), roll2 = run ? v.vary(.035, .3) : v.vary(.10, .15), scuff = v.filter('bandpass', F.hz * k, .7);
      v.hit(knock, 0, 1, run ? .5 : .7); v.hit(knock, roll2, run ? .55 : .35, .9); v.tone('sine', [[0, 118 * k], [.06, 62 * k]], [[0, 0], [.006, .10 * g * F.deep], [.05, .003], [.08, 0]]); v.air([[0, 0], [.004, F.scuff * g * 1.6], [.03, F.scuff * g * .3], [roll2, F.scuff * g], [roll2 + .07, 0]], scuff);
      if (F.wet) { v.air([[.01, 0], [.03, .30 * g * pool], [.12, .10 * g * pool], [.30, 0]], v.filter('bandpass', [[.01, 1500 * k], [.3, 700 * k]], .6)); for (let i = 0; i < 3; i++) { const s = v.vary(.07 + .06 * i, .3), hz = v.vary(780, .4); v.tone('sine', [[s, hz], [s + .04, hz * 1.5]], [[s, 0], [s + .004, .05 * g * pool], [s + .04, .001], [s + .05, 0]]); } } } },
    /** Someone else reloading: the old magazine lets go and drops, a new one is pushed home, and the action goes forward. gun 'shotgun': a shell pushed in. */
    reload: { len: ({ gun }) => gun === 'shotgun' ? .34 : 1.42, first: 3, loud: () => .14, wet: () => .4, make(v, { gun = 'pistol' }) {
      const k = v.vary(gun === 'rifle' ? .85 : 1.05, .05), part = v.metal([[720 * k, .035, .19], [1330 * k, .024, .16], [2150 * k, .013, .065], [240 * k, .04, .14]]), rub = (a, b, l) => v.air([[a, 0], [mix(a, b, .7), l], [b, l * .5], [b + .02, 0]], v.filter('bandpass', [[a, 700 * k], [b, 1150 * k]], 1.1), .8);
      if (gun === 'shotgun') { rub(.02, .16, .10); v.hit(part, .165, .9, .5); v.hit(part, .20, .5, .4); return; }
      v.hit(part, 0, .6, .3); rub(.02, .16, .09); v.hit(v.metal([[310 * k, .05, .06], [890 * k, .03, .04]]), v.vary(.50, .06), .8, .7); rub(.62, .78, .12); v.hit(part, .80, 1, .5); v.hit(part, v.vary(.835, .01), .5, .3); rub(1.08, 1.17, .10); v.hit(part, 1.19, .8, .4); v.hit(part, 1.27, 1, .45); } },
    /** Taking someone off their feet: cloth pulled tight, and a body going over. `land` comes when they reach the floor. */
    throw: { len: () => .55, first: 6, loud: () => .3, wet: () => .2, make(v) { const k = v.vary(1, .08), cloth = v.filter('bandpass', [[0, 900 * k], [.5, 480 * k]], .7); v.air([[0, 0], [.02, .30], [.07, .08], [.12, .26], [.2, .08], [.36, .15], [.52, 0]], cloth, .9); v.air([[.06, 0], [.28, .55], [.52, 0]], v.filter('lowpass', [[.06, 180], [.28, 420], [.52, 160]], .7)); v.tone('sine', [[0, 120 * k], [.08, 70 * k]], [[0, 0], [.01, .12], [.09, .003], [.1, 0]]); } },
    /** A body reaching the floor: knees or a shoulder first, then the rest, and an arm. on: a floor. */
    land: { reach: () => 15, len: () => .62, first: 6, loud: () => .4, wet: () => .6, make(v, { on = 'stone' }) { const F = FLOORS[on] ?? FLOORS.stone, k = v.vary(1, .08), knock = v.metal(F.knock.map(([hz, s, l]) => [hz * .55 * k, s * 1.3, l * .16])); for (const [s, l] of [[0, .6], [v.vary(.085, .2), 1], [v.vary(.27, .2), .26]]) { v.tone('sine', [[s, 112 * k], [s + .11, 46 * k]], [[s, 0], [s + .008, .30 * l * F.deep], [s + .12, .006], [s + .14, 0]]); v.air([[s, 0], [s + .005, .60 * l], [s + .04, .16 * l], [s + .16, 0]], v.filter('lowpass', [[s, 760 * k], [s + .16, 200]], .7)); v.hit(knock, s, l, 1.2); } v.air([[.05, 0], [.12, .09], [.55, 0]], v.filter('bandpass', 620 * k, .7), .8); if (F.wet) v.air([[0, 0], [.03, .4], [.2, .14], [.6, 0]], v.filter('bandpass', [[0, 1300], [.6, 600]], .6)); } },
    /** A knife out of its sheath, somewhere near you. Drier and smaller than the sword in foley.js. */
    blade: { len: () => .40, first: 5, loud: () => .12, wet: () => .4, make(v) { const k = v.vary(1, .06), steel = v.metal([[2050 * k, .26, .055], [3120 * k, .18, .035], [1210 * k, .12, .03]]); v.air([[0, 0], [.10, .10], [.13, .01], [.15, 0]], v.filter('bandpass', [[0, 1100], [.13, 2700]], 1.4)); v.air([[0, 0], [.10, .006], [.13, 0]], steel); v.hit(steel, .125, .55, .25); } },
    /** An edge going through the air past you. */
    swing: { len: () => .30, first: 6, loud: () => .25, wet: () => .1, make(v) { const k = v.vary(1, .08), by = l => [[0, 0], [.08, l * .25], [.14, l], [.20, l * .3], [.29, 0]]; v.air(by(.62), v.filter('bandpass', [[0, 500 * k], [.14, 1500 * k], [.29, 620 * k]], 1.3)); v.air(by(.42), v.filter('lowpass', [[0, 160], [.14, 420], [.29, 180]], .7)); } },
    /** Breath knocked out of someone: short and low, mostly air. high: a higher voice. */
    groan: { reach: () => 14, len: () => .46, first: 5, loud: () => .16, wet: () => .4, make(v, { high = false }) {
      const f0 = v.vary(high ? 188 : 104, .12), size = high ? 1.15 : 1, long = v.vary(.33, .2), u = VOWELS[[0, 2, 5][Math.floor(v.roll() * 3)]], mouth = v.level(1, v.filter('lowpass', 2300, .5)), fold = [[0, 0], [.025, .85], [long * .4, .6], [long, .04], [long + .07, 0]], rough = v.level(.8, null); v.air([[0, .5], [long + .07, .5]], rough.gain, .012); u.forEach((hz, i) => rough.connect(v.filter('bandpass', [[0, hz * size], [long, hz * size * .86]], [6, 8, 8][i], v.level([1.3, .55, .16][i], mouth))));
      v.tone('sawtooth', [[0, f0 * 1.12], [.05, f0 * 1.22], [long + .07, f0 * .74]], fold.map(([s, l]) => [s, l * .26]), rough); v.air([[0, 0], [.012, .75], [long * .35, .34], [long + .11, 0]], rough); v.air([[0, 0], [.02, .22], [long, .06], [.44, 0]], v.filter('bandpass', 1100 * size, .7)); } },
    /** The bell on the front desk: a small brass dome, tapped once with a palm. */
    bell: { reach: () => 24, len: () => 2.0, fade: .5, first: 6, loud: () => .2, wet: () => .5, make(v) { const k = v.vary(1, .01), dome = v.metal([[1568 * k, 1.9, .075], [1573 * k, 1.8, .05], [3260 * k, .8, .085], [4710 * k, .35, .014], [784 * k, 1.1, .018]]); v.hit(dome, .012, 1, .45); v.hit(v.metal([[410 * k, .02, .06], [980 * k, .012, .05]]), 0, 1, .5); v.hit(v.metal([[410 * k, .02, .03]]), .10, 1, .6); } },
    /** A telex printing. dur: seconds; it stops with the carriage going back. Ten to twelve letters a second. */
    telex: { len: ({ dur = 1.6 }) => clamp(dur, .4, 12) + .42, first: 6, loud: () => .14, wet: () => .3, make(v, { dur = 1.6 }) { const end = clamp(dur, .4, 12), k = v.vary(1, .03), key = v.metal([[880 * k, .013, .17], [1510 * k, .009, .13], [330 * k, .018, .16], [2240 * k, .006, .055]]); for (let s = .02; s < end; s += v.vary(.088, .12) * (v.roll() < .12 ? 2 : 1)) { v.hit(key, s, v.vary(.62, .3), .4); v.hit(key, s + .019, .26, .5); } v.tone('sawtooth', 119, [[0, 0], [.05, .012], [end, .012], [end + .05, 0]], v.filter('bandpass', 480, .8)); v.air([[end, 0], [end + .05, .12], [end + .24, .16], [end + .26, 0]], v.filter('bandpass', [[end, 600], [end + .25, 1100]], 1.2)); v.hit(key, end + .26, 1.3, .7); v.hit(key, end + .30, .6, .6); } },
    /** The main switch thrown. on: false when the lights go: the hum of the place runs down with them. */
    lights: { reach: () => 60, len: ({ on }) => on ? .8 : 1.9, fade: .3, first: 9, loud: () => .5, wet: () => 1, make(v, { on = false }) { const k = v.vary(1, .04), box = v.metal([[205 * k, .11, .21], [447 * k, .08, .16], [910 * k, .04, .07], [1530 * k, .02, .03]]); v.hit(box, 0, .5, .5); v.hit(box, .035, 1, .8); v.tone('sine', [[.03, 96], [.25, 44]], [[.03, 0], [.04, .22], [.28, .006], [.32, 0]]); if (on) v.tone('sawtooth', 120, [[.06, 0], [.12, .07], [.78, .012]], v.filter('lowpass', 700, .7)); else for (const [hz, l] of [[120, .09], [180.6, .035], [240.9, .03]]) v.tone('sawtooth', [[.04, hz], [.5, hz * .8], [1.8, hz * .18]], [[.04, 0], [.05, l], [.5, l * .5], [1.8, 0]], v.filter('lowpass', [[.04, 900], [1.8, 120]], .7)); } },
    /** Your own breath when you are hurt. hard: 0 to 1. A quick one in, caught, and a rough one out. */
    breath: { mine: true, len: ({ hard = .6 }) => mix(1.5, 1.05, clamp(hard)), first: 6, loud: () => .1, wet: () => 0, make(v, { hard = .6 }) { const h = clamp(hard), n = mix(1.5, 1.05, h), k = v.vary(1, .06), mouth = v.filter('lowpass', 1900, .5), one = (a, b, l, lo, hi) => { const e = [[0, 0], [.18, .5], [.5, 1], [.62, .66], [.7, .9], [1, 0]].map(([x, y]) => [mix(a, b, x), y * l]); v.air(e, v.filter('bandpass', [[a, lo * k], [b, hi * k]], 1.3, mouth)); v.air(e.map(([s, y]) => [s, y * .45]), v.filter('bandpass', [[a, lo * 2.3 * k], [b, hi * 1.9 * k]], 2, mouth)); }; one(0, n * .36, mix(.16, .30, h), 440, 820); one(n * .43, n * .97, mix(.14, .30, h), 600, 290); if (h > .5) v.tone('sawtooth', [[n * .45, 98 * k], [n * .8, 80 * k]], [[n * .45, 0], [n * .52, .030 * h], [n * .8, 0]], v.filter('bandpass', 560, 4)); } },
    /** Your ears after a shot too close to them: two faint tones that beat against each other and fade. much: 0 to 1. */
    ring: { mine: true, len: ({ much = .6 }) => 1.6 + 2.2 * clamp(much), fade: .4, first: 7, loud: () => .1, wet: () => 0, make(v, { much = .6 }) { const m = clamp(much), n = 1.6 + 2.2 * m, k = v.vary(1, .03); for (const [hz, l] of [[2870, .017], [2877, .012], [4120, .004]]) v.tone('sine', hz * k, [[0, 0], [.06, l * (.5 + m)], [n * .4, l * .55 * (.5 + m)], [n, .0002]]); } },
    /** One drop into standing water, with the hollow note the hole makes as it closes. */
    /** A snap in an open fire. hard: 0 for a tick deep in the coals, 1 for a log that cracks. All of it low and short, so that it stays in the background. */
    ember: { reach: () => 6, len: () => .20, first: 1, loud: ({ hard = .3 }) => .03 + .09 * hard, wet: () => .5, make(v, { hard = .3 }) { const n = 1 + Math.floor(v.roll() * 2 + hard * 2), dull = v.filter('lowpass', mix(1500, 2100, hard), .5); let s = 0; for (let i = 0; i < n; i++) { const l = (.45 + .65 * hard) * v.vary(1, .4) / (1 + i * .5), f = v.vary(mix(900, 620, hard), .35); v.air([[s, 0], [s + .0012, l], [s + .006, l * .3], [s + .016 + .014 * hard, 0]], v.filter('bandpass', f * 1.7, .9)); if (hard > .35) v.tone('sine', [[s, f * .42], [s + .035, f * .22]], [[s, 0], [s + .002, l * .5], [s + .04, 0]], dull); s += .014 + .05 * v.roll(); } } },
    drip: { len: () => .20, first: 2, loud: () => .07, wet: () => 1.6, make(v) { const f = v.vary(980, .38), s = .012, l = v.vary(.12, .4); v.push(v.filter('bandpass', 2300, .8), 0, .10, .3); v.tone('sine', [[s, f], [s + .05, f * 1.32], [s + .12, f * 1.5]], [[s, 0], [s + .004, l], [s + .05, l * .25], [s + .12, .001], [s + .14, 0]]); if (v.roll() < .4) v.tone('sine', [[s + .06, f * 1.6], [s + .12, f * 2.1]], [[s + .06, 0], [s + .064, l * .4], [s + .12, .001], [s + .13, 0]]); } },
    /** Everyone running for the doors at once: shouts, no words, a hundred shoes, and it thins out. dur: seconds. */
    panic: { reach: () => 60, len: ({ dur = 6 }) => clamp(dur, 2, 12), fade: .4, first: 8, loud: () => .4, wet: () => .6, make(v, { dur = 6 }) { const n = clamp(dur, 2, 12), out = [[0, 0], [.18, 1], [n * .35, .85], [n * .7, .35], [n, 0]]; v.play(stock(v.ctx, 'panic', c => talkers(c, PANIC)), out.map(([s, l]) => [s, l * 1.0]), v.filter('lowpass', 2600, .5), 1, true); const feet = v.level(0, v.filter('lowpass', 520, .7)); v.air([[0, .9], [n, .9]], feet.gain, .009); v.air(out.map(([s, l]) => [s, l * 1.1]), feet, .6); } },
    /** Sirens a mile off, that never get here. */
    siren: { len: () => 9, fade: 1.5, first: 2, loud: () => .04, wet: () => 1.3, make(v) { const k = v.vary(1, .06), lo = 470 * k, hi = 760 * k, path = []; for (let s = 0, up = true; s <= 9; s += v.vary(2.1, .06), up = !up) path.push([Math.min(9, s), up ? lo : hi]); path.push([9, lo]); const far = v.filter('lowpass', 780, .5, v.pan([[0, -.35], [9, .25]])); for (const [d, l] of [[1, .020], [1.006, .013]]) v.tone('triangle', path.map(([s, hz]) => [s, hz * d]), [[0, 0], [2.6, l], [5.2, l * .8], [9, 0]], far); } },
    /** Someone else's gun, empty. */
    click: { len: () => .06, first: 5, loud: () => .08, wet: () => .4, make(v) { const k = v.vary(1, .06); v.hit(v.metal([[930 * k, .014, .17], [1580 * k, .010, .13], [2300 * k, .006, .05]]), 0, 1, .28); } },
    /** A door they come through. heavy: steel, with a bar across it. */
    door: { reach: () => 24, len: ({ heavy }) => heavy ? .95 : .7, first: 7, loud: () => .3, wet: () => .9, make(v, { heavy = false }) { const k = v.vary(heavy ? .72 : 1, .06), leaf = v.metal(heavy ? [[108 * k, .16, .26], [262 * k, .13, .18], [610 * k, .09, .10], [1240 * k, .05, .03]] : [[150 * k, .06, .24], [335 * k, .04, .17], [720 * k, .02, .08]]), bar = v.metal([[560 * k, .04, .10], [1180 * k, .03, .07], [1900 * k, .014, .025]]); v.hit(bar, 0, 1, .4); v.hit(bar, .05, .5, .5); v.air([[.05, 0], [.2, .22], [.42, 0]], v.filter('lowpass', [[.05, 220], [.2, 460], [.42, 200]], .7)); const s = v.vary(.40, .08); v.hit(leaf, s, 1, 1.1); v.tone('sine', [[s, 92 * k], [s + .14, 48 * k]], [[s, 0], [s + .008, .22], [s + .15, .004], [s + .17, 0]]); } },

    /* what the places call for by themselves */
    clock: { reach: () => 24, len: () => .11, first: 0, loud: () => .04, wet: () => .8, make(v, { tock = false }) { const k = (tock ? .84 : 1) * v.vary(1, .01), box = v.metal([[395 * k, .045, .13], [860 * k, .028, .11], [1720 * k, .012, .07]]); v.hit(box, 0, 1, .35); v.hit(box, .012, .35, .4); } },
    /** A dove on a ledge: three soft notes, the middle one long. */
    dove: { len: () => 1.7, fade: .1, first: 1, loud: () => .05, wet: () => .9, make(v) { const k = v.vary(1, .07), to = v.filter('lowpass', 1100, .6); for (const [s, n, a, b, l] of [[0, .22, 430, 470, .05], [.34, .62, 500, 440, .075], [1.12, .34, 440, 410, .05]]) v.tone('sine', [[s, a * k], [s + n * .4, b * k * 1.04], [s + n, b * k]], [[s, 0], [s + n * .3, l], [s + n * .7, l * .8], [s + n, 0]], to); } },
    clink: { len: () => .34, first: 0, loud: () => .04, wet: () => .4, make(v) { const k = v.vary(1, .18), g = v.metal([[1890 * k, .16, .045], [2630 * k, .11, .030], [3890 * k, .05, .012]]); v.hit(g, 0, 1, .3); if (v.roll() < .5) v.hit(g, v.vary(.09, .4), .5, .3); } },
    train: { len: () => 11, fade: 2, first: 1, loud: () => .06, wet: () => .7, make(v) { const n = 11, k = v.vary(1, .06), far = v.pan([[0, -.5], [n, .5]], v.filter('highpass', 28, .7)), by = l => [[0, 0], [2, l * .25], [5, l], [7, l * .8], [n, 0]]; v.air(by(1.3), v.filter('lowpass', [[0, 80], [5, 175], [n, 75]], .7, far), .35); v.tone('triangle', [[0, 38 * k], [5, 47 * k], [n, 36 * k]], by(.030), far); const rail = v.level(1, v.filter('lowpass', 260, 1.2, far)); for (let s = 2.1; s < 9.3; s += v.vary(.78, .02)) for (const x of [0, .16]) { const l = Math.sin(Math.PI * (s - 1.6) / 8.6) * .16; v.air([[s + x, 0], [s + x + .012, l], [s + x + .09, 0]], rail, .4); } } },
    thunder: { len: () => 7.5, fade: 2, first: 1, loud: () => .08, wet: () => .6, make(v) { const n = 7.5, rolls = [[0, 0]], far = v.pan(v.vary(0, 0) + (v.roll() - .5) * .9, v.filter('highpass', 26, .7)); for (let s = .25, l = 1; s < n - 1.4; s += v.vary(.62, .45), l *= v.vary(.80, .14)) rolls.push([s, l], [s + v.vary(.24, .3), l * v.vary(.42, .3)]); v.air([...rolls, [n, 0]].map(([s, l]) => [s, l * 1.15]), v.filter('lowpass', [[0, 240], [n * .4, 130], [n, 60]], .7, far), [[0, .5], [n, .16]]); } },
  };
  const PANIC = { many: 12, secs: 3.4, seed: 91, afraid: true }, TALKING = { many: 15, secs: 9.3, seed: 23 };

  /* ---------- the places ---------- */
  /**
   * What never stops there, and what comes now and then. beds: [{ name, level, hz, spot, crowd }]; spot: it stands somewhere, which `spots` says, and is left out where the map has none. crowd: it is the people, so it goes when they do.
   * now: [{ name, every: [from, to] seconds, far: [from, to] feet, gain }]. steady: exactly that often.
   */
  const PLACES = {
    depths: { beds: [{ name: 'talk', level: .20, crowd: true }, { name: 'gutter', level: .09 }, { name: 'low', level: .08 }], now: [{ name: 'drip', every: [.8, 4.5], far: [5, 34], gain: .8 }, { name: 'clink', every: [2.5, 9], far: [9, 36], gain: .6, crowd: true }] },
    club: { beds: [{ name: 'talk', level: .36, crowd: true }, { name: 'low', level: .10 }], now: [{ name: 'clink', every: [1.2, 5], far: [8, 34], gain: .8, crowd: true }] },
    hotel: { beds: [{ name: 'rain glass', level: .16 }, { name: 'fountain', level: .34, spot: 'fountain' }, { name: 'air', level: .05 }], now: [{ name: 'clock', every: [1, 1], spot: 'clock', gain: 1.2 }, { name: 'thunder', every: [38, 80], gain: .35 }] },
    glass: { beds: [{ name: 'lamps', level: .15 }, { name: 'air', level: .13 }], now: [{ name: 'clink', every: [14, 40], far: [20, 60], gain: .25 }] },
    under: { beds: [{ name: 'gutter', level: .13 }, { name: 'low', level: .20 }, { name: 'air', level: .07 }], now: [{ name: 'drip', every: [.35, 2.6], far: [6, 55], gain: 1 }, { name: 'train', every: [26, 58], gain: .42, soon: 7 }] },
    street: { beds: [{ name: 'rain street', level: .27 }, { name: 'rain awning', level: .15 }, { name: 'gutter', level: .10 }, { name: 'low', level: .13 }], now: [{ name: 'siren', every: [30, 75], gain: 1, soon: 12 }, { name: 'thunder', every: [34, 90], gain: .6, soon: 20 }] },
    medina: { beds: [{ name: 'talk', level: .10, crowd: true }, { name: 'fountain', level: .30, spot: 'fountain' }, { name: 'air', level: .12 }], now: [{ name: 'dove', every: [6, 19], far: [18, 60], gain: .9, soon: 4 }, { name: 'clink', every: [9, 30], far: [14, 50], gain: .4, crowd: true }] },
  };
  /** The loops. Each: how to make it, and what is in its way. */
  const LOOPS = {
    'rain street': { make: c => rainOn(c, 'street'), hz: 6000 }, 'rain glass': { make: c => rainOn(c, 'glass'), hz: 2400 }, 'rain awning': { make: c => rainOn(c, 'awning'), hz: 1600 }, fountain: { make: c => waterOf(c, { many: 210, low: 420, high: 1900, seed: 3 }), hz: 3400 }, gutter: { make: c => waterOf(c, { many: 90, low: 300, high: 1300, seed: 8 }), hz: 2000 }, talk: { make: c => talkers(c, TALKING), hz: 3000 },
    /** Air moving in a big building. */
    air: { *make(c) { const b = blank(c, 5.1); for (const [s, x] of sidesOf(b).entries()) { yield; const r = dice(61 + s); for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; yield; sift(x, b.sampleRate, 'low', 420, .5); yield; sift(x, b.sampleRate, 'low', 700, .5); yield; sift(x, b.sampleRate, 'high', 70, .6); for (let i = 0; i < x.length; i++) x[i] *= 1 + .22 * Math.sin(TAU * (2 * i / x.length + s * .3)); } return even(b, .1); }, hz: 1400 },
    /** The low murmur of a city, or of the ground: traffic streets away. */
    low: { *make(c) { const b = blank(c, 7.3); for (const [s, x] of sidesOf(b).entries()) { yield; const r = dice(161 + s); for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; yield; sift(x, b.sampleRate, 'low', 130, .6); yield; sift(x, b.sampleRate, 'low', 210, .5); yield; sift(x, b.sampleRate, 'high', 32, .7); for (let i = 0; i < x.length; i++) { const u = i / x.length; x[i] *= 1 + .30 * Math.sin(TAU * (u * 2 + s * .4)) + .18 * Math.sin(TAU * (u * 5 + s * .7)); } } return even(b, .1); }, hz: 420 },
    /** Old lamps on a dimmer: the mains, twice over, and a little of what rides on it. A whole number of waves, so it has no seam. */
    lamps: { *make(c) { const b = blank(c, 5); for (const [s, x] of sidesOf(b).entries()) { yield; for (const [hz, l] of [[60, .25], [120, 1], [120.2, .18], [240, .34], [360, .16], [360.4, .10], [480, .06], [600, .035]]) { const w = TAU * hz / b.sampleRate, p = hz * 1.7 + s * 2.1; for (let i = 0; i < x.length; i++) x[i] += l * Math.sin(w * i + p); } } return even(b, .1); }, hz: 900 },
  };

  /* ---------- the ears ---------- */
  function Din(ctx, out, { seed: session = Math.random() * 2 ** 32, foley = null } = {}) {
    const deal = dice(session), live = new Set(); let where = { at: [0, 5.4, 0], yaw: 0, room: null, hurt: 0, focus: 0 }, home = null, turned = 0, asked = 0, people = 1, hushed = 0;
    const go = (param, to, s = .06) => param.setTargetAtTime(to, ctx.currentTime, s), dulled = () => 20000 * (620 / 20000) ** Math.max(where.hurt ** 1.4 * .82, where.focus * .72), faint = () => 1 - .22 * where.hurt;
    /** What every sound here goes through: the place's echo, and your own ears, which close up when you are hurt or time slows. `under`: a loud shot pushes the rain and the talk down for a moment, as it would in your ears. mine: what is inside your own head, which nothing dulls. Made for a place, and gone with it. */
    function settle(id) {
      const head = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: dulled(), Q: .5 }), all1 = new GainNode(ctx, { gain: faint() }), dry = new GainNode(ctx), wet = new GainNode(ctx, { gain: (ROOMS[id] ?? ROOMS.hotel).level }), room = new ConvolverNode(ctx, { buffer: stock(ctx, `answer ${id}`, c => answer(c, id)) }), bed = new GainNode(ctx, { gain: 1 }), under = new GainNode(ctx, { gain: 1 }), mine = new GainNode(ctx), slap = new GainNode(ctx, { gain: 0 }), close = new ConvolverNode(ctx, { buffer: stock(ctx, 'answer near', c => answer(c, 'near')) }), send = new GainNode(ctx);
      head.connect(all1).connect(out); mine.connect(out); dry.connect(head); send.connect(wet).connect(room).connect(head); send.connect(slap).connect(close).connect(head); bed.connect(under).connect(head); return { id, head, all: all1, mine, dry, wet, send, slap, close, room, bed, under, beds: [], next: [], rooms: [], spots: {} };
    }
    const own = () => home ??= settle('hotel');
    /** Which way a sound comes from, put into its own nodes: at once for a new one, smoothly for one that is already playing. */
    function aim(h, x, at) { const set = at == null ? (p, v) => { p.value = v; } : (p, v) => p.setTargetAtTime(v, at, .035); set(x.dull.frequency, Math.min(h.hz, ctx.sampleRate * .45)); h.ears.forEach((e, i) => { const [late, shelf, gain] = x.ears[i]; set(late.delayTime, e.late); set(shelf.gain, e.dull); set(gain.gain, e.gain * h.gain); }); set(x.send.gain, h.wet * x.wet * .5); set(x.lean.gain, h.wet * x.wet * .6 / Math.max(h.gain, .01)); }

    /** One playing sound, `len` seconds long. Times inside it are seconds from its start; slow: how much longer than life all of it takes, while time does. */
    function voice({ at = null, through = 0, gain = 1, seed = deal() * 2 ** 32, wait = 0 }, { len, wet = 0, fade = .015, loud, first, reach = 12, mine = false, far = false }) {
      const H = own(), h = hear(where, at, through, reach), S = 1 + 1.15 * where.focus, t = ctx.currentTime + Math.max(0, wait) + h.late, end = t + len * S, roll = dice(seed), nodes = [], from = [], weight = loud * h.gain * gain * (1 + first * .3);
      if (live.size >= MOST) { const least = [...live].sort((a, b) => a.weight - b.weight)[0]; if (least.weight >= weight) return null; least.quiet(); }
      const add = (Node, options, to) => { const n = new Node(ctx, options); nodes.push(n); if (n.stop) from.push(n); if (to) n.connect(to); return n; }, start = x => Array.isArray(x) ? x[0][1] : x, scaled = (x, k) => Array.isArray(x) ? x.map(([s, y]) => [s, y * k]) : x * k;
      const draw = (param, points) => { let last = null; for (const [s, y] of points) { const when = t + s * S; if (last === null) param.setValueAtTime(y, when); else if (last > 0 && y > 0) param.exponentialRampToValueAtTime(y, when); else param.linearRampToValueAtTime(y, when); last = y; } }, move = (param, x) => { if (Array.isArray(x)) draw(param, x); };
      // from the sound, through the air and the walls, to two ears; and some of it to the room, half of that from the side the sound is on
      const both = add(ChannelMergerNode, { numberOfInputs: 2 }, mine ? H.mine : far ? null : H.dry), ears = [0, 1].map(i => { const g = add(GainNode, {}); g.connect(both, 0, i); const shelf = add(BiquadFilterNode, { type: 'highshelf', frequency: 1900 }, g), late = add(DelayNode, { maxDelayTime: .002 }, shelf); return [late, shelf, g]; }), send = add(GainNode, {}, H.send), lean = add(GainNode, {}, H.send), dull = add(BiquadFilterNode, { type: 'lowpass', Q: .5 }), main = add(GainNode, { gain, channelCount: 1, channelCountMode: 'explicit' }, dull); for (const e of ears) dull.connect(e[0]); dull.connect(send); both.connect(lean); const x = { dull, ears, send, lean, wet }; aim(h, x);
      draw(main.gain, [[Math.max(0, len - fade), gain], [len, 0]]); const last = add(ConstantSourceNode, { offset: 1e-8 }, main), self = { weight, end, at, through, reach, x, quiet() { main.gain.cancelScheduledValues(ctx.currentTime); main.gain.setTargetAtTime(0, ctx.currentTime, .012); live.delete(self); for (const n of from) try { n.stop(ctx.currentTime + .09); } catch { /* it is already over */ } } }; live.add(self);
      last.onended = () => { live.delete(self); for (const n of nodes) n.disconnect(); }; last.start(); last.stop(end + .02);
      const v = { ctx, main, from: t, end, loud: loud * h.gain * gain, roll, vary: (y, by) => y * (1 + by * (2 * roll() - 1)), level(p, to = main) { const n = add(GainNode, { gain: start(p) }, to); /* to: null for a node to be wired by hand */ move(n.gain, p); return n; }, filter(type, hz, Q, to = main) { const f = scaled(hz, 1 / S), n = add(BiquadFilterNode, { type, Q, frequency: start(f) }, to); move(n.frequency, f); return n; }, pan(p, to = main) { const n = add(StereoPannerNode, { pan: start(p) }, to); move(n.pan, p); return n; },
        warm: to => add(WaveShaperNode, { curve: WARM, oversample: '2x' }, to),
        tone(type, hz, points, to) { const f = scaled(hz, 1 / S), n = add(OscillatorNode, { type, frequency: start(f) }, v.level(points, to)); move(n.frequency, f); n.start(t + points[0][0] * S); n.stop(t + points.at(-1)[0] * S); return n; },
        play(buffer, points, to, speed = 1, loop = false) { const n = add(AudioBufferSourceNode, { buffer, loop, playbackRate: speed / S }, v.level(points, to)); n.start(t + points[0][0] * S); n.stop(t + points.at(-1)[0] * S); return n; },
        air: (points, to, speed = 1) => { const p = scaled(speed, 1 / S), b = stock(ctx, 'noise', noise), n = add(AudioBufferSourceNode, { buffer: b, loop: true, playbackRate: start(p) }, v.level(points, to)); move(n.playbackRate, p); n.start(t + points[0][0] * S, roll() * b.duration); n.stop(t + points.at(-1)[0] * S); },
        /** A piece of something hard: resonators at [Hz, seconds to ring out, level]. */
        metal(modes, to = main) { const input = add(GainNode, { channelCount: 1, channelCountMode: 'explicit' }); last.connect(input); for (const [hz, ring, level] of modes) input.connect(add(BiquadFilterNode, { type: 'bandpass', frequency: hz / S, Q: hz * ring / 2.2 }, add(GainNode, { gain: level * ring * S * ctx.sampleRate / 13.8 }, to))); return input; },
        /** One contact, `ms` long. Softer things take longer. */
        hit(to, when, strength, ms) { const n = Math.max(4, Math.round(ms / 1000 * S * ctx.sampleRate)), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = strength * (1 - Math.cos(TAU * i / n)) / n; add(AudioBufferSourceNode, { buffer: b }, to).start(t + when * S); },
        /** One push of air as tall as `height`, and the pull behind it: the wave a shot sends out. */
        push(to, when, height, ms) { const n = Math.max(6, Math.round(ms / 1000 * S * ctx.sampleRate)), long = n * 4, b = ctx.createBuffer(1, long, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < long; i++) { const u = i / n; d[i] = height * (u < .25 ? Math.sin(u * TAU) : (1 - (u - .25) * 1.15) * Math.exp(-(u - .25) * 1.5)) * Math.min(1, (long - i) / n); } add(AudioBufferSourceNode, { buffer: b }, to).start(t + when * S); },
      }; return v;
    }
    /** coin and heart are foley.js's own, asked for here so that one call does for everything. They are yours, so they have no place. */
    const yours = { coin: 1, heart: 1 }, play = (name, o = {}) => { const s = SOUNDS[name]; if (!s) { if (!yours[name] || !(foley ??= root.Foley?.(ctx, out))) return 0; const { at, through, wait = 0, ...rest } = o; return foley[name]({ ...rest, at: ctx.currentTime + wait }) ?? 0; } const v = voice(o, { len: s.len(o), wet: s.wet(o), fade: s.fade, loud: s.loud(o), first: s.first, reach: s.reach?.(o), mine: s.mine, far: s.far }); if (!v) return 0; s.make(v, o); if (v.loud > .25) { const g = home.under.gain; g.setTargetAtTime(1 - .7 * clamp(v.loud), v.from, .006); g.setTargetAtTime(1, v.from + .16, .22); } return v.end; };

    /** Starts one of a place's loops. */
    function lay(b) { const L = LOOPS[b.name], H = home; if (b.spot && !H.spots[b.spot]) return; const gain = new GainNode(ctx, { gain: 0 }), hz = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: L.hz, Q: .5 }), from = new AudioBufferSourceNode(ctx, { buffer: stock(ctx, b.name, L.make), loop: true }), spot = b.spot && H.spots[b.spot], nodes = [gain, hz, from]; from.connect(hz).connect(gain); if (spot) { const p = new StereoPannerNode(ctx); nodes.push(p); gain.connect(p).connect(H.bed); H.beds.push({ ...b, gain, hz, pan: p, spot, nodes, from }); } else { gain.connect(H.bed); H.beds.push({ ...b, gain, hz, nodes, from, spot: null }); } from.start(0, deal() * from.buffer.duration); }
    /** How loud a place's loops are from here. */
    function level(s = .25) { const H = home; if (!H) return; const r = H.rooms[where.room], open = !r ? null : r.open ?? (H.id !== 'street' ? null : r.top >= 24 ? 1 : r.top >= 20 ? .6 : .12); for (const b of H.beds) { let k = b.level * (b.crowd ? people : 1); if (b.spot) { const h = hear(where, b.spot, 0); k *= h.gain * 1.5; go(b.pan.pan, h.side * .8, s); } else if (open != null && /rain|gutter/.test(b.name)) { k *= mix(.25, 1, open); go(b.hz.frequency, LOOPS[b.name].hz * mix(.2, 1, open), s); } go(b.gain.gain, k, b.crowd ? Math.max(s, .9) : s); } go(H.bed.gain, (1 - .45 * where.focus) * (1 - .30 * where.hurt) * (1 - .45 * hushed), s); const tight = small(r), much = r ? mix(.35, 1.15, clamp(r.echo ?? .6)) : 1; go(H.wet.gain, (ROOMS[H.id] ?? ROOMS.hotel).level * much * (1 - .72 * tight), s); go(H.slap.gain, ROOMS.near.level * tight * mix(.6, 1.1, much), s); }

    const din = {
      /**
       * Goes to a place. rooms: the map's, for their echo; one with `open` (0 to 1) says how much of the rain gets in, or else its height does. spots: { fountain, clock }, each [x, y, z], if the map has them.
       * It works in small pieces with rests between, and is true once everything plays; false when another place was asked for meanwhile.
       */
      async place(id, { rooms = [], spots = {} } = {}) {
        din.stop(); const turn = ++asked, P = PLACES[id] ?? { beds: [], now: [] }, make = [['noise', noise], [`answer ${id}`, c => answer(c, id)], ['answer near', c => answer(c, 'near')], ['shards', c => shards(c, false)], ['shards!', c => shards(c, true)], ...id === 'club' ? [['panic', c => talkers(c, PANIC)]] : [], ...P.beds.map(b => [b.name, LOOPS[b.name].make])]; let since = performance.now();
        for (const [name, f] of make) { const has = shelf(ctx); if (has[name]) continue; for (const it = f(ctx);;) { const r = it.next(); if (r.done) { has[name] = r.value; break; } if (performance.now() - since < 5) continue; await new Promise(rest => setTimeout(rest)); if (turn !== asked) return false; since = performance.now(); } }
        if (home) din.stop(); asked = turn; people = 1; home = settle(id); home.rooms = rooms; home.spots = spots; for (const b of P.beds) lay(b); home.next = P.now.map(n => ({ ...n, at: ctx.currentTime + (n.soon ?? mix(...n.every, deal())), n: 0 })); level(.5); return true;
      },
      /** Where you are now. Call it every frame. It moves what is already sounding, and calls the next thing the place does by itself. hurt and focus: 0 to 1. room: a number in `rooms`, else it is worked out. */
      ear({ at = where.at, yaw = where.yaw, room, hurt = 0, focus = 0 } = {}) {
        const now = ctx.currentTime, was = where, H = home, inside = room ?? (H ? H.rooms.findIndex(r => at[0] >= r.x0 && at[0] <= r.x1 && at[2] >= r.z0 && at[2] <= r.z1) : -1); where = { at: at.length === 2 ? [at[0], 5.4, at[1]] : at, yaw, room: inside < 0 ? was.room : inside, hurt: clamp(hurt), focus: clamp(focus) }; if (!H) return;
        if (now - turned > .066 || was.hurt !== where.hurt || was.focus !== where.focus || was.room !== where.room) { turned = now; for (const v of live) if (v.at && v.end - now > .15) aim(hear(where, v.at, v.through, v.reach), v.x, now); go(H.head.frequency, dulled(), .09); go(H.all.gain, faint(), .09); level(); }
        for (const n of H.next) { if (now < n.at - .12 || n.crowd && people < .2) continue; const [lo, hi] = n.every, wait = Math.max(0, n.at - now); n.at = Math.max(n.at + mix(lo, hi, deal()), now + .05); n.n++; let spot = n.spot ? H.spots[n.spot] : null; if (n.spot && !spot) continue; if (n.far) { const a = deal() * TAU, d = mix(...n.far, deal() ** .7); spot = [where.at[0] + Math.sin(a) * d, where.at[1] + (n.name === 'drip' ? -5 : -2), where.at[2] + Math.cos(a) * d]; } play(n.name, { at: spot, wait, gain: n.gain, tock: n.n % 2 === 0, through: n.name === 'clink' && n.far[0] > 15 ? .35 : 0 }); }
      },
      play,
      /** Where a sound made elsewhere goes in, so that it comes out in this place: [straight to you, to the walls]. */
      into: () => [own().dry, own().send],
      /** 0 to 1: how far the place's own sounds step back while somebody speaks to everyone. */
      hush(k) { if (k === hushed) return; hushed = k; level(k ? .18 : .7); },
      /** How many of the guests are still here, 0 to 1. Their talk goes with them. */
      crowd(k, s = 1.2) { people = clamp(k); level(s); },
      duck,
      /** Everything here ends, quickly but without a click, and all of it is taken apart. */
      stop() {
        asked++; for (const v of [...live]) v.quiet(); const H = home; home = null; if (!H) return; go(H.all.gain, 0, .03); const last = new ConstantSourceNode(ctx, { offset: 1e-8 }); last.connect(H.dry); last.onended = () => { for (const b of H.beds) { b.from.stop(); for (const n of b.nodes) n.disconnect(); } for (const n of [last, H.mine, H.dry, H.send, H.wet, H.slap, H.close, H.room, H.bed, H.under, H.head, H.all]) n.disconnect(); }; last.start(); last.stop(ctx.currentTime + .25);
      },
      get voices() { return live.size; },
    };
    return din;
  }
  Object.assign(Din, { hear, duck, small, SHOES: Object.keys(SHOES), FLOORS: Object.keys(FLOORS), NAMES: Object.keys(SOUNDS), /** Adds sounds made elsewhere in the same way, by name: dogs.js has some. */ more(l) { Object.assign(SOUNDS, l); Din.NAMES = Object.keys(SOUNDS); }, PLACES, MOST, SOUND, ROOMS, SOUNDS, LOOPS, kit: { blank, sidesOf, dice, sift, even } });
  if (typeof module === 'object') module.exports = Din; root.Din = Din;
})(globalThis);
