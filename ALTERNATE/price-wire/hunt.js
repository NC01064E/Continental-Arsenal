// Contracts, played: a place, the people who come for you there, and you. train.js has your hands, your four weapons and every control. This says what is around you instead of the training rooms.
// maps.js has the places, contract.js how everyone behaves and what a wound does, bodies.js and people.js the people, stage.js draws it, fx.js draws what shots, steps and breath leave behind, and din.js is what you hear.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, near = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt)), TAU = Math.PI * 2;

  /* ---------- the plain math and the words, checked by test/hunt.test.mjs ---------- */
  /** Money the way a wire would type it: $2,400,000. */
  const dollars = n => `$${Math.round(n).toLocaleString('en-US')}`;
  /** Which way something is from where you look, in radians: 0 ahead, more than 0 to the right. */
  const bearing = ([x, z], yaw, [tx, tz]) => { const a = Math.atan2(tx - x, tz - z) - yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
  /** The same in words, for captions. */
  const side = a => Math.abs(a) < .5 ? 'ahead' : Math.abs(a) > 2.4 ? 'behind you' : a > 0 ? 'right' : 'left';
  /** How many spare rounds you start with for a gun: three magazines, or shells for a gun that is loaded one at a time. */
  const spares = feed => feed.how === 'one' ? Math.max(14, feed.rounds * 3) : feed.rounds * 3;
  /** What the guns they carry do: foot-pounds of a whole shot, and inches of barrel. */
  const POWER = { pistol: [360, 4.5], quiet: [330, 5], smg: [380, 8.9], rifle: [1250, 14.5], shotgun: [1550, 18.5] };
  /** What somebody walks in, for the sound of it. */
  const shod = look => !look ? 'leather' : look.cover === 'helmet' || look.gun === 'shotgun' ? 'boot' : look.build === 'woman' ? 'heel' : Math.floor(look.seed ?? 0) % 3 === 2 ? 'soft' : 'leather';
  /** What reloading takes from them: a whole magazine, as the old one stays on the floor, or one shell. */
  const drawn = (feed, left, what) => Math.max(0, left - (what === 'mag' ? feed.rounds : 1));
  /** A steady flicker for lights that beat with the music, never more than three times a second and never all the way off. */
  const LEVELS = { steady: () => 1, beat: (t, b) => .45 + .75 * b, sweep: t => .55 + .45 * Math.sin(t * 1.1), flicker: t => .86 + .10 * Math.sin(t * 7.3) * Math.sin(t * 3.1) + .04 * Math.sin(t * 13.7), fire: t => .975 + .012 * Math.sin(t * 4.3 + 2.1 * Math.sin(t * .73)) + .008 * Math.sin(t * 7.9 + 1.7 * Math.sin(t * 1.31)) + .005 * Math.sin(t * 2.17) };      // fire: a hearth, whose light on a room moves far less than its flames do
  const LEVEL_WORDS = [['quiet', 'Quiet', 'Four waves. Only a few people know.'], ['open', 'Open', 'Five waves. It has been read out loud.'], ['worldwide', 'Worldwide', 'Six waves. Everyone wants it.']];
  /** What the desk sells: { id, name, cost, say }. */
  const HERE = root.document?.currentScript?.src ?? '';
  const WARES = [{ id: 'bandage', name: 'Bandage', cost: 2, say: 'One more, for later.' }, { id: 'magazines', name: 'Magazines', cost: 1, say: 'Two for each gun.' }, { id: 'lining', name: 'New lining', cost: 3, say: 'Stops most pistol rounds.' }, { id: 'dark', name: 'Lights out', cost: 4, say: 'Twenty seconds of dark.' }];
  /** How it went, for the last page: the bigger words and the smaller ones. */
  const verdict = (done, g) => done === 'out' ? ['Contract closed', g.hurt < 40 ? 'They hardly touched you.' : g.hurt < 160 ? 'You walked out on your own feet.' : 'You walked out, just.'] : ['Contract collected', g.down ? `You took ${g.down} of them with you.` : 'They were quicker.'];
  const core = { dollars, bearing, side, spares, drawn, LEVELS, LEVEL_WORDS, WARES, verdict, POWER, shod };
  if (typeof module === 'object') module.exports = core; root.HuntCore = core;
  const { Train, TrainCore: K, CourseCore: C, GameCore: G, Maps, Contract, Bodies, People, Stage, Film, Show } = root; if (!Train?.places || !Maps || !Contract || !Bodies || !People || !Stage) return;

  /* ---------- on the screen ---------- */
  const calm = Film.calm, COIN = '<svg viewBox="0 0 20 20" class="coin1" aria-hidden="true"><circle cx="10" cy="10" r="8.6"/><circle cx="10" cy="10" r="6.4"/><path d="M10 5.4l1.300 3h3.200l-2.600 2 1 3.200L10 11.700l-2.900 1.900 1-3.200-2.600-2h3.200z"/></svg>';
  const PATCH = 'M4 12.500 12.500 4a2.500 2.500 0 0 1 3.500 3.500L7.500 16A2.500 2.500 0 0 1 4 12.500M7.500 9l3.500 3.500M9 7.500l3.500 3.500', THROW = 'M5 16.500l3-4.500 3 2 1-5M12 9l-4-1.500L5.500 10M12 9l3 1.500M13.500 4.200a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400M3 5c2-2 5-2.500 7-1.500', MIND = 'M10 3.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M10 6.500V10l2.500 1.800', DESK = 'M3.500 15.500h13M5 15.500a5 5 0 0 1 10 0M10 10.500V8M8.500 8h3';
  const ICONS = { bandage: PATCH, magazines: 'M6.500 3h6v5.500c0 3 .8 5.400 2 8H8.600C7.200 14 6.500 11.500 6.500 8.500zM7 6h5.200M7.300 9.500h5.300M8 13h5.200', lining: 'M10 3 4.500 5v4.500c0 3.500 2.300 6 5.500 7.500 3.200-1.500 5.500-4 5.500-7.500V5zM10 3v14M4.500 9.500h11', dark: 'M7.500 14.500h5M8.500 17h3M10 3a5 5 0 0 0-3 9l.5 2.500h5L13 12a5 5 0 0 0-3-9M3.500 3.500l13 13' };
  const hud = icon => `<div class="vital"><p class="life" role="img" aria-label="Health"><i></i><i></i><i></i><i></i></p><p class="carried"><span class="lined" title="Lining"><i></i></span><span class="kits num" title="Bandages">${icon(PATCH)}<b></b></span><span class="purse num" title="Coins">${COIN}<b></b></span></p><p class="mind" title="Focus"><i></i></p><p class="state"></p></div>
    <div class="blows" aria-hidden="true"></div><i class="tick" aria-hidden="true"></i><ul class="heard" aria-hidden="true"></ul><p class="offer" hidden></p>
    <div class="extra"><button class="btn round t-patch" data-do="patch" aria-label="Bandage" hidden>${icon(PATCH)}</button><button class="btn round t-mind" data-do="focus" aria-label="Focus" hidden>${icon(MIND)}</button><button class="btn round t-throw" data-do="throw" aria-label="Throw" hidden>${icon(THROW)}</button><button class="btn round t-desk" data-do="desk" aria-label="The desk" hidden>${icon(DESK)}</button></div>`;

  function open(g, api) {
    const { box, el, cv, W, T, cue, how, hear, say, tell, title, later, put, going, sheet, rounds, dress, halt, mark, rumble, memory, keep, seg, icon, Safe, html } = api;
    const mine = memory.jobs && typeof memory.jobs === 'object' ? memory.jobs : memory.jobs = {}; mine.best = mine.best && typeof mine.best === 'object' ? mine.best : {}; if (!Maps.LIST.some(m => m.id === mine.map)) mine.map = Maps.LIST[0].id; if (!LEVEL_WORDS.some(l => l[0] === mine.level)) mine.level = 'open';
    let map = null, job = null, fx = null, actors = {}, guests = [], din = null, got = '', fetching = '', hinder = null, fell = -9, over = 0, loud = 0, stride = 0, hits = 0, tried = 0;
    const flashes = [], tracers = [], blows = [], levels = [1, 1, 1]; let patching = 0, flag = '', due = 0, sawOne = 0, shown = {}, wasHeart = 0, thrown = null, orbit = 0, dimmed = 1;
    const WELL = { walk: 1, sway: 1, reload: 1, breath: 1, blur: 0, limp: 0, red: 0, heart: 0, tilt: 0 }, noise = (name, o = {}) => { din ??= T.din?.() ?? null; if (din) din.play(name, o.at && o.through == null && job ? { ...o, through: job.through(o.at, g.eye) } : o); }, here = () => [g.at[0], (g.floor ?? 0) + 4.5, g.at[1]], bestKey = () => `${mine.map} ${mine.level}`;
    /** You, as the others know you. */
    const me = () => ({ at: g.at, y: g.floor ?? 0, eye: g.eye, yaw: g.look[0], pitch: g.look[1], vel: g.vel, low: g.low, fired: loud, lamp: g.lamp > .1 && !g.night, night: g.night });

    /** Starts the sounds of the place you are in, if they aren't on yet. Making them takes a moment, so it is done behind the first page when it can be. */
    let placed = ''; const sound = () => { din ??= T.din?.() ?? null; if (din && map && placed !== map.id) { placed = map.id; din.place(map.id, { rooms: map.rooms, spots: map.spots ?? {} }); } return din; };
    /** The small pictures on the envelopes come with the first page and take their places when they arrive. */
    const pictured = () => { for (const b of box.querySelectorAll('.places button')) { const i = b.querySelector('i'), art = root.MAPCARDS?.[b.dataset.v]; if (i && art) { const p = new Image(480, 270); p.alt = ''; p.src = art; i.replaceWith(p); } } };
    if (!root.MAPCARDS) { const s = document.createElement('script'); s.src = new URL(`maps/cards.js`, HERE || location.href).href + (HERE.match(/\?.*$/)?.[0] ?? ''); s.onload = pictured; document.head.append(s); }
    /* ---------- the place ---------- */
    /** Fetches a place's light and the people, once each. */
    function fetchIt(id) { if (got === id || fetching === id) return; fetching = id; Promise.all([Stage.fetch(id), People.fetch()]).then(() => { if (fetching !== id) return; got = id; fetching = ''; Film.wake(); }).catch(e => { fetching = ''; console.warn('Contracts:', e.message); const x = el('[data-do=start]'); if (x) x.textContent = 'Could not load'; }); }
    function lay(seed) {
      map = Maps.lay(mine.map); job = Contract.open({ map, seed, level: mine.level }); g.job = job; g.map = map; g.course = { start: map.start, rooms: map.rooms, boxes: [], targets: [] }; g.house = Stage.open(map); g.floor = Maps.floorAt(map, map.start.x, map.start.z); fx = g.fx = root.Fx?.open?.({ map, seed, house: g.house, cold: COLD.has(map.id), small: matchMedia('(pointer: coarse)').matches, floorAt: ground, floor: (x, z) => job.floorKind(x, z), meets: (from, way, most) => job.meets(from, way, most), sound: (name, o) => { if (Math.hypot(o.at[0] - g.eye[0], o.at[2] - g.eye[2]) < 60) noise(name, o); } }) ?? null; own = fx && root.Fx.yours({ fx, held: W, vel: () => g.vel, later, dice: g.dice ?? Math.random }); if (fx) fx.warm = true; hinder = null; fell = -9; over = 0; loud = 0; stride = 0; hits = tried = 0; thrown = null; patching = 0; shown = {}; flag = ''; due = 0; sawOne = 0;
      actors = {}; guests = job.guests.map(q => Object.assign(Bodies.make(q.look ?? Bodies.look('guest', g.dice)), { of: q, solids: map.solids })); for (const l of [flashes, tracers, blows]) l.length = 0; levels.fill(1); el('.heard').textContent = ''; el('.blows').textContent = ''; sound();
    }
    const actorOf = m => { let a = actors[m.id]; if (!a) { a = Bodies.make(m.look); a.of = m; a.solids = map.solids; actors[m.id] = a; } return a; }, ground = (x, z) => Maps.floorAt(map, x, z);

    /* ---------- the pages of it ---------- */
    const starsOf = n => new Safe(`<span class="stars" role="img" aria-label="${n} of 5">${[1, 2, 3, 4, 5].map(i => COIN.replace('coin1', i <= n ? 'coin1 on' : 'coin1')).join('')}</span>`);
    const places = () => html`<div class="places" role="group" aria-label="Where they find you">${Maps.LIST.map(m => { const b = mine.best[`${m.id} ${mine.level}`], art = root.MAPCARDS?.[m.id]; return html`<button data-x="map" data-v="${m.id}" aria-pressed="${m.id === mine.map}">${art ? new Safe(`<img src="${art}" alt="" width="480" height="270">`) : new Safe('<i></i>')}<span><b>${m.name}</b><small>${m.place}</small>${b ? html`<small class="num">${starsOf(b.stars)} ${dollars(b.price)}</small>` : html`<small class="num">${dollars(Contract.LEVELS[mine.level].price)} to start</small>`}</span></button>`; })}</div>`;
    const levelsOf = () => html`<div class="pickone"><span id="t-level">How far word has spread</span><div class="seg" role="group" aria-labelledby="t-level">${LEVEL_WORDS.map(([v, t]) => html`<button data-x="level" data-v="${v}" aria-pressed="${v === mine.level}">${t}</button>`)}</div><small class="soft" data-level>${LEVEL_WORDS.find(l => l[0] === mine.level)[2]}</small></div>`;
    const RULES = html`<ul class="tips"><li>They come in waves. Between them there is a little time to bandage, reload and spend.</li><li>A hit in the leg slows you, in the arm shakes your aim, and in the body bleeds until you bandage it. Hold <kbd>H</kbd> somewhere safe.</li><li>Everyone you put down leaves a coin and a magazine. The desk takes the coins: <kbd>B</kbd> when you stand at it, or to hear which way it is.</li><li>Up close, <kbd>G</kbd> throws them. <kbd>C</kbd> slows time for as long as your focus lasts, and hits that count fill it.</li><li>The guests have nothing to do with it. Hitting one costs you.</li></ul>`;
    /** What went out over the wire, newest last. */
    const wire = n => html`<ol class="telex" aria-label="The wire">${job.board.slice(-n).map(l => html`<li><b class="num">${K.watch(l.t)}</b> ${l.text}</li>`)}</ol>`;
    function pageOf(kind, { settings, HOWTO, set }) {
      if (kind === 'ready') { const m = Maps.LIST.find(x => x.id === mine.map); return html`<h2>Play the Game Contracts</h2><p class="soft">Someone has put a price on your head. Pick where they find you, and what you have with you when they do. It closes when nobody is left who wants it.</p>${places()}<p class="wired"><b>${m.name}</b> ${m.say}</p><div class="cols"><div class="shelf"></div><div>${levelsOf()}${settings()}${RULES}${HOWTO}<p class="best soft"></p></div></div><div class="row"><button class="btn gold" data-do="start" ${set ? '' : 'disabled'}>${set ? 'Open the contract' : 'Setting up'}</button><button class="btn" data-do="leave">Not now</button></div>`; }
      if (kind === 'paused') return html`<h2>Paused</h2><p class="soft">${map.name}, wave ${job.wave} of ${job.waves}. ${dollars(job.price)} on your head.</p>${wire(5)}${settings()}${RULES}${HOWTO}<div class="row"><button class="btn gold" data-do="resume">Go on</button><button class="btn" data-do="again">Start over</button><button class="btn" data-do="setup">Change place or weapons</button><button class="btn" data-do="leave">Leave</button></div>`;
      const r = job.grade(), [big, more] = verdict(job.done, r), was = mine.best[bestKey()], better = !was || r.stars > was.stars || r.stars === was.stars && r.price > was.price; if (better) { mine.best[bestKey()] = { stars: r.stars, price: r.price, seconds: r.seconds }; keep(); }
      const row = (name, v) => html`<div><dt>${name}</dt><dd class="num">${v}</dd></div>`; hear(`${big}. ${r.stars} of 5.`);
      return html`<div class="closed" data-how="${job.done}"><p class="stamp">${big}</p><h2>${map.name}</h2><p class="soft">${more} ${was && better ? 'Your best here.' : ''}</p>${starsOf(r.stars)}<p class="big"><b class="num">${dollars(r.price)}</b><span>on your head at the end</span></p><dl class="tally">${row('Time', K.watch(r.seconds))}${row('Waves', `${job.done === 'out' ? job.waves : Math.max(0, job.wave - 1)} of ${job.waves}`)}${row('Put down', r.down)}${row('Head shots', r.heads)}${row('Thrown', r.thrown)}${row('With a blade', r.blades)}${row('Hits', r.shots ? `${r.hits} of ${r.shots}` : '0')}${row('Coins', r.coins)}</dl>${wire(9)}</div>
        <div class="row"><button class="btn gold" data-do="fresh">Take another</button><button class="btn" data-do="setup">Change place or weapons</button><button class="btn" data-do="leave">Leave</button></div>`;
    }
    function best() { const b = mine.best[bestKey()]; el('.best').innerHTML = b ? html`Your best here is <b class="num">${b.stars}</b> of 5 with <b class="num">${dollars(b.price)}</b> on your head, in ${K.inWords(b.seconds)}.`.s : ''; }
    /** The buttons only these pages have. */
    function click(x) {
      const { x: what, v } = x.dataset; if (!what) return false; if (what === 'map' && v !== mine.map) { mine.map = v; g.set = false; g.course = null; g.house?.close(); g.house = null; ready = null; turn = 0; fetchIt(v); } else if (what === 'level') mine.level = v; keep(); const s = el('.sheet'), top = s.scrollTop; sheet('ready'); s.scrollTop = top; $(`[data-x="${what}"][data-v="${v}"]`, box)?.focus({ preventScroll: true }); Film.wake(); return true;
    }
    
    /* ---------- once it is open ---------- */
    function begin() {
      for (const w of g.w) if (!w.blade) w.spare = spares(w.feed); const m = Maps.LIST.find(x => x.id === mine.map); title(map.name, `${dollars(job.price)}. ${LEVEL_WORDS.find(l => l[0] === mine.level)[1]}.`); put('room', map.name); put('say', m.place); noise('telex', { dur: 1.4 }); el('.heard').textContent = ''; shown = {}; sound(); g.shut = 1;
    }
    const room = () => { const [x, z] = g.at; const i = map.rooms.findIndex(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1); return Math.max(0, i); };
    const hinders = () => hinder ??= job && g.phase !== 'ready' ? { ...WELL, ...job.hinder() } : WELL;
    /** How dark it is where you stand, 0 to 1. */
    const dark = () => dimmed;
    /** Holding a bandage, throwing somebody, or falling: your hands are not free. */
    const busy = () => patching || !!thrown || job?.done === 'dead', lower = () => g.phase === 'ready' || job?.done === 'dead' ? 1 : job && job.t < 1.1 ? 1 - smooth(.35, 1.1, job.t) : patching ? smooth(0, .3, g.clock - patching) : thrown ? 1 - smooth(.45, .9, g.clock - thrown.at) : 0;

    /* ---------- your shots ---------- */
    /* what the last round was, for the hole it makes; what leaves your own gun, from fx.js; and the places where breath shows */
    let round = { ftlb: 360, n: 0 }, own = null; const COLD = new Set(['street', 'under']);
    function shoot(from, way, bullet, n) { const r = job.shoot(from, way, bullet, actors); round = { n, ftlb: (bullet.grains ?? 124) * (bullet.fps ?? 1100) ** 2 / 450240 }; if (fx) { if (n < 3) { fx.through(from, way, r.stop?.far ?? 200, round.ftlb); fx.passes(from, way, r.stop?.far ?? 200, round.ftlb); } } else if (n === 0 && r.stop?.at) noise('hit', { at: r.stop.at, on: r.stop.box?.is ?? 'stone', far: r.stop.far }); return r; }
    /** What a line from your eye meets, without firing. */
    const look = (from, way) => { const stop = job.meets(from, way, 400), most = stop?.far ?? 400, hits = []; for (const m of job.men) { if (m.down) continue; const a = actors[m.id], h = a && Bodies.shot(a, from, way, most); if (h) hits.push({ far: h.far, target: m.id }); } return { hits: hits.sort((a, b) => a.far - b.far), stop }; };
    const pane = e => { const p = map.panes.find(x => x.id === e.id); if (!p) return; if (e.broken) g.house.smash(p, e.at, e.way); else g.house.crack(p, e.at, e.way); noise(e.broken ? 'pane' : 'crack', { at: e.at, big: e.broken }); };
    /** What a hit does to somebody: cloth dust, a short dark mist, a push, and going down when that was enough. */
    function hit(h, dir, k, w) {
      const m = job.men.find(x => x.id === h.target), q = m ? null : guests.find(a => a.of.id === h.target), a = m ? actorOf(m) : q; if (!a) return { hold: false }; hits++; const push = h.jolt != null ? clamp(.45 + .92 * h.jolt, .6, 3.4) * (k < .5 && !h.down ? .4 : 1) : clamp(Math.sqrt(h.wound?.energy ?? 60) * .06, .5, 3.2) * k;
      if (h.down && !a.fell) { a.fell = true; Bodies.fall(a, { at: h.at, way: dir, push, solids: map.solids }); noise('groan', { at: h.at, high: a.look.build === 'woman' }); later(.55, () => noise('land', { at: h.at })); } else Bodies.jolt(a, h.at, dir, push);
      if (fx) fx.body(h.at, dir, { k, lined: h.lining, ftlb: round.ftlb, c: a.look.suit ?? a.look.gown }); else if (!calm.matches) { g.puffs.push({ at: h.at, way: dir.map(v => -v), when: g.clock, long: .55, size: .42 * k, seed: g.dice() * 9, show: h.lining ? .30 : .42, c: h.lining ? [.30, .29, .28] : [.10, .012, .014] }); g.bits.push({ at: h.at, way: dir.map(v => -v), when: g.clock, seed: g.dice(), pace: .35, c: h.lining ? [.5, .5, .52] : [.16, .02, .02], n: h.lining ? 9 : 7, glow: !!h.lining }); }
      noise('hit', { at: h.at, on: h.lining === 'plate' || h.lining === 'helmet' ? 'metal' : 'cloth', gain: clamp(.6 + .35 * (h.jolt ?? 1), .6, 1.3) }); const x = el('.tick'); x.className = 'tick'; void x.offsetWidth; x.style.setProperty('--k', clamp(.8 + .3 * (h.jolt ?? .7), .85, 1.7).toFixed(2)); x.className = `tick on${h.down ? ' down' : h.lining ? ' stopped' : ''}${h.zone?.name === 'head' ? ' head' : ''}`; return { hold: !!q };
    }
    /** After every pull of the trigger. */
    function fired(w) { tried++; own?.fired(w); noise('tail', { gun: w.kind, ftlb: w.rows?.[0]?.ftlb ?? 400, hush: w.hush }); loud = Math.max(loud, root.Traits.loud(w.hush, w.ftlb)); if (!w.hush && map.rooms[room()]?.echo > .5) noise('ring', { gain: .25 }); }
    function edge(w, dir) { const v = root.House.facing(g.look[0], g.look[1]), from = [g.eye[0], g.eye[1] - .9, g.eye[2]], r = job.strike(from, v.ahead, dir, w.edge ?? w.long, actors); for (const h of r?.hits ?? (r ? [r] : [])) hit(h, v.ahead, .6, w); if (r) { if (!calm.matches) rumble(.3, .6, 70); } }
    /** Something of yours or theirs in a wall. */
    function struck(at, way, stop, k) { if (!fx) return; const on = fx.impact(at, stop.face, { way, is: stop.box?.is ?? stop.box?.kind, ftlb: round.ftlb, few: k < .5 ? .34 : 1 }); if (round.n === 0) noise('hit', { at: on.at, on: on.on, far: stop.far, skips: on.skips, hard: clamp(round.ftlb / 1200) }); }
    /** The old magazine, or a wheel's empty cases, on their way to the floor. train.js says when its hands let go; if it doesn't, it is a third of a second into the reload. */
    function dropped(w) { if (!fx || w.feed.how === 'one' || w.let === g.reload?.at) return; w.let = g.reload?.at; own.dropped(w); }
    const feed = w => { if ((w.spare ?? 0) > 0) { later(.35, () => { if (g.reload && W() === w) dropped(w); }); return true; } tell('Nothing left for this one. Take a magazine from someone who fell.'); hear('No more magazines.'); return false; }, fed = (w, what) => { w.spare = drawn(w.feed, w.spare, what); }, spare = w => w.spare ?? 0;

    /* ---------- a moment ---------- */
    /** How fast time runs: slower while you focus. */
    function pace() { const on = job.you.slow && !job.done; g.focus = near(g.focus ?? 0, on ? 1 : 0, 9, .016); return on ? hinders().slow ?? .38 : 1; }
    function step(at, by, dt) { if (job.done === 'dead') return at; const to = job.step(at, by, me()); g.floor = near(g.floor ?? 0, ground(to[0], to[1]), 14, dt); return to; }
    function tick(dt) {
      hinder = null; const you = me(), list = job.tick(dt, you) ?? []; loud = 0; for (const e of list) happens(e); hinders();
      for (const m of job.men) if (!m.faded) Bodies.move(actorOf(m), job.pose(m, pulse), dt, ground); for (const a of guests) if (!a.of.gone) Bodies.move(a, job.pose(a.of, pulse), dt, ground); { const l = job.men.filter(m => m.down && !m.faded); if (l.length > 10) l[0].faded = true; }
      stride += g.pace * dt * (g.low ? 1.35 : 1); if (stride > 2.9 && g.pace > 1) { stride = 0; const at = [g.at[0], g.floor, g.at[1]], on = fx?.step([at[0] + Math.sin(g.yaw) * .8, at[1], at[2] + Math.cos(g.yaw) * .8], g.pace > 7, true) ?? job.floorKind(g.at[0], g.at[1]); noise('step', { at, on, run: g.pace > 7, gain: g.low ? .22 : .42, shoe: 'boot', wet: !!fx?.wet(at[0], at[2]) }); if (!g.low || g.dice() < .4) noise('gear', { hard: clamp(g.pace / 8), gain: g.low ? .5 : .9 }); }
      { const spun = Math.abs(g.yaw - faced) / Math.max(dt, .001); faced = g.yaw; if (spun > 7 && spun < 60 && g.clock - rustled > .5) { rustled = g.clock; noise('gear', { hard: clamp(spun / 22), gain: .7 }); } winded = clamp(winded + dt * (g.pace > 6.5 ? .13 : g.pace > 3 ? -.05 : -.11)); if (winded > .45 && g.clock > breathes && !job.done) { breathes = g.clock + mix(2.1, 1.25, winded); noise('breath', { hard: winded * .7, gain: .45 * winded }); } }
      for (const l of [flashes, tracers]) for (let i = l.length - 1; i >= 0; i--) if ((l[i].age += dt) > l[i].last) l.splice(i, 1); g.person.pulse = Math.max(g.person.pulse, 70 + 60 * (1 - job.you.health / 100));
      if (job.done && !over) { over = g.clock; if (job.done === 'dead') { fell = g.clock; g.wantAim = false; halt(); cue('boom', { gain: .5 }); noise('land', { at: here() }); g.over = g.clock + 2.8; box.classList.add('dying'); } else { if (how.slow !== 'off' && !calm.matches) { g.slow = 2.2; box.classList.add('slowmo'); cue('slow'); } later(1.1, () => { title('Contract closed', dollars(job.price)); noise('bell', { at: here() }); }); g.over = g.clock + 4.2; } }
      if (sound()) { din.ear({ at: g.eye, yaw: g.look[0], room: room(), hurt: 1 - job.you.health / 100, focus: g.focus ?? 0 }); if (g.clock - murmur > .5) { murmur = g.clock; din.crowd(guests.length ? guests.filter(a => !a.of.gone && a.of.act !== 'run' && a.of.act !== 'cower').length / guests.length : 0); } } if (map.id === 'club' && g.clock - tuned > .1) { tuned = g.clock; T.tune?.(root.Din?.duck(floorNear())); }
    }
    /** What everyone else just did. */
    function happens(e) {
      if (e.is === 'shot') {
        const m = job.men.find(x => x.id === e.by), way = e.to.map((v, i) => v - e.from[i]), far = Math.hypot(...way) || 1, dir = way.map(v => v / far); { const k = fx ? (e.hush ? .14 : 1) * ({ rifle: 1.5, shotgun: 1.6, smg: .9 }[e.gun] ?? 1) : 1; flashes.push({ at: e.from, c: [9 * k, 5.4 * k, 2.4 * k], age: 0, last: .06 }); } if (flashes.length > 4) flashes.shift(); if (g.dice() < .55) { tracers.push({ a: e.from, b: e.to, age: 0, last: .09 }); if (tracers.length > 8) tracers.shift(); }
        noise('shot', { at: e.from, gun: e.gun === 'quiet' ? 'pistol' : e.gun ?? 'pistol', hush: e.hush }); if (e.hit !== 'you' && e.near < 5) noise('whiz', { at: past(e), near: e.near }); if (e.hit !== 'you' && e.near < 9 && e.gun === 'rifle' && !e.hush) noise('crack', { at: past(e), near: e.near, gain: .7 });   /* a rifle's round is faster than sound, so its snap is there before the shot is */ if (fx) theirs(e, dir, far); else if (e.hit === 'wall') { mark(e.from, dir, { at: e.to, far, box: e.box, face: e.face ?? dir.map(v => -v) }, .8); noise('hit', { at: e.to, on: e.box?.is ?? 'stone' }); }
      } else if (e.is === 'hurt') {
        const a = Math.atan2(Math.sin(e.from - g.yaw), Math.cos(e.from - g.yaw)); blow(a, e.much); g.shake = g.clock; if (!calm.matches) { g.pitch += .012 * Math.min(2, e.much / 18); g.yaw += Math.sign(a || 1) * .014 * Math.min(2, e.much / 18); navigator.vibrate?.(60); rumble(.9, .6, 160); } noise('hit', { at: here(), on: 'cloth' }); if (e.much > 9) noise('groan', { at: here(), you: true });
      } else if (e.is === 'say') heard(e);
      else if (e.is === 'step') noise('step', { at: e.at, on: (fx && Math.hypot(e.at[0] - g.at[0], e.at[2] - g.at[1]) < 60 ? fx.step(e.at, e.run) : null) ?? e.on, run: e.run, shoe: shod(job.men.find(x => x.id === e.by)?.look), wet: !!fx?.wet(e.at[0], e.at[2]) });
      else if (e.is === 'loading') noise('reload', { at: e.at });
      else if (e.is === 'pane') pane(e);
      else if (e.is === 'dark') { lampsOut(); noise('lights', { at: here() }); hear('The lights are out.'); } else if (e.is === 'light') { lampsOut(); noise('lights', { at: here() }); hear('The lights are back.'); }
      else if (e.is === 'wave') { due = e.count; sawOne = g.clock; el('.call').className = 'call'; title(e.n === e.of ? 'The last of them' : `Wave ${e.n}`, `${dollars(job.price)} on your head`); noise('bell', { at: here(), far: true }); hear(`Wave ${e.n} of ${e.of}.`); }
      else if (e.is === 'last') title(e.name, e.say ?? 'They sent someone better');
      else if (e.is === 'clear') { tell('Quiet, for now. Bandage, reload, spend.', 4); hear('The wave is over.'); }
      else if (e.is === 'price') bump(); else if (e.is === 'coin') { cue('coin'); const w = e.mags ? W().blade ? g.w.find(x => !x.blade) : W() : null; if (w) { w.spare = spare(w) + e.mags * (w.feed.how === 'one' ? 6 : w.feed.rounds); cue('clack', { size: .3 }); } tell(`${e.n} coin${e.n > 1 ? 's' : ''}${w ? w.feed.how === 'one' ? ' and six shells' : ' and a magazine' : ''}`); rounds(); }
      else if (e.is === 'guest') { say('A guest was hit', e.fine ? `The house takes back ${e.fine} ${e.fine === 1 ? 'coin' : 'coins'}, and the price goes up.` : 'The price on your head goes up.', '', true); cue('thud', { far: .1 }); }
      else if (e.is === 'swing' || e.is === 'windup') { const m = job.men.find(x => x.id === e.by); if (m) noise(e.is === 'swing' ? 'swing' : 'blade', { at: [m.at[0], m.at[1] + 4, m.at[2]], gain: e.is === 'swing' ? 1 : .5 }); } else if (e.is === 'cut') { if (e.hit) noise('blade', { at: here() }); } else if (e.is === 'dazzled') tell('Your light is in their eyes'); else if (e.is === 'plate') { const m = job.men.find(x => x.id === e.id); noise('hit', { at: m ? [m.at[0], m.at[1] + 4, m.at[2]] : here(), on: 'metal', gain: .7 }); } else if (e.is === 'patch') { if (!e.on && patching) { patching = 0; dress(); } } else if (e.is === 'focus') { if (!e.on) cue('slow', { gain: .3 }); } else if (e.is === 'patched') { tell('Bandaged'); hear('Bandaged.'); patching = 0; dress(); } else if (e.is === 'panic') { const q = job.guests[0]; noise('panic', { at: q ? [q.at[0], q.at[1] + 5, q.at[2]] : here(), n: e.n }); }
      else if (e.is === 'glint') { flashes.push({ at: e.at, c: [5, 5.6, 6.4], age: 0, last: .3, glint: true }); if (flashes.length > 4) flashes.shift(); noise('clink', { at: e.at, gain: .35 }); const s = `A glint of glass, ${side(bearing(g.at, g.yaw, [e.at[0], e.at[2]]))}`; tell(s, 1.6); hear(`${s}.`); }
      else if (e.is === 'down') { due = Math.max(0, due - 1); const a = actors[e.id]; if (a && !a.fell) { a.fell = true; const over = e.by === 'thrown' ? [e.way[0] * 12, 5.5, e.way[2] * 12] : undefined; Bodies.fall(a, { at: e.at, way: e.way, push: 1, over, solids: map.solids }); later(over ? .62 : .5, () => noise('land', { at: e.at })); } }
    }
    /** The flash, the smoke, the case and the hole of somebody else's shot. */
    function theirs(e, dir, far) {
      const [ftlb, inches] = POWER[e.gun] ?? POWER.pistol, kind = e.gun === 'quiet' ? 'pistol' : e.gun ?? 'pistol', each = kind === 'shotgun' ? ftlb / 9 : ftlb; if (e.first !== false) { fx.flash(e.from, dir, { kind, inches, ftlb, hush: e.hush }); const right = [dir[2], 0, -dir[0]], l = Math.hypot(right[0], right[2]) || 1; if (kind !== 'shotgun' || g.dice() < .5) fx.eject(kind === 'rifle' ? [1.76, .378, 1] : kind === 'shotgun' ? [2.5, .8] : [.754, .39], kind, { at: e.from.map((v, i) => v - dir[i] * (kind === 'pistol' ? .5 : 1.4)), way: [right[0] / l * .9, .5, right[2] / l * .9], ahead: dir }); }
      fx.through(e.from, dir, far, each); fx.passes(e.from, dir, far, each); if (e.hit === 'wall') { const on = fx.impact(e.to, e.face ?? dir.map(v => -v), { way: dir, is: e.box?.is, ftlb: each, few: kind === 'shotgun' ? .34 : 1 }); if (e.first !== false) noise('hit', { at: on.at, on: on.on, skips: on.skips, hard: clamp(ftlb / 1200) }); }
    }
    /** Where a round went by you: the nearest its path came. */
    const past = e => { const d = e.to.map((v, i) => v - e.from[i]), l = d.reduce((s, v) => s + v * v, 0) || 1, t = clamp(g.eye.reduce((s, v, i) => s + (v - e.from[i]) * d[i], 0) / l); return e.from.map((v, i) => v + d[i] * t); };
    /** An arc at the edge of the picture, on the side a hit came from. */
    function blow(a, much) { const x = document.createElement('i'); x.style.rotate = `${(a * 180 / Math.PI).toFixed(0)}deg`; x.style.setProperty('--k', clamp(much / 34, .4, 1).toFixed(2)); x.dataset.a = a; el('.blows').append(x); blows.push({ a: a + g.yaw, x, until: g.clock + 1.6 }); if (blows.length > 5) blows.shift().x.remove(); }
    /** What somebody called out, with the side it came from. */
    /** Tells the picture which groups of lamps are out right now, so it goes dark and comes back with the rules. */
    const lampsOut = () => g.house.out?.(job.levels.map((l, i) => l < .06 ? i : -1).filter(i => i >= 0));
    function heard(e) { const m = job.men.find(x => x.id === e.by), l = el('.heard'), a = m ? bearing(g.at, g.yaw, [m.at[0], m.at[2]]) : 0, x = document.createElement('li'); x.dataset.side = side(a); x.textContent = e.what; l.append(x); if (m) Bodies.speak?.(actorOf(m), e.what); while (l.children.length > 3) l.firstChild.remove(); later(2.6, () => x.remove()); noise('click', { at: m ? [m.at[0], m.at[1] + 5, m.at[2]] : here() }); }
    const bump = () => { const x = el('.watch'); x.classList.remove('jump'); void x.offsetWidth; x.classList.add('jump'); };

    /* ---------- what you do ---------- */
    /** Bandaging: hold it, and stand still. */
    function patch(on) { if (!on) { if (patching) { patching = 0; job.patch(false); dress(); } return; } if (patching || !going()) return; if (!job.patch(true)) { const why = job.you.kits ? 'Nothing to bandage.' : 'No bandages left. The desk has more.'; tell(why); hear(why); return; } patching = g.clock || .001; g.wantAim = false; g.reload = null; noise('reload', { at: here(), gain: .4 }); tell('Bandaging', 2.7); hear('Bandaging.'); dress(); }
    /** Throws whoever is close enough, or puts out the lights at a breaker box beside you. */
    function throwIt() { if (!going() || thrown) return; const id = job.grab(me()); if (id == null) { if (job.press(me())) cue('clack', { size: .8 }); else tell('Nobody close enough.'); return; } const m = job.men.find(x => x.id === id), r = job.throwDown(id, me()); if (r === false) return; thrown = { at: g.clock, id, yaw: g.yaw }; later(.5, () => { thrown = null; }); noise('throw', { at: [m.at[0], m.at[1] + 3, m.at[2]] }); g.spin = .5 * (g.dice() < .5 ? -1 : 1); g.shake = g.clock; rumble(.8, .8, 180); hear('Thrown.'); }
    function focus(on) { if (!going()) return; const want = on ?? !job.you.slow, now = job.focus(want); if (want && !now) { tell('No focus yet. Hits that count fill it.'); return; } if (now) { cue('slow'); hear('Focus.'); } }
    const wares = () => { const l = job.shop(); return WARES.map(x => ({ ...x, ...l.find(s => s.id === x.id), name: x.name, icon: ICONS[x.id] })); };
    function buy(i) { const x = wares()[i]; if (!x) return; if (!job.buy(x.id)) { const why = job.coins < x.cost ? 'Not enough coins.' : !job.atDesk() ? 'You have to be at the desk.' : x.id === 'lining' ? 'Your lining is as good as new.' : 'The lights are out already.'; tell(why); hear(why); cue('clack', { size: .2 }); return; } noise('bell', { at: here() }); cue('coin'); if (x.id === 'magazines') for (const w of g.w) if (!w.blade) w.spare = (w.spare ?? 0) + (w.feed.how === 'one' ? 12 : w.feed.rounds * 2); tell(`${x.name}. ${x.say}`, 2.6); hear(`${x.name}.`); rounds(); dress(); }
    /** The desk's wheel, if you stand at the desk. From anywhere else, which way it is. */
    function desk(hold) { if (g.wheel) { api.wheel(false, false); return; } if (!going()) return; if (job.atDesk()) { api.wheel(true, hold, 'desk'); return; } const [x, , z] = map.desk.at, s = `The desk is ${Math.round(Math.hypot(x - g.at[0], z - g.at[1]) / 5) * 5} feet away, ${side(bearing(g.at, g.yaw, [x, z]))}`; tell(s, 2.6); hear(`${s}.`); }
    const DO = { patch: () => patch(!patching), throw: throwIt, focus: () => focus(), desk: () => desk(false) };
    const ONCE = { KeyH: () => patch(true), KeyG: throwIt, KeyC: () => focus(), KeyB: () => desk(true) }, up = code => { if (code === 'KeyH') patch(false); };
    /** A controller's extra buttons: hold Circle to bandage, or tap it by somebody to throw them; press the left stick for focus, and Share for the desk. */
    let held = 0; function pad({ on, was, hit: press }) { if (press(10)) focus(); if (press(8)) DO.desk(); if (press(1) && job.grab(me()) != null) { throwIt(); held = -1; return true; } if (on[1] && !was[1]) held = g.real; if (on[1] && held > 0 && g.real - held > .28 && !patching) patch(true); if (!on[1] && was[1]) { if (patching) patch(false); else if (held > 0 && g.real - held <= .28) DO.magsTap?.(); held = 0; } return false; }
    const takes = () => true; DO.magsTap = () => (g.list ? api.mags?.(1) : api.mags?.(0));
    /** The extra keys worth showing now. */
    const keys = (k, P) => { const y = job?.you; if (!y || g.phase === 'ready') return ''; return html`${y.kits && y.health < 88 ? k(P ? `Hold ${P.b}` : 'Hold H', 'bandage') : ''}${(y.focus ?? 0) > .25 ? k(P ? 'L3' : 'C', 'focus') : ''}${job.coins && job.atDesk() ? k(P ? P.kind === 'PlayStation' ? 'Share' : 'View' : 'B', 'the desk') : ''}`; };

    /* ---------- what is on the screen ---------- */
    const set = (key, v, f) => { if (shown[key] !== v) { shown[key] = v; f(v); } };
    /** The breaker box you could reach now, if its lights are on. */
    const atBreaker = () => (map.breakers ?? []).some(b => Math.hypot(b.at[0] - g.at[0], b.at[2] - g.at[1]) < 4 && b.groups.some(k => job.levels[k] > .06));
    function dressed() { if (!job) return; const y = job.you ?? {}, by = job.grab(me()) != null || atBreaker(); el('.t-patch').hidden = !(y.kits && y.health < 88); el('.t-mind').hidden = !((y.focus ?? 0) > .25); el('.t-throw').hidden = !by; el('.t-desk').hidden = !(job.coins && job.atDesk()); }
    function told() {
      const y = job.you, q = Math.ceil(y.health); set('price', job.price, v => put('clock', dollars(v))); set('left', job.done === 'out' ? 'Closed' : job.calm > 0 ? `Quiet for ${Math.ceil(job.calm)} s` : `Wave ${job.wave} of ${job.waves}, ${due} left`, v => put('par', v));
      set('health', q, v => { const bars = $$('.life i', box); bars.forEach((x, i) => x.style.setProperty('--on', clamp((v - i * 25) / 25).toFixed(2))); el('.life').setAttribute('aria-label', `Health ${v}`); el('.vital').classList.toggle('low', v <= 25); }); set('lining', Math.round((y.lining ?? 0) / 5), v => { $('.lined i', box).style.scale = `${v / 20} 1`; }); set('kits', y.kits, v => { $('.kits b', box).textContent = v; }); set('coins', job.coins, v => { $('.purse b', box).textContent = v; }); set('focus', Math.round((y.focus ?? 0) * 40), v => { $('.mind i', box).style.scale = `${v / 40} 1`; });
      set('state', [y.bleed > 0 ? 'Bleeding' : '', y.leg > .3 ? 'Leg hit' : '', y.arm > .3 ? 'Arm hit' : ''].filter(Boolean).join(', '), v => { el('.state').textContent = v; if (v) hear(v); });
      const by = job.grab(me()), box1 = by == null && atBreaker(), offer = job.done ? null : by != null ? [g.touch ? 'Throw' : `${g.padded?.b ?? 'G'} to throw`] : box1 ? [g.touch ? 'Lights out' : `${g.padded?.b ?? 'G'} for lights out`] : y.bleed > 0 && y.kits && !patching ? [g.touch ? 'Hold the bandage' : `Hold ${g.padded?.b ?? 'H'} to bandage`] : job.coins && job.atDesk() ? [g.touch ? 'The desk' : `${g.padded ? g.padded.kind === 'PlayStation' ? 'Share' : 'View' : 'B'} for the desk`] : null; set('offer', offer?.[0] ?? '', v => { const x = el('.offer'); x.hidden = !v; x.textContent = v; }); set('flag', [by != null || box1, y.kits && y.health < 88, (y.focus ?? 0) > .25, !!job.coins && job.atDesk()].join(), () => dress());
      for (let i = blows.length - 1; i >= 0; i--) { const b = blows[i]; if (g.clock > b.until) { b.x.remove(); blows.splice(i, 1); } else b.x.style.rotate = `${((b.a - g.yaw) * 180 / Math.PI).toFixed(0)}deg`; }
      point();
    }
    /** Points to the nearest one left when nobody has been in view for a while. */
    function point() { const x = el('.where'), seen1 = g.viewing?.length; if (seen1) sawOne = g.clock; let to = null; if (going()) { if (job.calm > 0) { if (job.drops.length) { const o = [...job.drops].sort((a, b) => Math.hypot(a.at[0] - g.at[0], a.at[2] - g.at[1]) - Math.hypot(b.at[0] - g.at[0], b.at[2] - g.at[1]))[0]; to = { at: o.at, say: 'Coins' }; } else if (job.coins && !job.atDesk()) to = { at: map.desk.at, say: 'The desk' }; } else if (g.clock - sawOne > 7) { const m = job.men.filter(m => !m.down).sort((a, b) => Math.hypot(a.at[0] - g.at[0], a.at[2] - g.at[1]) - Math.hypot(b.at[0] - g.at[0], b.at[2] - g.at[1]))[0]; if (m) to = { at: m.at, say: `One of them, ${Math.round(Math.hypot(m.at[0] - g.at[0], m.at[2] - g.at[1]) / 5) * 5} ft` }; } } if (!to) { x.hidden = true; return; } const a = bearing(g.at, g.yaw, [to.at[0], to.at[2] ?? to.at[1]]), seen = Math.abs(a) < Math.atan(cv.clientWidth / cv.clientHeight / (g.F ?? 1.35)) * .8; x.hidden = seen; if (!seen) { x.dataset.side = a > 0 ? 'right' : 'left'; const s = $('span', x); if (s.textContent !== to.say) s.textContent = to.say; } }

    /* ---------- the picture ---------- */
    let ready = null, turn = 0, tuned = -9, faced = 0, rustled = -9, winded = 0, breathes = 0, murmur = -9, pulse = 0;
    /** How much of the club's music reaches you, 0 to 1: all of it on the dance floor, and less through every room between. */
    function floorNear() { const f = map.floor ?? map.rooms.find(r => /floor/i.test(r.name)) ?? map.rooms[0], dx = Math.max(f.x0 - g.at[0], 0, g.at[0] - f.x1), dz = Math.max(f.z0 - g.at[1], 0, g.at[1] - f.z1); return clamp(1 - Math.hypot(dx, dz) / 34); }
    const ask = () => { if (!got || got !== mine.map) fetchIt(mine.map); const all = [Stage.ask(), People.ask(), root.Fx?.ask?.() ?? true]; return got === mine.map && all.every(Boolean); };
    /** Draws the place once from everywhere behind the first page, so nothing is new to the graphics chip later. Gives a number above n while there is more to do. */
    const rehearse = (w, h, f, n) => { if (!ready) { if (g.house.rehearse?.(cv, f, turn++) === false && turn < 60) return n + 1; ready = n; if (fx) fx.warm = false; } return ready; };
    const views = () => map.views ?? [{ at: [map.start.x, Maps.floorAt(map, map.start.x, map.start.z) + 5.4, map.start.z], yaw: map.start.yaw, pitch: 0 }];
    function menu(dt, still) { orbit += still ? 0 : dt; const list = views(), v = list[Math.floor(orbit / 11) % list.length], u = orbit % 11 / 11; g.at = [v.at[0], v.at[2]]; g.floor = v.at[1] - C.EYES; g.yaw = v.yaw + (still ? 0 : (u - .5) * .34); g.pitch = v.pitch ?? 0; g.shut = still ? 0 : Math.max(0, 1 - Math.min(u, 1 - u) * 14); if (job) for (const a of guests) { a.of.since += dt; Bodies.move(a, job.pose(a.of, pulse), dt, ground); } }
    let midY = 0;       // how far down the screen the point of aim is, in percent: a phone held upright raises the sight, and the mark for a hit goes with it
    function picture(f, { run, still }) {
      const mid = +((1 - (f.c?.[1] ?? 0)) * 50).toFixed(1); if (mid !== midY) { midY = mid; el('.tick').style.top = `${mid}%`; }
      const beat = pulse = f.beat ?? 0, y = job.you, H = hinders(), dead = job.done === 'dead' ? smooth(0, 1.3, g.clock - fell) : 0; map.groups.forEach((q, i) => { const now = (still ? 1 : LEVELS[map.fires?.some(x => x.g === i) ? 'fire' : q.how]?.(g.clock, beat) ?? 1) * job.levels[i]; levels[i] = near(levels[i], now, job.levels[i] > .5 ? 14 : 22, .016); }); f.levels = [...levels];
      f.people = [...Object.values(actors).filter(a => a.set && !a.of.faded), ...guests.filter(a => a.set && !a.of.gone)]; f.flashes = flashes.map(x => ({ at: x.at, c: x.c.map(v => v * (1 - x.age / x.last)), bare: !!fx && !x.glint })); f.tracers = tracers; f.coins = job.drops.map(o => ({ at: o.at, spin: g.clock * 2 + o.id })); f.beams = job.men.filter(m => m.lamp && !m.down).slice(0, 3).map(m => { const a = actors[m.id], z = a?.set ? Bodies.muzzle(a) : null; return z ? { at: z.at, dir: z.way, c: [2.6, 2.5, 2.3] } : null; }).filter(Boolean);
      f.hurt = { red: run || job.done ? H.red : 0, drain: (H.drain ?? 0) + dead * .3, blur: H.blur + dead * .8, heart: still ? 0 : H.heart, from: blows.map(b => ({ a: b.a - g.yaw, k: .30 * clamp((b.until - g.clock) / 1.6) ** 1.5 })) }; f.focus = still ? 0 : g.focus ?? 0; f.look = g.phase === 'ready' ? 'menu' : null; f.house = map.id;
      if (fx) { f.sway = still ? [] : fx.sway(f.t, movers(), f.eye); f.marks = f.bits = f.puffs = []; f.fx = fx.frame(f, { late: own.late, busy: !!g.reload || !!g.swap, heads: still ? [] : heads(f) }); }
      const l = g.house.light?.(g.eye), bright = l ? l.c[0] * .3 + l.c[1] * .5 + l.c[2] * .2 : .3; dimmed = near(dimmed, 1 - smooth(.004, .09, bright), 4, .016); if (dead) { f.eye = [f.eye[0], mix(f.eye[1], g.floor + .75, dead), f.eye[2]]; f.roll += dead * 1.05; f.pitch += dead * .16; f.shut = Math.max(f.shut, smooth(1.6, 2.8, g.clock - fell)); }
      if (H.heart > .3 && !still) { wasHeart += .016 * (1 + H.heart); if (wasHeart > .86) { wasHeart = 0; noise('heart', { at: here(), gain: H.heart }); } }
    }
    /** Everybody who could brush past something, you first. */
    const movers = () => { const l = [{ of: g, x: g.at[0], z: g.at[1], low: g.floor ?? 0 }]; for (const m of job.men) if (!m.down && !m.faded) l.push({ of: m, x: m.at[0], z: m.at[2], low: m.at[1] }); for (const q of job.guests) if (!q.gone) l.push({ of: q, x: q.at[0], z: q.at[2], low: q.at[1] }); return l; };
    /** Whose breath shows in the cold: yours, and that of anybody near. */
    function heads(f) { if (!COLD.has(map.id)) return []; const v = root.House.facing(f.yaw, f.pitch), l = [{ of: g, at: f.eye.map((x, i) => x + v.ahead[i] * .45 - v.up[i] * .42), way: v.ahead, hard: clamp(g.pace / 9), seed: 0 }]; for (const a of [...Object.values(actors), ...guests]) { const at = a.P?.[4], r = a.R?.[4]; if (!a.set || a.fell || !at || !r || a.of.gone || Math.hypot(at[0] - f.eye[0], at[2] - f.eye[2]) > 30) continue; const way = r.slice(6), up = r.slice(3, 6); l.push({ of: a, at: at.map((x, i) => x + way[i] * .29 + up[i] * .12), way, hard: clamp((a.of.speed ?? 0) / 9), seed: (a.look.seed ?? 1) % 9 }); } return l; }
    const viewing = () => job.inView(g.eye);
    fetchIt(mine.map);
    return { begins: 'Open the contract', lay, begin, room, dark, busy, lower, hinder: hinders, shoot, look, hit, fired, edge, struck, dropped, get brass() { return !!fx; }, feed, fed, spare, pace, step, tick, tell: told, sheet: pageOf, best, click, keys, dress: dressed, DO, ONCE, up, pad, takes, wares, buy, ask, rehearse, menu, picture, viewing, may: () => got === mine.map,
      maneuver: (id, _, state) => job.maneuver(id, state), leanRoom: (_, at, yaw, side) => job.leanRoom(at, yaw, side, g.low), route: (_, at, i, reach) => { const q = job.route(me(), reach); return { ...q, man: job.men.find(m => m.id === q.target) ?? null }; }, run: () => 7.4,
      close() { fx = own = g.fx = null; din?.stop?.(); T.tune?.(null); box.classList.remove('dying'); } };
  }
  Train.places.contract = { name: 'Play the Game Contracts', css: 'hunt', hud, open };
})(globalThis);
