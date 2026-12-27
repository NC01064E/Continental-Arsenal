/* Aiming by tilting the controller. PlayStation controllers have a motion sensor, but a page's usual view of a controller (navigator.getGamepads) leaves it out, so this reads the controller itself, through WebHID.
 * Only Chrome and Edge on a computer have that, and they ask once which controller the page may read. Everything else keeps working without it.
 * The layout of what a controller sends is the one the Linux driver uses (drivers/hid/hid-playstation.c). Its axes, for a controller held level in front of you: x to the right, y up, z toward you, and turning is counted the way a right hand's fingers curl round them.
 */
(root => {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), SONY = 0x054c, KINDS = { 0x05c4: 4, 0x09cc: 4, 0x0ba0: 4, 0x0ce6: 5, 0x0df2: 5 }, DEG = Math.PI / 180;

  /** Where the whole report begins, or -1. Over a cable it is number 1. Over Bluetooth number 1 is a short one without motion, and the whole one has a number of its own and a few bytes in front. */
  const begins = (kind, id, size) => id === 1 && size >= 60 ? 0 : kind === 4 && id === 0x11 && size >= 60 ? 2 : kind === 5 && id === 0x31 && size >= 60 ? 1 : -1;
  /** One report in numbers, or null when it has no motion in it. touch: a finger on the touchpad, null when it doesn't say. */
  function parse(kind, id, view) {
    const o = begins(kind, id, view.byteLength); if (o < 0) return null; const four = kind === 4, u = i => view.getUint8(o + i), three = i => [0, 2, 4].map(k => view.getInt16(o + i + k, true)), b = four ? 4 : 7, g = four ? 12 : 15;
    return { sticks: [u(0), u(1), u(2), u(3)], pulls: four ? [u(7), u(8)] : [u(4), u(5)], keys: [u(b), u(b + 1), u(b + 2)], gyro: three(g), acc: three(g + 6).map(v => v / 8192), touch: four ? u(32) ? !(u(34) & 128) : null : !(u(32) & 128) };
  }
  /** The same report as the browser's own picture of a controller, in the standard order: over Bluetooth a browser may stop following the buttons once the whole reports come. */
  function padOf(r, id = '', rumbles = null) {
    const [a, b, c] = r.keys, hat = a & 15, key = v => ({ pressed: !!v, touched: !!v, value: v ? 1 : 0 }), pull = v => ({ pressed: v > 30, touched: v > 0, value: v / 255 });
    return { id, index: 0, connected: true, mapping: 'standard', axes: r.sticks.map(v => clamp((v - 128) / 127, -1, 1)), vibrationActuator: rumbles,
      buttons: [key(a & 32), key(a & 64), key(a & 16), key(a & 128), key(b & 1), key(b & 2), pull(r.pulls[0]), pull(r.pulls[1]), key(b & 16), key(b & 32), key(b & 64), key(b & 128), key(hat < 2 || hat === 7), key(hat > 2 && hat < 6), key(hat > 4 && hat < 8), key(hat > 0 && hat < 4), key(c & 1), key(c & 2)] };
  }

  /** Degrees a second for one step of the sensor: 2,000 either way in 16 bits. Each controller also carries how far its own differs, measured at the factory: what it showed for six turns at a known speed. */
  const STEP = 2000 / 32768;
  /** Its own step from those numbers, or the usual one when they can't be true. The drift that stands beside them is left out: on a real controller it said +0.7 degrees a second where the sensor did -1.5. The Linux driver leaves it out too. */
  function factory(view) { if (!view) return STEP; const o = view.byteLength > 36 ? 1 : 0; if (view.byteLength < o + 22) return STEP; const n = i => view.getInt16(o + i * 2, true), turns = [3, 4, 5, 6, 7, 8].reduce((s, i) => s + Math.abs(n(i)), 0), step = (n(9) + n(10)) * 3 / turns; return step > STEP * .6 && step < STEP * 1.6 ? step : STEP; }

  /** How still it has to lie, in degrees a second and in g, for how long in ms, to count as put down: then whatever it still reports is drift, and is taken off from there on. A PS4 controller on a table was measured at up to 3 degrees a second of noise, 1.4 of drift and .005 g. No hand is that steady, and gravity shows it best. */
  const STILL = { turn: 3.6, g: .008, ms: 700, most: 8 };
  /** Turning, from one report to the next. feed(report, ms) takes one in, take(ms) gives how far it was turned since the last take, in radians: [right, up]. Between two reports it goes on at the last speed, so that pictures and reports don't have to keep step.
   * bias: what it reports while nothing moves. It is measured exactly whenever the controller lies still. Until then it is what earlier visits found, or else a guess that gets better by the minute: in your hands it turns back as far as it turns away, so what is left over is drift. */
  function motion(step = STEP, known = null) {
    const m = { bias: known ? [...known] : [0, 0, 0], sure: !!known, up: null, now: [0, 0], sum: [0, 0], at: null, fed: null, taken: null, held: false }, rest = { at: null, lo: null, hi: null, sum: null, n: 0 }, whole = { turned: [0, 0, 0], s: 0 };
    /** Speed as felt in the hands: turning it like a steering wheel lying flat, or, when it is held upright, like a page. Which of the two it is comes from gravity. */
    const felt = w => { const [, uy, uz] = m.up ?? [0, 1, 0], world = w[1] * uy + w[2] * uz, yaw = -Math.sign(world) * Math.min(Math.abs(world) * 1.41, Math.hypot(w[1], w[2])), l = Math.hypot(yaw, w[0]), k = l < .3 ? 0 : Math.min(1, l / 1.4); return [yaw * k * DEG, w[0] * k * DEG]; };
    const run = t => { if (m.at !== null && m.fed !== null) { const to = Math.min(t, m.fed + 60), dt = Math.max(0, to - m.at) / 1000; if (!m.held) { m.sum[0] += m.now[0] * dt; m.sum[1] += m.now[1] * dt; } } m.at = Math.max(t, m.at ?? t); };
    const lies = (raw, acc, t) => { const all = [...raw, ...acc]; if (!rest.lo || all.some((v, i) => Math.max(rest.hi[i], v) - Math.min(rest.lo[i], v) > (i < 3 ? STILL.turn : STILL.g))) { Object.assign(rest, { at: t, lo: all, hi: [...all], sum: [...raw], n: 1 }); rest.lo = [...all]; return; }
      all.forEach((v, i) => { rest.lo[i] = Math.min(rest.lo[i], v); rest.hi[i] = Math.max(rest.hi[i], v); }); raw.forEach((v, i) => rest.sum[i] += v); rest.n++; if (t - rest.at >= STILL.ms) { const mean = rest.sum.map(v => v / rest.n); if (Math.hypot(...mean) < STILL.most) { m.bias = mean; m.sure = true; m.found?.(mean); } rest.lo = null; } };
    m.feed = (r, t) => {
      run(t); const raw = r.gyro.map(v => v * step), gap = Math.min(.05, Math.max(0, t - (m.fed ?? t)) / 1000); lies(raw, r.acc, t); if (!m.sure) { const k = Math.exp(-gap / 60); whole.turned = whole.turned.map((v, i) => v * k + raw[i] * gap); whole.s = whole.s * k + gap; m.bias = whole.turned.map(v => clamp(v / (whole.s + 15), -4, 4)); } const w = raw.map((v, i) => v - m.bias[i]), g = Math.hypot(...r.acc);
      // gravity: turned along with the controller, and drawn back to what the sensor says whenever nothing else pulls on it
      if (!m.up) { if (g > .5) m.up = r.acc.map(v => v / g); } else { const dt = gap, [x, y, z] = w.map(v => v * DEG), [a, b, c] = m.up, k = Math.abs(g - 1) < .15 ? 1 - Math.exp(-dt * 3) : 0, u = [a + (b * z - c * y) * dt, b + (c * x - a * z) * dt, c + (a * y - b * x) * dt].map((v, i) => v + (g ? (r.acc[i] / g - v) * k : 0)), l = Math.hypot(...u) || 1; m.up = u.map(v => v / l); }
      m.now = felt(w); if (r.touch != null) m.held = r.touch; m.fed = t;
    };
    m.take = t => { run(t); const s = m.sum, late = m.taken === null || t - m.taken > 250; m.sum = [0, 0]; m.taken = t; return late ? [0, 0] : s; };
    return m;
  }
  const core = { KINDS, begins, parse, padOf, factory, motion, STEP, STILL }; if (typeof module === 'object' && module.exports) { module.exports = core; return; }

  /* The page's side: the setting, the permission and the controller that is open. */
  const KEY = 'partsLedger.v4.tilt', how = { mode: '', speed: 2, flip: '', drift: {} }; try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); if (['', 'all', 'off'].includes(s.mode)) how.mode = s.mode; if (s.speed >= .5 && s.speed <= 6) how.speed = +s.speed; if (s.flip) how.flip = '1'; for (const [id, l] of Object.entries(s.drift ?? {})) if (Array.isArray(l) && l.length === 3 && l.every(v => Math.abs(v) < STILL.most)) how.drift[id] = l; } catch { /* nothing kept, or nothing can be */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(how)); } catch { /* it lasts until the page is closed */ } }, hid = () => navigator.hid, knows = d => d.vendorId === SONY && KINDS[d.productId];
  const s = { dev: null, m: null, last: null, at: -1e9, used: -1e9, woke: false, say: '', busy: false, shown: new Set() };
  const wants = () => how.mode !== 'off', on = () => !!s.m && performance.now() - s.at < 1500, paint = () => { for (const el of s.shown) el.isConnected ? draw(el) : s.shown.delete(el); };

  const heard = e => { const t = performance.now(); if (t - s.used > 15000) { shut(); s.woke = false; return; } const r = parse(KINDS[s.dev.productId], e.reportId, e.data); if (!r) return; const was = on(); s.last = r; s.at = t; s.m.feed(r, t); if (!was) { s.say = ''; paint(); } };
  function shut() { const d = s.dev; s.dev = s.m = s.last = null; s.at = -1e9; if (d) { d.removeEventListener('inputreport', heard); d.close?.()?.catch?.(() => {}); } }
  /** Opens a controller the person has allowed. Asking for the factory numbers is also what makes one on Bluetooth send whole reports. */
  async function open(d) {
    if (s.busy || s.dev === d && on()) return; s.busy = true; try { shut(); if (!d.opened) await d.open(); const kind = KINDS[d.productId], air = d.collections?.some(c => c.inputReports?.some(r => r.reportId === 0x11 || r.reportId === 0x31)), wired = kind === 4 && !air; let f = null; for (const id of wired ? [2] : [5, 2]) try { f = await d.receiveFeatureReport(id); if (f?.byteLength) break; } catch { /* it has the usual numbers then */ }
      s.dev = d; s.m = motion(factory(f), how.drift[d.productId]); s.m.found = l => { const was = how.drift[d.productId]; if (was && l.every((v, i) => Math.abs(v - was[i]) < .08)) return; how.drift[d.productId] = l.map(v => +v.toFixed(3)); keep(); }; s.used = performance.now(); d.addEventListener('inputreport', heard); s.say = ''; setTimeout(() => { if (s.dev === d && !s.last) { s.say = 'quiet'; paint(); } }, 2500);
    } catch { s.dev = s.m = null; s.say = /Linux|X11/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) ? 'linux' : 'locked'; } finally { s.busy = false; paint(); }
  }
  /** One that was allowed on an earlier visit opens by itself. */
  function wake() { if (s.woke || !hid() || !wants()) return; s.woke = true; if (!wake.once) { wake.once = true; hid().addEventListener?.('connect', e => { if (knows(e.device) && wants()) open(e.device); }); hid().addEventListener?.('disconnect', e => { if (e.device === s.dev) { shut(); paint(); } }); } hid().getDevices?.().then(l => { const d = l.find(knows); if (d && !s.dev) open(d); }).catch(() => {}); }
  async function ask() {
    s.say = ''; if (how.mode === 'off') { how.mode = ''; keep(); } try { const l = await hid().requestDevice({ filters: Object.keys(KINDS).map(id => ({ vendorId: SONY, productId: +id })) }); s.woke = true; if (l?.length) await open(l.find(knows) ?? l[0]); else if (!s.dev) s.say = 'none'; } catch (e) { s.say = e?.name === 'SecurityError' ? 'click' : 'locked'; } paint();
  }

  const SAY = {
    linux: 'Linux keeps the motion sensor locked. Install the package <b>steam-devices</b>, connect the controller again, and try once more.', locked: 'The controller didn’t open. Close other programs that use it, and try once more.', none: 'No controller was picked. If yours isn’t in the list, connect it first, over Bluetooth or with a USB cable, and press this again.', quiet: 'The controller is open but sends no motion. Turn it off and on again, and try once more.', click: 'Press this one with the mouse or the trackpad. The browser wants a real click for it.',
  };
  /** The settings, in the element a page gives for them. On a computer they always show, so that they can be found before a controller is connected. A phone or tablet can't read the sensor: there they say so once a PlayStation controller is used, and take no room before. */
  function draw(el) {
    const names = el.names, sony = names?.kind === 'PlayStation' || !!s.dev, desk = !root.matchMedia?.('(pointer:coarse)').matches; el.hidden = !sony && !desk; if (el.hidden) { el.textContent = ''; return; } const had = el.contains(document.activeElement) ? document.activeElement.dataset.tilt + '/' + (document.activeElement.dataset.v ?? '') : null;
    const seg = (key, list, label) => `<div class="pickone"><span id="tilt-${key}">${label}</span><div class="seg" role="group" aria-labelledby="tilt-${key}">${list.map(([v, t]) => `<button type="button" data-tilt="${key}" data-v="${v}" aria-pressed="${how[key] === v}">${t}</button>`).join('')}</div></div>`;
    if (!hid()) { el.innerHTML = '<div class="pickone"><span>Tilt the controller to aim</span><p class="soft">Aiming by tilting a PS4 or PS5 controller needs Chrome or Edge on a computer. This browser can’t read its motion sensor.</p></div>'; return; }
    const live = on(), off = how.mode === 'off'; el.innerHTML = (live || off ? seg('mode', [['', 'While aiming'], ['all', 'Always'], ['off', 'Off']], 'Tilt the controller to aim') : '<div class="pickone"><span>Tilt the controller to aim</span></div>') + (off ? '' : live ? `<label>Tilt speed <output class="num">${how.speed.toFixed(2).replace(/0$/, '')}</output><input type="range" data-tilt="speed" min=".5" max="6" step=".25" value="${how.speed}"></label>${seg('flip', [['', 'Up'], ['1', 'Down']], 'Tilting it up looks')}<p class="soft tilt-say" role="status"><b>Tilting is on.</b> With a finger on the touchpad the view stays put while you turn the controller back. If the view creeps by itself, lay the controller down for a second.</p>`
      : `<div class="tilt-ask"><button type="button" class="btn" data-tilt="ask" ${s.busy ? 'disabled' : ''}>Turn on tilting</button><p class="soft tilt-say" role="status">${SAY[s.say] ?? (sony ? 'The browser asks once which controller it may read. Pick yours in its list.' : 'For a PS4 or PS5 controller. Connect it, click this with the mouse, and pick it in the browser’s list.')}</p></div>`);
    if (had) el.querySelector(`[data-tilt="${had.split('/')[0]}"]${had.split('/')[1] || had.startsWith('mode') || had.startsWith('flip') ? `[data-v="${had.split('/')[1]}"]` : ''}`)?.focus({ preventScroll: true });
  }
  if (typeof document === 'object') {
    document.addEventListener('click', e => { const x = e.target.closest?.('[data-tilt]'); if (!x || x.type === 'range') return; const { tilt, v } = x.dataset; if (tilt === 'ask') { ask(); return; } how[tilt] = v; keep(); if (tilt === 'mode') { if (v === 'off') { shut(); s.woke = false; } else wake(); } paint(); });
    document.addEventListener('input', e => { const x = e.target; if (x.dataset?.tilt !== 'speed') return; how.speed = clamp(+x.value, .5, 6); keep(); const o = x.parentNode.querySelector('output'); if (o) o.textContent = how.speed.toFixed(2).replace(/0$/, ''); });
  }
  root.Gyro = {
    core, how, on, open,
    /** Shows the settings in el. names: what TrainCore.padNames says of the controller in use, or null. */
    show(el, names) { if (!el) return; el.names = names; s.shown.add(el); if (names?.kind === 'PlayStation') { s.used = performance.now(); wake(); } draw(el); },
    /** The controller as the pages read it: what it sends itself while that is fresh, or else what the browser says. Called once a picture. */
    pad(p) { s.used = performance.now(); if (p && !s.woke) wake(); if (!s.last || s.used - s.at > 250 || !document.hasFocus()) return p; return padOf(s.last, p?.id ?? `${s.dev.productName || 'Wireless Controller'} (STANDARD GAMEPAD Vendor: 054c Product: ${s.dev.productId.toString(16).padStart(4, '0')})`, p?.vibrationActuator ?? null); },
    /** How far to turn the view for this picture, in radians, [right, up], or null. aiming: whether the sight is up. */
    tilt(aiming) { if (!s.m) return null; const [x, y] = s.m.take(performance.now()); return !wants() || how.mode === '' && !aiming || !x && !y || !document.hasFocus() ? null : [x * how.speed, y * how.speed * (how.flip ? -1 : 1)]; },
  };
})(typeof window === 'undefined' ? globalThis : window);
