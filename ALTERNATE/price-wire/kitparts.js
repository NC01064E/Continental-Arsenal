// Real geometry for the parts the page draws from measurements, because no store shows them straight from the side:
// magazines, barrels, sights, scope mounts, slings, lights, lasers, suppressors and the small hardware. Needs kit.js.
//
// Pure geometry, no page needed. Units are the drawings' own: hundredths of an inch, x toward the muzzle, y down, z toward you.
// Every builder reads its places and sizes out of the drawn item itself (see `read`), so a part always sits where the drawing puts it.
//
//   KIT.parts[role](item)   the geometry for a drawn item, in place: { v, idx } as kit().done() gives it, or null
//   KIT.partFor(item)       the same, but shareable: { id, at: [x, y], make() }. Items that differ only in place have one id.
(function whole(root) {
  const KIT = root.KIT; if (!KIT) return; KIT.from?.push(whole);
  const { unit, cross, sub, add } = KIT.vec, TAU = Math.PI * 2, { sin, cos, abs, min, max, sqrt, sign, round, floor, ceil, hypot } = Math;
  const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], span = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };

  /* ---------- finishes: colour as light (linear), roughness, how metallic ---------- */
  const LOOKS = {
    'part satin': [.27, .278, .29, .36, 1], 'part zinc': [.17, .175, .18, .46, .85], 'part brass': [.50, .29, .075, .27, 1], 'part copper': [.43, .17, .075, .32, 1], 'part web': [.0135, .0138, .0145, .93, 0], 'part stitch': [.05, .052, .056, .9, 0],
    'part glass': [.008, .016, .03, .05, .25], 'part ruby': [.040, .006, .014, .07, .4], 'part lamp': [.62, .64, .66, .16, 1], 'part led': [.75, .70, .28, .35, 0], 'part smoke': [.022, .024, .028, .13, 0], 'part hull': [.33, .013, .013, .38, 0], 'part vial': [.36, .62, .035, .10, 0],
    'part void': [.0004, .0004, .0005, 1, 1], 'part fde': [.21, .145, .085, .55, 0], 'part red': [.30, .012, .014, .34, .6], 'part mark': [.42, .43, .45, .55, 0], 'part gold': [.16, .095, .045, .38, .85],
    'part weave a': [.0090, .0095, .0110, .27, .1], 'part weave b': [.0135, .0142, .0162, .29, .15], 'part weave c': [.0200, .0210, .0240, .31, .2],
  };
  for (const [name, look] of Object.entries(LOOKS)) KIT.finish(name, look);
  const VOID = 'part void', SATIN = 'part satin', BRASS = 'part brass', GLASS = 'part glass';

  /* ---------- flat outlines: lists of [u, v] ---------- */
  const area = p => p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) / 2;
  const tidy = p => p.filter((q, i) => { const a = p[(i + p.length - 1) % p.length]; return hypot(q[0] - a[0], q[1] - a[1]) > .05; });
  const wound = (p, way) => area(p) * way < 0 ? p.slice().reverse() : p;
  const arc = (x, y, r, a0, a1, n = 6, ry = r) => span(n + 1, i => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [x + r * cos(a), y + ry * sin(a)]; });
  const circle = (x, y, r, n = 32, turn = 0) => span(n, i => { const a = (i + turn) / n * TAU; return [x + r * cos(a), y + r * sin(a)]; });
  /** A rectangle with its corners rounded (n steps each; 1 cuts them straight). r may be four numbers, clockwise from the top left. */
  const rect = (x0, y0, x1, y1, r = 0, n = 4) => { const [a, b, c, d] = (Array.isArray(r) ? r : [r, r, r, r]).map(v => min(v, (x1 - x0) / 2 - .01, (y1 - y0) / 2 - .01)), at = (x, y, q, s) => q > .05 ? arc(x, y, q, s, s + 90, n) : [[x, y]]; return tidy([...at(x0 + a, y0 + a, a, 180), ...at(x1 - b, y0 + b, b, 270), ...at(x1 - c, y1 - c, c, 0), ...at(x0 + d, y1 - d, d, 90)]); };
  /** Rounds the corners of any outline by r (or by r[i] for corner i). */
  const eased = (p, r, n = 3) => tidy(p.flatMap((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], R = Array.isArray(r) ? r[i] ?? 0 : r; if (!R) return [q]; const la = hypot(a[0] - q[0], a[1] - q[1]), lb = hypot(b[0] - q[0], b[1] - q[1]), k = min(R, la * .46, lb * .46), A = [mix(q[0], a[0], k / la), mix(q[1], a[1], k / la)], B = [mix(q[0], b[0], k / lb), mix(q[1], b[1], k / lb)]; return span(n + 1, j => { const t = j / n; return [0, 1].map(m => mix(mix(A[m], q[m], t), mix(q[m], B[m], t), t)); }); }));
  /** Every edge moved into the material by c. */
  const inset = (p, c) => c ? p.map((q, i) => { const n = p.length, a = p[(i + n - 1) % n], b = p[(i + 1) % n], la = hypot(q[0] - a[0], q[1] - a[1]) || 1, lb = hypot(b[0] - q[0], b[1] - q[1]) || 1, u = [-(q[1] - a[1]) / la, (q[0] - a[0]) / la], v = [-(b[1] - q[1]) / lb, (b[0] - q[0]) / lb], k = c / max(.34, 1 + u[0] * v[0] + u[1] * v[1]); return [q[0] + (u[0] + v[0]) * k, q[1] + (u[1] + v[1]) * k]; }) : p;

  /** Cuts an outline (first loop, counter-clockwise) with holes (the other loops, clockwise) into triangles. */
  function triangles(pts, loops) {
    const turn = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]), same = (a, b) => a === b || abs(pts[a][0] - pts[b][0]) + abs(pts[a][1] - pts[b][1]) < 1e-6;
    let ring = loops[0].slice(); const holes = loops.slice(1).map(h => [h, max(...h.map(i => pts[i][0]))]).sort((a, b) => b[1] - a[1]).map(h => h[0]);
    const crosses = (a, b, c, d) => !same(a, c) && !same(a, d) && !same(b, c) && !same(b, d) && turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
    holes.forEach((h, n) => {
      const s = h.reduce((m, v, i) => pts[v][0] > pts[h[m]][0] ? i : m, 0), M = h[s], walls = [ring, ...holes.slice(n)];
      const order = ring.map((v, i) => [hypot(pts[v][0] - pts[M][0], pts[v][1] - pts[M][1]), i]).sort((a, b) => a[0] - b[0]);
      const sees = i => { const v = ring[i], p = ring[(i + ring.length - 1) % ring.length], q = ring[(i + 1) % ring.length], in1 = turn(p, v, M) > 0, in2 = turn(v, q, M) > 0; if (!(turn(p, v, q) > 0 ? in1 && in2 : in1 || in2)) return false; return walls.every(w => w.every((a, j) => !crosses(M, v, a, w[(j + 1) % w.length]))); };
      const i = (order.find(o => sees(o[1])) ?? order[0])[1]; ring = [...ring.slice(0, i + 1), ...h.slice(s), ...h.slice(0, s + 1), ...ring.slice(i)];
    });
    const out = []; let i = 0, stuck = 0;
    while (ring.length > 3) {
      const n = ring.length, a = ring[(i + n - 1) % n], b = ring[i % n], c = ring[(i + 1) % n], t = turn(a, b, c);
      const ear = t > 1e-9 && !ring.some(p => !same(p, a) && !same(p, b) && !same(p, c) && turn(a, b, p) >= -1e-9 && turn(b, c, p) >= -1e-9 && turn(c, a, p) >= -1e-9);
      if (ear || abs(t) <= 1e-9 && stuck > n || stuck > 2 * n) { out.push([a, b, c]); ring.splice(i % n, 1); stuck = 0; i = i % n; if (ear) i++; if (i >= ring.length) i = 0; } else { i = (i + 1) % n; stuck++; }
    }
    out.push(ring); return out;
  }

  /* ---------- which way an outline is pushed out ---------- */
  const SIDE = (u, v, w) => [u, v, w], FRONT = (u, v, w) => [w, v, u], TOP = (u, v, w) => [u, w, v];   // seen from the side (x, y), from the muzzle (z, y), from above (x, z)

  /** Collects closed solids. Which way they face and how they shade is worked out at the end, from the shape itself. */
  function maker() {
    const solids = [], warps = [];
    const moved = p => { for (let i = warps.length - 1; i >= 0; i--) p = warps[i](p); return p; };
    /** One closed solid: its corners, and its triangles as [a, b, c, finish]. crease: edges sharper than this many degrees stay sharp. */
    function solid(pts, tris, crease = 40) {
      const seen = new Map(), P = [], id = pts.map(q => { const p = moved(q), k = `${round(p[0] * 400)},${round(p[1] * 400)},${round(p[2] * 400)}`; let i = seen.get(k); if (i === undefined) { seen.set(k, i = P.length); P.push(p); } return i; }), T = []; let vol = 0;
      for (const [a, b, c, f] of tris) { const A = id[a], B = id[b], C = id[c]; if (A === B || B === C || A === C) continue; T.push([A, B, C, f]); vol += dot(sub(P[A], P[0]), cross(sub(P[B], P[0]), sub(P[C], P[0]))); }
      if (vol < 0) for (const t of T) [t[1], t[2]] = [t[2], t[1]];
      if (T.length) solids.push({ P, T, crease });
    }
    const k = {
      solid,
      /** Everything made inside fn is put through a move, a turn or a bend first. */
      within(warp, fn) { warps.push(warp); try { fn(); } finally { warps.pop(); } },
      /** Rings of points joined one to the next. f: a finish, or (row, point) => finish. ends: loops of ring points that close it, or a fan when it has none. */
      loft(rings, { f = 'alloy', loop = false, ends = true, cap, crease } = {}) {
        const n = rings[0].length, pts = rings.flat(), T = [], fin = typeof f === 'function' ? f : () => f, R = rings.length;
        for (let j = 0; j < (loop ? R : R - 1); j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = ((j + 1) % R) * n + i, d = ((j + 1) % R) * n + (i + 1) % n, m = fin(j, i); T.push([a, b, d, m], [a, d, c, m]); }
        if (ends && !loop) for (const [j, s] of [[0, 1], [R - 1, -1]]) { const m = cap ?? fin(min(j, R - 2), 0), o = j * n; if (Array.isArray(ends)) for (const [a, b, c] of ends) T.push(s > 0 ? [o + a, o + c, o + b, m] : [o + a, o + b, o + c, m]); else { const c = pts.length; pts.push([0, 1, 2].map(q => rings[j].reduce((s, p) => s + p[q], 0) / n)); for (let i = 0; i < n; i++) T.push(s > 0 ? [c, o + (i + 1) % n, o + i, m] : [c, o + i, o + (i + 1) % n, m]); } }
        solid(pts, T, crease);
      },
      /** An outline pushed out from w0 to w1, its edges cut (or rounded, round steps) by c. holes go right through. rows: [w, inset, finish] in place of w0, w1. */
      prism(outline, w0, w1, { c = 3, c0 = c, c1 = c, round: r = 1, f = 'alloy', cap, holes = [], hf, to = SIDE, rows, crease } = {}) {
        const out = [wound(tidy(outline), 1), ...holes.map(h => wound(tidy(h), -1))], lens = out.map(l => l.length), total = lens.reduce((a, b) => a + b), z = w1 > w0 ? 1 : -1;
        if (z < 0) [w0, w1, c0, c1] = [w1, w0, c1, c0]; const edge = (w, q, s) => q ? span(r + 1, i => { const a = i / r * Math.PI / 2; return r > 1 ? [w + s * q * (1 - cos(a)), q * (1 - sin(a))] : [w + s * q * i, q * (1 - i)]; }) : [[w, 0]]; rows ??= [...edge(w0, c0, 1), ...edge(w1, c1, -1).reverse()];
        const flat = q => out.map((l, i) => inset(l, i && r > 1 ? min(q, 2.5) : q)), pts = rows.flatMap(([w, q]) => flat(q).flat().map(([u, v]) => to(u, v, w))), T = [];
        for (let j = 0; j + 1 < rows.length; j++) { let o = 0; const m = rows[j][2] ?? f; out.forEach((l, h) => { for (let i = 0; i < l.length; i++) { const a = j * total + o + i, b = j * total + o + (i + 1) % l.length, d = b + total, e = a + total, fi = h && hf || m; T.push([a, b, d, fi], [a, d, e, fi]); } o += l.length; }); }
        const loops = []; let o = 0; for (const l of lens) { loops.push(span(l, i => o + i)); o += l; }
        for (const [j, s] of [[0, -1], [rows.length - 1, 1]]) { const p = flat(rows[j][1]).flat(); for (const [a, b, d] of triangles(p, loops)) { const q = j * total; T.push(s > 0 ? [q + a, q + b, q + d, cap ?? rows[max(0, j - 1)][2] ?? f] : [q + a, q + d, q + b, cap ?? rows[0][2] ?? f]); } }
        solid(pts, T, crease);
      },
      box(x0, y0, z0, x1, y1, z1, { c = 2, f = 'alloy', r = 0, n = 3, along = 'z', ...more } = {}) { const [o, a, b, to] = along === 'x' ? [rect(z0, y0, z1, y1, r || c, r ? n : 1), x0, x1, FRONT] : along === 'y' ? [rect(x0, z0, x1, z1, r || c, r ? n : 1), y0, y1, TOP] : [rect(x0, y0, x1, y1, r || c, r ? n : 1), z0, z1, SIDE]; k.prism(o, a, b, { c, f, to, ...more }); },
      /** A round part along any line. rows: [distance along it, radius, finish, shape]. finish may be a function of the point's number, shape one of the angle that scales the radius. loop joins the last row to the first (a ring). */
      lathe(from, way, rows, { around = 32, power = 2, wide = 1, turn = 0, loop = false, f = 'alloy', crease } = {}) {
        const d = unit(way), a = unit(cross(d, abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), b = cross(d, a), e = 2 / power, dirs = span(around, i => { const t = (i + (power > 2 ? .5 : 0)) / around * TAU + turn, C = cos(t), S = sin(t); return [sign(C) * abs(C) ** e, sign(S) * abs(S) ** e * wide, t]; });
        const list = loop ? rows : [[rows[0][0], 0, rows[0][2]], ...rows, [rows.at(-1)[0], 0]], fins = []; let last = f; for (const r of list) fins.push(last = r[2] ?? last);
        k.loft(list.map(([t, r, , shape]) => dirs.map(([C, S, ang]) => { const q = shape ? r * shape(ang) : r; return add(add(add(from, d, t), a, q * C), b, q * S); })), { f: (j, i) => typeof fins[j] === 'function' ? fins[j](i, j) : fins[j], loop, ends: false, crease });
      },
      /** A section carried along a path. frames: for each path point, [across, up] directions. section: [u, v] points, or a function of the point's number. */
      sweep(path, section, { frames, f = 'alloy', loop = false, crease } = {}) {
        const n = path.length; if (!frames) { let up = null; frames = path.map((p, i) => { const t = unit(sub(path[loop ? (i + 1) % n : min(n - 1, i + 1)], path[loop ? (i + n - 1) % n : max(0, i - 1)])); if (!up) up = abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; const a = unit(cross(up, t)), b = cross(t, a); up = b; return [a, b]; }); }
        const at = typeof section === 'function' ? section : () => section, first = at(0); k.loft(path.map((p, i) => at(i).map(([u, v]) => add(add(p, frames[i][0], u), frames[i][1], v))), { f, loop, ends: loop ? false : triangles(wound(first, 1), [first.map((_, i) => i)]), crease });
      },
      wire(path, r, { around = 8, ...o } = {}) { k.sweep(path, circle(0, 0, r, around), o); },
      /** A screw head with a six-sided socket. p: the middle of its seat, way: where it points. */
      screw(p, way, r, h, { f = 'steel', socket = .5, around = 20, washer } = {}) { const hex = a => cos(Math.PI / 6) / cos(((a % (TAU / 6)) + TAU / 6) % (TAU / 6) - TAU / 12), s = r * socket * 1.08; if (washer) k.lathe(p, way, [[-1, washer, f], [1.6, washer, f], [2.4, washer - .8, f]], { around }); k.lathe(p, way, [[-1, r, f], [h - r * .14, r, f], [h, r * .86, f], [h, s, f, hex], [h - min(h * .75, r * .6), s, VOID, hex]], { around: 24 }); },
      /** Everything as one mesh, like kit().done(): place, direction, how far along from x0 to x1, and finish. */
      done(x0, x1) {
        const V = [], I = [], F = KIT.FINISHES, L = F.length, row = new Map(), fin = f => { let i = row.get(f); if (i === undefined) { i = F.indexOf(f); if (i < 0) throw new Error(`no finish called ${f}`); row.set(f, i = (i + .5) / L); } return i; };
        for (const { P, T, crease } of solids) {
          const lim = cos(crease * Math.PI / 180), near = P.map(() => []), N = [], A = [];
          T.forEach(([a, b, c], t) => { const n = cross(sub(P[b], P[a]), sub(P[c], P[a])), l = hypot(...n); N.push(l > 1e-7 ? n.map(v => v / l) : null); const ang = (p, q, r) => { const u = unit(sub(P[q], P[p])), v = unit(sub(P[r], P[p])); return Math.acos(clamp(dot(u, v), -1, 1)); }; A.push([l * ang(a, b, c), l * ang(b, c, a), l * ang(c, a, b)]); if (l > 1e-7) [a, b, c].forEach((v, i) => near[v].push(t * 3 + i)); });
          const made = P.map(() => []);
          T.forEach((tri, t) => { const n = N[t]; if (!n) return; const id = [0, 1, 2].map(i => { const v = tri[i]; let x = 0, y = 0, z = 0; for (const e of near[v]) { const m = N[floor(e / 3)]; if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < lim) continue; const w = A[floor(e / 3)][e % 3]; x += m[0] * w; y += m[1] * w; z += m[2] * w; } const l = hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const g = fin(tri[3]); let q = made[v].find(o => o[3] === g && o[0] * x + o[1] * y + o[2] * z > .9998); if (!q) { const p = P[v]; made[v].push(q = [x, y, z, g, V.length / 8]); V.push(p[0], p[1], p[2], x, y, z, clamp((p[0] - x0) / (x1 - x0 || 1)), g); } return q[4]; }); I.push(...id); });
        }
        return { v: new Float32Array(V), idx: new Uint32Array(I) };
      },
      get solids() { return solids; },
    };
    return k;
  }

  /* ---------- reading a drawn item ---------- */
  /** The points of an SVG path, one list for each piece of it. Curves are kept by their four points. */
  function trail(d, dx, dy) {
    const t = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) ?? [], out = []; let i = 0, x = 0, y = 0, c = 'M', cur = null; const n = () => +t[i++], go = () => cur.pts.push([x + dx, y + dy]);
    while (i < t.length) {
      if (/[a-zA-Z]/.test(t[i])) c = t[i++]; const r = c === c.toLowerCase(), ox = r ? x : 0, oy = r ? y : 0, C = c.toUpperCase();
      if (C === 'Z') { cur.closed = true; [x, y] = cur.from; c = 'M'; continue; }
      if (C === 'M') { x = ox + n(); y = oy + n(); out.push(cur = { pts: [], from: [x, y] }); go(); c = r ? 'l' : 'L'; }
      else if (C === 'L') { x = ox + n(); y = oy + n(); go(); } else if (C === 'H') { x = ox + n(); go(); } else if (C === 'V') { y = oy + n(); go(); }
      else if (C === 'C') { const q = [[x, y], [ox + n(), oy + n()], [ox + n(), oy + n()], [ox + n(), oy + n()]]; [x, y] = q[3]; cur.curve = q.map(([a, b]) => [a + dx, b + dy]); go(); }
      else if (C === 'A') { i += 5; x = ox + n(); y = oy + n(); go(); } else i++;
    }
    return out;
  }
  /** What an item's drawing is made of, measured from a corner of its box (or from the bore's height, for parts that care). */
  function read(item, level) {
    const first = item.svg.match(/^<use href="#s-[^"]+" transform="translate\((-?[\d.]+) (-?[\d.]+)\)/), ax = first ? +first[1] : round(item.box[0]), ay = level ? 0 : first ? +first[2] : round(item.box[1]), shapes = [];   // (from the first photo in it, if it starts with one)
    let g = [0, 0];
    for (const [tag, close, name] of item.svg.matchAll(/<(\/?)([a-zA-Z]+)\b[^>]*>/g)) {
      const a = key => tag.match(new RegExp(`\\s${key}="([^"]*)"`))?.[1], at = () => (a('transform')?.match(/translate\((-?[\d.]+) (-?[\d.]+)\)/) ?? [0, 0, 0]).slice(1).map(Number); if (close) { if (name === 'g') g = [0, 0]; continue; }
      const c = a('class') ?? '', dx = g[0] - ax, dy = g[1] - ay;
      if (name === 'g') g = at();
      else if (name === 'path') trail(a('d') ?? '', dx, dy).forEach(p => shapes.push({ k: 'path', c, p: p.pts, ...p.curve && { curve: p.curve }, ...a('stroke-dasharray') && { dash: 1 } }));
      else if (name === 'rect') { const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(q => +a(q)); shapes.push({ k: 'rect', c, b: [x + dx, y + dy, x + dx + w, y + dy + h], r: +(a('rx') ?? 0) }); }
      else if (name === 'circle') shapes.push({ k: 'circle', c, x: +a('cx') + dx, y: +a('cy') + dy, r: +a('r') });
      else if (name === 'use') { const [x, y] = at(), s = a('transform')?.match(/scale\((-?[\d.]+) (-?[\d.]+)\)/); shapes.push({ k: 'use', key: a('href').slice(3), x: x + dx, y: y + dy, sx: s ? +s[1] : 1, sy: s ? +s[2] : 1, clip: a('clip-path') }); }
    }
    return { sku: item.sku ?? '', name: item.name ?? '', role: item.role, at: [ax, ay], box: item.box.map((v, i) => round((v - (i % 2 ? ay : ax)) * 10) / 10), shapes };
  }
  const pick = (d, k, c) => d.shapes.filter(s => s.k === k && (c === undefined || s.c.split(' ')[0] === c));
  /** The [x, radius] profile of a part drawn turned, and the height of its middle. */
  const profile = p => { const n = p.length / 2, y = (p[0][1] + p[2 * n - 1][1]) / 2; return { y, rows: span(n, i => [p[i][0], (p[2 * n - 1 - i][1] - p[i][1]) / 2]) }; };
  /** A profile with its square shoulders cut by c. */
  const shouldered = (rows, f, c = 2) => rows.flatMap(([x, r], i) => { const a = rows[i - 1], b = rows[i + 1], drop = q => q && q[0] === x && q[1] < r - c ? 1 : 0; if (drop(b)) return [[x - c, r, f], [x, r - c, f]]; if (drop(a)) return [[x, r - c, f], [x + c, r, f]]; if (i === 0 || i === rows.length - 1) return i ? [[x - c, r, f], [x, r - c, f]] : [[x, r - c, f], [x + c, r, f]]; return [[x, r, f]]; });
  const threads = (x0, x1, r, { pitch = 4, deep = 2.4, f = 'steel' } = {}) => { const n = floor((x1 - x0) / pitch), p = (x1 - x0) / n; return [...span(n, i => [[x0 + i * p, r - deep, f], [x0 + (i + .5) * p, r, f]]).flat(), [x1, r - deep, f]]; };
  /** The open end of a barrel or a can: rows that turn over the edge and go down the bore. s: 1 faces the muzzle, -1 the breech. */
  const mouth = (x, r, bore, f, { s = 1, crown = 3, deep = 110, lip = 0 } = {}) => { const l = [[x - s * 2, r, f], [x, r - 2, f], ...lip ? [[x, r - lip, f], [x - s * crown, r - lip - crown, f]] : [], [x - s * crown, bore + 2, f], [x - s * (crown + 2), bore, f], [x - s * (crown + 3), bore, VOID], [x - s * deep, bore, VOID]]; return s > 0 ? l : l.reverse().map(([t, q], i, a) => [t, q, i < 2 ? VOID : f]); };
  const boreOf = t => /458|\.45\b|45 ?ACP|HK45|USP45|1911|Osprey 45|45M|BDE/i.test(t) ? 23 : /12 ?g|gauge|870|590|Benelli|1301/i.test(t) ? 36 : /9mm|Glock|Omega 9|P30|92|Hellcat|PX4|P-10/i.test(t) ? 17.8 : /300|\.30|308|7\.62|Polonium|PBS/i.test(t) ? 15.4 : /6\.5|65CM|Prefit|PXT|Hellfire/i.test(t) ? 13.2 : 11.2;
  /** One rail's teeth and the dovetail under them. slots: where each cut starts (they are 21 wide). */
  function rail(k, x0, x1, top, low, slots, { foot = 31, f = 'alloy' } = {}) {
    const S = [[-42.4, top + 12], [-42.4, top + 14.4], [-foot, top + 25], [-foot, low], [foot, low], [foot, top + 25], [42.4, top + 14.4], [42.4, top + 12]], T = [[-31.6, top], [31.6, top], [42.4, top + 10.6], [42.4, top + 12.6], [-42.4, top + 12.6], [-42.4, top + 10.6]], cut = slots.slice().sort((a, b) => a - b);
    k.prism(low > top + 27 ? S : [[-42.4, top + 12], [-42.4, top + 14.4], [-foot, max(top + 15, low)], [foot, max(top + 15, low)], [42.4, top + 14.4], [42.4, top + 12]], x0, x1, { to: FRONT, c: 1.5, f });
    let a = x0; for (const s of [...cut, null]) { const b = s === null ? x1 : s + 1.5; if (b - a > 3) k.prism(T, a, b, { to: FRONT, c: 1.1, f }); a = s === null ? a : s + 19.5; }
  }
  const slotsIn = p => { const top = min(...p.map(q => q[1])), out = []; p.forEach((q, i) => { const a = p[(i + 1) % p.length]; if (abs(q[1] - top) < .6 && a[1] > q[1] + 8 && a[0] > q[0] && a[0] - q[0] < 6) out.push(q[0]); }); return out; };
  /** The rail's own clamp: a section, seen from the front, that grips the dovetail. top: where the rail's top is; roof: how high the block above it goes. */
  const jaw = (rail, roof, low, half = 54) => [[-half, roof], [half, roof], [half, low], [38.6, low], [36, low - 2.4], [44.2, min(rail + 12.6, low - 8)], [44.2, rail + 9.6], [34, rail - .6], [-34, rail - .6], [-44.2, rail + 9.6], [-44.2, min(rail + 12.6, low - 8)], [-36, low - 2.4], [-38.6, low], [-half, low]];

  const PARTS = {}, LEVEL = new Set();
  /** Registers a builder for one or more roles. level: it needs to know how high the bore is. */
  const part = (roles, make, level) => { for (const r of [roles].flat()) { PARTS[r] = make; if (level) LEVEL.add(r); } };

  /* ---------- barrels and what goes on them ---------- */
  /** Wound carbon fibre: two sets of bands crossing at a slant, each band a little lighter or darker than the next. */
  const weave = (i, j) => { const a = floor((i + j * 2.5 + 900) / 4), b = floor((j * 2.5 - i + 900) / 4), q = (a + b) % 2 ? a * 5 : b * 7 + 3; return ['part weave a', 'part weave b', 'part weave c', 'part weave b'][q % 4]; };
  part('Barrel', (d, k) => {
    const body = pick(d, 'path', 'b')[0], { y, rows: P } = profile(body.p), f = / st/.test(` ${body.c}`) ? SATIN : 'steel', bore = boreOf(d.name), wrap = pick(d, 'path', 'w'), cuts = pick(d, 'rect', 'd').map(r => r.b), x0 = P[0][0], end = P.at(-1)[0], r1 = P.at(-1)[1], thread = P.at(-2)[0], bolt = P[0][1] > 52, from = [0, y, 0];
    // The breech: seven lugs to lock into, or the threaded tenon of a bolt action.
    if (bolt) { const tenon = P[1][0]; k.lathe(from, [1, 0, 0], [[x0 + 30, 22, VOID], [x0 + 6, 24, f], [x0 + 6, 38, f], [x0, 42, f], [x0, P[0][1] - 4, f], ...threads(x0 + 3, tenon - 8, P[0][1], { pitch: 6.2, deep: 3.4, f }), [tenon - 7, P[0][1] - 4, f], [tenon, P[0][1] - 4, f]], { around: 44 }); }
    else {
      const star = span(48, i => { const a = i / 48 * TAU, q = i % 6 < 3 ? 27 : 38; return [q * cos(a), y + q * sin(a)]; });
      k.prism(circle(0, y, P[0][1], 48), x0, x0 + 14, { to: FRONT, c0: 3, c1: 0, f, holes: [star] }); k.lathe(from, [1, 0, 0], [[x0 + 60, bore + 4, VOID], [x0 + 15, bore + 6, VOID], [x0 + 14, bore + 8, f], [x0 + 14, P[0][1], f], [x0 + 40, P[0][1], f]], { around: 48 });
    }
    const start = bolt ? P[1][0] : x0 + 40, prof = [[start, bolt ? P[2][1] : P[0][1]], ...P.filter(q => q[0] > start)], at = x => { for (let i = 1; i < prof.length; i++) if (x <= prof[i][0]) { const [a, p] = prof[i - 1], [b, q] = prof[i]; return b === a ? q : mix(p, q, (x - a) / (b - a)); } return r1; };
    let rows = shouldered(prof.filter(q => q[0] < thread || q[1] > r1 + .5), f).filter(q => q[0] <= thread);
    if (cuts.length) {      // long flutes between the first and last cut that is drawn
      const a = min(...cuts.map(c => c[0])), b = max(...cuts.map(c => c[2])), way = deep => { const n = 6, w = .3; return g => { const u = abs((((g / TAU) * n) % 1 + 1) % 1 - .5) / w; return u < 1 ? 1 - deep * sqrt(1 - u * u) : 1; }; }, zone = [[0, 0], [8, .55], [20, .85], [36, 1], [b - a - 36, 1], [b - a - 20, .85], [b - a - 8, .55], [b - a, 0]].map(([t, q]) => [a + t, at(a + t), f, way(.2 * q)]);
      rows = [...rows.filter(q => q[0] < a), ...zone, ...rows.filter(q => q[0] > b)];
    }
    if (wrap.length) {      // the carbon sleeve, between two steel collars
      const xs = wrap.flatMap(w => w.p.map(q => q[0])), a = min(...xs) - 4, b = max(...xs) + 6, n = round((b - a) / 19), wide = max(at(a), at(b)); rows = [...rows.filter(q => q[0] < a - 3), [a - 2, at(a - 2), f], [a, at(a) - 1.6, f], ...span(n + 1, i => [a + (b - a) * i / n, at(a + (b - a) * i / n) - .4, (p) => weave(p, i)]), [b, at(b) - 1.6, f], [b + 2, at(b), f], ...rows.filter(q => q[0] > b + 3)]; void wide;
    }
    rows.push([thread, r1 - 4, f], [thread + 5, r1 - 4, f], ...threads(thread + 5, end - 5, r1, { pitch: r1 > 29 ? 4.2 : 3.6, f }), ...mouth(end, r1 - 1.5, bore, f, { lip: 5, crown: 3 }));
    k.lathe(from, [1, 0, 0], rows, { around: cuts.length ? 72 : wrap.length ? 45 : 40 });
  });

  part('Threaded barrel', (d, k) => {
    const { y, rows: P } = profile(pick(d, 'path', 'b')[0].p), [x0, r] = P[0], x1 = P.at(-1)[0], f = 'steel';
    k.lathe([0, y, 0], [1, 0, 0], [[x0, r - 1, f], [x0 + 24, r - 1, f], [x0 + 24.5, r - 4, f], [x0 + 28, r - 4, f], ...threads(x0 + 28, x1 - 7, r, { pitch: 3.9, f }), ...mouth(x1, r - 3, boreOf(d.name), f, { lip: 3, crown: 2.5, deep: min(90, x1 - x0 - 8) })], { around: 40 });
  });

  part('Gas tube', (d, k) => {
    const [a, y0, b, y1] = pick(d, 'rect', 'b')[0].b, r = (y1 - y0) / 2, f = /melonit|nitride|black/i.test(d.name) ? 'steel' : SATIN;
    k.lathe([0, y0 + r, 0], [1, 0, 0], [[a + 30, 4.6, VOID], [a + 1, 5, f], [a, 6.5, f], [a, 8, f], [a + 3, r, f], [a + 16, r, f], [a + 22, r - 1.7, f], [b - 46, r - 1.7, f], [b - 42, r, f], [b - 2, r, f], [b, r - 2, f]], { around: 24 });
    k.lathe([b - 14, y0 - .4 + r, -r - .3], [0, 0, 1], [[0, 3, VOID], [2 * r + .6, 3, VOID]], { around: 14 });   // the pin's hole
  });

  part('Gas block', (d, k) => {
    const p = pick(d, 'path', 'b')[0].p, [x0, top, x1] = d.box, ys = [...new Set(p.map(q => q[1]))].sort((a, b) => a - b), low = ys.at(-1), J = (low - ys.at(-2) - 26) / 2, R = J + 13.5, y = low - 13.5 - J, tube = y - 63, boss = 21, a = Math.asin(boss / R) * 180 / Math.PI, mid = (x0 + x1) / 2;
    const ring = [...arc(0, y, R, -90 + a + 14, 270 - a - 14, 30), ...eased([[-boss - 1, y - R + 8], [-boss + 4, top + 10], [-boss + 11, top], [boss - 11, top], [boss - 4, top + 10], [boss + 1, y - R + 8]], [0, 8, 5, 5, 8, 0])];
    k.prism(ring, x0, x1, { to: FRONT, c: 3, holes: [circle(0, y, J + .4, 40), circle(0, tube, 9.3, 20)], hf: 'steel', f: 'steel' });
    for (const x of [mid - 21, mid + 21]) k.screw([x, low - 1.6, 0], [0, 1, 0], 9, 2, { f: VOID, socket: .62 });     // set screws underneath
    k.lathe([mid - 24, tube - 11, -boss + 2], [0, 0, 1], [[0, 3.4, 'bright'], [2 * boss - 4, 3.4, 'bright']], { around: 14 });
    if (/adjust|bleed/i.test(d.name)) { k.screw([x1 - .5, tube, 0], [1, 0, 0], 8.4, 1.8, { f: 'bright' }); for (const s of [1, -1]) k.prism(rect(mid - 4, tube + 4, mid + 34, tube + 11, 3), s * (boss - 3), s * (boss + 1.4), { c: 1, f: VOID }); }
    else for (const s of [1, -1]) k.prism(rect(x0 + 14, y - 9, x1 - 14, y + 9, 8), s * (R - 6), s * (R + .1), { c: 1.6, f: 'steel' });
  });

  part('Buffer', (d, k) => {
    const { y, rows: P } = profile(pick(d, 'path', 'b')[0].p), x0 = P[0][0], r = P[0][1], neck = P[1][0], flange = P[3][0], x1 = P.at(-1)[0], R = P.at(-1)[1], f = /H\d|H1|3\.8|5\.3/.test(d.name) ? 'alloy' : SATIN;
    const flats = a => { const u = ((a / TAU * 3) % 1 + 1) % 1 - .5; return min(1, .84 / cos(u * TAU / 3)); };
    k.lathe([0, y, 0], [1, 0, 0], [[x0, 25, 'rubber'], [x0 + 5, 33, 'rubber'], [x0 + 30, 35, 'rubber'], [x0 + 30, r - 4, f], [x0 + 34, r, f], [neck - 90, r, f], [neck - 88, r - 2, f], [neck - 82, r - 2, f], [neck - 80, r, f], [neck - 4, r, f], [neck, r - 4, f], [neck, P[2][1], f], [flange, P[2][1], f], [flange, R - 3, f, flats], [flange + 3, R, f, flats], [x1 - 4, R, f, flats], [x1, R - 4, f, flats], [x1, 13, f], [x1 - 6, 11, f]], { around: 48 });
    k.lathe([x0 + 46, y, -r - .4], [0, 0, 1], [[0, 4.4, 'steel'], [2 * r + .8, 4.4, 'steel']], { around: 16 });          // the roll pin that holds the bumper
  });

  part('Buffer spring', (d, k) => {
    const [x0, y0, x1, y1] = d.box, w = 3.7, R = (y1 - y0) / 2 - w, y = (y0 + y1) / 2, turns = max(12, round((x1 - x0) / 31)), n = turns * 22, L = x1 - x0 - 2 * w;
    const along = t => { const e = 1.4 / turns, s = .22, m = 1 - 2 * e + 2 * e * s; return t < e ? t * s / m : t > 1 - e ? 1 - (1 - t) * s / m : (e * s + t - e) / m; };   // closed coils at both ends
    k.wire(span(n + 1, i => { const a = i / 22 * TAU; return [x0 + w + L * along(i / n), y + R * cos(a), R * sin(a)]; }), w, { around: 7, f: /polish|17-7|JP/i.test(d.name) ? 'bright' : SATIN, crease: 60 });
  });

  /* ---------- suppressors, brakes and compensators ---------- */
  const ringsAt = d => [...new Set(pick(d, 'path', 'k').map(s => s.p[0][0]))].sort((a, b) => a - b);
  part('Suppressor', (d, k) => {
    const seam = pick(d, 'rect', 'b')[0], bore = boreOf(d.name), body = pick(d, 'path', 'b')[0].p, X = [1, 0, 0]; if (seam) { const [a, t, b, l] = seam.b; k.lathe([0, (t + l) / 2, 0], X, [[a, (l - t) / 2 - 1, 'steel'], [b, (l - t) / 2 - 1, 'steel']]); }
    if (/osprey/i.test(d.name)) {   // off-centre, so the sights clear it: a rounded box with the bore near its top
      const x0 = min(...body.map(p => p[0])), x1 = max(...body.map(p => p[0])), t = min(...body.map(p => p[1])), l = max(...body.map(p => p[1])), y = t + 62, sec = rect(-65, t, 65, l, [34, 34, 42, 42], 8), dark = pick(d, 'rect', 'd').map(r => r.b), rows = [[x0, 6], [x0 + 6, 0]];
      for (const c of dark) rows.push([c[0] - 1, 0], [c[0], 3.5, 'dark'], [c[2], 3.5], [c[2] + 1, 0]); rows.push([x1 - 6, 0], [x1, 6]);
      k.prism(sec, x0, x1, { to: FRONT, rows, f: 'alloy', holes: [circle(0, y, bore + 3, 32)], hf: VOID });
      for (const [x, s] of [[x0, -1], [x1, 1]]) k.lathe([x, y, 0], [s, 0, 0], [[-50, bore, VOID], [-1, bore, VOID], [.6, bore + 1.5, 'steel'], [.6, bore + 8, 'steel'], [-3, bore + 10, 'steel']], { around: 32 });
      for (const [z, q] of [[-44, l - 22], [44, l - 22], [-44, t + 24], [44, t + 24]]) k.screw([x1 - 1, q, z], X, 8, 2.4, { f: 'steel' });
      const g = (l + t) / 2 + 16; for (const s of [1, -1]) for (const c of [-1, 1]) k.prism(rect(x0 + 84, g + c * 13 - 5, x1 - 84, g + c * 13 + 5, 5), s * 62, s * 65.6, { c: .8, f: 'steel' });
      return;
    }
    const { y, rows: P } = profile(body), x0 = P[0][0], x1 = P.at(-1)[0], R = max(...P.map(p => p[1])), cut = ringsAt(d).filter(x => x > x0 + 24 && x < x1 - 14), f = 'steel', at = x => { let r = P[0][1]; for (let i = 1; i < P.length; i++) if (x >= P[i - 1][0] && x <= P[i][0]) { const [a, p] = P[i - 1], [b, q] = P[i]; r = b === a ? q : mix(p, q, (x - a) / (b - a)); } return r; };
    const flutes = n => a => { const u = abs(((a / TAU * n) % 1 + 1) % 1 - .5); return u < .27 ? 1 - .075 * (1 - (u / .27) ** 2) : 1; };
    let rows = [...mouth(x0, P[0][1], 27, f, { s: -1, crown: 2, deep: 30 }), ...P.slice(1, -1).map(([x, r]) => [x, r, f]), [x1 - 8, at(x1 - 8), f]].filter((r, i, l) => !i || r[0] >= l[i - 1][0] || i < 7);
    const last = rows.length, groove = x => [[x - 2.4, at(x), f], [x - 1, at(x) - 2.6, VOID], [x + 1, at(x) - 2.6, f], [x + 2.4, at(x), f]]; rows = [...rows.slice(0, 7), ...[...rows.slice(7, last), ...cut.flatMap(groove)].sort((a, b) => a[0] - b[0])];
    const band = cut.length > 1 && cut[1] - cut[0] > 40 ? [cut[0] + 6, cut[1] - 6] : [x0 + 78, x0 + 150]; rows = [...rows.filter(r => r[0] < band[0]), [band[0], at(band[0]), f], [band[0] + 9, at(band[0] + 9), f, flutes(12)], [band[1] - 9, at(band[1] - 9), f, flutes(12)], [band[1], at(band[1]), f], ...rows.filter(r => r[0] > band[1])];
    const r1 = P.at(-1)[1]; rows.push([x1 - 2, r1, f], [x1, r1 - 2.5, f], [x1, r1 * .62, f], [x1 - 5, r1 * .56, f], [x1 - 5, bore + 9, f], [x1 - 2, bore + 7, f], [x1 - 2, bore + 3, f], [x1 - 5, bore + 1.5, VOID], [x1 - 60, bore + 1.5, VOID]);
    k.lathe([0, y, 0], X, rows, { around: 72 });
    for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU, q = r1 * .8; k.lathe([x1 - .6, y + q * cos(a), q * sin(a)], X, [[-4, 3.6, VOID], [.9, 3.6, VOID]], { around: 12 }); }   // where the cap's wrench goes
  }, true);

  part('Muzzle device', (d, k) => {
    const { y, rows: P } = profile(pick(d, 'path', 'b')[0].p), R = P.at(-1)[1], x0 = P[0][0], x1 = P.at(-1)[0], nut = P[1][0], bore = boreOf(d.name) + 2, f = 'steel', ports = pick(d, 'rect', 'd').map(r => r.b).sort((a, b) => a[0] - b[0]), away = a => (abs(cos(a)) < .62 ? .46 : 1);
    const grip = a => 1 - .035 * (abs(((a / TAU * 24) % 1 + 1) % 1 - .5) < .25 ? 1 : 0), rows = [...mouth(x0, P[0][1] - 1, 30, f, { s: -1, crown: 2, deep: 24 }), [x0 + 6, P[0][1], f, grip], [nut - 5, P[0][1], f, grip], [nut - 1, P[0][1] - 1, f], [P[2][0], R - 4, f], [P[2][0] + 6, R, f]];
    for (const [a, , b] of ports) rows.push([a - 2, R, f], [a - .5, R - 1.5, f], [a, R - 1.5, VOID, g => (abs(sin(g)) > .8 ? .46 : 1)], [b, R - 1.5, f, g => (abs(sin(g)) > .8 ? .46 : 1)], [b + .5, R - 1.5, f], [b + 2, R, f]); void away;
    rows.push(...mouth(x1, R, bore, f, { lip: 9, crown: 4, deep: 50 })); k.lathe([0, y, 0], [1, 0, 0], rows, { around: 64 });
  });

  part('Compensator', (d, k) => {
    const p = pick(d, 'path', 'b')[0].p, x0 = p[0][0], x1 = max(...p.map(q => q[0])), top = p[0][1], low = max(...p.map(q => q[1])), nose = p[1][0], ports = pick(d, 'rect', 'd').map(r => r.b).sort((a, b) => a[0] - b[0]), plate = x1 - 15, half = 50, y = 0, bore = 20, f = 'steel';
    const line = [[x0, top]]; for (const [a, , b, l] of ports) line.push([a, top], [a + 2, l], [b - 2, l], [b, top]); const back = plate - x0; line.push([plate, top], [plate, low], [x0, low]); void back;
    k.prism(line, -half, half, { c: 7, f });
    const sec = rect(-half, top + 1, half, low, [12, 12, 8, 8], 3); k.prism(sec, plate, x1, { to: FRONT, c0: 0, c1: 9, f, holes: [circle(0, y, bore, 32)], hf: VOID });
    k.lathe([x1 - 3, y, 0], [1, 0, 0], [[-14, bore + 6, f], [0, bore + 6, 'bright'], [1.6, bore + 5, 'bright'], [1.6, bore + 1, 'bright'], [-.2, bore - .5, VOID], [-11, bore - .5, VOID]], { around: 32 });
    for (const [a, , b, l] of ports) k.prism(rect(a - 4, -28, b + 4, 28, 9), top + 26, l + 1.5, { to: TOP, c: 0, f: VOID });
    const g = pick(d, 'rect', 'm')[0]?.b; if (g) for (const s of [1, -1]) k.prism(rect(g[0], g[1], min(g[2], plate - 6), g[3], 5), s * (half - 4), s * (half + .8), { c: .7, f: 'alloy' });
    k.screw([mix(x0, plate, .5), low - 1.5, 0], [0, 1, 0], 9, 2, { f: 'bright' });
  }, true);

  part('Suppressor cover', (d, k) => {
    const body = pick(d, 'path', 'b')[0], X = [1, 0, 0];
    if (body) {                      // a hard ribbed shell in rings, open at both ends
      const { y, rows: P } = profile(body.p), x0 = P[0][0], x1 = P.at(-1)[0], R = max(...P.map(p => p[1])), hole = R - 13, n = floor((x1 - x0 - 40) / 46), step = (x1 - x0 - 40) / n, facet = a => 1 - .03 * (1 - abs(cos(a * 6))), f = 'polymer', rows = [[x0, hole + 2, f], [x0, R - 6, f], [x0 + 5, R - 2, f], [x0 + 16, R - 2, f], [x0 + 18, R - 8, f]];
      for (let i = 0; i < n; i++) { const a = x0 + 20 + i * step; rows.push([a + 1, R - 8, f], [a + 4, R - .5, f, facet], [a + step - 12, R - .5, f, facet], [a + step - 8, R - 8, f]); } rows.push([x1 - 18, R - 8, f], [x1 - 16, R - 2, f], [x1 - 5, R - 2, f], [x1, R - 6, f], [x1, hole + 2, f], [x1 - 2, hole, VOID], [x0 + 2, hole, VOID]);
      k.lathe([0, y, 0], X, rows, { around: 48, loop: true }); return;
    }
    const [x0, y0, x1, y1] = d.box, y = (y0 + y1) / 2, R = (y1 - y0) / 2, L = x1 - x0, f = 'part web', hole = R - 17, panels = [[.0, .1, 6], [.1, .175, 2], [.175, .36, 0], [.36, .52, 3], [.54, .76, 0], [.76, .84, 5], [.84, .955, 0], [.955, 1, 5]];
    const rows = [[x0 + 2, hole, f], [x0, hole + 3, f]]; for (const [a, b, low] of panels) { const n = max(1, round((b - a) * L / 26)); for (let i = 0; i <= n; i++) { const x = x0 + L * mix(a, b, i / n); rows.push([x + (i ? -1.5 : 1.5), R - 1.4 - low, f]); } } rows.push([x1, hole + 3, f], [x1 - 2, hole, VOID]);
    k.lathe([0, y, 0], X, rows, { around: 44, loop: true, crease: 30 });
    for (const t of [.44, .47, .5]) { const x = x0 + L * t; k.wire(span(44, i => { const a = i / 44 * TAU; return [x + 2 * sin(a * 3), y + (R - 3) * cos(a), (R - 3) * sin(a)]; }), 4, { loop: true, around: 6, f: 'part stitch', crease: 70 }); }   // the cord that draws it tight
    for (const t of [.27, .65, .9]) k.within(p => p, () => { const x = x0 + L * t, w = L * .034; k.lathe([x - w, y, 0], X, [[0, R - 6, f], [0, R - 1, f], [2, R, f], [2 * w - 2, R, f], [2 * w, R - 1, f], [2 * w, R - 6, f]], { around: 44, loop: false }); });
  });

  /* ---------- magazines ---------- */
  /** A bend that follows a drawn strip: rows of [left, right] points from top to bottom. Work in [across from the middle, distance down it, z]; it gives the place in the drawing. */
  function along(rows) {
    const mid = rows.map(([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), dir = rows.map(([a, b]) => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }), len = [0]; for (let i = 1; i < mid.length; i++) len.push(len[i - 1] + hypot(mid[i][0] - mid[i - 1][0], mid[i][1] - mid[i - 1][1]));
    const L = len.at(-1), n = mid.length, get = (l, i) => l[clamp(i, 0, n - 1)], warp = ([u, v, z]) => {
      let i = 0; while (i < n - 2 && v > len[i + 1]) i++; const s = (v - len[i]) / (len[i + 1] - len[i]), t = clamp(s), cat = (l, q) => { const [a, b, c, d] = [get(l, i - 1)[q], l[i][q], l[i + 1][q], get(l, i + 2)[q]], A = i ? a : 2 * b - c, D = i + 2 < n ? d : 2 * c - b; return .5 * (2 * b + (c - A) * t + (2 * A - 5 * b + 4 * c - D) * t * t + (3 * b - A - 3 * c + D) * t ** 3); };
      const p = [cat(mid, 0), cat(mid, 1)], e = unit([mix(dir[i][0], dir[i + 1][0], t), mix(dir[i][1], dir[i + 1][1], t), 0]), over = (s - t) * (len[i + 1] - len[i]); return [p[0] + e[0] * u - e[1] * over, p[1] + e[1] * u + e[0] * over, z];   // past either end it runs on straight
    };
    return { warp, L, half: hypot(rows[0][1][0] - rows[0][0][0], rows[0][1][1] - rows[0][0][1]) / 2, down: y => { let i = 0; while (i < n - 2 && y > mid[i + 1][1]) i++; return len[i] + (y - mid[i][1]) / (mid[i + 1][1] - mid[i][1]) * (len[i + 1] - len[i]); } };
  }
  /** A drawn strip's left and right edges, top to bottom, whichever way round it was drawn. */
  const edges = p => { if (p.length === 4) return [[p[0], p[1]], [p[3], p[2]]]; const n = p.length / 2, a = p.slice(0, n), b = p.slice(n).reverse(), flip = a[0][0] > b[0][0]; return a.map((q, i) => flip ? [b[i], q] : [q, b[i]]); };
  /** A magazine's section, seen from above: square at the back, narrower toward the bullets in front. The same number of points whatever the size. */
  const boxy = (l, r, back, front, { step = r * .35, rb = 11, rf = 15 } = {}) => [...arc(l + rb, -back + rb, rb, 180, 270, 4), [step - 8, -back], [step + 8, -front], ...arc(r - rf, -front + rf, rf, 270, 360, 5), ...arc(r - rf, front - rf, rf, 0, 90, 5), [step + 8, front], [step - 8, back], ...arc(l + rb, back - rb, rb, 90, 180, 4)];
  /** A round lying in the feed lips: case, shoulder, neck and bullet, nose toward +x. */
  function round1(k, [x, y, z], len, r, { neck = .66, straight = false } = {}) {
    const cl = len * (straight ? .74 : .775), s = cl * .81, b = r * neck; k.lathe([x, y, z], [1, 0, 0], [[0, r - 2, BRASS], [1.5, r, BRASS], [5, r, BRASS], [6, r - 3, BRASS], [10, r - 3, BRASS], [13, r, BRASS], ...straight ? [[cl, r - .8, BRASS]] : [[s, r - 1, BRASS], [cl * .885, b + 1, BRASS], [cl, b, BRASS]], [cl, b - 1.2, 'part copper'], [cl + (len - cl) * .3, b - 1.2, 'part copper'], [cl + (len - cl) * .6, b * .78, 'part copper'], [cl + (len - cl) * .85, b * .42, 'part copper'], [len, b * .12, 'part copper']], { around: 20 });
  }
  /** The rim of a box magazine: two lips that curl in over the top round. In the straight space: v is down. */
  function lips(k, l, r, half, top, f, rd, len) {
    for (const s of [1, -1]) k.prism([[s * half, top + 30], [s * half, top + 11], [s * (half - 4), top + 3], [s * (half - 14), top], [s * (half - 24), top + 1], [s * (half - 24), top + 5], [s * (half - 14), top + 5], [s * (half - 6), top + 13], [s * (half - 6), top + 30]], l + 4, mix(l, r, .66), { to: FRONT, c: 1.2, f });
    k.prism(rect(l, top + 12, l + 7, top + 32, 2), -half + 9, half - 9, { c: 1, f }); k.prism([[r - 9, top + 32], [r - 9, top + 21], [r - 2, top + 17], [r, top + 32]], -half + 12, half - 12, { c: 1, f });
    round1(k, [l + 7, top + 5 + rd, 0], len, rd);
  }

  part('Magazine', (d, k) => {
    const drums = pick(d, 'circle'); if (drums.length) return drum(d, k, drums);
    const strips = pick(d, 'path').filter(s => s.p.length >= 4), body = strips[0], use = pick(d, 'use')[0]; if (use) return boltMag(d, k);
    if (body.p.length === 4) return pistolMag(d, k, strips);
    if (body.p.length > 20) return curvedMag(d, k, strips);
    const { warp, L, half, down } = along(edges(body.p)), big = half > 135, rows = edges(strips.filter(s => s.c === 'b').at(-1).p), foot = [down((rows[0][0][1] + rows[0][1][1]) / 2), down((rows.at(-1)[0][1] + rows.at(-1)[1][1]) / 2)], flange = hypot(rows[0][1][0] - rows[0][0][0], rows[0][1][1] - rows[0][0][1]) / 2;
    const metal = strips.some(s => s.c === 'h') && foot[1] - foot[0] < 20, wide = metal ? (big ? 45 : 41) : big ? 48 : 44, front = wide - (big ? 5 : 6), t = d.name, lancer = /lancer/i.test(t), f = metal ? /stainless/i.test(t) ? SATIN : /galvan/i.test(t) ? 'part zinc' : 'alloy' : /smoke/i.test(t) ? 'part smoke' : 'polymer', lip = metal || lancer ? metal ? f : 'steel' : f, l = -half, r = half, rd = big ? 23.4 : 18.8;
    k.within(warp, () => {
      const top = 0, start = 27, ring = (v, grow = 0, side = grow) => boxy(l - grow, r + grow, wide + side, front + side).map(([u, z]) => [u, v, z]), list = [], to = foot[0] + 3, add = (v, g, s) => list.push(ring(v, g, s));
      const ribs = [], grid = [], uprights = []; for (const s of strips.slice(1)) { if (s.c !== 'm') continue; const e = edges(s.p), u0 = down((e[0][0][1] + e[0][1][1]) / 2), u1 = down((e.at(-1)[0][1] + e.at(-1)[1][1]) / 2), w = hypot(e[0][1][0] - e[0][0][0], e[0][1][1] - e[0][0][1]) / 2; if (u0 >= foot[0] - 2) continue; if (w > half) ribs.push([u0, u1]); else { const c = [(e[0][0][0] + e[0][1][0]) / 2, (e[0][0][1] + e[0][1][1]) / 2], q = warp([0, u0, 0]), a = warp([1, u0, 0]), off = (c[0] - q[0]) * (a[0] - q[0]) + (c[1] - q[1]) * (a[1] - q[1]); (u1 - u0 < 90 && lancer ? grid : uprights).push([off - w, off + w, u0, u1]); } }
      const plain = (a, b, g = 0) => { const n = max(1, ceil((b - a) / 34)); for (let i = 0; i <= n; i++) add(mix(a, b, i / n), g); };
      if (metal) {                 // stamped sheet: upright ribs standing out of the walls
        plain(start, to); k.loft(list, { f, cap: VOID, ends: true });
        for (const [a, b, u0, u1] of uprights.filter(q => q[3] - q[2] > 60)) for (const s of [1, -1]) { const z = (u, h) => s * (mix(wide, front, smooth((u - r * .35 + 8) / 16)) + h), w = (a + b) / 2, h = 9, n = ceil((u1 - u0 - 40) / 30), col = (v, m) => [[w - h * m, v, z(w, -3)], [w - h * m, v, z(w, 0)], [w - h * .55 * m, v, z(w, 2.6 * m)], [w + h * .55 * m, v, z(w, 2.6 * m)], [w + h * m, v, z(w, 0)], [w + h * m, v, z(w, -3)]]; k.loft([col(max(u0, start) + 26, .15), col(max(u0, start) + 34, 1), ...span(n, i => col(mix(max(u0, start) + 34, u1 - 14, (i + 1) / n), 1)), col(u1 - 5, .15)], { f, crease: 28 }); }
        for (const s of [1, -1]) k.lathe([-r * .55, start + 78, s * (wide - 1)], [0, 0, s], [[0, 8, f], [1.6, 7, f], [1.6, 5, VOID], [.4, 5, VOID]], { around: 18 });
        const F0 = foot[0], F1 = foot[1]; k.loft([[F0 - 1, 1, 1], [F0 + 2, flange - half, 3.5], [F1 - 3, flange - half, 3.5], [F1, flange - half - 3, 1]].map(q => ring(...q)), { f }); k.prism(rect(l + 26, -wide + 13, r - 26, wide - 13, 7), F1 - 1, F1 + 1.6, { to: TOP, c: 1.2, f });
      } else {                     // moulded: ribs that go all the way round, or a grid of raised squares
        let v = start; if (ribs.length) { for (const [a, b] of ribs) { plain(v, a - 1); add(a + 2.5, 5, 3.2); add(b - 2.5, 5, 3.2); v = b + 1; } plain(v, to); } else plain(v, to); k.loft(list, { f, cap: VOID });
        const slat = (a, b, u0, u1, z0, z1, c, m) => { const n = max(1, ceil((u1 - u0) / 30)); k.loft([[u0, 1], [u0 + c, 0], ...span(n - 1, i => [mix(u0, u1, (i + 1) / n), 0]), [u1 - c, 0], [u1, 1]].map(([v, e]) => { const t = z1 - sign(z1 - z0) * c, h = z1 - sign(z1 - z0) * c * e, q = c * e; return [[a + q, z0], [a + q, t], [a + c, h], [b - c, h], [b - q, t], [b - q, z0]].map(([u, z]) => [u, v, z]); }), { f: m }); };
        for (const [a0, , u0, u1] of grid) for (const s of [1, -1]) { const a = [-.72, -.2, .32].reduce((m, q) => abs(q * half - a0) < abs(m - a0) ? q * half : m, 1e9), b = a + .42 * half; const zs = u => s * mix(wide, front, smooth((u - r * .35 + 8) / 16)), h = u1 - u0; k.loft([[0, 0, -4], [0, 0, 0], [.05, .045, 3.2]].map(([i, j, z]) => { const w = b - a, q = [[a + w * i, u0 + h * j], [mix(a, b, .5), u0 + h * j], [b - w * i, u0 + h * j], [b - w * i, u1 - h * j], [mix(a, b, .5), u1 - h * j], [a + w * i, u1 - h * j]]; return q.map(([u, y]) => [u, y, zs(u) + s * z]); }), { f, ends: true, crease: 24 }); }
        if (lancer) k.prism(rect(l - 1, -wide - 1, r + 1, wide + 1, 12), start - 2, start + 44, { to: TOP, c: 2, f: 'steel' });   // the steel collar the lips are part of
        for (const [a, b, u0, u1] of uprights.filter(q => q[0] > r * .5)) for (const s of [1, -1]) slat(a, b, u0 + start + 8, min(u1, foot[0]) - 10, s * (front - 3), s * (front + 2.6), 1.2, f);
        if (/window/i.test(t)) for (const s of [1, -1]) { const w0 = half * .28, w1 = half * .48, n = 7, a = start + 46, b = foot[0] - 30, z = s * (front + 1); for (let i = 0; i < n; i++) k.box(w0, mix(a, b, i / n), z - s * 3, w1, mix(a, b, (i + 1) / n), z + s * 2.2, { c: 0, f: GLASS }); for (let q = a + 9; q < b - 6; q += 19) k.box(w0 + 3, q - 6.4, z, w1 - 3, q + 6.4, z + s * 3, { c: 1.6, f: BRASS }); slat(w0 - 4, w0, a - 5, b + 5, z - s * 3, z + s * 4, 1, f); slat(w1, w1 + 4, a - 5, b + 5, z - s * 3, z + s * 4, 1, f); k.box(w0 - 4, a - 5, z - s * 3, w1 + 4, a, z + s * 4, { c: 1, f }); k.box(w0 - 4, b, z - s * 3, w1 + 4, b + 5, z + s * 4, { c: 1, f }); }
        const [F0, F1] = foot, g = flange - half; k.loft([[F0 - 3, 2, 1], [F0 + 1, g - 2, 5], [F0 + 5, g, 7], [F0 + (F1 - F0) * .5, g, 7], [F0 + (F1 - F0) * .56, g - 2, 5], [F0 + (F1 - F0) * .64, g - 2, 5], [F0 + (F1 - F0) * .7, g, 7], [F1 - 6, g, 7], [F1 - 2, g - 3, 5], [F1, g - 8, 1]].map(q => ring(...q)), { f: f === 'part smoke' ? 'polymer' : f });
        k.lathe([l * .35, F1 - .8, 0], [0, 1, 0], [[0, 9, VOID], [1.2, 9, 'dark']], { around: 18 });
      }
      lips(k, l, r, wide, top, lip, rd, (r - l) * .925);
    });
  });

  /** What hangs below a pistol's grip: a straight body at the drawn slant, and its base pad. */
  function pistolMag(d, k, strips, { pad = false } = {}) {
    const S = strips.filter(s => s.c === 'b'), { warp, L, half, down } = along(edges(S[0].p)), e = edges(S[1].p), F0 = down((e[0][0][1] + e[0][1][1]) / 2), F1 = down((e.at(-1)[0][1] + e.at(-1)[1][1]) / 2), w = hypot(e[0][1][0] - e[0][0][0], e[0][1][1] - e[0][0][1]) / 2, t = d.name;
    const rifle = /308|SCAR|EV9|Scorpion|MPX|LR\/SR/i.test(t), wide = /SCAR|LR\/SR/.test(t) ? 48 : /45/.test(t) ? /1911|ETM/.test(t) ? 27 : 50 : /43X|P365|Hellcat|CC9|Shield|80X/i.test(t) ? 38 : 45, moulded = /PMAG|ETS|Glock|Shield Arms|AMAG|MPX|Scorpion/i.test(t) && !/Mec-Gar|S15/i.test(t), f = moulded ? 'polymer' : /TTI|2011|Staccato|Wilson/i.test(t) ? SATIN : 'steel', base = /red alum/i.test(t) ? 'part red' : /FDE/.test(t) ? 'part fde' : /TTI|aluminum/i.test(t) || pad ? 'alloy' : 'polymer';
    const sec = (g, s = g, b = 12) => { const R = wide + s, l = -half - g, r = half + g; return [...arc(l + b, -R + b, b, 180, 270, 4), ...arc(r - R * .8, 0, R, -90, 90, 12, R).map(([x, z]) => [r - R * .8 + (x - r + R * .8) * .8, z]), ...arc(l + b, R - b, b, 90, 180, 4)]; }, ring = (v, g, s) => sec(g, s).map(([u, z]) => [u, v, z]);
    k.within(warp, () => {
      if (pad) {                   // a longer base machined from one block, with grooves to pull on
        const rows = [[0, -4, -4], [4, 0, 0]], n = max(2, floor((F0 - 78) / 26)); for (let i = 0; i < n; i++) { const v = mix(74, F0 - 6, i / n); rows.push([v, 0, 0], [v + 2.5, -3.4, -3.4], [v + 9, -3.4, -3.4], [v + 11.5, 0, 0]); } const g = w - half; rows.push([F0 - 4, 0, 0], [F0 + 2, g, g * .8], [F1 - 5, g, g * .8], [F1, g - 5, g * .8 - 5]); k.loft(rows.map(q => ring(...q)), { f: base }); for (const s of [1, -1]) k.screw([-half * .1, F0 - 14, s * (wide - .8)], [0, 0, s], 6.4, 1.8, { f: 'bright' }); return;
      }
      const rows = [[0, -5, -5], [4, 0, 0]], steps = max(1, round((F0 - 4) / 40)); for (let i = 1; i <= steps; i++) rows.push([mix(4, F0, i / steps), 0, 0]); k.loft(rows.map(q => ring(...q)), { f });
      if (moulded && !rifle) for (let v = 82; v + 18 < F0 - 8; v += 27) for (const s of [1, -1]) k.box(-half * .72, v, s * (wide - 2), half * .42, v + 12, s * (wide + 2.2), { c: 1.6, f });
      else if (rifle) for (let v = 84; v + 20 < F0 - 6; v += 40) k.loft([[v, 0, 0], [v + 2.5, 3.6, 2.8], [v + 11, 3.6, 2.8], [v + 13.5, 0, 0]].map(q => ring(...q)), { f });
      else { for (const s of [1, -1]) if (F0 > 120) k.prism(rect(-half * .5, 74, half * .1, F0 - 8, half * .28, 5), s * (wide - 3), s * (wide + 1.8), { c: 1.4, f }); for (let v = 92; v + 8 < F0; v += 40) k.lathe([-half + .8, v, 0], [-1, 0, 0], [[-2, 5.5, VOID], [.9, 5.5, VOID]], { around: 14 }); }   // the holes at the back that show how many are left
      const g = w - half, H = F1 - F0; k.loft([[F0 - 2, 0, 1], [F0 + 1, g - 1.5, 5], [F0 + 3, g, 6.5], [F0 + H * .45, g, 6.5], [F0 + H * .5, g - 2, 4.5], [F0 + H * .62, g - 2, 4.5], [F0 + H * .67, g, 6.5], [F1 - 5, g, 6.5], [F1 - 1.5, g - 2.5, 4], [F1, g - 6, 0]].map(q => ring(...q)), { f: base });
      if (/TTI|red alum/i.test(t)) for (const s of [1, -1]) k.screw([half * .2, F0 + H * .55, s * (wide + 4)], [0, 0, s], 5, 2.6, { f: 'bright' });
    });
    void L;
  }
  part('Magazine extension', (d, k) => pistolMag(d, k, pick(d, 'path'), { pad: true }));

  /** An AK's: it keeps curving. Pressed steel, waffled, or moulded with ribs. */
  function curvedMag(d, k, strips) {
    const { warp, L, half } = along(edges(strips[0].p)), t = d.name, wide = 45, waffle = /waffle|Circle 10/i.test(t), moulded = waffle || /PMAG|XTech/i.test(t), f = moulded ? 'polymer' : 'steel', l = -half, r = half, foot = 22, g = 7;
    const ring = (v, a = 0, b = a) => [...arc(l - a + 12, -wide - b + 12, 12, 180, 270, 4), ...arc(r + a - 26, -wide - b + 26, 26, 270, 360, 6), ...arc(r + a - 26, wide + b - 26, 26, 0, 90, 6), ...arc(l - a + 12, wide + b - 12, 12, 90, 180, 4)].map(([u, z]) => [u, v, z]), n = ceil(L / 32), end = L - foot;
    k.within(warp, () => {
      const rows = [ring(0, -4), ring(3)]; let v = 3;
      if (moulded && !waffle) for (let q = 46; q + 22 < end; q += 46) { rows.push(ring(mix(v, q, .5)), ring(q - 1), ring(q + 2, 4, 3), ring(q + 13, 4, 3), ring(q + 16)); v = q + 16; } for (let i = 1; i <= n; i++) { const q = mix(v, end, i / n); if (q > v + 1) rows.push(ring(q)); } k.loft(rows, { f, crease: 34 });
      const bar = (u0, u1, v0, v1, h) => { for (const s of [1, -1]) { const m = max(1, ceil((v1 - v0) / 28)), w = (u1 - u0) / 2, c = (u0 + u1) / 2, col = (q, e) => [[c - w * e, q, s * (wide - 3)], [c - w * e, q, s * (wide - .4)], [c - w * .6 * e, q, s * (wide + h * e)], [c + w * .6 * e, q, s * (wide + h * e)], [c + w * e, q, s * (wide - .4)], [c + w * e, q, s * (wide - 3)]]; k.loft([col(v0, .3), col(v0 + 7, 1), ...span(m, i => col(mix(v0 + 7, v1 - 7, (i + 1) / m), 1)), col(v1, .3)], { f, crease: 30 }); } };
      if (waffle) { const cols = 3, h = 58, m = max(1, floor((end - 44) / h)); for (let i = 0; i < m; i++) for (let j = 0; j < cols; j++) { const a = mix(l + 14, r - 28, j / cols), b = mix(l + 14, r - 28, (j + 1) / cols); for (const s of [1, -1]) k.loft([[0, -3], [0, 0], [3.4, 3.4]].map(([c, z]) => [[a + 4 + c, 40 + i * h + 3 + c], [b - 4 - c, 40 + i * h + 3 + c], [b - 4 - c, 40 + (i + 1) * h - 5 - c], [a + 4 + c, 40 + (i + 1) * h - 5 - c]].map(([u, q]) => [u, q, s * (wide + z)])), { f, crease: 24 }); } }
      else if (!moulded) { for (const s of strips.filter(q => q.c === 'm')) { const e = edges(s.p)[0], c0 = warp([0, L / 16, 0]), c1 = warp([1, L / 16, 0]), at = q => (q[0] - c0[0]) * (c1[0] - c0[0]) + (q[1] - c0[1]) * (c1[1] - c0[1]); bar(at(e[0]), at(e[1]), 14, end - 12, 3.2); } const back = q => [[l - 3.4, q, -9], [l - 3.4, q, 9], [l + 3, q, 14], [l + 3, q, -14]]; k.loft([back(6), ...span(n, i => back(mix(6, end - 4, (i + 1) / n)))], { f }); }
      else bar(-half * .1, half * .12, 14, end - 12, 3.4);
      const m = moulded ? 7 : 3.4; k.loft([ring(end - 1, 1), ring(end + 2, g - 1, m), ring(end + 5, g, m + .8), ring(L - 6, g, m + .8), ring(L - 1.5, g - 3, m - 2), ring(L, g - 7, 0)], { f });
      if (!moulded) k.prism(rect(l + 34, -wide + 18, r - 40, wide - 18, 9), L - 1, L + 2, { to: TOP, c: 1.4, f });
    });
  }

  /** A drum: two ribbed faces on a wound body. */
  function drum(d, k, rings) {
    const { x, y, r } = rings.reduce((a, b) => b.r > a.r ? b : a), rifle = /SCAR|308/i.test(d.name), T = rifle ? 104 : 78, f = 'polymer', ribs = a => { const u = abs(((a / TAU * 12) % 1 + 1) % 1 - .5); return u < .2 ? 1 : .972; };
    k.lathe([x, y, -T], [0, 0, 1], [[0, r * .2, f], [0, r * .52, f], [5, r * .56, f], [5, r * .8, f], [2, r * .84, f], [2, r * .93, f], [9, r * .985, f], [T * .5, r - 1, f, ribs], [T - 5, r - 1, f, ribs], [T - 4, r - .3, f], [T + 4, r - .3, f], [T + 5, r - 1, f, ribs], [T * 1.5, r - 1, f, ribs], [2 * T - 9, r * .985, f], [2 * T - 2, r * .93, f], [2 * T - 2, r * .84, f], [2 * T - 5, r * .8, f], [2 * T - 5, r * .56, f], [2 * T, r * .52, f], [2 * T, r * .2, f], [2 * T + 4, r * .18, f], [2 * T + 4, r * .06, f]], { around: 96, crease: 30 });
    for (const s of [1, -1]) { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = cos(a), q = sin(a), R0 = r * .585, R1 = r * .79, w = r * .018, z = s * (T - 6); k.prism([[R0, -w], [R1, -w], [R1, w], [R0, w]].map(([u, v]) => [x + u * c - v * q, y + u * q + v * c]), z, z + s * 5, { c: 1.2, f }); } for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU; k.screw([x + r * .885 * cos(a), y + r * .885 * sin(a), s * (T - 2.4)], [0, 0, s], r * .032, 2, { f: 'steel' }); } }
  }

  /** The box a bolt rifle's chassis takes, drawn from a stretched photo: steel, or Magpul's moulded one. */
  function boltMag(d, k) {
    const [x0, y0, x1, y1] = d.box, u = pick(d, 'use')[0], magpul = /MAG579/.test(u.key), H = y1 - y0, f = magpul ? 'polymer' : 'steel';
    if (!magpul) {
      const l = x0 + 10, r = x1 - 8, wide = 44, lift = H * .075, top = y0 + lift, tilt = 22, low = y1 - 34, ring = (y, g = 0, z = g, slant = 0) => boxy(l - g, r + g, wide + z, wide - 6 + z, { step: r - 78 - g }).map(([x, q]) => [x, y - slant * (x - l) / (r - l), q]);
      k.loft([ring(y0 + 27), ring(mix(top, low, .35)), ring(mix(top, low, .7)), ring(low, 0, 0, tilt)], { f, cap: VOID });
      const bar = (c, w, a, b, h) => { for (const s of [1, -1]) k.loft([[a, .2], [a + 12, 1], [mix(a, b, .5), 1], [b - 12, 1], [b, .2]].map(([y, e]) => [[c - w * e, y, s * (wide - 3)], [c - w * e, y, s * (wide - .3)], [c - w * .55 * e, y, s * (wide + h * e)], [c + w * .55 * e, y, s * (wide + h * e)], [c + w * e, y, s * (wide - .3)], [c + w * e, y, s * (wide - 3)]]), { f, crease: 30 }); };
      const at = q => mix(x0, x1, (q + 144) / 305); for (const [c, w] of [[-75, 7], [18, 7], [48, 9]]) bar(at(c), w, top + 34, low - 34, 3.2);
      k.loft([ring(low - 2, 1, 1, tilt), ring(low + 3, 8, 4, tilt), ring(y1 - 11, 8, 4, tilt * .9), ring(y1 - 8, 5, 1, tilt * .9)].map((q, i) => i < 2 ? q : q.map(p => [p[0], p[1] + 8, p[2]])), { f });
      lips(k, l, r, wide, y0, f, 23.4, (r - l) * .94); return;
    }
    const l = x0 + 14, r = x1 - 12, wide = 47, foot = min(52, H * .2), low = y1 - foot, tilt = 16, ring = (y, g = 0, z = g, s = 0) => boxy(l - g, r + g, wide + z, wide - 3 + z, { step: r - 60 - g, rb: 9, rf: 12 }).map(([x, q]) => [x, y - s * (x - l) / (r - l), q]), top = y0;
    k.loft([ring(top + 27), ring(mix(top, low, .5)), ring(low, 0, 0, tilt)], { f, cap: VOID });
    const n = max(1, round((low - top - 30) / 92)), h = (low - top - 34) / n; for (let i = 0; i < n; i++) for (const [a, b] of [[l + 12, mix(l, r, .66)], [mix(l, r, .72), r - 12]]) for (const s of [1, -1]) { const v = top + 32 + i * h, z = s * (wide - (a > mix(l, r, .7) ? 2.4 : 0)); k.prism(rect(a, v, b, v + h - 13 - (i === n - 1 ? tilt * .7 : 0), 7), z - s * 4, z + s * 3.2, { c: 2, f }); }
    k.loft([ring(low - 2, 2, 1, tilt), ring(low + 3, 9, 6, tilt), ring(low + foot * .45, 11, 7, tilt), ring(low + foot * .52, 9, 5, tilt), ring(low + foot * .6, 11, 7, tilt), ring(y1 - 6, 11, 7, 0), ring(y1 - .5, 6, 2, 0)], { f });
    lips(k, l, r, wide, y0, f, 23.4, (r - l) * .93);
  }

  /* ---------- sights, and what holds them ---------- */
  const Z = [0, 0, 1], X = [1, 0, 0], UP = [0, -1, 0], both = fn => { fn(1); fn(-1); };
  /** A knob with a fine grip cut round it. */
  const knob = (k, p, way, r, h, { f = 'alloy', n = 24, slot = true, cap = f } = {}) => { const g = a => (((a / TAU * n) % 1 + 1) % 1 < .5 ? 1 : .945); k.lathe(p, way, [[-2, r * .8, f], [0, r * .8, f], [2, r * .97, f, g], [h - 3, r * .97, f, g], [h - 1.5, r * .9, f], [h, r * .84, cap]], { around: n * 2, crease: 25 }); if (slot) { const a = unit(way), q = add(p, a, h - 1); k.within(v => v, () => k.box(q[0] - r * .55, q[1] - r * .09, q[2] - (a[2] ? 1.4 : r * .09), q[0] + r * .55, q[1] + r * .09, q[2] + (a[2] ? 1.4 : r * .09), { c: 0, f: 'dark' })); } };
  /** The bottom of anything that clamps to the rail, from x0 to x1. */
  const clampOn = (k, x0, x1, rail, roof, low, { half = 54, f = 'alloy' } = {}) => k.prism(jaw(rail, roof, low, half), x0, x1, { to: FRONT, c: 1.4, f });
  /** A pane of coated glass across a window, x thick. */
  const pane = (k, outline, x, f = GLASS, thick = 2) => k.prism(outline, x, x + thick, { to: FRONT, c: .5, f });

  part('Backup sights', (d, k) => {
    const polys = pick(d, 'path', 'b').map(s => s.p), low = max(...polys[0].map(p => p[1])), rail = low - 18, x0 = min(...polys[0].map(p => p[0])), x1 = max(...polys[0].map(p => p[0])), x = (x0 + x1) / 2, pro = /PRO/i.test(d.sku), f = pro ? 'steel' : 'polymer', dial = pick(d, 'circle', 'h')[0];
    const screw = (sx, z = 49) => { k.screw([sx, rail + 6, z], Z, 9, 4, { f: 'steel' }); k.lathe([sx, rail + 6, -z], [0, 0, -1], [[-1, 8, 'steel'], [3, 8, 'steel'], [4, 6.6, 'steel']], { around: 6 }); };
    if (polys.length === 1) {      // folded: the leaf lies along the rail, its ears toward you
      const top = min(...polys[0].map(p => p[1])), b = [x0 + 8, x1 - 8]; clampOn(k, x0, x1, rail, rail - 13, low, { half: 49, f, c: 3 }); k.prism(eased([[b[0] - 4, rail - 11], [b[0] + 4, rail - 24], [b[0] + 26, rail - 24], [b[0] + 30, rail - 11]], 3, 2), -41, 41, { c: 2.5, f });
      const leaf = eased([[b[0] + 6, rail - 20], [b[0] + 8, top + 8], [b[0] + 20, top], [b[1] - 18, top + 5], [b[1] - 2, top + 15], [b[1] + 2, rail - 14], [b[0] + 30, rail - 14]], 5, 3); both(s => k.prism(leaf, s * 25, s * 35, { c: 2.4, f }));
      k.prism(rect(b[0] + 12, -26, b[1] - 34, 26, 4), rail - 26, rail - 15, { to: TOP, c: 2, f }); k.prism(circle(b[1] - 30, 0, 19, 28), rail - 31, rail - 24, { to: TOP, c: 1.6, f: 'steel', holes: [circle(b[1] - 30, 0, 7, 20)] }); k.box(b[0] + 14, rail - 30, -9, b[1] - 44, rail - 24, 9, { c: 1.5, f: 'steel' });
      k.lathe([b[0] + 15, rail - 27, -44], Z, [[0, 5.5, 'steel'], [2, 7, 'steel'], [86, 7, 'steel'], [88, 5.5, 'steel']], { around: 18 }); knob(k, [b[1] - 30, rail - 27, 34], Z, 11, 9, { f, n: 16, slot: false }); screw(x); return;
    }
    const [base, post] = polys, top = min(...post.map(p => p[1])), leaf = eased(post, [2, 6, 5, 5, 6, 2], 3), at = y => { const cut = (a, b) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); return [cut(post[0], post[1]), cut(post[5], post[4])]; };
    clampOn(k, x0, x1, rail, rail - 14, low, { half: 49, f, c: 3 }); k.prism(eased([[base[0][0], base[0][1]], [base[1][0], base[1][1]], [base[1][0] + 4, rail - 12], [base[0][0] - 4, rail - 12]], 4, 2), -43, 43, { c: 3, f });
    k.lathe([x + 2, rail - 40, -46], Z, [[0, 6, 'steel'], [2, 8, 'steel'], [90, 8, 'steel'], [92, 6, 'steel']], { around: 20 }); screw(x - 26);
    both(s => k.within(p => [p[0], p[1], p[2] - s * 9 * smooth((rail - 128 - p[1]) / 46)], () => {   // the ears lean in at the top
      const n = 6, rows = span(n + 1, i => { const y = mix(rail - 34, top, i / n), [a, b] = i === n ? [post[2][0], post[3][0]] : at(max(y, post[1][1])).map((v, j) => y < post[1][1] ? mix(post[j ? 4 : 1][0], post[j ? 3 : 2][0], (post[1][1] - y) / (post[1][1] - post[2][1])) : v); return rect(a, s > 0 ? 21 : -30, b, s > 0 ? 30 : -21, 2.4, 1).map(([u, z]) => [u, y, z]); }); k.loft(rows, { f, crease: 30 });
    }));
    const [a, b] = at(rail - 60); k.prism(eased([...[[a + 1, rail - 62], [b - 1, rail - 62]], [at(rail - 36)[1], rail - 34], [at(rail - 36)[0], rail - 34]], 2, 2), -28, 28, { c: 2, f }); void leaf;
    if (dial) {                    // the rear one: an aperture on a stalk, and the windage dial you can see from the side
      const y = rail - 143; k.prism(circle(0, y, 15.5, 32), x - 3.4, x + 3.4, { to: FRONT, c: 1.5, f: 'steel', holes: [circle(0, y, pro ? 4.2 : 6, 24)] }); k.prism([[-6, y + 13], [6, y + 13], [9, rail - 58], [-9, rail - 58]], x - 3, x + 3, { to: FRONT, c: 1.2, f: 'steel' });
      k.lathe([dial.x, dial.y, -32], Z, [[0, 5, 'steel'], [66, 5, 'steel']], { around: 14 }); knob(k, [dial.x, dial.y, 30], Z, dial.r, 12, { f: 'steel', n: 20 }); k.lathe([dial.x, dial.y, -30], [0, 0, -1], [[0, 9, 'steel'], [4, 9, 'steel'], [6, 7, 'steel']], { around: 18 }); k.box(x - 5, rail - 98, -21, x + 5, rail - 86, 21, { c: 1.5, f: 'steel' });
    } else { k.lathe([x, rail - 60, 0], UP, [[0, 9, 'steel', a => (((a / TAU * 12) % 1 + 1) % 1 < .5 ? 1 : .86)], [7, 9, 'steel', a => (((a / TAU * 12) % 1 + 1) % 1 < .5 ? 1 : .86)], [8, 4.4, 'steel'], [16, 3.6, 'steel'], [18, 2.7, 'steel'], [86, 2.7, 'steel']], { around: 24 }); }   // the front post
  });

  /** Half the opening of a ring for this tube, in hundredths of an inch. */
  const bore = name => /30 ?mm/i.test(name) ? 59.6 : /35 ?mm/i.test(name) ? 69.4 : 67.4;
  /** One scope ring: a cap and a saddle around a real round opening, held by screws on both sides. foot: the outline below the saddle, from right to left. */
  function ring(k, x0, x1, y, tube, foot, { f = 'alloy', out = tube + 17, split = 3, screws = 2, top = out } = {}) {
    const wing = out + 13, q = Math.asin(split / tube) * 180 / Math.PI, e = 21, a = Math.asin(e / out) * 180 / Math.PI, w = x1 - x0;
    const cap = [[tube - .1, y - split], [wing, y - split], [wing, y - 15], [wing - 5, y - e], ...arc(0, y, out, -a, -180 + a, 26, top), [-wing + 5, y - e], [-wing, y - 15], [-wing, y - split], ...arc(0, y, tube, 180 + q, 360 - q, 30)];
    k.prism(cap, x0, x1, { to: FRONT, c: 2.2, f }); const low = [...arc(0, y, tube, 180 - q, q, 30), [wing, y + split], [wing, y + 13], ...foot, [-wing, y + 13], [-wing, y + split]]; k.prism(low, x0, x1, { to: FRONT, c: 2.2, f });
    for (let i = 0; i < screws; i++) both(s => k.screw([x0 + w * (i + .5) / screws, y - 15.5, s * (wing - 7.6)], UP, min(7.6, w / screws * .3), 6, { f: 'steel' }));
  }
  part('Scope mount', (d, k) => {
    const body = pick(d, 'path', 'b')[0].p, R = pick(d, 'rect', 'b').map(r => r.b), y = R[0][1] + 84, low = max(...body.map(p => p[1])), rail = low - 22, tube = bore(d.name), x0 = min(...body.map(p => p[0])), nuts = pick(d, 'rect', 'h').filter(r => r.r === 6).map(r => r.b), roof = min(rail - 12, y + tube + 14), f = 'alloy';
    const foot = [[62, y + 40], [40, y + 62], [32, y + 74], [-32, y + 74], [-40, y + 62], [-62, y + 40]]; for (const r of R) ring(k, r[0], r[2], y, tube, foot, { out: tube + 15.6, f });
    const end = max(...body.filter(p => p[1] > rail - 12).map(p => p[0])); k.prism(eased(body.filter((p, i) => i < 11), 7, 3), -31, 31, { c: 5, f }); clampOn(k, x0, end, rail, rail - 15, low, { half: 53, f, c: 3 }); void roof;
    k.prism(rect(x0 + 12, rail - 32, end - 12, rail - 12, 5), -44, 44, { c: 4, f });
    for (const b of nuts) { const c = (b[0] + b[2]) / 2; k.lathe([c, rail + 5, 50], Z, [[0, 21, 'steel'], [4, 21, 'steel'], [5, 19.5, 'steel']], { around: 28 }); k.lathe([c, rail + 5, 54], Z, [[0, 17, 'steel'], [11, 17, 'steel'], [13, 14.5, 'steel']], { around: 6 }); k.lathe([c, rail + 5, 66], Z, [[0, 8, 'steel'], [5, 8, 'steel'], [6, 6.6, 'steel']], { around: 18 }); k.box(c - 18, rail - 4, -58, c + 18, rail + 13, -50, { c: 2.4, f: 'steel' }); }
    const web = [mix(R[0][2], R[1][0], .2), mix(R[0][2], R[1][0], .8)]; if (web[1] - web[0] > 60) both(s => k.prism(rect(web[0], rail - 49, web[1], rail - 37, 5), s * 28, s * 32.4, { c: 1.4, f: 'dark' }));   // relieved along its flank
  });

  part('Scope rings', (d, k) => {
    for (const u of pick(d, 'use')) {
      const w = 38 * u.sx, h = 220 * u.sy - 110, y = u.y, rail = y + h, low = y + 134 * u.sy, tube = bore(d.name), f = 'alloy', out = 82 * (u.sy > 1 ? 1 : 1), top = 84 * u.sy, x0 = u.x - w, x1 = u.x + w; void out;
      const J = jaw(rail, 0, low, 54), foot = [[84, y + 22], [68, y + 52], [54, y + 72], ...J.slice(2, 12), [-54, y + 72], [-68, y + 52], [-84, y + 22]].filter((p, i, l) => !i || i > 12 || p[1] >= l[1][1] || p[1] > rail - 2);
      ring(k, x0, x1, y, tube, [[83, y + 24], [66, y + 54], [54, min(y + 76, rail - 8)], ...J.slice(2), [-54, min(y + 76, rail - 8)], [-66, y + 54], [-83, y + 24]].filter(p => p[1] !== 0), { out: 83, top, f }); void foot;
      for (const s of [-1, 1]) { const c = u.x + s * w * .52, q = mix(rail, low, .1); k.lathe([c, q, 51], Z, [[0, 15.5 * u.sx ** .5, f], [3.4, 15.5 * u.sx ** .5, f], [4.4, 14, f]], { around: 28 }); k.screw([c, q, 54], Z, 11.4, 5, { f: 'steel', socket: .56 }); k.lathe([c, q, -53], [0, 0, -1], [[0, 9, 'steel'], [4, 9, 'steel'], [5, 7.4, 'steel']], { around: 6 }); }
    }
  });

  part('Scope level', (d, k) => {
    const [band, box] = pick(d, 'rect', 'b').map(r => r.b), vial = pick(d, 'rect', 'lv')[0]?.b, y = (band[1] + band[3]) / 2, x = (band[0] + band[2]) / 2, R = (band[3] - band[1]) / 2, tube = 67.4, f = 'alloy';
    k.prism([...arc(0, y, R, 96, 444, 44), ...arc(0, y, tube, 444, 96, 40)], band[0], band[2], { to: FRONT, c: 2, f }); both(s => k.box(band[0], y + tube - 2, s > 0 ? 6 : -27, band[2], y + R, s > 0 ? 27 : -6, { c: 2, f })); k.screw([x, y + mix(tube, R, .5), 26], Z, 6, 3, { f: 'steel' });   // split at the bottom, with a pinch screw
    k.prism(rect(box[0], box[1], box[2], box[3] + 5, [7, 7, 3, 3], 4), -34, 34, { c: 3, f }); const v = (vial[1] + vial[3]) / 2 - 3; for (const e of [box[0] - .2, box[2] + .2]) { const s = e < x ? -1 : 1; k.prism(rect(-25, v - 8, 25, v + 8, 8, 6), e - s * 2, e + s * .8, { to: FRONT, c: .5, f: 'dark' }); }
    k.prism(rect(box[0] + 6, -26, box[2] - 6, 26, 8), box[1] - .8, box[1] + 3, { to: TOP, c: .6, f: 'dark' }); k.lathe([x, box[1] + 5.4, -23], Z, [[0, 4, 'part vial'], [2, 7.4, 'part vial'], [16.5, 7.4, 'dark'], [18, 7.4, 'part vial'], [28, 7.4, 'dark'], [29.5, 7.4, 'part vial'], [44, 7.4, 'part vial'], [46, 4, 'part vial']], { around: 24 }); k.lathe([x, box[1] - 1.2, -3.8], Z, [[0, .6, 'part mark'], [2, 2.2, 'part mark'], [5.6, 2.2, 'part mark'], [7.6, .6, 'part mark']], { around: 12 });
  });

  /** Strokes of a few letters and numbers in a field 4 wide and 6 high, as an engraver's machine cuts them. */
  const CUT = { 1: ['.8 4.8 2.2 6 2.2 0'], 2: ['0 5 1 6 3 6 4 5 4 4 0 0 4 0'], 3: ['0 5.2 1 6 3 6 4 5 4 4 3 3.2 1.6 3.2', '3 3.2 4 2.3 4 1 3 0 1 0 0 .8'], 4: ['3 0 3 6 0 1.8 4 1.8'], 5: ['3.8 6 .4 6 .2 3.4 2.6 3.6 4 2.6 4 1 3 0 1 0 0 .8'], 6: ['3.4 6 1 4 0 2.2 0 1 1 0 3 0 4 1 4 2.4 3 3.4 1 3.4 .2 2.6'], U: ['0 6 0 1 1 0 3 0 4 1 4 6'], P: ['0 0 0 6 3 6 4 5 4 4 3 3 0 3'], R: ['0 0 0 6 3 6 4 5 4 4 3 3 0 3', '2 3 4 0'], '+': ['0 3 4 3', '2 1 2 5'], '-': ['0 3 4 3'] };
  /** A line through points [u, v, u, v ...], as wide as twice `half`, raised by a hair. put: from across, up and out to a place, across being to the right for whoever stands before it. */
  function stroke(k, q, half, put) { k.within(p => put(...p), () => { for (let i = 0; i + 3 < q.length; i += 2) { const [a, b, c, d] = q.slice(i, i + 4), l = hypot(c - a, d - b) || 1, x = (c - a) / l * half, y = (d - b) / l * half; k.prism([[a - x + y, b - y - x], [c + x + y, d + y - x], [c + x - y, d + y + x], [a - x - y, b - y + x]], -.6, .28, { c: 0, f: 'part mark' }); } }); }
  /** A word, its middle at 0, 0. */
  function engrave(k, text, size, put) { const wide = text.length * 5.4 - 1.4; [...text].forEach((c, n) => { for (const l of CUT[c] ?? []) stroke(k, l.split(' ').map((q, i) => (+q + (i % 2 ? -3 : n * 5.4 - wide / 2)) * size), .42 * size, put); }); }
  /** A curved arrow round 0, 0 from one angle to another (0: up, growing to the right). */
  function arrow(k, r, from, to, put, half = 1) { const at = (r, a) => [r * sin(a), r * cos(a)], n = 9; stroke(k, span(n + 1, i => at(r, from + (to - from) * i / n)).flat(), half, put); const s = sign(to - from), tip = at(r, to + s * 5 / r); for (const d of [-4, 4]) stroke(k, [...at(r + d, to - s * 4 / r), ...tip], half, put); }

  /** Low-power scope, drawn turned: eyepiece, power ring with its lever, one straight tube, three dials and a sunken front lens. */
  part('Scope', (d, k) => {
    const [dial, tube] = pick(d, 'path', 'b').map(s => profile(s.p)), y = tube.y, P = tube.rows, x0 = P[0][0], x1 = P.at(-1)[0], side = pick(d, 'circle', 'm')[0], f = 'alloy', at = n => P[n][0], grip = n => a => (((a / TAU * n) % 1 + 1) % 1 < .55 ? 1 : .965);
    const rows = [[x0 + 16, 60, GLASS], [x0 + 14, 66, 'dark'], [x0 + 3, 68, 'rubber'], [x0, 71, 'rubber'], [x0, 77, 'rubber'], [x0 + 4, 80, 'rubber'], [x0 + 12, 82, f], [at(1), P[1][1], f], ...span(6, i => [[at(1) + 8 + i * 13, P[1][1], f, grip(48)], [at(1) + 17 + i * 13, P[1][1], f, grip(48)], [at(1) + 18 + i * 13, P[1][1] - 2, f]]).flat(), [at(2) - 40, P[1][1], f], [at(2) - 3, P[2][1], f], [at(2), P[2][1] - 3, 'dark'], [at(3) - 1, P[2][1] - 3, f], [at(3), P[3][1] - 2, f, grip(56)], [at(3) + 4, P[3][1], f, grip(56)], [at(4) - 4, P[4][1], f, grip(56)], [at(4), P[4][1] - 2, f], [at(4) + 1, P[5][1] - 2, 'dark'], [at(5) - 3, P[5][1] - 2, f], [at(5), P[5][1], f], [at(6), P[6][1], f], [at(7), P[7][1], f], [at(8), P[7][1], f], [at(11), P[7][1], f], [at(12) - 14, P[12][1], f], [at(12) - 13, P[12][1] - 1.6, f], [at(12) - 10, P[12][1] - 1.6, f], [at(12) - 9, P[12][1], f], [x1 - 3, P[12][1], f], [x1, P.at(-1)[1], f], [x1, 56, f], [x1 - 3, 54, 'dark'], [x1 - 30, 52, GLASS], [x1 - 26, 30, GLASS]];
    k.lathe([0, y, 0], X, rows, { around: 84, crease: 24 });
    const a = (at(3) + at(4)) / 2; k.within(p => { const c = cos(-.9), s = sin(-.9), u = p[1] - y, w = p[2]; return [p[0], y + u * c - w * s, u * s + w * c]; }, () => k.prism([[-10, y - 124], [10, y - 124], [14, y - 86], [-14, y - 86]], a - 13, a + 13, { to: FRONT, c: 4, f }));     // the throw lever
    const sx = side.x, sy = side.y, H = P[8][1]; k.prism(rect(at(8) - 2, -H + 6, at(9) + 2, H - 6, 18, 5), y - H + 6, y + H - 8, { to: TOP, c: 9, round: 4, f });
    const tr = dial.rows[0][1], top = y - P[7][1] - 11 - 62, tx = (pick(d, 'path', 'b')[0].p[0][0] + pick(d, 'path', 'b')[0].p[1][0]) / 2; k.lathe([tx, y - 62, 0], UP, [[0, 44, f], [10, 44, f], [10, 50, f], [15, 50, f], [15, 47, 'dark'], [18, 47, f], [19, tr - 1.5, f, grip(44)], [21, tr, f, grip(44)], [y - 62 - top - 12, tr, f, grip(44)], [y - 62 - top - 9, tr - 3, f], [y - 62 - top - 1.5, tr - 5, f], [y - 62 - top, tr - 8, f], [y - 62 - top, 12, 'dark'], [y - 62 - top - 1.5, 11, 'dark']], { around: 66, crease: 24 });
    k.lathe([sx, sy, H - 12], Z, [[0, 44, f], [12, 44, f], [12, side.r - 6, f], [18, side.r - 6, 'dark'], [20, side.r - 6, f], [21, side.r - 4, f, grip(44)], [48, side.r - 4, f, grip(44)], [51, side.r - 8, f], [55, side.r - 12, f], [55, 13, 'dark'], [53.6, 12, 'dark']], { around: 66, crease: 24 });
    k.lathe([sx, sy, -H + 12], [0, 0, -1], [[0, 44, f], [12, 44, f], [12, side.r - 8, f, grip(40)], [40, side.r - 8, f, grip(40)], [43, side.r - 13, f]], { around: 60, crease: 24 });
    // engraved: what the power ring stands at, a line to read it by, which way the dials turn, and their graduations
    const ring = (x, R, a, slope = 0) => (u, v, w) => [x + v, y - (R + slope * v + w) * cos(a + u / R), (R + slope * v + w) * sin(a + u / R)], rise1 = (P[2][1] - P[1][1]) / 37, xr = at(2) - 20; [1, 2, 3, 4, 5, 6].forEach((n, i) => { engrave(k, String(n), 2.7, ring(xr, P[1][1] + rise1 * 20, -1.05 + i * .42, rise1)); if (i < 5) stroke(k, [0, -4, 0, 4], 1.1, ring(xr, P[1][1] + rise1 * 20, -.84 + i * .42, rise1)); });
    stroke(k, [0, -6.5, 0, 6.5], 1.6, ring(at(2) - 49, P[1][1], 0));
    const lid = (u, v, w) => [tx + v, top - w, u]; engrave(k, 'UP', 2.3, (u, v, w) => lid(u, v + 26, w)); arrow(k, 36, 1.5, 4.4, lid, 1.1);
    const skirt = (r, put) => { for (let i = 0; i < 40; i++) stroke(k, [0, i % 5 ? -1.6 : -2.8, 0, 2.8], .55, (u, v, w) => { const a = i / 40 * TAU - u / r, q = r + v * -.27 + w; return put(q * cos(a), v, q * sin(a)); }); }; skirt(tr - 4, (a, v, b) => [tx + a, top + 5.2 - v, b]);
    const face = (u, v, w) => [sx + u, sy - v, H + 43 + w]; engrave(k, 'R', 2, (u, v, w) => face(u, v + 27, w)); arrow(k, 29, .75, 3.6, face, 1);
    [1, 2, 3, 4, 5, 6].forEach((n, i) => { const a = -1.5 + i * .6, c = cos(a), s = sin(a); engrave(k, String(n), 1.35, (u, v, w) => { const U = u * c + (v + 34) * s, V = -u * s + (v + 34) * c; return [sx - U, sy - V, -H - 31 - w]; }); });
  });

  part('Red dot mount', (d, k) => {
    const [body, hole] = pick(d, 'path', 'b').map(s => s.p), g = pick(d, 'circle', 'h')[0], top = min(...body.map(p => p[1])), low = max(...body.map(p => p[1])), rail = low - 22, x0 = min(...body.map(p => p[0])), x1 = max(...body.map(p => p[0])), t0 = body[0][0], t1 = body[1][0], f = 'alloy';
    k.prism(eased(body, [2, 2, 6, 6, 2, 2, 6, 6], 3), -19, 19, { c: 3, f, holes: [eased(hole, 8, 4)] }); k.prism(rect(t0, -36, t1, 36, 9), top, top + 11, { to: TOP, c: 2, f }); k.prism(eased([[t0 + 8, top + 9], [t1 - 8, top + 9], [t1 - 18, top + 24], [t0 + 18, top + 24]], 4), -29, 29, { c: 4, f });
    clampOn(k, x0, x1, rail, rail - 16, low, { half: 51, f, c: 3 }); k.prism(rect(x0 + 5, rail - 27, x1 - 5, rail - 13, 5), -38, 38, { c: 4, f });
    for (const [a, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.screw([(t0 + t1) / 2 + a * 48, top + .8, z * 23], UP, 7, 1, { f: 'steel' }); k.box((t0 + t1) / 2 - 8, top - .9, -30, (t0 + t1) / 2 + 8, top + 2, 30, { c: 1, f });
    knob(k, [g.x, g.y, 49], Z, g.r + 5, 13, { f: 'steel', n: 18 }); k.screw([g.x - 72, g.y, 49], Z, 8, 3.4, { f: 'steel' }); both(s => k.prism(rect(x0 + 18, rail - 9, x1 - 18, rail - 3, 3), s * 49, s * 52, { c: .8, f }));
  });

  /** A closed red dot sight: a square tube you can see through. y: its foot. */
  function closedDot(k, x0, x1, y, h, half, { f = 'alloy', acro = false } = {}) {
    const top = y - h, r = 13, win = rect(-half + 16, top + 13, half - 16, y - max(30, h * .3), 7, 4), out = rect(-half, top, half, y, [r, r, 5, 5], 5), L = x1 - x0, w = 11;
    const frame = (a, b, c0, c1, g = 0) => k.prism(g ? rect(-half + g, top + g, half - g, y, [r, r, 5, 5], 5) : out, a, b, { to: FRONT, c0, c1, f, holes: [win], hf: 'dark' });
    frame(x0, x0 + w, 3, 1); frame(x0 + w, x0 + L * .33, 0, 0, acro ? 1 : 3); frame(x0 + L * .33, x0 + L * .64, 1, 1, acro ? 5 : 1.5); frame(x0 + L * .64, x1 - w, 0, 0, acro ? 1 : 3); frame(x1 - w, x1, 1, 3);
    for (const [x, g] of [[x0 + 6, GLASS], [x1 - 8, 'part ruby']]) pane(k, inset(wound(win, 1), -.6), x, g);
    k.box(x0 + L * .24, y - 26, -half + 18, x0 + L * .36, y - 18, half - 18, { c: 1.5, f: 'dark' });
    const cx = x0 + L * .27, cy = y - h * .47; k.lathe([cx, cy, half - 5], Z, [[0, h * .16, f], [6, h * .16, f], [6, h * .145, 'dark'], [5, h * .143, 'dark'], [5, h * .135, f], [7, h * .13, f], [7, 5, f], [5.6, 4.6, VOID]], { around: 32 });                                              // battery cap
    k.screw([mix(x0, x1, .42), y - 14, half - 1], Z, 8.4, 4, { f: 'steel' }); k.screw([mix(x0, x1, .42), top + (acro ? 5 : 1.5) + .6, 0], UP, 8.4, 2, { f: 'steel', socket: .4 }); k.screw([mix(x0, x1, .48), y - h * .5, half - (acro ? 5 : 1.6)], Z, 7.4, 2, { f: 'steel', socket: .4 });
    for (const t of [.6, .78]) k.prism(circle(mix(x0, x1, t), y - h * .4, 9, 24), -half + 3, -half - 3.4, { c: 2, f: 'rubber' }), engrave(k, t < .7 ? '+' : '-', 1.7, (u, v, w) => [mix(x0, x1, t) - u, y - h * .4 - v, -half - 3.4 - w]);   // the two buttons on the far side
  }
  /** An open one: a low body with the lens in a hood at the front. */
  function openDot(k, x0, x1, y, h, half, kind, { f = 'alloy' } = {}) {
    const top = y - h, big = kind === 'sro', wide = half; half -= 1.2; const back = q => mix(x1 - 76, x1 - 50, clamp((y - 38 - q) / (h - 38))), front = q => q < top + 8 ? x1 - 6 * (top + 8 - q) / 8 : x1, m = big ? 6 : 8;
    k.prism(eased([[x0, y], [x0, y - 34], [x1 - 68, y - 38], [x1, y - 38], [x1, y]], [2, 6, 3, 1, 2], 3), -wide, wide, { c: 3, f });
    const out = big ? [...arc(0, mix(top, y - 38, .52), half, 200, 340, 22, h * .5 - 18), [half, y - 34], [-half, y - 34]] : kind === 'rmr' ? eased([[-half, y - 34], [-half, top + 5], [-half + 7, top], [-half + 26, top], [-half + 36, top + 5.5], [half - 36, top + 5.5], [half - 26, top], [half - 7, top], [half, top + 5], [half, y - 34]], [0, 4, 4, 6, 8, 8, 6, 4, 4, 0], 4) : rect(-half, top, half, y - 34, [13, 13, .1, .1], 5);
    if (big) { const t = min(...out.map(p => p[1])); for (const p of out) if (p[1] < y - 36) p[1] += (top - t) * (1 - (p[1] - t) / (y - 36 - t)); }
    const win = big ? inset(wound(tidy(out), 1), m).map(([z, q]) => [z, min(q, y - 41)]) : rect(-half + m, top + (kind === 'rmr' ? 13 : 8.5), half - m, y - 41, [8, 8, 3, 3], 4);
    k.within(p => [mix(back(p[1]), front(p[1]), p[0]), p[1], p[2]], () => k.prism(out, 0, 1, { to: FRONT, rows: [[0, 2.6], [.05, 0], [.95, 0], [1, 2.2]], f, holes: [win], hf: 'dark' })); k.within(p => [mix(back(p[1]), front(p[1]), .62) + p[0], p[1], p[2]], () => pane(k, inset(wound(win, 1), -.8), 0, 'part ruby'));
    k.box(x0 + 26, y - 38, -9, x0 + 46, y - 32, 9, { c: 1.6, f: 'dark' }); k.box(x0 + 40, y - 36.6, -5, x0 + 46.6, y - 33, 5, { c: .6, f: 'part ruby' });                                       // the emitter
    for (const s of [1, -1]) { k.screw([x0 + 60, y - 34.4, s * half * .62], UP, 6.6, 1.4, { f: 'steel' }); k.prism(rect(x0 + 12, y - 24, x0 + 40, y - 10, 5), s * (half - 2), s * (half + 2.6), { c: 1.2, f: 'rubber' }); k.box(x0 + .5, y - 35.5, s * 6, x0 + 9, y - 31, s * 18, { c: 1, f }); }
    k.screw([x0 + 68, y - 18, half - .8], Z, 5.4, 1.4, { f: 'steel', socket: .42 }); for (let i = 0; i < 3; i++) both(s => k.box(x0 + 52 + i * 6, y - 27, s * (half - 1), x0 + 54.4 + i * 6, y - 8, s * (half + .8), { c: .4, f }));
  }
  const DOT_HALF = { RMR: 56, SRO: 62, HS507K: 48, HE507K: 48, 'EPS-CARRY': 48, HE509T: 58, EPS: 58, AIMP: 61, 'DFST': 54, DFXL: 63, HE507COMP: 62 };
  part('Red dot', (d, k) => {
    if (!pick(d, 'path', 'b').length) { const [x0, y0, x1, y1] = d.box, rail = y1 - 22; k.box(x0 + 4, y0, -52, x1 - 4, rail - 8, 52, { c: 3, f: 'alloy', along: 'x' }); clampOn(k, x0, x1, rail, rail - 14, y1, { half: 52, f: 'alloy', c: 3 }); k.screw([(x0 + x1) / 2, rail - 2, 52], Z, 10, 5, { f: 'steel' }); return; }   // the riser under one
    const [x0, y0, x1, y1] = d.box, half = DOT_HALF[Object.keys(DOT_HALF).find(q => d.sku.startsWith(q))] ?? 59; if (pick(d, 'path', 'b')[0].p.length === 6) closedDot(k, x0, x1, y1, y1 - y0, half, { acro: /ACRO/.test(d.sku) }); else openDot(k, x0, x1, y1, y1 - y0, half, /^RMR/.test(d.sku) ? 'rmr' : /^SRO/.test(d.sku) ? 'sro' : 'square');
  });

  /** Turned 45 degrees about the bore, off to the right of the rail, its top away from the gun. The middle of the sight sits at [z, y]. */
  const canted = rail => ({ z: 108, y: rail - 52 });
  part('Offset mount', (d, k) => {
    const p = pick(d, 'path', 'b')[0].p, low = max(...p.map(q => q[1])), rail = low - 34, x0 = min(...p.map(q => q[0])), x1 = max(...p.map(q => q[0])), c = canted(rail), f = 'alloy', r = sqrt(.5); k.prism(jaw(rail, rail - 12, rail + 24, 53), x0 + 8, x1 - 8, { to: FRONT, c: 1.4, f });
    const at = (u, v) => [c.z + (u - v) * r, c.y + (v + u) * r];   // u along the sight's foot, v away from its top
    k.prism([at(-36, 63), at(40, 63), [52, rail + 20], [48, rail - 6], [18, rail - 10], [18, rail - 20]], x0 + 14, x1 - 14, { to: FRONT, c: 3, f }); k.prism([at(-46, 57), at(46, 57), at(46, 65), at(-46, 65)], x0, x1, { to: FRONT, c: 2.4, f });
    for (const x of [x0 + 34, x1 - 34]) { k.screw([x, rail + 8, 52], Z, 9, 4, { f: 'steel' }); k.lathe([x, rail + 8, -52], [0, 0, -1], [[0, 9, 'steel'], [4, 9, 'steel'], [5, 7.4, 'steel']], { around: 6 }); }
  });
  part('Offset red dot', (d, k) => { const u = pick(d, 'use')[0], [x0, , x1] = d.box, rail = u.y - 6, c = canted(rail), r = sqrt(.5); k.within(([x, y, z]) => { const v = y + 60; return [x, c.y + (v + z) * r, c.z + (z - v) * r]; }, () => closedDot(k, x0, x1, -3, 118, 58, { acro: true })); });

  /**
   * The same sight for the game, where you look at its back from four inches: a hood with a body under it that steps in, the ledge behind the window, a plate with two screws, the buttons on the left, the two adjusters on the right,
   * and the rail clamp with its nut on the right and its lever on the left. 3.8 by 2.3 by 2.9 inches, a window of 1.20 by .85, as the maker gives them. The pages keep the plainer one.
   */
  let close = false; function eotechNear(k, x, y) {
    const f = 'alloy', at = p => p.map(([a, b]) => [x + a, y + b]), half = 68, rear = q => q < -196 ? 55 : q < -140 ? mix(55, 58, (q + 196) / 56) : mix(58, 38, clamp((q + 140) / 22)), nose = q => mix(221, 238, clamp((q + 240) / 100)), grip = a => (((a / TAU * 30) % 1 + 1) % 1 < .55 ? 1 : .955);
    const out = rect(-half, -239, half, -118, [20, 20, .1, .1], 6), win = rect(-half + 10, -229, half - 10, -140, [10, 10, 5, 5], 4); k.within(p => [x + mix(rear(p[1]), nose(p[1]), p[0]), y + p[1], p[2]], () => k.prism(out, 0, 1, { to: FRONT, rows: [[0, 3], [.022, 0], [.5, 0], [.978, 0], [1, 3]], f, holes: [win], hf: 'dark' })); const w = win.map(([z, q]) => [z, q + y]); pane(k, inset(wound(w, 1), -.6), x + 72, GLASS, 3); pane(k, inset(wound(w, 1), -.6), x + 208, 'part ruby', 3);
    both(s => { k.prism(eased(at([[44, -126], [222, -126], [214, -84], [176, -76], [92, -76], [62, -88]]), [2, 6, 10, 10, 10, 8], 4), s * 58, s * half, { c: 2.4, f }); for (const a of [78, 200]) k.screw([x + a, y - 104, s * (half - .4)], [0, 0, s], 5.6, 1.6, { f: 'steel', socket: .5 }); });   // the hood comes down over the body on both sides
    k.prism(eased(at([[12, 0], [0, -14], [0, -52], [16, -57], [23, -104], [40, -128], [238, -128], [262, -92], [270, -30], [270, 0]]), [3, 7, 7, 3, 9, 12, 6, 10, 8, 3], 4), -54, 54, { c: 9, round: 3, f: 'steel' }); k.prism(eased(at([[22, -112], [36, -141], [60, -141], [60, -112]]), [4, 5, 1, 1], 3), -48, 48, { c: 5, f: 'steel' }); for (let i = 0; i < 3; i++) k.box(x + 25 + i * 4.4, y - 121.4 - i * 7.6, -36, x + 30 + i * 4.4, y - 118.4 - i * 7.6, 36, { c: .8, f: 'dark' });   // the ledge
    k.within(p => [p[0] + x + 13.5 - (p[1] + 64) * .15, p[1] + y, p[2]], () => { k.prism(rect(-34, -103, 34, -63, 8), 0, 6, { to: FRONT, c: 2.2, f: 'steel', holes: [rect(-30, -99, 30, -67, 5)] }); k.prism(rect(-30, -99, 30, -67, 5), 2.4, 6, { to: FRONT, c: .3, f: 'dark' }); }); both(s => k.screw([x + 17.6, y - 82, s * 43], [-1, 0, 0], 6.4, 2, { f: 'bright', socket: .5 })); both(s => k.prism(rect(x + 4, y - 50, x + 236, y - 20, 7), s * 52, s * 60, { c: 3, f: 'steel' }));
    k.prism(rect(x + 128, y - 116, x + 238, y - 82, 9), -54, -71, { c: 3, f: 'rubber' }); for (const a of [156, 210]) k.prism(rect(x + a - 19, y - 111, x + a + 19, y - 87, 8), -68, -77, { c: 3.4, f: 'rubber' });
    for (const [a, b, r] of [[98, -62, 22], [212, -54, 22]]) { k.lathe([x + a, y + b, 50], Z, [[0, r + 7, f], [16, r + 7, f], [17.4, r + 5.6, f], [17.4, r + 1, 'dark'], [14, r, 'dark'], [14, r - 6, 'steel'], [18, r - 7, 'steel'], [19, r - 9, 'steel']], { around: 36 }); k.box(x + a - r + 9, y + b - 1.8, 68, x + a + r - 9, y + b + 1.8, 69.6, { c: .4, f: 'dark' }); }
    k.prism(eased(at([[250, 4], [250, -106], [300, -106], [326, -104], [326, -2], [300, 8]]), 6, 3), -56, 56, { c: 6, round: 3, f }); k.lathe([x + 329, y - 53, -62], Z, [[0, 44, f], [6, 51, f], [112, 51, f], [112, 47, 'dark'], [115, 47, 'polymer']], { around: 48 }); k.lathe([x + 329, y - 53, 52], Z, [[0, 53, 'polymer', grip], [18, 53, 'polymer', grip], [21, 48, 'polymer'], [21, 10, 'polymer']], { around: 90, crease: 24 }); k.box(x + 325, y - 94, 72, x + 333, y - 12, 74, { c: .6, f: 'dark' });
    k.prism(rect(-43, y - 34, 43, y + 4, 3), x + 20, x + 252, { to: FRONT, c: 1, f }); k.prism(jaw(y, y - 13, y + 22, 55), x + 12, x + 246, { to: FRONT, c: 2.6, f: 'steel' });
    k.lathe([x + 88, y + 5, 53], Z, [[0, 12, 'steel'], [2, 12, 'steel'], [2.6, 9.4, 'steel'], [11, 9.4, 'steel'], [12, 8.2, 'steel']], { around: 6 }); k.lathe([x + 58, y + 5, -53], [0, 0, -1], [[0, 14, 'steel'], [10, 14, 'steel'], [11.6, 12.4, 'steel']], { around: 34 }); k.prism(eased(at([[36, -8], [66, -12], [150, -6], [176, 2], [176, 12], [150, 15], [66, 20], [36, 16]]), [9, 5, 5, 4, 4, 5, 5, 9], 4), -56, -64, { c: 2.6, f: 'steel' }); k.box(x + 150, y - 6, -72, x + 180, y + 15, -58, { c: 3, f: 'steel' });
  }
  /* EOTech's sight and flip-to-side magnifiers, measured from their pictures: x from the rear, y from the top of the rail. */
  function eotech(k, x, y) {
    const f = 'alloy', at = p => p.map(([a, b]) => [x + a, y + b]), half = 68, rear = q => q < -196 ? 55 : q < -140 ? mix(55, 58, (q + 196) / 56) : mix(58, 38, clamp((q + 140) / 22)), nose = q => mix(221, 238, clamp((q + 240) / 100));
    const out = rect(-half, -239, half, -118, [20, 20, .1, .1], 6), win = rect(-half + 10, -229, half - 10, -140, [10, 10, 5, 5], 4);
    k.within(p => [x + mix(rear(p[1]), nose(p[1]), p[0]), y + p[1], p[2]], () => k.prism(out, 0, 1, { to: FRONT, rows: [[0, 3], [.022, 0], [.5, 0], [.978, 0], [1, 3]], f, holes: [win], hf: 'dark' })); const w = win.map(([z, q]) => [z, q + y]); pane(k, inset(wound(w, 1), -.6), x + 72, GLASS, 3); pane(k, inset(wound(w, 1), -.6), x + 208, 'part ruby', 3);
    k.prism(eased(at([[8, 14], [4, -30], [13, -96], [36, -126], [238, -126], [262, -92], [270, -30], [270, 14]]), [4, 8, 10, 10, 6, 10, 8, 4], 4), -62, 62, { c: 7, round: 3, f }); k.prism(eased(at([[60, -136], [236, -136], [246, -112], [50, -112]]), 4), -65, 65, { c: 5, f });
    k.prism(eased(at([[250, 6], [250, -106], [300, -106], [326, -104], [326, -2], [300, 10]]), 6, 3), -56, 56, { c: 6, round: 3, f }); k.lathe([x + 329, y - 53, -62], Z, [[0, 44, f], [6, 51, f], [112, 51, f], [112, 47, 'dark'], [115, 47, 'polymer']], { around: 48 }); const grip = a => (((a / TAU * 30) % 1 + 1) % 1 < .55 ? 1 : .955); k.lathe([x + 329, y - 53, 52], Z, [[0, 53, 'polymer', grip], [18, 53, 'polymer', grip], [21, 48, 'polymer'], [21, 10, 'polymer']], { around: 90, crease: 24 }); k.box(x + 325, y - 94, 72, x + 333, y - 12, 74, { c: .6, f: 'dark' });
    for (const [a, b, r] of [[98, -82, 27], [221, -54, 26]]) { k.lathe([x + a, y + b, 60], Z, [[0, r + 7, f], [2.6, r + 7, f], [3.4, r + 6, f], [3.4, r + 1, 'dark'], [1.8, r, 'dark'], [1.8, r - 8, f], [6.4, r - 9, 'steel'], [7.4, r - 11, 'steel']], { around: 36 }); k.box(x + a - r + 12, y + b - 2, 66.6, x + a + r - 12, y + b + 2, 68, { c: .4, f: 'dark' }); }
    k.screw([x + 88, y + 2, 61], Z, 9, 4, { f: 'steel' }); for (const [a, b] of [[176, -96], [218, -96]]) k.prism(rect(x + a - 17, y + b - 12, x + a + 17, y + b + 12, 9), -60, -67, { c: 2, f: 'rubber' });   // its buttons are on the far side
  }
  function flipper(k, x, y, m) {
    const c = [0, y + m.y, 0], f = 'alloy', [e0, e1, er] = m.eye, [b0, b1, br] = m.body, [t0, t1, tr] = m.tube, grip = n => a => (((a / TAU * n) % 1 + 1) % 1 < .6 ? 1 : .94), pads = a => { const u = abs(((a / TAU * 8) % 1 + 1) % 1 - .5); return u < .34 ? 1 : .955; };
    k.lathe(c, X, [[x + e0 + 12, er - 16, GLASS], [x + e0 + 10, er - 12, 'dark'], [x + e0, er - 8, 'rubber'], [x + e0, er - 3, 'rubber'], [x + e0 + 3, er, f, grip(26)], [x + e1 - 3, er, f, grip(26)], [x + e1, er - 4, f], [x + e1, er - 10, f], [x + b0 + 2, er - 10, f], [x + b0 + 2, br - 8, 'rubber'], [x + b0 + 8, br - 2, 'rubber'], [x + b0 + 18, br - 2, 'rubber'], [x + b0 + 24, br, 'rubber', pads], [x + b1 - 24, br, 'rubber', pads], [x + b1 - 16, br - 2, 'rubber'], [x + b1 - 5, br - 2, 'rubber'], [x + b1, br - 7, f], [x + b1, tr, f], [x + t1 - 3, tr, f], [x + t1, tr - 3, f], [x + t1, tr - 9, f], [x + t1 - 3, tr - 11, 'dark'], [x + t1 - 22, tr - 13, GLASS], [x + t1 - 19, tr * .4, GLASS]], { around: 78, crease: 26 });
    const [kx, kt, kr] = m.knob; k.lathe([x + kx, y + m.y - br + 8, 0], UP, [[0, kr * .7, f], [m.y - br + 8 - kt - 30, kr * .7, f], [m.y - br + 8 - kt - 28, kr, 'polymer', grip(16)], [m.y - br + 8 - kt - 16, kr, 'polymer', grip(16)], [m.y - br + 8 - kt - 14, kr - 4, 'polymer'], [m.y - br + 8 - kt - 11, kr, 'polymer', grip(16)], [m.y - br + 8 - kt - 3, kr - 2, 'polymer', grip(16)], [m.y - br + 8 - kt, kr - 9, 'polymer']], { around: 64, crease: 26 });
    const [m0, m1] = m.mount, [q0, q1] = m.base; k.box(x + m0, y - 116, -36, x + m1, y - 82, 36, { c: 4, f, along: 'x' }); k.box(x + m0 - 3, y - 88, -52, x + m1, y - 64, 52, { c: 3, f, along: 'x' }); k.box(x + m0 + 14, y - 68, -33, x + m1 - 14, y - 30, 33, { c: 3, f: 'steel', along: 'x' }); k.lathe([x + m0 + 10, y - 50, 38], X, [[0, 9, 'steel'], [2, 11, 'steel'], [m1 - m0 - 22, 11, 'steel'], [m1 - m0 - 20, 9, 'steel']], { around: 24 });   // the hinge it flips on
    k.prism(jaw(y, y - 34, y + 20, 51), x + m0 + 9, x + q1, { to: FRONT, c: 1.4, f }); k.prism(eased([[x + q0, y - 32], [x + m0 + 60, y - 34], [x + m0 + 70, y - 10], [x + m0 + 60, y + 12], [x + q0, y + 10]], [6, 6, 10, 6, 6], 3), 50, 60, { c: 3, f }); k.prism(rect(x + m0 + 66, y - 24, x + m0 + 118, y + 2, 10), 48, 62, { c: 3, f: 'steel' });                                                       // the quick-release lever
  }
  const FLIP = { 'EOTECH-G33-STS': { y: -197, eye: [2, 44, 65], body: [46, 284, 78], tube: [284, 388, 65], knob: [235, -304, 34], mount: [230, 388], base: [175, 376] }, 'EOTECH-HHS-VI': { y: -205, eye: [1, 38, 75], body: [40, 206, 83], tube: [206, 309, 76], knob: [133, -308, 34], mount: [148, 309], base: [90, 296] } };
  part('Holographic sight', (d, k) => {
    for (const u of pick(d, 'use')) if (FLIP[u.key]) flipper(k, u.x, u.y, FLIP[u.key]); else (close ? eotechNear : eotech)(k, u.x, u.y);
    const [riser, lever] = [pick(d, 'rect', 'b')[0]?.b, pick(d, 'rect', 'h')[0]?.b], sight = pick(d, 'use').find(u => !FLIP[u.key]); if (!riser) return; const rail = riser[3] - 22;
    clampOn(k, riser[0], riser[2], rail, min(rail - 12, sight.y + 4), riser[3], { half: 55, f: 'alloy', c: 3 }); k.box(riser[0] + 4, riser[1] + 2, -58, riser[2] - 4, rail - 6, 58, { c: 4, f: 'alloy', along: 'x' });
    if (lever) { const [a, b, c, e] = lever; k.prism(eased([[a - 46, b + 4], [c - 10, b], [c, b + 8], [c, e - 6], [c - 10, e], [a - 46, e - 4]], 5, 3), 54, 64, { c: 3, f: 'alloy' }); k.screw([c - 14, (b + e) / 2, 63], Z, 9.4, 4, { f: 'steel' }); for (let i = 0; i < 4; i++) k.box(a - 40 + i * 9, b + 7, 63, a - 36 + i * 9, e - 7, 65.6, { c: .8, f: 'alloy' }); }
  });

  part('Magnifier', (d, k) => {
    const polys = pick(d, 'path', 'b').map(s => s.p), arm = polys[0], { y, rows: P } = profile(polys[1]), low = max(...arm.map(p => p[1])), rail = low - 22, dial = pick(d, 'rect', 'b').at(-1).b, x0 = P[0][0], x1 = P.at(-1)[0], f = 'alloy', grip = n => a => (((a / TAU * n) % 1 + 1) % 1 < .55 ? 1 : .95), a0 = min(...arm.map(p => p[0])), a1 = max(...arm.map(p => p[0]));
    k.lathe([0, y, 0], X, [[x0 + 14, 50, GLASS], [x0 + 12, 54, 'dark'], [x0, 57, 'rubber'], [x0, 60, 'rubber'], [P[1][0], P[1][1] - 1, f], [P[1][0] + 4, P[1][1], f, grip(30)], [P[2][0] - 4, P[2][1], f, grip(30)], [P[2][0], P[2][1] - 1, f], [P[3][0], P[3][1], f], [P[4][0], P[4][1], f], [P[5][0], P[5][1] - 1, f], [P[5][0] + 4, P[5][1], f], [P[6][0] - 6, P[6][1], f], [x1 - 1, P[7][1], f], [x1, P[7][1] - 3, f], [x1, 60, f], [x1 - 3, 57, 'dark'], [x1 - 22, 55, GLASS], [x1 - 18, 26, GLASS]], { around: 90, crease: 26 });
    const c = (dial[0] + dial[2]) / 2; k.lathe([c, y - 58, 0], UP, [[0, 20, f], [12, 20, f], [13, 21.6, f, grip(18)], [21, 21.6, f, grip(18)], [24, 19, f], [24, 5, 'dark'], [23, 4, 'dark']], { around: 54, crease: 26 }); k.lathe([c, y, 60], Z, [[0, 18, f], [8, 18, f], [9, 16, f]], { around: 28 });
    k.prism(eased(arm.slice(0, 2).concat([[arm[2][0], rail - 40], [arm[5][0], rail - 40]]), 8, 3), -24, 24, { c: 4, f }); k.box(arm[5][0] - 4, rail - 60, -40, arm[2][0] + 4, rail - 26, 40, { c: 4, f, along: 'x' }); k.lathe([arm[5][0] + 2, rail - 44, 44], X, [[0, 8, 'steel'], [2, 10, 'steel'], [arm[2][0] - arm[5][0] - 6, 10, 'steel'], [arm[2][0] - arm[5][0] - 4, 8, 'steel']], { around: 22 });
    clampOn(k, a0, a1, rail, rail - 28, low, { half: 52, f, c: 3 }); k.prism(eased([[a0 + 6, rail - 14], [a0 + 104, rail - 18], [a0 + 118, rail], [a0 + 104, rail + 14], [a0 + 6, rail + 10]], 6, 3), 50, 60, { c: 3, f }); k.screw([a0 + 100, rail - 1, 59], Z, 10, 4, { f: 'steel' });
  });

  /* ---------- the sling and its hardware ---------- */
  const SLUNG = 100, TURNED = .61;     // how far to the side of the bore line a sling hangs, and how far its loops are turned
  part('Sling', (d, k) => {
    const s0 = pick(d, 'path', 'sl')[0], [A, B, C, D] = s0.curve, padded = d.shapes.some(s => s.dash), N = 84, at = t => [0, 1].map(q => (1 - t) ** 3 * A[q] + 3 * (1 - t) ** 2 * t * B[q] + 3 * (1 - t) * t * t * C[q] + t ** 3 * D[q]);
    const fine = span(601, i => at(i / 600)), run = [0]; for (let i = 1; i <= 600; i++) run.push(run[i - 1] + hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1])); const L = run[600];
    /** Where the middle of the strap is after l units of it, and which ways its width and its face point. */
    const here = l => { l = clamp(l, 0, L); let i = run.findIndex(r => r >= l); i = clamp(i, 1, 600); const f = (l - run[i - 1]) / (run[i] - run[i - 1] || 1), a = fine[i - 1], b = fine[i], p = [mix(a[0], b[0], f), mix(a[1], b[1], f)], q0 = fine[max(0, i - 9)], q1 = fine[min(600, i + 8)], t = unit([q1[0] - q0[0], q1[1] - q0[1], 0]), near = min(l, L - l), e = smooth(near / 230), n = [t[1], -t[0], 0], bar = [cos(TURNED) * (sign(n[0]) || 1), 0, sin(TURNED)], roll = .16 + .12 * sin(l / L * TAU * 1.3 + .6), flat = [n[0] * cos(roll), n[1] * cos(roll), sin(roll)], m = unit([0, 1, 2].map(j => mix(bar[j], flat[j], e))), w = unit(sub(m, t.map(v => v * dot(m, t)))); let up = cross(t, w); if (up[2] < 0) up = up.map(v => -v);
      return { p: [p[0], p[1], SLUNG - 7 * smooth(near / (L * .4)) + 5 * sin(l / L * TAU * 2) * e], w, up, t, wide: mix(38, 61, smooth(near / 170)) }; };
    const strap = (l0, l1, thick, lift, { wide, n = 40, f = 'part web', ribs = 5 } = {}) => { const steps = span(n + 1, i => here(mix(l0, l1, i / n))), sec = i => { const W = wide ? wide(mix(l0, l1, i / n)) : steps[i].wide, h = thick / 2, top = span(ribs * 2 + 1, j => [mix(-W + 2, W - 2, j / (ribs * 2)), h - (j % 2 ? 0 : 1)]); return [[-W, -h * .4], [-W, h * .4], ...top, [W, h * .4], [W, -h * .4], ...top.slice().reverse().map(([u, v]) => [u, -v])]; }; k.sweep(steps.map(s => add(s.p, s.up, lift)), sec, { frames: steps.map(s => [s.w, s.up]), f, crease: 28 }); };
    /** Small things sewn or slid on: built flat, as [along, across, off its face], and laid on the strap. */
    const on = (l, fn) => k.within(([u, v, w]) => { const s = here(l + u); return [0, 1, 2].map(j => s.p[j] + s.w[j] * v + s.up[j] * w); }, fn);
    strap(0, L, 7, 0, { n: N, ribs: 4 });
    for (const end of [0, 1]) { const a = l => end ? L - l : l; strap(a(0), a(190), 7, 7.4, { n: 10, ribs: 4 }); k.lathe(sub(here(a(0)).p, here(a(0)).w.map(v => v * 37)), here(a(0)).w, [[0, 8, 'part web'], [74, 8, 'part web']], { around: 14 });
      on(a(120), () => { for (const u of [-44, 0, 44]) for (let v = -40; v <= 40; v += 10) k.box(u - 1.4, v - 3.6, 9, u + 1.4, v + 3.6, 12, { c: .5, f: 'part stitch' }); }); }
    const slide = L * .74; strap(slide - 20, slide + 250, 7, 7.4, { n: 12, ribs: 4 });
    on(slide, () => { k.prism(rect(-25, -72, 25, 72, 10), 3, 15, { c: 3, f: 'steel', holes: [rect(-16, -61, -4, 61, 3), rect(4, -61, 16, 61, 3)] }); }); on(slide + 214, () => { k.box(-26, -63, 5, 26, 63, 16, { c: 3, f: 'rubber', r: 8 }); for (let i = 0; i < 5; i++) k.box(-18 + i * 8, -46, 15, -14 + i * 8, 46, 18.4, { c: 1, f: 'rubber' }); });
    if (padded) { const a = L * .335, b = L * .665, w = l => 84 * smooth(min(l - a, b - l) / 46 + .52) + 2; strap(a, b, 21, 0, { wide: w, n: 36, ribs: 4 }); for (const s of [-1, 1]) on((a + b) / 2, () => { const h = (b - a) / 2 - 60; for (let u = -h; u < h; u += 17) k.box(u, s * 72 - 1.2, 9, u + 10, s * 72 + 1.2, 11.8, { c: .4, f: 'part stitch' }); }); }
    else on(L * .5, () => { k.prism(rect(-25, -72, 25, 72, 10), 3, 15, { c: 3, f: 'steel', holes: [rect(-16, -61, -4, 61, 3), rect(4, -61, 16, 61, 3)] }); });
  });

  part('Sling swivels', (d, k) => {
    for (const s of pick(d, 'path', 'sw')) { const xs = s.p.map(p => p[0]), y = min(...s.p.map(p => p[1])), x = (min(...xs) + max(...xs)) / 2, c = cos(TURNED), q = sin(TURNED), z = SLUNG, spin = a => (((a / TAU * 22) % 1 + 1) % 1 < .5 ? 1 : .955);
      k.lathe([x, y + 17, z - 40], Z, [[0, 11, 'steel'], [2, 12.4, 'steel'], [22, 12.4, 'steel'], [22, 15.6, 'steel'], [24, 17, 'steel', spin], [46, 17, 'steel', spin], [48, 15.4, 'steel'], [48, 9, 'steel'], [46, 8.4, 'dark'], [44.6, 8, 'steel'], [45.6, 4, 'steel']], { around: 44, crease: 26 });
      const hoop = [[13, 17], [22, 19], [34, 29], [41, 41], [41.6, 50], [36, 55.6], [28, 56], ...span(5, i => [mix(20, -20, i / 4), 56]), [-28, 56], [-36, 55.6], [-41.6, 50], [-41, 41], [-34, 29], [-22, 19], [-13, 17]]; k.wire(hoop.map(([u, v]) => [x + u * c, y + v, z - 3 + u * q]), 4.6, { around: 10, f: 'steel' }); }
  });

  part('Sling mount', (d, k) => {
    const b = pick(d, 'rect', 'b')[0].b, h = pick(d, 'circle', 'd')[0], z = 73; k.prism(rect(...b, 14, 6), z, z + 11, { c: 2.6, c0: 1, f: 'alloy' }); k.prism(rect(b[0] + 13, b[1] + 7, b[2] - 13, b[3] - 7, 9, 4), z - 12, z + 1, { c: 1, f: 'steel' });
    k.lathe([h.x, h.y, z + 6], Z, [[0, 20, 'steel'], [13, 20, 'steel'], [15, 18, 'steel'], [15, h.r + .6, 'steel'], [13.8, h.r - .4, VOID], [1.4, h.r - .4, VOID]], { around: 40 }); both(s => k.screw([h.x + s * 38, h.y, z + 10], Z, 9, 4, { f: 'steel' }));
  });

  /* ---------- the back end, and the small parts of the lower ---------- */
  part('Recoil pad', (d, k) => {
    const p = pick(d, 'path', 'b')[0].p, vents = pick(d, 'rect', 'd').map(r => rect(r.b[0], r.b[1], r.b[2], r.b[3], 5)), back = p.slice(0, 9), front = p.slice(9), w = 61;
    k.prism(eased(p, [16, ...Array(7).fill(9), 16, 3, ...Array(7).fill(6), 3], 3), -w, w, { c: 7, round: 4, f: 'rubber', holes: vents, crease: 34 });
    const seat = q => { const i = clamp(front.findIndex(a => a[1] <= q), 1, 8), a = front[i - 1], b = front[i]; return mix(a[0], b[0], (a[1] - q) / (a[1] - b[1] || 1)); }, y0 = back[0][1], y1 = back[8][1], n = 14, plate = [...span(n + 1, i => { const y = mix(y0 + 7, y1 - 7, i / n); return [seat(y) - 13, y]; }), ...span(n + 1, i => { const y = mix(y1 - 7, y0 + 7, i / n); return [seat(y) - .4, y]; })]; k.prism(plate, -w - 1.6, w + 1.6, { c: 1.6, f: 'polymer' });   // the hard plate the rubber is moulded on
    const face = q => { const i = clamp(back.findIndex(a => a[1] >= q), 1, 8), a = back[i - 1], b = back[i]; return mix(a[0], b[0], (q - a[1]) / (b[1] - a[1] || 1)); }; for (let y = y0 + 30; y < y1 - 26; y += 15.6) { const x = face(y); k.within(q => [q[0] + 5 * (q[2] / w) ** 4, q[1], q[2]], () => k.prism(eased([[x + 5, y - 5], [x - 1.7, y - 2.6], [x - 1.7, y + 2.6], [x + 5, y + 5]], 1), -w + 13, w - 13, { rows: [[-w + 13, 1.2], [-w + 15, 0], [-w * .4, 0], [0, 0], [w * .4, 0], [w - 15, 0], [w - 13, 1.2]], f: 'rubber' })); }
  });

  part('Charging handle', (d, k) => {
    const [L, y0, R, y1] = d.box, f = 'alloy', at = p => p.map(([x, z]) => [L + x, z]), W = R - L; void W;
    k.prism(eased(at([[5, -60], [1, -52], [1, 52], [5, 60], [36, 60], [46, 42], [66, 28], [R - L, 28], [R - L, -28], [66, -28], [46, -42], [36, -60]]), [3, 5, 5, 3, 5, 8, 10, 2, 2, 10, 8, 5], 3), y0 + 5, y0 + 37, { to: TOP, c: 2.4, f }); k.box(L + 62, y0 + 10, -31, R - 1, y0 + 19, 31, { c: 2, f }); k.prism(rect(L + 70, -14, R - 6, 14, 12), y0 + 3.4, y0 + 7, { to: TOP, c: 1, f });
    both(s => { k.prism(eased(at([[8, s * 40], [2, s * 60], [2, s * 86], [9, s * 97], [23, s * 97], [38, s * 82], [47, s * 56], [40, s * 40]]), [4, 8, 8, 6, 6, 8, 8, 4], 3), y0, y1, { to: TOP, c: 4, round: 2, f }); k.lathe([L + 26, y0 - .4, s * 52], [0, 1, 0], [[-.8, 6, 'steel'], [0, 7, 'steel'], [y1 - y0 + .8, 7, 'steel'], [y1 - y0 + 1.6, 6, 'steel']], { around: 20 });
      for (let i = 0; i < 6; i++) { const z = s * (62 + i * 5.2), x = L + (i < 5 ? 1 : 3.6); k.box(x - 1.2, y0 + 7, z - 1.4, x + 4, y1 - 7, z + 1.4, { c: .8, f }); const u = 41 - i * 4.4; if (i < 4) k.box(L + u - 3, y0 + 8, s * (72 + i * 5) - 1.3, L + u + 2.4, y1 - 8, s * (72 + i * 5) + 1.3, { c: .7, f }); } });
  });

  part('Lower parts', (d, k) => {
    const c = pick(d, 'circle', 'h'), button = pick(d, 'rect', 'h')[0]?.b, guard = pick(d, 'path', 'b')[0]?.p, big = c.filter(q => q.r === 13), small = c.filter(q => q.r === 8), drum = c.find(q => q.r === 17), f = 'steel', front = max(...big.map(q => q.x));
    for (const q of big) { const h = q.x === front ? 37.4 : 48.6; k.lathe([q.x, q.y, -h], Z, [[0, q.r - 1.6, f], [1.6, q.r, f], [h * 2 - 1.6, q.r, f], [h * 2, q.r - 1.6, f], [h * 2, 5.4, f], [h * 2 - 2.6, 3.6, 'dark']], { around: 30 }); }
    for (const q of small) k.lathe([q.x, q.y, -46], Z, [[0, q.r - 1.2, f], [1.2, q.r, f], [90.8, q.r, f], [92, q.r - 1.2, f], [92, 3.4, f], [90.6, 2.4, 'dark']], { around: 24 });
    if (drum) { k.lathe([drum.x, drum.y, -49], Z, [[0, 15.6, f], [1.4, drum.r, f], [96.6, drum.r, f], [98, 15.6, f]], { around: 34 }); k.box(drum.x - 13, drum.y - 1.8, 47.4, drum.x + 13, drum.y + 1.8, 50, { c: .6, f: 'part mark' }); k.prism(eased([[drum.x - 17, drum.y - 14], [drum.x + 10, drum.y - 15], [drum.x + 62, drum.y - 8], [drum.x + 66, drum.y + 5], [drum.x + 10, drum.y + 15], [drum.x - 17, drum.y + 14]], [13, 10, 6, 6, 10, 13], 4), -48, -62, { c: 3, f }); for (let i = 0; i < 4; i++) k.box(drum.x + 36 + i * 7, drum.y - 7, -64.4, drum.x + 39 + i * 7, drum.y + 4, -60, { c: .8, f }); }   // the selector's lever is on the far side
    if (button) { k.prism(rect(...button, 8, 5), 50, 62, { c: 2.6, f }); for (let i = 0; i < 4; i++) k.box(button[0] + 6 + i * 6.4, button[1] + 3.4, 61, button[0] + 8.8 + i * 6.4, button[3] - 3.4, 63.4, { c: .8, f });
      const [a, b] = [(button[0] + button[2]) / 2, (button[1] + button[3]) / 2]; k.prism(eased([[a - 13, b - 24], [a + 11, b - 24], [a + 46, b - 12], [a + 46, b + 10], [a - 13, b + 12]], 5, 3), -51, -58.6, { c: 2, f }); k.prism(eased([[a - 28, b - 92], [a - 4, b - 94], [a - 2, b - 62], [a - 8, b - 34], [a - 24, b - 34]], 6, 3), -52, -62, { c: 2.4, f }); }      // magazine catch and bolt catch
    if (guard) { k.prism(eased(guard, 5, 3), -20, 20, { c: 3.4, round: 2, f: 'alloy' }); const y = guard.map(p => p[1]), x = guard.map(p => p[0]), a = min(...x), b = max(...x); k.lathe([b - 7, max(...y.filter((_, i) => x[i] > b - 9)) - 7, -21], Z, [[0, 3.6, f], [1, 4.6, f], [41, 4.6, f], [42, 3.6, f]], { around: 16 }); k.lathe([a + 8, y[x.indexOf(a)] - 6, -21], Z, [[0, 3.2, f], [1, 4, f], [41, 4, f], [42, 3.2, f]], { around: 16 }); }
  });

  part('Trigger', (d, k) => {
    const u = pick(d, 'use')[0]; if (!u?.clip) return false; const g = u.key, at = l => l.map(([x, y]) => [u.x + x, u.y + y]), blade = {
      'GEIS-SSA-E': [[[24, 21], [24, 50], [18, 63], [11, 74], [5, 88], [3, 101], [5, 121], [11, 135], [17, 145]], [[13, 149], [9, 142], [1, 129], [-4, 119], [-9, 104], [-11, 91], [-10, 75], [-8, 60], [-12, 44], [-20, 34], [-22, 21]]],
      'GEIS-G2S': [[[28, 21], [27, 46], [18, 58], [10, 70], [5, 84], [4, 98], [5, 113], [10, 128], [16, 139]], [[12, 143], [2, 131], [-4, 121], [-10, 105], [-12, 91], [-12, 76], [-10, 62], [-11, 46], [-19, 34], [-22, 21]]],
      'GEIS-SSA-E-X': [[[36, 21], [36, 42], [26, 58], [21, 74], [20, 92], [21, 112], [24, 130], [29, 147]], [[22, 151], [14, 138], [8, 120], [5, 100], [4, 80], [2, 60], [-6, 44], [-18, 34], [-24, 21]]] }[g]; if (!blade) return false;
    const n = 26, along = l => { const s = [0]; for (let i = 1; i < l.length; i++) s.push(s[i - 1] + hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return t => { const q = t * s.at(-1); let i = 1; while (i < l.length - 1 && s[i] < q) i++; const f = (q - s[i - 1]) / (s[i] - s[i - 1]); return [mix(l[i - 1][0], l[i][0], f), mix(l[i - 1][1], l[i][1], f)]; }; }, F = along(at(blade[0])), B = along(at(blade[1]).reverse());
    k.loft(span(n + 1, i => { const t = i / n, a = F(t), b = B(t), h = mix(11, 15.6, smooth((t - .12) / .3)) - 3 * smooth((t - .86) / .14), e = min(3.4, (a[0] - b[0]) * .3); return [[b[0], b[1], -h + 2.6], [b[0] + e, mix(b[1], a[1], .2), -h], [a[0] - e, mix(b[1], a[1], .8), -h], [a[0] - .8, a[1], -h + 3], [a[0], a[1], -h * .4], [a[0] + .3, a[1], 0], [a[0], a[1], h * .4], [a[0] - .8, a[1], h - 3], [a[0] - e, mix(b[1], a[1], .8), h], [b[0] + e, mix(b[1], a[1], .2), h], [b[0], b[1], h - 2.6]]; }), { f: 'steel', crease: 34 });
    k.box(u.x + blade[0][0][0] - 48, u.y + 14, -15, u.x + blade[0][0][0] - 1, u.y + 26, 15, { c: 2, f: 'steel' }); for (let i = 0; i < 7; i++) { const [x, y] = F(.44 + i * .06); k.box(x - 2.4, y - 1, -9, x + .9, y + 1, 9, { c: .5, f: 'steel' }); }                                                    // fine lines across the face
  });

  part('Port cover', (d, k) => {
    const b = pick(d, 'rect', 'b')[0].b, m = pick(d, 'rect', 'm').map(r => r.b), rod = pick(d, 'rect', 'h').at(-1).b, mid = (b[1] + b[3]) / 2, H = (b[3] - b[1]) / 2, z = y => 57 - 6.4 * clamp(abs(y - mid) / H) ** 2.2, f = 'steel', skin = (x0, y0, x1, y1, lift, thick, r, c, n = 8) => k.within(([x, y, w]) => [x, y, z(y) + w], () => { const out = rect(x0, y0, x1, y1, r, 4), cut = span(n - 1, i => mix(y0, y1, (i + 1) / n)); const pts = out.flatMap((p, i) => { const q = out[(i + 1) % out.length], hits = cut.filter(y => (y - p[1]) * (y - q[1]) < 0).sort((a, b) => (a - b) * sign(q[1] - p[1])); return [p, ...hits.map(y => [mix(p[0], q[0], (y - p[1]) / (q[1] - p[1])), y])]; }); k.prism(pts, lift - thick, lift, { c, c0: .4, f }); });
    skin(...b, 0, 5, 8, 1.6); for (const r of m) skin(...r, 3, 4, 7, 2.2, 6);
    k.lathe([rod[0], (rod[1] + rod[3]) / 2, 53], X, [[0, 3.4, f], [1.2, 4.5, f], [rod[2] - rod[0] - 1.2, 4.5, f], [rod[2] - rod[0], 3.4, f]], { around: 16 }); for (const t of [.1, .42, .58, .9]) { const x = mix(b[0], b[2], t); k.lathe([x - 15, (rod[1] + rod[3]) / 2 - .4, 53], X, [[0, 5, f], [1, 6, f], [29, 6, f], [30, 5, f]], { around: 18 }); }
    const c = (m[0][2] + m[1][0]) / 2; skin(c - 11, b[1] + 6, c + 11, b[1] + 26, 5, 6, 6, 2, 2);
  });

  /** The plate behind the receiver: a ring around the tube with a tongue down the back. */
  function backPlate(k, x0, x1, socket) {
    const R = 72, t = 23, a = Math.asin(t / R) * 180 / Math.PI; k.prism(eased([...arc(0, 0, R, 90 + a, 450 - a, 52), [t, 98], [t - 8, 106], [-t + 8, 106], [-t, 98]], 1.5, 2), x0, x1, { to: FRONT, c: 1.8, f: 'steel', holes: [circle(0, 0, 57.6, 56)] });
    if (socket) both(s => { k.lathe([socket.x, socket.y, s * 8], [0, 0, s], [[0, socket.r, 'steel'], [36, socket.r, 'steel'], [38, socket.r - 2, 'steel'], [38, 14, 'steel'], [36.8, 12.6, VOID], [18, 12.6, VOID]], { around: 38 }); });
  }
  /** The notched nut that locks the tube. */
  function castleNut(k, x0, x1) {
    const R = 72, w = x1 - x0, ring = (n, deep, wide) => span(n * 8, i => { const s = floor(i / 8), q = i % 8, a0 = s / n * TAU, da = TAU / n, half = wide / R / 2, m = a0 + da / 2, seq = [a0, a0 + (da / 2 - half) * .34, a0 + (da / 2 - half) * .67, m - half, m - half, m + half, m + half, m + half + (da / 2 - half) * .5], r = q === 4 || q === 5 ? R - deep : R; return [r * cos(seq[q]), r * sin(seq[q])]; }), hole = [circle(0, 0, 57.8, 56)];
    k.prism(ring(8, 7, 14), x0, x0 + w * .3, { to: FRONT, c0: 1.4, c1: 0, f: 'steel', holes: hole }); k.prism(circle(0, 0, R - .2, 72), x0 + w * .29, x1 - w * .33, { to: FRONT, c: 0, f: 'steel', holes: hole }); k.prism(ring(4, 8, 25), x1 - w * .34, x1, { to: FRONT, c0: 0, c1: 1.4, f: 'steel', holes: hole });
  }
  part('End plate', (d, k) => { const b = pick(d, 'rect', 'b')[0].b, q = pick(d, 'circle', 'b')[0]; backPlate(k, b[0], b[2], q); }, true);
  part('Castle nut', (d, k) => { const b = pick(d, 'rect', 'b')[0].b; castleNut(k, b[0], b[2]); }, true);
  part('Buffer tube kit', (d, k) => { const r = pick(d, 'rect', 'b').map(q => q.b), c = pick(d, 'rect').length; if (r.length > 1) { backPlate(k, r[0][0], r[0][2]); castleNut(k, r[1][0], r[1][2]); } else { void c; const b = r[0]; k.prism(circle(0, 0, 66, 64), b[0], b[2], { to: FRONT, c: 2, f: 'steel', holes: [circle(0, 0, 57, 56)] }); } }, true);

  part('Folding adapter', (d, k) => {
    const [body, block] = pick(d, 'rect', 'b').map(r => r.b), gap = pick(d, 'rect', 'd')[0].b, knob1 = pick(d, 'circle', 'h')[0], f = 'alloy', R = 78, half = (x0, x1, front) => { k.lathe([x0, 0, 0], X, [[0, R - 3, f], [3, R, f], [x1 - x0 - 3, R, f], [x1 - x0, R - 3, f], ...(front ? [[x1 - x0, 52, 'dark'], [x1 - x0 - 2, 50, VOID]] : [])], { around: 72, power: 2.35, wide: .9, crease: 24 }); };
    half(body[0], gap[0] + .4, false); half(gap[2] - .4, body[2], true); k.lathe([gap[0] - 2, 0, 0], X, [[0, 60, 'steel'], [gap[2] - gap[0] + 4, 60, 'steel']], { around: 56 });
    for (const [a, b] of [[block[0], gap[0] - .5], [gap[2] + .5, block[2]]]) k.box(a, block[1], -34, b, block[3], 34, { c: 5, r: 8, f, along: 'x' });
    k.lathe([knob1.x, knob1.y, 28], Z, [[0, knob1.r + 3, f], [9, knob1.r + 3, f], [10, knob1.r + 2, f], [10, knob1.r, 'steel'], [14, knob1.r, 'steel'], [15.4, knob1.r - 1.6, 'steel']], { around: 30 });
    const mid = (gap[0] + gap[2]) / 2; for (const [y0, y1, s] of [[-62, -28, -1], [-26, 8, 1], [10, 44, -1]]) { k.lathe([mid, y0, -79], [0, 1, 0], [[0, 12, f], [1.6, 13.6, f], [y1 - y0 - 1.6, 13.6, f], [y1 - y0, 12, f]], { around: 28 }); k.box(mid + (s > 0 ? 0 : -36), y0 + 3, -78, mid + (s > 0 ? 36 : 0), y1 - 3, -58, { c: 3, f }); } k.lathe([mid, -65, -79], [0, 1, 0], [[0, 4.4, 'steel'], [1, 5.6, 'steel'], [111, 5.6, 'steel'], [112, 4.4, 'steel']], { around: 18 });   // its hinge is on the left side
    const top = pick(d, 'rect', 'm')[0].b; both(s => k.prism(rect(top[0] + 10, top[1] + 20, gap[0] - 8, 20, 8), s * 68, s * 71.6, { c: 1.2, f }));
  }, true);

  /* ---------- lights, lasers and what they hang on ---------- */
  /** Long-gun lights are drawn at bore height, where the forend is. In depth they hang beside it, this far to the right. */
  const BESIDE = 138;
  /** The front of a light: a bezel, a bright bowl and the emitter at the bottom of it. rows up to the bezel come first. */
  const bowl = (x, r, f = 'alloy') => [[x - 3, r, f], [x, r - 3, f], [x, r - 7, f], [x - 2.4, r - 8, 'dark'], [x - 4, r - 8.6, 'part lamp'], [x - 12, r * .72, 'part lamp'], [x - 24, r * .5, 'part lamp'], [x - 36, r * .24, 'part lamp'], [x - 37, r * .22, 'dark'], [x - 37, r * .13, 'part led'], [x - 34.5, r * .11, 'part led']];
  const grips = (n, deep = .955) => a => (((a / TAU * n) % 1 + 1) % 1 < .55 ? 1 : deep);

  function pistolLight(k, d, z0 = 0) {
    const foot = pick(d, 'rect', 'b')[0].b, p = pick(d, 'path', 'b')[0].p, xs = p.map(q => q[0]), ys = p.map(q => q[1]), a = min(...xs), z = max(...xs), c = (min(...ys) + max(...ys)) / 2, r = (max(...ys) - min(...ys)) / 2, neck = p[2][0], head = p[3][0], f = 'alloy', bw = r * .86, name = d.name;
    k.within(q => [q[0], q[1], q[2] + z0], () => {
      const out = rect(-bw, c - r * .8, bw, c + r * .8, r * .34, 6); k.prism(out, a, neck + 4, { to: FRONT, rows: [[a, r * .24], [a + 9, r * .07], [a + 20, 0], [neck, 0], [neck + 4, 2]], f, crease: 30 });
      k.lathe([0, c, 0], X, [[neck - 8, r * .74, f], [neck + 2, r * .82, f], [head, r, f], [head + (z - head) * .28, r, f], [head + (z - head) * .3, r - 2.4, f], [head + (z - head) * .36, r - 2.4, f], [head + (z - head) * .38, r, f, grips(28, .97)], [z - 9, r, f, grips(28, .97)], [z - 8, r, f], ...bowl(z, r)], { around: 84, crease: 26 });
      k.box(foot[0], foot[1], -36, foot[2], foot[3] + 6, 36, { c: 3, f, along: 'x' }); both(s => { k.prism(eased([[foot[0] + 6, foot[1] + 1], [foot[2] - 6, foot[1] + 1], [foot[2], foot[1] + 9], [foot[2], foot[3] + 4], [foot[0], foot[3] + 4], [foot[0], foot[1] + 9]], 3), s * 36, s * 48, { c: 3, f }); }); const x = mix(foot[0], foot[2], .5), y = foot[1] + 16; k.lathe([x, y, 47], Z, [[0, 14, 'steel'], [2, 14, 'steel'], [3, 14.6, 'steel', grips(20, .93)], [10, 14.6, 'steel', grips(20, .93)], [12, 12.4, 'steel']], { around: 40, crease: 26 }); k.box(x - 11, y - 1.5, 58, x + 11, y + 1.5, 59.6, { c: .4, f: 'dark' }); k.lathe([x, y, -47], [0, 0, -1], [[0, 9, 'steel'], [4, 9, 'steel'], [5, 7.4, 'steel']], { around: 6 });
      both(s => { k.prism(rect(a + 28, c - r * .5, a + 28 + (z - a) * .42, c - r * .08, 7), s * (bw - 2), s * (bw + 1.4), { c: 1, f }); k.box(a + 1, c - r * .34, s > 0 ? bw * .22 : -bw * .86, a + 17, c + r * .3, s > 0 ? bw * .86 : -bw * .22, { c: 4, r: 6, f: 'polymer', along: 'x' }); for (let i = 0; i < 3; i++) k.box(a - .6, c - r * .2 + i * r * .15, s > 0 ? bw * .34 : -bw * .74, a + 3, c - r * .2 + i * r * .15 + 3, s > 0 ? bw * .74 : -bw * .34, { c: .8, f: 'polymer' }); });   // a switch on either side at the back
      k.prism(rect(neck - (neck - a) * .74, -bw * .5, neck - 12, bw * .5, 8), c + r * .8 - 2, c + r * .8 + 1.6, { to: TOP, c: 1, f }); void name;                                                                             // the battery door
    });
  }
  function scoutLight(k, d) {
    const { y, rows: P } = profile(pick(d, 'path', 'b')[0].p), block = pick(d, 'rect', 'b')[0].b, screw = pick(d, 'circle', 'h')[0], x = i => P[i][0], r = i => P[i][1], f = 'alloy', c = [0, y, BESIDE], e = P.at(-1)[0];
    k.lathe(c, X, [[x(0) - .0, 18, 'rubber'], [x(0) + 1, 26, 'rubber'], [x(0) + 1, 28, 'dark'], [x(0) + 4, 28, 'dark'], [x(0) + 1, 30, f], [x(0), r(0) - 4, f], [x(0) + 3, r(0), f], [x(1), r(1), f, grips(26, .95)], [x(2) - 6, r(2), f, grips(26, .95)], [x(2) - 4, r(2), f], [x(2), r(2) - 2, f], [x(2) + 2, r(3) + 4, 'dark'], [x(3), r(3) + 4, f], [x(3) + 3, r(3), f], [x(4) - 60, r(4), f], [x(4) - 58, r(4) - 1.6, f], [x(4) - 54, r(4) - 1.6, f], [x(4) - 52, r(4), f], [x(4), r(4), f], [x(5), r(5), f], [x(5) + 30, r(5), f], ...span(4, i => [[x(5) + 34 + i * 13, r(5) - 3.4, f], [x(5) + 40 + i * 13, r(5) - 3.4, f], [x(5) + 41 + i * 13, r(5), f], [x(5) + 46 + i * 13, r(5), f]]).flat(), [e - 40, r(6), f, grips(12, .955)], [e - 20, r(6), f, grips(12, .955)], [e - 19, r(6), f], [e - 6, r(6), f], ...bowl(e, r(7) + 1)], { around: 84, crease: 26 });
    k.box(block[0], y + 24, BESIDE - 24, block[2], block[3], BESIDE + 24, { c: 4, r: 6, f, along: 'x' }); const m = (block[0] + block[2]) / 2; k.box(block[0] + 8, y + 20, 71, block[2] - 8, block[3] - 6, BESIDE - 12, { c: 3, r: 7, f }); k.prism(rect(block[0] - 8, y + 12, block[2] + 8, block[3] + 2, 13, 5), 70, 80, { c: 2.4, f });      // its arm to the slot beside it
    k.lathe([screw.x, screw.y, BESIDE + 22], Z, [[0, screw.r - 2, 'steel'], [3, screw.r - 2, 'steel'], [4, screw.r + 1, 'steel', grips(16, .92)], [15, screw.r + 1, 'steel', grips(16, .92)], [17, screw.r - 2, 'steel']], { around: 48, crease: 26 }); k.box(m - 9, screw.y - 1.4, BESIDE + 38, m + 9, screw.y + 1.4, BESIDE + 39.8, { c: .4, f: 'dark' });
  }
  const FOREND = 104;              // half the width: it goes around the factory's, which is 88 to 92
  /** A shotgun forend, seen from the front: a saddle around the magazine tube, open on top for the barrel. cut: a slot on each side, [middle, half its height, how deep]. */
  function saddle(y0, y1, w, soft, cut, line) {
    const H = y1 - y0, side = s => { const notch = line ? [[s * w, line[0] - line[1]], ...cut ? [[s * w, cut[0] - cut[1]], [s * (w - cut[2]), cut[0] - cut[1]], [s * (w - cut[2]), cut[0] + cut[1]], [s * w, cut[0] + cut[1]]] : [], [s * w, line[0] + line[1]]] : [], shape = soft ? [[s * 45, y0], [s * (w - 20), y0], [s * (w - 7), y0 + H * .07], [s * (w - 2), y0 + H * .18], [s * w, y0 + H * .3], ...notch, [s * w, y0 + H * .64], [s * (w - 3), y0 + H * .76], [s * (w - 13), y0 + H * .89], [s * (w - 31), y0 + H * .965], [s * (w - 54), y1]] : [[s * 46, y0], [s * (w - 26), y0], [s * w, y0 + H * .16], ...notch, [s * w, y0 + H * .72], [s * (w - 46), y1]]; return shape; };
    const right = side(1), left = side(-1).reverse(), groove = y0 > 0 ? arc(0, y0 - 22, 45, 150, 30, 10) : []; return [...right, ...left, ...groove];
  }
  /** The whole length of one: slots: [x0, y0, x1, y1] on both sides, ribs: [from, to, step, how deep] bands of grooves around it. */
  function forend(k, x0, x1, y0, y1, slots, { w = FOREND, soft = true, f = 'polymer', ribs = [], end = 13 } = {}) {
    const at = [], S = slots.slice().sort((a, b) => a[0] - b[0]), line = S.length ? [(S[0][1] + S[0][3]) / 2, (S[0][3] - S[0][1]) / 2] : null, crease = soft ? 32 : 14, plain = (a, b, first, last) => { const rows = first ? [[a, end], [a + end * .3, end * .42], [a + end, 0]] : [[a, 0]]; for (const [r0, r1, step, deep] of ribs) for (let x = r0; x + step <= r1 + .1; x += step) if (x > a + (first ? end : 0) + 1 && x + step * .4 < b - (last ? end : 0) - 1) rows.push([x, 0], [x + 1.6, deep], [x + step * .36, deep], [x + step * .36 + 1.6, 0]); rows.push(...last ? [[b - end, 0], [b - end * .3, end * .42], [b, end]] : [[b, 0]]); k.prism(saddle(y0, y1, w, soft, null, line), 0, 1, { to: FRONT, rows, f, crease }); };
    let x = x0; for (const [a, q0, b, q1] of S) { const c = (q0 + q1) / 2, h = (q1 - q0) / 2; plain(x, a, x === x0, false); for (const [u, v, g] of [[a, a + 3, .5], [a + 3, a + 8, .82], [a + 8, b - 8, 1], [b - 8, b - 3, .82], [b - 3, b, .5]]) k.prism(saddle(y0, y1, w, soft, [c, h * g, 9], line), u, v, { to: FRONT, c: 0, f, crease }); at.push([a, b, c, h]); x = b; } plain(x, x1, x === x0, true);
    for (const [a, b, c, h] of at) both(s => k.prism(rect(a + 2, c - h + 1.5, b - 2, c + h - 1.5, h - 2, 5), s * (w - 11), s * (w - 8.2), { c: .3, f: 'dark' }));
  }
  /** The forend with a light in it, for a pump shotgun. */
  function racker(k, d) {
    const p = pick(d, 'path', 'b')[0].p, ribs = pick(d, 'rect', 'm').map(r => r.b), lens = pick(d, 'rect', 'h')[0].b, w = FOREND, f = 'polymer', y = (lens[1] + lens[3]) / 2 - 4, r = (lens[3] - lens[1]) / 2 + 9, xs = p.map(q => q[0]), ys = p.map(q => q[1]), e = max(...xs), y0 = min(...ys), y1 = max(...ys) - 12, a0 = min(...xs), a1 = p[1][0], step = ribs[1][0] - ribs[0][0];
    forend(k, a0, a1, y0, y1, [], { w, f, end: 12, ribs: [[ribs[0][2], ribs.at(-1)[0] + step * .5, step, 4.4]] });
    k.lathe([0, y, 0], X, [[a1 - 150, r - 6, f], [a1 - 110, r + 1, f], [a1 + 4, r + 1, f], [a1 + 6, r - 3, 'dark'], [a1 + 9, r - 3, 'alloy'], [a1 + 11, r + 1, 'alloy'], [e - 30, r + 1, 'alloy', grips(20, .95)], [e - 8, r + 1, 'alloy', grips(20, .95)], [e - 7, r + 1, 'alloy'], ...bowl(e, r + 1)], { around: 80, crease: 26 });
    k.prism([[-34, y0 + 60], [34, y0 + 60], [w - 12, y - 8], [w - 22, y + r - 6], [-w + 22, y + r - 6], [-w + 12, y - 8]], a1 - 40, a1 + 5, { to: FRONT, rows: [[a1 - 40, 0], [a1 - 18, 0], [a1 + 5, 11]], f });
    const s0 = ribs[3][0], h = y0 + (y1 - y0) * .3; both(s => { k.prism(rect(s0, h, s0 + 176, h + 34, 16, 6), s * (w - 4), s * (w + 7), { c: 3.4, round: 2, f: 'rubber' }); for (let i = 0; i < 9; i++) k.box(s0 + 22 + i * 15.6, h + 7, s > 0 ? w + 5 : -w - 9, s0 + 28 + i * 15.6, h + 27, s > 0 ? w + 9 : -w - 5, { c: 1, f: 'rubber' }); });   // a switch on each side
  }
  part('Weapon light', (d, k) => {
    if (pick(d, 'rect', 'm').length > 5) return racker(k, d); if (pick(d, 'circle', 'h').length) return scoutLight(k, d); if (!pick(d, 'rect', 'b').length) return false; return pistolLight(k, d);
  }, true);

  part('Light mount', (d, k) => {
    const b = pick(d, 'rect', 'b')[0].b, f = 'alloy', y = (b[1] + b[3]) / 2; k.prism(rect(b[0], b[1], b[2], b[3], 13, 6), 73, 84, { c: 2.4, c0: 1, f }); both(s => k.screw([(b[0] + b[2]) / 2 + s * 58, y, 83], Z, 9.4, 4, { f: 'steel' }));
    const x0 = b[0] + 30, x1 = b[2] - 30; k.prism(eased([[82, b[1] + 4], [82, b[3] - 4], [BESIDE - 22, b[3]], [BESIDE + 20, b[3]], [BESIDE + 24, b[3] - 8], [BESIDE + 24, b[3] - 14], [BESIDE - 24, b[3] - 14], [96, b[1] + 6]], [2, 3, 8, 5, 3, 2, 8, 5], 3), x0, x1, { to: FRONT, c: 2.4, f }); for (const x of [x0 + 20, x1 - 20]) k.screw([x, b[3] - 1, BESIDE], [0, 1, 0], 7.4, 1.6, { f: 'steel' });
  });

  part('Remote switch', (d, k) => {
    const cord = pick(d, 'path', 'cb')[0].curve, b = pick(d, 'rect', 'b')[0].b, t = pick(d, 'rect', 'h')[0].b, f = 'rubber'; k.prism(rect(b[0], -21, b[2], 21, 11, 5), b[1], b[3], { to: TOP, rows: [[b[1], 6], [b[1] + 3, 2], [b[1] + 7, 0], [b[3] - 2, 0], [b[3], 1.6]], f });
    k.prism(rect(t[0], -14, t[2], 14, 9, 5), b[1] - 1.6, t[3], { to: TOP, c: 1.4, f }); const n = floor((t[2] - t[0] - 24) / 13); for (let i = 0; i < n; i++) k.box(t[0] + 14 + i * 13, b[1] - 3.4, -10, t[0] + 20 + i * 13, b[1], 10, { c: 1, f });
    for (const x of [b[0] + 26, b[2] - 26]) both(s => k.prism([[x - 9, b[1] + 8], [x + 9, b[1] + 8], [x + 9, b[3] + 13], [x - 9, b[3] + 13]], s * 20.4, s * 43.6, { c: 1.4, f: 'polymer' }));            // its clips reach over the rail
    const [A, B, C, D] = cord, path = span(41, i => { const q = i / 40, p = [0, 1].map(j => (1 - q) ** 3 * A[j] + 3 * (1 - q) ** 2 * q * B[j] + 3 * (1 - q) * q * q * C[j] + q ** 3 * D[j]); return [p[0], p[1], BESIDE * smooth(q * 1.22)]; }); k.wire(path, 5, { around: 10, f });
    k.lathe(path[0], sub(path[2], path[0]), [[-8, 10, f], [6, 10, f], [8, 8, f], [22, 6, f]], { around: 18 }); k.lathe(path[40], sub(path[38], path[40]), [[-5, 11, f], [8, 13, f], [16, 13, f], [18, 9, f], [36, 6.4, f]], { around: 20 });
  });

  /** A box laser on the top rail: a wide lens for the illuminator, a small one for the pointer, and a dial. */
  part('IR laser', (d, k) => {
    const T = pick(d, 'path', 'b').map(s => s.p), body = T.at(-1), big = profile(T[0]), little = profile(T[1]), dial = pick(d, 'circle', 'h')[0], label = pick(d, 'rect', 'm').at(-1).b, x0 = min(...body.map(p => p[0])), x1 = max(...body.map(p => p[0])), top = min(...body.map(p => p[1])), low = max(...body.map(p => p[1])), rail = low - 20, w = 62, f = 'polymer', R = big.rows[0][1], r = little.rows[0][1], end = big.rows.at(-1)[0], tip = little.rows.at(-1)[0], zb = w - R - 3;
    k.prism(eased(body, [10, 8, 12, 10, 5, 8, 8, 5], 3), -w, w, { c: 8, round: 3, f }); k.box(x0 + 60, rail - 8, -47, x1 - 46, low + 1, 47, { c: 3, f: 'alloy' });
    k.lathe([0, big.y, zb], X, [[x1 - 26, R - 3, 'alloy'], [x1 - 6, R, 'alloy'], [end - 26, R, 'alloy'], [end - 24, R, 'alloy', grips(30, .95)], [end - 6, R, 'alloy', grips(30, .95)], [end - 2, R, 'alloy'], [end, R - 3, 'alloy'], [end, R - 7, 'alloy'], [end - 5, R - 9, 'dark'], [end - 14, R - 10, GLASS], [end - 11, R * .3, GLASS]], { around: 60, crease: 26 });
    for (const [z, y, q, e] of [[-w + r + 5, little.y, r, tip], [-w + r + 6, big.y + 2, r * .86, tip - 8]]) k.lathe([0, y, z], X, [[x1 - 22, q - 2, 'alloy'], [x1 - 6, q, 'alloy'], [e - 2, q, 'alloy'], [e, q - 2, 'alloy'], [e, q - 6, 'alloy'], [e - 4, q - 7, 'dark'], [e - 12, q - 8, 'part ruby'], [e - 10, q * .3, 'part ruby']], { around: 36, crease: 26 });
    k.lathe([0, little.y + 1, zb + 4], X, [[x1 - 22, 12, 'steel'], [x1 + 4, 12, 'steel'], [x1 + 6, 10, 'steel'], [x1 + 6, 6, 'dark'], [x1 + 4, 5, 'dark']], { around: 24 });
    k.lathe([dial.x, dial.y, w - 6], Z, [[0, dial.r - 4, 'steel'], [7, dial.r - 4, 'steel'], [8, dial.r, 'steel', grips(20, .92)], [22, dial.r, 'steel', grips(20, .92)], [24, dial.r - 3, 'steel']], { around: 60, crease: 26 }); k.box(dial.x - 17, dial.y - 2, w + 17, dial.x + 17, dial.y + 2, w + 18.6, { c: .5, f: 'dark' });
    k.prism(rect(...label, 6), w - 2, w + 1.4, { c: 1, f: 'part smoke' }); for (let i = 0; i < 3; i++) k.box(label[0] + 12, label[1] + 9 + i * 9.4, w + .8, label[2] - 14 - i * 22, label[1] + 11.6 + i * 9.4, w + 2, { c: .3, f: 'part mark' });
    const L = x1 - x0; k.prism(rect(x0 + L * .1, -w + 12, x0 + L * .34, 4, 8), top - 3.4, top + 5, { to: TOP, c: 2, f: 'rubber' }); k.lathe([x0 + L * .5, top + 4, 26], UP, [[0, 23, 'alloy'], [7, 23, 'alloy'], [8, 20, 'alloy', grips(20, .9)], [4 + 5, 20, 'alloy', grips(20, .9)]], { around: 40, crease: 26 }); k.lathe([x0 + L * .5, top - 3, 26], UP, [[0, 6, 'part mark'], [1.4, 5, 'part mark']], { around: 14 }); for (const z of [-26, 26]) k.lathe([x0 + L * .66, top + 4, z], UP, [[0, 13, 'steel'], [6, 13, 'steel'], [7, 11.6, 'steel'], [7, 4, 'dark'], [5, 3, 'dark']], { around: 24 });
    k.lathe([x0 + 9, (top + rail) / 2 - 6, -22], [-1, 0, 0], [[0, 27, 'alloy'], [5, 27, 'alloy', grips(16, .93)], [8.6, 27, 'alloy', grips(16, .93)], [9, 24, 'alloy']], { around: 48, crease: 26 });
  });

  /* ---------- rails, saddles and shotgun parts ---------- */
  part('Rail section', (d, k) => {
    const p = pick(d, 'path', 'b')[0].p, low = max(...p.map(q => q[1])), top = min(...p.map(q => q[1])), x0 = min(...p.map(q => q[0])), x1 = max(...p.map(q => q[0])), over = p.map(([x, y]) => [x, -y]).reverse(), f = 'polymer'; k.within(([x, y, z]) => [x, -y, z], () => { rail(k, x0, x1, -low, -top, slotsIn(over), { foot: 29, f }); for (const x of [x0 + 39, (x0 + x1) / 2, x1 - 39]) { const s = slotsIn(over), at = s.reduce((a, b) => abs(b + 10.5 - x) < abs(a + 10.5 - x) ? b : a, s[0]) + 10.5; k.screw([at, -low + 12.4, 0], UP, 9.4, 3, { f: 'steel' }); } });
  });
  part('ARCA rail', (d, k) => {
    const [x0, y0, x1, y1] = d.box, f = 'alloy'; k.prism([[-58, y0], [58, y0], [58, y0 + 15], [75, y0 + 27], [75, y1], [12, y1], [9, y1 - 5], [-9, y1 - 5], [-12, y1], [-75, y1], [-75, y0 + 27], [-58, y0 + 15]], x0, x1, { to: FRONT, c: 2, f });
    const n = max(3, round((x1 - x0) / 240)); for (let i = 0; i < n; i++) { const x = mix(x0 + 60, x1 - 60, i / (n - 1)); for (const e of [-22, 22]) { k.lathe([x + e, y1 - 5.4, 0], [0, 1, 0], [[0, 8.6, 'steel'], [2.4, 8.6, 'steel'], [3.4, 7.4, 'steel'], [3.4, 4, 'steel'], [1, 3.6, 'dark']], { around: 18 }); } both(s => k.prism(rect(x - 34, y0 + 4, x + 34, y0 + 12, 3), s * 56, s * 59.6, { c: .8, f })); }
    for (let x = x0 + 25; x < x1 - 20; x += 50) both(s => k.box(x - .9, y1 - 7, s > 0 ? 66 : -75.6, x + .9, y1 - 2.6, s > 0 ? 75.6 : -66, { c: .3, f: 'part mark' }));                                       // the scale along its edge
  });
  part('Optic mount', (d, k) => {
    const p = pick(d, 'path', 'b')[0].p, slots = slotsIn(p), top = min(...p.map(q => q[1])), x0 = min(...p.map(q => q[0])), x1 = max(...p.map(q => q[0])), f = 'alloy', holes = pick(d, 'rect', 'd').map(r => rect(...r.b, 8)), low = max(...p.map(q => q[1])), at = x => slots.reduce((a, b) => abs(b + 10.5 - x) < abs(a + 10.5 - x) ? b : a, slots[0]) + 10.5, bolts = [.1, .5, .9].map(t => at(mix(x0, x1, t)));
    if (!holes.length) { rail(k, x0, x1, top, low, slots, { foot: 33, f }); k.prism([[-33, top + 17], [33, top + 17], [40, low], [22, low], [0, low - 3], [-22, low], [-40, low]], x0 + 3, x1 - 3, { to: FRONT, c: 1.6, f }); for (const x of bolts) k.screw([x, top + 12.4, 0], UP, 10, 2.6, { f: 'steel' }); return; }
    rail(k, x0, x1, top, top + 30, slots, { foot: 31, f }); for (const x of bolts) k.screw([x, top + 12.4, 0], UP, 9, 2.4, { f: 'steel' });
    const saddle = /1301|A300/i.test(d.sku + d.name), arm = p.slice(-5, -1).map(([x, y]) => [x, y]), a = min(...arm.map(q => q[0])), b = max(...arm.map(q => q[0])), z = saddle ? 70 : 72, w = 11, bar = pick(d, 'rect', 'm')[0].b, plate = eased([[a, top + 50], [b, top + 50], [b - 30, low], [a + 30, low]], [4, 4, 16, 16], 4);
    k.prism(saddle ? [[-34, top + 25], [34, top + 25], [z + w, top + 50], [z + w, top + 66], [z, top + 66], [z - 6, top + 56], [30, top + 38], [-30, top + 38], [-z + 6, top + 56], [-z, top + 66], [-z - w, top + 66], [-z - w, top + 50]] : [[-34, top + 24], [33, top + 24], [33, top + 34], [-32, top + 36], [-z + 2, top + 54], [-z, top + 66], [-z - w, top + 66], [-z - w, top + 46]], a, b, { to: FRONT, c: 1.6, f });
    for (const s of saddle ? [1, -1] : [-1]) { k.prism(plate, s * z, s * (z + w), { c: 2.4, f, holes }); const e = s * (z + w), n = s * 1; for (const t of [.12, .88]) k.screw([mix(bar[0], bar[2], t), (bar[1] + bar[3]) / 2, e], [0, 0, n], 11, 5, { f: 'steel' });
      if (!saddle) { k.prism(eased([[bar[0] + 40, bar[1] + 6], [bar[2] - 24, bar[1]], [bar[2], bar[1] + 8], [bar[2], bar[3] - 8], [bar[2] - 24, bar[3]], [bar[0] + 40, bar[3] - 6]], 7, 3), e, e - 10, { c: 2.6, f: 'steel' }); k.lathe([bar[2] - 26, (bar[1] + bar[3]) / 2, e - 8], [0, 0, -1], [[0, 14, 'steel'], [6, 14, 'steel'], [7, 12.4, 'steel'], [7, 6, 'steel'], [5, 5, 'dark']], { around: 30 }); k.box(bar[0] - 12, low - 40, -z, bar[2] + 12, low - 6, -z + 6, { c: 1.6, f }); } }
  });
  part('Magwell', (d, k) => {
    const p = pick(d, 'path', 'b')[0].p, [y0, y1] = [min(...p.map(q => q[1])), max(...p.map(q => q[1]))], at = t => [mix(p[0][0], p[3][0], t), mix(p[1][0], p[2][0], t)], f = 'alloy', ring = (t, side, inn, y = mix(y0, y1, t)) => { const [a, b] = at(t); return rect(a + inn, -side + inn, b - inn, side - inn, [22, 26, 26, 22].map(v => max(4, v - inn * .6)), 6).map(([x, z]) => [x, y, z]); };
    k.loft([ring(0, 50, 2.4), ring(.06, 50, 0), ring(.5, 53, 0), ring(.9, 61, 0), ring(.97, 62, 1.2), ring(1, 62, 4), ring(1, 62, 7), ring(.93, 62, 10), ring(.62, 56, 14), ring(.2, 50, 13), ring(0, 50, 13)], { loop: true, f, crease: 30 }); const [a, b] = at(.3); both(s => k.prism(rect(a + 34, mix(y0, y1, .22), b - 34, mix(y0, y1, .58), 6), s * 49, s * 54, { c: 1.4, f })); k.screw([b - 1, mix(y0, y1, .32), 0], X, 6.4, 3, { f: 'steel' });
  });
  part('Shell carrier', (d, k) => {
    const plate = pick(d, 'rect', 'b')[0].b, hull = pick(d, 'rect', 'm').map(r => r.b), base = pick(d, 'rect', 'h').map(r => r.b).filter(b => b[2] - b[0] > 40), band = pick(d, 'rect', 'd')[0].b, z0 = 68, c = 119, r = 39.6, mid = hull.map(b => (b[0] + b[2]) / 2), f = 'polymer';
    k.prism(rect(...plate, 12, 5), z0, z0 + 9, { c: 2.4, f: 'alloy' }); for (const [x, y] of [[plate[0] + 13, plate[1] + 18], [plate[2] - 13, plate[1] + 18], [plate[0] + 13, plate[3] - 18], [plate[2] - 13, plate[3] - 18]]) k.screw([x, y, z0 + 8], Z, 8, 4, { f: 'steel' });
    const front = mid.flatMap(x => arc(x, c, r + 5, -148, -32, 9).map(([u, v]) => [u, 2 * c - v])).reverse(), clip = [[plate[0] + 10, z0 + 8], [plate[2] - 10, z0 + 8], ...[[mid.at(-1) + r + 5, c - 6]], ...front, [mid[0] - r - 5, c - 6]]; for (const [a, b] of [[band[1], band[3]], [plate[3] - 44, plate[3] - 26]]) k.prism(clip, a, b, { to: TOP, c: 1.4, f, holes: mid.map(x => circle(x, c, r + .5, 26)) });     // clips that go round the shells
    const fold = a => 1 - .1 * abs(sin(a * 3)); hull.forEach((h, i) => { const y0 = h[1], y1 = base[i][1], y2 = base[i][3]; k.lathe([mid[i], y2, c], UP, [[0, 12, BRASS], [.4, 12, 'dark'], [.4, 14, BRASS], [0, r - 3, BRASS], [1.4, r + 2, BRASS], [5, r + 2, BRASS], [6.4, r, BRASS], [y2 - y1 - 3, r, BRASS], [y2 - y1, r - .8, BRASS], [y2 - y1, r - .8, 'part hull'], [y2 - y0 - 6, r - .8, 'part hull'], [y2 - y0, r - 6, 'part hull'], [y2 - y0, r - 9, 'part hull', fold], [y2 - y0 - 7, r * .5, 'part hull', fold], [y2 - y0 - 9, 3, 'part hull']], { around: 36, crease: 30 }); });
  });
  part('Magazine tube', (d, k) => {
    const { y, rows: P } = profile(pick(d, 'path', 'b')[0].p), marks = pick(d, 'path', 'k').map(s => s.p[0][0]), f = 'steel', out = []; P.forEach(([x, r], i) => out.push([i === P.length - 1 ? x : x, i === P.length - 1 ? r : r, f])); const [a, b, c, e, g] = P, n = P.at(-1); void b; void c; void e; void g;
    k.lathe([0, y, 0], X, [[a[0], a[1] - 9, f], [a[0], a[1] - 2, f], [a[0] + 2, a[1], f], [a[0] + 10, a[1], f], [a[0] + 11, a[1], f, grips(40, .95)], [P[1][0] - 9, a[1], f, grips(40, .95)], [P[1][0] - 8, a[1], f], [P[1][0], P[1][1], f], [P[2][0], P[2][1], f], [marks.at(-1) - 2, P[3][1], f], [marks.at(-1), P[3][1] - 2, 'dark'], [marks.at(-1) + 2, P[3][1], f], [P[3][0] - 14, P[3][1], f, grips(24, .96)], [P[3][0], P[3][1], f, grips(24, .96)], [n[0] - 3, n[1], f], [n[0], n[1] - 3, f], [n[0], 15, f], [n[0] - 4, 13, 'dark']], { around: 80, crease: 24 }); void out;
  });
  part('Forend', (d, k) => {
    const slots = pick(d, 'rect', 'd').map(r => r.b), metal = /GGG|MI-/.test(d.sku), f = metal ? 'alloy' : 'polymer', [x0, y0, x1, y1] = d.box, H = y1 - y0, a = slots[0][0], b = slots.at(-1)[2];
    forend(k, x0, x1, y0, y1, slots, { soft: !metal, f, end: metal ? 7 : 14, ribs: metal ? [] : [[x0 + 18, a - 6, 13, 3], [b + 8, x1 - 16, 13, 3]] });
    if (metal) both(s => { for (let i = 0; i + 1 < slots.length; i++) k.prism(rect(slots[i][2] + 14, slots[i][1] - 2, slots[i + 1][0] - 14, slots[i][3] + 2, 6), s * (FOREND - 1), s * (FOREND + 1.4), { c: .8, f }); });
    if (y0 < 0) { const n = floor((x1 - x0 - 60) / 39.4), s0 = x0 + 30; rail(k, s0 - 8, s0 + n * 39.4 + 8, y0, y0 + 26, span(n, i => s0 + 9 + i * 39.4), { foot: 31, f }); }
    for (const c of slots.filter((_, i) => i % 2 === 0)) k.prism(rect(c[0], -10, c[2], 10, 9.6, 5), y1 - 3, y1 + .7, { to: TOP, c: .3, f: 'dark' }); void H;       // the same slots underneath
  }, true);

  /* ---------- the way in ---------- */
  /** What this file can build for a drawn item: { id, at, make }, or null. Items that differ only in where they are share an id. */
  KIT.maker = maker; KIT.shapes = { rail, mouth, rect, circle, tidy };
  KIT.partFor = item => {
    const make = PARTS[item?.role]; if (!make || !item.svg || !item.box?.every(Number.isFinite) || /^\s*<use href="#s-[^"]+"(?: transform="translate\([^()]*\)")?\/>\s*$/.test(item.svg)) return null;   // a photo part has its own form
    const d = read(item, LEVEL.has(item.role)); return { id: `part:${item.role}:${item.sku}:${JSON.stringify([d.box, d.shapes])}`, at: d.at, make: () => { const k = maker(); if (make(d, k) === null || !k.solids.length) return null; return k.done(d.box[0], d.box[2]); } };
  };
  /** The same, in place, for whoever wants one item's geometry and nothing else. */
  KIT.parts = Object.fromEntries(Object.keys(PARTS).map(role => [role, item => { const p = KIT.partFor({ ...item, role }), g = p?.make(); if (!g) return null; for (let i = 0; i < g.v.length; i += 8) { g.v[i] += p.at[0]; g.v[i + 1] += p.at[1]; } return g; }]));
  /* ---------- sights a long gun needs and its picture doesn't show ---------- */
  /** Folding ones for a bare rail, and for the others what the maker fits. aims.js says which gun gets what, as one item with the role 'Fitted sights' whose data-f lists [builder, ...where]. y: the line you look along. */
  const bow = (r, a0, a1, y, n = 10) => span(n + 1, i => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [sin(a) * r, y - cos(a) * r]; });
  /** The foot of anything that clamps to a rail: over it, and round its edges. */
  const foot = (k, x0, x1, rail, f) => { k.prism([[-41, rail - 13], [41, rail - 13], [47, rail - 7], [47, rail + 9], [38, rail + 20], [33, rail + 14], [42, rail + 4], [38, rail - .8], [-38, rail - .8], [-42, rail + 4], [-33, rail + 14], [-38, rail + 20], [-47, rail + 9], [-47, rail - 7]], x0, x1, { to: FRONT, c: 1.6, f }); k.screw([(x0 + x1) / 2 + 14, rail + 3, 46], [0, 0, 1], 9, 4, { f: 'steel' }); k.lathe([(x0 + x1) / 2 + 14, rail + 3, -46], [0, 0, -1], [[-1, 8, 'steel'], [3, 8, 'steel'], [4, 6.6, 'steel']], { around: 6 }); };
  const BLACK = 'polymer';   // open sights are blacked so that nothing on them shines back at you: the dullest black there is, whatever they are made of
  const knurl = n => a => (((a / TAU * n) % 1 + 1) % 1 < .55 ? 1 : .94), SIGHTS = {
    /** A folding rear sight, up: x its middle, the top of the rail, the line you look along, the ring's radius and its opening. */
    rear(k, x, rail, y, R = 27, r = 13) {
      const f = 'alloy', t = 7; foot(k, x - 52, x + 58, rail, f); k.box(x - 40, rail - 24, -36, x + 46, rail - 10, 36, { c: 3, f, along: 'x' }); k.lathe([x, rail - 22, -39], [0, 0, 1], [[0, 5, 'steel'], [2, 7.5, 'steel'], [76, 7.5, 'steel'], [78, 5, 'steel']], { around: 22 });
      const neck = 15, a = Math.asin(neck / R) * 180 / Math.PI, low = rail - 20; k.prism([...bow(R, 180 - a, -180 + a, y, 40), [-neck - 5, y + R + 12], [-24, low - 12], [-24, low], [24, low], [24, low - 12], [neck + 5, y + R + 12]], x - t, x + t, { to: FRONT, c: 2.2, round: 2, f, holes: [circle(0, y, r, 40)], hf: 'steel' });
      k.prism(circle(0, y, r + 4.5, 40), x - t - 2.2, x - t + 1, { to: FRONT, c: 1.4, f: 'steel', holes: [circle(0, y, r, 40)] });
      both(s => k.prism([[x - 15, low], [x - 13, y + 26], [x - 9, y + 17], [x + 9, y + 17], [x + 16, y + 28], [x + 24, low]], s * 27, s * 34, { c: 2, f })); k.lathe([x + 3, y + R + 16, 33], [0, 0, 1], [[0, 11, 'steel', knurl(16)], [9, 11, 'steel', knurl(16)], [11, 8.5, 'steel']], { around: 48, crease: 24 });
    },
    /** A folding front sight, up: a post in a ring, or between two ears. */
    front(k, x, rail, y, ring = 0) {
      const f = 'alloy', t = 6.5, low = rail - 20; foot(k, x - 50, x + 50, rail, f); k.box(x - 38, rail - 24, -34, x + 38, rail - 10, 34, { c: 3, f, along: 'x' }); k.lathe([x, rail - 22, -37], [0, 0, 1], [[0, 5, 'steel'], [2, 7.5, 'steel'], [72, 7.5, 'steel'], [74, 5, 'steel']], { around: 22 });
      if (ring) { const R = 32, r = 26.5, n = 17, a = Math.asin(n / R) * 180 / Math.PI; k.prism([...bow(R, 180 - a, -180 + a, y, 44), [-21, low - 8], [-21, low], [21, low], [21, low - 8]], x - t, x + t, { to: FRONT, c: 1.6, round: 2, f, holes: [circle(0, y, r, 48)] }); }
      else { k.prism([[-24, low], [24, low], [21, y + 26], [-21, y + 26]], x - t, x + t, { to: FRONT, c: 1.6, f }); both(s => k.within(p => [p[0], p[1], p[2] + s * (((p[1] - y) / 30) ** 2 * 2.2 - 2)], () => k.box(x - t - 3, y - 17, s > 0 ? 23 : -29.5, x + t + 3, y + 40, s > 0 ? 29.5 : -23, { c: 2, f }))); }
      k.lathe([x, y + 30, 0], [0, -1, 0], [[0, 7.4, 'steel', knurl(12)], [5, 7.4, 'steel', knurl(12)], [6, 4.4, 'steel'], [15, 3.9, 'steel'], [16, 3.4, 'steel'], [30, 3.4, 'steel']], { around: 26, crease: 24 });
    },
    /** A ghost ring on a shotgun's receiver: x from and to, the top it stands on, the line, the ring. */
    ghost(k, x0, x1, base, y, R = 21, r = 13.5) {
      const f = BLACK, x = x0 + (x1 - x0) * .42, a = Math.asin(9 / R) * 180 / Math.PI; k.prism([[x0, base + 6], [x0 + 6, base - 7], [x1 - 34, base - 9], [x1, base - 2], [x1, base + 6]], -31, 31, { c: 2.4, f }); both(s => k.prism([[x - 34, base - 5], [x - 20, y - 6], [x - 12, y - 15], [x + 10, y - 15], [x + 22, y - 2], [x + 44, base - 6]], s * 26, s * 32, { c: 2, f }));
      k.prism([...bow(R, 180 - a, -180 + a, y, 40), [-9, base - 4], [9, base - 4]], x - 3.6, x + 3.6, { to: FRONT, c: 1.5, f, holes: [circle(0, y, r, 44)] }); k.lathe([x, y + 9, 31], [0, 0, 1], [[0, 9, f, knurl(14)], [7, 9, f, knurl(14)], [8.4, 7, f]], { around: 42, crease: 24 }); for (const q of [x0 + 14, x1 - 16]) k.screw([q, base - 8, 0], [0, -1, 0], 7, 1.6, { f: BLACK });
    },
    /** A blade on a barrel: x from and to, the barrel's top, the line, half its width. */
    blade(k, x0, x1, base, y, t = 4, ramp = 9) { k.prism([[x0 - 26, base + 5], [x0 - 20, base - 5], [x1 + 14, base - 5], [x1 + 24, base + 5]], -ramp, ramp, { c: 1.8, f: BLACK }); k.prism([[x0, base], [x0, y], [x0 + 13, y], [x1, y + 16], [x1 + 10, base]], -t, t, { c: .7, f: BLACK }); },
    /** A post between two ears, on a barrel: x from and to, the barrel's top, the line. dot: the finish of the dot on the post. */
    guard(k, x0, x1, base, y, dot = '', t = 5.5) {
      const f = BLACK, x = x0 + (x1 - x0) * .4; k.prism([[x0 - 12, base + 5], [x0, base - 11], [x1, base - 11], [x1 + 26, base + 5]], -30, 30, { c: 2.4, f }); both(s => k.within(p => [p[0], p[1], p[2] + s * clamp((base - 14 - p[1]) / 60) * 3], () => k.prism(eased([[x0, base - 8], [x0 + (x1 - x0) * .22, y - 6], [x0 + (x1 - x0) * .36, y - 16], [x1 - (x1 - x0) * .22, y - 16], [x1, y + 4], [x1 + 12, base - 8]], [2, 8, 6, 6, 8, 2], 3), s * 24, s * 29.5, { c: 1.6, f })));
      k.prism([[x - 7, base - 8], [x - 5, y], [x + 7, y], [x + 20, base - 8]], -t, t, { c: .7, f }); if (dot) k.lathe([x - 4.6, y + 8, 0], [-1, 0, 0], [[0, 3.7, dot], [1.1, 3.6, dot], [1.3, 3, dot]], { around: 22 });
    },
    /** A broad post without ears, a small notch in its top. */
    post(k, x0, x1, base, y, t = 7) { const f = BLACK, w = 1.9, side = (y0, y1) => { const u = q => x0 + (x1 - x0) * .36 * (base - q) / (base - y); return [[u(y1), y1], [u(y0), y0], [x0 + (x1 - x0) * .62, y0], [mix(x1, x0 + (x1 - x0) * .62, clamp((base - y1) / (base - y))), y1]]; }; k.prism([[x0 - 16, base + 5], [x0 - 8, base - 6], [x1 + 8, base - 6], [x1 + 18, base + 5]], -13, 13, { c: 1.8, f }); k.prism(side(y + 5, base - 4), -t, t, { c: .6, f }); both(s => k.prism(side(y, y + 5.1), s * w, s * t, { c: .5, f })); for (let q = y + 9; q < base - 14; q += 4.2) { const u = x0 + (x1 - x0) * .36 * (base - q) / (base - y); k.box(u - .7, q, -t + .8, u + 1.6, q + 1.5, t - .8, { c: .2, f: 'dark' }); } },
    /** A plate with a square notch: x from and to, what it stands on, the line (the notch's top), half its width, half the notch, how deep, the dots' finish. */
    notch(k, x0, x1, base, y, t = 20, w = 6, deep = 11, dots = '') {
      const f = BLACK; k.prism([[x0 - 8, base + 5], [x0 - 4, base - 7], [x1 + 12, base - 7], [x1 + 30, base + 5]], -t, t, { c: 1.6, f }); k.prism([[x0, base - 5], [x0, y + deep], [x0 + 12, y + deep], [x1, base - 5]], -t, t, { c: .8, f }); both(s => k.prism([[x0, y + deep + .5], [x0, y], [x0 + 9, y], [x0 + 12, y + deep + .5]], s * w, s * t, { c: .8, f })); if (dots) both(s => k.lathe([x0 + .5, y + deep * .55, s * (w + (t - w) * .46)], [-1, 0, 0], [[0, 3.6, dots], [1, 3.5, dots], [1.2, 2.9, dots]], { around: 20 }));
    },
    /** Two ears that keep knocks off a sight between them: x from and to, what they stand on, how high, half the way between them. */
    wings(k, x0, x1, base, top, t = 27) { const f = BLACK, L = x1 - x0; k.prism([[x0 - 6, base + 5], [x0 + 2, base - 6], [x1 - 2, base - 6], [x1 + 8, base + 5]], -t - 5, t + 5, { c: 1.6, f }); both(s => k.prism(eased([[x0 + 2, base - 4], [x0 + L * .22, top + 12], [x0 + L * .34, top], [x1 - L * .42, top], [x1 - L * .24, top + 14], [x1 - 2, base - 4]], [2, 9, 8, 8, 9, 2], 4), s * t, s * (t + 5), { c: 1.3, f })); },
    /** A semi-buckhorn: two low horns either side of a small round notch, on a long spring leaf. */
    buckhorn(k, x0, x1, base, y) {
      const f = BLACK, half = [[27, y + 26], [28, y - 3], [24, y - 13], [18.5, y - 12.500], [15.5, y - 4], [10.5, y + .5], [6.8, y + .5], [6.6, y + 5], [4.4, y + 9]]; k.prism([[x0 + 4, base + 5], [x0 + 6, base - 6], [x0 + 70, base - 3], [x1 + 90, base - 1], [x1 + 90, base + 5]], -13, 13, { c: 1, f }); k.prism([...half, ...half.map(([z, q]) => [-z, q]).reverse()], x0, x0 + 6, { to: FRONT, c: .8, f }); k.prism([[x0 + 2, base - 4], [x0 + 2, y + 22], [x0 + 9, y + 26], [x0 + 34, base - 4]], -12, 12, { c: 1, f });
    },
    /** A bead on a ramp, with or without a hood over it. */
    ramp(k, x0, x1, base, y, hood = 1, bead = 'part brass') {
      const f = BLACK, r = 4.2; k.prism([[x0 - 60, base + 4], [x0 - 4, base - 16], [x1 + 4, base - 16], [x1 + 18, base + 4]], -10, 10, { c: 1.4, f }); k.prism([[x0 + 10, base - 14], [x0 + 22, y + 5], [x0 + 34, y + 5], [x0 + 50, base - 14]], -2.6, 2.6, { c: .5, f }); k.lathe([x0 + 20, y + r, 0], [1, 0, 0], [[0, r * .5, bead], [.7, r * .86, bead], [1.800, r, bead], [13, r, bead], [14, r * .7, f]], { around: 28 });
      if (hood) { const o = (a, b) => circle(0, 0, 1, 44).map(([u, v]) => [u * a, y + 2 + v * b]); k.prism(o(24, 25), x0, x1, { to: FRONT, c: .8, f, holes: [o(21, 22)] }); }
    },
    /** A light-gathering rod in a holder: its near end is the dot you see. */
    fiber(k, x0, x1, base, y, color = 'part red', t = 4.6) { const f = BLACK, r = 3.1; k.prism([[x0 - 14, base + 4], [x0 - 6, base - 6], [x1 + 6, base - 6], [x1 + 14, base + 4]], -11, 11, { c: 1.6, f }); for (const [a, b] of [[x0, x0 + 11], [x1 - 11, x1]]) k.prism([[a, base - 4], [a, y], [b, y], [b + 5, base - 4]], -t, t, { c: .7, f }); k.lathe([x0 - 1.4, y + r + 1.2, 0], [1, 0, 0], [[0, r * .8, color], [.8, r, color], [x1 - x0 + 1, r, color], [x1 - x0 + 2, r * .8, color]], { around: 24 }); },
    /** An AK's front sight: a post between two tall ears, on a block round the barrel. */
    tower(k, x0, x1, base, y, t = 15) {
      const f = BLACK, x = (x0 + x1) / 2; k.lathe([x0 - 6, base + 28, 0], [1, 0, 0], [[0, 33, f], [2, 35, f], [x1 - x0 + 14, 35, f], [x1 - x0 + 16, 33, f]], { around: 40 }); k.prism([[x0, base + 6], [x0 + 5, y + 36], [x1 - 5, y + 36], [x1, base + 6]], -t, t, { c: 1.6, f }); both(s => k.within(p => [p[0], p[1], p[2] - s * clamp((y + 6 - p[1]) / 16) * 5], () => k.prism(eased([[x0 + 5, y + 40], [x0 + 8, y + 2], [x0 + 18, y - 9], [x1 - 18, y - 9], [x1 - 8, y + 2], [x1 - 5, y + 40]], [1, 9, 8, 8, 9, 1], 4), s * (t - 5), s * t, { c: 1.2, f }))); k.lathe([x, y + 37, 0], [0, -1, 0], [[0, 6, f], [5, 6, f], [6, 3.3, f], [37, 3.1, f]], { around: 22 });
    },
    /** Only the top of that, for a gun whose own block is good below it: x from and to, where the block ends, the line. */
    ears(k, x0, x1, base, y, t = 25) {
      const f = BLACK, x = (x0 + x1) / 2, L = x1 - x0; k.prism([[x0 + 1, base + 6], [x0 + 3, y + 30], [x1 - 3, y + 30], [x1 - 1, base + 6]], -t, t, { c: 2, f }); both(s => k.within(p => [p[0], p[1], p[2] - s * clamp((y + 4 - p[1]) / 14) * 6], () => k.prism(eased([[x0 + 4, y + 34], [x0 + L * .14, y + 1], [x0 + L * .30, y - 10], [x1 - L * .30, y - 10], [x1 - L * .14, y + 1], [x1 - 4, y + 34]], [1, 9, 8, 8, 9, 1], 4), s * (t - 5.5), s * t, { c: 1.4, f })));
      k.lathe([x, y + 31, 0], [0, -1, 0], [[0, 7.4, f], [5, 7.4, f], [6, 4.2, f], [31, 3.9, f]], { around: 24 });
    },
    /** A bead: the barrel's top and the line. */
    bead(k, x, base, y, r = 6.500) { k.lathe([x, base + 2, 0], [0, -1, 0], [[0, r * .8, BLACK], [3, r * .55, BLACK], [base + 2 - y - r * 1.6, r * .5, BLACK]], { around: 20 }); k.lathe([x, y + r, 0], [0, -1, 0], Array.from({ length: 11 }, (_, i) => { const a = i / 10 * Math.PI; return [-Math.cos(a) * r, Math.max(.3, Math.sin(a) * r), 'part brass']; }), { around: 26 }); },
  };
  /**
   * A laser turned onto the left side of the forend, for a gun whose sights it would stand in front of. on: the height of the rail it was drawn on. A quarter turn, then a short rail section under it, as deep as it takes to reach the forend.
   */
  function beside(p, item, on) {
    return { ...p, id: `side:${item.sku}:${item.svg}`, make() {
      const r = p.make(), [ax, ay] = p.at ?? [0, 0], v = Float32Array.from(r.v); for (let i = 0; i < v.length; i += 8) { const y = v[i + 1] + ay - on, z = v[i + 2], ny = v[i + 4], nz = v[i + 5]; v[i + 1] = -z - ay; v[i + 2] = y - 100; v[i + 4] = -nz; v[i + 5] = ny; }
      const k = maker(), [x0, , x1] = item.box; k.box(x0 + 72 - ax, -31 - ay, -103, x1 - 100 - ax, 31 - ay, -48, { c: 3, f: 'polymer' }); const b = k.done(x0 - ax, x1 - ax), n = v.length / 8, all = new Float32Array(v.length + b.v.length); all.set(v); all.set(b.v, v.length);
      return { ...r, v: all, idx: Uint32Array.from([...r.idx, ...Array.from(b.idx, q => q + n)]) };
    } };
  }
  const drawn = KIT.partFor; KIT.partFor = item => { const side = /^<g data-side="(-?[\d.]+)"/.exec(item?.svg); if (side) { const p = drawn(item); return p && beside(p, item, +side[1]); } if (/^<g data-near/.test(item?.svg)) { const p = drawn(item); return p && { ...p, id: `near:${item.sku}:${item.svg}`, make() { close = true; try { return p.make(); } finally { close = false; } } }; } if (item?.role !== 'Fitted sights') return drawn(item); const list = JSON.parse(item.svg.match(/data-f="([^"]*)"/)[1].replace(/'/g, '"')); return { id: `sights:${item.svg}`, at: [0, 0], make() { const k = maker(); for (const [is, ...v] of list) SIGHTS[is](k, ...v); return k.done(item.box[0], item.box[2]); } }; };
  KIT.shop = { maker, read, triangles, rect, circle, arc, eased };   // for the tests
  if (typeof module === 'object') module.exports = KIT;
})(globalThis);
