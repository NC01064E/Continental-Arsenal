/* foley.js: synthesized sound effects for a dark, neon, film-noir page. Web Audio only, no samples.

   const foley = Foley(ctx, destination);        // or Foley(ctx, destination, { seed: 7 })
   foley.clack({ size: .8 });
   foley.boom({ at: ctx.currentTime + 2, gain: .7 });

   Every sound takes { at, gain, seed, part } on top of its own options:
     at    start time in ctx seconds (default now; a time in the past means now)
     gain  loudness, 1 = as mixed
     seed  a number; the same seed always gives the same take
     part  the scene it belongs to, by any name. hush({ part }) fades out whatever that scene still has playing
   Every sound is fully scheduled when the call returns, and returns the ctx time at which its last echo is over.
   At that moment it stops and disconnects every node it made.

   The first sound that needs noise or the room builds them, once per ctx. To get that out of the way early,
   call foley.boom({ gain: 0 }). Check changes with: node foley.check.mjs */
globalThis.Foley = (() => {
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const mix = (a, b, x) => a + (b - a) * x;

  // Small seeded generator (mulberry32): call the result for numbers from 0 to 1.
  const dice = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let x = Math.imul(seed ^ seed >>> 15, 1 | seed);
    x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
    return ((x ^ x >>> 14) >>> 0) / 2 ** 32;
  };

  // A soft limit for low notes: driven harder, they growl instead of getting louder.
  const WARM = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(1.6 * (i / 128 - 1)) / Math.tanh(1.6));

  // Two seconds of stereo white noise: the raw material for air, scrapes and dust.
  const makeNoise = ctx => {
    const buffer = ctx.createBuffer(2, 2 * ctx.sampleRate, ctx.sampleRate);
    for (const c of [0, 1]) {
      const data = buffer.getChannelData(c), roll = dice(11 + c);
      for (let i = 0; i < data.length; i++) data[i] = roll() * 2 - 1;
    }
    return buffer;
  };

  // The room: a dark plate, 1.8 s long. Noise that fades out while its top end closes from 4 kHz to 600 Hz.
  // The bottom is taken out, so that a boom stays firm and only its strike echoes.
  const ROOM = 1.8;
  const makePlate = ctx => {
    const rate = ctx.sampleRate, n = Math.round(ROOM * rate), buffer = ctx.createBuffer(2, n, rate);
    const smooth = hz => 1 - Math.exp(-2 * Math.PI * hz / rate), rumble = smooth(170);
    for (const c of [0, 1]) {
      const data = buffer.getChannelData(c), roll = dice(71 + c);
      let a = 0, b = 0, deep = 0, mud = 0, k = 0;
      for (let i = 0; i < n; i++) {
        const x = i / n;
        if (i % 64 === 0) k = smooth(600 + 3400 * (1 - x) ** 5);
        a += k * (roll() * 2 - 1 - a);
        b += k * (a - b);
        deep += rumble * (b - deep);
        mud += rumble * (b - deep - mud);
        data[i] = (b - deep - mud) * Math.exp(-5 * x) * Math.min(1, x * 300, (1 - x) * 4);
      }
    }
    return buffer;
  };

  // Both buffers are built on first use, once per ctx.
  const built = new WeakMap();
  const stock = (ctx, name, build) => {
    if (!built.has(ctx)) built.set(ctx, {});
    return built.get(ctx)[name] ??= build(ctx);
  };

  return (ctx, out, { seed: session = Math.random() * 2 ** 32 } = {}) => {
    const rate = ctx.sampleRate, deal = dice(session);
    let room, inRoom = 0;

    // Set a parameter moving through [seconds, value] points: exponential between positive values, else straight.
    const draw = (param, t, points) => points.reduce((last, [s, value]) => {
      if (last === null) param.setValueAtTime(value, t + s);
      else if (last > 0 && value > 0) param.exponentialRampToValueAtTime(value, t + s);
      else param.linearRampToValueAtTime(value, t + s);
      return value;
    }, null);

    // One playing sound: `len` seconds long, plus the room's tail if `wet` sends some of it there.
    // Times inside a sound are seconds from its start. Parts connect to `main` unless told otherwise.
    const playing = new Map();
    // Your own shot, at arm's length: the edge, the blast, its chest, and the action working. What the room does to it is din.js's `tail`.
    // k: how high it speaks. deep: its chest. long: seconds. A shorter barrel lets more of the powder burn outside, so it is louder and
    // rougher; a bigger round is lower and longer. The top is rounded off on purpose: in life it would hurt.
    const HANDS = { pistol: { k: 1.10, deep: .72, long: .42, inches: 4.5 }, smg: { k: 1.22, deep: .62, long: .36, inches: 9 },
      rifle: { k: .88, deep: .95, long: .62, inches: 16 }, shotgun: { k: .66, deep: 1.25, long: .72, inches: 18.5 } };
    const own = ({ kind = 'pistol', inches, rows, loads = 'self' }, hush, o) => {
      const G = HANDS[kind] ?? HANDS.pistol, ftlb = rows?.[0]?.ftlb ?? 400, big = clamp(Math.log2(Math.max(ftlb, 60) / 60) / 6, 0, 1);
      const stub = clamp((inches ?? G.inches) / G.inches, .45, 1.7), rough = clamp(1.25 - .35 * stub, .7, 1.2), len = G.long * mix(.85, 1.2, big) + .25;
      const v = voice(o, len, { fade: .12 }), k = v.vary(G.k * mix(1.12, .9, big), .025), deep = G.deep * mix(.8, 1.15, big);
      const works = (when, strength) => {      // the slide or the bolt going back and coming home: close to you, and quiet under the shot
        const part = v.metal([[610 * k, .03, .05], [1120 * k, .022, .042], [1730 * k, .014, .02]]);
        v.hit(part, when, strength, .5);
        v.hit(part, when + v.vary(kind === 'pistol' ? .038 : .052, .1), strength * 1.2, .4);
      };
      if (hush) {
        const soft = v.filter('lowpass', 1500, .5, v.level(.8));
        v.tone('sine', [[0, 150 * k], [.10, 60 * k]], [[0, 0], [.006, .155 * deep], [.12, .012], [.18, 0]]);
        v.air([[0, 0], [.004, .42], [.03, .16], [.16, .03], [.34, 0]], v.filter('bandpass', [[0, 900 * k], [.3, 380 * k]], .7, soft));
        v.air([[0, 0], [.03, .05], [.12, .06], [len, 0]], v.filter('bandpass', [[0, 700], [len, 300]], .8, soft));
        if (loads === 'self') works(.018, 1.5);
        return v.end;
      }
      const all = v.level(mix(.53, .62, big)), top = v.filter('lowpass', 3800, .5, v.filter('highpass', 45, .7, all));
      v.hit(top, 0, .315 * .62 * rough / 1000 * rate, .62);
      v.air([[0, 0], [.001, .75 * rough], [.010, .42 * rough], [.045, .03], [.07, 0]], v.filter('lowpass', [[0, 3400], [.05, 1100]], .5, top));
      const warm = v.add(WaveShaperNode, { curve: WARM, oversample: '2x' }, v.level(.34, top));
      v.air([[0, 0], [.002, 1.7 * rough], [.03, 1.0], [.10, .34], [len * .7, .02], [len, 0]], v.filter('bandpass', [[0, 1150 * k], [.05, 720 * k], [len, 300 * k]], .7, warm));
      v.tone('sine', [[0, 210 * k], [.04, 104 * k], [.3, 46 * k]], [[0, 0], [.005, .75 * deep], [.08, .36 * deep], [.3, .02], [.36, 0]], warm);
      v.air([[0, 0], [.005, 1.1 * deep], [.07, .55 * deep], [len * .6, .06], [len, 0]], v.filter('lowpass', [[0, 620 * k], [len * .5, 240 * k], [len, 110 * k]], .7, warm));
      if (loads === 'self') works(kind === 'pistol' ? .045 : .062, 1);
      return v.end;
    };
    const voice = ({ at = 0, gain = 1, seed = deal() * 2 ** 32, part }, len, { wet = 0, fade = .015 } = {}) => {
      const t = Math.max(at, ctx.currentTime), end = t + len + (wet && ROOM + .02), roll = dice(seed), nodes = [];
      const add = (Node, options, to) => {
        const node = new Node(ctx, options);
        nodes.push(node);
        if (to) node.connect(to);
        return node;
      };
      // For a parameter given as a number or as points: where it starts.
      const first = x => Array.isArray(x) ? x[0][1] : x;
      const move = (param, x) => { if (Array.isArray(x)) draw(param, t, x); };

      // a sound that belongs to a scene leaves through one more tap, which hush() can shut
      const tap = part ? add(GainNode, {}, out) : out, main = add(GainNode, { gain }, tap);
      if (part) playing.set(tap, part);
      draw(main.gain, t, [[len - fade, gain], [len, 0]]);
      if (wet) {
        room ??= new ConvolverNode(ctx, { buffer: stock(ctx, 'plate', makePlate) });
        if (!inRoom++) room.connect(out);
        (part ? tap : main).connect(add(GainNode, { gain: wet }, room));
      }
      // A source far below hearing that outlasts everything else; when it ends, the sound is taken apart.
      // It must not be exactly 0: Chrome switches a ringing filter off soon after its input goes truly silent.
      const last = add(ConstantSourceNode, { offset: 1e-8 }, main);
      last.onended = () => {
        playing.delete(tap);
        for (const node of nodes) node.disconnect();
        if (wet && !--inRoom) room.disconnect();
      };
      last.start(t);
      last.stop(end);

      const v = {
        end, add, roll,
        // x, give or take a fraction of itself
        vary: (x, by) => x * (1 + by * (2 * roll() - 1)),
        level(points, to = main) {
          const node = add(GainNode, { gain: first(points) }, to);
          move(node.gain, points);
          return node;
        },
        filter(type, frequency, Q, to = main) {
          const node = add(BiquadFilterNode, { type, Q, frequency: first(frequency) }, to);
          move(node.frequency, frequency);
          return node;
        },
        // Where a part is heard, from -1 (left) to 1 (right).
        pan(points, to = main) {
          const node = add(StereoPannerNode, { pan: first(points) }, to);
          move(node.pan, points);
          return node;
        },
        // An oscillator shaped by a loudness curve; it runs exactly as long as the curve.
        tone(type, frequency, points, to) {
          const node = add(OscillatorNode, { type, frequency: first(frequency) }, v.level(points, to));
          move(node.frequency, frequency);
          node.start(t + points[0][0]);
          node.stop(t + points.at(-1)[0]);
          return node;
        },
        // Noise shaped by a loudness curve, from a random spot in the loop. Played slower (`speed` under 1) it turns to rumble.
        air(points, to, speed = 1) {
          const buffer = stock(ctx, 'noise', makeNoise);
          const node = add(AudioBufferSourceNode, { buffer, loop: true, playbackRate: first(speed) }, v.level(points, to));
          move(node.playbackRate, speed);
          node.start(t + points[0][0], roll() * buffer.duration);
          node.stop(t + points.at(-1)[0]);
        },
        // A breath, right here and not around us: a mouth of one channel, and air going through it from `low` to `high`.
        mouth: () => v.add(GainNode, { channelCount: 1, channelCountMode: 'explicit' }, v.filter('lowpass', 1900, .5)),
        breath(mouth, from, to, level, low, high, k) {
          const shape = [[0, 0], [.2, .35], [.6, 1], [.85, .5], [1, 0]].map(([x, y]) => [mix(from, to, x), y * level]);
          v.air(shape, v.filter('bandpass', [[from, low * k], [to, high * k]], 1.3, mouth));
          v.air(shape.map(([s, y]) => [s, y * .5]), v.filter('bandpass', [[from, low * 2.3 * k], [to, high * 1.9 * k]], 2, mouth));
        },
        // One heartbeat, heard from inside the chest: two knocks `gap` seconds apart, the second lighter.
        heart(beat, level, gap, to) {
          const chest = v.filter('lowpass', 240, .7, to), k = v.vary(1, .04);
          for (const [when, hz, loud] of [[beat, 78, level], [beat + gap, 96, level * .62]]) {
            v.tone('sine', [[when, hz * k], [when + .12, hz * .6 * k]],
              [[when, 0], [when + .014, loud], [when + .13, loud * .03], [when + .15, 0]], to);
            v.air([[when, 0], [when + .012, loud * 2], [when + .07, loud * .1], [when + .08, 0]], chest, .3);
          }
        },
        // A piece of metal: resonators tuned to [Hz, seconds to ring out, level], spread a little left and right.
        // Scaled so that a hit of strength 1 makes each one ring at its level.
        metal(modes, to = main) {
          // always one channel: a filter forgets what it was ringing with if its input changes between mono and stereo
          const input = add(GainNode, { channelCount: 1, channelCountMode: 'explicit' });
          last.connect(input);
          const sides = [-.3, .3].map(pan => add(StereoPannerNode, { pan }, to));
          modes.forEach(([hz, ring, level], i) => {
            const gain = add(GainNode, { gain: level * ring * rate / 13.8 }, sides[i % 2]);
            input.connect(add(BiquadFilterNode, { type: 'bandpass', frequency: hz, Q: hz * ring / 2.2 }, gain));
          });
          return input;
        },
        // One contact: a smooth push of `ms` milliseconds. Longer is softer, like a rubber mallet against a hammer.
        hit(to, when, strength, ms) {
          const n = Math.max(4, Math.round(ms / 1000 * rate)), buffer = ctx.createBuffer(1, n, rate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < n; i++) data[i] = strength * (1 - Math.cos(2 * Math.PI * i / n)) / n;
          add(AudioBufferSourceNode, { buffer }, to).start(t + when);
        },
      };
      return v;
    };

    return {
      // Not a sound: a scene that ends early takes its sounds with it, quickly but without a click.
      hush({ part }) {
        for (const [tap, of] of playing) if (of === part) tap.gain.setTargetAtTime(0, ctx.currentTime, .04);
      },

      // A machined part seating into another: touch, then home, about 25 ms apart. Bigger parts are lower and ring longer.
      clack({ size = .5, ...o } = {}) {
        size = clamp(size, 0, 1);
        const v = voice(o, .235), hz = v.vary(1500 * .27 ** size, .05), ring = mix(.055, .13, size), gap = v.vary(.025, .12);
        const part = v.metal([[hz, ring, .15], [hz * 1.58, ring * .8, .1], [hz * 2.41, ring * .55, .07],
          [hz * 3.36, ring * .35, .05], [v.vary(4300, .08), .012, .07]]);
        v.hit(part, 0, .5, .18);
        v.hit(part, gap, 1, mix(.2, .5, size));
        // the weight behind it
        v.tone('sine', [[gap, 210 - 90 * size], [gap + .09, 120 - 55 * size]],
          [[gap, 0], [gap + .003, .05 + .13 * size], [gap + .1, .001], [gap + .11, 0]]);
        return v.end;
      },

      // The reverse: a light slide of metal on metal, then the tick as it comes free.
      lift(o = {}) {
        const v = voice(o, .28), free = v.vary(.135, .1), hz = v.vary(2300, .06);
        const rough = v.level(.7, v.filter('bandpass', [[0, 1500], [free, 3400]], 1.6));
        // the slide catches and slips, faster as it goes
        v.tone('triangle', [[0, 85], [free, 170]], [[0, .3], [free, .3]], rough.gain);
        v.air([[0, 0], [free * .75, .28], [free, .03], [free + .01, 0]], rough);
        const part = v.metal([[hz, .1, .09], [hz * 1.71, .07, .06], [hz * 2.6, .04, .035]]);
        v.hit(part, free, 1, .2);
        return v.end;
      },

      // Air rushing past as the camera moves: a deep body of wind with a little breath on top. No hiss.
      whoosh({ dur = .9, up = true, ...o } = {}) {
        dur = clamp(dur, .2, 10);
        const v = voice(o, dur), pass = v.vary(.58, .08), k = v.vary(1, .08);
        // a smooth swell that is loudest as the air goes by
        const swell = (level, power) => Array.from({ length: 25 }, (_, i) =>
          [dur * i / 24, i % 24 && level * Math.sin(Math.PI * (i / 24) ** (Math.log(.5) / Math.log(pass))) ** power]);
        const sweep = (from, top, to) => up ? [[0, from * k], [dur * pass, top * k], [dur, to * k]]
          : [[0, to * k], [dur * (1 - pass), top * k], [dur, from * k]];
        const rumble = v.filter('highpass', 45, .7);
        v.air(swell(.68, 2), v.filter('lowpass', sweep(90, 340, 220), .6, rumble));
        v.air(swell(.18, 3), v.filter('bandpass', sweep(260, 950, 620), .8, v.filter('lowpass', 1500, .5, rumble)));
        return v.end;
      },

      // A trailer hit: the floor drops from 80 Hz to 30 Hz, and the room answers for a long time.
      boom(o = {}) {
        const v = voice(o, 1.45, { wet: 1.2, fade: .05 }), k = v.vary(1, .04);
        const warm = v.add(WaveShaperNode, { curve: WARM, oversample: '2x' }, v.level(.215));
        v.tone('sine', [[0, 82 * k], [.1, 66 * k], [.55, 34 * k], [1.4, 29 * k]],
          [[0, 0], [.006, .9], [.3, .6], [1.3, .01], [1.4, 0]], warm);
        // an octave up, so that small speakers have something to play
        v.tone('triangle', [[0, 190 * k], [.4, 70 * k]], [[0, 0], [.004, .15], [.35, .003], [.4, 0]], v.filter('lowpass', 420, .7));
        // the strike itself, dull and wide
        v.air([[0, 0], [.003, .5], [.07, .1], [.4, .002], [.42, 0]], v.filter('lowpass', [[0, 1100], [.3, 160]], .7));
        // dust coming down, which keeps the room talking after the hit
        v.air([[0, 0], [.12, .16], [1.25, .045], [1.38, 0]], v.filter('lowpass', 480, .7));
        return v.end;
      },

      // Tension: a sour cluster and a rising wind, climbing and trembling faster, then cut dead.
      riser({ dur = 2, ...o } = {}) {
        dur = clamp(dur, .3, 20);
        const v = voice(o, dur, { fade: .006 }), root = v.vary(73, .04);
        const climb = top => [[0, 0], [dur * .02, top * .08], [dur * .5, top * .24], [dur, top]];
        const shake = v.level(1);
        v.tone('sine', [[0, 4], [dur, v.vary(15, .1)]], [[0, .02], [dur, .4]], shake.gain);
        const dark = v.filter('lowpass', [[0, 170], [dur, 2300]], 1.5, shake);
        // a root, a minor second rubbing against it, the fifth and the octave, all sliding up an octave
        for (const [ratio, level] of [[1, .066], [1.06, .058], [1.5, .04], [2.01, .028]])
          v.tone('sawtooth', [[0, root * ratio], [dur, root * ratio * 2]], climb(level), dark);
        v.air(climb(.15), v.filter('bandpass', [[0, 220], [dur, 2600]], 1.1, shake));
        return v.end;
      },

      // A heavy gold coin on marble: rings, bounces, spins up faster and faster, and lies down.
      coin(o = {}) {
        const v = voice(o, 1.62, { fade: .05 }), hz = v.vary(2650, .04), down = v.vary(1.3, .03);
        // lying flat, the marble takes the ring away
        const free = v.level([[0, 1], [down, 1], [down + .3, .03]]);
        const gold = v.metal([[hz, 1.1, .11], [hz * 1.0035, 1, .065], [hz * 1.73, .75, .065], [hz * 2.33, .5, .04], [hz * 3.1, .25, .018]], free);
        const marble = v.metal([[v.vary(1050, .1), .03, .08], [v.vary(1700, .1), .018, .065]]);
        const contact = v.level(1, gold);
        contact.connect(marble);
        const land = (when, force) => v.hit(contact, when, force, .2);
        let when = 0, force = 1;
        for (let hop = v.vary(.2, .06); hop > .06; hop *= v.vary(.68, .06)) {
          land(when, force);
          when += hop;
          force *= .62;
        }
        // the spin: contacts from about 14 to 45 a second, fading as it settles
        while (when < down) {
          const x = when / down;
          land(when, v.vary(mix(.3, .1, x), .25));
          when += v.vary(1 / mix(9, 45, x ** 2), .08);
        }
        land(down, .28);
        return v.end;
      },

      // A sword drawn: edge against scabbard, then the steel sings on its own.
      blade(o = {}) {
        const v = voice(o, 1.22, { fade: .12 }), hz = v.vary(1240, .04), drawn = v.vary(.3, .08);
        const steel = v.metal([[hz, 1, .5], [hz * 1.004, .95, .4], [hz * 1.83, 1, .5], [hz * 2.76, .85, .42], [hz * 2.77, .8, .3],
          [hz * 3.9, .6, .2], [hz * 5.1, .4, .09]].map(([f, ring, level]) => [f, ring, level * .6]));
        // the scrape is heard twice: as the thing that sets the steel ringing, and on its own
        v.air([[0, 0], [drawn * .8, .008], [drawn, .001], [drawn + .02, 0]], steel);
        v.air([[0, 0], [drawn * .85, .1], [drawn, .01], [drawn + .02, 0]], v.filter('bandpass', [[0, 1400], [drawn, 4200]], 1.4));
        v.hit(steel, drawn, .2, .25);
        return v.end;
      },

      // A hanging steel plate, rung by a bullet. Farther is quieter, duller, and more echo than plate. `late` is the same ring
      // reaching the gun long after the hit: only its glow is left. Give both the same `seed` and it is the same plate.
      steel({ far = .3, late = false, ...o } = {}) {
        far = clamp(far, 0, 1);
        if (late) {
          const v = voice(o, 2.8, { wet: 1.4, fade: 1.1 }), hz = v.vary(640, .06);
          // it fades in after the strike is over, so there is no click to hear
          const loud = .42 * .4 ** far, glow = v.filter('lowpass', 1050 * .7 ** far, .5, v.level([[0, 0], [.02, loud * .02], [.14, loud]]));
          v.hit(v.metal([[hz, 3, .07], [hz * 1.006, 2.9, .05], [hz * 1.52, 2, .045], [hz * 2.27, 1.4, .03]], glow), 0, 1, .6);
          return v.end;
        }
        const v = voice(o, 1.65, { wet: mix(.2, 1.3, far), fade: .3 }), hz = v.vary(640, .06);
        const haze = v.filter('lowpass', 850 * 9 ** (1 - far) ** 2, .5, v.level(.2 ** far));
        const plate = v.metal([[hz, 2.2, .07], [hz * 1.006, 2.1, .05], [hz * 1.52, 1.6, .06], [hz * 2.27, 1.3, .07], [hz * 2.29, 1.2, .05],
          [hz * 3.41, .7, .055], [hz * 4.9, .4, .04], [hz * 6.6, .06, .04]], haze);
        v.hit(plate, 0, 1, mix(.22, .6, far));
        return v.end;
      },

      // A suppressed report for the range: a soft thump and a breath of air. Farther is quieter and duller.
      crack({ far = 0, ...o } = {}) {
        far = clamp(far, 0, 1);
        const v = voice(o, .45), k = v.vary(1, .07);
        const haze = v.filter('lowpass', 3200 * .2 ** far, .5, v.level(.3 ** far));
        v.tone('sine', [[0, 165 * k], [.09, 68 * k]], [[0, 0], [.005, .14], [.13, .003], [.15, 0]], haze);
        v.air([[0, 0], [.004, .3], [.05, .1], [mix(.2, .4, far), .002], [.43, 0]], v.filter('bandpass', [[0, 1100 * k], [.2, 380 * k]], .7, haze));
        // the action cycling
        const slide = v.metal([[1900 * k, .03, .02], [3100 * k, .02, .015]], haze);
        v.hit(slide, v.vary(.052, .1), 1, .2);
        return v.end;
      },

      // Following the bullet, 0: looking through the sight, close and quiet, with room above it for the riser. A slow breath in, half
      // of it out, and hold; three heartbeats, each longer in coming; the magnification ring clicking round; and the trigger,
      // which breaks 20 ms before `dur` so that it is over exactly then. The beats fall at .38, .58 and .83 of `dur`.
      sight({ dur = 2.8, ...o } = {}) {
        dur = clamp(dur, 1, 10);
        const v = voice(o, dur, { fade: .003 }), k = v.vary(1, .05), at = x => x * dur;
        const mouth = v.mouth();
        v.breath(mouth, at(.02), at(.33), .2, 420, 780, k);
        v.breath(mouth, at(.37), at(.54), .13, 560, 300, k);
        [.38, .58, .83].forEach((beat, i) => v.heart(at(beat), .085 - .01 * i, Math.min(.17, dur * .07)));
        const ring = v.metal([[1750 * k, .012, .022], [2600 * k, .008, .011]]);
        for (let i = 0, when = at(.62); i < 4; i++, when += v.vary(.07, .15)) v.hit(ring, when, v.vary(.8, .25), .3);
        const trigger = v.metal([[940 * k, .014, .19], [1580 * k, .01, .16], [2350 * k, .007, .06], [260 * k, .016, .1]]);
        v.hit(trigger, dur - .02, 1, .3);
        return v.end;
      },

      // Following the bullet, 1: the shot as time grinds to a halt. A hard, dry crack, then its body, slowed to a crawl: low thunder
      // that rolls and sinks away. `size` is how heavy the round is, 0 to 1. `hush` is through a suppressor: a dull thump and
      // a long breath of gas.
      // With `arm`, a weapon as the game carries it, it is that weapon in life instead of the film's long, slowed one: see `own` below.
      report({ size = .6, hush = false, arm = null, ...o } = {}) {
        if (arm) return own(arm, hush, o);
        size = clamp(size, 0, 1);
        const len = mix(1.42, 1.72, size), v = voice(o, len, { fade: .25 }), k = v.vary(1.36 * .6 ** size, .04);
        if (hush) {
          v.tone('sine', [[0, 118 * k], [.12, 62 * k], [.4, 42 * k]],
            [[0, 0], [.012, mix(.125, .165, size)], [.14, .04], [.38, .001], [.4, 0]]);
          v.air([[0, 0], [.012, .3], [.09, .04], [.2, 0]], v.filter('lowpass', [[0, 620 * k], [.2, 200 * k]], .6));
          // the gas takes its time: it swells just after the thump and thins out
          const gas = v.filter('lowpass', [[0, 1700], [len, 500]], .5);
          v.air([[0, 0], [.03, .08], [.2, .25], [.55, .17], [len, .025]],
            v.filter('bandpass', [[0, 800 * k], [.2, 660 * k], [len, 230 * k]], .8, gas));
          return v.end;
        }
        // the edge: one push of air, over before the ear can place it, and the grit in it. (A hit spreads its strength over its
        // length, so a longer one needs more to be as tall.)
        const edge = v.filter('highpass', 70, .7, v.level(mix(.58, .7, size))), push = mix(.5, .8, size);
        v.hit(edge, 0, .315 * push / 1000 * rate, push);
        v.air([[0, 0], [.001, .6], [.012, .3], [.06, .01], [.07, 0]],
          v.filter('lowpass', [[0, 3000], [.06, 700]], .5, v.filter('lowpass', 3600, .5, edge)));
        const warm = v.add(WaveShaperNode, { curve: WARM, oversample: '2x' }, v.level(mix(.25, .3, size), v.filter('highpass', 30, .7)));
        v.tone('sine', [[0, 190 * k], [.05, 88 * k], [.3, 44 * k]], [[0, 0], [.006, .5], [.1, .3], [.3, .01], [.34, 0]], warm);
        // the thunder: noise that is itself slowing down. It comes in uneven rolls, each lower and farther off than the last.
        const rolls = [[0, 0], [.03, .9]], dark = [[0, 700 * k]];
        for (let when = v.vary(.15, .2), level = 1.5, hz = 480 * k; when < len - .3; level *= v.vary(.72, .12), hz *= .78) {
          const lull = when + v.vary(.15, .3);
          rolls.push([when, level], [lull, level * v.vary(.45, .3)]);
          dark.push([when, hz], [lull, hz * .62]);
          when = lull + v.vary(.11, .35);
        }
        v.air([...rolls, [len, .01]], v.filter('lowpass', [...dark, [len, 70 * k]], .8, warm), [[0, 1], [.2, .35], [len, .12]]);
        return v.end;
      },

      // 2: what the world sounds like while it barely moves. A bed that sags as time does, thick as water, with two heartbeats in it,
      // at exactly .25 and .66 of `dur`.
      slow({ dur = 1.2, ...o } = {}) {
        dur = clamp(dur, .5, 10);
        const v = voice(o, dur, { fade: Math.min(.3, dur * .3) }), k = v.vary(1, .04), sag = Math.min(.45, dur * .4);
        const fall = hz => [[0, hz * 1.9 * k], [sag, hz * k], [dur, hz * .92 * k]];
        const swell = level => [[0, 0], [Math.min(.12, dur * .15), level], [dur, level * .6]];
        const floor = v.filter('highpass', 30, .7), water = v.filter('lowpass', [[0, 700], [sag, 250], [dur, 200]], 3, floor);
        for (const [hz, level] of [[55, .046], [55.6, .018], [82.7, .022]]) v.tone('triangle', fall(hz), swell(level), water);
        v.tone('sawtooth', fall(110.4), swell(.032), water);
        v.air(swell(.085), water, [[0, .5], [sag, .16], [dur, .14]]);
        for (const beat of [.25, .66]) v.heart(dur * beat, .17, Math.min(.17, dur * .15), floor);
        return v.end;
      },

      // 3: riding along with the bullet. The wind winds up from nothing, the spin whirs in it, faster and faster, and as the camera
      // swings around at `pass` (a fraction of `dur`) it all swoops by, from left to right. `sonic` adds the thin, tearing edge of
      // something faster than sound; without it the ride is rounder and quieter. At the end it is swallowed.
      fly({ dur = 2.5, pass = .5, sonic = true, ...o } = {}) {
        dur = clamp(dur, .5, 20);
        const v = voice(o, dur, { fade: .15 }), k = v.vary(sonic ? 1 : .8, .05), loud = sonic ? .64 : .5;
        const by = clamp(pass, .1, .9) * dur, up = Math.min(.5, dur * .4), near = .13;
        // Every curve below runs through the same moments, close together where things change fast. At each of them:
        // `go` is how far the wind has wound up, `close` how near the camera is, `side` which side, `shift` the doppler shift.
        const moments = [0, .15, .3, .5, .75, 1].map(x => x * up)
          .concat([-7, -4, -2.4, -1.5, -1, -.6, -.3, 0, .3, .6, 1, 1.5, 2.4, 4, 7].map(x => by + x * near), dur)
          .filter(s => s >= 0 && s <= dur).sort((a, b) => a - b).map(s => {
            const u = Math.min(1, s / up), x = (s - by) / near;
            return { s, go: u * u * (3 - 2 * u), close: 1 / (1 + x * x / 2), side: x / (1 + x * x), shift: 2 ** (-.7 * x / Math.hypot(1, x)) };
          });
        const path = f => moments.map(p => [p.s, f(p)]);
        const open = sonic ? 3400 : 2200, gulp = v.level([[0, 1], [dur - .15, 1], [dur, .1]], v.pan(path(p => 1.1 * p.side)));
        const swallow = v.filter('lowpass', [[0, open], [dur - .15, open], [dur, 140]], .6, gulp);
        const whir = v.level(.6, v.filter('highpass', 50, .7, swallow));
        v.tone('sine', path(p => 5 + (13 + 15 * p.s / dur) * p.go * p.shift ** .25), [[0, .42], [dur, .42]], whir.gain);
        // a deep body of wind, the breath on top of it, and the howl of the bullet itself
        v.air(path(p => loud * p.go * (.22 + .36 * p.close)), v.filter('lowpass', path(p => k * (90 + 330 * p.go) * p.shift), .7, whir));
        v.air(path(p => loud * p.go * (.08 + .24 * p.close)),
          v.filter('bandpass', path(p => k * (260 + 600 * p.go) * p.shift), .9, v.filter('lowpass', 2400, .5, whir)));
        v.air(path(p => loud * p.go * (1 + 1.7 * p.close) / p.shift ** .5),
          v.filter('bandpass', path(p => k * (110 + 210 * p.go) * p.shift), 14, whir));
        if (sonic) {
          // torn, not hissed: a narrow band of air whose loudness jumps about like cloth ripping
          const tear = v.level(0, whir);
          v.air(path(p => p.go * (.42 + .62 * p.close)), tear.gain, .007);
          v.air([[0, .55], [dur, .55]], v.filter('bandpass', path(p => k * (900 + 1100 * p.go) * p.shift ** .6), 3, tear));
        }
        return v.end;
      },

      // 4: the breath before the hit. The hit itself, heard backwards: it swells out of nothing and is cut dead at exactly `dur`.
      brace({ dur = .6, ...o } = {}) {
        dur = clamp(dur, .15, 10);
        const v = voice(o, dur, { fade: .006 }), k = v.vary(1, .05);
        const swell = top => [[0, 0], [dur * .08, top * .012], [dur * .5, top * .11], [dur * .82, top * .45], [dur, top]];
        const warm = v.add(WaveShaperNode, { curve: WARM, oversample: '2x' }, v.level(.125));
        v.tone('sine', [[0, 31 * k], [dur * .6, 40 * k], [dur, 70 * k]], swell(.75), warm);
        v.air(swell(.46), v.filter('lowpass', [[0, 140], [dur, 900]], .7, v.filter('highpass', 40, .7)), [[0, .2], [dur, 1]]);
        v.air(swell(.28), v.filter('bandpass', [[0, 260], [dur, 1500]], 1, v.filter('lowpass', 2400, .5)));
        // the steel, ringing the wrong way round
        for (const [hz, level] of [[640, .022], [644, .018], [973, .014], [1453, .01]]) v.tone('sine', hz * k, swell(level));
        return v.end;
      },

      // 5: contact. Metal flattening on steel, slowed until it groans: the strain climbs, and past the middle it gives way.
      crush({ dur = .7, ...o } = {}) {
        dur = clamp(dur, .2, 5);
        const v = voice(o, dur, { fade: Math.min(.08, dur * .12) }), k = v.vary(1, .05), yields = dur * v.vary(.6, .05);
        const bend = hz => [[0, hz * .8 * k], [yields, hz * 1.15 * k], [yields + dur * .12, hz * .74 * k], [dur, hz * .5 * k]];
        const strain = top => [[0, 0], [dur * .05, top * .1], [yields * .6, top * .45], [yields, top],
          [yields + dur * .07, top * .35], [yields + dur * .15, top * .5], [dur * .93, top * .08], [dur, top * .02]];
        const warm = v.add(WaveShaperNode, { curve: WARM, oversample: '2x' }, v.level(.15, v.filter('highpass', 35, .7)));
        const metal = v.metal([[124 * k, .16, .3], [207 * k, .13, .3], [338 * k, .1, .22], [561 * k, .07, .13], [905 * k, .04, .06]], warm);
        // two edges sticking and slipping, never quite evenly
        for (const [hz, level] of [[47, .05], [66, .034]]) {
          const edge = v.tone('sawtooth', bend(hz), strain(level), metal);
          v.air([[0, hz * .3], [dur, hz * .5]], edge.frequency, .004);
        }
        v.tone('sine', bend(44), strain(.22), warm);
        // the grit: grains breaking off, not hiss
        const grain = v.level(0, v.filter('lowpass', 2300, .6));
        v.air(strain(1), grain.gain, .02);
        v.air([[0, .36], [dur, .36]], v.filter('bandpass', bend(1350), 1.3, grain));
        return v.end;
      },

      // The cut into the lab: a high-speed camera arming. A dry click, a chirp of its motor, and a second click.
      shutter(o = {}) {
        const v = voice(o, .25, { fade: .02 }), hz = v.vary(1120, .05), again = v.vary(.165, .04);
        const part = v.metal([[hz, .035, .05], [hz * 1.7, .022, .035], [hz * 2.5, .012, .018], [v.vary(230, .06), .03, .05]]);
        v.hit(part, 0, .8, .3);
        v.tone('sawtooth', [[.035, 140], [.065, 330], [.12, 365], [.145, 190]], [[.035, 0], [.05, .05], [.12, .04], [.145, 0]],
          v.filter('bandpass', 760, 1.2));
        v.hit(part, again, 1, .28);
        return v.end;
      },

      // The lab itself, for as long as the replay runs: a room with almost nothing in it. One slow, low pulse about every 1.15 s
      // (always a whole number of them in `dur`), and air creeping past as if time had all but stopped.
      lab({ dur = 4, ...o } = {}) {
        dur = clamp(dur, .5, 60);
        const v = voice(o, dur, { fade: Math.min(.4, dur * .3) }), k = v.vary(1, .04), floor = v.filter('highpass', 30, .7);
        const n = Math.max(1, Math.round(dur / 1.15)), step = dur / n;
        const hush = level => [[0, 0], [Math.min(.3, dur * .25), level], [dur, level]];
        v.air(hush(.05), v.filter('lowpass', 210, .6, floor), .5);
        const pulse = [[0, 0]];
        for (let i = 0; i < n; i++) pulse.push([(i + .04) * step, .06], [(i + .32) * step, 1], [(i + .9) * step, .06]);
        const swell = v.level([...pulse, [dur, .05]], floor);
        v.tone('sine', 44 * k, [[0, .055], [dur, .055]], swell);
        v.air([[0, .26], [dur, .26]], v.filter('lowpass', 170, .7, swell), .3);
        // the air wanders: every so often it is somewhere else, a little nearer or farther
        const drift = (lo, hi) => Array.from({ length: Math.ceil(dur / .8) + 1 }, (_, i) => [Math.min(dur, i * .8), mix(lo, hi, v.roll())]);
        v.air(hush(.1), v.filter('bandpass', drift(240 * k, 560 * k), 1.8, v.level(drift(.25, 1), v.pan(drift(-.5, .5), floor))), .07);
        return v.end;
      },

      // The range, played by hand, all in real time. First the trigger: the sear lets go, and the striker drops a moment later.
      trigger(o = {}) {
        const v = voice(o, .07, { fade: .012 }), k = v.vary(1, .04);
        const sear = v.metal([[1020 * k, .016, .17], [1690 * k, .011, .13], [2480 * k, .007, .04]]);
        v.hit(sear, 0, 1, .28);
        v.hit(v.metal([[270 * k, .03, .12], [610 * k, .02, .08]]), v.vary(.009, .15), 1, .6);
        return v.end;
      },

      // A rifle's bolt worked by hand: handle up, back to the stop, forward into the chamber, handle down. Steel on steel, with a
      // soft, oily slide between. The four land at about .02, .31, .66 and .84 of `dur`.
      bolt({ dur = 1.15, ...o } = {}) {
        dur = clamp(dur, .5, 4);
        const v = voice(o, dur, { fade: .04 }), k = v.vary(1, .04), at = x => dur * v.vary(x, .02);
        const [up, back, home, down] = [.02, .31, .66, .84].map(at);
        const handle = v.metal([[790 * k, .05, .09], [1340 * k, .035, .065], [2080 * k, .02, .024], [255 * k, .05, .07]]);
        const body = v.metal([[165 * k, .07, .13], [410 * k, .09, .12], [735 * k, .07, .085], [1210 * k, .045, .05], [1930 * k, .02, .016]]);
        const oil = v.filter('lowpass', 1700, .5);
        const slide = (from, to, level, low, high) => v.air(
          [[from, 0], [mix(from, to, .35), level * .55], [mix(from, to, .85), level], [to + .012, 0]],
          v.filter('bandpass', [[from, low * k], [to, high * k]], 1.1, oil), .7);
        // the handle cams the bolt loose: it knocks twice
        v.hit(handle, up, .55, .4);
        v.hit(handle, up + v.vary(.034, .15), .8, .35);
        slide(up + .07, back, .115, 380, 820);
        v.hit(body, back, 1, .6);
        // the next round comes up out of the magazine on the way
        slide(back + .1, home, .1, 760, 420);
        v.hit(handle, mix(back, home, .55), .2, .5);
        v.hit(body, home, .8, .7);
        v.hit(handle, down, .9, .4);
        v.hit(body, down + v.vary(.022, .15), .35, .6);
        return v.end;
      },

      // A pump or a lever worked once, back and forward: heavier than a bolt, and hollow, because the tube under the barrel rings.
      // It stops at about .3 of `dur` and is home at .68.
      pump({ dur = .55, ...o } = {}) {
        dur = clamp(dur, .3, 3);
        const v = voice(o, dur, { fade: .04 }), k = v.vary(1, .04), back = dur * v.vary(.3, .03), home = dur * v.vary(.68, .02);
        const tube = v.metal([[118 * k, .06, .17], [236 * k, .085, .2], [702 * k, .045, .08], [1165 * k, .025, .028]]);
        // the slide is heard through the tube too
        const rub = v.add(GainNode, {}), dark = v.filter('lowpass', 2000, .5);
        for (const [hz, level] of [[236, 1.3], [702, .75]]) rub.connect(v.filter('bandpass', hz * k, 3, v.level(level, dark)));
        for (const [from, to, level] of [[0, back, .2], [back + dur * .1, home, .23]])
          v.air([[from, 0], [mix(from, to, .5), level * .6], [to - .006, level], [to + .02, 0]], rub, .7);
        for (const [when, force] of [[back, .8], [home, 1]]) {
          v.hit(tube, when, force * .5, .7);
          v.hit(tube, when + v.vary(.013, .15), force, .9);
        }
        return v.end;
      },

      // An empty case landing on wet concrete: a few soft bounces, and a last roll against the floor. `size` goes from a pistol's
      // case, 0, to a big rifle's, 1.
      brass({ size = .5, ...o } = {}) {
        size = clamp(size, 0, 1);
        const v = voice(o, mix(.62, .85, size), { wet: .3, fade: .1 }), hz = v.vary(2250 * .55 ** size, .05);
        const ring = mix(.07, .14, size);
        const shell = v.metal([[hz, ring, .06], [hz * 1.007, ring * .9, .035], [hz * 1.58, ring * .5, .02]]);
        // the floor takes most of it, and the water on it the rest
        const floor = v.metal([[v.vary(310, .1), .02, .09], [v.vary(560, .1), .014, .065]]), wet = v.filter('lowpass', 850, .6);
        const contact = v.level(1, shell);
        contact.connect(floor);
        let when = 0, force = 1;
        for (let hop = v.vary(mix(.15, .2, size), .1); hop > .04; hop *= v.vary(.68, .08)) {
          v.hit(contact, when, force, .42);
          v.air([[when, 0], [when + .004, .11 * force], [when + .035, .01 * force], [when + .045, 0]], wet);
          when += hop;
          force *= v.vary(.66, .1);
        }
        return v.end;
      },

      // One breath in, and one breath out: the same breath as in the sight.
      inhale(o = {}) {
        const v = voice(o, .9);
        v.breath(v.mouth(), 0, .89, .2, 420, 780, v.vary(1, .05));
        return v.end;
      },
      exhale(o = {}) {
        const v = voice(o, 1.1);
        v.breath(v.mouth(), 0, 1.09, .16, 560, 300, v.vary(1, .05));
        return v.end;
      },

      // One heartbeat, the same as in the sight. Call it once a beat.
      heart(o = {}) {
        const v = voice(o, .34);
        v.heart(0, .085, .17);
        return v.end;
      },

      // A miss: the bullet slaps the concrete down the hall, crumbs fall, and the hall answers. Farther is quieter, duller, and more
      // echo than slap.
      thud({ far = .3, ...o } = {}) {
        far = clamp(far, 0, 1);
        const v = voice(o, .55, { wet: mix(1.4, 4, far), fade: .15 }), k = v.vary(1, .08), wall = v.vary(.19, .1);
        const haze = v.filter('lowpass', 1900 * .2 ** far ** .7, .5, v.level(.72 * .32 ** far));
        v.tone('sine', [[0, 150 * k], [.08, 62 * k]], [[0, 0], [.004, .1], [.1, .004], [.12, 0]], haze);
        v.air([[0, 0], [.002, .65], [.025, .22], [.12, .004], [.14, 0]], v.filter('lowpass', [[0, 1300 * k], [.12, 260 * k]], .7, haze));
        // the far wall gives it back once, before the rest of the hall does
        v.air([[wall, 0], [wall + .015, .13], [wall + .13, .01], [wall + .17, 0]], v.filter('lowpass', 430, .6, haze));
        const crumbs = v.metal([[v.vary(620, .1), .012, .03], [v.vary(980, .1), .008, .02]], haze);
        for (let i = 0, when = .09; i < 5; i++, when += v.vary(.075, .5)) v.hit(crumbs, when, v.vary(.6, .5) * .75 ** i, .6);
        return v.end;
      },

      // One click of a scope's knob: the detent gives, and seats.
      turret(o = {}) {
        const v = voice(o, .034, { fade: .008 }), k = v.vary(1, .02);
        const knob = v.metal([[590 * k, .014, .035], [1480 * k, .011, .045], [2190 * k, .007, .018]]);
        v.hit(knob, 0, .35, .3);
        v.hit(knob, .006, v.vary(1, .08), .28);
        return v.end;
      },

      // A neon tube waking up: two or three buzzing flickers, each with a tink of glass, then a faint hum that settles.
      neon(o = {}) {
        const v = voice(o, .88, { fade: .1 }), mains = v.vary(120, .01), flickers = v.roll() < .5 ? 2 : 3;
        const glass = v.metal([[v.vary(3300, .05), .05, .025], [v.vary(4700, .05), .03, .015]]);
        const glow = [[0, 0]];
        let when = .004;
        for (let i = 1; i <= flickers; i++) {
          const level = v.vary(.5 + .5 * i / flickers, .1), on = v.vary(.06, .3);
          glow.push([when, 0], [when + .002, level], [when + on, level * .6]);
          v.hit(glass, when, level, .15);
          if (i < flickers) glow.push([when + on + .003, 0]);
          when += on + v.vary(.085, .35);
        }
        glow.push([glow.at(-1)[0] + .05, .22], [.88, .04]);
        const tube = v.level(glow, v.filter('highpass', 180, .7));
        v.tone('sawtooth', mains, [[0, .11], [.88, .11]], v.filter('bandpass', 1300, .6, tube));
        v.tone('square', mains / 2, [[0, .03], [.88, .03]], v.filter('lowpass', 900, .7, tube));
        return v.end;
      },

      // The quietest thing here: a fingertip on glass.
      tick(o = {}) {
        const v = voice(o, .036, { fade: .008 }), hz = v.vary(1900, .06);
        v.hit(v.metal([[hz, .025, .028], [hz * 1.62, .015, .016]]), 0, 1, .25);
        return v.end;
      },

      // One leaf of a split-flap board: let go, fall, slap.
      flap(o = {}) {
        const v = voice(o, .055, { fade: .01 }), hz = v.vary(880, .1), slap = v.vary(.011, .2);
        const leaf = v.metal([[hz, .03, .05], [hz * 1.9, .022, .04], [hz * 3.2, .012, .025]]);
        v.hit(leaf, 0, .35, .2);
        v.hit(leaf, slap, v.vary(1, .15), .3);
        v.air([[0, 0], [slap, .05], [.035, .002], [.045, 0]], v.filter('bandpass', 1500, .8));
        return v.end;
      },
    };
  };
})();
