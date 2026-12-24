'use strict';
// The cinematic edition of the page. It runs just before the page draws itself, and wraps a few of the page's own functions
// (stage, gun, render, ping, flap) instead of replacing them, so prices, parts, dropdowns and everything else stay the page's own.
// show.js makes the models, film.js moves the camera, foley.js makes the sounds, cinema.css dresses the set.
(() => {
  const html3 = document.documentElement; let on = !!(window.Show && window.Film && canDraw); html3.classList.add('cine'); html3.classList.toggle('solid3d', on); window.FILM_ON = on;
  const HEX = { heavy: '#ff2a4d', long: '#2cc8ff', whisper: '#a56bff', cold: '#2dffb5', follow: '#ff9a1f', custom: '#e3b34c', tactical: '#ff2a4d', pistols: '#2cc8ff', shotguns: '#ff9a1f', knives: '#a56bff', swords: '#d3deef', holsters: '#2dffb5', gear: '#ff74c8' };
  const own = new Map(), pageRender = render, pageStage = stage, pageGun = gun, pageFlap = flap, pageRange = rangePage, pagePhoto = photoAt, touch = matchMedia('(hover:none)').matches;
  photoAt = (t, size) => { const u = pagePhoto(t, size); return /^https?:/.test(u) ? u : `../${u}`; };   // this page sits one folder down

  /* ---------- sound ---------- */
  let kit = null, ear = null, level = 0; const bytes = new Uint8Array(64);
  /** The sound kit, or null while there should be no sound. Nothing is played into a stopped context: it would all come out at once on the first click. */
  const sounds = () => {
    if (!S.sound || !window.Foley || document.hidden) return null; const pressed = navigator.userActivation?.isActive ?? true; if (!kit && !pressed) return null;
    if (!kit) { audio ??= new AudioContext(); const g = audio.createGain(), top = audio.createDynamicsCompressor(); g.gain.value = .8; top.threshold.value = -10; top.ratio.value = 12; top.attack.value = .002; top.release.value = .12; g.connect(top).connect(audio.destination); kit = Foley(audio, g); kit.boom({ gain: 0 }); }
    if (audio.state !== 'running') { if (!pressed) return null; audio.resume().catch(() => {}); } return kit;
  };
  const cue = (name, o) => { const k = sounds(); if (k?.[name]) try { k[name](o); } catch { /* the page is fine without it */ } };
  ping = () => cue('coin');
  let lastFlap = 0; flap = (el, text) => { const was = $$('i', el).map(i => i.textContent).join(''); pageFlap(el, text); if (was && was !== text && performance.now() - lastFlap > 400) { lastFlap = performance.now(); if (S.sound) for (let i = 0; i < 7; i++) cue('flap', { at: audio?.currentTime + i * .062, gain: .5 }); } };
  /** How hard the bass is hitting right now, 0 to 1, so the tubes can breathe with the music. */
  function beat() {
    if (!mix || !S.sound || mix.ctx.state !== 'running') return 0; if (!ear) { ear = mix.ctx.createAnalyser(); ear.fftSize = 512; ear.smoothingTimeConstant = .55; mix.out.connect(ear); }
    ear.getByteFrequencyData(bytes); const now = (bytes[1] + bytes[2] + bytes[3]) / 765; level = Math.max(now, level * .9); return Math.max(0, now - level * .72) * 3.2 * now;
  }

  /* ---------- what to show ---------- */
  const drawingOf = (b, a) => { if (!drawable(b)) return null; if (!isWhole(b)) return assemble(b, a.picks, a.length); outline(armSpot(b, a.picks[0].sku).shape); return assembleArm(b, a.picks); };
  const ownedIn = (b, g) => new Set(g ? g.items.filter(i => i.sku && S.owned[keyOf(b, i.sku)]).map(i => i.role) : []);
  const sceneOf = (b, a, g = drawingOf(b, a)) => ({ id: b.id, key: `${b.id}|${g ? g.items.map(i => i.sku).join() + a.length : ''}`, g, acc: HEX[hue(b)] ?? '#e3b34c', owned: ownedIn(b, g), apart: UI.apart, blade: !!g?.knife });
  let flat = false; try { flat = localStorage.getItem('partsLedger.flat') === '1'; } catch { /* not remembered */ }

  if (on) {
    Object.assign(Film.env, {
      sound: sounds, beat, onPick: p => { if (p.sku) act.open({ dataset: { sku: p.sku } }); },
      onPoint: p => { const el = $('#named'); if (!el) return; if (p) el.innerHTML = html`<b>${p.role}</b> ${p.sku ? html`${F.parts[p.sku].name} <span class="num">${money(priceOf(p.sku).value)}</span>` : 'Not on this list'}`.s; else el.textContent = hint(); }
    });
    gun = (b, a, how) => { const r = pageGun(b, a, how); if (how.room || how === 'home') { const id = `m${own.size + 1}`; own.set(id, { b, g: r }); r.svg = new Safe(`<span class="lift" data-of="${esc(b.id)}">${r.svg.s.replace('<svg ', `<svg data-solid="${id}" `)}<canvas aria-hidden="true"></canvas></span>`); } return r; };
    const apart = act.apart; act.apart = el => { apart(el); const v = Film.shown(); if (v) { v.sc.apart = UI.apart; v.turn = v.spin = 0; v.asleep = false; Film.wake(); } cue(UI.apart ? 'lift' : 'clack', { size: .7 }); if (UI.apart) cue('whoosh', { dur: .6, gain: .6 }); };
    act.flat = () => { flat = !flat; try { localStorage.setItem('partsLedger.flat', flat ? '1' : '0'); } catch { /* not remembered */ } render(); };
  }
  const hint = () => touch ? 'Drag to turn it. Tap a part for details.' : 'Drag to turn it. Point at a part to name it, click for details.';

  /* ---------- the item page: a window into the corridor ---------- */
  function dressStage(b, a) {
    const fig = $('figure.stage'), head = $('.wrap > .head'); if (!fig || !head) return; fig.dataset.c = hue(b);
    fig.classList.add('deep'); const more = $('#changed', head), text = $('p', head), first = text?.textContent.match(/^(.+?\.)\s+(?=[A-Z])(.+)$/s), shown = first?.[2].match(/^([^:.]{3,60}): /)?.[1]; if (more) fig.after(more); if (first && first[2].length > 60 && text !== more) { text.textContent = shown ? `${first[1]} ${shown}.` : first[1]; fig.insertAdjacentHTML('afterend', html`<p class="soft about">${first[2]}</p>`.s); } fig.prepend(head); head.classList.add('credit');
    const photo = fig.classList.contains('photo'), solid = on && (photo || !flat), svg = $('svg.gun.stage', fig), bar = $('.stage-bar', fig);
    if (on && !photo && bar) { const say = $('#named', bar); if (!flat && say) say.textContent = hint(); let row = $('button', bar)?.parentNode === bar ? document.createElement('div') : null; if (row) { row.className = 'row'; row.append($('button', bar)); bar.append(row); } else bar.append(row = Object.assign(document.createElement('div'), { className: 'row' })); row.insertAdjacentHTML('beforeend', html`<button class="btn" data-act="flat" data-k="flat">${flat ? 'See it in 3D' : 'See the drawing'}</button>`.s); }
    fig.classList.toggle('flat', !solid); if (!solid) return;
    const cv = document.createElement('canvas'); cv.className = 'solid'; if (photo) cv.setAttribute('aria-hidden', 'true'); else { cv.tabIndex = 0; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `${b.codename} in 3D. Use the arrow keys to turn it.`); svg.setAttribute('hidden', ''); }
    head.after(cv); const sc = { ...sceneOf(b, a, photo ? null : undefined), carried }; Film.stage(cv, sc);
    if (photo) tilt($('.x', fig), fig);
    const cap = $('figcaption', fig); if (cap && !photo) cap.insertAdjacentHTML('beforeend', b.kind === 'sword' ? ' The 3D view is modelled from those sizes, not scanned.' : ' The 3D view reads its surface from the product photos. Widths are estimated, and the far side copies the near one.');
  }
  /** Photos lean toward the pointer, like a print held up to the light. */
  function tilt(el, area) { if (!el || touch || calm.matches) return; area.addEventListener('pointermove', e => { const r = area.getBoundingClientRect(); el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 26}deg`); el.style.setProperty('--rx', `${(.5 - (e.clientY - r.top) / r.height) * 18}deg`); }); area.addEventListener('pointerleave', () => { el.style.removeProperty('--ry'); el.style.removeProperty('--rx'); }); }

  /* ---------- ballistics: watch the shot ---------- */
  let range = null;
  const slugOf = a => ({ wide: a.caliber.bullet ?? .3, grains: a.load.grains ?? 100, blunt: (a.caliber.bullet ?? 0) > .7 || a.fps < 1500 && a.load.grains / (a.caliber.bullet ** 3) < 6200, tip: /ELD|SST|FTX|LEVER|Critical Defense|Critical Duty/.test(a.load.name) ? '#a8202c' : /\bCX\b|TTSX/.test(a.load.name) ? '#2f63b8' : '' });
  if (on) rangePage = (b, a) => !on ? pageRange(b, a) : html`<section class="shot-film" data-c="${hue(b)}" aria-label="Watch the shot"><canvas class="solid" aria-hidden="true"></canvas><div class="shot-top"><p class="shot-load">${a.load.name}${a.length ? ` from a ${inch(a.length)} barrel` : ''}</p></div>
    <dl class="hud" hidden>${[['far', 'Distance'], ['fps', 'Speed'], ['ftlb', 'Energy'], ['drop', 'Drop'], ['time', 'Time']].map(([k, t]) => html`<div><dt>${t}</dt><dd class="num" data-hud="${k}"></dd></div>`)}</dl>
    <div class="shot-bar"><p id="shotsay" role="status"></p><button class="btn gold" data-act="fire" data-k="fire">Take the shot</button></div></section>${pageRange(b, a)}`;
  function dressRange(b, a) {
    const box = $('.shot-film'), head = $('.wrap > .head'); if (!box) { range = null; return; } if (head) { head.after(box); for (const p of $$('p', head)) p.hidden = true; head.classList.add('credit'); $('.shot-top', box).prepend(head); } const cv = $('canvas', box), yd = dials(b).at / 3, sc = { id: b.id, g: drawingOf(b, a), acc: HEX[hue(b)], rows: a.rows, yd, bullet: slugOf(a) }, set = (k, v) => { const el = $(`[data-hud="${k}"]`, box); if (el && el.textContent !== v) el.textContent = v; };
    const rest = () => { const r = rowAt(a.rows, yd); $('#shotsay').textContent = `${feet(yd)} away. The bullet gets there in ${r.t.toFixed(2)} seconds.`; };
    sc.onTick = n => {
      const hud = $('.hud', box), btn = $('[data-act=fire]', box); if (!hud) return; hud.hidden = false; box.classList.toggle('rolling', n.phase !== 'hit'); box.classList.toggle('landed', n.phase === 'hit');
      set('far', feet(n.phase === 'hit' ? yd : n.yd)); set('fps', `${whole(n.fps)} fps`); set('ftlb', `${whole(n.ftlb)} ft-lb`); set('drop', Math.abs(n.path) < .3 ? '0 in' : `${long(n.path)} ${n.path > 0 ? 'high' : 'low'}`); set('time', `${n.t.toFixed(2)} s`);
      if (n.phase === 'hit') { $('#shotsay').textContent = `${whole(n.ftlb)} ft-lb on steel after ${n.t.toFixed(2)} seconds${n.slow > 1 ? `, shown about ${n.slow} times slower` : ''}.${Math.abs(n.path) < .3 ? '' : ` You would aim ${long(n.path).replace('−', '')} ${n.path > 0 ? 'low' : 'high'} to hit here.`}`; btn.disabled = false; btn.textContent = 'Again'; }
    };
    const sig = `${b.id}|${a.length}|${a.load.id}|${a.picks[0].sku}`; const kept = range && range.sig === sig && range.v.cv; if (kept) { cv.replaceWith(kept); range.v.update(sc); Film.add(range.v); } else range = { sig, v: Film.shot(cv, sc) }; rest(); if (kept && range.v.phase === 'hit') { range.v.phase = 'ready'; range.v.q = -1; range.v.hit = false; }
  }
  act.fire = el => { if (!range?.v.ready) return; const box = el.closest('.shot-film'); el.disabled = true; box.classList.add('rolling'); box.classList.remove('landed'); $('#shotsay').textContent = ''; const r = box.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) scrollBy({ top: r.top - Math.max(64, (innerHeight - r.height) / 2), behavior: calm.matches ? 'auto' : 'smooth' }); range.v.fire(); };

  /* ---------- the entrance ---------- */
  let reel = null, slides = []; const hero = $('#hero');
  if (on) {
    $('#gl').remove(); hero.classList.add('film'); hero.insertAdjacentHTML('afterbegin', '<canvas id="film" aria-hidden="true"></canvas>');
    hero.insertAdjacentHTML('beforeend', '<div class="reel" id="reel" inert></div><div class="reel-nav" id="reelnav" role="group" aria-label="On show"></div>'); mint();
  }
  function reelNow() {
    slides = [{ key: 'coin', acc: '#e3b34c', glow: F.builds.map(x => { const t = sums(picksFor(x), x); return .85 + .7 * t.have / t.count; }) }, ...F.builds.map((b, i) => { const a = aim(b), s = sceneOf(b, a); return { ...s, lit: ['heavy', 'long', 'whisper', 'cold', 'follow'].indexOf(hue(b)), b, t: sums(a.picks, b), i }; })]; return slides;
  }
  function dressHero() {
    if (hero.hidden) { if (reel) reel.hush = true; return; } const sig = reelNow().map(s => s.key + [...(s.owned ?? [])].join()).join('/');
    if (!reel) { reel = Film.parade($('#film'), slides, { coin: true, onSlide: title }); reel.keep = true; reel.sig = sig; } else if (reel.sig !== sig) { reel.sig = sig; reel.update(slides); title(reel.at); } else reel.slides.forEach((s, i) => { s.t = slides[i].t; });
    Film.add(reel); reel.hush = stopped; nav();
  }
  let stopped = false;
  function title(i) {
    const s = slides[i], card = $('#reel'), intro = $('.hero-in', hero); if (!s) return; intro.classList.toggle('off', i > 0); intro.inert = i > 0; card.inert = i === 0; hero.dataset.c = s.b ? hue(s.b) : '';
    card.classList.remove('on'); if (s.b) { card.dataset.c = hue(s.b); card.innerHTML = html`<h2><a href="#/build/${slug(s.b)}">${s.b.codename}</a></h2><p class="soft">${titleOf(s.b)}</p><p class="reel-price"><b class="num">${money(s.t.togo, 0)}</b> to go, ${s.t.have} of ${s.t.count} parts acquired</p><a class="btn gold" href="#/build/${slug(s.b)}">Open this build</a>`.s; void card.offsetWidth; card.classList.add('on'); }
    nav();
  }
  function nav() {
    const at = reel?.at ?? 0, box = $('#reelnav'); if (!box) return; const held = document.activeElement?.closest?.('#reelnav') && document.activeElement.dataset.i;
    const row = $('.names', box)?.scrollLeft ?? 0; box.innerHTML = html`<div class="names">${slides.map((s, i) => html`<button data-act="reel" data-i="${i}" ${s.b ? new Safe(`data-c="${hue(s.b)}"`) : ''} aria-pressed="${i === at}">${s.b ? s.b.codename : 'All five'}</button>`)}</div><button data-act="hush" data-i="x" class="icon-btn" aria-label="${stopped ? 'Play' : 'Pause'} the tour" title="${stopped ? 'Play' : 'Pause'} the tour"><svg viewBox="0 0 16 16" fill="currentColor" class="icon"><path d="${stopped ? 'M4 2.5v11l9-5.5z' : 'M4 2.5h3v11H4zM9 2.5h3v11H9z'}"/></svg></button>`.s; if (held != null) $(`[data-i="${held}"]`, box)?.focus({ preventScroll: true });
    const list = $('.names', box), now = $('[aria-pressed=true]', list); list.scrollLeft = row; if (now.offsetLeft < row || now.offsetLeft + now.offsetWidth > row + list.clientWidth) list.scrollTo({ left: now.offsetLeft - 24, behavior: calm.matches ? 'auto' : 'smooth' });
  }
  act.reel = el => { stopped = true; reel.hush = true; reel.go(+el.dataset.i, true); nav(); }; act.hush = () => { stopped = !stopped; reel.hush = stopped; reel.auto = true; reel.wait = stopped ? 0 : 5; Film.wake(); nav(); };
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
    strike(); document.fonts?.load('600 62px Marcellus').then(() => { strike(); if (reel) { reel.asleep = false; Film.wake(); } }).catch(() => {});
  }

  /* ---------- galleries, and light that follows the pointer ---------- */
  function dressCards() {
    for (const svg of $$('svg[data-solid]')) { const m = own.get(svg.dataset.solid); if (!m) continue; const cv = svg.nextElementSibling; Film.card(cv, { g: m.g, svg, view: svg.getAttribute('viewBox').split(' ').map(Number), acc: HEX[hue(m.b)] ?? '#e3b34c', owned: ownedIn(m.b, m.g), blade: !!m.g.knife }); }
  }
  addEventListener('pointermove', e => { const el = e.target.closest?.('.model,.band,.deal,.add,.panel,.cat'); if (!el || e.pointerType === 'touch') return; const r = el.getBoundingClientRect(); el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`); }, { passive: true });
  document.addEventListener('pointerover', e => { if (!on || !Film.shown()) return; const row = e.target.closest?.('.slot,.add.on'), sku = row && $('[data-sku]', row)?.dataset.sku; if (row || Film.shown().hot?.sku) Film.hot(sku ? { sku } : null); });

  addEventListener('showlost', () => {
    if (!on) return; on = false; html3.classList.remove('solid3d'); $('#film')?.remove(); $('#reel')?.remove(); $('#reelnav')?.remove(); const intro = $('.hero-in', hero); intro.classList.remove('off'); intro.inert = false; reel = null; act.flat = () => location.reload(); render();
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
})();
