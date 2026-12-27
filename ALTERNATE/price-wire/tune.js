// The music of the Folded House and of the ride out of it: two short pieces of our own, worked out here from nothing but numbers when a place opens. No recording, no sample, nothing fetched.
//   Tune.make(id, rate, sides)   a generator that makes one piece in small steps and gives { secs, layers: { name: [left, right] } }; plain numbers, so tests can listen
//   Tune.mix(id, { heat, speed, duel })   how loud each layer is at that moment: pure
//   Tune.open({ id, small, ear })   the piece while it is played: { step(dt, how), duck(k), close() }, or null for a place without one. ear: () => { ctx, out, send } or null when nobody wants music; own: (to) => turns down the page's own music meanwhile
// Each piece is one loop. Everything that rings past its end goes on at its beginning, so there is no seam. The house has a slow one, and somebody plucking strings far away. The road takes up the same six notes, faster.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), hz = n => 440 * 2 ** ((n - 69) / 12), dice = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const FOR = { kasane: 'house', bay: 'road' };
  /* [bar, beat, note, how hard]. The first six are what both pieces share */
  const HOUSE = { bpm: 66, bars: 8, chords: [[38, 57, 64, 65], [34, 53, 62, 69], [31, 50, 58, 69], [33, 52, 62, 67]], notes: [[0, 0, 62, .7], [0, 1.5, 69, .9], [0, 3, 76, .6], [1, 1, 74, .7], [1, 2.5, 69, .5], [2, .5, 70, .8], [2, 2, 65, .6], [2, 3.5, 72, .45], [3, 2, 69, .65], [4, 0, 67, .7], [4, 1.5, 74, .85], [4, 2.25, 72, .4], [4, 3, 70, .6], [5, 1.5, 69, .55], [6, 0, 64, .6], [6, 1, 67, .5], [6, 2.5, 76, .75], [7, .5, 74, .5], [7, 2, 69, .55], [7, 3.5, 64, .35]] };
  const ROAD = { bpm: 108, bars: 16, chords: [[40, 59, 62, 66, 67], [36, 55, 59, 62, 64], [33, 57, 60, 62, 67], [35, 57, 62, 64, 66]], bass: [1, 0, 0, .7, 0, 0, .8, 0, .9, 0, .55, 0, 0, .7, 0, .35], notes: [[0, 0, 64, .7], [0, .75, 71, .9], [0, 1.5, 78, .6], [0, 2.5, 76, .7], [0, 3.25, 71, .5], [1, 0, 74, .8]] };

  /* ---------- what sounds are made of ---------- */
  /** One partial that dies away, added into a loop from sample `at` on. d: how fast, in 1/s. */
  function ring(x, at, f, R, a, d, ph = 0) { if (f > R * .42) return; const w = TAU * f / R, r = Math.exp(-d / R), c = 2 * r * Math.cos(w), q = r * r, n = Math.min(x.length, Math.ceil(R * 6.2 / d)); let y0 = a * Math.sin(ph - w) / r, y1 = a * Math.sin(ph), i = Math.round(at) % x.length; const soft = Math.round(R * .0022); for (let k = 0; k < n; k++) { x[i] += k < soft ? y1 * k / soft : y1; const y = c * y1 - q * y0; y0 = y1; y1 = y; if (++i === x.length) i = 0; } }
  /** A string, plucked near its end. */
  const pluck = (x, at, n, R, a, long = 1) => { const f = hz(n); for (let k = 1; k <= 9; k++) ring(x, at, f * k * Math.sqrt(1 + .00016 * k * k), R, a * Math.sin(Math.PI * k * .17) / k ** 1.15, (1.1 + .32 * k * k * (f / 300) ** .5) / long, k * .7); ring(x, at, 1900, R, a * .05, 190); };
  /** A tone that swells and goes. */
  function swell(x, at, secs, f, R, a, up = .4) { const n = Math.min(x.length, Math.round(secs * R)), w = TAU * f / R, c = Math.cos(w), s = Math.sin(w); let u = 0, v = 1, i = Math.round(at) % x.length; for (let k = 0; k < n; k++) { const t = k / n, e = t < up ? .5 - .5 * Math.cos(Math.PI * t / up) : .5 + .5 * Math.cos(Math.PI * (t - up) / (1 - up)); x[i] += a * e * u; const u1 = u * c + v * s; v = v * c - u * s; u = u1; if (++i === x.length) i = 0; } }
  /** Skin over wood, struck softly. */
  function drum(x, at, f, R, a, long = .28) { const n = Math.round(R * long * 3); let p = 0, i = Math.round(at) % x.length; for (let k = 0; k < n; k++) { const t = k / R; p += TAU * f * (1 + 1.3 * Math.exp(-t * 42)) / R; x[i] += a * Math.sin(p) * Math.exp(-t / long * 2.4) * Math.min(1, t * 700); if (++i === x.length) i = 0; } }
  /** Air: a brush, or a grain of rice. */
  function brush(x, at, R, a, long, r, bright = .8) { const n = Math.round(R * long * 3); let was = 0, low = 0, i = Math.round(at) % x.length; for (let k = 0; k < n; k++) { const v = r() * 2 - 1; low += (v - low) * .55; const y = low - was * bright; was = low; x[i] += a * y * Math.exp(-k / R / long * 2.6) * Math.min(1, k / R * 260); if (++i === x.length) i = 0; } }
  /** The same again, later and weaker, first on one side and then on the other. */
  function* echo(sides, late, k, times = 3) { const from = sides.map(x => Float32Array.from(x)), n = from[0].length; yield; for (let t = 1; t <= times; t++) { const d = Math.round(late * t) % n, g = k ** t; for (const [i, x] of sides.entries()) { const y = from[(i + t) % from.length]; for (let j = 0; j < n; j++) { x[j] += g * y[j >= d ? j - d : j - d + n]; if ((j & 0x3FFFF) === 0x3FFFF) yield; } yield; } } }

  const MAKE = {
    * house(R, sides) {
      const { bpm, bars, chords, notes } = HOUSE, beat = R * 60 / bpm, n = Math.round(beat * 4 * bars), make = k => Array.from({ length: k }, () => new Float32Array(n)), bed = make(sides), pluck1 = make(sides), pulse = make(1), r = dice(811), bar = beat * 4;
      for (const [i, c] of chords.entries()) for (const [k, m] of c.entries()) { for (const [s, x] of bed.entries()) for (const [h, a] of [[1, 1], [2, .16], [3, .05]]) { swell(x, bar * 2 * i, bar * 3 / R, hz(m) * h * (1 + (s ? 1 : -1) * .0011 * (k + 1)), R, a * [.062, .046, .036, .031][k], .45); yield; } }
      for (const [b, q, m, a] of notes) { const at = bar * b + beat * q + (r() - .5) * .018 * R; pluck1.forEach((x, s) => pluck(x, at + s * .0006 * R, m, R, a * .25 * (s === (m % 2) ? 1 : .72), 1.25)); yield; } yield* echo(pluck1, beat * .75, .34);
      for (let b = 0; b < bars; b++) { const low = chords[b >> 1][0]; for (const [q, a] of [[0, 1], [1.5, .55], [2.5, .8]]) { drum(pulse[0], bar * b + beat * q, 52, R, .30 * a); for (let k = 1; k < 5; k++) ring(pulse[0], bar * b + beat * q, hz(low) * k, R, .13 * a / k, 3.2 + 1.6 * k); yield; } for (let e = 0; e < 8; e++) if (e % 4) { ring(pulse[0], bar * b + beat * e / 2, 905, R, .016 * (e % 2 ? 1 : .6), 60); ring(pulse[0], bar * b + beat * e / 2, 1487, R, .010, 85); } yield; }
      return { secs: n / R, layers: { bed, pluck: pluck1, pulse } };
    },
    * road(R, sides) {
      const { bpm, bars, chords, bass, notes } = ROAD, beat = R * 60 / bpm, n = Math.round(beat * 4 * bars), make = k => Array.from({ length: k }, () => new Float32Array(n)), bed = make(sides), strings = make(sides), drive = make(1), drums = make(1), r = dice(2207), bar = beat * 4, step = beat / 4;
      for (const [i, c] of chords.entries()) for (const [k, m] of c.entries()) for (const [s, x] of bed.entries()) for (const [h, a] of [[1, 1], [2, .22], [3, .08]]) { swell(x, bar * 4 * i, bar * 5 / R, hz(m) * h * (1 + (s ? 1 : -1) * .0014 * (k + 1)), R, a * [.055, .036, .030, .024, .022][k], .35); yield; }
      for (let b = 0; b < bars; b++) { const c = chords[b >> 2], low = c[0]; for (const [q, a] of bass.entries()) if (a) { const m = low + (q === 6 || q === 13 && b % 2 ? 12 : 0), at = bar * b + step * q; for (let k = 1; k < 10; k++) ring(drive[0], at, hz(m) * k, R, .115 * a / k ** .7, 4.4 + 2.1 * k, k); if (q % 3 === 0) yield; } yield;
        for (const [q, a] of [[0, 1], [7, .5], [10, .8]]) drum(drums[0], bar * b + step * q, 54, R, .27 * a, .18); for (const q of [4, 12]) { brush(drums[0], bar * b + step * q, R, .15, .16, r); drum(drums[0], bar * b + step * q, 168, R, .07, .07); } for (let q = 2; q < 16; q += 4) brush(drums[0], bar * b + step * q, R, .055 + .02 * r(), .035, r, .97); if (b % 4 === 3) for (const [q, a] of [[13, .4], [14, .55], [15, .8]]) drum(drums[0], bar * b + step * q, 92 + 14 * (15 - q), R, .15 * a, .12); yield; }
      /* the notes of the house come back in every chord, and between them the chord itself runs along */
      for (let g = 0; g < 4; g++) { const c = chords[g], shift = c[0] - 40; for (const [b, q, m, a] of notes) { const near = [m + shift, m + shift - 12].find(v => v <= 79) ?? m, into = [...c.map(v => v % 12)].sort((x, y) => Math.abs((near % 12) - x) - Math.abs((near % 12) - y))[0], tone1 = near - (near % 12) + into; strings.forEach((x, s) => pluck(x, bar * (g * 4 + b) + beat * q + s * .0006 * R, tone1, R, a * .21 * (s === (m % 2) ? 1 : .7), .8)); yield; }
        for (let b = 2; b < 4; b++) for (let e = 0; e < 8; e++) { const k = [1, 3, 2, 4, 0, 3, 1, 2][(e + b * 3) % 8]; if ((e + b) % 4 === 3) continue; const at = bar * (g * 4 + b) + beat * e / 2; strings.forEach((x, s) => pluck(x, at + s * .0005 * R, c[k] + (k ? 12 : 24), R, (.085 + .03 * r()) * (s === e % 2 ? 1 : .6), .5)); yield; } }
      yield* echo(strings, beat * .75, .36); return { secs: n / R, layers: { bed, strings, drive, drums } };
    } };
  const make = (id, rate = 32000, sides = 2) => MAKE[FOR[id] ?? id](rate, sides);

  /** How hot it is, a moment on: up within a second, down again over several. men: those still up, seen: how many of them are at you. */
  const warm = (heat, dt, men, seen) => { const want = !men ? 0 : seen ? Math.min(1, .5 + .17 * seen) : .22; return heat + (want - heat) * Math.min(1, dt * (want > heat ? 1.4 : .22)); };
  /** heat: how much is going on, 0 to 1. speed: 0 to 1. duel: only one of them is left, and it is the best of them. */
  function mix(id, { heat = 0, speed = 0, duel = false } = {}) { const h = clamp(heat), v = clamp(speed); return (FOR[id] ?? id) === 'house' ? { bed: .9 - .25 * h, pluck: 1 - .5 * h, pulse: h } : duel ? { bed: .55, strings: .9, drive: .85, drums: .45 } : { bed: 1 - .2 * h, strings: .85 - .25 * h, drive: .25 + .5 * v + .2 * h, drums: .12 * v + .8 * h }; }

  const LEVEL = .42, REST = 420, shelf = new WeakMap();
  function open({ id, small = false, ear = () => null, own = () => {}, now = () => performance.now() } = {}) {
    if (!FOR[id]) return null; let on = null, closed = false, timer = 0, soft = 1; const steps = async f => { const go = make(id, small ? 24000 : 32000, small ? 1 : 2); let t = now(); for (;;) { const q = go.next(); if (q.done) return q.value; if (closed || f.gone) return null; if (now() - t > 5) { await new Promise(ok => setTimeout(ok, 0)); t = now(); } } };
    function start(e) {
      const { ctx, out, send } = e, all = ctx.createGain(), f = { ctx, all, gains: {}, sources: [], gone: false, awake: false }; all.gain.value = 0; all.connect(out); if (send) { f.walls = ctx.createGain(); f.walls.gain.value = .16; all.connect(f.walls); f.walls.connect(send); } on = f; const kept = shelf.get(ctx) ?? new Map(); shelf.set(ctx, kept);
      (async () => { const key = `${id}${small}`; let L = kept.get(key); if (!L) { const v = await steps(f); if (!v) return; L = Object.entries(v.layers).map(([name, sides]) => { const b = ctx.createBuffer(sides.length, sides[0].length, small ? 24000 : 32000); sides.forEach((x, i) => b.copyToChannel(x, i)); return [name, b]; }); kept.clear(); kept.set(key, L); } if (f.gone) return; const at = ctx.currentTime + .06; for (const [name, b] of L) { const g = f.gains[name] = ctx.createGain(), s = ctx.createBufferSource(); g.gain.value = 0; s.buffer = b; s.loop = true; s.connect(g); g.connect(all); s.start(at); f.sources.push(s); } f.ready = true; own({ gain: 0, hz: 400, q: .5, low: 0 }); })().catch(err => console.warn('The music:', err?.message ?? err));
    }
    function stop(s = .25) { const f = on; if (!f) return; on = null; f.gone = true; if (f.ready) own(null); try { f.all.gain.setTargetAtTime(0, f.ctx.currentTime, s / 3); } catch { /* the sound is off already */ } setTimeout(() => { for (const q of f.sources) { try { q.stop(); } catch { /* it had not begun */ } q.disconnect(); } f.all.disconnect(); f.walls?.disconnect(); }, s * 1000 + 120); }
    return { get playing() { return !!on?.ready; }, get awake() { return !!on?.awake; },
      /** Once for every picture. how: heat, speed, duel, focus (0 to 1: time runs slowly), hush (somebody is speaking). When no picture comes for a while, as when you pause, it goes quiet by itself. */
      step(dt, how = {}) {
        if (closed) return; const e = ear(); if (!e || on && on.ctx !== e.ctx) stop(); if (e && !on) start(e); if (!on?.ready) return; const f = on, t = f.ctx.currentTime, m = mix(id, how); soft = Math.min(1, soft + dt * .8); for (const k in f.gains) f.gains[k].gain.setTargetAtTime(m[k] ?? 0, t, 1.1); f.all.gain.setTargetAtTime(LEVEL * soft * (how.hush ? .45 : 1) * (1 - .5 * clamp(how.focus ?? 0)), t, f.awake ? .12 : .6); f.awake = true;
        clearTimeout(timer); timer = setTimeout(() => { if (on !== f) return; f.awake = false; f.all.gain.setTargetAtTime(0, f.ctx.currentTime, .08); }, REST);
      },
      /** A shot, or something as loud: it steps back for a moment. */ duck(k = 1) { soft = Math.min(soft, 1 - .65 * clamp(k)); },
      close() { closed = true; clearTimeout(timer); stop(); } };
  }
  /** Lets go of the music of every place but this one. */
  const forget = (ctx, id) => { const kept = shelf.get(ctx); if (kept) for (const k of [...kept.keys()]) if (!k.startsWith(id)) kept.delete(k); };
  const Tune = { forget, FOR, make, mix, warm, open, LEVEL, REST }; root.Tune = Tune; if (typeof module !== 'undefined') module.exports = Tune;
})(typeof globalThis !== 'undefined' ? globalThis : this);
