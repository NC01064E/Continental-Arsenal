/* call.js: the voice over the loudspeakers during a contract. It says what is true in your game: the place, the price on you right now, how many are on
   their way, who took the contract, and how it ended. Behind it is the office it speaks from: bell telephones, paper, people.

   The words are our own and the voice is an invented one, made with an open speech program from no recording of anybody. Whole sentences are recorded;
   only the price is put together from pieces, as a station announcement would be. They are in maps/voice.js, which is fetched with the first contract.

   const caller = Call.open({ into: () => din.into(), show: (text, secs) => {…} });      // into: where the sound goes, or null while there should be none
   caller.say(CallCore.wave({ n: 2, of: 5, count: 6, price: 6100000 }));                 // a list of sentences, each { ids, text }
   caller.tick();                                                                         // every frame: starts the next sentence when it is time
   caller.on                                                                              // 0 to 1: how much everything else should step back for it */
(root => {
  const HERE = root.document?.currentScript?.src ?? '', clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ---------- the words, checked by test/call.test.mjs ---------- */
  const dollars = n => `$${Math.round(n).toLocaleString('en-US')}`, one = id => ({ ids: [id] }), MOST = 60, STEP = 5e4;
  /** The pieces an amount is said with. Prices move in steps of $50,000, so there are 19 pieces for the thousands and 60 for the millions. */
  function amount(n) { const p = Math.round(n / STEP) * STEP, m = Math.floor(p / 1e6), k = Math.round(p % 1e6 / 1e3); return m > MOST ? null : [m ? `m-${m}` : null, k ? `k-${k}` : null].filter(Boolean); }
  /** "The price is now $6,100,000." Above sixty million it only says that it is more. */
  const now = n => { const a = amount(n); return a ? { ids: ['now', ...a], text: `The price is now ${dollars(n)}.` } : one('over60'); };
  /** When the contract opens. The first price is one of three, so that is a whole sentence too. */
  const opening = ({ map, level, price }) => [one('attention'), [2, 5, 10].includes(price / 1e6) ? { ids: [`open-${price / 1e6}`], text: `A contract is now open. ${dollars(price)}.` } : now(price), one(`at-${map}`), one(level), one('frozen'), one('clock')];
  /** The first wave comes with the opening, which has said everything. count: how many are coming. */
  const wave = ({ n, of, count, price }) => n < 2 ? [] : [n === of ? one('lastcall') : one('again'), count >= 1 && count <= 16 ? one(`more-${count}`) : null, now(price)].filter(Boolean);
  const taken = map => [one(`taken-${map}`)], guest = () => [one('guest'), one('up')], pause = () => [one('pause')], out = () => [one('closed'), one('accounts'), one('evening')];
  const dead = price => { const a = amount(price); return [one('collected'), a ? { ids: a, text: `${dollars(price)}.` } : one('over60'), one('paid'), one('evening')]; };
  /** What a sentence reads like on the screen. say: the words of every recording. */
  const written = (s, say) => s.text ?? s.ids.map(i => say[i]).join(' ');
  const REST = .5, JOIN = .045, LEAD = .9, TAIL = 1.1;      // seconds: between two sentences, between two pieces of a price, before the first word, and after the last
  /** When each piece of a sentence starts, and how long all of it takes. at: { id: [start, length] } in the recording. */
  function timed(s, at) { let t = 0; const list = s.ids.filter(i => at[i]).map(i => { const x = { id: i, t, from: at[i][0], long: at[i][1] }; t += x.long + JOIN; return x; }); return { list, long: Math.max(0, t - JOIN) }; }
  const core = { amount, now, opening, wave, taken, guest, pause, out, dead, written, timed, dollars, REST, JOIN, LEAD, TAIL, MOST, STEP };
  if (typeof module === 'object') module.exports = core; root.CallCore = core; if (!root.document) return;

  /* ---------- the recording ---------- */
  let asked = null; const decoded = new WeakMap();
  /** Fetches the recording once. Without it there is no voice, and the game goes on. */
  const fetchIt = () => asked ??= root.CALLVOICE ? Promise.resolve(root.CALLVOICE) : new Promise((done, no) => { const s = document.createElement('script'); s.src = new URL('maps/voice.js', HERE || location.href).href + (HERE.match(/\?.*$/)?.[0] ?? ''); s.onload = () => root.CALLVOICE ? done(root.CALLVOICE) : no(new Error('the recording is empty')); s.onerror = () => { asked = null; s.remove(); no(new Error('the recording did not arrive')); }; document.head.append(s); });
  /** Decoded at its own rate, not the page's: a third of the memory, and nothing in it is higher than that. */
  async function decode(ctx, voice) { if (decoded.has(voice)) return decoded.get(voice); const bytes = () => Uint8Array.from(atob(voice.data), c => c.charCodeAt(0)).buffer; let b; try { b = await new OfflineAudioContext(1, 1, voice.rate).decodeAudioData(bytes()); } catch { b = await ctx.decodeAudioData(bytes()); } decoded.set(voice, b); return b; }

  /* ---------- the loudspeakers ---------- */
  const CURVE = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(1.9 * (i / 512 - 1)) / Math.tanh(1.9));
  /** Four of them along the building: the nearest one, and the others a moment later and duller. [seconds, level, side, top in Hz] */
  const HORNS = [[0, 1, 0, 3300], [.088, .36, -.6, 2300], [.197, .22, .64, 1700], [.34, .13, -.2, 1200]];
  /** A horn on a wall has nothing below 320 or above 3300 Hz, rings a little by itself, and is driven too hard. Gives what goes in, and what comes out. */
  function horns(ctx) {
    const add = (Node, o, to) => { const n = new Node(ctx, o); if (to) n.connect(to); return n; }, out = add(GainNode, { gain: .17 }), into = add(GainNode, { gain: 1.6 }); let last = into; const next = n => { last.connect(n); last = n; };
    for (const Q of [.6, 1.1]) next(add(BiquadFilterNode, { type: 'highpass', frequency: 320, Q })); for (const Q of [.6, 1.1]) next(add(BiquadFilterNode, { type: 'lowpass', frequency: 3300, Q }));
    for (const [frequency, Q, gain] of [[760, 3, 3.5], [1350, 4, 4], [2350, 5, 3.2]]) next(add(BiquadFilterNode, { type: 'peaking', frequency, Q, gain })); next(add(WaveShaperNode, { curve: CURVE, oversample: '2x' }));
    for (const [late, gain, pan, frequency] of HORNS) last.connect(add(DelayNode, { maxDelayTime: .5, delayTime: late }, add(BiquadFilterNode, { type: 'lowpass', frequency, Q: .5 }, add(StereoPannerNode, { pan }, add(GainNode, { gain }, out))))); return { into, out };
  }

  /** Opens the line. into(): [nodes the sound goes to], or null while the page is silent; the captions come all the same. */
  function open({ into = () => null, show = () => {}, dice = Math.random } = {}) {
    let voice = null, sound = null, wires = null, office = null, queue = [], due = 0, until = 0, live = false, shut = false; const playing = new Set(), clock = () => wires ? wires.ctx.currentTime : performance.now() / 1000;
    fetchIt().then(v => { voice = v; const to = into(); if (to) return decode(to[0].context, v).then(b => { sound = b; }); }).catch(e => console.warn('The loudspeakers:', e.message));
    /** The line is opened for each announcement: a click, the office, then the voice. */
    function lift() {
      const to = into(); live = true; if (!to || !sound) { wires = null; if (to && voice && !sound) decode(to[0].context, voice).then(b => { sound = b; }).catch(() => {}); due = clock() + .2; return; }
      const ctx = to[0].context, h = horns(ctx), gate = new GainNode(ctx, { gain: 0 }), bed = new GainNode(ctx, { gain: 0 }), t = ctx.currentTime, [from, long] = voice.at.office; gate.connect(h.into); bed.connect(gate); for (const n of to) h.out.connect(n);
      gate.gain.setTargetAtTime(1, t + .05, .004); bed.gain.setTargetAtTime(1, t + .05, .01); office = new AudioBufferSourceNode(ctx, { buffer: sound, loop: true, loopStart: from, loopEnd: from + long }); office.connect(bed); office.start(t, from + dice() * long); wires = { ctx, gate, bed, out: h.out }; click(t + .05); due = t + LEAD;
    }
    /** The switch of the microphone, on and off. */
    function click(t) { const c = voice.at.click; if (!c) return; const n = new AudioBufferSourceNode(wires.ctx, { buffer: sound }); n.connect(wires.gate); n.start(t, c[0], c[1]); }
    /** Says one sentence, and plans the end of the line behind it in case nothing follows. */
    function speak(s) {
      const { list, long } = timed(s, voice.at), t = Math.max(due, clock() + .02); show(written(s, voice.say), long + REST); until = t + long; due = until + REST; if (!wires) return;
      const { ctx, gate, bed } = wires; for (const x of list) { const n = new AudioBufferSourceNode(ctx, { buffer: sound }); n.connect(gate); n.start(t + x.t, x.from, x.long); playing.add(n); n.onended = () => playing.delete(n); }
      for (const p of [gate.gain, bed.gain]) p.cancelScheduledValues(t); gate.gain.setTargetAtTime(1, t, .004); bed.gain.setTargetAtTime(.36, Math.max(ctx.currentTime, t - .12), .05); bed.gain.setTargetAtTime(1, until + .1, .09); gate.gain.setTargetAtTime(0, until + TAIL, .012);
    }
    /** Takes the line down. Its echo is the building's, so that goes on by itself. */
    function drop(quick) { live = false; show('', 0); if (!wires) return; const { ctx, gate, out } = wires, o = office, t = ctx.currentTime; if (quick) gate.gain.cancelScheduledValues(t); gate.gain.setTargetAtTime(0, t, .012); o.stop(t + .1); o.onended = () => setTimeout(() => out.disconnect(), 700); for (const n of playing) n.stop(t + .1); playing.clear(); wires = office = null; }
    return {
      /** list: sentences. first: forget what was still to be said; the sentence that is being spoken is finished. */
      say(list, { first = false } = {}) { if (shut || !list.length) return; if (first) queue = []; if (queue.length > 5) queue.length = 5; queue.push(...list.filter(Boolean)); },
      tick() { if (shut || !voice) return; const t = clock(); if (queue.length) { if (!live) lift(); else if (t > due - .15) speak(queue.shift()); } else if (live && t > until + TAIL + .1) drop(); },
      get on() { return live && clock() < until + .3 ? 1 : 0; }, get line() { return live; }, get left() { return queue.length; }, get ready() { return !!voice; },
      stop() { queue = []; if (live) drop(true); }, close() { this.stop(); shut = true; },
    };
  }
  root.Call = { open, fetch: fetchIt, horns, decode };
})(globalThis);
