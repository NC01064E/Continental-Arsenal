// Real swords, built from their measurements: ground blades, guards you could close a hand behind, wrapped grips.
// Pure geometry, no page needed. Adds KIT.sword(art, key), where art is an entry of SWORD_ART (arms-shapes.js).
//
// The side view is the one swordDef in draw.js draws: the same helper curves (half, lift, at, tipAt) and the same units,
// hundredths of an inch, x from the pommel to the point, y down, z toward you. Every solid is closed and faces outward,
// and the far side mirrors the near one.
(function whole(root) {
  const KIT = typeof require === 'function' && typeof module === 'object' ? require('./kit.js') : root.KIT;
  KIT.from?.push(whole);
  if (typeof module === 'object') module.exports = KIT;
  const PI = Math.PI, { min, max, abs, sin, cos, sqrt, hypot, sign, round, ceil } = Math;
  const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t), t * t * (3 - 2 * t)), span = (n, f) => { const o = new Array(n + 1); for (let i = 0; i <= n; i++) o[i] = f(i / n, i); return o; };

  /* ---------- finishes: colour as light, roughness, how metallic ---------- */
  const look = (name, rgb, rough, metal, k = 1) => KIT.finish(`sw-${name}`, [...rgb.map(c => c * k), rough, metal]);
  const light = hex => [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  // Blades. f is the floor of a fuller, e the ground edge.
  look('ji', [.20, .212, .238], .12, 1); look('spine', [.27, .282, .305], .085, 1); look('ha', [.47, .478, .49], .33, 1); look('nioi', [.66, .67, .68], .24, 1); look('point', [.33, .337, .355], .22, 1);
  look('bright', [.28, .288, .308], .12, 1); look('bright-f', [.185, .192, .21], .15, 1); look('bright-e', [.47, .478, .49], .13, 1);
  look('satin', [.215, .222, .238], .22, 1); look('satin-f', [.135, .14, .152], .26, 1); look('satin-e', [.43, .438, .45], .15, 1);
  look('dark', [.017, .018, .0215], .46, .9); look('dark-f', [.009, .0095, .0115], .5, .9); look('dark-e', [.24, .248, .262], .2, 1);
  look('damascus', [.24, .247, .262], .22, 1); look('damascus-f', [.085, .088, .096], .32, 1); look('damascus-e', [.42, .428, .44], .16, 1);
  look('acid', [.115, .12, .131], .32, 1); look('acid-f', [.032, .034, .04], .46, .95); look('acid-l', [.235, .243, .257], .25, 1); look('acid-e', [.38, .388, .40], .18, 1);
  // Fittings, and the same metal in the bottom of a cut.
  for (const [name, rgb, rough, metal] of [['steel', [.27, .277, .295], .17, 1], ['black', [.0095, .0098, .0115], .46, .7], ['brass', [.35, .19, .044], .21, 1], ['bronze', [.215, .108, .04], .28, 1], ['silver', [.40, .40, .392], .16, 1], ['copper', [.27, .094, .044], .24, 1], ['antique', [.062, .061, .062], .36, 1]]) { look(name, rgb, rough, metal); look(`${name}-d`, rgb, min(.7, rough + .2), metal, .38); }
  // Handles: leather, flat silk cord, and moulded or milled scales. d is the shade between turns.
  for (const [name, hex] of Object.entries({ black: '#262b39', brown: '#6b452d', red: '#7a2a30', blue: '#33507f', green: '#3a5241', tan: '#96744e', white: '#bab5a8', wire: '#8d98ab', wood: '#7b5334', slab: '#343a47', camo: '#4a5570' })) {
    const c0 = light(hex), grey = c0[0] * .3 + c0[1] * .6 + c0[2] * .1, c = c0.map(v => mix(v, grey, .05)); for (const [kind, rough, k] of [['leather', .58, name === 'black' ? .2 : .3], ['cord', .74, name === 'black' ? .25 : .36], ['scale', .6, .2]]) { look(`${kind}-${name}`, c, rough, 0, k); look(`${kind}-${name}-d`, c, min(.9, rough + .2), 0, k * .42); }
  }
  look('scale-camo-1', light('#7d8aa3'), .56, 0, .4); look('scale-camo-2', light('#2b3347'), .56, 0, .35);
  look('skin', light('#ddd7c8'), .34, 0, .46); look('skin-d', light('#b9b2a0'), .55, 0, .26); look('skin-black', light('#3b3f4a'), .32, 0, .4); look('skin-black-d', light('#23262f'), .5, 0, .35); look('peg', light('#a97c48'), .5, 0, .45); look('hole', [.006, .006, .007], .7, 0);

  /* ---------- the triangle builder ---------- */
  /** Twice the area of an outline, signed by which way round it goes. */
  const turns = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  /** The corners of a simple outline, cut into triangles. */
  function ears(p) {
    const n = p.length, s = sign(turns(p)), left = p.map((_, i) => i), out = [], turn = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * s;
    for (let guard = n * n; left.length > 3 && guard--;) {
      let done = false;
      for (let i = 0; i < left.length; i++) {
        const l = left.length, ia = left[(i + l - 1) % l], ib = left[i], ic = left[(i + 1) % l], a = p[ia], b = p[ib], c = p[ic], t = turn(a, b, c); if (t <= 1e-9) { if (t > -1e-9) { left.splice(i, 1); done = true; break; } continue; }
        let clear = true; for (const k of left) { if (k === ia || k === ib || k === ic) continue; const q = p[k]; if ((q[0] === a[0] && q[1] === a[1]) || (q[0] === c[0] && q[1] === c[1]) || (q[0] === b[0] && q[1] === b[1])) continue; if (turn(a, b, q) >= -1e-9 && turn(b, c, q) >= -1e-9 && turn(c, a, q) >= -1e-9) { clear = false; break; } }
        if (clear) { out.push(ia, ib, ic); left.splice(i, 1); done = true; break; }
      }
      if (!done) break;
    }
    if (left.length === 3) out.push(...left); return out;
  }
  /** An outline drawn in by d on every side (negative: pushed out). */
  function inset(p, d) {
    const n = p.length, s = sign(turns(p));
    return p.map((c, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], u = hypot(c[0] - a[0], c[1] - a[1]) || 1, v = hypot(b[0] - c[0], b[1] - c[1]) || 1, n1 = [-(c[1] - a[1]) / u * s, (c[0] - a[0]) / u * s], n2 = [-(b[1] - c[1]) / v * s, (b[0] - c[0]) / v * s], k = 1 + n1[0] * n2[0] + n1[1] * n2[1], m = d / max(.45, k); return [c[0] + (n1[0] + n2[0]) * m, c[1] + (n1[1] + n2[1]) * m]; });
  }
  function mesher() {
    const P = [], N = [], F = [], I = [], ids = new Map(); let ox = 0, oy = 0;
    const id = name => { let i = ids.get(name); if (i === undefined) { i = KIT.FINISHES.indexOf(`sw-${name}`); if (i < 0) throw new Error(`no finish ${name}`); ids.set(name, i); } return i; };
    const put = (p, x, y, z, f) => { P.push(p[0] + ox, p[1] + oy, p[2]); N.push(x, y, z); F.push(f); return F.length - 1; };
    /**
     * A surface through rows of points. Light runs smoothly across it except over a real crease: any fold sharper than `sharp`,
     * and the columns and rows named in hc and hr. ring: each row closes on itself. loop: the last row meets the first.
     * f: a finish, or (row, column) => one. A row whose points all coincide is a tip.
     * A point's fourth number, with bands { cuts, f }, paints it by height: camouflage, etching.
     */
    function sheet(rows, f, { ring = false, loop = false, hc, hr, sharp = .84, bands, away } = {}) {
      const nu = rows.length, nv = rows[0].length, qu = loop ? nu : nu - 1, qv = ring ? nv : nv - 1, X = new Float64Array(nu * nv * 3), Q = new Float64Array(qu * qv * 4), tips = new Uint8Array(nu); let rx = 0, ry = 0, rz = 0;
      for (let r = 0, o = 0; r < nu; r++) { const row = rows[r], a = row[0]; let one = 1; for (let c = 0; c < nv; c++, o += 3) { const p = row[c]; rx += X[o] = p[0]; ry += X[o + 1] = p[1]; rz += X[o + 2] = p[2]; if (one && abs(p[0] - a[0]) + abs(p[1] - a[1]) + abs(p[2] - a[2]) > 1e-6) one = 0; } tips[r] = one; }
      if (away) [rx, ry, rz] = away; else { rx /= nu * nv; ry /= nu * nv; rz /= nu * nv; }
      let out = 0;                                                       // which way each face looks, and how big it is
      for (let i = 0, q = 0; i < qu; i++) for (let j = 0; j < qv; j++, q += 4) {
        const i1 = (i + 1) % nu * nv, j1 = (j + 1) % nv, a = (i * nv + j) * 3, b = (i * nv + j1) * 3, c = (i1 + j1) * 3, d = (i1 + j) * 3, ux = X[c] - X[a], uy = X[c + 1] - X[a + 1], uz = X[c + 2] - X[a + 2], vx = X[d] - X[b], vy = X[d + 1] - X[b + 1], vz = X[d + 2] - X[b + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z);
        out += x * (X[a] + X[c] - 2 * rx) + y * (X[a + 1] + X[c + 1] - 2 * ry) + z * (X[a + 2] + X[c + 2] - 2 * rz); if (l > 1e-7) { Q[q] = x / l; Q[q + 1] = y / l; Q[q + 2] = z / l; Q[q + 3] = l; }
      }
      const side = out < 0 ? -1 : 1, fold = hc ? Uint8Array.from({ length: nv }, (_, c) => hc(c) ? 1 : 0) : null, step = hr ? Uint8Array.from({ length: nu }, (_, r) => hr(r) ? 1 : 0) : null, seen = new Int32Array(nu * nv).fill(-1), shared = new Int32Array(nu * nv).fill(-1), gentle = sqrt((1 + sharp) / 2), next = [], base = F.length;
      let nx = 0, ny = 0, nz = 0, mx = 0, my = 0, mz = 0, same = true; const mixIn = q => { const l = Q[q + 3], d = Q[q] * mx + Q[q + 1] * my + Q[q + 2] * mz; if (d < gentle && l) same = false; if (d > sharp) { nx += Q[q] * l; ny += Q[q + 1] * l; nz += Q[q + 2] * l; } };
      const facing = (i, j, r, c) => {                                   // the light direction at corner (r, c) of face (i, j)
        const me = (i * qv + j) * 4; mx = Q[me]; my = Q[me + 1]; mz = Q[me + 2]; nx = ny = nz = 0; same = !(fold !== null && fold[c]) && !(step !== null && step[r]);
        if (tips[r]) for (let k = 0; k < qv; k++) mixIn((i * qv + k) * 4);
        else for (let di = -1; di < 1; di++) { let qi = r + di; if (loop && qi < 0) qi += nu; if (qi < 0 || qi >= qu || (qi !== i && step !== null && step[r])) continue; for (let dj = -1; dj < 1; dj++) { let qj = c + dj; if (ring && qj < 0) qj += nv; if (qj < 0 || qj >= qv || (qj !== j && fold !== null && fold[c])) continue; mixIn((qi * qv + qj) * 4); } }
        const l = sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-9) { nx = mx * side; ny = my * side; nz = mz * side; } else { nx *= side / l; ny *= side / l; nz *= side / l; }
      };
      const add = (o, x, y, z, fi) => { P.push(X[o] + ox, X[o + 1] + oy, X[o + 2]); N.push(x, y, z); F.push(fi); next[F.length - 1 - base] = -1; return F.length - 1; };
      const corner = (i, j, r, c, fi) => { const g = r * nv + c, s = shared[g]; if (s >= 0 && F[s] === fi) return s; facing(i, j, r, c); for (let v = seen[g]; v >= 0; v = next[v - base]) if (F[v] === fi && N[v * 3] * nx + N[v * 3 + 1] * ny + N[v * 3 + 2] * nz > .9998) return v; const v = add(g * 3, nx, ny, nz, fi); next[v - base] = seen[g]; seen[g] = v; if (same) shared[g] = v; return v; };
      const gap = (a, b) => (X[a] - X[b]) ** 2 + (X[a + 1] - X[b + 1]) ** 2 + (X[a + 2] - X[b + 2]) ** 2;
      const half = (a, b, c, A, B, C, fi) => {                            // one triangle. One that folds the other way inside a bent face gets its own light
        const ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2]; let x = (uy * vz - uz * vy) * side, y = (uz * vx - ux * vz) * side, z = (ux * vy - uy * vx) * side; const l = sqrt(x * x + y * y + z * z), least = .02 * l; if (l < 1e-6) return;
        if (N[A * 3] * x + N[A * 3 + 1] * y + N[A * 3 + 2] * z < least || N[B * 3] * x + N[B * 3 + 1] * y + N[B * 3 + 2] * z < least || N[C * 3] * x + N[C * 3 + 1] * y + N[C * 3 + 2] * z < least) { x /= l; y /= l; z /= l; A = add(a, x, y, z, fi); B = add(b, x, y, z, fi); C = add(c, x, y, z, fi); }
        if (side > 0) I.push(A, B, C); else I.push(A, C, B);
      };
      const fixed = typeof f === 'string' ? id(f) : -1, tones = bands?.f.map(id), level = v => { let k = 0; while (k < bands.cuts.length && v > bands.cuts[k]) k++; return k; };
      for (let i = 0; i < qu; i++) for (let j = 0; j < qv; j++) {
        if (!Q[(i * qv + j) * 4 + 3]) continue; const r1 = (i + 1) % nu, c1 = (j + 1) % nv, name = fixed < 0 ? f(i, j) : null; let fi = fixed < 0 ? id(name) : fixed;
        if (bands && (bands.on === undefined || name === bands.on)) {
          const at = [[i, j], [i, c1], [r1, c1], [r1, j]], h = at.map(([r, c]) => rows[r][c][3] ?? 0), k0 = level(h[0]); fi = tones[k0];
          if (h.some(v => level(v) !== k0)) {                              // a boundary runs through: cut the face along it
            const poly = at.map(([r, c], k) => { facing(i, j, r, c); return { p: rows[r][c], n: [nx, ny, nz], h: h[k] }; }), trim = (l, cut, keep) => { const o = []; l.forEach((a, k) => { const b = l[(k + 1) % l.length], ia = (a.h - cut) * keep >= 0, ib = (b.h - cut) * keep >= 0; if (ia) o.push(a); if (ia !== ib) { const s = (cut - a.h) / (b.h - a.h); o.push({ p: a.p.map((v, q) => mix(v, b.p[q], s)), n: a.n.map((v, q) => mix(v, b.n[q], s)), h: cut }); } }); return o; };
            for (let k = 0; k < tones.length; k++) { let l = poly; if (k) l = trim(l, bands.cuts[k - 1], 1); if (k < bands.cuts.length) l = trim(l, bands.cuts[k], -1); if (l.length < 3) continue; const v = l.map(o => { const m = hypot(...o.n) || 1; next[F.length - base] = -1; return put(o.p, o.n[0] / m, o.n[1] / m, o.n[2] / m, tones[k]); }); for (let q = 1; q + 1 < v.length; q++) face(v[0], v[q], v[q + 1], side); }
            continue;
          }
        }
        const a = (i * nv + j) * 3, b = (i * nv + c1) * 3, c = (r1 * nv + c1) * 3, d = (r1 * nv + j) * 3, A = corner(i, j, i, j, fi), B = corner(i, j, i, c1, fi), C = corner(i, j, r1, c1, fi), D = corner(i, j, r1, j, fi);
        if (gap(b, d) < gap(a, c) * .999) { half(a, b, d, A, B, D, fi); half(b, c, d, B, C, D, fi); } else { half(a, b, c, A, B, C, fi); half(a, c, d, A, C, D, fi); }
      }
    }
    const face = (a, b, c, side) => { const X = i => P[i * 3], Y = i => P[i * 3 + 1], Z = i => P[i * 3 + 2], ux = X(b) - X(a), uy = Y(b) - Y(a), uz = Z(b) - Z(a), vx = X(c) - X(a), vy = Y(c) - Y(a), vz = Z(c) - Z(a); if (hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-6) return; if (side > 0) I.push(a, b, c); else I.push(a, c, b); };
    const k = {
      sheet,
      /** A small round bead standing on a surface: a rim, a top, and the place its light spreads from. */
      bead(rim, top, heart, f) { const fi = id(f), v = [...rim, top].map(p => { const x = p[0] - heart[0], y = p[1] - heart[1], z = p[2] - heart[2], l = sqrt(x * x + y * y + z * z) || 1; return put(p, x / l, y / l, z / l, fi); }), n = rim.length, [a, b] = rim, s = ((a[1] - top[1]) * (b[2] - top[2]) - (a[2] - top[2]) * (b[1] - top[1])) * (top[0] - heart[0]) + ((a[2] - top[2]) * (b[0] - top[0]) - (a[0] - top[0]) * (b[2] - top[2])) * (top[1] - heart[1]) + ((a[0] - top[0]) * (b[1] - top[1]) - (a[1] - top[1]) * (b[0] - top[0])) * (top[2] - heart[2]); for (let i = 0; i < n; i++) face(v[n], v[i], v[(i + 1) % n], s); },
      place(x, y) { ox = x; oy = y; },
      /** Whatever f builds on the near side, and its mirror image on the far side. */
      both(f) { const a = F.length, b = I.length; f(); const n = F.length - a, m = I.length; for (let i = a; i < a + n; i++) { P.push(P[i * 3], P[i * 3 + 1], -P[i * 3 + 2]); N.push(N[i * 3], N[i * 3 + 1], -N[i * 3 + 2]); F.push(F[i]); } for (let i = b; i < m; i += 3) I.push(I[i] + n, I[i + 2] + n, I[i + 1] + n); },
      /** Turned on a lathe along x, y or z. rows: [along, radius, finish of the stretch that follows]. a, b: squash. shape: radius by angle. */
      lathe([X, Y, Z], axis, rows, { n = 32, a = 1, b = 1, sharp, shape } = {}) {
        const R = rows[0][1] > .01 ? [[rows[0][0], 0, rows[0][2]], ...rows] : [...rows]; if (R.at(-1)[1] > .01) R.push([R.at(-1)[0], 0]); let last = 'steel'; const names = R.map(r => last = r[2] ?? last);
        sheet(R.map(([t, r, , own]) => span(n - 1, (_, i) => { const q = i / n * PI * 2, k = r * (own ?? shape ?? (() => 1))(q, r), u = k * cos(q) * a, v = k * sin(q) * b; return axis === 'x' ? [X + t, Y + u, Z + v] : axis === 'y' ? [X + u, Y + t, Z + v] : [X + u, Y + v, Z + t]; })), i => names[i], { ring: true, sharp });
      },
      /** A bar swept along a line in space. r: its radius, or s (0 to 1 along it) => [across the side view, toward you]. */
      tube(line, r, f, { n = 12, ends = true, pow = 2, sharp = .6 } = {}) {
        const R = typeof r === 'function' ? r : () => [r, r], m = line.length, len = [0]; for (let i = 1; i < m; i++) len.push(len[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1], line[i][2] - line[i - 1][2]));
        const dot = span(n - 1, (_, i) => { const t = i / n * PI * 2, c = cos(t), s = sin(t); return [sign(c) * abs(c) ** (2 / pow), sign(s) * abs(s) ** (2 / pow)]; }), rows = [];
        line.forEach((p, i) => {
          const a = line[max(0, i - 1)], b = line[min(m - 1, i + 1)]; let T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...T) || 1; T = T.map(v => v / l); let B = [-T[0] * T[2], -T[1] * T[2], 1 - T[2] * T[2]]; l = hypot(...B); B = l < .05 ? [0, 1, 0] : B.map(v => v / l); const U = [T[1] * B[2] - T[2] * B[1], T[2] * B[0] - T[0] * B[2], T[0] * B[1] - T[1] * B[0]], [ra, rb] = R(len[i] / len[m - 1]);
          const ringAt = (k, d) => dot.map(([c, s]) => [0, 1, 2].map(q => p[q] + T[q] * d + U[q] * ra * c * k + B[q] * rb * s * k)); if (!i) { if (ends) rows.push(ringAt(0, -ra * .8), ringAt(.62, -ra * .62), ringAt(.9, -ra * .32)); else rows.push(ringAt(0, 0)); } rows.push(ringAt(1, 0)); if (i === m - 1) { if (ends) rows.push(ringAt(.9, ra * .32), ringAt(.62, ra * .62), ringAt(0, ra * .8)); else rows.push(ringAt(0, 0)); }
        }); sheet(rows, f, { ring: true, sharp });
      },
      /** Cut from plate: an outline (and holes), Z(x, y) thick on each side of the middle, its edges broken by c. */
      plate(outline, Z, f, { c = 4, holes = [], soft = false, edge, fold } = {}) {
        const thick = typeof Z === 'function' ? Z : () => Z, steps = soft ? [[c, 0], [c * .45, c * .12], [c * .12, c * .45], [0, c]] : [[c, 0], [0, c]];
        const wall = (o, d) => sheet([...steps, ...[...steps].reverse().map(s => [...s, -1])].map(([a, down, s = 1]) => { const q = inset(o, a * d); return q.map(p => [p[0], p[1], s * (thick(...p) - down)]); }), edge ? i => i >= steps.length - 1 && i < steps.length ? edge : f : f, { ring: true });
        wall(outline, 1); for (const h of holes) wallIn(h);
        function wallIn(h) { const rows = [...steps, ...[...steps].reverse().map(s => [...s, -1])].map(([a, down, s = 1]) => { const q = inset(h, -a); return q.map(p => [p[0], p[1], s * (thick(...p) - down)]); }), mid = h.reduce((m, p) => [m[0] + p[0] / h.length, m[1] + p[1] / h.length], [0, 0]), from = F.length, tri = I.length; sheet(rows, f, { ring: true, away: [...mid, 0] }); for (let i = from; i < F.length; i++) for (let q = 0; q < 3; q++) N[i * 3 + q] *= -1; for (let i = tri; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; }
        let face2 = inset(outline, c).map(p => [...p, thick(...p)]);
        for (const h of holes) {                                         // join each hole to the outline at their nearest corners, so the face is one piece
          let q = inset(h, -c).map(p => [...p, thick(...p)]); if (sign(turns(q)) === sign(turns(face2))) q = q.reverse(); let best = [1e9, 0, 0]; face2.forEach((a, i) => q.forEach((b, j) => { const d = hypot(a[0] - b[0], a[1] - b[1]); if (d < best[0]) best = [d, i, j]; }));
          const [, i, j] = best; face2 = [...face2.slice(0, i + 1), ...q.slice(j), ...q.slice(0, j + 1), ...face2.slice(i)];
        }
        const fi = id(f), sides = fold === undefined ? [face2] : [-1, 1].map(d => { const n = face2.length, on = p => (p[1] - fold) * d >= -.01, from = face2.findIndex((p, i) => on(p) && !on(face2[(i + n - 1) % n])); return [...face2.slice(from), ...face2.slice(0, from)].filter(on); });
        for (const part of sides) { const tri = ears(part); for (let q = 0; q < tri.length; q += 3) { const [a, b, d] = [0, 1, 2].map(i => part[tri[q + i]]); let x = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), y = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), z = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); const l = hypot(x, y, z); if (l < 1e-6) continue; const w = sign(z) || 1; x *= w / l; y *= w / l; z *= w / l; const up = [a, b, d].map(p => put(p, x, y, z, fi)), low = [a, b, d].map(p => put([p[0], p[1], -p[2]], x, y, -z, fi)); face(...up, w); face(...low, -w); } }
      },
      done() { const n = F.length, v = new Float32Array(n * 8), all = KIT.FINISHES.length; let x0 = 1e9, x1 = -1e9; for (let i = 0; i < n; i++) { x0 = min(x0, P[i * 3]); x1 = max(x1, P[i * 3]); } for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) { v[i * 8 + q] = P[i * 3 + q]; v[i * 8 + 3 + q] = N[i * 3 + q]; } v[i * 8 + 6] = (P[i * 3] - x0) / (x1 - x0 || 1); v[i * 8 + 7] = (F[i] + .5) / all; } return { v, idx: new Uint32Array(I) }; },
    };
    return k;
  }
  const curve = (p, a, b, q, n = 14) => span(n, t => { const u = 1 - t; return p.map((_, k) => u * u * u * p[k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t * t * t * q[k]); }), arc = (p, a, q, n = 8) => span(n, t => p.map((_, k) => (1 - t) ** 2 * p[k] + 2 * t * (1 - t) * a[k] + t * t * q[k])), run = (...l) => l.reduce((o, s) => [...o, ...(o.length && hypot(...s[0].map((v, k) => v - o.at(-1)[k])) < .01 ? s.slice(1) : s)], []), line = (a, b, n = 4) => span(n, t => a.map((v, k) => mix(v, b[k], t)));
  /** Takes the corners out of a line, without moving its ends. */
  const relax = (l, times = 3) => { for (let k = 0; k < times; k++) l = l.map((p, i) => i && i < l.length - 1 ? p.map((v, q) => (l[i - 1][q] + 2 * v + l[i + 1][q]) / 4) : p); return l; };
  /** The same scatter every time: no chance is involved in a build. */
  const dice = seed => { let r = (seed * 7919 + 13) % 2147483647 || 7; return () => (r = r * 16807 % 2147483647) / 2147483647; };
  const cell = (i, j, s) => { let h = (i * 374761393 + j * 668265263 + s * 2147483) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const cloud = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return mix(mix(cell(i, j, s), cell(i + 1, j, s), u), mix(cell(i, j + 1, s), cell(i + 1, j + 1, s), u), v); };

  /* ---------- the measurements, as draw.js reads them ---------- */
  function measure(s, key) {
    const u = v => v * 100, kat = s.kind === 'katana', grip = u(s.open - s.blade), L = u(s.blade), end = u(s.open), w = u(s.width), tw = u(s.tip ?? s.width * .62), bend = u((s.curve ?? 0) * 4), point = u(s.point ?? s.width * (kat ? 1.15 : 2.2)), body = end - point;
    const lift = x => x <= grip ? (x - grip) * -bend / L * .06 : -bend * ((x - grip) / L) ** 2, turn = x => x <= grip ? -bend / L * .06 : -2 * bend * (x - grip) / L / L;
    const frame = x => { const a = Math.atan(turn(x)), S = sin(a), C = cos(a), y = lift(x); return (off, z = 0, h) => h === undefined ? [x - S * off, y + C * off, z] : [x - S * off, y + C * off, z, h]; };
    const half = x => { const t = max(0, (x - grip) / L), belly = s.belly ? s.belly * w * sin(PI * min(1, t * 1.05)) ** 2 * .5 : 0, near = s.notch ? clamp((x - grip) / u(s.notch)) : 1; return ((w + (tw - w) * t ** (s.taper ?? 1)) / 2 + belly) * (near < 1 ? .62 + .38 * near ** 5 : 1); };
    const T = half(body), one = ['katana', 'saber', 'cutter'].includes(s.kind), square = s.kind === 'cutter' && !!s.square, tip = t => square ? (t < .75 ? 1 : 1 - 2 * (t - .75) / .25) : one ? 1 - 2 * t ** (kat ? 2.3 : 1.9) : 1 - t ** (s.round ?? 1.7);
    const pommel = s.pommel ?? (kat ? 'cap' : 'wheel'), thick = u(s.gripWide ?? 1.1) / 2, cap = u(['wheel', 'disc'].includes(s.pommel ?? (kat ? '' : 'wheel')) ? (s.pommelWide ?? 1.9) - .06 : s.cap ?? (kat ? .45 : s.pommel === 'none' ? .02 : 1.9)), neck = s.hilt === 'none' ? 0 : s.hilt === 'spur' ? -4 : u(s.thick ?? .25), g0 = cap, g1 = grip - neck;
    const waist = x => thick * (s.waist ? 1 - .13 * cos((x - g0) / (g1 - g0) * PI * 2) * (s.waist === true ? 1 : s.waist) : 1), seed = [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 99991, 7);
    return { s, key, seed, u, kat, one, grip, L, end, body, point, lift, frame, half, T, tip, pommel, thick, cap, neck, g0, g1, waist, deep: thick * (s.screws ? .68 : kat ? .8 : .78), pw: u(s.pommelWide ?? 1.9) / 2, gw: u(s.guard ?? 3) / 2, fit: s.fit ?? 'steel', wrap: s.wrap ?? 'black', collar: s.collar ?? 'brass' };
  }

  /* ---------- blades ---------- */
  /** How far along the blade to take a section: evenly, with more where the outline or a groove turns. */
  const stations = (a, b, step, extra = []) => { const n = max(8, ceil((b - a) / step)), l = [...span(n, t => mix(a, b, t)), ...extra.filter(x => x > a + 1 && x < b - 1)].sort((p, q) => p - q); return l.filter((x, i) => !i || x - l[i - 1] > .8); };
  /** The end of a groove: full width until r before x1, then round. */
  const closing = (x, x1, r) => x <= x1 - r ? 1 : x >= x1 ? 0 : sqrt(max(0, 1 - ((x - x1 + r) / r) ** 2));

  /** Half of every section, from the back (or upper edge) down to the edge. Each stretch: where it starts, how many faces, its finish, and how thick it is at each place. */
  function blade(k, D) {
    const { s, kat, one, grip, L, end, body, point, frame, half, T, tip, seed } = D, steel = s.steel ?? 'satin', from = s.hilt === 'spur' ? grip - 6 : grip - 12, damascus = steel === 'damascus', rough = steel === 'acid';
    const thin = x => clamp((x - grip) / (body - grip)), ends = [...kat ? [.012] : [], ...span(kat ? 17 : 16, t => 1 - (1 - t) ** 1.35).slice(1)], wave = s.wave === 'straight' ? 0 : 1; let sect, xs, hardRow = null, name;
    if (kat) {
      const groove = s.groove ? grip + L * .66 : 0, Z = x => 13.6 * mix(1, .74, thin(x)), hamon = x => half(x) * (.44 + .1 * wave * sin((x - grip) / 34) + (wave ? .07 * sin((x - grip) / 13 + 1) : .012 * sin((x - grip) / 47) + .008 * sin((x - grip) / 19)));
      xs = stations(from, body, wave ? max(13.5, L / 192) : 26, groove ? span(8, t => groove - 14 + 14 * t) : []); const share = (hamon(body) / T + .14) / 1.14;
      sect = (x, t) => {
        const H = t ? T : half(x), e = H * (t ? tip(t) : 1), r = !t ? -.14 * H : t < .9 ? T * mix(-.14, -.72, t / .9) : T * mix(-.72, -1, (t - .9) / .1), zr = Z(min(x, body)) * (t ? max(0, (e - r) / (1.14 * T)) ** .8 : 1), sh = min(4.5, (r + H) * .28), ho = t ? r + (e - r) * share : hamon(x), top = (o, z0 = .84) => mix(zr * z0, zr, clamp((o + H - sh) / (r + H - sh || 1))), low = o => { const f = clamp((o - r) / (e - r || 1)); return zr * ((1 - f) + .2 * f * (1 - f)) * (t ? .965 : 1); }, open = groove ? closing(x, groove, 13) : 0, c = -.56 * H, g = .22 * H * open;
        return [[-H, 1, 'spine', o => mix(0, zr * .84, (o + H) / (sh || 1))], ...groove ? [[-H + sh, 1, 'spine', top], [t ? mix(-H, r, .5) : c - g, 5, 'bright-f', o => top(o) - (g > .01 ? 5.6 * open * max(0, 1 - ((o - c) / g) ** 2) ** .6 : 0)], [t ? mix(-H, r, .5) : c + g, 1, 'spine', top]] : [[-H + sh, 2, 'spine', top]], [r, 2, 'ji', low], [ho, 1, 'nioi', low], [mix(ho, e, .055), 2, 'ha', low], [e, 0, '', () => 0]];
      };
      hardRow = xs.length - 1; name = (f, i) => i >= hardRow && f === 'ji' ? 'point' : f;
    } else if (one) {
      const far = min(grip + L * (s.fuller ?? 0), body - 45), cut = !!s.fuller, r0 = s.deep ?? .34, Z = x => mix(s.kind === 'cutter' ? 12.5 : 11.5, s.kind === 'cutter' ? 10 : 6, thin(x)), plan = damascus ? [2, 3, 5, 5, 11, 2] : rough ? [1, 9, 6, 3, 5, 1] : [1, 1, 7, 2, 4, 1];
      xs = stations(from, body, damascus ? 13 : rough ? 12 : 40, [...cut ? span(10, t => far - 40 + 80 * t) : [], ...s.notch ? span(10, t => grip + s.notch * 100 * t) : []]);
      sect = (x, t) => {
        const H = t ? T : half(x), e = H * (t ? tip(t) : 1), W = e + H, z = Z(min(x, body)) * (t ? max(0, W / (2 * T)) ** .7 : 1), back = mix(1, .3, ease((x - body + 60) / (point * .7 + 60))), sh = min(3, W * .1), gr = -H + W * .725, bev = -H + W * .955, flat = o => { const f = clamp((o + H - sh) / (gr + H - sh || 1)); return z * mix(back, .72, f) + z * .25 * (1 - back) * sin(PI * f); }, low = o => { const f = clamp((o - gr) / (e - gr || 1)); return z * .72 * ((1 - f) + .34 * f * (1 - f)); }, lo = low(bev);
        const open = cut ? closing(x, far + 40, 60) : 0, c = t ? mix(-H, gr, .45) : -.42 * H, g = r0 * H * open, a = max(c - g, -H + sh + .5), b = c + g, mid = (a + b) / 2, hw = (b - a) / 2;
        return [[-H, plan[0], 'e', o => 0], [-H, 1, '', o => z * back * .8], [-H + sh, plan[1], '', flat], ...cut ? [[a, plan[2], 'f', o => flat(o) - (hw > .01 ? z * .55 * open * max(0, 1 - ((o - mid) / hw) ** 2) ** .6 : 0)], [b, plan[3], '', flat]] : [], [gr, plan[4], '', low], [bev, plan[5], 'e', o => mix(lo, 0, clamp((o - bev) / (e - bev || 1)))], [e, 0, '', () => 0]].map((q, i) => i === 0 ? [-H, 1, '', () => 0] : q);
      };
      name = f => f ? `${steel}-${f}` : steel;
    } else {
      const far = min(grip + L * (s.fuller ?? 0), body - 45), cut = !!s.fuller, lanes = s.lanes ?? 1, r = (s.deep ?? .34) / lanes ** .7, wide = clamp(s.width / 2.2, .55, 1.15), Z = x => mix(10.5, 5, thin(x) ** .85) * mix(.9, 1.05, wide);
      xs = stations(from, body, rough ? 12 : 46, [...cut ? span(12, t => far - 50 + 90 * t) : [], ...s.notch ? span(12, t => grip + s.notch * 100 * t) : []]);
      sect = (x, t) => {
        const H = t ? T * max(0, tip(t)) : half(x), z = Z(min(x, body)) * (t ? max(0, tip(t)) ** .75 : 1), at = o => { const q = clamp(abs(o) / (H || 1)); return z * (1 - .72 * q - .28 * q * q); }, be = .945, zb = max(at(be * H), .12 * z), side = o => max(at(o), zb), open = cut ? closing(x, far + 40, 70) : 0, n = rough ? 6 : 3, q = [[-H, 1, 'e', o => mix(0, zb, clamp((o + H) / (H * (1 - be) || 1)))]];
        let a = -be * H; if (cut) for (let i = 0; i < lanes; i++) { const c = (lanes === 1 ? 0 : (i - (lanes - 1) / 2) * .46) * H, g = r * H * open; q.push([a, i ? 1 : n, '', side]); q.push([c - g, 8, 'f', o => { const v = g > .01 ? (o - c) / g : 1; return min(side(o), side(c + g)) - (g > .01 ? z * (lanes > 1 ? .4 : .56) * open * max(0, 1 - v * v) ** .58 : 0); }]); a = c + g; } else { q.push([a, n, '', side]); a = 0; }
        q.push([a, n, '', side], [be * H, 1, 'e', o => mix(zb, 0, clamp((o - be * H) / (H * (1 - be) || 1)))], [H, 0, '', () => 0]); return q;
      };
      name = f => f ? `${steel}-${f}` : steel;
    }
    // Every section has the same faces, so they join into one skin.
    const first = sect(grip + 200 < body ? grip + 200 : (grip + body) / 2, 0), names = first.flatMap(q => Array(q[1]).fill(q[2])), m = names.length, hard = new Uint8Array(m + 1); { let c = 0; for (const q of first) { hard[c] = 1; c += q[1]; } if (kat) { let c2 = 0; for (const q of first) { if (['nioi', 'ha'].includes(q[2])) hard[c2] = 0; c2 += q[1]; } } }
    const roll = dice(seed + 5), rate = Array.from({ length: m }, () => [.012 + .02 * roll(), roll() * 7, .031 + .03 * roll(), roll() * 7]), spots = seed % 97;
    const sec = (x, t) => {
      const q = sect(x, t), P = frame(x), row = []; let c = 0;
      for (let i = 0; i < q.length; i++) {
        const [a, n, , z] = q[i], b = q[i + 1]?.[0] ?? a; if (!n) { row.push(P(a, max(0, z(a)), 0)); break; }
        let w = null; if (damascus && n > 2) { let sum = 0; w = Array.from({ length: n }, (_, j) => { const [p, o, p2, o2] = rate[c + j], v = .42 + (1 + sin(x * p + o)) * .8 + (1 + sin(x * p2 + o2)) * .35; return sum += v; }).map(v => v / sum); }
        for (let j = 0; j < n; j++) { const o = mix(a, b, w ? j ? w[j - 1] : 0 : j / n), h = rough ? cloud(x / 62 + o / 90, o / 27 + 40, spots) * .68 + cloud(x / 21, o / 11 + 9, spots + 3) * .32 : 0; row.push(P(o, max(0, z(o)), h)); } c += n;
      } return [...row, ...row.slice(1, -1).reverse().map(p => [p[0], p[1], -p[2], p[3]])];
    };
    const rows = xs.map(x => sec(x, 0)), base = rows[0], mid = frame(xs[0])(0, 0, 0); rows.unshift(base.map(() => mid)); for (const t of ends) rows.push(sec(body + point * t, t)); { const p = frame(end)(one ? -T : 0, 0, 0); rows[rows.length - 1] = rows[0].map(() => p); }
    const row = i => i - 1, near = j => j < m ? j : 2 * m - 1 - j, look = (i, j) => { const c = near(j); if (damascus && names[c] !== 'e') return c % 2 ? 'damascus' : 'damascus-f'; return name(names[c], row(i)); };
    k.sheet(rows, look, { ring: true, hc: c => hard[c <= m ? c : 2 * m - c], hr: i => i === 1 || (hardRow != null && (i === hardRow + 1 || i === hardRow + 2)), sharp: .8, bands: rough ? { cuts: [.44, .61], f: ['acid-f', 'acid', 'acid-l'], on: 'acid' } : undefined });
  }

  /* ---------- handles ---------- */
  /** Oval rings along the handle. rows: [x, scale, extra, finish of the stretch that follows]. */
  function sleeve(k, D, rows, { n = 32, pow = 2.25, ry = D.waist, rz = x => D.deep * ry(x) / D.thick, f = 'steel', open = false, sharp } = {}) {
    const R = open ? rows : [[rows[0][0], 0, 0, rows[0][3]], ...rows, [rows.at(-1)[0], 0, 0]]; let last = f; const names = R.map(r => last = r[3] ?? last);
    k.sheet(R.map(([x, m, e]) => { const P = D.frame(x), a = max(0, ry(x) * m + e), b = max(0, rz(x) * m + e); return span(n - 1, (_, i) => { const t = i / n * PI * 2, c = cos(t), s = sin(t); return P(a * sign(c) * abs(c) ** (2 / pow), b * sign(s) * abs(s) ** (2 / pow)); }); }), i => names[i], { ring: true, sharp });
  }
  /** Walks round a quarter of an oval by distance: s from the middle of the side (0) toward the edge. Gives [off, z, facing off, facing z]. */
  function around(a, b, pow) {
    const N = 60, p = span(N, t => { const q = t * PI / 2; return [a * sin(q) ** (2 / pow), b * cos(q) ** (2 / pow)]; }), d = [0]; for (let i = 1; i <= N; i++) d.push(d[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const len = d[N], first = Uint8Array.from({ length: 121 }, (_, q) => { let i = 1; while (i < N && d[i] < q / 120 * len) i++; return i; }); return { len, at(s) { const g = sign(s) || 1, v = min(len, abs(s)); let i = first[v / len * 120 | 0]; while (i < N && d[i] < v) i++; const t = (v - d[i - 1]) / (d[i] - d[i - 1] || 1), o = mix(p[i - 1][0], p[i][0], t), z = mix(p[i - 1][1], p[i][1], t), no = (o / a) ** (pow - 1) / a, nz = (z / b) ** (pow - 1) / b, l = hypot(no, nz) || 1; return [o * g, z, no / l * g, nz / l]; } };
  }

  /** Flat silk cord over ray skin: each cord crosses the middle of the side, turns round the edge beside its neighbour, and comes back up the other side. */
  function braid(k, D) {
    const { s, g0, g1, thick, deep, frame, fit } = D, dark = s.skin && light(s.skin)[1] < .2 ? '-black' : '', cord = `cord-${D.wrap}`, low = 7.5, pow = 2.25, sk = around(thick - low, deep - low, pow), S = sk.len, n = max(5, round((g1 - g0) / 72)), step = (g1 - g0 - 16) / n, roll = dice(D.seed), X = i => g0 + 8 + step * i;
    sleeve(k, D, span(10, t => [mix(g0 - 4, g1 - 2, t), 1, -low, `skin${dark}-d`]), { ry: () => thick, rz: () => deep, n: 30 });
    const put = (x, st, h) => { const [o, z, no, nz] = sk.at(st); return frame(x)(o + no * h, z + nz * h); }, menuki = g0 + (g1 - g0) * .655, ml = (g1 - g0) * .08, bump = x => 4.5 * ease(1.25 - abs(x - menuki) / (ml * 1.05));
    const wide = q => step * mix(.36, .5, ease(abs(q) / .5)), drift = q => step / 4 * sin(min(1, abs(q) / .56) * PI / 2) ** 1.15, Q = [-1, -.78, -.58, -.44, -.31, -.17, 0, .17, .31, .44, .58, .78, 1], prof = [[-1, -1.5], [-.93, 4.3], [-.7, 5.9], [0, 6.5], [.7, 5.9], [.93, 4.3], [1, -1.5]];
    k.both(() => {
      for (let i = 0; i <= n; i++) for (const way of [1, -1]) {
        const over = (i % 2 ? 1 : -1) === way, edge = i === 0 || i === n;
        k.sheet(Q.map(q => { const x = X(i) + way * sign(q) * drift(q), near = ease(1 - abs(q) / .34), w = wide(q) / 2; return prof.map(([t, h]) => { const px = clamp(x + t * w, g0 - 5, g1 - 3), up = (over && !edge ? near * 4.2 * (1 - .3 * t * t) : 0) + bump(px) * ease(1 - abs(q) / .5); return put(px, q * S, h + (h > 0 ? up : over ? up * .5 : 0)); }); }), (r, c) => c === 0 || c === 5 ? `${cord}-d` : cord, { away: frame(X(i))(0, -deep), sharp: .8 });
      }
      // The skin's own beads, in every window the cord leaves.
      const fi = `skin${dark}`, L = step / 2 - step * .16;
      for (let i = 0; i < n; i++) { const c = X(i) + step / 2; let r = 0; for (let v = -S * .56; v < S * .56; v += 6.4, r++) for (let h = -L + (r % 2 ? 3.9 : 0); h < L; h += 7.8) { const room = 1 - abs(h) / L - abs(v) / (S * .56); if (room < -.02 || c + h < g0 + 8 || c + h > g1 - 24) continue; const R = 3.1 + 1.1 * roll(), x = c + h + (roll() - .5) * 1.6, y = v + (roll() - .5) * 1.4, up = 1.7 + .8 * roll(); k.bead(span(5, (_, j) => put(x + cos(j / 6 * PI * 2) * R, y + sin(j / 6 * PI * 2) * R, -.3)), put(x, y, up), put(x, y, -1.6), fi); } }
      // The ornament under the cord, and the bamboo peg that holds the blade in.
      const gilt = fit === 'black' ? 'bronze' : fit;
      k.sheet(span(22, u => { const a = u * 2 - 1, env = sqrt(max(0, 1 - a * a)) * (.72 + .28 * cos(a * 8.5)); return span(8, v => { const b = v * 2 - 1, o = b * 15 * env + 3 * sin(a * 5); return put(menuki + a * ml, o, -1 + 11.5 * sqrt(max(0, 1 - a * a * .96)) * sqrt(max(0, 1 - b * b)) * (.74 + .26 * sin(a * 19 + b * 2.2)) * (b * b < .999 ? 1 : 0)); }); }), gilt, { away: put(menuki, 0, -8), sharp: .6 });
      const px = X(n - 2) + step / 2, [, pz] = sk.at(0); { const [cx, cy] = frame(px)(0); k.lathe([cx, cy, pz], 'z', [[-3, 9.5, 'peg'], [2.6, 9.5], [3.6, 8]], { n: 16 }); }
    });
  }
  /** Leather over a wooden core: bound under cord (turns), or pulled smooth with raised bands (risers). */
  function leather(k, D) {
    const { s, g0, g1, waist } = D, f = `leather-${D.wrap}`, turns = s.turns ?? 0, len = g1 - g0, wire = s.wrap === 'wire', n = wire ? round(len / 9) : turns;
    const rows = [], slant = wire ? 0 : 5, add = (x, e, c) => rows.push([x, e, c]);
    if (n) for (let i = 0; i < n; i++) { const a = g0 + len * i / n, w = len / n, h = min(4.2, w * .085) + (wire ? 1.6 : 0); for (const [t, y] of wire ? [[0, 0], [.22, .8], [.5, 1], [.78, .8]] : [[0, 0], [.07, .52], [.2, .86], [.5, 1], [.8, .86], [.93, .52]]) add(a + w * t, h * (y - .75), t === 0 || t > .9 ? 1 : 0); }
    else { const m = max(12, round(len / 11)); for (let i = 0; i < m; i++) for (const t of [0, .33, .67]) add(g0 + len * (i + t) / m, t ? .2 : -.42, 0); }
    add(g1, -1, 0); const N = 30, pow = 2.2;
    const R = rows.map(([x, e, c]) => { const a = waist(x) + e, b = D.deep * waist(x) / D.thick + e; return span(N - 1, (_, i) => { const t = i / N * PI * 2, cs = cos(t), sn = sin(t), o = sign(cs) * abs(cs) ** (2 / pow), z = sign(sn) * abs(sn) ** (2 / pow), bead = wire && e > 0 ? 1 + .012 * cos(i * PI) : 1; return D.frame(clamp(x + slant * o, g0, g1))(a * o * bead, b * z * bead); }); });
    const mid = x => D.frame(x)(0, 0); const round0 = D.pommel === 'none' ? [[0, .55, 0], [2.5, .82, 0], [7, .95, 0]] : [];
    if (round0.length) { R.splice(0, rows.filter(r => r[0] < g0 + 13).length, ...[...round0, [13, 1, 0]].map(([d, m]) => { const P = D.frame(g0 + d); return span(N - 1, (_, i) => { const t = i / N * PI * 2, cs = cos(t), sn = sin(t); return P(waist(g0) * m * sign(cs) * abs(cs) ** (2 / pow), D.deep * m * sign(sn) * abs(sn) ** (2 / pow)); }); })); rows.splice(0, rows.filter(r => r[0] < g0 + 13).length, ...[...round0, [13, 1, 0]].map(([d]) => [g0 + d, 0, 0])); }
    R.unshift(R[0].map(() => mid(g0))); R.push(R.at(-1).map(() => mid(g1)));
    k.sheet(R, i => rows[i - 1]?.[2] ? `${f}-d` : f, { ring: true, sharp: .55 });
    for (const q of s.risers ?? []) { const x = g0 + len * q; sleeve(k, D, [[x - 13, 1, -3, `${f}-d`], [x - 10, 1, 2.2, f], [x - 8, 1, 4.6], [x - 3.5, 1, 6.2], [x + 3.5, 1, 6.2], [x + 8, 1, 4.6], [x + 10, 1, 2.2, `${f}-d`], [x + 13, 1, -3]], { n: N, pow, f, sharp: .6 }); }
  }
  /** Two scales on a full tang, held by screws. */
  function scales(k, D) {
    const { s, g0, g1, thick, deep, frame } = D, camo = s.wrap === 'camo', f = `scale-${D.wrap}`, steel = D.kat ? 'black' : s.steel === 'damascus' ? 'damascus' : s.steel ?? 'satin', a = g0, b = g1 - (s.hilt === 'spur' ? 6 : 1), tang = 8;
    k.plate([...span(20, t => frame(mix(a, b, t))(-thick).slice(0, 2)), ...span(20, t => frame(mix(b, a, t))(thick).slice(0, 2))], tang, steel, { c: 2 });
    const N = 18, pow = 2.7, xs = [0, 1.5, 5, 10, 17, ...span(26, t => 22 + (b - a - 44) * t), b - a - 17, b - a - 10, b - a - 5, b - a - 1.5, b - a], inn = d => d <= 0 ? .82 : d < 17 ? .82 + .18 * sqrt(1 - (1 - d / 17) ** 2) : 1, ring = x => { const q = inn(min(x - a, b - x)), P = frame(x); return span(N, t => { const g = (t - .5) * PI, c = cos(g), n = sin(g), o = (thick - 1.5) * mix(1, q, .45) * sign(n) * abs(n) ** (2 / pow), z = tang - 1 + (deep * q - tang) * abs(c) ** (2 / pow); return P(o, z, camo ? cloud(x / 88 + o / 120, o / 36 + 7, 5) * .7 + cloud(x / 30, o / 17, 9) * .3 : 0); }); };
    const marks = s.screws.map(q => g0 + (g1 - g0) * q), charm = s.charm ? [g0 + (g1 - g0) * .6, g0 + (g1 - g0) * .8] : null, top = o => tang - 1 + (deep - tang) * (1 - abs(o / (thick - 1.5)) ** pow) ** (1 / pow);
    k.both(() => {
      const rows = [...new Set(xs)].sort((p, q) => p - q).map(x => ring(a + x)), flat = r => r.map(p => [r[0][0] * .5 + r.at(-1)[0] * .5, r[0][1] * .5 + r.at(-1)[1] * .5, tang - 1, p[3]]); rows.unshift(flat(rows[0])); rows.push(flat(rows.at(-1)));
      k.sheet(rows, f, { sharp: .7, bands: camo ? { cuts: [.42, .6], f: ['scale-camo-2', f, 'scale-camo-1'] } : undefined });
      // Raised diamonds, milled into the scale for grip.
      const px = 27, py = 17, hw = 11.4, hh = 7.2; let r = 0; for (let o = -34; o <= 34.1; o += py / 2, r++) for (let x = a + 30 + (r % 2 ? px / 2 : 0); x < b - 26; x += px) { if (marks.some(m => hypot(x - m, o) < 29) || (charm && x > charm[0] - 16 && x < charm[1] + 16 && abs(o) < 32)) continue; const P = frame(x), q = [[-1, 0], [0, -1], [1, 0], [0, 1]], corner = (h, e) => q.map(([i, j]) => { const v = o + j * hh * h, [X, Y] = frame(x + i * hw * h)(v); return [X, Y, top(v) + e]; }); k.sheet([corner(1, -.6), corner(.72, 2.1), corner(0, 2.1)], f, { ring: true, away: [...P(o).slice(0, 2), top(o) - 4], sharp: .95 }); }
      for (const m of marks) screw(k, ...frame(m)(0).slice(0, 2), top(0));
      if (charm) { const mid = (charm[0] + charm[1]) / 2, l = (charm[1] - charm[0]) / 2; k.sheet(span(24, u => { const p = u * 2 - 1, env = sqrt(max(0, 1 - p * p)) * (.8 + .2 * cos(p * 7)); return span(8, v => { const q = v * 2 - 1, o = q * 17 * env - 2 + 3 * sin(p * 4); const [X, Y] = frame(mid + p * l)(o); return [X, Y, top(o) - .6 + 9 * sqrt(max(0, 1 - p * p * .97)) * sqrt(max(0, 1 - q * q)) * (.76 + .24 * sin(p * 17 + q * 2))]; }); }), D.collar, { away: [...frame(mid)(0).slice(0, 2), top(0) - 9], sharp: .6 }); }
    });
  }
  /** A flush button screw with a six-sided socket, in its own countersink. */
  function screw(k, x, y, z, r = 13) { const hex = q => cos(PI / 6) / cos((q % (PI / 3)) - PI / 6); k.lathe([x, y, z], 'z', [[-6, r + 2.4, 'black-d'], [.9, r + 2.4, 'hole'], [.9, r, 'black'], [1.6, r, 'steel'], [2.8, r - 1.2], [3.6, r - 3.6], [3.8, 6, 'black-d', hex], [1.2, 5.6, 'hole', hex]], { n: 24 }); }

  /* ---------- the fittings of a katana ---------- */
  /** The guard plate, seen edge on in the side view. R: its outline by angle. holes: [middle, half its spread, from, to], angles and radii. */
  function tsuba(k, D, x0, x1, y) {
    const { gw, thick, deep, seed, key } = D, f = D.fit, plan = /sd35/.test(key) ? 5 : /88b/.test(key) ? 1 : /sh600/.test(key) ? 2 : /rkd/.test(key) ? [3, 0, 4][seed % 3] : seed % 2 ? 0 : 4, off = (a, b) => { const d = ((a - b) % (2 * PI) + 3 * PI) % (2 * PI) - PI; return abs(d); };
    const kz = .95, inner = a => 1 / hypot(cos(a) / (thick - 14), sin(a) * kz / (deep - 12)), lip = a => 1 / hypot(cos(a) / (thick + 16), sin(a) * kz / (deep + 16));
    const R = [a => gw * (1 - .085 * [1, 3, 5, 7].reduce((m, q) => m + Math.exp(-((off(a, q * PI / 4) / .17) ** 2)), 0)), () => gw, () => gw, a => gw * (1 - .035 * (1 - cos(8 * a)) / 2), () => gw, a => gw / max(...[0, 1, 2, 3, 4, 5, 6, 7].map(q => cos(off(a, q * PI / 4))))][plan];
    const room = a => R(a) - 15 - lip(a), whole = a => [lip(a), R(a) - 15], part = (p, q) => a => [mix(lip(a), R(a) - 15, p), mix(lip(a), R(a) - 15, q)], tight = room(PI / 2) < 26;
    const holes = tight ? [] : [
      [[PI / 2, .44, part(0, .5)], [-PI / 2, .44, part(0, .5)]],                                                            // four petals, a slot each side for the little knife
      [[PI / 2, .5, part(.05, .55)], [-PI / 2, .5, part(.05, .55)], ...[1, 3, 5, 7].map(q => [q * PI / 4, .17, part(.35, .8)])],
      [[PI / 2, 1.08, whole], [-PI / 2, 1.08, whole]],                                                                      // two great rings
      [...span(7, (_, q) => [q * PI / 4 + PI / 8, .25, part(.12, .96)])],                                                   // the wheel
      [[PI / 2, .5, part(0, .62)], [-PI / 2, .5, part(0, .62)], ...[1, 7, 9, 15].map(q => [q * PI / 8, .2, part(.3, .86)])],
      [[PI / 2, .4, part(.1, .6)], [-PI / 2, .4, part(.1, .6)]],
    ][plan];
    const list = [...span(103, (_, i) => i / 104 * 2 * PI)]; for (const [c, h] of holes) for (const e of [1, .985, .95, .88]) for (const w of [-1, 1]) list.push(((c + w * h * e) % (2 * PI) + 2 * PI) % (2 * PI)); const near = list.map(a => min(a, 2 * PI - a)).sort((a, b) => a - b).filter((a, i, l) => (!i || a - l[i - 1] > .004) && a < PI - .004), A = [...near, PI, ...near.slice(1).reverse().map(a => 2 * PI - a)];
    const gap = a => { for (const [c, h, r] of holes) { const d = off(a, c) / h; if (d < 1) { const [p, q] = r(a), w = (1 - d ** 5) ** (1 / 2.6), m = (p + q) / 2; return [m - (m - p) * w, m + (q - m) * w, min(1, w * 2)]; } } let best = holes[0], d0 = 9; for (const h of holes) { const d = off(a, h[0]) - h[1]; if (d < d0) { d0 = d; best = h; } } const [p, q] = best ? best[2](a) : whole(a); return [(p + q) / 2, (p + q) / 2, 0]; };
    const at = (x, r, a) => [x, y + r * cos(a), r * sin(a) * kz], mids = [x0 + 3.5, x1 - 3.5];
    k.sheet(A.map(a => { const [p, , w] = gap(a), i = inner(a), c = 1.5 * w; return [at(mids[1], i, a), at(mids[1], p - c, a), at(mids[1] - c, p, a), at(mids[0] + c, p, a), at(mids[0], p - c, a), at(mids[0], i, a)]; }), (i, c) => c === 2 ? `${f}-d` : f, { loop: true, ring: true, away: [(x0 + x1) / 2, y, 0] });
    k.sheet(A.map(a => { const [, q, w] = gap(a), o = R(a), c = 1.5 * w; return [at(mids[1], q + c, a), at(mids[1], o - 13, a), at(x1, o - 10, a), at(x1, o - 5.5, a), at(x1 - 1.8, o - 1.6, a), at(x1 - 5.5, o, a), at(x0 + 5.5, o, a), at(x0 + 1.8, o - 1.6, a), at(x0, o - 5.5, a), at(x0, o - 10, a), at(mids[0], o - 13, a), at(mids[0], q + c, a), at(mids[0] + c, q, a), at(mids[1] - c, q, a)]; }), (i, c) => c === 12 ? `${f}-d` : f, { loop: true, ring: true, away: [(x0 + x1) / 2, y, 0], sharp: .75 });
  }
  function katana(k, D) {
    const { s, grip, g0, g1, neck, thick, deep, cap, frame, lift, half, fit, collar } = D, gx = g1, flat = { ry: () => thick, rz: () => deep };
    if (s.braid) braid(k, D); else if (s.screws) scales(k, D); else leather(k, D);
    sleeve(k, D, [[gx - 22, 1, 1, fit], [gx - 21, 1, 3.4], [gx - 16, 1, 4.6], [gx - 15, 1, 3.2, `${fit}-d`], [gx - 13.5, 1, 3.2, fit], [gx - 12.5, 1, 4], [gx - 4, 1, 4], [gx - 2.5, 1, 2.8]], { ...flat, n: 40 });
    sleeve(k, D, [[gx - 2.6, 1, 6, collar], [gx - 2, 1, 7], [gx + 1.4, 1, 7], [gx + 2, 1, 6]], { ...flat, n: 40 });
    tsuba(k, D, gx + 2, gx + neck - 2, lift(grip));
    sleeve(k, D, [[gx + neck - 7, 1, 4, collar], [gx + neck - 2.4, 1, 4], [gx + neck - 1.8, 1, 3.2]], { ...flat, n: 40 });
    if ((s.pommel ?? 'cap') === 'cap' && cap > 20) {
      sleeve(k, D, [[1.5, .5, 0, fit], [2.6, .72, 0], [5, .88, 0], [8.5, 1, -1.5], [13, 1, 2.2], [18, 1, 3.4], [cap - 3, 1, 3.4, `${fit}-d`], [cap - 2, 1, 2.2], [cap - .4, 1, 2.2, fit], [cap + .8, 1, 4], [cap + 4.6, 1, 4], [cap + 6, 1, 2.6]], { ...flat, n: 40 });
      k.both(() => { const [x, y] = frame(cap * .55)(0); k.lathe([x, y, deep + 2], 'z', [[-3, 8.5, 'brass'], [2, 8.5], [3.4, 7], [3.4, 5, 'brass-d'], [1.8, 4.4, 'hole']], { n: 20 }); });
    }
    // The collar that wedges the blade in its scabbard: the blade's own section, a little larger.
    const Z = 13.6, hull = (x, e, d) => { const H = half(x), P = frame(x), f = [[-H - d, 0], [-H - d + 3, Z * .62 + e * .5], [-H + 6, Z * .86 + e], [-.14 * H, Z + e], [.62 * H, Z * .42 + e], [H - 2, 3 + e * .5], [H + d, 1.6], [H + d, 0]]; return [...f, ...f.slice(1, -1).reverse().map(([o, z]) => [o, -z])].map(([o, z]) => P(o, z)); }, rows = [[grip - 3, 3.6, 3], [grip + 14, 3.6, 3], [grip + 15.5, 2.8, 2.4], [grip + 17, 2.8, 2.4], [grip + 18.5, 3.6, 3], [grip + 88, 3, 2.4], [grip + 93, 2.6, 2], [grip + 96, .8, .4], [grip + 96, -2, -2]].map(r => hull(...r)), mid = x => frame(x)(0, 0);
    k.sheet([rows[0].map(() => mid(grip - 3)), ...rows, rows[0].map(() => mid(grip + 96))], i => i === 3 ? `${collar}-d` : collar, { ring: true, sharp: .9, hc: c => [0, 2, 3, 11, 12].includes(c) });
  }

  /* ---------- pommels ---------- */
  function pommel(k, D) {
    const { s, cap, pw, lift, fit, thick, deep } = D, y = lift(cap / 2), P = (l, o) => k.lathe([0, y, 0], 'x', l.map(([t, r, f]) => [cap * t, pw * r, f ?? fit]), { n: 40, ...o });
    const nub = (r = 13) => k.lathe([0, y, 0], 'x', [[-4.5, r * .55, fit], [-3.4, r * .85], [-1, r], [6, r]], { n: 20 });   // where the tang is hammered over
    ({
      wheel() { const w = pw * .40, e = pw * .24; k.lathe([pw, lift(pw), 0], 'z', [[-w, pw * .2, `${fit}-d`], [-w + 3, pw * .22, fit], [-w - 2, pw * .3], [-w - 2, pw * .56], [-w + 1, pw * .62], [-e - 2, pw * .9], [-e + 2, pw * .985], [-e + 5, pw], [e - 5, pw], [e - 2, pw * .985], [e + 2, pw * .9], [w - 1, pw * .62], [w + 2, pw * .56], [w + 2, pw * .3], [w - 3, pw * .22, `${fit}-d`], [w, pw * .2]].map((r, i, l) => i === 0 ? [-w + 3, pw * .2, `${fit}-d`] : i === l.length - 1 ? [w - 3, pw * .2] : r), { n: 64, sharp: .93 }); nub(); },
      disc() { const w = min(34, pw * .5); k.lathe([pw, lift(pw), 0], 'z', [[-w, pw * .62, fit], [-w + 1.5, pw * .7], [-w * .62, pw * .93], [-w * .4, pw * .99], [0, pw], [w * .4, pw * .99], [w * .62, pw * .93], [w - 1.5, pw * .7], [w, pw * .62]], { n: 56 }); nub(9); },
      facet() {
        const rows = [[0, .42, 0], [.02, .5, 0], [.3, 1, .12], [.75, .9, 0], [1, .5, 0]], ring = [[0, 1, 1], [.55, .74, .5], [1, .24, 0], [1, -.24, 0], [.55, -.74, .5], [0, -1, 1], [-.55, -.74, .5], [-1, -.24, 0], [-1, .24, 0], [-.55, .74, .5]], dz = .62;
        const R = rows.map(([t, r, b]) => ring.map(([a, c, m]) => [cap * (t + b * m), y + pw * r * a, max(deep * .8, pw * r * dz) * c * (r < .55 ? .8 : 1)])); k.sheet([R[0].map(() => [0, y, 0]), ...R, R[0].map(() => [cap, y, 0])], fit, { ring: true, sharp: .995 }); nub(11);
      },
      stopper: () => { P([[0, .3], [.012, .5], [.05, .72], [.12, .9], [.2, .98], [.27, 1.0], [.34, 1], [.44, .92], [.55, .8], [.68, .66], [.8, .56], [.9, .525], [.94, .6], [.98, .6], [1, .52]], { b: .9, n: 48, shape: q => 1 - .035 * abs(sin(q * 4)) }); nub(10); },
      nut: () => { P([[0, .1], [.02, .34], [.06, .55], [.12, .74], [.2, .89], [.3, .98], [.4, 1], [.5, 1], [.6, 1], [.7, .95], [.78, .87], [.85, .8], [.87, .7, `${fit}-d`], [.9, .66], [.92, .7, fit], [.95, .7], [1, .5]], { n: 48, shape: (q, r) => r > pw * .75 ? 1 - .05 * (1 - abs(cos(q * 6))) : 1 }); },
      ball: () => { P([[0, .3], [.012, .42], [.04, .5], [.055, .44, `${fit}-d`], [.07, .5, fit], [.12, .7], [.2, .87], [.3, .97], [.4, 1.0], [.5, 1], [.6, .985], [.7, .92], [.8, .78], [.88, .63], [.9, .56, `${fit}-d`], [.92, .56, fit], [.93, .62], [.97, .62], [1, .5]], { n: 44 }); },
      fish() {
        const at = t => t < .1 ? mix(.95, 1, t / .1) : t < .5 ? mix(1, .72, ease((t - .1) / .4)) : mix(.72, .5, (t - .5) / .5), z = t => mix(17, deep * .92, ease(t / .95)), N = 24, xs = [.004, .03, .1, .2, .3, .4, .5, .62, .75, .88, 1];
        const R = xs.map((t, i) => { const h = pw * at(t) * (i ? 1 : .955), d = z(t) * (i ? 1 : .8); return span(N - 1, (_, j) => { const q = j / N * PI * 2, c = cos(q), n = sin(q), p = mix(5.5, 2.4, t), dip = t < .05 ? 7 * (1 - abs(c)) : 0; return [cap * t + dip, y + h * sign(c) * abs(c) ** (2 / p), d * sign(n) * abs(n) ** (2 / p) * (1 - .22 * (1 - t) * abs(c) ** 2)]; }); }); k.sheet([R[0].map(() => [7, y, 0]), ...R, R[0].map(() => [cap, y, 0])], fit, { ring: true, sharp: .72 });
        k.lathe([0, y, 0], 'x', [[cap * .9, deep + 4, fit], [cap * .92, deep + 7], [cap * .97, deep + 7], [cap, deep + 4]], { n: 32, a: (pw * .5 + 7) / (deep + 7) });
      },
      point() {                                                         // forged square and cut to a point
        const Z = max(30, deep * .95), l = [[0, .06, .2], [.28, .92, .72], [.45, 1, 1], [.8, .79, .96], [1, .66, .9]], c = [[1, 0], [.94, .5], [.42, 1], [-.42, 1], [-.94, .5], [-1, 0], [-.94, -.5], [-.42, -1], [.42, -1], [.94, -.5]];
        const R = l.map(([t, r, d]) => c.map(([a, b]) => [cap * t, y + pw * r * a, Z * d * b])); k.sheet([R[0].map(() => [0, y, 0]), ...R, R[0].map(() => [cap, y, 0])], fit, { ring: true, sharp: .985 });
        k.both(() => { const x = cap * .56; k.lathe([x, y, Z * .985], 'z', [[-3, 13, fit], [1.6, 13], [3, 11], [3, 7, `${fit}-d`], [.4, 6, 'hole']], { n: 24 }); });
      },
      cap() { sleeve(k, D, [[4, .7, 0, fit], [6, .86, 0], [9, 1, -2], [13, 1, 2.4], [cap + 4, 1, 3], [cap + 6, 1, 1.6]], { ry: () => thick, rz: () => deep }); },
      none() {},
    }[D.pommel] ?? (() => {}))();
  }

  /* ---------- guards ---------- */
  function guard(k, D) {
    const { s, u, grip, neck, g0, g1, gw, half, lift, thick, deep, fit, cap, pw } = D, y = lift(grip), mid = grip - neck / 2, t = neck / 2, hg = half(grip), hilt = s.hilt ?? 'cross', P = (x, v, z = 0) => [mid + x, y + v, z];
    const bar = (l, r = 8, o) => k.tube(l, r, fit, { n: 12, ...o }), pair = f => k.both(f), swell = (l, Z, p = 1) => l.map((q, i) => [q[0], q[1], q[2] + Z * sin(PI * i / (l.length - 1)) ** p]), nearest = (l, x, v) => l.reduce((b, q) => hypot(q[0] - x, q[1] - v) < hypot(b[0] - x, b[1] - v) ? q : b);
    const ferrule = (x, w, e = 3) => sleeve(k, D, [[x, 1, 0, fit], [x + 1.5, 1, e], [x + w / 2, 1, e + 1.4], [x + w - 1.5, 1, e], [x + w, 1, 0]], { n: 32, pow: 2.2 });
    const cuts = !['bow', 'basket', 'wing', 'stirrup', 'spur', 'cloud', 'block', 'bat', 'horn', 'knuckle'].includes(hilt);
    const oval = cuts && hilt === 'cross' && !s.sweep && !s.knob && !s.flare && gw < 1.1 * u(s.width);
    if (oval) {
      const rz = max(deep + 22, gw * .66), plate = l => sleeve(k, D, l.map(([x, m, e, f]) => [mid + x, m, e, f]), { ry: () => gw, rz: () => rz, n: 56, pow: 2.3 }); plate([[-t, 1, -3, fit], [-t + 3, 1, 0], [t - 3, 1, 0], [t, 1, -3], [t, 1, -9], [t - 1.6, 1, -11]]);
      sleeve(k, D, [[mid - t * 1.6, 1, 2, fit], [mid - t * 1.6 + 1.5, 1, 4], [mid - t * .5, 1, 4]], { n: 36 }); { const l = [[t * .5, 6, 1], [t * 1.6 - 1.5, 6, 1], [t * 1.6, 4, .8]]; k.lathe([mid, y, 0], 'x', l.map(([x, e]) => [x, hg + e, fit]), { n: 36, b: (deep * .62) / hg, sharp: .8 }); }
    } else if (cuts) {
      // The cross, forged in one bar from tip to tip.
      const c = u(s.sweep ?? 0), e = s.flare ?? 1, late = s.late ?? 2, soft = !!s.knob || ['swept', 'rings'].includes(hilt), cx = f => (s.ess ? sign(f) : 1) * c * abs(f) ** late, rad = f => t * (1 + (e - 1) * abs(f) ** 3), dz = f => t * mix(1.5, .82, ease(abs(f) * 1.15)) * (1 + (e - 1) * .35 * abs(f) ** 3);
      const F = span(48, q => { const f = q * 2 - 1; return sign(f) * abs(f) ** .82; }), oct = soft ? span(13, (_, i) => [cos(i / 14 * 2 * PI), sin(i / 14 * 2 * PI)]) : [[1, .45], [.5, 1], [-.5, 1], [-1, .45], [-1, -.45], [-.5, -1], [.5, -1], [1, -.45]], slope = f => { const h = .004, a = clamp(f - h, -1, 1), b = clamp(f + h, -1, 1), dx = cx(b) - cx(a), dy = (b - a) * gw, l = hypot(dx, dy); return [dx / l, dy / l]; };
      const last = slope(1), pull = 1 - abs(last[0]) * t * e / gw, ring = (f, m = 1, out = 0) => { const [tx, ty] = slope(f), r = rad(f) * m, z = dz(f) * m; return oct.map(([a, b]) => P(cx(f) + ty * r * a + tx * out, f * gw * pull - tx * r * a + ty * out, z * b)); }, rows = [];
      F.forEach((f, i) => { if (!i) rows.push(ring(f, 0), ring(f, .84), ring(f, 1, 2.4)); else if (i === F.length - 1) rows.push(ring(f, 1, -2.4), ring(f, .84), ring(f, 0)); else rows.push(ring(f)); });
      k.sheet(rows, fit, { ring: true, sharp: soft ? .8 : .93 });
      // The block the blade is seated in.
      const by = hg + 6, bx = t * 1.15, bz = max(26, min(deep * .86, 40)), q = 5, sec = (a, b) => [[a, b - q], [a - q, b], [q - a, b], [-a, b - q], [-a, q - b], [q - a, -b], [a - q, -b], [a, q - b]], B = [[-by, .0, .0], [-by, .74, .55], [-by + 6, .98, .72], [-by * .5, 1, .95], [0, 1, 1], [by * .5, 1, .95], [by - 6, .98, .72], [by, .74, .55], [by, 0, 0]].map(([v, a, b]) => sec(bx * a, bz * b).map(([x, z]) => a ? P(x, v, z) : P(0, v, 0))); k.sheet(B, fit, { ring: true, sharp: .9 });
      if (s.knob) { const r = u(s.knob) / 2; for (const d of [-1, 1]) { const x = (s.ess ? d : 1) * c, v = d * (gw - 6), ball = span(12, q => { const a = q * PI; return [-cos(a) * r, max(0, sin(a) * r)]; }); k.lathe(P(x, v), 'y', ball.map(([a, b]) => [a, b, fit]), { n: 28 }); const [tx, ty] = slope(d * .97), nk = r * .92; k.tube([P(x - d * tx * (nk + 5), v - d * ty * (nk + 5)), P(x - d * tx * nk, v - d * ty * nk)], t * 1.24, fit, { n: 16 }); } }
      if (s.rain) {                                                      // a leather flap over the mouth of the scabbard
        const K = u(s.rain) * 1.3 + 4, x0 = grip - 4, f = `leather-${D.wrap}`, N = 22, row = (q, e) => { const x = x0 + K / 2 * q, w = (hg + 8) * sqrt(max(0, 1 - q)), z = 14 + e; return span(N - 1, (_, j) => { const a = j / N * 2 * PI, c1 = cos(a), n1 = sin(a); return [x, y + w * sign(c1) * abs(c1) ** .9, z * sign(n1) * abs(n1) ** .55 * (.45 + .55 * sqrt(max(0, 1 - q * .75)))]; }); }; const R = [0, .06, .2, .4, .6, .75, .86, .94, .985].map(q => row(q, 0)); k.sheet([R[0].map(() => [x0, y, 0]), ...R, R[0].map(() => [x0 + K / 2, y, 0])], f, { ring: true, sharp: .5 });
      }
    }
    const bow = (l, r = 8.5) => bar(l, r), knuckle = () => relax(run(curve(P(0, hg * .6), P(40, u(1.9)), [g0 + (g1 - g0) * .55, y + u(2.5), 0], [g0 + 6, y + u(1), 0], 26), line([g0 + 6, y + u(1), 0], [cap * .7, y + pw * .6, 0], 4)), 5);
    if (hilt === 'swept') {
      const kn = knuckle(); bow(kn, q => { const w = 8 + 2.2 * sin(PI * q) ** 2; return [w, w]; }); ferrule(g0 - 1, 12); ferrule(g1 - 11, 12);
      const big = run(curve(P(0, -20), P(70, -u(1.5)), P(u(1.9), -u(1.1)), P(u(1.85), 0), 22), curve(P(u(1.85), 0), P(u(1.9), u(1.1)), P(70, u(1.6)), P(0, 20), 22)), small = curve(P(10, -u(1.15)), P(60, -40), P(60, 40), P(10, u(1.2)), 24);
      pair(() => {
        const B = swell(big, 118, .8), S = swell(small, 104, .85); bar(B, q => { const w = 7.4 + 1.8 * sin(PI * q) ** 4; return [w, w]; }); bar(S, 7);
        const a = nearest(B.slice(24), mid + 40, y + u(1.35)), z = nearest(kn.slice(4), mid - 170, y + u(1.62)); bar(curve(a, [mid - 60, y + u(1.7), a[2] * .92], [mid - 130, y + u(1.55), 46], z, 16), 6.6);
        const m = B[22], c = S[12]; bar(curve(c, [mix(c[0], m[0], .35), y - 12, c[2] + 16], [mix(c[0], m[0], .7), y + 12, m[2] + 12], m, 8), 5.6); for (const [q, r] of [[m, 11], [c, 10]]) k.lathe(q, 'z', span(8, t => [-cos(t * PI) * r, max(0, sin(t * PI) * r), fit]), { n: 16 });
      });
      for (const d of [-1, 1]) { const f = .97, x = (s.ess ? d : 1) * u(s.sweep ?? 0) * f ** (s.late ?? 2); k.lathe(P(x, d * (gw - 13)), 'y', span(10, q => [-cos(q * PI) * 13, max(0, sin(q * PI) * 13), fit]), { n: 20 }); }
    }
    if (hilt === 'rings') {
      ferrule(g0 - 1, 12); ferrule(g1 - 11, 12); const r = u(.58);
      for (const d of [-1, 1]) { const a = [14, d * hg * .8], b = [u(1.05), d * hg * .9], h = hypot(b[0] - a[0], b[1] - a[1]) / 2, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [-(b[1] - a[1]) / 2 / h, (b[0] - a[0]) / 2 / h], q = sqrt(max(0, r * r - h * h)), c = [m[0] + n[0] * q * d, m[1] + n[1] * q * d], A = Math.atan2(a[1] - c[1], a[0] - c[0]); let B = Math.atan2(b[1] - c[1], b[0] - c[0]); if (d > 0) while (B > A) B -= 2 * PI; else while (B < A) B += 2 * PI; if (d > 0) while (A - B < PI) B -= 2 * PI; else while (B - A < PI) B += 2 * PI; const ringed = span(26, t => { const g = mix(A, B, t); return P(c[0] + r * cos(g), c[1] + r * sin(g)); }); bar(ringed, q => { const w = mix(7.4, 4.2, ease((q - .72) / .28)); return [w, w]; }); }
      pair(() => { const l = swell(arc(P(6, -u(1.05)), P(92, 0), P(6, u(1.05)), 20), 92, .8); bar(l, q => { const w = 6.8 + 2 * sin(PI * q) ** 6; return [w, w]; }); });
      if (s.bow) { const l = curve(P(0, hg * .6), P(-10, u(1.9)), [g0 + (g1 - g0) * .4, y + u(2), 0], [cap * .72, y + pw * .8, 0], 26); bow(l, q => { const w = 8.6 + 1.8 * sin(PI * q) ** 2; return [w, w]; }); }
    }
    if (hilt === 'bow') {
      bow(knuckle(), q => [8.5, mix(26, 11, q)]); k.plate(run(arc(P(-14, -thick - 34), P(22, -thick - 40), P(18, 0)), arc(P(18, 0), P(26, thick + 26), P(-18, thick + 30)), line(P(-18, thick + 30), P(-24, 0), 2)).map(p => p.slice(0, 2)), 46, fit, { c: 7, soft: true });
    }
    if (hilt === 'basket') {
      // One cage: rib(f, t) is the point t of the way back along the rib that starts f inches off the middle, so the hoops, drawn across the ribs at one t, always land on them.
      const wide = 1.62, reach = f => 150 * sqrt(max(0, 1 - (f / wide) ** 2)), mixed = (t, a, b, c, d) => a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
      const rib = (f, t) => { const p = [P(34 - 8 * f * f, u(f), reach(f) * .5), P(-60, u(f * 1.3), reach(f) * 1.25), [g0 + 130, y + u(f * 1.28), reach(f)], [g0 + 8, y + u(f * .42), pw * .55 * reach(f) / 150]]; return [0, 1, 2].map(i => mixed(t, p[0][i], p[1][i], p[2][i], p[3][i])); };
      k.plate([P(-24, -hg - 5), P(14, -hg - 5), P(14, hg + 5), P(-24, hg + 5)].map(p => p.slice(0, 2)), deep + 3, fit, { c: 6, soft: true });
      bow(knuckle(), 8.5); for (const d of [-1, 1]) bar(curve(P(0, d * thick * .5), P(0, d * u(.8)), P(6, d * u(1.3)), rib(d * wide, 0), 12), 8.5);
      pair(() => { for (const f of [-1.5, -.8, 0, .8, 1.5]) bar(span(18, t => rib(f, t)), abs(f) === .8 ? 7 : 8.5); for (const [t, w] of [[0, 8.5], [.37, 7]]) bar(span(22, q => rib(wide * sin((q - .5) * PI), t)), w); });
    }
    if (hilt === 'stirrup') {
      // One flat bar from the guard down past the knuckles to the back of the pommel.
      const strap = run(line(P(6, -20), P(-26, u(1.75)), 8), arc(P(-26, u(1.75)), P(-34, u(2.05)), P(-70, u(1.98)), 7), line(P(-70, u(1.98)), [g0 + 40, y + u(1.35), 0], 10), arc([g0 + 40, y + u(1.35), 0], [g0 - 4, y + u(1.15), 0], [g0 + 2, y + thick * .4, 0], 8));
      k.tube(strap, q => [9.5, q < .3 ? mix(34, 27, q / .3) : mix(27, 13, ease((q - .3) / .6))], fit, { n: 16, pow: 3.4, sharp: .8 });
      k.tube(curve(P(8, -thick + 12), P(26, -u(1.2)), P(60, -u(1.75)), P(100, -u(1.45)), 18), q => [mix(13, 9.5, q), mix(30, 11, ease(q))], fit, { n: 16, pow: 2.6 }); k.lathe(P(100, -u(1.45)), 'z', [[-13, 9, fit], [-11, 13], [-6, 15.5], [6, 15.5], [11, 13], [13, 9]], { n: 24 });
      k.plate([P(-30, -thick - 6), P(18, -hg - 5), P(18, hg + 5), P(-30, thick + 6)].map(p => p.slice(0, 2)), deep + 3, fit, { c: 6, soft: true });
      pair(() => { const l = run(line([-6, -hg * .8], [40, -hg * .62], 3), arc([40, -hg * .62], [66, -hg * .5], [92, 0], 6), arc([92, 0], [66, hg * .5], [40, hg * .62], 6), line([40, hg * .62], [-6, hg * .8], 3)).map(p => [p[0], p[1]]), o = inset(l, 3.5), lo = 6, Z = x => mix(19, 13.5, clamp(x / 92)); const R = [l.map(p => P(...p, lo)), l.map(p => P(...p, Z(p[0]) - 3)), o.map(p => P(...p, Z(p[0]))), o.map(p => P(mix(p[0], 30, .55), p[1] * .45, Z(p[0]) + 1.5)), o.map(() => P(30, 0, Z(30) + 1.5))]; k.sheet(R, fit, { ring: true, sharp: .8, away: P(30, 0, 4) }); });
      // The back strap: closed over the end of the grip, then narrowing along its back.
      const X1 = g0 + (g1 - g0) * .56, N = 26, wrap = (x, m, e) => { const F2 = D.frame(x), a = max(0, thick * m + e), b = max(0, deep * m + e), lim = x < g0 + 34 ? PI : mix(PI * .62, .34, ease((x - g0 - 34) / (X1 - g0 - 34)) ** .8); return span(N, t => { const q = (t * 2 - 1) * lim; return F2(-a * sign(cos(q)) * abs(cos(q)) ** (2 / 2.2), b * sign(sin(q)) * abs(sin(q)) ** (2 / 2.2)); }); }, xs = [[-7, 0, 0], [-6, .42, 0], [-3, .68, 0], [2, .86, 0], [9, 1, -1], [18, 1, 4], [26, 1, 5.5], [33, 1, 5.5]];
      k.sheet(xs.map(r => wrap(...r)), fit, { sharp: .7, away: D.frame(20)(0, 0) }); { const back = span(16, t => mix(g0 + 32, X1, t)), top = back.map(x => { const e = x > X1 - 12 ? 5.5 * sqrt(max(.05, (X1 - x) / 12)) : 5.5, r = wrap(x, 1, e), i = wrap(x, 1, -3); return [i[0], ...r, i[N]]; }); k.sheet(top, fit, { sharp: .72, away: D.frame((g0 + X1) / 2)(0, 0) }); }
      k.sheet([wrap(33, 1, 5.5), wrap(33, 1, -3)], `${fit}-d`, { away: D.frame(20)(0, 0) });
    }
    if (hilt === 'spur') { const l = run(line([grip - 30, y + thick - 8], [grip + 6, y + thick + 62], 3), arc([grip + 6, y + thick + 62], [grip + 14, y + thick + 14], [grip + 66, y + hg - 6], 8), line([grip + 66, y + hg - 6], [grip + 30, y + hg - 26], 1), line([grip + 30, y + hg - 26], [grip - 30, y + thick - 30], 1)), steel = s.steel === 'damascus' ? 'damascus' : s.steel ?? 'satin'; k.plate(l, 9.5, steel, { c: 2.5 }); }
    /** A guard sawn from thick plate, thinner toward its horns. h: half its outline from the middle of its back to the middle of its front. */
    const sawn = (h, z0, z1, c = 6) => { const far = max(...h.map(p => p[1])), o = [...h.map(([a, b]) => [a, y - b]), ...[...h].reverse().map(([a, b]) => [a, y + b])].filter((p, i, l) => { const q = l[(i + 1) % l.length]; return hypot(p[0] - q[0], p[1] - q[1]) > .5; }); k.plate(o, (x, v) => mix(z0, z1, abs(v - y) / far), fit, { c, fold: z0 === z1 ? undefined : y }); };
    if (hilt === 'cloud') { const h = run(curve([mid - 26, 0], [mid - 40, u(.9)], [mid - 60, u(1.5)], [mid - 4, u(1.75)], 16), curve([mid - 4, u(1.75)], [mid + 30, u(2)], [mid + 84, u(1.75)], [mid + 78, u(1.35)], 12), curve([mid + 78, u(1.35)], [mid + 122, u(1.2)], [mid + 112, u(.72)], [mid + 66, u(.66)], 12), curve([mid + 66, u(.66)], [mid + 40, u(.7)], [mid + 34, u(.45)], [mid + 44, 0], 8)); sawn(h, 32, 32, 7); pair(() => { for (const d of [-1, 1]) for (const [cx, cy, r, w] of [[34, 1.34, 25, 3.4], [74, .96, 14, 2.6]]) { k.tube(span(20, t => { const a = -.6 + t * 4.6, q = r * (1 - .62 * t); return [mid + cx + cos(a) * q, y + d * (u(cy) + sin(a) * q), 32.4]; }), w, fit, { n: 8 }); } }); ferrule(g0 - 1, 9, 2); ferrule(g1 - 8, 9, 2); }
    const flatCut = { block: [[-1.45, 0], [-1.45, .55], [-1.3, .85], [-1.02, 1.3], [-.1, 1.3], [.16, .86], [.42, .5], [.5, 0]], bat: [[-1.1, 0], [-1.1, .62], [-.85, .7], [-.5, 1.5], [-.42, 2.2], [.06, 2.25], [.02, 1.6], [.16, .85], [.55, .5], [.3, .16], [.42, 0]], horn: [[-1.3, 0], [-1.3, .6], [-.95, .74], [-.45, 1.5], [.02, 2.35], [.62, 1.86], [.34, 1.42], [.42, .98], [.78, .56], [.62, .2], [.66, 0]] }[hilt];
    if (flatCut) { const f = gw / max(...flatCut.map(p => p[1])) / 100; sawn(flatCut.map(([a, b]) => [grip + a * 100, b * 100 * f]), deep + 12, hilt === 'block' ? deep - 2 : 20, 6); }
    if (hilt === 'knuckle') {
      const p = l => l.map(([a, b]) => [grip + a * 100, y + b * 100]), out = p([[-6.6, -.5], [-6.98, .28], [-6.62, .72], [-6.2, 1.02], [-5.95, 1.6], [-5.3, 1.85], [-5.05, 2.4], [-4.4, 2.35], [-3.4, 2.7], [-2.5, 2.38], [-1.7, 2.45], [-1.45, 1.9], [-.75, 1.7], [-.5, 1.2], [.1, .95], [.6, .62], [.3, -.2], [.05, -.62], [.14, -1.12], [-.16, -.98], [-.62, -.5]]), hole = p([[-5.9, .5], [-5.75, 1.05], [-5.1, 1.5], [-4.1, 1.95], [-3, 2], [-2, 1.72], [-1.4, 1.15], [-1.2, .5]]);
      k.plate(out, 15, fit, { c: 4.5, holes: [hole] }); k.plate(p([[-.7, -.62], [.12, -.66], [.44, 0], [.5, .56], [-.1, .86], [-.7, .66]]), deep + 7, fit, { c: 7 });
    }
    if (hilt === 'cup') { const N = 40, R = u(1.9), prof = span(10, t => [6 + u(1.12) * sin(t * PI / 2), R * cos(t * PI / 2)]), all = [...prof.map(([a, r]) => [a, max(r, 24)]), ...[...prof].reverse().map(([a, r]) => [a - 5, max(r - 5, 22)])]; k.sheet(all.map(([a, r]) => span(N - 1, (_, i) => P(a, r * cos(i / N * 2 * PI), r * sin(i / N * 2 * PI)))), fit, { ring: true, loop: true, away: P(-4, 0) }); }
    if (hilt === 'wing') sawn([[mid - 26, 0], [mid - 26, thick], [mid - 34, gw], [mid + 8, gw * .82], [mid + 40, hg + 6], [mid + 40, 0]], deep + 4, 16, 6);
  }

  function sword(k, s, key) {
    const D = measure(s, key); blade(k, D);
    if (D.kat) return katana(k, D);
    if (s.hilt !== 'none') guard(k, D);
    if (s.screws) scales(k, D); else if (s.braid) braid(k, D); else leather(k, D);
    pommel(k, D);
  }
  /** One sword, or a matched set laid out as the drawing lays it. art: where to look up the swords of a set. */
  KIT.sword = (s, key = '', art = root.SWORD_ART ?? {}) => {
    if (!s) return null; const k = mesher();
    if (s.set) { let any = false; s.set.forEach((q, i) => { const a = art[q]; if (!a || a.set) return; k.place(i * 200, i * 380); sword(k, a, q); any = true; }); return any ? k.done() : null; }
    if (!(s.open > s.blade && s.blade > 0 && s.width > 0)) return null; sword(k, s, key); return k.done();
  };
})(globalThis);
