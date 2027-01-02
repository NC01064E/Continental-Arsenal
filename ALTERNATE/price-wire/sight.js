// What one picture of the open country needs, and what it can do without. trail.js and flora.js ask here before they draw.
// Nothing in the first half of this file changes a picture: what is left out lies outside of it, and no shadow of it falls into it. Without this file everything is drawn, as before.
// Everything is worked out anew for every picture, from the same numbers that turn the country into that picture. So nothing can come late when the head is turned.
(function (root) {
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2, wrap = a => a - TAU * Math.round(a / TAU);
  /** The four sides of a picture as planes: the first three numbers look inward, and with the fourth they say how many feet a place lies inside. For the eye's picture and for the square in which the shadows are drawn. P: what turns places into the picture. */
  const sidesOf = P => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => { const q = [0, 1, 2, 3].map(k => P[k * 4 + 3] + x * P[k * 4] + y * P[k * 4 + 1]), n = Math.hypot(q[0], q[1], q[2]); return q.map(v => v / n); });
  /** Whether a ball can be in the picture. It may say yes too often (near a corner), and never no by mistake. */
  const sees = (sides, x, y, z, r) => { for (let k = 0; k < 4; k++) { const s = sides[k]; if (s[0] * x + s[1] * y + s[2] * z + s[3] < -r) return false; } return true; };
  /** Whether the shadow of a ball can fall into the picture, wherever it lands: the ball and all that lies behind it, seen from the sun. Only a side that it lies outside of, and that the shadow does not come nearer to, rules it out. */
  const throws = (sides, sun, x, y, z, r) => { for (let k = 0; k < 4; k++) { const s = sides[k]; if (s[0] * x + s[1] * y + s[2] * z + s[3] < -r && s[0] * sun[0] + s[1] * sun[1] + s[2] * sun[2] >= 0) return false; } return true; };
  /** The middle and the radius of a ball round all corners of a shape, three numbers each. */
  function ball(p) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { const k = i % 3, v = p[i]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; } const c = a.map((v, k) => (v + b[k]) / 2); let r = 0; for (let i = 0; i < p.length; i += 3) r = Math.max(r, (p[i] - c[0]) ** 2 + (p[i + 1] - c[1]) ** 2 + (p[i + 2] - c[2]) ** 2); return [...c, Math.sqrt(r)]; }

  /* ---------- the sand ---------- */
  /**
   * One ring of the ground, n squares to each side of its middle and a hole of `hole` squares in it (0: none), cut into wedges like a cake, and the corners of its triangles in that order. The eye stands within one square of the middle.
   * at(i, j): the number of a corner. Gives { index, parts: [{ from, n: where its triangles are; mid, half: the directions it lies in, seen from the eye, 0 straight along z }] }. half is 4 (all round) for what lies right under the eye.
   */
  function wedges(n, hole, at, cuts = 32) {
    const bands = hole ? [[0, 1e9, cuts]] : [[0, 6, 1], [6, 20, cuts >> 1], [20, 1e9, cuts]], bins = bands.map(b => Array.from({ length: b[2] }, () => ({ l: [], lo: 9, hi: -9 })));
    for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
      if (i >= -hole && i < hole && j >= -hole && j < hole) continue; const far = Math.hypot(i + .5, j + .5), b = bands.findIndex(q => far < q[1]), cut = bands[b][2], a = Math.atan2(i + .5, j + .5), k = Math.min(cut - 1, Math.floor((a / TAU + .5) * cut)), bin = bins[b][k];
      // the eye is up to one square beside the middle both ways, a corner .71 from the middle of its square, and toward the edge of a ring the corners move by up to one more square both ways
      const off = 1.4143 + .7072 + (Math.max(Math.abs(i), Math.abs(j)) + 1 > .78 * n ? 1.4143 : 0), wide = off < far ? Math.asin(off / far) : 4, d = a - ((k + .5) / cut - .5) * TAU; bin.lo = Math.min(bin.lo, d - wide); bin.hi = Math.max(bin.hi, d + wide);
      bin.l.push(...((i + j) & 1 ? [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)] : [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i + 1, j)]));
    }
    const index = [], parts = []; bins.forEach((band, b) => band.forEach((q, k) => { if (!q.l.length) return; const cut = bands[b][2], mid = ((k + .5) / cut - .5) * TAU; parts.push({ from: index.length, n: q.l.length, mid: wrap(mid + (q.lo + q.hi) / 2), half: cut === 1 ? 4 : (q.hi - q.lo) / 2 + .002 }); for (const v of q.l) index.push(v); })); return { index, parts };
  }
  /** Which directions a picture shows: { mid, half }, 0 straight along z. way: right, up, ahead; l: the lens, how long across and up, and where its middle is. Everything (half: 4) when it shows what is straight above or below. */
  function spread(way, [fx, fy, cx, cy]) {
    const rays = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => way.ahead.map((v, k) => v + way.right[k] * (x - cx) / fx + way.up[k] * (y - cy) / fy)), a0 = Math.atan2(rays[0][0] + rays[2][0], rays[0][2] + rays[2][2]); let lo = 9, hi = -9;
    for (const r of rays) { if (Math.hypot(r[0], r[2]) < 1e-3) return { mid: 0, half: 4 }; const a = wrap(Math.atan2(r[0], r[2]) - a0); lo = Math.min(lo, a); hi = Math.max(hi, a); }
    return hi - lo > 2.9 ? { mid: 0, half: 4 } : { mid: wrap(a0 + (lo + hi) / 2), half: (hi - lo) / 2 };
  }
  /** Of those wedges the ones in the picture, as few runs as possible: [[from, n], ...]. */
  function slices(parts, show) { const out = []; for (const q of parts) { if (Math.abs(wrap(q.mid - show.mid)) > q.half + show.half) continue; const l = out.at(-1); if (l && l[0] + l[1] === q.from) l[1] += q.n; else out.push([q.from, q.n]); } return out; }

  /* ---------- whoever has bones ---------- */
  /**
   * Sorts the triangles of a body by the bone that carries them, so that the part in the picture can be drawn without the rest, and finds balls round what each bone moves. The first `m.fine` corners stay in front. m: p places, b and w four bones and their shares, i triangles.
   * Gives { all: balls, runs: [{ from, n, balls }] }; a ball: bone, middle, radius, at rest. A corner never leaves the space between the balls of its bones.
   */
  function limbs(m) {
    if (m.limbs) return m.limbs; const { p, b, w, i } = m, n = p.length / 3, parts = [[0, m.fine ?? 0], [m.fine ?? 0, i.length]].filter(q => q[1] > q[0]), runs = [], most = new Uint8Array(n), B = 256, box = new Float64Array(B * 6), on = new Uint8Array(B), stamp = new Int32Array(n).fill(-1), was = i.slice(); let round = 0;
    for (let a = 0; a < n; a++) { let k = a * 4; for (let q = a * 4 + 1; q < a * 4 + 4; q++) if (w[q] > w[k]) k = q; most[a] = b[k]; }
    const into = a => { for (let q = a * 4; q < a * 4 + 4; q++) if (w[q]) { const k = b[q], o = k * 6; if (!on[k]) { on[k] = 1; box.fill(1e9, o, o + 3); box.fill(-1e9, o + 3, o + 6); } for (let e = 0; e < 3; e++) { const v = p[a * 3 + e]; if (v < box[o + e]) box[o + e] = v; if (v > box[o + e + 3]) box[o + e + 3] = v; } } };
    const balls = () => { const l = []; for (let k = 0; k < B; k++) if (on[k]) { const [x, y, z, X, Y, Z] = box.subarray(k * 6, k * 6 + 6); l.push([k, (x + X) / 2, (y + Y) / 2, (z + Z) / 2, Math.hypot(X - x, Y - y, Z - z) / 2]); } on.fill(0); return l; };
    for (const [from, to] of parts) {
      const at = new Int32Array(B + 1); for (let t = from; t < to; t += 3) at[most[i[t]] + 1] += 3; at[0] = from; for (let k = 0; k < B; k++) at[k + 1] += at[k]; const put = at.slice(); for (let t = from; t < to; t += 3) { const k = most[was[t]], o = put[k]; put[k] += 3; i[o] = was[t]; i[o + 1] = was[t + 1]; i[o + 2] = was[t + 2]; }
      for (let k = 0; k < B; k++) if (at[k + 1] > at[k]) { round++; for (let t = at[k]; t < at[k + 1]; t++) if (stamp[i[t]] !== round) { stamp[i[t]] = round; into(i[t]); } runs.push({ from: at[k], n: at[k + 1] - at[k], balls: balls() }); }
    }
    for (let a = 0; a < n; a++) into(a); return m.limbs = { all: balls(), runs };
  }
  /** Whether any of it can be in the picture, or throw a shadow into it (sun). bones: the body's row, twelve numbers a bone; at: x, y, z and the direction it stands in. */
  function shows(balls, bones, at, sides, sun = null, more = .15) {
    const s = Math.sin(at[3]), c = Math.cos(at[3]); for (const q of sides) { if (sun && q[0] * sun[0] + q[1] * sun[1] + q[2] * sun[2] < 0) continue; let out = true;
      for (const [k, x, y, z, r] of balls) { const o = k * 12, X = bones[o] * x + bones[o + 1] * y + bones[o + 2] * z + bones[o + 3], Y = bones[o + 4] * x + bones[o + 5] * y + bones[o + 6] * z + bones[o + 7], Z = bones[o + 8] * x + bones[o + 9] * y + bones[o + 10] * z + bones[o + 11]; if (q[0] * (at[0] + X * c + Z * s) + q[1] * (at[1] + Y) + q[2] * (at[2] - X * s + Z * c) + q[3] >= -r * 1.04 - more) { out = false; break; } } if (out) return false; }
    return true;
  }

  /* ---------- for one ride ---------- */
  /** T: gl, buffer, WID: how many points a row of bones has. */
  function house({ gl, buffer, WID }) {
    const S = { sidesOf, ball, limbs, view: null, light: null, show: null, sun: [0, 1, 0] }, three = [0, 1, 2].map(() => ({ b: buffer(new Float32Array(8 * 1024), gl.DYNAMIC_DRAW), size: 8 * 1024 })); let turn = 0, used = 0, D = new Float32Array(8 * 1024);
    /** A new picture begins. P, shM: what turns places into the picture and into the square of the shadows. */
    S.look = (P, shM, sun, eye, way, lens) => { S.view = sidesOf(P); S.light = sidesOf(shM); S.show = spread(way, lens); S.sun = sun; S.eye = eye; used = 0; turn = (turn + 1) % 3; };
    const near = (x, y, z) => .05 + 6e-4 * (Math.abs(x - S.eye[0]) + Math.abs(z - S.eye[2]));      // the chip counts with seven digits
    /** In the picture, or able to throw a shadow into it that is also in the square of the shadows. The edge of a shadow is read a few points wide. */
    S.seen = (x, y, z, r) => sees(S.view, x, y, z, r + near(x, y, z)); S.dark = (x, y, z, r) => sees(S.light, x, y, z, r + .6) && throws(S.view, S.sun, x, y, z, r + .6 + near(x, y, z));
    /** Writes what is drawn many times one behind the other. open() begins a list, lay() adds one of so many numbers, and the list tells where it begins and how many it has. */
    S.open = (each = 8) => ({ at: used, n: 0, each }); S.lay = (l, a) => { if (used + l.each > D.length) { const d = new Float32Array(D.length * 2); d.set(D); D = d; } for (let k = 0; k < l.each; k++) D[used + k] = a[k]; used += l.each; l.n++; };
    /** All lists to the chip, once a picture, before anything is drawn. Three places take turns, so that the chip is never still reading the one that is written. */
    S.send = () => { const q = three[turn]; gl.bindBuffer(gl.ARRAY_BUFFER, q.b); if (used > q.size) { q.size = D.length; gl.bufferData(gl.ARRAY_BUFFER, D, gl.DYNAMIC_DRAW); } else if (used) gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, used); };
    /** The shape that is on takes its places from that list. */
    S.take = l => { gl.bindBuffer(gl.ARRAY_BUFFER, three[turn].b); const e = l.each * 4; gl.vertexAttribPointer(6, Math.min(4, l.each), gl.FLOAT, false, e, l.at * 4); if (l.each > 4) gl.vertexAttribPointer(7, 4, gl.FLOAT, false, e, l.at * 4 + 16); };
    /** One ball per thing: o has x, y, z, the direction and the size; b: its ball at size 1; more: how far the wind carries it. */
    let X = 0, Y = 0, Z = 0, R = 0; const where = (o, b) => { const s = Math.sin(o[3]), c = Math.cos(o[3]), k = o[4]; X = o[0] + (b[0] * c + b[2] * s) * k; Y = o[1] + b[1] * k; Z = o[2] + (b[2] * c - b[0] * s) * k; R = b[3] * k; };      // into X, Y, Z and R: thousands of them in every picture, and each short list would be one more to clear away
    /** The things of one shape: what of them is in the picture, and what throws a shadow. */
    S.things = s => { const see = S.open(), l = s.list, n = Math.min(l.length, s.count ?? 0); for (let i = 0; i < n; i++) { const o = l[i]; where(o, s.ball); if (S.seen(X, Y, Z, R + s.sway * o[4])) S.lay(see, o); } const dark = S.open(), m = Math.min(n, s.close ?? 0); for (let i = 0; i < m; i++) { const o = l[i]; where(o, s.ball); if (S.dark(X, Y, Z, R + s.sway * o[4])) S.lay(dark, o); } s.see = see; s.dark = dark; };
    /** Plants of one shape and one fineness, [from, to] of its list, near ones first. span: the distances between which it comes and goes; null: for the shadow. sway: how far the wind carries them; pixel: how wide a point of the picture is, a foot away. */
    S.plants = (list, from, to, b, span, sway, pixel) => { const l = S.open(); for (let i = from; i < to; i++) { const o = list[i]; if (span) { const h = Math.hypot(o[0] - S.eye[0], o[2] - S.eye[2]), lo = o[1] + Math.min(8, (b[1] - b[3]) * o[4]) - S.eye[1], hi = o[1] + Math.min(8, (b[1] + b[3]) * o[4]) - S.eye[1]; if (Math.hypot(h, Math.max(Math.abs(lo), Math.abs(hi))) <= span[0] || Math.hypot(h, lo > 0 ? lo : hi < 0 ? hi : 0) >= span[3]) continue; } where(o, b); const far = pixel * (Math.abs(X - S.eye[0]) + Math.abs(Z - S.eye[2]) + 30); if ((span ? S.seen : S.dark)(X, Y, Z, R + sway * 1.4 + .6 * far)) S.lay(l, o); } return l; };

    /** Whoever throws a shadow into the picture goes to the front of each list, and how many that are is kept. */
    S.first = (meshes, bones) => { for (const m of Object.values(meshes)) { if (!m.see || !m.list.length) { m.casts = m.list.length; continue; } const dark = m.list.map(l => { const row = bones.subarray(l[4] * WID * 4); return shows(m.see.all, row, l, S.view, S.sun, .8) && shows(m.see.all, row, l, S.light, null, .6); }); m.casts = dark.filter(Boolean).length; m.list.splice(0, m.list.length, ...m.list.filter((_, i) => dark[i]), ...m.list.filter((_, i) => !dark[i])); } };
    /** For the shadow: the same bodies, each list only as long as it has to be. */
    S.casters = meshes => Object.values(meshes).filter(m => m.casts).map(m => { const list = m.list.slice(0, m.casts); return { ...m, list, light: m.light && { ...m.light, list } }; });
    let begins = 0; const body = (m, i) => { begins = i; gl.bindBuffer(gl.ARRAY_BUFFER, m.at); for (let k = 0; k < 3; k++) gl.vertexAttribPointer(6 + k, 4, gl.FLOAT, false, 48, i * 48 + k * 16); };
    /** Draws of each body of a mesh the parts that are in the picture; those that are whole in it together. Gives how many triangles. */
    S.bodies = (m, bones) => {
      if (!m.list.length) return 0; begins = 0; gl.bindVertexArray(m.v); let n = 0; const each = m.n / 3, size = m.type === gl.UNSIGNED_INT ? 4 : 2, go = (from, corners, i, many) => { body(m, i); gl.drawElementsInstanced(gl.TRIANGLES, corners, m.type, from * size, many); n += corners / 3 * many; };
      let first = 0, many = 0; const whole = () => { if (many) go(0, m.n, first, many); many = 0; }; m.list.forEach((l, i) => { const row = bones.subarray(l[4] * WID * 4); if (m.see && !shows(m.see.all, row, l, S.view)) return whole();
        const runs = []; if (m.see && each > 2500) for (const q of m.see.runs) { if (!shows(q.balls, row, l, S.view)) continue; const e = runs.at(-1); if (e && q.from - e[0] - e[1] < 900) e[1] = q.from + q.n - e[0]; else runs.push([q.from, q.n]); } else runs.push([0, m.n]);
        if (runs.length === 1 && runs[0][1] === m.n) { if (!many) first = i; many++; return; } whole(); for (const [from, c] of runs) go(from, c, i, 1); }); whole(); if (begins) body(m, 0); /* the shape keeps where its list begins, and the shadow of the next picture reads the list from the front */ return n;
    };
    /** The mane of a horse throws a shadow into the picture when the horse does. */
    S.hair = (m, h, bones, r) => !m?.see || (shows(m.see.all, bones.subarray(r * WID * 4), [h.x, h.y, h.z, h.yaw], S.view, S.sun, 1.6) && shows(m.see.all, bones.subarray(r * WID * 4), [h.x, h.y, h.z, h.yaw], S.light, null, 1.6));
    return S;
  }

  const Sight = { sidesOf, sees, throws, ball, wedges, spread, slices, limbs, shows, house, clamp };
  if (typeof module === 'object') module.exports = Sight; root.Sight = Sight;
})(globalThis);
