// Rough flight math for the distance rifles. Shared by the page (as a plain script) and the tests.
// It is a point-mass solver with the two standard drag curves (G1 and G7), in a standard sea-level
// atmosphere (59 F, dry). Good for comparing parts. Not a substitute for a chronograph and
// confirmed data on the range.
(function (root) {
  // Drag coefficient of the G7 reference bullet by Mach number (US Army BRL).
  const G7 = [[0, .1198], [.05, .1197], [.1, .1196], [.15, .1194], [.2, .1193], [.25, .1194], [.4, .1193], [.5, .1194], [.6, .1194], [.65, .1197], [.7, .1202], [.725, .1207], [.75, .1215],
    [.775, .1226], [.8, .1242], [.825, .1266], [.85, .1306], [.875, .1368], [.9, .1464], [.925, .166], [.95, .2054], [.975, .2993], [1, .3803], [1.025, .4015], [1.05, .4043], [1.075, .4034],
    [1.1, .4014], [1.125, .3987], [1.15, .3955], [1.2, .3884], [1.25, .381], [1.3, .3732], [1.35, .3657], [1.4, .358], [1.5, .344], [1.55, .3376], [1.6, .3315], [1.65, .326], [1.7, .3209],
    [1.75, .316], [1.8, .3117], [1.85, .3078], [1.9, .3042], [1.95, .301], [2, .298], [2.05, .2951], [2.1, .2922], [2.15, .2892], [2.2, .2864], [2.25, .2835], [2.3, .2807], [2.35, .2779],
    [2.4, .2752], [2.45, .2725], [2.5, .2697], [2.55, .267], [2.6, .2643], [2.65, .2615], [2.7, .2588], [2.75, .2561], [2.8, .2533], [2.85, .2506], [2.9, .2479], [2.95, .2451], [3, .2424],
    [3.1, .2368], [3.2, .2313], [3.3, .2258], [3.4, .2205], [3.5, .2154], [4, .1933]];
  // The older G1 curve. Some makers publish only this one, mostly for short-range bullets.
  const G1 = [[0, .2629], [.05, .2558], [.1, .2487], [.15, .2413], [.2, .2344], [.25, .2278], [.3, .2214], [.35, .2155], [.4, .2104], [.45, .2061], [.5, .2032], [.55, .202], [.6, .2034], [.7, .2165],
    [.725, .223], [.75, .2313], [.775, .2417], [.8, .2546], [.825, .2706], [.85, .2901], [.875, .3136], [.9, .3415], [.925, .3734], [.95, .4084], [.975, .4448], [1, .4805], [1.025, .5136], [1.05, .5427],
    [1.075, .5677], [1.1, .5883], [1.125, .6053], [1.15, .6191], [1.2, .6393], [1.25, .6518], [1.3, .6589], [1.35, .6621], [1.4, .6625], [1.45, .6607], [1.5, .6573], [1.55, .6528], [1.6, .6474],
    [1.65, .6413], [1.7, .6347], [1.75, .628], [1.8, .621], [1.85, .6141], [1.9, .6072], [1.95, .6003], [2, .5934], [2.05, .5867], [2.1, .5804], [2.15, .5743], [2.2, .5685], [2.25, .563], [2.3, .5577],
    [2.35, .5527], [2.4, .5481], [2.45, .5438], [2.5, .5397], [2.6, .5325], [2.7, .5264], [2.8, .5211], [2.9, .5168], [3, .5133], [3.1, .5105], [3.2, .5084], [3.3, .5067], [3.4, .5054], [3.5, .504], [4, .5006]];
  const SOUND = 1116.45, AIR = .076474, G = 32.174, MIL = .036;        // fps, lb/ft3, ft/s2, inches per yard in one mil
  const STEADY = 1.2;                                                   // Mach number below which flight gets less predictable
  const between = (table, x) => {
    if (x <= table[0][0]) return table[0][1];
    for (let i = 1; i < table.length; i++) if (x <= table[i][0]) { const [a, p] = table[i - 1], [b, q] = table[i]; return p + (q - p) * (x - a) / (b - a); }
    return table.at(-1)[1];
  };

  /** The same lookup for a value that moves a little at a time, as a slowing bullet's does: it starts from where the last one was found. */
  const along = table => { let i = 1; return x => {
    if (x <= table[0][0]) return table[0][1];
    while (i > 1 && x <= table[i - 1][0]) i--; while (i < table.length && x > table[i][0]) i++;
    if (i === table.length) { i--; return table[i][1]; } const a = table[i - 1], b = table[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  }; };

  /**
   * Fly one bullet and record it every `step` yards.
   * load: { grains, g7 } or { grains, g1 }, where g7 and g1 (the drag number, BC) are one figure, or [[mach, bc], ...] slowest first
   * when the maker publishes several. Returns rows of { yd, fps, mach, ftlb, t, drop, path, mil, wind }.
   * path is inches above (+) or below (-) the line of sight, wind is inches of drift in a 10 mph crosswind.
   */
  root.fly = function fly(load, fps, { zero = 100, sight = 1.5, max = 1500, step = 25, wind = 10 } = {}) {
    const rows = [], dt = .001, k = Math.PI * AIR / (8 * 144), drag = along(load.g1 ? G1 : G7), given = load.g1 ?? load.g7, bc = typeof given === 'number' ? () => given : along(given);
    const slow = v => k * drag(v / SOUND) * v * v / bc(v / SOUND);        // ft/s lost per second
    let x = 0, y = 0, vx = fps, vy = 0, t = 0, next = 0;
    while (x / 3 < max + step && vx > 500 && t < 8) {
      if (x / 3 >= next) {
        const v = Math.sqrt(vx * vx + vy * vy);
        rows.push({ yd: next, fps: v, mach: v / SOUND, ftlb: load.grains * v * v / 450437, t, y: y * 12, wind: (t - x / fps) * wind * 5280 / 3600 * 12 });
        next += step;
      }
      const v = Math.sqrt(vx * vx + vy * vy), a = slow(v);
      const mx = vx - a * vx / v * dt / 2, my = vy - (a * vy / v + G) * dt / 2, m = Math.sqrt(mx * mx + my * my);
      const b = slow(m);
      x += mx * dt; y += my * dt; vx -= b * mx / m * dt; vy -= (b * my / m + G) * dt; t += dt;
    }
    const at = root.rowAt(rows, zero), rise = (sight - at.y) / at.yd;
    return rows.filter(r => r.yd <= max).map(({ y, ...r }) => {
      const path = y - sight + rise * r.yd;
      return { ...r, path, mil: r.yd ? -path / (r.yd * MIL) : 0, windMil: r.yd ? r.wind / (r.yd * MIL) : 0 };
    });
  };

  /**
   * Muzzle speed from a given barrel, shifted from the factory's test barrel by the measured change per inch.
   * Pistol cartridges gain a lot over the first few inches and then almost nothing, so theirs is a curve:
   * [[inches, share of top speed], ...] from tests that cut one barrel shorter an inch at a time.
   */
  root.speedAt = (load, inches) => load.curve ? load.fps * between(load.curve, inches) / between(load.curve, load.testBarrel) : load.fps + (inches - load.testBarrel) * load.perInch;
  root.muzzleSpeed = (load, inches) => Math.round(speedAt(load, inches) / 5) * 5;

  /** The farthest distance, to the yard, where test(row) still holds. */
  root.farthest = function farthest(rows, test) {
    let last = null;
    for (let i = 0; i < rows.length; i++) {
      if (test(rows[i])) { last = i; continue; }
      if (last === null) return 0;
      let lo = 0, hi = 1;
      const mix = f => Object.fromEntries(Object.keys(rows[i]).map(k => [k, rows[last][k] + (rows[i][k] - rows[last][k]) * f]));
      for (let n = 0; n < 12; n++) { const mid = (lo + hi) / 2; if (test(mix(mid))) lo = mid; else hi = mid; }
      return Math.round(mix(lo).yd);
    }
    return rows.at(-1).yd;
  };
  root.steadyTo = rows => root.farthest(rows, r => r.mach >= STEADY);
  root.rowAt = (rows, yd) => {
    const i = rows.findIndex(r => r.yd >= yd); if (i < 0) return rows.at(-1); if (rows[i].yd === yd || !i) return rows[i];
    const f = (yd - rows[i - 1].yd) / (rows[i].yd - rows[i - 1].yd);
    return Object.fromEntries(Object.keys(rows[i]).map(k => [k, rows[i - 1][k] + (rows[i][k] - rows[i - 1][k]) * f]));
  };

  /**
   * How much "up" the scope has left after zeroing, in mils: about half its travel, plus the tilt built into
   * the rail and mount, never more than its whole travel. 20 MOA of tilt is 5.8 mil.
   */
  root.upTravel = (travelMil, cantMoa = 0) => travelMil ? Math.min(travelMil, travelMil / 2 + cantMoa * .2909) : null;
  root.dialTo = (rows, up) => up == null ? null : root.farthest(rows, r => r.yd < 100 || r.mil <= up);

  /** Free recoil energy in ft-lb: bullet plus powder gas against the weight of the rifle. */
  root.recoil = (load, fps, pounds) => { const push = (load.grains * fps + load.powder * 4700) / 7000; return push * push / (2 * G * pounds); };

  const erf = z => { const t = 1 / (1 + .3275911 * Math.abs(z)); const v = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-z * z); return z < 0 ? -v : v; };
  /**
   * Rough chance that one shot lands on a square plate, from flights at the normal speed and a little faster and slower.
   * group: five-shot group size in MOA. windMiss: how far off the wind call tends to be, in mph.
   */
  root.hitOdds = function hitOdds(rows, fast, slow, yd, { plate = 12, group = 1, windMiss = 2 } = {}) {
    const aim = group * 1.047 * yd / 100 / 3.07;                        // an average five-shot group is about 3.07 standard deviations wide
    const up = Math.hypot(aim, (root.rowAt(fast, yd).path - root.rowAt(slow, yd).path) / 2), side = Math.hypot(aim, root.rowAt(rows, yd).wind / 10 * windMiss);
    const odds = s => erf(plate / 2 / (s * Math.SQRT2));
    return odds(up) * odds(side);
  };
  /** The same, starting from a load and a muzzle speed. spread: how much that speed varies shot to shot, in fps. */
  root.hitChance = function hitChance(load, fps, yd, { spread = 10, zero, sight, ...rest } = {}) {
    const go = v => root.fly(load, v, { max: yd + 25, ...(zero ? { zero } : {}), ...(sight ? { sight } : {}) });
    return root.hitOdds(go(fps), go(fps + spread), go(fps - spread), yd, rest);
  };
  root.BALLISTICS = { SOUND, STEADY, MIL };
})(globalThis);
