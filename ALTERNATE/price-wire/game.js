// The aiming game. You look through the gun's own sight, and the round lands where you aimed, moved by everything that would move it: the drop on the gun's chart
// at the distance you set, the wind while it flies, the spread the gun has, and how steady you were. Nothing pulls a shot toward the steel.
// The first half is plain math, checked by test/game.test.mjs. The second is the game itself: shot.js draws the hall through the sight, and the page has the rest.
// Angles are in mils, a thousandth of the distance: 3.6 inches at 100 yards. On the steel, x is inches right of its middle and y is inches above it.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, near = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt)), TAU = Math.PI * 2;

  /** Numbers that look random but are the same every time for one seed, so a round can be checked. normal(): the bell curve, one standard deviation wide. */
  function dice(seed = 1) { let a = seed >>> 0; const next = () => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; next.normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(TAU * next()); return next; }

  /* ---------- the chart ---------- */
  /** How many inches one mil covers at a distance. */
  const perMil = yd => yd * .036;
  /** The chart's row at a distance, every number in it, worked out between the two nearest. */
  function rowIn(rows, yd) { let i = 1; while (i < rows.length - 1 && rows[i].yd < yd) i++; const a = rows[i - 1], b = rows[i], k = clamp((yd - a.yd) / (b.yd - a.yd || 1)), o = {}; for (const n of Object.keys(a)) if (typeof a[n] === 'number' && typeof b[n] === 'number') o[n] = mix(a[n], b[n], k); return o; }

  /* ---------- the shooter ---------- */
  /**
   * How far a hold wanders, in mils (one standard deviation, any direction): breathing, and with the breath held. Estimates for a practiced shooter:
   * on a bipod well under an inch at 100 yards, standing with a rifle about three, a pistol in two hands about an inch and a half at 25.
   */
  const HOLDS = { rifle: { rest: [.24, .055], kneel: [1, .36], stand: [2, .82] }, shotgun: { rest: [.7, .22], kneel: [1.4, .55], stand: [2.4, 1.05] }, pistol: { rest: [1.1, .42], stand: [3.4, 1.5] } };
  /** A heavier gun moves less. */
  const steadier = (kind, pounds) => clamp(((kind === 'pistol' ? 2.2 : 8) / Math.max(.5, pounds)) ** .33, .78, 1.3);
  const AIR = 7.5, REFILL = 4.2, SPENT = 2.4;   // seconds: how long a breath lasts, how long it takes to get it back, how long you gasp after running out
  const body = (seed = 1) => { const d = dice(seed); return { t: 0, breath: d() * TAU, air: 1, calm: 0, gasp: 0, rough: 0, pulse: 68, beat: 0, beats: 0, at: Array.from({ length: 10 }, () => d() * TAU) }; };
  /** Moves the shooter on by dt seconds. Holding steadies the aim after half a second, and for as long as the air lasts. */
  function live(s, dt, holding) {
    s.t += dt; const can = holding && s.air > 0 && s.gasp <= 0; s.calm = near(s.calm, can ? 1 : 0, can ? 4.2 : 3, dt);
    if (can) { s.air = Math.max(0, s.air - dt / AIR); if (!s.air) s.gasp = SPENT; } else { s.gasp = Math.max(0, s.gasp - dt); s.air = Math.min(1, s.air + dt / REFILL * (s.gasp > 0 ? .4 : 1)); }
    s.rough = near(s.rough, s.gasp > 0 ? 1 : 0, 3.2, dt);
    s.pulse = near(s.pulse, can ? 74 + (1 - s.air) * 34 : 68, can ? .5 : .16, dt); s.breath += dt * TAU * (.24 + .30 * s.rough) * (1 - s.calm); s.beat += dt * s.pulse / 60; if (s.beat >= 1) { s.beat -= 1; s.beats++; } return s;
  }
  /** How far the aim is wandering right now, in mils: one standard deviation. */
  function sway(s, [free, held]) { const short = smooth(.42, 0, s.air) * s.calm; return mix(mix(free, held, s.calm), free * 1.15, short) * (1 + .45 * s.rough); }
  const WAY = [[.13, .29, .61], [.17, .37, .73]];
  /** Where that puts the aim, off from where it is being pointed: slow wandering, the chest rising, the heart, and the muscles' shake. */
  function offset(s, hold) {
    const size = sway(s, hold), a = s.at, sum = (w, k) => (Math.sin(s.t * TAU * w[0] + a[k]) * .62 + Math.sin(s.t * TAU * w[1] + a[k + 1]) * .60 + Math.sin(s.t * TAU * w[2] + a[k + 2]) * .34) * .76, shake = k => Math.sin(s.t * TAU * 7.3 + a[k]) * .05 + Math.sin(s.t * TAU * 9.7 + a[k + 1]) * .04, thump = Math.exp(-s.beat * 7) * Math.sin(s.beat * 21) * .30, chest = Math.sin(s.breath) * (1 - s.calm) * hold[0] * .75;
    return [size * (sum(WAY[0], 0) + shake(6)) + thump * hold[1] * .4, size * (sum(WAY[1], 3) + shake(7)) + thump * hold[1] + chest];
  }

  /* ---------- the wind ---------- */
  const WINDS = { calm: [0, 1.5, .3], breezy: [4, 9, .22], gusty: [8, 16, .4] };
  /** A round's wind. from: where it blows from, clockwise from straight ahead. off: how much stronger or weaker it is down the hall than at the gun. */
  function weather(kind, d) { const [lo, hi, gust] = WINDS[kind]; let from; do from = d() * TAU; while (Math.abs(Math.sin(from)) < .35); return { kind, base: mix(lo, hi, d()), gust, from, off: d.normal() * .07, at: [d() * TAU, d() * TAU, d() * TAU] }; }
  /** The wind at the gun, t seconds into the round. across: the part that blows across the shot, more than 0 to the right. */
  function windAt(w, t) { const g = Math.sin(t * .43 + w.at[0]) * .55 + Math.sin(t * .97 + w.at[1]) * .30 + Math.sin(t * 1.9 + w.at[2]) * .15, mph = Math.max(0, w.base * (1 + w.gust * g)), from = w.from + Math.sin(t * .31 + w.at[1]) * .14; return { mph, from, across: -Math.sin(from) * mph }; }
  /** Its direction in words, and as an hour on a clock with the steel at 12. */
  function clock(from) { const h = Math.round(((from % TAU) + TAU) % TAU / TAU * 12) % 12 || 12; return { hour: h, words: { 12: 'from ahead', 1: 'from ahead, a little right', 2: 'from the right, ahead', 3: 'from the right', 4: 'from the right, behind', 5: 'from behind, a little right', 6: 'from behind', 7: 'from behind, a little left', 8: 'from the left, behind', 9: 'from the left', 10: 'from the left, ahead', 11: 'from ahead, a little left' }[h] }; }

  /* ---------- the shot ---------- */
  /** Where to point, in mils from the middle of the steel, to hit the middle: against the drop and the drift, less what the scope is dialed for. */
  function holdFor({ rows, yd, across, dial = [0, 0] }) { const r = rowIn(rows, yd), k = perMil(yd); return { mil: [-r.wind * across / 10 / k - dial[0], -r.path / k - dial[1]], drop: r.path, drift: r.wind * across / 10, row: r }; }
  /**
   * Where a round lands. mark: where the sight pointed when it left, in mils from the middle of the steel. dial: what the scope is dialed, in mils up and right.
   * across: the wind on the meter, off: how wrong the meter is for the rest of the way. group: a five-shot group in MOA. fast, slow: flights at a speed one
   * standard deviation above and below. you + wind + gun add up to x and y: your aim, given the wind you could see; the wind you couldn't; and the gun's own spread.
   */
  function land({ rows, fast = rows, slow = rows, yd, mark, dial = [0, 0], across = 0, off = 0, group = 1 }, d) {
    const r = rowIn(rows, yd), k = perMil(yd), s = group * 1.047 * yd / 100 / 3.07, drift = r.wind * across / 10, you = [(mark[0] + dial[0]) * k + drift, (mark[1] + dial[1]) * k + r.path], wind = [drift * off, 0], gun = [d.normal() * s, d.normal() * s + d.normal() * (rowIn(fast, yd).path - rowIn(slow, yd).path) / 2];
    return { x: you[0] + wind[0] + gun[0], y: you[1] + wind[1] + gun[1], you, wind, gun, row: r };
  }
  /** Whether a bullet of a given radius touches the steel. line: its outline, in inches. An edge hit counts. */
  function touches(line, x, y, radius = 0) {
    let inside = false, close = Infinity; for (let i = 0, j = line.length - 1; i < line.length; j = i++) { const [ax, ay] = line[i], [bx, by] = line[j]; if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside; const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)); close = Math.min(close, Math.hypot(x - ax - dx * t, y - ay - dy * t)); }
    return inside || close <= radius;
  }
  /** 0 to 100. 100 within half an inch of the middle, then 9 points less for every inch. A miss is 0, and any hit is worth at least 1. */
  const score = (x, y, hit) => hit ? Math.round(clamp(100 - 9 * Math.max(0, Math.hypot(x, y) - .5), 1, 100)) : 0;
  /** How wide the hits are apart, middle to middle. */
  const spread = shots => { let w = 0; for (const a of shots) for (const b of shots) w = Math.max(w, Math.hypot(a.x - b.x, a.y - b.y)); return w; };
  /** Which way, in words: "3.2 in right, 1.1 in low". */
  function off(x, y, least = .25) { const n = v => `${Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v))} in`, l = []; if (Math.abs(x) >= least) l.push(`${n(x)} ${x > 0 ? 'right' : 'left'}`); if (Math.abs(y) >= least) l.push(`${n(y)} ${y > 0 ? 'high' : 'low'}`); return l.join(', ') || 'dead center'; }
  /** What moved a shot most, in one short sentence. */
  function because({ you, wind, gun, x, y }) { const far = Math.hypot(x, y); if (far <= 1) return ''; const [who, v] = [['Your aim', you], ['The wind changed down the hall', wind], ['The gun’s own spread', gun]].sort((a, b) => Math.hypot(...b[1]) - Math.hypot(...a[1]))[0]; return who === 'Your aim' ? `Your aim was ${off(...v)}.` : `${who}: ${off(...v)}.`; }

  /* ---------- the gun ---------- */
  /** How it loads the next round, from its own description. */
  const actionOf = text => /bolt-action|bolt action/i.test(text) ? 'bolt' : /\bpump\b|\bKSG\b/i.test(text) ? 'pump' : /lever/i.test(text) ? 'lever' : /revolver/i.test(text) ? 'revolver' : 'self';
  /** Seconds until it can fire again. */
  const CYCLE = { bolt: 1.35, pump: .75, lever: .8, revolver: .42, self: .16 };
  /** How far the sight jumps, in mils, from the recoil energy in ft-lb. */
  const jump = (kind, stance, ftlb, hush) => (kind === 'pistol' ? 62 * Math.sqrt(ftlb / 5) : (stance === 'rest' ? 3.4 : 11) * Math.sqrt(ftlb / 14)) * (hush ? .72 : 1) * (kind === 'pistol' && stance === 'rest' ? .8 : 1);
  /** That jump over time, 0 to 1 and back, with a little too far down at the end. s: seconds since the shot. */
  const kick = s => s <= 0 ? 0 : s < .045 ? smooth(0, .045, s) : Math.exp(-(s - .045) * 6.5) * Math.cos((s - .045) * 5.2);
  /** A pistol's slide, 0 closed to 1 all the way back. It is there and back in under a tenth of a second. */
  const slide = s => s <= 0 || s > .088 ? 0 : s < .017 ? s / .017 : s < .034 ? 1 : 1 - smooth(.034, .088, s);
  /** Empty cases by caliber: how long and how wide, in inches. neck: how much narrower they are at the mouth, and less than 0 for a plastic hull. */
  const CASES = { p9: [.754, .39, 0], p380: [.68, .374, 0], p32: [.68, .336, 0], p45: [.898, .476, 0], p357: [1.29, .44, 0], p44: [1.285, .514, 0], p45c: [1.285, .512, 0], p454: [1.383, .512, 0], p500: [1.625, .56, 0], n556: [1.76, .378, 1], blk300: [1.368, .378, .6], x39: [1.524, .447, .8], soc458: [1.575, .541, .4], w308: [2.015, .473, .9], w243: [2.045, .473, 1], cm65: [1.92, .473, 1], cm6: [1.92, .473, 1], prc65: [2.03, .532, 1], g12: [2.75, .88, -1] };
  /** Where an empty case is in the picture, s seconds after it is thrown, or null when it is out of it. how: 'pistol' | 'rifle' | 'lever'. d: its own luck, three numbers around 0. */
  function thrown(s, [long, wide, neck], how, d) {
    if (s < 0 || s > .5) return null; const big = how === 'pistol' ? .172 : .150, [x0, y0, vx, vy] = how === 'pistol' ? [.19, -.16, 5.2, 4.6] : how === 'lever' ? [.02, -.18, .9, 5.4] : [.34, -.40, 5.6, 3.9], near2 = 1 + s * 2.2;
    return { at: [x0 + (vx + d[0]) * s, y0 + (vy + d[1]) * s - 11 * s * s, .5 + d[2] + (how === 'lever' ? 1 : -1) * (24 + d[0] * 5) * s, long * big * near2], is: [wide * big * near2, .010 + .016 * smooth(0, .08, s), smooth(0, .012, s) * (1 - smooth(.34, .5, s)), neck] };
  }
  /** Which way the first aim is off, so that whoever uses a mouse has room left on the desk, or the window, to bring it over. at: the pointer, 0 to 1 across and down. */
  const startOff = (at, d) => at ? [at[0] > .5 ? 1 : -1, at[1] < .5 ? 1 : -1] : [d() < .5 ? -1 : 1, d() < .5 ? -1 : 1];
  /**
   * What the range looks like through night vision with what is fitted. picks: the gun's parts. names: { optic, laser }, as they are said in a sentence. Any gun can be shot through it.
   * Gives { laser, optic, rated, lit, say }. rated: whether the sight's maker lists it for night vision, or null with iron sights. lit: whether it has a reticle that lights up.
   * off: { sight, laser }, true for one that is switched off.
   * A sight that isn't rated has no setting dim enough, so its reticle blooms; one that doesn't light up is just hard to see. An infrared laser shows whatever the sight is.
   */
  function nightFor(picks, names = {}, unlit = new Set(), offered = true, off = {}) {
    const by = role => picks.find(p => p.role === role && p.part && !p.none), sight = by('Scope') ?? by('Holographic sight') ?? by('Red dot'), laser = !!by('IR laser'), rated = sight ? (sight.fit ?? sight.part.fit)?.nightVision === true : null, lit = !!sight && !unlit.has(sight.sku), it2 = names.optic ?? 'this sight', It = it2[0].toUpperCase() + it2.slice(1);
    const sees = sight && lit && off.sight ? `${It} is switched off${rated ? '' : ', and it isn’t rated for night vision'}.` : rated ? `${It} is rated for night vision, so its reticle stays sharp.` : rated === null ? 'Iron sights are hard to see through night vision.' : lit ? `${It} isn’t rated for night vision. Its reticle is too bright and blooms over the target.` : `${It} isn’t rated for night vision. Its reticle doesn’t light up, so it is hard to see.`;
    return { laser, optic: names.optic ?? null, rated, lit, say: `${sees} ${laser ? off.laser ? 'The IR laser is switched off.' : off.sight && lit ? 'The IR laser marks where the gun points.' : rated ? 'The IR laser also marks where the gun points.' : 'Aim with the IR laser instead.' : rated || !offered ? '' : 'An IR laser would mark where the gun points.'}`.trim() };
  }
  /**
   * The magnifier behind the sight, if one is fitted or comes with it: { times, view, name }, or null. times and view are the maker's: its power, and how many degrees it shows.
   * It flips to the side, so it has two settings: out of the way, and its own power. A scope has its own power, and iron sights are out of focus through one.
   */
  function magnifierFor(picks) {
    const by = role => picks.find(p => p.role === role && p.part && !p.none), of2 = p => (p?.fit ?? p?.part.fit)?.magnifier ?? null, sight = by('Holographic sight') ?? by('Red dot');
    return by('Scope') || !sight ? null : of2(by('Magnifier')) ?? of2(sight);
  }
  /**
   * What is fitted that has a switch and shows at the range. does(p): what a part can do, from power.js. night: seen through night vision, which shows infrared ones instead of visible ones.
   * Gives [{ sku, key, kind, say, name, on, laser, beam }]. key: what it is remembered by. on: how it starts. laser: its colour, if it has one. beam: how bright its light is, or 0.
   * Sights start on, and so does infrared, which only night vision shows. Lights and visible lasers start off. The offset sight isn't looked through here, so it isn't listed.
   */
  function switchesFor(picks, does, night = false) {
    const fitted = picks.filter(p => p.part && !p.none && p.sku), by = role => fitted.find(p => p.role === role), sight = by('Scope') ?? by('Holographic sight') ?? by('Red dot'), all = fitted.map(p => [p, does(p) ?? []]), white = all.some(([, l]) => l.some(d => d.kind === 'beam' && d.light === 'white' && !d.spare)), out = []; let spare = !white;
    for (const [p, list] of all) {
      const as = (kind, say, more) => out.push({ sku: p.sku, key: `${kind === 'sight' ? '' : night ? 'ir ' : 'lit '}${p.sku}`, kind, say, name: p.part.name.split(/,| with /)[0], on: kind === 'sight' || night, laser: null, beam: 0, ...more });
      if (out.some(o => o.sku === p.sku)) continue; if (list.some(d => d.kind === 'reticle')) { if (p === sight) as('sight', 'Sight'); continue; }
      const now = list.filter(d => (d.light === 'ir') === night), laser = now.find(d => d.kind === 'laser')?.light ?? null, ray = now.find(d => d.kind === 'beam' && (!d.spare || spare)); if (ray?.spare) spare = false; if (laser || ray) as(laser ? 'laser' : 'light', `${night ? 'IR ' : ''}${laser ? 'laser' : 'light'}`.replace(/^l/, 'L'), { laser, beam: ray?.bright ?? 0 });
    }
    const order = ['sight', 'light', 'laser']; return out.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind));
  }
  /** The scope's knobs turn in clicks of a tenth of a mil. */
  const click = v => Math.round(v * 10) / 10;

  /**
   * How far the sticks of a controller move the aim in dt seconds, in mils. ax: [left x, left y, right x, right y], each -1 to 1 with down more than 0, already eased.
   * half: how many mils half the height of the picture is, so it feels the same through every sight. The right stick crosses it in about a second and a half, at the speed 1; the left one is
   * for the last inch, and both slow down while your breath is held, the way a mouse does.
   */
  const padAim = (ax, calm, dt, half, speed = 1) => { const k = .70 * mix(1, .45, clamp(calm)) * dt * half; return [(ax[2] * speed + ax[0] * .30) * k || 0, -(ax[3] * speed + ax[1] * .30) * k || 0]; };
  /** A knob under a held button: a click at once, a pause, then a run of clicks. Returns how many clicks this frame gives. s: { wait }, kept by the caller. */
  function clicks(s, pressed, held, dt) { if (pressed) { s.wait = .34; return 1; } if (!held) return 0; let n = 0; s.wait -= dt; while (s.wait <= 0) { s.wait += .06; n++; } return n; }

  const core = { padAim, clicks, dice, perMil, rowIn, HOLDS, steadier, body, live, sway, offset, WINDS, weather, windAt, clock, holdFor, land, touches, score, spread, off, because, actionOf, CYCLE, jump, kick, slide, CASES, thrown, startOff, click, nightFor, switchesFor, magnifierFor, AIR, SPENT };
  if (typeof module === 'object') module.exports = core; root.GameCore = core;
  const Film = root.Film, Shot = root.ShotCore; if (!Film?.shot) return;
  /* ---------- what is remembered ---------- */
  const KEY = 'partsLedger.range', ROUND = 5, EYE = 8, calm = Film.calm, G = core;
  const memory = (() => { let m = {}; try { m = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* starts empty */ } if (typeof m !== 'object' || Array.isArray(m)) m = {}; m.best = m.best && typeof m.best === 'object' ? m.best : {}; m.how = m.how && typeof m.how === 'object' ? m.how : {}; m.on = m.on && typeof m.on === 'object' ? m.on : {}; return m; })();
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* only for this visit */ } };
  /** The best round with a gun from one distance: { score, wind, stance }. */
  const bestOf = (id, at) => { const b = memory.best[id]?.[at]; return b && Number.isFinite(b.score) ? b : null; };

  /* ---------- the target, drawn ---------- */
  const STEEL = Shot.silhouette().map(([x, y]) => [x / Shot.INCH, y / Shot.INCH]), OUTLINE = `M${STEEL.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L')}Z`;
  /** The steel with its hits, numbered. Misses close by are shown beside it, and the ones farther off at the edge. */
  function card(shots, big) {
    const at = s => { const w = big ? 11.5 : 9.6, h = big ? 12.6 : 11.8, k = Math.min(1, w / Math.max(1e-6, Math.abs(s.x)), h / Math.max(1e-6, Math.abs(s.y))); return [s.x * k, -s.y * k]; };
    return html`<svg viewBox="${big ? '-12.6 -13.6 25.2 27.2' : '-10.6 -12.8 21.2 25.6'}" class="card" role="img" aria-label="${shots.length ? shots.map(s => `Shot ${s.n}: ${s.hit ? `${s.score} points` : 'a miss'}, ${G.off(s.x, s.y)}`).join('. ') : 'The steel, not hit yet'}"><path class="steel" d="${OUTLINE}"/><circle r="1.88" class="ring"/><circle r="1.5" class="spot"/><circle r=".34" class="mid"/>${shots.map((s, i) => { const [x, y] = at(s); return html`<g class="${s.hit ? 'hit' : 'miss'} ${i === shots.length - 1 ? 'last' : ''}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><circle r="${big ? .82 : 1.15}"/><text y="${big ? .4 : .56}">${s.n}</text></g>`; })}</svg>`;
  }

  /* ---------- the gun in hand ---------- */
  /** What a gun is like to shoot with what is fitted, for the range and for the training rooms. sight: what it is aimed with, from the page. */
  function dress(b, a, sight) {
    const glass = sight.is === 'scope', kind = b.kind === 'pistol' ? 'pistol' : b.kind === 'shotgun' ? 'shotgun' : 'rifle', hush = a.picks.some(p => /^Suppressor$/.test(p.role) && p.part && !p.none);
    const loads = G.actionOf(`${b.title} ${b.codename}`), pounds = Math.max(1, heft(b, a.picks[0].part) / 16 + (isWhole(b) ? 0 : 1.2)) || 8, energy = recoil(a.load, a.fps, isWhole(b) ? pounds : Math.max(6.5, pounds)), bipod = a.picks.some(p => p.role === 'Bipod' && p.part && !p.none), steady = G.steadier(kind, isWhole(b) ? pounds : 9);
    const face = Shot.faceOf({ kind, name: `${b.codename} ${b.title}`, action: loads, is: sight.is }), shell = G.CASES[a.caliber.id] ?? G.CASES[kind === 'pistol' ? 'p9' : kind === 'shotgun' ? 'g12' : 'n556'], flies = glass || loads === 'revolver' || loads === 'bolt' ? null : loads === 'self' ? .014 : .30, dot = kind === 'pistol' && sight.is === 'dot', LONG = kind === 'pistol' ? [2.25, .06] : [2.9, sight.is === 'holo' || sight.is === 'dot' || sight.is === 'peep' && kind === 'rifle' ? .18 : .08];
    const beads = sight.hot && (sight.hot[0] !== .80) ? sight.hot : loads === 'lever' ? /Henry/i.test(b.codename) ? [1, .22, .08] : [.95, .70, .28] : kind === 'rifle' && !glass && sight.is !== 'holo' && sight.is !== 'dot' ? face.form === 3 ? [0, 0, 0] : [.30, 1, .42].map(x => x * .55) : null, bare = !glass && !['holo', 'dot'].includes(sight.is) && a.picks.some(p => p.role === 'Scope');
    return { glass, kind, hush, loads, pounds, energy, bipod, steady, face, shell, flies, dot, LONG, beads, bare, mag: glass || !['holo', 'dot'].includes(sight.is) ? null : G.magnifierFor(a.picks) };
  }

  /* ---------- the real gun, in your hands ---------- */
  const LENS = 1.72, INCHES = 25.4;   // the lens the contracts see a place through when you aim: how large the gun is in front of the lane goes by it
  /**
   * The weapon as the contracts carry it, with its own sights, its glass and your hands, for the range to draw. ready(): whether it is there, or never will be. at(o): how it lies at this moment, for `inHand` in shot.js, or null for
   * the drawn sight. That stays for a gun whose sights can't be made out, for a browser that can't load the hands, and for a version without them.
   */
  function inHands(b, { glass, kind, loads, hush, mag, dot, beads }) {
    const A = root.Arms, M = root.Aims, T = root.Train, Show = root.Show; if (!T?.carry || !A?.ask || !A.pose || !Show?.askHere) return { ready: () => true, at: () => null, why: 'none here' };
    let w = null, state = 'loading', why = '', hold = null, model = null, irons = null, bad = false, last = null; const born = performance.now(), small = Math.min(innerWidth, innerHeight) < 600, give = s => { state = 'none'; why = s; console.info('Range: the drawn sight stays,', s); return true; };
    try { w = T.carry(b); A.ask({ small })?.catch?.(() => { bad = true; }); } catch (e) { give(e.message); }
    function ready() {
      if (state !== 'loading') return true; if (w.lame || bad) return give(w.lame ?? 'no hands'); if (performance.now() - born > 25000) return give('it takes too long'); if (!w.model || !A.ready || ![Show.askHere(Show.toneGLSL), A.early?.(Show.toneGLSL) ?? true].every(Boolean)) return false;
      try { const fit = A.fit(w); hold = A.holdOf(w); if (!hold) return give('no hold'); model = M?.fit?.(w, fit) ?? fit; const v = w.views[0]; irons = kind === 'pistol' && !dot && v.face.form < 2.5 ? A.irons(w) : null; if (!irons && !M?.of(w, v, false)) return give('no line of sight'); state = 'there'; } catch (e) { return give(e.message); } return true;
    }
    /** o: { asp, fit, size, thru, inn, mil, K, sway, up, busy, since, share, still, calm, touch, times, ret, flip, swung, lit, look, stand, blast } */
    function at(o) {
      if (state !== 'there') return null; const v = w.views[0], { asp, still, K, share, sway, busy, thru } = o; Object.assign(v, { ret: o.ret, times: o.times, flip: o.flip, swung: o.swung }); const line = irons ? null : M.of(w, v, o.inn), HF = asp < 1 ? 1.35 * asp ** .34 : 1.35, s2 = o.fit * (thru ? 1 : mix(1.12, 1.55, o.calm)), slips = [0, 1].map(i => still ? 0 : clamp(sway[i] * o.mil * .35, -.03, .03));
      let pose = T.poseOf(w, { asp, F: HF, a: 1, down: 0, load: 0, rack: 0, low: 0, run: 0, up: 0, high: 0, stand: o.stand, k: clamp(o.up / 40), bob: [0, 0], point: K.map(x => x * share / 1000), lag: [0, 0], flip: 0, see: 0, air: 0, swing: null }), GF, long = null;
      if (irons) { const S = o.size / (GF = Math.max(HF, (o.touch ? 6.25 : 5) * s2)), on = K.map(x => x * o.mil * share); pose = A.level(pose, irons, on.map(x => x * S), [(on[0] * .8 + slips[0] * .3) * S, (on[1] * .4 + slips[1] * .3) * S], 1, busy * .014); }
      else {
        const AG = LENS * s2, near2 = (pose.pos[2] + (line.rear[0] - pose.mid[0]) * pose.s), full = thru ? null : kind === 'pistol' ? Math.max(HF, (o.touch ? 6.25 : 5) * s2) : line.eye ? (line.tube ? .30 : .27) * o.fit * near2 / (line.eye.h * pose.s) : AG * 1.7 * 1.35, wide = .80 * o.fit, on = K.map(x => x * share / 1000 * o.mil * 1000 * o.size / AG);
        const q = M.raise({ pose, s: line, HF, AF: AG, full, on, slip: slips.map(x => x * .12 / Math.max(1, AG)), k: 1, cant: busy * .014, wide, ...v.mag && (e => e.to ? { ...e, full: null } : e)(M.swap(w, v, o.fit, AG)) }); pose = q.pose; GF = q.GF; const seen = glass || v.mag ? M.through(1, o.times, v.mag ? v.swung : 1, !!v.mag) : line.tube ? M.through(1, 1) : null;
        long = { s: line, k: 1, F: o.mil * 1000 * o.size, v, times: o.times, ...seen, F1: LENS * o.fit * (thru ? 1 : 1.3), look: o.look }; if (v.mag) M.swing(model, v);
      }
      const n = kind === 'pistol' ? .09 : .06, arms = A.pose({ W: Show.place(pose.mid, pose.s, pose.yaw, pose.pitch, pose.roll, pose.pos), hold, w, seen: 1, pull: still ? 0 : clamp(1 - o.since / n) * +(o.since < n), since: still ? 9 : o.since, still, calm: still, look: 0, fed: null, lean: 0, stand: o.stand, rounds: 9, body: pose.body, load: null, press: null, patch: null, toss: null, coin: null });
      if (irons) { arms.aim = 1; arms.beads = beads ?? v.sight?.hot; } if (long) arms.long = long; A.shift(w, arms); for (const q of model.parts) { q.in = 1; q.flash = 0; }
      const also = [...A.held?.(w, arms) ?? []]; if (A.brass && o.flung && !still && o.flung.s >= .012 && o.flung.s < .7) {   // the empty case: out of the port to the right and up, or over the top of a lever gun, turning over as it falls
        const { s, d } = o.flung, B = A.brass(w), G2 = hold.F?.G, at0 = T.onIt(pose, [kind === 'pistol' ? mix(w.frame[0], w.frame[2], .40) : G2 ? G2.x1 + 190 : mix(w.frame[0], w.frame[2], .42), -14]), F = root.House?.FOOT ?? .816, v = loads === 'lever' ? [.7 + d[0] * .3, 6.2, -1.6] : kind === 'pistol' ? [5.4 + d[0] * .5, 4.3 + d[1] * .5, -.9] : [6.4 + d[0] * .5, 2.7 + d[1] * .5, 1.1];
        const p = [at0[0] + .012 + v[0] * s * F, at0[1] + (v[1] * s - 16.1 * s * s) * F, at0[2] + v[2] * s * F]; if (p[2] > .15) also.push({ model: B.model, mid: [B.long / 2, 0], s: pose.s, yaw: -Math.PI / 2 + s * (19 + d[0] * 6), pitch: s * (7 + d[1] * 5), roll: s * (13 + d[1] * 6), pos: p, fade: 1 });
      }
      /* where a point of the gun is on the screen */ const W3 = Show.place(pose.mid, pose.s, pose.yaw, pose.pitch, pose.roll, pose.pos), spot3 = m => { const p = [0, 1, 2].map(i => W3[i] * m[0] + W3[4 + i] * m[1] + W3[8 + i] * m[2] + W3[12 + i]); return p[2] > .05 ? [p[0] / p[2] * GF / asp + o.look.c[0], p[1] / p[2] * GF + o.look.c[1]] : null; }, mouth = o.laser && Show.laserOf ? Show.laserOf(model, o.laser.sku, o.laser.light) : null;
      const tip = T.onIt(pose, [w.frame[2], 0]), fire = o.blast > .004 && !still ? o.blast * (hush ? .3 : 1) : 0, c = o.look.c;
      last = { pose, GF, s: line ?? irons, goal: K.map(x => x * o.mil * share * o.size), brass: also.length };
      return { thing: { model, ...pose, fade: 1, long }, also, arms, gunF: GF, sight: { eye: EYE, still }, laser: mouth && spot3(mouth), muzzle: [tip[0] / tip[2] * GF, tip[1] / tip[2] * GF, tip[2]], gunFire: fire ? { at: tip, c: [1.4, .85, .4].map(x => x * fire) } : null, flare: fire && !hush && !thru ? { at: [tip[0] / tip[2] * GF / asp + c[0], tip[1] / tip[2] * GF + c[1]], c: [1, .62, .28].map(x => x * fire * .8) } : null };
    }
    return { ready, at, get why() { return why; }, get state() { return state; }, get w() { return w; }, get last() { return last; } };
  }

  /* ---------- the game ---------- */
  let game = null;
  /**
   * it: { b, a, take, name, hue, cue, up, back }. take: what the shot needs (rows, yd, sight, bullet, acc). up: how far the scope can dial, in mils, if known.
   * back(changed): called on the way out; changed is whether the distance is a new one.
   */
  function open(it) {
    if (game) return; const { b, a, take, cue } = it, sight = take.sight, { glass, kind, hush, loads, energy, bipod, steady, face, shell, flies, dot, LONG, beads, bare, mag } = dress(b, a, sight), fast = flown(b, a.load, a.fps + SPREAD), slow = flown(b, a.load, a.fps - SPREAD);
    const STANCES = [['stand', 'Standing'], ...(kind === 'pistol' ? [] : [['kneel', 'Kneeling']]), ['rest', bipod ? 'On the bipod' : 'On a rest']], how = memory.how, first = dials(b).at;
    const wears = `${a.load.name}${sight.name ? `, ${sight.name.replace(/^the /, '')}` : ', iron sights'}`, waits = []; const g = game = { it, phase: 'ready', yd: take.yd, stance: STANCES.some(s => s[0] === how[kind]) ? how[kind] : kind === 'rifle' ? bipod || b.range.max >= 800 ? 'rest' : 'kneel' : 'stand', wind: G.WINDS[how.wind] ? how.wind : 'breezy', shots: [], due: [], marks: new Float32Array(48), aim: [0, 0], push: [0, 0], dial: [0, 0], to: null, keys: new Set(), clock: 0, fired: -9, ready: 0, hits: [], zoom: 1, times: 1, view: how.view === 'night' ? 'night' : 'eye', nv: 0, person: G.body(1), dice: G.dice(1), weather: null, blown: 0, told: 0, held: 0, flung: null, mouse: null };
    /** What has a switch in this view, and whether it is on; and what night vision makes of it. */
    const does = p => root.Power?.of({ role: p.role, sku: p.sku, name: p.part.name }, p.part) ?? [], set = night => G.switchesFor(a.picks, does, night).map(s => ({ ...s, on: memory.on[b.id]?.[s.key] ?? s.on })); let gear = [], nv = null; const real = g.real = inHands(b, { glass, kind, loads, hush, mag, dot, beads }); const lv = { sight: 1, spot: 0, flood: 0, dark: null };
    function rig() { gear = g.gear = set(g.view === 'night'); const ir = set(true), out = k => ir.find(s => s.kind === k)?.on === false; nv = g.sees = G.nightFor(a.picks, { optic: sight.name }, root.Power?.UNLIT, b.slots?.some(s => s.role === 'IR laser'), { sight: out('sight'), laser: out('laser') }); } rig();
    const row = () => G.rowIn(take.rows, g.yd), k = () => G.perMil(g.yd), hold = () => G.HOLDS[kind][g.stance].map(x => x * steady), kickBy = () => G.jump(kind, g.stance, energy, hush);
    g.flip = !!mag && memory.on[b.id]?.magnifier === true; g.swung = +g.flip;
    const range = () => { const zoom = Math.round(clamp(g.yd * .1, sight.low ?? 1, sight.high ?? 1)); g.zoom = g.times = glass ? zoom : g.flip ? mag.times : 1; };

    /* the sight's own reticle, or the one of several that was picked last */
    const marks = sight.reticles ?? [], many = marks.length > 1; g.ret = Math.max(0, marks.findIndex(r => r.key === memory.on[b.id]?.[`reticle ${sight.sku}`])); const etched = () => marks[g.ret] ?? null; const T = root.TrainCore?.padNames ? root.TrainCore : null; g.padded = null;

    /* the page's side of it */
    const box = document.createElement('dialog'); box.className = 'game'; box.dataset.c = it.hue; box.setAttribute('aria-label', `${b.codename} at the range`);
    const icon = d => html`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon" aria-hidden="true"><path d="${d}"/></svg>`, PLUS = 'M8 3v10M3 8h10', MINUS = 'M3 8h10', knob = (say, k2, less, more) => html`<div class="knob k-${k2}" role="group" aria-label="${say}"><button data-do="${k2}-" aria-label="${less}" title="${less}">${icon(MINUS)}</button><span><small>${say}</small><b class="num" data-t="${k2}"></b></span><button data-do="${k2}+" aria-label="${more}" title="${more}">${icon(PLUS)}</button></div>`, line = (key, name, extra = '') => html`<div class="${key}"><dt>${name}</dt><dd>${extra}<b class="num" data-t="${key}"></b> <small data-t="${key}2"></small></dd></div>`;
    box.innerHTML = html`<canvas class="solid" tabindex="0" role="application" aria-label="The view through ${sight.name ?? 'the sights'}. Arrow keys aim, Space holds your breath, Enter fires."></canvas>
      <div class="game-top"><h2>${b.codename.split(' ').map(w => html`<span>${w}</span> `)}</h2><p>${wears}</p><p class="nv-say"></p></div><div class="game-tools"><button class="btn sw" data-do="gear" aria-expanded="false" aria-controls="gear" aria-label="Switches" title="Switches for what is fitted" hidden>${icon('M5 4.2h6a3.8 3.8 0 0 1 0 7.6H5a3.8 3.8 0 0 1 0-7.6M11 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2')}<span>Switches</span></button><button class="btn nv" data-do="night" aria-pressed="false" aria-label="Night vision" title="Night vision (N)">${icon('M1.6 8h2.2M12.2 8h2.2M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6M4 4.2h8a1.6 1.6 0 0 1 1.6 1.6v4.4a1.6 1.6 0 0 1-1.6 1.6H4a1.6 1.6 0 0 1-1.6-1.6V5.8A1.6 1.6 0 0 1 4 4.2')}<span>Night vision</span></button><div class="gear" id="gear" role="group" aria-label="Switches for what is fitted" hidden></div></div><button class="game-out" data-do="leave" aria-label="Leave the range" title="Leave the range (Esc)">${icon('M3.5 3.5l9 9M12.5 3.5l-9 9')}</button>
      <dl class="tele" aria-label="Range readings">${line('far', 'Distance')}${line('wind', 'Wind', new Safe('<svg viewBox="-10 -10 20 20" class="vane" aria-hidden="true"><path d="M0 8V-7M-4.6-2.4 0-7.4 4.6-2.4"/></svg>'))}${line('drop', 'Drop')}${line('drift', 'Drift')}${line('aimat', 'Aim at')}${line('time', 'Flight')}${line('there', 'On arrival')}${line('sway', 'Your sway')}${line('heart', 'Pulse')}</dl>
      <div class="game-card"><div data-t="card"></div><p class="num" data-t="tally"></p></div><p class="call" aria-hidden="true"></p><i class="lands" hidden></i>
      <div class="pad"><div class="knobs">${glass ? html`${knob('Elevation', 'up', 'Dial down one click', 'Dial up one click')}${knob('Windage', 'side', 'Dial left one click', 'Dial right one click')}<button class="btn dope" data-do="dope">Dial the drop</button>${sight.high > sight.low ? knob('Zoom', 'zoom', 'Zoom out', 'Zoom in') : ''}` : mag ? knob('Magnifier', 'zoom', 'Flip the magnifier to the side', `Flip the ${mag.name} in, ${mag.times}×`) : ''}</div>
        <button class="btn breath" data-do="breath" aria-pressed="false"><i></i><span>Hold breath</span></button><button class="btn gold fire" data-do="fire">Fire</button><p class="keys"></p></div>
      <section class="sheet"></section><p class="hear" role="status"></p>`.s;
    document.body.append(box); const el = s => $(s, box), cv = el('canvas.solid'), spot = el('.lands'), call = el('.call'), texts = Object.fromEntries($$('[data-t]', box).map(x => [x.dataset.t, x])), put = (key, v) => { const x = texts[key]; if (x && x.textContent !== v) x.textContent = v; }, hear = s => { el('.hear').textContent = s; };
    const resting = [...Film.live]; for (const v of resting) Film.drop(v); g.others = new Set(resting); document.documentElement.classList.add('gaming'); window.steady?.(true);
    const sayWind = w => { const c = G.clock(w.from); return w.mph < .8 ? 'almost still' : c.words; }, inches = v => `${Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : whole(Math.abs(v))} in`;

    /** The keys, or the buttons of the controller in your hands. */
    function hints() {
      const P = g.padded, zooms = glass && sight.high > sight.low; el('.keys').innerHTML = P ? html`Right stick aims, left stick aims finely${root.Gyro?.on() ? ', and so does tilting it' : ''}. <kbd>${P.l2}</kbd> holds your breath. <kbd>${P.r2}</kbd> fires. ${glass ? html`<kbd>${P.x}</kbd> dials the drop. <kbd>${P.r1}</kbd> and the arrows turn the knobs. ` : ''}${mag || zooms ? html`<kbd>Right</kbd> ${mag ? 'flips the magnifier' : 'zooms'}. ` : ''}<kbd>Down</kbd> is night vision. <kbd>${P.start}</kbd> ends the round.`.s
        : html`Move the mouse to aim. <kbd>Space</kbd> holds your breath. Click to fire. ${mag ? html`<kbd>+</kbd> <kbd>−</kbd> flip the magnifier. ` : ''}${many ? html`<kbd>R</kbd> changes the reticle. ` : ''}<kbd>N</kbd> is night vision.`.s;
    }
    /** On the first page: which controller is connected, and what its buttons do here. */
    function padSays() {
      const P = g.padded, x = el('.padsays'), y = el('.withpad'); root.Gyro?.show(el('.tilt'), P); { const s2 = el('.onpad'); if (s2) s2.hidden = matchMedia('(pointer: coarse)').matches && !P; } if (x) x.textContent = P ? `Connected: ${P.kind === 'PlayStation' ? 'a PlayStation controller' : 'a controller'}.${root.Train?.unheard?.() ?? ''}` : g.odd ? 'This browser doesn’t know your controller’s layout. Chrome, Edge and Safari do.' : '';
      if (y) y.innerHTML = P ? html`Aim with the right stick, and finely with the left one. ${P.r2} fires, ${P.l2} or ${P.l1} holds your breath. ${glass ? `${P.x} dials the drop, and ${P.r1} with the arrows turns the knobs a click at a time. ` : ''}The arrows are for the light (up), the laser (left), night vision (down) and the power of the sight (right). ${P.b} switches the sight off and on${many ? `, and ${P.y} changes the reticle` : ''}.`.s : '';
    }
    /** What the sight shows, on the first page: its reticle, what the marks are worth, and the other ones it has. */
    const glimpse = () => { const r = etched(); if (!r) return ''; return html`<div class="glimpse">${new Safe(Reticle.svg(r, { size: 150 }))}<div><p><b>${r.name}</b></p><p class="soft">${r.say ?? ''}${mag ? ` The magnifier makes it ${mag.times} times bigger, along with the target.` : ''}</p>${r.source ? html`<p class="from">Sizes from <a href="${r.source.url}" target="_blank" rel="noopener">the maker</a>.${r.estimated ? ' What it doesn\'t publish is estimated.' : ''}</p>` : ''}${many ? html`<div class="seg" role="group" aria-label="Reticle">${marks.map((x, i) => html`<button data-set="reticle" data-v="${i}" aria-pressed="${i === g.ret}">${x.short ?? x.name}</button>`)}</div>` : ''}</div></div>`; };
    /** Changes to another of the sight's reticles, and remembers it for this gun. */
    function reticle(i) { if (!many) return; g.ret = (i + marks.length) % marks.length; (memory.on[b.id] ??= {})[`reticle ${sight.sku}`] = etched().key; keep(); cue('tick'); shelf(); const at = el('.glimpse'); if (at) at.outerHTML = glimpse().s; hear(`Reticle: ${etched().name}.`); }

    /** The first page of it, and the last. */
    function sheet(over) {
      const s = el('.sheet'), at = Math.round(g.yd * 3), best = bestOf(b.id, at), seg = (key, list, now, label) => html`<div class="pickone"><span id="g-${key}">${label}</span><div class="seg" role="group" aria-labelledby="g-${key}">${list.map(([v, t]) => html`<button data-set="${key}" data-v="${v}" aria-pressed="${v === now}">${t}</button>`)}</div></div>`;
      if (over) { const shots = g.shots, sum = Math.round(shots.reduce((n, x) => n + x.score, 0) / shots.length), hits = shots.filter(x => x.hit), wide = G.spread(hits), was = best?.score ?? -1; if (sum > was) { (memory.best[b.id] ??= {})[at] = { score: sum, wind: g.wind, stance: g.stance }; keep(); }
        s.innerHTML = html`<div class="score"><p class="big"><b class="num">${sum}</b><span>out of 100</span></p><p class="soft">${was < 0 ? `${b.codename}: your first score from ${feet(g.yd)}.` : sum > was ? `${b.codename}: your best from ${feet(g.yd)}. It was ${was}.` : `${b.codename}: your best from ${feet(g.yd)} is ${was}.`} ${hits.length > 1 ? `${hits.length === 5 ? 'All five' : ['', '', 'Two', 'Three', 'Four'][hits.length]} hits within ${wide.toFixed(1)} in (${(wide / (g.yd * .01047)).toFixed(1)} MOA).` : ''}</p></div>${card(shots, true)}<ol class="shots">${shots.map(x => html`<li><b class="num">${x.score}</b><div><p>${x.hit ? '' : 'Missed, '}${G.off(x.x, x.y)}</p><p class="soft">${G.because(x)}</p></div></li>`)}</ol><div class="row"><button class="btn gold" data-do="again">Shoot again</button><button class="btn" data-do="setup">Change the setup</button><button class="btn" data-do="leave">Leave the range</button></div>`.s; hear(`Round over. ${sum} out of 100.`);
      } else { const near2 = b.range.max <= 250; s.innerHTML = html`<h2>The Range</h2><p class="with">${b.codename}, ${wears}</p><p class="soft">Five shots at a steel silhouette, 12 by 20 inches. The round lands where the chart says it would: it drops, the wind pushes it, and your aim is never quite still. 100 is dead center, and a miss is 0.</p>
        <div class="cols"><div><div class="setup"><label>Distance <output class="num">${feet(g.yd)} (${yards(g.yd)})</output><input type="range" data-set="at" min="${near2 ? 15 : 75}" max="${b.range.max * 3}" step="${near2 ? 15 : 25}" value="${Math.round(g.yd * 3)}"></label>${seg('stance', STANCES, g.stance, 'Position')}${seg('wind', [['calm', 'Calm'], ['breezy', 'Breezy'], ['gusty', 'Gusty']], g.wind, 'Wind')}${seg('view', [['eye', 'By eye'], ['night', 'Night vision']], g.view, 'View')}${root.Train?.sound ? seg('sound', [['', 'On'], ['nomusic', 'No music'], ['off', 'Off']], root.Train.sound.how, 'Sound') : ''}<div class="tilt" hidden></div>${root.Train?.stick ? html`<label class="onpad">Right stick speed <output class="num">${root.Train.stick.speed.toFixed(1)}</output><input type="range" data-set="stick" min=".3" max="2.5" step=".1" value="${root.Train.stick.speed}"></label>` : ''}</div><p class="soft nv-note" ${g.view === 'night' ? '' : 'hidden'}>${nv.say}</p></div><div>${glimpse()}
        <ul class="tips"><li class="mouse">Move the mouse to aim, and click to fire.</li><li class="touch">Drag to aim, and press Fire.</li><li class="withpad"></li><li>Hold your breath to steady the sight. It lasts about seven seconds.</li><li>${glass ? `Dial the drop, or hold over with the marks.${etched()?.step ? ` ${etched().step}` : ''}` : '“Aim at” tells you where to point.'}${mag ? ` The ${mag.name} magnifier is ${mag.times}×. Flip it in and out with + and −.` : ''} The wind keeps changing, so check it before every shot.</li>${bare ? html`<li>No scope is fitted, so this is a plain peep sight. You can add a scope on its page.</li>` : ''}${T ? html`<li>A game controller works too: PlayStation, Xbox and most others. <span class="padsays"></span> <span class="pairing">To connect one, hold Create and PS (Share and PS on a PS4 one, the pair button on an Xbox one) until its light flashes, pick it in the Bluetooth settings of this device, then press any of its buttons here.</span></li>` : ''}</ul><p class="best soft">${best ? html`Your best from here is <b class="num">${best.score}</b>.` : ''}</p></div></div><div class="row"><button class="btn gold" data-do="start">Start</button><button class="btn" data-do="leave">Not now</button></div>`.s; }
      box.classList.toggle('over', !!over); box.classList.add('paused'); g.phase = over ? 'over' : 'ready'; g.padHold = false; padSays(); $('.btn.gold', s).focus({ preventScroll: true });
    }
    function start() {
      if (g.v && (!g.v.ready || !real.ready())) { g.wanted = true; const x = el('[data-do=start]'); if (x) { x.textContent = 'Getting ready'; x.setAttribute('aria-busy', 'true'); } return; } g.wanted = false;   // the round begins by itself the moment the lane is there, not in front of a black window
      const seed = it.seed ?? Math.floor(Math.random() * 2 ** 31), d = g.dice = G.dice(seed); Object.assign(g, { phase: 'round', shots: [], due: [], hits: [], push: [0, 0], dial: [0, 0], to: null, clock: 0, fired: -9, ready: .3, person: G.body(seed + 1), weather: G.weather(g.wind, d), held: 0, latched: false, over: 0 }); waits.length = 0; g.marks.fill(0); range(); const mil = EYE * g.times / 1000, [sx, sy] = G.startOff(g.mouse && [g.mouse[0] / innerWidth, g.mouse[1] / innerHeight], d); g.aim = glass ? [sx * mix(.22, .40, d()) / mil, sy * mix(.08, .28, d()) / mil] : [sx * mix(9, 22, d()), sy * mix(3, 12, d())]; if (kind === 'pistol') g.aim = g.aim.map(x => x * 1.4); g.flung = null; g.inhaled = -9;
      box.classList.remove('paused', 'over'); el('.sheet').textContent = ''; el('.dope') && (el('.dope').disabled = false); tally(); tell(true); call.textContent = ''; call.className = 'call'; cv.focus({ preventScroll: true }); hear(`${feet(g.yd)}. Wind ${Math.round(G.windAt(g.weather, 0).mph)} miles an hour ${sayWind(G.windAt(g.weather, 0))}.`);
    }
    const tally = () => { texts.card.innerHTML = card(g.shots.filter(s => s.down)).s; const l = g.shots.filter(s => s.down); put('tally', l.length ? `${Math.round(l.reduce((n, s) => n + s.score, 0) / l.length)} after ${l.length} of ${ROUND}` : `${ROUND} shots`); };

    /** The readings. They come from the chart, the wind meter and the shooter, and are the same numbers the round will fly by. */
    function tell(now) {
      if (!now && g.clock - g.told < .12) return; g.told = g.clock; const w = G.windAt(g.weather, g.clock), h = G.holdFor({ rows: take.rows, yd: g.yd, across: w.across, dial: g.dial }), r = h.row, mil = v => `${Math.abs(v / k()).toFixed(1)} mil`, x = h.mil[0] * k(), y = h.mil[1] * k(), sw = G.sway(g.person, hold()) * k();
      put('far', feet(g.yd)); put('far2', yards(g.yd)); put('wind', `${w.mph.toFixed(0)} mph`); put('wind2', sayWind(w)); el('.vane').style.rotate = `${w.from + Math.PI}rad`; put('drop', Math.abs(h.drop) < .05 ? 'None' : `${inches(h.drop)} ${h.drop < 0 ? 'low' : 'high'}`); put('drop2', Math.abs(h.drop) < .05 ? '' : mil(h.drop)); put('drift', `${inches(h.drift)} ${Math.abs(h.drift) < .05 ? '' : h.drift > 0 ? 'right' : 'left'}`); put('drift2', mil(h.drift));
      const near2 = Math.max(Math.abs(x), Math.abs(y)) < .25; put('aimat', near2 ? 'The orange spot' : G.off(x, y).split(', ').join(', ')); put('aimat2', near2 || !glass ? '' : [Math.abs(x) >= .25 ? `${mil(x)} ${x > 0 ? 'right' : 'left'}` : '', Math.abs(y) >= .25 ? `${mil(y)} ${y > 0 ? 'up' : 'down'}` : ''].filter(Boolean).join(', ')); put('time', `${r.t.toFixed(2)} s`); put('there', `${whole(r.fps)} fps`); put('there2', `${whole(r.ftlb)} ft-lb`); put('sway', `±${sw.toFixed(1)} in`); put('sway2', g.person.gasp > 0 ? 'out of breath' : g.person.calm > .6 ? 'breath held' : 'breathing'); put('heart', `${Math.round(g.person.pulse)}`); put('heart2', 'bpm');
      if (glass) { put('up', `${Math.abs(g.dial[1]).toFixed(1)}${g.dial[1] < 0 ? ' down' : ' up'}`); put('side', `${Math.abs(g.dial[0]).toFixed(1)}${Math.abs(g.dial[0]) < .05 ? '' : g.dial[0] < 0 ? ' left' : ' right'}`); put('zoom', `${Math.round(g.zoom)}×`); } else if (mag) put('zoom', `${g.flip ? mag.times : 1}×`);
    }

    /** By eye, or through night vision. It changes what is seen, and nothing about where the round goes. */
    function look(view, quiet) { const on = view === 'night'; g.view = memory.how.view = view; keep(); rig(); shelf(); el('.nv').setAttribute('aria-pressed', on); box.classList.toggle('night', on); el('.nv-say').textContent = on ? nv.say : ''; for (const x of $$('[data-set=view]', box)) x.setAttribute('aria-pressed', x.dataset.v === view); const note = el('.nv-note'); if (note) note.hidden = !on; if (!quiet) { cue('clack', { size: .12 }); hear(on ? `Night vision on. ${nv.say}` : 'Night vision off.'); } }

    /** The switches for what is fitted. */
    function shelf() {
      const list = el('.gear'), keys = gear.map(s => s.key).join() + (many ? `,${g.ret}` : '') + (g.padded?.b ?? ''), by = (s, i) => !g.padded ? i + 1 : gear.findIndex(x => x.kind === s.kind) === i ? { light: 'Up', laser: 'Left', sight: g.padded.b }[s.kind] : '', open2 = (gear.length > 0 || many) && (memory.how.gear ?? matchMedia('(min-width:1001px) and (min-height:700px)').matches); el('.sw').hidden = !gear.length && !many; el('.sw').setAttribute('aria-expanded', open2); list.hidden = !open2;
      if (list.dataset.of !== keys) { list.dataset.of = keys; list.innerHTML = html`${gear.map((s, i) => html`<button class="flick" data-do="flick" data-n="${i}"><i></i><span><b>${s.say}</b><small>${s.name}</small></span><kbd>${by(s, i)}</kbd></button>`)}${many ? html`<button class="flick turn" data-do="reticle">${new Safe(Reticle.svg(etched(), { size: 34 }))}<span><b>Reticle</b><small>${etched().name}</small></span><kbd>${g.padded?.y ?? 'R'}</kbd></button>` : ''}`.s; }
      for (const x of $$('.flick[data-n]', list)) x.setAttribute('aria-pressed', gear[x.dataset.n].on);
    }
    function flick(i) { const s = gear[i]; if (!s) return; (memory.on[b.id] ??= {})[s.key] = !s.on; keep(); look(g.view, true); cue('clack', { size: .12 }); cue('tick', { gain: s.on ? .6 : 1 }); hear(`${s.say} ${s.on ? 'off' : 'on'}.${g.view === 'night' ? ` ${nv.say}` : ''}`); }

    /* the shooter's hands */
    const breathe = () => { if (g.clock - (g.inhaled ?? -9) > 2.5 && g.person.air > .3) { g.inhaled = g.clock; cue('inhale'); } }, holding = () => g.phase === 'round' && (g.keys.has('breath') || g.press || g.latched || g.padHold);
    function turn(i, by, quiet) { const v = G.click(clamp(g.dial[i] + by, i ? -2 : -6, i ? it.up ?? 40 : 6)); if (v === g.dial[i]) return false; g.dial[i] = v; if (!quiet) cue('turret'); tell(true); return true; }
    const DO = {
      start, again: start, setup: () => { sheet(); }, leave: () => box.close(), fire, night: () => { look(g.view === 'night' ? 'eye' : 'night'); }, gear: () => { memory.how.gear = el('.gear').hidden; keep(); shelf(); }, flick: x => flick(+x.dataset.n), reticle: () => reticle(g.ret + 1),
      'up-': () => turn(1, -.1), 'up+': () => turn(1, .1), 'side-': () => turn(0, -.1), 'side+': () => turn(0, .1), 'zoom-': () => zoom(1 / 1.2), 'zoom+': () => zoom(1.2),
      dope: () => { g.to = G.click(clamp(-row().path / k(), -2, it.up ?? 40)); g.turned = 0; if (g.to > (it.up ?? 40) - .05) hear('That is all the scope can dial.'); }, breath: () => {},
    };
    function zoom(by) {
      if (g.phase !== 'round') return; if (mag) { const to = by > 1; if (to !== g.flip) { g.flip = to; (memory.on[b.id] ??= {}).magnifier = to; keep(); cue('clack', { size: .3 }); tell(true); hear(to ? `Magnifier in, ${mag.times} power.` : 'Magnifier out of the way.'); } return; }
      if (!glass) return; g.zoom = clamp(by > 1 ? Math.max(g.zoom + 1, Math.round(g.zoom * by)) : Math.min(g.zoom - 1, Math.round(g.zoom * by)), sight.low, sight.high); tell(true); }
    function fire() {
      if (g.phase !== 'round' || g.clock < g.ready || g.shots.length >= ROUND) return; const s = { n: g.shots.length + 1, fired: g.clock }, w = G.windAt(g.weather, g.clock), at = G.land({ rows: take.rows, fast, slow, yd: g.yd, mark: g.mark, dial: g.dial, across: w.across, off: g.weather.off, group: dials(b).group }, g.dice), d = g.dice, big = kickBy();
      Object.assign(s, at, { mark: [...g.mark], dial: [...g.dial], across: w.across, lands: g.clock + at.row.t }); s.hit = G.touches(STEEL, s.x, s.y, take.bullet.wide / 2); s.score = G.score(s.x, s.y, s.hit); g.shots.push(s); g.due.push(s); g.fired = g.clock; g.side = d.normal() * .22 + (kind === 'pistol' ? .10 : .06); g.big = big; g.ready = g.clock + Math.max(G.CYCLE[loads], .16); g.person.pulse += 5;
      const settle = big * (kind === 'pistol' ? .06 : .09); g.push[0] += d.normal() * settle; g.push[1] += Math.abs(d.normal()) * settle + settle * .4; if (loads === 'bolt' || loads === 'pump' || loads === 'lever') g.push = g.push.map(v => v + d.normal() * (g.stance === 'rest' ? .45 : 1.6));
      const weight = clamp(Math.log2(Math.max(take.rows[0].ftlb, 60) / 60) / 6), more = g.shots.length < ROUND; cue('trigger'); later(.008, () => cue('report', { size: weight, hush, part: 'game' })); if (flies != null && (more || loads === 'self')) g.flung = { at: g.clock + flies, d: [d.normal() * .45, d.normal() * .4, d.normal() * .5] }; if (loads === 'bolt') { if (more) later(.28, () => cue('bolt', { dur: 1.05 })); later(.95, () => cue('brass', { size: 1 })); } else if (loads === 'pump' || loads === 'lever') { if (more) later(.2, () => cue('pump', { dur: .5 })); later(.75, () => cue('brass', { size: .7 })); } else if (loads === 'self') later(.55, () => cue('brass', { size: kind === 'pistol' ? .1 : .5 }));
      if (!calm.matches) { navigator.vibrate?.(kind === 'pistol' ? 22 : 34); rumble(.35 + energy / 45, .5, 90); } el('.fire').disabled = true;
    }
    const later = (s, f) => waits.push([g.clock + s, f]);
    function land(s) {
      s.down = true; const far = clamp(g.yd / 900, .08, 1), heard = g.yd * 3 / Shot.SOUND; if (s.hit) { g.hits.push(s); later(heard, () => cue('steel', { far, late: g.yd > 90, seed: s.fired * 1e4 + s.n, part: 'game' })); } else later(heard, () => cue('thud', { far: clamp(g.yd / 400, .15, 1) }));
      g.last = s; tally(); call.innerHTML = html`<b class="num">${s.hit ? s.score : 'Miss'}</b><span>${G.off(s.x, s.y)}</span><small>${G.because(s)}</small>`.s; call.className = 'call'; void call.offsetWidth; call.classList.add('on'); hear(`Shot ${s.n}. ${s.hit ? `${s.score}` : 'Miss'}. ${G.off(s.x, s.y)}.`); if (g.shots.length === ROUND && !g.due.length) g.over = g.clock + Math.max(2.4, heard + 1.4);
    }

    /* A game controller: PlayStation, Xbox and anything else the browser knows the layout of, with the names and the feel the Training Rooms give it (TrainCore in train.js). It counts from the first button or stick that is used. */
    function usePad(names) { if (g.padded === names) return; g.padded = names; box.classList.toggle('padded', !!names); if (names) { g.mouse = null; g.keys.clear(); g.latched = false; } hints(); padSays(); shelf(); }
    const found = () => { const l = [...navigator.getGamepads?.() ?? []].filter(x => x?.connected); const p = l.find(x => x.mapping === 'standard') ?? l[0] ?? null; return root.Gyro ? root.Gyro.pad(p) : p; };
    function read() {
      const p = T ? found() : null; if (!p) { if (g.padded) usePad(null); g.pad = null; g.padHold = false; return null; } if (p.mapping !== 'standard') { if (!g.odd) { g.odd = true; padSays(); hear('This browser doesn’t know this controller’s layout. Chrome, Edge and Safari do.'); } return null; }
      const on = p.buttons.map(x => x.pressed || x.value > .4), was = g.pad ?? on, hit = i => !!on[i] && !was[i], ax = [0, 1, 2, 3].map(i => T.eased(p.axes[i] ?? 0)); g.pad = on; if (!g.padded && (on.some((x, i) => x && !was[i]) || ax.some(v => Math.abs(v) > .2))) usePad(T.padNames(p.id)); return { on, hit, ax, aim: T.fine ? [ax[0], ax[1], T.fine(p.axes[2] ?? 0), T.fine(p.axes[3] ?? 0)] : ax };
    }
    const rumble = (strong, weak, ms) => { if (!g.padded || calm.matches) return; try { found()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) })?.catch?.(() => {}); } catch { /* not every controller shakes */ } };
    const knob2 = { wait: 0 }, ARROWS = [[12, 1, .1], [13, 1, -.1], [14, 0, -.1], [15, 0, .1]], each = kind => { const l = gear.map((s, i) => [s, i]).filter(([s]) => s.kind === kind), to = l[0]?.[0].on; for (const [s, i] of l) if (s.on === to) flick(i); };
    /** Shooting with it. */
    function play({ on, hit, aim }, dt) {
      if (hit(9)) { g.due = []; waits.length = 0; g.latched = false; call.className = 'call'; sheet(); return; }
      g.padHold = !!(on[4] || on[6]); const m = G.padAim(aim, g.person.calm, dt, milPerPixel() * cv.clientHeight / 2, root.Train?.stick?.speed ?? 1); if (m[0] || m[1]) { g.aim[0] += m[0]; g.aim[1] += m[1]; }
      { const tilt = root.Gyro?.tilt(true); if (tilt) { const k2 = .8 * mix(1, .45, clamp(g.person.calm)) * milPerPixel() * cv.clientHeight / 2; g.aim[0] += tilt[0] * k2; g.aim[1] += tilt[1] * k2; } }   // tilted by hand: by the size of the picture too, so it feels the same through every sight
      if (hit(7)) fire(); if (hit(3)) DO.reticle(); if (hit(1)) each('sight'); if (hit(2) && glass) DO.dope();
      if (glass && on[5]) { for (const [b2, i, by] of ARROWS) for (let n = G.clicks(knob2, hit(b2), on[b2], on[b2] ? dt : 0); n > 0; n--) { g.to = null; turn(i, by); } return; }
      if (hit(12)) each('light'); if (hit(14)) each('laser'); if (hit(13)) DO.night(); if (hit(15)) { if (mag) zoom(g.flip ? .5 : 2); else if (glass && g.zoom >= sight.high - .01) { g.zoom = sight.low; tell(true); } else zoom(1.6); }
    }
    /** The pages: the sticks and the arrows move between buttons, Cross presses, Circle goes back, Options starts, and the right stick scrolls. */
    function menu({ on, hit, ax }, dt) {
      const s = el('.sheet'), list = $$('button:not([disabled]),input', s).filter(x => x.offsetParent), mid = x => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, now = list.includes(document.activeElement) ? document.activeElement : null;
      const dx = on[15] - on[14] || (Math.abs(ax[0]) > .5 ? Math.sign(ax[0]) : 0), dy = on[13] - on[12] || (Math.abs(ax[1]) > .5 ? Math.sign(ax[1]) : 0), way = dy && (!dx || Math.abs(ax[1]) >= Math.abs(ax[0])) ? [0, dy] : [dx || 0, 0], key = way.join(), moving = way[0] || way[1]; g.wait2 = Math.max(0, (g.wait2 ?? 0) - dt); if (!moving) { g.wait2 = 0; g.went = null; }
      if (moving && (g.went !== key || !g.wait2)) { g.wait2 = g.went === key ? .11 : .36; g.went = key; if (now?.type === 'range' && way[0]) { now.value = +now.value + way[0] * +now.step; now.dispatchEvent(new Event('input', { bubbles: true })); } else { const n = now ? T.nextBox(mid(now), list.map(mid), way) : 0; if (list[n]) { list[n].focus(); list[n].scrollIntoView({ block: 'nearest' }); } } }
      if (Math.abs(ax[3]) > .1) s.scrollTop += ax[3] * 900 * dt; if (hit(9)) $('.btn.gold:not([disabled])', s)?.click(); else if (hit(0)) now?.click(); else if (hit(1)) { if (g.phase === 'over') sheet(); else box.close(); }
    }

    /** One frame: the shooter breathes, the wind blows, rounds land, and the sight is wherever that leaves it. shot.js draws what this returns. */
    function frame(dt, t, asp, p) {
      dt = Math.min(dt, .05); { const r = read(); if (r) { if (g.phase === 'round') play(r, dt); else menu(r, dt); } } const on = g.phase === 'round', person = g.person, H = hold(); g.clock += dt; const c = g.clock; if ((g.look2 = (g.look2 ?? 0) + dt) > 1) { g.look2 = 0; for (const v of [...Film.live]) if (v !== g.v) { Film.drop(v); g.others.add(v); } }
      const w = g.weather ? G.windAt(g.weather, c) : { across: 0, mph: 0, from: 0 }, was = person.beats, gasped = person.gasp > 0; G.live(person, dt, holding()); if (on) { if (person.beats !== was && person.calm > .5) { cue('heart', { gain: .5 + .5 * (1 - person.air) }); rumble(0, .14, 45); } if (person.gasp > 0 && !gasped) { g.latched = false; g.press = null; cue('exhale'); hear('Out of breath.'); } }
      for (let i = waits.length - 1; i >= 0; i--) if (c >= waits[i][0]) { const f = waits[i][1]; waits.splice(i, 1); f(); }
      if (g.keys.size) { const speed = (person.calm > .5 ? .10 : .26) * (g.hurry = Math.min(3, (g.hurry ?? 1) + dt * 2.4)) / (EYE * g.times / 1000); for (const [key, x, y] of [['ArrowLeft', -1, 0], ['ArrowRight', 1, 0], ['ArrowUp', 0, 1], ['ArrowDown', 0, -1]]) if (g.keys.has(key)) { g.aim[0] += x * speed * dt; g.aim[1] += y * speed * dt; } } else g.hurry = .4;
      if (on && g.mouse && g.mouseIn) { const [mx, my] = g.mouse, W2 = innerWidth, H2 = innerHeight, m = .34 / (EYE * g.times / 1000) * dt; g.aim[0] += (mx >= W2 - 6 ? m : mx <= 5 ? -m : 0); g.aim[1] += (my <= 5 ? m : my >= H2 - 6 ? -m : 0); }
      if (g.to != null) { g.turned += dt * 13; let n = 0; while (g.turned >= 1 && g.to != null) { g.turned--; if (Math.abs(g.dial[1] - g.to) < .05 || !turn(1, Math.sign(g.to - g.dial[1]) * .1, n++ > 0)) g.to = null; } }
      const ease = 1 - Math.exp(-dt * 5); for (const i of [0, 1]) { const m = g.push[i] * ease; g.push[i] -= m; g.aim[i] += m; }
      if (mag) g.swung = calm.matches ? +g.flip : clamp(g.swung + Math.sign(g.flip - .5) * dt / .24); const inn = !!mag && g.swung > .35, thru = g.thru = glass || inn;   // thru: looking through a tube, a scope or the magnifier
      const fit = Math.min(1, asp * (thru ? 1.2 : 1.1)), tall = asp < .85, lean = thru ? 1 : mix(1.15, 1.75, person.calm), size = fit * lean; g.times = glass ? near(g.times, g.zoom, 7, dt) : inn ? mag.times : 1; const mil = EYE * g.times / 1000, h0 = G.holdFor({ rows: take.rows, yd: g.yd, across: w.across, dial: g.dial }).mil, room = [1.5 / mil + Math.abs(h0[0]) + 8, 1.5 / mil + Math.abs(h0[1]) + 8]; g.aim = g.aim.map((v, i) => clamp(v, -room[i], room[i]));
      const sway = G.offset(person, H), since = c - g.fired, still = calm.matches, up = still && since > .1 ? 0 : G.kick(since) * (g.big ?? 0) * (still ? .3 : 1), K = [up * (g.side ?? 0), up], busy = still || loads === 'self' || !g.shots.length || g.shots.length >= ROUND ? 0 : Math.sin(Math.PI * clamp((since - .22) / Math.max(.05, G.CYCLE[loads] - .30))) ** 2, work = [busy * 1.5, -busy * 2.6].map(x => x * (g.stance === 'rest' ? .4 : 1) * (kind === 'pistol' ? 2.2 : 1)); g.mark = [g.aim[0] + sway[0] + K[0] + work[0], g.aim[1] + sway[1] + K[1] + work[1]]; const share = thru ? 0 : .62, on2 = [g.mark[0] - K[0] * share, g.mark[1] - K[1] * share], jumped = clamp(Math.abs(up) / 5), rock = still ? 0 : 1;
      for (const s of [...g.due]) if (c >= s.lands) { g.due.splice(g.due.indexOf(s), 1); land(s); }
      if (on && g.over && c >= g.over) sheet(true); const steel = [-on2[0] * mil, -on2[1] * mil], L = g.hits.at(-1), latest = g.shots.filter(s => s.down).at(-1), after = latest ? c - latest.lands : -1, hit = !!latest?.hit; g.hits.slice(0, -1).forEach((s, i) => g.marks.set([s.x * Shot.INCH, s.y * Shot.INCH, clamp(p.D * 2.1, .032, .085), 5.3 + s.x * Shot.INCH * 31], i * 4)); if (L && !hit) g.marks.set([L.x * Shot.INCH, L.y * Shot.INCH, clamp(p.D * 2.1, .032, .085), 5.3 + L.x * Shot.INCH * 31], (g.hits.length - 1) * 4);
      const swing = [0, 0, 0]; if (rock) for (const s of g.hits) { const e = c - s.lands, pow = clamp(Math.sqrt(s.row.ftlb / 1800), .22, 1.4); if (e > 9) continue; swing[0] += Math.sin(e * 3.1) * Math.exp(-e * .5) * .13 * pow; swing[1] -= Math.sin(e * 6.3) * Math.exp(-e * .7) * .075 * pow * s.x / 3; swing[2] -= Math.sin(e * 15) * Math.exp(-e * 2.4) * .17 * pow * clamp(.75 - s.y / 12, .1, 1.5); }
      const blow = w.across; g.blown += blow * .27 * dt; let trace = null, tail = null; const fly = g.due.at(-1); if (fly && thru && !still && g.times >= 5) { const path = s => { let i = 1; const R = take.rows; while (i < R.length - 1 && R[i].t < s) i++; const r = G.rowIn(R, mix(R[i - 1].yd, R[i].yd, clamp((s - R[i - 1].t) / (R[i].t - R[i - 1].t || 1)))), m = G.perMil(Math.max(8, r.yd)); return [steel[0] + (fly.mark[0] + fly.dial[0] + r.wind * fly.across / 10 / m) * mil, steel[1] + (fly.mark[1] + fly.dial[1] + r.path / m) * mil, Math.max(.010, 1.1 / m * mil)]; }, e = c - fly.fired, a1 = path(e), a0 = path(Math.max(0, e - .055)); trace = [...a1, smooth(.05, .13, e)]; tail = a0; }
      const eye = Math.min(.85, jumped * 1.1), lag = still ? 0 : 1, wob = [sway[0] * mil, sway[1] * mil], look = { times: g.times, pattern: g.ret, size, from: p.Z / g.times, steel, c: tall ? [0, .30] : [0, .02], roll: K[0] * .004 * rock + busy * (glass ? .006 : .014), blur: thru ? .009 * eye + (glass ? .0045 * smooth(.02, .25, Math.abs(g.times - g.zoom) / g.zoom) : 0) : 0, pupil: thru ? [clamp(-wob[0] * .5, -.12, .12) + .30 * eye + .10 * busy, clamp(-wob[1] * .5, -.12, .12) - .26 * eye + .13 * busy, mix(mix(1.14, .52, eye), .98, busy)] : [0, 0, 9], mid: thru ? [inn ? (1 - smooth(.35, 1, g.swung)) * 2.1 : 0, 0] : [clamp(wob[0] * .35 * lag, -.03, .03) + K[0] * mil * share * 1.0, clamp(wob[1] * .35 * lag, -.03, .03) + K[1] * mil * share * .86], mark: thru ? [0, 0] : [K[0] * mil * share, K[1] * mil * share], form: [face.form, face.wide, face.round, face.tone], ring: dot ? .185 : { 5: .5, 7: .54, 8: .52 }[face.form] ?? 0, hot: beads, act: null }; if (inn) { look.tube = sight.is === 'holo' ? 1 : 2; look.wide = .80 * Math.min(1, mag.view * mag.times / 22.5); }
      if (!thru) { const n = g.shots.length, cocks = Math.max(.12, G.CYCLE[loads] - .24), reset = still ? 1 : smooth(cocks, cocks + .17, since); look.act = [still || loads !== 'self' || kind !== 'pistol' ? 0 : G.slide(since), n && n < ROUND ? 1 - reset : n >= ROUND ? 1 : 0, loads === 'revolver' && n ? -TAU / face.round * (n - 1 + (n < ROUND ? reset : 0)) : 0, dot ? 0 : face.teeth]; }
      const brass = still || !g.flung ? null : G.thrown(c - g.flung.at, shell, loads === 'lever' ? 'lever' : kind === 'pistol' ? 'pistol' : 'rifle', g.flung.d);
      if (on) { tell(); el('.breath i').style.scale = `${person.air.toFixed(3)} 1`; const hot = holding(), b2 = el('.breath'); if (g.pressed !== hot) { g.pressed = hot; if (hot) breathe(); b2.setAttribute('aria-pressed', hot); $('span', b2).textContent = hot ? 'Holding' : 'Hold breath'; } b2.classList.toggle('low', person.gasp > 0 || person.air < .3); const can = c >= g.ready && g.shots.length < ROUND; if (el('.fire').disabled === can) el('.fire').disabled = !can; }
      const show = latest && after >= 0 && after < 2.2 && on; if (spot.hidden === !!show) spot.hidden = !show; if (show) { const W = cv.clientWidth, HH = cv.clientHeight, x = steel[0] + latest.x / k() * mil, y = steel[1] + latest.y / k() * mil, px = [clamp((x * size / asp + look.c[0] + 1) / 2 * W, 14, W - 14), clamp((1 - y * size - look.c[1]) / 2 * HH, 14, HH - 14)]; spot.style.translate = `${px[0].toFixed(1)}px ${px[1].toFixed(1)}px`; spot.style.opacity = 1 - smooth(1.5, 2.2, after); spot.className = `lands ${hit ? 'hit' : ''}`; }
      const on3 = g.nv = still ? +(g.view === 'night') : Math.abs(g.nv - (g.view === 'night')) < .01 ? +(g.view === 'night') : near(g.nv, +(g.view === 'night'), 11, dt), seen2 = (x, y) => [x * size / asp + look.c[0], y * size + look.c[1]], beam = g.dial.map((v, i) => (K[i] * share + v) * mil), flare = nv.rated ? -1 : nv.rated === false && nv.lit ? 1 : 0; let night = null, lamp = null;
      /* what is switched on, each coming up in its own time */
      if (lv.dark !== g.view) { lv.dark = g.view; lv.spot = lv.flood = 0; } const lit2 = gear.filter(s => s.on && s.kind !== 'sight'), red = lit2.find(s => s.laser), ray = Math.max(0, ...lit2.map(s => s.beam)), wide = lit2.some(s => s.kind === 'light'), ease2 = (k2, to) => lv[k2] = still || Math.abs(lv[k2] - to) < .004 ? to : near(lv[k2], to, 18, dt), glow = ease2('sight', gear.find(s => s.kind === 'sight')?.on === false ? 0 : 1), spot2 = ease2('spot', red ? 1 : 0), flood = ease2('flood', ray); look.lit = glow; if (red) { g.beamed = red.laser; g.beamer = red.sku; }
      if (spot2 || flood) { const ir = g.view === 'night', far = Math.min(1, 75 / g.yd); lamp = { at: [...seen2(...beam), Math.max(.22 * mil * size, .0032), Math.max(wide ? ir ? .30 : .34 : .17, (wide ? 24 : 2.6) * mil * size)], from: thru ? null : [look.c[0] + (kind === 'pistol' ? .02 : .10) + K[0] * mil * share, -1.06], tints: ir ? [[1, 1, 1], [1, 1, 1], [1, 1, 1]] : [[1, .97, .90], g.beamed === 'green' ? [.12, 1, .22] : [1, .07, .05], [1, .97, .90]], show: ir ? [flood * .32, spot2, 0] : [flood * .85 * far, spot2, flood * (.35 + .65 * far)] }; }
      if (on3) { if (nv.optic && nv.lit) { const base = look.hot ?? sight.hot ?? [1, .10, .07]; look.hot = base.map(x => mix(x, flare > 0 ? x * 1.3 : 1.05, on3)); } night = { on: on3, bloom: [...seen2(...look.mark), flare * glow, (flare < 0 ? .024 : thru ? .11 : .09) * size], soft: nv.optic && !nv.lit ? .006 : 0 }; }
      const there = real.ready(); if (there && g.wanted && g.v?.ready && !on) queueMicrotask(() => { if (g.wanted) start(); });
      const arm = !there ? null : real.at({ asp, fit, size, thru, inn, mil, K, sway, up, busy, since: g.shots.length ? since : 9, share, still, calm: person.calm, touch: g.padded ? false : matchMedia('(pointer:coarse)').matches, times: g.times, ret: g.ret, flip: g.flip, swung: g.swung, look, stand: kind === 'pistol' && root.CourseCore?.stance?.({ kind, far: g.yd * 3, aim: true }) || 0, blast: since >= 0 && since < .07 ? 1 - since / .07 : 0, laser: lamp && spot2 && !thru ? { sku: g.beamer, light: g.view === 'night' ? 'ir' : g.beamed } : null, flung: g.flung ? { s: c - g.flung.at, d: g.flung.d } : null });
      if (lamp && arm && !thru) lamp.from = arm.laser ?? [arm.muzzle[0] / asp + look.c[0], arm.muzzle[1] + look.c[1]];   // the beam leaves the laser on the gun you hold
      if (real.last) real.last.ray = lamp?.from && spot2 ? [lamp.from, lamp.at.slice(0, 2)] : null;
      return { arm, bare: !there, look, night, lamp, since: still ? -1 : since > 3 ? -1 : since, after: after < 0 ? -1 : after, hit, at: hit ? [latest.x * Shot.INCH, latest.y * Shot.INCH] : [clamp((latest?.x ?? 0) * Shot.INCH, -1.7, 1.7), 0], dust: [0, latest ? clamp(latest.y * Shot.INCH, -.98, 1.1) : 0, p.Z + 2.2], marks: g.marks, many: Math.min(12, g.hits.length - (hit ? 1 : 0)), swing, wind: still ? 0 : blow, blown: g.blown, shake: clamp((g.big ?? 0) / 40, .15, .8), trace, tail, gun: arm && !thru ? [LONG[0], -arm.muzzle[1] / (EYE * size) * LONG[0]] : LONG, brass, shot: g.shots.length };
    }

    /* mouse, touch and keys */
    const milPerPixel = () => 2 / cv.clientHeight / (EYE * g.times / 1000 * Math.min(1, cv.clientWidth / cv.clientHeight * (g.thru ? 1.2 : 1.1)) * (g.thru ? 1 : mix(1.15, 1.75, g.person.calm))); const at = new Map();
    cv.addEventListener('pointermove', e => { if (g.phase !== 'round') return; const was = at.get(e.pointerId); at.set(e.pointerId, [e.clientX, e.clientY]); if (!was || (e.pointerType !== 'mouse' && !e.buttons)) return; const slow2 = (e.pointerType === 'mouse' ? .55 : .85) * mix(1, .5, g.person.calm) * milPerPixel(); g.aim[0] += (e.clientX - was[0]) * slow2; g.aim[1] -= (e.clientY - was[1]) * slow2; });
    cv.addEventListener('pointerdown', e => { at.set(e.pointerId, [e.clientX, e.clientY]); if (e.pointerType !== 'mouse') { try { cv.setPointerCapture(e.pointerId); } catch { /* already gone */ } return; } if (e.button === 0) fire(); else if (e.button === 2) g.keys.add('breath'); });
    box.addEventListener('pointermove', e => { if (g.padded) { if (e.pointerType === 'mouse' && Math.hypot(e.movementX ?? 0, e.movementY ?? 0) < 3) return; usePad(null); } if (e.pointerType === 'mouse') { g.mouse = [e.clientX, e.clientY]; g.mouseIn = true; } }); box.addEventListener('pointerdown', e => { usePad(null); g.mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null; }); box.addEventListener('pointerleave', () => { g.mouseIn = false; });
    const lift = e => { if (e.pointerType !== 'mouse' || e.type === 'pointerleave') at.delete(e.pointerId); if (e.button === 2 || e.type === 'pointerleave') g.keys.delete('breath'); }; for (const n of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(n, lift); cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(g.rolled = (g.rolled ?? 0) + e.deltaY) > 40) { zoom(g.rolled < 0 ? 1.12 : 1 / 1.12); g.rolled = 0; } }, { passive: false });
    const pad = el('.breath'); pad.addEventListener('pointerdown', e => { e.preventDefault(); if (g.latched) { g.latched = false; g.skip = true; return; } g.skip = false; g.press = performance.now(); try { pad.setPointerCapture(e.pointerId); } catch { /* already gone */ } }); for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, () => { if (g.press && !g.skip) g.latched = performance.now() - g.press < 260 && g.person.gasp <= 0; g.press = null; });
    const quick = el('.fire'); quick.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { e.preventDefault(); g.tapped = performance.now(); fire(); } });
    box.addEventListener('click', e => { const d = e.target.closest('[data-do]')?.dataset.do, s = e.target.closest('[data-set]'); if (d === 'fire' && performance.now() - (g.tapped ?? -1e4) < 700) return; if (d === 'breath') { if (e.detail === 0) g.latched = !g.latched; return; } if (d) { DO[d](e.target.closest('[data-do]')); if (g.phase === 'round' && e.detail && /[+-]$|dope|flick|night|reticle/.test(d)) cv.focus({ preventScroll: true }); } else if (s?.dataset.set === 'view') look(s.dataset.v); else if (s?.dataset.set === 'sound') { root.Train.sound.how = s.dataset.v; for (const x of $$('[data-set=sound]', box)) x.setAttribute('aria-pressed', x === s); cue('tick'); } else if (s?.dataset.set === 'reticle') { reticle(+s.dataset.v); $(`[data-set=reticle][data-v="${g.ret}"]`, box)?.focus({ preventScroll: true }); } else if (s && s.dataset.v) { g[s.dataset.set] = s.dataset.v; memory.how[s.dataset.set === 'wind' ? 'wind' : kind] = s.dataset.v; keep(); for (const x of $$(`[data-set="${s.dataset.set}"]`, box)) x.setAttribute('aria-pressed', x === s); } });
    box.addEventListener('input', e => { if (e.target.dataset.set === 'stick') { root.Train.stick.speed = +e.target.value; $('output', e.target.parentNode).textContent = root.Train.stick.speed.toFixed(1); return; } if (e.target.dataset.set !== 'at') return; const v = +e.target.value; g.yd = v / 3; S.range[b.id] = { ...S.range[b.id], at: v }; save(); $('output', e.target.parentNode).textContent = `${feet(g.yd)} (${yards(g.yd)})`; const best = bestOf(b.id, v); el('.best').innerHTML = best ? html`Your best from here is <b class="num">${best.score}</b>.`.s : ''; range(); g.v.update({ yd: g.yd }); });
    box.addEventListener('keydown', e => { usePad(null); if (g.phase !== 'round' || e.metaKey || e.ctrlKey || e.altKey) return; const button = e.target.closest('button'); if (/^Arrow/.test(e.key)) { e.preventDefault(); g.keys.add(e.key); } else if (!button && (e.key === ' ' || e.key === 'Shift')) { e.preventDefault(); g.keys.add('breath'); } else if (!button && e.key === 'Enter') { e.preventDefault(); if (!e.repeat) fire(); } else if (e.key === '+' || e.key === '=') zoom(1.2); else if (e.key === '-') zoom(1 / 1.2); else if (/^n$/i.test(e.key) && !e.repeat) DO.night(); else if (/^r$/i.test(e.key) && !e.repeat) DO.reticle(); else if (/^[1-9]$/.test(e.key) && !e.repeat) flick(e.key - 1); });
    box.addEventListener('keyup', e => { g.keys.delete(e.key); if (e.key === ' ' || e.key === 'Shift') g.keys.delete('breath'); }); const drop = () => { g.keys.clear(); g.press = null; g.padHold = false; }, away = () => box.close(); addEventListener('blur', drop); addEventListener('hashchange', away);   // Back leaves the range
    box.addEventListener('close', () => { removeEventListener('blur', drop); removeEventListener('hashchange', away); Film.play('hush', { part: 'game' }); Film.drop(g.v); game = null; document.documentElement.classList.remove('gaming'); window.steady?.(false); box.remove(); for (const v of g.others) if (v.cv.isConnected) Film.add(v); root.Train?.tools?.heard?.(); it.back?.(dials(b).at !== first); });

    hints(); range(); g.weather = G.weather('calm', G.dice(3)); box.showModal(); root.Train?.tools?.heard?.(); sheet(); look(g.view, true); g.v = Film.shot(cv, { ...take, g: null, hush, ink: null, onTick: () => {}, live: frame }); g.v.sc.live = frame; g.v.onReady = () => { if (g.wanted && g.phase !== 'round') start(); }; return g;
  }
  root.Game = { open, dress, bestOf, now: () => game };
})(globalThis);
