// The camera crew: moves models from show.js around the neon corridor. Four sets: the entrance on the home page, the scene
// at the top of an item's page, the gallery cards, and one shot followed down the corridor.
// The page hands over what to show (see sceneOf in the page) and gets told when someone points at a part.
(function (root) {
  const Show = root.Show; if (!Show) { root.Film = null; return; }
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, out = (t, p = 3) => 1 - (1 - clamp(t)) ** p, inout = t => { t = clamp(t); return t * t * (3 - 2 * t); }, near = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  /** Two lights for every colour: its own, and one that sets it off. */
  const PARTNER = { '#ff2a4d': '#a56bff', '#2cc8ff': '#a56bff', '#a56bff': '#ff2a4d', '#2dffb5': '#2cc8ff', '#ff9a1f': '#ff2a4d', '#e3b34c': '#ff9a1f', '#d3deef': '#2cc8ff', '#ff74c8': '#a56bff' };
  const huesFor = c => [c, c, PARTNER[c] ?? '#ffffff', c, PARTNER[c] ?? c];
  const env = { sound: () => null, beat: () => 0, onPoint: () => {}, onPick: () => {} };
  const play = (name, o) => { const f = env.sound(); if (f?.[name]) try { f[name](o); } catch { /* sound is a bonus */ } };

  /* ---------- the clock: one loop for every set on screen ---------- */
  const live = new Set(); let gone = false, raf = 0, last = 0, clock = 4.9;
  const seen = new IntersectionObserver(l => { for (const e of l) { const v = e.target.view; if (v) { v.seen = e.isIntersecting; if (v.seen) wake(); } } }, { rootMargin: '60px' });
  addEventListener('showlost', () => { gone = true; live.clear(); shown = null; });
  function wake() { if (!raf && !gone && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0; const gap = (now - last) / 1000, dt = Math.min(gap || .016, .05); last = now; clock += dt; let busy = false;
    for (const v of live) { if (!v.cv.isConnected) { if (!v.keep) drop(v); continue; } if (!v.seen || v.asleep) continue; if (v.step(dt, clock) !== false) busy = true; }
    if (busy && gap < .3) steer(gap);
    if (busy) wakeNext();
  }
  /* The aim is 60 frames a second. When they come slower, the next ones get fewer pixels, a step at a time; a step that doesn't help is taken back,
     as something else is holding the page up then. Once all is well they return bit by bit, and more cautiously each time that proves too much. */
  let quality = 1, tried = null, until = 0, calmFor = 0, wait = 5, raised = false; const gaps = [];
  function steer(gap) {
    gaps.push(gap); if (gaps.length < 40) return; const g = gaps.splice(0).sort((a, b) => a - b).slice(0, 36), pace = g.reduce((a, b) => a + b, 0) / g.length;   // a hitch while a model loads says nothing about the chip
    if (pace < 1 / 55) { tried = null; if (++calmFor >= wait && quality < 1) { quality = Math.min(1, quality * 1.12); calmFor = 0; raised = true; } return; }
    calmFor = 0; if (raised) { wait = Math.min(60, wait * 2); raised = false; }
    if (tried && pace > tried.pace * .96) { quality = tried.quality; tried = null; until = clock + 20; } else if (quality > .5 && clock > until) { tried = { quality, pace }; quality = Math.max(.5, quality * .85); }
  }
  const wakeNext = () => { if (!raf && !document.hidden && !gone) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', wake); calm.addEventListener('change', () => { for (const v of live) v.asleep = false; wake(); });
  function add(v) { v.cv.view = v; v.seen = true; live.add(v); seen.observe(v.cv); wake(); return v; }
  function drop(v) { live.delete(v); seen.unobserve(v.cv); }
  /** Canvas pixels for a size on the page: sharp, but never more than the chip can fill smoothly. */
  function pixels(cv, most = 2.3e6) { const w = cv.clientWidth, h = cv.clientHeight; let k = Math.min(devicePixelRatio || 1, 2) * quality; if (w * h * k * k > most) k = Math.sqrt(most / (w * h)); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), k]; }

  /** How big to draw a model so it fills a view, and how far to turn it. Tall screens get a steeper angle, so a long gun still fills them. */
  function framing(g, asp, F, d, { fill = .8, tall = .6, apart = 0, box, aim = 0 } = {}) {
    const f0 = box ?? g.frame, f1 = g.apart ?? f0, W = mix(f0[2] - f0[0], f1[2] - f1[0], apart), H = mix(f0[3] - f0[1], f1[3] - f1[1], apart), turn = mix(asp < 1.25 && W > H * 1.9 ? -.86 : -.36, asp < 1.25 ? -.98 : -.74, aim), wide = 2 * d * asp / F * fill, high = 2 * d / F * tall;
    // The near end of a turned model looks bigger, so measure both ends as the camera sees them, then centre what is seen.
    const c = Math.cos(turn), n = Math.sin(-turn), k = F / asp, seen = s => { const h = W * s / 2, a = h * c * k / Math.max(.4, d - h * n), b = h * c * k / (d + h * n); return [a + b, (a - b) / 2]; }; let s = Math.min(wide / (W * c + 60), high / (H + W * .06)); for (let i = 0; i < 8; i++) { const w = seen(s)[0]; if (w <= 2 * fill) break; s *= Math.max(.7, 2 * fill / w); }
    return { s, turn, x: seen(s)[1] * d / k * (1 - apart) };
  }
  const grain = sc => Math.min(1.6, 2300 / (sc.g.frame[2] - sc.g.frame[0]));
  /** Owned parts are plated in gold. */
  const plate = (m, sc, dt, quickly) => { for (const p of m.parts) { const on = sc.owned?.has(p.role); if (on && quickly) p.gold = 1; else p.gold = on ? Math.min(1, p.gold + dt * .85) : Math.max(0, p.gold - dt * 2); } };

  /* ---------- switching on lights, lasers and sights ---------- */
  const DELAY = { reticle: 0, laser: .16, beam: .34 };
  /** What a part does sec seconds after the switch: sights first, then lasers, then the lights, which catch, blink and hold. */
  const catching = (kind, sec) => { const t = sec - DELAY[kind]; return t <= 0 ? 0 : kind !== 'beam' ? Math.min(1, t / .07) : t < .05 ? .75 : t < .10 ? .12 : Math.min(1, .7 + (t - .1) * 2.4); };
  /** Works out what is on in this frame. sc.power: 'on', 'night' or nothing, and sc.does(part) what a part can do. Gives how far the room has darkened for it, 0 to 1. */
  function energise(v, sc, dt, still) {
    const how = v.model && root.Power && sc.power || '';
    if (how !== v.how || v.wired !== v.model) {
      if (how !== v.how) { v.since = still ? 9 : 0; v.said = false; } v.how = how; v.wired = v.model; v.lit = v.beams = false;
      const on = how ? root.Power.on(v.model.parts.filter(p => p.glass?.length).map(p => ({ id: p, does: sc.does?.(p) ?? [] })), how === 'night') : new Map();
      for (const p of v.model?.parts ?? []) { const does = on.get(p); p.lit = does ? does.map(d => ({ ...d, level: 0 })) : null; if (does) { v.lit = true; v.beams ||= does.some(d => d.kind !== 'reticle'); } }
    }
    const night = how === 'night' ? 1 : 0, dark = v.lit ? v.beams ? 1 : .35 : 0; v.night = still ? night : near(v.night ?? 0, night, 9, dt); if (Math.abs(v.night - night) < .004) v.night = night; v.dark = still ? dark : near(v.dark ?? 0, dark, 5, dt); if (Math.abs(v.dark - dark) < .002) v.dark = dark;
    if (v.lit) { v.since += dt; for (const p of v.model.parts) if (p.lit) for (const d of p.lit) d.level = catching(d.kind, v.since) * clamp(p.in * 8 - 7); if (v.beams && !v.said && v.since > DELAY.laser) { v.said = true; if (!still) play('neon', { gain: .35 }); } }
    return v.dark;
  }

  /* ---------- the scene at the top of an item's page ---------- */
  const stages = new Map(); let shown = null;
  function stage(slot, sc) {
    let v = stages.get(sc.id);
    if (!v) {
      v = { cv: document.createElement('canvas'), keep: true, yaw: 0, tilt: 0, spin: 0, turn: 0, tip: 0, idle: 0, come: 0, apart: 0, z: Math.random() * 12, rush: 0, eye: [0, 0], aim: [0, 0], model: null, hot: null, dim: 1 }; v.step = (dt, t) => stageStep(v, dt, t); hold(v); stages.set(sc.id, v);
      if (stages.size > 6) { const [k, old] = stages.entries().next().value; stages.delete(k); drop(old); }
    }
    const again = shown === v && v.cv.isConnected !== undefined && v.model; v.sc = sc; v.cv.className = slot.className; for (const a of ['tabindex', 'aria-label', 'role']) if (slot.hasAttribute(a)) v.cv.setAttribute(a, slot.getAttribute(a));
    const focused = document.activeElement === document.body && v.hadFocus; slot.replaceWith(v.cv); if (focused) v.cv.focus({ preventScroll: true });
    if (!again) { v.come = calm.matches ? 1 : sc.carried ? .62 : 0; v.rush = calm.matches ? 0 : sc.carried ? .6 : 1; v.entered = false; } shown = v; v.asleep = false; v.sized = false;
    const mine = v.ticket = {}; if (!sc.g) { v.model = null; add(v); return v; }
    Show.model(sc.g, grain(sc)).then(m => {
      if (v.ticket !== mine) return; const old = v.model, was = new Map(old?.parts.map(p => [p.role + '|' + p.sku, p])), first = !old; let fresh = 0;
      for (const p of m.parts) { const o = was.get(p.role + '|' + p.sku); if (o) { p.in = o.in; p.gold = o.gold; was.delete(p.role + '|' + p.sku); } else if (!first && !calm.matches) { p.in = 0; p.wait = fresh++ * .09; p.flash = .0; } else if (first && !calm.matches && m.parts.length > 3) { p.in = 0; } }
      if (first && m.parts.length > 3) { const order = [...m.parts].sort((a, b) => Math.hypot(...b.move) - Math.hypot(...a.move)).reverse(); order.forEach((p, i) => { p.wait = .62 + i * .055; }); }
      if (!first && was.size && !fresh) play('lift'); v.model = m; plate(m, sc, 0, first); v.asleep = false; v.cv.dataset.ready = m.parts.length; wake(); if (root.Power && m.parts.some(p => p.glass?.length && sc.does?.(p).length)) Show.ready();
    }).catch(e => console.warn('3D model:', e.message));
    add(v); return v;
  }
  function stageStep(v, dt, t) {
    const [w, h] = pixels(v.cv); if (w < 8) return true; const asp = w / h, still = calm.matches, sc = v.sc, narrow = asp < 1.25;
    v.come = still ? 1 : Math.min(1, v.come + dt / 1.15); v.rush = still ? 0 : Math.max(0, v.rush - dt / 1.5); v.z += dt * .1 + v.rush ** 2 * dt * 15; const target = sc.apart ? 1 : 0; v.apart = still ? target : near(v.apart, target, 5.5, dt); if (Math.abs(v.apart - target) < .002) v.apart = target;
    if (!v.held) { v.turn += v.spin * dt; v.spin *= Math.exp(-dt * 1.9); v.idle += dt; if (v.idle > 5 && Math.abs(v.spin) < .02) { v.turn = near(v.turn, Math.round(v.turn / (Math.PI * 2)) * Math.PI * 2, .9, dt); v.tip = near(v.tip, 0, .9, dt); } } else v.idle = 0;
    v.eye[0] = near(v.eye[0], v.aim[0], 3, dt); v.eye[1] = near(v.eye[1], v.aim[1], 3, dt);
    if (v.model?.gone) { v.model = null; Show.model(sc.g, grain(sc)).then(m => { v.model = m; plate(m, sc, 0, true); wake(); }); }
    const dark = energise(v, sc, dt, still), aim = v.beams || dark > .4 ? dark * (1 - v.apart) : 0;
    const F = 2.3, d = 3.5, fr = !sc.g ? { s: 1, turn: 0 } : framing(sc.g, asp, F, d, { apart: v.apart, aim, fill: narrow ? mix(.9, .8, v.apart) : mix(mix(.72, .62, aim), .84, v.apart), tall: narrow ? .43 : mix(.56, .8, v.apart) }), sway = still ? 0 : Math.sin(t * .42) * .16 * clamp(v.idle / 2) * (1 - v.apart), c = out(v.come, 4), things = [];
    v.s = still || !v.s || !v.entered ? fr.s : near(v.s, fr.s, 6, dt); v.shiftX = still || !v.entered ? fr.x ?? 0 : near(v.shiftX, Math.abs(v.turn) > .3 ? 0 : fr.x ?? 0, 5, dt); v.entered = true;
    if (v.model) {
      let landed = 0;
      for (const p of v.model.parts) {
        if (p.in < 1) { if (p.wait > 0) p.wait -= dt; else { p.in = Math.min(1, p.in + dt / .34); if (p.in === 1) { p.flash = .55; landed = Math.max(landed, (p.box[2] - p.box[0]) / 1500); } } }
        p.flash = Math.max(0, p.flash - dt * 2.6); p.hot = near(p.hot, v.hot && (v.hot.role ? p.role === v.hot.role : p.sku && p.sku === v.hot.sku) ? 1 : 0, 14, dt);
      }
      if (landed) play('clack', { size: clamp(landed) }); plate(v.model, sc, dt);
      const ease = p => out(p.in, 3); things.push({ model: { ...v.model, parts: v.model.parts.map(p => p.in < 1 ? { ...p, in: ease(p) } : p) }, s: v.s, yaw: mix(-1.5, fr.turn * (1 - v.apart * .72) + sway, c) + v.turn, pitch: .07 + v.tip + (1 - c) * .2, roll: (1 - c) * -.1, pos: [v.shiftX, narrow ? -.2 : -.02, mix(11, d, c)], apart: v.apart, fade: 1 });
    }
    v.view = { w, h, f: F, c: narrow ? [0, .1] : [mix(.05, .08, v.apart), mix(-.02, .06, v.apart)], z: v.z, t, eye: v.eye, hues: huesFor(sc.acc), acc: sc.acc, glow: Array(5).fill(mix(1.7, .8, c)), beat: env.beat(), rain: 1, night: v.night, dim: mix(1, .72, c) * mix(1, .62, dark), lamp: mix(.1, 1.3, inout(v.come * 1.2 - .2)) * mix(1, v.night > .5 ? .8 : .62, dark), things };
    Show.draw(v.cv, v.view); return !still || v.come < 1 || v.lit && v.since < 9 || things[0]?.model.parts.some(p => p.in < 1 || p.flash > 0) || (v.asleep = !!v.model || !sc.g, false);
  }
  /** Drag to turn, arrow keys too. A still pointer names the part under it; a click opens it. */
  function hold(v) {
    const cv = v.cv, at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r.width, r.height]; }; let from = null, moved = 0, ask = 0;
    const pick = e => { if (!v.model || !v.view) return null; const [x, y, w, h] = at(e), k = .5, id = Show.draw(null, { ...v.view, w: Math.round(v.view.w * k), h: Math.round(v.view.h * k), pick: [Math.round(x / w * v.view.w * k), Math.round(y / h * v.view.h * k)] }); return id ? v.model.parts.find(p => p.id === id) ?? null : null; };
    v.pick = pick;
    cv.addEventListener('pointerdown', e => { if (e.button) return; from = [e.clientX, e.clientY, v.turn, v.tip, e.timeStamp]; moved = 0; v.lastX = e.clientX; v.spin = 0; });
    cv.addEventListener('pointermove', e => {
      const [x, y, w, h] = at(e); v.aim = [x / w * 2 - 1, 1 - y / h * 2]; v.asleep = false; wake();
      if (from) { const dx = e.clientX - from[0], dy = e.clientY - from[1]; moved = Math.max(moved, Math.hypot(dx, dy)); if (moved > 4 && !v.held) { v.held = true; try { cv.setPointerCapture(e.pointerId); } catch { /* already gone */ } cv.classList.add('held'); } if (v.held) { v.turn = from[2] + dx * .0085; v.tip = clamp(from[3] + dy * .005, -.75, .95); v.spin = clamp((e.clientX - v.lastX) * .0085 / Math.max(.008, (e.timeStamp - from[4]) / 1000), -7, 7); v.lastX = e.clientX; from[4] = e.timeStamp; return; } }
      if (e.pointerType !== 'touch' && !ask) ask = requestAnimationFrame(() => { ask = 0; if (!v.held) point(pick(e)); });
    });
    const point = p => { if (v.over === (p?.id ?? 0)) return; v.over = p?.id ?? 0; v.hot = p && { role: p.role }; cv.style.cursor = p?.sku ? 'pointer' : ''; env.onPoint(p); if (p) play('tick'); };
    const free = e => { const was = from; from = null; cv.classList.remove('held'); if (v.held) { v.held = false; v.idle = 0; if (e.timeStamp - was[4] > 90) v.spin = 0; } else if (was && moved <= 4 && e.type === 'pointerup') { const p = pick(e); if (p) env.onPick(p); } wake(); };
    cv.addEventListener('pointerup', free); cv.addEventListener('pointercancel', free); cv.addEventListener('pointerleave', () => { v.aim = [0, 0]; if (!v.held) point(null); });
    cv.addEventListener('dblclick', () => { v.turn = v.tip = v.spin = 0; });
    cv.addEventListener('focus', () => { v.hadFocus = true; }); cv.addEventListener('blur', () => { if (cv.isConnected) v.hadFocus = false; });
    cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-.3, 0], ArrowRight: [.3, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key]; if (!k) return; e.preventDefault(); v.idle = -4; if (calm.matches) v.turn += k[0]; else v.spin += k[0] * 1.9; v.tip = clamp(v.tip + k[1], -.75, .95); v.asleep = false; wake(); });
  }

  /* ---------- the entrance ---------- */
  /** Slides in one long corridor. Changing slide is a flight: the lights rush past, one model sweeps by the camera and the next comes out of the dark. */
  /* A slide has a drawing (g) to make a model of, or something to wait for (wait) that the page shows itself, or neither: the coin.
     Only the slide on show, the one leaving and the one after are held, so a long list costs no more than a short one. */
  const waits = s => !!(s?.g || s?.wait);
  function parade(cv, slides, { onSlide = () => {}, every = 7.5, start = 0, layout } = {}) {
    const v = { cv, slides, at: start, from: -1, k: waits(slides[start]) && !calm.matches ? 0 : 1, z: 1.1, wait: 0, eye: [0, 0], aim: [0, 0], turn: 0, spin: 0, auto: true, models: new Map(), glow: [0, 0, 0, 0, 0], born: 0, hush: false, left: 1 };   // left: how far the last slide has flown past. It doesn't wait for the next one to load
    const load = i => { const s = slides[i]; if (!waits(s) || v.models.has(s.key)) return; v.models.set(s.key, null); const come = m => { if (!v.models.has(s.key)) return; v.models.set(s.key, m ?? true); for (const p of m?.parts ?? []) if (s.owned?.has(p.role)) p.gold = 1; v.asleep = false; wake(); }; (s.g ? Show.model(s.g, grain(s)) : s.wait()).then(m => come(s.g && m), () => come()); };   // one that can't be had doesn't hold up the rest
    const thin = () => { const keep = [v.from, v.at, (v.at + 1) % slides.length].map(i => slides[i]?.key); for (const k of [...v.models.keys()]) if (!keep.includes(k)) v.models.delete(k); };
    v.go = (i, byHand) => { i = (i + slides.length) % slides.length; if (byHand) { v.auto = false; } if (i === v.at) return; v.from = v.at; v.at = i; v.k = v.left = calm.matches ? 1 : 0; v.wait = 0; v.turn = v.spin = 0; thin(); load(i); onSlide(i, byHand); if (byHand) play('whoosh'); v.asleep = false; wake(); };
    /** Other slides. With a place to start, it's another tour: its first slide flies in. */
    v.update = (list, at) => { v.slides = slides = list; v.at = Math.min(at ?? v.at, list.length - 1); v.models.clear(); if (at != null) { v.from = -1; v.wait = v.turn = v.spin = 0; v.auto = true; v.k = waits(list[v.at]) && !calm.matches ? 0 : 1; } load(v.at); v.asleep = false; wake(); };
    v.step = (dt, t) => {
      const [w, h] = pixels(cv, 2.1e6); if (w < 8) return true; const asp = w / h, still = calm.matches, L = layout?.(asp) ?? { c: asp > 1.25 ? [.36, .14] : [0, .4], fill: asp > 1.25 ? .54 : .92, tall: asp > 1.25 ? .6 : .4 }, F = L.f ?? 1.9, d = L.d ?? 3.1;
      v.born = still ? 9 : v.born + dt; const sNow = slides[v.at], ready = !waits(sNow) || v.models.get(sNow.key); if (v.k < 1 && (ready || v.k < .3)) v.k = Math.min(1, v.k + dt / 1.7); if (v.auto && !still && !v.hush) { v.wait += dt; if (v.wait > every && v.k === 1) v.go(v.at + 1); if (v.wait > every - 2.5) load((v.at + 1) % slides.length); }
      const k = v.k, o = v.left = Math.min(1, v.left + dt / 1.7), go = Math.sin(Math.PI * clamp(k)) ** 2; v.z += still ? 0 : dt * (.16 + go * 11 + Math.max(0, 1 - v.born / 1.6) ** 2 * 9);
      v.eye[0] = near(v.eye[0], v.aim[0], 3, dt); v.eye[1] = near(v.eye[1], v.aim[1], 3, dt); v.turn += v.spin * dt; v.spin *= Math.exp(-dt * 1.6); if (!v.held && Math.abs(v.spin) < .05) v.turn = near(v.turn, 0, .5, dt);
      // The tubes strike one after another as the page opens, then lean toward the colour of what is on show.
      const want = [0, 1, 2, 3, 4].map(i => { const on = clamp((v.born - .12 - i * .17) * 7), flick = v.born < 1.6 && on > 0 && on < 1 ? (Math.sin(v.born * 90 + i * 9) > 0 ? 1 : .15) : 1; return on * flick * (sNow?.lit == null || sNow.lit < 0 ? sNow?.glow?.[i] ?? 1 : i === sNow.lit ? 1.55 : .34); }); v.glow = v.glow.map((g, i) => v.born < 1.6 ? want[i] : near(g, want[i], 3, dt));
      const things = [], put = (i, phase) => {   // phase: 0 is on show, below 0 has flown past, above 0 is still to come
        const s = slides[i]; if (!s?.g) return; const m = v.models.get(s.key); if (!m?.parts) return; if (m.gone) { v.models.delete(s.key); load(i); return; } const fr = framing(s.g, asp, F, d, L), sway = still ? 0 : Math.sin(t * .5 + i) * .22;
        const p = phase > 0 ? out(1 - phase, 4) : 1 - inout(-phase), away = 1 - p; things.push({ model: m, s: fr.s, yaw: phase > 0 ? mix(-1.9, fr.turn + sway, p) + v.turn : fr.turn + sway + v.turn - away * .9, pitch: .08 + (phase > 0 ? away * .25 : -away * .1), roll: phase > 0 ? -.12 * away : .2 * away, pos: phase > 0 ? [fr.x * p, -.04, mix(20, d, p)] : [fr.x + away * -1.4, -.04 + away * .35, mix(d, -.6, away ** 1.6)], fade: phase > 0 ? clamp(p * 2.4) : 1 });
      };
      if (v.from >= 0 && o < .55) put(v.from, -o / .55); if (k >= 1) put(v.at, 0); else if (k > .32) put(v.at, 1 - (k - .32) / .68);
      const coinAt = slides[0]?.key !== 'coin' ? [0, 0, 99, 0] : (() => { const on = v.at === 0 ? (k >= 1 || v.from < 0 ? 1 : out((k - .32) / .68, 4)) : v.from === 0 && o < .5 ? 1 - inout(o / .5) : 0, drop = v.from < 0 ? out((v.born - .5) / 1.1, 3) : 1, a = t * .55 + (1 - drop) * 14 + (1 - on) * 6 + v.turn; if (!on) return [0, 0, 99, a]; const bob = Math.sin(t * .7) * .035; return v.at === 0 ? [0, .04 + bob + (1 - drop) * 1.9, mix(18, asp > 1.25 ? 2.55 : 3.9, on), a] : [-(1 - on) * 1.1, .04 + bob, mix(-.4, 2.55, on), a]; })();
      v.view = { w, h, f: F, c: L.c, z: v.z, t, eye: v.eye, glow: v.glow.map(g => g * (1 + go * .5)), hues: sNow?.hues, acc: sNow?.acc ?? '#e3b34c', beat: env.beat(), rain: 1, dim: L.dim ?? 1, coin: coinAt, things, lamp: 1.35 };
      Show.draw(cv, v.view); if (still) { v.asleep = !!ready; return !ready; } return true;
    };
    const area = cv.parentElement; let from = null;
    area.addEventListener('pointermove', e => { v.aim = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; if (from) { const dx = e.clientX - from[0]; if (Math.abs(dx) > 4) { v.held = true; v.turn = from[1] + dx * .008; v.spin = (e.clientX - from[2]) * .4; from[2] = e.clientX; } } });
    let swipe = null; area.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') swipe = [e.clientX, e.clientY]; }); area.addEventListener('pointerup', e => { if (!swipe) return; const dx = e.clientX - swipe[0], dy = e.clientY - swipe[1]; swipe = null; if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) v.go(v.at + (dx < 0 ? 1 : -1), true); });
    cv.addEventListener('pointerdown', e => { if (e.button || e.pointerType === 'touch') return; from = [e.clientX, v.turn, e.clientX]; v.wait = 0; }); addEventListener('pointerup', () => { from = null; v.held = false; });
    for (const e of ['pointerenter', 'focusin']) area.addEventListener(e, () => { v.wait = Math.min(v.wait, every - 3); });
    load(v.at); add(v); onSlide(v.at); return v;
  }

  /* ---------- gallery cards: a still of each model, and the one under the pointer comes alive ---------- */
  const near2 = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting && e.target.card) { near2.unobserve(e.target); queue.push(e.target); shoot(); } }, { rootMargin: '500px' }); const queue = []; let shooting = false;
  /** The model sits exactly where the drawing under it is. k is how far it has come alive, x and y where the pointer is. */
  function cardView(cv, k = 0, x = 0, y = 0) {
    const c = cv.card, dpr = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!W || !c.model || c.model.gone) return false;
    const a = cv.getBoundingClientRect(), b = c.svg.getBoundingClientRect(), z = a.width / W || 1, [vx, vy, vw, vh] = c.view, u = Math.min(b.width / z / vw, b.height / z / vh), F = 8.2, d = 12, w1 = 2 * d / (F * H), f = c.g.frame;
    const px = (b.left - a.left) / z + b.width / z / 2 + ((f[0] + f[2]) / 2 - vx - vw / 2) * u - W / 2, py = (b.top - a.top) / z + b.height / z / 2 + ((f[1] + f[3]) / 2 - vy - vh / 2) * u - H / 2, base = c.blade ? -.2 : -.3;
    Show.draw(cv, { w: Math.round(W * dpr), h: Math.round(H * dpr), room: false, f: F, c: [0, 0], z: 1.1 + k * .5 + x * .8, t: 5, hues: huesFor(c.acc), acc: c.acc, glow: [1, 1, 1, 1, 1], lamp: 1.7 + k * .35, things: [{ model: c.model, s: u * w1 * (1 + k * .06), yaw: base + x * .75 * k, pitch: .06 - y * .22 * k, pos: [px * w1, -py * w1 - .12, d] }] }); return true;
  }
  const develop = async cv => { const c = cv.card, w = c.svg.clientWidth || cv.clientWidth; c.model = await Show.model(c.g, Math.min(1.1, w * Math.min(devicePixelRatio || 1, 2) / c.view[2] * 1.15)); for (const p of c.model.parts) p.gold = c.owned?.has(p.role) ? 1 : 0; };
  async function shoot() {
    if (shooting) return; shooting = true;
    while (queue.length) { const cv = queue.shift(); if (!cv.isConnected) continue; try { await develop(cv); if (cv.isConnected && cardView(cv)) cv.parentElement.classList.add('solid'); } catch { /* the drawing stays */ } await new Promise(r => setTimeout(r)); }
    shooting = false;
  }
  function card(cv, c) {
    cv.card = c; near2.observe(cv); const box = cv.closest('.model,.band') ?? cv.parentElement; let k = 0, x = 0, y = 0, tx = 0, ty = 0, on = false, id = 0, was = 0;
    const step = now => { id = 0; const dt = Math.min(.05, (now - was) / 1000); was = now; k = near(k, on ? 1 : 0, 9, dt); x = near(x, on ? tx : 0, 8, dt); y = near(y, on ? ty : 0, 8, dt); if (!cv.isConnected) return; cardView(cv, k, x, y); if (on || k > .01) id = requestAnimationFrame(step); else cardView(cv); };
    const start = () => { if (id || calm.matches || !cv.card.model) return; if (cv.card.model.gone) { cv.card.model = null; develop(cv).then(start); return; } was = performance.now(); id = requestAnimationFrame(step); };
    box.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; on = true; play('tick'); start(); }); box.addEventListener('pointermove', e => { const r = box.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width * 2 - 1; ty = (e.clientY - r.top) / r.height * 2 - 1; start(); }); box.addEventListener('pointerleave', () => { on = false; start(); });
  }

  /* ---------- one shot, followed down the corridor ---------- */
  /** A bullet the size and shape of the load picked, pointing right. A plate to hit. Both are drawn like every other part, then turned solid. */
  const copper = '#b8713c', prop = (svg, box, solid) => ({ items: [{ role: 'Prop', svg, box, move: [0, 0], solid }], frame: box });
  function bullet({ wide, grains, tip, blunt }) {
    const D = wide * 100, L = D * (blunt ? 1.5 : clamp(1.9 + grains / (wide ** 3 * 4200), 2.6, 5.4)), r = D / 2, n = blunt ? L * .45 : L * .56, end = blunt ? .3 : .1;
    return prop(`<path fill="${copper}" d="M0 ${-r * .8}L${L * .1} ${-r}H${L - n}C${L - n * .5} ${-r} ${L - n * .12} ${-r * (end + .22)} ${L} ${-r * end}V${r * end}C${L - n * .12} ${r * (end + .22)} ${L - n * .5} ${r} ${L - n} ${r}H${L * .1}L0 ${r * .8}Z"/><path fill="#7c4522" d="M${L * .2} ${-r}h${D * .07}v${D}h${-D * .07}zM${L * .3} ${-r}h${D * .05}v${D}h${-D * .05}z"/>${tip ? `<path fill="${tip}" d="M${L * .9} ${-r}H${L}V${r}H${L * .9}Z" clip-path="inset(0)"/>`.replace(' clip-path="inset(0)"', '') : ''}`, [0, -r, L, r], { half: 9999, soft: 1, turn: 2, art: true, steel: .8 });
  }
  const PLATE = 600, strap = x => ({ role: 'Strap', svg: `<path fill="#4a5162" d="M${x - 9} -900H${x + 9}V80H${x - 9}Z"/>`, box: [x - 9, -900, x + 9, 80], move: [0, 0], solid: { half: 6, soft: 3, art: true, steel: .5 } });
  const mark = Array.from({ length: 34 }, (_, i) => { const a = i * 2.399, r = 42 + (i * 47 % 100) * 1.35; return `M${300 + Math.cos(a) * 16} ${300 + Math.sin(a) * 16}L${(300 + Math.cos(a - .05) * r).toFixed(1)} ${(300 + Math.sin(a - .05) * r).toFixed(1)}L${(300 + Math.cos(a + .05) * r).toFixed(1)} ${(300 + Math.sin(a + .05) * r).toFixed(1)}Z`; }).join('');
  const target = hit => { const p = prop(`<path fill="#c4cad6" d="M40 0H560L600 40V560L560 600H40L0 560V40Z"/><circle cx="300" cy="300" r="190" fill="none" stroke="#8b93a6" stroke-width="10"/><circle cx="300" cy="300" r="78" fill="#dfe4ec"/><circle cx="62" cy="62" r="17" fill="#3a4050"/><circle cx="538" cy="62" r="17" fill="#3a4050"/>${hit ? `<path fill="#5b6272" d="${mark}"/><circle cx="300" cy="300" r="30" fill="#20242e"/><circle cx="300" cy="300" r="17" fill="#0a0c12"/>` : ''}`, [0, 0, PLATE, PLATE], { half: 20, soft: 14, art: true, steel: .9 }); return { ...p, items: [...p.items, strap(62), strap(538)] }; };
  /**
   * sc: { g, acc, rows (yd, fps, ftlb, path, t), yd, bullet: { wide, grains, tip, blunt }, onTick }. The bullet's distance, speed and time follow the
   * same table as the charts, only slower. fire() plays it; the end stays on screen.
   */
  function shot(cv, sc) {
    const v = { cv, sc, q: -1, z: 1.6, eye: [0, 0], aim: [0, 0], sparks: [], phase: 'ready' }, AIM = .95, REST = 2.6; let gun, slug, plateM, marked, S = 3, Z = 45;
    Promise.all([sc.g && Show.model(sc.g, 900 / Math.max(500, sc.g.frame[2] - sc.g.frame[0])), Show.model(bullet(sc.bullet), 9), Show.model(target(false), .8), Show.model(target(true), .8)]).then(([a, b, c, e]) => { gun = a; slug = b; plateM = c; marked = e; v.ready = true; cv.dataset.ready = 1; v.asleep = false; wake(); }).catch(e => console.warn('Range:', e.message));
    /** Where the bullet is t seconds after the shot. */
    const at = s => { const r = v.sc.rows; let i = 1; while (i < r.length - 1 && r[i].t < s) i++; const a = r[i - 1], b = r[i], k = clamp((s - a.t) / (b.t - a.t || 1)); return Object.fromEntries(['yd', 'fps', 'ftlb', 'path', 't'].map(n => [n, mix(a[n], b[n], k)])); };
    const landing = () => { const r = v.sc.rows; let i = 1; while (i < r.length - 1 && r[i].yd < v.sc.yd) i++; const a = r[i - 1], b = r[i], k = clamp((v.sc.yd - a.yd) / (b.yd - a.yd || 1)); return Object.fromEntries(['yd', 'fps', 'ftlb', 'path', 't'].map(n => [n, mix(a[n], b[n], k)])); };
    v.fire = () => { v.end = landing(); S = clamp(2.3 + v.end.t * 1.9, 2.5, 5.2); Z = S * 15; v.slow = Math.max(1, Math.round(S / v.end.t)); v.z0 = v.z % 12 + 1.2; v.sparks = []; v.hit = false; v.shotOff = false; v.q = calm.matches ? AIM + S + .4 : 0; v.phase = 'aim'; v.asleep = false; if (!calm.matches) play('riser', { dur: AIM }); else { v.hit = v.shotOff = true; v.phase = 'hit'; } wake(); };
    v.update = next => { Object.assign(v.sc, next); if (v.phase === 'ready' || v.phase === 'hit') { v.asleep = false; wake(); } };
    v.step = (dt, t) => {
      const [w, h, dpr] = pixels(cv, 2e6); if (w < 8) return true; const asp = w / h, narrow = asp < 1.25, F = 2, still = calm.matches, things = [], C = [0, mix(narrow ? .12 : .06, narrow ? -.07 : -.1, v.q >= 0 ? inout(v.q / .9) : 0)]; v.eye[0] = near(v.eye[0], v.aim[0], 3, dt); v.eye[1] = near(v.eye[1], v.aim[1], 3, dt);
      const run = v.q >= 0; if (run) v.q += dt; const q = v.q, u = run ? clamp((q - AIM) / S) : 0, aimed = run ? inout(q / (AIM * .8)) : 0; let now = null, travel = 0, lamp = 1, go = 0, shake = 0;
      if (run && q > AIM) {
        if (!v.shotOff) { v.shotOff = true; v.phase = 'fly'; play('crack'); play('whoosh', { dur: Math.min(1.6, S * .5) }); for (const p of gun?.parts ?? []) p.flash = .8; }
        now = at(u * v.end.t); travel = now.yd / v.end.yd * Z; go = u < 1 ? 1 : 0;
      }
      const cam = run ? travel - 1.05 * inout((u - .78) / .22) : 0; v.z = run ? v.z0 + cam : v.z + dt * .12;
      if (gun) {                                                          // the gun, seen from behind the shoulder; it falls away once the bullet has gone
        const W = gun.frame[2] - gun.frame[0], H = gun.frame[3] - gun.frame[1], s = Math.min((narrow ? 2.1 : 3) / W, .95 / H), since = q - AIM, kick = since > 0 ? Math.exp(-since * 9) * Math.sin(Math.min(since * 26, Math.PI)) : 0, away = since > 0 ? cam * 1.7 : 0, zed = mix(narrow ? 3.4 : 2.9, 2.15, aimed) - away - kick * .16;
        for (const p of gun.parts) p.flash = Math.max(0, p.flash - dt * 5); if (zed > -2.5) things.push({ model: gun, s, yaw: mix(-.95, -1.38, aimed) + (still || run ? 0 : Math.sin(t * .4) * .08), pitch: mix(.1, .05, aimed) + kick * .09, pos: [mix(-.05, -.16, aimed), mix(-.1, -.3, aimed) - away * .22, zed], fade: clamp((zed - .2) / 1.1) });
      }
      const plateAt = Z + 2.1 - cam;
      if (now && plateM && plateAt < 52) { const hitFor = q - AIM - S, ring = v.hit ? Math.exp(-Math.max(0, hitFor) * 1.5) : 0, s = (narrow ? .92 : 1.12) / PLATE; const plate = v.hit ? marked : plateM; for (const p of plate.parts) p.flash = Math.max(0, p.flash - dt * 2.2); things.push({ model: plate, s, yaw: -.32 + Math.sin(hitFor * 9) * .05 * ring, pitch: .02 + (v.hit ? Math.sin(hitFor * 13) * .34 * ring : 0), pos: [0, .02, plateAt + (v.hit ? Math.sin(hitFor * 13) * .1 * ring : 0)], fade: clamp((52 - plateAt) / 14) }); }
      if (now && slug && u < 1) { const f = slug.frame, turn = u < .5 ? mix(-1.32, -.5, inout(u * 2.4)) : mix(-.5, -1.25, inout((u - .5) * 2.1)), out1 = clamp((q - AIM) / .3), zed = 2.1 + (travel - cam); lamp = 1.25; things.push({ model: slug, s: (narrow ? .5 : .62) / (f[2] - f[0]) * mix(.35, 1, out1), yaw: turn, pitch: .1 + Math.sin(t * 21) * .006, pos: [mix(.12, 0, out1), mix(-.12, .02, out1) + Math.sin(t * 3) * .012, zed] }); }
      if (run && u >= 1 && !v.hit) { v.hit = true; v.phase = 'hit'; for (const p of marked?.parts ?? []) p.flash = 1; play('steel', { far: clamp(v.end.yd / 1200) }); play('boom', { gain: .55 }); if (!still) for (let i = 0; i < 70; i++) { const a = i * 2.399, r = .5 + (i * 37 % 100) / 100; v.sparks.push({ x: 0, y: 0, dx: Math.cos(a) * r * 1.5, dy: Math.sin(a) * r * 1.5 + .4, life: .5 + (i * 53 % 100) / 140 }); } }
      const after = v.hit ? q - AIM - S : 0; if (v.hit && !still) shake = Math.exp(-after * 9) * .02; const c = [C[0] + Math.sin(t * 83) * shake, C[1] + Math.cos(t * 71) * shake], glowUp = go * (u < .08 ? 1.5 : .45);
      v.view = { w, h, f: F, c, z: v.z, t, eye: v.eye, hues: huesFor(v.sc.acc), acc: v.sc.acc, glow: Array(5).fill(run && !v.shotOff ? mix(1, .35, aimed) : .9 + glowUp), beat: run ? 0 : env.beat(), rain: 1, dim: 1, lamp, things };
      Show.draw(cv, v.view); const x = cv.getContext('2d');
      const spot = (X, Y, zed) => [((X - v.eye[0] * .16) * F / asp / zed + c[0] + 1) / 2 * w, (1 - ((Y + .12 - v.eye[1] * .06) * F / zed + c[1])) / 2 * h];
      if (now && q - AIM < .16) { const k = 1 - (q - AIM) / .16, [sx, sy] = spot(0, -.05, 3), R = h * .55 * k + 1, g = x.createRadialGradient(sx, sy, 0, sx, sy, R); g.addColorStop(0, `rgba(255,236,200,${.85 * k})`); g.addColorStop(.25, `rgba(255,170,80,${.4 * k})`); g.addColorStop(1, 'rgba(255,120,40,0)'); x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over'; }
      if (now && u < 1 && u > .02) { const [ax, ay] = spot(0, .02, 2.1 + travel - cam), [vx, vy] = [(c[0] + 1) / 2 * w, (1 - c[1]) / 2 * h]; x.globalCompositeOperation = 'lighter'; x.lineWidth = dpr; for (let i = 0; i < 16; i++) { const a = i * 2.399 + t * 2, r0 = h * (.16 + (i * 29 % 17) / 40 + (t * 1.7 + i * .37) % 1 * .5), r1 = r0 + h * .12; x.strokeStyle = `rgba(210,225,255,${.12 * clamp(u * 8)})`; x.beginPath(); x.moveTo(vx + Math.cos(a) * r0, vy + Math.sin(a) * r0); x.lineTo(vx + Math.cos(a) * r1, vy + Math.sin(a) * r1); x.stroke(); } void ax; void ay; x.globalCompositeOperation = 'source-over'; }
      if (v.sparks.length) { x.globalCompositeOperation = 'lighter'; for (const p of v.sparks) { p.life -= dt; const ox = p.x, oy = p.y; p.x += p.dx * dt; p.y += p.dy * dt; p.dy -= 2.6 * dt; if (p.life <= 0) continue; const [ax, ay] = spot(ox, oy + .02, 3), [bx, by] = spot(p.x, p.y + .02, 3); x.strokeStyle = `rgba(255,${190 + p.life * 60 | 0},${110 + p.life * 90 | 0},${clamp(p.life * 2.4)})`; x.lineWidth = 2.2 * dpr; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx + (bx - ax) * 1.6, by + (by - ay) * 1.6); x.stroke(); } v.sparks = v.sparks.filter(p => p.life > 0); x.globalCompositeOperation = 'source-over'; }
      if (now && (!v.told || v.phase !== 'hit' || v.told !== v.end)) { v.sc.onTick({ ...now, phase: v.phase, slow: v.slow }); v.told = v.phase === 'hit' ? v.end : null; }
      if (still) { v.asleep = !!v.ready; return !v.ready; } if (run && v.hit && after > REST) v.z0 += dt * .04; return true;
    };
    cv.parentElement.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); v.aim = [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; }); return add(v);
  }

  root.Film = { env, stage, parade, card, shot, play, hot: h => { if (shown?.model) { shown.hot = h; shown.asleep = false; wake(); } }, shown: () => shown, live, wake, huesFor, framing, quality: () => quality, calm, add, drop, pixels, out, inout, mix, clamp, near };
})(globalThis);
