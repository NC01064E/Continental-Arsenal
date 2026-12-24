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
    function carve({ data, tone, rise, w, h, pad, px, py, box, regions, finish, step }) {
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
        const v = tone[i] / 255, proud = clamp((Z[i] - cut[i]) / (1.5 * px) - .12) * clamp(D[i] / 2), s = Math.pow(v / .42, f[5] ?? 1.5) * (1 + 1.5 * proud), o = clamp(1 - Math.max(0, cut[i] - Z[i]) / (2.6 * px)) * clamp(1 - Math.max(0, near[i] - base[i]) / (34 * px) - Math.max(0, far[i] - base[i]) / (120 * px), .25, 1);
        for (let c = 0; c < 3; c++) out[i * 4 + c] = clamp(Math.sqrt(f[c] * s)) * 255; out[i * 4 + 3] = clamp(.25 + .75 * o) * 255;
        bump[i * 4] = (gx / l * .5 + .5) * 255; bump[i * 4 + 1] = (gy / l * .5 + .5) * 255; bump[i * 4 + 2] = clamp(f[3] + (.42 - v) * .35 - .16 * proud, .08, 1) * 255; bump[i * 4 + 3] = f[4] * 255;
      }
      const mesh = hull(mask, D, Z, w, h, step, cover), c = mesh.pos.length / 3, v = new Float32Array(c * 8);
      for (let i = 0; i < c; i++) { v[i * 8] = (mesh.pos[i * 3] - pad) / px + box[0]; v[i * 8 + 1] = (mesh.pos[i * 3 + 1] - pad) / py + box[1]; v[i * 8 + 2] = mesh.pos[i * 3 + 2] / px; for (let k = 0; k < 3; k++) v[i * 8 + 3 + k] = mesh.nor[i * 3 + k]; v[i * 8 + 6] = mesh.uv[i * 2]; v[i * 8 + 7] = mesh.uv[i * 2 + 1]; }
      return { v, idx: new Uint32Array(mesh.idx), tone: out, bump, w, h };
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
    function rank({ v, idx, ...rest }, open = []) {
      const n = idx.length / 3, kind = new Uint8Array(n), count = [0, 0, 0]; let edge = 0;
      for (let i = 0; i < n; i++) {
        const [a, b, c] = [idx[i * 3] * 8, idx[i * 3 + 1] * 8, idx[i * 3 + 2] * 8], ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, f = nz / (Math.hypot(nx, ny, nz) || 1); edge += Math.hypot(ux, uy, uz);
        const k = f < FACING[0] ? 0 : f < FACING[1] ? 1 : 2, seen = k && open.some(([x, y, R, , s = 1]) => Math.abs(v[a + 1] - y) < R * 1.3 + 4 && (x - v[a]) * s > -9 && (x - v[a]) * s < R * 4 + 60); count[kind[i] = seen ? 0 : k]++;
      }
      const at = [0, count[0] * 3, (count[0] + count[1]) * 3], ends = at.slice(1), out = new Uint32Array(idx.length); for (let i = 0; i < n; i++) { const k = kind[i]; out[at[k]++] = idx[i * 3]; out[at[k]++] = idx[i * 3 + 1]; out[at[k]++] = idx[i * 3 + 2]; }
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
      if (job.kit) { const [name, ...of] = job.kit, r = (name === 'partFor' ? KIT.partFor(...of)?.make() : KIT[name](...of)) ?? null; return r && { ...r, glass: glass(r, KIT.FINISHES) }; }
      if (!job.regions) { const r = forge(job); return r && !job.turn ? rank(r, job.open) : r; } const s = await relief(job), r = carve({ ...job, ...s }); return r && { ...rank(r, job.open), seen: s.seen };
    }
    return { distance, girth, raise, sheet, hull, turned, soften, forge, carve, rank, glass, make, FACING };
  }
  const shapes = geometry(), core = { ...shapes, TURN, HALF, WHOLE };
  if (typeof module === 'object') module.exports = core; root.ShowCore = core;
  if (typeof document === 'undefined') return;

  /* ---------- graphics ---------- */
  const glc = document.createElement('canvas'), gl = glc.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
  // No graphics chip, or a pretend one run by the processor, which would crawl: the page keeps its drawings.
  const chip = gl?.getExtension('WEBGL_debug_renderer_info'), maker = gl ? String(gl.getParameter(chip ? chip.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  if (!gl || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(maker)) { gl?.getExtension('WEBGL_lose_context')?.loseContext(); root.Show = null; return; }
  // The browser can take the graphics chip back (a driver restart, a sleeping laptop). The page then goes back to its drawings.
  glc.addEventListener('webglcontextlost', () => { root.Show = null; dispatchEvent(new Event('showlost')); });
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
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 t;
uniform mat4 uP,uW;uniform vec3 uOff;uniform float uSide;out vec3 vP,vN,vL;out vec2 vT;
void main(){vL=vec3(p.xy,p.z*uSide);vec4 w=uW*vec4(p.xy+uOff.xy,p.z*uSide+uOff.z,1.);vP=w.xyz;vN=vec3(n.xy,n.z*uSide);vT=t;gl_Position=uP*w;}`;
  const FS = `#version 300 es
precision highp float;in vec3 vP,vN;in vec2 vT;out vec4 o;
uniform sampler2D uTone,uBump;uniform mat4 uW;uniform vec3 uEye,uAcc;uniform float uSide,uFull,uGold,uWave,uHot,uArt,uFade,uPick,uSteel,uFlash,uLamp,uForm;uniform vec4 uHole[8],uWord[8],uPic;uniform vec2 uLine[8],uRig;uniform vec3 uFire,uFireC;uniform int uWords;in vec3 vL;${LIGHT}${LAMPS}${TUBE}
/* The studio lights stand where the camera does, so they turn with it. */
vec3 rig(vec3 v){return vec3(v.x*uRig.x-v.z*uRig.y,v.y,v.x*uRig.y+v.z*uRig.x);}vec3 unrig(vec3 v){return vec3(v.x*uRig.x+v.z*uRig.y,v.y,v.z*uRig.x-v.x*uRig.y);}
uniform highp sampler2DShadow uSh;uniform mat4 uSL;uniform float uShade;
float lit(vec3 p,vec3 N,vec3 L){if(uShade<.5)return 1.;vec4 q=uSL*vec4(p+N*.006+L*.004,1.);vec3 s=q.xyz*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)return 1.;float a=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)a+=texture(uSh,vec3(s.xy+vec2(i,j)*.00095,s.z-.0012));return a/9.;}
float ggx(vec3 N,vec3 V,vec3 L,float r){vec3 H=normalize(V+L);float a=r*r,a2=a*a,nh=max(dot(N,H),0.),nl=max(dot(N,L),0.),nv=max(dot(N,V),.05),d=nh*nh*(a2-1.)+1.,k=(r+1.)*(r+1.)/8.;return a2/(3.1416*d*d)*nl/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);}
vec3 made(vec4 tone,vec4 b,bool wall){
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
  bool cap=vT.x<-.5;vec2 uv=cap?vec2(.5):vT;bool flank=uForm>.5&&uForm<1.5&&abs(vN.z)<.5;if(flank)for(int i=0;i<8;i++)if(uHole[i].z>0.&&(vL.x-uHole[i].x)*uHole[i].w>-40.&&distance(vL.yz,vec2(uHole[i].y,0.))<uHole[i].z)discard;vec4 tone=texture(uTone,uv,flank?3.:0.);vec4 b=texture(uBump,uv,flank?3.:0.);
  /* The far side is the near side seen from behind, so its lettering would read backwards: each marked patch is turned round where it stands. */
  if(uWords>0&&!cap&&!flank){vec2 dx=dFdx(uv),dy=dFdy(uv),at=uv*uPic.xy+uPic.zw;for(int i=0;i<uWords;i++){vec2 e=uLine[i],d=at-uWord[i].xy,q=vec2(dot(d,e),dot(d,vec2(-e.y,e.x)));vec2 in2=uWord[i].zw-abs(q);float k=min(in2.x,in2.y);if(k<=0.)continue;
    vec2 f=2.*e/uPic.xy,uv2=uv-q.x*f;dx-=dot(dx*uPic.xy,e)*f;dy-=dot(dy*uPic.xy,e)*f;
    /* Only the lettering is swapped. The body's own curve and shade, the same patch seen blurred, stay as they are, so no edge shows. */
    float l=log2(max(1.,min(uWord[i].z,uWord[i].w)*float(textureSize(uBump,0).x)*.001));vec4 here=textureLod(uBump,uv,l),there=textureLod(uBump,uv2,l),b2=textureGrad(uBump,uv2,dx,dy)-there;vec2 s=sign(uPic.xy)*e;b2.xy-=2.*dot(b2.xy,s)*s;k=smoothstep(0.,2.5,k);
    b=mix(b,clamp(here+b2,0.,1.),k);tone=mix(tone,clamp(textureLod(uTone,uv,l)+textureGrad(uTone,uv2,dx,dy)-textureLod(uTone,uv2,l),0.,1.),k);break;}}
  if(uForm>.5){if(cap){tone=vec4(.13,.13,.14,.5);b=vec4(.5,.5,.6,.5);}vec3 c=made(tone,b,cap||abs(vN.z)<.5);c*=1.16;c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);o=vec4(tube(pow(c,vec3(1./2.2)),gl_FragCoord.xy),1.)*uFade;return;}vec2 g=(b.xy*2.-1.);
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
  /** Asks for a program without waiting for it: the browser can make it on another thread. */
  function begin(v, f) { const p = gl.createProgram(); p.made = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; }); gl.linkProgram(p); return p; }
  function program(v, f, p = begin(v, f)) {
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
  const crew = []; let calls = 0; const waiting = new Map();
  try {
    const url = URL.createObjectURL(new Blob([`const { make } = (${geometry})(); ${(root.KIT?.from ?? []).map(f => `(${f})(self);`).join('\n')} onmessage = async ({ data: { id, job } }) => { try { const r = await make(job, self.KIT); postMessage({ id, r }, r ? [...new Set(Object.values(r).filter(ArrayBuffer.isView).map(a => a.buffer))] : []); } catch (e) { postMessage({ id, e: String(e) }); } };`], { type: 'text/javascript' }));
    for (let i = 0, n = clamp((navigator.hardwareConcurrency || 4) - 2, 1, 4); i < n; i++) { const w = new Worker(url); w.load = 0; w.onmessage = ({ data: { id, r, e } }) => { const c = waiting.get(id); waiting.delete(id); w.load--; if (e) c.no(new Error(e)); else c.ok(r); }; w.onerror = () => { w.dead = true; for (const [id, c] of waiting) if (c.w === w) { waiting.delete(id); c.no(new Error('worker')); } }; crew.push(w); }
  } catch { crew.length = 0; }
  /** ask gives the job, and gives it afresh should a worker fail and it has to be done here after all. */
  const forge = async ask => { const job = await ask(), able = crew.filter(w => !w.dead).sort((a, b) => a.load - b.load)[0], here = j => shapes.make(j, root.KIT); if (!able) return here(job); return new Promise((ok, no) => { const id = ++calls; waiting.set(id, { ok, no, w: able }); able.load++; able.postMessage({ id, job }, job.data ? [job.data.buffer] : []); }).catch(async () => here(await ask())); };
  /** Finishes: colour (linear), roughness, how metallic, how strongly the photo's tone shows. */
  const FINISH = { polymer: [.0105, .0108, .0118, .60, 0, 1.5], steel: [.034, .035, .038, .40, .75, 1.35], alloy: [.021, .0215, .0235, .50, .55, 1.5], bright: [.235, .24, .252, .34, 1, .8], rubber: [.007, .007, .0075, .8, 0, 1.3], wood: [.16, .058, .020, .42, 0, 1.8], tan: [.118, .084, .050, .58, 0, 1.2], bronze: [.13, .078, .050, .42, .7, 1.3], glass: [.01, .03, .04, .06, .2, 1],
    satin: [.155, .159, .168, .38, 1, .8], stone: [.17, .174, .185, .46, .95, 1.1], coated: [.020, .021, .024, .42, .45, 1.4], leather: [.115, .038, .017, .56, 0, 1.6], sand: [.15, .108, .066, .6, 0, 1.2], olive: [.040, .044, .025, .6, 0, 1.3], umber: [.056, .040, .031, .5, .35, 1.4], taupe: [.105, .092, .075, .6, 0, 1.2], blue: [.018, .062, .19, .42, .5, 1.3], navy: [.024, .026, .085, .55, .2, 1.3], slate: [.085, .087, .094, .46, .85, 1.1], laminate: [.058, .056, .061, .5, 0, 1.9], clear: [.115, .12, .125, .2, .12, .5], green: [.022, .046, .028, .22, .08, .7] };
  /** An item's surface map, fetched the first time it is wanted. A script, because the page also has to work opened from a folder. */
  const maps = new Map(), base = document.currentScript?.src.replace(/show\.js.*$/, '') ?? 'price-wire/'; root.Relief = (key, data, words) => { maps.get(key)?.ok([data, words]); };
  function surface(key) {
    let m = maps.get(key); if (m) return m.p; m = {}; m.p = new Promise((ok, no) => { m.ok = ok; const s = document.createElement('script'); s.src = `${base}relief/${encodeURIComponent(key)}.js`; s.onerror = no; s.onload = () => { s.remove(); no(); }; document.head.append(s); }).then(([photo, words]) => ({ photo, words })).catch(() => { maps.delete(key); return null; }); maps.set(key, m); m.p.then(() => { m.done = true; for (const [k, e] of maps) if (maps.size > 12 && e.done) maps.delete(k); }); return m.p;
  }

  const cache = new Map(), ROOM_FOR = navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900 ? 1.6e7 : 5e7; let held = 0;   // surface pixels kept on the graphics chip, about 11 bytes each: 180 MB on a phone
  /** Where a surface's lettering is, ready for the shader: each patch is [middle x, y, half length, half height, angle] in thousandths of the picture's width, and swaps along its own line on the side that shows the picture from behind. */
  function lettering(words, seen, w, h, pad, flip) {
    const list = words?.slice(0, 8); if (!list?.length || !seen) return null; const at = new Float32Array(32), line = new Float32Array(16), tall = 1000 * seen[1] / seen[0], X = 1000 * w / (w - pad * 2), Y = tall * h / (h - pad * 2);
    list.forEach(([x, y, u, v, a = 0], i) => { at.set([x, y, u, v], i * 4); line.set([Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)], i * 2); });
    return { n: list.length, at, line, pic: flip ? [-X, Y, 1000 + 1000 * pad / (w - pad * 2), -tall * pad / (h - pad * 2)] : [X, Y, -1000 * pad / (w - pad * 2), -tall * pad / (h - pad * 2)], side: flip ? 1 : -1 };
  }
  /** A part from kit.js: real geometry, one row of the picture for each finish. */
  const made = new Map(); let kinds = null;
  function built(id, ...kit) {
    if (made.has(id)) return made.get(id); const job = forge(() => ({ kit })).then(r => r && inTurn(() => { const F = root.KIT.FINISHES.map(f => root.KIT.FINISH[f] ?? FINISH[f]), px = g => new Uint8Array(F.flatMap(f => [...g(f), ...g(f)]));
    kinds ??= [texture(px(f => [...f.slice(0, 3).map(c => Math.sqrt(c) * 255), 255]), 2, F.length, false), texture(px(f => [128, 128, f[3] * 255, f[4] * 255]), 2, F.length, false)]; for (const k of kinds) { gl.bindTexture(gl.TEXTURE_2D, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, r.v, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, r.idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const mesh = { id, vao, vb, ib, n: r.idx.length, tone: kinds[0], bump: kinds[1], turn: true, form: 2, art: 0, steel: 0, px: 0, used: 0, glass: r.glass }; return mesh; })); made.set(id, job); job.catch(() => made.delete(id)); return job;
  }
  /** What kit.js can build for this item, if anything. */
  async function kitFor(i) {
    if (!root.KIT) return null; const B = i.box.map(v => Math.round(v)), own = async (at, ...of) => { const mesh = await built(...of); return mesh && { mesh, at }; }, plain = o => JSON.parse(JSON.stringify(o));
    if (i.role === 'Sword' && root.KIT.sword) { const k = i.svg.match(/#s-([^"]+)/)?.[1], s = i.svg.match(/translate\((-?[\d.]+) (-?[\d.]+)\)/), art = root.SWORD_ART?.[k]; return art ? own(s ? [+s[1], +s[2]] : [0, 0], `blade:${k}`, 'sword', plain(art), k, plain(Object.fromEntries((art.set ?? []).map(q => [q, root.SWORD_ART[q] ?? null])))) : null; }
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
  /** One part as a mesh with its surface. spec: { half(x), soft(x), turn, art, steel }, x in drawing units from the left of the box. */
  function part(svg, box, scale, spec, key) {
    const id = `${key ?? svg}|${scale.toFixed(3)}`; if (cache.has(id)) { const v = cache.get(id); cache.delete(id); cache.set(id, v); return v; }
    const job = (async () => {
      const pad = 3, w = Math.max(8, Math.min(2048, Math.round((box[2] - box[0]) * scale) + pad * 2)), h = Math.max(8, Math.min(1400, Math.round((box[3] - box[1]) * scale) + pad * 2)), px = (w - pad * 2) / (box[2] - box[0]), py = (h - pad * 2) / (box[3] - box[1]);
      const half = new Float32Array(w), soft = new Float32Array(w); for (let x = 0; x < w; x++) { half[x] = Math.max(1.2, spec.half((x - pad) / px) * px); soft[x] = Math.max(1.2, spec.soft((x - pad) / px) * px); }
      const drawn = async () => (await paint(svg, [box[0] - pad / px, box[1] - pad / py, box[2] + pad / px, box[3] + pad / py], w, h)).data, map = spec.form && (await surface(spec.form.key) ?? {}), r = map ? await forge(async () => ({ data: await drawn(), photo: map.photo, flip: spec.form.flip, w, h, pad, px, py, box, regions: spec.form.r, finish: FINISH, open: openings(spec.form) })) : await forge(async () => ({ data: await drawn(), w, h, pad, px, py, box, half, soft, turn: spec.turn, teeth: spec.teeth ? spec.teeth * px : 0, art: !!spec.art, paint: spec.art || spec.plain ? null : FINISH[spec.m ?? 'alloy'] })); if (!r) return null;
      const teeth = spec.teeth ? await part(svg, box, scale, { half: () => 41, soft: () => 5 }, `${key ?? svg}~teeth`) : null;
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); await inTurn(() => { gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, r.v, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, (r.idx.length + (r.far?.length ?? 0)) * 4, gl.STATIC_DRAW); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, r.idx); if (r.far) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, r.idx.length * 4, r.far); gl.bindVertexArray(null); });
      const tone = await inTurn(() => texture(new Uint8Array(r.tone.buffer), w, h)), bump = await inTurn(() => texture(r.bump, w, h));
      const mesh = { id, vao, vb, ib, n: r.idx.length, ends: r.ends, far: r.far?.length ?? 0, reach: [...box, r.deep ?? 0], tone, bump, turn: !!spec.turn && !map, form: map ? 1 : spec.art || spec.plain ? 0 : spec.turn ? 2 : 1, art: spec.art ? 1 : 0, steel: spec.steel ?? 0, px: w * h, teeth, words: lettering(map?.words, r.seen, w, h, pad, spec.form?.flip), used: performance.now() };
      held += mesh.px; tidy(); return mesh;
    })();
    cache.set(id, job); job.then(m => { if (!m) return; }, () => cache.delete(id)); return job;
  }
  /** Lets go of the parts not drawn for longest once there are too many. Whoever needs one again asks for its model again. */
  async function tidy() {
    if (held < ROOM_FOR) return; const now = performance.now();
    for (const [id, job] of [...cache]) { if (held < ROOM_FOR * .8) return; const m = await job.catch(() => null); if (!m || m.gone || now - m.used < 8000 || cache.get(id) !== job) continue; cache.delete(id); m.gone = true; held -= m.px; gl.deleteTexture(m.tone); gl.deleteTexture(m.bump); gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); }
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
  async function model(g, scale) {
    const parts = await Promise.all(g.items.map(async (i, n) => {
      if (i.back || i.box.some(v => !Number.isFinite(v)) || i.box[2] - i.box[0] < 1) return null;   // back: what shows through the holes in a flat drawing
      // The same traced part in a new place is the same mesh, moved.
      const m = traced(i.svg), known = m && sized(m.form, m.sx, m.sy), off = m ? m.off : [0, 0], box = known?.box ?? (m ? i.box.map((v, k) => v - off[k % 2]) : i.box), size = m && (m.sx !== 1 || m.sy !== 1) ? ` transform="scale(${m.sx} ${m.sy})"` : '', shape = known?.d ? `<path class="b" fill-rule="evenodd" d="${known.d}"${size}/>` : m ? `<use href="#s-${m.key}"${size}/>` : i.svg, svg = known?.cut ? `<mask id="cut"><rect x="-9999" y="-9999" width="19998" height="19998" fill="#fff"/><polygon points="${known.cut}" fill="#000"/></mask><g mask="url(#cut)">${shape}</g>` : shape;   // a form may bring a truer outline than the drawing's, or leave a piece to kit.js
      let own = null; try { own = await kitFor(i); } catch (e) { console.warn('3D part:', i.role, i.sku, e.message); } if (own) return { mesh: own.mesh, off: own.at ?? [0, 0], box: i.box, role: i.role, sku: i.sku, name: i.name, move: i.move, inside: !!i.inside, id: n + 1, in: 1, hot: 0, gold: 0, flash: 0, glass: own.mesh.glass };
      const form = known ?? (m && i.role !== 'Knife' && i.role !== 'Sword' ? plainForm(i.role, box) : null), mesh = await part(svg, box, scale, { ...specFor(i, g, box), ...form && { form: { key: m.key, ...form } } }, `${i.role}:${svg}`).catch(() => null);
      return mesh && { mesh, off, box: i.box, role: i.role, sku: i.sku, name: i.name, move: i.move, inside: !!i.inside, id: n + 1, in: 1, hot: 0, gold: 0, flash: 0, glass: glazed(known) };
    }));
    const long = Math.max(...g.items.map(i => i.box[2])) - Math.min(...g.items.map(i => i.box[0])) > 1500;
    for (const p of parts) if (p && long && /^(Weapon|IR) light$/.test(p.role) && !root.KIT?.partFor?.(g.items[p.id - 1])) p.side = 138;   // on a long gun a light hangs beside the forend: the drawing can only show it in front
    for (const [n, i] of g.items.entries()) { const k = !root.KIT?.partFor?.(i) && traced(i.svg), b = k && sized(k.form, k.sx, k.sy), host = b && parts.find(p => p?.id === n + 1), mesh = host && ends(b); if (!mesh) continue; const cuts = mesh.open.filter(e => !e[5]);   // one set back between prongs opens no outer wall
      host.holes = Float32Array.from({ length: 32 }, (_, i) => { const e = cuts[i >> 2]; return e ? [e[0], e[1], e[3] + .8, e[4] ?? 1][i & 3] : 0; }); parts.push({ ...host, mesh, off: host.off, glass: null }); }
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
  /**
   * Everything switched on in one model, placed in the room. A part says what is on with lit: [{ kind, light, shape, bright, level }] (see power.js), and its glass says where.
   * lamps: a weapon light's beam. rays: a laser's, to where it meets the hall. marks: lit lenses and reticles.
   */
  function lit(g, W, eye) {
    const k = g.apart ?? 0, s = g.s, dir = [W[0] / s, W[1] / s, W[2] / s], up = [-W[4] / s, -W[5] / s, -W[6] / s], side = [-W[8] / s, -W[9] / s, -W[10] / s], lamps = [], rays = [], marks = [];
    for (const p of g.model.parts) {
      if (!p.lit?.length || !p.glass?.length || p.hide || p.in < .9) continue; const m = p.move ?? [0, 0], put = (x, y, z) => { x += p.off[0] + m[0] * k; y += p.off[1] + m[1] * k; z += p.side ?? 0; return [0, 1, 2].map(i => W[i] * x + W[4 + i] * y + W[8 + i] * z + W[12 + i]); };
      const faces = (q, a) => q.faces ? q.faces === a : true, big = l => [...l].sort((a, b) => b.h * b.w - a.h * a.w)[0], front = l => [...l].sort((a, b) => b.x1 - a.x1)[0], glass = p.glass;
      const bowl = front(glass.filter(q => q.is === 'part lamp')), lens = front(glass.filter(q => (q.is === 'lens' || q.is === 'part glass') && faces(q, 1))), small = glass.filter(q => q.is === 'part ruby').sort((a, b) => a.y - b.y);
      for (const d of p.lit) {
        if (d.level <= 0) continue; const c = HUE[d.light], mark = (q, x, shape, way, more = {}) => { const at = put(x + way * .9, q.y, q.z), to = eye.map((e, i) => e - at[i]), l = Math.hypot(...to), see = way * (to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2]) / l; if (see > .02) marks.push({ at, h: q.h * s, w: q.w * s, up, side, c, shape, round: q.is === 'lens' || q.is === 'part lamp' || Math.abs(q.h - q.w) < 1, level: d.level * clamp(see * 5), lean: [clamp((to[0] * side[0] + to[1] * side[1] + to[2] * side[2]) / l * .5, -.34, .34), clamp((to[0] * up[0] + to[1] * up[1] + to[2] * up[2]) / l * .5, -.3, .3)], ...more }); };
        if (d.kind === 'beam') { const q = bowl ?? lens; if (!q) continue; const x = q.rim ?? q.x1; lamps.push({ at: put(x, q.y, q.z), r: Math.max(q.h, 14) * s, dir, c: c.map(v => v * (d.bright ?? 1) * d.level), level: d.level }); mark(q, x, 0, 1); }
        else if (d.kind === 'laser') {
          const q = small.length ? small[Math.min(small.length - 1, d.light === 'ir' ? 1 : 0)] : lens && { ...lens, z: d.light === 'ir' ? -34 : -8, y: lens.y + (d.light === 'ir' ? 6 : -26), h: 9, w: 9 }; if (!q) continue; const at = put(q.x1 + 2, q.y, q.z); let far = 40;   // a photographed laser's small openings are known only by where they usually are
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
  const rgb = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 1.6);
  const NEON = ['#ff2a4d', '#2cc8ff', '#a56bff', '#2dffb5', '#ff9a1f'];
  /**
   * Draws one frame and copies it onto a canvas of the page.
   * v: { w, h, eye:[x,y], f, c:[x,y], z, t, hues, glow, acc, room, rain, dim, beat, coin, lamp, night, things:[{ model, s, yaw, pitch, roll, pos, apart, fade, gone }] }
   * A scene with a camera of its own gives cam: { at, right, up, ahead, az, near } instead of eye, fire: { at, c } for a blast that lights things, and
   * hall: { mirror, room, air }, which draw what the wet floor reflects, the hall itself, and what is in the air over the things. shot.js does.
   */
  function draw(cv, v) {
    const { w, h } = v, [cx, cy] = v.c ?? [0, 0], F = v.f ?? 1.75, cam = v.cam, eye = cam?.at ?? [(v.eye?.[0] ?? 0) * .16, -.12 + (v.eye?.[1] ?? 0) * .06, 0], asp = w / h, n = cam?.near ?? .05, f = cam ? 6000 : 60, A = (f + n) / (f - n), B = -2 * f * n / (f - n);
    const P = cam ? lens(cam, F / asp, F, cx, cy, A, B) : new Float32Array([F / asp, 0, 0, 0, 0, F, 0, 0, cx, cy, A, 1, -eye[0] * F / asp, -eye[1] * F, B, 0]), hues = (v.hues ?? NEON).flatMap(rgb), acc = rgb(v.acc ?? '#e3b34c');
    fit(w, h);
    const lights = u => { gl.uniform1f(u.uT, v.t ?? 0); gl.uniform1f(u.uZ, v.z ?? 0); gl.uniform1f(u.uBeat, v.beat ?? 0); gl.uniform1fv(u.uG, v.glow ?? [1, 1, 1, 1, 1]); gl.uniform3fv(u.uHue, hues); };
    let L = null; const poses = g => { const k = g.apart ?? 0, F0 = g.model.frame, F1 = g.model.apart ?? F0, mid = [0, 1].map(i => mix((F0[i] + F0[i + 2]) / 2, (F1[i] + F1[i + 2]) / 2, k)); return { k, size: mix(Math.hypot(F0[2] - F0[0], F0[3] - F0[1]), Math.hypot(F1[2] - F1[0], F1[3] - F1[1]), k) * g.s, W: place(g.mid ?? mid, g.s, g.yaw ?? 0, g.pitch ?? 0, g.roll ?? 0, g.pos) }; };
    if (!v.pick && v.things.some(g => g.model.parts.some(p => p.mesh.form))) {
      const g = v.things.map(g => [g, poses(g)]).sort((a, b) => b[1].size - a[1].size)[0], d = darkroom(), key = turned(KEY, v.cam?.az ?? 0), from = key.map((k, i) => g[0].pos[i] + k * 1e4); L = sun(g[0].pos, g[1].size * .53 + .02, key);   // from: where the light stands, far off; what faces away from it casts nothing
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.f); gl.viewport(0, 0, DARK, DARK); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(shade.p); const u = shade.u; gl.uniformMatrix4fv(u.uSL, false, L); gl.uniformMatrix4fv(u.uW, false, g[1].W); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      for (const p of g[0].model.parts) for (const q of p.mesh.teeth ? [p.mesh, p.mesh.teeth] : [p.mesh]) { if (q.gone || p.hide || p.inside && g[1].k < .02 || p.in < .9) continue; const m = p.move ?? [0, 0], away = g[1].k + (1 - p.in) * .55; const o = [p.off[0] + m[0] * away, p.off[1] + m[1] * away, p.side ?? 0]; gl.uniform3f(u.uOff, ...o); gl.bindVertexArray(q.vao); for (const s of q.turn ? [1] : [1, -1]) { gl.uniform1f(u.uSide, s); gl.drawElements(gl.TRIANGLES, shows(q, g[1].W, o, s, from), gl.UNSIGNED_INT, 0); } }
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
      gl.useProgram(solid.p); const u = solid.u; lights(u); lamplight(u, flip); gl.uniform1f(u.uNight, flip || only ? 0 : night); darkroom(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, dark.t); gl.uniform1i(u.uSh, 2); gl.uniform1f(u.uShade, L && !flip && !only ? 1 : 0); if (L) gl.uniformMatrix4fv(u.uSL, false, L); gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uAcc, acc); gl.uniform1i(u.uTone, 0); gl.uniform1i(u.uBump, 1); gl.uniform1f(u.uLamp, v.lamp ?? 1); gl.uniform2f(u.uRig, Math.cos(cam?.az ?? 0), Math.sin(cam?.az ?? 0)); gl.uniform3fv(u.uFire, v.fire?.at ?? [0, 0, 0]); gl.uniform3fv(u.uFireC, v.fire?.c ?? [0, 0, 0]); gl.uniformMatrix4fv(u.uP, false, P); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      for (const g of v.things) {
        const k = g.apart ?? 0, F0 = g.model.frame, F1 = g.model.apart ?? F0, mid = [0, 1].map(i => mix((F0[i] + F0[i + 2]) / 2, (F1[i] + F1[i + 2]) / 2, k)), W = place(g.mid ?? mid, g.s, g.yaw ?? 0, g.pitch ?? 0, g.roll ?? 0, g.pos); if (flip) for (let c = 0; c < 4; c++) W[c * 4 + 1] = (c === 3 ? 2 * FLOOR : 0) - W[c * 4 + 1];
        gl.uniformMatrix4fv(u.uW, false, W);
        for (const p of g.model.parts) for (const q of p.mesh.teeth ? [p.mesh, p.mesh.teeth] : [p.mesh]) {
          q.used = now; if (q.gone) continue;
          if (p.inside && k < .02 || p.hide) continue; const m = p.move ?? [0, 0], away = 1 - p.in, o = [p.off[0] + m[0] * (k + away * .55), p.off[1] + m[1] * (k + away * .55), p.side ?? 0];
          gl.uniform3f(u.uOff, ...o); gl.uniform1f(u.uFull, q.turn ? 0 : 1); gl.uniform1f(u.uArt, q.art); gl.uniform1f(u.uForm, q.form ?? 0); gl.uniform4fv(u.uHole, p.holes ?? NONE); gl.uniform1f(u.uSteel, q.steel); gl.uniform1f(u.uGold, p.gold > 0 ? 1 : 0); gl.uniform1f(u.uWave, p.gold * 1.25); gl.uniform1f(u.uHot, p.hot); gl.uniform1f(u.uFlash, p.flash); gl.uniform1f(u.uFade, only ? 1 : (g.fade ?? 1) * clamp(p.in * 3)); gl.uniform1f(u.uPick, only ? p.id : 0);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, q.tone); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, q.bump); gl.bindVertexArray(q.vao);
          for (const s of q.turn ? [1] : [1, -1]) { gl.uniform1f(u.uSide, s); const word = q.words?.side === s && !only ? q.words : null; gl.uniform1i(u.uWords, word ? word.n : 0); if (word) { gl.uniform4fv(u.uWord, word.at); gl.uniform2fv(u.uLine, word.line); gl.uniform4fv(u.uPic, word.pic); } if (flip && q.far) gl.drawElements(gl.TRIANGLES, q.far, gl.UNSIGNED_INT, q.n * 4); else gl.drawElements(gl.TRIANGLES, shows(q, W, o, s, eye), gl.UNSIGNED_INT, 0); }
        }
      } gl.bindVertexArray(null);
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
    if (v.things.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); things(false, h); shine(false, h); }
    v.hall?.air(set);
    if (cv) { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const x = cv.getContext('2d'); if (v.room === false) x.clearRect(0, 0, w, h); x.drawImage(glc, 0, glc.height - h, w, h, 0, 0, w, h); }
  }
  let coinFace = texture(new Uint8Array([0, 0, 0, 255]), 1, 1); const setCoin = c => { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); coinFace = t; };

  root.Show = { gl, glc, model, draw, place, setCoin, cache, ready, begin, program, turned, rgb, LIGHT, RAIN, NEON, FLOOR };
})(globalThis);
