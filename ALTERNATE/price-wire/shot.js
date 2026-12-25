// The shot, twice. First the film: the bullet leaves at full speed with the hall a blur, drops into slow motion so you can see it spin, then goes back to full
// speed and into a steel silhouette. Then the lab replay: the muzzle and the steel again, thousands of times slower, against a measuring card, the way a
// high-speed camera sees air. Everything in both comes from the same table as the charts: how far, how fast, how long. The hall is as long as the distance you
// set, the bullet turns at its caliber's usual twist, and its shock wave has the real angle for its speed, or isn't there when the bullet is slower than sound.
// The first half is plain math, checked by test/shot.test.mjs. The second draws it, with show.js for the gun and film.js for the clock.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, inout = t => { t = clamp(t); return t * t * (3 - 2 * t); }, smooth = (a, b, v) => inout((v - a) / (b - a)), near = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt)), TAU = Math.PI * 2;

  /* ---------- sizes ---------- */
  /** The hall is 3.8 across and the drawings have 100 units to an inch. One size for everything, so a bullet fits the barrel it comes out of. */
  const UNIT = .00068, INCH = UNIT * 100;
  /** What a load's bullet is like, from the maker's name for it. rough: grains per cubic caliber-inch, which gives its length from its weight. */
  function kindOf({ wide, grains, blunt, tip, name = '' }) {
    if (wide > .7) return { is: 'slug', rough: 970 }; if (/cowboy/i.test(name)) return { is: 'lead', rough: 1800 };
    const mono = /\bCX\b|TTSX|MonoFlex/i.test(name); if (blunt) return { is: /FTX|LEVER|MonoFlex|Critical/i.test(name) ? 'flex' : 'hollow', rough: mono ? 1100 : 1680, mono };
    return { is: tip ? 'tip' : /FMJ/i.test(name) ? 'ball' : /soft point/i.test(name) ? 'soft' : 'match', rough: mono ? 1030 : 1460, mono };
  }
  /**
   * A bullet's outline in calibers, from its base (x 0) to its nose: [x, radius, material]. Materials: 0 jacket, 1 tip, 2 lead, 3 inside a cavity.
   * front: where the full width ends. back: where it starts. Both are where shock waves start too. ring: the crimp groove, if it has one.
   */
  function outline(b) {
    const k = kindOf(b), long = clamp(b.grains / (k.rough * b.wide ** 3), k.is === 'slug' ? 1 : 1.15, k.is === 'slug' ? 1.4 : 5.6), pts = [], add = (x, r, m = 0) => pts.push([x, r, m]), curve = (x0, x1, r0, r1, fat, m, n = 26) => { for (let i = 1; i <= n; i++) { const t = i / n; add(mix(x0, x1, t), r1 + (r0 - r1) * (1 - t ** fat) ** (1 / 1.12), m); } };
    if (k.is === 'slug') { add(long * .42, 0, 3); add(.1, .36, 3); add(0, .43, 2); add(.02, .47, 2); add(.08, .5, 2); add(long - .46, .5, 2); curve(long - .46, long, .5, 0, 2.1, 2, 30); return { ...k, long, pts, front: long - .46, back: 0, ring: 0 }; }
    const rifle = !b.blunt, tail = rifle && long > 3.9 && /match|tip/.test(k.is) ? .6 : 0, nose = rifle ? clamp(long * .54, 1.5, 2.75) : k.is === 'lead' ? .55 : clamp(long * .42, .5, .95), front = long - nose, base = tail ? .4 : .455;
    add(0, 0); add(0, base * .55); add(0, base - .03); add(.03, base); if (tail) add(tail, .5); else add(.07, .5); for (let i = 1; i <= 14; i++) add(mix(tail || .07, front, i / 14), .5);
    if (k.is === 'tip') { const cut = nose * .19, at = long - cut, r = .5 * (1 - (1 - cut / nose) ** 1.9) ** (1 / 1.12); curve(front, at, .5, r, 2.05, 0, 30); add(at + .001, r * .93, 1); curve(at + .001, long, r * .93, .035, 1.5, 1, 12); add(long + .01, 0, 1); }
    else if (k.is === 'match') { curve(front, long, .5, .085, 1.95, 0, 34); add(long, .05, 3); add(long - .18, .03, 3); add(long - .2, 0, 3); }
    else if (k.is === 'ball') { curve(front, long, .5, .05, 1.9, 0, 34); add(long + .025, 0); }
    else if (k.is === 'soft') { const at = long - .34, r = .235; curve(front, at, .5, r, 1.9, 0, 26); add(at + .002, r * .95, 2); curve(at + .002, long, r * .95, .1, 1.7, 2, 10); add(long + .05, 0, 2); }
    else if (k.is === 'flex') { const r = .27; curve(front, long - .05, .5, r, 1.8, 0, 22); add(long - .02, r - .03, 0); add(long - .03, r - .06, 1); add(long + .015, r - .11, 1); add(long + .035, 0, 1); }
    else if (k.is === 'lead') { curve(front, long, .5, .33, 1.7, 2, 14); add(long + .01, .3, 2); add(long + .01, 0, 2); for (const p of pts) p[2] = 2; }
    else { const r = .3; curve(front, long - .03, .5, r, 1.8, 0, 22); add(long, r - .03); add(long - .02, r - .07, 3); add(long - .45, .12, 3); add(long - .62, 0, 3); }
    return { ...k, long, pts, front, back: tail, ring: rifle ? /soft|ball/.test(k.is) || /FTX|SST/i.test(b.name ?? '') || k.mono ? front * .62 : 0 : front * .5 };
  }

  /* ---------- the flight ---------- */
  const NUMBERS = ['yd', 'fps', 'ftlb', 'path', 't'];
  /** The chart's row for a distance, worked out between the two nearest. */
  function rowFor(rows, yd) { let i = 1; while (i < rows.length - 1 && rows[i].yd < yd) i++; const a = rows[i - 1], b = rows[i], k = clamp((yd - a.yd) / (b.yd - a.yd || 1)); return Object.fromEntries(NUMBERS.map(n => [n, mix(a[n], b[n], k)])); }
  /** The same, for the seconds since the shot. */
  function rowAfter(rows, s) { let i = 1; while (i < rows.length - 1 && rows[i].t < s) i++; const a = rows[i - 1], b = rows[i], k = clamp((s - a.t) / (b.t - a.t || 1)); return Object.fromEntries(NUMBERS.map(n => [n, mix(a[n], b[n], k)])); }
  /** A shock wave's slope for a speed in Mach: the sine of its angle is 1 / Mach. There is none below the speed of sound. */
  const SOUND = 1116.45, shockAt = fps => { const m = fps / SOUND; return m <= 1.001 ? { slope: 0, level: 0 } : { slope: Math.min(6, 1 / Math.sqrt(m * m - 1)), level: smooth(1, 1.12, m) }; };
  /** Inches of barrel to one full turn: what most guns in each caliber are made with. A slug leaves a smooth barrel, and its slanted ribs turn it only slightly. */
  const TWIST = { cm6: 7.7, cm65: 8, w308: 10, prc65: 8, w243: 9, soc458: 14, n556: 7, blk300: 8, x39: 9.5, p32: 16, p380: 10, p9: 10, p45: 16, p357: 18.75, p44: 20, p45c: 16, p454: 24, p500: 18.75, g12: 36 };
  const OPEN = 1.1, SHARP = .92;   // on the range: how far the lens is open, and how much of the picture's size the lane is worked out at
  const AIM = 3.15, CUT = .34, BRAKE = .3, CRAWL = 2.35, GO = .2, TURNS = 1.3, STEP = 1 / 240, GATE = .2;
  /**
   * Both films, worked out before they run, so any moment can be asked for. long: the bullet's length in calibers, wide: its width in inches. Times are seconds
   * after the button: fire, slow (time starts to drop), still (it crawls), go (it picks up), full (up to speed), touch, hear (the ring gets back to the gun),
   * cut (to the lab), muzzle, steel (the two replays), meet (it touches again), flat (it's spent), off (back to the hall), done.
   * at(q): z where the tip is, pace how fast time runs (1 is life), rain, spark and spin how far those have come, row the chart's numbers there.
   */
  function plan({ rows, yd, long, wide, twist = 10 }) {
    const end = rowFor(rows, yd), v0 = rows[0].fps, tof = Math.max(end.t, 1e-4), Z = yd * 36 * INCH, T = clamp(.45 + 1.65 * tof ** .8, .5, 3.4), full = tof / T, fire = AIM, cut = fire - CUT, slow = fire + T * .56, still = slow + BRAKE, go = still + CRAWL, up = go + GO;
    const mid = rowAfter(rows, tof * .57), crawl = TURNS * twist / CRAWL / (mid.fps * 12);   // the slow motion is as slow as it takes to see it turn
    const pace = q => q < fire ? 1 : q < slow || q >= up ? full : full * (crawl / full) ** (q < still ? inout((q - slow) / BRAKE) : q < go ? 1 : 1 - inout((q - go) / GO));
    const zs = [0], rain = [0], spin = [0]; let tau = 0, touch = 0, i = 0;
    while (!touch) { i++; const q = (i - .5) * STEP, r = pace(q); if (q > fire) tau += r * STEP; const now = rowAfter(rows, Math.min(tau, tof)); zs.push(Math.min(Z, now.yd * 36 * INCH)); rain.push(rain[i - 1] + (q < fire ? 1 : Math.min(1, r * 3)) * STEP); spin.push(spin[i - 1] + (q < fire ? 0 : Math.min(48 * STEP, now.fps * 12 * r * STEP / twist * TAU))); if (tau >= tof) touch = i * STEP; }
    zs[i] = Z; const look = (a, q) => { const x = clamp(q / STEP, 0, a.length - 1.001), n = Math.floor(x); return mix(a[n], a[n + 1], x - n); };
    const at = q => { const z = q >= touch ? Z : look(zs, q); return { z, pace: q >= touch ? 1 : pace(q), rain: look(rain, q) + Math.max(0, q - touch), spark: Math.max(0, q - touch), spin: look(spin, q), row: q >= touch ? end : rowFor(rows, z / (36 * INCH)) }; };
    // the lab: one slowness for both replays, so a bullet that has lost speed looks slower
    const D = wide, L = long * wide, hear = yd * 3 / SOUND, hold = clamp(hear + .55, 1.5, 3.3), view = clamp(L * 5, 3.4, 7), film = 2.7, lapse = film / (view * .74 / (v0 * 12)), spent = 1.35 * L / (end.fps * 12), lead = 1.05, after = 1.6;
    const shut = touch + hold, muzzle = shut + GATE, steel = muzzle + film, meet = steel + lead, flat = meet + spent * lapse, off = flat + after, done = off + .9;
    /** The lab at a moment: which replay, real seconds since the bullet left or touched, where its tip is in inches from there, and how much of it is spent. */
    const lab = q => { if (q < shut || q >= off) return null; if (q < steel) { const s = (Math.max(muzzle, q) - muzzle) / lapse - .3 / (v0 * 12); return { shot: 'muzzle', s, z: s * v0 * 12, gone: 0, row: rows[0] }; } const s = (q - meet) / lapse, u = clamp(s / spent); return { shot: 'steel', s, z: Math.min(0, s * end.fps * 12), gone: s <= 0 ? 0 : L * (1 - (1 - u) ** 1.35), row: end }; };
    return { Z, yd, long, wide, end, rows, cut, fire, slow, still, go, full: up, touch, hear, shut, muzzle, steel, meet, flat, off, done, lapse, spent, view, crawl, L: L * INCH, D: D * INCH, twist, at, lab };
  }
  /** What the lab can say about a shot, in plain numbers. The flattening time is an estimate: the bullet's length at the speed it hits. */
  function facts(p) {
    const wave = fps => { const m = fps / SOUND; return { mach: m, angle: m > 1.02 ? Math.asin(1 / m) * 360 / TAU : null }; }, a = p.rows[0], b = p.end, back = Math.max(0, p.yd - 10), c = rowFor(p.rows, back);
    return { rpm: Math.round(a.fps * 720 / p.twist / 1000) * 1000, twist: p.twist, inches: p.L / INCH, out: wave(a.fps), in: wave(b.fps), speedKept: b.fps / a.fps, energyKept: b.ftlb / a.ftlb, flat: p.spent * 1e6, falls: Math.atan((c.path - b.path) / Math.max(1, (p.yd - back) * 36)) * 360 / TAU, hear: p.hear, lapse: p.lapse, crawl: 1 / p.crawl };
  }

  /* ---------- the camera ---------- */
  /**
   * Beats: [{ q, az, el, d, F, cx, cy, roll, on: [gun, bullet, steel] }], where on is what the camera
   * looks at, and all zeros is the muzzle. Between them everything moves along one smooth curve, with no stop at a beat.
   * az is how far round the camera has gone from right behind (0) by the right side (a quarter turn) to the front (half a turn).
   */
  const KEYS = ['az', 'el', 'F', 'cx', 'cy', 'roll'];
  function between(beats, q) {
    const n = beats.length; let i = 0; while (i < n - 2 && q > beats[i + 1].q) i++; const b = beats[i], c = beats[i + 1], a = beats[i - 1] ?? b, e = beats[i + 2] ?? c, h = c.q - b.q, t = clamp((q - b.q) / h);
    const run = get => { const pb = get(b), pc = get(c), slope = (x, y, z) => { const l = (get(y) - get(x)) / (y.q - x.q || 1e9), r = (get(z) - get(y)) / (z.q - y.q || 1e9); return l * r <= 0 ? 0 : 2 * l * r / (l + r); }; if (pb === pc) return pb; const m0 = slope(a, b, c) * h, m1 = slope(b, c, e) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * pb + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * pc + (t3 - t2) * m1; };   // a slope that never overshoots
    const o = {}; for (const k of KEYS) o[k] = run(x => x[k] ?? 0); o.d = Math.exp(run(x => Math.log(x.d))); o.on = [0, 1, 2].map(k => run(x => x.on[k])); return o;
  }
  /** Where that puts the camera, and the three directions it sees by. */
  function stand({ az, el, d, roll = 0 }, focus) {
    const c = Math.cos(el), back = [Math.sin(az) * c, Math.sin(el), -Math.cos(az) * c], at = focus.map((v, i) => v + back[i] * d), ahead = back.map(v => -v), r0 = [Math.cos(az), 0, Math.sin(az)], u0 = [ahead[1] * r0[2] - ahead[2] * r0[1], ahead[2] * r0[0] - ahead[0] * r0[2], ahead[0] * r0[1] - ahead[1] * r0[0]], cr = Math.cos(roll), sr = Math.sin(roll);
    return { at, ahead, right: r0.map((v, i) => v * cr + u0[i] * sr), up: u0.map((v, i) => v * cr - r0[i] * sr), az };
  }
  /** How far off to stand for something `size` long to fill `part` of the picture's width. */
  const off = (size, part, F, asp) => size * F / (2 * asp * part);
  /** The silhouette, two thirds of full size: 12 inches by 20. Its middle is the middle of the hall. */
  const STEEL = { wide: 12 * INCH, tall: 20 * INCH };
  /** The film's beats for one bullet, gun and picture shape. gun: { long, tall }, in the hall's own units. */
  function beatsFor(p, gun, asp) {
    const tall = asp < 1.25, wide = tall ? .56 : .34, big = Math.max(p.L, p.D * 1.9, .055), run1 = p.slow - p.fire, run2 = p.touch - p.full, B = [0, 1, 0], M = [0, 0, 0], S = [0, 0, 1], near2 = f => off(big, wide * f, 1.9, asp);
    return [
      { q: p.cut, az: 1.06, el: .10, d: Math.max(.40, gun.long * .19) * (tall ? 1.5 : 1), F: 2, cx: tall ? -.2 : -.34, cy: -.06, on: M },
      { q: p.fire + .07, az: .92, el: .09, d: Math.max(.36, gun.long * .17) * (tall ? 1.5 : 1), F: 1.9, cx: tall ? -.2 : -.32, cy: -.06, on: M },
      { q: p.fire + Math.min(.38, run1 * .7), az: .34, el: .16, d: near2(.92), F: 1.12, cx: 0, cy: -.16, roll: -.10, on: B },
      { q: p.slow - Math.min(.12, run1 * .12), az: .56, el: .13, d: near2(.98), F: 1.16, cx: 0, cy: -.13, roll: .07, on: B },
      { q: p.still, az: 1.02, el: .10, d: near2(.88), F: 1.7, cx: .02, cy: -.05, roll: .03, on: B },
      { q: p.still + (p.go - p.still) * .46, az: 1.56, el: .05, d: near2(1.2), F: 1.95, cx: 0, cy: -.05, on: B },
      { q: p.go - .16, az: 2.26, el: .10, d: near2(1.1), F: 1.95, cx: tall ? 0 : -.03, cy: -.05, roll: -.03, on: B },
      { q: p.full + run2 * .22, az: .92, el: .12, d: near2(.95), F: 1.25, cx: 0, cy: -.10, roll: .10, on: B },
      { q: p.touch - run2 * .22, az: .48, el: .14, d: near2(.92), F: 1.15, cx: 0, cy: -.14, roll: -.04, on: B },
      { q: p.touch, az: .50, el: .10, d: near2(.86), F: 1.2, cx: 0, cy: -.12, on: B },
      { q: p.touch + .26, ...struck(asp), d: struck(asp).d * .92, on: S },
      { q: p.touch + 2.1, ...resting(asp) }, { q: p.touch + 42, ...resting(asp), az: .34 }];
  }
  /** Where the camera springs back to once the bullet has hit: beside its path, the whole silhouette in the picture and clear of the numbers over it. */
  function struck(asp) { const tall = asp < 1.25, F = 1.7; return { az: .60, el: .03, F, d: Math.max(off(STEEL.wide, tall ? .46 : .22, F, asp), STEEL.tall * F / (2 * (tall ? .42 : .55))), cx: tall ? 0 : .10, cy: tall ? -.09 : -.17, on: [0, 0, 1] }; }
  /** Before the shot: at the shooter's shoulder, the hall ahead. */
  function ready(gun, asp) { const tall = asp < 1.25, az = tall ? .5 : .74, F = 1.9; return { az, el: .17, F, d: Math.max(off(gun.long * (Math.sin(az) + .3), tall ? .8 : .52, F, asp), gun.tall * F / 1.05) * (tall ? 1.05 : 1), cx: tall ? .02 : .13, cy: tall ? .1 : .04, on: [1, 0, 0] }; }
  /** After it: in front of the steel, a little to one side. */
  function resting(asp) { const tall = asp < 1.25; return { ...struck(asp), az: .44, el: .02, d: struck(asp).d * (tall ? 1.06 : 1.03), cy: tall ? -.02 : -.16 }; }
  /** The lab's camera: square to the bullet's path, through a long lens. It sees p.view inches of it, from just behind the muzzle or up to the steel. On a tall screen that is enough to fill it. */
  function bench(p, now, asp) {
    const d = 1.75, tall = asp < 1.25, wide = p.view * INCH * (tall ? .8 : 1), at = now.shot === 'muzzle' ? p.view * (tall ? .32 : .40) * INCH : -p.view * (tall ? .24 : .27) * INCH;
    return { az: now.shot === 'muzzle' ? 1.53 : 1.44, el: now.shot === 'muzzle' ? .02 : .035, F: d * 2 * asp / wide, d, cx: 0, cy: tall ? .02 : -.06, at };
  }

  /* ---------- through the sight ---------- */
  const EYE = 8, MOA = .2909;   // EYE: a lens that shows things on the screen at about the size they would look from behind the gun
  /**
   * What the shooter sees `q` seconds in: the eye finds the steel, the sight comes to it, the magnification goes up, the breath stops.
   * sight: { is: 'scope' | 'holo' | 'dot' | 'peep' | 'notch', low, high, moa, small }. Lengths are in halves of the picture's height, from its middle.
   *   times: the magnification · from: how far off the steel looks, magnified · steel: where it is in the picture
   *   mid: the middle of the sight · mark: its dot, crosshair or front post · held: mils above the steel, dialed: whether the turret took that up instead
   */
  function aimed(p, sight, q) {
    const glass = sight.is === 'scope', top = glass ? Math.round(clamp(p.yd * .1, sight.low, sight.high)) : sight.high ?? 1, from0 = glass ? Math.max(sight.low, top * .36) : top, k = glass ? smooth(p.cut * .36, p.cut * .64, q) : inout(q / p.cut), times = glass ? from0 * (top / from0) ** k : top * mix(1, 1.5, k);
    const need = -p.end.path / (p.yd * 36) * 1000, dialed = glass && Math.abs(need) >= .05 && (sight.high > 12 || Math.abs(need) * EYE * top / 1000 > .34), held = dialed ? 0 : need, drop = held * EYE * times / 1000;
    const swing = (t, a, w) => t <= 0 ? 1 : Math.exp(-a * t) * (Math.cos(w * t) + a / w * .55 * Math.sin(w * t)), calmer = mix(1, .13, smooth(p.cut * .30, p.cut * .80, q)), breath = [Math.sin(q * 1.9 + .6) * .6 + Math.sin(q * 5.3) * .16, Math.sin(q * 2.6) + Math.sin(q * 7.1) * .14].map(x => x * .034 * calmer), snap = q > p.cut - .05 ? (q - p.cut + .05) * .5 : 0;
    if (glass) { const off = swing(q - .30, 3.6, 3.1) * times / from0, eye = 1 - smooth(.05, .75, q); return { times, top, held, need, dialed, from: p.Z / times, steel: [-.66 * off + breath[0], .34 * off - drop + breath[1] - snap], mid: [0, 0], mark: [0, 0], pupil: [.55 * eye, -.38 * eye, mix(1.16, .15, eye)], blur: .010 * (1 - smooth(.1, .8, q)) + .006 * 4 * k * (1 - k) }; }
    const look = swing(q - .10, 4.2, 2.6), rise = swing(q - .32, 4.4, 3.4), late = swing(q - .40, 4.0, 3.6), at = (s, w) => [-.34 * s + breath[0] * w, -1.55 * s + breath[1] * w + snap * w];
    return { times, top, held, need, dialed, from: p.Z / times, steel: [.30 * look, .10 * look - drop], mid: at(rise, 1), mark: at(sight.is === 'dot' || sight.is === 'holo' ? late * .55 : late * .8, 1.12), pupil: [0, 0, 9], blur: 0 };
  }

  /** The silhouette's outline: head, neck, shoulders and body, with round corners. Points and the way each faces, anticlockwise from the bottom. */
  function silhouette() {
    const k = STEEL.tall / 30, half = [[6, 0], [9, 9], [9, 20.5], [6.2, 24], [3, 24], [3, 29], [2, 30]], pts = [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x * k, (y - 15) * k]), n = pts.length, out = [];
    pts.forEach((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], cut = (q, r) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.min(r, l * .45) / l; return [mix(p[0], q[0], m), mix(p[1], q[1], m)]; }, r = [1.1, 3, 3, 1.6, .5, .5, .5][Math.min(i, n - 1 - i)] * k, s = cut(a, r), e = cut(b, r); for (let j = 0; j <= 6; j++) { const u = j / 6, x = (1 - u) ** 2 * s[0] + 2 * u * (1 - u) * p[0] + u * u * e[0], y = (1 - u) ** 2 * s[1] + 2 * u * (1 - u) * p[1] + u * u * e[1], dx = (1 - u) * (p[0] - s[0]) + u * (e[0] - p[0]), dy = (1 - u) * (p[1] - s[1]) + u * (e[1] - p[1]), l = Math.hypot(dx, dy); out.push([x, y, dy / l, -dx / l]); } });
    return out;
  }

  /** What a gun is aimed with, from the names of what's fitted: its scope, else its holographic sight, else its red dot, else its iron sights. */
  function sightFor({ pistol, gun = '', scope, holo, red, iron = '' }) {
    const short = n => n.split(/,|: | with /)[0].replace(/ (red dot|holographic|weapon|enclosed|sight)\b.*$/i, '').replace(/ [\d.]+ MOA.*$/i, '').replace(/ (red|green)$/i, '').replace(/ (FFP|SFP|F1)$/, '');
    if (scope) { const [, low, high] = /(\d+)-(\d+)x/.exec(scope) ?? [0, 1, 1]; return { is: 'scope', low: +low, high: +high, fixed: /\bSFP\b/.test(scope), name: `the ${short(scope)}` }; }
    if (holo) return { is: 'holo', high: Number(/(\d)x Magnifier/i.exec(holo)?.[1]) || 1, moa: 1, name: `the ${short(holo)}` };
    if (red) return { is: 'dot', moa: Number(/([\d.]+) ?MOA/i.exec(red)?.[1]) || 2, hot: /green|-GR/i.test(red) ? [.12, 1, .22] : undefined, small: !!pistol, name: `the ${short(red)}` };
    return { is: pistol || /\bAK|SAM7|SAM5|ZPAP|Beryl|Jack|Henry|Marlin/i.test(gun) ? 'notch' : 'peep', hot: /fiber/i.test(iron) ? [1, .16, .08] : /night|tritium|TFX|HD\b/i.test(iron) ? [.30, 1, .42] : [.80, .82, .84] };
  }
  /**
   * What a gun looks like from behind its sights, for the aiming game: { form, wide, round, tone, teeth }. form: see `front` below. wide: half a slide's width, or a
   * cylinder's, or a back sight's. round: how round a slide is on top, or how many chambers a cylinder has. tone: how bright its steel is. teeth: half its notch.
   */
  function faceOf({ kind, name = '', action = '', is }) {
    const has = re => re.test(name); if (is === 'holo') return { form: 7, wide: 0, round: 0, tone: 0, teeth: 0 }; if (is === 'dot' && kind !== 'pistol') return { form: 8, wide: 0, round: 0, tone: 0, teeth: 0 };
    if (kind === 'pistol') {
      if (action === 'revolver') return { form: 2, wide: has(/500/) ? .39 : has(/Alaskan|Redhawk/i) ? .37 : .34, round: has(/500/) ? 5 : 6, tone: has(/500|Alaskan|Redhawk/i) ? .62 : .18, teeth: .029 };
      const old = has(/1911|2011|Warrior|TRP|Prodigy|Pit Viper/i), hammer = old || has(/P30|P-?07|P-?09|P226|MK25|\b92|USP|HK45|Mark 23|PX4|80X/i), slim = has(/43X|P365|Shield|Hellcat|CC9/i);
      return { form: hammer ? 1 : 0, wide: slim ? .168 : old ? .176 : has(/Mark 23/i) ? .225 : .195, round: old ? .95 : has(/\b92|80X|PX4/i) ? .72 : has(/P226|MK25|P-?07|P-?09|P-?10/i) ? .5 : has(/Glock/i) ? .2 : .42, tone: 0, teeth: slim ? .032 : .034 };
    }
    if (is === 'notch') return action === 'lever' ? { form: 4, wide: .150, round: 0, tone: 0, teeth: .017 } : { form: 3, wide: .172, round: 0, tone: 0, teeth: .026 };
    return { form: kind === 'shotgun' && !has(/Gen-?12|MP12|M&P12/i) ? 6 : 5, wide: 0, round: 0, tone: 0, teeth: 0 };
  }
  /** How many yards from one frame of the lane to the next: about ten frames at most, fifteen on the longest lane. */
  const every = yd => [5, 10, 25, 50, 100].find(s => yd / s <= 10.01) ?? 100;
  const core = { every, faceOf, sightFor, UNIT, INCH, STEEL, SOUND, kindOf, outline, rowFor, rowAfter, shockAt, TWIST, plan, facts, between, stand, beatsFor, ready, struck, resting, aimed, bench, silhouette };
  if (typeof module === 'object') module.exports = core; root.ShotCore = core;
  const Show = root.Show, Film = root.Film; if (!Show || !Film) return;

  /* ---------- light and matter ---------- */
  const gl = Show.gl, HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
  /** The hall's neon as light on things and in reflections, with frames smeared by the shutter as the camera flies. Every picture here uses it. */
  const HALL = `${Show.LIGHT}
uniform vec3 uEye,uAcc,uFire,uFireC;uniform float uShut,uLamp,uMatte;uniform float uLab;uniform vec2 uRig;
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
/* What shines in things in the lab: a big soft lamp overhead, a strip each side, and dark cloth. */
vec3 lamps(vec3 r){return vec3(.035,.038,.042)+vec3(1.,.985,.96)*(smoothstep(.25,.95,r.y)*1.25+smoothstep(.16,.03,abs(r.y-.12))*smoothstep(.2,.7,r.x)*.55)+vec3(.72,.82,1.)*smoothstep(.55,.95,-r.y)*.22+vec3(.9,.95,1.)*smoothstep(.80,.97,r.z)*.5;}
/* The glow of a tube c away that moved w across the line of sight while the shutter was open: the exact average, so there are no ghosts and no grain. */
float core(float c,float w,float a){float s=sqrt(a);return abs(w)<.004?1./(c*c+a):(atan(c/s)-atan((c-w)/s))/(s*w);}
float halo(float c,float w,float b){if(abs(w)<.004)return 1./(abs(c)+b);float e=c-w;return(sign(c)*log(1.+abs(c)/b)-sign(e)*log(1.+abs(e)/b))/w;}
/* The frames as real tubes, so they look right from any side. */
vec3 tubes(vec3 p,vec3 rd,float tm,float wide){
  if(uLab>0.)return lamps(rd);
  p.z+=uZ;vec3 c=vec3(0.);float run=smoothstep(.5,2.4,uShut);float a=max(length(rd.xz),1e-4),b=max(length(rd.yz),1e-4),way=rd.z<0.?-1.:1.,k0=floor(p.z/D+.5);vec2 u=rd.xz/a,v=rd.yz/b;
  for(int i=-2;i<8;i++){float k=k0+way*float(i),dz=k*D-p.z;vec3 sum=vec3(0.);float glow=0.,ly=1.25-p.y;
    for(int s=0;s<3;s++){float t,e,w,gap;
      if(s<2){float lx=(s==0?-1.9:1.9)-p.x;t=(lx*u.x+dz*u.y)/a;e=lx*u.y-dz*u.x;w=uShut*u.x;float y=p.y+rd.y*t;gap=max(0.,max(y-1.25,-1.-y));}
      else{t=(ly*v.x+dz*v.y)/b;e=ly*v.y-dz*v.x;w=uShut*v.x;gap=max(0.,abs(p.x+rd.x*t)-1.9);}
      if(t<.02)continue;float lane=s<2?p.y+rd.y*t:p.x+rd.x*t,f=mix(1.,.10+1.5*pow(noise(vec2(lane*17.+float(s)*9.,(p.z+rd.z*t)*.16))*.55+noise(vec2(lane*61.,(p.z+rd.z*t)*.3+float(s)))*.45,2.),run)*exp(-t*.13)*smoothstep(0.,.3,t)*smoothstep(0.,.1,tm-t),g=gap*gap;
      sum.x+=core(e,w,g+.0011+wide*.05)*.0032*f;sum.y+=core(e,w,g+.00032+wide*.03)*.00042*f;glow=max(glow,halo(e,w,gap+.13+wide*.3)*.024*f);}
    c+=hue(k)*(sum.x+glow)+vec3(sum.y);
  }return c;}
/* What the nearest frames throw on a surface. A long shutter evens it out. */
vec3 spill(vec3 p,vec3 n){if(uLab>0.)return vec3(.34,.345,.36)*(.75+.65*n.y)+vec3(.30)*max(n.x,0.);float k0=floor((p.z+uZ)/D+.5);vec3 c=vec3(0.);for(int i=-1;i<2;i++){float k=k0+float(i),z=k*D-uZ;vec3 h=hue(k),s=vec3(0.);for(int j=0;j<3;j++){vec3 L=(j<2?vec3(j==0?-1.9:1.9,clamp(p.y,-1.,1.25),z):vec3(clamp(p.x,-1.9,1.9),1.25,z))-p;float d=dot(L,L);s+=max(dot(n,L)/sqrt(d)*.75+.25,0.)/(d+.35+uShut);}c+=h*s;}return c;}
vec3 rig(vec3 v){return vec3(v.x*uRig.x-v.z*uRig.y,v.y,v.x*uRig.y+v.z*uRig.x);}vec3 unrig(vec3 v){return vec3(v.x*uRig.x+v.z*uRig.y,v.y,v.z*uRig.x-v.x*uRig.y);}
float ggx(vec3 N,vec3 V,vec3 L,float r){vec3 H=normalize(V+L);float a=r*r,a2=a*a,nh=max(dot(N,H),0.),nl=max(dot(N,L),0.),nv=max(dot(N,V),.05),d=nh*nh*(a2-1.)+1.,k=(r+1.)*(r+1.)/8.;return a2/(3.1416*d*d)*nl/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);}
/* Metal, paint, lead or plastic under the hall's lights, the studio's, and the blast's. f0: what it mirrors head on. */
vec3 surface(vec3 P,vec3 N,vec3 V,vec3 al,vec3 f0,float ro,float ao){
  float nv=max(dot(N,V),0.);vec3 F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.),R=reflect(-V,N),Q=unrig(R),K=rig(normalize(vec3(-.42,.78,-.5))),c=al*spill(P,N)*.55;
  c+=(al+ggx(N,V,K,ro)*F*3.1416)*max(dot(N,K),0.)*vec3(1.,.95,.88)*1.5*uLamp;float bl=.10+ro*.8;
  vec3 studio=(vec3(1.,.98,.95)*smoothstep(.35+bl,0.,abs(Q.z+.25))*smoothstep(.25-bl*.5,.8,R.y)*2.4+vec3(.75,.85,1.)*smoothstep(.35+bl,.05,abs(atan(Q.x,-Q.z)+1.1))*smoothstep(-.5-bl,.3,R.y)*1.3+vec3(.75,.85,1.)*smoothstep(.12+bl*.6,.02,abs(atan(Q.x,-Q.z)-1.35))*smoothstep(-.7-bl,.2,R.y)*1.1)*uLamp;
  c+=F*(studio*mix(1.,.3,smoothstep(.25,.65,ro))+(ro>uMatte?min(spill(P,R)*mix(1.5,.62,ro),vec3(2.)):min(tubes(P,R,99.,ro*ro*2.),vec3(3.))*mix(1.25,.5,ro))+mix(vec3(.02,.022,.03),vec3(.16,.19,.25),smoothstep(-.5,1.,R.y))*uLamp)*ao;
  if(uFireC.x>0.){vec3 L=uFire-P;float d=dot(L,L);L/=sqrt(d);c+=(al+ggx(N,V,L,max(ro,.25))*F*3.1416)*max(dot(N,L)*.85+.15,0.)*uFireC/(.012+d);}
  return c;}
vec3 develop(vec3 c){c*=1.16;c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);return pow(c,vec3(1./2.2));}
/* The hall's picture is kept unfinished. This finishes it, the way the other scenes do. */
vec3 finish(vec3 s){vec3 c=-log(max(1.-s,vec3(.0008)))/1.25;return pow(1.-exp(-c*1.25),vec3(.92))+vec3(.012,.013,.02);}`;
  /* The light where the steel hangs on the range: two floodlights on masts in front of it, wet ground and sand below, the night above, the nearest frames' neon. */
  const YARD = `vec3 yard(vec3 P,vec3 N,vec3 V,vec3 al,vec3 f0,float ro){float nv=max(dot(N,V),0.);vec3 F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.),R=reflect(-V,N),c=al*(vec3(.040,.043,.052)+vec3(.090,.074,.054)*max(-N.y*.6+.4,0.)+hue(2.)*.05*max(-N.z,0.));for(int i=0;i<2;i++){vec3 L=normalize(vec3(i==0?-.50:.50,.45,-.74));c+=(al+ggx(N,V,L,ro)*F*3.1416)*max(dot(N,L),0.)*vec3(1.,.925,.80)*.86;}float b=.10+ro*.6;c+=F*(mix(vec3(.105,.084,.058),vec3(.018,.020,.028),smoothstep(-b,b,R.y+.10))+(hue(1.)+hue(2.))*.20*smoothstep(.1,.9,-R.z)*(1.-ro)+vec3(.8,.9,1.)*.5*exp(-pow((R.y-.30)/b,2.))*exp(-pow(R.x/b,2.))*step(R.z,0.));if(uFireC.x>0.){vec3 L=uFire-P;float d=dot(L,L);L/=sqrt(d);c+=(al+ggx(N,V,L,max(ro,.25))*F*3.1416)*max(dot(N,L)*.85+.15,0.)*uFireC/(.012+d);}return c;}`;
  const ALL = 'void main(){gl_Position=vec4(p,0.,1.);}', FLAT = `#version 300 es\nlayout(location=0)in vec2 p;${ALL}`;
  const SRC = {
    /* The hall: neon, bare concrete, and a wet floor that shows the shock wave passing over it. */
    hall: [FLAT, `${HEAD}out vec4 o;uniform mat3 uCam;uniform vec2 uR,uC;uniform float uF,uDim,uWide,uHaze,uSmall;uniform vec4 uBul,uFar;uniform sampler2D uRef;${HALL}
vec3 floorN(vec2 p,vec3 at){float w=noise(p*vec2(5.,2.)+uT*.12)-.5+.5*(noise(p*vec2(13.,6.)-uT*.2)-.5);vec2 g=vec2(w*.05,w*.03);
  for(int i=0;i<2;i++){vec2 q=p*(1.94+float(i)*1.25)+float(i)*7.3,c=floor(q);float s=hash(c),l=fract(uT*(.55+s*.4)+s*9.);vec2 k=fract(q)-.5-(vec2(hash(c+3.1),hash(c+8.7))-.5)*.5;float r=length(k);g+=normalize(k+1e-4)*sin((r-l*.5)*62.)*exp(-abs(r-l*.5)*26.)*(1.-l)*.05;}
  if(uBul.w>0.){float s=uBul.z-at.z,r=length(vec2(at.x-uBul.x,1.+uBul.y)),e=r-s*uBul.w;if(s>0.)g+=vec2(sign(at.x-uBul.x)*min(1.,abs(at.x-uBul.x)*3.),-.35)*(exp(-e*e*70.)*.5+(e<0.?sin(e*30.)*exp(e*2.2)*.12:0.))*exp(-s*.12);}
  return normalize(vec3(g.x,1.,g.y));}
void main(){
  vec3 ro=uEye,rd=normalize(uCam*vec3((gl_FragCoord.xy/uR*2.-1.-uC)*vec2(uR.x/uR.y,1.)/uF,1.));float t=rd.y<-1e-3?(-1.-ro.y)/rd.y:99.;vec3 col=tubes(ro,rd,min(t,99.),uWide);
  float sx=rd.x>0.?1.:-1.,tw=(sx*5.2-ro.x)/(abs(rd.x)<1e-4?sx*1e-4:rd.x),tc=rd.y>1e-3?(3.1-ro.y)/rd.y:999.;bool roof=tc<tw;float th=min(tw,tc);
  if(th<t&&th<60.){vec3 p=ro+rd*th;vec2 w=roof?vec2(p.x,p.z+uZ):vec2(p.z+uZ,p.y),e=w/vec2(1.9,1.25)+vec2(0.,.2),f=abs(fract(e)-.5);float still=1./(1.+uShut*9.),run=1.-still,seam=smoothstep(.485,.497,max(f.x*step(uShut,.2),f.y)),rough=mix(.5,noise(w*2.1)*.5+noise(w*6.7+3.)*.3+noise(w*23.)*.2,still)+(.22+run*.9)*(noise(vec2(w.x*.22,w.y*9.))*.6+noise(vec2(w.x*.35,w.y*31.))*.4-.5);
    vec3 n=roof?vec3(0.,-1.,0.):vec3(-sx,0.,0.),l=spill(p,n)*1.15;if(uFireC.x>0.){vec3 L=uFire-p;float d=dot(L,L);l+=uFireC*max(dot(n,L)/sqrt(d),0.)*2.2/(.5+d);}
    col+=vec3(.86,.9,1.)*(.10+.42*rough)*(1.-.6*seam)*l*.62*exp(-th*.05);}
  if(rd.y<-1e-3&&t<70.){vec3 p=ro+rd*t;vec2 w=vec2(p.x,p.z+uZ);vec3 n=floorN(w,p),rr=reflect(rd,n);float wet=smoothstep(.3,.62,mix(.5,noise(w*.9+3.),1./(1.+uShut*2.))),f=mix(.16,.95,pow(1.-max(0.,-rd.y),4.))*mix(.45,1.,wet);
    vec3 e=tubes(p,rr,99.,uWide)*exp(-t*.075),r0=spill(p,vec3(0.,1.,0.));if(uFireC.x>0.){vec3 L=uFire-p;float d=dot(L,L);r0+=uFireC*max(L.y/sqrt(d),0.)*3./(.4+d);float s=max(dot(rr,normalize(L)),0.);e+=uFireC*pow(s,180.)*2.;}
    vec2 s=gl_FragCoord.xy/uR+(vec3(n.x,0.,n.z)*uCam).xy*vec2(.8,1.1)/(1.+t*.5);vec4 r=texture(uRef,s)*.4+texture(uRef,s+vec2(.0022,.004))*.2+texture(uRef,s-vec2(.0022,.004))*.2+texture(uRef,s+vec2(0.,.009))*.2;
    col=col*(1.-r.a*.6)+r.rgb*r.rgb*mix(.7,1.5,wet)+e*f+r0*.05*(.6+.4*hash(floor(w*90.)))*exp(-t*.12);}
  if(uFar.w>0.){vec3 L=uFar.xyz-ro;float s=dot(L,rd);if(s>0.){float d=length(L-rd*s),k=max(.05,s*.0016)*uSmall,w=k*k*6.;col+=vec3(1.,.93,.80)*uFar.w*(1.4*smoothstep(k*1.5,k*.6,d)+.16*w/(d*d+w)+.05*k/(d+k));}}
  if(uFireC.x>0.){vec3 L=uFire-ro;float s=max(dot(L,rd),0.),d=length(L-rd*s);col+=uFireC*(.010/(d+.05)+.0006/(d*d+.0012))*uHaze;}
  o=vec4(1.-exp(-col*uDim*1.25),1.);}`],
    /* The hall at full size, with the rain that is too far off to be drops, and a lens's colour fringes when it is shaken.
       At speed the whole hall blurs along the way the camera is flying. uRush: that way on the picture, and how much of it goes by while the shutter is open. */
    /* The range itself, for the game: a lane under steel frames at night, to scale, from your eye to the timbers behind the steel. */
    lane: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR,uC;uniform float uF,uOpen;uniform mat3 uCam;${Show.LIGHT}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
${Show.toneGLSL}
/* Everything here is in feet and to scale: you stand at the start, the steel hangs at the far end, T feet off, and the sight only makes the angles bigger. */
uniform vec4 uWhere;uniform vec2 uEvery;uniform sampler2D uDigits;uniform vec3 uFlash;
float T,S,pw;const float MID=4.4;const vec3 FL=vec3(1.,.925,.80),COOL=vec3(.80,.90,1.);
float box2(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
float fill(float d,float w){return smoothstep(w,-w,d);}
/* A thin line of half width h, seen by a pixel that is 2w wide: it gets fainter, never thinner. */
float line(float d,float h,float w){return smoothstep(h+w,max(h-w,0.),abs(d))*min(1.,h/w);}
/* Distances down the lane counted from the nearer end: far out a foot is too small a step in so big a number, and grain turns into a weave. */
float near0(float z){return z<T*.5?z:z-T;}
/* Noise that fades to its middle before it can crawl. f: how much of it one pixel covers. */
float nz(vec2 p,float f){return f>1.1?.5:mix(noise(p),.5,smoothstep(.35,1.1,f));}
float steelShape(vec2 q){q.y-=MID;vec2 a=vec2(abs(q.x),q.y);return min(min(box2(a-vec2(0.,-.12),vec2(.36,.66))-.12,box2(a-vec2(0.,.68),vec2(.12,.13))-.03),box2(a,vec2(.10,.60)));}
float rigShape(vec2 q){vec2 a=vec2(abs(q.x),q.y);return min(min(box2(a-vec2(2.4,3.65),vec2(.10,3.65)),box2(a-vec2(0.,MID+2.86),vec2(2.62,.11))),box2(a-vec2(2.4,.06),vec2(.55,.06)));}
/* What the steel and its stand keep the floodlights from reaching behind them. */
float shade(vec3 p,vec3 l){if(p.z<=T||l.z>=T)return 1.;vec2 q=mix(p,l,(p.z-T)/(p.z-l.z)).xy;float w=.02+(p.z-T)*.022;return(1.-.90*fill(steelShape(q),w))*(1.-.80*fill(rigShape(q),w));}
/* The light on a surface: two floodlights on masts that point at the steel, a lamp under every frame, the frames' neon, the night, and your own shot. */
vec3 shine(vec3 p,vec3 n){
  vec3 c=vec3(.026,.031,.042)*(.70+.30*n.y);for(int i=0;i<2;i++){vec3 l=vec3(i==0?-13.:13.,16.,T-19.),L=l-p;float d=dot(L,L);L/=sqrt(d);float a=dot(-L,normalize(vec3(0.,MID,T+5.)-l));if(a>.35)c+=FL*max(dot(n,L),0.)*smoothstep(.35,.92,a)*620./(d+80.)*shade(p,l);}
  float k0=floor(p.z/S);for(int i=0;i<2;i++){float k=k0+float(i);if(k<1.||k*S>T+1.)continue;vec3 L=vec3(0.,11.9,k*S)-p;float d=dot(L,L);L/=sqrt(d);float low=max(L.y,0.);c+=COOL*(max(dot(n,L),0.)*.88+.12)*(low*low*low*34.+low*7.)/(d+8.);}
  k0=floor(p.z/S+.5);for(int i=-1;i<2;i++){float k=k0+float(i);if(k<1.||k*S>T+1.)continue;vec3 h=hue(k),s=vec3(0.);for(int j=0;j<3;j++){vec3 L=(j<2?vec3(j==0?-13.6:13.6,clamp(p.y,.4,12.3),k*S):vec3(clamp(p.x,-13.4,13.4),12.35,k*S))-p;float d=dot(L,L);s+=max(dot(n,L)/sqrt(d)*.8+.2,0.)/(d*.5+3.);}c+=h*s*.95*clamp(S/30.,.5,1.);}
  if(uFlash.x>0.){vec3 L=vec3(.2,uWhere.z-.3,3.)-p;float d=dot(L,L);c+=uFlash*max(dot(n,L)/sqrt(d)*.9+.1,0.)*60./(d+14.);}return c;}
/* The night over it: low cloud with the city's light in it, towers with a few windows lit, and trees behind the backstop. */
vec3 sky(vec3 rd,vec3 ro){float az=rd.x/rd.z,el=rd.y/rd.z,w=pw*1.5;vec3 c=mix(vec3(.052,.045,.050)+hue(1.)*.012,vec3(.008,.010,.017),smoothstep(-.01,.16,el))*(.75+.5*noise(vec2(az*7.,el*19.)+3.));
  for(int i=0;i<3;i++){float s=float(i),wide=.0085+.0065*hash(vec2(s,4.)),x=az/wide+s*17.3+40.,b=floor(x),f=fract(x)-.5,r=hash(vec2(b,s+2.)),r2=hash(vec2(b,s+7.)),half1=.30+.20*r2,top=(.012+.050*r*r)*(.75+.42*s)*step(.18,r2);top*=abs(f)>half1*.62&&r>.55?.86:1.;
    float on=fill(el-top,w*.7+.0002)*fill((abs(f)-half1)*wide,w*.7),floors=1500.-520.*r2,cols=floor(9.+9.*r);vec2 g=vec2((f/half1*.5+.5)*cols,el*floors);float row=hash(vec2(floor(g.y),b+s)),in1=smoothstep(.42,.30,abs(fract(g.x)-.5))*smoothstep(.36,.22,abs(fract(g.y)-.5)),win=(step(.90,hash(floor(g)+b*3.1))+step(.93,row)*step(.25,hash(floor(g)+b))*.55)*in1,far1=smoothstep(.20,.75,pw*max(cols/(half1*2.*wide),floors));win=mix(win,.045,far1);
    vec3 warm=mix(vec3(1.,.66,.34),vec3(.70,.86,1.),step(.72,hash(floor(g)+5.))),body=mix(vec3(.030,.028,.034),vec3(.011,.012,.016),s*.5)*(.8+.3*r)+vec3(.040,.034,.036)*smoothstep(.045,.0,el)*(1.-s*.3);c=mix(c,body+warm*win*(.10+.10*s)*(.4+.6*hash(floor(g)+5.)),on*(.70+.15*s));
    float beacon=length(vec2((f)*wide,el-top-.0011))-.00028;c+=vec3(1.,.05,.03)*step(.80,r)*step(.18,r2)*(fill(beacon,w*.8)*.8+.0000022/(beacon*beacon+.0000022)*.10)*smoothstep(.2,.6,sin(uT*1.7+b));}
  float z=T+95.-ro.z,x=ro.x+az*z,h=17.+13.*noise(vec2(x*.045,1.))+6.*noise(vec2(x*.23,4.))+2.2*nz(vec2(x*1.4,8.),pw*z*1.4),y=ro.y+el*z;c=mix(c,vec3(.0055,.0070,.0075),fill(y-h,pw*z*1.5+.05)*.96);return c;}
/* The walls either side, the sand, and the timber wall that stops everything. t: how far off it is. */
vec3 back(vec3 ro,vec3 rd,bool fine,out float t){
  t=1e5;vec3 c=sky(rd,ro);float sx=rd.x>0.?1.:-1.,tw=(sx*18.-ro.x)/(abs(rd.x)<1e-6?sx*1e-6:rd.x),tz=(T+15.-ro.z)/rd.z,ts=(T+15.+30./4.6*0.-ro.z)/rd.z;
  if(tz>0.&&tz<tw){vec3 p=ro+rd*tz;float w=pw*tz;                                                            /* old railway timbers between steel posts */
    if(p.y<12.+w){float own=0.,row=floor(p.y/.78),up=fract(p.y/.78);own=hash(vec2(row,floor(p.x/8.+row*.37)));vec2 q=vec2(p.x+own*31.,p.y);float bow=(nz(vec2(q.x*.35,row*3.),0.)-.5)*.05,f=abs(up-.5+bow)*.78,sway=nz(vec2(q.x*.9,q.y*2.+own*5.),0.)*.09,g=nz(vec2(q.x*1.7,(q.y+sway)*15.),w*15.)*.34+nz(vec2(q.x*4.3,(q.y+sway)*43.),w*43.)*.36+nz(vec2(q.x*13.,(q.y+sway)*110.),w*110.)*.30,split=smoothstep(.80,.87,nz(vec2(q.x*.8+own*7.,(q.y+sway)*19.),w*19.))*smoothstep(.35,.65,nz(vec2(q.x*.6,row+own*3.),0.)),knot=length(vec2(fract(q.x*.31+own*5.)-.5,(up-.5)*.5+(own-.5)*.2)*vec2(3.2,1.)*2.4),dirt=nz(q*vec2(.7,1.3)+own*3.,w);
      float r=length((p.xy-vec2(0.,MID))*vec2(1.,.9)),chew=nz(p.xy*vec2(5.3,7.1),w*7.)*.40+nz(p.xy*vec2(13.,17.),w*17.)*.34+nz(p.xy*vec2(37.,43.),w*43.)*.26,near1=smoothstep(4.2,.5,r),hit=smoothstep(.64-.06*near1,.74-.06*near1,chew)*near1,rim=smoothstep(.55,.64,chew)*near1*(1.-hit);
      vec3 al=mix(vec3(.050,.034,.024),vec3(.205,.146,.100),g)*(.55+.75*own)*(.70+.6*dirt);al=mix(al,vec3(.10,.105,.095)*(.5+g),.35*smoothstep(.55,.8,dirt));al*=1.-.62*split;al*=1.-.45*smoothstep(.13,.05,knot)*step(.45,own)*(.6+.4*sin(knot*70.));al=mix(al,vec3(.27,.195,.122)*(.35+1.1*g),hit*.75);al*=1.-.40*rim;
      float dark=mix(.16,1.,smoothstep(.0,.030+w,.39-f)),lip=smoothstep(.09,.02,abs(.39-f-.05))*(up>.5?1.:-1.);vec3 n=normalize(vec3((nz(vec2(q.x*.8+.3,q.y*16.),w*16.)-nz(vec2(q.x*.8,q.y*16.),w*16.))*.5,lip*.9+(g-.5)*.5,-1.));
      float px=(fract(p.x/8.)-.5)*8.,post=abs(px),o=line(4.-post,.26,w);if(o>0.){float e=(4.-post)/.26,web=smoothstep(.12,.20,e)*smoothstep(1.,.86,e)*0.;vec3 rust=mix(vec3(.070,.050,.042),vec3(.150,.080,.050),nz(p.xy*vec2(3.,1.1),w*3.)*.6+nz(p.xy*17.,w*17.)*.4);float bolt=length(vec2((4.-post)-.13,(fract(p.y/1.56)-.5)*1.56))-.045;rust*=mix(1.,.45,fill(abs(bolt)-.012,w+.004));al=mix(al,rust*(1.-web*.4),o);n=mix(n,normalize(vec3(sign(px)*-.5*smoothstep(.75,1.,e),0.,-1.)),o);dark=mix(dark,1.,o);}dark*=mix(.42,1.,smoothstep(.26,.75,4.-post+o*2.));
      al*=mix(vec3(.50,.50,.45),vec3(1.),smoothstep(4.3,6.8,p.y+dirt));vec3 s=al*shine(p,n)*dark*mix(1.,.35,smoothstep(9.5,11.5,p.y));c=mix(c,s,fill(p.y-12.,w));t=tz;}}
  else if(tw>0.){vec3 p=ro+rd*tw;float w=pw*tw,wz=w/max(abs(rd.x),.02);                                          /* cast panels, ten feet long, with the damp in them */
    if(p.y<9.+w&&p.z<T+15.){vec2 q=vec2(near0(p.z),p.y);float own=hash(vec2(floor(p.z/10.),sx)),f=abs(fract(p.z/10.)-.5)*10.,g=nz(q*.7+own*9.,wz*.7)*.5+nz(q*2.9,wz*2.9)*.3+nz(q*11.,wz*11.)*.2,run=nz(vec2(q.x*1.6,q.y*.10+own),wz*1.6);vec3 al=vec3(.330,.325,.312)*(.52+.62*g)*(.85+.3*own);al*=1.-.42*smoothstep(.48,.85,run)*smoothstep(1.,8.,p.y);al=mix(al,vec3(.055,.062,.042),smoothstep(2.2,0.,p.y+1.6*g)*.75);float j=line(5.-f,.05,wz);al*=1.-.80*j;al=mix(al,al*1.35,line(p.y-8.75,.25,w));
      c=mix(c,al*shine(p,vec3(-sx,0.,0.))*mix(.35,1.,smoothstep(0.,1.2,p.y)),fill(p.y-9.,w));t=tw;}}
  /* the sand in front of the timbers */
  vec3 N=normalize(vec3(0.,9.,-4.6)),P0=vec3(0.,0.,T+6.);float dn=dot(N,rd),tn=dot(N,P0-ro)/(abs(dn)<1e-6?-1e-6:dn);if(tn>0.&&tn<t){vec3 p=ro+rd*tn;float heap=4.25+.55*nz(vec2(p.x*.55,2.),0.)+.22*nz(vec2(p.x*2.3,5.),0.)+.07*nz(vec2(p.x*9.,7.),pw*tn*9.);if(p.y>0.&&p.y<heap&&abs(p.x)<18.){float wx=pw*tn,w=wx/max(-dn,.05)*.6;vec2 q=vec2(p.x,p.z-T);
#define SAND(v) (nz((v)*.9,w*.9)*.20+nz((v)*3.3,w*3.3)*.20+nz((v)*9.7,w*9.7)*.24+nz((v)*31.,w*31.)*.20+nz((v)*83.,w*83.)*.16)
      float g=fine?SAND(q):.36+.28*nz(q*3.3,w*3.3),gx=g,gz=g;if(fine){gx=SAND(q+vec2(.030,0.));gz=SAND(q+vec2(0.,.045));}vec2 e=q*vec2(5.5,7.),k=floor(e);float s1=hash(k),st=length((fract(e)-.5-(vec2(hash(k+3.),hash(k+7.))-.5)*.6)*vec2(1.,1.3))-(.05+.13*s1*s1),stone=fill(st,w*6.+.03)*step(.66,hash(k+1.7))*smoothstep(.4,.1,w*6.);
      float scar=smoothstep(3.4,.4,length((q-vec2(0.,6.8))*vec2(1.,1.5)));vec3 al=mix(vec3(.105,.078,.052),vec3(.400,.315,.215),smoothstep(.22,.78,g));al=mix(al,al*vec3(1.18,1.12,1.02),scar);al=mix(al,vec3(.20,.195,.185)*(.5+s1),stone);al*=1.-.35*smoothstep(1.1,0.,p.y);
      N=normalize(N+vec3((g-gx)*4.2,0.,(g-gz)*3.4)+vec3(0.,.35,-.2)*stone);c=mix(c,al*shine(p,N)*mix(.45,1.,smoothstep(0.,.35,p.y)),fill(p.y-heap,wx*1.2));t=tn;}}
  return c;}
float number(vec2 q,float n,out float board){float many=n<9.5?1.:n<99.5?2.:n<999.5?3.:4.;board=box2(q,vec2(.29*many+.24,.60));vec2 u=vec2(q.x/.58+many*.5,q.y/1.04+.5);if(u.x<0.||u.x>=many||u.y<0.||u.y>=1.)return 0.;float d=floor(u.x),v=floor(mod(n/pow(10.,many-1.-d)+1e-4,10.));return textureGrad(uDigits,vec2((v+.5+(fract(u.x)-.5)*.72)/10.,1.-u.y),dFdx(q)/vec2(8.,1.),dFdy(q)/vec2(8.,1.)).r;}
float along(float h,float a,float b){return(atan(b/h)-atan(a/h))/h;}
/* What stands between you and that: frames with their neon, masts, the stand, the flag. Then the air, with the light in it. soft: how much a wet floor smears it, up and down. */
vec3 between(vec3 ro,vec3 rd,float t,vec3 c,float soft,bool mirror){
  float zmax=min(ro.z+rd.z*t,T+.4);
  /* the masts of the floodlights: you see their backs, and the light around them */
  float tm=(T-19.-ro.z)/rd.z;if(tm>0.&&tm<t){vec2 q=ro.xy+rd.xy*tm;q.x=abs(q.x);float w=pw*tm+soft*tm*.3;float mast=max(line(q.x-13.,.16,w),fill(box2(q-vec2(13.,16.),vec2(.95,.42)),w))*fill(q.y-16.6,w);if(mast>.002)c=mix(c,vec3(.05,.053,.058)*(shine(vec3(q,T-19.4),vec3(0.,0.,-1.))+.02),mast);float d=box2(q-vec2(12.9,15.75),vec2(.75,.10));c+=FL*(1.3*fill(d,w+.03)*.075/((.75+w)*(.10+w))+.05/(d*d*1.5+.30+w*w*4.));}
  if(rd.z>0.){float tr=(T-ro.z)/rd.z;if(tr>0.&&tr<=t){vec2 q=ro.xy+rd.xy*tr;float w=pw*tr+soft*tr*.3;if(abs(q.x)<3.4&&q.y<8.){float r=fill(rigShape(q),w);if(r>0.){float up1=step(MID+2.74,q.y),e=up1>.5?(q.y-MID-2.86)/.11:(abs(q.x)-2.4)/.10*sign(q.x),n1=nz(q*vec2(7.,1.9)+nz(q*3.1,w*3.)*2.,w*7.),n2=nz(q*vec2(23.,17.)+n1*3.,w*23.)*.6+nz(q*47.,w*47.)*.4,weld=smoothstep(.10,.02,abs(length(vec2(abs(q.x)-2.4,q.y-MID-2.72))-.12));vec3 al=mix(mix(vec3(.060,.058,.060),vec3(.118,.060,.035),smoothstep(.30,.75,n1*.6+n2*.4)),vec3(.20,.19,.18),.5*weld);vec3 n=normalize(up1>.5?vec3(0.,e*.55+.12,-1.):vec3(e*.55,.05,-1.));c=mix(c,al*(.70+.55*n2)*shine(vec3(q,T-.1),n)*1.35,r);}if(mirror){float st=fill(steelShape(q),w);if(st>.002)c=mix(c,vec3(.36,.355,.335)*vec3(.80,.75,.66),st);}}}
    /* a wind flag: it hangs when it is calm, and stands out sideways when it blows across */
    float tf=(T-3.-ro.z)/rd.z;if(tf>0.&&tf<t){vec2 q=ro.xy+rd.xy*tf-vec2(5.2,0.);float w=pw*tf+soft*tf*.3;if(abs(q.x)<3.4&&q.y<8.5){float pole=line(q.x,.045,w)*fill(q.y-7.6,w);float a=abs(uWhere.w),up=min(1.45,a*a*.012+a*.022),sg=uWhere.w<0.?-1.:1.;vec2 e=vec2(sin(up)*sg,-cos(up)),h=q-vec2(0.,7.3),nn=vec2(-e.y,e.x);float s=dot(h,e),f=dot(h,nn),L=2.3,wave=sin(s*3.1-uT*(2.4+a*.55))*.10*s*(.35+min(a*.07,.8))+sin(s*6.3-uT*(4.+a*.8))*.03*s;float d=max(abs(f-wave)-mix(.20,.10,clamp(s/L,0.,1.)),max(-s,s-L));float seam=line(s-L+.07,.012,w)+line(s-.10,.03,w),cloth=.90+.2*nz(vec2(s,f)*38.,w*38.);float on=fill(d,w)*smoothstep(3.4,2.5,abs(q.x));if(max(on,pole)>.002){vec3 l=shine(vec3(q.x+5.2,q.y,T-3.2),vec3(0.,.1,-.99));c=mix(c,vec3(.30,.31,.32)*l*(.35+1.1*sqrt(max(1.-pow(abs(q.x-.012)/.047,2.),0.))),pole);c=mix(c,vec3(.80,.175,.022)*(.62+.55*cos(s*3.1-uT*(2.4+a*.55)))*(1.-.35*seam)*cloth*l*1.1,on);}}}}
  /* the frames, from the far one to the near one */
  float thin=clamp(S/30.,.40,1.),n1=floor(zmax/S),n0=max(1.,ceil((ro.z+.6)/S));for(int i=0;i<14;i++){float k=n1-float(i);if(k<n0)break;float tk=(k*S-ro.z)/rd.z,w=pw*tk;if(rd.z<=0.||tk>t)continue;vec2 q=ro.xy+rd.xy*tk;w+=soft*tk*.10;vec2 a=vec2(abs(q.x),q.y),q2=ro.xy+rd.xy*(tk+.8/rd.z),a2=vec2(abs(q2.x),q2.y);
    float inn=box2(a-vec2(0.,.5),vec2(13.7,12.)),out1=box2(a-vec2(0.,.5),vec2(14.5,12.8)),inn2=box2(a2-vec2(0.,.5),vec2(13.7,12.)),on=fill(max(out1,-inn),w),deep=fill(max(max(out1,-inn2),0.*inn),w)*(1.-on);vec3 h=hue(k);
    if(on+deep>0.){float side1=clamp(inn/.8,0.,1.),web=smoothstep(.10,.18,side1)*smoothstep(.90,.82,side1);vec3 e=COOL*(.10+.10*smoothstep(3.,12.,q.y))+FL*.03+h*.42*exp(-max(inn,0.)*1.4);float g=.7+.6*nz(q*3.,w*3.);c=mix(c,vec3(.150,.155,.165)*g*mix(1.,.42,web)*(e+.02),on);c=mix(c,vec3(.12)*(h*2.2+.03)*g,deep);}
    float L1=inn2+.10,core=line(L1,.055,w),d=abs(L1);c+=(h*6.+vec3(1.1)*dot(h,vec3(.33)))*core+h*(.040/(d*d+.05+w*w*4.)+.022/(d+.6+w*2.))*.42*thin*smoothstep(-.2,.2,q.y+.2);
    /* a lamp under the beam, and a board that says how far it is */
    float f=box2(q-vec2(0.,12.05),vec2(1.5,.07));c+=COOL*(5.*fill(f,w)*.105/((1.5+w)*(.07+w))+.05/(f*f+.10+w*w*6.));
    float b,v=number(q-vec2(-6.2,11.55),k*uEvery.y,b);if(b<w){float o=fill(b,w);vec3 l=COOL*(.30+.35*smoothstep(-.5,.7,q.y-11.5))+h*.05;c=mix(c,mix(vec3(.030,.032,.036),vec3(.80,.79,.74),mirror?.0:v)*l,o);c+=vec3(.0);}}
  /* wet air: what is far off fades into it, and every lamp has a halo */
  float far=min(t,T+260.),sig=.55/(T+240.);c=mix(vec3(.020,.022,.029)+hue(2.)*.010,c,exp(-far*sig));
  for(int i=0;i<2;i++){vec3 l=vec3(i==0?-13.:13.,16.,T-19.)-ro;float s=dot(l,rd),h=sqrt(max(dot(l,l)-s*s,0.)+.8);c+=FL*along(h,-s,min(t,1e4)-s)*.034;}
  return c;}
void main(){
  T=uWhere.x;S=uEvery.x;vec3 r0=uCam*vec3((gl_FragCoord.xy/uR*2.-1.-uC)*vec2(uR.x/uR.y,1.)/uF,1.);pw=1.2*uWhere.y/(uR.y*uF)*2.;vec3 ro=vec3(0.,uWhere.z,0.),rd=normalize(vec3(r0.xy/r0.z*uWhere.y+vec2(0.,(MID-ro.y)/T),1.));float t;vec3 c=back(ro,rd,true,t);
  float tg=rd.y<-1e-6?-ro.y/rd.y:1e6;if(tg<t){                                                                 /* the ground: worn asphalt between gravel, with rain standing in it */
    t=tg;vec3 p=ro+rd*t;float w=pw*t,wz=w/max(-rd.y,1e-4);vec2 q=vec2(p.x,near0(p.z));float lane=fill(abs(p.x)-12.6,w+.15),g=nz(q*vec2(9.,9.),max(w,wz)*9.)*.5+nz(q*vec2(27.,27.),max(w,wz)*27.)*.5,big=nz(q*vec2(.23,.17)+9.,wz*.17)*.6+nz(q*vec2(.71,.55),wz*.55)*.4;
    float pool=smoothstep(.46,.60,nz(q*vec2(.19,.060),wz*.06)*.62+nz(q*vec2(.63,.21)+5.,wz*.21)*.38)*lane;vec3 al=mix(vec3(.085,.080,.072)*(.45+1.1*g),vec3(.042,.043,.047)*(.55+.55*big+.45*g),lane);
    float paint=max(line(abs(p.x)-12.,.17,w+.004),line(mod(p.z+S*.5,S)-S*.5,.17,wz+.004)*fill(abs(p.x)-12.,w)*step(S*.5,p.z))*smoothstep(.25,.62,g*.55+big*.6);al=mix(al,vec3(.50,.49,.45),paint*.85*lane);al*=1.-.45*pool;
    vec2 d=vec2(0.);float calm=1./(1.+wz*3.);if(wz<2.){for(int i=0;i<2;i++){vec2 u=q*(1.3+float(i)*.9)+float(i)*7.3,e=floor(u);float s=hash(e),l=fract(uT*(.8+s*.6)+s*9.);vec2 k=fract(u)-.5-(vec2(hash(e+3.1),hash(e+8.7))-.5)*.5;float r=length(k);d+=normalize(k+1e-4)*sin((r-l*.5)*58.)*exp(-abs(r-l*.5)*24.)*(1.-l);}d*=.030*calm*smoothstep(.075,.018,wz);}
    d+=(vec2(nz(q*vec2(.9,.5)+uT*.35,wz*.6),nz(q*vec2(.8,.6)-uT*.3+4.,wz*.6))-.5)*.006;d=mix(d+(vec2(nz(q*2.3,wz*2.3),nz(q*2.3+3.7,wz*2.3))-.5)*.016*calm,d,pool);
    vec3 n=normalize(vec3(d.x,1.,d.y*.35)),rr=reflect(rd,n);rr.y=max(abs(rr.y),1e-4);rr=normalize(rr);float t2,cs=max(-rd.y,0.),F=mix(.035,1.,pow(1.-cs,5.))*mix(.30,.86,pool)*mix(.35,1.,lane),soft=mix(.055,.008,pool)+.030*smoothstep(.018,.25,wz);
    vec3 s=back(p,rr,false,t2);s=between(p,rr,t2,s,soft,true);c=al*shine(p,vec3(0.,1.,0.))+min(s,vec3(9.))*F;}
  c=between(ro,rd,t,c,0.,false);
  c=tone(c*uOpen);o=vec4(pow(c,vec3(1.087))-.0,1.);}`],
    glass: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR,uC;uniform float uF,uVeil,uFringe,uLean;uniform vec4 uRush;uniform sampler2D uPic;${HALL}${Show.RAIN}
vec3 light(vec2 at){return-log(max(1.-texture(uPic,at).rgb,vec3(.0008)))/1.25;}
void main(){vec2 at=gl_FragCoord.xy/uR,d=(at-.5)*uFringe;vec3 c;
  if(uRush.w>.002){vec2 v=(uRush.xy-(at*2.-1.)*uRush.z)*uRush.w*.5;float l=length(v);v*=min(1.,.22/max(l,1e-4));c=vec3(0.);float j=hash(gl_FragCoord.xy*.73+fract(uT)*7.);for(int i=0;i<14;i++)c+=light(clamp(at-v*((float(i)+j)/14.-.5),vec2(.001),vec2(.999)));c/=14.;}
  else c=uFringe>0.?vec3(light(at-d).r,light(at).g,light(at+d).b):light(at);
  vec2 fp=(at*2.-1.-uC)*vec2(uR.x/uR.y,1.);fp.x+=fp.y*uLean;if(uVeil>0.)c+=uVeil*falling(fp)*(c*.7+vec3(.045,.055,.075));
  c=pow(1.-exp(-c*1.25),vec3(.92));c+=(hash(gl_FragCoord.xy+fract(uT))-.5)*.018;o=vec4(c+vec3(.012,.013,.02),1.);}`],
    /* What the gun in your hands is lit by and mirrors at the range: the lane before you from one wide picture of it, the same lane dimmer behind you, wet ground, and over your head the dark roof of the firing line. One eight-sided map, as the weapon's program wants it. uSoft: how blurred, as an angle. */
    bay: [FLAT, `${HEAD}out vec4 o;uniform sampler2D uPic;uniform float uSize,uWide,uSoft,uOpen;uniform vec3 uTint;
vec3 raw(vec3 c){vec3 y=pow(min(c,vec3(.965)),vec3(2.024)),a=2.43*y-2.51,b=.59*y-.03,k=.14*y;return max((-b-sqrt(max(b*b-4.*a*k,0.)))/(2.*a),0.)/.72/uOpen;}   // back from the film to the light
vec3 seen(vec3 d,float lod){float z=max(abs(d.z),1e-3);vec2 q=d.xy/z*uWide,k=clamp(q,-.96,.96);float out1=max(abs(q.x),abs(q.y));vec3 c=raw(textureLod(uPic,k*.5+.5,lod).rgb)*mix(1.,.45,smoothstep(.96,2.4,out1))*(d.z<0.?.40:1.);
c=mix(c,vec3(.040,.043,.050)+uTint*.012,smoothstep(.42,.60,d.y));return mix(c,vec3(.030,.030,.032)+uTint*.010,smoothstep(-.50,-.74,d.y));}
void main(){vec2 q=((gl_FragCoord.xy/uSize)*1.02-.01)*2.-1.;vec3 d=vec3(q.x,1.-abs(q.x)-abs(q.y),q.y);float t=max(-d.y,0.);d.x+=d.x>=0.?-t:t;d.z+=d.z>=0.?-t:t;d=normalize(d);if(uSoft<=0.){o=vec4(seen(d,0.),1.);return;}
vec3 s=normalize(abs(d.y)>.9?vec3(1.,0.,0.):cross(vec3(0.,1.,0.),d)),u=cross(d,s),c=vec3(0.);float w=0.;for(int i=0;i<32;i++){float f=(float(i)+.5)/32.,a=float(i)*2.39996,r=sqrt(f)*uSoft,k=1.-f*.8;c+=min(seen(normalize(d+(s*cos(a)+u*sin(a))*r),max(0.,log2(uSoft*20.))),vec3(12.))*k;w+=k;}o=vec4(c/w,1.);}`],
    /* The air between you and the steel, for whoever looks through a scope: warm air that trembles, and the swirl a bullet leaves. The gun is drawn over it. */
    stir: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR,uC;uniform vec4 uTrace;uniform vec3 uTail;uniform float uTime,uWarm,uSize,uBlow;uniform sampler2D uPic;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 at=gl_FragCoord.xy/uR,p=(at*2.-1.-uC)*vec2(uR.x/uR.y,1.)/uSize,way=vec2(uR.y/uR.x,1.)*.5*uSize;float air=0.;
  if(uTrace.w>0.){vec2 q=p-uTail.xy,ab=uTrace.xy-uTail.xy;float h=clamp(dot(q,ab)/max(dot(ab,ab),1e-7),0.,1.);vec2 g=q-ab*h;float R1=mix(uTail.z,uTrace.z,h),l=length(g)/R1;air=exp(-l*l*1.3)*uTrace.w*(.2+.8*h);at+=g/max(length(g),1e-5)*sin(l*5.5-uTime*30.)*air*R1*.75*way;}
  at+=uWarm*vec2(noise(vec2(p.x*13.-uBlow,p.y*19.-uTime*3.3))-.5,noise(vec2(p.x*10.+7.-uBlow*.8,p.y*15.-uTime*3.9))-.5)*way;
  o=vec4(texture(uPic,clamp(at,vec2(.002),vec2(.998))).rgb+vec3(.55,.66,.80)*air*.13,1.);}`],
    /* The sight, over the hall as the eye sees it. uSort: 0 a scope, 1 holographic, 2 a red dot in a tube, 3 one in a pistol's window, 4 a rear ring and front post, 5 a notch and post. */
    /* uMag: 0 a scope's cross, 1 a holographic ring seen through a magnifier, 2 a dot seen through one. */
    sight: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR,uC,uMid,uMark;uniform vec4 uLook,uTrace;uniform vec3 uPupil,uHot,uGlow,uTail;uniform float uSort,uTime,uWarm,uSize,uBlow,uLit,uMag,uRetK;uniform sampler2D uPic,uRet;
/* The sight's own pattern, laid out by reticle.js: r for its dark marks, g for its light. a: where, in mils from the aiming point. uRetK: how much of the picture a mil takes up. */
vec2 ret(vec2 a){return texture(uRet,a*vec2(uRetK,-uRetK)+.5).rg;}
float halo(vec2 a){vec2 u=a*vec2(uRetK,-uRetK)+.5;return textureLod(uRet,u,2.).g*.20+textureLod(uRet,u,3.4).g*.28+texture(uRet,u).b*.62;}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 pic(vec2 a){return texture(uPic,clamp(a,vec2(.002),vec2(.998))).rgb;}
vec3 dull(vec2 a,float r){vec3 c=vec3(0.);for(int i=0;i<14;i++){float g=float(i)*2.39996,s=sqrt((float(i)+.5)/14.)*r;c+=pic(a+vec2(cos(g)*uR.y/uR.x,sin(g))*s);}return c/14.;}
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float on(float d,float s){return smoothstep(s,-s,d);}
/* Dark metal, a little out of focus, lit from above and from the neon. d: how far outside it, n: which way it faces. */
vec3 metal(vec2 p,float d,float s){vec2 n=vec2(dFdx(d),dFdy(d));n/=max(length(n),1e-6);float rim=exp(-pow((d+s*1.2)/(s*1.3),2.)),wide=exp(-pow((d+s*3.)/(s*5.),2.));return vec3(.011,.012,.015)+vec3(.020,.022,.027)*(1.+.7*n.y)*(.4+wide)+(uGlow*.14+vec3(.13,.135,.15))*rim*pow(max(n.y,0.),2.)+uGlow*(.13*rim+.05*wide)*abs(n.x);}
void main(){vec2 at=gl_FragCoord.xy/uR,s0=(at*2.-1.-uC)*vec2(uR.x/uR.y,1.),p=s0/uSize,d=p-uMid,e=p-uMark;float px=2./uR.y/uSize,R=uLook.x,mil=uLook.y,r=length(d);vec2 way=vec2(uR.y/uR.x,1.)*.5*uSize,n=d/max(r,1e-4);vec3 c;float air=0.;
  /* A bullet can't be seen, but the air it pushes aside can: it bends what is behind it, a small swirl that climbs, then drops into the steel. */
  if(uTrace.w>0.){vec2 q=p-uTail.xy,ab=uTrace.xy-uTail.xy;float h=clamp(dot(q,ab)/max(dot(ab,ab),1e-7),0.,1.);vec2 g=q-ab*h;float R1=mix(uTail.z,uTrace.z,h),l=length(g)/R1;air=exp(-l*l*1.3)*uTrace.w*(.2+.8*h);at+=g/max(length(g),1e-5)*sin(l*5.5-uTime*30.)*air*R1*.75*way;}
  if(uSort<.5){vec2 l=d/R;float q=length(l);c=dull(at,.17)*.42+uGlow*(.030+.075*smoothstep(.9,1.9,abs(p.x)))*(1.-.5*abs(p.y));float k=(r-R)/(R*.17);
    c=mix(c,vec3(.006,.007,.009)+(uGlow*.26+vec3(.07,.075,.085))*exp(-pow((k-.80)/.13,2.))*pow(max(dot(n,vec2(-.42,.90)),0.),2.5)+vec3(.05)*exp(-pow((k-.10)/.05,2.))*pow(max(dot(n,vec2(.35,-.93)),0.),3.),on(k-1.,.10));
    if(q<1.02){vec2 m=uWarm*vec2(noise(vec2(p.x*13.-uBlow,p.y*19.-uTime*3.3))-.5,noise(vec2(p.x*10.+7.-uBlow*.8,p.y*15.-uTime*3.9))-.5),u=at+(m-d*q*q*.035)*way,g=d*q*q*q*.010*way;vec3 v=uLook.z>.0006?dull(u,uLook.z):vec3(pic(u-g).r,pic(u).g,pic(u+g).b);v*=vec3(1.18,1.24,1.21);
      vec2 a=e/mil,k2=ret(a);float glow2=halo(a)*uLit;if(uMag>.5){float m1=(k2.g*(uMag>1.5?1.45:.35+1.05*noise(gl_FragCoord.xy*.55+floor(uTime*12.)*vec2(3.1,1.7)))+glow2)*(uMag>1.5?uLit:uLit);v=mix(v,uHot,clamp(m1*.85,0.,.92))+uHot*m1*.35;}
      else{v=mix(v,vec3(.012),k2.r*.92);float m1=k2.g*uLit;v=mix(v,uHot,m1*.92)+uHot*(m1*.42+glow2*.5);}
      v*=on(length(l-uPupil.xy)-uPupil.z+.10,.13)*on(q-.955,.05);c=mix(v,c,smoothstep(1.-px/R,1.+px/R,q));}
  }else if(uSort<3.5){float w,b,s=uSort<2.5?.014:.011;
    if(uSort<1.5){vec2 h=vec2(1.26,.90)*R;w=box(d,h,.10*R);b=min(box(d-vec2(0.,.03*R),vec2(1.50,1.11)*R,.20*R),box(d-vec2(0.,-1.75*R),vec2(1.22,.86)*R,.10*R));}
    else if(uSort<2.5){w=r-R;b=min(min(r-R*1.19,box(d-vec2(0.,-1.75*R),vec2(.62,.80)*R,.10*R)),box(d-vec2(1.22*R,-.05*R),vec2(.20,.30)*R,.06*R));}
    else{w=box(d,vec2(1.04,.74)*R,.20*R);b=min(box(d-vec2(0.,-.02*R),vec2(1.20,.90)*R,.30*R),box(d-vec2(0.,-1.95*R),vec2(1.28,1.15)*R,.08*R));}
    float in1=on(w,s*.5);c=pic(at);vec3 g=c*vec3(.86,.95,.98)+uGlow*.012+vec3(.05,.06,.07)*smoothstep(.10,.0,abs(d.x*.5+d.y-.35*R))*.35;vec2 a=e/mil;float m=(ret(a).g*(uSort<1.5?.72+.6*noise(gl_FragCoord.xy*.9):1.5)+halo(a))*uLit;
    g=mix(g,uHot,clamp(m*.85,0.,.92))+uHot*m*.35;g+=vec3(.30)*smoothstep(1.2,1.6,m);c=mix(c,g,in1);float body=on(b,s)*(1.-on(w,s));c=mix(c,metal(d,max(b,-w),s),body);
  }else{c=pic(at);float s=px*1.1;vec3 dark=vec3(.012,.013,.016);
    if(uSort<4.5){vec2 g=vec2(abs(e.x)-.125-max(0.,e.y+.20)*.22,e.y+.17);float ears=box(g,vec2(.013,.20),.010),base=box(e-vec2(0.,-.66),vec2(.17,.30),.03),post=box(e-vec2(0.,-.22),vec2(.0125,.22),.002),f=min(min(ears,base),post);c=mix(c,metal(e,f,.008),on(f,s*1.6));
      float q=length(e-vec2(0.,-.020))-.0062;c+=uHot*(on(q,s)*.9+exp(-max(q,0.)/(px*3.))*.22);float ring=max(R-r,r-R*1.52),rear=min(ring,box(d-vec2(0.,-R*2.05),vec2(R*.62,R*.80),.05));c=mix(c,dark+uGlow*.05*max(n.y,0.),on(rear,.075)*.965);}
    else{float post=box(e-vec2(0.,-.21),vec2(.029,.21),.003);c=mix(c,metal(e,post,.008),on(post,s*1.4));float q=length(e-vec2(0.,-.034))-.0125;c+=uHot*(on(q,s)*.95+exp(-max(q,0.)/(px*4.))*.20);
      float rear=max(box(d-vec2(0.,-.18),vec2(.30,.18),.018),-box(d-vec2(0.,-.045),vec2(.050,.062),.005)),slide=box(d-vec2(0.,-.84),vec2(.37,.52),.05),all=min(rear,slide);c=mix(c,metal(d,all,.018),on(all,.013));for(int i=0;i<2;i++){float z=length(d-vec2(i==0?-.125:.125,-.050))-.015;c+=uHot*(on(z,.010)*.62+exp(-max(z,0.)/.018)*.10);}}
  }
  c+=vec3(.55,.66,.80)*air*.13;o=vec4(c*smoothstep(2.6,.75,length(s0*vec2(.62,1.))),1.);}`],
    /* The aiming game's sights up close, one kind for every kind of gun, at the size they are from behind it. uForm: which kind, how wide, how round, how bright its steel is.
       0 a pistol with a striker, 1 one with a hammer, 2 a revolver, 3 an AK, 4 a lever gun, 5 a peep sight, 6 a shotgun's ghost ring, 7 holographic, 8 a red dot in a tube, 9 one in a pistol's window.
       uAct: the slide's travel, the hammer, the cylinder's turn, the notch's or window's half width. uCase, uBrass: the empty case in the air: where, which way it points, how long, how thick, how blurred, how much of it shows. */
    front: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR,uC,uMid,uMark;uniform vec4 uLook,uForm,uAct,uCase,uBrass;uniform vec3 uHot,uGlow;uniform float uTime,uSize,uFlash,uLit,uRetK,uBare,uShow;uniform sampler2D uPic,uRet;
vec2 ret(vec2 a){return texture(uRet,a*vec2(uRetK,-uRetK)+.5).rg;}
float halo(vec2 a){vec2 u=a*vec2(uRetK,-uRetK)+.5;return textureLod(uRet,u,2.).g*.20+textureLod(uRet,u,3.4).g*.28+texture(uRet,u).b*.62;}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float seg(vec2 p,vec2 a,vec2 b,float r0,float r1){vec2 g=p-a,h=b-a;float t=clamp(dot(g,h)/dot(h,h),0.,1.);return length(g-h*t)-mix(r0,r1,t);}
float melt(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float on(float d,float s){return smoothstep(s,-s,d);}
vec2 out2(float d){vec2 g=vec2(dFdx(d),dFdy(d));return g/max(length(g),1e-6);}
/* Lays a surface over the picture, and works it out only where it shows. G, which way it faces, has to be asked for everywhere. */
#define PUT(D,S,COL) {vec2 G=out2(D);float A=on(D,S);if(A>0.)c=mix(c,COL,A);}
/* Gunmetal: a flat face, a rounded edge where the finish has worn thin, and the hall's tubes in both. d: how far outside it. */
vec3 steel(vec2 q,vec2 g,float d,float bev,float tone){float roll=q.y*2.6+uMid.y*3.+.10*noise(q*vec2(6.,3.)),band=exp(-pow((roll+.42)/.22,2.))+.55*exp(-pow((roll+1.35)/.16,2.))+.35*exp(-pow((q.x*2.2+uMid.x*4.-.16)/.10,2.));float e=smoothstep(-bev,0.,d);vec3 n=normalize(vec3(g*e*e*1.7,1.));float fine=noise(q*vec2(310.,340.)),brush=noise(vec2(q.x*430.,q.y*22.)),wear=exp(-pow((d+bev*.30)/(bev*.26),2.))*(.25+.75*smoothstep(.46,.78,noise(q*vec2(38.,46.)+3.)*.75+fine*.25)),sky=.5+.5*n.y,up=max(n.y,0.);
  vec3 c=mix(vec3(.030,.032,.037),vec3(.190,.196,.208),tone)*(.76+.28*fine+.20*brush)*(.34+1.10*sky*sky);c+=((vec3(.17,.18,.20)+uGlow*.24)*up*up*up*1.5+(uGlow*.17+vec3(.030))*n.x*n.x*(1.+.8*tone))*(.80+.30*fine);c+=(vec3(.046,.050,.058)+uGlow*.050)*(1.+2.*tone)*(1.-e*.6)*(.18+band)*(.62+.32*fine+.26*brush);return (c+(vec3(.085,.088,.095)+uGlow*.03)*wear*(.25+.75*up+.3*abs(n.x)))*(uForm.x>2.5&&uForm.x<6.5?1.8:1.);} /* a rifle's sights are small, far down the barrel and black: a little more light on them */
/* Black gloves, worn soft. */
vec3 glove(vec2 q,vec2 g,float d,float bev){float e=smoothstep(-bev,0.,d),z=sqrt(max(1.-e*e,0.));float fold=noise(q*vec2(34.,21.)+4.)*.55+noise(q*vec2(88.,60.))*.30+noise(q*230.)*.15;vec2 t=vec2(noise(q*vec2(34.,21.)+4.6)-noise(q*vec2(34.,21.)+3.4),noise(q*vec2(34.,21.)+vec2(4.,4.7))-noise(q*vec2(34.,21.)+vec2(4.,3.3)));vec3 n=normalize(vec3(g*e+t*.35,z+.25));
  vec3 c=vec3(.0135,.0135,.016)*(.35+1.1*fold)*(.35+1.0*(.5+.5*n.y));c+=(vec3(.030,.031,.036)+uGlow*.050)*pow(max(n.y,0.),2.)*(.35+.9*fold);c+=uGlow*pow(abs(n.x),2.5)*.085*(.4+.8*fold);return c;}
/* What is seen through the glass: a little darker and greener, with its coating's sheen, and the dot, or the ring and dot. w: how far outside the window. */
vec3 glass(vec3 c,vec2 d,vec2 e,float w,float R,float px,bool ring0){float mil=uLook.y;vec3 g=c*vec3(.84,.94,.98)+uGlow*.010;float x=d.x*.62+d.y*.9,sheen=smoothstep(.30*R,.0,abs(x-.52*R-uMid.x*2.))*.55+smoothstep(.10*R,.0,abs(x-.20*R-uMid.x*2.6))*.25;g+=(vec3(.018,.024,.030)+uGlow*.030)*sheen;g+=vec3(.05,.03,.09)*smoothstep(-.06*R,.0,w)*.5;vec2 a=e/mil;float m=(ret(a).g*(ring0?.58+.85*noise(gl_FragCoord.xy*.55+floor(uTime*12.)*vec2(3.1,1.7)):1.5)+halo(a))*uLit;
  g=mix(g,uHot,clamp(m*.85,0.,.92))+uHot*m*.35;return g+vec3(.30)*smoothstep(1.2,1.6,m);}
void main(){vec2 at=gl_FragCoord.xy/uR,s0=(at*2.-1.-uC)*vec2(uR.x/uR.y,1.),p=s0/uSize,d=p-uMid,e=p-uMark;float px=2./uR.y/uSize,mil=uLook.y,W=uForm.y,tone=uForm.w,s=max(px*1.2,.0022);vec3 c=texture(uPic,at).rgb;
  if(uForm.x<2.5){ /* handguns */
    bool lens=uLook.x>0.;float back=uAct.x;vec2 q=d/(1.+.085*back),f=e/(1.+.062*back);float post=box(f-vec2(0.,-.20),vec2(uForm.x>1.5?.0225:.0235,.20),.0015);if(!lens)PUT(post,s,steel(f,G,post,.005,0.)*.9)float bead=length(f-vec2(0.,-.029))-.0108;if(!lens){c=mix(c,vec3(.010),on(bead-.0035,s)*.8);c+=uHot*(on(bead,s)*.86+exp(-max(bead,0.)/(px*4.+.004))*.13);}
    float soft=.0052;
    /* the hands, behind the gun's frame and beside it */
    {float a=seg(q,vec2(-.33,-.93),vec2(-.34,-1.35),.125,.15);float arm=min(seg(q,vec2(-.36,-1.38),vec2(-.72,-2.5),.155,.21),seg(q,vec2(.17,-1.34),vec2(.52,-2.5),.155,.21));if(uBare<.5){PUT(arm,.016,glove(q*.6,G,arm,.14)*.8)}if(uBare<.5){PUT(a,.013,glove(q,G,a,.11))}}
    if(uForm.x<1.5){
      float top=lens?-uLook.x*.93:-.100,H=.265,rr=mix(.016,W*.86,uForm.z),slide=box(q-vec2(0.,top-H),vec2(W,H),rr);if(uForm.z<.3)slide=max(slide,(abs(q.x)-W+q.y-top)*.7071+.030);slide+=.0016*sin(q.y*215.)*smoothstep(-.15,-.19,q.y)*smoothstep(W*.8,W,abs(q.x));
      float tang=box(q-vec2(0.,-.66),vec2(W*.80,.17),.06),web=melt(length((q-vec2(.015,-.93))/vec2(1.12,1.))-.215,seg(q,vec2(.18,-.86),vec2(.21,-1.25),.115,.15),.10);PUT(tang,.010,steel(q,G,tang,.05,0.)*.55)if(uBare<.5){PUT(web,.012,glove(q,G,web,.12))}
      vec2 r=vec2(q.x/(1.-q.y*1.2),q.y);float sight=max(box(r-vec2(0.,-.056),vec2(.118,.056),.007),-box(r-vec2(0.,-.012),vec2(uAct.w,.044),.003));
      float pin=length(q-vec2(0.,top-.075))-.0125,seen=on(slide,soft);vec2 Gs=out2(slide),Gp=out2(pin);if(seen>0.){vec3 m=steel(q,Gs,slide,.020,tone);float plate2=box(q-vec2(0.,top-H*.98),vec2(W*.50,H*.66),.030),line=on(abs(plate2)-.0014,.0022),under=on(abs(plate2-.0035)-.0010,.0022)*smoothstep(0.,-.3,q.y-top);
      if(uForm.x<.5){m*=1.-.80*line;m+=(vec3(.035)+uGlow*.03)*under;float tab=box(q-vec2(0.,top-H*1.52),vec2(W*.30,.016),.006);m*=1.-.55*on(abs(tab)-.0016,.0022);m=mix(m,m*.80,on(plate2,.002)*.6);}
      else{float slot=box(q-vec2(0.,top-.19),vec2(.050,.165),.020);m=mix(m,vec3(.0035,.0036,.0045),on(slot,.004)*.93);if(pin<.004)m=mix(m,steel(q,Gp,pin,.007,.35),on(pin,.003));}
      c=mix(c,m,seen);}

      if(!lens){c=mix(c,vec3(.004),on(max(sight-.010,q.y+.09),.010)*on(slide,.004)*.55);PUT(sight,soft,steel(q,G,sight,.008,0.))for(int i=0;i<2;i++){float z=length(r-vec2(i==0?-.074:.074,-.036))-.0112;c=mix(c,vec3(.006),on(z-.003,soft)*.7);c+=uHot*(on(z,soft)*.60+exp(-max(z,0.)/.010)*.07);}}
      if(uForm.x>.5){vec2 h=q-vec2(0.,mix(-.315,-.375,back));float ring=abs(length(h*vec2(1.,.92))-.036)-.0125,stem=box(h-vec2(0.,-.115),vec2(.022,.085),.008),ham=melt(ring,stem,.02);c=mix(c,vec3(.002),on(ham-.012,.016)*.6);PUT(ham,.0085,steel(h,G,ham,.012,max(tone,.12))*1.1)}
      float thumb=seg(q,vec2(.03,-.80),vec2(-.205,-.735),.066,.052),low=seg(q,vec2(-.33,-.98),vec2(-.232,-.80),.075,.055);if(uBare<.5){c=mix(c,vec3(.002),on(low-.012,.02)*.5);PUT(low,.012,glove(q,G,low,.07))}if(uBare<.5){c=mix(c,vec3(.002),on(thumb-.012,.02)*.5);PUT(thumb,.012,glove(q+.3,G,thumb,.06))}
    }else{
      vec2 m0=vec2(0.,lens?-.62:-.545);float R=W,ring=length(q-m0)-R;vec2 Gc=out2(ring);if(ring<.0065&&ring>-R*.42){float ang=atan(q.y-m0.y,q.x-m0.x)+uAct.z,n6=uForm.z,no=abs(fract(ang/6.2832*n6)-.5),notch=on(length(vec2(no*6.2832/n6*R,length(q-m0)-R*.955))-.018,.004);c=mix(c,steel(q-m0,Gc,ring,.055,tone)*(1.-.7*notch),on(ring,.0065));}float shield=melt(box(q-vec2(0.,-.62),vec2(R*.80,R*.86),R*.52),box(q-vec2(0.,-.24),vec2(.090,.18),.030),.11);c=mix(c,vec3(.002),on(shield-.008,.014)*.7);PUT(shield,.0075,steel(q,G,shield,.045,tone)*.92)
      float web=melt(length((q-vec2(.02,-1.20))/vec2(1.15,1.))-.22,seg(q,vec2(.19,-1.10),vec2(.23,-1.45),.12,.15),.10);if(uBare<.5){PUT(web,.012,glove(q,G,web,.12))}
      if(!lens){float sight=max(box(q-vec2(0.,-.036),vec2(.082,.036),.005),-box(q-vec2(0.,-.008),vec2(uAct.w,.034),.003));c=mix(c,vec3(.003),on(sight-.006,.010)*.6);PUT(sight,soft,steel(q,G,sight,.007,0.))}
      vec2 h=q-vec2(0.,mix(-.345,-.205,uAct.y));float spur=box(h-vec2(0.,.020*cos(h.x*22.)-.012),vec2(.047,.021),.012),stem=box(h-vec2(0.,-.13),vec2(.023,.12),.008),ham=melt(spur,stem,.02);c=mix(c,vec3(.002),on(ham-.012,.016)*.6);PUT(ham,.0085,steel(h,G,ham,.013,tone*.8+.06)*1.1*(1.-.45*on(spur,.004)*step(.5,fract(h.y*115.))));
      float thumb=seg(q,vec2(.05,-1.02),vec2(-.24,-.93),.070,.055);if(uBare<.5){PUT(thumb,.012,glove(q+.3,G,thumb,.06))}
    }
    if(lens){float R=uLook.x,w=box(q-vec2(0.,.02*R),vec2(1.0,.72)*R,.24*R),b=box(q,vec2(1.16,.88)*R,.34*R),foot=box(q-vec2(0.,-.84*R),vec2(1.10,.20)*R,.05*R),body=min(b,foot);vec2 Gw=out2(w),Gb=out2(body);c=mix(c,vec3(.002),on(foot-.006,.010)*.6);if(w<.0035)c=mix(c,glass(texture(uPic,at).rgb,q,e,w,R,px,false),1.);if(body<.0055&&w>-.0035)c=mix(c,steel(q,Gb,body,.060*R,0.)+(vec3(.05)+uGlow*.16)*exp(-pow((w-.004)/.005,2.))*pow(max(dot(-Gw,vec2(.2,.98)),0.),2.),on(body,.0055)*(1.-on(w,.0035)));}
  }else if(uForm.x<4.5){ /* open sights on a rifle */
    bool ak=uForm.x<3.5;
    if(ak){vec2 g=e-vec2(0.,-.022);float r=length(g),a=abs(atan(g.x,g.y)),ears=max(abs(r-.112)-.0105,.50-a);ears=max(ears,-(e.y+.135));float base=box(e-vec2(0.,-.24),vec2(.060,.115),.012),legs=max(abs(abs(e.x)-(.112+min(0.,e.y+.05)*.35))-.0105,max(e.y+.022,-.20-e.y)),post=box(e-vec2(0.,-.085),vec2(.0125,.085),.0035),f=min(min(max(ears,-(e.y+.022)),legs),base);PUT(f,s*1.2,steel(e,G,f,.008,0.))PUT(post,s,steel(e,G,post,.006,0.)*1.05)if(uHot.r+uHot.g+uHot.b>0.){float bead=length(e-vec2(0.,-.014))-.0068;c+=uHot*(on(bead,s)*.75+exp(-max(bead,0.)/(px*4.+.003))*.10);}}
    else{float blade=max(box(e-vec2(0.,-.10),vec2(.0065,.10),.002),e.y+.012),bead=length(e-vec2(0.,-.0118))-.0118,ramp=box(e-vec2(0.,-.24),vec2(.030,.13),.010);PUT(ramp,s*1.3,steel(e,G,ramp,.012,0.))PUT(blade,s,steel(e,G,blade,.003,0.))vec2 b=e-vec2(0.,-.0118);vec3 gold=uHot*(.20+.75*smoothstep(.013,-.004,length(b-vec2(-.003,.0045))))+vec3(.4)*smoothstep(.004,.001,length(b-vec2(-.0035,.005)));c=mix(c,gold,on(bead,s));}
    /* the back sight, out of focus, and what is under your cheek, more so */
    float leaf;if(ak){vec2 r=vec2(d.x/(1.-d.y*.5),d.y);leaf=max(box(r-vec2(0.,-.075),vec2(W,.075),.010),-min(box(r-vec2(0.,-.006),vec2(uAct.w,.026),.004),length(r-vec2(0.,-.030))-uAct.w));}
    else{leaf=max(box(d-vec2(0.,-.052),vec2(W,.092),.026),-min(length(d-vec2(0.,.076))-.092,max(box(d-vec2(0.,-.010),vec2(uAct.w,.022),.004),-(d.y+.04))));leaf=max(leaf,-(length(d-vec2(0.,-.028))-uAct.w));}
    float block=ak?min(box(d-vec2(0.,-.265),vec2(W*1.16,.135),.030),box(d-vec2(0.,-.80),vec2(W*1.55,.46),.10)):min(length(d-vec2(0.,-.375))-.245,box(d-vec2(0.,-.72),vec2(.245,.36),.02));PUT(block,.013,steel(d,G,block,ak?.03:.10,0.)*.85)c=mix(c,vec3(.003),on(leaf-.004,.014)*.35);PUT(leaf,.0088,steel(d,G,leaf,.012,0.))
    float cover=ak?length((d-vec2(0.,-1.42))/vec2(1.,1.28))-.60:box(d-vec2(0.,-1.02),vec2(.40,.42),.20);PUT(cover,.034,steel(d*.5,G,cover,.16,0.)*.85*(ak?.82+.18*smoothstep(-.4,.4,sin(d.y*60.)):1.));if(!ak){vec2 h=d-vec2(0.,mix(-.60,-.50,uAct.y));float ham=melt(box(h,vec2(.050,.024),.016),box(h-vec2(0.,-.12),vec2(.026,.11),.01),.03);PUT(ham,.020,steel(h,G,ham,.02,.05))}
  }else if(uForm.x<6.5){ /* a ring to look through, and a post */
    bool shot=uForm.x>5.5;float ears,base,post;
    if(shot){post=box(vec2(e.x/(1.-min(e.y+.03,0.)*.6),e.y+.10),vec2(.0145,.10),.002);ears=max(abs(abs(e.x)-.082+max(0.,-e.y-.05)*.10)-.0085,max(e.y+.030,-.24-e.y));base=box(e-vec2(0.,-.27),vec2(.088,.085),.02);}
    else{vec2 g=vec2(abs(e.x)-.112-max(0.,e.y+.15)*.20,e.y+.125);ears=box(g,vec2(.0105,.135),.008);base=box(e-vec2(0.,-.42),vec2(.135,.17),.030);post=box(e-vec2(0.,-.15),vec2(.0118,.15),.0025);}
    float f=min(ears,base);PUT(f,s*1.2,steel(e,G,f,.008,0.))PUT(post,s,steel(e,G,post,.005,0.)*1.05)float q=length(e-vec2(0.,shot?-.020:-.015))-(shot?.0105:.0060);c+=uHot*(on(q,s)*.82+exp(-max(q,0.)/(px*4.+.003))*.12);
    float r=length(d);vec2 n=d/max(r,1e-4);
    if(shot){float ring=abs(r-.118)-.024,foot=box(d-vec2(0.,-.29),vec2(.125,.155),.03),wing=box(vec2(abs(d.x)-.192,d.y+.10),vec2(.013,.165),.010),low=box(d-vec2(0.,-.42),vec2(.225,.11),.03),all=min(min(ring,max(foot,-(r-.10))),min(wing,low));PUT(all,.0165,steel(d,G,all,.020,0.))float rec=box(d-vec2(0.,-1.12),vec2(.42,.52),.20);PUT(rec,.040,steel(d*.5,G,rec,.16,0.)*.8)}
    else{float R=uLook.x,ring=max(R-r,r-R*1.46),foot=box(d-vec2(0.,-R*2.05),vec2(R*.50,R*.80),.05),all=min(ring,foot);c=mix(c,vec3(.0075,.008,.0095)+(vec3(.016)+uGlow*.050)*pow(max(n.y,0.),1.5)*step(r,R*1.6)+uGlow*.020*abs(n.x),on(all,.115)*.94);}
  }else{ /* glass with a light in it */
    float w,b,b2,R=uLook.x,soft=uForm.x<7.5?.0155:.013;
    if(uForm.x<7.5){w=box(d,vec2(1.26,.90)*R,.10*R);b=box(d-vec2(0.,.02*R),vec2(1.48,1.12)*R,.24*R);b2=min(box(d-vec2(0.,-1.92*R),vec2(1.20,.86)*R,.12*R),box(d-vec2(-1.36*R,-1.50*R),vec2(.12,.20)*R,.05*R));}
    else{float r=length(d);w=r-R;b=r-R*1.17;b2=min(box(d-vec2(0.,-1.92*R),vec2(.52,.82)*R,.10*R),melt(box(d-vec2(1.25*R,.02*R),vec2(.13,.26)*R,.07*R),box(d-vec2(1.14*R,.02*R),vec2(.12,.17)*R,.03*R),.05));}
    PUT(b2,soft,steel(d,G,b2,.05*R+.012,0.)*.85)vec2 Gb=out2(b),Gw=out2(w);float inside=on(w,soft*.55);if(b<soft&&inside<1.)c=mix(c,steel(d,Gb,b,(uForm.x>7.5?.15:.10)*R,0.)+(vec3(.05)+uGlow*.16)*exp(-pow((w-.010)/.011,2.))*pow(max(dot(-Gw,vec2(.2,.98)),0.),2.),on(b,soft));if(inside>0.)c=mix(c,glass(texture(uPic,at).rgb,d,e,w,R,px,uForm.x<7.5),inside);
  }
  /* the empty case, turning over as it goes */
  if(uBrass.z>0.){vec2 a=vec2(cos(uCase.z),sin(uCase.z)),g=p-uCase.xy,l=vec2(dot(g,a),dot(g,vec2(-a.y,a.x)));float L=uCase.w,h=uBrass.x,neck=uBrass.w,hh=h*mix(1.,.72,smoothstep(L*.35,L*.62,l.x)*max(neck,0.)),b=box(l,vec2(L,hh),h*.16),u=l.y*sign(a.x+1e-4)/hh,rim=smoothstep(.06,.0,abs(l.x+L*.90)/L)*.55;vec3 br=vec3(.30,.175,.045)*(.35+.65*smoothstep(-1.,.6,u))+vec3(1.,.80,.42)*(exp(-pow((u-.42)/.20,2.))*.95+exp(-pow((u+.55)/.14,2.))*.18)+uGlow*.22*exp(-pow((u+.15)/.4,2.));if(neck<0.)br=mix(br,vec3(.42,.020,.018)*(.35+.65*smoothstep(-1.,.6,u))+vec3(.35,.20,.18)*exp(-pow((u-.45)/.16,2.)),smoothstep(-.62,-.58,l.x/L));br*=1.-rim;br=mix(br,vec3(.02,.012,.006),smoothstep(L*.90,L*.97,l.x)*.8);c=mix(c,br,on(b,uBrass.y)*uBrass.z);}
  c+=vec3(1.,.62,.30)*uFlash*exp(-dot(p-uMark,p-uMark)*3.)*.05;c*=smoothstep(2.6,.75,length(s0*vec2(.62,1.)));o=vec4(uShow<1.?mix(texture(uPic,at).rgb,c,uShow):c,1.);}`],
    /* The bullet, cut on a lathe, with the barrel's rifling pressed into it. uGone: how far it has run into the steel. Past the steel's face its metal has nowhere to go but out. */
    slug: [`#version 300 es
layout(location=0)in vec4 a;layout(location=1)in vec2 b;uniform mat4 uP;uniform vec3 uTip,uBody;uniform float uGone,uFlip;out vec3 vP,vN;out vec4 vQ;out float vR;
void main(){float D=uBody.x,z=(a.x-uBody.y)*D,r=a.y*D,far=z+uGone,t=b.x,past=0.;vec2 n=a.wz;
  if(uGone>0.){float full=smoothstep(0.,D*.7,uGone);r*=1.+.42*full*exp(-max(-far,0.)/(D*.34));
    if(far>0.){float w=min(far,uGone),lobe=.86+.12*sin(t*7.+1.)+.07*sin(t*13.+4.),wide=D*1.9;r=(r*1.25+wide*(1.-exp(-w/(D*1.3)))*lobe)*1.;z=-uGone-D*(.16*exp(-w/(D*.5))+.035+.05*(.5+.5*sin(t*9.+w/D*2.)));n=normalize(vec2(.55,-.85));past=1.;}else past=smoothstep(-D*.9,0.,far)*full*.98;}
  float c=cos(t),s=sin(t);vP=uTip+vec3(c*r,s*r,z+uGone);vN=vec3(c*n.x,s*n.x,n.y);vQ=vec4(a.x,t,b.y,past);vR=r/D;vec3 q=vP;if(uFlip>0.)q.y=-2.-q.y;gl_Position=uP*vec4(q,1.);}`,
    `${HEAD}in vec3 vP,vN;in vec4 vQ;in float vR;out vec4 o;uniform float uTear;uniform vec3 uBody;uniform vec4 uMake;uniform vec3 uPlastic;uniform float uSpin,uBlur,uHeat,uFlip;${HALL}
void main(){if(vQ.w>.99&&uTear>0.){float k=noise(vec2(vQ.y*5.,3.))*.6+noise(vec2(vQ.y*17.,vR*2.))*.4;if(vR>mix(4.,.55+1.5*k,uTear))discard;}float x=vQ.x,th=vQ.y,mat=floor(vQ.z+.5),e=uBody.z,bear=smoothstep(uMake.y-.02,uMake.y+.05,x)*smoothstep(uMake.x+.10,uMake.x-.02,x);vec3 N=normalize(vN),V=normalize(uEye-vP),T=vec3(-sin(th),cos(th),0.);
  /* th is where on the hall's side this is; body turns with the bullet */
  float body=th-uSpin,turn=body/6.2832*6.-x*.2,g=abs(fract(turn)-.5)*2.,fw=min(fwidth(g),.2),edge=(smoothstep(.29-fw,.37,g)-smoothstep(.37,.45+fw,g))*.075/(.075+fw),in1=1.-smoothstep(.33-fw,.41+fw,g),sharp=bear*(1.-uBlur)*(1.-e);
  N=normalize(N+T*sign(fract(turn)-.5)*edge*sharp*.9);float fine=noise(vec2(body*46.-x*9.,x*2.6+body)),drag=noise(vec2(body*130.-x*26.,x*1.2));
  float ro=.17+.12*fine+in1*sharp*.10;vec3 al=vec3(0.),f0=mix(vec3(.98,.62,.40),vec3(.95,.52,.34),uMake.w);f0*=mix(1.,.46,in1*sharp)*(1.-.45*max(edge,0.)*sharp)*(.80+.28*drag*mix(.4,1.,bear));f0=mix(f0,f0*vec3(.62,.5,.46),smoothstep(.55,0.,x)*.55*(.6+.6*fine));
  if(uMake.z>0.){float r=smoothstep(.085,.05,abs(x-uMake.z)),kn=step(.5,fract(body/6.2832*34.));f0*=1.-r*(.35+.35*kn*(1.-uBlur));ro+=r*.2;}
  float ao=1.;
  if(e>.5){/* a slug: soft lead, with ribs that lean */float rib=abs(fract(body/6.2832*12.+x*.42)-.5)*2.,k=smoothstep(.25,.45,rib)*bear;N=normalize(N+T*sign(fract(body/6.2832*12.+x*.42)-.5)*(1.-abs(rib-.35)*3.)*step(abs(rib-.35),.33)*bear*(1.-uBlur)*.8);f0=vec3(.40,.41,.44)*mix(.6,1.,mix(k,.6,uBlur));ro=.42+.15*fine;al=vec3(.05);}
  if(mat>.5&&mat<1.5){al=uPlastic;f0=vec3(.045);ro=.24;}else if(mat>1.5&&mat<2.5){f0=vec3(.36,.37,.40)*(.8+.3*fine);al=vec3(.05,.05,.055);ro=.46;}else if(mat>2.5){f0*=.22;ao=.35;ro=.5;}
  if(!gl_FrontFacing&&dot(N,V)<0.)N=-N;vec3 c=surface(vP,N,V,al,f0,ro,ao);if(mat>.5&&mat<1.5)c+=uPlastic*pow(1.-max(dot(N,V),0.),2.)*.5*uLamp;
  float heat=uHeat*exp(-x*2.6);if(vQ.w>0.){float crease=noise(vec2(th*9.,vR*5.))*.6+noise(vec2(th*31.,vR*11.))*.4;c*=mix(1.,.55+.85*crease,vQ.w);c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.80,.84,.92),smoothstep(.98,1.,vQ.w)*smoothstep(.38,.62,crease));heat=max(heat,smoothstep(.6,1.,vQ.w)*(.10+.22*crease)*(uLab>0.?.8:1.));}c+=mix(vec3(1.,.16,.02),vec3(1.,.72,.34),clamp(heat,0.,1.))*heat*heat*2.6;
  o=vec4(develop(c),1.);}`],
    /* The plate, its chains and bolts. */
    plate: [`#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec4 n;uniform mat4 uP;uniform vec3 uAt,uSwing;uniform float uHang;uniform float uFlip;out vec3 vP,vN,vL;flat out float vM;
void main(){vec3 q=p,m=n.xyz;vM=n.w;float a=uSwing.z,c=cos(a),s=sin(a);if(n.w!=1.||p.y<uHang){q.y-=uHang;q=vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c);m=vec3(m.x,m.y*c-m.z*s,m.y*s+m.z*c);q.y+=uHang;}a=uSwing.x;c=cos(a);s=sin(a);const float Y=1.7;q.y-=Y;q=vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c);m=vec3(m.x,m.y*c-m.z*s,m.y*s+m.z*c);q.y+=Y;a=uSwing.y;c=cos(a);s=sin(a);q=vec3(q.x*c+q.z*s,q.y,q.z*c-q.x*s);m=vec3(m.x*c+m.z*s,m.y,m.z*c-m.x*s);
  vL=p;vP=q+uAt;vN=m;q=vP;if(uFlip>0.)q.y=-2.-q.y;gl_Position=uP*vec4(q,1.);}`,
    `${HEAD}in vec3 vP,vN,vL;flat in float vM;out vec4 o;uniform vec4 uHit,uMarks[12];uniform vec2 uHitAt;uniform float uFade,uMany,uSpot,uOpen;${HALL}${Show.toneGLSL}${YARD}
/* What a bullet leaves on hard steel: no hole. A bright, bare patch, and a grey splash of lead thrown out from it in rays. */
vec2 splash(vec2 p,float R,float seed){float r=length(p),a=atan(p.y,p.x);if(r>R*7.)return vec2(0.);float ray=noise(vec2(a*6.4+seed,seed))*.5+noise(vec2(a*21.+seed*3.,seed))*.5,edge=R*(.75+1.5*ray*ray),fine=noise(vec2(a*44.+seed,r/R*3.));return vec2(smoothstep(edge,edge*.55,r+(fine-.5)*R*.5),smoothstep(R*(2.+5.*ray*ray),R*.4,r)*(.35+.65*fine));}
void main(){vec3 N=normalize(vN),V=normalize(uEye-vP),al=vec3(.03),f0=vec3(.46,.47,.50);float ro=.42,ao=1.,hot=0.;vec2 p=vL.xy,at0=p-uHitAt;float r=length(at0),n1=noise(p*7.+4.),n2=noise(p*31.),n3=noise(p*133.),n4=noise(p*410.);if(uSpot>0.){float f=max(fwidth(p.x),fwidth(p.y));n2=mix(n2,.5,smoothstep(.45,1.1,f*31.));n3=mix(n3,.5,smoothstep(.35,.95,f*133.));n4=mix(n4,.5,smoothstep(.35,.95,f*410.));}
  if(vM<.5){ /* old white paint over hard steel, shot at before */
    float run2=noise(vec2(p.x*46.,p.y*2.2)),worn=n1*.38+n2*.34+n3*.28+.10*smoothstep(-.35,-.66,p.y),soft=.022+fwidth(worn)*.9,chip=smoothstep(.655-soft,.655+soft,worn),dirt=n1*.5+run2*.35+n2*.15;vec3 coat=vec3(.36,.355,.335)*(.66+.55*dirt);
    vec2 old=vec2(0.);for(int i=0;i<9;i++){float s=float(i)*1.7+2.;vec2 at=vec2(hash(vec2(s,1.3))-.5,hash(vec2(s,7.1))-.5)*vec2(.62,.80)+vec2(0.,.04);if(length(at)<.13)at+=normalize(at+.01)*.16;old=max(old,splash(p-at,.0085+.006*hash(vec2(s,3.)),s)*vec2(1.,.75));}
    float zone=smoothstep(.0045,.002,abs(max(abs(p.x)-.15,abs(p.y-.02)-.24)-.0));coat*=1.-.55*zone*(.5+.5*n3);coat=mix(coat,vec3(.075,.076,.08)*(.7+.6*n3),old.y*.72);float bare=max(chip,old.x);vec3 rust=mix(vec3(.105,.044,.020),vec3(.050,.026,.016),n3)*(.7+.6*n2),steel=vec3(.40,.40,.42)*(.65+.5*n3);
    vec3 under=mix(rust,vec3(.03),old.x);float shine=mix(.12*n2,1.,old.x);coat=mix(coat,rust*1.3,.55*smoothstep(.62,.85,run2)*smoothstep(.45,.7,n1));vec2 slope=vec2(noise(p*133.+vec2(.6,0.))-n3,noise(p*133.+vec2(0.,.6))-n3)*.34+vec2(n4-.5,noise(p*410.+5.)-.5)*.16;if(uSpot>0.){float f=max(fwidth(p.x),fwidth(p.y));slope*=smoothstep(.95,.35,f*133.);}
    ro=mix(.46+.22*n2,mix(.72,.30+.2*n3,shine),bare);
    if(uSpot>0.){float q=length(p+(vec2(n3,n2)-.5)*.004),soft2=.0016+fwidth(q),worn2=.72+.28*smoothstep(.62,.40,worn);vec3 dot2=mix(vec3(.93,.16,.015),vec3(.020),smoothstep(.0225+soft2,.0225-soft2,q));coat=mix(coat,vec3(.62,.61,.58)*(.8+.3*dirt),smoothstep(.128+soft2,.128-soft2,q)*worn2*uSpot);coat=mix(coat,dot2*(.82+.30*dirt),smoothstep(.104+soft2,.104-soft2,q)*worn2*uSpot);}
    for(int i=0;i<12;i++){if(float(i)>=uMany)break;vec4 m=uMarks[i];vec2 q=p-m.xy;float l=length(q);if(l>m.z*7.)continue;vec2 h=splash(q,m.z,m.w),w2=q/max(l,1e-4);float a=atan(q.y,q.x);coat=mix(coat,vec3(.06,.061,.066)*(.7+.6*n3),h.y*.92);under=mix(under,vec3(.21,.21,.22)*(.6+.8*n3),h.x);shine=mix(shine,.42,h.x);bare=max(bare,h.x);ro=mix(ro,.36+.26*n3,h.x);
      slope+=w2*(exp(-l*l/(m.z*m.z*.42))*.55*smoothstep(0.,m.z*.5,l)-smoothstep(m.z*.55,m.z*.8,l)*smoothstep(m.z*1.25,m.z*.9,l)*.8)+w2.yx*vec2(-1.,1.)*(noise(vec2(a*21.,l/m.z*2.))-.5)*h.x*1.1;}
    if(uHit.x>0.){vec2 h=splash(at0,uHit.y,5.3+uHitAt.x*31.)*uHit.x;coat=mix(coat,vec3(.06,.061,.066)*(.7+.6*n3),h.y*.92);under=mix(under,vec3(.21,.21,.22)*(.6+.8*n3),h.x);shine=mix(shine,.42,h.x);bare=max(bare,h.x);ro=mix(ro,.36+.26*n3,h.x);
      float R=uHit.y,dish=exp(-r*r/(R*R*.42)),a=atan(at0.y,at0.x);vec2 way=at0/max(r,1e-4);slope+=way*(dish*.55*smoothstep(0.,R*.5,r)-smoothstep(R*.55,R*.8,r)*smoothstep(R*1.25,R*.9,r)*.8)+way.yx*vec2(-1.,1.)*(noise(vec2(a*21.,r/R*2.))-.5)*h.x*1.1;hot=exp(-r*r/(R*R*1.5))*uHit.z*(.6+.6*n3);
      float w=uHit.w*2.6-r;slope+=way*sin(w*58.)*exp(-abs(w)*4.)*exp(-uHit.w*3.)*.42*step(.0005,uHit.w);}
    al=mix(coat,under,bare);f0=mix(vec3(.035),steel*shine,bare);float bead=smoothstep(.60,.70,noise(p*88.+vec2(3.,uT*.03)))*smoothstep(.3,.6,noise(p*9.+8.));slope+=vec2(noise(p*88.+vec2(3.7,uT*.03))-.5,noise(p*88.+vec2(3.,.7+uT*.03))-.5)*bead*1.5;ro=mix(ro,.10,bead*.8);vec3 X=normalize(cross(vec3(0.,1.,0.),N)),Y=cross(N,X);N=normalize(N+X*slope.x*sign(dot(X,vec3(1.,0.,0.)))+Y*slope.y);}
  else if(vM<1.5){float g=noise(vL.xy*140.);al=vec3(.03);f0=vec3(.36,.37,.40)*(.6+.6*g);ro=.30+.25*g;} /* chain and bolts */
  else{al=vec3(.085,.045,.026)*(.6+.8*n2);f0=vec3(.16,.14,.13)*(.5+n3);ro=.58;} /* the cut edge */
  vec3 c;if(uSpot>0.){c=yard(vP,N,V,al,f0,ro)+mix(vec3(1.,.12,.01),vec3(1.,.8,.45),clamp(hot,0.,1.))*hot*hot*3.4;o=vec4(tone(c*uOpen)+.012,1.)*uFade;return;}c=surface(vP,N,V,al,f0,ro,ao)*(uLab>0.?.42:1.);c+=mix(vec3(1.,.12,.01),vec3(1.,.8,.45),clamp(hot,0.,1.))*hot*hot*(uLab>0.?1.5:3.4);o=vec4(develop(c),1.)*uFade;}`],
    /* A shock wave: thin, denser air, seen where you look along it. It bends what is behind it. */
    shock: [`#version 300 es
layout(location=0)in vec2 p;uniform mat4 uP;uniform vec4 uA;uniform vec4 uB;uniform int uBall;out vec3 vP,vN;out float vS;
void main(){float t=p.y,c=cos(t),s=sin(t);if(uBall>0){float a=p.x*3.1416;vN=vec3(sin(a)*c,sin(a)*s,cos(a));vP=uA.xyz+vN*uB.x;vS=0.;}
  else{float x=p.x*p.x*uB.y,k=uB.x,h=uB.z,q=sqrt(x*x+2.*x*h),r=uA.w+k*q,d=k*(x+h)/max(q,1e-4);vN=normalize(vec3(c,s,d));vP=vec3(uA.x+c*r,uA.y+s*r,uA.z-x);vS=p.x;}gl_Position=uP*vec4(vP,1.);}`,
    `${HEAD}in vec3 vP,vN;in float vS;out vec4 o;uniform vec4 uB;uniform vec2 uR;uniform vec3 uRight,uUp;uniform float uFade;uniform sampler2D uPic;${HALL}
void main(){vec3 N=normalize(vN),V=normalize(uEye-vP);float v=abs(dot(N,V)),limb=clamp(.05/(v+.045)-.09,0.,1.),fall=pow(1.-vS,1.6),k=limb*fall*uB.w*uFade*(.82+.36*noise(vec2(atan(N.y,N.x)*5.,vS*9.-uT*3.)));if(k<.004)discard;
  vec2 dir=vec2(dot(N,uRight),dot(N,uUp));vec3 s=texture(uPic,clamp(gl_FragCoord.xy/uR+dir*k*.055,vec2(.002),vec2(.998))).rgb;vec3 c=finish(s)*(1.+k*.5)+(vec3(.72,.86,1.)*.55+uAcc*.45)*k*k*.62+vec3(.05,.06,.08)*k;float a=clamp(k*1.7,0.,1.);o=vec4(c*a,a);}`],
    /* Rain near the camera, drop by drop: beads that hang in the air when time crawls, lines when the camera flies. The shock wave throws them aside. */
    drops: [`#version 300 es
precision highp float;uniform mat4 uP;uniform vec3 uEye,uMod,uStreak,uRight,uUp,uAhead;uniform vec4 uBox,uBul;uniform vec3 uBody;uniform vec2 uR;uniform float uSeed,uNear;out vec2 vQ;out vec4 vK;out float vPx;flat out float vHit;
float h1(float n){return fract(sin(n*91.3458)*47453.5453);}
void main(){float id=float(gl_InstanceID)+uSeed*517.+1.;vec3 b=vec3(h1(id),h1(id+.37),h1(id+.71)),B=uBox.xyz,p=uEye+(fract(b-uMod)-.5)*B;float rad=uBox.w*(.55+.9*pow(h1(id+.13),2.)),hit=0.;
  float s=uBul.z-p.z;vec2 q=p.xy-uBul.xy;float r=length(q);
  if(uBul.w>=0.&&s>-uBody.x){float L=uBody.y*uBody.x,wave=uBul.w>0.?uBul.w*max(s,0.)+uBody.x*.6:uBody.x*1.2,in1=smoothstep(wave,wave*.82-.001,r)*smoothstep(-uBody.x,uBody.x*.5,s),w=uBody.x*.62+min(s,L*7.)*.10*in1;float r2=mix(r,sqrt(r*r+w*w),in1);p.xy=uBul.xy+q/max(r,1e-5)*r2;hit=smoothstep(wave*.25,0.,abs(r-wave))*step(0.,uBul.w-.001);float torn=in1*smoothstep(L*1.2,0.,r)*smoothstep(0.,L*1.5,s);rad*=mix(1.,.45,torn);}
  vec3 st=uStreak*(1.-hit*.3);vec3 mid=p;float along=length(st)*.5;vec3 A=p,C=p+st;vec4 ca=uP*vec4(A,1.),cc=uP*vec4(C,1.);const float N=.03;if(ca.w<N&&cc.w<N||min(ca.w,cc.w)<uNear){gl_Position=vec4(2.,2.,2.,1.);return;}if(ca.w<N)ca=mix(ca,cc,(N-ca.w)/(cc.w-ca.w));if(cc.w<N)cc=mix(cc,ca,(N-cc.w)/(ca.w-cc.w));
  vec2 pa=ca.xy/ca.w*uR*.5,pc=cc.xy/cc.w*uR*.5,d=pc-pa;float len=length(d);vec2 t=len>.01?d/len:vec2(0.,1.),nn=vec2(-t.y,t.x);bool two=(gl_VertexID&2)>0;float side=(gl_VertexID&1)>0?1.:-1.;vec4 e=two?cc:ca;float px=rad*length(vec3(uP[0][1],uP[1][1],uP[2][1]))*uR.y*.5/e.w;float w=max(px,.75);
  vPx=px/w;float half2=len*.5/w;vQ=vec2(side,(two?1.:-1.)*(half2+1.));vK=vec4(half2,t,min(ca.w,cc.w));vHit=hit;e.xy+=(nn*side*w+t*(two?1.:-1.)*w)/uR*2.*e.w;gl_Position=e;}`,
    `${HEAD}in vec2 vQ;in vec4 vK;in float vPx;flat in float vHit;out vec4 o;uniform vec2 uR;uniform float uShow;uniform sampler2D uPic;${HALL}
void main(){float y=max(0.,abs(vQ.y)-vK.x)*sign(vQ.y),d=length(vec2(vQ.x,y));if(d>1.)discard;vec2 t=vK.yz,n=vec2(-t.y,t.x)*vQ.x+t*y;float z=sqrt(max(0.,1.-d*d)),long2=vK.x;vec2 at=gl_FragCoord.xy/uR;
  vec3 c=finish(texture(uPic,clamp(at-n*mix(.13,.03,smoothstep(0.,3.,long2))*vec2(uR.y/uR.x,1.),vec2(.002),vec2(.998))).rgb);float rim=pow(d,5.);
  c=c*(1.3-.55*rim)+vec3(.9,.95,1.)*(smoothstep(.24,.05,length(n-vec2(-.38,.46)))*.85+smoothstep(.5,.2,length(n-vec2(.32,-.5)))*.12)*uLamp+uAcc*rim*.16;if(uFireC.x>0.)c+=uFireC*.05*(1.-z*.5);
  float a=vPx*uShow*smoothstep(.03,.12,vK.w)*mix(.95,.55/(1.+long2*.035),smoothstep(0.,4.,long2))*smoothstep(1.,.82,d);c+=vec3(.7,.85,1.)*vHit*.5;c=mix(c,c*1.2+vec3(.05,.06,.08),smoothstep(1.,6.,long2));o=vec4(c*a,a*mix(1.,.22,smoothstep(0.,4.,long2)));}`],
    /* Sparks: hot metal thrown off the plate in a flat fan, or powder still burning as it leaves the barrel. */
    sparks: [`#version 300 es
precision highp float;uniform mat4 uP;uniform vec3 uFrom;uniform vec2 uR;uniform vec4 uWhen;uniform int uWay;out vec2 vQ;out vec3 vC;
float h1(float n){return fract(sin(n*91.3458)*47453.5453);}
void main(){float id=float(gl_InstanceID)+3.,a=h1(id)*6.2832,life,sp;vec3 d;
  if(uWay==0){float e=.02+.34*h1(id+.3)*h1(id+.7);d=vec3(cos(a)*cos(e),sin(a)*cos(e),-sin(e));sp=mix(1.4,8.5,pow(h1(id+.11),2.4))*uWhen.z;life=.10+.95*h1(id+.23)*h1(id+.19)+.1;}
  else{float e=.62*sqrt(h1(id+.3));d=vec3(cos(a)*sin(e),sin(a)*sin(e),cos(e));sp=mix(.25,2.1,h1(id+.11))*uWhen.z;life=.35+.6*h1(id+.23);}
  float t1=uWhen.x,t0=max(0.,t1-uWhen.y*(.6+.8*h1(id+.5)));const float K=2.6;vec3 g=vec3(0.,-6.*uWhen.w,0.);vec3 A=uFrom+d*sp*(1.-exp(-K*t0))/K+g*t0*t0,B=uFrom+d*sp*(1.-exp(-K*t1))/K+g*t1*t1;
  if(A.y<-1.)A.y=-1.+min((-1.-A.y)*.35,.16*h1(id+.9));if(B.y<-1.)B.y=-1.+min((-1.-B.y)*.35,.16*h1(id+.9));float x=t1/life;vec4 ca=uP*vec4(A,1.),cc=uP*vec4(B,1.);if(x>=1.||t1<=0.||ca.w<.04||cc.w<.04){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 pa=ca.xy/ca.w*uR*.5,pc=cc.xy/cc.w*uR*.5,q=pc-pa;float len=length(q);vec2 t=len>.01?q/len:vec2(1.,0.);bool two=(gl_VertexID&2)>0;float side=(gl_VertexID&1)>0?1.:-1.,w=max(.8,uR.y*.0030*(.3+h1(id+.61))/max(1.1,ca.w));vec4 e=two?cc:ca;e.xy+=(vec2(-t.y,t.x)*side*w*1.6+t*(two?1.:-1.)*w)/uR*2.*e.w;gl_Position=e;vQ=vec2(side,two?1.:0.);
  float hot=(1.-x)*(1.-x);vC=mix(vec3(1.,.16,.02),mix(vec3(1.,.52,.14),vec3(1.,.93,.78),smoothstep(.45,.95,hot)),smoothstep(0.,.4,hot))*(.35+1.9*hot);}`,
    `${HEAD}in vec2 vQ;in vec3 vC;out vec4 o;uniform float uShow;void main(){float x=abs(vQ.x);o=vec4(vC*(exp(-x*x*9.)*1.2+exp(-x*2.6)*.25)*smoothstep(1.,.75,x)*(.25+.75*vQ.y)*uShow,0.);}`],
    /* Burning gas, and the smoke it turns into. Worked out small, because it is soft. uHalf: only what is behind the bullet, or only what is in front. */
    gas: [FLAT, `${HEAD}out vec4 o;uniform mat3 uCam;uniform vec2 uR,uC;uniform float uF,uHalf,uSplit;uniform vec4 uPuff,uAge;${HALL}
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 ro=uEye,rd=normalize(uCam*vec3((gl_FragCoord.xy/uR*2.-1.-uC)*vec2(uR.x/uR.y,1.)/uF,1.));vec3 q=ro-uPuff.xyz;float R=uPuff.w,b=dot(q,rd),h=b*b-dot(q,q)+R*R;if(h<=0.)discard;h=sqrt(h);float t0=max(-b-h,.01),t1=-b+h,cut=uSplit/max(dot(rd,uCam[2]),.05);if(uHalf<.5)t0=max(t0,cut);else t1=min(t1,cut);if(t1<=t0)discard;
  const int N=9;float st=(t1-t0)/float(N),t=t0+st*hash(gl_FragCoord.xy*.71+3.),T=1.;vec3 c=vec3(0.),amb=spill(uPuff.xyz,vec3(0.,1.,0.))*.5+vec3(.05,.055,.07)*uLamp;
  for(int i=0;i<N&&T>.03;i++,t+=st){vec3 p=(ro+rd*t-uPuff.xyz)/R;float flat2=uAge.w;vec3 e=flat2>.5?p*vec3(1.,1.,2.6):vec3(p.xy*1.15/(.62+.38*clamp(p.z+1.,0.,1.6)),p.z*.95);float l=length(e),n=n3(p*3.1+vec3(0.,uAge.x*.35,-uAge.x*.9)+uAge.z)*.62+n3(p*7.3+vec3(uAge.x*.5,0.,-uAge.x*1.6))*.28+n3(p*15.)*.10,d=smoothstep(.06,.95,1.-l+(n-.60)*1.45)*uAge.y;
    if(d<=0.)continue;float heat=clamp(exp(-uAge.x*2.7)*(1.42-l*1.05-.35*clamp(p.z,-1.,1.))*(.10+1.5*n*n*1.5),0.,1.2),a=1.-exp(-d*st/R*5.2);vec3 fire=mix(vec3(.9,.10,.01),mix(vec3(1.,.42,.08),vec3(1.,.90,.66),smoothstep(.55,1.15,heat)),smoothstep(.10,.5,heat))*heat*heat*2.3,smoke=vec3(.52,.55,.62)*(flat2>.5?vec3(dot(amb,vec3(.33)))*.55:amb)*(1.15-.6*d+.4*p.y);
    c+=T*a*(fire+smoke);T*=1.-a;}
  o=vec4(develop(c),1.-T);}`],
    /* The lab: a measuring card with one-inch squares, seen through air that shows its own pressure. Each wave is a dark edge and a bright one, as in a shadowgraph. */
    lab: [FLAT, `${HEAD}out vec4 o;uniform mat3 uCam;uniform vec2 uR,uC;uniform float uF,uInch,uFrom;uniform vec4 uBul,uAir,uBlast;uniform vec2 uWall;${HALL}
float edge(float e){return .9*exp(-(e-1.7)*(e-1.7)*.9)-exp(-e*e*1.3);}float cloud(vec2 p){return noise(p)*.5+noise(p*2.1+3.)*.3+noise(p*4.3+9.)*.2;}
void main(){vec3 ro=uEye,rd=normalize(uCam*vec3((gl_FragCoord.xy/uR*2.-1.-uC)*vec2(uR.x/uR.y,1.)/uF,1.));float back=min(rd.x,-1e-3);vec3 card=ro+rd*(-.34-ro.x)/back,q=ro+rd*(-ro.x)/back;vec2 at=gl_FragCoord.xy/uR*2.-1.-uC;
  vec3 c=mix(vec3(.014,.015,.018),vec3(.155,.165,.182),smoothstep(1.45,.05,length(at*vec2(.82,.95))));vec2 g=vec2(card.z-uFrom,card.y)/uInch,d=fwidth(g),a=abs(fract(g-.5)-.5)/d,b=abs(fract(g/5.-.5)-.5)*5./d;c*=1.+.42*(1.-min(min(a.x,a.y)/2.2,1.))+.5*(1.-min(min(b.x,b.y)/3.,1.));
  float D=uBul.y,tall0=uBul.z*D,s=uBul.x-q.z,r=length(q.xy),W=D*.085,v=0.;
  if(uAir.y>.01&&uBul.w<.5){for(int i=0;i<3;i++){float x=i==0?s+D*uAir.z:i==1?s-tall0+uAir.w*D:s-tall0*.985,h=i==0?D*uAir.z:D*.05,r0=i==0?0.:D*(i==1?.5:.44),k=uAir.x;if(x>0.){float w=W*(1.+x/D*.035),e=(r-r0-k*sqrt(x*x+2.*x*h))/w;v+=edge(e)*(i==0?1.:i==1?.45:.7)*exp(-x/(D*34.))*(.8+.4*noise(vec2(x/D*1.3,float(i)*7.)))*uAir.y;}}}
  float x=s-tall0*.97;if(x>0.&&uBul.w<.5){float w=D*(.40+.13*sqrt(x/D)),n=cloud(vec2(q.z/D*2.7,q.y/D*4.6+3.));v+=(n-.5)*4.2*smoothstep(w,w*.45,r)*exp(-x/(D*30.));}
  if(uBlast.w>0.){float R=uBlast.y,l=length(q-vec3(0.,0.,uBlast.x)),e=(l-R)/(D*.12+R*.012),fwd=uWall.y>0.?1.:.30+.70*smoothstep(-R*.6,R*.4,q.z-uBlast.x);v+=edge(e)*1.5*uBlast.w*fwd+edge((l-R*.86)/(D*.2+R*.03))*.35*uBlast.w*fwd;
    if(uBlast.z>0.){float G=uBlast.z;vec2 k=vec2((q.z-uBlast.x-G*.62)/1.3,q.y)/G;float n=cloud(vec2(q.z,q.y)/G*3.4+vec2(-uT*.12,uT*.03)),m=smoothstep(1.12,.45,length(k)+(n-.5)*1.1);v+=(cloud(vec2(q.z,q.y)/G*8.5+vec2(-uT*.2,0.))-.5)*4.*m*min(1.,uBlast.w*1.4);c*=1.-.40*m*min(1.,uBlast.w*1.3);}}
  if(uWall.y>0.)v*=smoothstep(uWall.x+.002,uWall.x-.001,q.z);c*=1.+clamp(v,-.80,2.1)*.95;c+=vec3(.09,.10,.115)*max(v,0.);c*=1.+(hash(gl_FragCoord.xy+fract(uT)*91.)-.5)*.13+(hash(vec2(floor(gl_FragCoord.y),2.))-.5)*.025;o=vec4(pow(max(c,0.),vec3(.80)),1.);}`],
    /* What is left of the bullet, thrown out along the steel's face: flakes of copper and lead, turning as they go. */
    shards: [`#version 300 es
precision highp float;uniform mat4 uP;uniform vec3 uFrom,uRight,uUp;uniform vec4 uWent;out vec3 vP,vN;out vec2 vQ;flat out float vK;
float h1(float n){return fract(sin(n*91.3458)*47453.5453);}
void main(){float id=float(gl_InstanceID)+5.,D=uWent.y,a=h1(id)*6.2832,born=h1(id+.37)*uWent.z,went=uWent.x-born;if(went<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float sp=mix(.30,1.15,pow(h1(id+.11),1.4)),lift=.03+.30*h1(id+.7)*h1(id+.9)*h1(id+.2)*2.,m=went*sp,big=D*mix(.016,.10,pow(h1(id+.53),3.2))*uWent.w;vec3 d=normalize(vec3(cos(a),sin(a),-lift)),p=uFrom+vec3(cos(a),sin(a),0.)*D*.8+d*m;
  float w=h1(id+.61)*6.2832+m/D*mix(-1.,1.,h1(id+.17))*1.6,z=h1(id+.29)*6.2832+m/D*.8;vec3 X=normalize(vec3(cos(w),sin(w)*cos(z),sin(w)*sin(z))),Y=normalize(cross(X,vec3(sin(z),cos(z),.3)));vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vP=p+(X*k.x*(.5+h1(id+.83))+Y*k.y)*big+d*k.x*big*1.2;vN=normalize(cross(X,Y));vQ=k;vK=h1(id+.47);gl_Position=uP*vec4(vP,1.);}`,
    `${HEAD}in vec3 vP,vN;in vec2 vQ;flat in float vK;out vec4 o;${HALL}
void main(){float r=length(vQ)+(noise(vQ*2.3+vK*40.)-.5)*.9,rim=smoothstep(.90,.90-min(.5,fwidth(r)*1.5),r);if(rim<.02)discard;vec3 N=normalize(vN),V=normalize(uEye-vP);if(dot(N,V)<0.)N=-N;bool cu=vK<.42;vec3 c=surface(vP,N,V,vec3(.04),cu?vec3(.95,.55,.34):vec3(.44,.45,.49),cu?.28:.42,1.)*(.40+.45*noise(vQ*4.+vK*9.));o=vec4(develop(c),1.)*rim;}`],
    /* The camera's shutter, between one film and the next. */
    shade: [FLAT, `${HEAD}out vec4 o;uniform float uShow;void main(){o=vec4(0.,0.,0.,uShow);}`],
    /* A small picture laid over the big one. */
    lay: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR;uniform sampler2D uPic;uniform float uShow;void main(){o=texture(uPic,gl_FragCoord.xy/uR)*uShow;}`],
    /* The bullet's trail: torn air close behind, and two thin threads of vapour wound by its spin. */
    trail: [`#version 300 es
precision highp float;uniform mat4 uP;uniform vec3 uEye,uFrom;uniform vec4 uShape;uniform float uTurn;out vec2 vQ;out float vFar,vEnd;
void main(){float s=float(gl_VertexID>>1)/80.,side=(gl_VertexID&1)>0?1.:-1.,x=s*s*uShape.x,r=uShape.z*(1.+x*.35),a=uTurn-x*uShape.y;vec3 c=uFrom+vec3(cos(a)*r,sin(a)*r,-x),T=normalize(vec3(sin(a)*r*uShape.y,-cos(a)*r*uShape.y,-1.)),V=uEye-c,w=normalize(cross(T,V));float d=length(V);vEnd=1.-smoothstep(.55,.93,abs(dot(T,V/d)));float wide=(uShape.z>0.?.0011+.0028*sqrt(x):.006+.016*sqrt(x))*(uShape.w*30.);vQ=vec2(side,s);vFar=x;gl_Position=uP*vec4(c+w*side*wide,1.);}`,
    `${HEAD}in vec2 vQ;in float vFar,vEnd;out vec4 o;uniform vec4 uShape;uniform vec2 uR;uniform float uShow,uRun;uniform vec3 uRight,uUp;uniform sampler2D uPic;${HALL}
void main(){float e=1.-vQ.x*vQ.x,fall=pow(1.-vQ.y,1.5)*smoothstep(0.,.02,vQ.y),n=noise(vec2(vFar*70.+uRun*9.,vQ.x*2.4+3.)),m=noise(vec2(vFar*26.+uRun*5.,vQ.x*1.3));if(uShape.z>0.){float a=e*e*fall*(.35+.65*m)*.55*uShow;vec3 c=vec3(.80,.88,1.)*(.45+.55*uLamp)*.75+uAcc*.35;o=vec4(c*a,a*.5);return;}
  float k=e*fall*uShow*vEnd*smoothstep(uShape.y*.6,uShape.y*4.,vFar);if(k<.004)discard;vec2 d=vec2(n-.5,m-.5)*.05*k;vec3 c=finish(texture(uPic,clamp(gl_FragCoord.xy/uR+d,vec2(.002),vec2(.998))).rgb)+vec3(.55,.66,.80)*k*n*.26;float a=clamp(k*1.6,0.,1.);o=vec4(c*a,a);}`],
    /* The glare of a flash in the lens. */
    /* The gun's laser and light, in the hall before the sight is laid over it. uAt: where they point, how big the laser's spot is and how wide the light. uFrom: where the beam leaves the gun. uPart 0: what the light falls on gets brighter. 1: the spot and the beam. 2: the glow of the light in the rain. */
    ir: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR,uFrom;uniform vec3 uTint;uniform vec4 uAt;uniform float uPart,uTime,uShow;float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec2 a=vec2(uR.x/uR.y,1.),s=(gl_FragCoord.xy/uR*2.-1.)*a,q=s-uAt.xy*a;float r=length(q);if(uPart<.5){o=vec4(uTint*exp(-r*r/(uAt.w*uAt.w))*uShow,0.);return;}if(uPart>1.5){float k=r/uAt.w;o=vec4(uTint*(exp(-k*k)*.050+exp(-k*1.6)*.020)*uShow,0.);return;}
  float n=hash(floor(gl_FragCoord.xy*.5)+floor(uTime*24.)),b=0.,k=r/uAt.z;if(uFrom.y>-8.){vec2 f=uFrom*a-uAt.xy*a;float h=clamp(dot(q,f)/dot(f,f),0.,1.),w=mix(.0022,.0085,h*h);b=exp(-pow(length(q-f*h)/w,2.))*smoothstep(1.,.97,h)*(.24+.20*h+.34*step(.90,n)*h)*(1.+1.8*step(2.9,uTint.r+uTint.g+uTint.b));}
  o=vec4(uTint*(exp(-k*k)*(1.5+.7*n)+.07/(1.+k*k*.30)*smoothstep(22.,4.,k)+b)*uShow,0.);}`],
    /* Seen through a night vision tube, the last thing drawn: one colour, brighter, grainy, round, and anything too bright for it blooms. uBloom: a reticle that is, where it is and how far it spreads. Less than 0: one that isn't, which stands clear of what is behind it. uSoft: how blurred it is. uField: how wide the round picture is. */
    tube: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR,uC;uniform vec4 uBloom;uniform float uTime,uNight,uSoft,uField;uniform sampler2D uPic;float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float eye(vec3 c){return dot(c,vec3(.24,.42,.34));}
void main(){vec2 at=gl_FragCoord.xy/uR,a=vec2(uR.x/uR.y,1.),px=vec2(1./a.x,1.);vec3 c=texture(uPic,at).rgb;float l=eye(c),glow=0.;
  for(int i=0;i<12;i++){float g=float(i)*2.39996,s=sqrt((float(i)+.5)/12.);vec2 d=vec2(cos(g),sin(g))*px*s;if(uSoft>0.)l+=eye(texture(uPic,at+d*uSoft).rgb);glow+=max(0.,eye(texture(uPic,at+d*.020).rgb)-.34);}
  if(uSoft>0.)l/=13.;l=.46*(1.-exp(-l*7.5))+.14*l+.44*pow(l,4.)+glow*.030;float r=length((at*2.-1.-uBloom.xy)*a)/uBloom.w;if(uBloom.z<0.)l*=1.-.50*exp(-r*r)*(1.-smoothstep(.90,.99,l));else l=l*(1.-.34*uBloom.z)+uBloom.z*(exp(-r*r)*1.25+.42*exp(-r*1.15));
  l+=(hash(floor(gl_FragCoord.xy*.62)+fract(uTime*7.3)*91.)-.5)*.075*(1.-.55*l);l=clamp(l,0.,1.25);vec3 n=vec3(.10,.94,.30)*l+vec3(.62,.5,.55)*smoothstep(.93,1.04,l);
  float d=length((at*2.-1.-uC)*a)-uField;n=n*smoothstep(.05,-.16,d)+vec3(.02,.10,.04)*exp(-pow((d-.012)/.022,2.));o=vec4(mix(c,n,uNight),1.);}`],
    flare: [FLAT, `${HEAD}out vec4 o;uniform vec2 uR,uAt;uniform vec3 uHot;uniform vec2 uKind;void main(){vec2 q=(gl_FragCoord.xy/uR*2.-1.-uAt)*vec2(uR.x/uR.y,1.);float r=length(q);vec3 c=uHot*(exp(-r*r*(26.*uKind.x))*1.5+.05/(r*r*22.*uKind.x+.05)+exp(-abs(q.y)*70.)*exp(-abs(q.x)*1.5)*.7)+uHot.bgr*exp(-abs(q.y)*26.)*exp(-abs(q.x)*1.1)*.10;vec2 g=(gl_FragCoord.xy/uR*2.-1.+uAt*.55)*vec2(uR.x/uR.y,1.);c+=uHot.gbr*smoothstep(.20,.17,length(g))*.035;o=vec4(1.-exp(-c),0.);}`],
  };

  let lane0 = false;
  const kit = {}; let asked = null;
  /** Asks for every program at once, off the page's own thread where the browser can. True once they are there. */
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  function ask(live) { if (gl.isContextLost()) return false; asked ??= Object.entries(SRC).filter(([k]) => k !== 'lane').map(([k, s]) => [k, Show.begin(...s)]); if (live && !lane0) { lane0 = true; asked.push(['lane', Show.begin(...SRC.lane)]); } if (parallel && asked.some(([k, p]) => !kit[k] && !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) return false; const next = asked.find(([k]) => !kit[k]); if (next) kit[next[0]] = Show.program(null, null, next[1]); return asked.every(([k]) => kit[k]); }
  /** Switches to a program and hands it numbers: by length for lists, whole numbers for the names that need them. */
  const WHOLE = new Set(['uDigits', 'uPic', 'uRet', 'uRef', 'uWay', 'uBall']);
  function use(name, values) { const { p, u } = kit[name]; gl.useProgram(p); tell(u, values); return u; }
  function tell(u, values) { for (const [k, v] of Object.entries(values)) { const at = u[k]; if (at === undefined) continue; if (WHOLE.has(k)) gl.uniform1i(at, v); else if (typeof v === 'number') gl.uniform1f(at, v); else if (k === 'uMarks') gl.uniform4fv(at, v); else if (v.length === 9) gl.uniformMatrix3fv(at, false, v); else if (v.length === 16) gl.uniformMatrix4fv(at, false, v); else gl[`uniform${v.length}fv`](at, v); } }

  /* ---------- shapes ---------- */
  function mesh(data, sizes, index) { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); const wide = sizes.reduce((a, b) => a + b); let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, wide * 4, o * 4); o += n; }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: index.length }; }
  const drawMesh = (m, times = 0) => { gl.bindVertexArray(m.vao); if (times) gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, times); else gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };
  /** A grid of quads, rows by columns. */
  /**
   * The sight's pattern as a texture, as sharp as the screen: painted again when the zoom or the window changes, and small steps of a zoom under way share one.
   * faint: lines too fine for the screen get paler, not wider. r: the pattern, from reticle.js. k: pixels to a mil. far: how much of it can be seen, in mils. Gives { t, k }: the texture, and how much of its width a mil takes up.
   */
  let etched = null; function etch(r, k, far, faint = false) {
    if (etched && etched.faint !== faint) etched.k = -1; const moving = etched?.last !== k; if (etched) etched.last = k; const list = (etched?.r === r ? etched.list : null) ?? Reticle.shapes(r), span = Math.min(far, Reticle.reach(list) + (r.glow ? 10 : 3) / k) * 1.02 + 2 / k; if (etched?.r === r && (moving ? Math.abs(Math.log(etched.k / k)) < .07 && etched.span >= span * .93 : etched.k === k && etched.span === span)) return etched;
    const n = Math.min(2048, Math.max(32, Math.ceil(span * k / 8) * 16)), cv = etched?.cv ?? document.createElement('canvas'), g = etched?.g ?? cv.getContext('2d', { willReadFrequently: false }); if (cv.width !== n) cv.width = cv.height = n; Reticle.paint(g, list, n, n / 2 / span, { glow: r.glow, faint });
    const t = etched?.t ?? gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); for (const [q, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, x);
    gl.activeTexture(gl.TEXTURE0); return etched = { r, list, k, faint, last: k, span, cv, g, t, per: 1 / (2 * span) };
  }
  /** The picture so far, to look at through something. */
  let seen = null; const grab = (w, h) => { gl.activeTexture(gl.TEXTURE0); if (seen?.w !== w || seen.h !== h) { if (seen) gl.deleteTexture(seen.t); seen = { t: gl.createTexture(), w, h }; gl.bindTexture(gl.TEXTURE_2D, seen.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x); } else gl.bindTexture(gl.TEXTURE_2D, seen.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h); };
  const grid = (rows, cols, at = 0) => { const o = []; for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = at + r * cols + c; o.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); } return o; };
  function turnedBullet(shape) {
    const { pts } = shape, N = 96, data = []; const way = (a, b) => { const x = b[0] - a[0], r = b[1] - a[1], l = Math.hypot(x, r) || 1; return [-r / l, x / l]; };
    // a sharp corner, or a change of material, gets its points twice so each side keeps its own light
    const rows = []; pts.forEach((p, i) => { const a = pts[i - 1], b = pts[i + 1], n0 = a && way(a, p), n1 = b && way(p, b); if (n0 && n1 && (n0[0] * n1[0] + n0[1] * n1[1] < .86 || a[2] !== p[2])) rows.push([p, n0, a[2]], [p, n1, b[2]]); else { const n = n0 && n1 ? [n0[0] + n1[0], n0[1] + n1[1]] : n0 ?? n1, l = Math.hypot(...n) || 1; rows.push([p, [n[0] / l, n[1] / l], p[2]]); } });
    for (const [p, n, m] of rows) for (let c = 0; c <= N; c++) data.push(p[0], p[1], n[0], n[1], c / N * TAU, m); return mesh(data, [4, 2], grid(rows.length, N + 1));
  }
  /** The silhouette with its two bolts, and the chains it hangs from. The last number says what a face is: 0 the front and back, 1 chain and bolts, 2 the cut edge. */
  const HOLE = [STEEL.wide * .36, STEEL.tall * .245];
  function hanging() {
    const data = [], index = [], put = (rows, cols, f) => { const at = data.length / 7; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) data.push(...f(r, c)); index.push(...grid(rows, cols, at)); }, line = silhouette(), T = .026, B = .0045, N = line.length + 1, heart = STEEL.tall * .22;
    const faces = [[null, 0, 0, -1, 0], [B, 0, 0, -1, 0], [B, 0, .7, -.7, 2], [0, B, .7, -.7, 2], [0, B, 1, 0, 2], [0, T - B, 1, 0, 2], [0, T - B, .7, .7, 2], [B, T, .7, .7, 2], [B, T, 0, 1, 0], [null, T, 0, 1, 0]]; put(faces.length, N, (r, c) => { const [x, y, nx, ny] = line[c % line.length], [inn, z, a, b, m] = faces[r]; return inn === null ? [0, heart, z, 0, 0, b, m] : [x - nx * inn, y - ny * inn, z, nx * a, ny * a, b, m]; });
    const tube = .0085, L = .052, W = .020;
    for (const s of [-1, 1]) {
      const bolt = [[0, -.022, 0, -1], [.018, -.022, 0, -1], [.024, -.016, .7, -.7], [.024, 0, 1, 0]]; put(4, 7, (r, c) => { const a = c / 6 * TAU, [q, z, nr, nz] = bolt[r]; return [s * HOLE[0] + Math.cos(a) * q, HOLE[1] + Math.sin(a) * q, z, Math.cos(a) * nr, Math.sin(a) * nr, nz, 1]; });
      for (let i = 0; i < 24; i++) { const y = HOLE[1] + .03 + i * (L * 2 - tube * 3), flat = i % 2; put(25, 9, (r, c) => { const a = r / 24 * TAU, b = c / 8 * TAU, ca = Math.cos(a), sa = Math.sin(a), x0 = ca * W, y0 = sa * W + Math.sign(sa) * (L - W), q = [x0 + ca * Math.cos(b) * tube, y0 + sa * Math.cos(b) * tube, Math.sin(b) * tube], n = [ca * Math.cos(b), sa * Math.cos(b), Math.sin(b)], turn = v => flat ? [v[2], v[1], v[0]] : v, at = turn(q); return [s * HOLE[0] + at[0], y + at[1], .012 + at[2], ...turn(n), 1]; }); }
    }
    return mesh(data, [3, 4], index);
  }
  let digits = null;
  /** The numbers on the boards along the lane, 0 to 9 in a row. */
  const numbers = () => { if (digits) return digits; const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#fff'; x.font = '700 124px "Barlow Condensed","Oswald","Arial Narrow",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 10; i++) x.fillText(String(i), (i + .5) * 102.4, 68, 92); digits = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, digits); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return digits; };
  let shapes = null; const ready3d = () => shapes ??= (() => { const net = (rows, cols) => { const d = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) d.push(r / (rows - 1), c / (cols - 1) * TAU); return mesh(d, [2], grid(rows, cols)); }; return { plate: hanging(), net: net(34, 65), none: gl.createVertexArray() }; })();
  /** A small picture for the gas. Four numbers a pixel, because it is laid over what is there. */
  const smalls = []; function haze(w, h, i = 0) { const small = smalls[i]; if (small?.w === w && small.h === h) return small; if (small) { gl.deleteTexture(small.t); gl.deleteFramebuffer(small.f); } const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return smalls[i] = { t, f, w, h }; }

  /**
   * Lays a sight over the picture that is already there, then night vision over both. The hall and the training rooms use it.
   * look: where the sight is and which one (game.js says what is in it). sight: what the gun is aimed with. eye: how much the lens enlarges at 1x. night: { on, bloom, soft }, or null.
   */
  function sighted({ w, h, c, t, look, sight, acc, eye: lens, live, brass, flash = 0, still, night, trace, tail, blown = 0 }) {
    const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }, asp = w / h, tall = asp < 1.25, big = look?.size ?? 1, glass0 = sight?.is === 'scope'; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); bind(0, null); ready3d();
    if (look) {
      grab(w, h); const tube = look.tube ?? 0, sort = tube ? 0 : { scope: 0, holo: 1, dot: sight.small ? 3 : 2, peep: 4, notch: 5 }[sight.is], pattern = sort > 3 && !tube ? null : sight.reticles?.[look.pattern ?? 0] ?? sight.reticles?.[0] ?? (sight.plain ??= Reticle.plain(sight)), mil = lens * (glass0 && (pattern?.plane ? pattern.plane === 'sfp' : sight.fixed) ? pattern?.at ?? sight.high : look.times) / 1000, wide2 = look.wide ?? [.80, .54, .52, .46, .50, .5][sort], etch0 = pattern ? etch(pattern, mil * big * h / 2, wide2 * 1.25 / mil) : null;
      if (etch0) bind(1, etch0.t); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(flat()); const both = { uRet: 1, uRetK: etch0?.per ?? 0, uR: [w, h], uC: c, uMid: look.mid, uMark: look.mark, uHot: sight?.hot ?? [1, .10, .07], uGlow: Show.rgb(acc), uTime: t, uLit: look.lit ?? 1, uSize: big, uPic: 0 }, dot0 = (sight.moa ?? 2) * MOA / 2;
      if (live && !glass0 && !tube) use('front', { ...both, ...look.hot && { uHot: look.hot }, uForm: look.form, uAct: look.act, uCase: brass?.at ?? [0, 0, 0, 0], uBrass: brass?.is ?? [0, 0, 0, 0], uFlash: flash, uBare: look.bare ?? 0, uShow: look.show ?? 1, uLook: [look.ring, mil, 0, dot0] });
      else use('sight', { ...both, ...tube && look.hot && { uHot: look.hot }, uMag: tube, uPupil: look.pupil, uSort: sort, uWarm: still ? 0 : .0011 * Math.sqrt(look.times), uBlow: blown * 2.2, uTrace: trace ?? [0, 0, 1, 0], uTail: tail ?? [0, 0, 1], uLook: [wide2, mil, look.blur, dot0] });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (night) { grab(w, h); gl.bindVertexArray(flat()); use('tube', { uR: [w, h], uC: c, uPic: 0, uTime: t % 60, uNight: night.on, uBloom: night.bloom, uSoft: night.soft, uField: night.field ?? (tall ? Math.max(.80, asp * 1.62) : 1.12) }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindVertexArray(null);
  }
  /** One triangle that covers the picture. */
  let whole1 = null; const flat = () => { if (whole1) return whole1; whole1 = gl.createVertexArray(); gl.bindVertexArray(whole1); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); return whole1; };

  /* ---------- the real gun at the range ---------- */
  /*
   * With G.arm the range draws the same gun, sight and hands the contracts do, and `sighted` only adds night vision. The place is drawn first, through its own lens; then
   * Show.draw is called again for the gun, with a lens of its own, so the hands are near you while the steel is as far off as it is.
   * G.arm: { thing, also, arms, gunF, gunFire, muzzle } as game.js makes it. Everything here is in feet: you stand at 0, the steel hangs down the lane.
   */
  const EYES = 5.35, BAY = 128, COOL = [.80, .90, 1], WARM = [1, .90, .74], FRONT = { right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, 1] }, FLOATS = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGB10_A2;
  /** Where the lamps near you are, as rows (see `here` in show.js), and the light they and the night give at your hands: twelve numbers, from all round and how much more from x, y and z. S: how far apart the frames stand, hues: their neon. */
  function lampsAt(S, hues) {
    const tube = (a, b, thick, c, k) => [...a, thick, ...b, 1, ...c.map(v => v * k), 0, 0, -1, 0, 0], h = hues[1], rows = [tube([-5.2, 9.0, 2.6], [.6, 9.0, 2.6], .11, WARM, 17), tube([2.5, 9.3, -3.4], [6.5, 9.3, -3.4], .11, WARM, 5), ...[-13.6, 13.6].map(x => tube([x, .4, S], [x, 12.3, S], .07, h, 46)), tube([-1.5, 11.95, S], [1.5, 11.95, S], .08, COOL, 26)];
    const at = [0, EYES - .5, 1.5], six = []; for (let k = 0; k < 3; k++) for (const s of [1, -1]) {
      const c = [0, 1, 2].map(i => [.028, .027, .027][i] + h[i] * (k === 1 ? .010 : .026) + (k === 1 && s < 0 ? [.030, .026, .021][i] : 0)); for (const r of rows) { const a = r.slice(0, 3), b = r.slice(4, 7), ab = b.map((v, i) => v - a[i]), l = Math.hypot(...ab); for (let j = 0; j < 7; j++) { const q = a.map((v, i) => v + ab[i] * (j + .5) / 7 - at[i]), d = Math.hypot(...q), on = q[k] * s / d; if (on > 0) for (let i = 0; i < 3; i++) c[i] += r[8 + i] * on / (d * d) / 7; } } six.push(c); }
    const air = new Float32Array(12); for (let c = 0; c < 3; c++) { air[c] = six.reduce((n, e) => n + e[c], 0) / 6; for (let k = 0; k < 3; k++) air[3 + k * 3 + c] = (six[k * 2][c] - six[k * 2 + 1][c]) / 2; } return { rows, air };
  }
  const lum = c => c[0] * .3 + c[1] * .5 + c[2] * .2; let bay = null;
  /** All of it for one distance and one color of neon, worked out once: a wide picture of the lane, and from that the eight-sided map in six steps of blur. view: what Show.draw gives the hall. */
  function bayOf(yd, acc, view) {
    const key = `${Math.round(yd)}|${acc}`; if (bay?.key === key) return bay; const S = every(yd) * 3, hues = Film.huesFor(acc).map(Show.rgb), T = yd * 3, W = 256, OPEN2 = 1.1, WIDE = .30, unbind = () => { gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); };
    if (!bay) { const env = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, env); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, FLOATS, BAY, BAY, 1); for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, x); bay = { env, f: gl.createFramebuffer() }; }
    const pic = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pic); gl.texStorage2D(gl.TEXTURE_2D, 9, gl.RGBA8, W, W); for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindVertexArray(flat()); gl.bindFramebuffer(gl.FRAMEBUFFER, bay.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic, 0); gl.viewport(0, 0, W, W); gl.bindTexture(gl.TEXTURE_2D, numbers());
    let u = use('lane', { uAcc: view.acc, uCam: [1, 0, 0, 0, 1, 0, 0, 0, 1], uR: [W, W], uC: [0, 0], uF: WIDE, uOpen: OPEN2, uWhere: [T, 1, EYES, 0], uEvery: [S, S / 3], uDigits: 0, uFlash: [0, 0, 0] }); view.lights(u); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, pic); gl.generateMipmap(gl.TEXTURE_2D); for (let l = 0; l < 6; l++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, bay.env, l, 0); gl.viewport(0, 0, BAY >> l, BAY >> l); use('bay', { uPic: 0, uSize: BAY >> l, uWide: WIDE, uSoft: [0, .10, .24, .48, .85, 1.3][l], uOpen: OPEN2, uTint: hues[1] }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.deleteTexture(pic); unbind(); const { rows, air } = lampsAt(S, hues), all = lum(air), way = [0, 1, 2].map(k => lum(air.slice(3 + k * 3, 6 + k * 3))), l = Math.hypot(...way) || 1, much = Math.min(1, l / (all + 1e-5)), d = way.map(v => v / l);
    return Object.assign(bay, { key, rows, air, hue: hues[1], lo: new Float32Array([-18, 0, -7, 0]), hi: new Float32Array([18, 16, T + 15, 0]), mid: new Float32Array([0, EYES, .5, 1 / BAY]), gain: new Float32Array([1, 1, 1, all]), light: { c: [0, 1, 2].map(c => air[c] + Math.max(0, air[3 + c] * d[0] + air[6 + c] * d[1] + air[9 + c] * d[2])), way: d.map(v => v * much), much: 1 } });
  }
  /** Draws it over the lane that is already there. */
  function inHand(arm, { w, h, c, t, dt, yd, acc, view, night, still }) {
    const B = bayOf(yd, acc, view), dim = 1 - .92 * (night?.on ?? 0), open = 1.75 * dim, hex = v => '#' + v.map(x => Math.round(clamp(x) ** (1 / 1.6) * 255).toString(16).padStart(2, '0')).join(''), hue = hex(B.hue), rim = hex(B.hue.map((v, i) => mix(v, [.42, .50, .62][i], .66) * .5)), at = [0, EYES, 0], small = Math.min(innerWidth, innerHeight) < 600, points = arm.gunFire ? [{ at: arm.gunFire.at.map((v, i) => v / (root.House?.FOOT ?? .816) + at[i]), c: arm.gunFire.c.map(v => v * .30 * dim) }] : [];
    const tone = f => f.map(v => Math.pow(1 - Math.exp(-Math.max(v, 0) * 1.1), 1 / 2.2)), things = [arm.thing, ...arm.also ?? []];
    Show.draw(null, { w, h, f: arm.gunF, c, z: 900, t: t % 600, cam: { at: [0, 0, 0], ...FRONT, az: 0, near: .02 }, hues: [hue, rim, hue, rim, hue], acc: rim, glow: Array(5).fill(.42 * dim), beat: 0, lamp: .82 * dim, dry: true, things, fire: arm.gunFire,
      here: { tone: Show.toneGLSL, open, at, way: FRONT, dt, air: B.air, env: B.env, roomOf: () => 0, lo: B.lo, hi: B.hi, mid: B.mid, gain: B.gain, rows: B.rows, level: [1, 1, 1], rest: 0, solids: [], points, lights: [] },
      hall: { mirror() {}, room() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); }, air: set => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (arm.arms) { gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); root.Arms.draw(arm.arms, { P: set.P, w, h, F: arm.gunF, c, t, dt, small, at, right: FRONT.right, up: FRONT.up, ahead: FRONT.ahead, light: B.light, open, tone, toneGLSL: Show.toneGLSL, hue, rim, dim, flashes: points.map(p => ({ at: arm.gunFire.at, c: p.c.map(v => v * 25 * open) })), beams: [], gunFire: arm.gunFire, night: night?.on ?? 0, things, sight: arm.sight }); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); }
        if (arm.flare && !still) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(flat()); use('flare', { uR: [w, h], uAt: arm.flare.at, uHot: arm.flare.c, uKind: [1, 0] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.disable(gl.BLEND); }
      } } });
  }

  /* ---------- the scene ---------- */
  const calm = Film.calm, PLASTIC = { '#a8202c': [.42, .018, .022], '#2f63b8': [.02, .075, .36], '': [.10, .10, .11] };
  /** How far a gun is from its middle to its muzzle, and how big it is. Lights and lasers can stick out past the barrel, so they don't count. */
  function muzzleOf(g) { const f = g.frame, on = g.items.filter(i => !/light|laser|bipod|sling/i.test(i.role ?? '') && i.box[1] < 12 && i.box[3] > -12), x = on.length ? Math.max(...on.map(i => i.box[2])) : f[2]; return { x, long: (f[2] - f[0]) * UNIT, tall: (f[3] - f[1]) * UNIT, mid: [(f[0] + f[2]) / 2, (f[1] + f[3]) / 2], hush: g.items.some(i => /suppressor/i.test(i.role ?? '')) }; }
  /**
   * sc: { g, acc, rows (yd, fps, ftlb, path, t), yd, bullet: { cal, wide, grains, tip, blunt, name, twist }, ink, onTick }. ink: a canvas over the picture for the lab's measurements.
   * fire() plays both films, skip() jumps to the next part, and the end stays on screen.
   * live(dt, t, asp): for the game. It gives each frame instead of the film: where the sight points, what has hit, the wind. game.js says what is in it.
   */
  const rehearsed = {}; const spare = document.createElement('canvas');
  function shot(cv, sc) {
    let to = cv, scene = 0;
    const v = { cv, sc, q: -1, aim: [0, 0], lean: [0, 0], phase: 'ready', asleep: false, run: 0 }; let gun = null, slug = null, body = null, made = '', p = null, loaded = false, fell = 0, far = 0, clock = 0;
    const g0 = sc.g && muzzleOf(sc.g), size = g0 ?? { long: 1.2, tall: .4, mid: [0, 0], x: 0, hush: !!sc.hush }, sort = sc.live ? 'live' : 'film', loud = size.hush ? .55 : 1;
    (sc.g ? Show.model(sc.g, 1500 / Math.max(500, sc.g.frame[2] - sc.g.frame[0])) : Promise.resolve(null)).then(m => { gun = m; }).catch(e => console.warn('Range:', e.message)).finally(() => { loaded = true; v.asleep = false; Film.wake(); });
    /** Everything that depends on the load and the distance. */
    const reckon = () => { const b = v.sc.bullet, key = `${b.wide}|${b.grains}|${b.name}|${b.tip}`; if (key !== made) { made = key; body = outline(b); if (slug) gl.deleteVertexArray(slug.vao); slug = null; } v.plan = p = plan({ rows: v.sc.rows, yd: v.sc.yd, long: body.long, wide: b.wide, twist: b.twist || TWIST[b.cal] }); v.facts = facts(p); }; reckon(); far = p.Z;
    /** Its sounds belong together, so that leaving early or skipping takes them along. */
    let take = 0; const play = (name, o) => Film.play(name, { ...o, part: 'shot' }); v.quiet = () => Film.play('hush', { part: 'shot' });
    v.fire = () => { reckon(); far = p.Z; v.said = 0; v.told = null; v.hit = false; v.phase = 'aim'; v.asleep = false; v.beats = null; take = Math.random() * 1e9; v.quiet(); v.q = calm.matches ? p.done + 9 : 0; if (!calm.matches) { play('riser', { dur: p.fire }); play('sight', { dur: p.cut }); } Film.wake(); };
    v.skip = () => { if (v.q < 0) return; const to = [p.shut, p.off].find(q => q > v.q); if (to) { v.quiet(); v.q = to; v.said = to === p.shut ? 5 : 9; v.beats ??= []; } };
    v.update = next => { Object.assign(v.sc, next); if (v.phase === 'ready' || v.phase === 'done') { if (v.phase === 'ready') reckon(); v.asleep = false; Film.wake(); } };
    v.reset = () => { v.quiet(); v.phase = 'ready'; v.q = -1; v.hit = false; reckon(); };
    /** The sounds, each when its moment comes. */
    const say = q => {
      const cue = (n, at, f) => { if (v.said < n && q >= at) { v.said = n; if (q < at + .25) f(); } }, weight = clamp(Math.log2(Math.max(p.end.ftlb, 60) / 60) / 6), out0 = v.facts.in.mach > 1;
      cue(1, p.fire, () => { play('report', { size: weight, hush: size.hush }); play('fly', { dur: p.slow + BRAKE * .6 - p.fire, pass: .3, sonic: v.facts.out.mach > 1 }); }); cue(2, p.slow, () => play('slow', { dur: p.go - p.slow })); cue(3, p.go - .05, () => { play('fly', { dur: p.touch - p.go + .05, pass: .8, sonic: out0 }); play('brace', { dur: p.touch - p.go + .05 }); });
      cue(4, p.touch, () => { play('steel', { far: .08, seed: take }); play('boom', { gain: .35 + .45 * weight }); }); cue(5, p.touch + p.hear, () => { if (p.hear > .25) play('steel', { far: clamp(p.yd / 900, .4, 1), late: true, seed: take }); });
      cue(6, p.shut, () => { play('shutter'); play('lab', { dur: p.off - p.shut }); }); cue(7, p.steel, () => play('shutter')); cue(8, p.meet, () => play('crush', { dur: clamp(p.flat - p.meet + .3, .5, 1.4) })); cue(9, p.off - .02, () => play('shutter'));
    };
    const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
    const over = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
    /** The gun, its muzzle at the start of the hall. */
    const held = (O, kick = 0) => { for (const x of gun.parts) x.flash = 0; return { model: gun, s: UNIT, yaw: -Math.PI / 2, pitch: kick * .02, pos: [0, -size.mid[1] * UNIT, -(size.x - size.mid[0]) * UNIT - O - kick * .05], fade: 1 }; };
    /** What the bullet's program needs to know, whatever the scene. */
    const bodySet = () => ({ uBody: [p.D, body.long, body.is === 'slug' ? 1 : 0], uMake: [body.front, body.back, body.ring, body.mono ? 1 : 0], uPlastic: PLASTIC[v.sc.bullet.tip] ?? PLASTIC[''] });

    /** The graphics chip stops for a moment the first time it draws anything new. So once, before the first shot can be fired, a frame of every scene goes to a canvas nobody sees. */
    const rehearse = (w, h, t) => { const q = (sc.live ? [p.cut - .2, p.cut - .1, p.touch + .04, p.touch + .6] : [p.cut - .2, p.fire + .02, p.still + .6, p.touch + .04, p.touch + .6, p.muzzle + 1, p.meet + .3])[scene++]; if (q === undefined) rehearsed[sort] = true; else { to = spare; const now = p.lab(q); if (now) lab(now, w, h, t, .5); else hall(q, w, h, 0, t, .5, false); to = cv; v.beats = v.look = null; } return true; };
    v.step = (dt, t) => {
      const [w, h] = Film.pixels(cv, sc.live ? 1.6e6 : 1.75e6); if (w < 8) return true; if (!loaded || !ask(!!sc.live)) return true; ready3d(); slug ??= turnedBullet(body); if (!rehearsed[sort] && !calm.matches && !v.ready) return rehearse(w, h, t); if (!v.ready) { v.ready = true; cv.dataset.ready = 1; v.onReady?.(); }
      if (sc.live) { hall(0, w, h, dt, t, 0, calm.matches, sc.live(dt, t, w / h, p)); return true; }
      const still = calm.matches, run = v.q >= 0; if (run && !still) v.q += dt; const q = v.q; for (const i of [0, 1]) v.lean[i] = near(v.lean[i], v.aim[i], 3, dt); far = still || Math.abs(far - p.Z) < .05 ? p.Z : Math.exp(near(Math.log(far), Math.log(p.Z), 3.2, dt));
      if (run) { v.hit = q >= p.touch; v.phase = q < p.fire ? 'aim' : q < p.touch ? 'fly' : q < p.shut ? 'hit' : q < p.off ? 'lab' : q < p.done ? 'back' : 'done'; if (!still) say(q); }
      const now = run ? p.lab(q) : null, shut = !run || still ? 0 : Math.max(...[[0, .3], [p.shut, GATE], [p.steel, .09], [p.off, .22]].map(([at, long]) => q < at - .06 || q > at + long ? 0 : Math.min(1, (q - at + .06) / .06) * smooth(at + long, at + long * .45, q)));
      const flown = now ? lab(now, w, h, t, shut) : hall(q >= p.off ? p.touch + 3.4 + q - p.off : q, w, h, dt, t, shut, still); ink(now, w, h);
      if (run && (!v.told || v.phase !== 'done')) { v.sc.onTick({ ...(flown?.row ?? p.end), phase: v.phase, q, part: Math.min(1, (flown?.z ?? p.Z) / p.Z), lab: now, look: v.look, crawling: q > p.still && q < p.go, rung: q >= p.touch + p.hear, facts: v.facts, plan: p }); v.told = v.phase === 'done'; }
      if (still) { v.asleep = true; return false; } return true;
    };

    /* ---------- the film: down the hall with the bullet ---------- */
    function hall(q, w, h, dt, t, shut, still, G = null) {
      const S3 = shapes, asp = w / h, tall = asp < 1.25, run = q >= 0, L = p.L, D = p.D, Z = run ? p.Z : far, now = G ? { z: 0, pace: 1, rain: 0, spin: 0, spark: Math.max(0, G.after), row: v.sc.rows[0] } : p.at(Math.max(0, q)), pace = run ? now.pace : 1, since = G ? G.since : q - p.fire, after = G ? G.after : q - p.touch; clock += dt * (still ? 0 : run && q < p.touch ? Math.min(1, pace * 3) : 1); fell += (run && !G) || still ? 0 : dt; const H = G?.at ?? [0, 0], struck2 = !G || G.hit;
      const sight = v.sc.sight ?? { is: 'peep' }, look = G ? G.look : run && !still && q < p.cut ? aimed(p, sight, q) : null, big = look?.size ?? 1, glass0 = sight.is === 'scope';
      const pose = s => {
        if (look) { const k = { az: look.steel[0] / EYE, el: look.steel[1] / EYE, d: look.from, F: EYE * big, cx: look.c?.[0] ?? 0, cy: look.c?.[1] ?? .03, roll: look.roll ?? 0 }; return { k, eye: stand({ ...k, d: 0 }, [0, 0, Z - look.from]) }; }
        let k; if (s < 0) { k = ready(size, asp); k.az += still ? 0 : Math.sin(t * .23) * .07; k.el += still ? 0 : Math.sin(t * .31) * .015; } else { k = between(v.beats, s); if (after > 2.1 && !still) k.az += Math.sin((s - p.touch - 2.1) * .22) * .1; }
        const free = s < 0 ? 1 : s < p.fire ? .5 : s < p.touch ? .28 : .7; k.az -= v.lean[0] * .12 * free; k.el = Math.max(-.12, k.el + v.lean[1] * .06 * free); const b = p.at(Math.max(0, s)).z - L * .5, on = k.on, lag = s < 0 || s > p.touch ? 0 : clamp(1 - on[1]) ** 5 * b; return { k, eye: stand(k, [0, on[0] * (-size.tall * .5 + (size.mid[1] < 0 ? 0 : .06)), on[0] * -(size.x - size.mid[0]) * UNIT + (s < 0 ? Z * on[2] : s > p.touch ? on[1] * b + on[2] * Z : b - lag)]) };
      };
      if (run && !G && v.beats?.asp !== asp) { v.beats = beatsFor(p, size, asp); v.beats.asp = asp; }
      const { k, eye } = pose(q), was = run && !look && q - 1 / 120 > p.cut ? pose(q - 1 / 120).eye : eye;
      // The hall is as long as the real thing, and at full speed whole stretches of it pass between two frames. Its pattern goes by no faster than an eye can follow; the gun and the steel keep their true places.
      const O = Math.floor(eye.at[2]), most = mix(38, 62, clamp((now.row.fps - 700) / 2300)), fly = eye.at.map((c, i) => (c - was.at[i]) * 120); fly[2] = clamp(fly[2], -most, most); v.run += run ? fly[2] * dt : 0; if (!run || G) v.run = eye.at[2]; const quick = Math.hypot(...fly), rush = clamp(quick / most);
      const kick = !still && since > 0 && since < 1.2 ? Math.exp(-since * 9) * (G?.shake ?? 1) : 0, jolt = still || after < 0 || !run || G ? 0 : Math.exp(-after * 6.5), buffet = still ? 0 : rush * .006 + kick * .012 + jolt * .024, shake = [Math.sin(t * 83) + Math.sin(t * 47) * .6, Math.cos(t * 71) + Math.sin(t * 39) * .6].map(s => s * buffet);
      const at = [eye.at[0], Math.max(-.93, eye.at[1]), eye.at[2] - O], cam = { ...eye, at, near: look ? Math.max(.05, look.from * .1) : .012 }, c = [k.cx + shake[0], k.cy + shake[1]], tip = [0, 0, now.z - O];
      const shocks = run && q > p.fire ? shockAt(now.row.fps) : { slope: 0, level: 0 }, alive = run && !G && since > 0 && after < 0, first = v.sc.rows[0].ftlb, power = clamp(Math.sqrt(p.end.ftlb / 1800), .22, 1.4), blast = since > 0 && since < 1 ? (G ? Math.exp(-since * 42) : Math.exp(-since * 17) + .16 * Math.exp(-since * 6)) * (size.hush ? .16 : 1) * mix(.55, 1.15, clamp(first / 2400)) : 0, spark = run ? now.spark : 0, burn = run && struck2 && after >= 0 ? Math.exp(-after * 15) * mix(.55, 1.1, clamp(power)) + .10 * Math.exp(-after * 3) : 0;
      const ahead = (far0, low) => eye.at.map((x, i) => x + eye.ahead[i] * far0 - eye.up[i] * low - (i === 2 ? O : 0));   // a place in front of the eye
      const fire = still ? null : blast > .004 ? { at: G ? ahead(G.gun[0], G.gun[1]) : [0, 0, .06 + Math.min(.2, since * 1.4) - O], c: [1, .58, .25].map(x => x * blast * (G ? .20 : .30)) } : burn > .004 ? { at: [H[0], H[1], Z - O - .15], c: [1, .66, .34].map(x => x * burn * .036) } : null;
      const crawl = run ? smooth(p.slow, p.still, q) * (1 - smooth(p.go, p.full, q)) : 0, chase = run && after < 0 ? smooth(p.fire + .04, p.fire + .3, q) * (1 - crawl) : 0, dark = !run || G ? 1 : q < p.fire ? 1 - .4 * clamp(q / (p.fire * .8)) : after > 0 ? .55 + .45 * smooth(.3, 1.6, after) : mix(.55, 1.1, Math.max(chase * .75, crawl * .55)), lens2 = Math.min(3.6, Math.abs(fly[2]) * mix(1 / 90, 1 / 17, rush));
      const macro = clamp((.55 - k.d) / .4), near2 = 1 - smooth(.6, 2.2, k.d), things = gun && !look && at[2] + O < 40 ? [held(O, still ? 0 : kick * Math.sin(Math.min(since * 9, Math.PI)))] : [], basis = [...eye.right, ...eye.up, ...eye.ahead], base = { uEye: at, uAcc: null, uFire: fire?.at ?? [0, 0, 0], uFireC: fire?.c ?? [0, 0, 0], uShut: lens2, uLamp: mix(1, 1.15, macro), uLab: 0, uRig: [Math.cos(k.az), Math.sin(k.az)], uMatte: 9 };
      const swing = G ? G.swing : run && after > 0 ? [Math.sin(spark * 3.1) * Math.exp(-spark * .5) * .13 * power, Math.sin(spark * 6.3) * Math.exp(-spark * .9) * .05 * power, -Math.sin(spark * 15) * Math.exp(-spark * 2.4) * .17 * power] : [0, 0, 0], mark = clamp(D * 2.1, .032, .085);
      const plateSet = { uMatte: .27, uAt: [0, 0, Z - O], uSwing: swing, uHang: HOLE[1], uHit: after >= 0 && run && struck2 ? [1, mark, still ? 0 : Math.exp(-spark * 2.1), still ? 0 : spark] : [0, 1, 0, 0], uHitAt: H, uMany: G?.many ?? 0, uSpot: G ? 1 : 0, uOpen: OPEN * (1 + .15 * (G?.night?.on ?? 0)), uFade: 1, ...(G?.many ? { uMarks: G.marks } : {}) };
      const solids = (view, flip) => { gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); over(); if (!flip || Z - O < 60) { const u = use('plate', { ...base, uAcc: view.acc, uP: view.P, ...plateSet, uFlip: flip }); view.lights(u); drawMesh(S3.plate); } if (alive) { const u = use('slug', { ...base, uAcc: view.acc, uP: view.P, ...bodySet(), uTip: tip, uGone: 0, uTear: 0, uSpin: now.spin, uBlur: chase * .9, uHeat: since > 0 ? .7 * Math.exp(-since * .9) : 0, uFlip: flip }); view.lights(u); drawMesh(slug); } gl.bindVertexArray(null); };
      const puffs = !G && !still && since > 0 && since < 1.6 && O < 12 ? { uPuff: [0, 0, .03 + .46 * loud * (1 - Math.exp(-since * 9)) - O, (.03 + .40 * (1 - Math.exp(-since * 11))) * mix(.7, 1.15, clamp(first / 2600)) * loud], uAge: [size.hush ? .34 + since * 9 : since * 5, (size.hush ? .5 : 1) * smooth(0, .012, since) * (1 - smooth(.5, 1.5, since)), 3.7, 0] } : !still && G && since > 0 && since < .7 && after < .05 ? gasOf(ahead, since, G, glass0) : !still && run && after > 0 && spark < 2.6 ? { uPuff: [H[0] + spark * (G?.wind ?? 0) * .02, (G && !G.hit ? G.dust[1] : H[1]) + spark * .10, (G && !G.hit ? G.dust[2] : Z - .06) - O - spark * .05, .05 + .36 * power * (1 - Math.exp(-spark * 3.2))], uAge: [.75 + spark * 1.9, .34 * smooth(0, .02, spark) * (1 - smooth(.2, 1.5, spark)), 9.1, 1] } : null;
      const gas = smokeOver(w, h, puffs, base, eye, basis, c, k.F, at, !alive); let pane = null;
      v.view = {
        w, h, f: k.F, c, z: 900 + v.run - at[2], t: clock + 40, cam, hues: Film.huesFor(v.sc.acc), acc: v.sc.acc, glow: Array(5).fill(dark * (1 - .62 * (G?.night?.on ?? 0))), beat: run ? 0 : Film.env.beat(), lamp: 1, things, fire,
        hall: {
          mirror: view => solids(view, 1),
          room: view => {
            pane = G ? view.soft(Math.ceil(w * SHARP), Math.ceil(h * SHARP)) : view.soft(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(view.tri); gl.bindFramebuffer(gl.FRAMEBUFFER, pane.f); gl.viewport(0, 0, pane.w, pane.h); bind(0, view.refl);
            let u; if (G) { const S = every(v.sc.yd), blows = G.wind ?? 0; bind(0, numbers()); if (!still || v.flag == null || Math.abs(blows - v.flag) >= 3) v.flag = blows; /* with reduced motion the flag moves only when the wind really has */ u = use('lane', { uAcc: view.acc, uCam: basis, uR: [pane.w, pane.h], uC: c, uF: k.F, uOpen: OPEN * (1 - .92 * (G.night?.on ?? 0)), uWhere: [v.sc.yd * 3, look.from / Z, 5.35, v.flag], uEvery: [S * 3, S], uDigits: 0, uFlash: fire && blast > .004 ? [1, .62, .30].map(x => x * blast) : [0, 0, 0] }); view.lights(u); gl.drawArrays(gl.TRIANGLES, 0, 3); }
            else { u = use('hall', { ...base, uAcc: view.acc, uCam: basis, uR: [pane.w, pane.h], uC: c, uF: k.F, uDim: 1, uWide: macro * .018, uHaze: 1, uBul: alive ? [...tip, shocks.level > .2 ? shocks.slope : 0] : [0, 0, 0, 0], uFar: [0, 1.34, Z - O - .35, (G ? .62 : .85) * (1 - .5 * crawl)], uSmall: G ? .42 : 1, uRef: 0 }); view.lights(u); gl.drawArrays(gl.TRIANGLES, 0, 3); }
            gas.cook(view); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(view.tri); bind(0, pane.t); u = use('glass', { ...base, uAcc: view.acc, uR: [w, h], uC: c, uF: k.F, uVeil: run ? q < p.fire ? 1 : smooth(.1, .8, after) : 1, uLean: (G?.wind ?? 0) * .034, uFringe: still ? 0 : jolt * .02 + kick * .012 * loud, uRush: [k.F / asp * eye.right[2] + c[0] * eye.ahead[2], k.F * eye.up[2] + c[1] * eye.ahead[2], eye.ahead[2], still || quick < 1 ? 0 : Math.min(.55, Math.abs(fly[2]) / 95)], uPic: 0 }); view.lights(u); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gas.lay(view, 0);
          },
          air: view => {
            solids(view, 0); over(); gl.depthMask(false); bind(0, pane.t); const see = { ...base, uAcc: view.acc, uP: view.P, uR: [w, h], uPic: 0, uRight: eye.right, uUp: eye.up, uAhead: eye.ahead }; gl.bindVertexArray(S3.none);
            if (alive && since > .1 && !still) { const back = [0, 0, tip[2] - L * .985], show = smooth(.1, .4, since), turn = TAU / (p.twist * INCH); for (const [i, s] of [[.55 + 1.5 * chase, D, 0, .033], [1.1 + 2.6 * chase, Math.min(34, turn * 3), D * .46, .05], [1.1 + 2.6 * chase, Math.min(34, turn * 3), D * .46, .05]].entries()) { const u = use('trail', { ...see, uFrom: back, uShape: s, uTurn: now.spin + i * Math.PI, uShow: show * (i ? .8 : 1), uRun: clock * 6 + now.spin }); view.lights(u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 162); } }
            if (alive && shocks.level > .01 && !still) { const show = smooth(.06, .3, since), list = [[0, 0, 1, .32], [(body.long - body.front) * D, .5, .42, .02], [body.long * D, .42, .6, .06]]; for (const [behind, r0, level, stand0] of list) { const u = use('shock', { ...see, uBall: 0, uA: [0, 0, tip[2] - behind + (behind ? 0 : D * .12), r0 * D], uB: [shocks.slope, mix(L * 7, L * 26, chase), stand0 * D, level * shocks.level], uFade: show }); view.lights(u); drawMesh(S3.net); } }
            if (since > 0 && since < .3 && !still && !G) { const u = use('shock', { ...see, uBall: 1, uA: [0, 0, .04 - O, 0], uB: [.05 + since * 6, 0, 0, size.hush ? .35 : 1], uFade: Math.exp(-since * 9) }); view.lights(u); drawMesh(S3.net); }
            if (run && struck2 && spark > 0 && spark < .4 && !still) { const u = use('shock', { ...see, uBall: 1, uA: [H[0], H[1], Z - O - .02, 0], uB: [.05 + spark * 7, 0, 0, 1], uFade: Math.exp(-spark * 8) }); view.lights(u); drawMesh(S3.net); }
            gl.bindVertexArray(S3.none);
            if (!still) { const rain = run ? fell + now.rain : fell, eyeAt = [at[0] - (G?.blown ?? 0), at[1], v.run], open = 1 / 75, fall = 5.5; for (const [i, [box, r, n]] of [[[.62, .5, .62], .0040, 150], [[2, 1.5, 2], .0050, 190], [[6, 4.2, 9], .0058, 420]].entries()) { if (look && i < 2) continue; const show = (1 - smooth(box[2] * 16, box[2] * 34, quick)) * (i ? 1 : near2) * mix(.9, .6, chase); if (show < .02) continue; const m = eyeAt.map((a, j) => { const f = (a + (j === 1 ? rain * fall : 0)) / box[j]; return f - Math.floor(f); }), u = use('drops', { ...see, uMod: m, uBox: [...box, look ? r * .32 : r], uNear: look ? 2.4 : 0, uStreak: [fly[0] * open - (G?.wind ?? 0) * .27 * open, fly[1] * open + fall * pace * open, fly[2] * open], uBul: alive ? [...tip, shocks.level > .05 ? shocks.slope : 0] : [0, 0, 0, -1], uBody: [D, body.long, 0], uSeed: i, uShow: show }); view.lights(u); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, tall ? Math.round(n * .6) : n); } }
            gl.blendFunc(gl.ONE, gl.ONE); if (since > 0 && since < .8 && O < 12 && !still && !G) { use('sparks', { ...see, uFrom: [0, 0, .01 - O], uWhen: [since, .012, size.hush ? 1.4 : 4, .3], uWay: 1, uShow: size.hush ? .2 : .55 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 110); }
            if (after >= 0 && run && struck2 && spark < 1.7 && !still) { use('sparks', { ...see, uFrom: [H[0], H[1], Z - O - .012], uWhen: [spark + .004, mix(.007, .022, smooth(0, .08, spark)), power, 1], uWay: 0, uShow: mix(.28, 1, smooth(0, .11, spark)) }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round((tall ? 300 : 560) * clamp(power, .4, 1))); }
            gl.bindVertexArray(null); over(); gl.depthMask(true); gas.lay(view, 1);
            if (fire && !still && !(G?.arm && after < 0)) { const f = fire.at.map((x, i) => x - at[i]), dot = a => f[0] * a[0] + f[1] * a[1] + f[2] * a[2], z = dot(eye.ahead); if (z > .02) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(view.tri); const m = Math.max(...fire.c) / .30; use('flare', { uR: [w, h], uAt: [dot(eye.right) * k.F / asp / z + c[0], dot(eye.up) * k.F / z + c[1]], uHot: fire.c.map(x => x / .30 * m * (run && after > 0 ? .7 : .5)), uKind: [after > 0 && run ? 1.6 : 1, 0] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); } }
            const nv = G?.night, lamp = G?.lamp;   // what the gun lights up goes into the hall before the sight does. Infrared is there for the tube to see
            if (lamp) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindVertexArray(view.tri); for (const [part, show] of lamp.show.entries()) if (show > 0) { gl.blendFunc(part ? gl.ONE : gl.DST_COLOR, gl.ONE); use('ir', { uR: [w, h], uAt: lamp.at, uFrom: lamp.from ?? [0, -9], uTint: lamp.tints[part], uPart: part, uTime: still ? 0 : t, uShow: show }); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.bindVertexArray(null); }
            if (G?.arm) {
              if (look.times > 1.05 && !still) { bind(0, null); grab(w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(view.tri); use('stir', { uR: [w, h], uC: c, uPic: 0, uTime: t % 600, uSize: big, uWarm: .0011 * Math.sqrt(look.times), uBlow: G.blown * 2.2, uTrace: G.trace ?? [0, 0, 1, 0], uTail: G.tail ?? [0, 0, 1] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); }
              inHand(G.arm, { w, h, c, t: still ? 0 : t, dt, yd: v.sc.yd, acc: v.sc.acc, view, night: nv, still }); if (nv) sighted({ w, h, c, t: still ? 0 : t, live: true, still, night: nv });
            } else if (look && !G?.bare) sighted({ w, h, c, t: still ? 0 : t, look, sight, acc: v.sc.acc, eye: EYE, live: !!G, brass: G?.brass, flash: still ? 0 : blast, still, night: nv, trace: G?.trace, tail: G?.tail, blown: G?.blown });
            close(view, shut);
          },
        },
      };
      v.look = look; Show.draw(to, v.view); return now;
    }
    /** The gas from the player's own gun: thin, a little below the sights, and off down the wind in half a second. In a scope it is too close to be more than a veil. */
    const gasOf = (ahead, s, G, scope) => { const [out, low] = scope ? [.5, .16] : G.gun, p = ahead(out + (scope ? 0 : .5 * (1 - Math.exp(-s * 7))), low - s * .10), quiet2 = size.hush ? .35 : 1; return { uPuff: [p[0] + s * G.wind * (scope ? .02 : .11), p[1], p[2], scope ? .10 + .20 * (1 - Math.exp(-s * 6)) : .05 + .26 * (1 - Math.exp(-s * 8)) * (.6 + .5 * clamp(v.sc.rows[0].ftlb / 2400))], uAge: [.9 + s * 3, (scope ? .07 : .17) * quiet2 * smooth(0, .03, s) * (1 - smooth(.05, .55, s)), 3.7 + (G.shot ?? 0) * 1.9, 1] }; };
    const close = (view, k) => { if (k > .01) { gl.disable(gl.DEPTH_TEST); over(); gl.bindVertexArray(view.tri); use('shade', { uShow: k }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); } gl.disable(gl.BLEND); };
    /** Burning gas and smoke, worked out at half size, before anything is drawn on the main picture: going back and forth between pictures is slow. Then laid over it, first what is behind the bullet, then what is in front. With no bullet, `whole`, all of it is in front. */
    const smokeOver = (w, h, puffs, base, eye, basis, c, F, at, whole) => {
      const gw = Math.ceil(w / 2), gh = Math.ceil(h / 2), sides = whole ? [1] : [0, 1], split = !puffs || whole ? 1e3 : puffs.uPuff.slice(0, 3).reduce((s, x, i) => s + ((i < 2 ? 0 : x) - at[i]) * eye.ahead[i], 0);
      return {
        cook: view => { if (!puffs) return; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.viewport(0, 0, gw, gh); gl.bindVertexArray(view.tri); const u = use('gas', { ...base, uAcc: view.acc, ...puffs, uCam: basis, uR: [gw, gh], uC: c, uF: F, uHalf: 1, uSplit: split, uFireC: [0, 0, 0] }); view.lights(u); for (const side of sides) { gl.bindFramebuffer(gl.FRAMEBUFFER, haze(gw, gh, side).f); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(u.uHalf, side); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); },
        lay: (view, side) => { if (!puffs || !sides.includes(side)) return; gl.disable(gl.DEPTH_TEST); over(); gl.bindVertexArray(view.tri); bind(0, haze(gw, gh, side).t); use('lay', { uPic: 0, uR: [w, h], uShow: 1 }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); },
      };
    };

    /* ---------- the lab: the same shot, thousands of times slower ---------- */
    function lab(now, w, h, t, shut) {
      const asp = w / h, k = bench(p, now, asp), S3 = shapes, muzzle = now.shot === 'muzzle', L = p.L, D = p.D, drift = Math.sin(t * .5) * .01; k.az += drift - v.lean[0] * .10; k.el += v.lean[1] * .05;
      const eye = stand(k, [0, 0, k.at]), cam = { ...eye, near: .012 }, at = eye.at, c = [k.cx, k.cy], tip = [0, 0, now.z * INCH], gone = now.gone * INCH, basis = [...eye.right, ...eye.up, ...eye.ahead], us = now.s * 1e6, shocks = shockAt(now.row.fps), wave = SOUND * 12 * INCH, T = Math.max(0, now.s);
      // the blast leaves the muzzle faster than sound, and the bullet breaks through it a few inches out
      const first = v.sc.rows[0].ftlb, push = clamp(Math.sqrt(first / 1500), .4, 1.6) * loud, blast = muzzle ? { r: wave * T + 1.9 * INCH * push * (1 - Math.exp(-T * 26000)), gas: 1.30 * INCH * push * (1 - Math.exp(-T * 15000)) + .02, level: now.s > 0 ? (size.hush ? .35 : 1) * clamp(T * 4e4) : 0 } : { r: wave * T * 1.15 + D * .6, gas: 0, level: now.s > 0 ? .9 * Math.exp(-T * 2600) : 0 };
      const base = { uEye: at, uAcc: null, uFire: [0, 0, 0], uFireC: [0, 0, 0], uShut: 0, uLamp: .85, uLab: 1, uRig: [Math.cos(k.az), Math.sin(k.az)], uMatte: 9 }, spent = clamp(gone / L), spin = 1 + (muzzle ? now.z : now.s * now.row.fps * 12) / p.twist * TAU, hot = !muzzle && now.s > 0 && spent < 1 ? .45 : 0; if (hot) { base.uFire = [.02, 0, -.02]; base.uFireC = [1, .62, .30].map(x => x * hot * .018); }
      const puffs = muzzle && now.s > 0 ? { uPuff: [0, 0, blast.gas * .8, blast.gas * 1.35], uAge: [.62 + T * 2600, .40 * loud * clamp(T * 5e4), 3.7, 0] } : null, gas = smokeOver(w, h, puffs, base, eye, basis, c, k.F, at);
      v.view = {
        w, h, f: k.F, c, z: 900, t: t * .4, cam, hues: Array(5).fill('#8d96a3'), acc: '#8d96a3', glow: [0, 0, 0, 0, 0], beat: 0, lamp: 1.25, things: muzzle && gun ? [held(0)] : [], dry: true,
        hall: {
          mirror: () => {},
          room: view => { gas.cook(view); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(view.tri); const u = use('lab', { ...base, uAcc: view.acc, uCam: basis, uR: [w, h], uC: c, uF: k.F, uInch: INCH, uFrom: 0, uBul: [tip[2], D, body.long, now.s > 0 && !muzzle ? 1 : muzzle && now.s < 0 ? 1 : 0], uAir: [shocks.slope, shocks.level, .30, body.long - body.front > 0 ? body.front : 0], uBlast: [0, blast.r, blast.gas, blast.level], uWall: [-.001, muzzle ? 0 : 1] }); view.lights(u); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gas.lay(view, 0); },
          air: view => {
            gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); over(); if (!muzzle) { const u = use('plate', { ...base, uAcc: view.acc, uP: view.P, uAt: [0, 0, 0], uSwing: [0, 0, 0], uHang: HOLE[1], uHit: now.s > 0 ? [smooth(0, 1, spent), clamp(D * 2.1, .032, .085) * smooth(0, 1, spent) + 1e-4, .8 * smooth(0, .5, spent) * Math.exp(-Math.max(0, now.s - p.spent) * 9000), 0] : [0, 1, 0, 0], uHitAt: [0, 0], uMany: 0, uSpot: 0, uFade: 1, uFlip: 0 }); view.lights(u); drawMesh(S3.plate); }
            const fade = clamp((now.s - p.spent) / p.spent / .8); if (muzzle || fade < 1) { const u = use('slug', { ...base, uAcc: view.acc, uP: view.P, ...bodySet(), uTip: tip, uGone: gone, uTear: muzzle ? 0 : clamp(spent * 1.1 - .25) * .8 + fade * .9, uSpin: spin, uBlur: 0, uHeat: muzzle ? .55 : .1, uFlip: 0 }); view.lights(u); drawMesh(slug); }
            if (!muzzle && now.s > 0) { gl.bindVertexArray(S3.none); const u = use('shards', { ...base, uAcc: view.acc, uP: view.P, uFrom: [0, 0, -.004], uRight: eye.right, uUp: eye.up, uWent: [now.s * p.end.fps * 12 * INCH, D, L * 1.35, 1] }); view.lights(u); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, body.is === 'slug' ? 900 : 640); gl.bindVertexArray(null); }
            gas.lay(view, 1); close(view, shut);
          },
        },
      };
      Show.draw(to, v.view); v.seenBy = { eye, k, c, asp }; return null;
    }
    /** The lab's measurements, drawn over the picture: a ruler, the bullet's length and its shock wave's angle. */
    function ink(now) {
      const box = v.sc.ink; if (!box) return; if (!now) { if (v.inked) { box.getContext('2d').clearRect(0, 0, box.width, box.height); v.inked = false; } return; }
      const W = box.clientWidth, H = box.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2), x = box.getContext('2d'); if (!W) return; if (box.width !== Math.round(W * dpr) || box.height !== Math.round(H * dpr)) { box.width = Math.round(W * dpr); box.height = Math.round(H * dpr); } v.inked = true; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
      const { eye, k, c, asp } = v.seenBy, at = (y, z) => { const f = [0 - eye.at[0], y - eye.at[1], z - eye.at[2]], dot = a => f[0] * a[0] + f[1] * a[1] + f[2] * a[2], d = dot(eye.ahead); return [(dot(eye.right) * k.F / asp / d + c[0] + 1) / 2 * W, (1 - dot(eye.up) * k.F / d - c[1]) / 2 * H]; }, line = (...pts) => { x.beginPath(); pts.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...q)); x.stroke(); }, small = W < 700, font = Math.round(small ? 14 : 16), say = (s, q, side = 'center') => { x.textAlign = side; x.fillText(s, ...q); };
      x.font = `500 ${font}px ${v.face ??= getComputedStyle(cv).fontFamily}`; x.lineWidth = 1.5; x.strokeStyle = 'rgba(255,255,255,.62)'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(5,6,10,.9)'; x.shadowBlur = 6; const muzzle = now.shot === 'muzzle', D = p.D, L = p.L;
      const low = at(0, 0)[1] + H * (small ? .165 : .235), z0 = muzzle ? 0 : -Math.floor(p.view * .72), z1 = muzzle ? Math.ceil(p.view * .62) : 0; line([at(0, z0 * INCH)[0], low], [at(0, z1 * INCH)[0], low]); for (let i = z0 * 4; i <= z1 * 4; i++) { const X = at(0, i / 4 * INCH)[0]; line([X, low], [X, low + (i % 4 ? 5 : 11)]); if (i % 4 === 0) say(`${Math.abs(i / 4)}`, [X, low + 13 + font]); } say(muzzle ? 'inches from the muzzle' : 'inches from the steel', [at(0, (z0 + z1) / 2 * INCH)[0], low + (small ? 14 : 18) + font * 2.1]);
      const tip = now.z * INCH, base = tip - L + now.gone * INCH, shown = muzzle ? now.z > .1 : now.gone < p.L / INCH * .93; if (!shown) return; const a = at(0, Math.min(tip, muzzle ? tip : 0)), b = at(0, Math.max(base, muzzle ? 0 : -9)), up = low - 7; x.strokeStyle = v.sc.acc; x.lineWidth = 2.5; line([b[0], up - 6], [b[0], up], [a[0], up], [a[0], up - 6]); x.lineWidth = 1.5; const left = (Math.min(tip, muzzle ? tip : 0) - base) / INCH; const size2 = `${left.toFixed(2)} in${!muzzle && now.s > 0 ? ' left' : ''}`, room = W - 8 - x.measureText(size2).width; say(size2, [Math.min(a[0] + 9, room), up - (a[0] + 9 > room ? 11 : 3)], 'left');
      const m = muzzle ? v.facts.out : v.facts.in; if (!m.angle || D > L * .6 || (muzzle ? now.z < .6 : now.s >= 0)) return;   // a slug is as wide as its wave, so only the words give the angle
      const o = at(0, tip + D * .1), s = shockAt(now.row.fps).slope, k1 = at(s * L * .9, tip - L * .9), a1 = Math.atan2(k1[1] - o[1], k1[0] - o[0]), r = Math.abs(at(0, tip - L * .62)[0] - o[0]), turn = Math.PI, from = a1 < 0 ? a1 + 2 * Math.PI : a1; x.setLineDash([4, 5]); line(o, [o[0] + Math.cos(a1) * r * 1.35, o[1] + Math.sin(a1) * r * 1.35]); x.setLineDash([]); x.beginPath(); x.arc(...o, r, turn, from); x.stroke(); const half = (turn + from) / 2; x.textBaseline = 'middle'; say(`${m.angle.toFixed(0)}°`, [o[0] + Math.cos(half) * (r + 10), o[1] + Math.sin(half) * (r + 10)], 'right'); x.textBaseline = 'alphabetic';
    }
    cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); v.aim = [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; }); return Film.add(v);
  }
  Film.sighted = sighted; Film.etch = etch; Film.lay = use; Film.shot = shot; Film.shotPlan = plan; Film.shotFacts = facts; Film.shotWarm = ask;
})(globalThis);
