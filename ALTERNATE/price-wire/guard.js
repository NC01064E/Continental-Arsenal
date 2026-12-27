// Those who keep a house with blades: when they may strike, how you see and hear it coming, and what you can do about it.
//
//   const g = Guard.open({ map, level, wave, out })     one for each contract, only where a place says so (map.wardens)
//   g.dress(m)                what somebody new wears and carries. Changes m, and throws only dice of its own
//   g.enter(m)                 where they come in: through the door they were given, or down from something high near you
//   g.rush(m, dt)              somebody with a blade who has nothing better to do: round you, waiting, or at you
//   g.act(m, dt)               the stroke itself, falling and landing, smoke. true when they need nothing else this time
//   g.answer(how, me)          your blade ('blade') or your gun or hand ('hand') against theirs. What it met, or null
//   g.sees(a, b)               false when smoke hangs between two places
//   g.tick(dt)                 whose turn it is
//
// The rules, all of them kept by test/guard.test.mjs:
//   One blade at a time. Whoever has the turn may strike; the others keep their distance, and nobody has it for a moment after a stroke.
//   Every stroke says so three times: the blade is drawn, it catches the light as it goes back, and a step comes before it lands.
//   There are three strokes, and each has its own answer. One from above is short: step back. One across is wide: step back, or meet it. A thrust is long and narrow: step aside.
//   Somebody you can't see gives you more time, and a sound to turn to.
//   A blade can be met by a blade, by a gun held across, or by a blow at the right moment.
//   Smoke hides them, but nobody strikes out of it.
// Lengths are in feet, times in seconds. Knows nothing of the picture.
(function (root) {
  const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), turnTo = a => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  /** The strokes. ready: how long the blade goes back, lands: from there until it is where you were, done: until the stroke is over, rest: how long they stand open after it, reach: how far it goes, wide: how far to each side it still finds you, in radians, cost: how much of a blade's harm it does, part: where it lands. */
  const CUTS = {
    high: { ready: .64, lands: .15, done: .44, rest: 1.00, reach: 5.3, wide: .50, cost: 1.05, part: 'body' },
    flat: { ready: .60, lands: .17, done: .48, rest: 1.15, reach: 5.2, wide: .95, cost: .85, part: 'arm' },
    stab: { ready: .54, lands: .12, done: .40, rest: 1.30, reach: 6.6, wide: .24, cost: .95, part: 'body' },
  };
  /** How much longer they take on the gentler levels, how long nobody strikes after a stroke, how early you may meet one, and how deep a stroke goes that lands. */
  const LEVEL = { quiet: { slow: 1.35, pause: 1.6, window: 1.35, deep: 1 }, open: { slow: 1.12, pause: 1.05, window: 1.12, deep: 1 }, worldwide: { slow: 1, pause: .7, window: 1, deep: 1.5 } };
  /** How long before it lands a stroke can be met: with a blade, and with whatever else you have in your hands. */
  const WINDOW = { blade: .44, hand: .36 }, FRESH = .36 /* a blade held up this short a time ago meets a stroke outright; held up longer it only takes most of it */, HELD = .22, UNSEEN = .30, RING = 12.5, SMOKE = { r: 5.2, last: 3.4, wait: 15, clear: 1.6 }, FALL = 32;
  const COLORS = [ /* cloth, what is under it, the edge, the plates */ { suit: [.017, .019, .024], shirt: [.030, .044, .080], tie: [.42, .37, .28], coat: [.020, .022, .028] }, { suit: [.024, .021, .020], shirt: [.085, .024, .018], tie: [.30, .27, .22], coat: [.028, .024, .022] }, { suit: [.018, .024, .021], shirt: [.034, .058, .046], tie: [.40, .38, .30], coat: [.022, .028, .025] }, { suit: [.028, .029, .033], shirt: [.060, .062, .070], tie: [.46, .21, .09], coat: [.021, .022, .026] } ];
  const HIM = { suit: [.46, .44, .40], shirt: [.020, .021, .026], tie: [.36, .10, .045], coat: [.030, .031, .036] };
  /** Whole numbers from a seed: its own dice, so that nobody else's fall differently. */
  const dice = s => { let a = s >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  /** out: what a contract lends it: { t(), you(), men(), say(what, more), hurt(zone, much, m), send(m, x, z), seek(m, how), floor(x, z), cell(x, z), straight(...), sees(a, b), guns, focus(n), stagger(m, seconds), face(m, x, z, dt, rate) } */
  function open({ map, level = 'open', seed = 1, out }) {
    const L = LEVEL[level] ?? LEVEL.open, d = dice(seed * 7919 + 13), it = { turn: null, free: 0, clouds: [], met: 0, count: { cuts: 0, met: 0, held: 0, drops: 0, smokes: 0 } }; let since = 0, smokedAt = -99, perchAt = -99;
    const t = () => out.t(), you = () => out.you(), bearing = m => { const me = you(); return turnTo(Math.atan2(m.at[0] - me.at[0], m.at[2] - me.at[1]) - me.yaw); }, farOf = m => { const me = you(); return Math.hypot(me.at[0] - m.at[0], me.at[1] - m.at[2]); }, level1 = m => Math.abs(you().y - m.at[1]) < 2.5;
    const cutter = m => !m.down && m.kind === 'blade' && !m.grip && !m.foe, busy = m => m.mode === 'windup' || m.mode === 'swing', cutOf = m => CUTS[m.cut] ?? CUTS.high;

    /* ---------- who they are ---------- */
    it.dress = m => {
      const l = m.look; if (!l) return m; const n = d(); l.wear = 'fold'; l.seed ??= Math.floor(d() * 1e6); if (!m.last && !l.set) l.build = n < .44 ? 'woman' : n < .74 ? 'lean' : n < .92 ? 'broad' : 'big'; const c = m.last ? HIM : COLORS[Math.floor(d() * COLORS.length)]; Object.assign(l, { suit: c.suit, trouser: m.last ? [.030, .031, .036] : c.suit.map(v => v * .82), shirt: c.shirt, tie: c.tie, coat: c.coat, gown: false, beard: 0, lining: 0, gloves: [.013, .012, .012], cover: 'none', helmet: undefined });
      m.helmet = 0; /* light plates on one shoulder and the forearms: they show, and stop little */ const blade = m.kind === 'blade', cover = m.last ? 1 : d(); /* a hood against the rain, or a collar up over the mouth, or neither: never both, so that everybody has a face or a head of hair */ l.hood = cover < (blade ? .5 : .28) ? 1 : 0; l.veil = !l.hood && cover < .80 ? 1 : 0; l.plate = m.last || d() < .75 ? 1 : 0;
      if (blade) { m.long = m.last || d() < .72; l.gun = m.long ? 'sword' : 'blade'; } else if (m.kind === 'pistol' && !m.last) m.both = d() < .5; if (m.last || m.both) l.sheath = 1; else if (blade) l.sheath = 1; m.puffs = m.last ? 3 : blade && d() < .34 ? 1 : 0; return m;
    };
    /** Somebody with a pistol and a short blade: which of the two is in their hand. */
    it.take = (m, blade) => { if (blade === (m.kind === 'blade')) return; m.kind = blade ? 'blade' : m.carries ?? 'pistol'; if (blade) { m.carries ??= 'pistol'; m.kept = m.left; } m.gun = out.guns[m.kind]; if (!blade) m.left = m.kept || m.gun.mag; m.look.gun = blade ? m.last ? 'sword' : 'blade' : m.kind; m.act = 'bare'; m.since = 0; m.barred = t(); m.mode = blade ? 'rush' : 'press'; m.path = null; m.until = t() + (blade ? .34 : .5); m.token = false; m.cover = null; m.shotAt = Math.max(m.shotAt ?? 0, t() + .7); if (it.turn === m && !blade) it.turn = null; out.say('bare', { by: m.id, at: [...m.at], blade }); };

    /* ---------- where they come from ---------- */
    /** The places something high looks down on: [{ from: [x, y, z], to: [x, z] }]. Nobody drops where you can't see it, nor on top of you. */
    it.enter = m => {
      if (m.kind !== 'blade' || m.last || !map.perches?.length || t() - perchAt < 9 || d() > .8) return false; const me = you(), good = map.perches.filter(p => { const dx = p.to[0] - me.at[0], dz = p.to[1] - me.at[1], far = Math.hypot(dx, dz), off = Math.abs(turnTo(Math.atan2(dx, dz) - me.yaw)); return far > 13 && far < 40 && off < 1.05 && Math.abs(out.floor(...p.to) - me.y) < 5 && out.sees(me.eye, [p.to[0], out.floor(...p.to) + 4, p.to[1]]); }); if (!good.length) return false;
      const p = good[Math.floor(d() * good.length)]; perchAt = t(); m.at = [...p.from]; m.fall = { to: p.to, from: p.from, y: out.floor(...p.to), v: 0 }; m.mode = 'perch'; m.act = 'perch'; m.since = 0; m.face = Math.atan2(me.at[0] - p.from[0], me.at[1] - p.from[2]); m.mark = [m.at[0], m.at[2]]; m.until = t() + .85; it.count.drops++; out.say('above', { by: m.id, at: [...m.at] }); return true;
    };

    /* ---------- smoke ---------- */
    /** Whether a line from a to b goes through smoke that is thick enough to hide somebody. */
    it.sees = (a, b) => { for (const c of it.clouds) { const k = smooth(0, .35, c.age) * smooth(SMOKE.last, SMOKE.last - 1, c.age); if (k < .45) continue; const r = c.r * k, v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c.at[0] - a[0], c.at[1] + 3 - a[1], c.at[2] - a[2]], l = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] || 1, s = clamp((v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) / l), dx = v[0] * s - w[0], dy = (v[1] * s - w[1]) * .8, dz = v[2] * s - w[2]; if (dx * dx + dy * dy + dz * dz < r * r * .62) return false; } return true; };
    /** Away, under smoke: to another side of you. Only when you are far enough not to stand in it yourself. */
    function vanish(m) {
      const far = farOf(m); if (!(m.puffs > 0) || t() - smokedAt < SMOKE.wait || far < 10 || far > 45 || !(m.shown > 0)) return false; m.puffs--; smokedAt = t(); it.count.smokes++; it.clouds.push({ at: [...m.at], age: 0, r: SMOKE.r }); m.quietTill = t() + SMOKE.clear; m.act = 'cast'; m.since = 0; m.mode = 'away'; m.until = t() + 2.4; m.path = null; m.token = false; if (it.turn === m) { it.turn = null; it.free = Math.max(it.free, t() + SMOKE.clear); } out.say('smoke', { by: m.id, at: [...m.at] });
      const me = you(), a = Math.atan2(m.at[0] - me.at[0], m.at[2] - me.at[1]); for (const go of [1.1, -1.1, 1.7, -1.7, .7, -.7]) { const b = a + go * (d() < .5 ? 1 : -1), r = clamp(far, 14, 24), x = me.at[0] + Math.sin(b) * r, z = me.at[1] + Math.cos(b) * r; if (out.cell(x, z)) { out.send(m, x, z); return true; } } m.mode = m.kind === 'blade' ? 'rush' : 'press'; return true;
    }

    /* ---------- whose turn it is ---------- */
    it.tick = dt => {
      for (let i = it.clouds.length - 1; i >= 0; i--) if ((it.clouds[i].age += dt) > SMOKE.last) it.clouds.splice(i, 1);
      const h = it.turn; if (h && (h.down || h.kind !== 'blade' || h.mode === 'stagger' && t() - since > .3)) { it.turn = null; it.free = Math.max(it.free, t() + L.pause * .6); } else if (h && !busy(h) && h.mode !== 'recover' && t() - since > 6 && farOf(h) > 9) it.turn = null; /* they never got there: somebody else's turn */
      if (!it.turn && t() >= it.free) { let best = null, least = 34; for (const m of out.men()) if (cutter(m) && (m.mode === 'rush') && !(m.quietTill > t())) { const s = farOf(m) + (level1(m) ? 0 : 12) + (m === it.was ? 5 : 0); if (s < least) { least = s; best = m; } } if (best) { it.turn = best; since = t(); best.until = 0; best.side = d() < .5 ? 1 : -1; best.straightAt = t() + 2.6; } }
    };
    const pickCut = m => { const me = you(), across = Math.abs(me.vel[0] * Math.cos(m.face) - me.vel[1] * Math.sin(m.face)), n = d(); /* whoever only ever steps aside meets the wide one, and whoever only backs off the long one */ const w = { high: 1, flat: .7 + .22 * across, stab: m.long === false ? .4 : .55 + (farOf(m) > 4.6 ? .5 : 0) }; let s = n * (w.high + w.flat + w.stab); for (const k in w) if ((s -= w[k]) <= 0) return k === m.lastCut && d() < .5 ? k === 'high' ? 'flat' : 'high' : k; return 'high'; };

    /** Somebody with a blade, thinking. */
    it.rush = m => {
      const now = t(), me = you(), far = m.far = farOf(m), mine = it.turn === m; if (m.quietTill > now) { if (now > m.until) { m.until = now + .4; } return; }
      if (!m.drawn1 && far < 24 && m.shown > 0) { m.drawn1 = true; if (m.act == null) { m.act = 'bare'; m.since = 0; } out.say('bare', { by: m.id, at: [...m.at], blade: true }); }
      if (m.act === 'bare' && m.since > .34) m.act = null;
      if (mine && m.shown > 0 && level1(m) && m.drawn1 && now >= it.free) { const plan = m.plan ??= pickCut(m), c = CUTS[plan]; if (far < c.reach - .55) { const off = Math.abs(bearing(m)), late = off > 1.05 ? UNSEEN : 0; m.cut = plan; m.plan = null; m.mode = 'windup'; m.act = `${plan}0`; m.since = 0; m.path = null; m.landed = null; m.ready = c.ready * L.slow * (m.wild ? .88 : 1) + late; it.count.cuts++; out.say('windup', { by: m.id, at: [...m.at], cut: plan, unseen: off > 1.05, for: m.ready + c.lands }); return; } }
      if (now < m.until) return; m.until = now + (far < 20 ? .16 : .45) + d() * .08;
      if (m.puffs > 0 && far > 12 && far < 32 && m.shown > .3 && Math.abs(bearing(m)) < .22 && (m.health < m.whole * .7 || mine && far > 17) && vanish(m)) return;
      if (mine) { /* the last stretch is straight; before it they come from the side you are not looking at */
        if (far > 40 || !(m.shown > 0)) { out.send(m, me.at[0], me.at[1]); return; } const a = Math.atan2(m.at[0] - me.at[0], m.at[2] - me.at[1]); if (far > 15 && now < m.straightAt) { const b = a + m.side * .62, r = Math.max(9, far - 9), x = me.at[0] + Math.sin(b) * r, z = me.at[1] + Math.cos(b) * r; if (out.cell(x, z)) { out.send(m, x, z); m.until = now + .32; return; } } if (out.straight(m.at[0], m.at[2], me.at[0], me.at[1])) { m.path = [[me.at[0], me.at[1]]]; m.pi = 0; } else out.send(m, me.at[0], me.at[1]); return;
      }
      /* not their turn: near, but out of reach, and rather where you have to turn your head */
      if (far > 30) { out.send(m, me.at[0], me.at[1]); return; } const a = Math.atan2(m.at[0] - me.at[0], m.at[2] - me.at[1]), way = Math.sign(turnTo(a - me.yaw)) || (m.id % 2 ? 1 : -1); if (far < RING - 3.5 || far > RING + 3.5 || now > (m.driftAt ?? 0)) { m.driftAt = now + 1.4 + d(); for (const go of [.45, .9, -.45, 0]) { const b = a + way * go * (Math.abs(turnTo(a - me.yaw)) > 1.5 ? -1 : 1), x = me.at[0] + Math.sin(b) * (RING + d() * 2), z = me.at[1] + Math.cos(b) * (RING + d() * 2); if (out.cell(x, z)) { out.send(m, x, z); break; } } }
    };

    /* ---------- the stroke ---------- */
    const over = (m, rest, open = 0) => { m.mode = 'recover'; m.act = 'open'; m.since = 0; m.until = t() + (rest + open) * (m.wild ? .62 : 1) * (level === 'quiet' ? 1.2 : 1); m.lastCut = m.cut; it.was = m; it.turn = null; it.free = m.until - rest * .35 + L.pause; };
    /** How long until a stroke lands, or null when none is on its way. */
    it.due = m => busy(m) && !m.landed ? m.mode === 'windup' ? m.ready - m.since + cutOf(m).lands : cutOf(m).lands - m.since : null;
    it.act = (m, dt) => {
      const now = t(), me = you();
      if (m.mode === 'perch') { if (now > m.until) { m.mode = 'fall'; m.act = 'fall'; m.since = 0; const f = m.fall; f.long = Math.sqrt(2 * Math.max(.5, f.from[1] - f.y) / FALL); } return true; }
      if (m.mode === 'fall') { const f = m.fall, u = clamp(m.since / f.long); m.at[0] = f.from[0] + (f.to[0] - f.from[0]) * u; m.at[2] = f.from[2] + (f.to[1] - f.from[2]) * u; m.at[1] = Math.max(f.y, f.from[1] - FALL / 2 * m.since * m.since); if (u >= 1) { m.at[1] = f.y; m.mode = 'land'; m.act = 'land'; m.since = 0; m.vel = [0, 0]; m.mark = [m.at[0], m.at[2]]; out.say('land', { by: m.id, at: [...m.at] }); } return true; }
      if (m.mode === 'land') { if (m.since > .72) { m.act = null; m.mode = 'rush'; m.until = 0; m.fall = null; } return true; }
      if (m.mode === 'away') { if (now > m.until || !m.path && m.since > .8) { m.mode = m.kind === 'blade' ? 'rush' : 'press'; m.act = null; m.until = 0; } else if (m.act === 'cast' && m.since > .4) m.act = null; return false; }
      if (m.act === 'bare' && m.since > .36 && m.kind !== 'blade') m.act = null;
      if (m.mode === 'windup') { const c = cutOf(m), left = m.ready - m.since; if (left > .20) out.face(m, me.at[0], me.at[1], dt, 6.5); /* from here on they are committed: whoever moves now is not followed */ if (left <= .16 && !m.stepped) { m.stepped = true; out.say('strike', { by: m.id, at: [...m.at], cut: m.cut }); } if (left <= 0) { m.mode = 'swing'; m.act = `${m.cut}1`; m.since = 0; m.stepped = false; out.say('swing', { by: m.id, cut: m.cut }); const s = m.cut === 'stab' ? 11 : 7.5; m.shove = [Math.sin(m.face) * s, Math.cos(m.face) * s]; m.shoveEnd = now + (farOf(m) > 3.6 ? .13 : .04); } return false; }
      if (m.mode === 'swing') { const c = cutOf(m); if (!m.landed && m.since >= c.lands) { m.landed = 'air'; const dx = me.at[0] - m.at[0], dz = me.at[1] - m.at[2], far = Math.hypot(dx, dz), ok = far < c.reach && Math.abs(turnTo(Math.atan2(dx, dz) - m.face)) < c.wide + (far < 2.6 ? .5 : 0) && Math.abs(me.y - m.at[1]) < 2.4 && !(m.cut === 'high' && me.low && far > 4.4); if (ok && me.ward?.up && Math.abs(bearing(m)) < .95) { if (now - me.ward.at < FRESH * L.window) { m.landed = 'met'; parried(m, 'blade'); } else { m.landed = 'held'; it.count.held++; out.say('held', { by: m.id, at: point(m) }); out.hurt('arm', m.gun.cost * L.deep * c.cost * HELD * (m.last ? 1.2 : 1), m); } } else if (ok) { m.landed = 'you'; out.say('cut', { by: m.id, hit: true, cut: m.cut }); out.hurt(c.part, m.gun.cost * L.deep * c.cost * (m.last ? 1.2 : 1), m); } else out.say('cut', { by: m.id, hit: false, cut: m.cut }); } if (m.mode === 'swing' && m.since > c.done) over(m, c.rest, m.landed === 'air' ? .35 : m.landed === 'held' ? .2 : 0); return false; }
      if (m.mode === 'recover' && now > m.until) { m.mode = 'rush'; m.act = null; m.until = 0; } return false;
    };
    /** Whether a stroke is on its way right now. */
    it.strikes = () => out.men().some(m => !m.down && busy(m));
    /** Where two blades touch: between the two of you, chest high. */
    const point = m => { const me = you(); return [me.at[0] + (m.at[0] - me.at[0]) * .46, me.eye[1] - .75, me.at[1] + (m.at[2] - me.at[1]) * .46]; };
    function parried(m, how) { const dx = m.at[0] - you().at[0], dz = m.at[2] - you().at[1], l = Math.hypot(dx, dz) || 1, long = (how === 'blade' ? 1.15 : .9) * (m.last ? .72 : 1); m.landed = 'met'; it.met++; it.count.met++; m.shove = [dx / l * 6, dz / l * 6]; m.shoveEnd = t() + .16; it.was = m; it.turn = null; it.free = t() + long + L.pause * .5; out.stagger(m, long); m.act = 'met'; out.focus(how === 'blade' ? .16 : .12); out.say('met', { by: m.id, at: point(m), how }); return { target: m.id, met: how, at: point(m) }; }
    /** You strike, or push your gun out in front of you. If a stroke is on its way to you just then, the two meet. */
    it.answer = (how, me = you()) => { let best = null; for (const m of out.men()) { if (!cutter(m)) continue; const left = it.due(m); if (left == null || left > WINDOW[how] * L.window || farOf(m) > cutOf(m).reach + 1.2 || Math.abs(bearing(m)) > .95 || !level1(m)) continue; if (!best || left < best.left) best = { m, left }; } return best ? parried(best.m, how) : null; };
    /** Whoever carries both, and the one who runs the house: a blade when you are near, a pistol from farther off, and smoke in between. true when they changed something. */
    it.think = m => {
      if (m.down || !(m.both || m.last) || busy(m) || ['stagger', 'recover', 'perch', 'fall', 'land', 'away', 'reload', 'arrive'].includes(m.mode) && !(m.mode === 'reload' && m.far < 8) || m.act === 'thrown') return false; const now = t(), far = farOf(m), blade = m.kind === 'blade'; if (now - (m.barred ?? -9) < 1.4) return false;
      if (m.last) { if (m.health < m.whole * .4) m.wild = true; if (m.puffs > 0 && m.health < m.whole * (m.puffs === 3 ? .78 : m.puffs === 2 ? .52 : .28) && vanish(m)) return true; if (blade && (far > 22 && m.shown > 0 || far > 40)) { it.take(m, false); return true; } if (!blade && far < 15 && m.shown > 0 && level1(m)) { it.take(m, true); return true; } return false; }
      if (!blade && far < 7.6 && m.shown > 0 && level1(m)) { it.take(m, true); return true; } if (blade && far > 17) { it.take(m, false); return true; } return false;
    };
    return it;
  }
  root.Guard = { open, CUTS, LEVEL, WINDOW, SMOKE, HELD, FRESH }; if (typeof module !== 'undefined' && module.exports) module.exports = root.Guard;
})(typeof globalThis !== 'undefined' ? globalThis : this);
