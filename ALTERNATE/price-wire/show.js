// The showroom: turns the side views from draw.js into solid 3D models and shows them in a neon corridor.
// Every shape starts as the same outline the page already draws. forms.js says how wide each area is, how its edges are
// finished and what it is made of; relief/ holds the surface detail read off its product photo, which is carved into the
// solid. kit.js and swords.js build a few things from measurements instead. Nothing here knows how a gun works or is
// made: the solids are blank inside, the far side copies the near one, and they exist only on screen.
//
// Units are the drawings' own: hundredths of an inch, y down. The page works without this file (it shows the drawings).
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t);

  /* ---------- thickness ---------- */
  /** Half the thickness of each kind of part, how it is rounded, and how. turn: round like a pipe. */
  const TURN = { Barrel: 2, Suppressor: 2, 'Suppressor adapter': 2, 'Muzzle device': 2, 'Gas tube': 2, Buffer: 2, 'Buffer spring': 2, 'Bolt carrier': 2, 'Threaded barrel': 2, 'Magazine tube': 2, Handguard: 3.4 };
  const HALF = { Handguard: 74, 'Upper receiver': 50, Upper: 50, 'Lower receiver': 48, Lower: 48, Stock: 72, 'Stock or brace': 70, 'Recoil pad': 78, Grip: 56, Magazine: 43, Trigger: 16, 'Charging handle': 46, 'Gas block': 46, Bipod: 34, Sling: 48, Optic: 85, Scope: 110, 'Red dot': 62, 'Weapon light': 55, Chassis: 95, Action: 68, Bolt: 40, 'Shell carrier': 30 };
  const WHOLE = { pistol: 58, rifle: 66, tactical: 66, shotgun: 66 };

  /** All the shape work, in one function that needs nothing from outside, so the same code can run in the background. */
  function geometry() {
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, FACING = [.7, .94];   // how squarely a triangle faces outward, in three groups: see rank
    /** For every pixel inside the outline, how far it is to the outside (and the other way round). Exact, in two passes. */
    function distance(mask, w, h) {
      const INF = 1e12, f = new Float64Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), d = new Float64Array(n), g = new Float64Array(n);
      for (let i = 0; i < f.length; i++) f[i] = mask[i] ? INF : 0;
      const line = (len, get, set) => {
        for (let i = 0; i < len; i++) g[i] = get(i); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
        for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
        k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + g[v[k]]; } for (let q = 0; q < len; q++) set(q, d[q]);
      };
      for (let x = 0; x < w; x++) line(h, y => f[y * w + x], (y, a) => { f[y * w + x] = a; });
      for (let y = 0; y < h; y++) line(w, x => f[y * w + x], (x, a) => { f[y * w + x] = a; });
      const out = new Float32Array(w * h); for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(f[i]); return out;
    }
    /** How wide the shape is around each pixel: the radius of the biggest circle that covers it. Worked out coarsely, which is plenty. */
    function girth(D, w, h, q = Math.max(1, Math.round(Math.max(w, h) / 260))) {
      const cw = Math.ceil(w / q), ch = Math.ceil(h / q), c = new Float32Array(cw * ch), out = new Float32Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { let m = 0; for (let j = y * q; j < Math.min(h, y * q + q); j++) for (let i = x * q; i < Math.min(w, x * q + q); i++) m = Math.max(m, D[j * w + i]); c[y * cw + x] = m / q; }
      const spine = []; for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const v = c[y * cw + x]; if (v <= 0) continue; let top = true; for (let j = -1; j < 2 && top; j++) for (let i = -1; i < 2; i++) { const a = x + i, b = y + j; if (a >= 0 && b >= 0 && a < cw && b < ch && c[b * cw + a] > v + .72) { top = false; break; } } if (top) spine.push([v, x, y]); }
      spine.sort((a, b) => a[0] - b[0]);
      for (const [r, x, y] of spine) { const n = Math.ceil(r); for (let j = Math.max(0, y - n); j <= Math.min(ch - 1, y + n); j++) for (let i = Math.max(0, x - n); i <= Math.min(cw - 1, x + n); i++) if ((i - x) ** 2 + (j - y) ** 2 <= (r + .5) ** 2) out[j * cw + i] = r; }
      return { at: (x, y) => { const a = clamp(x / q - .5, 0, cw - 1.001), b = clamp(y / q - .5, 0, ch - 1.001), i = a | 0, j = b | 0, u = a - i, t = b - j, o = j * cw + i; return q * mix(mix(out[o], out[o + (cw > 1 ? 1 : 0)], u), mix(out[o + (ch > 1 ? cw : 0)], out[o + (ch > 1 ? cw : 0) + (cw > 1 ? 1 : 0)], u), t); } };
    }

    /** Raises an outline into a solid: the height of its surface over the middle plane, at every pixel. half and soft are in pixels, by column. */
    function raise(mask, w, h, half, soft) {
      const D = distance(mask, w, h), G = girth(D, w, h), H = new Float32Array(w * h);
      for (let x = 0; x < w; x++) {
        const T = half(x), S = soft(x);
        for (let y = 0; y < h; y++) {
          if (!mask[y * w + x]) continue; let e = y; while (e < h && mask[e * w + x]) e++;
          const r = (e - y) / 2, mid = (y + e - 1) / 2;
          for (let j = y; j < e; j++) {
            const i = j * w + x, d = D[i] - .5, R = Math.max(G.at(x, j), d + .5);
            if (r <= T) { H[i] = Math.sqrt(Math.max(0, r * r - (j - mid) ** 2)); continue; }        // a pipe or a bar: round
            const t = Math.min(T, R * 1.15), b = Math.min(S, R), k = 1 - clamp(d / b); H[i] = t * (Math.sqrt(1 - k * k) * .93 + .07 * Math.sqrt(clamp(d / Math.max(R, 1))));   // a plate with soft edges, very slightly crowned so light rolls across it
          }
          y = e;
        }
      }
      return { D, H: soften(soften(H, w, h, mask), w, h, mask) };
    }
    /** A small blur that never reads past the outline. */
    function soften(v, w, h, mask) {
      const o = new Float32Array(v.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (mask && !mask[i]) continue; let s = 0, n = 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = x + k, b = y + j; if (a < 0 || b < 0 || a >= w || b >= h) continue; const q = b * w + a, g = (2 - Math.abs(j)) * (2 - Math.abs(k)); if (mask && !mask[q]) { n += g * .5; continue; } s += v[q] * g; n += g; } o[i] = s / n; } return o;
    }

    /** The grid of triangles over a raised outline. Points just outside are pulled onto the edge, so it stays smooth. */
    function sheet(mask, D, H, w, h, step, cover) {
      const outD = distance(mask.map(v => v ? 0 : 1), w, h), S = new Float32Array(w * h); for (let i = 0; i < S.length; i++) S[i] = cover && (mask[i] ? D[i] : outD[i]) <= 1 ? cover[i] / 255 - .5 : mask[i] ? D[i] - .5 : .5 - outD[i];
      const sd = (x, y) => { x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * w + i; return mix(mix(S[o], S[o + 1], u), mix(S[o + w], S[o + w + 1], u), v); };
      const nx = Math.ceil((w - 1) / step) + 1, ny = Math.ceil((h - 1) / step) + 1, id = new Int32Array(nx * ny).fill(-1), pos = [], uv = [], idx = [];
      const inn = (i, j) => sd(i * step, j * step) > 0, vert = (i, j) => {
        const k = j * nx + i; if (id[k] >= 0) return id[k]; let x = Math.min(i * step, w - 1), y = Math.min(j * step, h - 1), s = sd(x, y), z = 0;
        if (s <= 0) for (let n = 0; n < 3 && s < -.25; n++) { const gx = sd(x + 2, y) - sd(x - 2, y), gy = sd(x, y + 2) - sd(x, y - 2), l = Math.hypot(gx, gy) || 1, m = Math.min(-s, step * 1.5); x = clamp(x + gx / l * m, 0, w - 1); y = clamp(y + gy / l * m, 0, h - 1); s = sd(x, y); }
        else if (s < step * .3) { const gx = sd(x + 1.5, y) - sd(x - 1.5, y), gy = sd(x, y + 1.5) - sd(x, y - 1.5), l = Math.hypot(gx, gy) || 1; x = clamp(x - gx / l * s, 0, w - 1); y = clamp(y - gy / l * s, 0, h - 1); }
        else z = H[Math.round(y) * w + Math.round(x)];
        pos.push(x, y, z); uv.push(x / w, y / h); return id[k] = pos.length / 3 - 1;
      };
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const c = [inn(i, j), inn(i + 1, j), inn(i + 1, j + 1), inn(i, j + 1)], n = c[0] + c[1] + c[2] + c[3]; if (!n) continue;
        const a = vert(i, j), b = vert(i + 1, j), e = vert(i + 1, j + 1), d = vert(i, j + 1);
        if (n === 1 && !c[0] && !c[2]) idx.push(a, b, d, b, e, d); else if (c[0] || c[2]) idx.push(a, b, e, a, e, d); else idx.push(a, b, d, b, e, d);
      }
      return { pos, uv, idx };
    }
    /** A round part, turned on its own middle line. power 2 is a circle; more is squarer. */
    function turned(mask, w, h, deep, power, step, level = 0, around = 40) {
      const rows = []; for (let x = 0; x < w; x += step) { let a = 0; while (a < h && !mask[a * w + x]) a++; if (a === h) { rows.push(null); continue; } let b = h - 1; while (!mask[b * w + x]) b--; rows.push([x, (a + b) / 2, (b - a + 1) / 2]); }
      if (level) { const top = rows.map(r => r && r[1] - r[2]), low = rows.map(r => r && r[1] + r[2]), k = Math.ceil(level / step); rows.forEach((r, i) => { if (!r) return; let a = -1e9; for (let j = Math.max(0, i - k); j <= Math.min(rows.length - 1, i + k); j++) if (top[j] != null) a = Math.max(a, top[j]); a = Math.min(a, top[i] + level); rows[i] = [r[0], (a + low[i]) / 2, (low[i] - a) / 2]; }); }   // measured at the bottom of the rail's teeth
      const pos = [], uv = [], nor = [], idx = [], ring = (r, slope) => {
        const at = pos.length / 3, [x, c, R] = r, z = Math.min(R, deep);
        for (let i = 0; i <= around; i++) { const a = i / around * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), e = 2 / power, y = Math.sign(ca) * Math.abs(ca) ** e, q = Math.sign(sa) * Math.abs(sa) ** e;
          pos.push(x, c + R * y, z * q); uv.push(x / w, clamp((c + R * y * .985) / h)); let ny = Math.sign(y) * Math.abs(y) ** (power - 1) / R, nz = Math.sign(q) * Math.abs(q) ** (power - 1) / z; const l = Math.hypot(ny, nz) || 1; ny /= l; nz /= l; const m = Math.hypot(1, slope); nor.push(-slope / m, ny / m, nz / m); }
        return at;
      };
      const cap = (r, way) => { const m = pos.length / 3; pos.push(r[0], r[1], 0); uv.push(r[0] / w, r[1] / h); nor.push(way, 0, 0); const z = Math.min(r[2], deep); for (let i = 0; i <= around; i++) { const a = i / around * Math.PI * 2, e = 2 / power, y = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e, q = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e; pos.push(r[0], r[1] + r[2] * y, z * q); uv.push(-1 - Math.hypot(0, 0), 2 + 0); nor.push(way, 0, 0); } for (let i = 0; i < around; i++) idx.push(m, m + 1 + i, m + 2 + i); return m; };
      const caps = []; let last = null, prev = null;
      rows.forEach((r, i) => {
        if (!r) { if (prev) caps.push(cap(prev, 1)); prev = last = null; return; } if (!prev) caps.push(cap(r, -1));
        if (prev && Math.abs(r[2] - prev[2]) > step * .9) { const a = ring(prev, 0), s = Math.sign(r[2] - prev[2]) * 6, b = ring([prev[0], ...prev.slice(1)], s), c = ring([r[0], ...r.slice(1)], s), d = ring(r, 0); join(last, a); join(b, c); last = d; }
        else { const nx = rows[i + 1] ?? r, pv = prev ?? r, a = ring(r, (nx[2] - pv[2]) / Math.max(1, nx[0] - pv[0])); if (last != null) join(last, a); last = a; }
        prev = r;
      }); if (prev) caps.push(cap(prev, 1));
      function join(a, b) { if (a == null) return; for (let i = 0; i < around; i++) idx.push(a + i, b + i, b + i + 1, a + i, b + i + 1, a + i + 1); }
      return { pos, uv, nor, idx };
    }

    /**
     * One part, from its picture to everything the graphics chip needs. job: { data (RGBA), w, h, pad, px, py, box, half, soft (by column,
     * in pixels), turn, teeth, art, step }. Returns { v: x y z, normal, surface position; idx; tone; bump }, or null for an empty picture.
     */
    function forge({ data: a, w, h, pad, px, py, box, half, soft, turn, teeth, art, step, paint }) {
      let edge = new Float32Array(w * h), any = 0; const mask = new Uint8Array(w * h), cover = new Uint8Array(w * h); for (let i = 0; i < edge.length; i++) { edge[i] = a[i * 4 + 3]; if (edge[i] > 127) any++; } if (!any) return null;
      step = step ?? Math.max(2, Math.round(Math.sqrt(any / 9000)));
      if (!turn && !art) for (let n = 0; n < 2; n++) edge = soften(edge, w, h);   // rounds off the tracing's stair steps
      for (let i = 0; i < cover.length; i++) { cover[i] = edge[i]; mask[i] = edge[i] > 127 ? 1 : 0; }
      let mesh, H = null; if (turn) mesh = turned(mask, w, h, half[w >> 1], turn, Math.max(1, Math.min(4, step)), teeth); else { const r = raise(mask, w, h, x => half[x], x => soft[x]); H = r.H; mesh = sheet(mask, r.D, H, w, h, step, cover); }
      // Tones: spread to the pixels just outside so edges don't pick up black, and a surface direction for every pixel.
      const L = new Float32Array(w * h), grey = i => { a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = L[i] * 255; }; for (let i = 0; i < L.length; i++) L[i] = mask[i] ? (a[i * 4] * .3 + a[i * 4 + 1] * .59 + a[i * 4 + 2] * .11) / 255 : -1;
      for (let n = 0; n < 3; n++) { const was = L.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (was[i] >= 0) continue; for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, y ? i - w : i, y < h - 1 ? i + w : i]) if (was[j] >= 0) { L[i] = was[j]; a.copyWithin(i * 4, j * 4, j * 4 + 3); break; } } }
      for (let i = 0; i < L.length; i++) { if (L[i] < 0) { L[i] = turn ? .05 : .4; grey(i); } a[i * 4 + 3] = 255; }
      if (!art) { const k = soften(soften(L, w, h), w, h); for (let i = 0; i < L.length; i++) { L[i] = L[i] < .12 ? L[i] * .6 + k[i] * .4 : k[i]; grey(i); } }
      const bump = new Uint8Array(w * h * 4), deep = (art ? 1.2 : 2.6) * px, calm = soften(L, w, h), up = (x, y) => { const i = clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1); return (H ? H[i] : 0) + deep * calm[i]; };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const gx = -(up(x + 1, y) - up(x - 1, y)) / 2, gy = -(up(x, y + 1) - up(x, y - 1)) / 2, l = Math.hypot(gx, gy, 1), i = (y * w + x) * 4; bump[i] = (gx / l * .5 + .5) * 255; bump[i + 1] = (gy / l * .5 + .5) * 255; bump[i + 2] = bump[i + 3] = 255; }
      const n = mesh.pos.length / 3, v = new Float32Array(n * 8); for (let i = 0; i < n; i++) { v[i * 8] = (mesh.pos[i * 3] - pad) / px + box[0]; v[i * 8 + 1] = (mesh.pos[i * 3 + 1] - pad) / py + box[1]; v[i * 8 + 2] = mesh.pos[i * 3 + 2] / px; v[i * 8 + 3] = mesh.nor?.[i * 3] ?? 0; v[i * 8 + 4] = mesh.nor?.[i * 3 + 1] ?? 0; v[i * 8 + 5] = mesh.nor?.[i * 3 + 2] ?? 1; v[i * 8 + 6] = mesh.uv[i * 2]; v[i * 8 + 7] = mesh.uv[i * 2 + 1]; }
      if (paint) for (let i = 0; i < w * h; i++) { const l = a[i * 4] / 255, s = Math.pow(Math.max(l, .03) / .4, 1.1); for (let c = 0; c < 3; c++) a[i * 4 + c] = clamp(Math.sqrt(paint[c] * s)) * 255; a[i * 4 + 3] = l < .1 ? 120 : 255; bump[i * 4 + 2] = paint[3] * 255; bump[i * 4 + 3] = paint[4] * 255; }
      return { v, idx: new Uint32Array(mesh.idx), tone: a, bump, w, h };
    }

    /** A blur by three running averages: quick at any size. */
    function blur(v, w, h, r) {
      let a = v; r = Math.max(1, Math.round(r));
      for (let n = 0; n < 2; n++) for (const [len, rows, sx, sy] of [[w, h, 1, w], [h, w, w, 1]]) { const o = new Float32Array(a.length); for (let j = 0; j < rows; j++) { let s = 0; const at = i => a[j * sy + clamp(i, 0, len - 1) * sx]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < len; i++) { o[j * sy + i * sx] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } } a = o; }
      return a;
    }
    /** The pixels inside a polygon, as [first, last) runs on each row. */
    function within(p, w, h, each) {
      const n = p.length / 2; let lo = h, hi = 0; for (let i = 0; i < n; i++) { lo = Math.min(lo, p[i * 2 + 1]); hi = Math.max(hi, p[i * 2 + 1]); }
      for (let y = Math.max(0, Math.floor(lo)); y < Math.min(h, Math.ceil(hi) + 1); y++) { const c = [], q = y + .5; for (let i = 0; i < n; i++) { const j = (i + 1) % n, [x1, y1, x2, y2] = [p[i * 2], p[i * 2 + 1], p[j * 2], p[j * 2 + 1]]; if ((y1 <= q) !== (y2 <= q)) c.push(x1 + (q - y1) / (y2 - y1) * (x2 - x1)); } c.sort((a, b) => a - b); for (let i = 0; i + 1 < c.length; i += 2) for (let x = Math.max(0, Math.ceil(c[i] - .5)); x < Math.min(w, c[i + 1] - .5); x++) each(y * w + x, x, y); }
    }
    /**
     * One item, from its outline, its regions and its surface map. job: { data (RGBA outline), tone, rise (a byte per pixel), w, h, pad, px, py, box,
     * regions, finish, step }. Every region is a solid of its own width; together they are the item, and the relief is cut into that.
     */
    function carve({ data, tone, rise, w, h, pad, px, py, box, regions, finish, step, words, flip, carved }) {
      const n = w * h, mask = new Uint8Array(n), cover = new Uint8Array(n); let any = 0; const gap = i => { if (rise[i] >= 6) return false; let c = 0; for (const y of [-w, 0, w]) for (let x = -1; x < 2; x++) if (rise[i + y + x] < 6) c++; return c > 4; }, level = i => { if (rise[i] >= 6) return rise[i]; let s = 0, c = 0; for (const y of [-w, 0, w]) for (let x = -1; x < 2; x++) if (rise[i + y + x] >= 6) { s += rise[i + y + x]; c++; } return c ? s / c : 128; };   // a real opening, not a speck left by the picture's compression
      for (let i = 0; i < n; i++) { cover[i] = gap(i) ? 0 : data[i * 4 + 3]; if (cover[i] > 127) { mask[i] = 1; any++; } } if (!any) return null;
      step = step ?? clamp(Math.sqrt(any / 42000), 1.6, 5); const Z = new Float32Array(n), own = new Uint8Array(n), X = x => (x - box[0]) * px + pad, Y = y => (y - box[1]) * py + pad;
      const D = distance(mask, w, h), polys = regions.map(({ p: q }) => (q.length === 4 ? [q[0], q[1], q[2], q[1], q[2], q[3], q[0], q[3]] : q).map((v, i) => i % 2 ? Y(v) : X(v)));
      let still = null, off = null; const calm = () => { if (!still) { const m = Uint8Array.from(blur(Float32Array.from(mask), w, h, 4 * px), (v, i) => mask[i] && v > .5 ? 1 : 0); still = distance(m, w, h); off = distance(m.map(v => 1 - v), w, h); } return still; };   // the outline without its small teeth: grips round off evenly
      const whose = new Uint8Array(n); regions.forEach((r, k) => { if (r.cut == null) within(polys[k], w, h, i => { if (mask[i]) whose[i] = k + 1; }); }); const stray = new Uint8Array(n);
      { let q = []; for (let i = 0; i < n; i++) if (whose[i]) { const x = i % w; if ((x && mask[i - 1] && !whose[i - 1]) || (x < w - 1 && mask[i + 1] && !whose[i + 1]) || (i >= w && mask[i - w] && !whose[i - w]) || (i < n - w && mask[i + w] && !whose[i + w])) q.push(i); }
        while (q.length) { const next = []; for (const i of q) { const x = i % w; for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < n - w ? i + w : i]) if (mask[j] && !whose[j]) { whose[j] = stray[j] = whose[i]; next.push(j); } } q = next; } }
      regions.forEach((r, k) => {
        const poly = polys[k]; let x0 = w, x1 = 0, y0 = h, y1 = 0; const each = f => { within(poly, w, h, f); for (let i = 0; i < n; i++) if (stray[i] === k + 1) f(i, i % w, i / w | 0); };
        each((i, x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }); if (x1 < x0) return; x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
        const cw = x1 - x0 + 1, ch = y1 - y0 + 1, m = new Uint8Array(cw * ch); each((i, x, y) => { if (mask[i]) m[(y - y0) * cw + x - x0] = 1; });
        const [t0, t1] = Array.isArray(r.t) ? r.t : [r.t, r.t], T = x => mix(t0, t1, clamp((x + .5) / cw)) * px, put = (i, x, z) => { const o = (y0 + (i / cw | 0)) * w + x0 + x; if (r.cut != null) { if (m[i]) { Z[o] = Math.min(Z[o], z); own[o] = k + 1; } } else if (z > Z[o]) { Z[o] = z; own[o] = k + 1; } };
        if (r.as === 'blade') {   // ground steel: full thickness at the back, falling to nothing along each cutting edge
          const E = r.edges.map(e => ({ q: e.p.map((v, i) => i % 2 ? Y(v) : X(v)), g: e.g * px, b: (e.b ?? 3) * px }));
          for (let i = 0; i < m.length; i++) { if (!m[i]) continue; const x = i % cw, H = T(x), cx = x0 + x + .5, cy = y0 + (i / cw | 0) + .5; let z = H; for (const { q, g, b } of E) { let d = 1e9; for (let j = 0; j + 3 < q.length; j += 2) { const ax = q[j], ay = q[j + 1], vx = q[j + 2] - ax, vy = q[j + 3] - ay, t = clamp(((cx - ax) * vx + (cy - ay) * vy) / (vx * vx + vy * vy || 1)); d = Math.min(d, Math.hypot(cx - ax - t * vx, cy - ay - t * vy)); } const at = v => H * (.10 + .90 * clamp(v / g)); z = Math.min(z, d < b ? at(b) * (.12 + .88 * d / b) : at(d)); } put(i, x, z); }
          return;
        }
        if (r.as === 'round') { for (let x = 0; x < cw; x++) for (let y = 0; y < ch; y++) { if (!m[y * cw + x]) continue; let e = y; while (e < ch && m[e * cw + x]) e++; const R = (e - y) / 2, mid = (y + e - 1) / 2, H = r.t == null ? R : T(x), s = r.e ?? 2; for (let j = y; j < e; j++) put(j * cw + x, x, H * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(j - mid) / R, s)), 1 / s)); y = e; } return; }
        const d = distance(m, cw, ch), soft = r.as === 'soft', rim = soft ? Float32Array.from(d, (v, i) => { if (!m[i]) return 0; const j = (y0 + (i / cw | 0)) * w + x0 + i % cw; return Math.min(Math.max(calm()[j], D[j] * .5), 1e5); }) : null, G = soft ? girth(Float32Array.from(d, (v, i) => m[i] && calm()[(y0 + (i / cw | 0)) * w + x0 + i % cw] ? v : m[i] && off[(y0 + (i / cw | 0)) * w + x0 + i % cw] > 9 * px ? v : 0), cw, ch) : null, b = (r.e ?? 5) * px;
        for (let i = 0; i < d.length; i++) { if (!m[i]) continue; const x = i % cw, H = T(x), c = d[i] - .5; if (G) { const j = (y0 + (i / cw | 0)) * w + x0 + x; if (!still[j] && off[j] <= 9 * px) { put(i, x, H * .3 * clamp(1 - off[j] / (9 * px))); continue; } const R = Math.max(2, G.at(x, i / cw | 0)), u = 1 - clamp((rim[i] - .5) / R), q = 1 - clamp(d[i] / (22 * px)); put(i, x, H * Math.pow(1 - Math.pow(u, r.e), 1 / r.e) - (rim[i] > d[i] + 1 ? 9 * px * q * q : 0)); } else { const k = 1 - clamp(c / b); put(i, x, H - b + b * Math.sqrt(1 - k * k)); } }
      });
      // Anything no region names keeps the width around it, so nothing is left paper thin.
      for (let i = 0; i < n; i++) if (mask[i] && !own[i]) Z[i] = 6 * px;
      const at = i => regions[own[i] - 1] ?? regions[0], base = Z.slice(), near = blur(base, w, h, 5 * px), far = blur(base, w, h, 22 * px), out = new Uint8Array(n * 4), bump = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) if (mask[i]) Z[i] += (level(i) / 255 - .5) * 2 * (at(i).up ?? 2) * px * clamp((D[i] - 1) / (4 * px));
      // Right at the outline a steep curve jumps from pixel to pixel; evened out there, the side wall gets a clean top edge.
      { const lip = 7 * px, sum = blur(Z, w, h, 3 * px), all = blur(Float32Array.from(mask), w, h, 3 * px); for (let i = 0; i < n; i++) if (mask[i] && D[i] < lip) { const k = clamp((D[i] - 1.5) / (lip - 1.5)); Z[i] = mix(sum[i] / Math.max(all[i], .05), Z[i], k * k * (3 - 2 * k)); } }
      const cut = blur(Z, w, h, 2.2 * px);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, f = finish[at(i).m] ?? finish.alloy, z = (a, b) => { const j = clamp(b, 0, h - 1) * w + clamp(a, 0, w - 1); return mask[j] ? Z[j] : Z[i]; }, gx = clamp(-(z(x + 1, y) - z(x - 1, y)) / 2, -3, 3), gy = clamp(-(z(x, y + 1) - z(x, y - 1)) / 2, -3, 3), l = Math.hypot(gx, gy, 1);
        const v = tone[i] / 255, proud = clamp((Z[i] - cut[i]) / (1.5 * px) - .12) * clamp(D[i] / 2), s = Math.pow(v / .42, f[5] ?? 1.5) * (1 + 1.5 * proud), o = clamp(1 - Math.max(0, cut[i] - Z[i]) / (2.6 * px)) * (carved ? clamp(carved.open[i] / 255, .2, 1) : clamp(1 - Math.max(0, near[i] - base[i]) / (34 * px) - Math.max(0, far[i] - base[i]) / (120 * px), .25, 1));
        for (let c = 0; c < 3; c++) out[i * 4 + c] = clamp(Math.sqrt(f[c] * s)) * 255; out[i * 4 + 3] = clamp(.25 + .75 * o) * 255;
        bump[i * 4] = (gx / l * .5 + .5) * 255; bump[i * 4 + 1] = (gy / l * .5 + .5) * 255; bump[i * 4 + 2] = clamp(f[3] + (.42 - v) * .35 - .16 * proud, .08, 1) * 255; bump[i * 4 + 3] = f[4] * 255;
      }
      const mesh = hull(mask, D, Z, w, h, step, cover), c = mesh.pos.length / 3, v = new Float32Array(c * 8);
      for (let i = 0; i < c; i++) { v[i * 8] = (mesh.pos[i * 3] - pad) / px + box[0]; v[i * 8 + 1] = (mesh.pos[i * 3 + 1] - pad) / py + box[1]; v[i * 8 + 2] = mesh.pos[i * 3 + 2] / px; for (let k = 0; k < 3; k++) v[i * 8 + 3 + k] = mesh.nor[i * 3 + k]; v[i * 8 + 6] = mesh.uv[i * 2]; v[i * 8 + 7] = mesh.uv[i * 2 + 1]; }
      return { v, idx: new Uint32Array(mesh.idx), tone: out, bump, w, h };
    }
    /* ---------- solids from clean outlines: the guns in the game ---------- */
    /**
     * Cuts loops into upright slices inside which nothing crosses. sets: lists of loops, a loop being a list of edges [x0, y0, x1, y1, normal at its start x, y, at its end x, y].
     * keep is asked, for the winding number of every set, whether a place belongs to the result. cuts: places where every slice has to end. Returns the slices: { a, b: from and to, t, u: the edges above and below }.
     */
    function slices(sets, keep, cuts = []) {
      const E = []; sets.forEach((loops, s) => { for (const l of loops) for (const e of l) if (Math.abs(e[0] - e[2]) > 1e-5) { const f = e[0] < e[2]; E.push({ e, s, w: f ? 1 : -1, x0: f ? e[0] : e[2], x1: f ? e[2] : e[0], k: (e[3] - e[1]) / (e[2] - e[0]), y: e[1] - e[0] * (e[3] - e[1]) / (e[2] - e[0]) }); } }); E.sort((a, b) => a.x0 - b.x0); const X = [];
      for (let i = 0; i < E.length; i++) { const a = E[i]; X.push(a.x0, a.x1); for (let j = i + 1; j < E.length && E[j].x0 < a.x1; j++) { const b = E[j], d = a.k - b.k; if (Math.abs(d) < 1e-9) continue; const x = (b.y - a.y) / d; if (x > b.x0 && x < Math.min(a.x1, b.x1)) X.push(x); } }
      X.sort((a, b) => a - b); const lo = X[0], hi = X.at(-1), xs = (cuts.length ? [...X, ...cuts.filter(c => c > lo + .01 && c < hi - .01)].sort((a, b) => a - b) : X).filter((x, i, l) => !i || x - l[i - 1] > 1e-4), hard = new Set(cuts), out = [], W = new Int16Array(sets.length); let live = [], next = 0, open = [];
      for (let i = 0; i + 1 < xs.length; i++) {
        const a = xs[i], b = xs[i + 1], m = (a + b) / 2; while (next < E.length && E[next].x0 < m) live.push(E[next++]); live = live.filter(e => e.x1 > m); for (const e of live) e.at = e.y + e.k * m; live.sort((p, q) => p.at - q.at || p.w - q.w); W.fill(0); let on = false, t = null; const now = [];
        for (let j = 0; j < live.length; j++) { const e = live[j]; W[e.s] += e.w; const k = keep(W); if (k === on) continue; if (k) t = e; else if (e.at - t.at > 1e-4) { const was = hard.has(a) ? null : open.find(s => s.b === a && s.t === t && s.u === e); if (was) { was.b = b; now.push(was); } else { const s = { a, b, t, u: e }; out.push(s); now.push(s); } } on = k; } open = now;
      }
      return out;
    }
    const yOf = (e, x) => e.y + e.k * x, nOf = (e, x) => { const q = e.e, t = clamp((x - q[0]) / (q[2] - q[0])); let a = mix(q[4], q[6], t), b = mix(q[5], q[7], t); const l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
    /** A gun's regions with the changes its solid needs (re, from solids.js: { number: what is different }; a number past the last is a new one). The page's own model never sees them. */
    const redone = (list, re) => { if (!re) return list; const o = [...list]; for (const i in re) { const q = o[i] = { ...o[i], ...re[i] }; if (re[i].ring) q.p = ring(...re[i].ring); else if (re[i].oval) q.p = oval(...re[i].oval); } return o; };
    /** A ring: middle, radius, how many corners. A slot with round ends, from its box. */
    const ring = (x, y, r, n) => Array.from({ length: n * 2 }, (_, i) => { const a = ((i >> 1) + (n === 6 ? .5 : 0)) / n * 2 * Math.PI; return Math.round((i % 2 ? y + r * Math.sin(a) : x + r * Math.cos(a)) * 50) / 50; });
    const oval = (x0, y0, x1, y1) => { const r = (y1 - y0) / 2, n = r < 5 ? 7 : 12, o = []; for (const [x, s] of [[x1 - r, -.5], [x0 + r, .5]]) for (let i = 0; i <= n; i++) { const t = Math.PI * (i / n + s); if (i === n && x1 - x0 < 2 * r + .1) break; o.push(x + r * Math.cos(t), y0 + r + r * Math.sin(t)); } return o.map(v => Math.round(v * 50) / 50); };
    /** Loops of plain points as loops of edges, all with the inside on the same hand (holes the other way round). Short steps of an arc share their normals, real corners don't. */
    function rings(loops, sign = 0) {
      return loops.map(p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return sign && Math.sign(s) !== sign ? [...p].reverse() : p; }).filter(p => p.length > 2).map(p => {
        const n = p.length, d = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l]; }), at = i => { const a = d[(i - 1 + n) % n], b = d[i], c = a[0] * b[0] + a[1] * b[1]; return c > .985 || (c > .83 && a[2] < 34 && b[2] < 34) ? [a[0] + b[0], a[1] + b[1]] : null; };
        return p.map((a, i) => { const b = p[(i + 1) % n], u = at(i) ?? d[i], v = at((i + 1) % n) ?? d[i]; return [a[0], a[1], b[0], b[1], u[0], u[1], v[0], v[1]]; });
      });
    }
    /** The edge of what slices() found, as loops again. */
    function rim(S) {
      const P = new Map(), key = (x, y) => Math.round(x * 50) * 1048576 + Math.round(y * 50), put = (a, b, c, d, n, m) => { if (key(a, b) === key(c, d)) return; const k = key(a, b), e = [a, b, c, d, n[0], n[1], m[0], m[1]]; if (P.has(k)) P.get(k).push(e); else P.set(k, [e]); }, at = new Map(), side = (x, s) => { if (!at.has(x)) at.set(x, [[], []]); return at.get(x)[s]; };
      for (const { a, b, t, u } of S) { put(a, yOf(t, a), b, yOf(t, b), nOf(t, a), nOf(t, b)); put(b, yOf(u, b), a, yOf(u, a), nOf(u, b), nOf(u, a)); side(a, 1).push([yOf(t, a), yOf(u, a)]); side(b, 0).push([yOf(t, b), yOf(u, b)]); }
      for (const [x, [L, R]] of at) { const y = [...new Set([...L, ...R].flat())].sort((a, b) => a - b); for (let i = 0; i + 1 < y.length; i++) { const m = (y[i] + y[i + 1]) / 2, l = L.some(s => m > s[0] && m < s[1]), r = R.some(s => m > s[0] && m < s[1]); if (l && !r) put(x, y[i], x, y[i + 1], [1, 0], [1, 0]); else if (r && !l) put(x, y[i + 1], x, y[i], [-1, 0], [-1, 0]); } }
      const out = []; for (const [k, l] of P) while (l.length) {
        const loop = []; let e = l.pop(); const from = k; for (let n = 0; e && n < 1e5; n++) { loop.push(e); const to = key(e[2], e[3]); if (to === from) break; const c = P.get(to); if (!c?.length) { e = null; break; } let best = c.length - 1; if (c.length > 1) { const a = Math.atan2(e[3] - e[1], e[2] - e[0]); let most = -9; c.forEach((q, i) => { let t = Math.atan2(q[3] - q[1], q[2] - q[0]) - a; while (t <= -Math.PI) t += 2 * Math.PI; while (t > Math.PI) t -= 2 * Math.PI; if (t > most) { most = t; best = i; } }); } e = c.splice(best, 1)[0]; }
        if (loop.length < 3) continue; const o = [];   // pieces of one straight edge are one edge again
        for (const q of loop) { const p = o.at(-1), a = p && [p[2] - p[0], p[3] - p[1]], b = [q[2] - q[0], q[3] - q[1]]; if (p && Math.abs(a[0] * b[1] - a[1] * b[0]) < .004 * Math.hypot(...a) * Math.hypot(...b) && a[0] * b[0] + a[1] * b[1] > 0) { p[2] = q[2]; p[3] = q[3]; p[6] = q[6]; p[7] = q[7]; } else o.push([...q]); } if (o.length > 2) out.push(o);
      }
      return out;
    }
    /** The same loops drawn in by d. Where the outline turns inward the gap is closed; at every other corner the line runs back through the old corner, so whatever has shrunk to nothing winds the wrong way round and drops out. */
    function inset(loops, d) {
      if (!d) return loops; const raw = loops.map(l => {
        const n = l.length, o = l.map(e => { const L = Math.hypot(e[2] - e[0], e[3] - e[1]) || 1, x = -(e[3] - e[1]) / L * d, y = (e[2] - e[0]) / L * d; return [e[0] + x, e[1] + y, e[2] + x, e[3] + y, ...e.slice(4)]; }), out = [];
        for (let i = 0; i < n; i++) { const a = o[i], b = o[(i + 1) % n], ux = a[2] - a[0], uy = a[3] - a[1], vx = b[2] - b[0], vy = b[3] - b[1], c = ux * vy - uy * vx, k = c / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1), fore = ux * vx + uy * vy > 0; if (Math.abs(k) < .02 && fore) { const x = (a[2] + b[0]) / 2, y = (a[3] + b[1]) / 2; a[2] = b[0] = x; a[3] = b[1] = y; } else if (k > 0) { const e = l[i]; a.bend = [[a[2], a[3], e[2], e[3], a[6], a[7], a[6], a[7]], [e[2], e[3], b[0], b[1], b[4], b[5], b[4], b[5]]]; } else if (fore && k > -.87) { const t = ((b[0] - a[0]) * vy - (b[1] - a[1]) * vx) / c, x = a[0] + ux * t, y = a[1] + uy * t; a[2] = b[0] = x; a[3] = b[1] = y; } else { const m = [a[6] + b[4], a[7] + b[5]], q = Math.hypot(...m) || 1, e = l[i], x = e[2] - m[0] / q * d, y = e[3] - m[1] / q * d; a.bend = [[a[2], a[3], x, y, a[6], a[7], m[0] / q, m[1] / q], [x, y, b[0], b[1], m[0] / q, m[1] / q, b[4], b[5]]]; } }
        for (const e of o) { out.push(e); if (e.bend) out.push(...e.bend); } return out;
      });
      return rim(slices([raw], w => w[0] > 0));
    }

    const boxed = p => p.length === 4 ? [[p[0], p[1]], [p[2], p[1]], [p[2], p[3]], [p[0], p[3]]] : Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]);
    /** A shape cut into as few convex pieces as will do, all going round the same way as slices() has them: ears first, then every cut that wasn't needed is taken out again. */
    function pieces(p) {
      const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }); const l = (s < 0 ? [...p].reverse() : [...p]).filter((a, i, q) => Math.hypot(a[0] - q[(i + 1) % q.length][0], a[1] - q[(i + 1) % q.length][1]) > 1e-3), all = []; let parts = [];
      const round = q => q.every((b, i) => turn(q[(i - 1 + q.length) % q.length], b, q[(i + 1) % q.length]) > -1e-6); if (l.length < 3) return []; if (round(l)) return [l];
      while (l.length > 3) { const n = l.length; let i = l.findIndex((b, i) => { const a = l[(i - 1 + n) % n], c = l[(i + 1) % n]; return turn(a, b, c) > 1e-9 && !l.some(v => v !== a && v !== b && v !== c && turn(a, b, v) >= -1e-9 && turn(b, c, v) >= -1e-9 && turn(c, a, v) >= -1e-9); }); if (i < 0) i = l.findIndex((b, i) => Math.abs(turn(l[(i - 1 + n) % n], b, l[(i + 1) % n])) < 1e-6); if (i < 0) break; parts.push([l[(i - 1 + n) % n], l[i], l[(i + 1) % n]]); l.splice(i, 1); }
      parts.push(l); parts = parts.filter(q => Math.abs(turn(...q)) > 1e-9);
      for (let again = true; again;) { again = false; out: for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { const a = parts[i], b = parts[j]; for (let u = 0; u < a.length; u++) { const v = b.indexOf(a[u]); if (v < 0 || b[(v - 1 + b.length) % b.length] !== a[(u + 1) % a.length]) continue; const q = [...a.slice(u + 1), ...a.slice(0, u + 1)], w = Array.from({ length: b.length - 2 }, (_, k) => b[(v + 1 + k) % b.length]), one = [...q, ...w]; if (!round(one)) continue; parts[i] = one; parts.splice(j, 1); again = true; break out; } } }
      return parts;
    }
    /**
     * One item as true solids: its clean outline (loops, holes the other way round) cut with every region of its description. Walls and edges come out as
     * straight and as round as the numbers say, whatever the size of the picture. skip: regions that a modeled part takes the place of.
     * left: what the gun's left side does without (no: regions, bare: more cuts, { p, m }, numbered after the regions). Both sides are made in one go: most of it is the same.
     * Returns triangles: { p: 3 corners of [x, y, z, normal, where in the picture x, y], r: which region, plain: no picture, just its finish, worn: an edge, on: the sides that have it, 1 right, 2 left, 3 both }.
     */
    function solids(loops, regions, skip = [], left = null) {
      const out = rings(loops), whole = left ? 3 : 1; let tris = [], on = whole;
      const quad = (r, a, b, c, d, plain = false, worn = false) => { tris.push({ p: [a, b, c], r, plain, worn, on }, { p: [a, c, d], r, plain, worn, on }); };
      // What no region covers takes after its nearest neighbor.
      const all = [...regions, ...(left?.bare ?? []).map(b => ({ ...b, t: 999, cut: 1, bare: 1 }))].map((r, k) => ({ ...r, k, on: k >= regions.length ? 2 : left?.no.includes(k) ? 1 : whole })), solid = all.filter(r => r.cut == null), bare = slices([out, ...solid.map(r => rings([boxed(r.p)], 1))], w => { if (w[0] <= 0) return false; for (let i = 1; i < w.length; i++) if (w[i] > 0) return false; return true; }), more = rim(bare).filter(l => { let a = 0; for (const e of l) a += e[0] * e[3] - e[2] * e[1]; const x = l.map(e => e[0]), y = l.map(e => e[1]); return a > 90 && Math.min(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) > 5; });
      const spare = more.map(l => { const x = l.reduce((s, e) => s + e[0], 0) / l.length, y = l.reduce((s, e) => s + e[1], 0) / l.length; let best = solid[0], d = Infinity; for (const r of solid) { const q = boxed(r.p); for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], vx = b[0] - a[0], vy = b[1] - a[1], t = clamp(((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)), n = Math.hypot(x - a[0] - t * vx, y - a[1] - t * vy); if (n < d) { d = n; best = r; } } } return { ...best, on: whole, own: l, as: 'flat', t: (Array.isArray(best.t) ? best.t[0] : best.t ?? 30) * .9, e: Math.min(best.e ?? 4, 4) }; });
      // Thin plates that were only there to fill a coarse picture up to its outline: beside a tube, or inside a thicker plate of the same shape.
      const box = r => { const q = boxed(r.p), x = q.map(v => v[0]), y = q.map(v => v[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; }, wide = r => Array.isArray(r.t) ? Math.max(...r.t) : r.t ?? 1e3, fin = r => r.cut == null && (r.as ?? 'flat') === 'flat' && solid.some(q => q !== r && wide(q) > wide(r) && (String(q.p) === String(r.p) || (wide(r) <= 8 && q.as === 'round' && box(q).every((v, i) => Math.abs(v - box(r)[i]) < 16))));
      // A stock described in lengths is one piece: one outline, and a width that flows from each length into the next.
      const long = solid.filter(r => !fin(r) && !skip.includes(r.k) && (r.as ?? 'flat') === 'flat' && r.e >= 30); if (long.some(r => r.on !== whole)) return [...solids(loops, regions, skip), ...solids(loops, [...regions, ...left.bare.map(b => ({ ...b, t: 999, cut: 1, bare: 1 }))], [...skip, ...left.no]).map(t => ({ ...t, on: 2 }))];   // a length of the stock that only one side has: two stocks
      const stock = long.length > 1 && long.every(r => r.m === long[0].m) ? (() => {
        const S = slices([out, ...long.map(r => rings([boxed(r.p)], 1))], w => { if (w[0] <= 0) return false; for (let i = 1; i < w.length; i++) if (w[i] > 0) return true; return false; }), at = long.map(r => { const b = box(r), q = slices([out, rings([boxed(r.p)], 1)], w => w[0] > 0 && w[1] > 0); return { a: Math.min(...q.map(s => s.a)), b: Math.max(...q.map(s => s.b)), t: Array.isArray(r.t) ? r.t : [r.t, r.t] }; }), raw = x => { let t = 0; for (const o of at) if (x >= o.a - 1 && x <= o.b + 1) t = Math.max(t, mix(...o.t, clamp((x - o.a) / Math.max(1, o.b - o.a)))); return t; }, a = Math.min(...at.map(o => o.a)), b = Math.max(...at.map(o => o.b)), T = []; for (let x = a; x <= b + 30; x += 30) { let s = 0, n = 0; for (let j = -9; j <= 9; j++) { const v = raw(clamp(x + j * 10, a, b)), w = 1 - Math.abs(j) / 10; if (v) { s += v * w; n += w; } } T.push(n ? s / n : 40); }
        const at2 = T.map((_, i) => a + i * 30); return { S, cuts: at2, r: { ...long[0], e: Math.min(...long.map(r => r.e)), t: Math.max(...long.map(wide)) }, T: x => { const i = clamp((x - a) / 30, 0, T.length - 1.001), k = i | 0; return mix(T[k], T[k + 1] ?? T[k], i - k); } };
      })() : null;
      // An opening right through a turned part: the part is turned whole, and the opening cut through it. Else it would come out as a bar above and a bar below, each round in itself.
      const spanOf = l => { const x = l.map(v => v[0]), y = l.map(v => v[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; }, holes = loops.slice(1).map(l => ({ l, at: spanOf(l) })), through = r => { if (r.as !== 'round' || r.cut != null || r.own) return []; const b = spanOf(boxed(r.p)); return holes.filter(h => h.at[0] > b[0] && h.at[1] > b[1] && h.at[2] < b[2] && h.at[3] < b[3]).map(h => h.l); };
      const shapes = [...spare, ...all].filter(r => r.own || (!skip.includes(r.k) && !fin(r) && !(stock && long.includes(r) && r !== long[0]))).map(r => { const own = stock && r === long[0] ? stock : null, slots = through(r), S = own ? own.S : r.own ? slices([[r.own]], w => w[0] > 0) : slices([slots.length ? rings(loops.filter(l => !slots.includes(l))) : out, rings([boxed(r.p)], 1)], w => w[0] > 0 && w[1] > 0); return { r: own?.r ?? r, slots, T: own?.T, cuts: own?.cuts ?? [], S, at: S.length ? [Math.min(...S.map(s => s.a)), Math.min(...S.map(s => Math.min(yOf(s.t, s.a), yOf(s.t, s.b)))), Math.max(...S.map(s => s.b)), Math.max(...S.map(s => Math.max(yOf(s.u, s.a), yOf(s.u, s.b))))] : null }; }).filter(o => o.S.length);
      // Two regions that end at the same line or have the same width would flicker where they overlap: the thinner one gives way by a hair, for every one it lies in.
      const lifts = shapes.map((o, me) => o.r.cut != null ? 0 : shapes.reduce((n, q, i) => n + (i !== me && q.r.cut == null && q.at[0] < o.at[2] && q.at[2] > o.at[0] && q.at[1] < o.at[3] && q.at[3] > o.at[1] && (wide(q.r) > wide(o.r) || (wide(q.r) === wide(o.r) && i < me)) ? .12 : 0), 0));
      // Two materials that still end in the same plane: the narrower one is the strip or inlay, and lies on top.
      const meet = (a, b) => a.at[0] < b.at[2] && a.at[2] > b.at[0] && a.at[1] < b.at[3] && a.at[3] > b.at[1], order = shapes.map((_, i) => i).filter(i => shapes[i].r.cut == null).sort((i, j) => wide(shapes[j].r) - wide(shapes[i].r) || i - j);
      order.forEach((i, n) => { while (order.slice(0, n).some(j => shapes[j].r.m !== shapes[i].r.m && Math.abs(lifts[i] - lifts[j]) < .02 && meet(shapes[i], shapes[j]))) lifts[i] -= .04; });
      // Two tubes in one outline, such as a steel band round a wooden forend, share their top and bottom line: there the thinner one gives way too.
      const tube = o => o.r.as === 'round' && o.r.cut == null && o.r.t != null, slim = shapes.map((o, me) => tube(o) ? shapes.filter((q, i) => i !== me && tube(q) && meet(q, o) && (wide(q.r) > wide(o.r) || (wide(q.r) === wide(o.r) && i < me))).length * .12 : 0);
      const covers = shapes.map(cover);
      for (const [me, { r, S, slots, T: flow, cuts, at: [x0, y0, x1, y1] }] of shapes.entries()) {
        const from = tris.length; on = r.on;
        const [t0, t1] = Array.isArray(r.t) ? r.t : [r.t, r.t];
        const lift = lifts[me];
        const T = x => (flow ? flow(x) : mix(t0, t1, clamp((x - x0) / Math.max(1, x1 - x0)))) - lift, k = r.k, soft = r.as === 'soft';
        if (r.as === 'groove') { const e = boxed(r.p); if (S.length) { cutOut(S, r, T, k); ground(S, r, T, k, e); } continue; }
        if (r.cut != null) { cutOut(S, r, T, k); if (r.as !== 'round') continue; }
        if (r.as === 'blade') { ground(S, r, T, k); bury(me, from); continue; }
        if (r.as === 'lathe') { lathe(r, k); continue; }
        if (r.as === 'round') { barrel(S, r, T, k, slim[me]); for (const l of slots) cutOut(slices([rings([l], 1)], w => w[0] > 0), { p: l.flat(), t: 1, m: 'rubber' }, T, k); bury(me, from); continue; }
        /* a plate or a grip: a wall, then an edge in a few turns, then the face */
        let ring = inset(rim(S), lift), high = r.e ?? 5; const fat = soft || high > 9; if (!ring.length) continue; if (fat) ring = smoothed(ring, soft ? 16 : Math.min(16, high * .4), cuts);
        const H = Math.min(t0, t1), n = soft ? 8 : high > 24 ? 6 : high > 9 ? 4 : 2, R = soft ? deepest(ring) : Math.min(high, H * .98), s = soft ? r.e : 2, P = []; for (let i = 0; i <= n; i++) { const q = i / n * Math.PI / 2, c = Math.max(0, Math.cos(q)) ** (2 / s), z = Math.sin(q) ** (2 / s), a = c ** (s - 1) / R, b = z ** (s - 1) / (soft ? H : R), l = Math.hypot(a, b) || 1; P.push({ d: R * (1 - c), z, n: a / l, f: b / l }); }
        const zAt = (i, x) => soft ? T(x) * P[i].z : T(x) - R + R * P[i].z;
        if (!soft) for (const l of ring) for (const e of l) { const w = (x, y, a, b, z) => { const d = fat ? 3 + (zAt(0, x) - z) * .8 : 0; return [x, y, z, a, b, 0, x - a * d, y - b * d]; }, A = zAt(0, e[0]), B = zAt(0, e[2]), m = [e[4], e[5], e[6], e[7]], u = Math.hypot(m[0], m[1]), v = Math.hypot(m[2], m[3]); m[0] /= u; m[1] /= u; m[2] /= v; m[3] /= v; quad(k, w(e[0], e[1], m[0], m[1], 0), w(e[2], e[3], m[2], m[3], 0), w(e[2], e[3], m[2], m[3], B), w(e[0], e[1], m[0], m[1], A), !fat); }
        let was = ring; for (let i = 1; i <= n; i++) {
          const now = i === n && soft ? [] : inset(ring, P[i].d); for (const t of between(was, now, cuts)) {   // the strip from one ring to the next, a little higher; it leans the way its edge faces
            const [a, b, c] = t, f = i - 1, za = zAt(f + a[4], a[0]), zb = zAt(f + b[4], b[0]), zc = zAt(f + c[4], c[0]), ux = b[0] - a[0], uy = b[1] - a[1], uz = zb - za, vx = c[0] - a[0], vy = c[1] - a[1], vz = zc - za; let gx = uy * vz - uz * vy, gy = uz * vx - ux * vz; const w = Math.sign(ux * vy - uy * vx) || 1, l = Math.hypot(gx, gy); gx *= w / (l || 1); gy *= w / (l || 1);
            tris.push({ p: t.map((v, q) => { const m = P[f + v[4]], z = [za, zb, zc][q], own = l < 1e-6 || v[2] * gx + v[3] * gy > .8, x = own ? v[2] : gx, y = own ? v[3] : gy; return [v[0], v[1], z, x * m.n, y * m.n, m.f, v[0], v[1]]; }), r: k, plain: !fat, worn: !fat, on });
          }
          was = now; if (!now.length) break;
        }
        if (was.length) for (const s of slices([was], w => w[0] > 0, cuts)) { const f = (e, x) => { const y = yOf(e, x), d = fat ? 0 : Math.min(2.5, (yOf(s.u, x) - yOf(s.t, x)) * .45); return [x, y, T(x), 0, 0, 1, x, e === s.t ? y + d : y - d]; }; quad(k, f(s.t, s.a), f(s.t, s.b), f(s.u, s.b), f(s.u, s.a), !!r.flat); }
        if (fat) even(tris.filter(t => t.r === k && t.on === on)); bury(me, from);
      }
      return tris;

      /** What of a region is solid for certain, asked for one corner after another: its walls' height over its own shape, or the inside of its tube. Nothing at all where that isn't simple. */
      function cover({ r, S, T: flow }, me) {
        if (r.cut != null || r.as === 'soft' || r.as === 'blade' || r.as === 'lathe' || flow || r.own) return null; const [t0, t1] = Array.isArray(r.t) ? r.t : [r.t, r.t], x0 = Math.min(...S.map(q => q.a)), x1 = Math.max(...S.map(q => q.b)), T = x => mix(t0, t1, clamp((x - x0) / Math.max(1, x1 - x0))) - 1 - lifts[me];
        if (r.as === 'round') { const s = r.e ?? 2, L = []; for (const q of S) { const p = L.find(p => p.b === q.a && p.t === q.t && p.u === q.u); if (p) p.b = q.b; else L.push({ ...q }); } return L.map(q => ([x, y, z]) => { if (x < q.a + 2.5 || x > q.b - 2.5) return false; const a = yOf(q.t, x), b = yOf(q.u, x), R = (b - a) / 2 - .4 - slim[me], H = r.t == null ? R : T(x); return R > 0 && H > 0 && (Math.abs(y - (a + b) / 2) / R) ** s + (z / H) ** s < .985; }); }
        const R = Math.min(r.e ?? 5, Math.min(t0, t1) * .98); return pieces(boxed(r.p)).map(p => { const E = p.map((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, a[0], a[1]]; }); return ([x, y, z]) => z <= T(x) - R && E.every(([u, v, a, b]) => (x - a) * u + (y - b) * v > 1 + lifts[me]); });
      }
      /** Lets go of a region's triangles that lie whole inside another solid, where nobody can ever see them: a plate under a wider plate has the same slots, each with its own edge. A solid that is cut open before this one was set in it hides nothing there. Nor does it at the gun's own outline, where both end and the wider one gives way more: a dark strip along the top of a bright frame stays in sight. */
      function near([x, y], d) { return loops.some(l => l.some(([ax, ay], i) => { const [bx, by] = l[(i + 1) % l.length]; if (x < Math.min(ax, bx) - d || x > Math.max(ax, bx) + d || y < Math.min(ay, by) - d || y > Math.max(ay, by) + d) return false; const vx = bx - ax, vy = by - ay, u = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)); return Math.hypot(x - ax - u * vx, y - ay - u * vy) < d; })); }
      function bury(me, from) {
        const mine = shapes[me], over = []; shapes.forEach((q, i) => { if (i === me || !covers[i] || q.at[0] >= mine.at[2] || q.at[2] <= mine.at[0] || q.at[1] >= mine.at[3] || q.at[3] <= mine.at[1]) return; const cut = i < me ? shapes.slice(i + 1, me).filter(c => c.r.cut != null && !(c.r.t > 200)).map(c => c.at) : [], round = q.r.as === 'round'; if (!round && mine.r.as !== 'round' && !(wide(q.r) > wide(mine.r) || (wide(q.r) === wide(mine.r) && i < me))) return; over.push({ in: covers[i], cut, on: q.r.on, d: !round && q.r.m !== mine.r.m && lifts[i] > lifts[me] ? lifts[i] - .01 : 0 }); });
        if (!over.length) return; let n = from; for (let i = from; i < tris.length; i++) { const t = tris[i], [a, b, c] = t.p, X0 = Math.min(a[0], b[0], c[0]), X1 = Math.max(a[0], b[0], c[0]), Y0 = Math.min(a[1], b[1], c[1]), Y1 = Math.max(a[1], b[1], c[1]); let see = t.on; for (const o of over) if (see & o.on && !o.cut.some(q => q[0] < X1 && q[2] > X0 && q[1] < Y1 && q[3] > Y0) && o.in.some(f => f(a) && f(b) && f(c)) && !(o.d && t.p.every(p => near(p, o.d)))) { see &= ~o.on; if (!see) break; } if (see) { t.on = see; tris[n++] = t; } } tris.length = n;
      }

      /** Triangles for what lies in one set of loops and not in the other: corners of [x, y, normal, which set]. Corners on the upright cuts are shared by both sides, so the strip has no gaps and bends where the rings do. */
      function between(was, now, cuts) {
        const S = slices([was, now], w => w[0] > 0 && !(w[1] > 0), cuts), at = new Map(), pt = (e, x) => { const [a, b] = nOf(e, x); return [x, yOf(e, x), a, b, e.s]; }, all = [], keep = p => { let l = at.get(p[0]); if (!l) at.set(p[0], l = []); if (!l.some(q => Math.abs(q[1] - p[1]) < 1e-3)) l.push(p); };
        for (const s of S) for (const x of [s.a, s.b]) { keep(pt(s.t, x)); keep(pt(s.u, x)); }
        const chain = (s, x) => { const a = pt(s.t, x), b = pt(s.u, x); return b[1] - a[1] < 1e-3 ? [a] : [a, ...at.get(x).filter(q => q[1] > a[1] + 1e-3 && q[1] < b[1] - 1e-3).sort((p, q) => p[1] - q[1]), b]; }, far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
        for (const s of S) { const L = chain(s, s.a), R = chain(s, s.b); let i = 0, j = 0; while (i + 1 < L.length || j + 1 < R.length) { if (j + 1 < R.length && (i + 1 >= L.length || far(L[i], R[j + 1]) <= far(L[i + 1], R[j]))) { all.push([L[i], R[j], R[j + 1]]); j++; } else { all.push([L[i], R[j], L[i + 1]]); i++; } } }
        return all;
      }
      /** The normals along a loop, evened out over so many units, and its long edges cut up, so a corner turns as a rounded thing does. */
      function smoothed(ring, far, cuts) {
        return ring.map(l => { const o = []; for (const e of l) { const L = Math.hypot(e[2] - e[0], e[3] - e[1]), n = Math.max(1, Math.ceil(L / 14)), t = Array.from({ length: n + 1 }, (_, i) => i / n), dx = e[2] - e[0]; if (Math.abs(dx) > .01) for (const c of cuts) { const u = (c - e[0]) / dx; if (u > .001 && u < .999 && !t.some(v => Math.abs(v - u) < 1e-4)) t.push(u); } t.sort((a, b) => a - b); for (let i = 0; i + 1 < t.length; i++) { const p = t[i], q = t[i + 1]; o.push([mix(e[0], e[2], p), mix(e[1], e[3], p), mix(e[0], e[2], q), mix(e[1], e[3], q), (e[3] - e[1]) / L, -(e[2] - e[0]) / L, L * (q - p)]); } }
          const n = o.length, N = o.map((e, i) => { let x = 0, y = 0; for (const way of [-1, 1]) { let s = 0; for (let j = 0; j < n && s < far * 1.5; j++) { const q = o[(way < 0 ? i - 1 - j + n * 2 : i + j) % n], w = Math.exp(-(((s + q[6] / 2) / far) ** 2) * 2) * q[6]; x += q[4] * w; y += q[5] * w; s += q[6]; } } const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }); return o.map((e, i) => [e[0], e[1], e[2], e[3], ...N[i], ...N[(i + 1) % n]]); });
      }
      /** One direction for all corners that share a place, so light rolls over a rounded shape without a seam. */
      function even(list) {
        const at = new Map(), key = v => ((Math.round(v[0] * 20) + 65536) * 131072 + Math.round(v[1] * 20) + 65536) * 8192 + Math.round(v[2] * 20); for (const { p } of list) { const [a, b, c] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], w = Math.min(60, Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)); if (w < 1e-6) continue; for (const v of p) { const k = key(v), s = at.get(k) ?? [0, 0, 0]; for (let i = 0; i < 3; i++) s[i] += v[3 + i] * w; at.set(k, s); } }
        for (const { p } of list) for (const v of p) { const s = at.get(key(v)); if (!s) continue; const l = Math.hypot(...s); if (l < 1e-6 || (s[0] * v[3] + s[1] * v[4] + s[2] * v[5]) / l < .3) continue; v[3] = s[0] / l; v[4] = s[1] / l; v[5] = s[2] / l; }
      }
      /**
       * Ground steel. Every edge is a line and a profile, how thick the blade is at so far from it: a cutting edge has a narrow bevel (b wide) and then a broad grind (g wide, from one
       * end to the other when there are two numbers), and the rest of the outline a hair of a chamfer. Where two edges meet the thinner one counts, so they join in a clean ridge.
       * teeth: a serrated edge, cuts as [from, to, how high] along it. Each is a round groove across the bevel: an arch in the blade's side, a shallow scallop in the edge, a ridge to the next one.
       * hollow: a groove's own outline, when that is what is ground (a fuller): from the blade's side down to r.t in the middle.
       */
      function ground(S, r, T, k, hollow = null) {
        // What lies deep in a wider part, such as a handle, is not made at all.
        const wide1 = hollow ? [] : shapes.filter(q => q.r !== r && q.r.cut == null && !q.own && !['blade', 'lathe', 'groove'].includes(q.r.as) && q.r.t != null && Math.min(...[q.r.t].flat()) > wide(r) + 6).filter(q => q.S.length), soft = wide1.map(q => q.r.as === 'soft'), wider = wide1.map(q => rim(q.S)), deep = wider.map((q, i) => inset(q, soft[i] ? .6 : 5)).filter(q => q.length), under = (x, y) => wider.some(q => { let c = false; for (const l of q) for (const e of l) if ((e[1] > y) !== (e[3] > y) && x < e[0] + (y - e[1]) / (e[3] - e[1]) * (e[2] - e[0])) c = !c; return c; });
        if (deep.length) S = slices([rim(S), ...deep], w => { if (w[0] <= 0) return false; for (let i = 1; i < w.length; i++) if (w[i] > 0) return false; return true; }); if (!S.length) return; const bounds = deep.flat(2), inner = (x, y) => bounds.some(e => { const vx = e[2] - e[0], vy = e[3] - e[1], t = clamp(((x - e[0]) * vx + (y - e[1]) * vy) / (vx * vx + vy * vy || 1)); return Math.hypot(x - e[0] - t * vx, y - e[1] - t * vy) < .1; });
        const ring = rim(S), H = T((x0Of(S) + x1Of(S)) / 2), honed = regions.length + (left?.bare.length ?? 0), lines = [], R = ring.flat(), many = e => Array.isArray(e.g) ? e.g : [e.g, e.g];
        const line = (q, shut, at) => { const seg = []; let s = 0; for (let i = 0; i + (shut ? 0 : 1) < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-3) continue; seg.push({ a, b, l, s, n: [(a[1] - b[1]) / l, (b[0] - a[0]) / l] }); s += l; } if (seg.length) lines.push({ seg, shut, long: s, ...at }); };
        if (hollow && r.oval) {   // a groove with round ends: rows of points from its rim to the line along its middle, so both ends come out alike. The first row lies just under the blade's side, so no light gets through where the two meet
          const P = rings([hollow], 1)[0].map(e => [e[0], e[1]]), x = P.map(p => p[0]), y = P.map(p => p[1]), m = (Math.min(...y) + Math.max(...y)) / 2, w = Math.max(...y) - m, X0 = Math.min(...x) + w, X1 = Math.max(...x) - w, U = [-.15 / w, 0, .05, .16, .34, .60, 1], q = P.flatMap((a, i) => { const b = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40); return Array.from({ length: n }, (_, j) => [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]); });
          const row = q.map(p => { const c = [clamp(p[0], X0, X1), m], l = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, d = [(c[0] - p[0]) / l, (c[1] - p[1]) / l], top = ground.on(...p), deep = top - H; return U.map(u => { const a = 1 - Math.max(u, .03), s = deep / w * a / Math.sqrt(1 - a * a), g = Math.hypot(s, 1), X = mix(p[0], c[0], u), Y = mix(p[1], c[1], u); return [X, Y, u < 0 ? top - .1 : top - deep * Math.sqrt(1 - (1 - u) ** 2), d[0] * s / g, d[1] * s / g, 1 / g, X, Y]; }); });
          row.forEach((a, i) => { const b = row[(i + 1) % row.length]; for (let j = 0; j + 1 < U.length; j++) quad(k, a[j], b[j], b[j + 1], a[j + 1]); }); return;
        }
        if (hollow) { const w = deepest(rings([hollow], 1)), q = rings([hollow], 1)[0].map(e => [e[0], e[1]]); line(q, true, { at: u => { const e = lines[0], s = u * e.long, f = e.seg.find(f => s <= f.s + f.l) ?? e.seg.at(-1), t = (s - f.s) / f.l, top = ground.on(mix(f.a[0], f.b[0], t), mix(f.a[1], f.b[1], t)); return [0, .05, .16, .34, .60, 1].map(u => [u * w, top - (top - H) * Math.sqrt(1 - (1 - u) ** 2)]); }, round: true, k });
          for (const f of lines[0].seg) { const n = Math.ceil(f.l / 40), v = (t, d) => { const x = mix(f.a[0], f.b[0], t), y = mix(f.a[1], f.b[1], t), top = ground.on(x, y), X = x + f.n[0] * d, Y = y + f.n[1] * d; return [X, Y, d < 0 ? top - .1 : top - (top - H) * .5, 0, 0, 1, X, Y]; }; for (let i = 0; i < n; i++) quad(k, v(i / n, -.15), v((i + 1) / n, -.15), v((i + 1) / n, .4), v(i / n, .4)); }   // under the rim, so no light gets through there
        }
        else {
          for (const e of r.edges) { const [g0, g1] = many(e), q = Array.from({ length: e.p.length / 2 }, (_, i) => [e.p[i * 2], e.p[i * 2 + 1]]), b = e.b ?? 0; const long = q.reduce((s, p, i) => i ? s + Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) : 0, 0); line(q, false, { cut: true, k, teeth: e.teeth, foot: e.foot, bevel: b > 0, at: u => { const g = mix(g0, g1, u), b = !e.teeth ? e.b ?? 0 : u * long <= e.teeth[0] + .1 && e.teeth[0] < 12 || u * long >= e.teeth.at(-2) - .1 && long - e.teeth.at(-2) < 12 ? .4 : u * long > e.teeth[0] - 3 && u * long < e.teeth.at(-2) + 3 ? Math.min(e.b, e.foot - .5) : e.b, zb = H * (.10 + .90 * b / g); return b ? e.g ? [[0, .3], [b, Math.min(H, zb)], [g, H]] : [[0, .3], [b, H]] : [[0, H * .10], [g, H]]; } }); }
          const cut = (x, y) => lines.some(e => e.cut && near2(e, x, y)[0] < .35) || inner(x, y), c = Math.min(1.5, H * .2), at = [[0, H - c * .8], [c, H]];   // what is left of the outline
          for (const l of ring) { const free = l.map(e => !cut((e[0] + e[2]) / 2, (e[1] + e[3]) / 2)), n = l.length; if (free.every(Boolean)) { line(l.map(e => [e[0], e[1]]), true, { at: () => at, k, rub: true }); continue; } for (let i = 0; i < n; i++) if (free[i] && !free[(i - 1 + n) % n]) { const q = [[l[i][0], l[i][1]]]; for (let j = i; free[j % n]; j++) q.push([l[j % n][2], l[j % n][3]]); line(q, false, { at: () => at, k, rub: true }); } }
        }
        // The cuts of a serrated edge: where each reaches to, and what is left of the blade without them.
        const bites = [], off = []; for (const e of lines) if (e.teeth) {
          const spot = s => { s = Math.min(Math.max(s, 0), e.long); const f = t => { t = Math.min(Math.max(t, 0), e.long); const q = e.seg.find(q => t <= q.s + q.l) ?? e.seg.at(-1), u = (t - q.s) / q.l; return [mix(q.a[0], q.b[0], u), mix(q.a[1], q.b[1], u)]; }, a = f(s - 6), b = f(s + 6), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [...f(s), (a[1] - b[1]) / l, (b[0] - a[0]) / l]; }, T = []; for (let i = 0; i < e.teeth.length; i += 3) T.push(e.teeth.slice(i, i + 3));
          const low = [], high = []; T.forEach(([a, b, h], i) => {
            const w = b - a, n = w < 8 ? 6 : w < 16 ? 8 : 14, dip = Math.min(3, w * .15), free = [i ? e.foot : 1.5, i + 1 < T.length ? e.foot : Math.min(e.foot, 3)], rows = []; for (let j = 0; j <= n; j++) { const u = j / n, c = 1 - (2 * u - 1) ** 2, s = mix(a, b, u); rows.push({ s, p: spot(s), up: mix(...free, u) + (h - mix(...free, u)) * c ** .8, lo: dip * Math.sqrt(c) }); }
            bites.push({ e, rows }); for (const r of rows) { const at = d => [r.p[0] + r.p[2] * d, r.p[1] + r.p[3] * d]; high.push(at(r.up)); low.push(at(-3)); } });
          off.push([...low, ...high.reverse()].filter((a, i, l) => { const b = l[(i + 1) % l.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-3; }));
        }
        const body = off.length ? rim(slices([ring, ...off.map(o => rings([o]))], w => { if (w[0] <= 0) return false; for (let i = 1; i < w.length; i++) if (w[i]) return false; return true; })) : ring, B = body.flat();
        const zOf = (at, d) => { if (d >= at.at(-1)[0]) return at.at(-1)[1]; let i = 1; while (d > at[i][0]) i++; const [a, b] = [at[i - 1], at[i]]; return mix(a[1], b[1], (d - a[0]) / (b[0] - a[0] || 1)); };
        /** How thick the blade is at a place, and by which edge. */
        const thick = (x, y, but = null) => { let z = hollow ? Infinity : H, who = null; for (const e of lines) { if (e === but) continue; const [d, s] = near2(e, x, y), at = e.at(s / e.long); if (d >= at.at(-1)[0] && !hollow) continue; const v = zOf(at, d); if (v < z) { z = v; who = e; } } return [z, who]; };
        if (!hollow) ground.on = (x, y) => thick(x, y)[0];   // the side a groove is cut into later
        const tilt = (n, slope) => { const l = Math.hypot(slope, 1); return [-n[0] * slope / l, -n[1] * slope / l, 1 / l]; }, taken = [];
        for (const e of lines) {
          // The places to measure from, each with the way in from there. Along a curve the way turns evenly; at a corner that points out there are two, at one that points in a fan.
          const st = [], n = e.seg.length, N = e.seg.map(q => q.n), sharp = i => { const a = e.seg[(i - 1 + n) % n], b = e.seg[i], c = a.n[0] * b.n[0] + a.n[1] * b.n[1]; return !(c > .955 || c > .82 && Math.min(a.l, b.l) < 12); };
          // The way in at a place on side i, t along it: the average over the sides near it, up to the next real corner.
          const way = (i, t) => { const q = e.seg[i]; let x = 0, y = 0, a = q.l * t, b = q.l * (1 - t); const add = (j, d0, d1) => { const w = erf(d1 / 12) - erf(d0 / 12); x += N[j][0] * w; y += N[j][1] * w; }; add(i, 0, a); add(i, 0, b); for (const go of [-1, 1]) { let s = go < 0 ? a : b; for (let j = i; s < 32;) { const at = go < 0 ? j : j + 1; if (!e.shut && (at <= 0 || at >= n) || sharp(at % n)) break; j = (j + go + n) % n; if (j === i) break; add(j, s, s + e.seg[j].l); s += e.seg[j].l; } } const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
          const fan = (p, s, a, b) => { const t = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), m = Math.ceil(Math.abs(t) / .3); for (let i = 1; i < m; i++) { const u = t * i / m, c = Math.cos(u), q = Math.sin(u); st.push({ p, s, n: [a[0] * c - a[1] * q, a[0] * q + a[1] * c] }); } };
          if (e.cut) { const q = e.seg[0], back = [-(q.b[0] - q.a[0]) / q.l, -(q.b[1] - q.a[1]) / q.l]; st.push({ p: q.a, s: 0, n: back }); fan(q.a, 0, back, q.n); }
          e.seg.forEach((q, i) => {
            const step = e.cut ? 14 : 24, at = [0]; for (const u of q.l > 40 ? [5, 12] : []) at.push(u / q.l); const m = Math.max(1, Math.ceil(q.l / step)); for (let j = 1; j < m; j++) at.push(j / m); for (const u of q.l > 40 ? [12, 5] : []) at.push(1 - u / q.l); at.push(1); at.sort((a, b) => a - b); const bent = (i || e.shut) && sharp(i); if (i && bent) { const w = N[i - 1]; if (w[0] * q.n[1] - w[1] * q.n[0] < 0) fan(q.a, q.s, w, q.n); }
            at.forEach((t, j) => { if (!j && i && !bent || j && (t - at[j - 1]) * q.l < 1e-6) return; st.push({ p: [mix(q.a[0], q.b[0], t), mix(q.a[1], q.b[1], t)], s: q.s + q.l * t, n: way(i, t) }); });
          });
          if (e.cut) { const q = e.seg[n - 1], on = [(q.b[0] - q.a[0]) / q.l, (q.b[1] - q.a[1]) / q.l]; fan(q.b, e.long, q.n, on); st.push({ p: q.b, s: e.long, n: on }); } else if (e.shut && sharp(0) && N[n - 1][0] * N[0][1] - N[n - 1][1] * N[0][0] < 0) { fan(e.seg[0].a, 0, N[n - 1], N[0]); st.push({ p: e.seg[0].a, s: 0, n: N[0] }); }
          // How far in each may go before another edge is nearer or thinner.
          for (const o of st) { o.at = e.at(o.s / e.long); const most = o.at.at(-1)[0], fine = t => { const x = o.p[0] + o.n[0] * t, y = o.p[1] + o.n[1] * t; return near2(e, x, y)[0] > t * .997 - .03 && zOf(o.at, t) <= thick(x, y, e)[0] + 1e-3; }; let a = 0, b = null; for (let i = 0; i <= 12; i++) if (!fine(most * i / 12)) { b = most * i / 12; break; } else a = most * i / 12; if (b === 0) o.d = 0; else if (b == null) o.d = most; else { for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (fine(m)) a = m; else b = m; } o.d = a; } }
          const P = [], Q = [], put = (o, d) => [o.p[0] + o.n[0] * d, o.p[1] + o.n[1] * d]; for (const o of st) { P.push(o.p); Q.push(put(o, o.d)); } taken.push(rings([[...P, ...Q.reverse()].filter((a, i, l) => { const b = l[(i + 1) % l.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-4; })]));
          for (let i = 0; i + 1 < st.length; i++) {
            const A = st[i], B = st[i + 1]; if (A.d < .02 && B.d < .02) continue; const cell = [A.p, B.p, put(B, B.d), put(A, A.d)], whole = clear(cell);
            for (let j = 0; j + 1 < A.at.length; j++) {
              const a0 = Math.min(A.at[j][0], A.d), a1 = Math.min(A.at[j + 1][0], A.d), b0 = Math.min(B.at[j][0], B.d), b1 = Math.min(B.at[j + 1][0], B.d); if (a1 - a0 < .01 && b1 - b0 < .01) continue;
              const slope = o => (o.at[j + 1][1] - o.at[j][1]) / (o.at[j + 1][0] - o.at[j][0] || 1), first = e.bevel && j === 0, wide = e.cut && !first, lean = (o, u) => { let q = slope(o); if (first) q = mix(1.5, q, u); else if (wide) q *= mix(1.45, .6, u); else if (e.round) { const w = o.at[u < .5 ? j - 1 : j + 2], z = o.at[u < .5 ? j : j + 1]; if (w && (u >= .5 || j > 1)) q = (q + (w[1] - z[1]) / (w[0] - z[0])) / 2; else if (!w && u > .5) q = 0; } return tilt(o.n, q); };
              const v = (o, d) => { const [x, y] = put(o, d === o.d ? d + .05 : d), u = (d - o.at[j][0]) / (o.at[j + 1][0] - o.at[j][0] || 1); return [x, y, zOf(o.at, d), ...lean(o, u), x, y]; }, kind = first ? honed : e.k, plain = first || !!e.rub;
              if (whole || off.length && clear([put(A, a0), put(B, b0), put(B, b1), put(A, a1)])) quad(kind, v(A, a0), v(B, b0), v(B, b1), v(A, a1), plain, !!e.rub);
              else for (const s of slices([rings([[put(A, a0), put(B, b0), put(B, b1), put(A, a1)]], 1), body], w => w[0] > 0 && w[1] > 0)) { const f = (g, x) => { const y = yIn(g, x), [d, , w] = near2(e, x, y), u = clamp((d - A.at[j][0]) / (A.at[j + 1][0] - A.at[j][0] || 1)); return [x, y, Math.min(H, zOf(A.at, d)), ...lean({ at: A.at, n: w }, u), x, y]; }; quad(kind, f(s.t, s.a), f(s.t, s.b), f(s.u, s.b), f(s.u, s.a), plain, !!e.rub); }
            }
          }
        }
        // What no edge reaches is flat. A sliver left between two edges belongs to the thinner one.
        for (const s of slices([body, ...taken], w => { if (w[0] <= 0) return false; for (let i = 1; i < w.length; i++) if (w[i]) return false; return true; })) {
          const at = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)], level = z => hollow ? z < H + .08 : z > H - .08, far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
          // Where it is not flat, it is cut up until every piece is as good as flat.
          const out = C => C.map(([x, y], i) => [x + (i === 0 || i === 3 ? -.06 : .06), y + (i < 2 ? -.06 : .06)]);   // each a hair over its neighbors, so no crack shows between them
          const lay = (C, deep) => {
            const Z = C.map(p => thick(...p)), all = Z.every(z => level(z[0])), m = at(at(C[0], C[1], .5), at(C[3], C[2], .5), .5), M = thick(...m); if (all && level(M[0])) { quad(k, ...out(C).map(p => [...p, H, 0, 0, 1, ...p])); return; }
            const L = Math.max(far(C[0], C[1]), far(C[3], C[2])), W = Math.max(far(C[0], C[3]), far(C[1], C[2])), off = (i, j) => Math.abs(thick(...at(C[i], C[j], .5))[0] - (Z[i][0] + Z[j][0]) / 2); if (deep < 9 && Math.max(L, W) > 1.5) { const l = Math.max(off(0, 1), off(3, 2)), w = Math.max(off(0, 3), off(1, 2)), c = Math.abs(M[0] - Z.reduce((s, z) => s + z[0], 0) / 4); if (Math.max(l, w, c) > .07) { if (w > l || w === l && W > L) { const a = at(C[0], C[3], .5), b = at(C[1], C[2], .5); lay([C[0], C[1], b, a], deep + 1); lay([a, b, C[2], C[3]], deep + 1); } else { const a = at(C[0], C[1], .5), b = at(C[3], C[2], .5); lay([C[0], a, b, C[3]], deep + 1); lay([a, C[1], C[2], b], deep + 1); } return; } }
            const e = M[1]; if (!e) { quad(k, ...out(C).map((p, i) => [...p, Z[i][0], 0, 0, 1, ...p])); return; } const [d, u, w] = near2(e, ...m), q = e.at(u / e.long); let j = 1; while (j < q.length - 1 && d > q[j][0]) j++; const t = tilt(w, (q[j][1] - q[j - 1][1]) / (q[j][0] - q[j - 1][0] || 1)); quad(e.bevel && j === 1 ? honed : e.k, ...out(C).map((p, i) => [...p, Z[i][0], ...t, ...p]), e.bevel && j === 1 || !!e.rub, false);
          };
          lay([[s.t, s.a], [s.t, s.b], [s.u, s.b], [s.u, s.a]].map(([e, x]) => [x, yIn(e, x)]), 0);
        }
        // The cuts themselves, from the arch in the side straight down to the edge. Light falls across them as across a round groove.
        for (const { e, rows } of bites) {
          const at = (r, v) => { const d = mix(r.lo, r.up, v), top = zOf(e.at(r.s / e.long), r.up); return [r.p[0] + r.p[2] * d, r.p[1] + r.p[3] * d, mix(.05, Math.min(H, top), v)]; }, n = rows.length - 1;
          const side = (i, v) => { const a = at(rows[Math.max(0, i - 1)], v), b = at(rows[Math.min(n, i + 1)], v), c = at(rows[i], 0), d = at(rows[i], 1), X = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], Y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let m = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]; const l = Math.hypot(...m) * Math.sign(m[2]) || 1, f = (1 - 2 * i / n) * .55 / (Math.hypot(X[0], X[1]) || 1); m = [m[0] / l + X[0] * f, m[1] / l + X[1] * f, m[2] / l]; const o = Math.hypot(...m); m = m.map(q => q / o); const p = at(rows[i], v); return [...p, ...m, p[0], p[1]]; };
          for (let i = 0; i < n; i++) for (const [a, b] of [[0, .5], [.5, 1]]) quad(honed, side(i, a), side(i + 1, a), side(i + 1, b), side(i, b), true);
        }
        // The walls, as high as the blade is thick there.
        if (!hollow) for (const e of R) { if (inner((e[0] + e[2]) / 2, (e[1] + e[3]) / 2)) continue; const u = Math.hypot(e[4], e[5]), v = Math.hypot(e[6], e[7]), at = t => { const x = mix(e[0], e[2], t), y = mix(e[1], e[3], t); return [x, y, thick(x, y)[0], under(x + (mix(e[4] / u, e[6] / v, t)) * -.4, y + (mix(e[5] / u, e[7] / v, t)) * -.4)]; }, L = Math.hypot(e[2] - e[0], e[3] - e[1]), split = (a, b, A, B, deep) => { const m = (a + b) / 2, M = at(m); if (deep < 9 && (b - a) * L > .4 && (A[3] !== B[3] || A[3] !== M[3] || Math.abs(M[2] - (A[2] + B[2]) / 2) > .06 || deep < 1 && L > 30)) { split(a, m, A, M, deep + 1); split(m, b, M, B, deep + 1); return; } if (M[3] || A[2] < .4 && B[2] < .4) return; const w = (P, t, z) => [P[0], P[1], z, mix(e[4] / u, e[6] / v, t), mix(e[5] / u, e[7] / v, t), 0, P[0], P[1]]; quad(k, w(A, a, 0), w(B, b, 0), w(B, b, B[2]), w(A, a, A[2]), true); }; split(0, 1, at(0), at(1), 0); }
        /** The nearest place on an edge: how far, how far along it, and the way in from there. */
        function near2(e, x, y) { let d = 1e18, s = 0, q = e.seg[0], X = 0, Y = 0; for (const g of e.seg) { const vx = g.b[0] - g.a[0], vy = g.b[1] - g.a[1], ox = x - g.a[0], oy = y - g.a[1], t = clamp((ox * vx + oy * vy) / (g.l * g.l)), a = ox - t * vx, b = oy - t * vy, c = a * a + b * b; if (c < d) { d = c; s = g.s + t * g.l; q = g; X = a; Y = b; } } d = Math.sqrt(d); return [d, s, d > .5 ? [X / d, Y / d] : q.n]; }
        /** Does a piece of the surface lie inside the outline, whole? */
        function clear(c) {
          const mx = (c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4, my = (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4, p = c.map(([x, y]) => { const l = Math.hypot(x - mx, y - my) || 1, q = Math.min(.5, .06 / l); return [mix(x, mx, q), mix(y, my, q)]; }), X = p.map(v => v[0]), Y = p.map(v => v[1]), lo = [Math.min(...X), Math.min(...Y)], hi = [Math.max(...X), Math.max(...Y)];
          for (const e of B) { if (Math.max(e[0], e[2]) < lo[0] || Math.min(e[0], e[2]) > hi[0] || Math.max(e[1], e[3]) < lo[1] || Math.min(e[1], e[3]) > hi[1]) continue; for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], f = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]), u = [e[0], e[1]], v = [e[2], e[3]]; if (f(a, b, u) * f(a, b, v) < 0 && f(u, v, a) * f(u, v, b) < 0) return false; } }
          let c2 = false; for (const e of B) if ((e[1] > my) !== (e[3] > my) && mx < e[0] + (my - e[1]) / (e[3] - e[1]) * (e[2] - e[0])) c2 = !c2; return c2;
        }
        function yIn(e, x) { const q = e.e; return clamp(yOf(e, x), Math.min(q[1], q[3]), Math.max(q[1], q[3])); }   // an all but upright side, read a hair past its end, would be far off
        function erf(x) { const a = Math.abs(x), t = 1 / (1 + .47047 * a), v = 1 - (.3480242 * t - .0958798 * t * t + .7478556 * t ** 3) * Math.exp(-a * a); return x < 0 ? -v : v; }
        function x0Of(S) { return Math.min(...S.map(q => q.a)); } function x1Of(S) { return Math.max(...S.map(q => q.b)); }
      }
      /** A handle's ring, washer or cap from its own measurements. r.q: rows of [x, top, bottom, half as deep]; lid: closed at both ends. Light runs smoothly from row to row except over a real corner. */
      function lathe(r, k) {
        const s = r.e ?? 2, N = 22, Q = Array.from({ length: r.q.length / 4 }, (_, i) => r.q.slice(i * 4, i * 4 + 4)), way = Q.slice(1).map((b, i) => { const a = Q[i], x = b[0] - a[0], y = ((b[2] - b[1]) - (a[2] - a[1])) / 2, l = Math.hypot(x, y) || 1; return [x / l, y / l]; }), turn = (i, j) => { const a = way[i], b = way[j]; return !b || a[0] * b[0] + a[1] * b[1] < .72 ? a : [a[0] + b[0], a[1] + b[1]]; };
        const arc = (q, d) => { const m = (q[1] + q[2]) / 2, R = (q[2] - q[1]) / 2, H = q[3], l = Math.hypot(...d) || 1; return Array.from({ length: N + 1 }, (_, i) => { const f = i / N * Math.PI, C = Math.cos(f), Z = Math.max(0, Math.sin(f)), Y = -Math.sign(C) * Math.abs(C) ** (2 / s), z = Z ** (2 / s), y = m + R * Y; let ny = Math.sign(Y) * Math.abs(Y) ** (s - 1) / R, nz = z ** (s - 1) / H; const n = Math.hypot(ny, nz) || 1; return [q[0], y, H * z, -d[1] / l, ny / n * d[0] / l, nz / n * d[0] / l, q[0], clamp(y, m - R * .94, m + R * .94)]; }); };
        for (let i = 0; i + 1 < Q.length; i++) { const a = arc(Q[i], turn(i, i - 1)), b = arc(Q[i + 1], turn(i, i + 1)); for (let j = 0; j < N; j++) quad(k, a[j], b[j], b[j + 1], a[j + 1]); }
        for (const [q, d, x] of [[Q[0], way[0], -1], [Q.at(-1), way.at(-1), 1]]) if (r.lid) { const a = arc(q, d).map(v => [v[0], v[1], v[2], x, 0, 0, 0, 0]), m = [q[0], (q[1] + q[2]) / 2, 0, x, 0, 0, 0, 0]; for (let j = 0; j < N; j++) tris.push({ p: [m, a[j], a[j + 1]], r: k, plain: true, worn: false, on }); }
      }
      /** The radius of the biggest circle that fits in the loops. */
      function deepest(ring) { let a = 1, b = 200; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (inset(ring, m).length) a = m; else b = m; } return a; }
      /** A turned part: the outline spun round its own middle line, with a small chamfer wherever it ends or steps. */
      function barrel(S, r, T, k, lift) {
        const s = r.e ?? 2, thick = Math.max(...S.map(q => Math.max(yOf(q.u, q.a) - yOf(q.t, q.a), yOf(q.u, q.b) - yOf(q.t, q.b)))) / 2, N = s > 2.2 ? 20 : clamp(Math.ceil(Math.PI / 2 / Math.acos(1 - Math.min(.5, .15 / Math.max(thick, ...[r.t ?? 0].flat())))), 8, 20), ends = new Map(), mark = (x, w, a, b) => { const q = ends.get(x) ?? [[], []]; q[w].push([a, b]); ends.set(x, q); }; for (const q of S) { mark(q.a, 1, yOf(q.t, q.a), yOf(q.u, q.a)); mark(q.b, 0, yOf(q.t, q.b), yOf(q.u, q.b)); }
        const goes = (x, w, a, b) => ends.get(x)[1 - w].some(q => Math.abs(q[0] - a) < .4 && Math.abs(q[1] - b) < .4);
        for (const q of S) {
          const A = [q.a, yOf(q.t, q.a), yOf(q.u, q.a)], B = [q.b, yOf(q.t, q.b), yOf(q.u, q.b)], ca = !goes(q.a, 1, A[1], A[2]), cb = !goes(q.b, 0, B[1], B[2]), long = q.b - q.a, c = Math.min(2.4, long * .3, (A[2] - A[1]) * .1), at = (x, l) => { const t = (x - q.a) / long, y0 = mix(A[1], B[1], t) + l + lift, y1 = mix(A[2], B[2], t) - l - lift; return { x, m: (y0 + y1) / 2, R: Math.max(.05, (y1 - y0) / 2), l }; }, H = o => (r.t == null ? o.R : Math.max(.05, T(o.x) - o.l));
          const a = at(ca ? q.a + c : q.a, 0), b = at(cb ? q.b - c : q.b, 0), dm = (b.m - a.m) / (b.x - a.x || 1), dR = (b.R - a.R) / (b.x - a.x || 1), dH = (H(b) - H(a)) / (b.x - a.x || 1), arc = (o, slope) => Array.from({ length: N + 1 }, (_, i) => { const f = i / N * Math.PI, C = Math.cos(f), Z = Math.sin(f), Y = -Math.sign(C) * Math.abs(C) ** (2 / s), z = Math.max(0, Z) ** (2 / s), h = H(o); let ny = Math.sign(Y) * Math.abs(Y) ** (s - 1) / o.R, nz = z ** (s - 1) / h, nx = slope == null ? -(ny * (dm + Y * dR) + nz * z * dH) : slope * Math.hypot(ny, nz); const n = Math.hypot(nx, ny, nz) || 1; const y = o.m + o.R * Y; return [o.x, y, h * z, nx / n, ny / n, nz / n, o.x, clamp(y, o.m - o.R * .94, o.m + o.R * .94)]; });
          const strip = (p, w, edge) => { for (let i = 0; i < N; i++) quad(k, p[i], w[i], w[i + 1], p[i + 1], edge, edge); }, lid = (o, way) => { const p = arc(o, null).map(v => [v[0], v[1], v[2], way, 0, 0, 0, 0]), m = [o.x, o.m, 0, way, 0, 0, 0, 0]; for (let i = 0; i < N; i++) tris.push({ p: [m, p[i], p[i + 1]], r: k, plain: true, worn: false, on }); };
          strip(arc(a), arc(b)); if (ca) { const e = at(q.a, c); strip(arc(e, -1), arc(a, -1), true); lid(e, -1); } if (cb) { const e = at(q.b, c); strip(arc(b, 1), arc(e, 1), true); lid(e, 1); }
        }
      }
      /**
       * A recess, an opening, or another finish (bare: without the picture): every surface so far is cut along the region's edge, and what is inside goes down to its floor.
       * Where one solid fills the whole recess the floor is one clean shape, and whatever lies under it is let go; else it keeps the pieces it was cut from.
       */
      function cutOut(S, r, T, k) {
        const gone = r.as === 'round' || r.as === 'groove' || (r.t <= 2 && r.m === 'rubber'), paint = r.t > 200, Q = pieces(boxed(r.p)).map(p => { const x = p.map(v => v[0]), y = p.map(v => v[1]); return { p, x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) }; }), next = [], close = [], floor = [], filled = new Map(), size = S.reduce((s, q) => s + (yOf(q.u, q.a) - yOf(q.t, q.a) + yOf(q.u, q.b) - yOf(q.t, q.b)) / 2 * (q.b - q.a), 0), edges = rings([boxed(r.p)], 1).flat().map(e => { const a = Math.hypot(e[4], e[5]) || 1, b = Math.hypot(e[6], e[7]) || 1; return [e[0], e[1], e[2], e[3], e[4] / a, e[5] / a, e[6] / b, e[7] / b]; });
        const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), side = (v, a, b) => (b[0] - a[0]) * (v[1] - a[1]) - (b[1] - a[1]) * (v[0] - a[0]);
        const [bx0, bx1, by0, by1] = [Math.min(...Q.map(q => q.x0)), Math.max(...Q.map(q => q.x1)), Math.min(...Q.map(q => q.y0)), Math.max(...Q.map(q => q.y1))], box4 = [v => v[0] - bx0, v => bx1 - v[0], v => v[1] - by0, v => by1 - v[1]];
        const halve = (p, f) => { const I = [], O = [], eps = 1e-3; for (let j = 0; j < p.length; j++) { const u = p[j], v = p[(j + 1) % p.length], su = f(u), sv = f(v); if (su >= -eps) I.push(u); if (su <= eps) O.push(u); if ((su > eps && sv < -eps) || (su < -eps && sv > eps)) { const w = blend(u, v, su / (su - sv)); I.push(w); O.push(w); } } return [I, O]; };
        const wide = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
        for (const t of tris) {
          if (!(t.on & on)) { next.push(t); continue; } const [a, b, c] = t.p, X0 = Math.min(a[0], b[0], c[0]), X1 = Math.max(a[0], b[0], c[0]), Y0 = Math.min(a[1], b[1], c[1]), Y1 = Math.max(a[1], b[1], c[1]); if (X0 > bx1 || X1 < bx0 || Y0 > by1 || Y1 < by0) { next.push(t); continue; } close.push(t); const hit = Q.filter(q => q.x0 < X1 && q.x1 > X0 && q.y0 < Y1 && q.y1 > Y0 || (X1 - X0 < 1e-3 || Y1 - Y0 < 1e-3) && q.x0 <= X1 && q.x1 >= X0 && q.y0 <= Y1 && q.y1 >= Y0); if (!hit.length) { next.push(t); continue; }
          const top = Math.max(...t.p.map(v => v[2])), fan = (p, r = t.r, plain = t.plain, worn = t.worn, to = next) => { for (let i = 1; i + 1 < p.length; i++) to.push({ p: [p[0], p[i], p[i + 1]], r, plain, worn, on: t.on & on }); }; if (!gone && !paint && top <= Math.min(T(X0), T(X1)) + .01) { next.push(t); continue; }
          const flat = Math.abs((t.p[1][0] - t.p[0][0]) * (t.p[2][1] - t.p[0][1]) - (t.p[1][1] - t.p[0][1]) * (t.p[2][0] - t.p[0][0])) < 1e-3; const inn = [], over = []; let mid = t.p; for (const f of box4) { const [I, O] = halve(mid, f); if (O.length > 2) over.push(O); mid = I; if (I.length < 3) break; } let rest = mid.length > 2 ? [mid] : [];   // first down to the recess's own box, so a cut never reaches into the next one
          for (const q of hit) { const go = []; for (const was of rest) { const off = []; let p = was; for (let i = 0; i < q.p.length && p.length; i++) { const a = q.p[i], b = q.p[(i + 1) % q.p.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-3) continue; const [I, O] = halve(p, v => side(v, a, b)); if (O.length > 2) off.push(O); p = I.length > 2 ? I : []; } if (p.length && (flat ? Math.max(...p.map(v => Math.abs(v[0] - p[0][0]) + Math.abs(v[1] - p[0][1]))) > 1e-3 : wide(p) > 1e-4)) { inn.push(p); go.push(...off); } else go.push(was); } rest = go; }
          if (!inn.length) { next.push(t); continue; } if (t.on & ~on) next.push({ ...t, on: t.on & ~on });   // near it, but not in it: left whole
          for (const p of over) fan(p); for (const p of rest) fan(p); if (gone && !paint) continue;
          for (const p of inn) if (paint) fan(p, k, t.plain || !!r.bare); else if (flat) fan(p.map(v => [v[0], v[1], Math.min(v[2], T(v[0])), v[3], v[4], v[5], v[6], v[7]]), t.r, t.plain, t.worn, floor); else if (p.every(v => v[2] <= T(v[0]) + .01)) fan(p, t.r, t.plain, t.worn, floor); else { const a = wide(p); for (const b of [1, 2]) if (t.on & on & b) filled.set(t.r * 4 + b, (filled.get(t.r * 4 + b) ?? 0) + a); fan(p.map(v => [v[0], v[1], Math.min(v[2], T(v[0])), 0, 0, 1, v[0], v[1]]), k, false, false, floor); }
        }
        if (floor.length && [1, 2].every(b => !(on & b) || [...filled].some(([q, a]) => q % 4 === b && a > size * .998))) { const f = (x, y) => [x, y, T(x), 0, 0, 1, x, y]; if (wide(boxed(r.p)) < size * 1.002) for (const { p } of Q) for (let i = 1; i + 1 < p.length; i++) next.push({ p: [f(...p[0]), f(...p[i]), f(...p[i + 1])], r: k, plain: false, worn: false, on }); else for (const s of S) { const p = [f(s.a, yOf(s.t, s.a)), f(s.b, yOf(s.t, s.b)), f(s.b, yOf(s.u, s.b)), f(s.a, yOf(s.u, s.a))]; next.push({ p: [p[0], p[1], p[2]], r: k, plain: false, worn: false, on }, { p: [p[0], p[2], p[3]], r: k, plain: false, worn: false, on }); } } else next.push(...floor);
        if (!paint && r.as !== 'groove') for (const t of close) {   // the walls of the recess, from the surface down
          const [a, b, c] = t.p, det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(det) < 1e-3) continue; const s = Math.sign(det), X0 = Math.min(a[0], b[0], c[0]), X1 = Math.max(a[0], b[0], c[0]), Y0 = Math.min(a[1], b[1], c[1]), Y1 = Math.max(a[1], b[1], c[1]), z = (x, y) => { const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / det, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / det; return a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v; };
          for (const e of edges) { if (Math.max(e[0], e[2]) < X0 || Math.min(e[0], e[2]) > X1 || Math.max(e[1], e[3]) < Y0 || Math.min(e[1], e[3]) > Y1) continue; let p = 0, q = 1; for (const [u, v] of [[a, b], [b, c], [c, a]]) { const su = side(e, u, v) * s, sv = side([e[2], e[3]], u, v) * s; if (su < 0 && sv < 0) { p = 1; q = 0; break; } if (su < 0) p = Math.max(p, su / (su - sv)); else if (sv < 0) q = Math.min(q, su / (su - sv)); } if (q - p < 1e-4) continue; const g = u => { const x = mix(e[0], e[2], u), y = mix(e[1], e[3], u); return [x, y, z(x, y)]; }, A = g(p), B = g(q), f = x => gone ? 0 : T(x); if (A[2] <= f(A[0]) + .05 && B[2] <= f(B[0]) + .05) continue; const n = [-e[4], -e[5], 0, 0, 0], m = [-e[6], -e[7], 0, 0, 0]; const w = (v, z, n) => [v[0], v[1], z, ...n]; next.push({ p: [w(A, A[2], n), w(B, B[2], m), w(B, Math.min(B[2], f(B[0])), m)], r: t.r, plain: true, worn: false, on: t.on & on }, { p: [w(A, A[2], n), w(B, Math.min(B[2], f(B[0])), m), w(A, Math.min(A[2], f(A[0])), n)], r: t.r, plain: true, worn: false, on: t.on & on }); }
        }
        tris = next;
      }
    }

    /**
     * Triangles as one mesh. Those with a picture are placed on it; a plain one asks for the row of its finish below the picture (told apart by 2 added to u). A rubbed edge has a longer normal in the middle of its turn.
     * own: which region each corner is from, so a piece that moves is found whole. other: the left side's triangles, from the same corners.
     */
    function pack(tris, { w, h, pad, px, py, box }, rows, tall) {
      let room = 1 << 15; while (room < tris.length * 4) room *= 2; const slot = new Int32Array(room).fill(-1), ks = new Int32Array(tris.length * 27), v = new Float32Array(tris.length * 24), own = new Uint8Array(tris.length * 3), q9 = new Int32Array(9), sides = [[], []]; let n = 0;
      const corner = (q, r, plain, worn) => {
        const l = worn && q[5] > .2 && q[5] < .95 ? 2 : 1, u = plain ? 2.5 : clamp(((q[6] - box[0]) * px + pad) / w, .5 / w, 1 - .5 / w), t = plain ? (h + rows[r] + .5) / tall : clamp(((q[7] - box[1]) * py + pad) / tall, .5 / tall, (h - .5) / tall), z = Math.max(0, q[2]);
        q9[0] = r; q9[1] = Math.round(q[0] * 50); q9[2] = Math.round(q[1] * 50); q9[3] = Math.round(q[2] * 50); q9[4] = Math.round(q[3] * l * 60); q9[5] = Math.round(q[4] * l * 60); q9[6] = Math.round(q[5] * l * 60); q9[7] = Math.round(u * 5000); q9[8] = Math.round(t * 5000);
        let k = 0; for (let i = 0; i < 9; i++) k = Math.imul(k ^ q9[i], 0x9E3779B1) ^ (k >>> 15); k &= room - 1; for (; slot[k] >= 0; k = (k + 1) & (room - 1)) { const o = slot[k] * 9; let same = true; for (let i = 0; i < 9; i++) if (ks[o + i] !== q9[i]) { same = false; break; } if (same) return slot[k]; }
        slot[k] = n; ks.set(q9, n * 9); const o = n * 8; v[o] = q[0]; v[o + 1] = q[1]; v[o + 2] = z; v[o + 3] = q[3] * l; v[o + 4] = q[4] * l; v[o + 5] = q[5] * l; v[o + 6] = u; v[o + 7] = t; own[n] = r; return n++;
      };
      for (const { p: [a, b, c], r, plain, worn, on = 1 } of tris) {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-8) continue;
        const i = corner(a, r, plain, worn), j = corner(b, r, plain, worn), k = corner(c, r, plain, worn); if (i === j || j === k || i === k) continue; const turn = nx * (a[3] + b[3] + c[3]) + ny * (a[4] + b[4] + c[4]) + nz * (a[5] + b[5] + c[5]) < 0; for (const m of [0, 1]) if (on & (m + 1)) { if (turn) sides[m].push(i, k, j); else sides[m].push(i, j, k); }
      }
      const V = v.slice(0, n * 8), O = own.slice(0, n), one = idx => ({ v: V, idx: new Uint32Array(idx), own: O }); return { ...one(sides[0]), other: sides[1].length ? one(sides[1]) : null };
    }
    /**
     * The surface of a true solid: carve()'s tone and bump pictures without its mesh, which the solid doesn't need. The same steps in the same order, written for speed: a gun has 650,000 points,
     * and this is most of the wait for one. job: what carve() gets, plus the clean outline (loops), skip and left (see solids).
     */
    function skin({ data, tone, rise, w, h, pad, px, py, box, regions, finish, loops, skip, left, words, flip, carved }) {
      const n = w * h, mask = new Uint8Array(n); let any = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (data[i * 4 + 3] <= 127) continue; if (rise[i] < 6) { let c = 0; for (const j of [i - w, i, i + w]) for (let k = j - 1; k < j + 2; k++) if (rise[k] < 6) c++; if (c > 4) continue; } mask[i] = 1; any++; } if (!any) return null;   // a real opening, not a speck left by the picture's compression
      const Z = new Float32Array(n), own = new Uint8Array(n), D = nearby(mask, w, h, 5.6 * px + 1), X = x => (x - box[0]) * px + pad, Y = y => (y - box[1]) * py + pad, polys = regions.map(({ p: q }) => (q.length === 4 ? [q[0], q[1], q[2], q[1], q[2], q[3], q[0], q[3]] : q).map((v, i) => i % 2 ? Y(v) : X(v)));
      // Whose each point is, and what no region covers goes to its nearest neighbor.
      const whose = new Uint8Array(n), extra = regions.map(() => []); regions.forEach((r, k) => { if (r.cut == null) runs(polys[k], w, h, (a, b) => { for (let i = a; i < b; i++) if (mask[i]) whose[i] = k + 1; }); });
      { let q = []; for (let i = 0; i < n; i++) if (whose[i]) { const x = i % w; if ((x && mask[i - 1] && !whose[i - 1]) || (x < w - 1 && mask[i + 1] && !whose[i + 1]) || (i >= w && mask[i - w] && !whose[i - w]) || (i < n - w && mask[i + w] && !whose[i + w])) q.push(i); }
        while (q.length) { const next = [], go = (j, k) => { if (mask[j] && !whose[j]) { whose[j] = k; extra[k - 1].push(j); next.push(j); } }; for (const i of q) { const x = i % w, k = whose[i]; if (x) go(i - 1, k); if (x < w - 1) go(i + 1, k); if (i >= w) go(i - w, k); if (i < n - w) go(i + w, k); } q = next; } }
      // How high every region stands, and which one is on top.
      const ink = regions.some(r => r.ink) ? new Float32Array(n) : null, lead = ink && finish[regions.find(r => r.cut != null && r.t >= 190)?.m] || finish.satin;
      regions.forEach((r, k) => {
        if (r.as === 'blade' && r.cut != null || r.as === 'groove') return;   // the solid has it as a real edge
        // What is printed on a bare handle: laid on with soft edges, three by three points in each one, from the traced outline with its steps rounded off. The words among it are not traced but drawn, below.
        if (ink && r.cut != null && r.t >= 190) {
          if (regions.some(q => q.over?.includes(k))) return; let q = polys[k]; for (let t = 0; t < 2; t++) q = q.flatMap((v, i) => { if (i % 2) return []; const a = [v, q[i + 1]], b = [q[(i + 2) % q.length], q[(i + 3) % q.length]]; return [a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25, a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]; });
          const X = q.filter((_, i) => !(i % 2)), Y = q.filter((_, i) => i % 2), x0 = Math.max(0, Math.floor(Math.min(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), W = Math.min(w, Math.ceil(Math.max(...X)) + 1) - x0, H = Math.min(h, Math.ceil(Math.max(...Y)) + 1) - y0, C = new Uint8Array(W * H); if (W < 1 || H < 1) return; const hole = r.m === regions.find(g => g.cut == null && g.as !== 'blade')?.m;
          runs(q.map((v, i) => (v - (i % 2 ? y0 : x0)) * 3), W * 3, H * 3, (a, b, y) => { for (let i = a; i < b; i++) C[(y / 3 | 0) * W + ((i - y * W * 3) / 3 | 0)]++; });
          C.forEach((c, i) => { const o = (y0 + (i / W | 0)) * w + x0 + i % W, v = c / 9; if (!c || !own[o] || regions[own[o] - 1].calm === 1) return; ink[o] = hole ? Math.min(ink[o], 1 - v) : Math.max(ink[o], v); }); return;
        }
        const poly = polys[k], more = extra[k]; let x0 = w, x1 = -1, y0 = h, y1 = -1; runs(poly, w, h, (a, b, y) => { const x = a - y * w; if (x < x0) x0 = x; if (b - y * w - 1 > x1) x1 = b - y * w - 1; if (y < y0) y0 = y; if (y > y1) y1 = y; }); for (const i of more) { const x = i % w, y = i / w | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < x0) return;
        x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2); const cw = x1 - x0 + 1, ch = y1 - y0 + 1, m = new Uint8Array(cw * ch), cut = r.cut != null; runs(poly, w, h, (a, b, y) => { const o = (y - y0) * cw - x0 - y * w; for (let i = a; i < b; i++) if (mask[i]) m[o + i] = 1; }); for (const i of more) m[((i / w | 0) - y0) * cw + i % w - x0] = 1;
        const [t0, t1] = Array.isArray(r.t) ? r.t : [r.t, r.t], T = Float32Array.from({ length: cw }, (_, x) => mix(t0, t1, clamp((x + .5) / cw)) * px), put = (o, z) => { if (cut) { if (r.t >= 190 && own[o] && regions[own[o] - 1].calm === 1) return; if (z < Z[o]) Z[o] = z; own[o] = k + 1; } else if (z > Z[o]) { Z[o] = z; own[o] = k + 1; } };
        if (r.as === 'round') { const s = r.e ?? 2; for (let x = 0; x < cw; x++) for (let y = 0; y < ch; y++) { if (!m[y * cw + x]) continue; let e = y; while (e < ch && m[e * cw + x]) e++; const R = (e - y) / 2, mid = (y + e - 1) / 2, H = r.t == null ? R : T[x]; for (let j = y; j < e; j++) { const u = Math.abs(j - mid) / R; put((y0 + j) * w + x0 + x, s === 2 ? H * Math.sqrt(Math.max(0, 1 - u * u)) : H * Math.pow(Math.max(0, 1 - Math.pow(u, s)), 1 / s)); } y = e; } return; }
        const soft = r.as === 'soft', b = soft ? Math.min(cw, ch) / 2 : (r.e ?? 5) * px, d = nearby(m, cw, ch, b + 1); let deep = 2; if (soft) for (let i = 0; i < d.length; i++) if (d[i] > deep) deep = d[i];
        for (let y = 0; y < ch; y++) for (let x = 0, i = y * cw, o = (y0 + y) * w + x0; x < cw; x++, i++, o++) { if (!m[i]) continue; const H = T[x], c = d[i] - .5; if (soft) { const u = 1 - clamp(c / deep); put(o, H * Math.pow(1 - Math.pow(u, r.e), 1 / r.e)); } else if (c >= b) put(o, H); else { const q = 1 - (c > 0 ? c : 0) / b; put(o, H - b + b * Math.sqrt(1 - q * q)); } }
      });
      for (let i = 0; i < n; i++) if (mask[i] && !own[i]) Z[i] = 6 * px;   // what no region names keeps some width
      // True solids have their own walls and edges: the picture only adds what is on their faces, and is left out where a real edge is.
      const near = smooth(Z, w, h, 5 * px), far = smooth(Z, w, h, 22 * px), line = new Uint8Array(n); for (let i = 0; i < n; i++) line[i] = mask[i] && own[i] === own[i + 1 < n ? i + 1 : i] && own[i] === own[i + w < n ? i + w : i] ? 1 : 0;
      const E = nearby(line, w, h, 5.1 * px + 1), R = new Float32Array(n), ups = Float32Array.from([regions[0], ...regions], r => (r.up ?? 2) * px * 2), level = i => { if (rise[i] >= 6) return rise[i]; let s = 0, c = 0; for (const j of [i - w, i, i + w]) for (let k = j - 1; k < j + 2; k++) if (rise[k] >= 6) { s += rise[k]; c++; } return c ? s / c : 128; };
      for (let i = 0; i < n; i++) if (mask[i]) { const e = E[i] - px, d = D[i] - 1.5 * px; if (e > 0 && d > 0) R[i] = (level(i) / 255 - .5) * ups[own[i]] * Math.min(1, e / (4 * px)) * Math.min(1, d / (4 * px)); }
      // The words: strokes with round ends, as wide as they say, and flat, quiet ground round all of it.
      if (ink) {
        for (const l of regions.flatMap(r => r.ink ?? [])) { const t = l[0] * px; for (let k = 1; k + 3 < l.length; k += 2) { const ax = X(l[k]), ay = Y(l[k + 1]), bx = X(l[k + 2]), by = Y(l[k + 3]), vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy || 1; for (let j = Math.max(0, Math.floor(Math.min(ay, by) - t - 1)); j <= Math.min(h - 1, Math.ceil(Math.max(ay, by) + t + 1)); j++) for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - t - 1)); i <= Math.min(w - 1, Math.ceil(Math.max(ax, bx) + t + 1)); i++) { const dx = i + .5 - ax, dy = j + .5 - ay, u = clamp((dx * vx + dy * vy) / L), v = clamp(t + .5 - Math.hypot(dx - u * vx, dy - u * vy)), o = j * w + i; if (v > ink[o] && own[o]) ink[o] = v; } } }
        const near = smooth(ink, w, h, 2.4 * px), low = smooth(tone, w, h, 7 * px); tone = Float32Array.from(tone); for (let i = 0; i < n; i++) if (near[i] > 0) { const q = clamp(near[i] * 7); R[i] *= 1 - q; tone[i] = mix(tone[i], low[i], q); }
      }
      // calm 2, the metal of a handle: only the pebbles of the picture go, what is cut into it stays.
      // calm 1, a blade. It is flat steel: its photograph shows the lamps of a studio and the noise of the picture. Only what is engraved or printed there, at places we know, stays, without the shading round it.
      const calm = regions.map(r => r.calm ?? 0), still = calm.some(Boolean) ? new Uint8Array(n) : null, print = still && new Float32Array(n); let signs = null; if (still) {
        const K = new Float32Array(n), B = new Float32Array(n), faint = new Uint8Array(n), span = w - pad * 2, room = 3 * px, at = regions.flatMap(r => (r.keep ?? []).map(([x, y, u, v, a = 0, thin]) => [X(x), Y(y), u * px, v * py, a * Math.PI / 180, null, thin])), no = regions.flatMap(r => r.blur ?? []);
        (words ?? []).forEach(([x, y, u, v, a = 0], i) => { if (!no.includes(i)) at.push([pad + (flip ? 1000 - x : x) / 1000 * span, pad + y / 1000 * span * py / px, u / 1000 * span, v / 1000 * span, (flip ? -a : a) * Math.PI / 180, i]); }); const spots = [];
        for (const [x, y, u, v, a, name, thin] of at) { const c = Math.cos(a), s = Math.sin(a), r = Math.hypot(u, v) + room, all = new Uint32Array(256), mine = []; for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(h - 1, Math.ceil(y + r)); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(w - 1, Math.ceil(x + r)); i++) { const dx = i + .5 - x, dy = j + .5 - y, q = Math.max(Math.abs(dx * c + dy * s) - u, Math.abs(dy * c - dx * s) - v) / room; if (q < 1) { const o = j * w + i, k = q > 0 ? 1 - q : 1; if (k > K[o]) K[o] = k; if (own[o] && calm[own[o] - 1] === 1) { all[tone[o]]++; mine.push(o); } } } let c2 = mine.length * .3, t = 255; while (t > 0 && (c2 -= all[t]) > 0) t--; for (const o of mine) B[o] = t; if (thin) { broad(mine, thin * px, t); for (const o of mine) faint[o] = 1; } spots.push({ x, y, c, s, a, r: Math.ceil(r), mine, name }); }
        for (const [x, y, u, v] of regions.flatMap(r => r.wipe ?? [])) for (let j = Math.max(0, Math.floor(Y(y - v))); j <= Math.min(h - 1, Y(y + v)); j++) for (let i = Math.max(0, Math.floor(X(x - u))); i <= Math.min(w - 1, X(x + u)); i++) K[j * w + i] = 0;
        // Where a lamp lay across the lettering: what is dark over a wider patch than any stroke is steel in shade. So each point is held against the brightest near it, and the darkest of those.
        function broad(mine, r, top) { const d = [], k = Math.ceil(r); for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) if (i * i + j * j <= r * r) d.push(j * w + i); const M = new Map(); for (const o of mine) { let m = 0; for (const q of d) { const t = tone[o + q] ?? 0; if (t > m && mask[o + q]) m = t; } M.set(o, Math.min(m, top)); } for (const o of mine) { let m = 255; for (const q of d) { const t = M.get(o + q); if (t < m) m = t; } B[o] = m; } }
        const lowR = smooth(R, w, h, 7 * px), lowT = smooth(tone, w, h, 7 * px); tone = Float32Array.from(tone); for (let i = 0; i < n; i++) if (own[i] && calm[own[i] - 1] === 2) { const d = R[i] - lowR[i], g = clamp((Math.abs(d) / px - .12) / .24); R[i] = lowR[i] + d * g * g * (3 - 2 * g); } else if (own[i] && calm[own[i] - 1]) { still[i] = 1; if ((finish[regions[own[i] - 1].m] ?? finish.alloy)[4] > .8) { const d = clamp((Math.abs(tone[i] - B[i]) - 11) / (faint[i] ? 24 : 30)); R[i] = 0; const m = K[i] * d * d * (3 - 2 * d), dark = tone[i] < B[i]; tone[i] = 107.1 + (dark ? -72 : 60) * m; if (dark) print[i] = m; } else { const d = R[i] - lowR[i], e = tone[i] - lowT[i], g = clamp((Math.abs(d) / px - .03) / .12), u = clamp((Math.abs(e) - 4) / 14); R[i] = K[i] * d * g * g * (3 - 2 * g); tone[i] = 107.1 + K[i] * e * u * u * (3 - 2 * u); } }   // on bare steel a mark is burnt in: dark and dull, not a dent
        // On the side that shows the picture from behind, each mark is turned round where it stands. The boxes the photo came with are too loose for that: here each is drawn tight round what is left in it, and lines that stand together are turned as one.
        const tight = []; for (const { x, y, c, s, a, r, mine, name } of spots) {
          if (!mine.length) { if (name != null) tight.push({ word: words[name] }); continue; } const U = new Uint16Array(2 * r + 1), V = new Uint16Array(2 * r + 1); for (const o of mine) if (Math.abs(tone[o] - 107.1) > 10 || Math.abs(R[o]) > .1 * px) { const dx = o % w + .5 - x, dy = Math.floor(o / w) + .5 - y; U[Math.round(dx * c + dy * s) + r]++; V[Math.round(dy * c - dx * s) + r]++; }
          const ends = l => { let i = 0, j = 2 * r; while (i < j && l[i] < 2) i++; while (j > i && l[j] < 2) j--; return [i - r - 2.5, j - r + 2.5]; }, [u0, u1] = ends(U), [v0, v1] = ends(V); if (u1 - u0 < 4 || v1 - v0 < 4) continue; const p = x * c + y * s, q = y * c - x * s; tight.push({ a, c, s, b: [u0 + p, v0 + q, u1 + p, v1 + q] }); }
        for (let i = 0; i < tight.length; i++) for (let j = i + 1; j < tight.length; j++) { const A = tight[i], B = tight[j]; if (!A.b || !B.b || Math.abs(A.a - B.a) > .05) continue; const [p, q] = [A.b, B.b], gap = Math.min(p[2] - p[0], p[3] - p[1], q[2] - q[0], q[3] - q[1]) / 2; if (Math.max(p[0], q[0]) - Math.min(p[2], q[2]) > gap || Math.max(p[1], q[1]) - Math.min(p[3], q[3]) > gap) continue; A.b = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]; tight.splice(j, 1); i = -1; break; }
        // A wider box round words, given by hand, takes the place of theirs.
        const wider = regions.flatMap(r => (r.turn ?? []).map(([x, y, u, v]) => [X(x - u), Y(y - v), X(x + u), Y(y + v)])); for (let i = tight.length; i--;) if (tight[i].b) { const { b, c, s } = tight[i], p = (b[0] + b[2]) / 2, q = (b[1] + b[3]) / 2, x = p * c - q * s, y = p * s + q * c; if (wider.some(o => x > o[0] && x < o[2] && y > o[1] && y < o[3])) tight.splice(i, 1); }
        signs = regions.flatMap(r => (r.turn ?? []).map(([x, y, u, v, a = 0]) => { const k = 1000 / span; return [(X(x) - pad) * k, (Y(y) - pad) * k * px / py, u * px * k, v * py * k, a]; })).concat(tight.map(({ word, a, c, s, b }) => { if (word) return word; const p = (b[0] + b[2]) / 2, q = (b[1] + b[3]) / 2, k = 1000 / span, x = (p * c - q * s - pad) * k, y = (p * s + q * c - pad) * k * px / py; return [flip ? 1000 - x : x, y, (b[2] - b[0]) / 2 * k, (b[3] - b[1]) / 2 * k, (flip ? -a : a) * 180 / Math.PI]; }));
      }
      const cut = smooth(R, w, h, 2.2 * px), soft = smooth(tone, w, h, 5 * px), ground = regions.some(r => r.as === 'blade' && r.cut == null), names = [...new Set([...regions.map(r => finish[r.m] ? r.m : 'alloy'), ...ground ? ['honed'] : []])], tall = h + names.length, o2 = new Uint8Array(w * tall * 4), b2 = new Uint8Array(w * tall * 4), looks = [regions[0], ...regions].map(r => finish[r.m] ?? finish.alloy), root2 = Float32Array.from({ length: 4097 }, (_, i) => Math.sqrt(i / 4096) * 255), k4 = v => v >= 1 ? 255 : root2[v * 4096 + .5 | 0], curves = new Map(), curve = p => { let c = curves.get(p); if (!c) curves.set(p, c = Float32Array.from({ length: 1025 }, (_, i) => Math.pow(i / 1024 / .42, p))); return c; }, bent = looks.map(f => curve(f[5] ?? 1.5));
      const plainly = carved && quiet(carved, looks, own, w, h, pad, words, flip, R, cut), kin = carved && nearest(own, w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, o = i * 4, f = looks[own[i]]; if (carved && !still?.[i] && !(ink?.[i] > 0)) { const j = kin[i], q = own[j]; plainly(i, x, y, looks[q], q, soft[j], tone[j], o2, b2, k4, bent[q]); continue; } const up = R[y ? i - w : i], down = R[y < h - 1 ? i + w : i], back = R[x ? i - 1 : i], fore = R[x < w - 1 ? i + 1 : i]; let gx = (back - fore) / 2, gy = (up - down) / 2; gx = gx > 3 ? 3 : gx < -3 ? -3 : gx; gy = gy > 3 ? 3 : gy < -3 ? -3 : gy;
        const l = Math.sqrt(gx * gx + gy * gy + 1), k = clamp(((E[i] < D[i] ? E[i] : D[i]) - px) / (3 * px)), s0 = soft[i], v = (still?.[i] ? tone[i] < 30 ? 30 : tone[i] > 210 ? 210 : tone[i] : mix(s0 < 60 ? 60 : s0 > 150 ? 150 : s0, tone[i], k)) / 255, dip = R[i] - cut[i], proud = clamp(dip / (1.5 * px) - .12), s = bent[own[i]][v * 1024 + .5 | 0] * (1 + 1.5 * proud), da = near[i] - Z[i], db = far[i] - Z[i], open = (dip < 0 ? clamp(1 + dip / (2.6 * px)) : 1) * clamp(1 - (da > 0 ? da / (34 * px) : 0) - (db > 0 ? db / (120 * px) : 0), .25, 1);
        o2[o] = k4(f[0] * s); o2[o + 1] = k4(f[1] * s); o2[o + 2] = k4(f[2] * s); o2[o + 3] = (.25 + .75 * open) * 255; b2[o] = (gx / l * .5 + .5) * 255; b2[o + 1] = (gy / l * .5 + .5) * 255; b2[o + 2] = clamp(f[3] + (.42 - v) * .35 - .16 * proud, .08, 1) * 255; b2[o + 3] = f[4] * (print ? 1 - .3 * print[i] : 1) * 255;
        if (ink && ink[i] > 0) { const q = ink[i]; for (let c = 0; c < 3; c++) o2[o + c] = k4(mix(f[c] * s, lead[c], q)); b2[o + 2] = mix(b2[o + 2], lead[3] * 255, q); b2[o + 3] = mix(b2[o + 3], lead[4] * 255, q); }
      }
      names.forEach((m, r) => { const f = finish[m]; for (let x = 0; x < w; x++) { const i = ((h + r) * w + x) * 4; for (let c = 0; c < 3; c++) o2[i + c] = Math.sqrt(f[c]) * 255; o2[i + 3] = 255; b2[i] = b2[i + 1] = 128; b2[i + 2] = f[3] * 255; b2[i + 3] = f[4] * 255; } });
      const bare = left?.bare.map(([p, m]) => ({ p, m })) ?? []; return { ...pack(solids(loops, regions, skip, left && { no: left.no, bare }), { w, h, pad, px, py, box }, [...regions, ...bare, ...ground ? [{ m: 'honed' }] : []].map(r => names.indexOf(finish[r.m] ? r.m : 'alloy')), tall), tone: o2, bump: b2, w, h: tall, true: 1, ...signs && { signs } };
    }
    /**
     * For every point the nearest one that belongs to a region, itself if it does. The rounded back of a stock reads its color from the very rim of the picture, where no region reaches: without this it would come out in stripes of whatever the first region is made of.
     */
    function nearest(own, w, h) {
      const n = w * h, at = new Int32Array(n), d = new Uint16Array(n).fill(60000), take = (i, j) => { if (d[j] + 1 < d[i]) { d[i] = d[j] + 1; at[i] = at[j]; } }; for (let i = 0; i < n; i++) { at[i] = i; if (own[i]) d[i] = 0; }
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (d[i]) { if (x) take(i, i - 1); if (y) take(i, i - w); } for (let y = h - 1, i = n - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) if (d[i]) { if (x < w - 1) take(i, i + 1); if (y < h - 1) take(i, i + w); } return at;
    }
    /**
     * One point's color and lean where Blender has baked them. The photograph's small lights and shades came from the shape, and the shape is there now: so away from lettering, wood and laminate only part of them stays,
     * or every edge would be shaded twice. Edges that stand out are a little paler and smoother, by what they are made of.
     * The light in those photographs came from above, so an upright line hardly shows in the shape: a part of the old relief (was, less its own blurred self) brings the thin ones back.
     * cut: a groove is dark inside. From arm's length its two walls fall into one point and cancel out, and that shade is all that is left of it. flat: where nothing leans for some points around, the faint rest is only the photograph's grain.
     */
    function quiet({ sx, sy, open, knife }, looks, own, w, h, pad, words, flip, was, broad) {
      const n = w * h, say = new Uint8Array(n), s = (w - pad * 2) / 1000, shine = looks.map(f => knife || f[4] < .8 ? 0 : clamp((f[0] * .3 + f[1] * .59 + f[2] * .11 - .06) / .08)), keep = looks.map((f, k) => f[4] < .3 && f[0] > f[2] * 3 || f[5] >= 1.85 ? 1 : mix(.5, .4, shine[k])); for (const [x0, y, u, v, a = 0] of words ?? []) { const x = flip ? 1000 - x0 : x0, t = (flip ? -a : a) * Math.PI / 180, c = Math.cos(t), d = Math.sin(t), X = pad + x * s, Y = pad + y * s, r = Math.hypot(u, v) * s + 2; for (let j = Math.max(0, Math.floor(Y - r)); j < Math.min(h, Y + r); j++) for (let i = Math.max(0, Math.floor(X - r)); i < Math.min(w, X + r); i++) { const p = i + .5 - X, q = j + .5 - Y; if (Math.abs(p * c + q * d) < u * s + 1 && Math.abs(q * c - p * d) < v * s + 1) say[j * w + i] = 1; } }
      const [ax, ay, bx, by, lit] = knife ? [.45, .16, .45, .16, .7] : [.5, .3, .9, .7, .2], lean = new Float32Array(n), deep = new Float32Array(n); let grain = null, round = null, soft = null; for (let i = 0; i < n; i++) lean[i] = Math.sqrt(sx[i] * sx[i] + sy[i] * sy[i]); for (let i = 0; i < n; i++) deep[i] = Math.abs(was[i] - broad[i]); if (shine.some(v => v > 0)) polish(); const near = smooth(lean, w, h, 5), stir = smooth(deep, w, h, 6);
      /* On bright steel every speck shows. What the photograph has there is grain and the studio's own reflections: so each point takes the mean along whichever of eight lines through it says most. A cut stays, and comes out clean; grain cancels out. What is hollow without an edge, like the flute of a cylinder, comes back from the photograph blurred (soft). Lettering is left as it is. */
      function polish() {
        const D = Float32Array.from(was, (v, i) => v - broad[i]), X = sx.slice(), Y = sy.slice(), R = 5, ways = Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 8; return Array.from({ length: 2 * R + 1 }, (_, i) => Math.round(Math.cos(a) * (i - R)) + Math.round(Math.sin(a) * (i - R)) * w); }); grain = D.slice(); soft = smooth(D, w, h, 3); round = smooth(Float32Array.from(open), w, h, 8);
        for (let y = R; y < h - R; y++) for (let x = R, i = y * w + R; x < w - R; x++, i++) {
          const q = shine[own[i]]; if (!(q > 0) || say[i]) continue; let best = -1, a = 0, b = 0, c = 0; for (const way of ways) { let u = 0, v = 0, z = 0; for (let j = 0; j < way.length; j++) { const o = i + way[j]; u += X[o]; v += Y[o]; z += D[o]; } const m = Math.abs(u) + Math.abs(v) + Math.abs(z); if (m > best) { best = m; a = u; b = v; c = z; } }
          a /= 2 * R + 1; b /= 2 * R + 1; c /= 2 * R + 1; const l = Math.sqrt(a * a + b * b), g = clamp((l - .08) / .22); /* a cut leans .6 and more, the edge of a light in the studio .1 to .3 */ sx[i] = mix(X[i], a * g, q); sy[i] = mix(Y[i], b * g, q); lean[i] = Math.sqrt(sx[i] * sx[i] + sy[i] * sy[i]); grain[i] = mix(D[i], Math.sign(c) * Math.max(0, Math.abs(c) - .08), q); deep[i] = Math.abs(grain[i]);
        }
      }
      return (i, x, y, f, k, s0, t, tone, bump, root, curve) => {
        const o = i * 4, lean0 = near[i], flat = say[i] || knife ? 1 : lean0 < .012 ? 0 : lean0 > .05 ? 1 : (lean0 - .012) / .038, inside = x && y && x < w - 1 && y < h - 1, d = grain ? j => grain[j] : j => was[j] - broad[j], q = shine[k], some = v => v > 1.4 ? 1.4 : v < -1.4 ? -1.4 : v, deepens = say[i] ? 1 - .1 * q : 1, a = deepens * (sx[i] * flat + (inside ? some(d(i - 1) - d(i + 1)) * (f[4] > .86 ? bx : ax) : 0) + (soft && q && !say[i] && x > 2 && x < w - 3 ? .7 * q * some(soft[i - 3] - soft[i + 3]) : 0)), b = deepens * (sy[i] * flat + (inside ? some(d(i - w) - d(i + w)) * (f[4] > .86 ? by : ay) : 0) + (soft && q && !say[i] && y > 2 && y < h - 3 ? .7 * q * some(soft[i - 3 * w] - soft[i + 3 * w]) : 0)), l = Math.sqrt(a * a + b * b + 1), mid = s0 < 60 ? 60 : s0 > 150 ? 150 : s0, even = q ? mix(mid, 107, q * .8 * clamp((s0 - 35) / 30)) : mid, at = say[i] ? mix(1, .9, q) : keep[k], v = (even + (t - s0) * at + (s0 - mid) * (knife ? at : .5) * (1 - .5 * q)) / 255, proud = inside ? clamp((sx[i + 1] - sx[i - 1] + sy[i + w] - sy[i - w]) * .8 - .12) : 0, cut = knife ? 0 : clamp((-d(i) - .05) * (stir[i] > .05 ? Math.max(1.2, Math.min(3, .36 / stir[i])) : 1.2)) * (f[0] > f[2] * 3 ? .2 : 1 - (say[i] ? .3 : .5) * q), c = curve[v * 1024 + .5 | 0] * (1 + lit * proud) * (1 - .55 * cut);
        tone[o] = root(f[0] * c); tone[o + 1] = root(f[1] * c); tone[o + 2] = root(f[2] * c); tone[o + 3] = (.16 * 255 + .84 * (say[i] && round && round[i] > open[i] ? mix(open[i], round[i], .7 * q) : open[i])) * (1 - .55 * cut); bump[o] = (a / l * .5 + .5) * 255 + .5; bump[o + 1] = (b / l * .5 + .5) * 255 + .5; bump[o + 2] = clamp(f[3] + (.42 - v) * .30 - .10 * proud, .08, 1) * 255; bump[o + 3] = f[4] * 255;
      };
    }
    /** within(), a run at a time: each is told the first point, the one after the last, and the row. */
    function runs(p, w, h, each) {
      const n = p.length / 2; let lo = h, hi = 0; for (let i = 1; i < p.length; i += 2) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
      for (let y = Math.max(0, Math.floor(lo)); y < Math.min(h, Math.ceil(hi) + 1); y++) { const c = [], q = y + .5; for (let i = 0; i < n; i++) { const j = (i + 1) % n, y1 = p[i * 2 + 1], y2 = p[j * 2 + 1]; if ((y1 <= q) !== (y2 <= q)) c.push(p[i * 2] + (q - y1) / (y2 - y1) * (p[j * 2] - p[i * 2])); } c.sort((a, b) => a - b); for (let i = 0; i + 1 < c.length; i += 2) { const a = Math.max(0, Math.ceil(c[i] - .5)), b = Math.min(w, Math.ceil(c[i + 1] - .5)); if (b > a) each(y * w + a, y * w + b, y); } }
    }
    /** distance(), for when only what is nearer than `most` counts (anything past that just comes out large): from every outside point at the edge to all it can reach, or, when that is more work, handed from neighbor to neighbor. */
    function nearby(m, w, h, most) {
      const n = w * h, out = new Float32Array(n), r = Math.ceil(most), edge = []; for (let i = 0; i < n; i++) if (m[i]) out[i] = 1e9;
      for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) if (!m[i] && (x && m[i - 1] || x < w - 1 && m[i + 1] || y && m[i - w] || y < h - 1 && m[i + w])) edge.push(i);
      if (edge.length * r * r * 3 < n * 12) {
        const half = Int32Array.from({ length: 2 * r + 1 }, (_, j) => Math.sqrt(r * r - (j - r) ** 2)); for (const i of edge) { const x = i % w, y = (i - x) / w; for (let j = Math.max(-r, -y), top = Math.min(r, h - 1 - y); j <= top; j++) { const e = half[j + r], a = Math.max(-e, -x), b = Math.min(e, w - 1 - x), o = i + j * w, jj = j * j; for (let k = a; k <= b; k++) { const d = jj + k * k; if (d < out[o + k]) out[o + k] = d; } } }
        for (let i = 0; i < n; i++) out[i] = Math.sqrt(out[i]); return out;
      }
      const dx = new Int16Array(n), dy = new Int16Array(n), FAR = 16384; for (let i = 0; i < n; i++) if (m[i]) dx[i] = FAR;
      const from = (i, j, sx, sy) => { if (dx[j] === FAR) return; const x = dx[j] + sx, y = dy[j] + sy, d = x * x + y * y; if (d < out[i]) { out[i] = d; dx[i] = x; dy[i] = y; } };
      for (let y = 0; y < h; y++) { const r = y * w; for (let x = 0; x < w; x++) { const i = r + x; if (!m[i]) continue; if (x) from(i, i - 1, 1, 0); if (y) { from(i, i - w, 0, 1); if (x) from(i, i - w - 1, 1, 1); if (x < w - 1) from(i, i - w + 1, 1, 1); } } for (let x = w - 2; x >= 0; x--) { const i = r + x; if (m[i]) from(i, i + 1, 1, 0); } }
      for (let y = h - 1; y >= 0; y--) { const r = y * w; for (let x = w - 1; x >= 0; x--) { const i = r + x; if (!m[i]) continue; if (x < w - 1) from(i, i + 1, 1, 0); if (y < h - 1) { from(i, i + w, 0, 1); if (x) from(i, i + w - 1, 1, 1); if (x < w - 1) from(i, i + w + 1, 1, 1); } } for (let x = 1; x < w; x++) { const i = r + x; if (m[i]) from(i, i - 1, 1, 0); } }
      for (let i = 0; i < n; i++) out[i] = Math.sqrt(out[i]); return out;
    }
    /** blur(), row by row in both directions. */
    function smooth(v, w, h, r) {
      r = Math.max(1, Math.round(r)); const n = w * h, k = 1 / (2 * r + 1), sum = new Float64Array(w); let a = Float32Array.from(v), b = new Float32Array(n);
      for (let t = 0; t < 2; t++) {
        for (let y = 0; y < h; y++) { const o = y * w, e = o + w - 1; let s = a[o] * r; for (let i = 0; i <= r; i++) s += a[o + i > e ? e : o + i]; for (let x = 0; x < w; x++) { const i = o + x; b[i] = s * k; s += a[i + r + 1 > e ? e : i + r + 1] - a[i - r < o ? o : i - r]; } }
        sum.fill(0); for (let j = -r; j <= r; j++) { const o = clamp(j, 0, h - 1) * w; for (let x = 0; x < w; x++) sum[x] += b[o + x]; }
        for (let y = 0; y < h; y++) { const o = y * w, p = Math.min(h - 1, y + r + 1) * w, q = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { a[o + x] = sum[x] * k; sum[x] += b[p + x] - b[q + x]; } }
      }
      return a;
    }

    /**
     * What a side view can't show, built from measurements and set on a photographed gun: rails with their true slots, sights with a real notch or ring, the plate
     * at the back of a slide, a handle to pull. list: [kind, numbers ...], from solids.js. KIT.maker makes the solids, as for the parts of the custom rifles. own: which entry each corner is from.
     */
    function fittings(list, KIT) {
      if (!KIT?.maker) return null; KIT.FITS ??= ['tan', 'stone', 'satin', 'coated', 'olive', 'umber', 'taupe', 'sand', 'slate', 'navy', 'blue', 'bronze', 'wood', 'laminate']; let k = null; const { rail, rect, circle } = KIT.shapes, FRONT = (u, v, w) => [w, v, u], TOP = (u, v, w) => [u, w, v], pts = l => l.length && l[0].length === undefined ? boxed(l) : l, had = KIT.FINISHES.length, v = [], idx = [], own = [];
      const both = f => { f(1); f(-1); }, dot = (x, y, z, r, f) => k.lathe([x, y, z], [-1, 0, 0], [[-1, r + .9, 'dark'], [.25, r + .9, 'dark'], [.25, r, f], [.5, r * .96, f]], { around: 24 });
      const MAKE = {
        /** x from and to, top, bottom, finish: slots 20.6 wide every 39.37 (10 mm), as the standard has it */
        rail(x0, x1, top, low, f = 'alloy') { const P = 39.37, n = Math.floor((x1 - x0 - 12) / P), from = x0 + (x1 - x0 - (n - 1) * P - 20.6) / 2, slots = Array.from({ length: Math.max(0, n) }, (_, i) => from + i * P); rail(k, x0, x1, top, Math.max(low, top + 28), slots, { f, foot: 31 }); },
        /** a pistol's rear sight: where it is, half its width, how it is marked */
        notch(x0, top, x1, base, t, mark, f = 'steel', wide = 7.2) {
          const h = base - top, deep = Math.min(11, h * .55), L = x1 - x0, back = Math.min(L * .4, 26), side = (y0, y1, z0, z1, c) => k.prism([[x0 + .5, y0], [x0 + back, y0], [y0 > top + .1 ? x0 + back + (x1 - x0 - back) * (y0 - top) / h : x0 + back + .1, y0], [x0 + back + (x1 - x0 - back) * (y1 - top) / h, y1], [x0, y1]], z0, z1, { c, f });
          side(top + deep, base + 1, -t, t, .9); both(s => side(top, top + deep + .02, s * wide, s * t, .9)); const y = top + deep * .62;
          if (mark === 'outline') { const m = 'part mark', o = wide + 1.2, w = 2.3; both(s => k.box(x0 - .35, top + 1.6, s > 0 ? o : -o - w, x0 + 2, top + deep + 3.4, s > 0 ? o + w : -o, { c: .2, f: m })); k.box(x0 - .35, top + deep + 1.2, -o - w, x0 + 2, top + deep + 3.5, o + w, { c: .2, f: m }); } else if (mark === 'dots') both(s => dot(x0 + .3, y, s * (wide + (t - wide) * .42), 3.7, 'part mark')); else for (let i = 0; i < 4; i++) both(s => k.box(x0 - .5, top + 2 + i * 3.1, s > 0 ? wide + 1.4 : -t + 1.4, x0 + 1, top + 3.6 + i * 3.1, s > 0 ? t - 1.4 : -wide - 1.4, { c: .3, f }));
        },
        /** the front sight: a blade with a sloped back, or a square one, and its dot */
        blade(x0, top, x1, base, t, mark, f = 'steel') { const h = base - top, L = x1 - x0, ramp = mark === 'plain' ? .5 : .12; k.prism([[x0 + L * ramp, top], [x0 + L * Math.max(.55, ramp + .1), top], [x1, base + 1], [x0, base + 1]], -t, t, { c: .9, f }); if (mark !== 'plain') dot(x0 + L * ramp * Math.min(.5, 6 / h) + .1, top + 6.4, 0, Math.min(4.2, t * .62), mark === 'red' ? 'part red' : 'part mark'); },
        /** the plate that closes the back of a striker-fired pistol's slide: x at its top and at its bottom, y from and to, half its width */
        plate(xa, xb, y0, y1, t, f = 'polymer') { const lean = (u, v, w) => [xa + (xb - xa) * (v - y0) / (y1 - y0) + w, v, u]; k.prism(rect(-t - 1.1, y0 - 1.1, t + 1.1, y1 + 1.1, 9, 5), 1, -.12, { c: 0, f: 'dark', to: lean }); k.prism(rect(-t, y0, t, y1, 8, 5), 1, -.7, { c: .5, f, to: lean }); },
        /** a rear sight with a ring between two wings. l: its outline from the side */
        ring(l, t, y, r, f = 'steel') {
          const p = pts(l), x = p.map(q => q[0]), Y = p.map(q => q[1]), x0 = Math.min(...x), x1 = Math.max(...x), top = Math.min(...Y), low = Math.max(...Y), xm = p.filter(q => q[1] < top + (low - top) * .3).reduce((s, q, _, a) => s + q[0] / a.length, 0), foot = Math.min(low - 4, y + r + 7);
          both(s => k.prism(p, s * (t - 6), s * t, { c: 1.1, f })); const under = p.map(q => [q[0], Math.max(q[1], foot)]); k.box(x0 + 2, foot, -t + 5.5, x1 - 2, low, t - 5.5, { c: 1.4, f }); k.box(xm - 6, y + r, -9, xm + 6, foot + 2, 9, { c: 1.2, f }); k.prism(circle(0, y, r, 40), xm - 3.2, xm + 3.2, { to: FRONT, c: 1.3, f, holes: [circle(0, y, r * .56, 32)] }); k.lathe([xm + 1, y + r + 4, t - 1], [0, 0, 1], [[0, 9, f], [5, 9, f], [6, 8, f]], { around: 22 });
        },
        /** a post between two ears. p: the outline from the side, ears: below which height it is one solid block */
        tower(l, t, y, f = 'steel') { const p = pts(l), top = Math.min(...p.map(q => q[1])), up = p.filter(q => q[1] < y), xm = (Math.min(...up.map(q => q[0])) + Math.max(...up.map(q => q[0]))) / 2; both(s => k.prism(cutAt(p, y, -1), s * (t - 5), s * t, { c: 1.2, f })); k.prism(cutAt(p, y, 1), -t, t, { c: 1.2, f }); k.lathe([xm, y + 4, 0], [0, -1, 0], [[0, 6, f], [7, 6, f], [8, 3.4, f], [y - top - 5, 3.2, f], [y - top - 4, 2.7, f]], { around: 20 }); },
        /** a leaf sight: its outline, with a notch cut in the end you look over */
        leaf(l, t, wide = 5.5, f = 'steel') { const p = pts(l), x0 = Math.min(...p.map(q => q[0])), top = Math.min(...p.filter(q => q[0] < x0 + 30).map(q => q[1])), low = Math.max(...p.filter(q => q[0] < x0 + 30).map(q => q[1])), h = Math.min(12, (low - top) * .4); k.prism(p.map(q => [q[0], q[0] < x0 + 40 ? Math.max(q[1], top + h) : q[1]]), -t, t, { c: 1.2, f }); both(s => k.box(x0 + 1, top, s > 0 ? wide : -t, x0 + 13, top + h + 1, s > 0 ? t : -wide, { c: .8, f })); },
        /** an AR's charging handle, seen from above: a shaft, the two wings of its handle and the latch on the left. x: its back end, y: its middle, w: half its width */
        charge(x, y, w, L = 260, f = 'alloy') { const h = 9.5; k.prism([[x, -20], [x + 3, -w + 14], [x + 9, -w + 2], [x + 20, -w], [x + 34, -w + 3], [x + 42, -23], [x + 62, -21], [x + L, -21], [x + L, 21], [x + 62, 21], [x + 42, 23], [x + 34, w - 3], [x + 20, w], [x + 9, w - 2], [x + 3, w - 14], [x, 20]], y - h, y + h, { to: TOP, c: 2.2, round: 2, f }); both(s => { for (let i = 0; i < 5; i++) k.box(x + 13 + i * 4.6, y - h + 3, s > 0 ? w - 1 : -w - .9, x + 15.4 + i * 4.6, y + h - 3, s > 0 ? w + .9 : -w + 1, { c: .5, f }); k.lathe([x + 27, y - h - .6, s * 30], [0, 1, 0], [[0, 4.4, 'steel'], [1.4, 5, 'steel'], [4, 5, 'steel']], { around: 18 }); }); k.box(x - .4, y - h + 4, -16, x + 3, y + h - 4, 16, { c: 1.2, f }); },
        /** the end of the barrel where it fills the slide's port, seen from above and from the right: a line around it, and a face of its own. low: how far down the port goes, t, e: the slide's half width and how round its shoulders are. low0: the slide's lower edge when it is one round shape, with e as in barrel() */
        hood(x0, x1, top, low, t, e, f = 'steel', low0 = 0) {
          const round = (r, y1) => { const m = (top + low0) / 2, R = (low0 - top) / 2, at = a => [(t + r) * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / e), m - (R + r) * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / e)], o = []; for (let i = -7; i <= 40; i++) { const q = at(i / 40 * Math.PI * (i < 0 ? .62 : .75)); if (q[1] > y1) break; o.push(q); } o.push([o.at(-1)[0], y1], [t - 8, y1], [t - 8, top + 14], [0, top + 6], [o[0][0], o[0][1] + 5]); return o; };
          const S = low0 ? round : (r, y1) => { const R = Math.max(1.5, Math.min(e, t - 2) + r), o = [[-t * .46, top - r]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; o.push([t + r - R + R * Math.sin(a), top - r + R - R * Math.cos(a)]); } o.push([t + r, y1], [t - 8, y1], [t - 8, top + R + 4], [-t * .46, top + 5]); return o; };
          k.prism(S(.25, low), x0, x1, { to: FRONT, c: 0, f: 'dark' }); k.prism(S(.7, low - 1.6), x0 + 1.7, x1 - 1.7, { to: FRONT, c: .7, f });
        },
        /** a handle that sticks out to the right of a bolt: straight with a wider end, or (bent) a horn */
        handle(x, y, z0, z1, r, bent, f = 'steel') { const n = 9, path = Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [x + bent * t * t, y - bent * .25 * t * t, mix(z0, z1, t)]; }), ring = path.map((p, i) => { const t = i / (n - 1), q = r * (bent ? 1.12 - .3 * Math.sin(t * Math.PI) : t > .72 ? 1.14 : .9), h = i === n - 1 ? q * .8 : q; return Array.from({ length: 22 }, (_, j) => { const a = j / 22 * Math.PI * 2; return [p[0] + Math.cos(a) * h * (bent ? .8 : 1), p[1] + Math.sin(a) * h, p[2]]; }); }); k.loft(ring, { f, crease: 34 }); },
        /** a round hood over a front sight, open at both ends, with the blade inside */
        tunnel(x0, x1, y, rx, ry, base, f = 'steel') { const o = (a, b) => Array.from({ length: 36 }, (_, i) => { const q = i / 36 * Math.PI * 2; return [Math.cos(q) * a, y + Math.sin(q) * b]; }); k.prism(o(rx, ry), x0, x1, { to: FRONT, c: .8, f, holes: [o(rx - 3, ry - 3)] }); k.prism([[x0 + 30, y - ry * .3], [x0 + 42, y - ry * .3], [x1 - 8, base], [x0 + 22, base]], -3.2, 3.2, { c: .6, f }); k.lathe([x0 + 29.6, y - ry * .3 + 3.4, 0], [1, 0, 0], [[-.8, 3.1, 'part mark'], [2, 3.1, 'part mark']], { around: 20 }); },
        /** the left side of an AR's lower: the bolt catch over the magazine well */
        latch(x, y, t, f = 'steel') { k.prism([[x, y - 26], [x + 30, y - 30], [x + 36, y - 6], [x + 20, y + 4], [x + 18, y + 40], [x + 4, y + 40], [x + 2, y + 2], [x - 4, y - 6]], -t + 1, -t - 7, { c: 1.6, f }); for (let i = 0; i < 4; i++) k.box(x + 4, y - 24 + i * 5.4, -t - 8.4, x + 28, y - 21.4 + i * 5.4, -t - 6, { c: .5, f }); k.lathe([x + 11, y + 14, -t], [0, 0, -1], [[0, 4, f], [8.4, 4, f], [9, 3, f]], { around: 18 }); },
        box(x0, y0, z0, x1, y1, z1, f = 'steel', c = 1.5) { k.box(x0, y0, z0, x1, y1, z1, { c, f }); },
        disc(x, y, z, way, r, h, f = 'steel') { k.lathe([x, y, z], way, [[-1, r, f], [h - .8, r, f], [h, r - .8, f]], { around: 28 }); },
      };
      /** A part of the custom rifles, from the same builder (kitparts.js). what: { circle: [[x, y, r] ...], rect: [[x, y, width, height] ...] }, the few places it reads from its drawing. wide: how much wider than an AR's lower this one is, on each side. f: its finish, when it is not the builder's own. */
      const shared = (role, box, what = {}, wide = 0, f = null) => {
        const svg = [...(what.circle ?? []).map(([x, y, r]) => `<circle class="h" cx="${x}" cy="${y}" r="${r}"/>`), ...(what.rect ?? []).map(([x, y, w, h]) => `<rect class="h" x="${x}" y="${y}" width="${w}" height="${h}"/>`)].join('') || '<g></g>', p = KIT.partFor({ role, svg, box, sku: '', name: '' }), r = p?.make(); if (!r) return null; const o = Float32Array.from(r.v), L = KIT.FINISHES.length, own = f && KIT.FINISHES.indexOf('alloy');
        for (let i = 0; i < o.length; i += 8) { o[i] += p.at[0]; o[i + 1] += p.at[1]; if (Math.abs(o[i + 2]) > 30) o[i + 2] += Math.sign(o[i + 2]) * wide; if (f && Math.floor(o[i + 7] * L) === own) o[i + 7] = (KIT.FINISHES.indexOf(f) + .5) / L; } return { v: o, idx: r.idx };
      };
      try {
        for (const f of KIT.FITS) if (!KIT.FINISHES.includes(f)) KIT.FINISHES.push(f);
        list.forEach(([kind, ...more], n) => {
          let r; if (kind === 'part') r = shared(...more); else { k = KIT.maker(); MAKE[kind]?.(...more); r = k.done(0, 1); } if (!r) return; const at = v.length / 8; for (const q of r.v) v.push(q); for (const q of r.idx) idx.push(q + at); for (let i = 0; i < r.v.length / 8; i++) own.push(n); });
        return idx.length ? { v: new Float32Array(v), idx: new Uint32Array(idx), own: Uint8Array.from(own), names: [...KIT.FINISHES] } : null;
      } finally { KIT.FINISHES.length = had; }
    }
    /** The part of an outline above (way -1) or below (way 1) a height. */
    function cutAt(p, y, way) { const o = [], inn = q => (q[1] - y) * way >= 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (inn(a)) o.push(a); if (inn(a) !== inn(b)) { const t = (y - a[1]) / (b[1] - a[1]); o.push([a[0] + (b[0] - a[0]) * t, y]); } }); return o; }
    /**
     * A sword from swords.js with a ground edge: along the line where the two sides of the blade meet runs a narrow bright bevel on each side, whose normals lean from the edge to the side,
     * so some of it always finds a lamp. rows: the names of its finishes; the edge gets a row of its own after them. A sword of more than `most` triangles is thinned first, and never the blade itself.
     */
    function hone({ v, idx, ...rest }, rows, most = 36000, W = 3.4) {
      const steel = rows.map(r => /^sw-(ji|spine|ha|nioi|point|.*-[ef])$/.test(r)), slim = idx.length / 3 > most ? thin({ v, idx }, most, i => steel[Math.min(rows.length - 1, Math.floor(v[i * 8 + 7] * rows.length))]) : { v, idx }; v = slim.v; idx = slim.idx;
      const all = rows.length, n = v.length / 8, name = i => rows[Math.min(all - 1, Math.floor(v[i * 8 + 7] * all))], keen = new Set(rows.filter(r => /^sw-(ha|.*-e)$/.test(r))), at = placesOf(v), pos = p => [v[p * 8], v[p * 8 + 1], v[p * 8 + 2]], less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(q => q / l); };
      // Its edge: sides of triangles that lie in the middle plane, with one face looking left and one looking right.
      const T = []; for (let i = 0; i < idx.length; i += 3) if (keen.has(name(idx[i]))) T.push(i); const sides = new Map(), key = (a, b) => a < b ? a * 1e6 + b : b * 1e6 + a, flat = p => Math.abs(v[p * 8 + 2]) < .01;
      for (const i of T) { const t = [idx[i], idx[i + 1], idx[i + 2]], z = t.reduce((s, p) => s + v[p * 8 + 2], 0); if (Math.abs(z) < .01) continue; for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3]; if (!flat(a) || !flat(b) || at[a] === at[b]) continue; const k = key(at[a], at[b]); let s = sides.get(k); if (!s) sides.set(k, s = { a: at[a], b: at[b] }); s[z > 0 ? 'up' : 'down'] = i; } }
      const faceOf = i => unit(cross(less(pos(idx[i + 1]), pos(idx[i])), less(pos(idx[i + 2]), pos(idx[i])))), line = [...sides.values()].filter(s => { if (s.up == null || s.down == null) return false; const f = faceOf(s.up), g = faceOf(s.down); return Math.abs(f[2]) > .3 && Math.abs(g[2]) > .3; }); if (!line.length) return { v, idx, ...rest };
      const next = new Map(); for (const s of line) for (const [p, q] of [[s.a, s.b], [s.b, s.a]]) next.set(p, [...next.get(p) ?? [], q]);
      // How far in the bevel goes from each point of the edge, on each side: along the face, at right angles to the edge.
      const deep = new Map(), run = new Map(); for (const [p, qs] of next) { const P = pos(p), far = qs.map(q => unit(less(pos(q), P))); run.set(p, unit(far.length > 1 ? less(far[0], far[1]) : far[0])); }
      for (const i of T) { const t = [idx[i], idx[i + 1], idx[i + 2]], z = t.reduce((s, p) => s + v[p * 8 + 2], 0) > 0 ? 1 : -1; for (const a of t) if (next.has(at[a])) for (const b of t) if (!flat(b)) { const d = less(pos(b), pos(at[a])), l = Math.hypot(...d), c = Math.abs(dot(d, run.get(at[a]))) / l, k = `${at[a]}:${z}`, was = deep.get(k); if (!was || c < was.c) deep.set(k, { c, d: d.map(q => q / l), w: Math.min(W, l * .62) }); } }
      const V = [...v], I = [...idx], moved = new Map(), inner = (p, z) => { const e = deep.get(`${p}:${z}`), P = pos(p); return P.map((q, i) => q + e.d[i] * e.w); };
      for (const i of T) { const t = [idx[i], idx[i + 1], idx[i + 2]], z = t.reduce((s, p) => s + v[p * 8 + 2], 0) > 0 ? 1 : -1; t.forEach((a, j) => { if (!next.has(at[a]) || !deep.has(`${at[a]}:${z}`)) return; const k = `${a}:${z}`; let m = moved.get(k); if (m == null) { m = V.length / 8; V.push(...inner(at[a], z), ...v.subarray(a * 8 + 3, a * 8 + 8)); moved.set(k, m); } I[i + j] = m; }); }
      const rim = new Map(), corner = (p, z, inn) => { const k = `${p}:${z}:${inn}`; let m = rim.get(k); if (m != null) return m; const e = deep.get(`${p}:${z}`), f = unit(cross(run.get(p), e.d)), g = f[2] * z < 0 ? f.map(q => -q) : f, a = inn ? .2 : .9, N = g.map((q, i) => q * Math.cos(a) - e.d[i] * Math.sin(a)); m = V.length / 8; V.push(...(inn ? inner(p, z) : pos(p)), ...N, v[p * 8 + 6], -1); rim.set(k, m); return m; };
      for (const s of line) for (const z of [1, -1]) { if (!deep.has(`${s.a}:${z}`) || !deep.has(`${s.b}:${z}`)) continue; const a = corner(s.a, z, 0), b = corner(s.b, z, 0), c = corner(s.b, z, 1), d = corner(s.a, z, 1); I.push(a, b, c, a, c, d); }
      const out = Float32Array.from(V); for (let i = 7; i < out.length; i += 8) out[i] = out[i] < 0 ? (all + .5) / (all + 1) : out[i] * all / (all + 1); return { v: out, idx: Uint32Array.from(I), ...rest, honed: line.length };
    }
    /** For each corner the first one that stands in the same place (to a fiftieth of a unit). */
    function placesOf(v) { const n = v.length / 8, seen = new Map(), at = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = ((Math.round(v[i * 8] * 50) + 524288) * 131072 + Math.round(v[i * 8 + 1] * 50) + 65536) * 65536 + Math.round(v[i * 8 + 2] * 50) + 32768; const p = seen.get(k); if (p == null) { seen.set(k, i); at[i] = i; } else at[i] = p; } return at; }
    /**
     * Fewer triangles for the same shape: places that say nothing (in the middle of something flat, or along a straight crease) join a neighbor, those that matter least first, until no more than `most` are left.
     * Creases, open rims and the borders between finishes stay where they are: a place may move only as far from every plane that ever met there as `tol`, all together, and light may turn there by a few degrees. leave(corner): not this one.
     */
    function thin({ v, idx, ...rest }, most, leave = () => false, tol = .3) {
      const at = placesOf(v), n = at.length, m = idx.length / 3, I = Uint32Array.from(idx), W = new Uint32Array(m * 3), live = new Uint8Array(m).fill(1), Q = new Float64Array(n * 10), dev = new Float32Array(n), fan = Array(n), pl = new Float64Array(8); const cos = Math.cos(.35), lim = tol * tol; let count = m;
      const plane = (ax, ay, az, bx, by, bz, cx, cy, cz, o) => { const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-7) return false; pl[o] = x / l; pl[o + 1] = y / l; pl[o + 2] = z / l; pl[o + 3] = -(x * ax + y * ay + z * az) / l; return true; };
      const face = (a, b, c, o) => plane(v[a * 8], v[a * 8 + 1], v[a * 8 + 2], v[b * 8], v[b * 8 + 1], v[b * 8 + 2], v[c * 8], v[c * 8 + 1], v[c * 8 + 2], o), add = (p, o) => { const a = pl[o], b = pl[o + 1], c = pl[o + 2], d = pl[o + 3], q = p * 10; Q[q] += a * a; Q[q + 1] += a * b; Q[q + 2] += a * c; Q[q + 3] += a * d; Q[q + 4] += b * b; Q[q + 5] += b * c; Q[q + 6] += b * d; Q[q + 7] += c * c; Q[q + 8] += c * d; Q[q + 9] += d * d; };
      const err = (p, to) => { const q = p * 10, x = v[to * 8], y = v[to * 8 + 1], z = v[to * 8 + 2]; return Q[q] * x * x + 2 * (Q[q + 1] * x * y + Q[q + 2] * x * z + Q[q + 3] * x + Q[q + 5] * y * z + Q[q + 6] * y + Q[q + 8] * z) + Q[q + 4] * y * y + Q[q + 7] * z * z + Q[q + 9]; };
      { const E = new Map(); for (let t = 0; t < m; t++) { const a = W[t * 3] = at[I[t * 3]], b = W[t * 3 + 1] = at[I[t * 3 + 1]], c = W[t * 3 + 2] = at[I[t * 3 + 2]]; if (a === b || b === c || a === c) { live[t] = 0; count--; continue; } for (const p of [a, b, c]) if (fan[p]) fan[p].push(t); else fan[p] = [t]; if (!face(a, b, c, 0)) continue; add(a, 0); add(b, 0); add(c, 0); for (let j = 0; j < 3; j++) { const p = W[t * 3 + j], q = W[t * 3 + (j + 1) % 3], k = p < q ? p * 1048576 + q : q * 1048576 + p, e = E.get(k); E.set(k, e === undefined ? t * 3 + j : e < 0 || Math.abs(v[I[e] * 8 + 7] - v[I[t * 3 + j] * 8 + 7]) > 1e-6 ? -1 - (e < 0 ? -1 - e : e) : -1e9); } }
        for (const e of E.values()) { if (e === -1e9) continue; const c = e < 0 ? -1 - e : e, t = Math.floor(c / 3), j = c % 3, p = W[c], q = W[t * 3 + (j + 1) % 3]; if (!face(W[t * 3], W[t * 3 + 1], W[t * 3 + 2], 0)) continue; if (plane(v[p * 8], v[p * 8 + 1], v[p * 8 + 2], v[q * 8], v[q * 8 + 1], v[q * 8 + 2], v[p * 8] + pl[0], v[p * 8 + 1] + pl[1], v[p * 8 + 2] + pl[2], 0)) { add(p, 0); add(q, 0); } } }   // an open rim, or where two finishes meet
      /** The best neighbor for a place to join: [error, neighbor, how far the light turns there, its corners and theirs], or null. */
      const best = p => {
        const ts = fan[p], near = [], mine = []; for (const t of ts) for (let j = 0; j < 3; j++) { const q = W[t * 3 + j]; if (q === p) { if (!mine.includes(I[t * 3 + j])) { if (leave(I[t * 3 + j])) return null; mine.push(I[t * 3 + j]); } } else if (!near.includes(q)) near.push(q); } let out = null;
        next: for (const q of near) {
          const e = err(p, q); if (e > lim || out && e >= out[0]) continue; let turn = 0, both = 0; const to = [];
          for (const c of mine) { let hit = -1, gap = 9; for (const t of ts) { const o = t * 3; if (I[o] !== c && I[o + 1] !== c && I[o + 2] !== c) continue; for (let j = 0; j < 3; j++) if (W[o + j] === q) { const i = I[o + j], a = Math.acos(clamp(v[c * 8 + 3] * v[i * 8 + 3] + v[c * 8 + 4] * v[i * 8 + 4] + v[c * 8 + 5] * v[i * 8 + 5], -1, 1)); if (a < gap) { gap = a; hit = i; } } } if (hit < 0) continue next; to.push(hit); if (gap > turn) turn = gap; } if (dev[p] + turn > .25) continue;
          for (const t of ts) { const o = t * 3, a = W[o], b = W[o + 1], c = W[o + 2]; if (a === q || b === q || c === q) { both++; continue; } if (!face(a === p ? q : a, b === p ? q : b, c === p ? q : c, 4)) continue next; if (face(a, b, c, 0) && pl[0] * pl[4] + pl[1] * pl[5] + pl[2] * pl[6] < cos) continue next; }
          let common = 0; for (const o of near) if (o !== q) for (const t of fan[o]) if (W[t * 3] === q || W[t * 3 + 1] === q || W[t * 3 + 2] === q) { common++; break; } if (common !== both) continue; out = [e, q, turn, mine, to];   // else the surface would fold onto itself
        } return out;
      };
      const plan = Array(n), stale = new Uint8Array(n).fill(1), busy = new Uint32Array(n); for (let pass = 1; pass < 60 && count > most; pass++) {
        const jobs = []; for (let p = 0; p < n; p++) { if (!fan[p]) continue; if (stale[p]) { plan[p] = best(p); stale[p] = 0; } if (plan[p]) jobs.push(p); } jobs.sort((a, b) => plan[a][0] - plan[b][0]); let done = 0;
        for (const p of jobs) {
          if (count <= most) break; if (busy[p] === pass) continue; const [, q, turn, mine, to] = plan[p], ts = fan[p]; if (ts.some(t => busy[W[t * 3]] === pass || busy[W[t * 3 + 1]] === pass || busy[W[t * 3 + 2]] === pass)) continue;
          for (const t of ts) { const o = t * 3; for (let j = 0; j < 3; j++) { busy[W[o + j]] = pass; stale[W[o + j]] = 1; } } for (const t of ts) { const o = t * 3; if (W[o] === q || W[o + 1] === q || W[o + 2] === q) { live[t] = 0; count--; for (let j = 0; j < 3; j++) { const c = W[o + j]; if (c !== p) fan[c] = fan[c].filter(x => x !== t); } } else { for (let j = 0; j < 3; j++) if (W[o + j] === p) { W[o + j] = q; I[o + j] = to[mine.indexOf(I[o + j])]; } fan[q].push(t); } } fan[p] = null; plan[p] = null; for (const t of fan[q]) for (let j = 0; j < 3; j++) stale[W[t * 3 + j]] = 1; for (let i = 0; i < 10; i++) Q[q * 10 + i] += Q[p * 10 + i]; dev[q] = Math.max(dev[q], dev[p] + turn); done++;
        } if (!done) break;
      }
      const out = new Uint32Array(count * 3), used = new Int32Array(n).fill(-1), keep = []; let o = 0; for (let t = 0; t < m; t++) if (live[t]) for (let j = 0; j < 3; j++) { const i = I[t * 3 + j]; if (used[i] < 0) { used[i] = keep.length; keep.push(i); } out[o++] = used[i]; } const V = new Float32Array(keep.length * 8); keep.forEach((i, k) => V.set(v.subarray(i * 8, i * 8 + 8), k * 8)); return { v: V, idx: out, ...rest };
    }
    /** Like sheet, but the surface runs at full height to the outline and a straight wall closes it, as a milled edge does. */
    function hull(mask, D, H, w, h, step, cover) {
      const m = sheet(mask, D, H, w, h, step, cover), n = m.pos.length / 3, nor = new Float32Array(n * 3), seen = new Map(), idx = m.idx, sd = (x, y) => { const i = clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1); return mask[i] ? D[i] : 0; };
      for (let i = 0; i < n; i++) nor[i * 3 + 2] = 1;
      for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = idx[i + k], b = idx[i + (k + 1) % 3], key = a < b ? a * n + b : b * n + a; if (seen.has(key)) seen.set(key, null); else seen.set(key, [a, b]); }
      const smoothD = blur(Float32Array.from(D, (v, i) => mask[i] ? Math.min(v, 12) : 0), w, h, 2), g = (x, y) => smoothD[clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1)], rim = new Map(), pos = [...m.pos], uv = [...m.uv], nn = [...nor], all = [...idx];
      const beside = (x, y) => { let z = 0, d = 9; for (let j = Math.floor(y) - 2; j <= y + 2; j++) for (let i = Math.floor(x) - 2; i <= x + 2; i++) { if (i < 0 || j < 0 || i >= w || j >= h || !mask[j * w + i]) continue; const r = Math.hypot(i - x, j - y); if (r < d) { d = r; z = H[j * w + i]; } } return z; };   // a sliver thinner than those steps
      const edge = a => { let r = rim.get(a); if (r) return r; const x = pos[a * 3], y = pos[a * 3 + 1]; let gx = g(x + 2, y) - g(x - 2, y), gy = g(x, y + 2) - g(x, y - 2); const l = Math.hypot(gx, gy) || 1; gx /= l; gy /= l; let z = 0; for (const s of [1.5, 3, 4.5]) { const X = clamp(Math.round(x + gx * s), 0, w - 1), Y = clamp(Math.round(y + gy * s), 0, h - 1); if (mask[Y * w + X]) { z = H[Y * w + X]; break; } } pos[a * 3 + 2] = z || beside(x, y); const deep = [9, 7, 5].find(s => sd(x + gx * s, y + gy * s) > s * .6) ?? 3, u = [clamp((x + gx * deep) / w), clamp((y + gy * deep) / h)], k = pos.length / 3;   // coloured from well inside: a photo's edge is pale from its backdrop
      for (const q of [z, 0]) { pos.push(x, y, q); uv.push(...u); nn.push(-gx, -gy, 0); } rim.set(a, r = [k, k + 1]); return r; };
      // Corners pulled onto the outline that no wall uses still belong at the top of it, or a flap would hang down inside.
      for (let a = 0; a < n; a++) if (pos[a * 3 + 2] === 0) { const x = pos[a * 3], y = pos[a * 3 + 1]; let gx = g(x + 2, y) - g(x - 2, y), gy = g(x, y + 2) - g(x, y - 2); const l = Math.hypot(gx, gy) || 1; for (const s of [1.5, 3, 4.5, 6.5, 9]) { const X = clamp(Math.round(x + gx / l * s), 0, w - 1), Y = clamp(Math.round(y + gy / l * s), 0, h - 1); if (mask[Y * w + X]) { pos[a * 3 + 2] = H[Y * w + X]; break; } } if (!pos[a * 3 + 2]) pos[a * 3 + 2] = beside(x, y); }
      for (const e of seen.values()) { if (!e) continue; const [a, b] = e.map(edge); all.push(a[0], a[1], b[1], a[0], b[1], b[0]); }
      return { pos, uv, idx: all, nor: nn };
    }
    /**
     * Sorts the triangles of one half by how squarely they face outward, so a view from the other side can stop drawing early, and adds a light copy
     * for the reflection in the wet floor. open: barrels and lenses, through which the inside of the other half shows, so what is near them always stays.
     */
    function rank({ v, idx, ...rest }, open = [], away = true) {
      const n = idx.length / 3, kind = new Uint8Array(n), count = [0, 0, 0]; let edge = 0;
      for (let i = 0; i < n; i++) {
        const [a, b, c] = [idx[i * 3] * 8, idx[i * 3 + 1] * 8, idx[i * 3 + 2] * 8], ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, f = nz / (Math.hypot(nx, ny, nz) || 1); edge += Math.hypot(ux, uy, uz);
        const k = f < FACING[0] ? 0 : f < FACING[1] ? 1 : 2, seen = k && open.some(([x, y, R, , s = 1]) => Math.abs(v[a + 1] - y) < R * 1.3 + 4 && (x - v[a]) * s > -9 && (x - v[a]) * s < R * 4 + 60); count[kind[i] = seen ? 0 : k]++;
      }
      const at = [0, count[0] * 3, (count[0] + count[1]) * 3], ends = at.slice(1), out = new Uint32Array(idx.length); for (let i = 0; i < n; i++) { const k = kind[i]; out[at[k]++] = idx[i * 3]; out[at[k]++] = idx[i * 3 + 1]; out[at[k]++] = idx[i * 3 + 2]; }
      if (!away) return { v, idx: out, ends, ...rest };   // never drawn from far off
      const cell = Math.max(1, edge / Math.max(1, n) * 3), seen = new Map(), to = new Uint32Array(v.length / 8), far = []; let deep = 0;
      for (let i = 0; i < to.length; i++) { const o = i * 8, wall = Math.abs(v[o + 5]) < .5, key = ((Math.round(v[o] / cell) + 4096) * 8192 + Math.round(v[o + 1] / cell) + 4096) * 128 + (wall ? 1 + Math.min(60, Math.round(v[o + 2] / cell)) : 0); deep = Math.max(deep, v[o + 2]); if (!seen.has(key)) seen.set(key, i); to[i] = seen.get(key); }
      for (let i = 0; i < idx.length; i += 3) { const a = to[idx[i]], b = to[idx[i + 1]], c = to[idx[i + 2]]; if (a !== b && b !== c && a !== c) far.push(a, b, c); }
      return { v, idx: out, ends, far: Uint32Array.from(far), deep, ...rest };
    }
    /** The two halves of a surface picture (tone over height), at the size wanted. */
    async function relief({ photo, w, h, pad, flip }) {
      try {
        const map = await createImageBitmap(new Blob([Uint8Array.from(atob(photo.slice(photo.indexOf(',') + 1)), c => c.charCodeAt(0))], { type: 'image/webp' })), W = map.width, H = map.height / 2, x = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; if (flip) x.setTransform(-1, 0, 0, 1, w, 0);
        const get = n => { x.drawImage(map, 0, n * H, W, H, pad, pad, w - pad * 2, h - pad * 2); const d = x.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4]; return o; }; return { tone: get(0), rise: get(1), seen: [W, H] };
      } catch { return { tone: new Uint8Array(w * h).fill(107), rise: new Uint8Array(w * h).fill(128) }; }   // no photo to go by, or it didn't arrive: a clean surface
    }
    /**
     * What Blender worked out for an item (baked/, see there and in the README): how every point of its side leans, how open it lies to the light, and how open the walls are that a side view can't show.
     * sx, sy: slopes, as skin() and carve() reckon them. open: 0 to 1. nook: two numbers a point, at a quarter of the baked size: walls near the middle, and further out. null: nothing baked, or it didn't arrive.
     */
    async function carving({ cut, w, h, pad, flip, knife }) {
      if (!cut) return null; try {
        const map = await createImageBitmap(new Blob([Uint8Array.from(atob(cut.slice(cut.indexOf(',') + 1)), c => c.charCodeAt(0))], { type: 'image/webp' })), W = map.width, H = Math.round(map.height * .4), q = W >> 2, r = H >> 2, half = W >> 1, n = w * h;
        const get = (x0, y0, x1, y1, w, h, pad, out, at = 0, step = 1, none = 128) => { const x = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; if (flip) x.setTransform(-1, 0, 0, 1, w, 0); x.drawImage(map, x0, y0, x1, y1, pad, pad, w - pad * 2, h - pad * 2); const d = x.getImageData(0, 0, w, h).data; for (let i = 0, k = at; i < d.length; i += 4, k += step) out[k] = d[i + 3] > 200 ? d[i] : none; return out; };
        const X = get(0, 0, W, H, w, h, pad, new Uint8Array(n)), Y = get(0, H, W, H, w, h, pad, new Uint8Array(n)), open = get(0, H * 2, half, H >> 1, w, h, pad, new Uint8Array(n), 0, 1, 255), nook = new Uint8Array(q * r * 2); get(half, H * 2, q, r, q, r, 0, nook, 0, 2, 255); get(half + q, H * 2, q, r, q, r, 0, nook, 1, 2, 255); map.close?.();
        const lean = Float32Array.from({ length: 256 }, (_, i) => { const v = Math.abs(i - 128) < 2 ? 0 : (i - 128) / 127; return clamp(v * Math.abs(v), -.92, .92); }), sx = new Float32Array(n), sy = new Float32Array(n); for (let i = 0; i < n; i++) { const a = lean[X[i]] * (flip ? -1 : 1), b = lean[Y[i]]; if (!a && !b) continue; const z = 1 / Math.sqrt(Math.max(.12, 1 - a * a - b * b)); sx[i] = a * z; sy[i] = b * z; }
        return { sx, sy, open, knife, nook, nookAt: [q, r] };
      } catch { return null; }
    }
    /** Where a built part's lenses, windows and emitters are, so they can be switched on: { is, x0, x1, y, z, h, w }, h and w half its height and width. finishes: what kit.js calls them. */
    function glass({ v, idx }, finishes) {
      const WANT = ['part led', 'part lamp', 'part glass', 'part ruby'], n = v.length / 8, is = Array.from({ length: n }, (_, i) => finishes[Math.floor(v[i * 8 + 7] * finishes.length)]); if (!WANT.some(f => is.includes(f))) return [];
      const up = Int32Array.from({ length: n }, (_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { if (is[a] === is[b] && WANT.includes(is[a])) up[top(a)] = top(b); };
      for (let i = 0; i < idx.length; i += 3) { join(idx[i], idx[i + 1]); join(idx[i + 1], idx[i + 2]); join(idx[i], idx[i + 2]); }
      const box = new Map(); for (let i = 0; i < n; i++) { if (!WANT.includes(is[i])) continue; const k = top(i); let b = box.get(k); if (!b) box.set(k, b = { is: is[i], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }); for (let q = 0; q < 3; q++) { b.lo[q] = Math.min(b.lo[q], v[i * 8 + q]); b.hi[q] = Math.max(b.hi[q], v[i * 8 + q]); } }
      const all = [...box.values()]; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (a.is === b.is && [0, 1, 2].every(q => a.lo[q] < b.hi[q] + 2 && b.lo[q] < a.hi[q] + 2)) { for (let q = 0; q < 3; q++) { a.lo[q] = Math.min(a.lo[q], b.lo[q]); a.hi[q] = Math.max(a.hi[q], b.hi[q]); } all.splice(j, 1); j = i; } }   // one lens can be several rings of triangles
      return all.map(({ is, lo, hi }) => ({ is, x0: lo[0], x1: hi[0], y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, h: (hi[1] - lo[1]) / 2, w: (hi[2] - lo[2]) / 2 }));
    }
    /** One piece of work: a part of kit.js (kit: which builder, and what for), or a shape raised from its outline. */
    async function make(job, KIT) {
      if (job.fine) return KIT.dress(await make({ ...job, fine: null }, KIT), job.fine);   // edges.js
      if (job.fit) return fittings(job.fit, KIT);
      if (job.kit) { const [name, ...of] = job.kit, r = (name === 'partFor' ? KIT.partFor(...of)?.make() : KIT[name](...of)) ?? null; if (r && job.edge) return hone(r, KIT.FINISHES); return r && { ...r, glass: glass(r, KIT.FINISHES) }; }
      if (!job.regions) { const r = forge(job); return r && !job.turn ? rank(r, job.open) : r; } const [s, c] = await Promise.all([relief(job).then(s => KIT?.pen?.(s, job) ?? s), carving(job)]), r = (job.loops ? skin : carve)({ ...job, ...s, carved: c }); return r && { ...c && { nook: c.nook, nookAt: c.nookAt }, ...rank(r, job.open), ...r.other && { other: rank(r.other, job.open, false) }, seen: s.seen };
    }
    return { hone, thin, solids, slices, rings, rim, inset, pack, fittings, skin, redone, distance, girth, raise, sheet, hull, turned, soften, forge, carve, carving, rank, glass, make, FACING };
  }
  const shapes = geometry(), boxed = l => Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2], l[i * 2 + 1]]), core = { ...shapes, TURN, HALF, WHOLE };
  /** Whether nothing solid stands between a and something far feet away along d (to it, not one foot long). Glass lets light through. */
  function openTo(walls, a, d, far) { for (const s of walls) { if (s.is === 'glass') continue; let t0 = .02, t1 = 1 - Math.min(.9, .7 / far); for (let k = 0; k < 3 && t0 < t1; k++) { const i = 1 / (Math.abs(d[k]) < 1e-6 ? 1e-6 : d[k]), p = (s.at[k] - a[k]) * i, q = (s.to[k] - a[k]) * i; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } if (t0 < t1) return false; } return true; }
  /**
   * A light shone at you, or a shot next to you, lands on what you hold only so many times brighter than the place itself, and never brighter than 10: the eye, opened for a dark room, and a night vision tube close on
   * it at once. So a black rifle stays black, darker than the wall behind it. c: the light, place: how bright the place is, both as the eye takes them. times: how much more a flash may do than a gun light.
   */
  function glare(c, place, times = 1) { const l = 1 + (c[0] * .3 + c[1] * .5 + c[2] * .2) / Math.max(Math.min(10, place * 5) * times, 1e-4); return c.map(v => v / l); }
  /** How much of the place's own light to keep on what you hold. Up to 3 (a well lit room, as the eye takes it) all of it; a stage beam that sweeps over you before the eye has closed is held under 7, or black steel turns pale. */
  function keepOf(x) { return x > 3 ? (3 + (x - 3) / (1 + (x - 3) / 4)) / x : 1; }
  Object.assign(core, { openTo, glare, keepOf }); if (typeof module === 'object') module.exports = core; root.ShowCore = core;
  if (typeof document === 'undefined') return;

  /* ---------- graphics ---------- */
  const glc = document.createElement('canvas'), gl = glc.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
  // No graphics chip, or a pretend one run by the processor, which would crawl: the page keeps its drawings.
  const chip = gl?.getExtension('WEBGL_debug_renderer_info'), maker = gl ? String(gl.getParameter(chip ? chip.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  if (!gl || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(maker)) { gl?.getExtension('WEBGL_lose_context')?.loseContext(); root.Show = null; return; }
  /** Gives back the memory of lists nobody reads any more, at once. Left alone they wait until the browser cleans up, and while a place opens or changes for another, hundreds of megabytes of them pile up: an iPhone closes the page for less. Sent through a door that is already shut they are gone too, for browsers that can't do it directly. */
  const letGo = (...lists) => { for (const a of lists) { const b = a?.buffer ?? a; if (!(b instanceof ArrayBuffer) || b.byteLength < 32768) continue; try { if (b.transfer) b.transfer(0); else { const c = new MessageChannel(); c.port1.close(); c.port1.postMessage(0, [b]); } } catch { /* then the browser does it in its own time */ } } };
  /**
   * Work that makes millions of short lists of numbers is done to one side, by a worker of its own. There it has a small memory to itself, which the browser keeps tidy and takes back whole at the end; the page goes on moving; and a device with several cores does two such things at once. On the page itself the lists piled up faster than a busy phone could clear them away: 400 million bytes for a second or two, just when a place was opened.
   * files: what the scripts are, as functions. Each is called with the worker's own globalThis. job: the text of a function from what it is sent to its answer. Gives null where there is no worker to be had, or it fails: then the page does the work itself.
   */
  const NOBODY = `(()=>{const no=new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>1:k==='then'?undefined:no,apply:()=>no});return no})()` /* stands in for a graphics chip: a worker has none, and needs none */;
  let turn = Promise.resolve(); const helped = (...job) => LEAN ? turn = turn.then(() => helpNow(...job)) /* on a phone one after the other: two at once need twice the memory */ : helpNow(...job);
  const helpNow = (files, job, data) => new Promise(ok => {
    let w = null, url = ''; const end = r => { clearTimeout(late); w?.terminate(); if (url) URL.revokeObjectURL(url); ok(r); }, late = setTimeout(() => end(null), 60000);
    try {
      url = URL.createObjectURL(new Blob([files.map(f => `(${f})(self);`).join('\n').replace(/^/, `const NOBODY=${NOBODY};`), `onmessage=({data})=>{try{const r=(${job})(data),give=new Set(),find=(v,deep)=>{if(ArrayBuffer.isView(v))give.add(v.buffer);else if(v instanceof ArrayBuffer)give.add(v);else if(v&&deep&&typeof v==='object')for(const k in v)find(v[k],deep-1)};find(r,2);postMessage({r},[...give])}catch(e){postMessage({e:String(e)})}}`], { type: 'text/javascript' }));
      w = new Worker(url); w.onmessage = ({ data: { r, e } }) => { if (e) console.warn('To one side:', e); end(r ?? null); }; w.onerror = e => { e.preventDefault?.(); end(null); }; w.postMessage(data);
    } catch { end(null); }
  });
  /* A phone or a tablet: it has a fraction of a computer's memory, and closes a page that takes too much of it. There, what is far bigger than its screen can show is made smaller. */
  const LEAN = !!root.matchMedia?.('(pointer: coarse)').matches || (navigator.deviceMemory ?? 8) <= 2;
  /* Where one value holds for a whole triangle (flat), the rules take it from its last corner, and Apple's chips take it from the first. To make up for that, Safari and every browser on an iPhone wrote the whole list of corners out again for each thing drawn, 8.7 MB for each person, and kept the copies: 1.5 GB, and an iPhone then closes the page. All three corners have the same value here, so the first one will do. */
  gl.getExtension('WEBGL_provoking_vertex')?.provokingVertexWEBGL(0x8E4D);
  // The browser can take the graphics chip back (a driver restart, a sleeping laptop). The page then goes back to its drawings.
  glc.addEventListener('webglcontextlost', () => { root.Show = null; dispatchEvent(new Event('showlost')); });
  /* The picture this device can draw. Where the full one took far too long to get ready, or brought the graphics chip down, the next try is a simpler one: the same places, people and game, with plainer light. The page remembers that and offers to go back.
     on: whether it is the simpler one. begin(), done(), left(ms), failed(): what became of a try to open a place. choose(on): what the player wants. */
  const SIMPLE = (() => {
    const YES = 'partsLedger.simple', TRY = 'partsLedger.opening', store = (f, or = null) => { try { return f(localStorage) ?? or; } catch { return or; } }, last = () => { try { return JSON.parse(store(s => s.getItem(TRY), 'null')); } catch { return null; } }, put = v => store(s => v ? s.setItem(TRY, JSON.stringify(v)) : s.removeItem(TRY)), choose = on => { store(s => on ? s.setItem(YES, '1') : s.removeItem(YES)); put(null); };
    const t = last(); if (t && (t.slow || t.n > 1 || Date.now() - t.at > 2e4)) choose(true); // it never got there, twice or for long: the page was closed, or it crashed
    return { on: store(s => s.getItem(YES)) === '1', begin() { put({ at: Date.now(), n: (last()?.n ?? 0) + 1 }); }, done() { put(null); }, left(ms) { put(ms > 25e3 ? { ...last(), slow: 1 } : null); }, failed() { put({ ...last(), slow: 1 }); }, choose };
  })();
  const LIGHT = `
uniform float uT,uZ,uSoft,uBeat;uniform float uG[5];uniform vec3 uHue[5];
const float D=2.4;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 hue(float k){int i=int(mod(k,5.));return uHue[i]*uG[i];}
/* The neon frames a ray passes. wide: how much a rough surface spreads them. p is measured from the camera. */
vec3 neon(vec3 p,vec3 rd,float tm,float wide){
  vec3 c=vec3(0.);p.z+=uZ;float s=rd.z>0.?1.:-1.;float k0=s>0.?ceil(p.z/D):floor(p.z/D);
  for(int i=0;i<8;i++){
    float k=k0+s*float(i);float t=(k*D-p.z)/(abs(rd.z)<1e-4?s*1e-4:rd.z);
    if(t<.0004)continue;vec2 q=p.xy+rd.xy*t;
    float v=length(vec2(abs(q.x)-1.9,max(0.,max(q.y-1.25,-1.-q.y))));
    float h=length(vec2(max(0.,abs(q.x)-1.9),q.y-1.25));float d=min(v,h);
    float fl=mod(k,7.)==3.?.72+.28*step(.12,fract(sin(floor(uT*9.)*12.9)*437.)):1.;
    c+=(hue(k)*(.0032/(d*d+.0011+wide*.05)+.024/(d+.13+wide*.3))+vec3(1.)*.00042/(d*d+.00032+wide*.03))*exp(-t*.13)*fl*smoothstep(0.,.1,tm-t);
  }return c*(1.+uBeat*.55);}`;
  /* Rain in the air: three depths of falling streaks. The step lets 49 of every 100 columns carry a drop at a time. */
  const RAIN = `float falling(vec2 uv){float rain=0.;for(int i=0;i<3;i++){float s=float(i);vec2 q=uv*vec2(26.+s*17.,1.1+s*.35);q.x+=uv.y*1.6;float c=floor(q.x),h=hash(vec2(c,s));float y=fract(q.y+uT*(1.5+h*.9)+h*13.);rain+=smoothstep(.93,1.,y)*(1.-smoothstep(.0,.42,abs(fract(q.x)-.5)))*step(.506,h)*(.34-s*.08);}return rain;}`;
  /* What is switched on. A lamp: place and lens size, direction and how tight, colour. A ray: where it ends, colour. */
  const LAMPS = `uniform int uLamps,uRays;uniform vec4 uLP[3],uLD[3];uniform vec3 uLC[3],uRE[2],uRC[2];
/* What the lamps throw on a surface at p facing n: a tight middle and a wide, dim rim. */
vec3 shone(vec3 p,vec3 n){vec3 c=vec3(0.);for(int i=0;i<3;i++){if(i>=uLamps)break;vec3 L=p-uLP[i].xyz;float d=length(L);L/=d;float a=dot(L,uLD[i].xyz);if(a<=.06)continue;float s=sqrt(max(0.,1.-a*a))/a*uLD[i].w;c+=uLC[i]*(exp(-s*s*34.)*1.7+.34*smoothstep(1.,.66,s)+.06*smoothstep(1.9,.4,s))*(.12+.88*max(dot(n,-L),0.))*5.5/(.9+d*d*.055);}
  for(int i=0;i<2;i++){if(i>=uRays)break;vec3 e=p-uRE[i];float q=dot(e,e);c+=uRC[i]*(exp(-q*1500.)*30.+exp(-sqrt(q)*13.)*1.1);}return c;}`;
  /* Seen through a night vision tube: one colour, brighter, and grainy. */
  const TUBE = `uniform float uNight;vec3 tube(vec3 c,vec2 at){if(uNight<=0.)return c;float l=dot(c,vec3(.42,.42,.24));l=pow(l,.8)*1.35;l+=(hash(at*.5+fract(uT*7.3))-.5)*.085*(.35+l);l=clamp(l,0.,1.2);return mix(c,vec3(.10,.94,.30)*l+vec3(.62,.5,.55)*smoothstep(.62,1.15,l),uNight);}`;
  const COIN = `float relief(vec2 p){return texture(uK,p*.5+.5).r;}
vec4 coin(vec3 ro,vec3 rd,vec3 cp){
  float a=uCoin.w,ca=cos(a),sa=sin(a);const float r=.6,h=.045;
  vec3 q0=ro-cp;q0=vec3(ca*q0.x-sa*q0.z,q0.y,sa*q0.x+ca*q0.z);vec3 d=vec3(ca*rd.x-sa*rd.z,rd.y,sa*rd.x+ca*rd.z);
  float b=dot(q0,d),q=dot(q0,q0)-r*r-h*h;if(b*b-q<0.)return vec4(0,0,0,-1);
  float t=1e5;vec3 n=vec3(0);float sd=d.z>0.?-1.:1.;float tc=(sd*h-q0.z)/d.z;vec2 p=q0.xy+d.xy*tc;
  if(tc>0.&&dot(p,p)<r*r){t=tc;vec2 u=p/r;u.x*=-sd;float e=.006;
    float gx=relief(u+vec2(e,0))-relief(u-vec2(e,0)),gy=relief(u+vec2(0,e))-relief(u-vec2(0,e));n=normalize(vec3(gx*sd*1.15,-gy*1.15,sd));}
  float A=dot(d.xy,d.xy),B=dot(q0.xy,d.xy),C=dot(q0.xy,q0.xy)-r*r,S=B*B-A*C;
  if(S>0.){float ts=(-B-sqrt(S))/A;vec3 w=q0+d*ts;if(ts>0.&&abs(w.z)<h&&ts<t){t=ts;float g=atan(w.y,w.x);n=normalize(vec3(w.xy/r,0.)+vec3(-sin(g),cos(g),0.)*sin(g*110.)*.45);}}
  if(t>1e4)return vec4(0,0,0,-1);
  vec3 N=vec3(ca*n.x+sa*n.z,n.y,-sa*n.x+ca*n.z),P=ro+rd*t,rr=reflect(rd,N);
  vec3 env=neon(P,rr,99.,0.);float soft=smoothstep(.0,.9,rr.y)*1.1+1.5*smoothstep(.45,1.,dot(rr,normalize(vec3(-.55,.3,-.75))))+.55*smoothstep(.6,1.,dot(rr,normalize(vec3(.7,.1,-.65))));
  vec3 gold=vec3(1.,.66,.24);vec3 c=gold*(.1+soft*.72)+gold*min(env,vec3(2.2))*.95+env*.1;
  c+=gold*pow(1.-abs(dot(rd,N)),4.)*.35;return vec4(c,t);}`;
  const ROOM = `#version 300 es
precision highp float;out vec4 o;
#define HALL 5.2
#define ROOF 3.1
uniform vec2 uR,uM,uC;uniform float uF,uRain,uDim;uniform vec4 uCoin;uniform sampler2D uK,uRef;uniform float uHas;${LIGHT}${LAMPS}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
${COIN}
vec3 floorN(vec2 p){
  float w=noise(p*vec2(5.,2.)+uT*.12)-.5+.5*(noise(p*vec2(13.,6.)-uT*.2)-.5);vec2 g=vec2(w*.05,w*.03);
  for(int i=0;i<2;i++){vec2 q=p*(1.94+float(i)*1.25)+float(i)*7.3,c=floor(q);float s=hash(c),l=fract(uT*(.55+s*.4)+s*9.);vec2 k=fract(q)-.5-(vec2(hash(c+3.1),hash(c+8.7))-.5)*.5;float r=length(k);g+=normalize(k+1e-4)*sin((r-l*.5)*62.)*exp(-abs(r-l*.5)*26.)*(1.-l)*.05*uRain;}
  return normalize(vec3(g.x,1.,g.y));}
void main(){
  vec2 ndc=gl_FragCoord.xy/uR*2.-1.;vec2 uv=(ndc-uC)*vec2(uR.x/uR.y,1.);
  vec3 ro=vec3(uM.x*.16,-.12+uM.y*.06,0.);vec3 rd=normalize(vec3(uv,uF));
  float t=rd.y<-1e-3?(-1.-ro.y)/rd.y:99.;vec3 col=neon(ro,rd,min(t,99.),0.);bool cn=uCoin.z<20.;
  vec3 cp=vec3(uCoin.x,uCoin.y,uCoin.z);
  if(uLamps+uRays>0){                                                                    /* the hall beyond the frames: bare concrete, there all along, but only a lamp shows it */
    float sx=rd.x>0.?1.:-1.,tw=(sx*HALL-ro.x)/(abs(rd.x)<1e-4?sx*1e-4:rd.x),tc=rd.y>1e-3?(ROOF-ro.y)/rd.y:999.;bool roof=tc<tw;float th=min(tw,tc);
    if(th<t){vec3 p=ro+rd*th;vec2 w=roof?vec2(p.x,p.z+uZ):vec2(p.z+uZ,p.y);vec2 e=w/vec2(1.9,1.25)+vec2(0.,.2),f=abs(fract(e)-.5);float seam=smoothstep(.488,.497,max(f.x,f.y)),tie=smoothstep(.030,.018,length((abs(fract(e)-.5)-vec2(.3,.27))*vec2(1.9,1.25)));
      float rough=noise(w*2.1)*.5+noise(w*6.7+3.)*.3+noise(w*23.)*.2,streak=noise(vec2(w.x*9.,w.y*.8))*.5;col+=vec3(.86,.9,1.)*(.10+.42*rough-.16*streak)*(1.-.72*seam)*(1.-.6*tie)*shone(p,roof?vec3(0.,-1.,0.):vec3(-sx,0.,0.))*exp(-th*.035);}}
  if(rd.y<-1e-3){vec3 p=ro+rd*t;vec2 w=vec2(p.x,p.z+uZ);vec3 n=floorN(w);vec3 rr=reflect(rd,n);
    float wet=smoothstep(.3,.62,noise(w*.9+3.));float f=mix(.16,.95,pow(1.-max(0.,-rd.y),4.))*mix(.45,1.,wet);
    vec3 e=neon(p,rr,99.,0.);if(uLamps+uRays>0)col+=shone(p,vec3(0.,1.,0.))*(.06+.16*noise(w*3.)+.10*hash(floor(w*70.)))*mix(1.,.45,wet)*exp(-t*.05);if(cn){vec4 k=coin(p,rr,cp);if(k.w>0.)e=k.rgb*1.2;}
        vec3 near=vec3(0.);float k1=floor(w.y/D);for(int i=0;i<4;i++){float kk=k1-1.+float(i),dz=w.y-kk*D,dx=abs(p.x)-1.9;near+=hue(kk)*exp(-dz*dz*1.1)/(dx*dx*1.4+.55);}
    e*=exp(-t*.075);if(uHas>0.){vec2 s=gl_FragCoord.xy/uR+vec2(n.x,n.z*2.2)*.8/(1.+t*.5);vec4 r=texture(uRef,s)*.4+texture(uRef,s+vec2(.0022,.004))*.2+texture(uRef,s-vec2(.0022,.004))*.2+texture(uRef,s+vec2(0.,.009))*.2;col=col*(1.-r.a*.6)+r.rgb*r.rgb*mix(.7,1.5,wet);}col+=e*f+near*.05*(.6+.4*hash(floor(w*90.)))*exp(-t*.12);}
  col*=uDim;
  o=vec4(1.-exp(-col*1.25),1.);}`;
  /* What has to stay sharp goes over it at full size: the coin, the rain and the grain. */
  const FRONT = `#version 300 es
precision highp float;out vec4 o;
uniform vec2 uR,uM,uC;uniform float uF,uRain;uniform vec4 uCoin;uniform sampler2D uK,uPic;${LIGHT}${RAIN}${TUBE}
${COIN}
void main(){
  vec2 at=gl_FragCoord.xy/uR,uv=(at*2.-1.-uC)*vec2(uR.x/uR.y,1.);vec3 ro=vec3(uM.x*.16,-.12+uM.y*.06,0.),rd=normalize(vec3(uv,uF));
  vec3 col=-log(max(1.-texture(uPic,at).rgb,vec3(.0008)))/1.25;
  if(uCoin.z<20.){vec4 k=coin(ro,rd,uCoin.xyz);if(k.w>0.)col=k.rgb;}
  float rain=falling(uv);
  col+=uRain*rain*(col*.7+vec3(.045,.055,.075));
  col=1.-exp(-col*1.25);col=pow(col,vec3(.92));col+=(hash(gl_FragCoord.xy+fract(uT))-.5)*.018;
  o=vec4(tube(col+vec3(.012,.013,.02),gl_FragCoord.xy),1.);}`;
  const VS = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 t;layout(location=3)in float k;
uniform mat4 uP,uW;uniform vec3 uOff;uniform float uSide;out vec3 vP,vN,vL;out vec2 vT;out float vK;
void main(){vK=k;vL=vec3(p.xy,p.z*uSide);vec4 w=uW*vec4(p.xy+uOff.xy,p.z*uSide+uOff.z,1.);vP=w.xyz;vN=vec3(n.xy,n.z*uSide);vT=t;gl_Position=uP*w;}`;
  /* What Blender baked besides an item's own pictures (see baked/). vK: how shut in a corner of a built piece lies, 0 where nobody has worked it out. nook: how open a wall lies, by where it is; the two values are for the middle and for 0.4 inch out. */
  const NOOK = `in float vK;uniform sampler2D uNook;uniform vec4 uNookAt;uniform float uCut;float nook(){vec2 k=texture(uNook,vL.xy*uNookAt.xy+uNookAt.zw).rg;return mix(k.r,k.g,clamp(abs(vL.z)*.025,0.,1.));}`;
  /* Reads a part's own pictures at one point, with its open ends cut out and its lettering the right way round. Both programs for solid things begin with it. */
  const READ = `if(flank)for(int i=0;i<8;i++)if(uHole[i].z>0.&&(vL.x-uHole[i].x)*uHole[i].w>-40.&&distance(vL.yz,vec2(uHole[i].y,0.))<uHole[i].z)discard;vec4 tone=texture(uTone,uv,flank?3.:0.);vec4 b=texture(uBump,uv,flank?3.:SOFT);
  /* The far side is the near side seen from behind, so its lettering would read backwards: each marked patch is turned round where it stands. */
  vec2 uvT=uv,turnS=vec2(0.);
  if(uWords>0&&!cap&&!flank){vec2 dx=dFdx(uv),dy=dFdy(uv),at=uv*uPic.xy+uPic.zw;for(int i=0;i<uWords;i++){vec2 e=uLine[i],d=at-uWord[i].xy,q=vec2(dot(d,e),dot(d,vec2(-e.y,e.x)));vec2 in2=uWord[i].zw-abs(q);float k=min(in2.x,in2.y);if(k<=0.)continue;
    vec2 f=2.*e/uPic.xy,uv2=uv-q.x*f;dx-=dot(dx*uPic.xy,e)*f;dy-=dot(dy*uPic.xy,e)*f;
    /* Only the lettering is swapped. The body's own curve and shade, the same patch seen blurred, stay as they are, so no edge shows. */
    float l=log2(max(1.,min(uWord[i].z,uWord[i].w)*float(textureSize(uBump,0).x)*.001));vec4 here=textureLod(uBump,uv,l),there=textureLod(uBump,uv2,l),b2=textureGrad(uBump,uv2,dx,dy)-there;vec2 s=sign(uPic.xy)*e;b2.xy-=2.*dot(b2.xy,s)*s;k=smoothstep(0.,2.5,k);if(k>.5){uvT=uv2;turnS=s;}
    b=mix(b,clamp(here+b2,0.,1.),k);tone=mix(tone,clamp(textureLod(uTone,uv,l)+textureGrad(uTone,uv2,dx,dy)-textureLod(uTone,uv2,l),0.,1.),k);break;}}`;
  const FS = `#version 300 es
precision highp float;in vec3 vP,vN;in vec2 vT;out vec4 o;
uniform sampler2D uTone,uBump;uniform mat4 uW;uniform vec3 uEye,uAcc;uniform float uSide,uFull,uGold,uWave,uHot,uArt,uFade,uPick,uSteel,uFlash,uLamp,uForm;uniform vec4 uHole[8],uWord[8],uPic;uniform vec2 uLine[8],uRig;uniform vec3 uFire,uFireC;uniform int uWords;in vec3 vL;
#define SOFT 0.
${NOOK}${LIGHT}${LAMPS}${TUBE}
/* The studio lights stand where the camera does, so they turn with it. */
vec3 rig(vec3 v){return vec3(v.x*uRig.x-v.z*uRig.y,v.y,v.x*uRig.y+v.z*uRig.x);}vec3 unrig(vec3 v){return vec3(v.x*uRig.x+v.z*uRig.y,v.y,v.z*uRig.x-v.x*uRig.y);}
uniform highp sampler2DShadow uSh;uniform mat4 uSL;uniform float uShade;
float lit(vec3 p,vec3 N,vec3 L){if(uShade<.5)return 1.;vec4 q=uSL*vec4(p+N*.006+L*.004,1.);vec3 s=q.xyz*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)return 1.;float a=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)a+=texture(uSh,vec3(s.xy+vec2(i,j)*.00095,s.z-.0012));return a/9.;}
float ggx(vec3 N,vec3 V,vec3 L,float r){vec3 H=normalize(V+L);float a=r*r,a2=a*a,nh=max(dot(N,H),0.),nl=max(dot(N,L),0.),nv=max(dot(N,V),.05),d=nh*nh*(a2-1.)+1.,k=(r+1.)*(r+1.)/8.;return a2/(3.1416*d*d)*nl/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);}
${root.Edges?.top ?? ''}vec3 made(vec4 tone,vec4 b,bool wall){
  vec2 g=b.xy*2.-1.;vec3 n=uForm>1.5?normalize(vN+vec3(g*.9,0.)*(1.-.6*abs(vN.y))):wall?vN:vec3(g,sqrt(max(0.,1.-dot(g,g)))*uSide);vec3 N=normalize(mat3(uW)*n),V=normalize(uEye-vP);if(dot(N,V)<0.)N=normalize(N-V*dot(N,V)*1.02);
  float ao=tone.a,ro=b.z,me=b.w,nv=max(dot(N,V),0.),edge=uWave-vT.x,gold=uGold*smoothstep(0.,.02,edge);
  vec3 al=tone.rgb*tone.rgb;al=mix(al,vec3(.95,.62,.2)*clamp(dot(al,vec3(6.)),.25,1.3),gold);ro=mix(ro,.24,gold);me=mix(me,1.,gold);
  vec3 f0=mix(vec3(.04),al*1.25+.012,me),F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.),df=al*(1.-me*.93);vec3 c=vec3(0.);
  if(wall&&uForm<1.5)ro=max(ro,.5);vec3 K=rig(normalize(vec3(-.42,.78,-.5))),L2=rig(normalize(vec3(.75,.35,-.6))),L3=rig(normalize(vec3(.35,.5,.8))),kc=vec3(1.,.95,.88)*2.8*uLamp,fc=mix(vec3(.62,.78,1.),uAcc,.3)*.6*uLamp;
  c+=(df+ggx(N,V,K,ro)*F*3.1416)*max(dot(N,K),0.)*kc*lit(vP,N*sign(dot(N,V)),K);c+=(df+ggx(N,V,L2,ro)*F*3.1416)*max(dot(N,L2),0.)*fc;c+=(df+ggx(N,V,L3,ro)*F*3.1416)*max(dot(N,L3),0.)*uAcc*1.6;
  vec3 R=reflect(-V,N),Q=unrig(R),amb=mix(vec3(.02,.022,.03),vec3(.17,.20,.26),smoothstep(-.5,1.,N.y))*uLamp+uAcc*.14*smoothstep(.2,-1.,N.y);
  float bl=.12+ro*.8;vec3 studio=(vec3(1.,.98,.95)*smoothstep(.35+bl,.0,abs(Q.z+.25))*smoothstep(.25-bl*.5,.8,R.y)*2.2+vec3(.75,.85,1.)*smoothstep(.35+bl,.05,abs(atan(Q.x,-Q.z)+1.1))*smoothstep(-.5-bl,.3,R.y)*1.1)*uLamp;
  c+=df*amb*ao+F*(studio*mix(1.,.22,smoothstep(.25,.65,ro))+min(neon(vP,R,99.,ro*ro*2.),vec3(2.))*mix(.8,.3,ro)+amb*.35)*ao;c+=mix(vec3(.55,.7,1.),uAcc,.55)*pow(1.-nv,3.5)*smoothstep(-.15,.7,N.y+abs(N.x)*.5)*.24*ao*uLamp*(1.-.5*ro);
  c+=vec3(1.,.8,.4)*uGold*exp(-abs(edge)*42.)*1.6*step(edge,.4)*step(-.1,edge)*(1.-step(1.2,uWave));c+=uAcc*uHot*(.10+.8*pow(1.-nv,2.))+vec3(1.)*uFlash*(.35+pow(1.-nv,2.));
  if(uFireC.x>0.){vec3 L=uFire-vP;float d2=dot(L,L);L/=sqrt(d2);c+=(df+ggx(N,V,L,max(ro,.25))*F*3.1416)*max(dot(N,L),0.)*uFireC/(.01+d2);}   /* a muzzle blast */
  for(int i=0;i<3;i++){if(i>=uLamps)break;vec3 L=uLP[i].xyz+uLD[i].xyz*.02-vP;float d2=dot(L,L);L/=sqrt(d2);float a=dot(-L,uLD[i].xyz);c+=(df+ggx(N,V,L,max(ro,.22))*F*3.1416)*max(dot(N,L),0.)*uLC[i]*(smoothstep(-.12,.5,a)*.9+smoothstep(.86,.99,a)*2.4)*.15/(.02+d2);c+=df*uLC[i]*.10*(.5+.5*dot(N,normalize(vec3(uLD[i].x,-.35,uLD[i].z*.4-.3))))*ao;}   /* what spills on the parts ahead of a lamp, and what comes back off the walls */
  return c;}
void main(){
  if(uPick>0.){o=vec4(uPick/255.,0.,0.,1.);return;}
  bool cap=vT.x<-.5;vec2 uv=cap?vec2(.5):vT;bool flank=uForm>.5&&uForm<1.5&&abs(vN.z)<.5;${READ}
  if(uForm>.5){if(cap){tone=vec4(.13,.13,.14,.5);b=vec4(.5,.5,.6,.5);}tone.a*=1.-vK;if(uCut>.5&&flank&&!cap)tone.a=nook();${root.Edges?.page ?? ''}vec3 c=made(tone,b,cap||abs(vN.z)<.5);c*=1.16;c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);o=vec4(tube(pow(c,vec3(1./2.2)),gl_FragCoord.xy),1.)*uFade;return;}vec2 g=(b.xy*2.-1.);
  vec3 n;if(cap)n=vN;else if(uFull>.5){n=vec3(g,sqrt(max(0.,1.-dot(g,g))));n.z*=uSide;vec3 fn=normalize(cross(dFdx(vP),dFdy(vP)));}
  else n=normalize(vN+vec3(g*.9,0.)*(1.-.6*abs(vN.y)));
  vec3 N=normalize(mat3(uW)*n);
  if(uFull>.5&&!cap){vec3 G=normalize(cross(dFdx(vP),dFdy(vP)));vec3 V0=normalize(uEye-vP);if(dot(G,V0)<0.)G=-G;vec3 zz=normalize(mat3(uW)*vec3(0.,0.,1.));if(abs(dot(G,zz))<.35&&abs(dot(N,zz))>.75)N=G;}
  vec3 V=normalize(uEye-vP);if(dot(N,V)<0.)N=normalize(N-V*dot(N,V)*1.02);
  vec3 R=reflect(-V,N);float nv=max(dot(N,V),0.),fr=pow(1.-nv,5.);
  float lum=cap?.07:dot(tone.rgb,vec3(.3,.59,.11));
  float rough=mix(mix(.3,.13,uSteel),.12,uGold);rough+=(.45-lum)*.12*(1.-uArt);
  vec3 base=cap?vec3(.02):mix(vec3(.60,.68,.84)*pow(lum,1.6)*.62,pow(tone.rgb,vec3(1.7))*.9,uArt);
  float dirt=cap?.25:smoothstep(.02,.2,lum);
  float edge=uWave-vT.x;float gold=uGold*smoothstep(0.,.02,edge);
  vec3 gc=vec3(1.,.72,.3)*mix(.3,1.1,smoothstep(.05,.7,lum));base=mix(base,gc,gold);
  vec3 spec=mix(mix(vec3(.15,.165,.2)*mix(.45,1.5,smoothstep(.25,.75,lum)),base+.06,mix(.2,.85,uSteel)),gc,gold);if(uArt>.5)spec=mix(vec3(.05),spec,smoothstep(.2,.55,lum));
  /* The studio: a long strip overhead, tall panels either side of the camera, and the neon frames all around. */
  float wide=rough*rough*2.,blur=.08+rough*.9;vec3 env=neon(vP,R,99.,wide),Q=unrig(R);float side=atan(Q.x,-Q.z);
  float strip=smoothstep(.3+blur,.02,abs(Q.z+.12))*smoothstep(.2-blur*.4,.7,R.y),rise=smoothstep(-.5-blur,.2,R.y)*smoothstep(1.05+blur*.4,.6,R.y);
  float left=smoothstep(.3+blur,.1,abs(side+1.15))*rise,right=smoothstep(.12+blur*.5,.02,abs(side-1.42))*rise,back=smoothstep(.5+blur*.5,.2,abs(abs(side)-2.5))*rise;
  vec3 sky=(vec3(.93,.97,1.05)*(strip*3.6+left*2.6)+mix(vec3(1.),uAcc,.5)*(right*1.8+back*.9)+vec3(.5,.58,.75)*(.05+.16*smoothstep(-.4,1.,R.y)))*uLamp;
  float up=clamp((vP.y+.75)/1.5,0.,1.),sweep=vP.x*.55+vP.y*.35+N.x*2.6;
  vec3 face=vec3(.86,.93,1.08)*(.1+.95*up*up*exp(-pow(sweep-.05,2.)*1.5)+.35*exp(-pow(sweep+1.15,2.)*9.))*smoothstep(.55,1.,nv)*uLamp*1.25;
  float under=smoothstep(.2,-1.,N.y);
  vec3 dif=vec3(.85,.92,1.1)*(.05+.3*max(N.y,0.)+.26*max(dot(N,normalize(vec3(-.6,.45,-.66))),0.))*uLamp+uAcc*(.05+.12*under);
  vec3 c=base*dif*(1.-.6*gold)*1.5+(spec+(1.-spec)*fr*.6)*(sky+face+min(env,vec3(3.))*mix(mix(.12,.5,uSteel),1.5,smoothstep(.3,.85,1.-nv)))*mix(.12,1.,dirt);
  c+=uAcc*pow(1.-nv,3.6)*.34*dirt;                                   /* the glow around its edge */
  c+=vec3(1.,.8,.4)*uGold*exp(-abs(edge)*42.)*1.6*step(vT.x,2.)*step(edge,.4)*step(-.1,edge)*(1.-step(1.2,uWave));
  c+=uAcc*uHot*(.16+.9*pow(1.-nv,2.));c+=vec3(1.)*uFlash*(.35+pow(1.-nv,2.));
  c=1.-exp(-c*1.3);c=pow(c,vec3(.9));o=vec4(tube(c,gl_FragCoord.xy),1.)*uFade;}`;
  /* ---------- the same models, in a real place ----------
   * With `here` in what draw() is given, the solid parts take their light from where you stand and not from the studio: soft light from all round, the mirror picture of
   * the room, the lamps nearest to you, shots and gun lights. Their pictures say what they are made of; what hands and holsters do to a surface is added here.
   */
  const FILM = `vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
vec3 film(vec3 x){x*=.72;float m=max(x.r,max(x.g,x.b)),t=aces(vec3(m)).x;vec3 h=x/max(m,1e-5);h=mix(h,vec3(1.),.42*smoothstep(1.2,9.,m))*t;return mix(aces(x),h,.72);}vec3 tone(vec3 c){return pow(max(film(c),0.),vec3(1./2.2));}`;
  /* Only how near things are: the same points as in the program below, to the last bit, so that one can ask for exactly what the other left. */
  const SAME = VS.replace('void main(', 'invariant gl_Position;\nvoid main('), NEAR = `#version 300 es
precision highp float;in vec3 vN,vL;uniform highp vec4 uHole[8];uniform highp float uForm;out vec4 o;void main(){if(uForm>.5&&uForm<1.5&&abs(vN.z)<.5||uForm>2.5&&abs(vN.x)>.6)for(int i=0;i<8;i++)if(uHole[i].z>0.&&(vL.x-uHole[i].x)*uHole[i].w>-40.&&distance(vL.yz,vec2(uHole[i].y,0.))<uHole[i].z)discard;o=vec4(0.);}`;
  const HERE = tone => `#version 300 es
precision highp float;precision highp int;precision highp sampler2DArray;in vec3 vP,vN,vL;in vec2 vT;out vec4 o;
${tone}
vec3 shown(vec3 c){return tone(c);}
uniform sampler2D uTone,uBump,uWear;uniform sampler2DArray uEnv;uniform highp sampler2DShadow uSh;uniform mat4 uW,uSL;uniform mat3 uTurn;uniform vec3 uAt;uniform float uFoot,uOpen,uSide,uFull,uForm,uArt,uFade,uShade,uCross,uBlade;uniform vec4 uHole[8],uWord[8],uPic,uGlass;uniform vec2 uLine[8];uniform int uWords,uLampN,uShotN,uBeamN;${NOOK}uniform highp sampler2DArray uGround;uniform float uGrounds;uniform int uLooks;
/* baked, and not a blade: those have finishes of their own */
${root.Edges ? '#define STUFF\nuniform float uStuff;\n' : ''}#define GUN (uCut*(1.-uBlade)${root.Edges ? '*step(abs(uStuff),.5)' : ''})
#define SOFTER (uCut*.7${root.Edges ? '*step(abs(uStuff),.5)' : ''})
#define SOFT (SOFTER*(1.-uBlade))
uniform vec3 uAll,uFromX,uFromY,uFromZ;uniform vec4 uRoomA[2],uRoomB[2],uRoomC[2],uRoomG[2],uLampA[4],uLampB[4],uLampC[4],uShotA[4],uShotC[4],uBeamA[3],uBeamD[3],uBeamC[3];
/* a direction, also when it comes to nothing; and the last part of how a shallow angle shines */
vec3 unit(vec3 v){return v/sqrt(max(dot(v,v),1e-12));}float graze(float c){c=clamp(1.-c,0.,1.);float d=c*c;return d*d*c;}
float lumi(vec3 c){return dot(c,vec3(.3,.5,.2));}
float lit(vec3 p,vec3 N,vec3 L){if(uShade<.5)return 1.;vec4 q=uSL*vec4(p+N*(.004+.012*(1.-max(dot(N,L),0.)))+L*.003,1.);vec3 s=q.xyz*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)return 1.;float a=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)a+=texture(uSh,vec3(s.xy+vec2(i,j)*.0011,s.z-.0012));return a/9.;}
/* how a rough surface throws light that comes from l toward v */
vec3 gg(vec3 n,vec3 v,vec3 l,float a,vec3 f0){vec3 h=unit(l+v);float nh=clamp(dot(n,h),0.,1.),nl=max(dot(n,l),0.),nv=clamp(dot(n,v),.02,1.),a2=a*a,q=nh*nh*(a2-1.)+1.,k=a*.5,g=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));return min(a2/(q*q)*g*nl,60.)*(f0+max(vec3(1.-sqrt(a))-f0,0.)*graze(dot(h,v)));}
/* soft light from all round, more from some sides than from others */
vec3 around(vec3 n){return max(uAll+uFromX*n.x+uFromY*n.y+uFromZ*n.z,uAll*.12);}
vec2 octa(vec3 d){d/=abs(d.x)+abs(d.y)+abs(d.z);vec2 q=d.y>=0.?d.xz:(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.);return q*.5+.5;}
/* what is seen from p along r: the room's own picture, moved to where you stand. lod: how blurred */
vec3 seenAt(int i,vec3 p,vec3 r,float lod){vec3 lo=uRoomA[i].xyz,hi=uRoomB[i].xyz,ps=clamp(p,lo+.05,hi-.05),iv=1./(r+vec3(lessThan(abs(r),vec3(1e-5)))*2e-5),t=max((lo-ps)*iv,(hi-ps)*iv),d=unit(ps+r*min(t.x,min(t.y,t.z))-uRoomC[i].xyz);float e=.5*exp2(lod)*uRoomC[i].w;return textureLod(uEnv,vec3(mix(vec2(e),vec2(1.-e),octa(d)),uRoomA[i].w),lod).rgb*uRoomG[i].rgb;}
vec3 mirror(vec3 p,vec3 r,float ro){vec3 q=uAt+uTurn*p/uFoot,w=uTurn*r;float lod=clamp(sqrt(ro)*5.2-.4,0.,5.);vec3 c=seenAt(0,q,w,lod);if(uCross>0.)c=mix(c,seenAt(1,q,w,lod),uCross);return c*uOpen;}
/* you stand in the way: a dark coat behind and below what you hold, and your face. 1 where nothing of you is in line. On a flat, bright blade that would be a round stain, so there it is wide and faint, and without the face */
float clear(vec3 p,vec3 r,float ro){float k=1.;for(int i=0;i<(uBlade>.5?1:2);i++){vec3 c=(i==0?vec3(0.,-1.55,-.55):vec3(0.,-.02,-.28))*uFoot-p;float R=(i==0?1.12:.34)*uFoot,b=dot(c,r),d=sqrt(max(dot(c,c)-b*b,0.))/R,w=.10+ro*.9+uBlade*.45;k*=1.-(.82-.45*uBlade-.34*GUN)*smoothstep(1.+w,1.-w,d)*smoothstep(-.1,.3,b/uFoot);}return k;}
${root.Edges?.here.top ?? ''}void main(){
  bool cap=vT.x<-.5,trued=uForm>2.5,plain=trued&&vT.x>1.5;vec2 uv=cap?vec2(.5):plain?vec2(.5,vT.y):vT;bool flank=uForm>.5&&uForm<1.5&&abs(vN.z)<.5||trued&&abs(vN.x)>.6;
  /* (A blade is flat and has no shade of its own, so there the whole patch is swapped, not only what stands out from it.) */
  ${READ.replace("k=smoothstep(0.,2.5,k);","k=smoothstep(0.,2.5,k);if(uBlade>.5){k=min(1.,(min(in2.x,in2.y))*2.5);if(k>.5){uvT=uv2;turnS=s;}b2=textureGrad(uBump,uv2,dx,dy);b2.xy-=2.*dot(b2.xy-.5,s)*s;b=mix(b,b2,k);tone=mix(tone,textureGrad(uTone,uv2,dx,dy),k);break;}")}
  if(trued)flank=false;if(uForm>.5&&cap){tone=vec4(.13,.13,.14,.5);b=vec4(.5,.5,.6,.0);}
  bool drawn=uForm>.5&&uForm<1.5||trued&&!plain,wall=cap||flank;vec2 g=b.xy*2.-1.;if(uForm>1.5&&!drawn)g=vec2(0.);if(trued&&drawn&&uCut>.5){float z=abs(unit(vN).z);g*=1.25*mix(smoothstep(.45,.90,z),smoothstep(.60,.95,z)*mix(.55,1.,smoothstep(.06,.42,abs(dot(unit(mat3(uW)*vN),unit(vP))))),GUN);}vec3 V=unit(-vP),dPx=dFdx(vP),dPy=dFdy(vP),n;
  /* where one part of the shape drops to another, its triangles make steps like a comb's teeth: there the relief, seen blurred, says which way it faces and what it is made of */
  vec3 face=unit(cross(dPx,dPy));if(dot(face,V)<0.)face=-face;float steep=uForm<1.5&&uFull>.5&&!wall&&!cap?smoothstep(.62,.36,abs(dot(face,unit(mat3(uW)*vec3(0.,0.,1.))))):0.;vec2 turns=vec2(0.);if(drawn&&steep>0.){vec4 c=textureLod(uBump,uvT,3.);c.xy-=2.*dot(c.xy-.5,turnS)*turnS;turns=c.xy*2.-1.;b=mix(b,c,steep);tone=mix(tone,textureLod(uTone,uvT,3.),steep);g=b.xy*2.-1.;}
  /* the relief comes from a picture, and its edges are ragged close by: a broad step is read from the height smoothed over a few points, so that a cut edge is one even line. Small things, like lettering, average out there and keep their own */
  float edge=0.,slope=0.,step1=0.;vec2 uvX=dFdx(uv),uvY=dFdy(uv);if(drawn&&!wall&&uCut>.5){vec2 sz=vec2(textureSize(uBump,0)),st=max(1.1/sz,max(abs(uvX),abs(uvY)));float gx=length(uvX*sz),gy=length(uvY*sz),l=.5*log2(max(gx,1.)*max(gy,1.));edge=smoothstep(.10,.55,textureLod(uBump,uvT+vec2(st.x,0.),l).x-textureLod(uBump,uvT-vec2(st.x,0.),l).x+textureLod(uBump,uvT+vec2(0.,st.y),l).y-textureLod(uBump,uvT-vec2(0.,st.y),l).y)*mix(1.,.25,smoothstep(1.1,2.6,max(gx,gy)));}else if(drawn&&!wall){vec2 sz=vec2(textureSize(uBump,0)),st=max(2.6/sz,1.2*max(abs(dFdx(uv)),abs(dFdy(uv))));float l=log2(max(st.x*sz.x,st.y*sz.y));vec4 e1=textureLod(uBump,uvT+vec2(st.x,0.),l),e2=textureLod(uBump,uvT-vec2(st.x,0.),l),e3=textureLod(uBump,uvT+vec2(0.,st.y),l),e4=textureLod(uBump,uvT-vec2(0.,st.y),l),e5=(e1+e2+e3+e4)*.25;
    vec2 g5=e5.xy*2.-1.;g5-=2.*dot(g5,turnS)*turnS;slope=smoothstep(.10,.34,length(g5));step1=slope*smoothstep(.14,.42,length(e1.xy-e2.xy)+length(e3.xy-e4.xy));g=mix(g,g5*(1.-.5*step1),slope);b.zw=mix(b.zw,e5.zw,slope*.8);edge=smoothstep(.34,.62,e1.x-e2.x+e3.y-e4.y);}
  if(uBlade>.5&&trued&&b.w<.3)g*=mix(1.,smoothstep(.04,.34,length(g))*.8,smoothstep(.40,.62,(max(tone.r,max(tone.g,tone.b))-min(tone.r,min(tone.g,tone.b)))/(max(tone.r,max(tone.g,tone.b))+.01)*1.6));   /* leather is worn smooth: of what the photo shows there only what is pressed into it stays */
  if(trued)n=unit(unit(vN)+vec3(g/max(.35,sqrt(max(0.,1.-dot(g,g)))),0.));else if(uForm>1.5)n=unit(vN);else if(uForm>.5)n=wall?vN:vec3(g,sqrt(max(0.,1.-dot(g,g)))*uSide);else if(cap)n=vN;else if(uFull>.5)n=vec3(g,sqrt(max(0.,1.-dot(g,g)))*uSide);else n=unit(vN+vec3(g*.9,0.)*(1.-.6*abs(vN.y)));
  vec3 G=unit(mat3(uW)*(uForm>1.5?vN:wall||cap?vN:vec3(0.,0.,uSide))),N=unit(mat3(uW)*n);if(uForm<.5&&uFull>.5&&!cap)N=G=unit(mix(N,face,steep));else if(steep>0.)N=G=unit(mix(N,mat3(uW)*vec3(turns/max(length(turns),1e-3),.18*uSide)*(length(turns)>.05?1.:0.)/length(uW[0].xyz)+face*(length(turns)>.05?.15:1.),steep));
  /* the outline's own walls, like the teeth of a rail: flat faces with real corners, dark where they fold inward */
  float fold=0.;if(wall&&!cap){vec3 w0=mat3(uW)*vN/length(uW[0].xyz);fold=-(dot(dFdx(w0),dPx)+dot(dFdy(w0),dPy))/(dot(dPx,dPx)+dot(dPy,dPy)+1e-9);if(dot(face,N)>.5)N=unit(mix(N,face,.65));if(flank)N=unit(N+unit(mat3(uW)*vec3(0.,0.,1.))*clamp(vL.z*.0045,-.42,.42));}
  /* what it is made of. The picture is of the side: how deep in shade it says something lies means nothing on the top of a stock, and its rim would leave a scale on every facet there. Its colors are read blurred there, for the same reason */
  if(trued&&drawn){float turned=1.-smoothstep(.45+.1*uCut,.80+.12*uCut,abs(unit(vN).z));tone.a=mix(tone.a,uCut>.5?nook():1.,turned);if(turned>0.){vec4 c=textureLod(uTone,uvT,3.5+uCut);tone.rgb=mix(tone.rgb,c.rgb,turned*(.7+.3*uCut));b.z=mix(b.z,textureLod(uBump,uvT,3.5).z,turned);}}
  if(uCut>.5&&(plain||flank&&!cap))tone.a=mix(nook(),1.,plain?smoothstep(.45,.80,abs(unit(vN).z)):0.);vec3 al=tone.rgb*tone.rgb;float ao=tone.a*(1.-vK),ro=b.z,me=b.w;if(uForm<.5){float l=lumi(al);me=uArt>.5?smoothstep(.10,.28,l)*(1.-smoothstep(.25,.6,(max(al.r,max(al.g,al.b))-min(al.r,min(al.g,al.b)))/(max(al.r,max(al.g,al.b))+.01))):.3;ro=mix(.55,.24,me);ao=1.;if(uArt<.5)al*=.12;}
  /* a product photo has its own light baked in: broad pale patches go back to the color of the part, print and cuts stay */
  if(drawn&&!wall&&!(uBlade>.5&&me>.8)){vec3 lo=textureLod(uTone,uvT,5.).rgb;lo*=lo;float q=lumi(textureLod(uTone,uvT,2.5).rgb);q*=q;al*=pow(clamp(max(q,.004)/max(lumi(lo),.004),.25,4.),-.55);al=mix(al,min(al,lo),max(step1,steep)*.9);}
  ao*=1./(1.+.022*max(fold,0.));float steel=smoothstep(.62,.8,me),bright=smoothstep(.86,.97,me),bare=smoothstep(.25,.45,me),raw=1.-bare,hue=(max(al.r,max(al.g,al.b))-min(al.r,min(al.g,al.b)))/(max(al.r,max(al.g,al.b))+.004);
  ${root.Edges?.here.made ?? ''}
  /* the surface close by, in inches along the part */
  vec3 an=abs(uForm>1.5||wall?unit(vN):vec3(0.,0.,1.)),gx=dFdx(vL)*.01,gy=dFdy(vL)*.01,L0=vL*.01;vec2 q,qx,qy;if(an.z>.55){q=L0.xy;qx=gx.xy;qy=gy.xy;}else if(an.y>an.x){q=L0.xz;qx=gx.xz;qy=gy.xz;}else{q=L0.zy;qx=gx.zy;qy=gy.zy;}
  float px=max(length(qx),length(qy)),fine=smoothstep(.022,.006,px)*smoothstep(.14,.50,abs(dot(G,V)))*(1.-steep)*(1.-.7*slope);float fresh=step(.5,uBlade)*bare,gs=mix(.8,2.4,fresh);vec4 w1=textureGrad(uWear,q*gs,qx*gs,qy*gs),w2=textureGrad(uWear,q*.171+.31,qx*.171,qy*.171);vec2 gr=vec2(0.);if(fine>.01)gr=vec2(textureGrad(uWear,q*gs+vec2(.0045,0.),qx*gs,qy*gs).g,textureGrad(uWear,q*gs+vec2(0.,.0045),qx*gs,qy*gs).g)-w1.g;
  float warm0=smoothstep(.62,.74,hue)*(1.-smoothstep(.12,.3,me))/* wood and leather, not a tan coat */,coat=GUN*smoothstep(.45,.54,hue)*(1.-warm0)*(1.-smoothstep(.12,.3,me))*step(al.b,al.r),kept=uCut*uGrounds*(1.-uBlade)*(1.-steep);
  /* molded grain, blasted hard coat, milled steel or walnut, as Blender measured an inch of each. A builder's own shapes turn sharply at their edges, and there the finish has gone thin */
  if(kept>0.){float kind=steel>.5?2.:bare>.5?1.:warm0>.5?3.:coat>.5?1.:0.,by=kind<.5?1.3:kind<1.5?2.2:1.;vec4 s=textureGrad(uGround,vec3(q*by,kind),qx*by,qy*by);float wide=.5+(textureGrad(uGround,vec3(q*.23+.37,kind),qx*.23,qy*.23).w-.5)*mix(1.,.3,smoothstep(.018,.045,lumi(al)));vec2 e=(s.xy*2.-1.)*(kind<.5?.24:kind<1.5?.09:kind<2.5?.09:.20)*(1.-bright);vec3 t=an.z>.55?vec3(e,0.):an.y>an.x?vec3(e.x,0.,e.y):vec3(0.,e.y,e.x);N=unit(N+mat3(uW)*t/length(uW[0].xyz)*kept);float k=mix(1.,.45,bright);al*=mix(1.,(.80+.40*s.w)*(.66+.68*wide),k);ro+=((s.w-.5)*.12+(wide-.5)*.22)*k;ao*=mix(1.,.55+.45*s.z,kept);
    if(uForm>1.5&&!trued){vec3 a=dFdx(vN),c=dFdy(vN),x=dFdx(vL),y=dFdy(vL);edge=max(edge,smoothstep(.10,.45,(dot(a,x)+dot(c,y))/(dot(x,x)+dot(y,y)+1e-6)));}}
  float grit=(1.-kept)*mix(mix(.40,.22,bare),.08,steel)*(1.-bright)*(hue>.45&&me<.2?.35:1.);{vec3 t=an.z>.55?vec3(gr,0.):an.y>an.x?vec3(gr.x,0.,gr.y):vec3(0.,gr.y,gr.x);N=unit(N-mat3(uW)*t/length(uW[0].xyz)*grit*fine);}
  /* a blade is ground and polished in long strokes from the handle to the point: fine lines that break a highlight up across them. A mirror polish keeps only a trace of them, and at the edge itself there are none */
  /* stainless steel is brushed along the part, very finely */
  if(GUN*bright>0.){float cut=an.z>.4?L0.y:L0.z,cx=an.z>.4?gx.y:gx.z,cy=an.z>.4?gy.y:gy.z,k=bright*GUN*smoothstep(.016,.004,px)*(1.-smoothstep(.4,.7,an.x));if(k>0.){vec2 s1=vec2(L0.x*.09,cut*2.6),a1=vec2(gx.x*.09,cx*2.6),b1=vec2(gy.x*.09,cy*2.6);float l1=textureGrad(uWear,s1,a1,b1).g-textureGrad(uWear,s1+vec2(0.,.0045),a1,b1).g,l2=textureGrad(uWear,s1*vec2(1.7,.41)+.3,a1*vec2(1.7,.41),b1*vec2(1.7,.41)).g-.5;N=unit(N-mat3(uW)*(an.z>.4?vec3(0.,1.,0.):vec3(0.,0.,1.))/length(uW[0].xyz)*(l1*.06+l2*.012)*k);al*=1.+l2*.05*k;ro+=l2*.05*k;}}
  if(uBlade>.5&&me>.975){float cut=an.z>.4?L0.y:L0.z,cx=an.z>.4?gx.y:gx.z,cy=an.z>.4?gy.y:gy.z,k=smoothstep(.10,.36,ro),wide=mix(.25,1.,smoothstep(.0065,.002,px));vec2 s1=vec2(L0.x*.018,cut*1.9),a1=vec2(gx.x*.018,cx*1.9),b1=vec2(gy.x*.018,cy*1.9);float l1=textureGrad(uWear,s1,a1,b1).g-textureGrad(uWear,s1+vec2(0.,.0045),a1,b1).g,l2=textureGrad(uWear,s1*vec2(1.7,.37)+.3,a1*vec2(1.7,.37),b1*vec2(1.7,.37)).g-.5;vec3 t=an.z>.4?vec3(0.,1.,0.):vec3(0.,0.,1.);N=unit(N-mat3(uW)*t/length(uW[0].xyz)*(l1*.28+l2*.09*wide)*mix(.10,1.,k)*step(.17,ro));al*=1.+l2*.30*k*wide;ro+=l2*.10*k*wide;}
  ${root.Edges?.here.grain ?? ''}
  /* wood and leather (a knife's stacked leather is not lacquered, so it shines less than a stock): photographed bright, but oiled walnut and an old grip are dark. On the back of a grip the photo has nothing to say across the width, so the grain is made here, running lengthwise */
  float warm=smoothstep(.40,.62,hue)*(1.-smoothstep(.12,.3,me))*step(.5,uForm);if(warm>0.){vec3 m=al;if(wall&&(GUN<.5||hue>.66)){vec3 t=textureLod(uTone,uv,4.).rgb;m=t*t;float s1=textureGrad(uWear,vec2(L0.z*1.35,(L0.x+L0.y)*.05),vec2(gx.z*1.35,(gx.x+gx.y)*.05),vec2(gy.z*1.35,(gy.x+gy.y)*.05)).r,s2=textureGrad(uWear,vec2(L0.z*3.1+.4,(L0.x+L0.y)*.11),vec2(gx.z*3.1,(gx.x+gx.y)*.11),vec2(gy.z*3.1,(gy.x+gy.y)*.11)).g;m*=mix(.45,1.35,s1)*mix(.8,1.2,s2);}al=mix(al,m*vec3(.50,.47,.45),warm);ro=mix(ro,ro*.86+.02+.14*step(.5,uBlade),warm);}
  /* black oxide, hard coat and polymer give back two or three parts in a hundred: the photo's studio made them paler */
  /* sprayed tan is chalky: paler and grayer than what it is mixed from */al=mix(al,vec3(lumi(al))*vec3(1.05,1.,.93),.34*coat)*(1.+.42*coat);float black=(1.-bright)*(1.-smoothstep(.22,.45,hue))*(1.-smoothstep(.07,.20,lumi(al))),dull=(1.-steel)*black;al*=1.+mix(-.52,mix(.6,-.40,smoothstep(.010,.040,lumi(al))),GUN)*dull;ao*=1.-.30*step1;ao=mix(ao,max(ao,mix(plain?.52:.24,.62,steel)),GUN);/* a wall deep in a step stays a wall, not a hole */ro+=.10*step1;
  /* edges, from how the relief turns, where hands and holsters have rubbed the finish thin */
  edge*=1.-steep;if(plain)edge=max(edge,smoothstep(1.15,1.8,length(vN)));float rub=(1.-.6*step1)*edge*mix(smoothstep(.35,.75,w2.r*.65+w1.r*.35+edge*.12),smoothstep(.56,.80,textureGrad(uWear,q*.043+.13,qx*.043,qy*.043).r*.55+w2.r*.45)*(.35+.65*smoothstep(.3,.7,w1.r))*.8,GUN)*(1.-.7*fresh);
  vec3 under=mix(vec3(.60,.61,.62),vec3(.42,.41,.40),steel);/* a holster dulls an edge to grey, it doesn't polish it: never a white line */${root.Edges ? 'rub*=uStuff<-.5?.3:1.;' : ''}al=mix(al,under,rub*bare*(1.-bright)*mix(.17,.42,uCut));me=mix(me,1.,rub*bare*(1.-bright)*mix(.32,.75,uCut));al*=1.+.55*uCut*rub*raw;ro=mix(ro,mix(ro*.80,.47,bare),rub);
  /* fingerprints, wiped streaks and fine scratches: nothing in the shade, only in a highlight. A blade is new: a trace of them, no scratches across it, and a finer grain (fresh). On polished steel a scratch would look like a crack, so there it is faint */
  ro+=((w2.a-.12)*mix(.10,.16,steel)*(1.-.4*raw)*(1.-.9*bright*GUN)+(w1.r-.5)*.09)*(1.-.85*fresh);ro=mix(ro,ro*.62,w1.b*(.35+.5*bare)*fine*(1.-max(fresh,.8*bright)));if(steel>.0&&bright<.5)ro+=(1.-.5*fresh)*(textureGrad(uWear,q*vec2(.06,1.7),qx*vec2(.06,1.7),qy*vec2(.06,1.7)).g-.5)*.16*steel;
  al*=mix(.90+.20*w2.r,1.,.8*fresh);ro=clamp(ro*mix(mix(1.08,.84,bare),1.,bright),.045,1.);if(flank&&bright<.5)ro=max(ro,.40);
  /* hard coat, black oxide and polymer are matte: a lamp on them is a broad, soft sheen and never a patch with an edge. Only where a finish is rubbed through does it shine */
  ro=max(ro,mix(mix(.36,.47,dull),mix(.50,.28,bare),GUN)*smoothstep(.25,.70,black)*(1.-rub*.8));
  /* where the surface turns within one point, its highlight is wider, or it would crawl */
  {vec3 a=dFdx(N),c=dFdy(N);ro=sqrt(sqrt(min(ro*ro*ro*ro+min(.35*(dot(a,a)+dot(c,c)),.16),1.)));}
  if(dot(N,V)<0.)N=unit(N-V*dot(N,V)*1.02);float nv=clamp(dot(N,V),.02,1.),a=max(ro*ro,.002);vec3 f0=max(mix(mix(vec3(.04-.016*dull),al*1.25+.012,me),sqrt(al)*1.04,bright),vec3(.92,.97,1.06)*GUN*bare*mix(.050,.066,steel)),df=al*(1.-me*.95),R=reflect(-V,N);
  bool glass=false;if(uGlass.w>0.){float k=uGlass.w>1.5?floor(vT.y*uGlass.w):floor(vT.x*4.);glass=k==uGlass.x||k==uGlass.y;if(glass){N=G=unit(mat3(uW)*vN);if(dot(N,V)<0.)N=G=-N;nv=clamp(dot(N,V),.02,1.);ro=.05+.10*smoothstep(.5,.9,w2.a);a=.004;f0=vec3(.04);df=vec3(0.);R=reflect(-V,N);}}
  /* light */
  vec3 key=uLampN>0?unit((uLampA[0].xyz+uLampB[0].xyz)*.5-vP):vec3(0.,1.,0.);float sh=1.;{vec3 Gv=G*sign(dot(G,V));if(uLampN>0)sh=dot(Gv,key)<-.05?0.:lit(vP,Gv,key);}
  vec3 E=around(N);{float k=clamp(lumi(uLampC[0].rgb)*max(dot(N,key),0.)/max(lumi(E),1e-5),0.,.85);E*=1.-k*(1.-sh);}vec3 body=unit(vec3(0.,-1.3,-.4)*uFoot-vP);
  /* no flat side is quite flat: a very slight crown, so that what it mirrors changes from its top to its foot and moves when it moves. And light goes back and forth in a gap between two bright walls. M: which way the mirror faces. Seen along the surface it is smoother than the shape, or every rib would flash on its own */
  vec3 M=N;if(GUN>.5){float f=clamp(lumi(f0)+lumi(df),0.,.9);ao=max(ao,((ao*(2.0404*f-.3324)+(.6417-4.7951*f))*ao+(2.7552*f+.6903))*ao);N=unit(N-unit(uW[1].xyz)*sin(clamp(vL.y*.012,-4.7,4.7))*.27*mix(.45,1.,bare));float z=dot(G,V);M=unit(mix(N,z<0.?-G:G,.8*(1.-smoothstep(.12,.60,abs(z)))));R=reflect(-V,M);nv=clamp(dot(M,V),.02,1.);}E*=(1.-.45*max(dot(N,body),0.))*ao;
  vec3 dif=vec3(0.),spe=vec3(0.);
  for(int i=0;i<uLampN;i++){vec3 q0=uLampA[i].xyz-vP,ab=uLampB[i].xyz-uLampA[i].xyz,p1=q0;float aa=dot(ab,ab);if(aa>1e-6){float rab=dot(R,ab),t=clamp((dot(R,q0)*rab-dot(ab,q0))/max(aa-rab*rab,1e-4*aa),0.,1.);p1=q0+ab*t;}vec3 c2=dot(p1,R)*R-p1;p1+=c2*clamp(uLampA[i].w/max(length(c2),1e-5),0.,1.);float dd=length(p1);vec3 l=p1/dd;float a1=clamp(a+uLampA[i].w*.5/dd,0.,1.),e=a/a1;spe+=uLampC[i].rgb*gg(N,V,l,a,f0)*(1.-.35*dull)*(aa>1e-6?e:e*e)*(i==0?mix(sh,1.,.65*bright*GUN):1.)*smoothstep(-.02,.12,dot(G,l));}
  for(int i=0;i<uShotN;i++){vec3 l=(uShotA[i].xyz-vP)/uFoot;float d2=dot(l,l)+.04;l/=sqrt(d2);vec3 c=uShotC[i].rgb/d2;dif+=c*max(dot(N,l)*.9+.1,0.);spe+=c*gg(N,V,l,max(a,.03),f0);}
  for(int i=0;i<uBeamN;i++){vec3 l=(uBeamA[i].xyz-vP)/uFoot;float d2=dot(l,l)+.5;l/=sqrt(d2);float k=max(dot(-l,uBeamD[i].xyz),0.),w=uBeamC[i].w;vec3 c=uBeamC[i].rgb*(pow(k,w)+pow(k,w*.12)*.045)/(1.+d2*.0035);dif+=c*max(dot(N,l),0.);spe+=c*gg(N,V,l,max(a,.05),f0);}
  float so=clamp(pow(nv+ao,exp2(-16.*a-1.))-1.+ao,0.,1.)*(1.-.55*steep),me2=clear(vP,R,ro);vec3 env=mirror(vP,R,ro*mix(1.,.4,GUN));
  /* a brushed or blasted metal draws what it mirrors out, across the length of the part: up to five looks into the room, side by side (uLooks). And the room is a picture of the walls only, evenly bright: its lamps and its floor are spread a little further apart, by how far each is from the middle. But a lamp stays a glint on a black slide: the brightest is held back, or it would burn a white patch into it */
  if(GUN>.5){if(uLooks>0&&bare>.5){vec3 u=cross(M,unit(uW[0].xyz));float l=length(u);if(l>.2){u*=mix(.10,.16,steel)/l;env*=uLooks>2?.34:.5;for(int i=0;i<uLooks;i++){float d=uLooks>2?(i==0?-1.:i==1?-.5:i==2?.5:1.):(i==0?-.7:.7);env+=mirror(vP,reflect(-V,unit(M+u*d)),ro*.4)*(uLooks>2?(abs(d)>.7?.13:.20):.25);}}}
    float l=lumi(env)/max(lumi(uAll),1e-4);l=pow(clamp(l,.06,12.),1.15);env*=mix(1.55,2.8,black)*l/(1.+mix(.15,.4,black)*l);
    /* a coat gives back a few parts in a hundred, so whatever it mirrors, it keeps its color: past 1.6 times the light all round that rises ever slower, and never beyond 4. Bare bright steel has a limit of its own, further down */
    float o=lumi(env)/max(lumi(uAll),1e-4),k=max(o-1.6,0.);env*=mix((min(o,1.6)+k/(1.+k/2.4))/max(o,1e-4),1.,bright);}
  vec4 e1=vec4(-1.,-.0275,-.572,.022)*ro+vec4(1.,.0425,1.04,-.04);float e2=min(e1.x*e1.x,exp2(-9.28*nv))*e1.x+e1.y;vec2 fg=vec2(-1.04,1.04)*e2+e1.zw;fg.y*=1.-mix(.5*dull,mix(.45,.40,raw)*black,GUN);if(uBlade>.5){fg.y*=1.-.75*warm;spe*=1.-.65*warm;}
  vec3 c=df*(E+dif)+env*(f0*fg.x+fg.y)*me2*so;
  /* the eye takes the color of the room out of a black thing: only what shines on it keeps the lamp's color */
  {float l=lumi(c);c=mix(c,vec3(l*mix(.80,.92,GUN)),mix(dull,black,GUN)*mix(.62,.88,GUN)*(1.-smoothstep(.06,.35,l)));}
  /* on black finishes a strong colored lamp is a dim sheen, and paler than the lamp; on blued or painted steel a little more than on polymer */
  {float l=lumi(spe);spe=mix(spe,mix(spe,vec3(l),.45)/(1.+l/(mix(.17,.10,dull)*(1.+mix(2.2*uCut,mix(1.2,2.,bare),GUN)))),black*(1.-rub));}
  c=mix(c,vec3(lumi(c)),.4*bright*GUN);c+=spe*so;
  /* satin steel is never a white stripe: toward the top its light is held back, so that the round keeps its gradient */
  if(GUN*bright>0.){float l=lumi(c),k=max(l-.55,0.);c*=mix(1.,(min(l,.55)+k/(1.+k*1.05))/max(l,1e-5),bright*GUN);}
  /* and a dark coat is never a white face, whatever shines on it: all it gives back, lamp and mirrored room together, is held back past a tenth, painted metal at a quarter at most and polymer at a seventh. What is rubbed bare at an edge may glint */
  if(GUN*black>0.){float l=lumi(c),k=max(l-.1,0.);c*=mix(1.,(min(l,.1)+k/(1.+k*mix(7.,20.,dull)))/max(l,1e-5),GUN*black*(1.-rub));}
  if(GUN>.5)c+=uAll*edge*smoothstep(-.05,.55,N.y)*mix(.04,.10,bare)*mix(.15,1.,smoothstep(.35,.70,w2.r))*.8*ao;
  if(glass){                                                       /* a coated lens: a dark tube behind it with the far end's light at the bottom, a thin tinted mirror in front, a weaker one from the glass inside */
    mat3 B=transpose(mat3(uW));vec3 v1=unit(B*V);vec2 at=vN.yz/.33,slope=v1.yz/max(abs(v1.x),.12),in1=at-slope*1.1,in2=at-slope*2.6;float rim=smoothstep(.55,1.,length(at)),f=.028+.95*graze(nv);
    vec3 z=unit(uW[0].xyz)*sign(v1.x),R2=reflect(-V,unit(mix(N,z,2.4)));vec3 t1=mix(vec3(.62,.30,1.),vec3(.28,1.,.62),smoothstep(.30,.95,nv+rim*.25)),t2=vec3(1.,.55,.22);if(uGlass.w>1.5&&floor(vT.y*uGlass.w)==uGlass.y)t1=vec3(1.,.22,.12);
    vec3 tube=E*.030*smoothstep(.75,1.25,length(in1))*(1.-.5*smoothstep(1.2,2.2,length(in1))),end=mirror(vP,-V,.10)*.55*vec3(.90,1.,.93)*smoothstep(.62,.46,length(in2));
    c=(tube+end)*(1.-f)*mix(1.,.35,rim)+mirror(vP,R,ro)*me2*(f+.055*t1)*mix(vec3(1.),t1,.55)+mirror(vP,R2,.12)*.022*t2+spe*mix(vec3(1.),t1,.7)*.7;}
  ${root.Edges?.here.glass ?? ''}o=vec4(shown(c),1.)*uFade;}`;
  /* Light in the air and on the glass, added over the picture. uKind 0: a beam in mist and rain. 1: the glare of a lamp or laser that points your way. 2: a laser's line. 3: a lit lens or reticle. */
  const GLOW_VS = `#version 300 es
layout(location=0)in vec3 p;uniform mat4 uP;uniform int uKind;uniform vec3 uA,uX,uY,uD;uniform vec4 uS;uniform vec2 uR;out vec3 vW;out vec2 vQ;
void main(){vQ=p.xy;
  if(uKind==0){float r=mix(uS.x,uS.y,p.z);vW=uA+uD*(p.z*uS.z)+(uX*p.x+uY*p.y)*r;gl_Position=uP*vec4(vW,1.);}
  else if(uKind==1){vW=uA;vec4 c=uP*vec4(uA,1.);gl_Position=vec4(c.xy+p.xy*uS.xy*vec2(uR.y/uR.x,1.)*c.w,0.,c.w);}
  else if(uKind==2){vec4 a=uP*vec4(uA,1.),b=uP*vec4(uD,1.);float k=clamp((.06-a.w)/(b.w-a.w),0.,1.);if(a.w<.06)a=mix(a,b,k);k=clamp((.06-b.w)/(a.w-b.w),0.,1.);if(b.w<.06)b=mix(b,a,k);vec4 c=mix(a,b,p.z);vW=mix(uA,uD,p.z);vec2 t=(b.xy/b.w-a.xy/a.w)*uR;t=length(t)<1e-4?vec2(1.,0.):normalize(t);gl_Position=c+vec4(vec2(-t.y,t.x)*p.x*uS.x/uR*2.*c.w,0.,0.);}
  else{vW=uA+uX*p.x+uY*p.y;gl_Position=uP*vec4(vW,1.);}
}`;
  const GLOW = `#version 300 es
precision highp float;precision highp int;in vec3 vW;in vec2 vQ;out vec4 o;uniform int uKind;uniform vec3 uEye,uA,uX,uY,uD,uCol;uniform vec4 uS;uniform vec2 uR,uC;uniform float uF,uLevel,uShape;${LIGHT}${RAIN}${TUBE}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float ring(float r,float at,float w){return smoothstep(w,w*.35,abs(r-at));}
void main(){vec3 c=vec3(0.);
  if(uKind==0){
    float k=(uS.y-uS.x)/uS.z,s0=uS.x/k;vec3 d=normalize(vW-uEye),co=uEye-(uA-uD*s0);float cs=1./(1.+k*k),dd=dot(d,uD),od=dot(co,uD),a=dd*dd-cs,b=dd*od-cs*dot(d,co),q=od*od-cs*dot(co,co),h=b*b-a*q;if(h<0.)discard;h=sqrt(h);
    float t0=(-b-h)/a,t1=(-b+h)/a;if(t0>t1){float z=t0;t0=t1;t1=z;}if(a<0.){if(od+(t0+t1)*.5*dd<0.)discard;}else if(dd>0.){t0=t1;t1=60.;}else{t1=t0;t0=0.;}
    if(abs(dd)>1e-4){float n0=(s0-od)/dd,n1=(s0+uS.z-od)/dd;t0=max(t0,min(n0,n1));t1=min(t1,max(n0,n1));}t0=max(t0,.03);if(t1<=t0)discard;
    float st=(t1-t0)/11.,t=t0+st*hash(gl_FragCoord.xy*.7+fract(uT)*3.),sum=0.;for(int i=0;i<11;i++,t+=st){vec3 e=co+d*t;float s=dot(e,uD),r=length(e-uD*s)/(s*k),g=max(0.,1.-r*r);vec3 w=uEye+d*t;s-=s0;
      sum+=(g*g*g*1.0+pow(g,14.)*2.6)/(.42+s*s*.10+s*.42)*smoothstep(uS.z,uS.z*.4,s)*(.45+1.1*noise(w.xy*2.6+vec2(w.z*1.7-uT*.22,uT*.10)))*(.75+.5*noise(w.yx*7.+w.z*4.+uT*.3));}
    vec2 uv=(gl_FragCoord.xy/uR*2.-1.-uC)*vec2(uR.x/uR.y,1.);float to=max(dot(uD,-d),0.);c=uCol*sum*st*(.55+.7*to+2.2*pow(to,6.))*(1.+3.2*min(1.,falling(uv*1.9+vec2(.37,0.))+falling(uv*3.1)));}
  else if(uKind==1){vec2 q=vQ*uS.xy;float r=length(q);c=uCol*(exp(-r*r*900.)*3.+.020/(r*r*26.+.012)*.12+exp(-r*7.)*.24+exp(-abs(q.y)*150.)*exp(-abs(q.x)*3.1)*.55+exp(-abs(q.y)*34.)*exp(-abs(q.x)*2.2)*.09)*smoothstep(1.,.55,length(vQ));}
  else if(uKind==2){float x=abs(vQ.x),far=distance(vW,uA);c=mix(uCol,vec3(1.),exp(-x*x*70.)*.55)*(exp(-x*x*40.)*1.1+exp(-x*5.)*.20)*(.42+.75*noise(vec2(far*9.-uT*.5,uT*.7))+.9*step(.86,hash(vec2(floor(far*46.),floor(uT*19.)))))*exp(-far*.05)*smoothstep(1.,.7,x);}
  else{float r=length(vQ);
    if(uShape<.5){float n=.5+.5*sin(atan(vQ.y,vQ.x)*24.+r*40.);c=uCol*(exp(-r*r*9.)*3.+.7*smoothstep(1.,.86,r)*(.55+.45*n)+ring(r,.93,.07)*.5);}                               /* a lamp's bowl, full of light */
    else{vec2 at=(vQ-uD.xy)*uS.xy;float px=max(length(dFdx(at)),length(dFdy(at))),q=length(at),k=max(uShape<1.5?.055:.032,px*1.15),dot0=exp(-q*q/(k*k)),halo=exp(-q*5.)*.42;c=uCol*(dot0*2.2+halo)+vec3(1.)*dot0*.75;
      if(uShape>1.5&&uShape<2.5){float a=atan(at.y,at.x),wd=max(.045,px*1.1),tick=max(smoothstep(wd,wd*.4,abs(at.x)),smoothstep(wd,wd*.4,abs(at.y)))*smoothstep(.46,.48,q)*smoothstep(.66,.64,q);c+=uCol*(ring(q,.46,wd)*1.7+exp(-abs(q-.46)*16.)*.35+tick*1.4);}
      if(uShape>2.5&&uShape<3.5){float wd=max(.026,px*1.0),l=max(smoothstep(wd,wd*.25,abs(at.x)),smoothstep(wd,wd*.25,abs(at.y)))*smoothstep(.05,.09,q)*smoothstep(.95,.7,q),m=smoothstep(.03,.012,abs(fract(q*6.+.5)-.5)/6.)*max(smoothstep(.075,.06,abs(at.x)),smoothstep(.075,.06,abs(at.y)))*step(.1,q)*smoothstep(.8,.75,q);c+=uCol*(l*1.9+m*.8*step(px,.02));}
      if(uShape>3.5)c=uCol*(exp(-r*r*3.)*.5+exp(-dot(at,at)*46.)*1.3);                                                                                                                            /* from the front: only its glow in the coating */
      c+=uCol*.05*smoothstep(1.,.3,r);c*=smoothstep(1.,.9,max(abs(vQ.x),abs(vQ.y)));if(uS.w>.5)c*=smoothstep(1.,.93,r);}}
  o=vec4(tube(1.-exp(-c*uLevel*1.2),gl_FragCoord.xy),0.);}`;
  /* On the few devices that can't draw to pictures brighter than white, each color would stop at white on its own: fire turned green and marble blue. There, light that is too bright is brought down as a whole, so it keeps its color. */
  const PLAIN = !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'), kept = f => /out vec4 o;/.test(f) && /void main\(\)/.test(f) ? `${f.replace(/void main\(\)/, 'void shade0()')}\nvoid main(){shade0();float most=max(o.r,max(o.g,o.b));if(most>1.)o.rgb/=most;}` : f;
  /* Programs are made a few at a time. A driver that makes them one after another would otherwise hold up the whole page, from the first question about one of them until the last was done: on a slow laptop that can take minutes, and the page could not even say so. */
  const making = new Set(), queue = [], busy = new Set(), early = new Map(), aside = gl.getExtension('KHR_parallel_shader_compile'), SIDE = aside ? 8 : 1; let wanted = 0, pumped = -99;
  function start(p) { p.made = [[gl.VERTEX_SHADER, p.src[0]], [gl.FRAGMENT_SHADER, p.src[1]]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; }); gl.linkProgram(p); }
  /** Lets the next ones in when some are done. Without a driver that says so, one is waited for at a time, so that each frame of the page takes no longer than one program. */
  function pump() {
    const now = performance.now(); if (now - pumped < (aside ? 4 : 10)) return; const lost = gl.isContextLost();
    for (const p of busy) if (lost || gl.getProgramParameter(p, aside ? aside.COMPLETION_STATUS_KHR : gl.LINK_STATUS) || !aside) { busy.delete(p); making.delete(p); }
    let n = 0; while (queue.length && busy.size < SIDE) { const p = queue.shift(); start(p); busy.add(p); n++; } if (n) gl.flush(); pumped = performance.now(); // counted from here, or one that was waited for would let the next one in at once
  }
  /** Whether a program that was asked for is there. Asking never waits for it. */
  const finished = p => { pump(); return !!p.made && !busy.has(p) || gl.isContextLost(); };
  /** For programs that somebody will want later: list() gives their pairs of sources. The function that comes back asks for them all, and is true once they are there. program() with the same sources then finds what was made here. */
  const ahead = list => { let all = null; return () => (all ??= list().map(([v, f]) => { const k = `${v}\n${f}`; if (!early.has(k)) early.set(k, begin(v, f)); return early.get(k); })).every(finished); };
  const taken = (v, f) => { const k = `${v}\n${f}`, p = early.get(k); early.delete(k); return p ?? begin(v, f); };
  /** How far the browser is with the programs asked for so far, 0 to 1. A driver that sees them for the first time can need a while. */
  const progress = () => { pump(); return wanted ? 1 - making.size / wanted : 0; };
  /** Asks for a program without waiting for it: the browser can make it on another thread. */
  function begin(v, f) { const p = gl.createProgram(); p.src = [v, PLAIN ? kept(f) : f]; wanted++; making.add(p); queue.push(p); pump(); return p; }
  function program(v, f, p = taken(v, f)) {
    if (!p.made) { const i = queue.indexOf(p); if (i >= 0) queue.splice(i, 1); start(p); } busy.delete(p); making.delete(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(p.made.map(x => gl.getShaderInfoLog(x)).join(' ').trim() || gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } return { p, u };
  }
  /** The light's own program. ready() asks for it once a model with something to switch on is there, so the first press doesn't wait. */
  let glow = null, asked = null; gl.getExtension('KHR_parallel_shader_compile'); const ready = () => { asked ??= begin(GLOW_VS, GLOW); }, glowing = () => glow ??= (() => {
    ready(); const g = program(null, null, asked), N = 40, v = [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0, -1, 0, 0, 1, 0, 0, -1, 0, 1, 1, 0, 1]; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, k = 1 / Math.cos(Math.PI / N); v.push(Math.cos(a) * k, Math.sin(a) * k, 0, Math.cos(a) * k, Math.sin(a) * k, 1); }   // a square, a line, and a cone's side
    g.vao = gl.createVertexArray(); gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); g.side = (N + 1) * 2; return g;
  })();
  const FLAT = '#version 300 es\nlayout(location=0)in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'; let room, front, solid; try { room = program(FLAT, ROOM); front = program(FLAT, FRONT); solid = program(VS, FS); } catch (e) { console.warn('The 3D view is off:', e.message); root.Show = null; return; }
  const shade = program(`#version 300 es
layout(location=0)in vec3 p;uniform mat4 uSL,uW;uniform vec3 uOff;uniform float uSide;void main(){gl_Position=uSL*uW*vec4(p.xy+uOff.xy,p.z*uSide+uOff.z,1.);}`, '#version 300 es\nprecision lowp float;void main(){}'), DARK = 1536, KEY = (v => v.map(x => x / Math.hypot(...v)))([-.42, .78, -.5]); let dark = null;
  /** The key light's own view of one model, for its shadows. */
  function sun(pos, r, key) { const [a, b, c] = key, l = Math.hypot(c, a), R = [c / l, 0, -a / l], U = [b * R[2], c * R[0] - a * R[2], -b * R[0]], M = new Float32Array(16); [R, U, [-a, -b, -c]].forEach((v, i) => { for (let k = 0; k < 3; k++) M[k * 4 + i] = v[k] / r; M[12 + i] = -(v[0] * pos[0] + v[1] * pos[1] + v[2] * pos[2]) / r; }); M[15] = 1; return M; }
  function darkroom() { if (dark) return dark; const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, DARK, DARK); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); return dark = { t, f }; }
  const tri = gl.createVertexArray(), tb = gl.createBuffer(); gl.bindVertexArray(tri); gl.bindBuffer(gl.ARRAY_BUFFER, tb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  const texture = (src, w, h, mip = true) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t; };

  /** Its program, for one film: asked for early, and never waited for in a frame. True once it is there. tone: "vec3 tone(vec3 c)" as source, as Stage.toneGLSL gives it. */
  const films = new Map(); let wear = null, nearFirst = null;
  function askHere(tone = FILM) {
    let f = films.get(tone); if (!f) films.set(tone, f = SIMPLE.on ? { it: null, bad: true } /* it keeps its studio light */ : { p: begin(SAME, HERE(tone)), q: begin(SAME, NEAR), it: null, bad: false }); if (f.it || f.bad) return true; if (![f.p, f.q].every(finished)) return false;
    try { f.it = program(null, null, f.p); nearFirst ??= program(null, null, f.q); wear ??= worn(); } catch (e) { f.bad = true; console.warn('The weapon keeps its studio light:', e.message); } return true;
  }
  /** What years in hands do to a surface, in one picture that repeats: red broad blotches, green fine grain, blue scratches, alpha fingers. */
  function worn(N = 256) {
    let s = 90210; const die = () => { s = s * 16807 % 2147483647; return s / 2147483647; }, at = (x, y) => (y & N - 1) * N + (x & N - 1), a = new Float32Array(N * N), g = new Float32Array(N * N), b = new Float32Array(N * N), p = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
    for (const [n, k] of [[4, .42], [9, .28], [21, .18], [47, .12]]) { const l = Float32Array.from({ length: n * n }, die); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * n, v = y / N * n, i = u | 0, j = v | 0, q = smooth(u - i), r = smooth(v - j), L = (e, f) => l[f % n * n + e % n]; a[y * N + x] += k * mix(mix(L(i, j), L(i + 1, j), q), mix(L(i, j + 1), L(i + 1, j + 1), q), r); } }
    const w = Float32Array.from({ length: N * N }, die); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) g[y * N + x] = .5 + ((w[at(x, y)] * 2 + w[at(x + 1, y)] + w[at(x - 1, y)] + w[at(x, y + 1)] + w[at(x, y - 1)]) / 6 - .5) * 1.7;
    for (let i = 0; i < 70; i++) { let x = die() * N, y = die() * N, t = (die() < .7 ? (die() - .5) * .5 : die() * Math.PI), long = 14 + die() ** 2 * 120, k = .25 + .75 * die() ** 2; const bend = (die() - .5) * .012; for (let j = 0; j < long; j++, t += bend) { x += Math.cos(t); y += Math.sin(t); const e = at(Math.floor(x), Math.floor(y)), u = Math.sin(Math.PI * j / long); b[e] = Math.max(b[e], k * u); } }
    for (let i = 0; i < 15; i++) { const X = die() * N, Y = die() * N, t = die() * 3.14, c = Math.cos(t), q = Math.sin(t), R = 15 + die() * 9, k = .35 + .65 * die(), o = (die() - .5) * .5; for (let y = -30; y <= 30; y++) for (let x = -30; x <= 30; x++) { const u = (x * c + y * q) / R, v = (y * c - x * q) / (R * .72), r = Math.hypot(u, v); if (r > 1) continue; const e = at(Math.round(X + x), Math.round(Y + y)); p[e] = Math.max(p[e], k * smooth(clamp((1 - r) * 2.6)) * (.55 + .45 * Math.sin(Math.hypot(u, v + o) * R * 1.9)) * clamp(.4 + a[e])); } }
    for (let i = 0; i < N * N; i++) { d[i * 4] = clamp((a[i] - .5) * 1.7 + .5) * 255; d[i * 4 + 1] = clamp(g[i]) * 255; d[i * 4 + 2] = b[i] * 255; d[i * 4 + 3] = p[i] * 255; }
    gl.activeTexture(gl.TEXTURE3); const t = texture(d, N, N); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT); gl.activeTexture(gl.TEXTURE0); return t;
  }
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], brightness = c => c[0] * .3 + c[1] * .5 + c[2] * .2, stood = new WeakMap();
  /** The lamps that count most at one place, strongest first: [{ a, b, r, c }] in feet, a and b its ends, c its light there. One behind a wall doesn't count, and one that comes round a corner comes softly. rows: as rowsOf in the stage makes them. */
  function nearest({ rows, level = [1, 1, 1], rest = .034, solids = [], at: eye, air, dt = 0 }, on) {
    const found = []; rows.forEach((r, i) => {
      const L = level[r[11]]; if (!(L > rest)) return; let a = r.slice(0, 3), b = r.slice(4, 7), thick = r[3], q, f = 1, inv; const way = r.slice(12, 15);
      if (r[7] === 1) { const ab = less(b, a), l = Math.hypot(...ab) || .01, s = clamp(dot3(less(eye, a), ab) / (l * l)); q = less(a.map((v, k) => v + ab[k] * s), eye); const d = Math.hypot(...q) + .05; inv = 2 * Math.atan(.5 * l / d) / (d * l); }
      else {
        if (r[7] === 2) { const lo = a.map((v, k) => Math.min(v, b[k])), hi = a.map((v, k) => Math.max(v, b[k])), mi = lo.map((v, k) => (v + hi[k]) / 2), big = lo.map((v, k) => hi[k] - v), k = big.indexOf(Math.max(...big)), w = Math.max(...big.filter((_, e) => e !== k)); thick = w / 2; a = [...mi]; b = [...mi]; a[k] = lo[k] + w / 2; b[k] = Math.max(a[k], hi[k] - w / 2); q = less(eye.map((v, e) => (clamp(v, lo[e], hi[e]) + mi[e]) / 2), eye); f = Math.max(0, -dot3(way, q) / Math.hypot(...q)); }
        else { b = a; q = less(a, eye); if (r[7] === 3) f = smooth(clamp((-dot3(way, q) / Math.hypot(...q) - r[15]) / Math.max((1 - r[15]) * .35, 1e-4))); }
        inv = 1 / (dot3(q, q) + .03);
      }
      const c = r.slice(8, 11).map(v => v * L * f * inv), m = brightness(c); if (m > 0) found.push({ i, a, b, r: thick, q, c, m });
    });
    const least = brightness(air) * .03, soft = dt > 0 ? 1 - Math.exp(-dt * 8) : 1; found.sort((x, y) => y.m - x.m); found.length = Math.min(found.length, 8);
    found.forEach((l, k) => { const see = k < 7 && l.m > least && openTo(solids, eye, l.q, Math.hypot(...l.q)) ? 1 : 0; l.w = mix(on.get(l.i) ?? (dt > 0 ? 0 : see), see, soft); if (l.w > .004) on.set(l.i, l.w); else on.delete(l.i); });
    const sum = found.reduce((n, l) => n + l.m * l.w, 0), most = Math.min(1, brightness(air) * 3.4 / (sum || 1));   // together no more than the light worked out for the place allows: a candle at your elbow isn't the sun
    return found.filter(l => l.w > .004).map(l => ({ ...l, c: l.c.map(v => v * l.w * most), m: l.m * l.w * most })).sort((x, y) => y.m - x.m).slice(0, 4);
  }
  /**
   * The light of the place, as numbers for that program. here:
   *   tone                the film, as source (Stage.toneGLSL). open: how far the lens is open
   *   at, way             where you stand, in feet, and your axes in the place: { right, up, ahead }, one foot long. dt: seconds since the last frame
   *   air                 the light there in twelve numbers, as the stage's probe() gives it: from all round, then how much more from x, y and z, each red, green, blue
   *   env                 the rooms' mirror pictures: a TEXTURE_2D_ARRAY, one eight-sided map a room, six steps of blur
   *   roomOf(x, z)        which of them. lo, hi, mid, gain: four numbers a room: its corners, where its picture was taken from (and 1 over the picture's size), how bright it is now (and the light at its middle)
   *   rows, level, rest   the lamps as the stage's rows, how far each group is turned up, and what counts as off. solids: the walls, for which lamps you can see
   *   points, lights      shots [{ at, c }], c their light at 5 feet, and gun lights [{ at, dir, c, tight }], c the light in the middle of the beam, which hardly falls off in a room. In feet
   */
  function lightOf(H) {
    const FT = root.House?.FOOT ?? .816, A = H.air, k = (H.open ?? 1) * keepOf(brightness(A) * (H.open ?? 1)), W = H.way, four = (n, l) => { const o = new Float32Array(n * 4); l.slice(0, n).forEach((v, i) => o.set(v, i * 4)); return o; }, side = d => [0, 1, 2].map(c => (A[3 + c] * d[0] + A[6 + c] * d[1] + A[9 + c] * d[2]) * k), turn = d => [dot3(d, W.right), dot3(d, W.up), dot3(d, W.ahead)], put = p => turn(less(p, H.at)).map(v => v * FT);
    const place = H.env ?? H.rows; let mine = stood.get(place); if (!mine) stood.set(place, mine = { on: new Map(), room: -1, was: -1, since: 1, at: H.at }); const jump = Math.hypot(H.at[0] - mine.at[0], H.at[2] - mine.at[2]) > 3, dt = jump ? 0 : H.dt ?? 0; mine.at = [...H.at]; if (jump) mine.on.clear(); const rm = H.roomOf?.(H.at[0], H.at[2]) ?? 0; if (rm !== mine.room) { mine.was = mine.room; mine.room = rm; mine.since = mine.was < 0 ? 1 : 0; } mine.since = dt > 0 ? Math.min(1, mine.since + dt * 3) : 1;
    const lamps = nearest({ ...H, dt }, mine.on).map(l => ({ a: put(l.a), b: put(l.b), r: l.r * FT, c: l.c })), rooms = [rm, mine.since < 1 ? mine.was : rm], of = (l, n = 0) => four(2, rooms.map(i => [...l.slice(i * 4, i * 4 + 3), n ? l[i * 4 + 3] : i])), dark = clamp(brightness(A) / (H.gain[rm * 4 + 3] + 1e-5) * 1.6 + .22);
    const all = [A[0] * k, A[1] * k, A[2] * k], front = side(W.ahead), walls = H.solids ?? [], opens = at => { const d = less(at, H.at), far = Math.hypot(...d); return far < 1.5 || openTo(walls, H.at, d, far); }, calm = (c, n) => glare(c, brightness(A) * k, n), shots = (H.points ?? []).filter(s => opens(s.at)).slice(0, 4).map(s => [put(s.at), calm(s.c.map(c => c * 25 * (H.open ?? 1)), 5)]), beams = [];
    for (const b of H.lights ?? []) { const at = put(b.at), c = b.c.map(v => v * (H.open ?? 1)); if (Math.hypot(...at) > FT * 1.2) { if (opens(b.at)) beams.push([at, turn(b.dir), calm(c), b.tight ?? 90]); } else for (let i = 0; i < 3; i++) { all[i] += c[i] * 1.4e-4; front[i] += c[i] * 2.2e-4; } }   // your own light comes back to you off what it falls on
    beams.length = Math.min(beams.length, 3); const key = lamps[0];
    return { turn: new Float32Array([...W.right, ...W.up, ...W.ahead]), at: H.at, foot: FT, open: H.open ?? 1, all, x: side(W.right), y: side(W.up), z: front, cross: 1 - mine.since, env: H.env, ra: of(H.lo), rb: of(H.hi), rc: of(H.mid, 1), rg: of(H.gain).map((v, i) => i % 4 < 3 ? v * dark : 0),
      n: lamps.length, la: four(4, lamps.map(l => [...l.a, l.r])), lb: four(4, lamps.map(l => [...l.b, 0])), lc: four(4, lamps.map(l => [...l.c.map(c => c * k), 0])), key: key ? key.a.map((v, i) => (v + key.b[i]) / 2) : null,
      shots: shots.length, sa: four(4, shots.map(s => [...s[0], 0])), sc: four(4, shots.map(s => [...s[1], 0])), beams: beams.length, ba: four(3, beams.map(b => [...b[0], 0])), bd: four(3, beams.map(b => [...b[1], 0])), bc: four(3, beams.map(b => [...b[2], b[3]])) };
  }

  /**
   * Some work can only happen on the page's own thread: reading pictures, building the parts of kit.js, handing shapes to the graphics chip. A model needs a lot
   * of it at once, and done at once it would hold up a few frames. So it stands in line: a few milliseconds' worth in every frame, the rest in the next one.
   */
  const line = []; let serving = false; const SHARE = 6;
  const inTurn = work => new Promise((ok, no) => { line.push(() => { try { ok(work()); } catch (e) { no(e); } }); if (!serving) { serving = true; nextFrame(serve); } });
  function nextFrame(f) { let a = 0, b = 0; const once = () => { cancelAnimationFrame(a); clearTimeout(b); f(); }; a = requestAnimationFrame(once); b = setTimeout(once, 80); }   // a page in the background gets no frames, but its models still finish
  function serve() { const until = performance.now() + SHARE; do line.shift()(); while (line.length && performance.now() < until); if (line.length) nextFrame(serve); else serving = false; }

  /* ---------- from drawing to solid ---------- */
  const INK = `.b{fill:#666}.st{fill:#a8a8a8}.m{fill:#868686}.h{fill:#b0b0b0}.d{fill:#101010}.k{fill:none;stroke:#1c1c1c;stroke-width:3}.e{fill:none;stroke:#8a8a8a;stroke-width:3}.w{fill:none;stroke:#2a2a2a;stroke-width:5}.c{fill:none;stroke:#b5b5b5;stroke-width:9}.cb{fill:none;stroke:#555;stroke-width:14}.sw{fill:none;stroke:#a0a0a0;stroke-width:9}.lv{fill:#b9ff6a}.sl{fill:none;stroke:#3a3a3a;stroke-width:62}.sl2{fill:none;stroke:#777;stroke-width:3;stroke-dasharray:10 8}.pad{stroke:#333;stroke-width:104}.hair{fill:none;stroke:#1a2233;stroke-width:2.4;opacity:.75}.shine{fill:none;stroke:#fff;stroke-width:2.4;opacity:.4}`;
  /** The definitions a drawing points at, and the ones those point at. */
  function defs(text, seen = new Set()) { let out = ''; for (const [, id] of text.matchAll(/(?:href="#|url\(#)([^")]+)/g)) { if (seen.has(id)) continue; seen.add(id); const el = document.getElementById(id); if (el) { const s = el.outerHTML; out += defs(s, seen) + s; } } return out; }
  async function paint(svg, [x0, y0, x1, y1], w, h) {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" preserveAspectRatio="none"><style>${INK}</style><defs>${defs(svg)}</defs><g>${svg}</g></svg>`);
    await img.decode(); const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); return inTurn(() => { x.drawImage(img, 0, 0, w, h); return x.getImageData(0, 0, w, h); });
  }
  /** Shapes are worked out on other processor cores, so nothing on screen stutters meanwhile. Without workers it happens here. */
  const crew = []; let calls = 0, url = null, idle = 0, unable = false; const waiting = new Map(), MOST = clamp((navigator.hardwareConcurrency || 4) - 2, 1, LEAN ? 2 : 4);
  /** One more worker. They come when there is work and go when there has been none for a while: each keeps room for everything it ever made, 100 MB and more between them. */
  function hire() {
    url ??= URL.createObjectURL(new Blob([`const { make } = (${geometry})(); ${(root.KIT?.from ?? []).map(f => `(${f})(self);`).join('\n')} onmessage = async ({ data: { id, job } }) => { try { const r = await make(job, self.KIT); postMessage({ id, r }, r ? [...new Set(Object.values(r).filter(ArrayBuffer.isView).map(a => a.buffer))] : []); } catch (e) { postMessage({ id, e: String(e) }); } };`], { type: 'text/javascript' }));
    const w = new Worker(url); w.load = 0; w.onmessage = ({ data: { id, r, e } }) => { const c = waiting.get(id); waiting.delete(id); w.load--; w.did = true; if (e) c.no(new Error(e)); else c.ok(r); clearTimeout(idle); if (!waiting.size) idle = setTimeout(() => { if (!waiting.size) for (const q of crew.splice(0)) q.terminate(); }, 2500); }; w.onerror = () => { if (!w.did) unable = true; crew.splice(crew.indexOf(w), 1); w.terminate(); for (const [id, c] of waiting) if (c.w === w) { waiting.delete(id); c.no(new Error('worker')); } }; crew.push(w); return w;
  }
  const worker = () => { if (unable) return null; const w = crew.reduce((a, b) => a && a.load <= b.load ? a : b, null); if (w && (!w.load || crew.length >= MOST)) return w; try { return hire(); } catch { unable = !w; return w; } };
  /** ask gives the job, and gives it afresh should a worker fail and it has to be done here after all. */
  const forge = async ask => { const job = await ask(), able = worker(), here = j => shapes.make(j, root.KIT); if (!able) return here(job); return new Promise((ok, no) => { const id = ++calls; waiting.set(id, { ok, no, w: able }); able.load++; try { able.postMessage({ id, job }, job.data ? [job.data.buffer] : []); } catch (e) { waiting.delete(id); able.load--; no(e); /* or it would never look idle, and never go */ } }).catch(async () => here(await ask())); };
  /** Finishes: colour (linear), roughness, how metallic, how strongly the photo's tone shows. */
  const FINISH = { polymer: [.0105, .0108, .0118, .60, 0, 1.5], steel: [.034, .035, .038, .40, .75, 1.35], alloy: [.021, .0215, .0235, .50, .55, 1.5], bright: [.235, .24, .252, .34, 1, .8], rubber: [.007, .007, .0075, .8, 0, 1.3], wood: [.16, .058, .020, .42, 0, 1.8], tan: [.118, .084, .050, .58, 0, 1.2], bronze: [.13, .078, .050, .42, .7, 1.3], glass: [.01, .03, .04, .06, .2, 1],
    honed: [.40, .405, .415, .16, 1, .8], satin: [.155, .159, .168, .38, 1, .8], stone: [.17, .174, .185, .46, .95, 1.1], coated: [.020, .021, .024, .42, .45, 1.4], leather: [.115, .038, .017, .56, 0, 1.6], sand: [.15, .108, .066, .6, 0, 1.2], olive: [.040, .044, .025, .6, 0, 1.3], umber: [.056, .040, .031, .5, .35, 1.4], taupe: [.105, .092, .075, .6, 0, 1.2], blue: [.018, .062, .19, .42, .5, 1.3], navy: [.024, .026, .085, .55, .2, 1.3], slate: [.085, .087, .094, .46, .85, 1.1], laminate: [.058, .056, .061, .5, 0, 1.9], clear: [.115, .12, .125, .2, .12, .5], green: [.022, .046, .028, .22, .08, .7] };
  /** An item's surface map, fetched the first time it is wanted. A script, because the page also has to work opened from a folder. */
  const maps = new Map(), base = document.currentScript?.src.replace(/show\.js.*$/, '') ?? 'price-wire/'; root.Relief = (key, data, words) => { maps.get(key)?.ok([data, words]); };
  function surface(key) {
    let m = maps.get(key); if (m) return m.p; m = {}; m.p = new Promise((ok, no) => { m.ok = ok; const s = document.createElement('script'); s.src = `${base}relief/${encodeURIComponent(key)}.js`; s.onerror = no; s.onload = () => { s.remove(); no(); }; document.head.append(s); }).then(([photo, words]) => ({ photo, words })).catch(() => { maps.delete(key); return null; }); maps.set(key, m); m.p.then(() => { m.done = true; for (const [k, e] of maps) if (maps.size > 12 && e.done) maps.delete(k); }); return m.p;
  }

  /**
   * What Blender baked for an item: baked/<key>.js, for the keys that finish.js lists. [picture, [2, width, height, corners, sum], how open each corner of its fittings lies]. Fetched when the item is, and null for everything else: that looks as it did.
   */
  const bakes = new Map(); root.Baked = (key, ...of) => { bakes.get(key)?.ok(of); };
  function baked(key) {
    if (!root.FINISHED?.has(key)) return null; let m = bakes.get(key); if (m) return m.p; m = {}; m.p = new Promise((ok, no) => { m.ok = ok; const s = document.createElement('script'); s.src = `${base}${root.Edges?.BAKED.has(key) ? 'edged' : 'baked'}/${encodeURIComponent(key)}.js`; s.onerror = no; s.onload = () => { s.remove(); no(); }; document.head.append(s); }).then(l => l[1]?.[0] === 2 ? l : null).catch(() => null); bakes.set(key, m);
    m.p.then(() => { m.done = true; for (const [k, e] of bakes) if (bakes.size > 12 && e.done) bakes.delete(k); }); return m.p;
  }
  /** One byte a corner, how open it lies, turned into how shut in it lies. Only when it was baked for these very corners: as many, standing in the same places. */
  function shut(v, [, , , n, sum], text) { if (!text || v.length !== n * 8) return null; let s = 0; for (let i = 0; i < v.length; i += 8) s += Math.abs(v[i]) + Math.abs(v[i + 1]) + Math.abs(v[i + 2]); return Math.abs(s / n * 100 - sum) > 2 ? null : Uint8Array.from(atob(text), c => 255 - c.charCodeAt(0)); }
  /** Two bytes a point as a picture; without any, a single open point. */
  function nookOf(d = new Uint8Array([255, 255]), [w, h] = [1, 1]) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, w, h, 0, gl.RG, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
  /** The four finishes of grounds.js as a stack of pictures that repeat, fetched when the first baked thing is lit in a real place. */
  let grounds = null, asking = false; root.Grounds = async photo => { try { const map = await createImageBitmap(new Blob([Uint8Array.from(atob(photo.slice(photo.indexOf(',') + 1)), c => c.charCodeAt(0))], { type: 'image/webp' })), n = map.width >> 2, x = new OffscreenCanvas(n * 4, n * 4).getContext('2d', { willReadFrequently: true }); x.drawImage(map, 0, 0); map.close?.();
    await inTurn(() => { const d = x.getImageData(0, 0, n * 4, n * 4).data, o = new Uint8Array(n * n * 16); for (let k = 0; k < 4; k++) for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) o[((k * n + y) * n + i) * 4 + c] = d[((k * n + y) * n * 4 + c * n + i) * 4];
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) + 1, gl.RGBA8, n, n, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, n, n, 4, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const more = gl.getExtension('EXT_texture_filter_anisotropic'); if (more) gl.texParameterf(gl.TEXTURE_2D_ARRAY, more.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.activeTexture(gl.TEXTURE0); grounds = t; }); } catch (e) { console.warn('Finishes:', e.message); } };
  const ground = () => { if (!asking && root.FINISHED) { asking = true; const s = document.createElement('script'); s.src = `${base}grounds.js`; s.onload = s.onerror = () => s.remove(); document.head.append(s); } return grounds; };
  let openAir = null; const FLAT4 = new Float32Array(4), nooks = (u, q, unit) => { gl.uniform1f(u.uCut, q.nook || q.shut ? 1 : 0); gl.uniform4fv(u.uNookAt, q.nookAt ?? FLAT4); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, q.nook ?? (openAir ??= nookOf())); };

  const cache = new Map(), ROOM_FOR = navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900 ? 1.6e7 : 5e7; let held = 0;   // surface pixels kept on the graphics chip, about 11 bytes each: 180 MB on a phone
  /** Where a surface's lettering is, ready for the shader: each patch is [middle x, y, half length, half height, angle] in thousandths of the picture's width, and swaps along its own line on the side that shows the picture from behind. */
  function lettering(words, seen, w, h, pad, flip, all = h) {
    const list = words?.slice(0, 8); if (!list?.length || !seen) return null; const at = new Float32Array(32), line = new Float32Array(16), tall = 1000 * seen[1] / seen[0], X = 1000 * w / (w - pad * 2), Y = tall * all / (h - pad * 2);
    list.forEach(([x, y, u, v, a = 0], i) => { at.set([x, y, u, v], i * 4); line.set([Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)], i * 2); });
    return { n: list.length, at, line, pic: flip ? [-X, Y, 1000 + 1000 * pad / (w - pad * 2), -tall * pad / (h - pad * 2)] : [X, Y, -1000 * pad / (w - pad * 2), -tall * pad / (h - pad * 2)], side: flip ? 1 : -1 };
  }
  /**
   * How shut in every corner of a built part lies, as Blender found it (knots.js: { how the part is known: [where it starts, how many corners] } and four bits a corner, packed). A part is known by its size: corners, triangles, and where its middle lies.
   */
  let knots = null; root.Knots = (of, text) => { knots.ok({ of, text }); };
  function knotted({ v, idx }) {
    if (!root.FINISHED) return null; if (!knots) { knots = {}; knots.p = new Promise((ok, no) => { knots.ok = ok; const s = document.createElement('script'); s.src = `${base}knots.js`; s.onerror = no; s.onload = () => { s.remove(); no(); }; document.head.append(s); }).then(async ({ of, text }) => ({ of, all: new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(text), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) })).catch(() => null); }
    return knots.p.then(k => { if (!k) return null; const n = v.length / 8, at = k.of[known(v, idx)]; if (at == null) return null; const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = (k.all[at + i >> 1] >> (at + i & 1) * 4 & 15) * 17; return o; });
  }
  function known(v, idx) { const n = v.length / 8, lo = [1e9, 1e9, 1e9], s = [0, 0, 0]; for (let i = 0; i < v.length; i += 8) for (let c = 0; c < 3; c++) if (v[i + c] < lo[c]) lo[c] = v[i + c]; for (let i = 0; i < v.length; i += 8) for (let c = 0; c < 3; c++) s[c] += v[i + c] - lo[c]; return [n, idx.length / 3, ...s.map(q => Math.round(q / n * 4))].join(':'); }
  /** A part from kit.js: real geometry, one row of the picture for each finish. */
  const made = new Map(); let kinds = null, keen = null;
  function built(id, ...kit) {
    const edge = /^edge:/.test(id); if (made.has(id)) return made.get(id); const job = forge(async () => ({ kit, ...edge && { edge }, fine: await root.Edges?.of(id) })).then(async r => [r, r && !edge && id.slice(0, 6) !== 'blade:' ? await knotted(r) : null]).then(([r, low]) => r && inTurn(() => { const F = [...root.KIT.FINISHES.map(f => root.KIT.FINISH[f] ?? FINISH[f]), ...edge ? [FINISH.honed] : []], px = g => new Uint8Array(F.flatMap(f => [...g(f), ...g(f)]));
    const its = edge ? keen ??= looks() : kinds ??= looks(); function looks() { const l = [texture(px(f => [...f.slice(0, 3).map(c => Math.sqrt(c) * 255), 255 - (edge && root.Edges?.code(f, f === FINISH.honed) || 0)]), 2, F.length, false), texture(px(f => [128, 128, f[3] * 255, f[4] * 255]), 2, F.length, false)]; for (const k of l) { gl.bindTexture(gl.TEXTURE_2D, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); } return l; }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, r.v, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o); }); if (low) shutIn(low); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, r.idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const mesh = { id, shut: !!low, vao, vb, ib, n: r.idx.length, tone: its[0], bump: its[1], turn: true, form: 2, art: 0, steel: 0, px: 0, used: 0, glass: r.glass, ...(edge || r.dressed) && { edged: true }, ...r.dressed && { shut: true } }; return mesh; })); made.set(id, job); job.catch(() => made.delete(id)); return job;
  }
  /** What a side view can't show of a photographed gun (see fittings), in the gun's own finishes. */
  const fits = new Map(); let shades = null;
  function fitted(key, list, box) {
    if (!root.KIT?.maker) return null; if (fits.has(key)) return fits.get(key); const plain = JSON.parse(JSON.stringify(list)), job = Promise.all([forge(() => ({ fit: plain })), baked(key)]).then(([r, bake]) => r && inTurn(() => {
      shades ??= [f => [...f.slice(0, 3).map(c => Math.sqrt(c) * 255), 255], f => [128, 128, f[3] * 255, f[4] * 255]].map(g => { const t = texture(new Uint8Array(r.names.flatMap(n => { const f = FINISH[n] ?? root.KIT.FINISH[n]; return [...g(f), ...g(f)]; })), 2, r.names.length, false); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t; });
      const low = bake && shut(r.v, bake[1], bake[2]); return { id: `fit:${key}`, shut: !!low, ...corners(r.v, r.idx, null, low), n: r.idx.length, tone: shades[0], bump: shades[1], turn: true, form: 2, art: 0, steel: 0, px: 0, used: 0, reach: [...box, 60], own: r.own };
    })).catch(e => { console.warn('Fittings:', key, e.message); fits.delete(key); return null; }); fits.set(key, job); return job;
  }
  /** What kit.js can build for this item, if anything. */
  async function kitFor(i, real) {
    if (!root.KIT) return null; const B = i.box.map(v => Math.round(v)), own = async (at, ...of) => { const mesh = await built(...of); return mesh && { mesh, at }; }, plain = o => JSON.parse(JSON.stringify(o));
    if (i.role === 'Sword' && root.KIT.sword) { const k = i.svg.match(/#s-([^"]+)/)?.[1], s = i.svg.match(/translate\((-?[\d.]+) (-?[\d.]+)\)/), art = root.SWORD_ART?.[k]; const one = real && art?.set?.find(q => root.SWORD_ART[q]) || k; return art ? own(s ? [+s[1], +s[2]] : [0, 0], `edge:${one}`, 'sword', plain(root.SWORD_ART[one]), one, plain(Object.fromEntries((art.set ?? []).map(q => [q, root.SWORD_ART[q] ?? null])))) : null; }
    if (i.role === 'Action' && i.again) return own([0, 0], `handle:${i.sku}`, 'handle', i.sku);   // it sticks out to one side, which a copied half can't
    if (i.role === 'Bipod') { const c = i.svg.match(/<circle class="h" cx="(-?[\d.]+)" cy="(-?[\d.]+)" r="17"/); if (!c) return null; const x = +c[1], y = c[2] - 66; return own([0, 0], `bipod:${i.sku}:${x}:${y}`, 'bipod', i.sku, x, y); }
    if (i.role === 'Handguard') { const path = i.svg.match(/^<path class="b" fill-rule="evenodd" d="([^"]+)"/)?.[1], dark = i.svg.match(/<path class="d" d="([^"]*)"/)?.[1] ?? ''; if (!path) return null; const slots = [...(path + dark).matchAll(/M(-?[\d.]+) (-?[\d.]+)h([\d.]+)l([\d.]+) \4/g)].map(m => [m[1] - m[4], +m[2] + +m[4], +m[3] + 2 * m[4], 2 * m[4]]).filter(s => s[2] > 90); if (!slots.length) return null; const clamp = /r="15"/.test(i.svg); return own([0, 0], `guard:${B}:${slots.length}:${slots[0]}`, 'handguard', [B[0], B[1], B[2], B[3] - (clamp ? 26 : 0)], slots, { clamp }); }
    const p = root.KIT.partFor?.(i); return p ? own(p.at, p.id, 'partFor', plain(i)) : null;
  }
  const listed = b => !b ? [] : Array.isArray(b[0]) ? b : [b], openings = f => [...listed(f.bore), ...listed(f.lens)];
  const bores = new Map();
  /** The open ends a side view can't show: barrels, lenses and sight windows.
   *  bore and lens: [x where it ends, y, outer radius, inner radius, facing 1 (muzzle) or -1]. pane: [x, top, bottom, half width, facing]. */
  function ends(f) {
    const list = [...(f.bore ? Array.isArray(f.bore[0]) ? f.bore : [f.bore] : []).map(b => ['bore', b]), ...(f.lens ?? []).map(b => ['lens', b]), ...(f.pane ?? []).map(b => ['pane', b])]; if (!list.length) return null; const id = JSON.stringify(list); if (bores.has(id)) return bores.get(id);
    const N = 48, v = [], idx = [], put = (x, y, z, nx, ny, nz, u) => { const l = Math.hypot(nx, ny, nz) || 1; v.push(x, y, z, nx / l, ny / l, nz / l, u, .5); return v.length / 8 - 1; }, STEEL = 1 / 8, DARK = 3 / 8, GLASS = 5 / 8, FRAME = 7 / 8;
    for (const [kind, b] of list) {
      if (kind === 'pane') { const [x, y0, y1, z, s = 1] = b, m = 5, q = (X, a, c, w, u, n) => { const k = [[a, -w], [a, w], [c, w], [c, -w]].map(([y, Z]) => put(X, y, Z, ...n, u)); idx.push(k[0], k[1], k[2], k[0], k[2], k[3]); }; q(x + s * .6, y0, y1, z, FRAME, [s, 0, 0]); q(x + s * 1.1, y0 + m, y1 - m, z - m, GLASS, [s, -.12, .1]); continue; }
      const [x, y, R, r, s = 1] = b, deep = kind === 'lens' ? Math.min(16, R * .4) : 60, rows = [[-8, R, 0, 1, STEEL], [-1.2, R, 0, 1, STEEL], [0, R - 1.4, 1, .6, STEEL], [0, r + 1.6, 1, 0, STEEL], [-1.4, r, .7, -.7, STEEL], [-1.6, r, 0, -1, DARK], [-deep, r, 0, -1, DARK], ...kind === 'lens' ? [[-deep, r, 1, .35, GLASS], [-deep + r * .12, r * .55, 1, .2, GLASS], [-deep + r * .16, 0, 1, 0, GLASS]] : [[-deep, 0, 1, 0, DARK]]], from = v.length / 8;
      rows.forEach(([X, q, nx, nr, u]) => { for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), S = Math.sin(a); put(x + X * s, y + q * c, q * S, nx * s, nr * c, nr * S, u); } });
      for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const a = from + j * (N + 1) + i, c = a + N + 1; idx.push(a, c, c + 1, a, c + 1, a + 1); }
    }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
    const near = k => { gl.bindTexture(gl.TEXTURE_2D, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return k; };
    const mesh = { id, vao, vb, ib, n: idx.length, tone: near(texture(new Uint8Array([60, 61, 64, 255, 6, 6, 7, 40, 34, 30, 62, 255, 30, 30, 33, 255]), 4, 1, false)), bump: near(texture(new Uint8Array([128, 128, 90, 200, 128, 128, 230, 0, 128, 128, 22, 235, 128, 128, 130, 90]), 4, 1, false)), turn: true, form: 2, art: 0, steel: 0, px: 0, used: 0, open: list.filter(e => e[0] !== 'pane').map(e => e[1]).slice(0, 8) }; bores.set(id, mesh); return mesh;
  }
  /** Corners of eight numbers and their triangles, on the graphics chip. was: these corners are there already. */
  function corners(v, idx, was = null, k = null) { const vao = gl.createVertexArray(), vb = was ?? gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); if (!was) gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o); }); if (k) shutIn(k); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, vb, ib }; }
  /** The shader's vK, for the corners that are bound now. */
  function shutIn(k) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, k, gl.STATIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, true, 1, 0); }
  /** One part as a mesh with its surface. spec: { half(x), soft(x), turn, art, steel }, x in drawing units from the left of the box. */
  function part(svg, box, scale, spec, key) {
    const id = `${key ?? svg}|${scale.toFixed(3)}`; if (cache.has(id)) { const v = cache.get(id); cache.delete(id); cache.set(id, v); return v; }
    const job = (async () => {
      const pad = 3, w = Math.max(8, Math.min(2048, Math.round((box[2] - box[0]) * scale) + pad * 2)), h = Math.max(8, Math.min(1400, Math.round((box[3] - box[1]) * scale) + pad * 2)), px = (w - pad * 2) / (box[2] - box[0]), py = (h - pad * 2) / (box[3] - box[1]);
      const half = new Float32Array(w), soft = new Float32Array(w); for (let x = 0; x < w; x++) { half[x] = Math.max(1.2, spec.half((x - pad) / px) * px); soft[x] = Math.max(1.2, spec.soft((x - pad) / px) * px); }
      const drawn = async () => (await paint(svg, [box[0] - pad / px, box[1] - pad / py, box[2] + pad / px, box[3] + pad / py], w, h)).data, [map, bake] = spec.form ? await Promise.all([surface(spec.form.key).then(m => m ?? {}), baked(spec.form.key)]) : [], r = map ? await forge(async () => ({ data: await drawn(), photo: map.photo, cut: bake?.[0], knife: root.Edges?.BAKED.has(spec.form.key) || !!(root.KNIFE_ART?.[spec.form.key] ?? root.SWORD_ART?.[spec.form.key]), words: map.words, flip: spec.form.flip, pen: root.Edges?.WORDS[spec.form.key], w, h, pad, px, py, box, regions: spec.form.r, finish: FINISH, open: openings(spec.form), ...spec.form.solid && { regions: shapes.redone(spec.form.r, spec.form.solid.re), loops: spec.form.solid.o.map(l => boxed(l)), skip: spec.form.solid.skip ?? [], left: spec.form.solid.left } })) : await forge(async () => ({ data: await drawn(), w, h, pad, px, py, box, half, soft, turn: spec.turn, teeth: spec.teeth ? spec.teeth * px : 0, art: !!spec.art, paint: spec.art || spec.plain ? null : FINISH[spec.m ?? 'alloy'] })); if (!r) return null;
      const teeth = spec.teeth ? await part(svg, box, scale, { half: () => 41, soft: () => 5 }, `${key ?? svg}~teeth`) : null;
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); await inTurn(() => { gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, r.v, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, (r.idx.length + (r.far?.length ?? 0)) * 4, gl.STATIC_DRAW); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, r.idx); if (r.far) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, r.idx.length * 4, r.far); gl.bindVertexArray(null); });
      const tone = await inTurn(() => texture(new Uint8Array(r.tone.buffer), w, r.h ?? h)), bump = await inTurn(() => texture(r.bump, w, r.h ?? h)), nook = r.nook ? await inTurn(() => nookOf(r.nook, r.nookAt)) : null, W4 = box[2] - box[0], H4 = box[3] - box[1];
      const mesh = { id, vao, vb, ib, n: r.idx.length, ends: r.ends, far: r.far?.length ?? 0, reach: [...box, r.deep ?? 0], tone, bump, turn: !!spec.turn && !map, form: r.true ? 3 : map ? 1 : spec.art || spec.plain ? 0 : spec.turn ? 2 : 1, art: spec.art ? 1 : 0, steel: spec.steel ?? 0, px: w * h, teeth, words: lettering(r.signs ?? map?.words, r.seen, w, h, pad, spec.form?.flip, r.h ?? h), used: performance.now(), own: r.own, ...nook && { nook, nookAt: new Float32Array(spec.form.flip ? [-1 / W4, 1 / H4, box[2] / W4, -box[1] / H4] : [1 / W4, 1 / H4, -box[0] / W4, -box[1] / H4]) } };
      if (r.other) { const o = r.other; mesh.only = spec.form.solid.left.flip ? -1 : 1; mesh.other = { ...mesh, ...await inTurn(() => corners(o.v, o.idx, o.v === r.v ? vb : null)), n: o.idx.length, ends: o.ends, far: 0, own: o.own, only: -mesh.only, get gone() { return mesh.gone; } }; }   // the left side of a gun without what only the right side has (flip: the other way round, when the picture is of the left)
      held += mesh.px; tidy(); return mesh;
    })();
    cache.set(id, job); job.then(m => { if (!m) return; }, () => cache.delete(id)); return job;
  }
  /** Lets go of the parts not drawn for longest once there are too many. Whoever needs one again asks for its model again. */
  async function tidy() {
    if (held < ROOM_FOR) return; const now = performance.now();
    for (const [id, job] of [...cache]) { if (held < ROOM_FOR * .8) return; const m = await job.catch(() => null); if (!m || m.gone || now - m.used < 8000 || cache.get(id) !== job) continue; cache.delete(id); m.gone = true; held -= m.px; gl.deleteTexture(m.tone); gl.deleteTexture(m.bump); if (m.nook) gl.deleteTexture(m.nook); for (const q of [m, m.other]) if (q) { gl.deleteVertexArray(q.vao); gl.deleteBuffer(q.vb); gl.deleteBuffer(q.ib); } }
  }

  /** How thick a drawn item is and how it is rounded, from what it is. Everything in hundredths of an inch. */
  function specFor(item, g, box) {
    const r = item.role, wide = box[2] - box[0], at = (h, s) => ({ half: () => h, soft: () => s }); if (item.solid) { const { half, soft, ...rest } = item.solid; return { ...at(half, soft), ...rest }; }   // props that say for themselves
    if (TURN[r]) return { ...at(HALF[r] ?? 400, 10), turn: TURN[r], teeth: r === 'Handguard' ? 13 : 0, m: MADE[r], steel: /Gas tube|Buffer spring/.test(r) ? .8 : /Barrel|Muzzle/.test(r) ? .35 : 0 };
    if (r === 'Knife' || r === 'Sword') {                              // a thin ground blade, and a handle you can hold
      const key = item.svg.match(/#s-([^"]+)/)?.[1], k = root.KNIFE_ART?.[key], s = root.SWORD_ART?.[key], heel = k ? k.heel * k.width / 1000 : s?.open ? (s.open - s.blade) * 100 : wide * .4, guard = s ? 34 : 0, slab = k ? 36 : 52;
      const near = x => smooth(clamp((x - heel + (k ? 10 : 6)) / (k ? 24 : 12)));
      return { half: x => { const h = mix(slab, k ? 9 : 11, near(x)); return guard && Math.abs(x - heel + 10) < 40 ? Math.max(h, 40) : h; }, soft: x => mix(k ? 26 : 60, 400, near(x)), art: true, steel: 1 };
    }
    const kind = /Pistol|Rifle|Shotgun/.test(r) ? WHOLE[r.toLowerCase()] : null; if (kind) return at(kind, r === 'Pistol' ? 17 : 20);
    if (/scope|magnifier|holographic|red dot$/i.test(r)) return at(HALF[r] ?? (/scope/i.test(r) ? 105 : 70), 26);
    return at(HALF[r] ?? 45, { Stock: 34, 'Stock or brace': 34, Grip: 32, Magazine: 12, 'Recoil pad': 40, 'Upper receiver': 16, 'Lower receiver': 12, Sling: 8 }[r] ?? 12);
  }
  const MADE = { Stock: 'polymer', 'Stock or brace': 'polymer', Grip: 'polymer', Magazine: 'polymer', 'Recoil pad': 'rubber', Foregrip: 'polymer', 'Hand stop': 'polymer', 'Rail covers': 'polymer', Barrel: 'steel', 'Threaded barrel': 'steel', 'Muzzle device': 'steel', Suppressor: 'steel', 'Bolt carrier': 'steel', Trigger: 'steel', Pistol: 'polymer', Bolt: 'steel' };
  /** A part no one has described yet: one region, as wide and as rounded as its kind usually is. */
  function plainForm(role, box) { const p = [box[0] - 9, box[1] - 9, box[2] + 9, box[3] + 9], m = MADE[role] ?? 'alloy'; if (TURN[role]) return { r: [{ p, as: 'round', e: TURN[role], m }] }; const soft = /Stock|Grip|Foregrip|pad/.test(role); return { r: [{ p, t: WHOLE[role.toLowerCase()] ?? HALF[role] ?? (/scope/i.test(role) ? 100 : 48), as: soft ? 'soft' : /scope|magnifier/i.test(role) ? 'round' : 'flat', e: soft ? 3.2 : /scope|magnifier/i.test(role) ? 2 : 6, m, up: 2 }] }; }
  /** The whole drawing as a model: every part solid, in place. scale is pixels per drawing unit for the surface. */
  /** A drawn item that is one traced shape: which, where, and at what size. */
  const traced = svg => { const m = svg?.match(/^<use href="#s-([^"]+)"(?: transform="translate\((-?[\d.]+) (-?[\d.]+)\)(?: scale\((-?[\d.]+) (-?[\d.]+)\))?")?\/>$/); return m && { key: m[1], off: [+(m[2] ?? 0), +(m[3] ?? 0)], sx: +(m[4] ?? 1), sy: +(m[5] ?? 1), form: root.FORMS?.[m[1]] }; };
  /** A shape's description at another size, or facing the other way. */
  function sized(f, sx, sy) {
    if (!f || (sx === 1 && sy === 1)) return f; const s = sx < 0 ? -1 : 1, k = (Math.abs(sx) + Math.abs(sy)) / 2, end = b => [b[0] * sx, b[1] * sy, b[2] * k, b[3] * k, (b[4] ?? 1) * s, b[5] ?? 0], two = p => p.length === 4 ? [Math.min(p[0] * sx, p[2] * sx), p[1] * sy, Math.max(p[0] * sx, p[2] * sx), p[3] * sy] : p.map((v, i) => v * (i % 2 ? sy : sx));
    return { ...f, r: f.r.map(r => ({ ...r, p: two(r.p) })), ...f.bore && { bore: Array.isArray(f.bore[0]) ? f.bore.map(end) : end(f.bore) }, ...f.lens && { lens: f.lens.map(end) }, ...f.pane && { pane: f.pane.map(b => [b[0] * sx, b[1] * sy, b[2] * sy, b[3], (b[4] ?? 1) * s]) }, ...f.box && { box: two(f.box) }, flip: s < 0 };
  }
  /** The same list as glass() above, for a part whose lenses and windows are written in its shape's description. */
  function glazed(f) {
    if (!f) return []; const list = (f.lens ?? []).map(([x, y, R, r, s = 1]) => { const at = x - s * (Math.min(16, R * .4) - r * .16); return { is: 'lens', x0: at, x1: at, y, z: 0, h: r, w: r, rim: x, faces: s }; });
    return [...list, ...(f.pane ?? []).map(([x, a, b, w, s = 1]) => ({ is: 'pane', x0: x + s * 1.1, x1: x + s * 1.1, y: (a + b) / 2, z: 0, h: Math.abs(b - a) / 2 - 5, w: w - 5, rim: x, faces: s }))];
  }
  /** The clean outlines, fetched the first time a true model is wanted. A script, like the surfaces. */
  let clean = null; const outlines = () => clean ??= root.SOLIDS ? Promise.resolve(root.SOLIDS) : new Promise(ok => { const s = document.createElement('script'); s.src = `${base}solids.js`; s.onload = s.onerror = () => { s.remove(); ok(root.SOLIDS ?? {}); }; document.head.append(s); });
  /** real: photographed guns as true solids, for close by. The site's own pages leave it out. */
  async function model(g, scale, real) {
    const S = real && root.FORMS ? await outlines().then(s => root.Edges?.outlines(s) ?? s) : null;
    const more = [], parts = await Promise.all(g.items.map(async (i, n) => {
      if (i.back || i.box.some(v => !Number.isFinite(v)) || i.box[2] - i.box[0] < 1) return null;   // back: what shows through the holes in a flat drawing
      // The same traced part in a new place is the same mesh, moved.
      const m = traced(i.svg), known = m && sized(m.form, m.sx, m.sy), off = m ? m.off : [0, 0], box = known?.box ?? (m ? i.box.map((v, k) => v - off[k % 2]) : i.box), size = m && (m.sx !== 1 || m.sy !== 1) ? ` transform="scale(${m.sx} ${m.sy})"` : '', shape = known?.d ? `<path class="b" fill-rule="evenodd" d="${known.d}"${size}/>` : m ? `<use href="#s-${m.key}"${size}/>` : i.svg, svg = known?.cut ? `<mask id="cut"><rect x="-9999" y="-9999" width="19998" height="19998" fill="#fff"/><polygon points="${known.cut}" fill="#000"/></mask><g mask="url(#cut)">${shape}</g>` : shape;   // a form may bring a truer outline than the drawing's, or leave a piece to kit.js
      let own = null; try { own = await kitFor(i, S); } catch (e) { console.warn('3D part:', i.role, i.sku, e.message); } if (own) return { mesh: own.mesh, off: own.at ?? [0, 0], box: i.box, role: i.role, sku: i.sku, name: i.name, move: i.move, inside: !!i.inside, id: n + 1, in: 1, hot: 0, gold: 0, flash: 0, glass: own.mesh.glass };
      const form = known ?? (m && i.role !== 'Knife' && i.role !== 'Sword' ? plainForm(i.role, box) : null), true1 = S && known && (!known.d || S[m.key]?.k) && !known.cut && m.sx === 1 && m.sy === 1 ? S[m.key] : null, mesh = await part(svg, box, scale, { ...specFor(i, g, box), ...form && { form: { key: m.key, ...form, ...true1 && { solid: true1 } } } }, `${i.role}:${svg}${true1 ? ':true' : ''}`).catch(() => null);
      if (mesh && true1?.x) { const f = await fitted(m.key, true1.x, box); if (f) more.push([n, f]); }
      return mesh && { mesh, off, box: i.box, role: i.role, sku: i.sku, name: i.name, move: i.move, inside: !!i.inside, id: n + 1, in: 1, hot: 0, gold: 0, flash: 0, glass: glazed(known) };
    }));
    const long = Math.max(...g.items.map(i => i.box[2])) - Math.min(...g.items.map(i => i.box[0])) > 1500;
    for (const p of parts) if (p && long && /^(Weapon|IR) light$/.test(p.role) && !root.KIT?.partFor?.(g.items[p.id - 1])) p.side = 138;   // on a long gun a light hangs beside the forend: the drawing can only show it in front
    for (const [n, i] of g.items.entries()) { const k = !root.KIT?.partFor?.(i) && traced(i.svg), b = k && sized(k.form, k.sx, k.sy), host = b && parts.find(p => p?.id === n + 1), mesh = host && ends(b); if (!mesh) continue; const cuts = mesh.open.filter(e => !e[5]);   // one set back between prongs opens no outer wall
      host.holes = Float32Array.from({ length: 32 }, (_, i) => { const e = cuts[i >> 2]; return e ? [e[0], e[1], e[3] + .8, e[4] ?? 1][i & 3] : 0; }); parts.push({ ...host, mesh, off: host.off, glass: null, lenses: host.glass }); }
    for (const p of [...parts]) if (p?.mesh.other) parts.push({ ...p, mesh: p.mesh.other, glass: null }); for (const [n, mesh] of more) { const host = parts.find(p => p?.id === n + 1); if (host) parts.push({ ...host, mesh, glass: null, holes: null }); }
    return { parts: parts.filter(Boolean), frame: g.frame, apart: g.apart, get gone() { return this.parts.some(p => p.mesh.gone); } };
  }

  /* ---------- drawing a view ---------- */
  const m4 = { mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; } };
  /** Where a model sits: turned by yaw, tipped by pitch, middle of its frame at pos. */
  function place([cx, cy], s, yaw, pitch, roll, pos) {
    const [a, b, c, d, e, f] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
    const R = [[a * e + b * d * f, -a * f + b * d * e, b * c], [c * f, c * e, -d], [-b * e + a * d * f, b * f + a * d * e, a * c]], S = [s, -s, -s];
    const o = new Float32Array(16); for (let k = 0; k < 3; k++) for (let r = 0; r < 3; r++) o[k * 4 + r] = R[r][k] * S[k];
    for (let r = 0; r < 3; r++) o[12 + r] = pos[r] - o[r] * cx - o[4 + r] * cy; o[15] = 1; return o;
  }
  /**
   * How much of a half (side 1 or -1) can show from the eye: all of its triangles, or fewer when the ones facing squarely outward can only be seen
   * from behind. It asks every corner of the part, so it never drops one that could show. rank() has put those last.
   */
  const SLANT = shapes.FACING.map(c => Math.sqrt(1 - c * c) + .02);
  function shows(q, W, o, side, eye) {
    if (!q.ends) return q.n; const l = Math.hypot(W[8], W[9], W[10]) || 1, a = [W[8] / l * side, W[9] / l * side, W[10] / l * side], [x0, y0, x1, y1, z] = q.reach; let least = 1;
    for (let i = 0; i < 8; i++) { const x = (i & 1 ? x1 : x0) + o[0], y = (i & 2 ? y1 : y0) + o[1], d = (i & 4 ? z * side : 0) + o[2], v = [0, 1, 2].map(k => W[k] * x + W[4 + k] * y + W[8 + k] * d + W[12 + k] - eye[k]); least = Math.min(least, (a[0] * v[0] + a[1] * v[1] + a[2] * v[2]) / (Math.hypot(...v) || 1)); }
    return least > SLANT[0] ? q.ends[0] : least > SLANT[1] ? q.ends[1] : q.n;
  }
  const HUE = { white: [1, .965, .90], ir: [1, 1, 1], red: [1, .035, .03], green: [.10, 1, .22] }, HALL = 5.2, ROOF = 3.1;
  /** Which opening of a part (its glass) a laser comes out of, or null. light: 'ir' or a colour. A photographed laser's small openings are known only by where they usually are. */
  function mouth(glass, light) {
    const small = glass.filter(q => q.is === 'part ruby').sort((a, b) => a.y - b.y), lens = glass.filter(q => (q.is === 'lens' || q.is === 'part glass') && (q.faces ? q.faces === 1 : true)).sort((a, b) => b.x1 - a.x1)[0], ir = light === 'ir';
    return small.length ? small[Math.min(small.length - 1, ir ? 1 : 0)] : lens ? { ...lens, z: ir ? -34 : -8, y: lens.y + (ir ? 6 : -26), h: 9, w: 9 } : null;
  }
  /** Where a fitted laser's light leaves a model, in the model's own measures: [x, y, z], or null. For whoever holds it. */
  function laserOf(model, sku, light) { for (const p of model?.parts ?? []) { if (p.sku !== sku || !p.glass?.length) continue; const q = mouth(p.glass, light); if (q) return [q.x1 + 2 + p.off[0], q.y + p.off[1], q.z + (p.side ?? 0)]; } return null; }
  /**
   * Everything switched on in one model, placed in the room. A part says what is on with lit: [{ kind, light, shape, bright, level }] (see power.js), and its glass says where.
   * lamps: a weapon light's beam. rays: a laser's, to where it meets the hall. marks: lit lenses and reticles.
   */
  function lit(g, W, eye) {
    const k = g.apart ?? 0, s = g.s, dir = [W[0] / s, W[1] / s, W[2] / s], up = [-W[4] / s, -W[5] / s, -W[6] / s], side = [-W[8] / s, -W[9] / s, -W[10] / s], lamps = [], rays = [], marks = [];
    for (const p of g.model.parts) {
      if (!p.lit?.length || !p.glass?.length || p.hide || p.in < .9) continue; const m = p.move ?? [0, 0], put = (x, y, z) => { x += p.off[0] + m[0] * k; y += p.off[1] + m[1] * k; z += p.side ?? 0; return [0, 1, 2].map(i => W[i] * x + W[4 + i] * y + W[8 + i] * z + W[12 + i]); };
      const faces = (q, a) => q.faces ? q.faces === a : true, big = l => [...l].sort((a, b) => b.h * b.w - a.h * a.w)[0], front = l => [...l].sort((a, b) => b.x1 - a.x1)[0], glass = p.glass;
      const bowl = front(glass.filter(q => q.is === 'part lamp')), lens = front(glass.filter(q => (q.is === 'lens' || q.is === 'part glass') && faces(q, 1)));
      for (const d of p.lit) {
        if (d.level <= 0) continue; const c = HUE[d.light], mark = (q, x, shape, way, more = {}) => { const at = put(x + way * .9, q.y, q.z), to = eye.map((e, i) => e - at[i]), l = Math.hypot(...to), see = way * (to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2]) / l; if (see > .02) marks.push({ at, h: q.h * s, w: q.w * s, up, side, c, shape, round: q.is === 'lens' || q.is === 'part lamp' || Math.abs(q.h - q.w) < 1, level: d.level * clamp(see * 5), lean: [clamp((to[0] * side[0] + to[1] * side[1] + to[2] * side[2]) / l * .5, -.34, .34), clamp((to[0] * up[0] + to[1] * up[1] + to[2] * up[2]) / l * .5, -.3, .3)], ...more }); };
        if (d.kind === 'beam') { const q = bowl ?? lens; if (!q) continue; const x = q.rim ?? q.x1; lamps.push({ at: put(x, q.y, q.z), r: Math.max(q.h, 14) * s, dir, c: c.map(v => v * (d.bright ?? 1) * d.level), level: d.level }); mark(q, x, 0, 1); }
        else if (d.kind === 'laser') {
          const q = mouth(glass, d.light); if (!q) continue; const at = put(q.x1 + 2, q.y, q.z); let far = 40;
          for (const [i, v] of [[0, HALL], [0, -HALL], [1, FLOOR], [1, ROOF]]) { const t = (v - at[i]) / dir[i]; if (t > 0 && t < far) far = t; } const to = eye.map((e, i) => e - at[i]), l = Math.hypot(...to); rays.push({ at, end: at.map((v, i) => v + dir[i] * far), dir, c: c.map(v => v * d.level), level: d.level, see: (to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2]) / l }); mark({ ...q, h: Math.max(q.h, 9), w: Math.max(q.w, 9), is: 'lens' }, q.x1 + 1, 4, 1);
        } else {
          const windows = glass.filter(q => q.h > 14 && q.is !== 'part lamp'), nose = front(windows.filter(q => q.is === 'part ruby')) ?? front(windows.filter(q => faces(q, 1))) ?? big(windows); if (!nose) continue;
          const behind = windows.filter(q => q !== nose && q.x0 < nose.x0 && faces(q, -1) && q.is !== 'part ruby'), eyepiece = (d.shape === 'cross' ? behind.sort((a, b) => a.x0 - b.x0) : behind.sort((a, b) => b.x0 - a.x0))[0] ?? nose; mark(eyepiece, eyepiece.x0, { dot: 1, ring: 2, cross: 3 }[d.shape], -1); mark(nose, nose.x1, 4, 1);
        }
      }
    }
    return { lamps: lamps.slice(0, 3), rays: rays.slice(0, 2), marks };
  }
  const NONE = new Float32Array(32), FLOOR = -1; let refl = null, size = [0, 0];
  function fit(w, h) { if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); } size = [w, h]; }
  function mirror(w, h) { if (refl?.w === w && refl.h === h) return refl; if (refl) { gl.deleteTexture(refl.t); gl.deleteFramebuffer(refl.f); gl.deleteRenderbuffer(refl.d); } const t = texture(new Uint8Array(w * h * 4), w, h, false), f = gl.createFramebuffer(), d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return refl = { t, f, d, w, h }; }
  /** The corridor's light is soft, so it is worked out at a smaller size: the same picture for well under half the work. Ten bits a colour, so the dark stays smooth. */
  const SOFT = .62; let pane = null;
  function soft(w, h) { if (pane?.w === w && pane.h === h) return pane; if (pane) { gl.deleteTexture(pane.t); gl.deleteFramebuffer(pane.f); } const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB10_A2, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return pane = { t, f, w, h }; }
  /** Turned with a camera that has gone az around what it looks at: 0 is behind it, a quarter turn is its right side. */
  const turned = ([x, y, z], az) => { const c = Math.cos(az), s = Math.sin(az); return [x * c - z * s, y, x * s + z * c]; };
  /** What a camera sees: at, and three directions it measures by (right, up, ahead). */
  function lens({ at, right, up, ahead }, fx, fy, cx, cy, A, B) { const o = new Float32Array(16), e = d => -(d[0] * at[0] + d[1] * at[1] + d[2] * at[2]), r = e(right), u = e(up), a = e(ahead); for (let i = 0; i < 3; i++) { o[i * 4] = fx * right[i] + cx * ahead[i]; o[i * 4 + 1] = fy * up[i] + cy * ahead[i]; o[i * 4 + 2] = A * ahead[i]; o[i * 4 + 3] = ahead[i]; } o[12] = fx * r + cx * a; o[13] = fy * u + cy * a; o[14] = A * a + B; o[15] = a; return o; }
  const toward = (a, b) => { const d = a.map((v, i) => v - b[i]), l = Math.hypot(...d) || 1; return d.map(v => v / l); };
  const rgb = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 1.6);
  const NEON = ['#ff2a4d', '#2cc8ff', '#a56bff', '#2dffb5', '#ff9a1f'];
  /**
   * Draws one frame and copies it onto a canvas of the page.
   * v: { w, h, eye:[x,y], f, c:[x,y], z, t, hues, glow, acc, room, rain, dim, beat, coin, lamp, night, things:[{ model, s, yaw, pitch, roll, pos, apart, fade, gone }] }
   * A scene with a camera of its own gives cam: { at, right, up, ahead, az, near } instead of eye, fire: { at, c } for a blast that lights things, and
   * hall: { mirror, room, air }, which draw what the wet floor reflects, the hall itself, and what is in the air over the things. shot.js does.
   * here: the light of a real place, in place of the studio (see lightOf). Without it, or before its program is there, things look as they do on the page.
   */
  function draw(cv, v) {
    const { w, h } = v, [cx, cy] = v.c ?? [0, 0], F = v.f ?? 1.75, cam = v.cam, eye = cam?.at ?? [(v.eye?.[0] ?? 0) * .16, -.12 + (v.eye?.[1] ?? 0) * .06, 0], asp = w / h, n = cam?.near ?? .05, f = cam ? 6000 : 60, A = (f + n) / (f - n), B = -2 * f * n / (f - n);
    const P = cam ? lens(cam, F / asp, F, cx, cy, A, B) : new Float32Array([F / asp, 0, 0, 0, 0, F, 0, 0, cx, cy, A, 1, -eye[0] * F / asp, -eye[1] * F, B, 0]), hues = (v.hues ?? NEON).flatMap(rgb), acc = rgb(v.acc ?? '#e3b34c');
    fit(w, h); const real = v.here && !v.pick && askHere(v.here.tone) && films.get(v.here.tone ?? FILM).it, sky = real ? lightOf(v.here) : null;
    const lights = u => { gl.uniform1f(u.uT, v.t ?? 0); gl.uniform1f(u.uZ, v.z ?? 0); gl.uniform1f(u.uBeat, v.beat ?? 0); gl.uniform1fv(u.uG, v.glow ?? [1, 1, 1, 1, 1]); gl.uniform3fv(u.uHue, hues); };
    let L = null; const poses = g => { const k = g.apart ?? 0, F0 = g.model.frame, F1 = g.model.apart ?? F0, mid = [0, 1].map(i => mix((F0[i] + F0[i + 2]) / 2, (F1[i] + F1[i + 2]) / 2, k)); return { k, size: mix(Math.hypot(F0[2] - F0[0], F0[3] - F0[1]), Math.hypot(F1[2] - F1[0], F1[3] - F1[1]), k) * g.s, W: place(g.mid ?? mid, g.s, g.yaw ?? 0, g.pitch ?? 0, g.roll ?? 0, g.pos) }; };
    if (!v.pick && v.things.some(g => g.model.parts.some(p => p.mesh.form))) {
      const g = v.things.map(g => [g, poses(g)]).sort((a, b) => b[1].size - a[1].size)[0], d = darkroom(), key = !sky ? turned(KEY, v.cam?.az ?? 0) : sky.key ? toward(sky.key, g[0].pos) : [0, 1, .001], from = key.map((k, i) => g[0].pos[i] + k * 1e4); L = sun(g[0].pos, g[1].size * .53 + .02, key);   // from: where the light stands, far off; what faces away from it casts nothing
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.f); gl.viewport(0, 0, DARK, DARK); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(shade.p); const u = shade.u; gl.uniformMatrix4fv(u.uSL, false, L); gl.uniformMatrix4fv(u.uW, false, g[1].W); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      for (const p of g[0].model.parts) for (const q of p.mesh.teeth ? [p.mesh, p.mesh.teeth] : [p.mesh]) { if (q.gone || p.hide || p.inside && g[1].k < .02 || p.in < .9) continue; const m = p.move ?? [0, 0], away = g[1].k + (1 - p.in) * .55; const o = [p.off[0] + m[0] * away, p.off[1] + m[1] * away, p.side ?? 0]; gl.uniform3f(u.uOff, ...o); gl.bindVertexArray(q.vao); for (const s of q.turn ? [1] : q.only ? [q.only] : [1, -1]) { gl.uniform1f(u.uSide, s); gl.drawElements(gl.TRIANGLES, shows(q, g[1].W, o, s, from), gl.UNSIGNED_INT, 0); } }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    const night = v.night ?? 0, shining = v.pick ? [] : v.things.filter(g => g.model.parts.some(p => p.lit?.length)).map(g => lit(g, poses(g).W, eye)), all = k => shining.flatMap(q => q[k]), lamps = all('lamps').slice(0, 3), rays = all('rays').slice(0, 2), marks = all('marks'), over = (y, flip) => flip ? 2 * FLOOR - y : y;
    /** Tells a program what is on. flip: as the wet floor sees it. */
    const lamplight = (u, flip) => {
      gl.uniform1i(u.uLamps, lamps.length); gl.uniform1i(u.uRays, rays.length); if (lamps.length) { gl.uniform4fv(u.uLP, lamps.flatMap(l => [l.at[0], over(l.at[1], flip), l.at[2], l.r])); gl.uniform4fv(u.uLD, lamps.flatMap(l => [l.dir[0], flip ? -l.dir[1] : l.dir[1], l.dir[2], 1])); gl.uniform3fv(u.uLC, lamps.flatMap(l => l.c)); }
      if (rays.length) { gl.uniform3fv(u.uRE, rays.flatMap(r => [r.end[0], over(r.end[1], flip), r.end[2]])); gl.uniform3fv(u.uRC, rays.flatMap(r => r.c)); }
    };
    /** Light in the air and on the glass, over what is drawn. */
    const shine = (flip, H) => {
      if (!lamps.length && !rays.length && !marks.length) return; const { p, u, vao, side } = glowing(), low = a => flip ? [a[0], over(a[1], true), a[2]] : a, turn = a => flip ? [a[0], -a[1], a[2]] : a; gl.useProgram(p); lights(u); gl.uniform1f(u.uNight, flip ? 0 : night); gl.uniformMatrix4fv(u.uP, false, P); gl.uniform3fv(u.uEye, eye); gl.uniform2f(u.uR, flip ? Math.ceil(w / 2) : w, H); gl.uniform2f(u.uC, cx, cy); gl.uniform1f(u.uF, F); gl.bindVertexArray(vao); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.enable(gl.DEPTH_TEST);
      const across = d => { const a = Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0], x = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]], l = Math.hypot(...x), q = x.map(c => c / l); return [q, [d[1] * q[2] - d[2] * q[1], d[2] * q[0] - d[0] * q[2], d[0] * q[1] - d[1] * q[0]]]; };
      for (const m of marks) { gl.uniform1i(u.uKind, 3); gl.uniform1f(u.uShape, m.shape); gl.uniform1f(u.uLevel, m.level); gl.uniform3fv(u.uCol, m.c); gl.uniform3fv(u.uA, low(m.at)); gl.uniform3fv(u.uX, turn(m.side).map(c => c * m.w)); gl.uniform3fv(u.uY, turn(m.up).map(c => c * m.h)); gl.uniform3f(u.uD, ...m.lean, 0); const k = Math.min(m.h, m.w); gl.uniform4f(u.uS, m.w / k, m.h / k, 0, m.round ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      for (const l of lamps) {
        const at = low(l.at), dir = turn(l.dir), [x, y] = across(dir), long = 13, r1 = l.r + long * .20, from = eye.map((e, i) => e - at[i]), s = from[0] * dir[0] + from[1] * dir[1] + from[2] * dir[2], off = Math.sqrt(Math.max(0, from[0] ** 2 + from[1] ** 2 + from[2] ** 2 - s * s)), inside = s > -.1 && s < long + .1 && off < l.r + s * .20 + .12;
        gl.uniform1i(u.uKind, 0); gl.uniform1f(u.uLevel, 1); gl.uniform3fv(u.uCol, l.c); gl.uniform3fv(u.uA, at); gl.uniform3fv(u.uD, dir); gl.uniform3fv(u.uX, x); gl.uniform3fv(u.uY, y); gl.uniform4f(u.uS, l.r, r1, long, 0); gl.enable(gl.CULL_FACE); gl.cullFace(inside ? gl.FRONT : gl.BACK); if (inside) gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 8, side); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST);
      }
      for (const r of rays) { gl.uniform1i(u.uKind, 2); gl.uniform1f(u.uLevel, r.level); gl.uniform3fv(u.uCol, r.c); gl.uniform3fv(u.uA, low(r.at)); gl.uniform3fv(u.uD, low(r.end)); gl.uniform4f(u.uS, Math.max(5, H * .011), 0, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 4, 4); }
      if (!flip) { gl.disable(gl.DEPTH_TEST); gl.uniform1i(u.uKind, 1); const flare = (at, c, see, size) => { if (see <= -.25) return; gl.uniform1f(u.uLevel, 1); gl.uniform3fv(u.uCol, c.map(v => v * (.10 * clamp(see * 2 + .5) + 2.6 * Math.max(0, see) ** 5))); gl.uniform3fv(u.uA, at); gl.uniform4f(u.uS, size, size, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }; for (const l of lamps) { const to = eye.map((e, i) => e - l.at[i]), d = Math.hypot(...to); flare(l.at, l.c, (to[0] * l.dir[0] + to[1] * l.dir[1] + to[2] * l.dir[2]) / d, 1.5); } for (const r of rays) flare(r.at, r.c.map(c => c * .5), r.see, .7); gl.enable(gl.DEPTH_TEST); }
      gl.depthMask(true); gl.bindVertexArray(null); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (flip) gl.disable(gl.BLEND);
    };
    const now = performance.now(), things = (flip, H, only) => {
      gl.useProgram(solid.p); const u = solid.u; lights(u); lamplight(u, flip); gl.uniform1f(u.uNight, flip || only ? 0 : night); darkroom(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, dark.t); gl.uniform1i(u.uSh, 2); gl.uniform1f(u.uShade, L && !flip && !only ? 1 : 0); if (L) gl.uniformMatrix4fv(u.uSL, false, L); gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uAcc, acc); gl.uniform1i(u.uTone, 0); gl.uniform1i(u.uBump, 1); root.Edges?.light(gl, u); gl.uniform1i(u.uNook, 3); gl.uniform1f(u.uLamp, v.lamp ?? 1); gl.uniform2f(u.uRig, Math.cos(cam?.az ?? 0), Math.sin(cam?.az ?? 0)); gl.uniform3fv(u.uFire, v.fire?.at ?? [0, 0, 0]); gl.uniform3fv(u.uFireC, v.fire?.c ?? [0, 0, 0]); gl.uniformMatrix4fv(u.uP, false, P); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      for (const g of v.things) {
        const k = g.apart ?? 0, F0 = g.model.frame, F1 = g.model.apart ?? F0, mid = [0, 1].map(i => mix((F0[i] + F0[i + 2]) / 2, (F1[i] + F1[i + 2]) / 2, k)), W = place(g.mid ?? mid, g.s, g.yaw ?? 0, g.pitch ?? 0, g.roll ?? 0, g.pos); if (flip) for (let c = 0; c < 4; c++) W[c * 4 + 1] = (c === 3 ? 2 * FLOOR : 0) - W[c * 4 + 1];
        gl.uniformMatrix4fv(u.uW, false, W);
        for (const p of g.model.parts) for (const q of p.mesh.teeth ? [p.mesh, p.mesh.teeth] : [p.mesh]) {
          q.used = now; if (q.gone) continue;
          if (p.inside && k < .02 || p.hide) continue; const m = p.move ?? [0, 0], away = 1 - p.in, o = [p.off[0] + m[0] * (k + away * .55), p.off[1] + m[1] * (k + away * .55), p.side ?? 0];
          gl.uniform3f(u.uOff, ...o); gl.uniform1f(u.uFull, q.turn ? 0 : 1); gl.uniform1f(u.uArt, q.art); gl.uniform1f(u.uForm, q.form ?? 0); gl.uniform4fv(u.uHole, p.holes ?? NONE); gl.uniform1f(u.uSteel, q.steel); gl.uniform1f(u.uGold, p.gold > 0 ? 1 : 0); gl.uniform1f(u.uWave, p.gold * 1.25); gl.uniform1f(u.uHot, p.hot); gl.uniform1f(u.uFlash, p.flash); gl.uniform1f(u.uFade, only ? 1 : (g.fade ?? 1) * clamp(p.in * 3)); gl.uniform1f(u.uPick, only ? p.id : 0); root.Edges?.item(gl, u, p, q);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, q.tone); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, q.bump); nooks(u, q, 3); gl.bindVertexArray(q.vao);
          for (const s of q.turn ? [1] : q.only ? [q.only] : [1, -1]) { gl.uniform1f(u.uSide, s); const word = q.words?.side === s && !only ? q.words : null; gl.uniform1i(u.uWords, word ? word.n : 0); if (word) { gl.uniform4fv(u.uWord, word.at); gl.uniform2fv(u.uLine, word.line); gl.uniform4fv(u.uPic, word.pic); } if (flip && q.far) gl.drawElements(gl.TRIANGLES, q.far, gl.UNSIGNED_INT, q.n * 4); else gl.drawElements(gl.TRIANGLES, shows(q, W, o, s, eye), gl.UNSIGNED_INT, 0); }
        }
      } gl.bindVertexArray(null);
    };
    /** The same things in the light of a real place. */
    const placed = () => {
      const soil = ground(), { p: prog, u } = real, now4 = performance.now(), pic = (i, kind, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(kind, t); }; darkroom(); gl.useProgram(prog); pic(2, gl.TEXTURE_2D, dark.t); pic(3, gl.TEXTURE_2D, wear); pic(4, gl.TEXTURE_2D_ARRAY, sky.env); for (const [k, i] of [['uTone', 0], ['uBump', 1], ['uSh', 2], ['uWear', 3], ['uEnv', 4], ['uNook', 5], ['uGround', 6]]) gl.uniform1i(u[k], i); if (soil) pic(6, gl.TEXTURE_2D_ARRAY, soil); else pic(6, gl.TEXTURE_2D_ARRAY, sky.env); gl.uniform1f(u.uGrounds, soil ? 1 : 0); /* more looks into the room for what metal mirrors: none on a phone, and fewer once the stage has had to draw smaller to keep up */ gl.uniform1i(u.uLooks, LEAN || v.here.pace > 2 ? 0 : v.here.pace === 2 ? 2 : 4);
      gl.uniformMatrix4fv(u.uP, false, P); gl.uniform1f(u.uShade, L && sky.key ? 1 : 0); if (L) gl.uniformMatrix4fv(u.uSL, false, L); gl.uniformMatrix3fv(u.uTurn, false, sky.turn); gl.uniform3fv(u.uAt, sky.at); gl.uniform1f(u.uFoot, sky.foot); gl.uniform1f(u.uOpen, sky.open); gl.uniform1f(u.uCross, sky.cross); gl.uniform3fv(u.uAll, sky.all); gl.uniform3fv(u.uFromX, sky.x); gl.uniform3fv(u.uFromY, sky.y); gl.uniform3fv(u.uFromZ, sky.z);
      for (const [k, l] of [['uRoomA', sky.ra], ['uRoomB', sky.rb], ['uRoomC', sky.rc], ['uRoomG', sky.rg], ['uLampA', sky.la], ['uLampB', sky.lb], ['uLampC', sky.lc], ['uShotA', sky.sa], ['uShotC', sky.sc], ['uBeamA', sky.ba], ['uBeamD', sky.bd], ['uBeamC', sky.bc]]) gl.uniform4fv(u[k], l); gl.uniform1i(u.uLampN, sky.n); gl.uniform1i(u.uShotN, sky.shots); gl.uniform1i(u.uBeamN, sky.beams); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); root.Edges?.light(gl, u);
      const names = root.KIT?.FINISHES ?? [], lensOf = q => q.open ? [2, -1, 0, 1] : q.glass?.length ? [names.indexOf('part glass'), names.indexOf('part ruby'), 0, names.length] : [0, 0, 0, 0];
      /* first only how near everything is, then the light on what can be seen: a gun has many parts behind one another, and each point of light costs a lot */
      const all4 = (u, paint) => { for (const g of v.things) {
        const { k, W } = poses(g); gl.uniformMatrix4fv(u.uW, false, W);
        for (const p of g.model.parts) for (const q of p.mesh.teeth ? [p.mesh, p.mesh.teeth] : [p.mesh]) {
          q.used = now4; if (q.gone || p.inside && k < .02 || p.hide) continue; const m = p.move ?? [0, 0], away = k + (1 - p.in) * .55, o = [p.off[0] + m[0] * away, p.off[1] + m[1] * away, p.side ?? 0]; gl.uniform3f(u.uOff, ...o); gl.uniform1f(u.uFull, q.turn ? 0 : 1); gl.uniform1f(u.uForm, q.form ?? 0); gl.uniform4fv(u.uHole, p.holes ?? NONE);
          if (paint) { gl.uniform1f(u.uArt, q.art); gl.uniform1f(u.uFade, (g.fade ?? 1) * clamp(p.in * 3)); gl.uniform4fv(u.uGlass, lensOf(q)); gl.uniform1f(u.uBlade, p.role === 'Knife' || p.role === 'Sword' ? 1 : 0); root.Edges?.item(gl, u, p, q); pic(0, gl.TEXTURE_2D, q.tone); pic(1, gl.TEXTURE_2D, q.bump); nooks(u, q, 5); } gl.bindVertexArray(q.vao);
          for (const s of q.turn ? [1] : q.only ? [q.only] : [1, -1]) { gl.uniform1f(u.uSide, s); if (paint) { const word = q.words?.side === s ? q.words : null; gl.uniform1i(u.uWords, word ? word.n : 0); if (word) { gl.uniform4fv(u.uWord, word.at); gl.uniform2fv(u.uLine, word.line); gl.uniform4fv(u.uPic, word.pic); } } gl.drawElements(gl.TRIANGLES, shows(q, W, o, s, eye), gl.UNSIGNED_INT, 0); }
        }
      } };
      const n0 = nearFirst; gl.useProgram(n0.p); gl.uniformMatrix4fv(n0.u.uP, false, P); gl.colorMask(false, false, false, false); all4(n0.u, false); gl.colorMask(true, true, true, true); gl.useProgram(prog); gl.depthMask(false); gl.depthFunc(gl.EQUAL); all4(u, true); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
    };
    const set = { w, h, P, eye, cam, F, c: [cx, cy], acc, lights, soft: (W = Math.ceil(w * SOFT), H = Math.ceil(h * SOFT)) => soft(W, H), tri };
    gl.clearColor(0, 0, 0, 0); gl.disable(gl.BLEND);
    if (v.pick) { const m = mirror(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); things(false, h, true); const px = new Uint8Array(4); gl.readPixels(v.pick[0], h - 1 - v.pick[1], 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return px[0]; }
    if (v.room !== false) {
      const near = (v.things.length || v.hall) && !v.dry, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      if (near) { const m = mirror(hw, hh); gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, hw, hh); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); things(true, hh); shine(true, hh); v.hall?.mirror({ ...set, w: hw, h: hh }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
      if (v.hall) v.hall.room({ ...set, refl: near ? refl.t : coinFace }); else {
      const s = soft(Math.ceil(w * SOFT), Math.ceil(h * SOFT)), see = (u, W, H) => { lights(u); gl.uniform2f(u.uR, W, H); gl.uniform2f(u.uM, v.eye?.[0] ?? 0, v.eye?.[1] ?? 0); gl.uniform2f(u.uC, cx, cy); gl.uniform1f(u.uF, F); gl.uniform1f(u.uRain, v.rain ?? 1); gl.uniform4fv(u.uCoin, v.coin ?? [0, 0, 99, 0]); };
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(tri); gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.viewport(0, 0, s.w, s.h); gl.useProgram(room.p); see(room.u, s.w, s.h); lamplight(room.u); gl.uniform1f(room.u.uDim, v.dim ?? 1); gl.uniform1f(room.u.uHas, near ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, coinFace); gl.uniform1i(room.u.uK, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, near ? refl.t : coinFace); gl.uniform1i(room.u.uRef, 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(front.p); see(front.u, w, h); gl.uniform1f(front.u.uNight, night); gl.uniform1i(front.u.uK, 0); gl.bindTexture(gl.TEXTURE_2D, s.t); gl.uniform1i(front.u.uPic, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); }
    } else { gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
    if (v.hall && v.things.length) root.Aims?.before?.(v, set);   // the hole for a scope's lens, and what lies around it
    if (v.things.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (real) placed(); else things(false, h); shine(false, h); }
    v.hall?.air(set);
    if (cv) { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const x = cv.getContext('2d'); if (v.room === false) x.clearRect(0, 0, w, h); x.drawImage(glc, 0, glc.height - h, w, h, 0, 0, w, h); }
  }
  let coinFace = texture(new Uint8Array([0, 0, 0, 255]), 1, 1); const setCoin = c => { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); coinFace = t; };

  root.Show = { gl, glc, maker, lean: LEAN, letGo, helped, progress, finished, ahead, simple: SIMPLE, model, draw, askHere, toneGLSL: FILM, place, laserOf, setCoin, cache, ready, begin, program, turned, rgb, LIGHT, RAIN, NEON, FLOOR };
})(globalThis);
