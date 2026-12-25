// The people in the five places: how they are built, how they move, where a round meets them, and how they fall. Math only, so node can test it. people.js draws them.
// Everything is in feet. A person's own frame has x to their right, y up and z ahead, as the places have.
(function (root) {
  const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, near = (v, to, rate, dt) => to + (v - to) * Math.exp(-rate * dt), turnTo = a => a - TAU * Math.round(a / TAU), bell = (a, b, c, x) => smooth(a, b, x) * (1 - smooth(b, c, x));
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]), scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k], unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  /* A turn is nine numbers: where its own right, up and ahead point, one after the other. */
  const turned = (R, v) => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]], back = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
  const times = (A, C) => { const o = new Array(9); for (let i = 0; i < 9; i += 3) { const x = C[i], y = C[i + 1], z = C[i + 2]; o[i] = A[0] * x + A[3] * y + A[6] * z; o[i + 1] = A[1] * x + A[4] * y + A[7] * z; o[i + 2] = A[2] * x + A[5] * y + A[8] * z; } return o; };
  /** yaw to the right, lean forward, roll onto the right side. */
  const pose = (yaw, lean, roll = 0) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(lean), sp = -Math.sin(lean), c = Math.cos(roll), s = Math.sin(roll), u = [-sy * sp, cp, -cy * sp]; return [cy * c - u[0] * s, -u[1] * s, -sy * c - u[2] * s, u[0] * c + cy * s, u[1] * c, u[2] * c - sy * s, sy * cp, sp, cy * cp]; };
  /** The turn that takes one pair of directions to another: a0 to a1 exactly, and n0 as near to n1 as that allows. */
  function carry(a0, n0, a1, n1) { const pair = (a, n) => { const x = unit(a), k = dot(n, x), y = unit([n[0] - x[0] * k, n[1] - x[1] * k, n[2] - x[2] * k]), z = cross(x, y); return [x, y, z]; }, [p, q, r] = pair(a0, n0), [u, v, w] = pair(a1, n1), o = new Array(9); for (let c = 0; c < 3; c++) for (let i = 0; i < 3; i++) o[c * 3 + i] = u[i] * p[c] + v[i] * q[c] + w[i] * r[c]; return o; }
  /** Part of the way from one turn to another, by their directions. Good for anything under a half turn. */
  const between = (A, C, t) => t <= 0 ? A : t >= 1 ? C : carry([0, 0, 1], [0, 1, 0], lerp(A.slice(6), C.slice(6), t), lerp(A.slice(3, 6), C.slice(3, 6), t));
  const about = (axis, a) => { const [x, y, z] = axis, c = Math.cos(a), s = Math.sin(a), k = 1 - c; return [c + x * x * k, y * x * k + z * s, z * x * k - y * s, x * y * k - z * s, c + y * y * k, z * y * k + x * s, x * z * k + y * s, y * z * k - x * s, c + z * z * k]; };

  /* ---------- the skeleton ---------- */
  const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'upperarmL', 'forearmL', 'handL', 'shoulderR', 'upperarmR', 'forearmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'tailL', 'tailR'], N = BONES.length, B = Object.fromEntries(BONES.map((n, i) => [n, i]));
  /** What each one hangs from. The tails are the lower halves of a coat. */
  const UP = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17, 0, 0];
  /** Where the joints are when a body stands with its arms held out and down, in inches. The meshes are made in this pose. */
  function rest({ hips, spine, chest, neck, head, collar, arm, upper, fore, hipx, hipy, knee, ankle }) {
    const u = [.669, -.743, 0], f = unit([.62, -.74, .26]), side = s => { const a = [arm[0] * s, arm[1], arm[2]], e = [a[0] + u[0] * upper * s, a[1] + u[1] * upper, a[2] + u[2] * upper]; return [[collar[0] * s, collar[1], collar[2]], a, e, [e[0] + f[0] * fore * s, e[1] + f[1] * fore, e[2] + f[2] * fore]]; }, leg = s => [[hipx * s, hipy, 0], [hipx * s * .96, knee, .15], [hipx * s * .94, ankle, -.25]];
    return [[0, hips, 0], [0, spine, -.3], [0, chest, -.6], [0, neck, -.7], [0, head, .0], ...side(-1), ...side(1), ...leg(-1), ...leg(1), [-hipx, hipy + 1, 0], [hipx, hipy + 1, 0]].map(p => p.map(v => v / 12));
  }
  const MAN = { hips: 38.5, spine: 41.5, chest: 47.5, neck: 58.8, head: 62.4, collar: [1.2, 57.2, .2], arm: [6.95, 55.6, -.5], upper: 11.4, fore: 10.3, hipx: 3.8, hipy: 36.6, knee: 19.7, ankle: 3.4 };
  const WOMAN = { hips: 36.8, spine: 39.7, chest: 45.1, neck: 55.3, head: 58.7, collar: [1.0, 53.9, .2], arm: [5.8, 52.4, -.5], upper: 10.5, fore: 9.3, hipx: 3.75, hipy: 34.9, knee: 18.7, ankle: 3.3 };
  const grown = (o, k, more = {}) => Object.fromEntries(Object.entries({ ...o, ...more }).map(([n, v]) => [n, Array.isArray(v) ? v.map(x => x * k) : v * k]));
  /** The four builds. mesh: whose shape it is made from. thick: how much wider each kind of bone is than on that shape. */
  const BUILDS = {
    lean: { mesh: 'man', J: rest(MAN), thick: { torso: 1, arm: 1, leg: 1, head: 1 } },
    broad: { mesh: 'man', J: rest(grown(MAN, 1.012, { arm: [7.5, 55.7, -.5], hipx: 3.9 })), thick: { torso: 1.09, arm: 1.13, leg: 1.07, head: 1.03 } },
    big: { mesh: 'man', J: rest(grown(MAN, 1.065, { arm: [8.05, 55.8, -.5], hipx: 4.15 })), thick: { torso: 1.24, arm: 1.26, leg: 1.18, head: 1.08 } },
    woman: { mesh: 'woman', J: rest(WOMAN), thick: { torso: 1, arm: 1, leg: 1, head: 1 } },
  };
  const BASE = { man: BUILDS.lean.J, woman: BUILDS.woman.J };
  for (const b of Object.values(BUILDS)) {
    const J = b.J, d = (i, k) => len(sub(J[i], J[k])); Object.assign(b, { upper: d(B.upperarmR, B.forearmR), fore: d(B.forearmR, B.handR), thigh: d(B.thighR, B.shinR), shin: d(B.shinR, B.footR), ankle: J[B.footR][1], hipy: J[B.thighR][1], tall: J[B.head][1] + .75, size: J[B.neck][1] / BASE.man[B.neck][1] });
    // which way each limb points at rest, and the axis its joint bends about
    b.dir = {}; for (const [s, k] of [['L', -1], ['R', 1]]) { const u = unit(sub(J[B[`forearm${s}`]], J[B[`upperarm${s}`]])), f = unit(sub(J[B[`hand${s}`]], J[B[`forearm${s}`]])), n = unit(cross(u, f)), palm = unit(cross(f, [0, 0, 1])); b.dir[s] = { u, f, n, palm: scale(palm, k), thumb: unit(cross(scale(palm, k), f)).map(v => v * k), t: unit(sub(J[B[`shin${s}`]], J[B[`thigh${s}`]])), c: unit(sub(J[B[`foot${s}`]], J[B[`shin${s}`]])) }; }
  }

  /* ---------- who they are ---------- */
  /** Guns, in the frame of the right hand: z along the barrel, y up. fore: where the left hand goes. butt: what goes in the shoulder. */
  const GUNS = {
    pistol: { muzzle: [0, .155, .46], fore: [-.045, -.035, .045], hold: 'pistol' }, smg: { muzzle: [0, .17, .98], fore: [0, .09, .66], butt: [0, .10, -.84], sight: .34, hold: 'long' },
    rifle: { muzzle: [0, .18, 1.92], fore: [0, .11, .96], butt: [0, .08, -.92], sight: .38, hold: 'long' }, shotgun: { muzzle: [0, .15, 2.05], fore: [0, .06, 1.06], butt: [0, -.10, -1.02], sight: .24, hold: 'long' },
    blade: { muzzle: [0, .02, .86], fore: [0, 0, 0], hold: 'blade' }, none: { muzzle: [0, 0, .3], fore: [0, 0, 0], hold: 'none' },
  };
  const SUITS = [[.012, .013, .016], [.018, .021, .030], [.030, .031, .034], [.010, .014, .028], [.040, .036, .032], [.022, .010, .012], [.055, .056, .060]], PARTY = [[.20, .014, .030], [.020, .030, .085], [.25, .235, .20], [.016, .016, .018], [.075, .024, .110], [.015, .080, .072], [.19, .115, .030], [.075, .075, .085]], SHIRTS = [[.62, .63, .65], [.60, .61, .64], [.025, .025, .028], [.42, .47, .56], [.16, .17, .19]], TIES = [[.010, .010, .012], [.10, .008, .012], [.02, .03, .08], [.05, .05, .055], [.07, .045, .012]], SKINS = [[.58, .36, .25], [.50, .29, .19], [.40, .22, .135], [.27, .140, .080], [.155, .077, .044], [.62, .40, .29]], HAIRS = [[.012, .009, .008], [.035, .020, .011], [.075, .042, .020], [.18, .115, .050], [.16, .155, .150], [.055, .016, .008]];
  /** Someone new. kind: 'pistol', 'smg', 'rifle', 'shotgun', 'blade', 'heavy', 'last' or 'guest'. Any other kind carries a pistol. d: a dice() from course.js, or anything that gives numbers from 0 to 1. */
  function look(kind = 'pistol', d = Math.random) {
    const of = l => l[Math.floor(d() * l.length) % l.length], guest = kind === 'guest', tough = kind === 'heavy' || kind === 'last', woman = d() < (guest ? .5 : tough ? .12 : .28), build = tough && !woman ? 'big' : woman ? 'woman' : d() < .45 ? 'broad' : 'lean', skin = of(SKINS), hair = of(HAIRS).map(v => v * mix(.85, 1.15, d()));
    const gun = guest ? 'none' : kind === 'last' ? 'rifle' : kind === 'heavy' ? 'shotgun' : kind !== 'none' && GUNS[kind] ? kind : 'pistol', suit = guest && (woman || d() < .3) ? of(PARTY) : of(SUITS), dark = d() < .4, cover = guest ? d() < .12 ? 'glasses' : 'none' : ['none', 'none', 'none', 'glasses', 'mask', 'balaclava', 'helmet'][Math.floor(d() * 7)];
    return { kind, build, suit, trouser: guest && d() < .6 ? of(SUITS) : suit, shirt: dark ? SHIRTS[2] : of(SHIRTS), tie: guest ? d() < .25 ? of(TIES) : null : d() < .82 ? of(TIES) : null, coat: !guest && cover !== 'helmet' && d() < .28 ? of(SUITS) : null, skin, hair, style: Math.floor(d() * 4), beard: woman ? 0 : d() < .4 ? mix(.4, 1, d()) : d() * .25, cover, gloves: !guest && d() < .55 ? [.012, .011, .011] : null, gun, lining: tough ? 1 : guest ? 0 : d() < .3 ? .5 : 0, age: d(), dance: Math.floor(d() * 5), seed: Math.floor(d() * 1e6) };
  }
  /** An actor: everything about one person that lasts from frame to frame. bones: for each bone, three rows of four, from the pose the meshes are made in to the place. */
  function make(l) { const K = BUILDS[l.build] ?? BUILDS.lean; return { look: l, K, gun: GUNS[l.gun] ?? GUNS.none, bones: new Float32Array(N * 12), R: [], P: [], t: (l.seed ?? 0) % 97, v: [0, 0], phase: 0, set: false, feet: null, y: 0, hip: 0, act: [], spring: { x: new Float64Array(8), v: new Float64Array(8) }, kick: 0, headYaw: 0, headLean: 0, eyes: [0, 0], blink: 0, wind: 1.5, tail: [0, 0, 0, 0], rag: null, still: false }; }

  /* ---------- how they stand and move ---------- */
  /* A pose is a row of numbers, so that one can be blended into another. NaN means "leave that as it is". */
  const Q = Object.fromEntries(['drop', 'shift', 'fore', 'hipLean', 'hipRoll', 'hipYaw', 'lean', 'roll', 'yaw', 'headLean', 'headRoll', 'headYaw', 'look', 'rx', 'ry', 'rz', 'rpx', 'rpy', 'rpz', 'lx', 'ly', 'lz', 'lpx', 'lpy', 'lpz', 'hold', 'both', 'gy', 'gp', 'gr', 'aim', 'spread', 'stagger', 'handR', 'handL', 'lift'].map((k, i) => [k, i])), WIDE = Object.keys(Q).length;
  const set = (q, o) => { for (const k in o) q[Q[k]] = o[k]; return q; }, blank = new Float64Array(WIDE).fill(NaN);
  const over = (q, a, w) => { if (w <= 0) return; for (let i = 0; i < WIDE; i++) if (a[i] === a[i]) q[i] = mix(q[i], a[i], w); };

  /** What someone does besides standing and walking. Each fills in the parts of the pose it needs. u: seconds in. */
  const ACTS = {
    reload(q, u, a) { const long = a.gun.hold === 'long', T = 2.1, k = clamp(u / T), away = bell(.05, .30, .62, k), in1 = smooth(.30, .52, k), tap = bell(.60, .66, .78, k); set(q, { aim: 0, hold: 1, both: 1 - smooth(.04, .12, k) + smooth(.80, .92, k), gy: long ? -.35 : -.25, gp: long ? .28 - tap * .08 : .45 - tap * .12, gr: long ? .5 : .35, rx: long ? .34 : .16, ry: long ? -.62 : -.42, rz: long ? .62 : .98, rpx: .7, rpy: -.7, rpz: -.1, lx: mix(mix(-.05, -.46, away), long ? .06 : .02, in1 * (1 - away)), ly: mix(-.70, -1.28, away) + tap * .07, lz: mix(long ? .95 : .92, .28, away), lpx: -.6, lpy: -.7, lpz: -.35, headLean: .30, look: .15, handL: 1 }); },
    stagger(q, u, a) { const k = Math.exp(-u * 2.2), s = a.look.seed % 2 ? 1 : -1; set(q, { drop: .30 * k + .10, lean: .42 * k + .10, roll: .22 * k * s, yaw: .30 * k * s, hipLean: .12, headLean: .28 * k, headRoll: .12 * k * s, aim: 0, both: a.gun.hold === 'long' ? 1 : .2 + .8 * smooth(.5, 1, u), rx: .42, ry: -.75, rz: .62, gy: -.3, gp: -.75, gr: .1, lx: -.36, ly: -.62 + .1 * k, lz: .58, lpx: -.8, lpy: -.5, lpz: -.2, look: .4, spread: 1.25 }); },
    windup(q, u) { const k = smooth(0, .38, u); set(q, { aim: 0, hold: 1, both: 0, rx: mix(.50, .86, k), ry: mix(-.3, .58, k), rz: mix(.6, .16, k), rpx: .9, rpy: -.1, rpz: -.5, gy: mix(0, .7, k), gp: mix(.2, 1.35, k), gr: 0, yaw: .55 * k, lean: .02, lx: -.32, ly: -.30, lz: .95, lpx: -.7, lpy: -.6, lpz: 0, hipYaw: .25 * k, stagger: .55, drop: .18, handL: 0 }); },
    swing(q, u) { const k = smooth(0, .16, u), end = smooth(.30, .62, u); set(q, { aim: 0, hold: 1, both: 0, rx: mix(mix(.86, -.42, k), .30, end), ry: mix(mix(.56, -.55, k), -.55, end), rz: mix(mix(.18, .95, k) + .62 * bell(0, .08, .20, u), .70, end), rpx: .8, rpy: -.4, rpz: -.1, gy: mix(mix(.7, -.95, k), -.1, end), gp: mix(mix(1.2, -.35, k), .1, end), gr: mix(0, .8, k) * (1 - end), yaw: mix(mix(.55, -.60, k), 0, end), lean: .26 * k * (1 - end * .7), hipYaw: mix(.25, -.2, k) * (1 - end), lx: -.45, ly: -.55, lz: .35, lpx: -.8, lpy: -.2, lpz: -.5, stagger: .75, drop: .32 * (1 - end * .5) }); },
    arrive(q, u, a) { const k = bell(0, .16, .62, u); if (a.gun.hold === 'long') set(q, { lean: .22 * k, roll: -.10 * k, yaw: -.25 * k }); else set(q, { lean: .16 * k, yaw: -.30 * k, both: 1 - k, lx: mix(-.1, -.30, k), ly: mix(-.7, -.28, k), lz: mix(.8, 1.62, k), lpx: -.8, lpy: -.5, lpz: 0, handL: 0 }); },
    dance(q, u, a, b) {
      const kind = a.look.dance ?? 0, p = b * Math.PI, dip = Math.abs(Math.cos(p)), s = Math.sin(p), s2 = Math.sin(p * 2), slow = Math.sin(p / 2), big = .8 + .4 * (a.look.age ?? .5), one = { drop: .10 + .13 * dip, hold: 0, both: 0, aim: 0, look: .25, spread: 1.15, handR: 0, handL: 0 };
      if (kind === 0) set(q, { ...one, shift: .20 * s * big, hipRoll: .13 * s, roll: -.10 * s, yaw: .16 * s, headRoll: .10 * s, rx: .52, ry: -.62 + .13 * s2, rz: .55 + .12 * s, lx: -.52, ly: -.62 - .13 * s2, lz: .55 - .12 * s, rpx: .6, rpy: -.6, rpz: -.6, lpx: -.6, lpy: -.6, lpz: -.6 });
      else if (kind === 1) set(q, { ...one, shift: .12 * slow, hipRoll: .16 * s, hipYaw: .20 * s, roll: -.13 * s, yaw: -.12 * s, headLean: -.12, headRoll: .13 * slow, rx: .52 + .12 * s, ry: 1.12 + .08 * dip, rz: .22, lx: -.58 + .12 * s, ly: .98 - .08 * dip, lz: .26, rpx: .9, rpy: .1, rpz: .3, lpx: -.9, lpy: .1, lpz: .3 });
      else if (kind === 2) set(q, { ...one, drop: .16 + .17 * dip, lean: .16 + .10 * dip, headLean: .22 * dip - .06, shift: .08 * slow, rx: .36, ry: .30 + .20 * dip, rz: .78, lx: -.50, ly: -.80, lz: .30, rpx: .8, rpy: -.5, rpz: 0, lpx: -.6, lpy: -.3, lpz: -.8 });
      else if (kind === 3) set(q, { ...one, shift: .24 * slow * big, hipRoll: .20 * slow, hipYaw: .24 * s, yaw: -.24 * s, roll: -.12 * slow, headYaw: .2 * slow, rx: .62 + .10 * s, ry: -.16 + .20 * slow, rz: .45, lx: -.62 + .10 * s, ly: -.16 - .20 * slow, lz: .45, rpx: .7, rpy: -.7, rpz: -.3, lpx: -.7, lpy: -.7, lpz: -.3 });
      else set(q, { ...one, drop: .06 + .06 * dip, shift: .14 * slow, hipRoll: .07 * slow, headLean: .08 + .11 * dip, rx: .20, ry: -.42, rz: .62, rpx: .6, rpy: -.8, rpz: -.2, lx: -.42, ly: -1.30, lz: .18, lpx: -.5, lpy: 0, lpz: -1 });
    },
    drink(q, u, a) { const t = (a.t * .13 + (a.look.seed % 100) / 100) % 1, sip = bell(.10, .20, .34, t); set(q, { hold: 0, both: 0, aim: 0, shift: .12, hipRoll: .07, drop: .05, look: .5, headLean: -.10 * sip, rx: mix(.26, .10, sip), ry: mix(-.72, -.02, sip), rz: mix(.72, .52, sip), rpx: .75, rpy: -.65, rpz: -.1, lx: -.44, ly: -1.38, lz: .10, lpx: -.5, lpy: 0, lpz: -1, handR: .5, handL: 0 }); },
    talk(q, u, a) { const t = a.t + (a.look.seed % 60), g = Math.sin(t * 1.9) * .5 + Math.sin(t * 3.1) * .5, on = smooth(-.1, .5, Math.sin(t * .43)); set(q, { hold: 0, both: 0, aim: 0, shift: .10 * Math.sin(t * .31), hipRoll: .06 * Math.sin(t * .31), drop: .05, yaw: .10 * Math.sin(t * .5), headLean: .05 * Math.sin(t * 2.3) * on, look: .8, rx: mix(.46, .34, on), ry: mix(-1.36, -.62 + .12 * g, on), rz: mix(.10, .78 + .08 * g, on), rpx: .6, rpy: -.5, rpz: -.7, lx: mix(-.46, -.36, on), ly: mix(-1.36, -.86 - .10 * g, on), lz: mix(.10, .62, on), lpx: -.6, lpy: -.5, lpz: -.7, handR: 0, handL: 0 }); },
    sit(q, u, a) { const g = Math.sin(a.t * .6 + (a.look.seed % 60)); set(q, { drop: a.K.hipy - 1.62, hipLean: -.10, lean: .02 + .03 * g, roll: .04 * g, hold: 0, both: 0, aim: 0, look: .7, headLean: .04, rx: .40, ry: -1.12, rz: .74, rpx: .8, rpy: -.2, rpz: -.6, lx: -.40, ly: -1.12, lz: .72, lpx: -.8, lpy: -.2, lpz: -.6, spread: a.look.gown ? .6 : 1.1, stagger: 0, handR: 0, handL: 0, fore: -1.15 }); },
    cower(q, u, a) { const s = Math.sin(a.t * 17) * .012; set(q, { drop: 1.72, hipLean: .35, lean: .95, headLean: .55, look: 0, hold: 0, both: 0, aim: 0, rx: .30 + s, ry: .74, rz: .30, rpx: .8, rpy: -.1, rpz: .6, lx: -.26 + s, ly: .70, lz: .36, lpx: -.8, lpy: -.1, lpz: .6, spread: .55, stagger: 0, handR: 0, handL: 0 }); },
    run(q, u, a) { const s = Math.sin(a.phase * TAU); set(q, { lean: .30, headLean: -.05, headYaw: .35 * Math.sin(a.t * 1.3 + a.look.seed), look: 0, hold: 0, both: 0, aim: 0, rx: .40, ry: -.50 + .30 * s, rz: .42 + .42 * s, rpx: .5, rpy: -.4, rpz: -.9, lx: -.40, ly: -.50 - .30 * s, lz: .42 - .42 * s, lpx: -.5, lpy: -.4, lpz: -.9, handR: 0, handL: 0 }); },
    thrown(q, u) { const k = smooth(0, .22, u); set(q, { aim: 0, hold: smooth(.5, .2, u), both: 0, drop: .1, lean: mix(.3, -.15, k), headLean: -.2, look: 0, rx: .95, ry: .10, rz: .30, rpx: .4, rpy: -.4, rpz: -.8, lx: -.95, ly: -.05, lz: .35, lpx: -.4, lpy: -.4, lpz: -.8, handL: 0 }); },
  };

  /** Which way an elbow points, square to the line from shoulder to hand. It swings round that line no faster than an arm can, so it never flips over when a hand passes close to the shoulder. */
  function swivel(a, i, cR, w, pole, dt) {
    const flat2 = v => sub(v, scale(w, dot(v, w))); let p = flat2(pole); const last = a.elbows ??= [null, null]; if (last[i] && dt) { const was = flat2(turned(cR, last[i])); if (len(was) > .05) { const o = unit(was), n = len(p) > .05 ? unit(p) : o, th = Math.atan2(dot(cross(o, n), w), dot(o, n)), most = 17 * dt, go = clamp(th * (1 - Math.exp(-34 * dt)), -most, most); p = add(scale(o, Math.cos(go)), cross(w, o), Math.sin(go)); } } p = len(p) > 1e-3 ? unit(p) : pole; last[i] = back(cR, p); return p;
  }
  /** Bends a limb in two so its end reaches a place. Gives where the middle joint goes. pole: which way it bends. */
  function bend(from, to, a, b, pole) {
    let d = sub(to, from), l = len(d); const most = (a + b) * .998, least = Math.abs(a - b) + .12; if (l > most) { d = scale(d, most / l); l = most; } if (l < least) { d = scale(l > 1e-6 ? d : pole, least / (l || 1)); l = least; } const w = scale(d, 1 / l), k = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1), p = unit(add(pole, w, -dot(pole, w)));
    return { mid: add(add(from, w, a * k), p, a * Math.sqrt(1 - k * k)), end: add(from, w, l) };
  }

  /** Puts someone straight into a place, with nothing carried over from where they were. */
  function place(a, s) { a.set = false; a.rag = null; a.still = false; a.act.length = 0; a.spring.x.fill(0); a.spring.v.fill(0); if (s) move(a, s, 0, null); return a; }
  /**
   * One frame of someone. s: { at, face, vel, crouch, aim, aimAt, lean, act, since, beat, look }. beat counts the music's beats, 2 a second when there is none. look: a place to look at when nothing is aimed at.
   * ground(x, z): the floor's height, or null for a flat one. Someone who has fallen goes on falling, and once at rest costs nothing.
   */
  function move(a, s, dt, ground) {
    if (a.rag) return fallOn(a, dt, ground); dt = Math.min(dt, .1); const K = a.K, J = K.J, gun = a.gun, z = K.size, at = s.at, floor = ground ? (x, y) => ground(x, y) : () => at[1], fresh = !a.set; a.t += dt; a.s = s;
    if (fresh) { a.set = true; a.v = [s.vel?.[0] ?? 0, s.vel?.[1] ?? 0]; a.face = s.face; a.y = at[1]; a.hip = s.face; a.crouch = s.crouch ?? 0; a.aim = s.aim ?? 0; a.lean = s.lean ?? 0; a.headYaw = a.headLean = 0; a.was = at.slice(); a.feet = [-1, 1].map(k => { const c = Math.cos(s.face), n = Math.sin(s.face), wd = k * (gun.hold === 'none' ? .32 : .42), on = gun.hold === 'none' ? k * ((a.look.seed % 7) / 7 - .43) * .5 : 0, x = at[0] + c * wd + n * on, y = at[2] - n * wd + c * on; return { k, at: [x, floor(x, y), y], from: null, yaw: s.face + k * .16, yaw0: 0, up: false, step: false, u: 0, pitch: 0, high: 0 }; }); }
    /* pace and direction */
    const v0 = s.vel ?? [0, 0]; a.v[0] = near(a.v[0], v0[0], 14, dt); a.v[1] = near(a.v[1], v0[1], 14, dt); const v = a.v, pace = Math.hypot(v[0], v[1]), going = smooth(.35, 1.3, pace), run = smooth(6, 10.5, pace); a.face += turnTo(s.face - a.face) * (1 - Math.exp(-16 * dt)); a.crouch = near(a.crouch, s.crouch ?? 0, 10, dt); a.aim = near(a.aim, s.aim ?? 0, 18, dt); a.lean = near(a.lean, s.lean ?? 0, 12, dt); const face = a.face, low = a.crouch, aiming = a.aim, long = gun.hold === 'long', armed = gun.hold !== 'none';
    let off = pace > .3 ? turnTo(Math.atan2(v[0], v[1]) - face) : 0; const rear = Math.abs(off) > 1.75; if (rear) off = turnTo(off + Math.PI);
    /* the pose that goes with it */
    const q = a.q ??= new Float64Array(WIDE), ph = a.phase * TAU, sw = Math.sin(ph), br = Math.sin(a.t * 1.7 + a.look.seed) * .5 + .5, blade = long ? .50 : gun.hold === 'blade' ? .35 : .16;
    set(q, { drop: .07 + .05 * going + .13 * run + .10 * aiming + 1.18 * low * z, shift: (going * .06 * (1 - run * .5)) * -Math.cos(ph) + (1 - going) * .05 * Math.sin(a.t * .37 + a.look.seed), fore: 0, hipLean: .04 * going + .10 * run + .16 * low, hipRoll: .05 * going * -Math.cos(ph), hipYaw: .10 * going * sw * (rear ? -1 : 1) + blade * (.35 + .65 * aiming) * (1 - run) * (armed ? 1 : 0), lean: .03 + .05 * going + .20 * run + .30 * low + .05 * aiming + br * .008, roll: 0, yaw: -.09 * going * sw * (1 - aiming) + (long ? .18 * aiming : 0), headLean: 0, headRoll: long ? .20 * aiming : .03 * aiming, headYaw: 0, look: 1, hold: armed ? 1 : 0, both: long || gun.hold === 'pistol' ? 1 : 0, aim: aiming, spread: 1, stagger: blade * 1.2, handR: armed ? 1 : 0, handL: long || gun.hold === 'pistol' ? 1 : 0, lift: 0 });
    // free arms swing against the legs
    const A = mix(.36, .78, run) * going, el = mix(.32, 1.55, run), arm = (k, sgn) => { const th = sgn * A * sw * (rear ? -.6 : 1) + .06 + .25 * run, up = K.upper, lo = K.fore, e = el + .2 * Math.max(0, th); return { x: k * (.615 + .03 * going) * z, y: -(Math.cos(th) * up + Math.cos(th + e) * lo), z: Math.sin(th) * up + Math.sin(th + e) * lo }; }, fr = arm(1, 1), fl = arm(-1, -1);
    set(q, { rx: fr.x, ry: fr.y, rz: fr.z, rpx: .16, rpy: -.1, rpz: -1, lx: fl.x, ly: fl.y, lz: fl.z, lpx: -.16, lpy: -.1, lpz: -1 });
    if (long) set(q, { rx: .36, ry: -.70 + .03 * Math.sin(ph * 2) * going, rz: .52, rpx: .85, rpy: -.5, rpz: -.35, lpx: -.55, lpy: -.85, lpz: -.1, gy: -.62 + .05 * sw * going, gp: mix(-.62, .42, run), gr: .12 });
    else if (gun.hold === 'pistol') { const one = run * .9; set(q, { rx: mix(.10, fr.x, one), ry: mix(-.62 + .02 * Math.sin(ph * 2) * going, fr.y, one), rz: mix(.98, fr.z, one), rpx: mix(.8, .3, one), rpy: -.6, rpz: mix(-.2, -.9, one), lpx: mix(-.8, -.3, one), lpy: -.6, lpz: mix(-.2, -.9, one), both: 1 - smooth(.1, .5, one), handL: 1 - smooth(.1, .5, one), gy: mix(-.08, 0, one), gp: mix(-.62, -.35, one), gr: 0 }); }
    else if (gun.hold === 'blade') { const g = 1 - run * .8; set(q, { rx: mix(fr.x, .50, g), ry: mix(fr.y, -.62, g), rz: mix(fr.z, .72, g), rpx: .7, rpy: -.4, rpz: -.6, lx: mix(fl.x, -.42, g), ly: mix(fl.y, -.42, g), lz: mix(fl.z, .82, g), lpx: -.7, lpy: -.5, lpz: -.4, gy: -.35, gp: .35, gr: 0, handL: 0 }); }
    /* what else they are doing, blended in and out */
    { const l = a.act; let on = s.act ? l.find(x => x.id === s.act) : null; if (s.act && ACTS[s.act] && !on) l.push(on = { id: s.act, w: fresh ? 1 : 0, u: 0 }); for (let i = l.length - 1; i >= 0; i--) { const x = l[i]; if (x === on) { x.u = s.since ?? x.u + dt; x.w = Math.min(1, x.w + dt / (x.id === 'swing' && l.some(y => y.id === 'windup') ? .07 : .16)); } else { x.u += dt; x.w -= dt / .20; if (x.w <= 0) l.splice(i, 1); } } const beat = s.beat ?? a.t * 2; for (const x of l) { const p = a.tmp ??= new Float64Array(WIDE); p.set(blank); ACTS[x.id](p, x.u, a, beat); over(q, p, smooth(0, 1, x.w)); } }
    const g = k => q[Q[k]];
    /* hits push them, and springs bring them back */
    { const { x, v: w } = a.spring; let left = Math.min(dt, .1); while (left > 0) { const h = Math.min(left, 1 / 90); left -= h; for (let i = 0; i < 8; i++) { w[i] += (-x[i] * (i < 3 ? 95 : 130) - w[i] * (i < 3 ? 11 : 14)) * h; x[i] += w[i] * h; } } } const J0 = a.spring.x; a.kick = Math.max(0, a.kick - dt * 7);

    /* feet: each stays where it was put down until it is lifted, and comes down ahead of where the body will be */
    const hipYaw = face + clamp(off * .62, -.9, .9) * going; a.hip += turnTo(hipYaw - a.hip) * (1 - Math.exp(-9 * dt)); const cyc = (1.7 + .66 * pace) * (1 - .24 * low) * z, rate = pace / cyc, air = mix(.40, .62, run), wide = mix(armed ? .40 : .31, .21, going) * g('spread') * (1 + .25 * low) * z, ready = blade * (1 - going) * (armed ? 1 : .3), [fL, fR] = a.feet; if (going > .5) { if (!a.walking) { a.walking = true; const d = f => (f.at[0] - at[0]) * v[0] + (f.at[2] - at[2]) * v[1]; a.phase = d(fL) < d(fR) ? 0 : .5; } a.phase = (a.phase + rate * dt) % 1; } else if (pace < .5) a.walking = false;
    const c0 = Math.cos(a.hip), s0 = Math.sin(a.hip), sit = l => l.act.some(x => x.id === 'sit' && x.w > .5), chair = sit(a);
    for (const f of a.feet) {
      const p = (a.phase + (f.k > 0 ? .5 : 0)) % 1, ahead2 = chair ? .22 : -f.k * g('stagger') * .62 * (1 - going), sx = f.k * wide, home = [at[0] + c0 * sx + s0 * ahead2, at[2] - s0 * sx + c0 * ahead2], yaw = a.hip + f.k * mix(.20, .05, going) + (f.k > 0 ? ready * .7 : 0); let want = 0;
      if (a.walking) {
        if (p < air) { if (!f.up || f.step) { f.from = f.at.slice(); f.yaw0 = f.yaw; f.up = true; f.step = false; f.u0 = f.high; } f.u = p / air; const left = (1 - f.u) * air / rate, half = (1 - air) / rate / 2, to = [home[0] + v[0] * (left + half), home[1] + v[1] * (left + half)], e = smooth(0, 1, f.u) * .7 + f.u * .3; f.at[0] = mix(f.from[0], to[0], e); f.at[2] = mix(f.from[2], to[1], e); const y1 = floor(to[0], to[1]); f.at[1] = mix(f.from[1], y1, smooth(0, .75, f.u)) + Math.max(0, y1 - f.from[1]) * .25 * Math.sin(Math.PI * f.u); f.high = Math.sin(Math.PI * Math.min(1, f.u * mix(1, 1.05, run)) ** mix(1, .72, run)) * mix(.13, .82, run) * (1 + .3 * low); f.yaw = f.yaw0 + turnTo(yaw - f.yaw0) * e; want = mix(mix(-.55, -1.05, run) * bell(-.4, .12, .8, f.u), .30 * (1 - run * .5), smooth(.45, 1, f.u)); }
        else { if (f.up) { f.up = false; f.at[1] = floor(f.at[0], f.at[2]); } f.high = 0; const k = (p - air) / (1 - air); want = .26 * (1 - run * .6) * (1 - smooth(0, .20, k)) - mix(.55, .80, run) * smooth(.52, 1, k); if (rear) want *= .5; }
      } else {
        const d = Math.hypot(f.at[0] - home[0], f.at[2] - home[1]), o = a.feet[f.k < 0 ? 1 : 0]; if (f.up && !f.step) { f.step = true; f.from = f.at.slice(); f.yaw0 = f.yaw; f.u = 0; f.h0 = f.high; } if (!f.up && (!o.up || d > 1.5) && (d > .34 || Math.abs(turnTo(f.yaw - yaw)) > .50) && f.k !== a.moved) { f.up = f.step = true; f.from = f.at.slice(); f.yaw0 = f.yaw; f.u = 0; f.h0 = 0; a.moved = f.k; } else if (!f.up && !o.up) a.moved = 0;
        if (f.up) { f.u = Math.min(1, f.u + dt / .27); const e = smooth(0, 1, f.u); f.at[0] = mix(f.from[0], home[0], e); f.at[2] = mix(f.from[2], home[1], e); f.at[1] = mix(f.from[1], floor(home[0], home[1]), e); f.high = (f.h0 ?? 0) * (1 - e) + .15 * Math.sin(Math.PI * f.u); f.yaw = f.yaw0 + turnTo(yaw - f.yaw0) * e; want = -.35 * Math.sin(Math.PI * f.u); if (f.u >= 1) { f.up = f.step = false; f.high = 0; } } else f.high = 0;
        if (low > .5 && f.k > 0 && !f.up) want = -.75 * smooth(.5, 1, low);   // crouched, the heel of the back foot comes up
        if (dancing(a)) { const b = (s.beat ?? a.t * 2) + (f.k > 0 ? .5 : 0); f.tap = Math.max(0, Math.sin(b * Math.PI)) * .10; want = -.5 * f.tap * 4; } else f.tap = 0;
      }
      f.pitch = fresh ? want : near(f.pitch, want, 26, dt);
    }
    /* hips */
    const under = a.walking ? at[1] : mix(at[1], (fL.at[1] + fR.at[1]) / 2, .5), lowest = Math.min(fL.up ? 1e9 : fL.at[1], fR.up ? 1e9 : fR.at[1]); a.y = fresh ? under : near(a.y, lowest < 1e8 ? mix(under, lowest, .35) : under, 12, dt);
    const lap = Math.cos(2 * ph), bob = going * (mix(-.055, .11, run) * lap - .02), hy = a.hip + g('hipYaw') + J0[2] * .5, hR = pose(hy, g('hipLean') + J0[0] * .35, g('hipRoll') + J0[1] * .4), leanX = a.lean * .95, shift = g('shift') + leanX * .55, fwd = g('fore') - .10 * low - .04 * g('hipLean'); let hipAt = [at[0] + Math.cos(face) * shift + Math.sin(face) * fwd + J0[3], a.y + (K.hipy + (J[0][1] - K.hipy)) - g('drop') + bob + g('lift') + J0[4], at[2] - Math.sin(face) * shift + Math.cos(face) * fwd + J0[5]];
    const ank = a.feet.map(f => { const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw), pit = f.pitch, h = K.ankle, ball = .40 * z, heel = .15 * z; let y = h, fz = 0; if (pit < 0) { const c = Math.cos(pit), n = Math.sin(-pit); y = h * c + ball * n; fz = ball - ball * c + h * n; } else if (pit > 0) { const c = Math.cos(pit), n = Math.sin(pit); y = h * c + heel * n; fz = -heel + heel * c - h * n; } if (f.up) { const k = Math.min(1, f.high * 8); y = mix(y, h + .02, k); fz *= 1 - k; } return [f.at[0] + sy * fz, f.at[1] + y + f.high * z + (f.tap ?? 0), f.at[2] + cy * fz]; });
    // no leg is ever longer than it is: the hips come down until both feet can reach
    for (let n = 0; n < 2; n++) a.feet.forEach((f, i) => { const j = i ? B.thighR : B.thighL, o = add(hipAt, turned(hR, sub(J[j], J[0]))), d = sub(ank[i], o), r = Math.hypot(d[0], d[2]), most = (K.thigh + K.shin) * .996, tall = Math.sqrt(Math.max(.2, most * most - Math.min(r, most * .9) ** 2)); if (-d[1] > tall) hipAt[1] -= (-d[1] - tall) * (f.up ? .8 : 1); });
    /* back, chest and head */
    const cy2 = face + g('yaw') + J0[2], lean = g('lean') + J0[0], roll = g('roll') + J0[1] + leanX * .42, sR = pose(mix(0, turnTo(cy2 - hy), .45) + hy, mix(g('hipLean') + J0[0] * .35, lean, .5), mix(g('hipRoll'), roll, .5)), cR = pose(cy2, lean, roll), R = a.R, P = a.P; R[0] = hR; P[0] = hipAt; P[1] = add(hipAt, turned(hR, sub(J[1], J[0]))); R[1] = sR; P[2] = add(P[1], turned(sR, sub(J[2], J[1]))); R[2] = cR; P[3] = add(P[2], turned(cR, sub(J[3], J[2])));
    const mid = add(P[2], turned(cR, [0, J[B.upperarmR][1] - J[2][1], 0])), eye0 = add(P[3], [0, .62 * z, 0]), watch = spot(s.lookAt) ?? spot(s.look), lookAt = aiming > .05 || !watch ? spot(s.aimAt) ?? watch : watch; let wantY = g('headYaw'), wantL = g('headLean') + J0[6];
    if (lookAt) { const d = sub(lookAt, eye0), y = turnTo(Math.atan2(d[0], d[2]) - cy2), p = -Math.atan2(d[1], Math.hypot(d[0], d[2])), k = g('look') * (Math.abs(y) > 2.2 ? 0 : 1); wantY = mix(wantY, clamp(y, -1.15, 1.15), k); wantL += mix(0, clamp(p, -.6, .7), k); a.eyes = [near(a.eyes[0], clamp(turnTo(y - a.headYaw), -.5, .5), 30, dt), near(a.eyes[1], clamp(p - a.headLean, -.35, .35), 30, dt)]; } else a.eyes = [near(a.eyes[0], Math.sin(a.t * .7 + a.look.seed) * .22, 6, dt), near(a.eyes[1], 0, 6, dt)];
    a.headYaw = fresh ? wantY : near(a.headYaw, wantY, 11, dt); a.headLean = fresh ? wantL : near(a.headLean, wantL, 11, dt); a.wind -= dt; if (a.wind < 0) a.wind = 1.4 + 3.6 * ((Math.sin(a.t * 91.7) + 1) / 2); a.blink = a.wind < .13 ? 1 : 0;
    const nR = pose(cy2 + a.headYaw * .42, mix(lean, a.headLean, .55), roll * .5 + g('headRoll') * .4), headR = pose(cy2 + a.headYaw, a.headLean, g('headRoll') + roll * .15 + J0[7]); R[3] = nR; P[4] = add(P[3], turned(nR, sub(J[4], J[3]))); R[4] = headR;

    /* the gun, and the hands on it */
    const reach = K.upper + K.fore, sx = K.J[B.upperarmR][0], hand = (x, y, zz) => add(mid, turned(cR, [x * z, y * z, zz * z])), hold = g('hold'), both = g('both') * hold, aimK = g('aim') * hold; let gR = null, gP = null;
    if (hold > .01) {
      gR = times(cR, pose(g('gy') || 0, -(g('gp') || 0), g('gr') || 0)); gP = hand(g('rx'), g('ry'), g('rz'));
      if (aimK > .001 && s.aimAt) { const eye = add(P[4], turned(headR, [0, .24 * z, .30 * z])), from = long ? add(mid, turned(cR, [sx * .62, -.02, .30 * z])) : eye, d = unit(sub(s.aimAt, from)), up = Math.abs(d[1]) > .97 ? cR.slice(6) : [0, 1, 0], x = unit(cross(up, d)), y = cross(d, x), k = a.kick * a.kick, dk = unit(add(d, y, (long ? .05 : .16) * k)), wR = [...x, ...cross(dk, x), ...dk]; let wP; if (long) wP = add(sub(from, turned(wR, gun.butt)), d, -.05 * k); else wP = add(add(eye, d, (1.50 - .16 * k) * z), y, (-gun.muzzle[1] - .135 + .05 * k)); const e = smooth(0, 1, aimK); gR = between(gR, wR, e); gP = lerp(gP, wP, e); }
      // the right hand has to be able to hold it
      const w = add(gP, turned(gR, GRIP.R)), S = add(mid, turned(cR, [sx, 0, J[B.upperarmR][2] - J[2][2]])), d = sub(w, S), l = len(d), most = reach * .985; if (l > most) gP = add(gP, d, (most - l) / l);
      if (both > .01) for (let n = 0; n < 3; n++) { const w2 = add(gP, turned(gR, add(gun.fore, long ? GRIP.under : GRIP.L))), S2 = add(mid, turned(cR, [-sx * .86, 0, J[B.upperarmR][2] - J[2][2] + .10])), d2 = sub(w2, S2), l2 = len(d2); if (l2 > most) gP = add(gP, d2, (most - l2) / l2 * both); }
    }
    for (const [s1, k] of [['L', -1], ['R', 1]]) {
      const L = k < 0, D = K.dir[s1], ic = B[`shoulder${s1}`], iu = ic + 1, il = ic + 2, ih = ic + 3, held = L ? both : hold, own = L ? hand(g('lx'), g('ly'), g('lz')) : hand(g('rx'), g('ry'), g('rz')); let to = own, hR2 = null;
      if (held > .01 && gR) { const o = L ? add(gun.fore, long ? GRIP.under : GRIP.L) : GRIP.R, w = add(gP, turned(gR, o)); to = L ? lerp(own, w, smooth(0, 1, held)) : w; const [al, pa] = L ? long ? GRIP.low : GRIP.left : GRIP.right; hR2 = carry(D.f, D.palm, turned(gR, al), turned(gR, pa)); }
      // the shoulder goes with the arm a little
      P[ic] = add(P[2], turned(cR, sub(J[ic], J[2]))); const r0 = turned(cR, sub(J[iu], J[ic])), toward = sub(to, add(P[ic], r0)), tl = len(toward), pull = clamp(tl / reach - .35, 0, .7) * .34, cl = unit(add(unit(r0), scale(toward, 1 / (tl || 1)), pull)), CR = times(carry(unit(r0), cR.slice(3, 6), cl, cR.slice(3, 6)), cR); R[ic] = CR; P[iu] = add(P[ic], turned(CR, sub(J[iu], J[ic])));
      const pole = turned(cR, L ? [g('lpx'), g('lpy'), g('lpz')] : [g('rpx'), g('rpy'), g('rpz')]), aimed = aimK > 0 ? turned(cR, long ? L ? [-.30, -1, .05] : [.75, -.8, -.25] : [.75 * k, -.72, -.05]) : pole, { mid: e, end } = bend(P[iu], to, K.upper, K.fore, swivel(a, L ? 0 : 1, cR, unit(sub(to, P[iu])), unit(lerp(pole, aimed, aimK)), fresh ? 0 : dt)), u1 = unit(sub(e, P[iu])), f1 = unit(sub(end, e)); let n1 = cross(u1, f1); if (len(n1) < .02) n1 = scale(cross(u1, pole), -1); n1 = unit(n1);
      const FR = carry(D.f, D.n, f1, n1); R[iu] = carry(D.u, D.n, u1, n1); P[il] = e; P[ih] = end; const loose = times(FR, about(D.f, k * .25)), hR3 = hR2 ? between(loose, hR2, smooth(0, .8, held)) : loose; R[ih] = hR3;
      // the forearm turns half as far as the hand does, as a real one does
      const p0 = turned(FR, D.palm), p1 = turned(hR3, D.palm), tw = Math.atan2(dot(cross(p0, p1), f1), dot(p0, p1)); R[il] = times(about(f1, clamp(tw, -2.2, 2.2) * .5), FR);
    }
    /* legs */
    const open = smooth(.6, .95, g('spread')); // knees close together when somebody makes themself small, or sits in a dress
    a.feet.forEach((f, i) => { const s1 = i ? 'R' : 'L', D = K.dir[s1], it = B[`thigh${s1}`], o = add(hipAt, turned(hR, sub(J[it], J[0]))), fy = f.yaw, out = turnTo(fy - hy), kneeYaw = hy + clamp(out, -.7, .7) * .8 + (i ? 1 : -1) * mix(-.20, .10 + .22 * low + (chair ? .05 : 0), open), pole = [Math.sin(kneeYaw), .05, Math.cos(kneeYaw)], { mid: k, end } = bend(o, ank[i], K.thigh, K.shin, pole), u1 = unit(sub(k, o)), c1 = unit(sub(end, k)), x = [Math.cos(kneeYaw), 0, -Math.sin(kneeYaw)]; P[it] = o; P[it + 1] = k; P[it + 2] = end; let n = cross(c1, u1); n = len(n) > .03 ? unit(n) : x; if (dot(n, x) < 0) n = scale(n, -1); R[it] = carry(D.t, [1, 0, 0], u1, n); R[it + 1] = carry(D.c, [1, 0, 0], c1, n); R[it + 2] = pose(fy, -f.pitch); });
    tails(a, dt, hR, hipAt); a.gR = gR ?? times(R[B.handR], CARRIED); a.gP = gP ?? P[B.handR]; { const sip = a.act.find(x => x.id === 'drink'), w = a.showing ??= {}; w.handR = sip ? 1 : g('handR'); w.handL = g('handL'); w.holds = sip ? 'glass' : a.look.gun;
      // a glass stands up in the hand until it is tipped to drink
      if (sip) { const f = turned(R[B.handR], K.dir.R.f), pl = turned(R[B.handR], K.dir.R.palm), up = Math.max(0, a.headLean * -5), o = pose(face, -up * .9); a.gR = [...o.slice(0, 3), ...scale(o.slice(6), -1).map((v, i) => v * 1), ...o.slice(3, 6)]; a.gP = add(add(P[B.handR], f, .27 * z), pl, .12 * z); } } a.eye = add(P[4], turned(headR, [0, .24 * z, .30 * z])); write(a); a.was = at.slice(); return a;
  }
  /** A place, or null for anything else. The game hands over its own record of someone, in which `look` is what they wear and not what they look at. */
  const spot = v => v?.length >= 3 && v[0] + v[1] + v[2] === v[0] + v[1] + v[2] ? v : null;
  /** The names of the shapes someone is made of, as in bodies-mesh.js: what they wear, and then their two hands, closed on something or open. */
  function wears(a) {
    const l = a.look, w = a.K.mesh === 'woman', b = w ? 'woman' : 'man', gown = l.gown ?? (w && l.kind === 'guest' && l.seed % 3 > 0), hid = l.cover === 'balaclava' || l.cover === 'helmet', o = [`${b}-head`, `${b}-shoe`]; if (gown) o.push('dress', 'dress-skin', 'dress-legs', `${b}-neck`); else { o.push(l.coat ? `${b}-coat` : `${b}-jacket`, `${b}-shirt`, `${b}-neck`, `${b}-trousers`); if (l.coat) o.push(`${b}-jacket`); if (l.tie) o.push(`${b}-tie`); } if (!hid) o.push(w ? ['hair-bun', 'hair-bob', 'hair-long', 'hair-bob'][(l.style ?? 0) % 4] : ['hair-crop', 'hair-slick', 'hair-part', 'hair-crop'][(l.style ?? 0) % 4]); if (l.cover === 'helmet' || l.cover === 'glasses') o.push((w ? 'woman-' : '') + l.cover); return o;
  }
  /** A place on a man's head, in inches, moved to the same place on a woman's: helmets and glasses are made once, on a man. */
  const hers = p => [p[0] * .945, (p[1] - 62.4) * .945 + 58.7, p[2] * .945];
  const hands = a => { const s = a.showing ?? {}, w = a.K.mesh === 'woman' ? 'woman' : 'man'; return [`${w}-${(s.handR ?? (a.gun.hold !== 'none' ? 1 : 0)) > .4 ? 'grip' : 'loose'}-R`, `${w}-${(s.handL ?? 0) > .4 ? 'grip' : 'loose'}-L`]; };
  const dancing = a => a.act.some(x => x.id === 'dance' && x.w > .5);
  /** Where a wrist is, in the gun's frame, and which way that hand's fingers and palm go: the right hand on the grip, the left over it on a pistol, and the left under the front of a long gun. */
  const GRIP = { R: [.010, -.045, -.315], right: [[.33, .06, .94], [-.94, .02, .33]], L: [-.070, -.030, -.275], left: [[-.16, -.10, .98], [.98, .04, .16]], under: [-.150, -.150, -.215], low: [[.36, .26, .90], [.62, .72, -.30]] }, CARRIED = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  /** The skirts of a coat: they hang, follow the legs part of the way, and swing. */
  function tails(a, dt, hR, hipAt) {
    const J = a.K.J, T = a.tail, v = back(hR, [a.v[0], 0, a.v[1]]); for (const [i, it, ib] of [[0, B.thighL, B.tailL], [1, B.thighR, B.tailR]]) { const t = back(hR, turned(a.R[it], [0, -1, 0])), leg = Math.atan2(t[2], -t[1]), h = Math.min(dt, .04); let want = clamp(leg * (leg > 0 ? .80 : .55) - v[2] * .030, -.8, 1.3);
      // on somebody who has fallen the cloth lies down: it never stands up higher than the hips
      if (a.rag) for (let k = 0; k < 10; k++) { const e = turned(hR, turned(pose(0, -want, 0), [0, -1.7, 0]))[1]; if (e < .10) break; want += e * (turned(hR, turned(pose(0, -want - .1, 0), [0, -1.7, 0]))[1] < e ? .35 : -.35); } T[i + 2] += ((want - T[i]) * 90 - T[i + 2] * 9) * h; T[i] += T[i + 2] * h; if (!dt) { T[i] = want; T[i + 2] = 0; } a.R[ib] = times(hR, pose(0, -T[i], clamp(t[0] * .5, -.3, .3) * -1)); a.P[ib] = add(hipAt, turned(hR, sub(J[ib], J[0]))); }
  }
  function write(a) { const M = a.bones, J = a.K.J; for (let i = 0, o = 0; i < N; i++, o += 12) { const R = a.R[i], P = a.P[i], j = J[i]; for (let r = 0; r < 3; r++) { const x = R[r], y = R[3 + r], z = R[6 + r]; M[o + r * 4] = x; M[o + r * 4 + 1] = y; M[o + r * 4 + 2] = z; M[o + r * 4 + 3] = P[r] - x * j[0] - y * j[1] - z * j[2]; } } }

  /* ---------- being hit ---------- */
  /** Pushes them where a round lands: at and way in the place, push about 1 for a pistol round. */
  function jolt(a, at, way, push = 1) {
    // high up it throws them back, low down it folds them over it, and off to one side it turns them
    if (a.rag) { a.rag.shove = { at, way, push }; a.still = false; a.rag.calm = 0; return; } if (!a.set) return; const cR = a.R[2], l = back(cR, unit(way)), p = back(cR, sub(at, a.P[2])), v = a.spring.v, high = clamp((at[1] - a.P[0][1]) / 2, -.6, 1), k = push * 2.4; v[0] += l[2] * k * mix(-.6, 1.3, clamp(high * 1.4)); v[1] += l[0] * k * .8 * clamp(high); v[2] += (p[2] * l[0] - p[0] * l[2]) * k * 2.6; const w = unit(way); v[3] += w[0] * push * 1.1; v[4] -= push * .7; v[5] += w[2] * push * 1.1; if (high > .72) { v[6] += l[2] * k * 1.7; v[7] += l[0] * k * 1.3; }
  }
  /** The gun jumps in their hands. */
  const kick = (a, k = 1) => { a.kick = Math.min(1.3, a.kick + k); };

  /* ---------- where a round meets them ---------- */
  const PARTS = [['head', 'head', null, .30, [0, .10, .04], [0, .42, .06]], ['neck', 'neck', 'head', .19], ['chest', 'chest', null, .50, [0, .22, .06], [0, .62, .02]], ['belly', 'spine', 'chest', .46], ['hip', 'hips', null, .46, [-.16, -.06, 0], [.16, -.06, 0]], ...['L', 'R'].flatMap(s => [['upperarm', `upperarm${s}`, `forearm${s}`, .185], ['forearm', `forearm${s}`, `hand${s}`, .150], ['hand', `hand${s}`, null, .14, null], ['thigh', `thigh${s}`, `shin${s}`, .27], ['shin', `shin${s}`, `foot${s}`, .195], ['foot', `foot${s}`, null, .145, [0, -.12, -.08], [0, -.17, .52]]].map(p => [...p, s]))];
  const THICK = { head: 'head', neck: 'head', chest: 'torso', belly: 'torso', hip: 'torso', upperarm: 'arm', forearm: 'arm', hand: 'arm', thigh: 'leg', shin: 'leg', foot: 'leg' };
  /** The capsules a body is made of, in the place: [{ a, b, r, name, side }]. */
  function volumes(a) {
    const K = a.K; return PARTS.map(p => { const [name, bone, to, r] = p, side = typeof p.at(-1) === 'string' && p.length > 4 && 'LR'.includes(p.at(-1)) ? p.at(-1) : null, i = B[bone], R = a.R[i], P = a.P[i], th = K.thick[THICK[name]] * (K.mesh === 'woman' && name !== 'head' ? .88 : 1); if (to) return { a: P, b: a.P[B[to]], r: r * th, name, side };
      if (name === 'hand') return { a: P, b: add(P, turned(R, K.dir[side].f), .42 * K.size), r: r * th, name, side }; return { a: add(P, turned(R, p[4]), K.size), b: add(P, turned(R, p[5]), K.size), r: r * th, name, side }; });
  }
  /** Where a line goes into and out of one capsule: [in, out] along it, or null. */
  function pierce(from, w, c) {
    const d = sub(c.b, c.a), m = sub(from, c.a), dd = dot(d, d), md = dot(m, d), nd = dot(w, d), mm = dot(m, m), mn = dot(m, w), r2 = c.r * c.r; let i = Infinity, o = -Infinity; const put = t => { if (t < i) i = t; if (t > o) o = t; };
    const A = dd - nd * nd, k = dd * (mm - r2) - md * md, bb = dd * mn - nd * md; if (A > 1e-9) { const D = bb * bb - A * k; if (D >= 0) { const s = Math.sqrt(D); for (const t of [(-bb - s) / A, (-bb + s) / A]) { const y = md + t * nd; if (y >= 0 && y <= dd) put(t); } } }
    for (const e of [c.a, c.b]) { const n = sub(from, e), b = dot(n, w), D = b * b - dot(n, n) + r2; if (D < 0) continue; const s = Math.sqrt(D); for (const t of [-b - s, -b + s]) { const y = md + t * nd; if (e === c.a ? y <= 0 : y >= dd) put(t); } } return o < i || o < 0 ? null : [Math.max(0, i), o];
  }
  /** A line through someone. from, way: in the place, way 1 long. Gives { far, out, at, end, zone, side }: how far along it goes in and comes out, both places, and what it meets first; or null. */
  function shot(a, from, way, most = 400) {
    const w = unit(way), h = a.P[0]; if (!h) return null; { const m = sub(h, from), t = clamp(dot(m, w), 0, most); if (len(sub(add(from, w, t), h)) > 4.4) return null; } const l = []; for (const c of volumes(a)) { const x = pierce(from, w, c); if (x && x[0] < most) l.push([...x, c]); } if (!l.length) return null; l.sort((p, q) => p[0] - q[0]);
    // it goes on through whatever touches what it met first. Of parts met within a finger's width, the one it goes deepest through counts
    let out = l[0][1]; for (const x of l) if (x[0] <= out + .02) out = Math.max(out, x[1]); const first = l.filter(x => x[0] < l[0][0] + .07).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0]; return { far: l[0][0], out, at: add(from, w, l[0][0]), end: add(from, w, out), zone: first[2].name, side: first[2].side };
  }
  /** Where the gun's muzzle is and which way it points. */
  const muzzle = a => ({ at: add(a.gP, turned(a.gR, a.gun.muzzle)), way: a.gR.slice(6) });

  /* ---------- falling ---------- */
  /** What v becomes when a limb that pointed along `from` is swung straight to `to`: how the front of a leg follows it up. Null when it was swung all the way over. */
  function swung(from, to, v) { const k = cross(from, to), c = dot(from, to); if (c < -.86) return null; const a = cross(k, v), b = cross(k, a); return [0, 1, 2].map(i => v[i] + a[i] + b[i] / (1 + c)); }
  /* A body that has given up is some twenty points held together by sticks. Two sets of them are stiff, the hips and the chest, and everything else hangs on those. */
  const PT = ['hipL', 'hipR', 'waist', 'lap', 'shL', 'shR', 'neck', 'breast', 'crown', 'brow', 'elL', 'elR', 'wrL', 'wrR', 'tipL', 'tipR', 'knL', 'knR', 'anL', 'anR', 'toeL', 'toeR'], I = Object.fromEntries(PT.map((n, i) => [n, i])), FAT = [.36, .36, .30, .30, .30, .30, .20, .34, .24, .26, .17, .17, .13, .13, .09, .09, .22, .22, .16, .16, .10, .10], HEAVY = [3, 3, 3, 2, 2.4, 2.4, 2, 2.6, 1.6, 1.2, 1.1, 1.1, .7, .7, .35, .35, 2, 2, 1, 1, .5, .5];
  const STIFF = [['hipL', 'hipR'], ['hipL', 'waist'], ['hipR', 'waist'], ['hipL', 'lap'], ['hipR', 'lap'], ['waist', 'lap'], ['waist', 'shL'], ['waist', 'shR'], ['shL', 'shR'], ['shL', 'neck'], ['shR', 'neck'], ['waist', 'neck'], ['shL', 'breast'], ['shR', 'breast'], ['waist', 'breast'], ['neck', 'breast'], ['neck', 'crown'], ['neck', 'brow'], ['crown', 'brow'], ['shL', 'elL'], ['shR', 'elR'], ['elL', 'wrL'], ['elR', 'wrR'], ['wrL', 'tipL'], ['wrR', 'tipR'], ['hipL', 'knL'], ['hipR', 'knR'], ['knL', 'anL'], ['knR', 'anR'], ['anL', 'toeL'], ['anR', 'toeR']].map(p => p.map(n => I[n]));
  /** Where each point is on someone standing at rest: a bone, and a place in that bone's own frame. */
  const pins = K => { const J = K.J, D = K.dir, z = K.size; return [[B.thighL, [0, 0, 0]], [B.thighR, [0, 0, 0]], [B.spine, [0, 0, 0]], [B.hips, [0, -.02, .42 * z]], [B.upperarmL, [0, 0, 0]], [B.upperarmR, [0, 0, 0]], [B.neck, [0, 0, 0]], [B.chest, [0, .46 * z, .46 * z]], [B.head, [0, .55 * z, -.02]], [B.head, [0, .22 * z, .36 * z]], [B.forearmL, [0, 0, 0]], [B.forearmR, [0, 0, 0]], [B.handL, [0, 0, 0]], [B.handR, [0, 0, 0]], [B.handL, scale(D.L.f, .42 * z)], [B.handR, scale(D.R.f, .42 * z)], [B.shinL, [0, 0, 0]], [B.shinR, [0, 0, 0]], [B.footL, [0, 0, 0]], [B.footR, [0, 0, 0]], [B.footL, [0, -.20 * z, .50 * z]], [B.footR, [0, -.20 * z, .50 * z]]]; };
  /**
   * They fall. at, way, push: the hit that did it, push about 1 for a pistol round and 3 for buckshot up close. over: thrown, with the speed it gives them, [x, y, z]. solids: the place's, for what they fall against.
   * From here on move() lets them drop, and a.still says they have come to rest.
   */
  function fall(a, { at, way = [0, 0, 1], push = 1, over: toss = null, solids = a.solids ?? [] } = {}) {
    if (a.rag || !a.set) return a; const K = a.K, pin = pins(K), n = PT.length, x = new Float64Array(n * 3), o = new Float64Array(n * 3), w = HEAVY.map(m => 1 / m), h = 1 / 120, v = toss ?? [a.v[0] * .85, -.4, a.v[1] * .85], u = unit(way), hit = at ?? a.P[2];
    pin.forEach(([b, p], i) => { const q = add(a.P[b], turned(a.R[b], p)); for (let k = 0; k < 3; k++) x[i * 3 + k] = q[k]; }); const rest = STIFF.map(([i, k]) => { const p = pin[i], q = pin[k], J = K.J, d = sub(add(J[p[0]], p[1]), add(J[q[0]], q[1])); return len(d); }), get = i => [x[i * 3], x[i * 3 + 1], x[i * 3 + 2]], mid = get(I.waist);
    for (let i = 0; i < n; i++) { const p = get(i), d = len(sub(p, hit)), k = push * (.9 + 7.5 * Math.exp(-d * d * 1.9)) * (toss ? .3 : 1), sag = i >= I.knL && i <= I.knR ? 1.2 : 0, ah = a.R[0].slice(6); for (let c = 0; c < 3; c++) o[i * 3 + c] = x[i * 3 + c] - (v[c] + u[c] * k * .62 + ah[c] * sag + (toss && c === 1 ? (p[1] - mid[1]) * -1.5 : 0)) * h; }
    a.rag = { x, o, w, rest, L: { arm: K.upper + K.fore, leg: K.thigh + K.shin }, solids: solids.filter(s => s.at[0] < mid[0] + 9 && s.to[0] > mid[0] - 9 && s.at[2] < mid[2] + 9 && s.to[2] > mid[2] - 9), t: 0, left: 0, calm: 0, tone: toss ? .5 : 1 }; a.still = false; a.blink = 1; a.eyes = [0, 0]; a.gun0 = null; return a;
  }
  function fallOn(a, dt, ground) {
    const G = a.rag; if (a.still) return a; a.floorAt = ground; G.left = Math.min(G.left + Math.min(dt, .05), .06); const floor = ground ?? (() => a.s?.at?.[1] ?? 0); while (G.left >= 1 / 120) { G.left -= 1 / 120; tumble(a, G, 1 / 120, floor); if (a.still) break; } standIn(a, dt); return a;
  }
  function tumble(a, G, h, floor) {
    const { x, o, w, rest } = G, n = PT.length; G.t += h; const drag = 1 - .35 * h, p3 = i => i * 3;
    if (G.shove) { const { at, way, push } = G.shove, u = unit(way); G.shove = null; for (let i = 0; i < n; i++) { const d = Math.hypot(x[i * 3] - at[0], x[i * 3 + 1] - at[1], x[i * 3 + 2] - at[2]), k = push * 5 * Math.exp(-d * d * 3) * h; for (let c = 0; c < 3; c++) o[i * 3 + c] -= u[c] * k; } }
    let fast = 0; for (let i = 0; i < n * 3; i += 3) { for (let c = 0; c < 3; c++) { const v = clamp((x[i + c] - o[i + c]) * drag, -.45, .45); o[i + c] = x[i + c]; x[i + c] += v - (c === 1 ? 32.2 * h * h : 0); fast = Math.max(fast, Math.abs(v)); } }
    // nobody comes to rest kneeling: hips still up in the air go over to one side
    if (G.t > .45 && G.t < 4) { const hx = x[3] - x[0], hz = x[5] - x[2], up = (x[1] + x[4]) / 2 - floor((x[0] + x[3]) / 2, (x[2] + x[5]) / 2), k = smooth(.62, 1.0, up) * 26 * h * h * (G.side ??= x[1] < x[4] ? -1 : 1), l = Math.hypot(hx, hz) || 1; if (k) for (const i of [0, 1, 2, 3]) { x[i * 3] += hx / l * k; x[i * 3 + 2] += hz / l * k; } }
    // muscles let go little by little: joints resist turning, most at first
    const stiff = mix(.10, .035, smooth(0, .8, G.t)); for (const [i, k] of STIFF) for (let c = 0; c < 3; c++) { const v1 = x[i * 3 + c] - o[i * 3 + c], v2 = x[k * 3 + c] - o[k * 3 + c], m = (v2 - v1) * stiff; x[i * 3 + c] += m * .5; x[k * 3 + c] -= m * .5; }
    const pull = (i, k, l, how = 0, s = 1) => { const a3 = i * 3, b3 = k * 3, dx = x[b3] - x[a3], dy = x[b3 + 1] - x[a3 + 1], dz = x[b3 + 2] - x[a3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (how > 0 && d >= l || how < 0 && d <= l) return; const m = (d - l) / d * s / (w[i] + w[k]), p = m * w[i], q = m * w[k]; x[a3] += dx * p; x[a3 + 1] += dy * p; x[a3 + 2] += dz * p; x[b3] -= dx * q; x[b3 + 1] -= dy * q; x[b3 + 2] -= dz * q; };
    /** Keeps point k on the side of i that `dir` points to, by at least `least` feet. */
    const ahead2 = (i, k, dir, least, s = .5) => { const a3 = i * 3, b3 = k * 3, d = (x[b3] - x[a3]) * dir[0] + (x[b3 + 1] - x[a3 + 1]) * dir[1] + (x[b3 + 2] - x[a3 + 2]) * dir[2]; if (d >= least) return; const m = (least - d) * s / (w[i] + w[k]); for (let c = 0; c < 3; c++) { x[a3 + c] -= dir[c] * m * w[i]; x[b3 + c] += dir[c] * m * w[k]; } };
    const P = i => [x[i * 3], x[i * 3 + 1], x[i * 3 + 2]], z = a.K.size;
    for (let it = 0; it < 7; it++) {
      const hipX = unit(sub(P(I.hipR), P(I.hipL))), hf = square(sub(P(I.lap), lerp(P(I.hipL), P(I.hipR), .5)), unit(sub(P(I.waist), lerp(P(I.hipL), P(I.hipR), .5)))), cu = unit(sub(P(I.neck), P(I.waist))), cf = square(sub(P(I.breast), lerp(P(I.waist), P(I.neck), .55)), cu), cd = scale(cu, -1), hd = unit(sub(lerp(P(I.hipL), P(I.hipR), .5), P(I.waist)));
      pull(I.lap, I.breast, 1.02 * z, 1); pull(I.lap, I.breast, 1.62 * z, -1); pull(I.hipL, I.shL, 1.42 * z, 1); pull(I.hipR, I.shR, 1.42 * z, 1); pull(I.hipL, I.shR, 1.95 * z, -1); pull(I.hipR, I.shL, 1.95 * z, -1);                                     // the back bends so far and twists so far
      pull(I.brow, I.breast, .66 * z, 1); pull(I.brow, I.breast, 1.05 * z, -1); for (const s of [I.shL, I.shR]) { pull(I.crown, s, .84 * z, 1); pull(I.brow, s, .60 * z, 1); } // the neck
      for (const [s, sg] of [[0, -1], [1, 1]]) {
        const hip = I.hipL + s, kn = I.knL + s, an = I.anL + s, toe = I.toeL + s, sh = I.shL + s, el = I.elL + s, wr = I.wrL + s, tip = I.tipL + s; pull(hip, an, G.L.leg * .42, 1); pull(sh, wr, G.L.arm * .38, 1); pull(kn, I.breast, 1.05 * z, 1, .5); pull(el, I.waist, .42 * z, 1, .5); pull(wr, I.waist, .40 * z, 1, .5); pull(toe, kn, 1.24 * z, 1, .6); pull(toe, kn, 1.60 * z, -1, .6); pull(tip, el, 1.02 * z, 1, .5);
        ahead2(hip, kn, hf, -.42 * a.K.thigh); ahead2(sh, el, cf, -.62 * a.K.upper); ahead2(hip, kn, scale(hipX, sg), -.30 * a.K.thigh, .4); ahead2(hip, kn, scale(hipX, -sg), -.72 * a.K.thigh, .4);
        // a knee bends one way only: it stays in front of the line from hip to ankle
        { const A = P(hip), C = P(an), K1 = P(kn), l = unit(sub(C, A)), f = swung(hd, l, hf); if (f) { const out = dot(sub(K1, A), f), need = .02; if (out < need) { const m = (need - out) * .5; for (let c = 0; c < 3; c++) { x[kn * 3 + c] += f[c] * m; x[hip * 3 + c] -= f[c] * m * .25; x[an * 3 + c] -= f[c] * m * .5; } } ahead2(an, toe, f, .12 * z, .4); } }
        // an elbow can turn most ways, but a forearm never folds behind the arm it hangs from
        { const f = swung(cd, unit(sub(P(el), P(sh))), cf); if (f) ahead2(el, wr, f, -.25 * a.K.fore, .4); }
      }
      pull(I.knL, I.knR, .34, 1, .6); pull(I.anL, I.anR, .26, 1, .6); STIFF.forEach(([i, k], j) => pull(i, k, rest[j]));
      for (let i = 0; i < n; i++) { const i3 = p3(i), r = FAT[i] * (i < 10 ? a.K.thick.torso : 1); meet(x, i3, r, G.solids); let y = floor(x[i3], x[i3 + 2]) + r;
        // the front of a step stops what comes at it from below, and only what is over a step is lifted onto it
        if (y - x[i3 + 1] > .20) { const y0 = floor(o[i3], o[i3 + 2]) + r; if (y0 < y - .15) { x[i3] = o[i3]; x[i3 + 2] = o[i3 + 2]; y = y0; } } if (x[i3 + 1] < y) x[i3 + 1] = y; }
    }
    // what touches the floor or a wall is held by it
    let move1 = 0; for (let i = 0; i < n; i++) { const i3 = i * 3, r = FAT[i] * (i < 10 ? a.K.thick.torso : 1), down = x[i3 + 1] - floor(x[i3], x[i3 + 2]) < r + .012; if (down) { const k = G.t > 1.4 ? .55 : .30; o[i3] = mix(o[i3], x[i3], k); o[i3 + 2] = mix(o[i3 + 2], x[i3 + 2], k); if (o[i3 + 1] > x[i3 + 1]) o[i3 + 1] = x[i3 + 1]; else o[i3 + 1] = mix(o[i3 + 1], x[i3 + 1], .75); } move1 = Math.max(move1, Math.abs(x[i3] - o[i3]) + Math.abs(x[i3 + 1] - o[i3 + 1]) + Math.abs(x[i3 + 2] - o[i3 + 2])); }
    G.calm = move1 < .0042 ? G.calm + h : 0; if (G.t > 1.2) for (let i = 0; i < n * 3; i++) o[i] = mix(o[i], x[i], clamp((G.t - 1.2) * .012, 0, .12)); if (G.calm > .30 || G.t > 6) a.still = true;
  }
  /** Out of whatever box a ball is in, by the shortest way. */
  function meet(x, i, r, solids) { for (const s of solids) { const p = clamp(x[i], s.at[0], s.to[0]), q = clamp(x[i + 1], s.at[1], s.to[1]), t = clamp(x[i + 2], s.at[2], s.to[2]), dx = x[i] - p, dy = x[i + 1] - q, dz = x[i + 2] - t, d = dx * dx + dy * dy + dz * dz; if (d >= r * r) continue; if (d > 1e-9) { const l = Math.sqrt(d), k = (r - l) / l; x[i] += dx * k; x[i + 1] += dy * k; x[i + 2] += dz * k; } else { const o = [x[i] - s.at[0], s.to[0] - x[i], 1e9, s.to[1] - x[i + 1], x[i + 2] - s.at[2], s.to[2] - x[i + 2]]; let b = 0; for (let k = 1; k < 6; k++) if (o[k] < o[b]) b = k; x[i + (b >> 1)] += (o[b] + r) * (b & 1 ? 1 : -1); } } }
  /** The bones, from where the points are. */
  function standIn(a, dt) {
    const { x } = a.rag, J = a.K.J, R = a.R, Ps = a.P, P = n => { const i = I[n] * 3; return [x[i], x[i + 1], x[i + 2]]; }, hL = P('hipL'), hR = P('hipR'), w = P('waist'), sL = P('shL'), sR = P('shR'), nk = P('neck'), hc = lerp(hL, hR, .5), ex = [1, 0, 0], ey = [0, 1, 0];
    const HR = carry(ex, ey, sub(hR, hL), sub(w, hc)), CR = carry(ey, ex, sub(nk, w), sub(sR, sL)), hj = lerp(J[B.thighL], J[B.thighR], .5); R[0] = HR; Ps[0] = sub(hc, turned(HR, sub(hj, J[0]))); R[1] = between(HR, CR, .5); Ps[1] = w; R[2] = CR; Ps[2] = add(w, turned(R[1], sub(J[2], J[1]))); { const d = sub(nk, add(Ps[2], turned(CR, sub(J[3], J[2])))); Ps[2] = add(Ps[2], d, .5); } Ps[3] = nk; const crown = P('crown'), brow = P('brow'), HD = carry([0, .55, -.02], [0, .22, .36], sub(crown, nk), sub(brow, nk)); R[4] = HD; R[3] = between(CR, HD, .5); Ps[4] = add(nk, turned(R[3], sub(J[4], J[3])));
    for (const s of ['L', 'R']) {
      const k = s === 'L' ? -1 : 1, D = a.K.dir[s], ic = B[`shoulder${s}`], sh = P(`sh${s}`), u = unit(sub(P(`el${s}`), sh)), e = add(sh, u, a.K.upper), f = unit(sub(P(`wr${s}`), e)), wr = add(e, f, a.K.fore), tip = P(`tip${s}`); let n = cross(u, f); const was = turned(R[ic + 1], D.n); if (len(n) < .12) n = was; else if (a.rag.t < .3 && dot(n, was) < 0 && len(n) < .3) n = was; n = unit(n); Ps[ic] = add(Ps[2], turned(CR, sub(J[ic], J[2]))); R[ic] = times(carry(unit(sub(J[ic + 1], J[ic])), ey, unit(sub(sh, Ps[ic])), CR.slice(3, 6)), [1, 0, 0, 0, 1, 0, 0, 0, 1]); Ps[ic + 1] = sh; R[ic + 1] = carry(D.u, D.n, u, n); Ps[ic + 2] = e; R[ic + 2] = carry(D.f, D.n, f, n); Ps[ic + 3] = wr; R[ic + 3] = carry(D.f, D.n, unit(sub(tip, wr)), n);
      const it = B[`thigh${s}`], h = P(`hip${s}`), t = unit(sub(P(`kn${s}`), h)), kn = add(h, t, a.K.thigh), c = unit(sub(P(`an${s}`), kn)), an = add(kn, c, a.K.shin), toe = P(`toe${s}`), hx = swung(HR.slice(3, 6).map(v => -v), unit(sub(an, h)), HR.slice(0, 3)) ?? HR.slice(0, 3); let m = cross(c, t); m = len(m) > .10 && dot(m, hx) > -.2 ? unit(m) : hx; Ps[it] = h; R[it] = carry(D.t, ex, t, m); Ps[it + 1] = kn; R[it + 1] = carry(D.c, ex, c, m); Ps[it + 2] = an; R[it + 2] = carry([0, -.2, .5], ex, sub(toe, an), m);
    }
    tails(a, dt, HR, Ps[0]); a.eye = add(Ps[4], turned(HD, [0, .24, .30]));
    // the gun stays in the hand that held it
    a.gR = times(R[B.handR], a.gun0 ??= times(tr(R[B.handR]), a.gR)); a.gP = add(Ps[B.handR], turned(a.gR, scale(GRIP.R, -1))); write(a);
  }
  /** v, made square to u. */
  const square = (v, u) => unit(sub(v, scale(u, dot(v, u))));
  const tr = R => [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];

  const core = { BONES, B, UP, N, BUILDS, BASE, GUNS, GRIP, PT, STIFF, ACTS: Object.keys(ACTS), look, make, place, move, jolt, kick, fall, volumes, shot, muzzle, swung, wears, hands, hers, math: { turned, back, times, pose, carry, between, unit, sub, add, cross, dot, len, scale, lerp } };
  if (typeof module === 'object') module.exports = core; root.Bodies = core;
})(globalThis);
