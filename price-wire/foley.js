/* foley.js: synthesized sound effects for a dark, neon, film-noir page. Web Audio only, no samples.

   const foley = Foley(ctx, destination);        // or Foley(ctx, destination, { seed: 7 })
   foley.clack({ size: .8 });
   foley.boom({ at: ctx.currentTime + 2, gain: .7 });

   Every sound takes { at, gain, seed } on top of its own options:
     at    start time in ctx seconds (default now; a time in the past means now)
     gain  loudness, 1 = as mixed
     seed  a number; the same seed always gives the same take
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
    const voice = ({ at = 0, gain = 1, seed = deal() * 2 ** 32 }, len, { wet = 0, fade = .015 } = {}) => {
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

      const main = add(GainNode, { gain }, out);
      draw(main.gain, t, [[len - fade, gain], [len, 0]]);
      if (wet) {
        room ??= new ConvolverNode(ctx, { buffer: stock(ctx, 'plate', makePlate) });
        if (!inRoom++) room.connect(out);
        main.connect(add(GainNode, { gain: wet }, room));
      }
      // A source far below hearing that outlasts everything else; when it ends, the sound is taken apart.
      // It must not be exactly 0: Chrome switches a ringing filter off soon after its input goes truly silent.
      const last = add(ConstantSourceNode, { offset: 1e-8 }, main);
      last.onended = () => {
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
        // An oscillator shaped by a loudness curve; it runs exactly as long as the curve.
        tone(type, frequency, points, to) {
          const node = add(OscillatorNode, { type, frequency: first(frequency) }, v.level(points, to));
          move(node.frequency, frequency);
          node.start(t + points[0][0]);
          node.stop(t + points.at(-1)[0]);
        },
        // Noise shaped by a loudness curve, from a random spot in the loop.
        air(points, to) {
          const buffer = stock(ctx, 'noise', makeNoise);
          const node = add(AudioBufferSourceNode, { buffer, loop: true }, v.level(points, to));
          node.start(t + points[0][0], roll() * buffer.duration);
          node.stop(t + points.at(-1)[0]);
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
        const curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(1.6 * (i / 128 - 1)) / Math.tanh(1.6));
        const warm = v.add(WaveShaperNode, { curve, oversample: '2x' }, v.level(.215));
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

      // A hanging steel plate, rung by a bullet. Farther is quieter, duller, and more echo than plate.
      steel({ far = .3, ...o } = {}) {
        far = clamp(far, 0, 1);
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
