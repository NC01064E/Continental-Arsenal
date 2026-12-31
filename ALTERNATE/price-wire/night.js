// The night in Ninth Water: its music, made here from nothing but numbers, and its lights, on one clock, so that lamps, dancers and bass agree. Plain numbers first, then the sound, then what the graphics chip does.
//   Night.play(ctx, out, { small })   the music. It gives { hear(l), beat(), tick(), stop() }
//   Night.lights(show, beat, { calm, map })   what every lamp does at that beat: pure, so tests can ask for any moment of the night
//   Night.draw(it, s, when)           'light' what the lamps throw on things, 'air' what is in the air; from the stage
(root => {
  'use strict';
  const node = typeof module === 'object' && module.exports, TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fract = x => x - Math.floor(x);
  const dice = seed => { let s = (seed >>> 0) || 1; return () => { s = s + 0x6d2b79f5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const BPM = 128, BEAT = 60 / BPM, BAR = 4 * BEAT;

  /* ---------- how the night goes ---------- */
  /**
   * Five minutes, then round again. bars; heat: how wild the lights are, 0 to 1; hues: which three colors; what: how loud each loop is. A name with < comes up over the whole part, one with > goes away.
   * The key is F, with its lowered second (G flat) as the note that never settles.
   */
  const PARTS = [
    { name: 'tide', bars: 16, heat: .25, hues: 0, what: { kick: .9, rumble: .8, 'hat<': .5, pad: .7 } },
    { name: 'undertow', bars: 24, heat: .55, hues: 1, what: { kick: 1, rumble: .7, bass: 1, hat: .7, perc: .6 } },
    { name: 'chain', bars: 16, heat: .7, hues: 1, what: { kick: 1, rumble: .5, bass: 1, hat: .8, clap: .7, stab: .7, perc: .8 } },
    { name: 'held breath', bars: 16, heat: .2, hues: 2, what: { 'rumble>': .7, pad: 1, choir: .8, 'arp<': .8, 'rise<': .8 } },
    { name: 'flood', bars: 24, heat: 1, hues: 3, what: { kick: 1, rumble: .8, wild: 1, hat: .9, clap: .9, lead: .8, perc: .8 } },
    { name: 'bare tile', bars: 16, heat: .45, hues: 4, what: { kick: 1, bass: .9, perc: 1, 'hat>': .7 } },
    { name: 'current', bars: 16, heat: .75, hues: 0, what: { kick: 1, rumble: .6, bass: .8, arp: .9, stab: .8, hat: .8, clap: .6 } },
    { name: 'deep end', bars: 8, heat: .15, hues: 2, what: { rumble: .8, choir: 1, pad: .8, 'rise<': 1 } },
    { name: 'ninth wave', bars: 24, heat: 1, hues: 3, what: { kick: 1, rumble: .8, wild: 1, arp: .7, stab: .7, hat: 1, clap: .9, lead: .7, perc: .9 } },
  ], BARS = PARTS.reduce((n, p) => n + p.bars, 0), BEATS = BARS * 4;
  /** Which part a bar is in: { part, i, at: 0 to 1 through it, left: bars until the next }. */
  const partAt = bar => { let b = ((bar % BARS) + BARS) % BARS; for (let i = 0; i < PARTS.length; i++) { const p = PARTS[i]; if (b < p.bars) return { part: p, i, at: b / p.bars, left: p.bars - b }; b -= p.bars; } };
  /** How loud a loop is in a bar. */
  const loud = (name, bar) => { const { part, at } = partAt(Math.floor(bar)), w = part.what, last = at + 1 / part.bars > .999; return w[name] ?? (w[`${name}<`] ? w[`${name}<`] * mix(.12, 1, at) : w[`${name}>`] ? w[`${name}>`] * mix(1, .1, at) : 0) * (last && name === 'kick' ? .9 : 1); };

  /* ---------- the instruments ---------- */
  const hz = n => 440 * 2 ** ((n - 69) / 12), F1 = 29, SCALE = [0, 1, 3, 5, 7, 8, 10], note = (k, base = F1) => base + 12 * Math.floor(k / 7) + SCALE[((k % 7) + 7) % 7];
  /** A filter that can be moved while it runs: gives [low, band, high]. */
  const sieve = rate => { let a = 0, b = 0; return (x, f, q) => { const g = Math.tan(Math.PI * Math.min(f, rate * .45) / rate), k = 1 / q, d = 1 / (1 + g * (g + k)), h = (x - (g + k) * a - b) * d, v1 = g * h, m = v1 + a; a = v1 + m; const v2 = g * m, l = v2 + b; b = v2 + l; return [l, m, h]; }; };
  /** A blank loop of some bars. put(at, n, f): lays n samples from beat `at`, and what runs over the end comes back in at the start, so a loop has no seam. */
  const loop = (rate, bars, sides = 1) => { const n = Math.round(rate * BAR) * bars, ch = Array.from({ length: sides }, () => new Float32Array(n)); return { ch, n, rate, bars, put(beat, secs, f, pan = 0) { const o = Math.round(beat * BEAT * rate), m = Math.round(secs * rate); for (let i = 0; i < m; i++) { const v = f(i / rate, i), k = (o + i) % n; if (sides === 1) ch[0][k] += v; else { ch[0][k] += v * Math.min(1, 1 - pan); ch[1][k] += v * Math.min(1, 1 + pan); } } } }; };
  /** An echo that goes round with the loop: three steps later, darker each time, from side to side. */
  const echo = (L, steps, back, dark) => { const { ch, n, rate } = L, d = Math.round(steps * BEAT / 4 * rate), k = 1 - Math.exp(-TAU * dark / rate); for (const [s, x] of ch.entries()) { const y = ch[ch.length > 1 ? 1 - s : 0]; let a = 0; if (s) continue; const z = ch.map(c => c.slice()); for (let turn = 1; turn < 6; turn++) for (const [t, o] of z.entries()) { const to = ch[(t + turn) % ch.length], g = back ** turn; a = 0; const kk = k ** (1 + turn * .15); for (let i = 0; i < n; i++) { a += kk * (o[i] - a); to[(i + d * turn) % n] += a * g; } } void y; void x; } };
  const drive = (x, k) => Math.tanh(x * k) / Math.tanh(k);
  /** Every loop: how many bars, and how to make it. All of them are worked out, none is a recording. */
  const MAKE = {
    *kick(R) { const L = loop(R, 1), r = dice(5); let a = 0; for (let b = 0; b < 4; b++) { let ph = 0; L.put(b, .40, t => { ph += (41 + 118 * Math.exp(-t * 34) + 210 * Math.exp(-t * 190)) / R; a += .30 * (r() * 2 - 1 - a); return drive(Math.sin(TAU * ph) * Math.exp(-t * 7.2) + a * .8 * Math.exp(-t * 260), 2.1) * smooth(.40, .30, t) * .92; }); } return L; },
    /** The floor itself: the kick once more, heard through a building, pushed aside by every beat. */
    *rumble(R) { const L = loop(R, 2), r = dice(9), f = sieve(R), x = L.ch[0]; for (let turn = 0; turn < 2; turn++) for (let i = 0; i < L.n; i++) { if (i % 30000 === 0) yield; const b = i / R / BEAT, u = fract(b), g = smooth(.10, .55, u) * smooth(1.02, .86, u), step = [.9, .5, 1, .7][Math.floor(u * 4)], v = f((r() * 2 - 1) * 1.3 + Math.sin(TAU * hz(F1) * i / R) * .8, 74 + 30 * Math.sin(TAU * i / L.n), 1.6)[0]; if (turn) x[i] = drive(v * g * step, 1.8) * .75; } yield; return L; },
    /** The line that carries it: low, dirty, hardly ever on the beat. */
    *bass(R) { const L = loop(R, 4), tune = [0, -9, 0, 0, 1, -9, 0, 3, -9, 0, 0, -9, 1, 0, -9, -2]; for (let bar = 0; bar < 4; bar++) { yield; for (let s = 0; s < 16; s++) { if (s % 4 === 0 || tune[(s + bar * 3) % 16] < -5) continue; const k = tune[(s + bar * 3) % 16] + (bar === 3 && s > 11 ? 1 : 0), w = hz(note(k)) , f = sieve(R), open = 240 + 520 * (.5 + .5 * Math.sin(bar * 1.7 + s * .9)); let p = 0, q = 0; L.put(bar * 4 + s / 4, .19, t => { p = fract(p + w / R); q = fract(q + w * 1.006 / R); const x = (p * 2 - 1) * .6 + (q < .42 ? .5 : -.5) + Math.sin(TAU * p) * .7; return drive(f(x, 70 + open * Math.exp(-t * 15), 2.4)[0], 2.2) * smooth(0, .004, t) * smooth(.19, .14, t) * .60; }); } } return L; },
    /** The same line when it has slipped its lead: it slides, stutters and growls. */
    *wild(R) { const L = loop(R, 8), r = dice(77); for (let bar = 0; bar < 8; bar++) { yield; for (let s = 0; s < 16; s++) { if (s % 4 === 0 && r() < .9 || r() < .20) continue; const k = [0, 0, 1, 3, 0, -2, 0, 4][Math.floor(r() * 8)], w = hz(note(k)), to = r() < .22 ? w * 2 ** (r() < .5 ? 1 : -.42) : w, cut = r() < .16 ? 3 : 1, f = sieve(R), open = 260 + r() * 900, lfo = [2, 3, 4, 6][Math.floor(r() * 4)]; let p = 0; for (let c = 0; c < cut; c++) L.put(bar * 4 + s / 4 + c / 4 / cut, .20 / cut, t => { const u = t * cut / .20; p = fract(p + mix(w, to, smooth(.2, .9, u)) / R); const m = Math.sin(TAU * p * 2 + 2.6 * Math.exp(-t * 9) * Math.sin(TAU * p)), x = m * .8 + (p * 2 - 1) * .55; return drive(f(x, 80 + open * (.35 + .65 * Math.abs(Math.sin(TAU * lfo * t / BEAT))) * Math.exp(-t * 5), 2.9)[0], 2.6) * smooth(0, .005, t) * smooth(1, .72, u) * .54; }); } } return L; },
    *hat(R) { const L = loop(R, 2, 2), r = dice(21); for (let s = 0; s < 32; s++) { if (s % 8 === 7) yield; const off = s % 4 === 2, k = off ? .30 : [.05, .10, 0, .14][s % 4] * (.7 + r() * .5), f = sieve(R), g = sieve(R); if (k) L.put(s / 4 + (s % 2 ? .012 : 0), off ? .16 : .05, t => { const x = g(r() * 2 - 1, 5200, .8)[2]; return f(x, 7600, 1.1)[1] * k * Math.exp(-t * (off ? 24 : 80)); }, off ? 0 : (r() - .5) * .9); } return L; },
    *clap(R) { const L = loop(R, 2, 2), r = dice(33); for (const [b, k] of [[1, 1], [3, .9], [5, 1], [6.75, .4], [7, 1]]) { yield; for (const side of [-.5, .5]) { const f = sieve(R), g = sieve(R); L.put(b + side * .012, .34, t => { const e = (t < .028 ? .6 * Math.abs(Math.sin(t * 330)) : 0) + Math.exp(-t * 17) * smooth(.012, .03, t); return drive(g(f(r() * 2 - 1, 980, 1.5)[1], 3200, .7)[0] * e, 1.4) * .52 * k; }, side); } } return L; },
    /** Pipes, valves and tiles: knocks with a pitch, in a pattern that takes four bars to come round, with a few that trip over themselves. */
    *perc(R) { const L = loop(R, 4, 2), r = dice(101); for (let s = 0; s < 64; s++) { if (s % 8 === 0) yield; const on = (s * 7) % 16 < 7, late = (s * 5 + 3) % 13 === 0; if (!on && !late || s % 16 === 0) continue; const many = r() < .14 ? 4 : 1, w = hz(note(14 + Math.floor(r() * 9))), ratio = [1.41, 2.76, 3.53][Math.floor(r() * 3)], k = (.10 + r() * .16) * (late ? 1.3 : 1), pan = (r() - .5) * 1.5, dull = 14 + r() * 22; for (let c = 0; c < many; c++) L.put(s / 4 + c / 16, .26, t => Math.sin(TAU * w * t + 2.2 * Math.exp(-t * 40) * Math.sin(TAU * w * ratio * t)) * Math.exp(-t * dull) * smooth(0, .0015, t) * k * (1 - c * .18), pan); } echo(L, 3, .34, 1800); return L; },
    /** Three notes that lean against each other, struck off the beat, and their echo. */
    *stab(R) { const L = loop(R, 4, 2); for (const [at, root0, k] of [[.75, 0, 1], [3.5, 0, .7], [4.75, 1, 1], [8.75, 0, 1], [10.25, 3, .6], [11.5, 3, .8], [12.75, 1, 1], [15.25, -2, .7]]) { yield; for (const [i, d] of [0, 2, 4, 6].entries()) { const w = hz(note(root0 + d, F1 + 24)), f = sieve(R); let p = 0, q = 0; L.put(at, .42, t => { p = fract(p + w * 1.003 / R); q = fract(q + w * .996 / R); return f(p + q - 1, 180 + 1500 * Math.exp(-t * 11), 1.5)[0] * Math.exp(-t * 6.5) * smooth(0, .003, t) * smooth(.42, .34, t) * .20 * k; }, (i - 1.5) * .45); } } echo(L, 3, .46, 1300); return L; },
    /** A dark cloud that changes shape over eight bars. Every wave in it fits the loop a whole number of times. */
    *pad(R) { const L = loop(R, 8, 2), fit = w => Math.round(w * 8 * BAR) / (8 * BAR); for (const [i, k] of [0, 4, 7, 9, 11, 8].entries()) { yield; for (const side of [0, 1]) { const x = L.ch[side], w = fit(hz(note(k, F1 + 12)) * (1 + (side - .5) * .0045)), turn = 1 + i % 3; for (let i1 = 0; i1 < L.n; i1++) { if (i1 % 60000 === 0) yield; const u = i1 / L.n, b = .5 + .5 * Math.sin(TAU * (u * turn + i * .21 + side * .08)), p = TAU * w * i1 / R; x[i1] += (Math.sin(p) + (.42 * Math.sin(2 * p) + .24 * Math.sin(3 * p) + .12 * Math.sin(5 * p)) * b) * b * b * .085 * (i === 5 ? smooth(.5, .7, u) * smooth(1, .9, u) : 1); } } } return L; },
    /** Voices without anybody in them: a hum shaped the way a mouth shapes one. */
    *choir(R) { const L = loop(R, 8, 2), N = L.n, slow = 1 / (8 * BAR), MOUTH = [[430, 1], [820, .55], [2350, .12]]; for (const [i, k] of [7, 9, 11, 14].entries()) for (const side of [0, 1]) { const w = Math.round(hz(note(k, F1 + 12)) * (1 + (side - .5) * .006 + i * .0008) / slow), x = L.ch[side], one = new Float32Array(N); for (let h = 1; h < 15; h++) { const f = w * h * slow; if (f > R * .4) break; const g = MOUTH.reduce((s, [c, l]) => s + l * Math.exp(-(((f - c) / (c * .22)) ** 2)), 0) / h ** .35; if (g < .01) continue; for (const [to, l] of [[-h, .22], [0, 1], [h, .22]]) { /* a wave turned on by one step at a time costs next to nothing; the two beside it make it waver */ const a = TAU * (w * h + to * (5 + i)) / N, c = 2 * Math.cos(a); let y1 = Math.sin(-a + h), y0 = Math.sin(h); for (let n = 0; n < N; n++) { one[n] += y0 * g * l; const y = c * y0 - y1; y1 = y0; y0 = y; } } yield; } for (let n = 0; n < N; n++) x[n] += one[n] * .060 * (.35 + .65 * (.5 - .5 * Math.cos(TAU * (n / N * 2 + i * .25))) ** 1.5); yield; } return L; },
    /** Quick glassy drops that wander up and down the scale and never play the same bar twice in eight. */
    *arp(R) { const L = loop(R, 8, 2), r = dice(55); let k = 14; for (let s = 0; s < 128; s++) { if (s % 8 === 0) yield; k += Math.floor(r() * 5) - 2; if (k < 8 || k > 21) k = 14; if (s % 16 === 0) k = 14; if (r() < .24) continue; const w = hz(note(k, F1 + 12)), open = 500 + 1500 * (.5 - .5 * Math.cos(TAU * s / 128)), f = sieve(R), g = .11 + (s % 3 === 0 ? .06 : 0); let p = 0; L.put(s / 4, .20, t => { p = fract(p + w / R); return f((p < .5 ? 1 : -1) * .6 + Math.sin(TAU * p) * .5, 160 + open * Math.exp(-t * 20), 2)[0] * Math.exp(-t * 13) * smooth(0, .003, t) * g; }, Math.sin(s * .9) * .7); } echo(L, 3, .42, 1700); return L; },
    /** A siren from under water, in no hurry, a little out of tune on purpose. */
    *lead(R) { const L = loop(R, 8), line = [[0, 3, 7], [3, 1.5, 8], [5, 2.5, 7], [8, 3, 5], [11.5, 1, 7], [13, 3, 4], [16, 3, 7], [19, 2, 10], [21.5, 2, 8], [24, 4, 7], [28.5, 1, 5], [30, 2, 8]]; for (const [i, [at, long, k]] of line.entries()) { yield; const w0 = hz(note(line[(i + line.length - 1) % line.length][2], F1 + 12)), w = hz(note(k, F1 + 12)), f = sieve(R), secs = long * BEAT; let p = 0, q = 0; L.put(at, secs, t => { const v = mix(w0, w, smooth(0, .16, t)) * (1 + .006 * Math.sin(TAU * 5.1 * t) * smooth(.2, .6, t)); p = fract(p + v / R); q = fract(q + v * .502 / R); return drive(f((p * 2 - 1) * .7 + Math.sin(TAU * q) * .8, 380 + 520 * (.5 - .5 * Math.cos(TAU * t / secs)) + 220 * Math.sin(TAU * t / BEAT * 3), 1.9)[0], 1.8) * smooth(0, .05, t) * smooth(secs, secs - .10, t) * .26; }); } return L; },
    /** Air drawn in over eight bars, before everything comes back. */
    *rise(R) { const L = loop(R, 8, 2); for (const side of [0, 1]) { yield; const r = dice(61 + side), f = sieve(R), x = L.ch[side]; for (let i = 0; i < L.n; i++) { if (i % 60000 === 0) yield; const u = i / L.n, g = u ** 2 * smooth(1, .985, u); x[i] = f(r() * 2 - 1, 240 + 3000 * u * u, 2.2)[1] * g * (.7 + .3 * Math.sin(TAU * i / R / BEAT * (u > .75 ? 4 : 2))) * .30; } } return L; },
  }, NAMES = Object.keys(MAKE);

  /* ---------- what is heard where ---------- */
  /** How near the music is, 0 to 1: a thump through the ceiling in the baths, clearer on every stair, whole over the floor. p: where your ears are. */
  function hearing(map, p) {
    const F = map.throng.floor, [x, y, z] = p, deep = y - 5.4, over = Math.hypot(Math.max(0, Math.abs(x) - 30), Math.max(0, 75 - z, z - 125));      // how far from the open hall
    const bath = .12 + .05 * smooth(16, 32, z), walls = Math.hypot(Math.max(0, Math.abs(Math.abs(x) - 49.5) - 3), Math.max(0, 62 - z)), bar = .27 + .25 * smooth(46, 2, walls), behind = .60 + .12 * smooth(62, 100, z), up = .93 - .012 * over, hall = .95 + .05 * smooth(84, 106, z);
    const mid = over < .5 ? mix(hall, up, smooth(F.y + 5, 27, deep)) : z > 62.5 ? mix(behind, up, smooth(18, 27, deep)) : bar; return deep >= F.y - 2 ? mid : mix(bath, Math.min(mid, .5), smooth(3.5, 13, deep));
  }
  /** That, as a filter and a level. Bass goes through walls: the farther off, the more of it there is in what is left. */
  const muffled = l => ({ hz: Math.round(95 * (16000 / 95) ** (clamp(l) ** 1.25)), gain: mix(.62, 1, clamp(l) ** .8) * mix(1, 1.12, smooth(.95, 1, l)), low: mix(2, 0, clamp(l * 1.2)) });

  const shelf = new WeakMap();
  /** Starts the music. It is made in small steps, so nothing waits for it; until it is there, beat() counts on its own. */
  function play(ctx, out, { small = false, from = 0 } = {}) {
    const R = small ? 24000 : 32000, t1 = performance.now(), it = { ready: false, made: 0 }; let over = false, t0 = 0, bar = 0, gone = [], chain = null, was = null, seen = -1; const G = {};
    const late = () => Math.min(.12, ctx.outputLatency || ctx.baseLatency || 0);
    (async () => {
      await null; /* the second time everything is made already, and this would run on before beat() is there */ let kept = shelf.get(ctx); if (!kept || kept.R !== R) shelf.set(ctx, kept = { R }); let since = performance.now(); for (const k of NAMES) { if (kept[k]) { it.made++; continue; } for (const go = MAKE[k](R);;) { const r = go.next(); if (r.done) { const L = r.value, b = ctx.createBuffer(L.ch.length, L.n, R); L.ch.forEach((x, i) => b.copyToChannel(x, i)); kept[k] = b; it.made++; break; } if (performance.now() - since > 6) { await new Promise(ok => setTimeout(ok, 0)); if (over) return; since = performance.now(); } } }
      if (over) return; const top = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 120, Q: .6 }), low = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 95, gain: 6 }), vol = new GainNode(ctx, { gain: 0 }), duck = new GainNode(ctx, { gain: 1 }), pan = new StereoPannerNode(ctx), glue = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 3.2, attack: .006, release: .16, knee: 10 }); glue.connect(top).connect(low).connect(vol).connect(duck).connect(pan).connect(out); chain = { top, low, vol, duck, pan }; gone.push(glue, top, low, vol, duck, pan);
      const beats = it.beat(); t0 = ctx.currentTime + .12 + (Math.ceil(beats / 4) * 4 - beats) * BEAT; t0 -= Math.ceil(beats / 4) * 4 * BEAT; bar = Math.ceil(beats / 4); const begin = t0 + bar * BAR; for (const k of NAMES) { const b = kept[k], s = new AudioBufferSourceNode(ctx, { buffer: b, loop: true }), g = new GainNode(ctx, { gain: 0 }); s.connect(g).connect(glue); const len = b.length / R; s.start(Math.max(begin, ctx.currentTime), ((bar * BAR) % len + len) % len); G[k] = g; gone.push(s, g); } it.ready = true; it.tick(); if (was) it.hear(...was);
    })().catch(e => console.warn('The music:', e?.message ?? e));
    /** Beats since the beginning, as they reach the ear. */
    it.beat = () => it.ready && ctx.state === 'running' ? seen = Math.max(seen, (ctx.currentTime - late() - t0) / BEAT) : Math.max(seen, from + (performance.now() - t1) / 1000 / BEAT);
    /** Says the next bars ahead of time. Call it every frame. */
    it.tick = () => { if (!it.ready) return; const now = (ctx.currentTime - t0) / BAR; if (bar < now - 1) bar = Math.floor(now); while (bar < now + 1.5) { const at = Math.max(ctx.currentTime, t0 + bar * BAR); for (const k of NAMES) G[k].gain.setTargetAtTime(loud(k, bar), at, .012); bar++; } };
    /** From where it is heard: l as hearing() gives it, side: -1 to 1, much: the volume, 0 to 1. */
    it.hear = (l, side = 0, much = 1) => { was = [l, side, much]; if (!chain) return; const m = muffled(l), t = ctx.currentTime; chain.top.frequency.setTargetAtTime(m.hz, t, .09); chain.low.gain.setTargetAtTime(m.low, t, .12); chain.vol.gain.setTargetAtTime(m.gain * much * .50, t, .10); chain.pan.pan.setTargetAtTime(side * .30 * l, t, .12); };
    /** A shot pushes it down for a moment, as it would in your ears. */
    it.duck = (k = 1) => { if (!chain) return; const t = ctx.currentTime, g = chain.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - .62 * clamp(k), t, .006); g.setTargetAtTime(1, t + .12, .20); };
    it.stop = () => { if (over) return; over = true; if (!chain) return; chain.vol.gain.cancelScheduledValues(ctx.currentTime); chain.vol.gain.setTargetAtTime(0, ctx.currentTime, .06); const l = gone; gone = []; chain = null; it.ready = false; setTimeout(() => { for (const n of l) { n.stop?.(); n.disconnect(); } }, 450); };
    return it;
  }

  /* ---------- the lamps ---------- */
  /** Three colors for each mood: deep ones. As linear light. */
  const HUES = [[[.05, .55, .75], [.02, .20, .95], [.75, .85, 1.0]], [[1.0, .30, .06], [.85, .06, .10], [.10, .45, .60]], [[.10, .30, .85], [.45, .14, .85], [.04, .50, .55]], [[.95, .05, .16], [.55, .08, .95], [.95, .80, .62]], [[.92, .62, .30], [.06, .48, .48], [1.0, .42, .14]]];
  /** The one bright moment on a beat, 0 to 1, and gone long before the next. It comes on every second beat at most, so twice in any second: three is the most that is safe for people whom flashing light makes ill, and a late picture must not bring it to four. With calm it does not come at all. */
  const strobe = (beat, calm = false) => { if (calm) return 0; const { part, left } = partAt(Math.floor(beat / 4)); if (part.heat < .9 && !(left <= 2 && part.heat > .5)) return 0; const four = Math.floor(beat) % 16, on = four % 2 === 0 && (part.heat >= .9 ? four > 11 || four % 8 === 6 : true); return on ? Math.exp(-fract(beat) * 9) : 0; };
  /** The lamps that go with the beat: up at once, down slowly. calm: they only breathe, over sixteen beats. */
  const pulse = (beat, calm = false) => calm ? .5 + .16 * Math.sin(beat / 16 * TAU) : (.18 + .82 * Math.exp(-fract(beat) * 2.4)) * mix(.55, 1, partAt(Math.floor(beat / 4)).part.heat);
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  /** Everything the show does at a beat. show: map.show. Gives { heads: [{ at, dir, wide, c, long }], lines: [{ a, b, c }], flash, ball, hue, heat }. */
  function lights(show, beat, { calm = false, floor = 13, small = false } = {}) {
    const bar = beat / 4, { part, i, at, left } = partAt(Math.floor(bar)), slow = calm ? beat * .22 : beat, h = calm ? .3 : part.heat, set = HUES[part.hues], before = HUES[PARTS[(i + PARTS.length - 1) % PARTS.length].hues], into = smooth(0, calm ? 1 : .06, at + fract(bar) / part.bars), heads = [], lines = [], all = show.heads, n = all.length;
    const color = k => { const turn = calm ? slow / 32 : Math.floor(slow / 4) + smooth(0, .30, fract(slow / 4) * 4), a = Math.floor(turn), f = turn - a, one = m => set[(((k + m) % 3) + 3) % 3], was = m => before[(((k + m) % 3) + 3) % 3]; return [0, 1, 2].map(q => mix(mix(was(a - 1)[q], was(a)[q], f), mix(one(a - 1)[q], one(a)[q], f), into)); };
    const way = Math.floor(bar / 8) % 4, chase = calm ? 1 : null;
    /** Where lamp k points on the floor in one of the four patterns. */
    const spot = (way, k) => {
      const q = all[k], u = n > 1 ? k / (n - 1) * 2 - 1 : 0, w = slow * TAU / (h > .8 ? 8 : 16), odd = k % 2 ? 1 : -1; let tx, tz;
      if (way === 0) { tx = u * 15 + Math.sin(w + k * .8) * 11; tz = 92 + Math.cos(w * .75 + k) * 12; } else if (way === 1) { tx = q.at[0] * .35 + Math.sin(w * .5) * 20 * odd; tz = 92 + Math.sin(w + k * 1.3) * 13; } else if (way === 2) { const a = w * .5 + k / n * TAU; tx = Math.sin(a) * (9 + 7 * Math.sin(w * .25)); tz = 92 + Math.cos(a) * (9 + 7 * Math.sin(w * .25)); } else { tx = -u * 19; tz = 92 + (((Math.floor(slow / 2) + k) % 3) - 1) * 10 * smooth(0, .35, fract(slow / 2)) + ((Math.floor(slow / 2 - 1) + k) % 3 - 1) * 10 * (1 - smooth(0, .35, fract(slow / 2))); }
      return [tx, tz];
    };
    /* every eight bars comes the next pattern. With calm the lamps take four bars to get there, or they would all jump at once and light up a good part of the picture */
    const there = calm ? smooth(0, .5, fract(bar / 8)) : 1; for (let k = 0; k < n; k++) {
      const q = all[k]; let [tx, tz] = spot(way, k); if (there < 1) { const [x, z] = spot((way + 3) % 4, k); tx = mix(x, tx, there); tz = mix(z, tz, there); }
      const on = chase ?? (h < .3 ? (k % 3 === Math.floor(bar / 2) % 3 ? 1 : .25) : h > .8 ? .55 + .45 * Math.exp(-fract(slow + (k % 2) * .5) * 3) : (k + Math.floor(slow)) % 4 < 3 ? 1 : .30), dir = unit([clamp(tx, -26, 26) - q.at[0], floor - q.at[1], clamp(tz, 78, 113) - q.at[2]]), much = mix(.55, 1, h) * on; heads.push({ at: q.at, dir, wide: calm ? .15 : [.105, .15, .085, .13][(way + k) % 4], long: Math.min(46, (floor - q.at[1]) / dir[1]), c: color(k).map(v => v * much) });
    }
    /* thin blades of light, in fans. Only when it is wild, and never at the height of a head */
    if (!calm && h > .5 || calm) for (const [k, q] of (show.lasers ?? []).entries()) { if (!calm && (Math.floor(bar / 4) + k) % (h > .8 ? 2 : 3)) continue; const many = small ? 5 : 9, sway = Math.sin(slow * TAU / 16 + k * 2), wide = .16 + .13 * Math.sin(slow * TAU / 32 + k), c = set[(k + 1) % 3]; const side = unit([q.way[2], 0, -q.way[0]]); for (let j = 0; j < many; j++) { const a = (j - (many - 1) / 2) * wide * .45, up = .05 + .16 * (q.at[1] < 26 ? Math.abs(sway) /* those by the decks only ever point up, over everybody's heads */ : sway) + .02 * Math.abs(j - (many - 1) / 2), d = unit([0, 1, 2].map(m => q.way[m] * Math.cos(a) + side[m] * Math.sin(a) + (m === 1 ? up : 0))); lines.push({ a: q.at, b: hits(q.at, d), c: c.map(v => v * (calm ? .3 : .5 + .5 * h)) }); } }
    const flash = strobe(beat, calm), hue = color(0); return { heads, lines, flash, ball: slow * TAU / 64, hue, second: color(1), heat: h, beat: pulse(beat, calm), left, part: part.name, i };
  }
  /** Where a thin ray ends in the open hall. */
  const HALL = { lo: [-30.2, 13, 75.2], hi: [30.2, 47, 124.6] }, hits = (o, d) => { let t = 90; for (let i = 0; i < 3; i++) if (Math.abs(d[i]) > 1e-6) { const k = ((d[i] > 0 ? HALL.hi : HALL.lo)[i] - o[i]) / d[i]; if (k > 0) t = Math.min(t, k); } return o.map((v, i) => v + d[i] * t); };
  /** How bright the whole hall is because of all that, for the rule about flashes: what a wide look at it would measure. */
  const bright = q => .30 + .30 * q.beat + q.heads.reduce((s, h) => s + (h.c[0] * .3 + h.c[1] * .5 + h.c[2] * .2), 0) / Math.max(1, q.heads.length) * .5 + q.flash * .55;

  /* ---------- killers in a crowd ---------- */
  /** Takes the gun out of somebody's hands and puts it back, for as long as it is under their jacket. a: from Bodies.make. */
  function hide(a, on, Bo = root.Bodies) { if (!a.own) { a.look = { ...a.look }; a.own = a.look.gun; } const want = on ? 'none' : a.own; if (a.look.gun === want) return; a.look.gun = want; a.gun = Bo.GUNS[want] ?? Bo.GUNS.none; }
  const V = { sub: (a, b) => a.map((v, i) => v - b[i]), add: (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(...a) };
  /** Turns a bone's three directions the shortest way that takes `from` to `to`. */
  function swung(R, from, to) { const a = unit(from), b = unit(to), w = V.cross(a, b), c = V.dot(a, b), k = 1 / Math.max(1 + c, .02), o = new Float64Array(9); for (let r = 0; r < 3; r++) { const v = [R[r * 3], R[r * 3 + 1], R[r * 3 + 2]], q = V.cross(w, v), n = V.dot(w, v) * k; for (let i = 0; i < 3; i++) o[r * 3 + i] = v[i] * c + q[i] + w[i] * n; } return o; }
  /** The tell: the right hand goes under the left side of the jacket. w: 0 not yet, 1 all the way in. It bends the arm of the pose that bodies.js has just made, so whatever else they do goes on. */
  function reach(a, w, B = root.Bodies?.B) {
    if (!a.set || !B || w <= .001) return; const { P, R } = a, [s, e, h] = [B.upperarmR, B.forearmR, B.handR], z = a.K.size, C = R[B.chest], out = (x, y, d) => [0, 1, 2].map(i => P[B.chest][i] + (C[i] * x + C[3 + i] * y + C[6 + i] * d) * z), S = P[s], E = P[e], H = P[h], la = V.len(V.sub(E, S)), lb = V.len(V.sub(H, E));
    const goal = out(-.20, .16, .47), to = H.map((v, i) => mix(v, goal[i], w) + C[6 + i] * .32 * z * Math.sin(Math.PI * w)); let d = V.sub(to, S), l = V.len(d); const most = (la + lb) * .995, least = Math.abs(la - lb) + .1; l = clamp(l, least, most); const u = unit(d), k = clamp((la * la + l * l - lb * lb) / (2 * la * l), -1, 1), pole0 = [0, 1, 2].map(i => mix(V.sub(E, S)[i], (C[i] * .85 - C[3 + i] * .62 + C[6 + i] * .10) * la, w)), pole = unit(V.add(pole0, u, -V.dot(pole0, u)));
    const E1 = V.add(V.add(S, u, la * k), pole, la * Math.sqrt(1 - k * k)), H1 = V.add(S, u, l), J = a.K.J, was = [V.sub(E, S), V.sub(H, E)], now = [V.sub(E1, S), V.sub(H1, E1)]; R[s] = swung(R[s], was[0], now[0]); R[e] = swung(R[e], was[1], now[1]); R[h] = swung(R[h], was[1], now[1]); const go = V.sub(H1, H); P[e] = E1; P[h] = H1; if (a.gP) a.gP = V.add(a.gP, go);
    for (const b of [s, e, h]) { const o = b * 12, q = R[b], j = J[b]; for (let r = 0; r < 3; r++) { a.bones[o + r * 4] = q[r]; a.bones[o + r * 4 + 1] = q[3 + r]; a.bones[o + r * 4 + 2] = q[6 + r]; a.bones[o + r * 4 + 3] = P[b][r] - q[r] * j[0] - q[3 + r] * j[1] - q[6 + r] * j[2]; } }
  }
  /** Which leaves of the gates stand how far open, as rows for the stage: [which thing, 0, 0, how far it is turned]. */
  const TURN = 1.78, swinging = age => { const u = clamp(age / 1.5), s = u * u * (3 - 2 * u); return s + .035 * Math.sin(u * 9) * (1 - u) * (u > .7 ? 1 : 0); };
  /**
   * One contract's night, for hunt.js: the crowd, the lamps, the gates and the music of a place that has them, or null for any other place.
   * o: { map, job, sways: what can move there (stage), small, calm: () => bool, ear: () => { ctx, out } or null, own: (to) => turns down the page's own music }
   */
  function open({ map, job, sways = [], small = false, calm = () => false, ear = () => null, own = () => {} }) {
    if (!map.show) return null; const crowd = root.Throng?.open?.({ crowd: job.throng, small, map }) ?? null, stamp = () => performance.now() / 1000; let music = null, base = 0, mark = stamp(), raised = -9, tuned = -9, now = 0, hushed = 1, over = false;
    const gates = (map.gates ?? []).map((q, i) => ({ q, i, at: q.opens < (job.began ?? 1) ? -99 : null, leaves: [] })); sways.forEach((s, i) => { const k = s.is === 'gate' ? map.parts[s.parts[0]]?.gate : null; if (k != null) gates[k]?.leaves.push(i); });
    const beat = () => music ? music.beat() : base + (stamp() - mark) / BEAT;
    const it = {
      crowd, get beat() { return beat(); }, /** On to another bar of the music, for tests and pictures. */ skip(beats) { base += beats; if (music) { base = music.beat() + beats; mark = stamp(); music.stop(); music = null; } }, get music() { return !!music?.ready; }, pulse: () => pulse(beat(), calm()),
      /** One step of the rules has been taken. you: { at, eye, yaw }; aims: whether you hold the sight up. */
      tick(dt, you, aims) { now += dt; if (aims && now - raised > .1) { raised = now; job.raise?.(you.yaw, 30); } it.listen(you); },
      /** The music, from where you are. */
      listen(you) {
        const e = ear(); if (!e && music) { base = music.beat(); mark = stamp(); music.stop(); music = null; own(null); } if (e && !music && !over) music = play(e.ctx, e.out, { small, from: beat() }); if (!music) return; music.tick(); const t = stamp(); if (t - tuned < .08) return; tuned = t; const l = hearing(map, you.eye), F = map.throng.floor, a = Math.atan2((F.x0 + F.x1) / 2 - you.eye[0], F.z1 - you.eye[2]) - you.yaw; music.hear(l, Math.sin(a), hushed); if (music.ready) own({ gain: 0, hz: 400, q: .5, low: 0 });
      },
      hush(k) { hushed = k; }, duck(k) { music?.duck(k); },
      /** Something the rules said. */
      happens(e) { if (e.is === 'gate') for (const i of e.ids) if (gates[i]) gates[i].at = now; },
      /** Before and after bodies.js moves a killer. */
      before(a, m) { if (crowd) hide(a, !!m.hid && !m.down); },
      after(a, m, dt) { if (!crowd || m.down) return; const to = m.act === 'draw' && m.tell != null ? 1 : 0; a.inside = to ? Math.min(1, (a.inside ?? 0) + dt / .55) : Math.max(0, (a.inside ?? 0) - dt / .16); if (a.inside > 0) reach(a, a.inside * a.inside * (3 - 2 * a.inside)); },
      /** Water washes. pools: whoever stands in one is clean again. */
      washes: (x, z) => map.show.pools.some(p => p.round ? Math.hypot(x - (p.x0 + p.x1) / 2, z - (p.z0 + p.z1) / 2) < p.round : x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1),
      /** What the picture needs, once a frame. */
      picture(f, { still = false } = {}) {
        const b = beat(), quiet = still || calm(); f.show = root.Night.frame?.(map, b, { eye: f.eye, t: f.t, calm: quiet, small }) ?? null; if (crowd) { crowd.beat = b; crowd.show = f.show; f.crowd = crowd; }
        const rows = gates.filter(g => g.at != null && g.leaves.length).map(g => ({ g, far: Math.hypot(g.q.at[0] - f.eye[0], g.q.at[1] - f.eye[1], g.q.at[2] - f.eye[2]) })).sort((a, c) => a.far - c.far).slice(0, 5).flatMap(({ g }) => g.leaves.map((i, s) => [i, 0, 0, (s ? -1 : 1) * (g.q.way ?? 1) * TURN * swinging(now - g.at)])); if (rows.length) f.sway = [...rows, ...(f.sway ?? [])];
      },
      close() { over = true; music?.stop(); music = null; own(null); },
    };
    return it;
  }

  /** Lets go of the music that was made for this sound card. What is playing plays on. */
  const forget = ctx => shelf.delete(ctx);
  const core = { forget, hide, reach, swinging, open, play, BPM, BEAT, BAR, PARTS, BARS, BEATS, partAt, loud, MAKE, NAMES, hearing, muffled, strobe, pulse, lights, bright, HUES, HALL };
  if (node) module.exports = core;

  /* ---------- on the graphics chip ---------- */
  /** For any shader: vec3 show(p, n), what the lamps of the show and the water of the baths throw on a card at p that faces n, in the light of the place. */
  const MOST = 8, SHOWN = `uniform vec4 uHeadA[${MOST}],uHeadD[${MOST}];uniform vec3 uHeadC[${MOST}];uniform vec4 uBall,uFlash;uniform vec4 uPoolA[3],uPoolB[3];uniform vec2 uRipple;
float caustic(vec2 p,float t){vec2 a=p*.62+vec2(sin(p.y*.55+t)*.8+sin(p.y*.23-t*.7),cos(p.x*.50-t*.9)*.8+cos(p.x*.27+t*.6)),b=mat2(.8,.6,-.6,.8)*p*.81+vec2(cos(p.y*.48-t*1.1),sin(p.x*.44+t*.8))*.9;float u=abs(sin(a.x)+cos(a.y))*.5,v=abs(sin(b.x*1.1)+cos(b.y*1.1))*.5;return pow(1.-u,10.)*.9+pow(1.-v,10.)*.7+pow(1.-u*v,14.)*.12;}
vec3 show(vec3 p,vec3 n){vec3 c=vec3(0.);
if(uFlash.w>0.&&p.y>12.6&&abs(p.x)<31.&&p.z>74.5&&p.z<125.5){float e=smoothstep(31.,30.,abs(p.x));for(int i=0;i<${MOST};i++){vec3 d=p-uHeadA[i].xyz;float l=length(d);d/=max(l,1e-3);float s=smoothstep(uHeadA[i].w,mix(uHeadA[i].w,1.,.55),dot(d,uHeadD[i].xyz));if(s>0.)c+=uHeadC[i]*s*max(-dot(n,d),0.)*(.85+.15*n.y);}
vec3 b=p-uBall.xyz;float l=length(b);vec3 w=b/max(l,1e-3);float a=atan(w.x,w.z)+uBall.w,h=asin(clamp(w.y,-1.,1.));vec2 g=vec2(a*5.5,h*6.5),k=floor(g);vec2 f=fract(g)-.5;float r=fract(sin(dot(k,vec2(127.1,311.7)))*43758.55);float dotw=smoothstep(.20,.07,length(f*vec2(cos(h),1.)*(1.+r)));c+=uFlash.rgb*0.+vec3(.95,.9,.82)*dotw*step(.38,r)*max(-dot(n,w),0.)*.34*smoothstep(46.,12.,l);
c+=uFlash.rgb*(.45+.55*max(n.y,0.));c*=e;}
if(uRipple.y>0.&&p.y<14.6){for(int i=0;i<3;i++){vec4 A=uPoolA[i],B=uPoolB[i];if(B.w<=0.)continue;vec2 o=max(vec2(A.x-p.x,A.z-p.z),vec2(p.x-A.y,p.z-A.w));float far=length(max(o,0.)),up=p.y-B.x;if(far>15.||up<-.3)continue;FLATfloat k=caustic(q,uRipple.x)*exp(-far*.16)*smoothstep(-.2,.6,up)*mix(1.,.55,smoothstep(2.,11.,up))*max(.25,.62-n.y*.6);c+=vec3(B.y,B.z,uRipple.y)*k;}}
return c;}`, SHOW = SHOWN.replace('FLAT', 'vec2 q=abs(n.y)>.5?p.xz:abs(n.x)>.5?vec2(p.z,p.y+p.x*.2):vec2(p.x,p.y+p.z*.2);'), /* the same on somebody: the pattern of the place on the water the light came from, at a slant away from the middle of the pool */ SHOWROUND = SHOWN.replace('FLAT', 'vec2 m=p.xz-vec2(A.x+A.y,A.z+A.w)*.5,q=p.xz-(p.y-B.x)*.8*m*inversesqrt(dot(m,m)+9.);');
  /** Tells a program what show() needs. q: from frame(). */
  function tell(u, q) { const { gl } = root.Show; if (!q?.put) { if (u.uFlash) gl.uniform4f(u.uFlash, 0, 0, 0, 0); if (u.uRipple) gl.uniform2f(u.uRipple, 0, 0); return; } const f = q.put; if (u.uHeadA) gl.uniform4fv(u.uHeadA, f.A); if (u.uHeadD) gl.uniform4fv(u.uHeadD, f.D); if (u.uHeadC) gl.uniform3fv(u.uHeadC, f.C); if (u.uBall) gl.uniform4fv(u.uBall, f.ball); if (u.uFlash) gl.uniform4fv(u.uFlash, f.flash); if (u.uPoolA) gl.uniform4fv(u.uPoolA, f.PA); if (u.uPoolB) gl.uniform4fv(u.uPoolB, f.PB); if (u.uRipple) gl.uniform2fv(u.uRipple, f.ripple); }
  const HOT = 13, LAP = 3.2;
  /** One frame of the show: what is lit, and from where you are, what of it can be seen. */
  function frame(map, beat, { eye, t, calm = false, small = false }) {
    const S = map.show, near = eye[1] > 11 && eye[2] > 58, q = near ? lights(S, beat, { calm, small, floor: map.throng.floor.y }) : { heads: [], lines: [], flash: 0, ball: 0, beat: pulse(beat, calm), hue: [0, 0, 0], second: [0, 0, 0], heat: 0, i: 0 }, P = map.show.pools.map(p => ({ p, far: Math.hypot(Math.max(p.x0 - eye[0], 0, eye[0] - p.x1), Math.max(p.z0 - eye[2], 0, eye[2] - p.z1)) })).sort((a, b) => a.far - b.far).slice(0, 3).map(q => q.p);
    return Object.assign(q, { t, eye, beats: beat, near, wet: eye[1] < 16 && eye[2] < 60, water: P, small, calm, map, put: null });
  }
  /** How strong it all is where the light of a place is usually `mid`: the stage says so, once a frame. */
  function fit(q, mid) {
    if (!q) return null; const A = new Float32Array(MOST * 4), D = new Float32Array(MOST * 4), C = new Float32Array(MOST * 3), PA = new Float32Array(12), PB = new Float32Array(12), near = q.near ? 1 : 0; q.mid = mid; /* there are more lamps than a shader takes: those it leaves out still hang in the air */
    q.lit = q.heads.length > MOST ? q.heads.filter((_, i) => i % Math.ceil(q.heads.length / MOST) === 0).slice(0, MOST) : q.heads; q.lit.forEach((h, i) => { A.set([...h.at, Math.cos(Math.atan(h.wide))], i * 4); D.set([...h.dir, 0], i * 4); C.set(h.c.map(v => v * mid * HOT), i * 3); });
    if (q.wet) q.water.forEach((p, i) => { PA.set([p.x0, p.x1, p.z0, p.z1], i * 4); PB.set([p.y, (p.c?.[0] ?? .25) * mid * LAP, (p.c?.[1] ?? .6) * mid * LAP, 1], i * 4); }); const b = q.map.show.ball.at; q.put = { A, D, C, PA, PB, ball: new Float32Array([...b, q.ball]), flash: new Float32Array([q.flash * mid * 3.2, q.flash * mid * 3.3, q.flash * mid * 3.6, near]), ripple: new Float32Array([q.t % 900 * .55, q.wet ? mid * LAP : 0]) }; return q;
  }
  /** What the show throws on somebody at p, added to twelve numbers of light: how much, and how much more toward x, y and z. */
  function lit(q, p, o) {
    if (!q?.near || !q.put || Math.abs(p[0]) > 31 || p[2] < 74.5 || p[2] > 125.5 || p[1] < 12.5) return o; const one = (c, d, k) => { for (let i = 0; i < 3; i++) { o[i] += c[i] * k * .30; for (let a = 0; a < 3; a++) o[3 + a * 3 + i] -= c[i] * d[a] * k * .55; } };
    q.lit.forEach((h, i) => { const d = [0, 1, 2].map(a => p[a] - h.at[a]), l = Math.hypot(...d) || 1, w = d.map(v => v / l), c0 = q.put.A[i * 4 + 3], k = smooth(c0, mix(c0, 1, .55), w[0] * h.dir[0] + w[1] * h.dir[1] + w[2] * h.dir[2]); if (k > 0) one([q.put.C[i * 3], q.put.C[i * 3 + 1], q.put.C[i * 3 + 2]], w, k); }); if (q.flash > .01) one([q.put.flash[0], q.put.flash[1], q.put.flash[2]], [0, -1, 0], .8); return o;
  }
  if (!root.Show?.gl) { root.Night = { ...core, SHOW, SHOWROUND, frame, fit, lit }; return; }
  const { gl } = root.Show, HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision mediump sampler2DArray;
`, FULL = HEAD + 'out vec2 vQ;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vQ=p;gl_Position=vec4(p,0.,1.);}';
  /** What the lamps throw on the solid things of the place. It is laid over the finished light by multiplying, so every tile and plank answers with its own color. */
  const THROW = glsl => HEAD + glsl + SHOW + `in vec2 vQ;uniform sampler2D uDeep;uniform mat4 uBack;uniform vec2 uPix;uniform float uMid;out vec4 o;
vec3 at(vec2 q){vec4 p=uBack*vec4(q,texture(uDeep,q*.5+.5).r*2.-1.,1.);return p.xyz/p.w;}
void main(){float d=texture(uDeep,vQ*.5+.5).r;if(d>=.99999)discard;vec3 p=at(vQ),a=at(vQ+vec2(uPix.x,0.))-p,b=p-at(vQ-vec2(uPix.x,0.)),e=at(vQ+vec2(0.,uPix.y))-p,f=p-at(vQ-vec2(0.,uPix.y));vec3 x=dot(a,a)<dot(b,b)?a:b,y=dot(e,e)<dot(f,f)?e:f,n=cross(y,x);n*=inversesqrt(max(dot(n,n),1e-20));if(dot(n,uEye-p)<0.)n=-n;
vec3 c=show(p+n*.05,n);if(c.r+c.g+c.b<uMid*.004)discard;vec3 w=max(air(p+n*.4),vec3(uMid*.05));o=vec4(min(c/w,vec3(34.)),0.);}`;
  /** The wall of light behind the decks: pictures of nothing, five of them, each its own piece of arithmetic: ink that spreads, a net that breathes, reeds in a current, rings where something fell in, and slow plates of tile. */
  const WALL = [HEAD + 'uniform mat4 uP;uniform vec4 uBox;uniform float uDeepZ;out vec2 vU;out vec3 vP;void main(){vec2 q=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:0.,gl_VertexID>1&&gl_VertexID!=3?1.:0.);vU=q;vP=vec3(mix(uBox.x,uBox.y,q.x),mix(uBox.z,uBox.w,q.y),uDeepZ);gl_Position=uP*vec4(vP,1.);}',
    glsl => HEAD + glsl + `in vec2 vU;in vec3 vP;uniform vec3 uInk,uInk2;uniform vec4 uGo;/* beat, which, which before, over */uniform vec2 uLamp;out vec4 o;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.27+ns(p*4.1+3.)*.15+ns(p*8.3)*.08;}
vec3 pic(int k,vec2 q,float b){float t=b*.25,e=exp(-fract(b)*2.6);vec3 c=vec3(0.);
if(k==0){float v=fb(q*1.5+vec2(fb(q*1.2+t*.30)*2.2,t*.22));float l=abs(fract(v*7.-t*.35)-.5);c=mix(uInk,uInk2,v)*smoothstep(.20,.02,l)*(.55+.6*e)+uInk*.10*v;}
else if(k==1){vec2 g=q*vec2(5.,5.)+vec2(sin(q.y*2.+t)*.8,cos(q.x*1.7-t*.8)*.8);vec2 f=abs(fract(g)-.5);float w=.06+.10*e*(.5+.5*sin(length(q)*3.-t*3.));c=uInk*smoothstep(w,w*.3,min(f.x,f.y))+uInk2*smoothstep(.16,.02,length(f-.5))*1.4*(.3+e);}
else if(k==2){float s=0.;for(int i=0;i<3;i++){float z=float(i)+1.;float x=q.x*(5.+z*3.)+sin(q.y*(1.3+z*.3)+t*(1.+z*.4)+z)*(.5+q.y*.35);float n=floor(x);s+=smoothstep(.30,.04,abs(fract(x)-.5))*step(q.y,1.1+h2(vec2(n,z))*1.6+.25*e)/z;}c=mix(uInk2,uInk,q.y*.4)*s*.8;}
else if(k==3){for(int i=0;i<4;i++){float z=floor(t*.5+float(i)*.25),a=fract(t*.5+float(i)*.25);vec2 m=vec2(h2(vec2(z,float(i)))-.5,h2(vec2(float(i),z))-.5)*vec2(3.6,1.6)+vec2(0.,1.2);float l=length(q-m);c+=mix(uInk,uInk2,float(i)*.33)*smoothstep(.10,0.,abs(l-a*3.4))*(1.-a)*1.5+uInk*.25*smoothstep(.05,0.,abs(l-a*2.1))*(1.-a);}}
else{vec2 g=q*vec2(2.2,2.6);vec2 i=floor(g+vec2(mod(floor(g.y),2.)*.5,0.)),f=fract(g+vec2(mod(floor(g.y),2.)*.5,0.));float on=step(.52,h2(i+floor(t*.5+h2(i)*4.)));float r=smoothstep(.03,.07,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));c=mix(uInk,uInk2,h2(i+3.))*r*(on*(.35+.75*e)+.05);}
return c;}
void main(){vec2 q=(vU-vec2(.5,0.))*vec2(5.4,2.);float far=length(uEye-vP);vec2 px=vU*vec2(192.,72.);vec2 s=(floor(px)+.5)/vec2(192.,72.);float led=smoothstep(26.,9.,far);vec2 qq=mix(q,(s-vec2(.5,0.))*vec2(5.4,2.),led);vec3 c=mix(pic(int(uGo.z),qq,uGo.x),pic(int(uGo.y),qq,uGo.x),uGo.w);vec2 f=fract(px)-.5;c*=mix(1.,smoothstep(.52,.25,length(f))*1.6,led);vec2 m=fract(vU*vec2(8.,3.));c*=.86+.14*smoothstep(0.,.02,min(min(m.x,1.-m.x),min(m.y,1.-m.y)));vec3 v=normalize(uEye-vP);c*=.45+.55*max(-v.z,0.);o=vec4(haze(c*uLamp.x+uLamp.y*.02,vP),1.);}`];
  /** Thin light in haze: a card along each ray that always turns its broad side to you. */
  const RAYS = [HEAD + `uniform mat4 uP;uniform vec3 uFrom;uniform vec4 uA1[36],uB1[36];out vec3 vP;out float vX,vK;flat out vec3 vC;void main(){int i=gl_VertexID/6,k=gl_VertexID%6;vec3 a=uA1[i].xyz,b=uB1[i].xyz;float s=(k==1||k==2||k==4)?1.:0.,x=(k>1&&k!=3)?1.:-1.;vec3 p=mix(a,b,s),d=normalize(b-a),w=cross(d,p-uFrom);w*=inversesqrt(max(dot(w,w),1e-8));float far=length(p-uFrom);p+=w*x*max(.030,far*.0016);vP=p;vX=x;vK=s;vC=vec3(uA1[i].w,uB1[i].w,0.);gl_Position=uP*vec4(p,1.);}`,
    glsl => HEAD + glsl + `in vec3 vP;in float vX,vK;flat in vec3 vC;uniform vec3 uInk;uniform vec4 uGo;out vec4 o;float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=0.;for(int k=0;k<8;k++){vec3 e=vec3(k&1,(k>>1)&1,k>>2);vec3 w=mix(1.-f,f,e);a+=h3(i+e)*w.x*w.y*w.z;}return a;}
void main(){float c=exp(-vX*vX*5.)*(.30+1.0*n3(vP*.55+vec3(0.,-uGo.x*.10,uGo.x*.07)));o=vec4(uInk*c*uGo.y*(1.-.55*vK)*uGo.z,0.);}`];
  /** Steam over warm water: soft clouds that rise, spread and thin out, each a card that faces you and stands back from whatever is behind it. */
  const STEAM = [HEAD + `uniform mat4 uP;uniform vec3 uEye;uniform vec4 uA1[36],uB1[36];out vec3 vP;out vec2 vQ1;flat out vec4 vS;void main(){int i=gl_VertexID/6,k=gl_VertexID%6;vec2 q=vec2((k==1||k==2||k==4)?1.:-1.,(k>1&&k!=3)?1.:-1.);vec3 c=uA1[i].xyz,d=normalize(vec3(uEye.x-c.x,0.,uEye.z-c.z)),r=vec3(d.z,0.,-d.x);vec3 p=c+r*q.x*uA1[i].w+vec3(0.,1.,0.)*q.y*uA1[i].w*.72;vP=p;vQ1=q;vS=uB1[i];gl_Position=uP*vec4(p,1.);}`,
    glsl => HEAD + glsl + `in vec3 vP;in vec2 vQ1;flat in vec4 vS;uniform sampler2D uDeep;uniform vec2 uPix;uniform vec4 uGo;out vec4 o;float h3(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n3(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h3(i),h3(i+vec2(1,0)),f.x),mix(h3(i+vec2(0,1)),h3(i+vec2(1,1)),f.x),f.y);}
float lin(float z){z=z*2.-1.;return (-2.*420.*.12/(420.-.12))/(z-(420.+.12)/(420.-.12));}
void main(){float r=dot(vQ1,vQ1);if(r>1.)discard;vec2 q=vQ1*1.6+vec2(vS.y*7.,vS.y*3.-uGo.x*.13);q+=vec2(n3(q*1.3+vS.y),n3(q.yx*1.2+4.+vS.y))*1.1;float n=n3(q)*.55+n3(q*2.1+3.)*.3+n3(q*4.3)*.15,a=smoothstep(.34,.78,n)*pow(1.-r,1.4)*vS.x;float d=lin(texture(uDeep,gl_FragCoord.xy*uPix).r),z=lin(gl_FragCoord.z);a*=smoothstep(0.,1.6,d-z)*smoothstep(1.2,4.5,z);if(a<.004)discard;vec3 c=haze(air(vP+vec3(0.,.3,0.))*1.15,vP);o=vec4(c*a,a);}`];
  /** The moving lamps themselves: a yoke under the truss, a body that turns in it, and the lens, which is the brightest thing in the hall when it looks at you. */
  const BODY = [HEAD + `uniform mat4 uP;uniform vec4 uA1[36],uB1[36];out vec3 vP,vN;out vec2 vK;flat out vec3 vC;void main(){int i=gl_VertexID/144,k=gl_VertexID%144,q=k%6;vec3 at=uA1[i].xyz,d=uB1[i].xyz;vec3 c=at-vec3(0.,.95,0.),s=normalize(cross(vec3(0.,1.,.001),d)),u=cross(d,s);vC=vec3(uA1[i].w,uB1[i].w,0.);
if(k<108){int j=k/6;/* twelve sides, and a round front and back of six wedges each */float e=(q==2||q==4||q==5)?1.:0.,a=float(j+((q==1||q==2||q==4)?1:0))/12.*6.2831853;if(j<12){float l=mix(-.62,.62,e),r=mix(.30,.46,e);vN=normalize(s*cos(a)+u*sin(a)-d*.13);vP=c+d*l+(s*cos(a)+u*sin(a))*r;vK=vec2(0.,e);}else{int w=(k-72)/3,r=(k-72)%3;float b=(float(w%6)+(r==2?1.:0.))/6.*6.2831853,o=r==0?0.:w<6?.46:.30;vP=c+d*(w<6?.60:-.61)+(s*cos(b)+u*sin(b))*o;vN=w<6?d:-d;vK=vec2(0.,.2);}}
else{int j=(k-108)/6;vec3 y=normalize(vec3(d.z,0.,-d.x)+vec3(1e-4,0.,0.)),z=vec3(-y.z,0.,y.x);vec2 m=vec2((q==1||q==2||q==4)?1.:-1.,(q==2||q==4||q==5)?1.:-1.);if(j<4){float o=j<2?1.:-1.,f=(j&1)==0?1.:-1.;vP=at+y*o*(.55+.03*f)+z*m.x*.13+vec3(0.,-.55+m.y*.50,0.);vN=y*o*f;}else{vP=at+y*m.x*.58+z*m.y*.17+vec3(0.,j==4?-.02:-.10,0.);vN=vec3(0.,j==4?1.:-1.,0.);}vK=vec2(0.,.3);}gl_Position=uP*vec4(vP,1.);}`,
    glsl => HEAD + glsl + `in vec3 vP,vN;in vec2 vK;flat in vec3 vC;uniform vec4 uC1[36];uniform vec4 uGo;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uEye-vP);if(dot(n,v)<0.)n=-n;vec3 c=air(vP)*(.030+.10*pow(1.-max(dot(n,v),0.),4.))*(1.+.3*step(.92,vK.y));o=vec4(haze(c,vP),1.);}`];
  /** The lenses: a round spot of light on each body, wide and soft when it looks at you. */
  const LENS = [HEAD + `uniform mat4 uP;uniform vec3 uEye;uniform vec4 uA1[36],uB1[36];out vec2 vQ1;flat out vec3 vC;void main(){int i=gl_VertexID/12,k=gl_VertexID%6;bool halo=gl_VertexID%12>5;vec2 m=vec2((k==1||k==2||k==4)?1.:-1.,(k>1&&k!=3)?1.:-1.);vec3 d=uB1[i].xyz,c=uA1[i].xyz-vec3(0.,.95,0.)+d*.64,s=normalize(cross(vec3(0.,1.,.001),d)),u=cross(d,s),to=uEye-c;float far=length(to),face=max(dot(to/far,d),0.);vec3 p;float l=uA1[i].w;
if(!halo){p=c+(s*m.x+u*m.y)*.42;vC=vec3(l*(.5+3.*face),0.,0.);}else{vec3 z=to/far,x=normalize(cross(vec3(0.,1.,0.),z)),y=cross(z,x);float r=(.9+far*.030)*(.35+1.9*pow(face,6.));p=c+z*.7+(x*m.x+y*m.y)*r;vC=vec3(l*(.05+.85*pow(face,10.)),1.,0.);}vQ1=m;gl_Position=uP*vec4(p,1.);if(i<0)gl_Position=vec4(2.);}`,
    glsl => HEAD + glsl + `in vec2 vQ1;flat in vec3 vC;uniform vec4 uGo;uniform vec3 uInk;out vec4 o;void main(){float r=length(vQ1);if(r>1.)discard;float a=vC.y>.5?pow(1.-r,3.):smoothstep(1.,.75,r)*(.55+.45*smoothstep(.5,0.,r));o=vec4(uInk*vC.x*a*uGo.y,0.);}`];
  const KINDS = ['light', 'wall', 'rays', 'steam', 'body', 'lens'];
  let asked = null, box = null; const ask = (glsl = root.Stage?.glsl) => { if (!glsl) return true; asked ??= { light: Show1.begin(FULL, THROW(glsl)), wall: Show1.begin(WALL[0], WALL[1](glsl)), rays: Show1.begin(RAYS[0], RAYS[1](glsl)), steam: Show1.begin(STEAM[0], STEAM[1](glsl)), body: Show1.begin(BODY[0], BODY[1](glsl)), lens: Show1.begin(LENS[0], LENS[1](glsl)) }; if (asked.done) return true; if (!KINDS.every(k => Show1.finished(asked[k]))) return false; asked.done = Object.fromEntries(KINDS.map(k => [k, Show1.program(null, null, asked[k])])); return true; }, Show1 = root.Show;
  const nothing = () => box ??= gl.createVertexArray();
  function turned(m) { const a = m, o = new Float32Array(16), b = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) b.push([i, j]); /* by cofactors */ const M = (r, c) => a[c * 4 + r], d3 = (r, c) => { const R = [0, 1, 2, 3].filter(i => i !== r), C = [0, 1, 2, 3].filter(i => i !== c), g = (i, j) => M(R[i], C[j]); return g(0, 0) * (g(1, 1) * g(2, 2) - g(1, 2) * g(2, 1)) - g(0, 1) * (g(1, 0) * g(2, 2) - g(1, 2) * g(2, 0)) + g(0, 2) * (g(1, 0) * g(2, 1) - g(1, 1) * g(2, 0)); }; let det = 0; for (let c = 0; c < 4; c++) det += (c % 2 ? -1 : 1) * M(0, c) * d3(0, c); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = ((r + c) % 2 ? -1 : 1) * d3(r, c) / det; return o; }
  const rows = q => { const a = new Float32Array(144), b = new Float32Array(144); q.heads.slice(0, 36).forEach((h, i) => { a.set([...h.at, 1], i * 4); b.set([...h.dir, 0], i * 4); }); return [a, b]; };
  /** it: what frame() gave. when: 'light', after the solid place and before the people; 'air', after everything solid. */
  function draw(q, s, when) {
    if (!q?.put || !ask(s.glsl)) return; const P = asked.done, go = g => { gl.useProgram(g.p); s.tell(g.u); if (g.u.uP) gl.uniformMatrix4fv(g.u.uP, false, s.uP); if (g.u.uEye) gl.uniform3fv(g.u.uEye, s.eye); return g.u; }; gl.bindVertexArray(nothing());
    if (when === 'light') { if (!s.depth || !q.near && !q.wet) return; gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE, gl.ZERO, gl.ONE); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); const u = go(P.light); tell(u, q); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, s.depth); if (u.uDeep) gl.uniform1i(u.uDeep, 14); gl.uniformMatrix4fv(u.uBack, false, turned(s.uP)); gl.uniform2f(u.uPix, 4 / s.w, 4 / s.h); if (u.uMid) gl.uniform1f(u.uMid, s.mid); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); }
    if (when === 'wall' && q.near) { const w = q.map.show.wall, u = go(P.wall), n = q.i % 5, was = (q.i + 8) % 9 % 5; gl.uniform4f(u.uBox, w.x1, w.x0, w.y0, w.y1); gl.uniform1f(u.uDeepZ, w.z - .05); gl.uniform3fv(u.uInk, q.hue); gl.uniform3fv(u.uInk2, q.second); gl.uniform4f(u.uGo, q.calm ? q.t * .8 : q.beats % 4096, n, was, 1); if (u.uLamp) gl.uniform2f(u.uLamp, s.mid * 4.6 * (q.calm ? .6 : .55 + .45 * q.beat), s.mid); gl.drawArrays(gl.TRIANGLES, 0, 6); const b = go(P.body), [a1, b1] = rows(q); gl.uniform4fv(b.uA1, a1); gl.uniform4fv(b.uB1, b1); gl.drawArrays(gl.TRIANGLES, 0, 144 * Math.min(36, q.heads.length)); }
    if (when === 'air' && q.near && q.heads.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); const u = go(P.lens), [a1, b1] = rows(q); gl.uniform4fv(u.uA1, a1); gl.uniform4fv(u.uB1, b1); gl.uniform4f(u.uGo, s.t, s.mid * 26 * (s.pre ?? 1), 0, 0); q.heads.slice(0, 36).forEach((h, i) => { gl.uniform3fv(u.uInk, h.c); gl.drawArrays(gl.TRIANGLES, i * 12, 12); }); gl.disable(gl.BLEND); gl.depthMask(true); }
    if (when === 'air' && q.near && q.lines.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); const u = go(P.rays), a = new Float32Array(144), b = new Float32Array(144); const l = q.lines.slice(0, 36); l.forEach((r, i) => { a.set(r.a, i * 4); b.set(r.b, i * 4); }); gl.uniform4fv(u.uA1, a); gl.uniform4fv(u.uB1, b); gl.uniform3fv(u.uFrom, s.eye); gl.uniform3fv(u.uInk, l[0].c); if (u.uGo) gl.uniform4f(u.uGo, s.t, s.mid * 9, s.pre ?? 1, 0); gl.drawArrays(gl.TRIANGLES, 0, 6 * l.length); gl.disable(gl.BLEND); gl.depthMask(true); }
    if (when === 'steam' && q.wet && s.depth) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); const u = go(P.steam), a = new Float32Array(144), b = new Float32Array(144), l = []; q.map.show.pools.forEach((p, k) => { const many = p.round ? 5 : q.small ? 8 : 14; for (let i = 0; i < many; i++) { const r = fract(i * .618 + k * .37), r2 = fract(i * .7548 + k * .11), long = 7 + 5 * r2, age = fract((q.calm ? q.t * .35 : q.t) / long + r), at = p.round ? [(p.x0 + p.x1) / 2 + Math.cos(i * 2.4) * p.round * .6, 0, (p.z0 + p.z1) / 2 + Math.sin(i * 2.4) * p.round * .6] : [mix(p.x0 + 1, p.x1 - 1, r), 0, mix(p.z0 + 1, p.z1 - 1, r2)]; l.push({ p: [at[0] + Math.sin(q.t * .21 + i) * .7, p.y + .5 + age * 4.6, at[2] + Math.cos(q.t * .17 + i * 2) * .7], r: 1.7 + 2.6 * age, k: (p.cold ? .10 : .30) * smooth(0, .22, age) * smooth(1, .45, age), s: r * 9 }); } });
      l.forEach(c => { c.d = Math.hypot(c.p[0] - s.eye[0], c.p[2] - s.eye[2]); }); l.sort((x, y) => y.d - x.d); const m = l.slice(-36); m.forEach((c, i) => { a.set([...c.p, c.r], i * 4); b.set([c.k, c.s, 0, 0], i * 4); }); gl.uniform4fv(u.uA1, a); gl.uniform4fv(u.uB1, b); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, s.depth); if (u.uDeep) gl.uniform1i(u.uDeep, 14); gl.uniform2f(u.uPix, 1 / s.w, 1 / s.h); if (u.uGo) gl.uniform4f(u.uGo, s.t, 0, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 6 * m.length); gl.disable(gl.BLEND); gl.depthMask(true);
    }
    gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
  }
  root.Night = { ...core, SHOW, SHOWROUND, tell, frame, fit, lit, draw, ask, play };
})(globalThis);
