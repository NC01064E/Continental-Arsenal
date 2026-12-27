'use strict';
// The cinematic edition of the page. It runs just before the page draws itself, and wraps a few of the page's own functions
// (stage, gun, render, ping, flap) instead of replacing them, so prices, parts, dropdowns and everything else stay the page's own.
// show.js makes the models, film.js moves the camera, foley.js makes the sounds, cinema.css dresses the set.
(() => {
  const html3 = document.documentElement; let on = !!(window.Show && window.Film && canDraw); html3.classList.add('cine'); html3.classList.toggle('solid3d', on); window.FILM_ON = on;
  const HEX = { heavy: '#ff2a4d', long: '#2cc8ff', whisper: '#a56bff', cold: '#2dffb5', follow: '#ff9a1f', custom: '#e3b34c', tactical: '#ff2a4d', pistols: '#2cc8ff', shotguns: '#ff9a1f', knives: '#a56bff', swords: '#d3deef', holsters: '#2dffb5', gear: '#ff74c8' };
  const own = new Map(), pageRender = render, pageStage = stage, pageGun = gun, pageFlap = flap, pageRange = rangePage, pagePhoto = photoAt, touch = matchMedia('(hover:none)').matches;
  const up = document.querySelector('script[src$="price-wire/feed.js"]')?.getAttribute('src').replace('price-wire/feed.js', '') ?? ''; if (up) photoAt = (t, size) => { const u = pagePhoto(t, size); return /^https?:/.test(u) ? u : up + u; };   // ALTERNATE is one folder down, and the photos are where the prices are

  /* ---------- sound ---------- */
  let hushed = false, kit = null, ear = null, level = 0, kitOut = null, din = null, tone = null; const bytes = new Uint8Array(64);
  /** Whether there should be sound now. In the contracts, the rooms and at the range that is their own setting, which is on until somebody turns it off: a game that says nothing seems broken. Everywhere else it is the button at the top of the page. */
  const hears = window.hears = what => { if (!window.Train?.sound || !(Train.now() || Game.now?.())) return S.sound; const how = Train.sound.how; return what === 'music' ? !how : how !== 'off'; };
  /**
   * While a game is open the page keeps its size: two thumbs on the glass are a pinch to a phone, and two quick shots a double tap. Safari ignores what a page says about pinching, so there the pinch itself is stopped.
   * A page that was already enlarged goes back to its own size first, or part of the buttons would be out of reach. The rest of the site can be enlarged as before.
   */
  const pinched = e => { if ((e.type !== 'touchmove' || e.touches.length > 1) && (e.type !== 'wheel' || e.ctrlKey) && e.cancelable) e.preventDefault(); }, PINCH = ['gesturestart', 'gesturechange', 'touchmove', 'wheel']; let firm = 0, ownSize = '';
  window.steady = on => {
    const was = firm; firm = Math.max(0, firm + (on ? 1 : -1)); if (!was === !firm) return; const m = document.querySelector('meta[name=viewport]');
    if (firm) { for (const k of PINCH) document.addEventListener(k, pinched, { passive: false, capture: true }); if (m) { ownSize = m.content; m.content = `${ownSize},maximum-scale=1,user-scalable=no`; } } else { for (const k of PINCH) document.removeEventListener(k, pinched, { capture: true }); if (m) m.content = ownSize; }
  };
  /** The sound kit, or null while there should be no sound. A browser lets a page make a sound once somebody has clicked it or pressed a key, at any time before; buttons on a controller don't count. Nothing is played into a context that isn't running yet: it would all come out at once on the first click. */
  const sounds = () => {
    if (!hears() || !window.Foley || document.hidden) return null; const ua = navigator.userActivation, pressed = ua?.isActive ?? true; if (!kit && !(ua?.hasBeenActive ?? true)) return null;
    if (!kit) { audio ??= new AudioContext(); const g = audio.createGain(), top = audio.createDynamicsCompressor(); g.gain.value = .8; top.threshold.value = -10; top.ratio.value = 12; top.attack.value = .002; top.release.value = .12; g.connect(top).connect(audio.destination); kitOut = g; kit = Foley(audio, g); kit.boom({ gain: 0 }); }
    if (hushed) { hushed = false; kitOut.gain.setTargetAtTime(.8, audio.currentTime, .03); } if (audio.state !== 'running') { audio.resume().catch(() => {}); if (!pressed) return null; } return kit;
  };
  /** A game was opened or left, or its sound setting changed. An iPhone with its ring switch off plays a page's sounds only when the page says that they are what it is there for. */
  function heard() { const on = hears(), play = !!(window.Train?.now?.() || window.Game?.now?.()); try { if (navigator.audioSession) navigator.audioSession.type = on && play ? 'playback' : 'auto'; } catch { /* an older one */ } if (on) sounds(); else if (kitOut) { hushed = true; kitOut.gain.setTargetAtTime(0, audio.currentTime, .05); } music(); }
  for (const t of ['click', 'keydown', 'touchend']) addEventListener(t, () => { if (hears() && audio?.state !== 'running') sounds(); }, true);
  const cue = (name, o) => { const k = sounds(); if (k?.[name]) try { k[name](o); } catch { /* the page is fine without it */ } };
  ping = () => cue('coin');
  /** The sounds of a place, through the same way out as every other sound. Null while there should be none. */
  const dinOf = () => sounds() && window.Din ? din ??= Din(audio, kitOut, { foley: kit }) : null;
  /** Turns the music down and dulls it, as a wall would, with what Din.duck gives: { gain, hz, q, low }. Without it the music is as it always was. */
  function tune(to) { const { gain, hz, q, low } = to ?? { gain: 1, hz: 2e4, q: .5, low: 0 }; if (!mix) return; const { ctx, out } = mix; if (!tone) { if (!to) return; tone = { top: ctx.createBiquadFilter(), bass: ctx.createBiquadFilter(), vol: ctx.createGain() }; tone.top.type = 'lowpass'; tone.top.frequency.value = 2e4; tone.bass.type = 'lowshelf'; tone.bass.frequency.value = 110; out.disconnect(ctx.destination); out.connect(tone.top).connect(tone.bass).connect(tone.vol).connect(ctx.destination); } for (const [p, v] of [[tone.top.frequency, hz], [tone.top.Q, q], [tone.bass.gain, low], [tone.vol.gain, gain]]) p.setTargetAtTime(v, ctx.currentTime, .10); }
  let lastFlap = 0; flap = (el, text) => { const was = $$('i', el).map(i => i.textContent).join(''); pageFlap(el, text); if (was && was !== text && performance.now() - lastFlap > 400) { lastFlap = performance.now(); if (S.sound) for (let i = 0; i < 7; i++) cue('flap', { at: audio?.currentTime + i * .062, gain: .5 }); } };
  /** How hard the bass is hitting right now, 0 to 1, so the tubes can breathe with the music. */
  function beat() {
    if (!mix || !hears('music') || mix.ctx.state !== 'running') return 0; if (!ear) { ear = mix.ctx.createAnalyser(); ear.fftSize = 512; ear.smoothingTimeConstant = .55; mix.out.connect(ear); }
    ear.getByteFrequencyData(bytes); const now = (bytes[1] + bytes[2] + bytes[3]) / 765; level = Math.max(now, level * .9); return Math.max(0, now - level * .72) * 3.2 * now;
  }

  /* ---------- what to show ---------- */
  const drawingOf = (b, a) => { if (!drawable(b)) return null; if (!isWhole(b)) return assemble(b, a.picks, a.length); outline(armSpot(b, a.picks[0].sku).shape); return assembleArm(b, a.picks); };
  const ownedIn = (b, g) => new Set(g ? g.items.filter(i => i.sku && S.owned[keyOf(b, i.sku)]).map(i => i.role) : []);
  const sceneOf = (b, a, g = drawingOf(b, a)) => ({ id: b.id, key: `${b.id}|${g ? g.items.map(i => i.sku).join() + a.length : ''}`, g, acc: HEX[hue(b)] ?? '#e3b34c', owned: ownedIn(b, g), apart: UI.apart, blade: !!g?.knife, power, does: doesOf, off: offOf(b.id) });
  /** What is switched on: '' nothing, 'on' whatever can be seen by eye, 'night' the infrared kind, through night vision. */
  let power = ''; try { power = ['on', 'night'].find(k => localStorage.getItem('partsLedger.power') === k) ?? ''; } catch { /* not remembered */ }
  /** Which ones are switched off on their own, by item: { id: [sku] }. The Power button clears it. */
  let offs = {}; try { offs = JSON.parse(localStorage.getItem('partsLedger.off')) ?? {}; } catch { /* not remembered */ } const offOf = id => new Set(Array.isArray(offs[id]) ? offs[id] : []);
  const doesOf = p => window.Power?.of(p, F.parts[p.sku]) ?? [], switched = g => [...new Map((g?.items ?? []).filter(i => i.sku && F.parts[i.sku]).map(i => [i.sku, { id: i.sku, role: i.role, does: doesOf({ role: i.role, sku: i.sku, name: F.parts[i.sku].name }) }])).values()].filter(e => e.does.length);
  let flat = false; try { flat = localStorage.getItem('partsLedger.flat') === '1'; } catch { /* not remembered */ }

  if (on) {
    Object.assign(Film.env, {
      sound: sounds, beat, onPick: p => { if (p.sku) act.open({ dataset: { sku: p.sku } }); },
      onPoint: p => { const el = $('#named'); if (!el) return; if (p) el.innerHTML = html`<b>${p.role}</b> ${p.sku ? html`${F.parts[p.sku].name} <span class="num">${money(priceOf(p.sku).value)}</span>` : 'Not on this list'}`.s; else el.textContent = hint(); }
    });
    gun = (b, a, how) => { const r = pageGun(b, a, how); if (how.room || how === 'home') { const id = `m${own.size + 1}`; own.set(id, { b, g: r }); r.svg = new Safe(`<span class="lift" data-of="${esc(b.id)}">${r.svg.s.replace('<svg ', `<svg data-solid="${id}" `)}<canvas aria-hidden="true"></canvas></span>`); } return r; };
    const apart = act.apart; act.apart = el => { apart(el); const v = Film.shown(); if (v) { v.sc.apart = UI.apart; v.turn = v.spin = 0; v.asleep = false; Film.wake(); } cue(UI.apart ? 'lift' : 'clack', { size: .7 }); if (UI.apart) cue('whoosh', { dur: .6, gain: .6 }); };
    const flip = (to, off) => {
      const v = Film.shown(); power = to; if (v && off) { if (off.length) offs[v.sc.id] = off; else delete offs[v.sc.id]; } try { localStorage.setItem('partsLedger.power', power); localStorage.setItem('partsLedger.off', JSON.stringify(offs)); } catch { /* not remembered */ } if (v) { v.sc.power = power; v.sc.off = offOf(v.sc.id); v.asleep = false; Film.wake(); } tellPower(); cue('clack', { size: .12 }); cue('tick', { gain: power ? 1 : .6 });
    };
    act.power = () => flip(power ? '' : 'on', []);
    /** One of them, on its own. Switching one on while the power is off leaves the rest off, and switching off the last one turns the power off. */
    act.flick = el => { const v = Film.shown(); if (!v) return; const all = switched(v.sc.g).map(e => e.id), off = new Set(power ? all.filter(k => v.sc.off.has(k)) : all), k = el.dataset.sku; if (!off.delete(k)) off.add(k); if (off.size === all.length) flip('', []); else flip(power || 'on', [...off]); };
    act.night = () => flip(power === 'night' ? 'on' : 'night');
    act.addpower = () => { const el = $$('.add,.slot').find(x => LIVE.has($('h4', x)?.textContent) && $('.pick', x)), pick = el && $('.pick', el); if (!el) return; el.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); pick.focus({ preventScroll: true }); };
    act.flat = () => { flat = !flat; try { localStorage.setItem('partsLedger.flat', flat ? '1' : '0'); } catch { /* not remembered */ } render(); };
  }
  const LIVE = new Set(['Weapon light', 'IR light', 'IR laser', 'Red dot', 'Holographic sight', 'Offset red dot', 'Scope']);   // the kinds that can have a switch
  /** The switch and what it says, for what is fitted now. */
  function tellPower() {
    const b = $('[data-act=power]'), n = $('[data-act=night]'), say = $('#lit'), v = Film.shown(); if (!b || !v) return; const list = switched(v.sc.g), ir = list.some(e => e.does.some(d => d.light === 'ir')); if (power === 'night' && !ir) v.sc.power = 'on'; const how = v.sc.power;
    b.setAttribute('aria-pressed', !!how); n.hidden = !(ir && how); n.setAttribute('aria-pressed', how === 'night'); const short = k => F.parts[k].name.split(/,| with /)[0], on = how ? [...Power.on(list.map(e => ({ ...e, off: v.sc.off.has(e.id) })), how === 'night').keys()] : [], off = how === 'night' ? list.filter(e => e.does.some(d => d.dayOnly) && !v.sc.off.has(e.id)).map(e => short(e.id)) : [], row = $('.switches');
    if (row) { row.hidden = list.length < 2; const keys = list.map(e => e.id).join(); if (row.dataset.of !== keys) { row.dataset.of = keys; row.innerHTML = html`${list.map(e => html`<button class="flick" data-act="flick" data-k="flick-${e.id}" data-sku="${e.id}" title="${e.role}"><i></i>${short(e.id)}</button>`)}`.s; } for (const x of $$('.flick', row)) { const is = !!how && !v.sc.off.has(x.dataset.sku); x.setAttribute('aria-pressed', is); x.classList.toggle('idle', is && !on.includes(x.dataset.sku)); } }
    say.classList.toggle('quiet', how === 'on' && on.length > 0 && list.length > 1);   // the switches already say it, so this is only for screen readers
    say.innerHTML = !how ? '' : on.length ? html`<b>${how === 'night' ? 'Through night vision' : 'Switched on'}:</b> ${on.map(short).join(', ')}.${how === 'night' ? ' Infrared can’t be seen without it.' : ''}${off.length ? ` ${off.join(' and ')} ${off.length > 1 ? 'aren’t' : 'isn’t'} rated for night vision, so ${off.length > 1 ? 'they are' : 'it is'} off.` : ''}`.s : list.length ? how === 'night' ? html`Nothing that is switched on shows through night vision.${off.length ? ` ${off.join(' and ')} ${off.length > 1 ? 'aren’t' : 'isn’t'} rated for it.` : ''}`.s : '' : html`Nothing fitted here has a switch yet. <button class="as-link" data-act="addpower">Add a light, laser or sight</button>`.s;
  }
  const hint = () => touch ? 'Drag to turn it. Tap a part for details.' : 'Drag to turn it. Point at a part to name it, click for details.';

  /* ---------- the item page: a window into the corridor ---------- */
  function dressStage(b, a) {
    const fig = $('figure.stage'), head = $('.wrap > .head'); if (!fig || !head) return; fig.dataset.c = hue(b);
    fig.classList.add('deep'); const more = $('#changed', head), text = $('p', head), first = text?.textContent.match(/^(.+?\.)\s+(?=[A-Z])(.+)$/s), shown = first?.[2].match(/^([^:.]{3,60}): /)?.[1]; if (more) fig.after(more); if (first && first[2].length > 60 && text !== more) { text.textContent = shown ? `${first[1]} ${shown}.` : first[1]; fig.insertAdjacentHTML('afterend', html`<p class="soft about">${first[2]}</p>`.s); } fig.prepend(head); head.classList.add('credit');
    if (on && window.Game && fires(b)) { head.insertAdjacentHTML('beforeend', html`<div class="to-range"><button class="btn gold" data-act="game" data-k="game"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="icon" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="M10 1.5v4.2M10 14.3v4.2M1.5 10h4.2M14.3 10h4.2"/></svg>Go to the Range</button></div>`.s); if (!warmed) setTimeout(warm, 900); }
    if (trains(b)) { let row = $('.to-range', head); if (!row) { row = document.createElement('div'); row.className = 'to-range'; head.append(row); } row.insertAdjacentHTML('beforeend', html`<button class="btn ${fires(b) ? '' : 'gold'}" data-act="train" data-k="train">${new Safe(ROOMS)}Training Rooms</button>${hunts() ? html`<button class="btn" data-act="hunt" data-k="hunt">${new Safe(SEAL)}Play the Game Contracts</button>` : ''}`.s); }
    const photo = fig.classList.contains('photo'), solid = on && (photo || !flat), svg = $('svg.gun.stage', fig), bar = $('.stage-bar', fig);
    if (on && !photo && bar) { const say = $('#named', bar); if (!flat && say) say.textContent = hint(); let row = $('button', bar)?.parentNode === bar ? document.createElement('div') : null; if (row) { row.className = 'row'; row.append($('button', bar)); bar.append(row); } else bar.append(row = Object.assign(document.createElement('div'), { className: 'row' })); row.insertAdjacentHTML('beforeend', html`<button class="btn" data-act="flat" data-k="flat">${flat ? 'See it in 3D' : 'See the drawing'}</button>`.s);
      if (!flat && window.Power && b.slots?.some(s => LIVE.has(s.role))) { row.insertAdjacentHTML('afterbegin', html`<button class="btn power" data-act="power" data-k="power" aria-pressed="false"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" class="icon" aria-hidden="true"><path d="M8 1.8v6M4.4 4a5.3 5.3 0 1 0 7.2 0"/></svg>Power</button><button class="btn power night" data-act="night" data-k="night" aria-pressed="false" hidden>Night vision</button>`.s); bar.insertAdjacentHTML('beforeend', '<div class="switches" role="group" aria-label="Fitted lights, lasers and sights" hidden></div><p id="lit" class="soft" role="status"></p>'); } }
    fig.classList.toggle('flat', !solid); if (!solid) return;
    const cv = document.createElement('canvas'); cv.className = 'solid'; if (photo) cv.setAttribute('aria-hidden', 'true'); else { cv.tabIndex = 0; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `${b.codename} in 3D. Use the arrow keys to turn it.`); svg.setAttribute('hidden', ''); }
    head.after(cv); const sc = { ...sceneOf(b, a, photo ? null : undefined), carried }; Film.stage(cv, sc); if (!photo) tellPower();
    if (photo) tilt($('.x', fig), fig);
    const cap = $('figcaption', fig); if (cap && !photo) cap.insertAdjacentHTML('beforeend', b.kind === 'sword' ? ' The 3D view is modelled from those sizes, not scanned.' : ' The 3D view reads its surface from the product photos. Widths are estimated, and the far side copies the near one.');
  }
  /** The training rooms take any gun, knife or sword that has a model. */
  const trains = b => on && !!window.Train?.tools && !!window.House && !!b && drawable(b) && ['custom', 'tactical', 'pistols', 'shotguns', 'knives', 'swords'].includes(catOf(b)), ROOMS = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="icon" aria-hidden="true"><path d="M3 17V3h14v14M7.5 17V7.5h5V17M1.5 17h17"/></svg>', hunts = () => !!window.Train?.places?.contract, SEAL = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="icon" aria-hidden="true"><path d="M2.5 4.5h15v11h-15zM2.5 5l7.500 6 7.500-6M10 11.200a2.600 2.600 0 1 0 0 .01"/></svg>';
  /** Photos lean toward the pointer, like a print held up to the light. */
  function tilt(el, area) { if (!el || touch || calm.matches) return; area.addEventListener('pointermove', e => { const r = area.getBoundingClientRect(); el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 26}deg`); el.style.setProperty('--rx', `${(.5 - (e.clientY - r.top) / r.height) * 18}deg`); }); area.addEventListener('pointerleave', () => { el.style.removeProperty('--ry'); el.style.removeProperty('--rx'); }); }

  /* ---------- ballistics: watch the shot ---------- */
  let range = null;
  const twistOf = a => Number(/\b1:(\d+(?:\.\d+)?)[^,]*twist/i.exec(a.picks.find(p => /barrel/i.test(p.role))?.part?.name ?? '')?.[1]) || 0;   // where a barrel's name gives its twist; shot.js knows the usual one for the caliber
  const slugOf = a => ({ cal: a.caliber.id, twist: twistOf(a), wide: a.caliber.bullet ?? .3, grains: a.load.grains ?? 100, name: a.load.name, blunt: (a.caliber.bullet ?? 0) > .7 || a.fps < 1500 && a.load.grains / (a.caliber.bullet ** 3) < 6200, tip: /ELD|SST|FTX|LEVER|Critical Defense|Critical Duty/.test(a.load.name) ? '#a8202c' : /\bCX\b|TTSX/.test(a.load.name) ? '#2f63b8' : '' });
  /** What a gun is aimed with. shot.js draws the view through it. */
  const sightOf = (b, a) => { const by = role => a.picks.find(p => p.role === role)?.part?.name, at = ['Scope', 'Holographic sight', 'Red dot'].map(r => a.picks.find(p => p.role === r && p.part)).find(Boolean); return { ...ShotCore.sightFor({ pistol: b.kind === 'pistol', gun: `${b.codename} ${b.id}`, scope: by('Scope'), holo: by('Holographic sight'), red: by('Red dot'), iron: by('Sights') }), sku: at?.sku, reticles: at ? Reticle.of(at.sku) : [] }; };
  /** Everything over the picture while a shot plays: the chart's numbers, the lab's, and the bullet's arc. The range page and the carousel both use it. */
  const overlay = (say, buttons) => html`<canvas class="solid" aria-hidden="true"></canvas><canvas class="ink" aria-hidden="true"></canvas><dl class="hud" hidden>${[['far', 'Distance'], ['fps', 'Speed'], ['ftlb', 'Energy'], ['drop', 'Drop'], ['time', 'Time']].map(([k, t]) => html`<div><dt>${t}</dt><dd class="num" data-hud="${k}"></dd></div>`)}</dl>
    <div class="lab" hidden><p class="lab-name"></p><dl class="hud"></dl><p class="lab-clock" aria-hidden="true"><b class="num"></b></p></div><figure class="arc" hidden><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="way"/><path class="gone"/></svg><i></i><figcaption></figcaption></figure>
    <div class="shot-bar"><p class="shot-say" ${new Safe(say)} role="status"></p>${buttons}</div>`;
  if (window.Train) Train.tools = { drawingOf, takeOf: (b, a) => takeOf(b, a), sceneOf, doesOf, hue, HEX, fires: b => fires(b), cue, din: dinOf, tune, heard, warm: () => warm() };   // what the training rooms need of this file
  const takeOf = (b, a) => ({ id: b.id, g: drawingOf(b, a), acc: HEX[hue(b)], rows: a.rows, yd: dials(b).at / 3, bullet: slugOf(a), sight: sightOf(b, a) });
  /** Keeps what's over the picture in step with the film. Gives the shot's onTick. */
  function teller(box, b, yd, seen) {
    const set = (k, v) => { const el = $(`[data-hud="${k}"]`, box); if (el && el.textContent !== v) el.textContent = v; }, word = (el, v) => { if (el.textContent !== v) el.textContent = v; }, near2 = n => `${whole(Number(n.toPrecision(3)))}`, say = $('.shot-say', box), btn = $('[data-act=fire]', box), lab = $('.lab', box), arc = $('.arc', box); let drawn = null, side = '';
    const rise = n => {   // the way it really flies, against the straight line from the muzzle to the steel. Its height is stretched, and the words give the real one
      const end = n.plan.end, y = r => r.path - end.path * (r.yd / yd), pts = Array.from({ length: 41 }, (_, i) => { const r = rowAt(n.plan.rows, yd * i / 40); return [i / 40 * 100, y({ ...r, yd: yd * i / 40 })]; }), top = Math.max(...pts.map(p => p[1])), low = Math.min(...pts.map(p => p[1])), tall = Math.min(34, 5 * Math.log2(1 + Math.max(.2, top - low))), at = v => 36 - (v - low) / (top - low || 1) * tall;
      const d = pts.map(([x, v], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${at(v).toFixed(2)}`).join(''); for (const p of $$('path', arc)) p.setAttribute('d', d); word($('figcaption', arc), top < .5 ? 'Its path to the steel, almost flat' : `Its path to the steel, ${long(top)} above a straight line at its highest`); drawn = { plan: n.plan, y: part => at(y({ ...rowAt(n.plan.rows, yd * part), yd: yd * part })) };
    };
    const read = (n, muzzle) => { const f = n.facts, a = n.plan.rows[0], z = n.plan.end, turns = b.kind !== 'shotgun'; return muzzle ? [['Speed', `${whole(a.fps)} fps`], ['Against sound', `Mach ${f.out.mach.toFixed(2)}`], ['Energy', `${whole(a.ftlb)} ft-lb`], ...(turns ? [['Spin', `${whole(f.rpm)} rpm`]] : []), ['Shock wave', f.out.angle ? `${f.out.angle.toFixed(0)}° off its path` : 'None below sound']] : [['Speed', `${whole(z.fps)} fps`, `${Math.round(f.speedKept * 100)}% kept`], ['Energy', `${whole(z.ftlb)} ft-lb`, `${Math.round(f.energyKept * 100)}% kept`], ['Falling at', f.falls < .02 ? 'Level' : `${f.falls.toFixed(f.falls < 1 ? 2 : 1)}°`], ['Flattens in', `${Math.round(f.flat)} µs`, 'estimated'], ['Ring at the gun', `${f.hear.toFixed(2)} s later`]]; };
    return n => {
      const done = n.phase === 'done', inLab = n.phase === 'lab', hud = box.querySelector(':scope > .hud'); box.classList.toggle('rolling', !done); box.classList.toggle('landed', done); hud.hidden = inLab || !!n.look; lab.hidden = !inLab; arc.hidden = n.phase !== 'fly';
      if (inLab) { const s = n.lab.shot; if (side !== s) { side = s; word($('.lab-name', lab), `${s === 'muzzle' ? 'Leaving the muzzle' : `Into the steel at ${feet(yd)}`}, slowed ${near2(n.facts.lapse)} times`); $('dl', lab).innerHTML = read(n, s === 'muzzle').map(([t, d, m]) => html`<div><dt>${t}</dt><dd class="num">${d}${m ? html` <small>${m}</small>` : ''}</dd></div>`).join(''); } word($('.lab-clock b', lab), `${n.lab.s < 0 ? '−' : '+'}${Math.abs(n.lab.s * 1e6).toFixed(0)} µs`); word(btn, 'Skip'); word(say, ''); return; }
      side = ''; if (n.look) { const l = n.look, s = seen; word(btn, 'Skip to the replay'); btn.classList.remove('gold'); word(say, `${feet(yd)} ${s.name ? `through ${s.name}` : 'over iron sights'}${s.is === 'scope' || l.top > 1 ? ` at ${l.top}×` : ''}${l.dialed ? `, ${Math.abs(l.need).toFixed(1)} mil dialed ${l.need > 0 ? 'up' : 'down'}` : Math.abs(l.held) < .1 || Math.abs(n.plan.end.path) < .75 ? '' : `, held ${s.is === 'scope' ? `${Math.abs(l.held).toFixed(1)} mil` : long(Math.abs(n.plan.end.path))} ${l.held > 0 ? 'high' : 'low'}`}`); return; }
      set('far', feet(n.phase === 'aim' || n.phase === 'fly' ? n.yd : yd)); set('fps', `${whole(n.fps)} fps`); set('ftlb', `${whole(n.ftlb)} ft-lb`); set('drop', Math.abs(n.path) < .3 ? '0 in' : `${long(n.path)} ${n.path > 0 ? 'high' : 'low'}`); set('time', `${n.t.toFixed(2)} s`);
      if (!arc.hidden) { if (drawn?.plan !== n.plan) rise(n); arc.style.setProperty('--at', `${n.part * 100}%`); arc.style.setProperty('--up', drawn.y(n.part) / 40); }
      word(btn, done ? 'Again' : 'Skip to the replay'); if (n.phase === 'back') word(btn, 'Skip'); btn.classList.toggle('gold', done);
      word(say, done ? `${whole(n.ftlb)} ft-lb on steel after ${n.t.toFixed(2)} seconds.${Math.abs(n.path) < .3 ? '' : ` You would aim ${long(n.path).replace('−', '')} ${n.path > 0 ? 'low' : 'high'} to hit here.`}` : n.phase === 'hit' ? n.rung && n.facts.hear > .25 ? `Back at the gun, the ring arrives ${n.facts.hear.toFixed(2)} s after the hit.` : '' : n.crawling ? `Slowed ${near2(n.facts.crawl)} times` : '');
    };
  }
  if (on) rangePage = (b, a) => !on ? pageRange(b, a) : html`<section class="shot-film" data-c="${hue(b)}" aria-label="Watch the shot"><div class="shot-top"><p class="shot-load">${a.load.name}${a.length ? ` from a ${inch(a.length)} barrel` : ''}</p></div>${overlay('id="shotsay"', html`<span class="shot-ends"><button class="btn gold" data-act="fire" data-k="fire">Take the shot</button><button class="btn" data-act="game" data-k="game">Go to the Range</button></span>`)}</section>${pageRange(b, a)}`;
  function dressRange(b, a) {
    const box = $('.wrap .shot-film, main .shot-film:not(.over)'), head = $('.wrap > .head'); if (!box) { range = null; return; } if (head) { head.after(box); for (const p of $$('p', head)) p.hidden = true; head.classList.add('credit'); $('.shot-top', box).prepend(head); } const cv = $('canvas.solid', box), sc = { ...takeOf(b, a), ink: $('.ink', box) }; sc.onTick = teller(box, b, sc.yd, sc.sight);
    const sig = `${b.id}|${a.length}|${a.load.id}|${a.picks[0].sku}`; const kept = range && range.sig === sig && range.v.cv; if (kept) { cv.replaceWith(kept); range.v.update(sc); Film.add(range.v); } else range = { sig, v: Film.shot(cv, sc) }; const r = rowAt(a.rows, sc.yd); $('#shotsay').textContent = `${feet(sc.yd)} away. The bullet gets there in ${r.t.toFixed(2)} seconds.`; if (kept && range.v.phase !== 'ready') range.v.reset();
  }
  /** The aiming game, for the gun on this page or on show in the carousel. game.js runs it. */
  act.game = el => {
    const inReel = !!el.closest('#reel'), b = inReel ? slides[reel?.at]?.b : route().b; if (!b || !on || firing || !window.Game || Game.now()) return; const a = aim(b); if (!a.rows?.length) return; if (range?.v?.phase !== 'ready') range?.v?.reset?.(); $('.wrap .shot-film')?.classList.remove('rolling', 'landed');
    const fit = r => a.picks.find(p => p.role === r)?.fit ?? {}, up = upTravel(fit('Scope').travel, (fit('Action').cant ?? 0) + (fit('Scope mount').cant ?? 0) + (fit('Scope rings').cant ?? 0));
    Game.open({ b, a, take: { ...takeOf(b, a), acc: HEX[hue(b)] }, hue: hue(b), cue, up, back: moved => { if (moved && !inReel) render(); const to = $(inReel ? '#reel [data-act=game]' : '[data-k=game]'); to?.focus({ preventScroll: true }); if (inReel && !hero.hidden && !Film.live.has(reel)) Film.add(reel); } });
  };
  act.hunt = el => act.train(el, 'contract');
  act.train = (el, place) => {
    const inReel = !!el.closest('#reel'), b = inReel ? slides[reel?.at]?.b : route().b; if (!trains(b) || firing || Train.now() || window.Game?.now()) return; if (range?.v?.phase !== 'ready') range?.v?.reset?.();
    Train.open({ b, place: typeof place === 'string' ? place : undefined, back: () => { const k = typeof place === 'string' ? 'hunt' : 'train'; $(inReel ? `#reel [data-act=${k}]` : `[data-k=${k}]`)?.focus({ preventScroll: true }); if (inReel && !hero.hidden && !Film.live.has(reel)) Film.add(reel); } });
  };
  /* Pressed in the same moment as the last one closes: it waits for that, so no press is lost. */
  const settled = open => (...x) => { let n = 0; const go = () => { if ((window.Train?.now() || window.Game?.now()) && !document.querySelector('dialog.game[open]') && n++ < 40) setTimeout(go, 50); else open(...x); }; go(); };
  act.game = settled(act.game); act.train = settled(act.train);
  act.fire = el => {
    const box = el.closest('.shot-film'), v = box.classList.contains('over') ? firing?.v : range?.v; if (!v?.ready) return; if (box.classList.contains('rolling')) { v.skip(); return; } box.classList.add('rolling'); box.classList.remove('landed'); $('.shot-say', box).textContent = ''; clearTimeout(firing?.end);
    if (v === range?.v) { const r = box.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) scrollBy({ top: r.top - Math.max(64, (innerHeight - r.height) / 2), behavior: calm.matches ? 'auto' : 'smooth' }); } v.fire();
  };

  /* ---------- firing from the carousel ---------- */
  /** Gets the shot's programs ready while a gun is on show, so Fire starts at once. */
  let warmed = false; const warm = () => { if (!warmed && !(warmed = !!Film.shotWarm())) setTimeout(warm, 250); };
  let firing = null; const fires = b => !!b && drawable(b) && !!aim(b).rows?.length;
  /** Plays the shot of whatever is on show, over the carousel, which holds still until it's over. */
  act.shoot = el => {
    const b = slides[reel?.at]?.b; if (firing || !fires(b)) return; const a = aim(b), by = document.activeElement === el; el.setAttribute('aria-busy', 'true'); reel.hush = true; Film.drop(reel);
    hero.insertAdjacentHTML('beforeend', html`<section class="shot-film over" data-c="${hue(b)}" aria-label="${b.codename}: the shot">${overlay('', html`<span class="shot-ends"><button class="btn" data-act="fire">Skip to the replay</button><button class="btn" data-act="holster">Back to the tour</button></span>`)}</section>`.s); const box = hero.lastElementChild, sc = { ...takeOf(b, a), ink: $('.ink', box) }, tell = teller(box, b, sc.yd, sc.sight);
    const me = firing = { box, b, by }; sc.onTick = n => { tell(n); if (n.phase === 'done' && !calm.matches) { clearTimeout(me.end); me.end = setTimeout(() => { if (firing === me && !box.querySelector(':focus-visible')) act.holster(); }, 5000); } };
    me.v = Film.shot($('canvas.solid', box), sc); me.v.onReady = () => { if (firing !== me) return; hero.classList.add('firing'); el.removeAttribute('aria-busy'); $('#reel').inert = $('#reelnav').inert = true; if (by) $('[data-act=fire]', box).focus({ preventScroll: true }); const r = hero.getBoundingClientRect(); if (r.bottom > innerHeight + 40 && r.top > 80) scrollBy({ top: r.top - 64, behavior: calm.matches ? 'auto' : 'smooth' }); me.v.fire(); };
  };
  act.holster = () => { const me = firing; if (!me) return; firing = null; clearTimeout(me.end); if (me.v) Film.drop(me.v); hero.classList.remove('firing'); me.box.classList.add('gone'); setTimeout(() => me.box.remove(), calm.matches ? 0 : 450); $('#reelnav').inert = false; $('#reel').inert = !slides[reel.at]?.b; $('#reel [data-act=shoot]')?.removeAttribute('aria-busy'); reel.hush = !!stopped; reel.wait = 0; if (!hero.hidden) Film.add(reel); if (me.by) $('#reel [data-act=shoot]')?.focus({ preventScroll: true }); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && firing) act.holster(); });

  /* ---------- the entrance ---------- */
  let reel = null, slides = []; const hero = $('#hero');
  if (on) {
    $('#gl').remove(); hero.classList.add('film'); hero.insertAdjacentHTML('afterbegin', '<canvas id="film" aria-hidden="true"></canvas>');
    hero.insertAdjacentHTML('beforeend', '<svg width="0" height="0" aria-hidden="true" style="position:absolute"><filter id="cutout" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feColorMatrix values="1.16 0 0 0 .05 0 1.16 0 0 .05 0 0 1.16 0 .05 -2.56 -2.56 -2.56 0 6.95"/><feComposite operator="in" in2="SourceAlpha" result="p"/><feComponentTransfer in="p"><feFuncR type="table" tableValues="0 .27 .52 .72 .8"/><feFuncG type="table" tableValues="0 .27 .52 .72 .8"/><feFuncB type="table" tableValues="0 .27 .52 .72 .8"/></feComponentTransfer></filter></svg><div id="reelshot" aria-hidden="true"></div><div class="reel" id="reel" inert></div><div class="reel-nav" id="reelnav" role="group" aria-label="On show"></div>'); mint(); tilt($('#reelshot'), hero);
    $('#reelnav').addEventListener('keydown', e => { const by = { ArrowRight: 1, ArrowLeft: -1, Home: -1e4, End: 1e4 }[e.key]; if (!by || e.target.dataset.act !== 'reel') return; e.preventDefault(); act.reel({ dataset: { i: Math.min(slides.length - 1, Math.max(0, +e.target.dataset.i + by)) } }); $('[aria-pressed=true]', e.currentTarget).focus({ preventScroll: true }); });
  }
  function reelNow() {
    return [{ key: 'coin', acc: '#e3b34c', glow: F.builds.map(x => { const t = sums(picksFor(x), x); return .85 + .7 * t.have / t.count; }) }, ...F.builds.map((b, i) => { const a = aim(b), s = sceneOf(b, a); return { ...s, lit: ['heavy', 'long', 'whisper', 'cold', 'follow'].indexOf(hue(b)), b, t: sums(a.picks, b), i }; })];
  }
  /** A tab's own models, in the order the tab lists them. Each is only worked out when its turn comes near. Without a drawing, it is its product photo. */
  const tourOf = cat => inCat(cat).map(b => { let s, im; const scene = () => s ??= sceneOf(b, aim(b)), flat = !drawable(b), acc = HEX[cat]; return { id: b.id, b, acc, hues: Film.huesFor(acc), key: `${b.id}|${JSON.stringify(S.picks[b.id] ?? '')}`, get g() { return flat ? null : scene().g; }, get owned() { return scene().owned; }, get sku() { return flat ? aim(b).picks[0].sku : null; }, wait: flat && function () { if (!im) { im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = photoAt(F.parts[this.sku].thumb ?? '', 800); } return im.decode(); } }; });
  /** The film at the top of every tab: the custom builds on the home page, the tab's own models on the others. Each tab picks up where it was left. */
  const places = new Map();
  function dressHero() {
    const { page, b, cat } = route(), tab = !hero.hidden ? 'custom' : F && !b && !page && inCat(cat).length ? cat : null; html3.classList.toggle('on-tab', !!tab && tab !== 'custom');
    if (firing && (reel?.tab !== tab)) act.holster(); if (!tab) { if (reel) reel.hush = true; return; } hero.hidden = false; const next = tab === 'custom' ? reelNow() : tourOf(tab), sig = tab + next.map(s => s.key + (tab === 'custom' ? [...(s.owned ?? [])].join() : '')).join('/') + (tab === 'custom' ? '' : Object.keys(S.owned).join());
    const moved = reel?.tab !== tab; if (moved) { if (reel) places.set(reel.tab, slides[reel.at]?.id); if (stopped === 'here') stopped = false; } const at = Math.max(0, next.findIndex(s => s.id === places.get(tab)));
    if (!reel) { slides = next; reel = Film.parade($('#film'), slides, { start: at, onSlide: title, layout: asp => html3.classList.contains('on-tab') && asp <= 1.25 ? { c: [0, .5], fill: .9, tall: .34 } : null }); reel.keep = true; } else if (reel.sig !== sig) { slides = next; reel.update(slides, moved ? at : undefined); title(reel.at); } else { slides.forEach((s, i) => { s.t = next[i].t; }); const p = $('#reel .reel-price'), s = slides[reel.at]; if (p && s.b) p.innerHTML = priceLine(s).s; }
    reel.sig = sig; reel.tab = tab; if (!Film.live.has(reel) && !firing) Film.add(reel); reel.hush = !!stopped || !!firing; nav();
  }
  let stopped = false;   // true: paused. 'here': stopped by choosing a slide, so the next tab plays again
  /** What a slide says about money: what a build still needs, or a model's best price today. */
  const priceLine = ({ b, t }) => {
    if (t) return html`<b class="num">${money(t.togo, 0)}</b> to go, ${t.have} of ${t.count} parts acquired`; const l = bestOfModel(b, 99), o = l[0], n = l.filter(canOrder).length; if (!o) return html`No store I can read lists a price right now.`;
    return canOrder(o) ? html`${starts(o)}<b class="num">${money(o.price)}</b> at ${o.vendor}${n > 1 ? `, the best of ${n} stores` : ''}${o.stock === 'in' ? '' : html` ${stock(o.stock)}`}` : html`Last listed at <b class="num">${money(o.price)}</b> by ${o.vendor} ${stock(o.stock)}`;
  };
  function title(i, byHand) {
    const s = slides[i], card = $('#reel'), intro = $('.hero-in', hero); if (!s) return; const b = s.b; intro.classList.toggle('off', !!b); intro.inert = !!b; card.inert = !b; hero.dataset.c = b ? hue(b) : ''; if (byHand) { stopped ||= 'here'; reel.hush = true; }
    card.classList.remove('on'); if (fires(b) && !warmed) setTimeout(warm, 900); if (b) { card.dataset.c = hue(b); card.innerHTML = html`<h2 class="${b.codename.length > 15 ? 'long' : ''}"><a href="#/build/${slug(b)}">${b.codename}</a></h2><p class="soft">${titleOf(b)}</p><p class="reel-price">${priceLine(s)}</p><p class="reel-do"><a class="btn gold" href="#/build/${slug(b)}">${s.t ? 'Open this build' : 'See every price'}</a>${fires(b) ? html`<button class="btn" data-act="shoot">Fire</button><button class="btn" data-act="game">Go to the Range</button>` : ''}${trains(b) ? html`<button class="btn" data-act="train">Training Rooms</button>` : ''}</p>`.s; void card.offsetWidth; card.classList.add('on'); }
    hang(s.sku); nav();
  }
  /** What has no drawing flies through as its product photo, in step with the camera: cinema.css moves it. White paper turns clear, so only the item is left. */
  function hang(sku) {
    const box = $('#reelshot'); for (const el of [...box.children]) { if (calm.matches || !el.classList.contains('in')) el.remove(); else { el.className = 'out'; el.onanimationend = () => el.remove(); } }
    if (!sku) return; box.insertAdjacentHTML('beforeend', `<div>${pic(sku, { size: 800 }).s.replace('loading="lazy"', '')}</div>`); const el = box.lastElementChild, img = $('img', el), show = () => el.isConnected && el.classList.add('in'); if (!F.parts[sku].dark) img.style.filter = `url(#cutout) drop-shadow(0 0 1px ${HEX[catOf(slides[reel?.at ?? 0].b)]}) drop-shadow(0 0 22px color-mix(in srgb,${HEX[catOf(slides[reel?.at ?? 0].b)]} 55%,transparent))`; img.decode().then(show, show);
  }
  const ICONS = { play: 'M4 2.5v11l9-5.5z', pause: 'M4 2.5h3v11H4zM9 2.5h3v11H9z', back: 'M10.5 2.5 5 8l5.5 5.5', on: 'M5.5 2.5 11 8l-5.5 5.5' }, step = (by, say) => html`<button data-act="step" data-by="${by}" class="icon-btn" aria-label="${say}" title="${say}"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon"><path d="${by < 0 ? ICONS.back : ICONS.on}"/></svg></button>`;
  function nav() {
    const at = reel?.at ?? 0, box = $('#reelnav'); if (!box) return; const set = slides.map(s => s.id).join(), many = slides.length > 8;
    if (box.set !== set) { box.set = set; box.innerHTML = html`<div class="names">${slides.map((s, i) => html`<button data-act="reel" data-i="${i}" ${s.b ? new Safe(`data-c="${hue(s.b)}"`) : ''}>${s.b ? s.b.codename : 'All five'}</button>`)}</div>${many ? step(-1, 'Previous') : ''}<button data-act="hush" data-i="x" class="icon-btn"><svg viewBox="0 0 16 16" fill="currentColor" class="icon"><path/></svg></button>${many ? step(1, 'Next') : ''}`.s; }
    $$('[data-act=reel]', box).forEach((el, i) => { el.setAttribute('aria-pressed', i === at); el.tabIndex = many && i !== at ? -1 : 0; });   // a long row is one stop for the Tab key, and the arrow keys move along it
    const say = `${stopped ? 'Play' : 'Pause'} the tour`, hush = $('[data-act=hush]', box); hush.title = say; hush.setAttribute('aria-label', say); $('path', hush).setAttribute('d', stopped ? ICONS.play : ICONS.pause);
    const list = $('.names', box), now = $('[aria-pressed=true]', list), row = list.scrollLeft; if (now.offsetLeft < row || now.offsetLeft + now.offsetWidth > row + list.clientWidth) list.scrollTo({ left: now.offsetLeft - (many ? 0 : 24), behavior: calm.matches ? 'auto' : 'smooth' });
  }
  act.step = el => reel.go(reel.at + +el.dataset.by, true); act.reel = el => { stopped ||= 'here'; reel.hush = true; reel.go(+el.dataset.i, true); nav(); }; act.hush = () => { stopped = !stopped; reel.hush = stopped; reel.auto = true; reel.wait = stopped ? 0 : 5; Film.wake(); nav(); };
  /** The coin's face as a height map: white is raised. The same coin as on the original page. */
  function mint() {
    const face = document.createElement('canvas'); face.width = face.height = 1024; const x = face.getContext('2d');
    const strike = () => {
      x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.save(); x.translate(512, 512); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
      const ring = (r, w) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }; ring(492, 34); ring(356, 7); x.font = '600 62px Marcellus, Optima, Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const words = 'PRETIUM SEMPER VIGILAT ✦ '; [...words].forEach((c, i) => { x.save(); x.rotate(i / words.length * Math.PI * 2 - 1.3); x.translate(0, -416); x.fillText(c, 0, 0); x.restore(); });
      for (const s of [-1, 1]) { x.save(); x.scale(s, 1); x.rotate(-.78); x.lineWidth = 26; x.beginPath(); x.moveTo(0, -120); x.lineTo(0, 262); x.stroke(); for (const [a, b] of [[0, -204], [-50, -152], [50, -152]]) { x.lineWidth = 20; x.beginPath(); x.arc(a, b, 38, 0, 7); x.stroke(); } x.fillRect(0, 176, 84, 24); x.fillRect(0, 226, 64, 24); x.fillRect(66, 176, 18, 50); x.lineWidth = 9; for (const y of [-92, -66]) { x.beginPath(); x.moveTo(-24, y); x.lineTo(24, y); x.stroke(); } x.restore(); }
      x.restore(); const soft = document.createElement('canvas'); soft.width = soft.height = 1024; const y = soft.getContext('2d'); y.filter = 'blur(3px)'; y.drawImage(face, 0, 0); Show.setCoin(soft);
    };
    let done = false; const once = () => { if (done) return; done = true; strike(); if (reel) { reel.asleep = false; Film.wake(); } };          // struck once, in its own typeface, or in the next best one if that is slow
    (document.fonts?.load('600 62px Marcellus') ?? Promise.resolve()).then(once, once); setTimeout(once, 600);
  }

  /* ---------- galleries, and light that follows the pointer ---------- */
  function dressCards() {
    for (const svg of $$('svg[data-solid]')) { const m = own.get(svg.dataset.solid); if (!m) continue; const cv = svg.nextElementSibling; Film.card(cv, { g: m.g, svg, view: svg.getAttribute('viewBox').split(' ').map(Number), acc: HEX[hue(m.b)] ?? '#e3b34c', owned: ownedIn(m.b, m.g), blade: !!m.g.knife }); }
  }
  addEventListener('pointermove', e => { const el = e.target.closest?.('.model,.band,.deal,.add,.panel,.cat'); if (!el || e.pointerType === 'touch') return; const r = el.getBoundingClientRect(); el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`); }, { passive: true });
  document.addEventListener('pointerover', e => { if (!on || !Film.shown()) return; const row = e.target.closest?.('.slot,.add.on'), sku = row && $('[data-sku]', row)?.dataset.sku; if (row || Film.shown().hot?.sku) Film.hot(sku ? { sku } : null); });

  addEventListener('showlost', () => {
    if (!on) return; on = false; html3.classList.remove('solid3d', 'on-tab'); for (const el of $$('#film,#reel,#reelnav,#reelshot')) el.remove(); const intro = $('.hero-in', hero); intro.classList.remove('off'); intro.inert = false; reel = null; act.flat = () => location.reload(); render();
  });

  /* ---------- cuts between pages ---------- */
  let carried = false, from = null, scene = null;
  addEventListener('click', e => { const a = e.target.closest?.('a[href^="#/build/"]'), box = a?.closest('.model,.band'); from = box ? $('.lift.solid', box) : null; }, true);
  // During a cut the browser sends every press to the bare page. So a press ends the cut, and the click goes to what is really there.
  addEventListener('pointerdown', () => scene?.skipTransition(), true);
  addEventListener('click', e => {
    if (!e.isTrusted || e.target !== html3) return; const { clientX, clientY } = e; let tries = scene ? 30 : 2;
    const pass = () => { const el = document.elementFromPoint(clientX, clientY); if (el && el !== html3) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX, clientY })); else if (--tries > 0) requestAnimationFrame(pass); };
    Promise.resolve(scene?.finished).catch(() => {}).then(() => requestAnimationFrame(pass));
  }, true);
  function dress() {
    if (!F || typeof checkFit !== 'function') return; const { b, tab } = route(), a = b && aim(b); html3.classList.toggle('on-item', !!b);
    if (b && !tab) dressStage(b, a); if (on) { if (b && tab === 'range' && !$('.shot-film .solid.off')) dressRange(b, a); else range = null; dressCards(); dressHero(); }
  }
  const draw = () => { own.clear(); pageRender(); dress(); };
  render = () => {
    const here = location.hash, moved = lastRoute !== null && lastRoute !== here; carried = false;
    if (!moved || !document.startViewTransition || calm.matches || document.hidden) { from = null; draw(); return; }
    const card = from; from = null; if (card) card.style.viewTransitionName = 'item'; cue('whoosh', { dur: .7, gain: .7 }); scene?.skipTransition?.();
    const t = scene = document.startViewTransition(() => { carried = !!card; draw(); carried = false; const cv = card && $('figure.stage.deep canvas.solid'); if (cv) cv.style.viewTransitionName = 'item'; });
    t.finished.catch(() => {}).then(() => { if (scene === t) scene = null; for (const el of $$('[style*="view-transition-name"]')) el.style.viewTransitionName = ''; }); t.ready.catch(() => {}); t.updateCallbackDone.catch(e => { console.warn(e); draw(); });
  };
  Object.assign(render, { width: pageRender.width, flap: pageRender.flap });
  /* The page was loaded again from inside a game: back to where that was. */
  { let to = null; try { to = sessionStorage.getItem('partsLedger.reopen'); sessionStorage.removeItem('partsLedger.reopen'); } catch { /* not remembered */ }
    if (to) { const t0 = performance.now(), go = () => { const el = document.querySelector(`[data-act=${to === 'hunt' ? 'hunt' : 'train'}]`); if (el && on && window.Train && (to !== 'hunt' || Train.places?.contract)) el.click(); if (!window.Train?.now() && performance.now() - t0 < 15e3) setTimeout(go, 200); }; setTimeout(go, 200); } }
})();
