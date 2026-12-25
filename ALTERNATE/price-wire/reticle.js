// What each sight shows when you look through it, drawn to the maker's published sizes.
// The first half is plain math, checked by test/reticle.test.mjs. shot.js lays the picture over the target, and the page shows the same one next to the part.
//
// Sizes are in the sight's own unit, 'mil' or 'moa', measured from the aiming point: x to the right, y up.
// plane: 'ffp' if the marks grow with the zoom, so they always read true, or 'sfp' if they stay the same size and only read true at one power (at). Dots and holographic sights have neither.
// parts, each a list that starts with its kind:
//   ['dot', x, y, across]                     a dot
//   ['ring', across, thick, from, to]         a ring round the middle, or the piece of one between two angles in degrees, counted from the right and up
//   ['line', x0, y0, x1, y1, thick]
//   ['shape', [x, y], [x, y], ...]            a filled shape
//   ['marks', 'x' or 'y', from, to, step, long, thick, { skip, side, at }]   short lines across one arm. skip: leave out every one that falls on a multiple of this. side: 1 or -1 for only one side of the arm. at: how far off the middle the arm runs
//   ['words', x, y, tall, text]
// A part whose list starts with '*' after its kind, such as 'dot*', lights up. Holographic sights and red dots are nothing but light.
(function (root) {
  const MOA = .290888, TAU = Math.PI * 2;                                                  // one minute of angle in mils
  const DATA = root.RETICLES ?? (typeof require === 'function' ? require('./reticles.js') : { patterns: {}, sights: {} });
  const all = () => root.RETICLES ?? DATA;

  /** The patterns a sight offers, the one it is usually sold on first. Empty for a sight nobody has measured. */
  const of = sku => (all().sights[sku] ?? []).map(k => ({ key: k, ...all().patterns[k] })).filter(r => r.parts);

  /** For a sight nobody has measured: a dot of its size, or a plain cross. */
  const plain = sight => sight.is === 'scope' ? { name: 'Plain cross', unit: 'mil', plane: 'ffp', parts: [['line', -30, 0, -.2, 0, .03], ['line', .2, 0, 30, 0, .03], ['line', 0, -30, 0, -.2, .03], ['line', 0, .2, 0, 30, .03], ['dot*', 0, 0, .05]] }
    : { name: `${sight.moa ?? 2} MOA dot`, unit: 'moa', glow: true, parts: [['dot', 0, 0, sight.moa ?? 2]] };

  /** One pattern as plain shapes in mils: { k: 'l' line, 'd' dot, 'a' ring, 'p' filled shape, 't' words, lit, ... }. fine: how far apart its marks are, for leaving them out when they would run together. */
  function shapes(r) {
    const u = r.unit === 'moa' ? MOA : 1, out = [];
    for (const [name, ...v] of r.parts) {
      const kind = name.replace('*', ''), lit = r.glow || name.endsWith('*');
      if (kind === 'dot') out.push({ k: 'd', x: v[0] * u, y: v[1] * u, r: v[2] * u / 2, lit });
      else if (kind === 'ring') out.push({ k: 'a', r: v[0] * u / 2, w: v[1] * u, a0: (v[2] ?? 0) * TAU / 360, a1: (v[3] ?? 360) * TAU / 360, lit });
      else if (kind === 'line') out.push({ k: 'l', x0: v[0] * u, y0: v[1] * u, x1: v[2] * u, y1: v[3] * u, w: v[4] * u, lit });
      else if (kind === 'shape') out.push({ k: 'p', p: v.map(([x, y]) => [x * u, y * u]), lit });
      else if (kind === 'words') out.push({ k: 't', x: v[0] * u, y: v[1] * u, h: v[2] * u, say: String(v[3]), lit });
      else if (kind === 'marks') {
        const [axis, from, to, step, long, w, { skip = 0, side = 0, at = 0 } = {}] = v, n = Math.round((to - from) / step), a = side > 0 ? 0 : -long / 2, z = side < 0 ? 0 : long / 2, [lo, hi] = side ? side > 0 ? [0, long] : [-long, 0] : [a, z];
        for (let i = 0; i <= n; i++) { const s = from + i * step; if (skip && Math.abs(s / skip - Math.round(s / skip)) < 1e-6) continue; const p = axis === 'x' ? [s, at + lo, s, at + hi] : [at + lo, s, at + hi, s]; out.push({ k: 'l', x0: p[0] * u, y0: p[1] * u, x1: p[2] * u, y1: p[3] * u, w: w * u, lit, fine: step * u }); }
      } else throw new Error(`Unknown reticle part: ${name}`);
    }
    return out;
  }
  /** How far from the middle a pattern reaches, in mils. */
  const reach = list => Math.max(0, ...list.map(s => s.k === 'd' ? Math.hypot(s.x, s.y) + s.r : s.k === 'a' ? s.r + s.w / 2 : s.k === 'l' ? Math.max(Math.hypot(s.x0, s.y0), Math.hypot(s.x1, s.y1)) + s.w / 2 : s.k === 'p' ? Math.max(...s.p.map(q => Math.hypot(...q))) : Math.hypot(s.x, s.y) + s.h));
  /** Pixels between marks at which they start to show, and where they are plain to see. */
  const CLEAR = [3.2, 6.5];
  const clear = gap => Math.min(1, Math.max(0, (gap - CLEAR[0]) / (CLEAR[1] - CLEAR[0])));

  /**
   * Paints it on a square canvas, black where there is nothing: red for the dark marks, green for what lights up, blue for the glow around a lit dot. k: pixels to a mil. The middle of the canvas is the aiming point.
   * Nothing gets thinner than about a pixel, as fine as an eye can see it, and marks too close together to tell apart are left out.
   * faint: what would be thinner than that gets paler for it. So the fine tree of a scope turned down low is a tint and not a block. The dot in the middle and the arms of the cross stay plain enough to aim with.
   */
  function paint(g, list, n, k, { glow = false, faint = false } = {}) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'lighter'; g.translate(n / 2, n / 2); g.lineCap = 'butt';
    const pale = (size, least, power, floor) => faint && size < least ? Math.max(floor, (size / least) ** power) : 1, thin = glow ? 1.7 : 1.25, X = v => v * k, Y = v => -v * k;
    if (glow) for (const s of list) if (s.k === 'd') {                                    // blue: the light that spills around a lit dot, so it stands out on any background as a real one does
      const r = Math.max(s.r * k, 1.6), R = Math.max(r * 2.6, 9), a = g.createRadialGradient(X(s.x), Y(s.y), r * .6, X(s.x), Y(s.y), R); a.addColorStop(0, 'rgb(0 0 255)'); a.addColorStop(.3, 'rgb(0 0 120)'); a.addColorStop(.6, 'rgb(0 0 36)'); a.addColorStop(1, 'rgb(0 0 0)');
      g.fillStyle = a; g.beginPath(); g.arc(X(s.x), Y(s.y), R, 0, TAU); g.fill();
    }
    for (const s of list) {
      const show = s.fine ? clear(s.fine * k) : 1; if (show <= 0 || (s.k === 't' && s.h * k < 6)) continue;
      for (const c of glow ? ['#0f0'] : s.lit ? ['#f00', '#0f0'] : ['#f00']) {
        const arm = s.k === 'l' && !s.fine && Math.hypot(s.x1 - s.x0, s.y1 - s.y0) > 2, mid = s.k === 'd' && !s.x && !s.y; g.globalAlpha = show * (s.k === 'd' ? mid ? 1 : pale(s.r * k, .8, 1.3, .05) : s.k === 'l' || s.k === 'a' ? pale(s.w * k, thin, .75, arm ? .6 : .12) : 1); g.strokeStyle = g.fillStyle = c; g.beginPath();
        if (s.k === 'd') { g.arc(X(s.x), Y(s.y), Math.max(s.r * k, glow ? 1.6 : faint && !mid ? .8 : 1.15), 0, TAU); g.fill(); }
        else if (s.k === 'a') { g.lineWidth = Math.max(s.w * k, thin); g.arc(0, 0, s.r * k, -s.a1, -s.a0); g.stroke(); }
        else if (s.k === 'l') { g.lineWidth = Math.max(s.w * k, thin); g.moveTo(X(s.x0), Y(s.y0)); g.lineTo(X(s.x1), Y(s.y1)); g.stroke(); }
        else if (s.k === 'p') { s.p.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.closePath(); g.fill(); }
        else { g.font = `500 ${(s.h * k * 1.36).toFixed(1)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.say, X(s.x), Y(s.y)); }
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  /** The same as a small picture for the page: what you see through the sight. view: how far from the middle it shows, in mils. */
  function svg(r, { size = 200, view } = {}) {
    const list = shapes(r), far = view ?? r.view ?? Math.min(reach(list) * 1.12, 14), k = size / 2 / far, n = v => +v.toFixed(2), least = r.glow ? 1.5 : .8, out = [];
    for (const s of list) {
      const show = s.fine ? clear(s.fine * k * 1.6) : 1; if (show <= 0 || (s.k === 't' && s.h * k < 5)) continue; const c = s.lit ? 'lit' : 'ink', o = show < 1 ? ` opacity="${n(show)}"` : '';
      if (s.k === 'd') out.push(`<circle class="${c}" cx="${n(s.x * k)}" cy="${n(-s.y * k)}" r="${n(Math.max(s.r * k, least))}"/>`);
      else if (s.k === 'a') { const w = n(Math.max(s.w * k, least)), full = s.a1 - s.a0 > TAU - .001, p = a => `${n(Math.cos(a) * s.r * k)} ${n(-Math.sin(a) * s.r * k)}`; out.push(full ? `<circle class="${c} ring" r="${n(s.r * k)}" stroke-width="${w}"/>` : `<path class="${c} ring" d="M${p(s.a0)}A${n(s.r * k)} ${n(s.r * k)} 0 ${s.a1 - s.a0 > Math.PI ? 1 : 0} 0 ${p(s.a1)}" stroke-width="${w}"/>`); }
      else if (s.k === 'l') out.push(`<path class="${c} ring" d="M${n(s.x0 * k)} ${n(-s.y0 * k)}L${n(s.x1 * k)} ${n(-s.y1 * k)}" stroke-width="${n(Math.max(s.w * k, least * .8))}"${o}/>`);
      else if (s.k === 'p') out.push(`<path class="${c}" d="M${s.p.map(q => `${n(q[0] * k)} ${n(-q[1] * k)}`).join('L')}Z"/>`);
      else out.push(`<text class="${c}" x="${n(s.x * k)}" y="${n(-s.y * k)}" font-size="${n(s.h * k * 1.36)}">${s.say}</text>`);
    }
    const h = size / 2; return `<svg class="reticle ${r.glow ? 'glow' : 'etched'} ${r.colour ?? 'red'}" viewBox="${-h} ${-h} ${size} ${size}" role="img" aria-label="${String(r.name).replace(/"/g, '')} reticle"><circle class="lens" r="${h - 1}"/>${out.join('')}</svg>`;
  }

  const Reticle = { MOA, of, plain, shapes, reach, paint, svg, clear }; if (typeof module === 'object') module.exports = Reticle; root.Reticle = Reticle;
})(globalThis);
