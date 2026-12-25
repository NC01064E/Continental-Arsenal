// Pieces the chosen parts together into a side view of the finished build, to scale.
// Shapes come from shapes.js (traced from the product photos). Barrels, rails and a few parts no store shows
// from the side are drawn here from their published sizes. Shared by the page (as a plain script) and the tests.
//
// Units are hundredths of an inch. x = 0 is the front face of the receiver, where the barrel seats, and the muzzle is
// to the right. y = 0 is the centre of the bore, and down is positive.
(function (root) {
  const SHAPES = root.PART_SHAPES;
  const shapeOf = key => SHAPES[key] ?? root.ARM_SHAPES?.[key] ?? root.SWORD_ART?.[key];   // parts, then complete guns, knives and swords
  const n = v => Math.round(v);
  const has = (p, re) => re.test(p.name);

  /* ---------- small drawing kit: every piece returns { svg, box } ---------- */
  const boxes = {};
  function boxOf(key) {
    const art = root.KNIFE_ART?.[key];
    if (art) return [0, art.top, art.width, art.bottom];
    if (boxes[key]) return boxes[key];
    if (root.SWORD_ART?.[key]) { const [w, top, low] = Object.values(root.ARM_SPOTS).find(s => s.shape === key).size; return boxes[key] = [0, top, w, low]; }
    const v = shapeOf(key)[0].split('z')[0].match(/-?\d+/g).map(Number); let [x, y] = v, b = [x, y, x, y];
    for (let i = 2; i < v.length; i += 2) { x += v[i]; y += v[i + 1]; b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }
    return boxes[key] = b;
  }
  const join = list => list.filter(Boolean).reduce((a, c) => ({ svg: a.svg + c.svg, box: a.box ? [Math.min(a.box[0], c.box[0]), Math.min(a.box[1], c.box[1]), Math.max(a.box[2], c.box[2]), Math.max(a.box[3], c.box[3])] : c.box }), { svg: '', box: null });
  /** Where a receiver's front face is. Ahead of it is only the threaded collar for the barrel nut, which the handguard covers. */
  function faceOf(key, rail, fallback) {
    if (!SHAPES[key]) return fallback;
    const v = SHAPES[key][0].split('z')[0].match(/-?\d+/g).map(Number); let x = v[0], y = v[1], face = -Infinity;
    for (let i = 2; i <= v.length; i += 2) { if (y < rail + 25) face = Math.max(face, x); x += v[i]; y += v[i + 1]; }
    return Math.abs(face - fallback) < 40 ? face : fallback;
  }
  /** A traced part, moved so its joint sits at x, y. */
  function trace(key, x, y, { sx = 1, sy = 1, clip } = {}) {
    if (!shapeOf(key)) return null;   // nobody has traced this part yet
    const b = boxOf(key);
    return { svg: `<use href="#s-${key}" transform="translate(${n(x)} ${n(y)})${sx !== 1 || sy !== 1 ? ` scale(${sx.toFixed(3)} ${sy.toFixed(3)})` : ''}"${clip ? ` clip-path="url(#${clip})"` : ''}/>`,
      box: [x + Math.min(b[0] * sx, b[2] * sx), y + b[1] * sy, x + Math.max(b[0] * sx, b[2] * sx), y + b[3] * sy] };
  }
  /** A thick recoil pad, shaped to the back edge of the stock it screws onto. */
  function buttPad(key, x) {
    const v = (SHAPES[key] ?? SHAPES['MAG626-BLK'])[0].split('z')[0].match(/-?\d+/g).map(Number), pts = [[v[0], v[1]]];
    for (let i = 2; i < v.length; i += 2) pts.push([pts.at(-1)[0] + v[i], pts.at(-1)[1] + v[i + 1]]);
    const back = y => Math.min(...pts.flatMap((a, i) => { const b = pts[(i + 1) % pts.length]; return (a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1] ? [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])] : []; }));
    const top = Math.min(...pts.map(p => p[1])) + 6, low = Math.max(...pts.map(p => p[1])) - 8, ys = Array.from({ length: 9 }, (_, i) => top + (low - top) * i / 8), edge = ys.map(y => [x + back(y), y]);
    const vents = ys.slice(1, -1).map((y, i) => rect(edge[i + 1][0] - PAD + 20, y - 9, 18, 18, 'd', 4));
    return join([poly([...edge.map(([a, y], i) => [a - PAD + (i === 0 || i === 8 ? 10 : 0), y]), ...edge.map(([a, y]) => [a + 26, y]).reverse()]), ...vents]);
  }
  const pathOf = pts => 'M' + pts.map(p => `${n(p[0])} ${n(p[1])}`).join('L') + 'z';
  const boundsOf = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
  const poly = (pts, cls = 'b') => ({ svg: `<path class="${cls}" d="${pathOf(pts)}"/>`, box: boundsOf(pts) });
  const rect = (x, y, w, h, cls = 'b', r = 0) => ({ svg: `<rect class="${cls}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${n(r)}"` : ''}/>`, box: [x, y, x + w, y + h] });
  const line = (pts, cls) => ({ svg: `<path class="${cls}" d="M${pts.map(p => `${n(p[0])} ${n(p[1])}`).join('L')}"/>`, box: boundsOf(pts) });
  /** A round part from its profile: [x, radius] pairs, rear to front. rings are the x of machined lines. */
  function turned(prof, { y = 0, rings = [], cls = 'b' } = {}) {
    const edge = (f, sgn = 1) => prof.map(([x, r]) => [x, y + sgn * r * f]), band = (a, b) => [...edge(a), ...edge(b).reverse()];
    const body = poly([...edge(-1), ...edge(1).reverse()], cls);
    const rAt = x => { for (let i = 1; i < prof.length; i++) if (x <= prof[i][0]) { const [[a, p], [b, q]] = [prof[i - 1], prof[i]]; return b === a ? Math.min(p, q) : p + (q - p) * (x - a) / (b - a); } return prof.at(-1)[1]; };
    return { svg: body.svg + poly(band(-.8, -.1), 'm').svg + poly(band(-.62, -.34), 'h').svg + rings.map(x => { const r = rAt(x) - 1; return `<path class="k" d="M${n(x)} ${n(y - r)}V${n(y + r)}"/>`; }).join(''), box: body.box };
  }

  /* ---------- parts drawn from their sizes ---------- */
  const PITCH = 39.4;   // one Picatinny slot every 0.394"
  const teeth = (x0, x1, top) => { const pts = []; for (let x = x0 + 8; x + 21 < x1 - 4; x += PITCH) pts.push([x, top], [x + 3, top + 12], [x + 18, top + 12], [x + 21, top]); return [[x0, top], ...pts, [x1, top]]; };
  const RAILS = {   // h: height. rows: [distance down as a share of the height, slot height, open to the barrel]
    GEIS: { h: 210, rows: [[.385, 17, 1], [.62, 17, 1]], clamp: 1, nose: 4, first: 262 },
    BCM: { h: 198, rows: [[.37, 7, 0], [.61, 26, 1], [.86, 8, 0]], nose: 34, first: 275, holes: 1 },
    MI: { h: 219, rows: [[.3, 17, 1], [.55, 15, 1], [.8, 17, 1]], clamp: 1, nose: 40, first: 205, holes: 1 },
    CMT: { h: 234, rows: [[.32, 10, 0], [.55, 24, 1], [.8, 10, 0]], nose: 0, first: 262, arca: 1 },
  };
  function handguard(sku, len, top, x0) {   // len in inches
    const r = RAILS[sku.split('-')[0]] ?? RAILS.GEIS, x1 = x0 + len * 100, bot = top + r.h, body = [...teeth(x0, x1, top), [x1, bot - r.nose * 1.6], [x1 - r.nose, bot], [x0, bot]];
    let cut = '', edge = '', dark = '', lip = '';
    for (const [f, h, open] of r.rows) for (let x = x0 + r.first; x + 126 < x1 - 14; x += 157.5) {
      const y = top + r.h * f, d = `M${n(x + h / 2)} ${n(y - h / 2)}h${n(126 - h)}l${n(h / 2)} ${n(h / 2)}l${n(-h / 2)} ${n(h / 2)}h${n(h - 126)}l${n(-h / 2)} ${n(-h / 2)}z`;
      if (open) { cut += d; edge += `M${n(x)} ${n(y + h / 2 + 3)}h126`; } else dark += d;
    }
    if (r.holes) for (let x = x0 + 60; x < x1 - 50; x += PITCH) dark += `M${n(x)} ${n(top + 34)}l9 -7h7l-9 14h-7z`;
    if (r.arca) lip = `<path class="m" d="M${n(x0 + 40)} ${n(bot - 26)}H${n(x1)}V${n(bot - 14)}H${n(x0 + 40)}z"/><path class="k" d="M${n(x0 + 40)} ${n(bot - 14)}H${n(x1)}"/>`;
    const clamp = r.clamp ? poly([[x0 + 14, bot - 46], [x0 + 250, bot - 46], [x0 + 226, bot + 26], [x0 + 26, bot + 26]]).svg + [62, 168].map(x => `<circle class="h" cx="${n(x0 + x)}" cy="${n(bot + 4)}" r="15"/><circle class="d" cx="${n(x0 + x)}" cy="${n(bot + 4)}" r="6"/>`).join('') : '';
    return { bot, x1, under: poly([[x0 + 4, top + 22], [x1 - 4, top + 22], [x1 - 4, bot - Math.max(12, r.nose * 1.6)], [x1 - 4 - r.nose, bot - 12], [x0 + 4, bot - 12]], 'd'),
      piece: { svg: `<path class="b" fill-rule="evenodd" d="${pathOf(body)}${cut}"/><path class="m" d="M${n(x0 + 5)} ${n(top + 16)}H${n(x1 - 5)}V${n(top + 40)}H${n(x0 + 5)}z"/><path class="h" d="M${n(x0 + 5)} ${n(top + 20)}H${n(x1 - 5)}V${n(top + 26)}H${n(x0 + 5)}z"/><path class="d" d="${dark}"/><path class="e" d="${edge}"/>${lip}${clamp}`, box: [x0, top, x1, bot + (r.clamp ? 26 : 0)] } };
  }

  /** Barrel, rear to front. The barrel's length is measured from the bolt face, a little behind the receiver's front. */
  function barrel(p, len, { bolt, seat, block }) {
    const end = len * 100 - seat, steel = has(p, /stainless|\bSS\b|match|criterion|proof|recon|hanson|premium/i), carbon = has(p, /carbon/i), J = (p.fit?.journal ?? .75) * 50, slim = has(p, /pencil|lightweight/i), cls = steel && !carbon ? 'b st' : 'b';
    let prof;
    if (bolt) prof = carbon ? [[-60, 53], [0, 53], [0, 60], [260, 60], [330, 47], [end - 175, 45], [end - 175, 42], [end - 62, 42], [end - 62, 31], [end, 31]] : [[-60, 53], [0, 53], [0, 60], [300, 60], [470, 55], [end - 62, 44], [end - 62, 31], [end, 31]];
    else { const fat = slim ? J : Math.max(J + 4, 40), front = carbon ? 46 : slim ? J - 1 : Math.max(J - 3, 35); prof = [[0, 50], [150, 50], [215, fat], [block - 45, fat], [block - 45, J], [block + 50, J], [block + 50, front], [end - 62, front], [end - 62, 30], [end, 30]]; }
    const base = turned(prof, { cls, rings: [end - 62, end - 50, end - 38, end - 26, end - 14] });
    let extra = '';
    if (carbon) { const a = bolt ? 335 : block + 55, z = end - 180; for (let x = a; x < z; x += 26) extra += `M${n(x)} -40L${n(x + 20)} -12M${n(x + 6)} 14L${n(x + 26)} 38`; extra = `<path class="w" d="${extra}"/>`; }
    else if (has(p, /flut/i)) for (let x = (bolt ? 480 : block + 90); x + 130 < end - 90; x += 175) extra += `<rect class="d" x="${n(x)}" y="-8" width="130" height="14" rx="7"/>`;
    return { end, piece: { svg: base.svg + extra, box: base.box } };
  }

  const grooves = (x, w, count, r) => Array.from({ length: count }, (_, i) => x + i * w).map(v => `<path class="k" d="M${n(v)} ${-r}V${r}"/>`).join('');
  function polonium(x) { const t = turned([[x, 56], [x + 30, 81], [x + 560, 81], [x + 580, 72]], { rings: [x + 30, x + 60] }); return { svg: t.svg + grooves(x + 330, 32, 7, 80), box: t.box }; }
  /** A soft sleeve over the suppressor. */
  const sleeve = (x, len, r) => { const t = turned([[x, r - 4], [x + 10, r], [x + len - 10, r], [x + len, r - 4]]); return { svg: t.svg + `<path class="w" d="${Array.from({ length: Math.floor(len / 24) }, (_, i) => `M${n(x + 12 + i * 24)} ${n(-r * .85)}V${n(r * .85)}`).join('')}"/>`, box: t.box }; };

  /** A 1x scope: the same straight tube, drawn to its published length. long and tube in hundredths of an inch, eye: half its eyepiece. */
  const razor = (x, { long = 1010, tube = 134, eye = 86 } = {}) => {
    const k = (long - 435) / 575, T = tube / 2, q = v => x + (v <= 300 ? v : v < 1005 ? 300 + (v - 300) * k : long - 1010 + v), t = turned([[x, eye - 6], [x + 14, eye], [x + 170, eye], [x + 176, eye + 6], [x + 262, eye + 6], [x + 270, eye], [x + 300, T], [q(560), T], [q(560) + 15, T + 11], [q(560) + 160, T + 11], [q(560) + 175, T], [x + long - 5, T], [x + long, T - 4]], { rings: [x + 14, x + 176, x + 262, x + long - 15] }), c = q(560) + 88;
    return join([turned([[c - 58, 62], [c + 57, 62]], { y: -T - 11 }), t, { svg: Array.from({ length: 10 }, (_, i) => `<path class="k" d="M${n(x + 182 + i * 8)} ${n(2 - eye)}V${n(eye - 2)}"/>`).join('') + `<circle class="m" cx="${n(c)}" cy="6" r="58"/><circle class="k" cx="${n(c)}" cy="6" r="58"/><circle class="h" cx="${n(c)}" cy="6" r="30"/>`, box: t.box }]);
  };
  /** A flip-to-side magnifier, drawn to its published length and height. foot: where its clamp starts and ends, from its rear. */
  const micro3x = (x, rail, { long = 300, half = 76, h = 163, foot = [60, 245] } = {}) => {
    const y = rail - h, k = long / 300, r = d => half - 76 + d, X = v => x + v * k, t = turned([[x, r(60)], [x + 12, r(72)], [X(80), r(72)], [X(90), r(66)], [X(205), r(66)], [X(212), r(76)], [x + long - 8, r(76)], [x + long, r(70)]], { y, rings: [X(80), X(90), X(212)] }), [a, z] = foot.map(v => x + v);
    return join([poly([[a + 35, y + 40], [z - 40, y + 40], [z - 30, rail - 28], [z, rail + 22], [a, rail + 22], [a + 25, rail - 28]]), rect(a + 15, rail - 22, z - a - 35, 20, 'm'), t, rect(X(120), y - half - 6, 44, 18)]);
  };
  const lightRound = (x1, y) => { const t = turned([[x1 - 440, 48], [x1 - 432, 53], [x1 - 380, 53], [x1 - 372, 41], [x1 - 190, 41], [x1 - 165, 56], [x1 - 6, 56], [x1, 52]], { y, rings: [x1 - 432, x1 - 380, x1 - 165, x1 - 40, x1 - 28] }); return join([t, rect(x1 - 318, y + 30, 96, 42, 'b', 8), { svg: `<circle class="h" cx="${n(x1 - 270)}" cy="${n(y + 52)}" r="14"/>`, box: t.box }]); };
  /** The PEQ-style box lasers: a housing with two lenses at the front and a thumb screw. */
  /** How big each laser's housing is. The two IRIS units share one. */
  const LASERS = { 'HOLO-IRIS-GR3': { len: 450, h: 150, lamp: 44 }, 'HOLO-IRIS-GR4': { len: 450, h: 150, lamp: 44 }, 'EOTECH-OGL-C': { len: 430, h: 138, lamp: 36 } }; root.laserPic = (sku, x, y) => laserBox(x, y, LASERS[sku] ?? { len: 460, h: 132, lamp: 32 });
  const laserBox = (x1, rail, { len, h, lamp }) => { const x0 = x1 - len, top = rail - h; return join([turned([[x1 - 60, lamp], [x1, lamp]], { y: top + 6 + lamp, rings: [x1 - 14] }), turned([[x1 - 60, 24], [x1 - 14, 24]], { y: rail - 34 }), poly([[x0, top + 26], [x0 + 22, top], [x1 - 78, top], [x1 - 48, top + 20], [x1 - 48, rail + 4], [x1 - 90, rail + 20], [x0 + 60, rail + 20], [x0, rail - 6]]), poly([[x0 + 28, top + 8], [x1 - 84, top + 8], [x1 - 66, top + 24], [x0 + 16, top + 24]], 'm'), rect(x0 + 40, rail - h * .55, len * .34, h * .3, 'm', 6), { svg: `<circle class="h" cx="${n(x1 - 140)}" cy="${n(rail - 26)}" r="24"/><circle class="k" cx="${n(x1 - 140)}" cy="${n(rail - 26)}" r="24"/><path class="k" d="M${n(x0 + 12)} ${n(rail - 12)}H${n(x1 - 50)}"/>`, box: [x0, top, x1, rail + 20] }]); };
  function sightPair(sku, rail, xr, xf, folded) {
    const steel = /PRO/.test(sku), w = /LR/.test(sku) ? 1.2 : 1;
    const down = (x, h) => join([poly([[x - 70 * w, rail - 12], [x - 58 * w, rail - h], [x + 62 * w, rail - h + 6], [x + 70 * w, rail - 12], [x + 60 * w, rail + 18], [x - 60 * w, rail + 18]]), rect(x - 48, rail - h + 10, 90, 8, 'm')]);
    const up = (x, front) => join([poly([[x - 66 * w, rail - 40], [x + 66 * w, rail - 40], [x + 72 * w, rail - 14], [x + 58, rail + 18], [x - 58, rail + 18], [x - 72 * w, rail - 14]]), poly([[x - (front ? 26 : 34), rail - 36], [x - (steel ? 16 : 22), rail - 150], [x - 14, rail - 172], [x + 14, rail - 172], [x + (steel ? 16 : 20), rail - 150], [x + 30, rail - 36]]), poly([[x - 12, rail - 150], [x - 2, rail - 150], [x + 6, rail - 48], [x - 14, rail - 48]], 'm'), front ? null : { svg: `<circle class="h" cx="${n(x)}" cy="${n(rail - 92)}" r="17"/><circle class="k" cx="${n(x)}" cy="${n(rail - 92)}" r="17"/>`, box: [x, rail - 92, x, rail - 92] }]);
    return [folded ? down(xr, 52) : up(xr, false), up(xf, true)];
  }
  /** Scope mounts no store shows from the side: base on the left, rings carried forward. h is the tube height. */
  const cantilever = (x, y, h, { gap = 384, ring = 92 } = {}) => { const base = y + h, a = x - gap / 2, z = x + gap / 2, one = c => [rect(c - ring / 2, y - 84, ring, 140, 'b', 8), rect(c - ring / 2 + 10, y - 78, 14, 110, 'm', 4), rect(c + ring / 2 - 26, y - 78, 14, 110, 'h', 4), rect(c - ring / 2, y - 6, ring, 5, 'd')]; return join([poly([[a - 90, base - 44], [a - 46, base - 58], [a - 46, y + 40], [a + 46, y + 40], [a + 60, base - 62], [z - 70, base - 62], [z - 46, y + 40], [z + 46, y + 40], [z + 40, base - 70], [z - 60, base - 18], [a + 200, base - 8], [a + 200, base + 22], [a - 90, base + 22]]), rect(a - 76, base - 38, 260, 12, 'm'), ...one(a), ...one(z), ...[a - 40, a + 140].map(c => rect(c - 26, base - 14, 52, 34, 'h', 6))]); };
  const leap = (x, rail, h) => join([{ svg: `<path class="b" fill-rule="evenodd" d="M${n(x - 78)} ${n(rail - h)}H${n(x + 78)}L${n(x + 70)} ${n(rail - h + 18)}L${n(x + 104)} ${n(rail - 26)}V${n(rail + 22)}H${n(x - 104)}V${n(rail - 26)}L${n(x - 70)} ${n(rail - h + 18)}zM${n(x)} ${n(rail - h + 22)}L${n(x - 52)} ${n(rail - 32)}H${n(x + 52)}z"/>`, box: [x - 104, rail - h, x + 104, rail + 22] }, rect(x - 96, rail - 22, 192, 14, 'm'), { svg: `<circle class="h" cx="${n(x + 30)}" cy="${n(rail)}" r="13"/>`, box: [x, rail, x, rail] }]);

  const LEGS = { 'MAG-BIPOD-MOE': [780, 40, 'poly'], 'MAG-BIPOD': [760, 40, 'poly'], 'S-BRM-M-LOK': [720, 26, 'harris'], 'ATLAS-BT10': [660, 32, 'atlas'], BT65: [670, 32, 'atlas'], 'BRASQD-G204': [760, 32, 'accu'] };
  function bipod(sku, x, y) {
    const [len, r, kind] = LEGS[sku] ?? [740, 34, 'poly'], leg = (dx, far) => {
      const X = x + dx, top = y + 66, bot = y + len, rows = [], a = t => X + (t - top) * .14, seg = (t0, t1, r0, r1 = r0, cls = 'b') => rows.push(poly([[a(t0) - r0, t0], [a(t0) + r0, t0], [a(t1) + r1, t1], [a(t1) - r1, t1]], cls));
      if (kind === 'poly') { seg(top, bot - 190, r, r); seg(bot - 200, bot - 30, r - 9, r - 9); seg(bot - 36, bot, r - 4, r - 16); seg(top + 14, bot - 200, 8, 8, 'm'); }
      if (kind === 'harris') { seg(top, bot - 260, r, r - 3); seg(bot - 262, bot - 28, r - 8, r - 8); seg(bot - 30, bot, r + 4, r); seg(top + 24, top + 210, 7, 7, 'h'); for (let t = top + 34; t < top + 205; t += 12) rows.push(line([[a(t) - 7, t], [a(t) + 7, t + 4]], 'k')); }
      if (kind === 'atlas') { seg(top, bot - 210, r, r); seg(bot - 215, bot - 34, r - 8, r - 8); seg(bot - 38, bot, r + 2, r - 12); for (let t = top + 90; t < bot - 230; t += 40) rows.push(line([[a(t) - r, t], [a(t) + r, t]], 'k')); seg(top + 14, bot - 215, 7, 7, 'm'); }
      if (kind === 'accu') { seg(top, top + 130, r + 10, r + 4); seg(top + 120, bot - 180, r - 6, r - 6); seg(top + 250, top + 320, r + 5, r + 5); seg(bot - 190, bot - 60, r - 12, r - 12); rows.push({ svg: `<circle class="b" cx="${n(a(bot - 34))}" cy="${n(bot - 34)}" r="34"/><circle class="m" cx="${n(a(bot - 34) - 8)}" cy="${n(bot - 44)}" r="12"/>`, box: [X, bot - 68, X + 60, bot] }); }
      const g = join(rows); return far ? { svg: `<g opacity=".55">${g.svg}</g>`, box: g.box } : g;
    };
    return join([leg(34, true), leg(-14), poly([[x - 95, y], [x + 95, y], [x + 88, y + 26], [x + 56, y + 40], [x + 52, y + 92], [x - 52, y + 92], [x - 56, y + 40], [x - 88, y + 26]]), rect(x - 80, y + 6, 160, 10, 'm'), { svg: `<circle class="h" cx="${n(x)}" cy="${n(y + 66)}" r="17"/><circle class="k" cx="${n(x)}" cy="${n(y + 66)}" r="17"/>`, box: [x, y, x, y] }]);
  }
  function webbing(a, b, low, pad) {
    const d = `M${n(a[0])} ${n(a[1])}C${n(a[0] + 160)} ${n(low)} ${n(b[0] - 260)} ${n(low + 40)} ${n(b[0])} ${n(b[1])}`;
    return { svg: `<path class="sl" d="${d}"/><path class="sl2" d="${d}"/>${pad ? `<path class="sl pad" pathLength="100" stroke-dasharray="0 34 34 100" d="${d}"/>` : ''}`, box: [a[0], Math.min(a[1], b[1]), b[0], Math.max(a[1], b[1]) + (low - Math.max(a[1], b[1])) * .75 + 60] };
  }
  const coil = (x0, x1, y, r, step) => { let d = `M${n(x0)} ${n(y + r)}`; for (let x = x0, up = 1; x < x1; x += step / 2, up = -up) d += `L${n(x + step / 2)} ${n(y - up * r)}`; return { svg: `<path class="c" d="${d}"/>`, box: [x0, y - r, x1, y + r] }; };

  /**
   * A box magazine, drawn from its size because stores photograph most of them at an angle.
   * x: centre of the magazine well. end: how far below the bore it reaches. bend: 5.56 cases taper, so longer ones curve forward.
   */
  function magazine(x, end, { half, bend = 0, style, window = false }) {
    const from = 150, k = 3.4e-4 * bend, off = y => k * Math.max(0, y - 340) ** 2, lean = y => Math.atan(2 * k * Math.max(0, y - 340));
    const at = (y, f, w = half) => [x + off(y) + f * w * Math.cos(lean(y)), y - f * w * Math.sin(lean(y))];
    const steps = (a, b) => Array.from({ length: 9 }, (_, i) => a + (b - a) * i / 8);
    const strip = (a, b, f0, f1, cls, w) => poly([...steps(a, b).map(y => at(y, f1, w)), ...steps(a, b).reverse().map(y => at(y, f0, w))], cls);
    const metal = style === 'metal', foot = metal ? 14 : 40, low = end - foot, top = 345, bits = [strip(from, low, -1, 1, 'b')];
    if (metal) bits.push(...[-.62, -.12, .42].flatMap(f => [strip(from, low - 10, f - .07, f + .07, 'm'), strip(from, low - 10, f - .07, f - .035, 'h')]));
    else {
      bits.push(strip(from, top, .72, .9, 'm'));
      if (low - top > 50) {
        if (style === 'lancer') {   // a grid of raised squares
          const rows = Math.max(1, Math.round((low - top - 24) / 62)), h = (low - top - 24) / rows;
          for (let i = 0; i < rows; i++) for (const f of [-.72, -.2, .32]) bits.push(strip(top + 14 + i * h, top + 4 + (i + 1) * h, f, f + .42, 'm'), strip(top + 14 + i * h, top + 21 + i * h, f, f + .42, 'h'));
        } else {                    // ribs across the body, closer together on the Magpul
          const gap = style === 'pmag' ? 58 : 84;
          for (let y = top + 16; y < low - 16; y += gap) bits.push(strip(y, y + 13, -1, 1, 'm', half + 5), strip(y, y + 5, -.96, .96, 'h', half + 5));
          if (style === 'pmag') bits.push(strip(top + 16, low - 10, -.5, -.42, 'd'));
        }
      }
      if (window) bits.push(strip(from, low - 26, .3, .46, 'd'), strip(from, low - 26, .33, .37, 'h'));
    }
    bits.push(strip(low, end, -1, 1, 'b', half + (metal ? 4 : 13)), strip(low + foot * .25, low + foot * .5, -.94, .94, metal ? 'h' : 'm', half + (metal ? 4 : 13)));
    return join(bits);
  }

  /* ---------- where things go ---------- */
  // back: rear of the receiver. pivot: front pin of the lower. grip: its top front corner. trig: trigger pin. mag: centre and lowest point of a seated magazine.
  const AR15 = { rail: -127, back: -838, pivot: [-80, 91], grip: [-603, 236], trig: [-523, 159], mag: -233, seat: 60, tooth: -55 };
  const AR10 = { rail: -130, back: -969, pivot: [-101, 102], grip: [-670, 240], trig: [-598, 170], mag: -275, seat: 80, tooth: -60 };
  const CHASSIS = { 'MDT-ORYX': { floor: 131, nose: 1055, mag: -330, butt: -2170, rest: 330 }, 'MAG1199-BLK': { floor: 178, nose: 1190, mag: -420, butt: -2110, rest: 480 }, 'MDT-ACC-ELITE': { floor: 157, nose: 1650, mag: -410, butt: -2090, rest: 420 }, 'MAG802-BLK': { floor: 186, nose: 1150, mag: -430, butt: -2170, rest: 440 } };
  const ACTION = { SOLUS: ['SOLUS-540', -103, [-535, -95], '-648 16 -588 16 -588 112 -572 158 -572 246 -672 246 -672 158 -648 112'], ORIGIN: ['ORIGIN-478', -102, [-630, -95], '-748 12 -696 12 -696 84 -722 118 -742 206 -768 262 -882 262 -882 188 -784 88 -748 48'] };   // shape, rail height, ring centres, outline around the bolt handle
  const SCOPES = { '180222': [664], 'SE-52504': [660], C546: [760], 'RZR-63602': [745], 'PA-PLXC-1-8': [665], 'VOR-RAZOR-G3-1-10X': [648] };   // turret, measured from the rear of the scope
  const MOUNTS = { 'PA-GLX-34': ['PA-GLX-34', 150], 'PA-GLX-CM-34-1.5-20': ['PA-GLX-34', 150], A681: ['A681', 154], 'PA-PLX-CM-34-1.5-20-AR10': ['PA-PLX-CM-34-1.5-20-AR10', 150], 'SCAL-LEAP09': ['SCAL-LEAP09', 157], 'BCM-AT-30': ['BCM-AT-30', 154], 'PA-GLX-30': ['PA-GLX-34', 150], 'SCAL-LEAP08': ['SCAL-LEAP09', 157], 'BADGER-CO1-MAX-34': [null, 154, { gap: 300, ring: 104 }], 176887: [null, 150, { gap: 400, ring: 84 }], '419-TCM-353920': [null, 154, { gap: 370, ring: 96 }] };
  /* Magnifiers and 1x scopes drawn from their published sizes, in hundredths of an inch. half: half its widest part. h: from the rail to its middle. eye: half its eyepiece. */
  // Magnifiers without a traced picture: their published length, the clamp's ends from the rear, half the tube's width, and the heights their mounts come in. Or the traced one they share a body with.
  const FLIPS = {
    'HOLO-HM3X': { heights: [141, 163] }, 'SIG-SOJ3M001': { long: 319, half: 72, foot: [130, 275], heights: [141, 154, 163] }, 'SIG-SOJ5M001': { long: 311, half: 74, foot: [140, 275], heights: [141, 154, 163] }, 'VOR-V3XM': { long: 290, half: 74, foot: [130, 250], heights: [146, 157] },
    'EOTECH-G45': 'EOTECH-G33-STS', 'EOTECH-G43': 'EOTECH-HHS-VI',
  };
  const AXIS = { 'PA-MICROPRISM': 141, 'AIMP-T2': 154, 'AIMP-DUTY-RDS-39MM': 154 };   // how high above the rail each red dot looks from with a magnifier behind it. Holographic sights: 141
  // Low-power scopes: length, tube and eyepiece widths
  const ONEX = {
    'VOR-RAZOR-G3-1-10X': {}, 'PA-SLX-1-6X24S-NOVA': { long: 1040, tube: 118, eye: 86 }, 'SE-1824-2': { long: 1000, tube: 118, eye: 87 }, 'VDU1-6FFSR1': { long: 1063, tube: 118, eye: 87 },
    'VDU1-10FFSR5': { long: 1063, tube: 134, eye: 87 }, 'CR828-C-2900032': { long: 1080, tube: 134, eye: 90 }, C653: { long: 1010, tube: 134, eye: 87 },
  };
  const flipAt = (k, x, rail, axis = 141) => typeof FLIPS[k] === 'object' ? micro3x(x, rail, { ...FLIPS[k], h: FLIPS[k].heights.reduce((a, b) => Math.abs(b - axis) < Math.abs(a - axis) ? b : a) }) : trace(FLIPS[k] ?? (SHAPES[k] ? k : 'EOTECH-G33-STS'), x, rail);
  const razorDial = ({ long = 1010 }) => 560 + (long - 1010) * 260 / 575 + 88;   // where its dials are
  const scopeAt = (k, x, y) => { if (!ONEX[k]) return trace(SHAPES[k] ? k : 'SE-52504', x, y); const p = razor(0, ONEX[k]); return { svg: `<g transform="translate(${n(x)} ${n(y)})">${p.svg}</g>`, box: [x + p.box[0], y + p.box[1], x + p.box[2], y + p.box[3]] }; };
  const RINGS = { 'PR34-M': [110, 1], 175123: [109, .86], '419-MatchRing-3428': [110, 1.24], A226: [137.5, 1.1], '419-MatchRing-3528': [110, 1.24] };
  const HOLO = { 'EOTECH-512': ['EOTECH-512', 0], 'EOTECH-XPS2-0': ['EOTECH-XPS2-300', 0], 'EOTECH-XPS2-300': ['EOTECH-XPS2-300', 0], 'EOTECH-EXPS2-0': ['EOTECH-XPS2-300', 28], 'EOTECH-EXPS3-0': ['EOTECH-XPS2-300', 28], 'EOTECH-EXPS3-300BLK': ['EOTECH-XPS2-300', 28], 'EOTECH-HHS-II': ['EOTECH-XPS2-300', 28, 'EOTECH-G33-STS', 390], 'EOTECH-HHS-VI': ['EOTECH-XPS2-300', 28, 'EOTECH-HHS-VI', 310] };
  // Local outlines of the visible shoe. The rest of each trace is shown in the separated view.
  const SHOES = {
    'GEIS-SSA-E': 'M-24 22H35V50L27 72V165H-24Z',
    'GEIS-G2S': 'M-24 22H40V49L16 68L10 79L8 92L12 111L28 143V165H-24Z',
    'GEIS-SSA-E-X': 'M-28 22H50V44L25 71L23 99L33 155H-28Z'
  };
  // Centers of the details in each traced lower, in illustration coordinates.
  // Front and rear pins, two small pins, selector and button.
  const CONTROLS = {
    'L-FCD-A-BLK': [[-80, 91], [-719, 91], [-501, 122], [-417, 100], [-631, 120], [-376, 150]],
    '55CA102-AB': [[-86, 96], [-714, 92], [-523, 159], [-443, 130], [-642, 136], [-390, 150]],
    RU28500: [[-87, 91], [-719, 89], [-523, 159], [-439, 128], [-639, 135], [-391, 148]],
    'LMT-MARS-L': [[-80, 93], [-718, 93], [-524, 162], [-440, 130], [-635, 147], [-384, 158]],
    'RAD-AX556-ADAC-GRY': [[-80, 91], [-719, 91], [-533, 163], [-449, 131], [-645, 141], [-395, 158]],
    'BCA-LOWER': [[-83, 102], [-720, 102], [-541, 177], [-457, 146], [-645, 147], [-395, 161]],
    APAR308003C: [[-108, 104], [-784, 103], [-599, 171], [-515, 140], [-709, 148], [-466, 156]]
  };
  // Rear loop anchors measured from the left edge of each illustration.
  const LOOPS = {
    'MAG482-BLK': [302, 376], 'BRC-1441': [177, 162], 'MAG310-BLK': [143, 113], 'MAG653-BLK': [160, 211],
    'MAG1159-BLK': [162, 217], 'MAG672-BLK': [932, 56], 'B5-SOPMOD-BLK': [175, 207], 'B5-BRAVO': [168, 157],
    'SBT-SBA3-BLK': [259, 155], 'SBT-SBA5': [172, 126], 'MAG626-BLK': [105, 180], 'MAG1447-BLK': [166, 115],
    'BCM-GFS-MOD-0-BLK': [154, 113], 'BCM-GFS-MOD1-SPMD-BLK': [177, 63], 'VLTOR-EMOD-M-BLK': [180, 183],
    'MDT-ORYX': [210, 390], 'MAG1199-BLK': [173, 262], 'MAG802-BLK': [220, 225], 'MDT-ACC-ELITE': [210, 394]
  };
  const TRIGGERS = { 'GEIS-SSA-E': 'GEIS-SSA-E', 'GEIS-G2S': 'GEIS-G2S', 'LT-MBT-2S': 'GEIS-G2S', 'GEIS-SSA-E-X': 'GEIS-SSA-E-X' };
  const CARRIERS = { 'SIONICS-NP3-BCG': 'SIONICS-NP3-BCG', 'FZ-AR10-01-NH-GEN3': 'SIONICS-NP3-BCG', 'TR-BCA-NB-308': 'SIONICS-NP3-BCG' };
  // How far below the bore each magazine ends. Traced ones come first; the rest are drawn: the end, the look, and whether it has a window.
  const TRACED = { MAG290BLK: 450, MAG291BLK: 645, MAG577: 850, 'TR-458LMAG7': 580, 'DHT-11907-RT': 800, '1058041175CPD': 800 };
  const MAGS = {
    'MAG557-BLK': [805, 'pmag'], 'MAG556-BLK': [805, 'pmag', true], 'MAG560-BLK': [605, 'pmag'], 'MAG559-BLK': [470, 'pmag'], 'MAG233-BLK': [990, 'pmag'], 'MAG800-BLK': [805, 'pmag'], MGMPI1182BLK: [605, 'pmag'],
    'L5-G2-30-BLK': [800, 'lancer'], 'L5-G2-20-BLK': [580, 'lancer'], 'L5-G2-10-BLK': [455, 'lancer'], '999-000-4280-04': [800, 'lancer'], '999-000-4280-05': [580, 'lancer'], '999-000-4280-06': [455, 'lancer'],
    '30-AL-LZ-BT-MP-RT': [795, 'metal'], '10-AL-BT-MP-RT': [440, 'metal'], '3023001178CPD': [795, 'metal'], '3023041178CPD': [795, 'metal'], '2023041178CPD': [575, 'metal'], '1023041178CPD': [440, 'metal'], '5X23041188CPD': [395, 'metal'], 'F-99931800': [795, 'metal'], 'DH-300BLK-20': [575, 'metal'], 'DH-300BLK-10': [440, 'metal'],
    EXDPM556: [805, 'ribbed'], '300MOD3BLK30': [805, 'ribbed'],
    'DHT-11903-RT': [440, 'metal'], 'DHT-11848-RT': [635, 'metal'], 'DHT-12132-RT': [440, 'metal'], 'DHT-12133-RT': [635, 'metal'], '1008041178CPD': [440, 'metal'], '2008041178CPD': [635, 'metal'], 'L7-G2-10-BLK': [455, 'lancer'], 'L7-G2-20-SMK': [650, 'lancer'], 'L7-G2-25-BLK': [755, 'lancer']
  };
  // Bolt-action magazines hang below the chassis: how far, whether polymer or metal, and how much of the traced one to show.
  const AICS = { 'MAG579-BLK': [90, 'MAG579-BLK', 1], '104447-BLK': [105, 'MAG579-BLK', 1], 'A2AICSBLK12': [150, 'MAG579-BLK', 1], MAG549: [40, 'MAG579-BLK', .8], 'A2AICSBLK5': [40, 'MAG579-BLK', .8], '102013-BLK': [145, null, .78], '102919-BLK': [196, null, .92], '102922-BLK': [196, null, .92], '102918-BLK': [55, null, .6], '104979-BLK': [163, null, .84], 'AM-65PRC': [84, null, .66], '105881-BLK': [40, null, .55], '104941-BLK': [84, null, .66], '104734-BLK': [230, null, 1] };
  const DEVICES = { 'READ-SPB-58X24-375': 'READ-SPB-58X24-50', A04634: 'A04624', DA303: 'DA-KEYMO-FH' };
  const SLEEVED = { 'SICO-HYB46M': [772, 79], 'SICO-HYB46-DTM': [761, 79], 'SF-SOCOM-RC2': [640, 75], 'SF-RC4': [630, 75], 'SANDMAN-X': [690, 82], 'OCL-POLONIUM-30': [580, 81] };   // length and radius
  const REACH = { pistol: 500, carbine: 800, mid: 1000, rifle: 1300 };   // gas port to bolt face
  const TUBES = { 'VLTOR-RE-A5': 794, 'MILTUBESET-308': 719, 'PKG-308': 1000, 'MAG482-BLK': 794 };   // the last one is a stock that brings its own tube
  const PAD = 38;   // how much further back a thick recoil pad reaches than the one it replaces

  // Parts with nothing to show, and why.
  const UNSEEN = { 'Rear bag': 'Goes under the stock, not on the rifle', 'Wind meter': 'Carried separately', Ammunition: 'Goes in the magazine', 'Gas tube pin': 'A pin inside the gas block', 'Buffer upgrade': 'Inside the buffer tube', 'Switch tailcap': 'Part of the light\'s rear end' };

  /**
   * picks: what resolvePicks returns. length: the barrel in inches.
   * Returns the pieces back to front ({ role, sku, svg, box, move }), the roles that can't be seen and why, the frame around it all, and the overall length in inches.
   * move is how far a piece slides when the picture is taken apart.
   */
  root.assemble = function assemble(build, picks, length) {
    const on = new Map(picks.filter(p => p.part && !p.off).map(p => [p.role, p])), get = r => on.get(r), sku = r => on.get(r)?.sku;
    const items = [], unseen = [], seen = new Set();
    const add = (role, piece, move = [0, 0], opt = {}) => { if (!piece?.svg) return; const p = get(role); seen.add(role); items.push({ role, sku: p?.sku, name: p?.part.name, svg: piece.svg, box: piece.box, move, ...opt }); };
    const bolt = !!get('Action'), big = build.id === 'semi_distance';
    const A = bolt ? null : big ? AR10 : AR15, C = bolt ? CHASSIS[sku('Chassis')] ?? CHASSIS['MDT-ORYX'] : null, act = bolt ? ACTION[sku('Action').split('-')[0]] ?? ACTION.SOLUS : null;
    const rail = bolt ? act[1] : A.rail;

    /* the front end */
    const bp = get('Barrel').part, gas = REACH[bp.fit?.gas] ?? 1000, block = Math.min(gas - (A?.seat ?? 0), length * 100 - 230), tube = barrel(bp, length, { bolt, seat: bolt ? 70 : A.seat, block }), muz = tube.end;
    const hg = !bolt && handguard(sku('Handguard'), get('Handguard').part.fit?.length ?? 13, rail, faceOf(sku('Upper receiver') ?? sku('Lower receiver'), rail, A.tooth)), floor = bolt ? C.floor : hg.bot, nose = bolt ? C.nose : hg.x1;
    const out = bolt ? [430, -300] : [420, 0], can = sku('Suppressor'), adapter = sku('Suppressor adapter');
    const canX = can ? muz + (adapter ? 40 : -50) : 0, canPiece = !can ? null : can === 'OCL-POLONIUM-30' ? polonium(canX) : trace(can, canX, 0);

    /* sling first, so everything else sits on top of it */
    const fold = get('Folding adapter') ? (/LAW/.test(sku('Folding adapter')) ? 130 : 147) : 0, back = bolt ? 0 : A.back - fold;
    const tubeRole = get('Buffer tube') ? 'Buffer tube' : 'Buffer tube kit', stockRole = get('Stock or brace') ? 'Stock or brace' : 'Stock', st = sku(stockRole) ?? 'MAG626-BLK', tubeLen = bolt ? 0 : TUBES[sku(tubeRole)] ?? TUBES[st] ?? 719, tubeEnd = back + 60 - tubeLen;
    const butt = bolt ? C.butt : st === 'MAG482-BLK' ? back - 866 : st === 'MAG672-BLK' ? back - 1085 : st === 'MAG1159-BLK' ? back - 1045 : tubeEnd - (tubeLen > 750 ? 90 : 120);
    const [ax, ay] = LOOPS[bolt ? sku('Chassis') : st] ?? [210, 60], loops = [[butt + ax, ay], [nose - 330, floor - 38]];
    if (get('Sling')) {
      const [a, b] = loops.map(([x, y]) => [x, y + (get('Sling swivels') ? 54 : 0)]);
      add('Sling', webbing(a, b, bolt ? 860 : 740, /PADDED|PB/.test(sku('Sling'))));
    }

    if (hg) add('Handguard', hg.under, [out[0], -330], { back: true });
    if (!bolt && get('Gas tube')) add('Gas tube', join([rect(-330, -72, block + 330, 18, 'b st', 9), rect(-326, -68, block + 320, 5, 'h')]), [out[0], -111]);
    add('Barrel', tube.piece, out);
    if (get('Gas block')) { const J = (bp.fit?.journal ?? .75) * 50; add('Gas block', join([poly([[block - 44, -J - 12], [block - 34, -92], [block + 30, -92], [block + 44, -J - 12], [block + 44, J + 14], [block - 44, J + 14]]), rect(block - 34, -84, 60, 9, 'h'), rect(block - 38, -20, 76, 26, 'm')]), [out[0], 185]); }
    const dev = sku('Muzzle device'); if (dev) add('Muzzle device', trace(DEVICES[dev] ?? dev, muz - 60, 0), [out[0] + 130, out[1]]);
    if (adapter) add('Suppressor adapter', trace('READ-ATLAS-XL-HUB', muz - 60, 0), [out[0] + 330, out[1]]);
    if (can) add('Suppressor', canPiece, [out[0] + 500, out[1]]);
    if (get('Suppressor cover')) { const [L, r] = SLEEVED[can] ?? [600, 78], len = sku('Suppressor cover') === 'GPS-COVER-6' ? 600 : 550, x = canX + Math.max(30, L - len - 25); add('Suppressor cover', sku('Suppressor cover') === 'GPS-COVER-6' ? trace('GPS-COVER-6', x, 0, { sy: (r + 14) / 134 }) : sleeve(x, len, r + 16), [out[0] + 500, out[1] + 230]); }

    if (bolt) {
      const [shape, , , handle] = act, ch = sku('Chassis');
      add('Action', trace(shape, 0, 0), [0, -300]);
      const tr = sku('Trigger'); if (tr) add('Trigger', trace(tr, -735, 285, tr === '517-V2' ? { sx: -1 } : {}), [tr === '517-V2' ? -150 : 0, 1060]);   // this one's photo faces the other way, so it needs more room beside the magazine
      const mg = sku('Magazine'); if (mg) { const [drop, key, sy] = AICS[mg] ?? [145, null, .8]; add('Magazine', trace(key ?? '104979-BLK', C.mag, C.rest + drop, { sy }), [55, 1000]); }
      add('Chassis', trace(ch, 0, 0), [0, 330]);
      // The bolt handle hangs in front of the stock.
      const id = `handle-${build.id}`;
      items.push({ role: 'Action', sku: sku('Action'), name: get('Action').part.name, svg: `<clipPath id="${id}"><polygon points="${handle}"/></clipPath>${trace(shape, 0, 0, { clip: id }).svg}`, box: [-882, 12, -572, 262], move: [0, -300], again: true });
    } else {
      const one = has(get('Lower receiver')?.part ?? { name: '' }, /upper and lower/i), up = sku('Upper receiver'), low = sku('Lower receiver');
      // Inside parts show only when the picture is taken apart.
      if (get('Bolt carrier')) add('Bolt carrier', trace(CARRIERS[sku('Bolt carrier')] ?? 'TOOLCRAFT-DLC-BCG', -20, 0), [0, one ? -380 : -40], { inside: true });
      const kit = !!get('Buffer tube kit');
      if (get('Buffer')) add('Buffer', turned([[tubeEnd + 150, 48], [tubeEnd + 480, 48], [tubeEnd + 480, 34], [tubeEnd + 520, 34], [tubeEnd + 520, 50], [tubeEnd + 550, 50]]), [-60, 300], { inside: true });
      if (get('Buffer spring')) add('Buffer spring', coil(tubeEnd + 30, tubeEnd + 700, 0, 44, 32), [-90, 440], { inside: true });
      const T = [-320, 100];
      if (get(tubeRole)) add(tubeRole, trace(SHAPES[sku(tubeRole)] ? sku(tubeRole) : tubeLen > 900 ? 'PKG-308' : 'MILTUBESET-308', back + 60, 0), T);
      if (fold) add('Folding adapter', join([rect(A.back - fold, -78, fold, 156, 'b', 10), rect(A.back - fold + 8, -70, fold - 16, 34, 'm', 6), rect(A.back - fold / 2 - 3, -78, 6, 156, 'd'), rect(A.back - fold + 18, 44, fold - 36, 46, 'b', 10), { svg: `<circle class="h" cx="${n(A.back - fold / 2)}" cy="66" r="13"/>`, box: [A.back - fold, 0, A.back, 90] }]), [-60, 100]);
      const plate = (x, qd) => join([rect(x - 16, -72, 18, 178, 'b', 6), qd ? { svg: `<circle class="b" cx="${n(x - 8)}" cy="92" r="22"/><circle class="d" cx="${n(x - 8)}" cy="92" r="11"/>`, box: [x - 30, 70, x + 14, 114] } : null]);
      const nut = x => join([rect(x - 48, -72, 32, 144, 'b', 5), rect(x - 44, -52, 24, 20, 'h', 3), rect(x - 48, -8, 32, 12, 'd'), rect(x - 48, 36, 32, 10, 'd')]);
      if (get('End plate')) add('End plate', plate(back, !/STD/.test(sku('End plate'))), [-110, 100]); 
      if (get('Castle nut')) add('Castle nut', nut(back), [-170, 100]);
      if (kit) items.push({ role: tubeRole, sku: sku(tubeRole), name: get(tubeRole).part.name, ...(tubeLen < 900 ? join([plate(back, false), nut(back)]) : rect(back - 14, -66, 14, 132)), move: T, again: true });
      const shape = trace(st, butt, 0); if (get(stockRole)) add(stockRole, shape, [-520, 100]);
      if (get('Recoil pad')) add('Recoil pad', buttPad(st, butt), [-640, 100]);
      const down = [0, 330], compact = low === 'L-FCD-A-BLK';
      const G = one ? [-690, 236] : compact ? [-593, 206] : A.grip;
      const trigger = one ? [-649, 151] : compact ? [-501, 122] : A.trig;
      if (get('Trigger')) {
        const key = TRIGGERS[sku('Trigger')] ?? 'GEIS-G2S';
        add('Trigger', trace(key, ...trigger, { clip: `shoe-${key}` }), [0, 730]);
      }
      const mg = sku('Magazine'); if (mg) { const [end, style, window] = MAGS[mg] ?? [big ? 640 : 800, 'ribbed']; add('Magazine', TRACED[mg] ? trace(SHAPES[mg] ? mg : 'DHT-11907-RT', A.mag, TRACED[mg]) : magazine(A.mag, end, { half: big ? 150 : 122, bend: big ? 0 : 1, style, window }), [110, 700]); }
      function addHandle() {
        if (!get('Charging handle')) return;
        const x = big ? -930 : -835;
        add('Charging handle', join([poly([[x, -104], [x + 26, -110], [x + 120, -104], [x + 120, -72], [x + 40, -72], [x + 30, -58], [x - 16, -62], [x - 22, -84]]), rect(x + 4, -100, 100, 9, 'h')]), [-330, -330]);
      }
      if (up) {
        addHandle();
        add('Upper receiver', trace(up, 0, 0), [0, -330]);
      }
      // Paint the lower over the upper tabs, then the visible pins over both.
      if (low) add('Lower receiver', trace(low, one ? 0 : A.pivot[0], one ? 0 : A.pivot[1]), one ? [0, 60] : down);
      if (get('Lower parts')) {   // the small controls: pins, magazine button, selector, and a trigger guard where the lower has none
        const pin = ([x, y], r) => `<circle class="h" cx="${x}" cy="${y}" r="${r}"/><circle class="k" cx="${x}" cy="${y}" r="${r}"/>`;
        const [front, rear, a, b, selector, [x, y]] = CONTROLS[low] ?? CONTROLS[big ? 'APAR308003C' : 'LMT-MARS-L'];
        const bits = one ? pin(trigger, 8) : pin(front, 13) + pin(rear, 13) + pin(a, 8) + pin(b, 8) + pin(selector, 17) + rect(x - 17, y - 11, 34, 22, 'h', 5).svg;
        const guard = /BCA|LMT|55CA|RU28/.test(low) ? '<path class="b" d="M-582 313L-551 334H-441L-393 310L-390 325L-437 349H-557L-584 331Z"/>' : '';
        add('Lower parts', { svg: bits + guard, box: one ? [-657, 143, -641, 159] : [rear[0] - 13, Math.min(front[1], rear[1]) - 13, front[0] + 13, guard ? 349 : a[1] + 10] }, one ? [0, 60] : down);
      }
      if (get('Grip')) add('Grip', trace(sku('Grip'), ...G), [-115, 640]);
      if (!up) addHandle();   // Keep the handle visible on a one-piece receiver.
      if (get('Port cover')) add('Port cover', join([rect(-385, -50, 300, 88, 'b', 8), rect(-372, -42, 118, 58, 'm', 6), rect(-216, -42, 118, 58, 'm', 6), rect(-368, -36, 110, 16, 'h', 4), rect(-212, -36, 110, 16, 'h', 4), rect(-390, 32, 310, 9, 'h', 4)]), [0, -330]);
      add('Handguard', hg.piece, [out[0], -330]);   // last, so it covers the receiver's threads and the barrel nut
    }

    /* the top rail, packed from the rear sight forward */
    const O = -820, scope = sku('Scope');
    let at = bolt ? 0 : A.back + (big ? 210 : 100);
    const rear = at + 70; if (get('Backup sights')) at += scope ? 0 : 165;
    if (scope) {
      const [turret] = SCOPES[scope] ?? (ONEX[scope] ? [razorDial(ONEX[scope])] : [660]), h = bolt ? RINGS[sku('Scope rings')]?.[0] ?? 110 : MOUNTS[sku('Scope mount')]?.[1] ?? 150, y = rail - h, mid = bolt ? (act[2][0] + act[2][1]) / 2 : at - 70 + turret, x = mid - turret;
      const piece = scopeAt(scope, x, y);
      add('Scope', piece, [0, O]);
      if (bolt) { const [, wide] = RINGS[sku('Scope rings')] ?? [110, 1]; if (get('Scope rings')) add('Scope rings', join(act[2].map(c => trace('PR34-M', c, y, { sx: wide, sy: (h + 110) / 220 }))), [0, O + 230]); }
      else if (get('Scope mount')) { const [key, , opt] = MOUNTS[sku('Scope mount')] ?? [null]; add('Scope mount', key ? trace(key, mid, y) : cantilever(mid, y, h, opt), [0, O + 230]); }
      if (get('Scope level')) { const lx = mid - 112; add('Scope level', join([rect(lx - 13, y - 82, 26, 164, 'b', 6), rect(lx - 34, y - 104, 68, 26, 'b', 6), rect(lx - 24, y - 98, 48, 13, 'lv', 5)]), [0, O - 330]); }
      at = x + piece.box[2] - piece.box[0] + 20;
    }
    if (get('Magnifier')) { const k = sku('Magnifier'); const piece = flipAt(k, at, rail); add('Magnifier', piece, [-160, O]); at = piece.box[2] + 12; }
    if (get('Red dot')) {
      const k = sku('Red dot'), m = sku('Red dot mount'), x = at + (get('Magnifier') || !get('Holographic sight') ? 60 : 0);
      if (k === 'AIMP-DUTY-RDS-39MM' && !m) add('Red dot', trace(k, x, rail), [0, O]);
      else { const h = m === 'BCM-AT-T2' ? 97 : m === 'BCM-AT-DUTY' ? 74 : 91; if (m) add('Red dot mount', m === 'SCAL-LEAP01-157' ? leap(x + 135, rail, h) : trace(m, x + 135, rail - h), [0, O + 230]); add('Red dot', trace(k === 'AIMP-DUTY-RDS-39MM' ? 'DUTY-BODY' : k, x, rail - (m ? h : 0)), [0, O]); }
      at = x + 285;
    }
    if (get('Holographic sight')) { const [k, lift, mag, mw] = HOLO[sku('Holographic sight')] ?? ['EOTECH-XPS2-300', 0]; let x = at + (get('Magnifier') || mag || scope || get('Red dot') ? 0 : 130); const bits = []; if (mag) { bits.push(trace(mag, x, rail)); x += mw + 8; } if (lift) bits.push(rect(x + 12, rail - lift - 22, 238, lift + 44, 'b', 6), rect(x + 90, rail - 18, 84, 30, 'h', 6)); bits.push(trace(k, x, rail - lift)); add('Holographic sight', join(bits), [0, O]); at = x + (k === 'EOTECH-512' ? 575 : 395); }
    if (get('Offset red dot')) { const x = Math.min(Math.max(at + 95, 60), nose - 420); if (get('Offset mount')) add('Offset mount', join([poly([[x - 70, rail - 26], [x + 70, rail - 26], [x + 84, rail + 8], [x + 70, rail + 34], [x - 70, rail + 34], [x - 84, rail + 8]]), rect(x - 58, rail - 18, 116, 9, 'm')]), [330, O + 230]); add('Offset red dot', trace('AIMP-ACRO-P2', x, rail + 6, { sy: .86 }), [330, O]); }

    /* along the forend */
    const far = nose - (bolt ? 130 : 60), top = bolt ? floor - 175 : rail;
    const M = bolt ? { sight: [0, -330], laser: [320, -380], pad: [180, -505], light: [330, 10], mount: [900, 10], ir: [1160, 330] } : { sight: [out[0], -553], laser: [out[0] - 30, -575], pad: [out[0] - 80, -553], light: [out[0] + 60, -565], mount: [out[0] + 640, -565], ir: [out[0] + 900, 330] };
    if (get('Backup sights')) {
      const [left, right] = sightPair(sku('Backup sights'), rail, rear, far - 45, !!scope);
      add('Backup sights', left, [-200, M.sight[1]]);
      add('Backup sights', right, M.sight, { again: true });
    }
    let front = far - (get('Backup sights') ? 125 : 10);
    if (get('IR laser')) { const k = sku('IR laser'); add('IR laser', k === 'HOLO-IRIS-GR3' ? trace(k, front, top) : root.laserPic(k, front, top), M.laser); front -= 470; }
    const lamp = (role, y, x) => { const k = sku(role); if (!k) return; add(role, k === 'SF-M340C' ? lightRound(x, y) : trace(k, x, y), role === 'IR light' ? M.ir : M.light); };
    if (get('Light mount')) add('Light mount', join([rect(far - 330, rail + 74, 150, 44, 'b', 8), rect(far - 318, rail + 82, 126, 10, 'm')]), M.mount);
    lamp('Weapon light', bolt ? floor - 118 : rail + 62, far + 40); lamp('IR light', bolt ? floor - 20 : rail + 158, far - 40);
    if (get('Remote switch')) { const x = Math.max(front - 330, 120), y = top - 20, pad = /CSM/.test(sku('Remote switch')) ? 190 : 260, end = far - 380; add('Remote switch', { svg: `<path class="cb" d="M${n(x + pad)} ${n(y + 8)}C${n(x + pad + 70)} ${n(y - 40)} ${n(end - 60)} ${n(y - 10)} ${n(end)} ${n((bolt ? floor - 118 : rail + 62))}"/>` + rect(x, y - 4, pad, 26, 'b', 9).svg + rect(x + 14, y + 1, pad - 28, 8, 'h', 4).svg, box: [Math.min(x, end - 67), y - 47, Math.max(end + 7, x + pad + 77), (bolt ? floor - 118 : rail + 62) + 7] }, M.pad); }
    const D = bolt ? [260, 660] : [out[0], 60];
    let under = floor; const stand = nose - (bolt ? 190 : 170);
    if (get('ARCA rail')) { const L = sku('ARCA rail') === '103572-BLK' ? 1025 : 900, x1 = nose - 40; add('ARCA rail', join([poly([[x1 - L, under - 2], [x1, under - 2], [x1, under + 14], [x1 - 6, under + 34], [x1 - L + 6, under + 34], [x1 - L, under + 14]]), rect(x1 - L + 10, under + 4, L - 20, 8, 'm')]), [D[0], D[1] + 190]); under += 34; }
    if (get('Rail section')) { add('Rail section', { svg: `<path class="b" d="${pathOf([[stand - 125, under - 2], [stand + 125, under - 2], ...teeth(-125, 125, 0).reverse().map(([x, y]) => [stand + x, under + 38 - y])])}"/>`, box: [stand - 125, under, stand + 125, under + 38] }, [D[0], D[1] + 190]); under += 34; }
    if (get('Bipod')) add('Bipod', bipod(sku('Bipod'), stand, under), [D[0] + 60, D[1] + 330]);
    if (get('Foregrip')) { const k = sku('Foregrip'), x = hg.x1 * (nose < 900 ? .72 : .64); add('Foregrip', trace(k, x, floor), [D[0], D[1] + 330]); }
    if (get('Sling mount')) {
      const [x, y] = loops[1], mount = rect(x - 55, y - 20, 110, 40, 'b', 14);
      mount.svg += `<circle class="d" cx="${n(x)}" cy="${n(y)}" r="13"/>`;
      add('Sling mount', mount, [D[0], D[1] + (bolt ? 60 : 340)]);
    }
    if (get('Sling swivels')) add('Sling swivels', join(loops.map(([x, y]) => ({
      svg: `<path class="sw" d="M${n(x - 6)} ${n(y - 6)}h12l22 34a18 18 0 0 1 -14 26h-28a18 18 0 0 1 -14 -26z"/>`,
      box: [x - 36, y - 11, x + 36, y + 59]
    }))));

    for (const p of on.values()) if (!seen.has(p.role)) unseen.push({ role: p.role, sku: p.sku, name: p.part.name, why: UNSEEN[p.role] ?? 'No side view of it yet' });
    // Do the chosen parts run into each other along the top rail?
    const clash = [], span = r => items.find(i => i.role === r)?.box, optics = ['Scope', 'Magnifier', 'Red dot', 'Holographic sight'].filter(span), beam = span('IR laser');
    const hit = beam && optics.findLast(r => { const o = span(r); return o[2] - beam[0] > 15 && beam[2] - o[0] > 15 && o[3] - beam[1] > 10; });
    if (hit) clash.push({ roles: [hit, 'IR laser'], text: `The IR laser and the ${hit === 'Red dot' ? hit.toLowerCase() : hit[0].toLowerCase() + hit.slice(1)} need the same stretch of rail.` });
    const past = !bolt && optics.filter(r => r !== 'Scope').findLast(r => span(r)[2] > hg.x1 + 10);
    if (past) clash.push({ roles: [past], text: `The ${past.toLowerCase()} runs past the front of the rail.` });
    const shown = items.filter(i => !i.inside), wrap = l => join(l.map(i => ({ svg: '', box: i.box }))).box;
    spaceApart(items);
    const end = butt - (get('Recoil pad') ? PAD : 0);
    const frame = wrap(shown), apart = wrap(items.map(moved)), front2 = Math.max(muz, ...shown.filter(i => /Muzzle|Suppressor/.test(i.role)).map(i => i.box[2]), nose);
    return { items, unseen, clash, frame, apart, inches: (front2 - end) / 100, long: [end, front2] };
  };
  // Leave room for wide alternate outlines in the separated picture. Start with
  // the main silhouettes, then slide accessories past any occupied edges.
  const moved = i => ({ box: i.box.map((v, j) => v + i.move[j % 2]) });
  function spaceApart(items, whole = false) {
    const left = whole ? [] : ['Stock', 'Stock or brace', 'Recoil pad'];
    const right = whole ? ['Threaded barrel', 'Muzzle device', 'Compensator', 'Suppressor adapter', 'Suppressor']
      : ['Suppressor adapter', 'Suppressor', 'Suppressor cover'];
    const up = whole ? ['Optic mount', 'Scope mount', 'Scope rings', 'Scope', 'Scope level', 'Magnifier', 'Red dot', 'Holographic sight', 'IR laser']
      : ['Scope', 'Scope level', 'Red dot', 'Holographic sight', 'Weapon light', 'Light mount', 'Backup sights', 'IR laser', 'Remote switch'];
    const down = whole ? ['Magazine tube', 'Magwell', 'Magazine', 'Magazine extension', 'Shell carrier', 'Forend', 'Handguard', 'Foregrip', 'Bipod', 'IR light', 'Weapon light', 'Light mount']
      : ['ARCA rail', 'Rail section', 'Sling mount', 'Foregrip', 'Bipod', 'IR light'];
    const order = [...left, ...right, ...up, ...down, 'Sling swivels', 'Sling'];
    const placed = items.filter(i => !order.includes(i.role)).map(i => moved(i).box);
    const gap = whole && items.some(i => i.role === 'Pistol') ? 22 : 42;
    for (const role of order) for (const item of items.filter(i => i.role === role)) {
      const axis = left.includes(role) || right.includes(role) ? 0 : 1;
      const dir = left.includes(role) || up.includes(role) ? -1 : 1;
      const edge = axis + (dir > 0 ? 2 : 0);
      // Scan in travel order so a later shift never crosses an earlier edge.
      placed.sort((a, b) => dir * (a[edge] - b[edge]));
      item.move = [...item.move];
      let box = moved(item).box;
      for (const r of placed) {
        if (box[2] + gap <= r[0] || box[0] >= r[2] + gap || box[3] + gap <= r[1] || box[1] >= r[3] + gap) continue;
        item.move[axis] += r[edge] + dir * gap - box[axis + (dir < 0 ? 2 : 0)];
        box = moved(item).box;
      }
      placed.push(box);
    }
  }

  /* ---------- complete guns and knives ---------- */
  // Published sizes in hundredths of an inch: length and height for lights and sights, length and radius for suppressors.
  const LAMPS = { 69424: [215, 127], 69260: [339, 147], 69458: [290, 130], 'X300U-B': [360, 113], 'X300T-A': [376, 113], 69400: [235, 120], 69401: [235, 120], 'LTT-TLR7XSUB': [235, 120] };
  const DOTS = { 'HS507C-X2': [178, 115], 'HS507C-X3': [178, 115], 'HE507C-GR-X2': [178, 115], 'RMR-HD': [215, 119], 'SRO2-C-2200001': [220, 140], 'HS507K-X2': [160, 95], 'HE507K-GR-X2': [160, 95], 'EPS-CARRY-RD-2': [162, 95, 'closed'], 'HE507COMP-RD': [200, 130], 'HE509T-RD-X2': [160, 113, 'closed'], 'EPS-RD-2': [162, 104, 'closed'], 'DFST-MRD3': [183, 120], 'DFXL-MRD5': [203, 132], 'AIMP-ACRO-P2': [188, 122, 'closed'] };
  const CANS = { SU5185: [806, 88, 'osprey'], 'WOLVERINE-PBS1': [740, 75], SU1544: [470, 74], GH4501: [875, 69], 'BDE-45': [690, 75] };
  const BRAKES = { 'A419-HF-ST-65': [200, 50] };   // length past the barrel, and radius
  const PER = { p32: 20, p380: 21, p9: 20, p45: 37, n556: 19, w308: 27, cm65: 27, x39: 24, g12: 42 };   // how much longer a magazine gets with each extra round
  const BEND = { x39: 3.4 };   // cartridges with enough taper to curve the magazine, in degrees an inch
  const WIDE = { p9: 118, w308: 290, cm65: 290, x39: 255, g12: 300 };
  const CLOSER = { Scabbard: 'It goes over the blade', 'Sword belt or hanger': 'Worn, not part of the sword', Stand: 'Holds the sword', 'Care kit': 'For the blade', 'Sword bag or case': 'It covers the whole sword', Sharpening: 'Done to the edge', Holster: 'It covers the pistol', 'Magazine tube': 'No published length to draw it from', Sights: 'Too small to show at this size', Trigger: 'The factory trigger is shown', 'Charging handle': 'Too small to show at this size', Safety: 'Too small to show at this size', Follower: 'Inside the magazine tube', 'Shell lifter': 'Inside the receiver', 'Optic plate': 'A thin plate under the red dot', 'Barrel work': 'Work done on the barrel itself', 'Finish work': 'A change to the finish or edges', 'Grip texture': 'A texture cut into the frame', Zeroing: 'A service, with nothing to see', 'Trigger job kit': 'Inside the frame', Controls: 'Too small to show at this size', Hammer: 'Too small to show at this size', 'Rear bag': 'It sits under the stock when you shoot', 'Wind meter': 'You hold it in your hand', 'Heat shield': 'No side view of it yet', 'Switch mount': 'Too small to show at this size', 'Sling swivels': 'Too small to show at this size', Sharpener: 'A separate tool', Trainer: 'A separate blunt copy',
    Stock: 'The factory stock is shown', Brace: 'The factory brace is shown', Handguard: 'The factory handguard is shown', Grips: 'The factory grips are shown', Grip: 'The factory grip is shown', 'Muzzle device': 'The factory muzzle device is shown', 'Suppressor insert': 'Inside the back of the suppressor', 'Suppressor collar': 'Inside the back of the suppressor', 'Grip module': 'The factory grip is shown', 'Sling loops': 'Too small to show at this size', 'Sling mount': 'Too small to show at this size', 'Threaded barrel': 'Inside the slide, apart from its threads', 'Slide release': 'Too small to show at this size', 'Magazine extension': 'The magazine you picked already covers it', Ammunition: UNSEEN.Ammunition };

  // Handguards for a rifle sold whole: published length in hundredths of an inch (0: as long as the factory one), and whether it is railed all round.
  const HANDS = { 'MI-AK': [0, true], 'MAG619-BLK': [0], 'MAG586-BLK': [1170], 'MI-AKMDI': [600], 'MI-AK-ALPHA-6': [600], 'GKR-10MS': [1000], 'MI-AKMDI-M70': [600], 'MI-AKMDI-M92': [0] };
  const pistolDot = (x, deck, [len, h, closed]) => { const a = x - len / 2, z = x + len / 2; return closed
    ? join([poly([[a, deck], [a, deck - h + 12], [a + 10, deck - h], [z - 10, deck - h], [z, deck - h + 12], [z, deck]]), rect(a + 14, deck - h + 14, len - 28, h - 44, 'm', 5), rect(z - 14, deck - h + 14, 7, h - 34, 'h', 3), rect(a, deck - 16, len, 4, 'd')])
    : join([poly([[a, deck], [a, deck - 34], [z - 76, deck - 38], [z - 50, deck - h], [z - 6, deck - h], [z, deck - h + 8], [z, deck]]), rect(a + 10, deck - 28, len - 92, 12, 'm', 4), poly([[z - 60, deck - 40], [z - 42, deck - h + 12], [z - 16, deck - h + 12], [z - 16, deck - 40]], 'h'), rect(a + 24, deck - 22, 22, 9, 'd', 3)]); };
  const pistolLamp = (x, y, [len, h], far) => { const z = Math.max(x + len, Math.min(far - 6, x + len + 40)), a = z - len, c = y + h / 2 + 6, r = h / 2; return join([rect(a + 34, y - 6, len * .5, 34, 'b', 6), poly([[a, c - r * .55], [a + 20, c - r * .8], [z - len * .34, c - r * .8], [z - len * .26, c - r], [z - 5, c - r], [z, c - r + 6], [z, c + r - 6], [z - 5, c + r], [z - len * .26, c + r], [z - len * .34, c + r * .8], [a + 20, c + r * .8], [a, c + r * .55]]), rect(a + 26, c - r * .55, len * .5, r * .5, 'm', 6), rect(z - len * .24, c - r * .72, len * .19, r * .5, 'h', 5), rect(a + 6, c - r * .3, 12, r * .6, 'd', 3), rect(z - 12, c - r + 5, 4, h - 10, 'd')]); };
  const roundCan = (x, [len, r, kind]) => kind === 'osprey'
    ? join([poly([[x, -54], [x + 14, -62], [x + len - 8, -62], [x + len, -54], [x + len, 104], [x + len - 8, 112], [x + 14, 112], [x, 104]]), rect(x + 12, -48, len - 24, 26, 'm', 6), rect(x + 12, -40, len - 24, 9, 'h', 4), rect(x + 60, -62, 5, 174, 'd'), rect(x + len - 60, -62, 5, 174, 'd')])
    : turned([[x, r * .72], [x + 26, r * .72], [x + 34, r - 3], [x + 44, r], [x + len - 12, r], [x + len, r - 8]], { rings: [x + 34, x + 90, x + len - 40] });
  /** The part of a longer magazine that hangs below the one in the photo. */
  const longer = ([x, y, lean], wide, by) => { const k = Math.tan(lean * Math.PI / 180), w = wide / 2 * .86, at = d => x + k * d, slab = (a, b, r, cls) => poly([[at(a) - r, y + a], [at(a) + r, y + a], [at(b) + r, y + b], [at(b) - r, y + b]], cls); return join([slab(-64, by, w), slab(-52, by - 26, w * .5, 'm'), slab(by - 20, by + 4, w + 6), slab(by - 14, by - 8, w, 'h')]); };
  /** The same for a magazine that curves, like an AK's: it keeps turning by `bend` degrees an inch. */
  const curved = ([x, y, lean], wide, by, bend) => {
    const steps = 16, len = by + 34, turn = i => (lean + bend * (len * i / steps - 34) / 100) * Math.PI / 180, mid = [[x - 34 * Math.sin(turn(0)), y - 34 * Math.cos(turn(0))]];
    for (let i = 1; i <= steps; i++) { const a = turn(i - .5), [px, py] = mid[i - 1]; mid.push([px + Math.sin(a) * len / steps, py + Math.cos(a) * len / steps]); }
    const band = (l, r, a = 0, b = steps) => { const side = o => mid.slice(a, b + 1).map(([px, py], i) => [px + o * Math.cos(turn(a + i)), py - o * Math.sin(turn(a + i))]); return [...side(l), ...side(r).reverse()]; }, w = wide / 2;
    return join([poly(band(-w, w)), poly(band(-w * .62, -w * .38, 1, steps - 1), 'm'), poly(band(-w * .1, w * .14, 1, steps - 1), 'm'), poly(band(w * .42, w * .62, 1, steps - 1), 'm'), poly(band(-w - 7, w + 7, steps - 1)), poly(band(-w, w, steps - 1).map(([a, b]) => [a, b - 6]), 'h')]);
  };
  const drum = ([x, y], r) => ({ svg: [['b', r], ['m', r * .8], ['b', r * .62], ['h', r * .2]].map(([c, q]) => `<circle class="${c}" cx="${n(x)}" cy="${n(y + r * .55)}" r="${n(q)}"/>`).join(''), box: [x - r, y - r * .45, x + r, y + r * 1.55] });
  const shells = ([x, y]) => join([rect(x - 290, y - 60, 580, 150, 'b', 8), ...Array.from({ length: 6 }, (_, i) => join([rect(x - 270 + i * 92, y - 130, 80, 200, 'm', 8), rect(x - 270 + i * 92, y + 62, 80, 50, 'h', 4), rect(x - 256 + i * 92, y - 120, 12, 176, 'h', 5)])), rect(x - 290, y - 30, 580, 36, 'd', 4)]);

  /** Where things attach on a complete gun or knife, for the version picked. Most versions share one outline; a longer slide or another stock has its own. */
  root.armSpot = (arm, sku) => { const s = root.ARM_SPOTS?.[arm.id]; return s && (root.ARM_SPOTS[s.versions?.[sku]] ?? s); };
  /** Like assemble, for a gun or knife sold whole: its own picture, with the add-ons you pick placed on it. */
  root.assembleArm = function assembleArm(arm, picks) {
    const S = root.armSpot(arm, picks[0]?.sku), items = [], unseen = [], seen = new Set(), on = new Map(picks.filter(p => p.part && p.sku).map(p => [p.role, p]));
    const get = r => on.get(r), sku = r => on.get(r)?.sku, main = picks[0], [wide] = S.size, muz = S.muzzle, knife = !muz, pistol = !!S.rail;
    const add = (role, piece, move, extra) => { if (!piece || !on.has(role)) return; seen.add(role); items.push({ role, sku: sku(role), name: get(role).part.name, move, ...piece, ...extra }); };
    const k = pistol ? .5 : 1, threaded = main.fit?.threaded || get('Threaded barrel'), can = sku('Suppressor'), rail = S.opt?.[1];
    if (get('Sling') && S.butt) add('Sling', webbing([S.butt[0], S.butt[1]], [S.front[0], S.front[1]], 620, /PADDED|PB/.test(sku('Sling'))), [0, 420]);
    if (pistol && get('Threaded barrel')) add('Threaded barrel', turned([[muz - 20, 26], [muz + 50, 26], [muz + 56, 22]], { rings: [muz + 8, muz + 18, muz + 28, muz + 38] }), [300 * k, 0]);
    const tube = sku('Magazine tube'); if (tube === '08200' && S.tube) add('Magazine tube', turned([[S.tube[0] - 30, 52], [S.tube[0] + 40, 52], [S.tube[0] + 48, 47], [S.tube[0] + 540, 47], [S.tube[0] + 556, 38]], { y: S.tube[1], rings: [S.tube[0] + 40, S.tube[0] + 500] }), [420, 60]);
    /* extensions behind the main silhouette */
    const mag = get('Magazine')?.part, foot = S.well ?? S.mag;
    // Draw the extension under the traced base so its upper edge follows the original contour.
    if (mag && S.mag) {
      const bend = BEND[main.fit?.chamber], have = S.holds ?? main.part.specs?.rounds ?? 0, extra = (mag.specs?.rounds ?? 0) - have, by = Math.min(bend ? 760 : 520, extra * (PER[main.fit?.chamber] ?? 20));   // S.holds: what the magazine in the picture takes, when the version picked comes with another
      if (/drum/i.test(mag.name)) add('Magazine', drum(S.mag, 210), [0, 300 * k]);
      else if (by > 24 && bend) add('Magazine', curved(S.mag, WIDE[main.fit?.chamber], by, bend), [0, 300]);
      else if (by > 24) add('Magazine', longer(pistol ? [S.mag[0], S.mag[1], -S.mag[2]] : S.mag, S.mag[3] ?? WIDE[main.fit?.chamber] ?? 235, by), [0, 300 * k]);
      else { seen.add('Magazine'); unseen.push({ role: 'Magazine', sku: sku('Magazine'), name: mag.name, why: by < -24 ? 'It sits higher than the one shown' : 'Looks like the one shown' }); }
    }
    const more = get('Magazine extension')?.part.fit?.adds;   // a longer base for the magazine that is already in the gun
    if (more && S.mag && !items.some(i => i.role === 'Magazine')) add('Magazine extension', longer([S.mag[0], S.mag[1], -S.mag[2]], S.mag[3], more * (PER[main.fit?.chamber] ?? 20)), [0, 300 * k]);

    /* exterior details in front of the complete silhouette */
    items.push({ role: main.role, sku: main.sku, name: main.part.name, move: [0, 0], ...trace(S.shape, 0, 0) }); seen.add(main.role);
    const dev = sku('Muzzle device'), side = BRAKES[dev];
    if (dev) add('Muzzle device', side ? join([turned([[muz - 34, side[1] + 5], [muz + 16, side[1] + 5], [muz + 20, side[1]], [muz + side[0], side[1]]], { rings: [muz + 18] }), ...[.3, .52, .74].map(t => rect(muz + side[0] * t, -side[1] * .55, 22, side[1] * 1.1, 'd', 8))]) : trace(DEVICES[dev] ?? dev, muz - 175, 0), [260, 0]);
    if (get('Suppressor adapter')) add('Suppressor adapter', trace('READ-ATLAS-XL-HUB', muz - 40, 0), [420, 0]);
    if (can) {
      const direct = get('Suppressor').part.fit?.direct;   // screws on in place of the factory muzzle device, so it covers it
      const at = direct ? muz - 110 : muz + (pistol ? threaded ? 6 : 0 : dev ? -140 : 0) + (get('Suppressor adapter') ? 60 : 0);
      const cover = can === 'OCL-POLONIUM-30' ? polonium(at) : CANS[can] ? roundCan(at, CANS[can]) : trace(can, at, 0);
      // Some variants use the plain silhouette even with a threaded tip. Bridge the exposed seam.
      const seam = cover && pistol && !get('Threaded barrel') && at > muz ? rect(muz - 6, -21, at - muz + 10, 42, 'b') : null;
      if (cover) add('Suppressor', seam ? join([seam, cover]) : cover, [600 * k, 0]);
    }

    if (get('Compensator')) add('Compensator', join([poly([[muz - 4, rail + 2], [muz + 96, rail + 2], [muz + 108, rail + 16], [muz + 108, rail + 92], [muz - 4, rail + 92]]), rect(muz + 24, rail - 1, 22, 26, 'd', 3), rect(muz + 60, rail - 1, 22, 26, 'd', 3), rect(muz + 6, rail + 40, 90, 14, 'm', 4)]), [240, 0]);
    if (get('Magwell') && foot) { const w = (S.well ? foot[2] : foot[3] ?? 118) / 2, [x, y] = foot; add('Magwell', poly([[x - w - 6, y - 62], [x + w + 8, y - 62], [x + w + 18, y - 22], [x - w - 18, y - 22]]), [0, 180 * k]); }

    /* on top */
    let deck = rail, base = get('Optic mount');
    // Rail as measured on the gun, or published for the mount: where it starts and ends. Glass goes where your eye can use it: about 6 inches behind the trigger, or as far back as the rail lets it.
    const plate = S.trig ? base?.part.fit?.rail ?? (main.fit?.needsBase ? null : main.fit?.rail) ?? null : null, from = plate && S.trig - plate.back * 100, to = plate && from + plate.length * 100;
    const place = (g, need) => Math.max(from - g.foot[0] * 100, Math.min(S.trig - 600 + g.relief * 100, to - need * 100 - g.foot[0] * 100));
    if (base?.part.fit?.fits && S.opt && (main.fit?.needsBase || main.fit?.platform)) {   // clamps to the rail on the side of the receiver and reaches over the top
      const [x, len] = plate ? [(from + to) / 2, plate.length * 100] : [S.opt[0], sku('Optic mount') === 'SM-13' ? 760 : 560], top = rail - 34;
      add('Optic mount', join([poly([...teeth(x - len / 2, x + len / 2, top), [x + len / 2, rail - 4], [x + 150, rail + 6], [x + 120, 70], [x - 150, 70], [x - 180, rail + 6], [x - len / 2, rail - 4]]), rect(x - 130, 24, 230, 34, 'm', 6), rect(x - 60, rail + 26, 100, 40, 'd', 8)]), [0, -200]); deck = top;
    } else if (base && S.opt) { const len = plate ? plate.length * 100 : /1301|1437|2814|2815/.test(sku('Optic mount')) ? 260 : 520, x = plate ? (from + to) / 2 : S.opt[0]; add('Optic mount', { svg: `<path class="b" d="${pathOf([...teeth(x - len / 2, x + len / 2, rail - 24), [x + len / 2, rail + 8], [x - len / 2, rail + 8]])}"/>`, box: [x - len / 2, rail - 24, x + len / 2, rail + 8] }, [0, -200]); deck = rail - 24; }
    const scope = sku('Scope');
    if (scope && S.opt) {   // rings sit either side of the turrets, on the rail
      const ringed = get('Scope rings'), glass = get('Scope').part.fit?.glass, [turret] = SCOPES[scope] ?? (ONEX[scope] ? [razorDial(ONEX[scope])] : [660]), [h, wide] = ringed || !get('Scope mount') ? RINGS[sku('Scope rings')] ?? [110, 1] : [MOUNTS[sku('Scope mount')]?.[1] ?? 150, 1], y = deck - h, mid = plate && glass ? place(glass, glass.foot[1] - glass.foot[0]) + turret : S.opt[0];
      add('Scope', scopeAt(scope, mid - turret, y), [0, -620]);
      if (get('Scope mount')) { const [key, , opt] = MOUNTS[sku('Scope mount')] ?? [null]; add('Scope mount', key ? trace(key, mid, y) : cantilever(mid, y, h, opt), [0, -420]); }
      add('Scope rings', join([mid - 160, mid + 160].map(c => trace('PR34-M', c, y, { sx: wide, sy: (h + 110) / 220 }))), [0, -420]);
      add('Scope level', join([rect(mid - 283, y - 82, 26, 164, 'b', 6), rect(mid - 304, y - 104, 68, 26, 'b', 6), rect(mid - 294, y - 98, 48, 13, 'lv', 5)]), [0, -820]);
    }
    const holo = sku('Holographic sight'), dot = sku('Red dot'), up = [0, -420 * (pistol ? .6 : 1)]; let kitBit = null;
    /* a magnifier goes right behind the sight, at the end of the rail nearest your eye */
    const kit = HOLO[holo]?.[2], flip = sku('Magnifier') ?? kit, eyed = (get('Magnifier') ?? get('Holographic sight'))?.part.fit?.glass; let next = null;
    if (flip && S.opt) {
      const seat = get(holo ? 'Holographic sight' : 'Red dot')?.part.fit?.size?.foot ?? [.1, 3], x = plate && eyed ? place(eyed, eyed.long - eyed.foot[0] + seat[1]) : S.opt[0] - 390; next = x + (eyed?.long ?? 3.9) * 100 + 8;
      if (get('Magnifier')) add('Magnifier', flipAt(flip, x, deck, holo ? 141 : AXIS[dot]), [-160, -420]); else kitBit = flipAt(kit, x, deck);
    }
    if (dot && S.opt) {
      // Traces have different origins and some include a deep foot. Align the bottom, not the origin.
      const x = flip && !holo ? next + (shapeOf(dot) ? (boxOf(dot)[2] - boxOf(dot)[0]) / 2 : 100) : S.opt[0] - (holo ? 170 : 0), seat = deck + (pistol ? 8 : 5);
      if (DOTS[dot]) add('Red dot', pistolDot(x, seat, DOTS[dot]), up);
      else if (shapeOf(dot)) {
        const [left, , right, bottom] = boxOf(dot);
        const lift = flip && !holo && dot === 'PA-MICROPRISM' ? 31 : 0, piece = trace(dot, x - (left + right) / 2, seat - bottom - lift);   // on its riser, so it looks through the magnifier's middle
        add('Red dot', piece, up); if (lift) add('Red dot', rect(x - 82, seat - 12 - lift, 150, lift + 34, 'b', 4), up);   // the riser is a piece of its own, so the sight keeps its traced shape
      }
    }
    if (holo && S.opt) {
      const [key, lift] = HOLO[holo] ?? ['EOTECH-XPS2-300', 0], x = flip ? next : S.opt[0] + (dot ? 40 : -190), y = deck + 6 - lift;
      add('Holographic sight', join([kitBit, lift ? rect(x + 12, y - 12, 238, lift + 12, 'b', 6) : null, trace(key, x, y - boxOf(key)[3])]), up);
    }
    if (get('IR laser') && S.laser) { const l = sku('IR laser'), [x, y] = S.laser; add('IR laser', l === 'HOLO-IRIS-GR3' ? trace(l, x, y) : root.laserPic(l, x, y), [260, -420]); }

    /* on the front end */
    // The housing and its mounting block sit behind the light in side projection.
    if (get('Forend') && S.forend) { const [a, b, c, d] = S.forend; add('Forend', join([poly([[a - 10, b + 14], [c + 10, b + 14], [c + 24, b + 40], [c + 24, d], [c, d + 16], [a, d + 16], [a - 24, d - 10]]), ...Array.from({ length: 5 }, (_, i) => rect(a + 50 + i * (c - a - 100) / 5, (b + d) / 2, 96, 22, 'd', 11)), rect(a, b + 24, c - a, 12, 'm', 5)]), [0, 360]); }
    const hand = HANDS[sku('Handguard')];
    if (hand && S.forend) {
      const [a, b, c, d] = S.forend, z = hand[0] ? a + hand[0] : c, top = hand[1] ? b : -14, slots = Array.from({ length: Math.floor((z - a - 60) / 158) }, (_, i) => rect(a + 40 + i * 158, (top + d) / 2 - 12, 126, 28, 'd', 14));
      const railed = () => [poly([...teeth(a, z, b - 10), [z, b + 20], [a, b + 20]]), poly([...teeth(a, z, d + 12).map(([x, y]) => [x, 2 * (d + 12) - y]), [z, d - 20], [a, d - 20]]), poly([...teeth(a + 20, z - 20, (b + d) / 2 - 26), [z - 20, (b + d) / 2 + 26], [a + 20, (b + d) / 2 + 26]], 'm')];
      add('Handguard', join([poly([[a, top], [z - 14, top], [z, top + 12], [z, d - 14], [z - 14, d], [a, d]]), ...(hand[1] ? railed() : slots), ...(hand[1] ? [] : [rect(a + 10, top + 8, z - a - 24, 9, 'm', 4)])]), [0, 360]);
    }
    if (get('Light mount') && S.lamp) add('Light mount', join([rect(S.lamp[0] - 330, S.lamp[1] - 20, 150, 44, 'b', 8), rect(S.lamp[0] - 318, S.lamp[1] - 12, 126, 10, 'm')]), [140, 300]);
    const lamp = sku('Weapon light');
    if (lamp && pistol && LAMPS[lamp]) add('Weapon light', pistolLamp(...S.rail, LAMPS[lamp], muz), [160, 200]);
    else if (lamp && /^6960[01]$/.test(lamp) && S.forend) { const [a, b, c, d] = S.forend; add('Weapon light', join([poly([[a - 20, b + 16], [c, b + 8], [c + 60, b + 30], [c + 60, d + 40], [c, d + 62], [a - 20, d + 24]]), ...Array.from({ length: 9 }, (_, i) => rect(a + 40 + i * (c - a - 90) / 9, b + 40, 18, d - b - 20, 'm', 6)), rect(c + 34, d - 34, 24, 62, 'h', 5)]), [0, 360]); }
    else if (lamp && S.lamp) add('Weapon light', LAMPS[lamp] ? pistolLamp(S.lamp[0] - LAMPS[lamp][0], S.lamp[1] - 20, LAMPS[lamp], S.lamp[0]) : lamp === 'SF-M340C' ? lightRound(...S.lamp) : trace(lamp, ...S.lamp), [260, 340]);
    if (get('IR light') && S.lamp) add('IR light', trace(sku('IR light'), S.lamp[0] - 60, S.lamp[1] + 96), [260, 520]);
    if (get('Foregrip') && S.under) add('Foregrip', trace(sku('Foregrip'), S.under[0] - 210, S.under[1]), [0, 420]);
    if (get('Bipod') && S.under) add('Bipod', bipod(sku('Bipod'), S.under[0] - 70, S.under[1]), [60, 560]);
    if (get('Shell carrier') && S.side) add('Shell carrier', shells(S.side), [0, 520]);

    for (const p of on.values()) if (!seen.has(p.role)) unseen.push({ role: p.role, sku: p.sku, name: p.part.name, why: CLOSER[p.role] ?? 'No side view of it yet' });
    if (!knife && items.length > 1) spaceApart(items, true);
    const wrap = l => join(l.map(i => ({ svg: '', box: i.box }))).box, frame = wrap(items), apart = wrap(items.map(moved));
    const front = Math.max(wide, ...items.filter(i => /Suppressor|Compensator|Muzzle|Threaded/.test(i.role)).map(i => i.box[2]));
    return { items, unseen, clash: [], frame, apart, inches: front / 100, long: [0, front], knife, shown: S.sku, scale: Math.min(1, Math.max(.2, wide / 3400)) };
  };
  // Knife drawings use their own 1000-unit artboards. Only the artboard-to-page
  // conversion is shared. The selected SKU supplies all contours and paint.
  function knifeDef(key, art) {
    const [outline, grip, bevel] = root.ARM_SHAPES[key];
    const { width, heel, metal, tone, detail, grain } = art;
    const finishes = {
      black: ['#222835','#485065','#272e3e','#525c71','#232b39'],
      satin: ['#778396','#d2d7df','#929faf','#e2e5ed','#929cac'],
      stone: ['#707d90','#adb8c8','#828fa6','#c7cfd9','#748399'],
      worn: ['#565764','#9a96a0','#736f7b','#aba7ae','#666874'],
      blast: ['#6c7584','#9ba7b7','#828d9f','#a5b1c3','#70798d']
    };
    const handles = {
      black: ['#4b5466','#242a38','#171b25','#343c4b'],
      blue: ['#82bbf1','#286db3','#1e518e','#4282bf'],
      navy: ['#5e5b97','#383870','#20204a','#43427a'],
      olive: ['#818369','#555944','#393c30','#666c51'],
      sand: ['#d2b993','#987c5b','#64503c','#ae8c65'],
      taupe: ['#a49e90','#776f63','#514d47','#847d71'],
      leather: ['#bf8262','#82422b','#4b2920','#965535'],
      steel: ['#e0e6eb','#a0aab9','#788395','#b5bfce']
    };
    const gradient = (id, colors, axis) => `<linearGradient id="${id}-${key}" ${axis}>${colors.map((c,i) => `<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
    const texture = grain === 'mesh' ? 'M0 0L7 7M7 0L0 7' : grain === 'rubber' ? 'M0 6L6 0L12 6L6 12Z' : 'M1 1h1M4 5h2M7 2h1M1 7h1';
    const pitch = grain === 'mesh' ? 7 : grain === 'rubber' ? 12 : 9;
    return defsOf([], `<clipPath id="cut-${key}"><path clip-rule="evenodd" d="${outline}"/></clipPath>
      ${gradient('steel', finishes[metal], `gradientUnits="userSpaceOnUse" x1="${heel}" y1="40" x2="1000" y2="-50"`)}
      ${gradient('grip', handles[tone], 'x2="0" y2="1"')}
      <pattern id="texture-${key}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse">
        <path d="${texture}" fill="none" stroke="#030914" stroke-width="1.8" opacity=".65"/>
        <path d="${texture}" transform="translate(0 1.5)" fill="none" stroke="#f3f6ff" opacity=".38"/>
      </pattern>
      <g id="s-${key}" class="shape" transform="scale(${width / 1000})" stroke-linejoin="round" stroke-linecap="round">
        <g clip-path="url(#cut-${key})">
          <path d="${outline}" fill-rule="evenodd" fill="url(#steel-${key})"/>
          <path d="${bevel}" fill="#0a1328" fill-opacity="${metal === 'black' ? .52 : .24}" stroke="#edf5ff" stroke-opacity=".35" stroke-width="1.6"/>
          ${['stone','worn'].includes(metal) ? `<path d="${outline}" fill="url(#texture-${key})" opacity="${metal === 'worn' ? .42 : .15}"/>` : ''}
          <path d="${grip}" fill="url(#grip-${key})" stroke="#111727" stroke-width="2.4"/>
          ${grain ? `<path d="${grip}" fill="url(#texture-${key})" opacity=".54"/>` : ''}
          ${detail}
        </g>
        <path class="b" style="fill:none" d="${outline}"/>
      </g>`);
  }
  /* ---------- swords ---------- */
  // Drawn from the maker's measurements, not traced: few stores photograph a whole sword straight on. SWORD_ART holds them in inches,
  // with the look (kind of guard, pommel, wrap, fullers, temper line) read off the product photos. The page works in hundredths of an inch.
  const STEEL = { bright: ['#aab4c5', '#c3ccd9', '#e9eef5', '#b4bdcc', '#98a3b6'], satin: ['#8f9aad', '#a3adbe', '#ccd3de', '#98a3b5', '#808b9f'], dark: ['#3c4457', '#4b5468', '#70798d', '#434b5f', '#333a4c'], acid: ['#6f798b', '#8b95a6', '#bcc4d0', '#7d8798', '#677183'], damascus: ['#7f8a9d', '#929db0', '#b9c1ce', '#8792a5', '#717c90'] };
  const FITTING = { steel: ['#e2e7ee', '#98a3b5', '#5f6a7e'], black: ['#596277', '#2b3141', '#161a25'], brass: ['#f1d79a', '#b98f45', '#6e4f21'], bronze: ['#d9ab7c', '#94663c', '#553720'], silver: ['#f4f6fa', '#b9c1cf', '#7b8598'], copper: ['#f0b594', '#c07a55', '#79432b'], antique: ['#8d8f93', '#5b5e66', '#2e313a'] };
  const WRAP = { black: ['#4a5165', '#262b39', '#141824'], brown: ['#9a6a49', '#67422b', '#3b2518'], red: ['#b14a4d', '#7a2a30', '#43161b'], blue: ['#5c7fb4', '#33507f', '#1b2c49'], green: ['#5f7d66', '#3a5241', '#202f26'], tan: ['#c9a67b', '#96744e', '#5b442c'], white: ['#e8e6df', '#bab5a8', '#807b6f'], wire: ['#d5dbe4', '#8d98ab', '#535e72'], wood: ['#b07f55', '#7b5334', '#46301f'], slab: ['#59606f', '#343a47', '#1d212b'], camo: ['#7d8aa3', '#4a5570', '#2b3347'] };
  function swordDef(key, s) {
    if (s.set) return defsOf([], `<g id="s-${key}" class="shape sword">${s.set.map((k, i) => `<use href="#s-${k}" x="${i * 200}" y="${i * 380}"/>`).join('')}</g>`);
    const u = v => v * 100, grip = u(s.open - s.blade), L = u(s.blade), end = u(s.open), w = u(s.width), tw = u(s.tip ?? s.width * .62), bend = u((s.curve ?? 0) * 4), point = u(s.point ?? s.width * (s.kind === 'katana' ? 1.15 : 2.2));
    const lift = x => x <= grip ? (x - grip) * -bend / L * .06 : -bend * ((x - grip) / L) ** 2, turn = x => x <= grip ? -bend / L * .06 : -2 * bend * (x - grip) / L / L;   // where the middle of the sword runs, and its slope
    const at = (x, off) => { const a = Math.atan(turn(x)); return [x - Math.sin(a) * off, lift(x) + Math.cos(a) * off]; };
    const half = x => { const t = (x - grip) / L, belly = s.belly ? s.belly * w * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 2 * .5 : 0; const near = s.notch ? Math.min(1, (x - grip) / u(s.notch)) : 1; return ((w + (tw - w) * t ** (s.taper ?? 1)) / 2 + belly) * (near < 1 ? .62 + .38 * near ** 5 : 1); }, body = end - point, N = s.notch ? 90 : 26, run = (a, b, off, k = N) => Array.from({ length: k + 1 }, (_, i) => { const x = a + (b - a) * i / k; return at(x, off(x)); });
    const path = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join(''), shape = pts => path(pts) + 'Z', q = (c, a) => `<path fill="url(#${c}-${key})" ${a ?? 'stroke="#0c101a" stroke-width="3"'} `;
    // The blade: spine above, edge below. A katana's point sweeps up to the spine; a straight sword's closes on its middle.
    const spine = run(grip, body, x => -half(x)), edge = run(grip, body, half), T = half(body), one = ['katana', 'saber', 'cutter'].includes(s.kind), tipAt = t => at(body + point * t, one ? T * (1 - 2 * t ** (s.kind === 'katana' ? 2.3 : 1.9)) : T * (1 - t ** (s.round ?? 1.7)));
    const under = Array.from({ length: 12 }, (_, i) => tipAt((i + 1) / 12)), over = one ? [at(end, -T)] : Array.from({ length: 11 }, (_, i) => { const t = (i + 1) / 12; return at(body + point * t, -T * (1 - t ** (s.round ?? 1.7))); });
    const square = s.kind === 'cutter' && s.square, blade = shape(square ? [...spine, at(end, -T), at(end - point * .25, T), ...edge.reverse()] : [...spine, ...over, ...(one ? under.reverse().slice(1) : [...under].reverse()), ...edge.reverse()]);
    const line = (a, b, off) => path(run(a, b, off)), D = [];
    if (s.kind === 'katana') {
      const ridge = x => -half(x) * .14, wave = x => half(x) * (.44 + .1 * Math.sin((x - grip) / (s.wave === 'straight' ? 1e5 : 34)) + (s.wave === 'straight' ? 0 : .07 * Math.sin((x - grip) / 13 + 1)));
      D.push(`<path d="${shape([...run(grip, body, wave, 150), ...run(grip, body, half, 40).reverse()])}" fill="#f6f9ff" opacity=".5"/>`, `<path d="${shape([...run(grip, body, x => -half(x)), ...run(grip, body, ridge).reverse()])}" fill="#0d1322" opacity=".26"/>`, `<path d="${line(grip, body, ridge)}" class="hair"/>`, `<path d="${path([at(body, -T * .14), at(body + 6, T)])}" class="hair"/>`, `<path d="${path([at(body, -T * .14), at(end - point * .1, -T * .72)])}" class="hair"/>`);
      if (s.groove) D.push(`<path d="${shape([...run(grip, grip + L * .66, x => -half(x) * .78), ...run(grip, grip + L * .66, x => -half(x) * .34).reverse()])}" fill="#0b1120" opacity=".5"/>`);
    } else {
      const far = grip + L * (s.fuller ?? 0), lanes = s.lanes ?? 1, deep = s.deep ?? .34;
      if (s.fuller) for (let i = 0; i < lanes; i++) { const c = one ? -.42 : lanes === 1 ? 0 : (i - (lanes - 1) / 2) * .46, r = deep / lanes ** .7; D.push(`<path d="${shape([...run(grip, far, x => half(x) * (c - r)), at(far + 40, half(far) * c), ...run(grip, far, x => half(x) * (c + r)).reverse()])}" fill="#0b1120" opacity=".34"/>`, `<path d="${line(grip, far, x => half(x) * (c + r))}" class="shine"/>`); }
      if (!one && (s.fuller ?? 0) < .95) D.push(`<path d="${line(s.fuller ? far + 40 : grip, end - 6, () => 0)}" class="hair"/>`);
      if (!one) D.push(`<path d="${shape([...run(grip, body, () => 0), at(end, 0), ...[...under].reverse(), ...run(grip, body, half).reverse()])}" fill="#0b1120" opacity=".16"/>`);
      if (one) D.push(`<path d="${line(grip + 20, body, x => half(x) * .45)}" class="hair"/>`);
    }
    if (s.steel === 'damascus') D.push(...Array.from({ length: 9 }, (_, i) => `<path d="${path(run(grip, body, x => half(x) * (-.85 + i * .21 + .09 * Math.sin(x / 21 + i * 1.7)), 90))}" fill="none" stroke="#1c2436" stroke-width="2.2" opacity=".32"/>`));
    if (s.steel === 'acid') { let r = 7; const next = () => (r = r * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const x = grip + L * next(), y = half(x) * (next() * 2 - 1), a = 26 + 60 * next(), b = 8 + 16 * next(); D.push(`<path d="${shape(Array.from({ length: 9 }, (_, k) => at(x + Math.cos(k * .7) * a * (.6 + .5 * next()), y + Math.sin(k * .7) * b * (.6 + .6 * next()))))}" fill="${i % 3 ? '#1b2230' : '#e8edf5'}" opacity="${i % 3 ? .4 : .2}"/>`); } }   // etched camouflage
    // The handle
    const H = [], thick = u(s.gripWide ?? 1.1) / 2, cap = u(['wheel', 'disc'].includes(s.pommel ?? (s.kind === 'katana' ? '' : 'wheel')) ? (s.pommelWide ?? 1.9) - .06 : s.cap ?? (s.kind === 'katana' ? .45 : s.pommel === 'none' ? .02 : 1.9)), neck = s.hilt === 'none' ? 0 : s.hilt === 'spur' ? -4 : u(s.thick ?? .25), g0 = cap, g1 = grip - neck, waist = x => thick * (s.waist ? 1 - .13 * Math.cos((x - g0) / (g1 - g0) * Math.PI * 2) * (s.waist === true ? 1 : s.waist) : 1);
    const barrel = shape([...run(g0, g1, x => -waist(x), 16), ...run(g0, g1, waist, 16).reverse()]);
    H.push(`${q('wrap')}d="${barrel}"/>`);
    if (s.braid) {   // crossed cord over ray skin: a row of pale diamonds down the middle
      const k = Math.max(5, Math.round((g1 - g0) / 72)), step = (g1 - g0 - 16) / k; for (let i = 0; i < k; i++) { const x = g0 + 8 + step * (i + .5); H.push(`<path d="${shape([at(x - step * .36, 0), at(x, -thick * .5), at(x + step * .36, 0), at(x, thick * .5)])}" fill="${s.skin ?? '#d9d3c4'}"/><path d="${path([at(x - step / 2, -thick), at(x + step / 2, thick)])}${path([at(x - step / 2, thick), at(x + step / 2, -thick)])}" fill="none" stroke="#000" stroke-opacity=".34" stroke-width="3"/>`); }
      H.push(`<path d="${shape([at(g0 + (g1 - g0) * .58, -9), at(g0 + (g1 - g0) * .73, -7), at(g0 + (g1 - g0) * .73, 8), at(g0 + (g1 - g0) * .58, 9)])}" fill="url(#fit-${key})" opacity=".8"/>`);
    } else if (s.screws) { for (const f of s.screws) { const [cx, cy] = at(g0 + (g1 - g0) * f, 0); H.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="13" fill="#10131c" stroke="#8993a8" stroke-width="4"/>`); } if (s.charm) H.push(`<path d="${shape([at(g0 + (g1 - g0) * .6, -14), at(g0 + (g1 - g0) * .7, -20), at(g0 + (g1 - g0) * .8, -10), at(g0 + (g1 - g0) * .77, 16), at(g0 + (g1 - g0) * .63, 14)])}" fill="url(#collar-${key})" opacity=".9"/>`);
    } else { const k = s.wrap === 'wire' ? 34 : s.turns ?? 0; for (let i = 1; i < k; i++) { const x = g0 + (g1 - g0) * i / k; H.push(`<path d="${path([at(x - 5, -waist(x)), at(x + 5, waist(x))])}" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="3"/>`); } for (const f of s.risers ?? []) { const x = g0 + (g1 - g0) * f; H.push(`${q('wrap')}d="${shape([at(x - 9, -waist(x) - 5), at(x + 9, -waist(x) - 5), at(x + 9, waist(x) + 5), at(x - 9, waist(x) + 5)])}"/>`); } }
    H.push(`<path d="${shape([...run(g0, g1, x => -waist(x) * .8, 16), ...run(g0, g1, x => -waist(x) * .45, 16).reverse()])}" fill="#fff" opacity=".1"/>`);
    // The pommel
    const P = (r, x = cap / 2) => `<circle cx="${n(x)}" cy="${n(lift(x))}" r="${n(r)}" fill="url(#fit-${key})" stroke="#0c101a" stroke-width="3"/>`, y0 = lift(cap / 2), pw = u(s.pommelWide ?? 1.9) / 2, lathe = l => `${q('fit')}d="${shape([...l.map(([f, r]) => [cap * f, y0 - pw * r]), ...[...l].reverse().map(([f, r]) => [cap * f, y0 + pw * r])])}"/>`;
    H.push({ wheel: () => P(pw, pw) + P(pw * .62, pw) + `<circle cx="${n(pw)}" cy="${n(lift(pw))}" r="${n(pw * .3)}" fill="#0b1120" opacity=".35"/>`, disc: () => P(pw, pw), facet: () => `${q('fit')}d="${shape([[0, y0 - pw * .5], [cap * .3, y0 - pw], [cap * .75, y0 - pw * .9], [cap, y0 - pw * .5], [cap, y0 + pw * .5], [cap * .75, y0 + pw * .9], [cap * .3, y0 + pw], [0, y0 + pw * .5]])}"/><path d="${path([[cap * .3, y0 - pw], [cap * .42, y0], [cap * .3, y0 + pw]])}${path([[0, y0], [cap, y0]])}" class="hair"/>`, stopper: () => lathe([[0, .5], [.05, .72], [.2, .98], [.34, 1], [.55, .8], [.8, .56], [1, .52]]), nut: () => lathe([[0, .1], [.06, .55], [.3, .98], [.6, 1], [.85, .8], [1, .5]]), fish: () => lathe([[0, .95], [.1, 1], [.5, .72], [1, .5]]), point: () => lathe([[0, .06], [.28, .92], [.45, 1], [1, .66]]), ball: () => lathe([[0, .3], [.08, .6], [.3, .96], [.5, 1], [.7, .92], [.92, .55], [1, .5]]), cap: () => `${q('fit')}d="${shape([at(4, -thick * .8), at(12, -thick - 3), at(cap + 6, -thick - 3), at(cap + 6, thick + 3), at(12, thick + 3), at(4, thick * .8)])}"/>`, none: () => '' }[s.pommel ?? (s.kind === 'katana' ? 'cap' : 'wheel')]());
    // The guard
    const G = [], gw = u(s.guard ?? 3) / 2, gx = grip - neck, bar = (x, wide, r0, r1 = r0, y = lift(grip)) => `${q('fit')}d="${shape([[x, y - r0], [x + wide, y - r1], [x + wide, y + r1], [x, y + r0]])}"/>`;
    if (s.kind === 'katana') G.push(bar(gx - 22, 24, thick + 4), `<rect x="${n(gx + 2)}" y="${n(lift(grip) - gw)}" width="${n(neck - 4)}" height="${n(gw * 2)}" rx="8" fill="url(#fit-${key})" stroke="#0c101a" stroke-width="3"/>`, `<path d="${shape([at(grip - 2, -half(grip) - 3), at(grip + 96, -half(grip + 96) - 2), at(grip + 96, half(grip + 96) + 2), at(grip - 2, half(grip) + 3)])}" fill="url(#collar-${key})" stroke="#0c101a" stroke-width="2.4"/>`);
    else if (s.hilt !== 'none') {
      const c = u(s.sweep ?? 0), t = neck / 2, e = s.flare ?? 1, mid = grip - t, arm = d => { const up = Array.from({ length: 13 }, (_, i) => i / 12); const cx = f => mid + (s.ess ? d : 1) * c * f ** (s.late ?? 2), r = f => t * (1 + (e - 1) * f ** 3); return shape([...up.map(f => [cx(f) - r(f), y1 + d * gw * f]), ...[...up].reverse().map(f => [cx(f) + r(f), y1 + d * gw * f])]); }, y1 = lift(grip);
      if (!['bow', 'basket', 'wing', 'stirrup', 'spur', 'cloud', 'block', 'bat', 'horn', 'knuckle'].includes(s.hilt)) G.push(`${q('fit')}d="${arm(-1)}"/>`, `${q('fit')}d="${arm(1)}"/>`, bar(mid - t * 1.15, t * 2.3, half(grip) + 6)); if (s.knob) for (const d of [-1, 1]) G.push(`<circle cx="${n(mid + (s.ess ? d : 1) * c)}" cy="${n(y1 + d * (gw - 6))}" r="${n(u(s.knob) / 2)}" fill="url(#fit-${key})" stroke="#0c101a" stroke-width="3"/>`); if (s.rain) G.push(`<path d="M${n(grip - 4)} ${n(y1 - half(grip) - 8)}Q${n(grip + u(s.rain) * 1.3)} ${n(y1)} ${n(grip - 4)} ${n(y1 + half(grip) + 8)}Z" fill="url(#wrap-${key})" stroke="#0c101a" stroke-width="3"/>`);
      const tube = (d, wide = 16) => `<path d="${d}" fill="none" stroke="#0c101a" stroke-width="${wide + 6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="url(#fit-${key})" stroke-width="${wide}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="3" stroke-linecap="round"/>`;
      if (['bow', 'swept', 'basket'].includes(s.hilt)) G.push(tube(`M${n(mid)} ${n(y1 + half(grip) * .6)}C${n(mid + 40)} ${n(y1 + u(1.9))} ${n(g0 + (g1 - g0) * .55)} ${n(y1 + u(2.5))} ${n(g0 + 6)} ${n(y1 + u(1))}L${n(cap * .7)} ${n(y1 + pw * .6)}`, s.hilt === 'bow' ? 22 : 15));
      if (s.hilt === 'bow') G.push(`${q('fit')}d="M${n(mid - 14)} ${n(y1 - thick - 34)}Q${n(mid + 22)} ${n(y1 - thick - 40)} ${n(mid + 18)} ${n(y1)}Q${n(mid + 26)} ${n(y1 + thick + 26)} ${n(mid - 18)} ${n(y1 + thick + 30)}L${n(mid - 24)} ${n(y1)}Z"/>`);
      if (s.hilt === 'swept') G.push(tube(`M${n(mid)} ${n(y1 - 20)}C${n(mid + 70)} ${n(y1 - u(1.5))} ${n(mid + u(1.9))} ${n(y1 - u(1.1))} ${n(mid + u(1.85))} ${n(y1)}C${n(mid + u(1.9))} ${n(y1 + u(1.1))} ${n(mid + 70)} ${n(y1 + u(1.6))} ${n(mid)} ${n(y1 + 20)}`), tube(`M${n(mid + 10)} ${n(y1 - u(1.15))}C${n(mid + 60)} ${n(y1 - 40)} ${n(mid + 60)} ${n(y1 + 40)} ${n(mid + 10)} ${n(y1 + u(1.2))}`, 13), tube(`M${n(mid + 40)} ${n(y1 + u(1.35))}C${n(mid - 60)} ${n(y1 + u(1.7))} ${n(mid - 130)} ${n(y1 + u(1.55))} ${n(mid - 170)} ${n(y1 + u(1.62))}`, 13));
      if (s.hilt === 'basket') G.push(...[-1.55, -.8, 0, .8, 1.55].map((f, i) => tube(`M${n(mid + 34 - Math.abs(f) * 12)} ${n(y1 + u(f))}C${n(mid - 60)} ${n(y1 + u(f * 1.32))} ${n(g0 + 130)} ${n(y1 + u(f * 1.3))} ${n(g0 + 8)} ${n(y1 + u(f * .42))}`, i % 2 ? 13 : 17)), tube(`M${n(mid + 14)} ${n(y1 - u(1.62))}Q${n(mid + 50)} ${n(y1)} ${n(mid + 14)} ${n(y1 + u(1.62))}`, 17), tube(`M${n(mid - 150)} ${n(y1 - u(1.95))}Q${n(mid - 110)} ${n(y1)} ${n(mid - 150)} ${n(y1 + u(1.95))}`, 13));
      if (s.hilt === 'rings') { for (const d of [-1, 1]) G.push(tube(`M${n(mid + 14)} ${n(y1 + d * half(grip) * .8)}A${n(u(.58))} ${n(u(.58))} 0 1 ${d < 0 ? 1 : 0} ${n(mid + u(1.05))} ${n(y1 + d * half(grip) * .9)}`, 13)); if (s.bow) G.push(tube(`M${n(mid)} ${n(y1 + half(grip) * .6)}C${n(mid - 10)} ${n(y1 + u(1.9))} ${n(g0 + (g1 - g0) * .4)} ${n(y1 + u(2))} ${n(cap * .72)} ${n(y1 + pw * .8)}`, 17)); }
      if (s.hilt === 'stirrup') G.push(tube(`M${n(mid + 8)} ${n(y1 - thick)}C${n(mid + 26)} ${n(y1 - u(1.2))} ${n(mid + 60)} ${n(y1 - u(1.75))} ${n(mid + 100)} ${n(y1 - u(1.45))}`, 26), tube(`M${n(mid + 6)} ${n(y1 - 20)}L${n(mid - 26)} ${n(y1 + u(1.75))}Q${n(mid - 34)} ${n(y1 + u(2.05))} ${n(mid - 70)} ${n(y1 + u(1.98))}L${n(g0 + 40)} ${n(y1 + u(1.35))}Q${n(g0 - 4)} ${n(y1 + u(1.15))} ${n(g0 + 2)} ${n(y1 + thick * .4)}`, 24), `${q('fit')}d="M${n(g0 - 6)} ${n(y1 - thick - 8)}L${n(g0 + (g1 - g0) * .55)} ${n(y1 - thick - 10)}L${n(g0 + 20)} ${n(y1 + 6)}Q${n(g0 - 20)} ${n(y1 + thick)} ${n(g0 - 6)} ${n(y1 - thick - 8)}Z"/>`, `${q('fit')}d="${shape([[mid - 30, y1 - thick - 6], [mid + 90, y1 - half(grip) - 4], [mid + 90, y1 + half(grip) + 4], [mid - 30, y1 + thick + 6]])}"/>`);
      if (s.hilt === 'spur') G.push(`<path d="M${n(grip - 30)} ${n(y1 + thick - 8)}L${n(grip + 6)} ${n(y1 + thick + 62)}Q${n(grip + 14)} ${n(y1 + thick + 14)} ${n(grip + 66)} ${n(y1 + half(grip) - 6)}Z" fill="url(#blade-${key})" stroke="#0c101a" stroke-width="3"/>`);
      if (s.hilt === 'cloud') for (const d of [-1, 1]) G.push(`${q('fit')}d="M${n(mid - 26)} ${n(y1)}C${n(mid - 40)} ${n(y1 + d * u(.9))} ${n(mid - 60)} ${n(y1 + d * u(1.5))} ${n(mid - 4)} ${n(y1 + d * u(1.75))}C${n(mid + 30)} ${n(y1 + d * u(2))} ${n(mid + 84)} ${n(y1 + d * u(1.75))} ${n(mid + 78)} ${n(y1 + d * u(1.35))}C${n(mid + 122)} ${n(y1 + d * u(1.2))} ${n(mid + 112)} ${n(y1 + d * u(.72))} ${n(mid + 66)} ${n(y1 + d * u(.66))}C${n(mid + 40)} ${n(y1 + d * u(.7))} ${n(mid + 34)} ${n(y1 + d * u(.45))} ${n(mid + 44)} ${n(y1)}Z"/>`);
      // Cut from one plate: half of each outline, in inches from where the blade starts, mirrored. f stretches it to the guard's real width.
      const plate = { block: [[-1.45, .55], [-1.3, .85], [-1.02, 1.3], [-.1, 1.3], [.16, .86], [.42, .5], [.5, 0]], bat: [[-1.1, .62], [-.85, .7], [-.5, 1.5], [-.42, 2.2], [.06, 2.25], [.02, 1.6], [.16, .85], [.55, .5], [.3, .16], [.42, 0]], horn: [[-1.3, .6], [-.95, .74], [-.45, 1.5], [.02, 2.35], [.62, 1.86], [.34, 1.42], [.42, .98], [.78, .56], [.62, .2], [.66, 0]] }[s.hilt];
      if (plate) { const f = gw / Math.max(...plate.map(p => p[1])) / 100, half = d => plate.map(([a, b]) => [grip + a * 100, y1 + d * b * 100 * f]); G.push(`${q('fit')}d="${shape([...half(-1), ...half(1).reverse()])}"/>`, `<path d="${path(half(-1).slice(1, 5).map(([a, b]) => [a + 9, b + 14]))}" class="shine"/>`); }
      if (s.hilt === 'knuckle') { const p = l => l.map(([a, b]) => [grip + a * 100, y1 + b * 100]); H.unshift(`<path fill-rule="evenodd" fill="url(#fit-${key})" stroke="#0c101a" stroke-width="3" d="${shape(p([[-6.6, -.5], [-6.98, .28], [-6.62, .72], [-6.2, 1.02], [-5.95, 1.6], [-5.3, 1.85], [-5.05, 2.4], [-4.4, 2.35], [-3.4, 2.7], [-2.5, 2.38], [-1.7, 2.45], [-1.45, 1.9], [-.75, 1.7], [-.5, 1.2], [.1, .95], [.6, .62], [.3, -.2], [.05, -.62], [.14, -1.12], [-.16, -.98], [-.62, -.5]]))}${shape(p([[-5.9, .5], [-5.75, 1.05], [-5.1, 1.5], [-4.1, 1.95], [-3, 2], [-2, 1.72], [-1.4, 1.15], [-1.2, .5]]))}"/>`); }
      if (s.hilt === 'cup') G.push(`${q('fit')}d="M${n(mid + 6)} ${n(y1 - u(1.9))}C${n(mid + u(1.5))} ${n(y1 - u(1.5))} ${n(mid + u(1.5))} ${n(y1 + u(1.5))} ${n(mid + 6)} ${n(y1 + u(1.9))}Z"/>`);
      if (s.hilt === 'wing') G.push(`${q('fit')}d="${shape([[mid - 34, y1 - gw], [mid + 8, y1 - gw * .82], [mid + 40, y1 - half(grip) - 6], [mid + 40, y1 + half(grip) + 6], [mid + 8, y1 + gw * .82], [mid - 34, y1 + gw], [mid - 26, y1 + thick], [mid - 26, y1 - thick]])}"/>`);
    }
    const grad = (id, l, axis = 'x2="0" y2="1"') => `<linearGradient id="${id}-${key}" ${axis}>${l.map((c, i) => `<stop offset="${n(i / (l.length - 1) * 100)}%" stop-color="${c}"/>`).join('')}</linearGradient>`;
    return defsOf([], `${grad('blade', STEEL[s.steel ?? 'satin'], `gradientUnits="userSpaceOnUse" x1="${n(grip)}" y1="0" x2="${n(grip + L * .3)}" y2="${n(L * .16)}" spreadMethod="reflect"`)}${grad('fit', FITTING[s.fit ?? 'steel'])}${grad('wrap', WRAP[s.wrap ?? 'black'])}${grad('collar', FITTING[s.collar ?? 'brass'])}<clipPath id="cut-${key}"><path d="${blade}"/></clipPath>
      <g id="s-${key}" class="shape sword" stroke-linejoin="round" stroke-linecap="round">${q('blade', '')}d="${blade}"/><g clip-path="url(#cut-${key})">${D.join('')}</g><path class="b" style="fill:none" d="${blade}"/>${H.join('')}${G.join('')}</g>`);
  }
  /** Small pictures for the tabs whose things are shown in photos: a holstered pistol, and a pair of ear muffs. */
  const tabArt = (box, body) => `<svg class="gun cat-pic" viewBox="${box}" aria-hidden="true"><g class="shape">${body}</g></svg>`;
  root.TAB_ART = {
    holsters: tabArt('0 0 520 330', `
      <path class="b" d="M96 26 L322 18 Q340 18 342 34 L346 62 L330 66 Q326 78 330 92 L352 196 Q356 214 340 218 L276 232 Q262 234 258 220 L236 128 L214 120 L120 116 Q100 114 98 96Z"/>
      <path class="m" d="M262 112 L322 100 L342 196 L280 212Z"/><path class="h" d="M112 38 L318 30 L320 40 L114 48Z"/>
      <path class="b" d="M30 74 Q30 52 52 50 L236 44 Q252 44 254 60 L262 128 Q264 148 246 156 L206 168 Q190 172 184 188 L170 236 Q164 256 142 256 L74 250 Q54 248 50 228Z"/>
      <path class="m" d="M52 78 L232 70 L238 122 Q238 134 226 138 L190 148 Q170 154 164 172 L148 224 Q146 232 136 232 L84 228 Q72 226 70 214Z"/>
      <path class="h" d="M52 66 L238 58 L239 66 L52 74Z"/><circle class="b" cx="82" cy="100" r="9"/><circle class="b" cx="214" cy="92" r="9"/><circle class="b" cx="104" cy="208" r="9"/>
      <path class="b" d="M108 92 L190 88 Q198 88 199 96 L210 292 Q210 304 198 305 L128 308 Q116 308 115 296 L104 100 Q104 92 108 92Z"/><path class="m" d="M122 108 L184 105 L192 268 L132 271Z"/><path class="h" d="M128 278 L194 275 L195 290 L129 293Z"/>`),
    gear: tabArt('0 0 420 330', `
      <path class="b" d="M62 176 Q54 22 210 20 Q366 22 358 176 L330 176 Q332 54 210 52 Q88 54 90 176Z"/><path class="h" d="M92 92 Q120 38 210 36 Q300 38 328 92 Q296 54 210 52 Q124 54 92 92Z"/>
      <path class="b" d="M66 150 H92 V210 H66Z M328 150 H354 V210 H328Z"/>
      <rect class="b" x="36" y="168" width="66" height="136" rx="30"/><rect class="m" x="46" y="184" width="30" height="104" rx="15"/><rect class="b" x="98" y="180" width="26" height="112" rx="12"/><rect class="h" x="52" y="200" width="8" height="50" rx="4"/>
      <rect class="b" x="318" y="168" width="66" height="136" rx="30"/><rect class="m" x="344" y="184" width="30" height="104" rx="15"/><rect class="b" x="296" y="180" width="26" height="112" rx="12"/><rect class="h" x="360" y="200" width="8" height="50" rx="4"/>`)
  };
  /** One complete gun's, knife's or sword's picture, added to the page the first time it is needed. */
  root.armDef = key => root.SWORD_ART?.[key] ? swordDef(key, root.SWORD_ART[key]) : root.KNIFE_ART?.[key] ? knifeDef(key, root.KNIFE_ART[key]) : root.ARM_SHAPES?.[key] ? defsOf([[key, root.ARM_SHAPES[key]]]) : '';
  root.shapeDefs = () => defsOf(Object.entries(SHAPES), Object.entries(SHOES).map(([key, d]) => `<clipPath id="shoe-${key}"><path d="${d}"/></clipPath>`).join(''));
  const defsOf = (list, clips = '') => `<svg class="gun" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>${clips}${list.map(([k, [b, m, h]]) => `<g id="s-${k}" class="shape"><path class="b" fill-rule="evenodd" d="${b}"/><path class="m" fill-rule="evenodd" d="${m}"/><path class="h" fill-rule="evenodd" d="${h}"/></g>`).join('')}</defs></svg>`;
})(globalThis);
