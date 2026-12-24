// Parts built from measurements instead of photos: bipods and slotted handguards, as real solids with openings.
// Pure geometry, no page needed. Units are the drawings' own: hundredths of an inch, x toward the muzzle, y down, z toward you.
(function whole(root) {
  // Finishes beyond the photographed parts' own (show.js has alloy, steel, polymer, rubber, bright, wood, tan, bronze, glass): colour as light (linear red, green, blue), roughness, how metallic.
  const FINISH = { dark: [.004, .004, .005, .8, 0] };
  const FINISHES = ['alloy', 'steel', 'polymer', 'rubber', 'bright', 'dark'];
  /** Adds a finish. Call it while the file loads, before anything is drawn. */
  const finish = (name, look) => { if (!FINISHES.includes(name)) FINISHES.push(name); FINISH[name] = look; };
  const len = v => Math.hypot(...v) || 1, unit = v => v.map(x => x / len(v)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((x, i) => x - b[i]), add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
  /** Collects triangles. Each corner is: place, direction it faces, how far along the part it is, and its finish. */
  function kit() {
    const at = [], face = [], fin = [], idx = [], put = (p, n, f) => { at.push(...p); face.push(...n); fin.push(FINISHES.indexOf(f) + .5); return fin.length - 1; };
    const flat = (pts, f, hint) => { let n = pts.reduce((s, p, i) => add(s, cross(p, pts[(i + 1) % pts.length])), [0, 0, 0]); if (len(n) < 1e-3 || Math.hypot(...n) < 1e-3) return; n = unit(n); if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) n = n.map(x => -x); const k = pts.map(p => put(p, n, f)); for (let i = 1; i + 1 < k.length; i++) idx.push(k[0], k[i], k[i + 1]); };
    return {
      flat,
      /** A round (or squared, power over 2) part along any line. rows: [distance along it, radius, finish]. */
      lathe(from, way, rows, { power = 2, around = 28, wide = 1 } = {}) {
        const d = unit(way), a = unit(cross(d, Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), b = cross(d, a), e = 2 / power, dot = Array.from({ length: around }, (_, i) => { const t = (i + (power > 2 ? .5 : 0)) / around * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e * wide]; }), out = dot.map(([c, s]) => unit(add(a.map(x => x * Math.sign(c) * Math.abs(c) ** (power - 1)), b, Math.sign(s) * Math.abs(s) ** (power - 1) / wide)));
        const ring = (t, r, lean, f) => dot.map(([c, s], i) => put(add(add(add(from, d, t), a, r * c), b, r * s), unit(add(out[i], d, lean)), f));
        for (let j = 0; j + 1 < rows.length; j++) { const [t0, r0, f = 'alloy'] = rows[j], [t1, r1] = rows[j + 1]; if (t0 === t1 && r0 === r1) continue; const lean = t1 === t0 ? (r0 > r1 ? 60 : -60) : (r0 - r1) / (t1 - t0), p = ring(t0, r0, lean, f), q = ring(t1, r1, lean, f); for (let i = 0; i < around; i++) { const k = (i + 1) % around; idx.push(p[i], q[i], q[k], p[i], q[k], p[k]); } }
        for (const [r, s] of [[rows[0], -1], [rows.at(-1), 1]]) if (r[1] > .1) { const c = put(add(from, d, r[0]), d.map(x => x * s), r[2] ?? 'alloy'), e = dot.map(([u, v]) => put(add(add(add(from, d, r[0]), a, r[1] * u), b, r[1] * v), d.map(x => x * s), r[2] ?? 'alloy')); for (let i = 0; i < around; i++) idx.push(c, e[i], e[(i + 1) % around]); }
      },
      /** An outline seen from the side, given a width from z0 to z1, with a small chamfer all round. */
      slab(pts, z0, z1, f = 'alloy', c = 4) {
        const n = pts.length, area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), s = Math.sign(area), inn = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = unit(sub(p, a)), v = unit(sub(b, p)), k = unit([-(u[1] + v[1]) * s, (u[0] + v[0]) * s]); return add(p, k, c); });
        for (const [z, y, w] of [[z1, z1 - c, 1], [z0, z0 + c, -1]]) { flat(inn.map(p => [...p, z]), f, [0, 0, w]); pts.forEach((p, i) => { const j = (i + 1) % n, o = [(pts[j][1] - p[1]) * s, -(pts[j][0] - p[0]) * s, 0]; flat([[...inn[i], z], [...inn[j], z], [...pts[j], y], [...p, y]], f, add(unit(o), [0, 0, w])); }); }
        pts.forEach((p, i) => { const j = (i + 1) % n; flat([[...p, z0 + c], [...pts[j], z0 + c], [...pts[j], z1 - c], [...p, z1 - c]], f, [(pts[j][1] - p[1]) * s, -(pts[j][0] - p[0]) * s, 0]); });
      },
      done(x0, x1) { const n = fin.length, v = new Float32Array(n * 8); for (let i = 0; i < n; i++) { v.set(at.slice(i * 3, i * 3 + 3), i * 8); v.set(face.slice(i * 3, i * 3 + 3), i * 8 + 3); v[i * 8 + 6] = Math.min(1, Math.max(0, (at[i * 3] - x0) / (x1 - x0 || 1))); v[i * 8 + 7] = fin[i] / FINISHES.length; } return { v, idx: new Uint32Array(idx) }; },
    };
  }

  /* How each maker's leg is built, from the pivot down. Distances are shares of the leg, radii in hundredths. */
  const LEG = {
    poly: { power: 5, wide: .8, rows: L => [[0, 30, 'polymer'], [20, 42], [L * .62, 40], [L * .62, 45], [L * .7, 45], [L * .7, 31], [L * .93, 30, 'polymer'], [L * .93, 39, 'rubber'], [L * .97, 39, 'rubber'], [L, 20, 'rubber']].map(r => [r[0], r[1], r[2] ?? 'polymer']) },
    atlas: { rows: L => { const r = [[0, 24, 'alloy'], [40, 24, 'alloy'], [40, 44, 'alloy'], [84, 44, 'alloy'], [84, 50, 'alloy'], [98, 50, 'alloy'], [98, 31, 'alloy'], [L * .56, 31, 'alloy']]; for (let t = L * .56, i = 0; t < L * .9; t += 13, i++) r.push([t, i % 2 ? 32 : 37, 'rubber'], [t + 13, i % 2 ? 32 : 37, 'rubber']); return [...r, [L * .91, 26, 'alloy'], [L * .91, 47, 'rubber'], [L * .95, 49, 'rubber'], [L, 26, 'rubber']]; } },
    harris: { rows: L => { const r = [[0, 24, 'alloy'], [30, 30, 'alloy'], [L * .55, 29, 'alloy'], [L * .55, 34, 'alloy'], [L * .6, 34, 'alloy'], [L * .6, 21, 'steel']]; for (let t = L * .64; t < L * .88; t += 26) r.push([t, 21, 'steel'], [t, 18, 'steel'], [t + 7, 18, 'steel'], [t + 7, 21, 'steel']); return [...r, [L * .92, 21, 'steel'], [L * .92, 34, 'rubber'], [L * .97, 35, 'rubber'], [L, 27, 'rubber']]; } },
    accu: { rows: L => { const r = [[0, 34, 'alloy'], [L * .18, 40, 'alloy'], [L * .18, 32, 'alloy']]; for (let t = L * .2; t < L * .5; t += 30) r.push([t, 32, 'alloy'], [t, 27, 'alloy'], [t + 12, 27, 'alloy'], [t + 12, 32, 'alloy']); r.push([L * .52, 32, 'alloy'], [L * .52, 40, 'alloy'], [L * .6, 40, 'alloy'], [L * .6, 22, 'steel'], [L * .86, 22, 'steel']); for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; r.push([L * .93 - Math.cos(a) * 36, Math.max(12, Math.sin(a) * 38), 'rubber']); } return r; } },
  };
  const BIPODS = { 'MAG-BIPOD-MOE': [780, 'poly', 21], 'MAG-BIPOD': [760, 'poly', 21], 'S-BRM-M-LOK': [720, 'harris', 25], 'S-BRMP': [720, 'harris', 25], 'ATLAS-BT10': [660, 'atlas', 24], BT65: [670, 'atlas', 24], 'BRASQD-G204': [760, 'accu', 26] };
  /** A bolt handle, sloping out and down from the right side of a bolt action: a shoulder, a thin neck and a tactical knob. */
  function handle(sku) {
    const k = kit(), [from, to, knob] = /^ORIGIN/.test(sku) ? [[-718, 24, 34], [-826, 236, 158], 50] : [[-617, 4, 34], [-616, 236, 158], 41], way = sub(to, from), L = len(way);
    k.lathe(from, way, [[0, 27, 'steel'], [26, 27, 'steel'], [38, 20, 'steel'], [L * .44, 18, 'steel'], [L * .60, knob * .8, 'steel'], [L * .66, knob, 'steel'], [L * .90, knob, 'steel'], [L * .97, knob * .84, 'steel'], [L, knob * .5, 'steel']]);
    for (let i = 0; i < 3; i++) k.lathe(add(from, unit(way), L * (.71 + i * .06)), way, [[0, knob + 1.6, 'alloy'], [5, knob + 1.6, 'alloy']]);
    return k.done(Math.min(from[0], to[0]) - knob, Math.max(from[0], to[0]) + knob);
  }
  /** Two legs, a pivot across the gun and the clamp that holds it. x, y: the middle of the clamp, where it meets the rail. */
  function bipod(sku, x, y) {
    const [reach, kind, splay] = BIPODS[sku] ?? [740, 'poly', 22], k = kit(), leg = LEG[kind], a = splay * Math.PI / 180, top = y + 74, L = (reach - 74) / Math.cos(a), body = kind === 'poly' ? 'polymer' : 'alloy';
    k.slab([[x - 95, y], [x + 95, y], [x + 88, y + 26], [x - 88, y + 26]], -52, 52, body, 5); k.slab([[x - 78, y + 5], [x + 78, y + 5], [x + 78, y + 21], [x - 78, y + 21]], -58, 58, 'steel', 3);   // the clamp and its jaws
    k.lathe([x, y + 24, 0], [0, 1, 0], [[0, 34, 'steel'], [16, 34, 'steel']]); k.slab([[x - 60, y + 38], [x + 60, y + 38], [x + 50, y + 98], [x - 50, y + 98]], -40, 40, body, 7);                 // the swivel and the yoke
    k.lathe([x, top, -74], [0, 0, 1], [[0, 13, 'bright'], [8, 17, 'bright'], [14, 17, 'steel'], [14, 27, body], [54, 30, body], [94, 30, body], [134, 27, body], [134, 17, 'steel'], [140, 17, 'bright'], [148, 13, 'bright']]);
    k.lathe([x - 98, y + 60, 0], [1, 0, 0], [[0, 15, 'steel'], [5, 19, 'steel'], [22, 19, 'steel'], [22, 9, 'steel'], [40, 9, 'steel']], { around: 18 });                                                 // the tension knob
    for (const s of [1, -1]) k.lathe([x, top, s * 44], [.1, Math.cos(a), s * Math.sin(a)], leg.rows(L), { power: leg.power, wide: leg.wide, around: leg.power ? 24 : 28 });
    return k.done(x - 100, x + 180);
  }

  /** A free-float handguard. box: its outline from the side. slots: [left, middle height, length, height] of each opening on the side. */
  function handguard([x0, y0, x1, y1], slots, { clamp = false, half = 74, rail = 14 } = {}) {
    const k = kit(), top = y0 + rail, H = y1 - top, round = [[0, .52], [.10, .70], [.26, .97], [.36, 1], [.64, 1], [.76, .95], [.94, .56], [1, .42]], wide = f => { const n = Math.max(1, round.findIndex(q => q[0] >= f)), [a, b] = [round[n - 1], round[n]]; return a[1] + (b[1] - a[1]) * (f - a[0]) / (b[0] - a[0]); };
    const at = [...new Set(slots.map(s => (s[1] - top) / H))].sort((a, b) => a - b), g = at.length > 1 ? (at[1] - at[0]) / 2 : .14, edges = [Math.max(.105, at[0] - g), ...at.slice(1).map((f, n) => (f + at[n]) / 2), Math.min(.985, at.at(-1) + g)];   // one flat face behind each row of slots
    const c = [round[0], round[1], ...edges.map(f => [f, wide(f)]), ...round.filter(q => q[0] > edges.at(-1) + .03)], prof = c.map(([f, z]) => [top + H * f, half * z]), nose = 10;
    const ring = [...prof, ...prof.slice().reverse().map(([y, z]) => [y, -z])], rows = [...new Set(slots.map(s => s[1]))];
    ring.forEach(([ya, za], i) => {
      const [yb, zb] = ring[(i + 1) % ring.length], n = [0, zb - za, ya - yb], out = [0, (ya + yb) / 2 - (top + H / 2), (za + zb) / 2], hint = n[1] * out[1] + n[2] * out[2] < 0 ? n.map(v => -v) : n, mid = (ya + yb) / 2, lo = Math.min(ya, yb), hi = Math.max(ya, yb), side = Math.abs(za + zb) > half, P = (x, t) => [x, ya + (yb - ya) * t, za + (zb - za) * t], u = unit(hint);
      const mine = side ? rows.filter(r => r > lo && r <= hi) : []; const under = Math.abs(zb - za) > half * .7 && mid > top + H / 2, line = mine.length ? slots.filter(s => s[1] === mine[0]) : under ? slots.filter(s => s[1] === rows.at(-1)) : []; const wide = Math.hypot(yb - ya, zb - za), skin = (pts, f, h) => { k.flat(pts, f, h); k.flat(pts.map(p => add(p, u, -11)), 'dark', u.map(v => -v)); };   // a slotted wall has an inside too, open at the same places
      if (!line.length) { k.flat([P(x0, 0), P(x1 - nose, 0), P(x1 - nose, 1), P(x0, 1)], 'alloy', hint); }
      else {
        let x = x0; for (const [sx, , sl, sh] of line.slice().sort((a, b) => a[0] - b[0])) {
          const a = Math.max(x, sx - 6), b = Math.min(x1 - nose, sx + sl + 6); if (b <= a) continue; if (a > x) skin([P(x, 0), P(a, 0), P(a, 1), P(x, 1)], 'alloy', hint);
          const t = Math.min(.42, (sh < 14 ? 26 : Math.min(sh, 27)) / 2 / wide), c0 = mine.length ? Math.max(t + .04, Math.min(.96 - t, (mine[0] - ya) / (yb - ya))) : .5, e = [], N = 32, m = (a + b) / 2, r = t * wide, X = (b - a) / 2 - 6; for (let q = 0; q < N; q++) { const g = q / N * Math.PI * 2, cs = Math.cos(g), sn = Math.sin(g); e.push([m + Math.sign(cs) * (X - r) * Math.min(1, Math.abs(cs) * 3) + cs * r, c0 + sn * t]); }
          const cell = e.map(([ex, et]) => { const dx = ex - m, dt = et - c0, f = Math.min(Math.abs(dx) < 1e-6 ? 1e9 : (b - a) / 2 / Math.abs(dx), Math.abs(dt) < 1e-6 ? 1e9 : (dt > 0 ? 1 - c0 : c0) / Math.abs(dt)); return [m + dx * f, c0 + dt * f]; });
          for (let q = 0; q < N; q++) { const j = (q + 1) % N; skin([P(...cell[q]), P(...cell[j]), P(...e[j]), P(...e[q])], 'alloy', hint); const A = P(...e[q]), B = P(...e[j]); k.flat([A, B, add(B, u, -11), add(A, u, -11)], 'steel', [m - (A[0] + B[0]) / 2, .1, 0]); }
          for (const [cx, ct] of [[a, 0], [a, 1], [b, 0], [b, 1]]) { const near = cell.map((q, i) => [Math.hypot(q[0] - cx, (q[1] - ct) * wide), i]).sort((p, q) => p[0] - q[0]).slice(0, 2).map(q => q[1]); skin([P(cx, ct), P(...cell[near[0]]), P(...cell[near[1]])], 'alloy', hint); }
          x = b;
        }
        if (x < x1 - nose) skin([P(x, 0), P(x1 - nose, 0), P(x1 - nose, 1), P(x, 1)], 'alloy', hint);
      }
      const T = (p, f) => [p[0], (p[1] - (top + H / 2)) * f + top + H / 2, p[2] * f], A = P(x1 - nose, 0), B = P(x1 - nose, 1), A2 = [x1, ...T(A, .93).slice(1)], B2 = [x1, ...T(B, .93).slice(1)], A3 = [x1, ...T(A, .80).slice(1)], B3 = [x1, ...T(B, .80).slice(1)];
      k.flat([A, B, B2, A2], 'alloy', add(u, [.7, 0, 0])); k.flat([A2, B2, B3, A3], 'alloy', [1, 0, 0]); if (!line.length) k.flat([A3, B3, [x0, ...B3.slice(1)], [x0, ...A3.slice(1)]], 'dark', u.map(v => -v)); k.flat([P(x0, 0), P(x0, 1), [x0, ...B3.slice(1)], [x0, ...A3.slice(1)]], 'alloy', [-1, 0, 0]);
    });
    k.slab([[x0, y0 + 9], [x1 - 6, y0 + 9], [x1 - 6, top + 6], [x0, top + 6]], -31, 31, 'alloy', 2);
    for (let x = x0 + 6; x + 19 < x1 - 4; x += 39.4) { const s = [[-31, y0 + 11], [-42, y0 + 5.5], [-36, y0], [36, y0], [42, y0 + 5.5], [31, y0 + 11]]; for (const [e, d] of [[x, -1], [x + 18.8, 1]]) k.flat(s.map(([z, y]) => [e, y, z]), 'alloy', [d, 0, 0]); s.forEach((p, i) => { const q = s[(i + 1) % s.length]; k.flat([[x, p[1], p[0]], [x + 18.8, p[1], p[0]], [x + 18.8, q[1], q[0]], [x, q[1], q[0]]], 'alloy', [0, (p[1] + q[1]) / 2 - (y0 + 5.5), (p[0] + q[0]) / 2]); }); }   // rail teeth, at the standard spacing
    if (clamp) { k.slab([[x0 + 14, y1 - 30], [x0 + 250, y1 - 30], [x0 + 226, y1 + 26], [x0 + 26, y1 + 26]], -34, 34, 'alloy', 6); for (const x of [62, 168]) k.lathe([x0 + x, y1 + 4, -44], [0, 0, 1], [[0, 12, 'steel'], [4, 15, 'steel'], [84, 15, 'steel'], [88, 12, 'steel'], [88, 7, 'dark'], [80, 7, 'dark']], { around: 20 }); }
    return k.done(x0, x1);
  }
  const KIT = { FINISHES, FINISH, finish, kit, handle, bipod, handguard, vec: { len, unit, cross, sub, add } }; if (typeof module === 'object') module.exports = KIT; KIT.from = [whole]; root.KIT = KIT;   // from: these files' own code, so the 3D view can run it on another processor core
})(globalThis);
