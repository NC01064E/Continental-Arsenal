// What each weapon is good and bad at, worked out from the real thing: its round, weight, length, magazine and action, or its blade.
// contract.js takes stopping power from here, train.js takes handling, and the page where you choose your four shows both. Checked by test/traits.test.mjs.
(function (root) {
  const C = typeof module === 'object' ? require('./course.js') : root.CourseCore; if (!C) return;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const LINED = 3, WHOLE = 100;                // LINED: how many rounds a soft lining stops before it is used up. WHOLE: what someone can take

  /* ---------- stopping power ---------- */
  /**
   * What a round does to whoever it meets, `deep` inches through them. bullet: { name, grains, wide, fps, pellet }. It is all from the round itself, so no two loads are the same:
   * hurt: what a hit in the chest takes, out of 100. It goes by the root of the energy, and is less if the round stops short. shove: its push, in pound-seconds, which is what makes someone stagger.
   * past: how much of it goes through a soft lining, 0 to 1, from the energy on each square inch: that is why a rifle round goes through what stops a bigger, slower one. wear: how much of a rifle plate it uses up.
   */
  function punch(bullet, deep = 9.5, w = C.wound(bullet)) {
    const { grains, wide, fps, pellet } = bullet, energy = Math.max(0, w.energy), got = Math.min(deep, w.depth), bite = energy / (Math.PI / 4 * wide * wide) / 1000;
    return { hurt: 2.95 * Math.sqrt(energy) * clamp(.45 + got / 14, .45, 1) * (w.how === 'opens' ? 1.15 : 1) * (pellet ? .82 : 1), shove: grains * fps / 225218, bite, past: smooth(6, 10, bite), wear: mix(.28, 1.3, smooth(300, 1900, energy)) };
  }
  /** What a blade does. long: inches of blade. oz: its weight. balance: inches from the guard to where it balances: further out, it chops harder. width: of the blade, in inches. blunt: sold without an edge. thrust: the point, not the edge. */
  function edge({ long, oz = null, balance = null, width = null, blunt = false } = {}, thrust = false) {
    const lb = (oz ?? (long > 12 ? 38 : 5)) / 16, slim = !!width && width < 1 && long > 12, heft = Math.sqrt(lb), chop = long > 12 && balance ? clamp(1 + (balance - 4) * .035, .93, 1.14) : 1;
    return thrust ? { hurt: (40 + 5.2 * Math.min(long, 11) + (long > 12 ? 4 * heft : 0)) * (slim ? 1.15 : 1) * (blunt ? .8 : 1), shove: .35 + .16 * lb, past: .8, wear: .2 } : { hurt: (22 + 1.9 * long + 10 * heft) * chop * (slim ? .62 : 1) * (blunt ? .55 : 1), shove: (.22 + .26 * lb) * chop, past: .5, wear: .12 };
  }
  /** What a lining, a plate or a helmet leaves of a hit: something that is stopped still lands, the harder the more it pushes. */
  const kept = (is, p) => is === 'plate' ? Math.min(.5, .05 + .07 * p.shove + .10 * p.past) : is === 'helmet' ? mix(clamp(.03 + .025 * p.shove, .03, .11), 1, p.past) : mix(Math.min(.6, .16 + .13 * p.shove), 1, p.past);
  /** A hit with the hand or with the gun itself. pounds: what the gun weighs, or null for a fist. hurt and shove as in punch(), long: seconds it takes, lands: how far through it that is. A heavy gun hits harder and takes longer. */
  const blow = (pounds = null) => pounds == null ? { hurt: 24, shove: .8, long: .42, lands: .36 } : { hurt: 24 + 3.6 * Math.min(pounds, 12), shove: .95 + .07 * Math.min(pounds, 12), long: .46 + .022 * Math.min(pounds, 12), lands: .38 };
  /** Seconds someone is out of the fight after a push this big. Quick hits add up. */
  const reel = jolt => clamp(.22 + .38 * jolt, .3, 1.5);
  /** Counts it out: how many trigger pulls in the chest it takes, bare and through a lining, and how hard one pushes. many: the pellets that land from one shot. */
  function stops(p, many = 1) {
    const count = soft => { let h = WHOLE, n = 0; while (h > 0 && n < 40) { n++; for (let i = 0; i < many && h > 0; i++) { h -= p.hurt * (soft > 0 ? kept('lining', p) : 1); if (soft > 0 && p.past < .5) soft--; } } return n; }, jolt = p.shove * many;
    return { chest: count(0), lined: count(LINED), jolt };
  }

  /* ---------- handling ---------- */
  /** Usual weights in ounces, for a part whose maker gives none. */
  const USUAL = { 'Lower receiver': 9, 'Upper receiver': 9, Barrel: 28, 'Bolt carrier': 11.6, Action: 30, Chassis: 60, Handguard: 14, Stock: 14, 'Stock or brace': 9, Buffer: 3, 'Buffer tube': 4.3, 'Buffer tube kit': 9, 'Buffer spring': 1.5, Grip: 2.5, Trigger: 2.5, 'Muzzle device': 3, 'Gas block': 1.6, Magazine: 4.5, Suppressor: 15, 'Suppressor cover': 4, 'Weapon light': 5, 'IR laser': 7, 'IR light': 4, Scope: 24, 'Scope mount': 7, 'Scope rings': 5, 'Red dot': 3.8, 'Red dot mount': 1.6, 'Offset red dot': 2, 'Holographic sight': 11, Magnifier: 9, 'Backup sights': 2.8, Foregrip: 2.6, Bipod: 11, Laser: 2, Light: 4 };
  /** Not on the gun while you shoot. */
  const LOOSE = /^(Ammunition|Rear bag|Wind meter|Case|Holster|Spare|Cleaning)/;
  /** What it weighs as you carry it, in pounds, with everything that is fitted. parts: [{ role, oz, qty }]. whole: ounces of the gun itself when it is sold complete, which counts its own magazine. */
  const heft = (parts, whole = 0) => (whole + parts.reduce((n, p) => n + (LOOSE.test(p.role) || whole && p.role === 'Magazine' ? 0 : (p.oz ?? USUAL[p.role] ?? 0) * (p.qty ?? 1)), 0)) / 16;
  /**
   * How a weapon handles, from what it weighs and how long it is. w: { kind, blade, sword, pounds, inches, long }. Estimates, set so that a plain 7 pound carbine and a 2 pound pistol feel as they always have here.
   * walk: how much of your pace it leaves you. raise: seconds to bring it up to your eye. out: seconds to draw it. away: seconds to put it away. loose: how far it wanders from where you look when it isn't up, 1 being usual for its kind.
   * reach: feet from your eye to the end of it: with a wall nearer than that it can't come up.
   */
  function handling({ kind, blade, sword, pounds = 7, inches = 30, long = 4, rounds = 0 }) {
    if (blade) return { walk: clamp(1.07 - .012 * pounds, .98, 1.07), raise: .2, out: sword ? .24 + .03 * pounds : .20, away: sword ? .26 : .16, loose: 1, reach: 0, load: 1 };
    const pistol = kind === 'pistol';
    return {
      walk: clamp(1.056 - .008 * pounds, .88, 1.05), raise: pistol ? clamp(.15 + .022 * pounds, .17, .30) : clamp(.13 + .011 * pounds + .0023 * inches, .20, .46), out: pistol ? clamp(.145 + .025 * pounds, .17, .30) : clamp(.19 + .012 * pounds + .002 * inches, .26, .50),
      away: pistol ? .16 : clamp(.16 + .012 * pounds, .20, .36), loose: pistol ? clamp(1.12 - .055 * pounds, .85, 1.08) : clamp(.62 + .0125 * inches, .85, 1.3), reach: pistol ? 1.35 + Math.max(0, inches - 8) / 12 * .8 : Math.max(1.5, inches / 12 - .35), load: 1 + Math.max(0, rounds - 30) * .005,
    };
  }
  /** How far a shot carries to the ears of the people looking for you, 1 being a plain rifle. ftlb: its energy as it leaves. */
  const loud = (hush, ftlb) => { const size = clamp(Math.log2(Math.max(ftlb, 60) / 60) / 6); return hush ? .18 + .16 * size : .72 + .38 * size; };

  /* ---------- in words ---------- */
  const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], word = n => NUM[n] ?? n, hits = n => `${word(n)} ${n === 1 ? 'hit' : 'hits'}`, up = s => s[0].toUpperCase() + s.slice(1), pounds = v => `${v < 10 ? v.toFixed(1) : Math.round(v)} lb`;
  /**
   * What it is good and bad at. w: what train.js carries: { blade, sword, kind, long, edge, pounds, inches, feed, loads, energy, hush, glass, group, ftlb, hand }. bullet: what a trigger pull sends, with pellets.
   * Gives { marks: [[name, 1 to 5]], good: [2 or 3 lines], bad: [2 or 3 lines], stops }.
   */
  function weigh(w, bullet = null) {
    const h = w.hand ?? handling(w), good = [], bad = [], plus = (k, s) => good.push([k, s]), minus = (k, s) => bad.push([k, s]);
    if (w.blade) {
      const cut = edge(w.edge ?? { long: w.long }), point = edge(w.edge ?? { long: w.long }, true), a = stops(cut), b = stops(point), feet = (C.ARM + w.long / 12 * .8);
      plus(6, 'Silent, and never runs dry'); if (a.chest === 1) plus(5, 'One cut puts someone down'); else if (b.chest === 1) plus(5, 'One thrust puts someone down'); else plus(3, `${up(word(a.chest))} cuts or ${word(b.chest)} thrusts to the body`); if (w.sword) plus(2, `Reaches ${feet.toFixed(1)} feet`); else plus(2, 'You move your fastest with it');
      minus(6, w.sword ? 'No use past the end of the blade' : 'Arm’s length only'); if ((w.last ?? 0) > .68) minus(4, `Slow to swing at ${pounds(w.pounds)}`); else if (w.edge?.blunt) minus(5, 'Sold without an edge, so it cuts poorly'); else if (w.sword && w.edge?.width && w.edge.width < 1) minus(4, 'Made to thrust, and cuts poorly'); minus(3, 'Plates turn it');
      return done({ stops: a, good, bad, marks: [['Stopping power', a.chest === 1 ? 5 : b.chest === 1 ? 4 : w.long >= 6 ? 3 : 2], ['Against armor', 2], ['Handling', w.sword ? clamp(Math.round(6.4 - (w.last ?? .6) * 5), 1, 5) : 5], ['Rounds', 5], ['Quiet', 5], ['Reach', 1]] });
    }
    const p = punch({ ...bullet, pellet: (bullet.pellets ?? 1) > 1 }), many = (bullet.pellets ?? 1) > 1 ? bullet.pellets - 1 : 1, s = stops(p, many), slow = w.loads === 'bolt' ? 1.35 : w.loads === 'pump' || w.loads === 'lever' ? .8 : 0, n = w.feed.rounds;
    if (s.chest === 1) plus(6, many > 1 ? 'One shot up close puts someone down' : 'One hit in the chest puts someone down'); else if (s.chest === 2 && s.jolt > .85) plus(4, 'Two hits in the chest, and the first one staggers them'); if (p.past >= .5) plus(5.5, 'Goes through a soft lining'); if (n >= 25) plus(3.5, `${n} rounds before you reload`); else if (n >= 17) plus(3, w.kind === 'pistol' ? `${n} rounds, a lot for its size` : `${n} rounds before you reload`);
    if (w.hush) plus(4.5, 'Quiet enough that only those nearby hear it'); if (h.raise <= .21) plus(3.2, `Up to your eye in ${h.raise.toFixed(2)} s`); if (h.reach < 1.7) plus(2.4, 'Fits the tightest corner'); if (w.energy < 5.5) plus(2.6, 'Hardly kicks'); if (w.glass) plus(2.2, 'A scope for the long rooms'); plus(1, h.walk > 1.02 ? 'Light enough to run with' : many > 1 ? 'Hard to miss with across a room' : 'Steady once it is up'); if (h.loose <= .92) plus(1.5, 'Points where you look');
    if (s.chest >= 3) minus(6, `Takes ${hits(s.chest)} in the chest`); if (p.past < .5 && s.lined >= 2) minus(s.lined >= 4 ? 5.5 : 3, `A soft lining stops it: ${hits(s.lined)} to get through`); if (n <= 8) minus(5 - n * .12, `Only ${n} rounds`); else if (n <= 11) minus(3.4, `${n} rounds go quickly`); if (w.feed.how === 'one') minus(4.6, 'Loads one round at a time');
    if (slow) minus(4.8, `${up(w.loads === 'bolt' ? 'about 1.4 seconds between shots' : 'you work the action after every shot')}`); if (w.energy > (w.kind === 'pistol' ? 9 : 20)) minus(4.4, 'Kicks hard, so the next shot takes longer'); if (h.raise >= .345) minus(4, `Slow to bring up: ${h.raise.toFixed(2)} s`); if (h.reach >= 2.75) minus(3.8, `${Math.round(w.inches)} inches long, clumsy in tight places`); if (w.pounds >= 9.5) minus(3.9, `${up(pounds(w.pounds))} slows you down`);
    if (!w.hush) minus(w.kind === 'pistol' ? 1.2 : 2, w.kind === 'pistol' ? 'Everyone in the next room hears it' : 'The whole place hears it'); if (many > 1) minus(3.6, 'Spreads out past 60 feet'); if (w.kind === 'pistol') minus(1.1, 'Harder to hold steady at a distance'); if (w.kind === 'rifle' && s.chest > 1) minus(2.6, 'Hits less hard than a full rifle round'); if (w.kind !== 'pistol') minus(.5, 'Slower to draw than a pistol');
    const c = C.covers({ ...bullet, fps: bullet.fps }), list = c.length > 1 ? `${c.slice(0, -1).join(', ')} and ${c.at(-1)}` : c[0]; if (c.includes('cars')) plus(4.3, 'Shoots through walls, counters and cars'); else if (c.length >= 4) plus(3.1, 'Shoots through walls and counters');
    return done({ covers: c.length ? `Goes through ${list}. Stone and thick steel stop it.` : 'Nearly everything stops it.', stops: s, good, bad, marks: [['Stopping power', clamp(Math.round((s.chest === 1 ? 3.4 : s.chest === 2 ? 1.9 : 1) + Math.min(1.7, s.jolt * .68) - .1), 1, 5)], ['Against armor', s.lined <= 1 ? 5 : s.lined === 2 ? 4 : s.lined === 3 ? 3 : s.lined === 4 ? 2 : 1], ['Handling', clamp(Math.round(6.6 - h.raise * 11.5 - Math.max(0, h.reach - 2.6) * .5), 1, 5)], ['Rounds', n >= 28 ? 5 : n >= 18 ? 4 : n >= 12 ? 3 : n >= 7 ? 2 : 1], ['Quiet', w.hush ? w.kind === 'pistol' ? 4 : 3 : w.kind === 'pistol' ? 2 : 1], ['Reach', many > 1 ? 2 : w.kind === 'pistol' ? 3 : w.glass ? 5 : 4]] });
  }
  const done = r => { for (const k of ['good', 'bad']) r[k] = r[k].sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]); return r; };

  const core = { heft, LINED, WHOLE, punch, blow, edge, kept, reel, stops, handling, loud, weigh }; if (typeof module === 'object') module.exports = core; root.Traits = core;
})(globalThis);
