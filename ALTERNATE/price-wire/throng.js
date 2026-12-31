// Draws the crowd of crowd.js. Everybody dances one of a few dances, which bodies.js danced once at the start and which lie in a picture of numbers from then on; the graphics chip bends each of them by it. So two hundred dancers cost a handful of calls and no work on the page's side beyond saying who stands where.
//   Throng.fetch()             brings the shapes and pictures of lib/crowd, once; they go again with free()
//   Throng.open({ crowd, small })   one contract's crowd, or null
//   Throng.draw(it, s, how)    s: from the stage, as for Fx.draw. how: 'color', 'depth' (only depth, plainer) or 'far' (a mirrored picture)
(root => {
  'use strict';
  const node = typeof module === 'object' && module.exports, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const BARE = 21, FOLDS = 12, BONES = BARE + 2 * FOLDS, STEPS = 8, HERE = root.document?.currentScript?.src ?? '';

  /* ---------- unpacking ---------- */
  /** What zlib packed (raw deflate), unpacked again. size: how long it will be. */
  function inflate(src, size) {
    const out = new Uint8Array(size), LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    let at = 0, hold = 0, have = 0, o = 0; const bits = n => { while (have < n) { hold |= src[at++] << have; have += 8; } const v = hold & (1 << n) - 1; hold >>>= n; have -= n; return v; };
    const tree = l => { const count = new Uint16Array(16), first = new Uint16Array(16), sym = new Uint16Array(l.length); for (const n of l) count[n]++; count[0] = 0; for (let i = 1; i < 16; i++) first[i] = first[i - 1] + count[i - 1]; const next = first.slice(); l.forEach((n, i) => { if (n) sym[next[n]++] = i; }); return { count, sym }; };
    const read = t => { let code = 0, first = 0, i = 0; for (let n = 1; n < 16; n++) { code |= bits(1); const c = t.count[n]; if (code - first < c) return t.sym[i + code - first]; i += c; first = first + c << 1; code <<= 1; } throw new Error('the crowd did not arrive whole'); };
    let fixed = null; for (let last = 0; !last;) {
      last = bits(1); const kind = bits(2); if (kind === 0) { hold = have = 0; const n = src[at] | src[at + 1] << 8; at += 4; out.set(src.subarray(at, at + n), o); at += n; o += n; continue; } let lit, far;
      if (kind === 1) { fixed ??= [tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)), tree(Array(30).fill(5))]; [lit, far] = fixed; } else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = Array(19).fill(0); for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const t = tree(cl), l = []; while (l.length < nl + nd) { const s = read(t); if (s < 16) l.push(s); else { const [v, n] = s === 16 ? [l[l.length - 1], 3 + bits(2)] : s === 17 ? [0, 3 + bits(3)] : [0, 11 + bits(7)]; for (let i = 0; i < n; i++) l.push(v); } } lit = tree(l.slice(0, nl)); far = tree(l.slice(nl)); }
      for (;;) { const s = read(lit); if (s < 256) out[o++] = s; else if (s === 256) break; else { const n = LB[s - 257] + bits(LE[s - 257]), q = read(far), back = DB[q] + bits(DE[q]); for (let i = 0; i < n; i++, o++) out[o] = out[o - back]; } }
    }
    return out;
  }
  /** One person's corners (24 bytes each) and triangles, from the file. */
  function unpack(q) { const many = q.t.reduce((a, b) => a + b, 0) * 3, raw = Uint8Array.from(atob(q.d), c => c.charCodeAt(0)), flat = inflate(raw, q.n * 24 + many * 2), verts = new Uint8Array(q.n * 24), index = new Uint16Array(many); for (let k = 0; k < 24; k++) { let v = 0; for (let i = 0; i < q.n; i++) verts[i * 24 + k] = v = v + flat[k * q.n + i] & 255; } let v = 0; for (let i = 0, o = q.n * 24; i < many; i++) index[i] = v = v + (flat[o + i] | flat[o + many + i] << 8) & 65535; if (q.kind === 'robe') hung(verts, q.n); return { verts, index }; }
  /** The long skirt of a robe below the knee: it was tied to the shins, and goes over to the bones of hems() here, from the one in front to the one behind. */
  function hung(verts, n) { const d = new DataView(verts.buffer); for (let i = 0; i < n; i++) { const o = i * 24; if ((d.getInt16(o + 6, true) & 255) !== 1) continue; const x = d.getInt16(o, true), z = d.getInt16(o + 4, true) + 200, k = Math.round((1 + z / Math.max(1, Math.hypot(x, z))) / 2 * (FOLDS - 1)); for (let j = 16; j < 19; j++) { const leg = verts[o + j] === 14 ? 0 : verts[o + j] === 17 ? 1 : -1; if (leg >= 0) verts[o + j] = BARE + leg * FOLDS + k; } } }

  /* ---------- the dances ---------- */
  /** What bodies.js does for each of crowd.js's loops. dance: which of its five; act: anything else it can do. */
  const DOES = { bounce: { act: 'dance', dance: 0 }, sway: { act: 'dance', dance: 3 }, step: { act: 'dance', dance: 2 }, arms: { act: 'dance', dance: 1 }, twist: { act: 'dance', dance: 4 }, nod: { act: 'dance', dance: 4 }, talk: { act: 'talk' }, drink: { act: 'drink' }, stand: {}, wade: { act: 'talk' }, sit: { act: 'sit', seat: { up: 1.62 } }, rail: { act: 'talk', crouch: .06 }, start: { once: true, crouch: .55 }, cower: { act: 'cower' } };
  /** What the cloth of a long robe does below each knee, as FOLDS bones a leg from the back (0) to the front. Cloth hangs straight down from the knee; only where the shin leans against it does it go along: behind when a knee is bent, in front when a foot is put forward. Before and behind can only part as far as the hem is wide, and none of it goes through the floor. all, o: one row of bones; the last ones are filled in. */
  const PART = .55, LONG = 1.05, DEEP = .42, bend = v => { const k = clamp((Math.abs(v) - .28) / .20); return k * k * (3 - 2 * k); }; /* it was sewn for somebody who stands, whose one shin leans back by .27: up to there nothing changes */
  function hems(all, o, J) {
    for (const leg of [0, 1]) {
      const b = o + (leg ? 17 : 14) * 12, j = J[leg ? 17 : 14], R = [0, 1, 2].map(r => [all[b + r * 4], all[b + r * 4 + 1], all[b + r * 4 + 2]]), knee = R.map((v, r) => v[0] * j[0] + v[1] * j[1] + v[2] * j[2] + all[b + r * 4 + 3]);
      const d = [-R[0][1], -R[1][1], -R[2][1]], out = Math.sign(j[0]) || 1, bz = bend(d[2]), bx = bend(d[0]), low = -Math.max(.02, knee[1] - .06) / LONG;
      for (let k = 0; k < FOLDS; k++) {
        const front = k / (FOLDS - 1), away = d[2] < 0 ? front : 1 - front, wz = d[2] * (1 - bz * away * Math.min(1, PART / Math.max(1e-6, Math.abs(d[2])))), wx = d[0] * out < 0 ? d[0] * (1 - bx * Math.min(1, PART / Math.max(1e-6, Math.abs(d[0])))) : d[0];
        /* as far toward hanging as the floor lets it */ let t = 1, e = d; const at = t => { const x = d[0] + (wx - d[0]) * t, z = d[2] + (wz - d[2]) * t, s = Math.min(1, x * x + z * z); return [x, (d[1] > 0 && t < 1 ? 1 : -1) * Math.sqrt(1 - s), z]; };
        if (at(1)[1] < low) { let a = 0, c = 1; for (let i = 0; i < 12; i++) { t = (a + c) / 2; if (at(t)[1] < low) c = t; else a = t; } t = a; } if (t > 0) e = at(t);
        /* the shortest turn from the shin's way to the cloth's */ const v = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], c = d[0] * e[0] + d[1] * e[1] + d[2] * e[2], h = 1 / Math.max(.05, 1 + c), Q = [[1 - h * (v[1] * v[1] + v[2] * v[2]), h * v[0] * v[1] - v[2], h * v[0] * v[2] + v[1]], [h * v[0] * v[1] + v[2], 1 - h * (v[0] * v[0] + v[2] * v[2]), h * v[1] * v[2] - v[0]], [h * v[0] * v[2] - v[1], h * v[1] * v[2] + v[0], 1 - h * (v[0] * v[0] + v[1] * v[1])]];
        const to = o + (BARE + leg * FOLDS + k) * 12, M = [0, 1, 2].map(r => [0, 1, 2].map(q => Q[r][0] * R[0][q] + Q[r][1] * R[1][q] + Q[r][2] * R[2][q])), deep = (front * 2 - 1) * DEEP, under = knee[1] + M[1][2] * deep + Math.min(0, -M[1][1] * LONG), lift = Math.max(0, .04 - under) /* whoever kneels has it between the knee and the floor */; for (let r = 0; r < 3; r++) { const m = M[r]; all[to + r * 4] = m[0]; all[to + r * 4 + 1] = m[1]; all[to + r * 4 + 2] = m[2]; all[to + r * 4 + 3] = knee[r] + (r === 1 ? lift : 0) - m[0] * j[0] - m[1] * j[1] - m[2] * j[2]; }
      }
    }
  }
  /** Every loop once, for a man and a woman, bone by bone: rows of 21 bones and the hems, of three times four numbers. rows: { name: [first, how many] }. The last beat of each goes over into its first, so that nobody ever jerks. */
  function* record(Bodies, { LOOPS, BPM }) {
    const names = Object.keys(LOOPS), rows = {}; const hand = new Float32Array(6); let n = 0; for (const k of names) { rows[k] = [n, LOOPS[k] * STEPS]; n += LOOPS[k] * STEPS; } const all = new Float32Array(n * 2 * BONES * 12), dt = 60 / BPM / STEPS, W = BONES * 12;
    for (const sex of [0, 1]) for (const k of names) {
      const { act = null, dance = 0, seat, once, crouch = 0 } = DOES[k], [at, m] = rows[k], look = { ...Bodies.look('guest', () => .5), build: sex ? 'woman' : 'lean', gown: false, gun: 'none', dance, seed: 0, age: .5, cover: 'none', suit: [.1, .1, .1] }, a = Bodies.make(look), o = (sex * n + at) * W, run = once ? 0 : 24, over = once ? 0 : STEPS, tail = new Float32Array(over * W); { const K = a.K, J = K.J[12], D = K.dir.R; for (let i = 0; i < 3; i++) hand[sex * 3 + i] = J[i] + (D.f[i] * .30 + D.palm[i] * .15) * K.size; } /* where a glass sits in the right hand */
      const go = i => { const beat = i / STEPS, t = once ? clamp(1 - Math.max(0, (i / m - .55) / .45)) * clamp(i / 3) : 1; for (let q = 0; q < 2; q++) Bodies.move(a, { at: [0, 0, 0], face: 0, vel: [0, 0], crouch: once ? crouch * t : crouch, aim: 0, lean: 0, act, seat, since: 9 + i * dt, beat: beat + q * .5 / STEPS, look: null }, dt / 2, () => 0); };
      for (let i = -run; i < m + over; i++) { go(i); if (i >= 0 && i < m) { all.set(a.bones, o + i * W); hems(all, o + i * W, a.K.J); } else if (i >= m) { tail.set(a.bones, (i - m) * W); hems(tail, (i - m) * W, a.K.J); } }
      /* what came after the end is laid over the beginning: there they are the same moment of the music */ for (let i = 0; i < over; i++) { const w = 1 - (i + .5) / over, s = w * w * (3 - 2 * w); for (let q = 0; q < W; q++) all[o + i * W + q] = mix(all[o + i * W + q], tail[i * W + q], s); } yield;
    }
    return { all, rows, n, hand };
  }

  /* ---------- who looks how ---------- */
  /** Cloth: dark for the most part, as in any club, with a few who mean to be seen. [r, g, b, shine]. What they wear in the baths is cut and coloured for it. */
  const TOPS = [[.030, .030, .034, .3], [.022, .022, .026, .8], [.40, .39, .37, .2], [.14, .018, .026, .5], [.018, .045, .090, .4], [.055, .020, .075, .7], [.24, .16, .075, .9], [.045, .075, .062, .3], [.32, .055, .030, .4], [.10, .10, .11, .6], [.26, .24, .26, 1.0], [.012, .070, .072, .8]], LOWS = [[.018, .018, .022, .3], [.026, .032, .050, .2], [.050, .058, .080, .2], [.016, .015, .016, .9], [.075, .062, .048, .2], [.035, .034, .036, .5]], SWIM = [[.02, .05, .11, .5], [.16, .02, .03, .5], [.02, .02, .022, .5], [.04, .13, .10, .5], [.28, .17, .03, .5], [.11, .03, .09, .5]], ROBES = [[.52, .47, .39, 0], [.44, .43, .42, 0], [.10, .20, .19, 0]], HAIRS = [[.030, .020, .014], [.055, .034, .020], [.13, .080, .042], [.26, .17, .085], [.045, .040, .038], [.15, .048, .024], [.30, .28, .26]];
  const KIND = { club: [], swim: [], robe: [] };
  /** Which of the people in the file somebody is, and the colors of their own: always the same for the same number. */
  function dressed(p, list) { const many = (list.by ??= list.reduce((o, q, i) => { ((o[q.kind] ??= [[], []])[q.sex]).push(i); return o; }, {}))[p.wear] ?? list.by.club, l = many[p.woman ? 1 : 0], n = p.look, of = (a, k) => a[Math.floor(n / k) % a.length], who = l[n % l.length], top = p.wear === 'swim' ? of(SWIM, 7) : p.wear === 'robe' ? of(ROBES, 7) : of(TOPS, 7), low = p.wear === 'swim' ? of(SWIM, 7) : of(LOWS, 53), k = .82 + (n >> 5 & 31) / 31 * .4, dark = list[who].dark ?? 0; return { who, top: [top[0] * k, top[1] * k, top[2] * k, top[3]], low: [...low], hair: of(dark ? HAIRS.slice(0, 2) : HAIRS, 331), skin: .90 + (n >> 9 & 15) / 15 * .18, size: p.size / (p.woman ? .925 : .985), flip: n >> 3 & 1 }; }

  const LODS = 4, STRIDE = 24 /* numbers for each of them */, FEET = { big: [10, 17, 34], small: [5, 9, 22] } /* how far off each fineness goes */, MOST = { big: [6, 16], small: [1, 4] } /* and how many of the two finest there are at once */;
  /** Which half of a place in two halves these eyes see: [the near one, the far one]. */
  const halves = (h, eye) => !h ? [true, true] : eye[2] < h.z ? [true, false] : eye[1] > h.y || Math.abs(eye[0]) < h.x ? [false, true] : [true, true];
  /** Who is drawn how, this time: sorts everybody in view into the nearest, the middle and the far ones, by person. planes: only those in front of all of them, each [a, b, c, d]. Gives a list of { who, lod, n, from } and fills `to`. */
  function sorted(it, eye, planes, beat, how, to) {
    const { crowd, file, rows } = it, [Z, A, B] = FEET[it.small ? 'small' : 'big'], [M0, M1] = MOST[it.small ? 'small' : 'big'], bins = it.bins; for (const b of bins) b.length = 0; let near = 0; const l = [], h = it.map?.throng?.halves, seen = halves(h, eye);
    for (const p of crowd.list) { if (p.gone || h && !seen[p.at[2] < h.z ? 0 : 1]) continue; const x = p.at[0], y = p.at[1] + 3, z = p.at[2]; let out = false; for (const q of planes) if (q[0] * x + q[1] * y + q[2] * z + q[3] < -3.6) { out = true; break; } if (out) continue; const far = Math.hypot(x - eye[0], (y - eye[1]) * .8, z - eye[2]); if (far > (how === 'depth' ? 70 : 190)) continue; l.push([p, far]); }
    if (how === 'color') l.sort((a, b) => a[1] - b[1]); for (const [p, far] of l) { const d = p.dress ??= dressed(p, file), lod = how === 'far' ? 3 : how === 'depth' ? far < A ? 2 : 3 : far < A && near < M1 ? (near++, far < Z && near <= M0 ? 0 : 1) : far < B ? 2 : 3; bins[d.who * LODS + lod].push(p); }
    const out = []; let n = 0; bins.forEach((b, i) => { if (!b.length) return; const from = n; for (const p of b) {
      const d = p.dress, o = n++ * STRIDE, { loop, at } = crowd.phase(p, beat), [r0, m] = rows.rows[loop], f = at * m, i0 = Math.floor(f) % m, i1 = loop === 'start' ? Math.min(m - 1, i0 + 1) : (i0 + 1) % m, sex = file[d.who].sex * rows.n; if (p.loop !== loop) { p.was = p.loop ?? loop; p.loop = loop; p.turned = crowd.t; } const since = clamp((crowd.t - p.turned) / .28), [q0, qm] = rows.rows[p.was], back = since < 1 ? q0 + Math.floor(((beat - p.late + p.round) / (qm / STEPS) % 1 + 1) % 1 * qm) % qm : 0;
      to[o] = p.at[0]; to[o + 1] = p.at[1] + (p.lift ?? 0); to[o + 2] = p.at[2]; to[o + 3] = d.size; to[o + 4] = Math.cos(p.face); to[o + 5] = Math.sin(p.face); to[o + 6] = d.flip ? -1 : 1; to[o + 7] = d.who; to[o + 8] = sex + r0 + i0; to[o + 9] = sex + r0 + i1; to[o + 10] = f - Math.floor(f); to[o + 11] = since < 1 ? sex + back : -1; to[o + 12] = d.top[0]; to[o + 13] = d.top[1]; to[o + 14] = d.top[2]; to[o + 15] = d.top[3]; to[o + 16] = d.low[0]; to[o + 17] = d.low[1]; to[o + 18] = d.low[2]; to[o + 19] = d.skin; to[o + 20] = d.hair[0]; to[o + 21] = d.hair[1]; to[o + 22] = d.hair[2]; to[o + 23] = since;
    } out.push({ who: Math.floor(i / LODS), lod: i % LODS, n: b.length, from }); }); return { calls: out, n };
  }

  const core = { BARE, FOLDS, inflate, unpack, record, dressed, sorted, halves, DOES, STEPS, STRIDE, BONES, FEET, MOST, LODS };
  if (node) module.exports = core; const Show = root.Show; if (!Show?.gl) { root.Throng = core; return; }

  /* ---------- on the graphics chip ---------- */
  const { gl } = Show, UB = 13, UP = 14; /* the two units that are free for others */
  const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision mediump sampler2DArray;
`, VS = plain => HEAD + `layout(location=0)in vec4 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;layout(location=3)in uvec3 aB;layout(location=4)in vec3 aW;
layout(location=5)in vec4 iAt;layout(location=6)in vec4 iTurn;layout(location=7)in vec4 iStep;layout(location=8)in vec4 iTop;layout(location=9)in vec4 iLow;layout(location=10)in vec4 iHair;
uniform mat4 uP;uniform sampler2D uBones;out vec3 vP,vN,vR;out vec2 vU;flat out vec4 vTop,vLow;flat out vec3 vHair;flat out float vMat,vWho;
vec4 row(int b,int k,int r){return texelFetch(uBones,ivec2(b*3+k,r),0);}
vec4 bone(int b,int k){ivec3 r=ivec3(iStep.xyw);vec4 a=mix(row(b,k,r.x),row(b,k,r.y),iStep.z);${plain ? '' : 'if(r.z>=0)a=mix(row(b,k,r.z),a,iHair.w);'}return a;}
void main(){vec4 p=vec4(aP.xyz*${(1 / 4800).toFixed(9)}*32767.,1.);ivec3 b=ivec3(aB);vec4 x,y,z;
${plain ? 'x=bone(b.x,0);y=bone(b.x,1);z=bone(b.x,2);' : 'x=bone(b.x,0)*aW.x+bone(b.y,0)*aW.y+bone(b.z,0)*aW.z;y=bone(b.x,1)*aW.x+bone(b.y,1)*aW.y+bone(b.z,1)*aW.z;z=bone(b.x,2)*aW.x+bone(b.y,2)*aW.y+bone(b.z,2)*aW.z;'}
vec3 N=aN;${plain ? '/* a face with few corners left is lit like the round head it is on, or single corners make light and dark patches */float hm=aP.w*32767.;if(b.x==4&&mod(hm+.5,256.)<1.){vec3 e=(p.xyz-vec3(0.,hm>255.?5.10:5.44,.04))/vec3(.30,.42,.36);N=normalize(mix(aN,normalize(e/vec3(.30,.42,.36)),.50));}' : ''}
vec3 q=vec3(dot(x,p),dot(y,p),dot(z,p))*iAt.w,n=vec3(dot(x.xyz,N),dot(y.xyz,N),dot(z.xyz,N));q.x*=iTurn.z;n.x*=iTurn.z;
float c=iTurn.x,s=iTurn.y;vP=iAt.xyz+vec3(q.x*c+q.z*s,q.y,q.z*c-q.x*s);vN=vec3(n.x*c+n.z*s,n.y,n.z*c-n.x*s);vR=aP.xyz*${(32767 / 400).toFixed(6)};vU=aU;vTop=iTop;vLow=iLow;vHair=iHair.rgb;vMat=aP.w*32767.;vWho=iTurn.w;gl_Position=uP*vec4(vP,1.);}`;
  const FS = glsl => HEAD + glsl + `
in vec3 vP,vN,vR;in vec2 vU;flat in vec4 vTop,vLow;flat in vec3 vHair;flat in float vMat,vWho;uniform sampler2DArray uPics;uniform float uPlain;out vec4 o;
${root.Night?.SHOWROUND ?? 'vec3 show(vec3 p,vec3 n){return vec3(0.);}'}
vec3 nrm(vec3 v){return v*inversesqrt(max(dot(v,v),1e-12));}
void main(){
  int m=int(mod(vMat,256.)+.5);vec4 t=texture(uPics,vec3(vU,vWho));float cover=1.;if(m==4||m==6){float cut=m==4?.42:.19,w=max(fwidth(t.a),.02);cover=uPlain>.5?clamp((t.a-cut)/w+.5,0.,1.):m==4?smoothstep(.12,.80,t.a+(fract(sin(floor(vU.x*700.)*12.99)*43758.5)-.5)*.35*(1.-t.a)):.85*smoothstep(.06,.42,t.a);if(cover<=(uPlain>.5?.5:.03))discard;}/* a brow is a few fine hairs: from a few feet off no point of it is even half covered */
  float slope=max(fwidth(t.a),.02);vec3 tuft=vR*vec3(7.3,8.1,7.3),far2=fwidth(tuft);vec3 a=t.rgb*t.rgb,n=nrm(vN),v=nrm(uEye-vP);if(dot(n,v)<0.&&m!=5)n=mix(n,-n,m==1||m==4?1.:0.);float r=.55,sheen=0.,skin=0.,wet=0.;
  if(m==4){a=t.rgb*vHair*1.5;r=.34;}else if(m==6)a=t.rgb*vHair*.8+.012;else if(m==5){r=.06;a*=.62;}
  else if(m==0&&(t.a<.63||t.a>.88||vR.y>9.)){/* skin, and swimwear or a dress painted on it: the fourth channel is a slope from cloth to skin, and the edge is where it is steepest. Read as a code there, it ran through the second cloth and the shoe, which made a line in two colors along every edge */float on=clamp((.625-t.a)/slope+.5,0.,1.);a=mix(a*vLow.a,a*vTop.rgb*1.75,on);r=mix(.42,mix(.78,.26,vTop.a),on);sheen=.5*on;skin=1.-on;}
  else if(t.a<.38&&vTop.a<.004){/* terry: loops in little tufts, as soft to the light as cloth gets */float s=sin(tuft.x*2.1+sin(tuft.y*1.7)*1.6)*sin(tuft.y*2.3+sin(tuft.z*1.9+tuft.x)*1.5)*sin(tuft.z*2.2+sin(tuft.x*1.3+tuft.y)*1.7),k=smoothstep(.80,.30,max(far2.x,max(far2.y,far2.z)));/* gone before a tuft is as small as a point of the picture, also on a lap one looks along */a=a*vTop.rgb*1.75*(1.+.34*k*s);r=.95;sheen=.9;}
  else if(t.a<.38){a=a*vTop.rgb*1.75;r=mix(.78,.26,vTop.a);sheen=.5;}else if(t.a<.63){a=a*vLow.rgb*1.75;r=.62;sheen=.35;}else if(t.a<.88){a=a*vec3(.05,.046,.044);r=.30;}
  else{a*=vLow.a;skin=1.;r=.42;}
  /* the light of the place as it is there, more of it from where most comes from; then gun lights and shots, and the show over the floor */
  vec3 w=side(vP);float k=clamp(length(w),0.,.92),d=dot(n,w);vec3 c=air(vP),dif=c*max(.20,1.-k*.55+d*.95)*(.74+.26*n.y),spe=vec3(0.),f0=vec3(m==5?.05:.04);
  float low=smoothstep(-.4,3.2,vP.y-uFeet(vP.y));dif*=mix(.55,1.,low);
  dif+=show(vP,n)*mix(1.,.8,skin);vec3 q=vec3(0.);extra(vP,n,v,r*r,f0,dif,q);
  vec3 h=nrm(nrm(w+vec3(0.,.25,0.))+v);float g=pow(max(dot(n,h),0.),mix(90.,9.,r))*mix(1.6,.18,r);if(m==4){float th=dot(nrm(vec3(n.x*.25,-1.,n.z*.25)),h);g=.42*pow(max(1.-th*th,0.),16.)*max(dot(n,h),0.);}float e=pow(1.-max(dot(n,v),0.),4.),silk=sheen>.4?vTop.a:0.;
  /* cloth has a soft edge of its own color and next to no shine, unless it is satin; skin a little of both; hair a streak */
  vec3 rim=sheen>0.?a*1.6+.02:skin>.5?vec3(.07,.05,.045):vec3(.05);float strand=m==4?smoothstep(.10,.55,fract(sin(floor(vU.x*420.)*12.99)*43758.5)*.6+t.g*.6):1.,hard=sheen>0.?.02+.20*silk*silk:skin>.5?.10:m==5?.9:.16*strand;
  spe=c*(g*hard*k+e*rim*.55)+show(vP,nrm(reflect(-v,n)*.7+n*.5))*(m==4?.022*strand:m==5?.10:skin>.5?.014:.006+.11*silk*silk);spe+=q;
  if(skin>.5)dif*=mix(vec3(1.),vec3(1.10,.96,.90),e+.35*(1.-abs(d)));
  o=vec4(haze(a*dif+spe,vP),uPlain>.5?1.:cover);}`;
  const DARK = HEAD + 'in vec2 vU;flat in float vMat,vWho;uniform sampler2DArray uPics;void main(){int m=int(mod(vMat,256.)+.5);if(m==4&&texture(uPics,vec3(vU,vWho)).a<.4)discard;}';
  /** The soft dark patch where somebody's feet take the light from the floor. */
  const PATCH = [HEAD + 'layout(location=5)in vec4 iAt;uniform mat4 uP;out vec2 vQ;void main(){int k=gl_VertexID;vec2 q=vec2((k==1||k==2||k==4)?1.:-1.,(k>1&&k!=3)?1.:-1.);vQ=q;gl_Position=uP*vec4(iAt.x+q.x*1.55,iAt.y+.035,iAt.z+q.y*1.55,1.);}', HEAD + 'in vec2 vQ;out vec4 o;void main(){float r=dot(vQ,vQ);if(r>1.)discard;o=vec4(0.,0.,0.,.52*pow(1.-r,1.6));}'];
  /** A tumbler in the right hand of whoever has a glass: twelve sides, a thick foot, and what is left of the drink. */
  const GLASS = [HEAD + `layout(location=5)in vec4 iAt;layout(location=6)in vec4 iTurn;layout(location=7)in vec4 iStep;uniform mat4 uP;uniform sampler2D uBones;uniform vec3 uRest[2];uniform float uHalf;out vec3 vP,vN;out float vH;
vec4 row(int k,int r){return texelFetch(uBones,ivec2(${12 * 3}+k,r),0);}vec4 bone(int k){ivec2 r=ivec2(iStep.xy);return mix(row(k,r.x),row(k,r.y),iStep.z);}
void main(){int j=gl_VertexID/6,k=gl_VertexID%6;float e=(k==2||k==4||k==5)?1.:0.,a=float(j%12+((k==1||k==2||k==4)?1:0))/12.*6.2831853;bool lid=j>=12;float h=lid?(j>=24?.06:.26):e*.42,r=(lid?(e>.5?0.:1.):1.)*mix(.095,.125,h/.42);vec3 n=lid?vec3(0.,1.,0.):vec3(cos(a),.1,sin(a));vec4 x=bone(0),y=bone(1),z=bone(2);vec4 g=vec4(uRest[iStep.x>=uHalf?1:0],1.);vec3 c=vec3(dot(x,g),dot(y,g),dot(z,g));vec3 q=(c+vec3(cos(a)*r,h-.20,sin(a)*r))*vec3(iTurn.z,1.,1.)*iAt.w;float C=iTurn.x,S=iTurn.y;vP=iAt.xyz+vec3(q.x*C+q.z*S,q.y,q.z*C-q.x*S);vN=vec3(n.x*C+n.z*S,n.y,n.z*C-n.x*S);vH=lid?(j>=24?2.:1.):h;gl_Position=uP*vec4(vP,1.);}`,
    glsl => HEAD + glsl + `in vec3 vP,vN;in float vH;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uEye-vP),c=air(vP),w=side(vP);float f=.05+.75*pow(1.-abs(dot(n,v)),3.);vec3 h=normalize(normalize(w+vec3(0.,.3,0.))+v);float g=pow(max(dot(n,h),0.),70.);vec3 a=c*(f*.9+g*3.);float k=clamp(f*.8+.12,0.,1.);if(vH>1.5){a+=c*.25;k=.5;}else if(vH>.9){a+=c*vec3(.55,.24,.06);k=.72;}else if(vH<.26){a+=c*vec3(.30,.13,.03);k=max(k,.55);}o=vec4(haze(a,vP),k);}`];
  const TELLS = 'uniform float uLevels[5];float uFeet(float y){float f=0.;for(int i=0;i<5;i++)if(y>uLevels[i]-.3)f=max(f,uLevels[i]);return f;}';

  let coming = null, made = null, asked = null, buffer = null, much = new Float32Array(0); const slowly = async go => { for (;;) { const t = performance.now(); let r; while (!(r = go.next()).done && performance.now() - t < 7); if (r.done) return r.value; await new Promise(ok => setTimeout(ok, 0)); } };
  const bring = () => root.CROWDMESH ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('crowd-mesh.js', HERE || location.href).href + (HERE.match(/\?.*$/)?.[0] ?? ''); s.onload = () => { s.remove(); ok(); }; s.onerror = no; document.head.append(s); });
  const picture = (unit, kind, t, how) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); for (const [k, v] of how) gl.texParameteri(kind, k, v); };
  /** Brings everything the crowd needs: shapes, pictures and dances. Asking twice is fine. */
  const fetch = () => coming ??= (async () => {
    await bring(); const file = root.CROWDMESH.list; delete root.CROWDMESH; const Z = Show.lean ? 384 : 768, list = [], own = { list, tex: null, bones: null, bufs: [] };
    own.tex = gl.createTexture(); picture(UP, gl.TEXTURE_2D_ARRAY, own.tex, [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, gl.RGBA8, Z, Z, file.length);
    for (const q of file) {
      const { verts, index } = unpack(q); q.d = ''; const v = gl.createBuffer(), i = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); own.bufs.push(v, i);
      const blob = new Blob([Uint8Array.from(atob(q.pic), c => c.charCodeAt(0))], { type: 'image/webp' }); q.pic = ''; const im = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...Z < 768 ? { resizeWidth: Z, resizeHeight: Z, resizeQuality: 'high' } : null }); gl.activeTexture(gl.TEXTURE0 + UP); gl.bindTexture(gl.TEXTURE_2D_ARRAY, own.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, list.length, Z, Z, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close();
      const from = q.t.map((_, k) => q.t.slice(0, k).reduce((a, b) => a + b, 0) * 6); list.push({ id: q.id, sex: q.sex, kind: q.kind, dark: /^(w1|w3|m1|m4|s1|r1)$/.test(q.id) ? 1 : 0, v, i, lods: q.t.map((n, k) => ({ n: n * 3, from: from[k] })), vao: null }); await new Promise(ok => setTimeout(ok, 0));
    }
    gl.activeTexture(gl.TEXTURE0 + UP); gl.bindTexture(gl.TEXTURE_2D_ARRAY, own.tex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); const r = await slowly(record(root.Bodies, root.Crowd)); own.rows = { rows: r.rows, n: r.n }; own.hand = r.hand;
    own.bones = gl.createTexture(); picture(UB, gl.TEXTURE_2D, own.bones, [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, BONES * 3, r.n * 2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BONES * 3, r.n * 2, gl.RGBA, gl.FLOAT, r.all); gl.activeTexture(gl.TEXTURE0);
    buffer = gl.createBuffer(); made = own; return true;
  })().catch(e => { coming = null; throw e; });
  /** Whether the programs are ready; asks for them the first time. */
  const ask = (glsl = root.Stage?.glsl) => { if (!glsl) return true; asked ??= { fine: Show.begin(VS(false), FS(glsl + TELLS)), plain: Show.begin(VS(true), FS(glsl + TELLS)), dark: Show.begin(VS(true), DARK), patch: Show.begin(...PATCH), glass: Show.begin(GLASS[0], GLASS[1](glsl)) }; if (asked.done) return true; if (!Object.values(asked).every(p => Show.finished(p))) return false; const done = {}; for (const k of ['fine', 'plain', 'dark', 'patch', 'glass']) { const g = done[k] = Show.program(null, null, asked[k]); gl.useProgram(g.p); if (g.u.uBones) gl.uniform1i(g.u.uBones, UB); if (g.u.uPics) gl.uniform1i(g.u.uPics, UP); } asked.done = done; return true; };
  function vaoOf(q) {
    if (q.vao) return q.vao; const a = q.vao = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, q.v); const at = (i, n, t, norm, o) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 24, o); };
    at(0, 4, gl.SHORT, true, 0); at(1, 3, gl.BYTE, true, 8); at(2, 2, gl.UNSIGNED_SHORT, true, 12); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 3, gl.UNSIGNED_BYTE, 24, 16); at(4, 3, gl.UNSIGNED_BYTE, true, 20); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, q.i); for (let i = 5; i < 11; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return a;
  }
  const planesOf = m => [[0, 1], [0, -1], [1, 1], [1, -1]].map(([k, s]) => { const p = [0, 1, 2, 3].map(i => m[i * 4 + 3] + s * m[i * 4 + k]), l = Math.hypot(p[0], p[1], p[2]) || 1; return p.map(v => v / l); });
  const open = ({ crowd, small = false, map = null }) => crowd ? { crowd, small, map, get file() { return made?.list; }, get rows() { return made?.rows; }, bins: Array.from({ length: 64 * LODS }, () => []), beat: 0, tris: 0, levels: [...new Set((map?.levels ?? []).map(l => l.y ?? 0))] } : null;
  /** Everybody in view. s.uP and s.eye say from where; s.tell and s.glsl give the light of the place; it.beat is the music's. */
  function draw(it, s, how = 'color') {
    if (!it || !made || !ask(s.glsl)) return 0; if (much.length < it.crowd.list.length * STRIDE) much = new Float32Array(it.crowd.list.length * STRIDE); if (how === 'shadow') return over(it, s); const r = sorted(it, s.eye, planesOf(s.uP), it.beat, how, much); if (!r.n) return 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, much.subarray(0, r.n * STRIDE), gl.STREAM_DRAW); gl.activeTexture(gl.TEXTURE0 + UB); gl.bindTexture(gl.TEXTURE_2D, made.bones); gl.activeTexture(gl.TEXTURE0 + UP); gl.bindTexture(gl.TEXTURE_2D_ARRAY, made.tex); gl.disable(gl.CULL_FACE); let was = null, tris = 0;
    for (let lod = 0; lod < LODS; lod++) for (const c of r.calls) { if (c.lod !== lod) continue; const g = asked.done[how === 'depth' ? 'dark' : lod > 1 ? 'plain' : 'fine']; if (g !== was) { gl.useProgram(g.p); was = g; if (how === 'depth') gl.uniformMatrix4fv(g.u.uP, false, s.uP); else { s.tell(g.u); if (g.u.uP) gl.uniformMatrix4fv(g.u.uP, false, s.uP); const soft = how === 'color' && lod < 2; if (g.u.uPlain) gl.uniform1f(g.u.uPlain, soft ? 0 : 1); if (soft) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); if (g.u.uEye) gl.uniform3fv(g.u.uEye, s.eye); if (g.u.uLevels) gl.uniform1fv(g.u.uLevels, [0, 1, 2, 3, 4].map(i => [3, 13, 15, 16.7, 28][i])); root.Night?.tell?.(g.u, it.show); } }
      const q = made.list[c.who], l = q.lods[lod]; gl.bindVertexArray(vaoOf(q)); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); for (let i = 0; i < 6; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, STRIDE * 4, c.from * STRIDE * 4 + i * 16); gl.drawElementsInstanced(gl.TRIANGLES, l.n, gl.UNSIGNED_SHORT, l.from, c.n); tris += l.n / 3 * c.n; }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.activeTexture(gl.TEXTURE0); it.tris = tris; it.drawn = r.n; return tris;
  }
  /* what goes on top once everybody is drawn: the patches on the floor, and glasses. The rows of the last picture in color are still there, the nearest first in each group */
  let laid = null, stuff2 = null, few2 = new Float32Array(0);
  function over(it, s) {
    const near = it.small ? 40 : 90, l = [], h = it.map?.throng?.halves, seen = halves(h, s.eye); for (const p of it.crowd.list) { if (p.gone || !p.dress || h && !seen[p.at[2] < h.z ? 0 : 1]) continue; const far = Math.hypot(p.at[0] - s.eye[0], p.at[2] - s.eye[2]); if (far < near && Math.abs(p.at[1] - s.eye[1]) < 40) l.push([p, far]); } if (!l.length) return 0; if (few2.length < l.length * 24) few2 = new Float32Array(it.crowd.list.length * 24); stuff2 ??= gl.createBuffer(); let n = 0;
    const put = (p, sex, m, r0, f) => { const o = n++ * 12, i0 = Math.floor(f) % m, d = p.dress; few2.set([p.at[0], p.at[1] + (p.lift ?? 0), p.at[2], d.size, Math.cos(p.face), Math.sin(p.face), d.flip ? -1 : 1, d.who, sex + r0 + i0, sex + r0 + (i0 + 1) % m, f - Math.floor(f), 0], o); };
    for (const [p] of l) if (p.does !== 'wade') put(p, 0, 1, 0, 0); const patches = n; for (const [p, far] of l) if (p.glass && far < (it.small ? 18 : 40) && p.act !== 'cower') { const { loop, at } = it.crowd.phase(p, it.beat), [r0, m] = made.rows.rows[loop]; if (loop !== 'start') put(p, made.list[p.dress.who].sex * made.rows.n, m, r0, at * m); } if (!n) return 0;
    if (!laid) { laid = gl.createVertexArray(); gl.bindVertexArray(laid); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribDivisor(5 + i, 1); } } gl.bindVertexArray(laid); gl.bindBuffer(gl.ARRAY_BUFFER, stuff2); gl.bufferData(gl.ARRAY_BUFFER, few2.subarray(0, n * 12), gl.STREAM_DRAW); const from = k => { for (let i = 0; i < 3; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 48, k * 48 + i * 16); };
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE); const { patch, glass } = asked.done; if (patches) { from(0); gl.useProgram(patch.p); gl.uniformMatrix4fv(patch.u.uP, false, s.uP); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, patches); }
    if (n > patches) { from(patches); gl.useProgram(glass.p); s.tell(glass.u); gl.uniformMatrix4fv(glass.u.uP, false, s.uP); if (glass.u.uEye) gl.uniform3fv(glass.u.uEye, s.eye); gl.activeTexture(gl.TEXTURE0 + UB); gl.bindTexture(gl.TEXTURE_2D, made.bones); gl.uniform3fv(glass.u.uRest, made.hand); gl.uniform1f(glass.u.uHalf, made.rows.n); gl.drawArraysInstanced(gl.TRIANGLES, 0, 216, n - patches); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.activeTexture(gl.TEXTURE0); return patches * 2 + (n - patches) * 72;
  }
  /** Lets go of all of it: shapes, pictures, dances. */
  function free() { coming = null; if (!made) return; gl.deleteTexture(made.tex); gl.deleteTexture(made.bones); made.bufs.forEach(b => gl.deleteBuffer(b)); made.list.forEach(q => q.vao && gl.deleteVertexArray(q.vao)); gl.deleteBuffer(buffer); buffer = null; if (laid) gl.deleteVertexArray(laid); if (stuff2) gl.deleteBuffer(stuff2); laid = stuff2 = null; few2 = new Float32Array(0); much = new Float32Array(0); made = null; }
  root.Throng = { ...core, fetch, ask, open, draw, free, get ready() { return !!made; } };
})(globalThis);
