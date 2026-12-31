// self.js: the whole body of the one you play, though the view never shows more of it than hands and sleeves. One skeleton of a grown man, what each of
// his joints can do, and how he stands, walks, runs, jumps and lands. It works from the feet up: feet, knees, hips, pelvis, back, shoulder blades, arms,
// hands, with the eye where the game has it. How his legs go is in legs.js, which has to be there first. It draws nothing and asks nobody anything: a body is made with Self.make(), told every frame in a few dozen
// plain numbers what it is doing, and says where all of it is. There can be any number of them, and none knows of another.
//
// The strides he walks and runs by are measured. They are in legs.js, with the names of the people who measured them.
//
// Inches and degrees inside the body, feet and radians in the world, as the game has them. x right, y up, z ahead. A turn to the right is positive.
(function (root) {
  'use strict';
  const Legs = typeof module === 'object' && module.exports ? require('./legs.js') : root.Legs; if (!Legs) return; const { RAD, TAU, clamp, mix, smooth, asin, acos, frac, near } = Legs.math, { G, H, SIDES, LAW, PUSH, TAKEN, STRIDES, law, pace, gait, drawn, footOf, kneeOf } = Legs;
  const { sin, cos, sqrt, abs, min, max, atan2, hypot, exp, floor, sign } = Math;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  /** A turn is nine numbers: where its own right, up and ahead point. yaw to the right, lean forward, roll onto the right side: as bodies.js has it. In radians. */
  const pose = (yaw, lean, roll) => { const cy = cos(yaw), sy = sin(yaw), cp = cos(lean), sp = -sin(lean), c = cos(roll), s = sin(roll), ux = -sy * sp, uz = -cy * sp; return [cy * c - ux * s, -cp * s, -sy * c - uz * s, ux * c + cy * s, cp * c, uz * c - sy * s, sy * cp, sp, cy * cp]; };
  const on = (R, x, y, z) => [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z], off = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];

  /* ---------- the man ---------- */
  /**
   * In inches, in his shoes. He is five foot ten and a half: upright his eye is at 65.6, and with his knees a little bent and his weight a little forward, as somebody stands who
   * expects something, it is at the 64.8 the game looks from (5.4 feet). Shoulders and arms are the ones arms.js has: 7 to each side, 9 under the eye, 12 and 10.5 long.
   * The parts of a leg and a back are those of a man of this height [Drillis and Contini 1966, in Winter].
   */
  const MAN = {
    eye: [0, 1.9, 3.2] /* from the joint the head nods on, between the ears */, neck: [0, 4.9, 1.7] /* from where the neck starts, at the collar, to there */, collar: [0, 10.5, -1.8] /* from the middle of the chest */, shoulder: [7, 8.3, .1], pocket: [4.6, 7.6, 2.3] /* where a butt rests */,
    chest: [0, 6, -.3] /* from the waist */, waist: [0, 3, -.3] /* from the middle of the hips */, ...Legs.LEGS /* hip, thigh, shin and foot */, upper: 12, fore: 10.5, weight: 180 /* pounds */,
  };
  /** How much of the weight is in each part [Winter, Biomechanics, table 4.1]. */
  const WEIGHT = { head: .081, trunk: .497, upper: .028, fore: .022, thigh: .1, shin: .0465, foot: .0145 };

  /* ---------- what a joint can do: one table, for everybody ---------- */
  /** Degrees from hanging straight, lowest and highest. Everybody has their own size; these are the same for all. The blades are in inches. */
  const RANGES = {
    neckTurn: [-80, 80], neckBend: [-45, 45], neckSide: [-45, 45], backTurn: [-45, 45], backBend: [-25, 80], backSide: [-35, 35], bladeAhead: [-1, 3], bladeUp: [-1, 2.5],
    shoulderRaise: [-60, 180], shoulderOut: [-45 /* across the chest */, 180], shoulderTurn: [-90, 70] /* in is up from none */, elbow: [0, 150], forearm: [-80, 80] /* palm up, palm down */, wristBack: [-80, 70], wristSide: [-20, 30] /* to the thumb, to the little finger */,
    hipRaise: [-30, 120], hipOut: [-30, 45], hipTurn: [-45, 45], knee: [0, 135], ankle: [-50, 20] /* toes down, toes up */,
  };
  /** The part of a range that is easy, and the fastest a fit adult turns each joint, in degrees (or inches) a second: about what is seen in sprinting, kicking, jumping and throwing. */
  const EASY = .6, FAST = { neckTurn: 400, neckBend: 300, neckSide: 300, backTurn: 260, backBend: 220, backSide: 200, bladeAhead: 24, bladeUp: 24, shoulderRaise: 750, shoulderOut: 600, shoulderTurn: 900, elbow: 1000, forearm: 1100, wristBack: 900, wristSide: 700, hipRaise: 1000, hipOut: 500, hipTurn: 600, knee: 1500, ankle: 1200 };
  /** How far into its range a joint is: 0 none, .6 the end of what is easy, 1 the end. */
  const used = (name, v) => { const r = RANGES[name]; return r[0] === 0 ? v / r[1] : v < 0 ? v / r[0] : v / r[1]; };
  /** What it costs to hold a joint there: next to nothing while it is easy, then more and more. */
  const toll = u => { const o = u - EASY, e = u - .92; return u * u * .08 + (o > 0 ? o * o * 14 : 0) + (e > 0 ? e * e * 300 : 0); };
  /** Movement goes from joint to joint: each gives what is easy for it, in this order, and only when all have, each goes on to its end. want: how much in all. most: the end of each. Gives the parts. */
  function share(want, most) { const s = sign(want); let left = abs(want); const out = most.map(m => { const v = min(left, m * EASY); left -= v; return v; }); for (let i = 0; i < most.length && left > 0; i++) { const v = min(left, most[i] * (1 - EASY)); out[i] += v; left -= v; } return out.map(v => v * s); }

  /* ---------- how people stand with what they hold ---------- */
  /**
   * right, left: where the balls of the feet are from under the middle of the weight, and which way they point (inches right, inches ahead, degrees). hips, chest: how far they are turned
   * to the right of where the eyes look. lean: the back, forward. poke: the neck, forward of the back. blades: how far the shoulder blades are out. firm: how few degrees the chest gives way for the arms, 11 if it is not said. closer: how many inches what he holds comes back to him as he goes down low, to begin with.
   */
  const STAND = {
    long: { right: [6.6, -2.4, 34], left: [-6, 7.6, 8], hips: 24, chest: 28, lean: 9, poke: 10, blades: .5, closer: 2 } /* a rifle: the left foot in front, the chest a little open, the weight forward */,
    heavy: { right: [6.8, -2.2, 36], left: [-6.2, 7.6, 8], hips: 25, chest: 30, lean: 12, poke: 10, blades: .6, closer: 4 } /* what kicks: a longer step, more into it */,
    pistol: { right: [7.6, 1.5, 12], left: [-7.6, 5.7, -4], hips: 5, chest: 3, lean: 8, poke: 12, blades: 1.3, closer: 4 } /* both arms out alike, the feet as wide as the shoulders */,
    weaver: { right: [6.2, -3.3, 48], left: [-5.4, 8.9, 10], hips: 34, chest: 40, firm: 4, lean: 5, poke: 6, blades: .4, closer: 3 } /* side on, one arm pushes and the other, bent, pulls: it is the turned chest that makes it so */,
    knife: { right: [6, -2.7, 36], left: [-5.6, 7.3, 6], hips: 24, chest: 18, lean: 8, poke: 4, blades: .3 },
    sword: { right: [4.6, 7.6, 6], left: [-4.8, -1.8, -24], hips: -10, chest: -4, lean: 5, poke: 0, blades: .8 } /* in both hands: the right foot in front, as the right hand is */,
    fence: { right: [2.4, 11.9, 2], left: [-3, -6.3, -74], hips: -48, chest: -46, lean: 2, poke: 0, blades: .4 } /* in one hand: side on, right shoulder first */,
    empty: { right: [4.8, 3, 8], left: [-4.8, 3, -8], hips: 0, chest: 0, lean: 5, poke: 7, blades: 0 } /* bolt upright his knees would have to give an inch: the eyes are 5.4 ft up, wherever he looks from */,
  };

  /** How far from the shoulders a hand has to be, about: hands held low are not far away. */
  const from = h => h ? hypot(h[0], min(0, h[1] + 8), h[2]) : 0;

  /* ---------- jumping, as things fall ---------- */
  /**
   * What a fit adult in a suit gets off the ground at once, with a gun in their hands: 8 inches from standing, 13 off one foot at a run. Physics, not from the recordings, which have small hops only.
   * A full jump takes longer than a game can wait: active men get 39 centimeters (15 inches) up, but go down and push for .67 of a second first (countermovement jump, hands on the hips, pmc.ncbi.nlm.nih.gov/articles/PMC10464753, tables 1 and 2). This is off the ground after .28.
   * At a sprint a foot is down for a sixth of a second only: then they go down less and push for less time, and the feet leave as fast.
   * fall: how much of their weight they let go of first (1 would be falling freely), load: for how long, up: inches a second as the feet leave, toes: from flat feet to the tips of the toes, soft: how stiff the legs are that catch them, bow: how many degrees the back goes forward for every inch they sink, before a jump and after it. arms: empty hands go back as he sinks, forward and up as he pushes off (that is a good part of a jump), and hang in front of him as he falls and lands: how many degrees more at the shoulder, and at the elbow. The recorded hops sink six inches in a fifth of a second as they land; from a foot up this sinks a little further.
   */
  const JUMP = { still: { fall: .8, load: .09, up: 80 }, moving: { fall: .9, load: .07, up: 100 }, toes: 3, soft: 4.1, bow: [2.4, 3.6], arms: { back: [-46, 10], up: [20, 66], fall: [5, 50], down: [12, 38] } };
  /** The way off the ground: down for a moment, then a push that is as hard all the way until the toes leave. brisk: how much of the time there is for going down, y and v: where the body is already, in inches. y, w: how low and how fast after that, push: how long the push takes. */
  const takeOff = (j, brisk = 1, y = 0, v = 0) => { const load = j.load * brisk, a = j.fall * G, y1 = y + v * load - a * load * load / 2, w = v - a * load; return { load, a, y0: y, v0: v, y: y1, w, push: 2 * (JUMP.toes - y1) / (j.up + w), up: j.up }; }, HURRY = .55;
  const high = (up = JUMP.still.up) => up * up / (2 * G);
  /** How far up somebody is t seconds into going over a wall, in inches. */
  const risen = (w, t) => max(0, JUMP.moving.up * t - G * t * t / 2 + (t > w.hand[0] ? w.part * G * (min(t, w.hand[1]) - w.hand[0]) ** 2 / 2 + (t > w.hand[1] ? w.part * G * (w.hand[1] - w.hand[0]) * (t - w.hand[1]) : 0) : 0));
  /**
   * Over a wall with a hand on it. tall and deep: the wall's, in feet. speed: how fast they come. Off one foot; a hand takes a part of the weight for as long as it is on the wall; before and after that they only fall.
   * Gives can (nobody carries more than nine tenths of their weight on an arm, or gets over what is higher than their chest), the seconds it takes, how far before the wall they leave the ground, and when they are over it.
   */
  function vault({ tall, deep = .8, speed = 8 }) {
    const up = JUMP.moving.up, clear = max(0, (tall + .35) * 12 - 38.4) /* the seat goes over it, the legs beside */, from = 1.5 + tall * .5; let w; for (let v = max(4, speed * .86); ; v -= .25) { /* the higher it is the slower they go over it */
      const tm = (from + deep / 2) / v, t0 = max(.06, (from - 2.3) / v), part = max(0, (G * tm - up) / (G * (tm - t0))) /* as much as makes the middle of the wall the top of the way */, tall1 = up * tm - G * tm * tm / 2 + part * G * (tm - t0) ** 2 / 2; w = { tall, deep, speed: v, from, hand: [t0, tm + .1], part, clear, high: tall1, over: [from / v, (from + deep) / v], time: 0, can: part <= .9 && tall1 >= clear }; if (w.can || part > .9 || v <= 4) break;
    }
    let T = w.hand[1]; while (risen(w, T) > 0 && T < 3) T += 1 / 480; w.time = T; return w;
  }

  /* ---------- the parts of the body, one after the other ---------- */
  /** From the eye down to the hips: q has the eye (inches, in the frame of the body) and how head, neck, chest and hips are turned (radians). Bones have the lengths they have; where the hips come to be follows. */
  function trunk(q, man) {
    const Rh = pose(q.headYaw, q.headLean, q.headRoll), a = on(Rh, man.eye[0], man.eye[1], man.eye[2]), head = [q.eye[0] - a[0], q.eye[1] - a[1], q.eye[2] - a[2]], Rn = pose((q.headYaw + q.chestYaw) / 2, q.neckLean, q.neckSide), b = on(Rn, man.neck[0], man.neck[1], man.neck[2]), neck = [head[0] - b[0], head[1] - b[1], head[2] - b[2]];
    const Rc = pose(q.chestYaw, q.chestLean, q.chestSide), c = on(Rc, man.collar[0], man.collar[1], man.collar[2]), chest = [neck[0] - c[0], neck[1] - c[1], neck[2] - c[2]], Rs = pose((q.chestYaw + q.hipYaw) / 2, (q.chestLean + q.hipLean) / 2, (q.chestSide + q.hipSide) / 2), d = on(Rs, man.chest[0], man.chest[1], man.chest[2]), waist = [chest[0] - d[0], chest[1] - d[1], chest[2] - d[2]];
    const Rp = pose(q.hipYaw, q.hipLean, q.hipSide), e = on(Rp, man.waist[0], man.waist[1], man.waist[2]), hips = [waist[0] - e[0], waist[1] - e[1], waist[2] - e[2]]; return { Rh, Rn, Rc, Rs, Rp, head, neck, chest, waist, hips };
  }
  /** A shoulder, on a chest, with its blade slid ahead and drawn up. */
  const shoulderOf = (t, o, ahead, up, man) => { const s = on(t.Rc, o * (man.shoulder[0] - ahead * .22), man.shoulder[1] + up, man.shoulder[2] + ahead); return [t.chest[0] + s[0], t.chest[1] + s[1], t.chest[2] + s[2]]; };
  const limb = () => ({ elbow: [0, 0, 0], raise: 0, out: 0, turn: 0, bent: 0, twist: 0, back: 0, little: 0, short: 0, cost: 0 });
  /** What an arm's joints are at, from its elbow E: names as in RANGES. twist, back and little are measured as arms.js does. */
  function jointsOf(S, E, W, way, o, Rc, a) {
    const d = unit([E[0] - S[0], E[1] - S[1], E[2] - S[2]]), f = unit([W[0] - E[0], W[1] - E[1], W[2] - E[2]]), b = off(Rc, d), c = off(Rc, f); a.bent = acos(dot(d, f)) / RAD; a.out = asin(b[0] * o) / RAD; a.raise = atan2(b[2], -b[1]) / RAD * smooth(0, .3, hypot(b[1], b[2]));
    // Turned in its socket: how far the forearm is from where it would point had the arm swung there from hanging without turning. An arm that is held out ahead turns in more easily and out less.
    const w = b[2] / max(.05, 1 - b[1]), r = [-w * b[0], -w * (b[1] - 1), 1 - w * b[2]], n = cross(b, r); a.turn = near(atan2(dot(c, n) * o, dot(c, r)) - 50 * RAD * max(0, b[2])) / RAD * (way ? 1 : smooth(6, 32, a.bent)); if (!way) { a.back = a.little = a.twist = 0; return a; }
    const h1x = way[0], h1y = way[1], h1z = way[2], h2x = way[3], h2y = way[4], h2z = way[5], h0x = (h2y * h1z - h2z * h1y) * o, h0y = (h2z * h1x - h2x * h1z) * o, h0z = (h2x * h1y - h2y * h1x) * o, q0 = f[0] * h0x + f[1] * h0y + f[2] * h0z, q1 = f[0] * h1x + f[1] * h1y + f[2] * h1z, q2 = f[0] * h2x + f[1] * h2y + f[2] * h2z; a.back = atan2(-q2, q1) / RAD; a.little = atan2(-q0, hypot(q1, q2)) / RAD;
    const gk = -dot(d, f), k = unit([-d[0] - f[0] * gk, -d[1] - f[1] * gk, -d[2] - f[2] * gk]), inw = cross(f, k), t = [-h0x + f[0] * q0, -h0y + f[1] * q0, -h0z + f[2] * q0]; a.twist = atan2(dot(t, inw) * o, dot(t, k)) / RAD; return a;
  }
  /**
   * An arm from the shoulder S to the wrist W. o: 1 right, -1 left. way: which way the hand points and which way its back faces, or null for a hand that hangs as the arm does. Rc: the chest it hangs on. out: how far the elbow is swung out from hanging, in degrees.
   * cost: how much of a strain it is.
   */
  function armOf(S, W, way, o, Rc, out, man, a = limb()) {
    const U = man.upper, F = man.fore, x = W[0] - S[0], y = W[1] - S[1], z = W[2] - S[2], far = hypot(x, y, z) || 1, l = clamp(far, 5, U + F - .02), ux = x / far, uy = y / far, uz = z / far, e = (U * U + l * l - F * F) / (2 * l), h = sqrt(max(0, U * U - e * e));
    // hanging: down, and a little to the back, which is where an elbow goes when the arm itself hangs
    const bx = -Rc[6] * .25, by = -1 - Rc[7] * .25, bz = -Rc[8] * .25, k = bx * ux + by * uy + bz * uz; let dx = bx - ux * k, dy = by - uy * k, dz = bz - uz * k; const dl = hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl; const co = cos(out * RAD), si = sin(out * RAD) * o, px = dx * co + (uy * dz - uz * dy) * si, py = dy * co + (uz * dx - ux * dz) * si, pz = dz * co + (ux * dy - uy * dx) * si, E = a.elbow;
    E[0] = S[0] + ux * e + px * h; E[1] = S[1] + uy * e + py * h; E[2] = S[2] + uz * e + pz * h; a.short = max(0, far - U - F); jointsOf(S, E, [S[0] + ux * l, S[1] + uy * l, S[2] + uz * l], way, o, Rc, a);
    const v = off(Rc, [E[0] - S[0], E[1] - S[1], E[2] - S[2]]), ribs = max(0, 4.6 - v[0] * o - man.shoulder[0]) * (v[2] < 4 ? 1 : .15) /* the ribs are in the way of an elbow */;
    a.cost = toll(used('shoulderRaise', a.raise)) + toll(used('shoulderOut', a.out)) + toll(used('shoulderTurn', a.turn)) + toll(abs(a.bent - 75) / 92) + toll(used('forearm', a.twist)) + toll(used('wristBack', a.back)) * 1.2 + toll(used('wristSide', a.little)) + a.short * a.short * 30 + a.short * 12 + ribs * ribs * .05 + max(0, l - (U + F) * .975) ** 2 * 3 + (out / 90) ** 2 * .25; return a;
  }

  /* ---------- a body ---------- */
  const KEYS = ['turn', 'lean', 'side', 'poke', 'tilt', 'aheadR', 'upR', 'aheadL', 'upL', 'outR', 'outL', 'closer'], K = KEYS.length;
  /** What the upper body can give, to reach what the hands do: the chest turned, leaned and bent to the side, the neck forward and to the side, both blades ahead and up, both elbows out, and, down low, how many inches closer to the eye all that is held comes. The farthest each goes, the step it is tried at, and how fast it moves. */
  const ENDS = [[-62, 62], [-46, 46], [-16, 16], [-10, 40], [-24, 24], [-.8, 2.9], [-.8, 2.3], [-.8, 2.9], [-.8, 2.3], [-35, 85], [-35, 85], [0, 4]], TRY = [3, 2, 1.5, 3, 2, .25, .2, .25, .2, 6, 6, 1], QUICK = [170, 120, 90, 150, 130, 16, 16, 16, 16, 420, 420, 30];
  /** From the lean of the recordings, the line from the hips to the neck, to what the back is told here: that line gets .785 of it and stands 2.8 degrees back when nobody moves. */
  const SPINE = { more: 1.24, from: 3.2 };
  /** Aiming a long gun: how far the head tilts toward the stock, in degrees (my estimate). */
  const CHEEK = 11;
  /** Down low, one knee over the ground: how much further the chest and the hips lean (degrees). What the feet do there is in legs.js. */
  const LOW = { chest: 54, free: 49 /* with empty hands or a blade */, hips: -8, ...Legs.LOW, go: { chest: 76, armed: 62, hips: -4, ...Legs.LOW.go } };
  /** What a frame needs of how somebody moves, in the order it is kept: the eye from over the place (3), the hips' turn and side, the lean from moving, what the chest turns and leans with the steps, both feet (x y z yaw pitch), both arms swinging (arm, elbow), breath, how high all of it is (feet: the floor, smoothed, and how far off it), then KEYS, how far empty hands have come to rest on the legs, and whether the right knee is the one in front. */
  const Q = { eye: 0, hipYaw: 3, hipSide: 4, lean: 5, chest: 6, side: 7, foot: 8, arm: 18, breath: 22, base: 23, key: 24, lies: 24 + K, front: 25 + K, size: 26 + K };
  /**
   * What a body is told: all of it plain numbers, so it can go over a line as it is. at: the floor under it (feet). v: feet a second. yaw, pitch: where it looks (radians, pitch up). crouch, aim, calm: 0 to 1. aside: how far the eye is leaned to the right (feet).
   * hold: one of STAND. load: pounds in the hands. right, left: the wrist from the eye, as the view has it (inches), which way the hand points, and which way its back faces: nine numbers, three when only the place matters, or null for a hand with nothing to do. butt: where the end of a stock is, or null.
   * jump: 1 to jump. vault: null, or how tall and deep the wall is. limp: -1 left leg to 1 right leg. heavy: 0 to 1, tired or loaded down.
   * tread: null, or the question what is under a foot at x, z: [how high, 0 for open floor, 1 or 2 for a step along x or z, where that begins, where it ends], as Maps.treadAt answers it. `at` goes up a stair on its slope, half a step under the steps.
   */
  const still = () => ({ at: [0, 0, 0], v: [0, 0], yaw: 0, pitch: 0, crouch: 0, aside: 0, aim: 0, calm: 0, hold: 'empty', load: 0, right: null, left: null, butt: null, jump: 0, vault: null, limp: 0, heavy: 0, tread: null });

  function make({ man = MAN, strides = STRIDES, stand = STAND, eyes = 64.8, low = 39.6, seed = 0 } = {}) {
    const copy = d => ({ ...still(), ...d, at: [...(d.at ?? [0, 0, 0])], v: [...(d.v ?? [0, 0])], right: d.right ? [...d.right] : null, left: d.left ? [...d.left] : null, butt: d.butt ? [...d.butt] : null, vault: d.vault ? [...d.vault] : null });
    const legs = Legs.make({ man, strides }), { cur, sunk, at0, land, leave } = legs, q = new Float64Array(Q.size), arms = [limb(), limb()], out = { P: {}, angles: {}, steps: [] }; let s = null /* what the legs remember, and all of the rest beside it */, was = null /* what it was told last */, before = new Float64Array(Q.size), now = new Float64Array(Q.size);

    /* ----- how the upper body fits itself to what the hands do ----- */
    /** How head, neck, chest and hips are turned for these twelve numbers (k, from i on). hip: how far the hips are turned from where it looks. The back takes some of a look up or down, the neck most of it, the eyes the rest. */
    const bare = d => d.hold === 'empty' || d.hold === 'sword' || d.hold === 'fence' || d.hold === 'knife' ? 1 : 0;
    function upper(k, i, d, hip, lean, extra, tip, eye) {
      const go = s ? s.go * s.go * (3 - 2 * s.go) : 0, up = -d.pitch, side = k[i + 2] * RAD + (d.aside ? asin(clamp(d.aside * 12 * .62 / 27, -.42, .42)) : 0), chest = clamp((k[i + 1] + lean) * RAD + up * .22 + d.crouch * mix(mix(LOW.chest, LOW.free, s?.bare ?? bare(d)), d.right || d.left ? LOW.go.armed : LOW.go.chest, go) * RAD, -.42, 1.25), headLean = chest + clamp(up * .75 - chest, -.66, .66);
      return { eye: d.aim ? [eye[0] - 1.25 * d.aim, eye[1], eye[2]] : eye /* it is the right eye that aims, and the middle of the head is to the left of it */, headYaw: 0, headLean, headRoll: k[i + 4] * .45 * RAD + side * .35 + (d.butt ? CHEEK * d.aim * RAD : 0), neckLean: (chest + headLean) / 2 + k[i + 3] * RAD, neckSide: k[i + 4] * RAD + side * .6, chestYaw: k[i] * RAD + extra, chestLean: chest, chestSide: side + tip, hipYaw: hip, hipLean: (chest - lean * RAD) * .46 + lean * .8 * RAD + d.crouch * mix(LOW.hips, LOW.go.hips, go) * RAD, hipSide: side * .25 };
    }
    /** What the view has, put into the frame of the body. */
    const seen = (h, eye, Rv) => { const p = on(Rv, h[0], h[1], h[2]), a = on(Rv, h[3] || 0, h[4] || 0, h[5] || 0), b = on(Rv, h[6] || 0, h[7] || 0, h[8] || 0); return { at: [eye[0] + p[0], eye[1] + p[1], eye[2] + p[2]], way: h.length > 3 ? [a[0], a[1], a[2], b[0], b[1], b[2]] : null }; };
    const handsOf = d => { const Rv = pose(0, -d.pitch, 0), eye = [0, 0, 0]; return [d.right && seen(d.right, eye, Rv), d.left && seen(d.left, eye, Rv), d.butt && on(Rv, d.butt[0], d.butt[1], d.butt[2]), mix(.12, 1, d.aim), on(Rv, 0, 0, 1)]; }, back = (p, a, n) => n ? [p[0] - a[0] * n, p[1] - a[1] * n, p[2] - a[2] * n] : p;
    const sq = (v, w) => v * v / (w * w), taught = d => stand[d.hold] ?? stand.empty;
    /** What it costs to stand like this: back and neck, and how far it is from how one is taught to stand. t: the trunk that comes of it. */
    function backCost(k, d, T, hip, t) {
      const u = t.u, up = t.hips[1] + mix(eyes, low, d.crouch); return toll(abs(u.chestYaw - hip) / RAD / 45) * 1.5 + toll(abs(k[0]) / 80) + toll(max(0, u.chestLean - u.hipLean) / RAD / 80) + toll(abs(u.headLean - u.chestLean) / RAD / 45) + toll(abs(u.chestSide) / RAD / 35) + toll(abs(k[4]) / 45) + sq(k[0] - T.chest, T.firm ?? 11) + sq(k[1] - T.lean, 7 + 9 * d.crouch) + sq(max(0, -5 - k[1]) * (1 - d.crouch), 3) /* nobody leans back from what he holds */ + sq(k[2], 6) + sq(k[3] - T.poke, 12) + sq(k[4], 11)
        + sq(max(0, up - man.thigh - man.shin - man.ankle - 1.2), 1.6) /* hips no higher than the legs reach */ + sq(max(0, (s && s.on ? 22.5 : 19.5) - up), 1.4) /* and not on the heels */ + sq(max(0, up - 20.4) * d.crouch * (1 - (s ? s.go : 0)), .6) /* on one knee, so low that it is on the floor */;
    }
    /** And one arm: i 0 the right one, which has the butt in its shoulder too, 1 the left one. */
    function armCost(k, i, d, T, t, hands) {
      const j = 5 + i * 2, o = i ? -1 : 1, h = hands[i]; let c = sq(k[j] - T.blades, 1.5) + sq(k[j + 1] - .1, 1); if (h) c += armOf(shoulderOf(t, o, k[j], k[j + 1], man), back(h.at, hands[4], k[11] * d.crouch), h.way, o, t.Rc, k[9 + i], man, arms[i]).cost;
      if (!i && hands[2]) { const b = back(hands[2], hands[4], k[11] * d.crouch), p = off(t.Rc, [b[0] - t.chest[0], b[1] - t.chest[1], b[2] - t.chest[2]]), x = p[0] - man.pocket[0] + k[5] * .2, y = p[1] - man.pocket[1] - k[6], z = p[2] - man.pocket[2] - k[5]; c += hands[3] * (sq(max(0, abs(x) - .9), 1.6) + sq(max(0, abs(y) - 1.2), 2) + sq(z < 0 ? z * 1.6 : z, 1.8)); } return c;
    }
    const NONE = [0, 0, 0], held = (k, d, hip, lean) => { const u = upper(k, 0, d, hip, lean, 0, 0, NONE), t = trunk(u, man); t.u = u; return t; }, cost = (k, d, T, hip, lean, hands) => { const t = held(k, d, hip, lean); return backCost(k, d, T, hip, t) + armCost(k, 0, d, T, t, hands) + armCost(k, 1, d, T, t, hands) + sq(k[11] * d.crouch, 2.4); };
    /** Betters one of the twelve numbers a little: tries it a step up and a step down, and goes where a bowl through the three is lowest. What is only of one arm is only tried with that arm. */
    function better(k, i, d, T, hip, lean, hands, wide) {
      const e = ENDS[i], st = TRY[i] * wide, v = k[i], t = i > 4 ? held(k, d, hip, lean) : null, side = i === 5 || i === 6 || i === 9 ? 0 : 1, f = x => { k[i] = x; return i === 11 ? armCost(k, 0, d, T, t, hands) + armCost(k, 1, d, T, t, hands) + sq(x * d.crouch, 2.4) : t ? armCost(k, side, d, T, t, hands) : cost(k, d, T, hip, lean, hands); };
      const c0 = f(v), a = max(e[0], v - st), b = min(e[1], v + st), ca = f(a), cb = f(b), den = ca + cb - 2 * c0; let to = v; if (b - v > st * .999 && v - a > st * .999 && den > 1e-9) to = clamp(v + st * .5 * (ca - cb) / den, a, b); else if (ca < c0 || cb < c0) to = ca < cb ? a : b; k[i] = to; if (to !== v && to !== a && to !== b && f(to) > c0) k[i] = v; return k[i] - v;
    }
    /** How to stand for what it is told, worked out in one go: for taking something up, and for tables. */
    function brace(d) {
      const T = taught(d), hip = T.hips * RAD, hands = handsOf(d), k = [T.chest, T.lean, 0, T.poke, 0, T.blades, .1, T.blades, .1, 15, 15, T.closer ?? 0], elbows = () => { for (const i of [0, 1]) if (hands[i]) { let best = 1 / 0, to = k[9 + i]; for (let o = -30; o <= 80; o += 10) { k[9 + i] = o; const c = cost(k, d, T, hip, 0, hands); if (c < best) { best = c; to = o; } } k[9 + i] = to; } };
      elbows(); for (let n = 0; n < 60; n++) { if (n === 8) elbows(); let m = 0; for (let i = 0; i < K; i++) if (i < 9 && (i < 5 || hands[i < 7 ? 0 : 1]) || (i === 9 || i === 10) && hands[i - 9] || i === 11 && d.crouch) m = max(m, abs(better(k, i, d, T, hip, 0, hands, n < 14 ? 1.6 : n < 34 ? .7 : .25)) / TRY[i]); else k[i] = i === 11 ? T.closer ?? 0 : i > 8 ? 15 : 0; if (n > 34 && m < .004) break; } return k;
    }

    /* ----- starting ----- */
    function begin(d) {
      const T = taught(d), k = brace(d); s = Object.assign(legs.begin(d, T), { rest: 0, sink: 0, sinkV: 0, wish: 0, asked: false, lean: 0, breath: seed, effort: 0, goal: [...k], key: [...k], keyV: k.map(() => 0), turn: 0, told: 0, view: 0, hand: 0, same: 0 });
      const e = { ...d, v: [0, 0], jump: 0, vault: null }; was = d; s.vx = s.vz = 0; for (let i = 0; i < 150; i++) { tick(e); if (i < 90 && !s.on) legs.settle(); } s.t = 0; s.tidy = 0; tick(e); s.t = 0; before.set(now); q.set(now); legs.heard();
    }

    /* ----- one step of a hundred and twentieth of a second ----- */
    function tick(d) {
      const T = taught(d), F = s.feet, ground = s.mode === 0, cy = cos(d.yaw), sy = sin(d.yaw), trail = i => s.on && i === s.foot; { const b = bare(d); s.bare ??= b; s.bare += (b - s.bare) * (1 - exp(-H / .12)); }
      legs.walk(d, T, d.yaw + s.key[0] * RAD); const sp = hypot(s.vx, s.vz);

      /* jumping: down first, then a push that is as even as it is hard, then nothing but falling. On the run it goes off the foot that is down. */
      const ask = d.jump || d.vault ? 1 : 0; if (ask && !s.asked && ground) { s.wish = .5; s.wall = d.vault ? vault({ tall: d.vault[0], deep: d.vault[1], speed: sp }) : null; if (s.wall && !s.wall.can) { s.wall = null; s.wish = 0; } } s.asked = !!ask;
      if (s.wish > 0 && ground) { s.wish -= H; const i = !F[0].down ? 1 : !F[1].down ? 0 : s.f[0] < s.f[1] ? 0 : 1; const time = b => { const o = takeOff(JUMP.moving, b); return o.load + o.push; }, quick = s.wall ? clamp(s.du[i] / s.beat * .8 / time(1), HURRY, 1) /* a wall is no surprise: he goes for it from a whole step */ : HURRY, least = time(quick), left = (s.du[i] - s.f[i]) / s.beat; if (s.on ? F[i].down && left > least /* the foot that is down now will do, if it stays down just long enough */ : F[0].down && F[1].down) { const waited = clamp((.5 - s.wish) / .15) /* who had to wait for this step does not take their time on it too */; s.mode = 1; s.clock = 0; s.foot = i; s.wish = 0; s.kind = s.on ? 'moving' : 'still'; s.hop = takeOff(JUMP[s.kind], s.on ? clamp(mix(quick, 1, min(1 - waited, (left - least) / (time(1) - least + 1e-6))), quick, 1) : 1, s.sink, clamp(s.sinkV, -20, 20)); } }
      const j = s.hop; if (s.mode === 1) { s.clock += H; const t = min(s.clock, j.load); s.sink = j.y0 + j.v0 * t - j.a * t * t / 2; if (s.clock >= j.load) { s.mode = 2; s.clock -= j.load; s.push = j.push; s.sink = j.y + j.w * s.clock; } }
      else if (s.mode === 2) { s.clock += H; const t = min(s.clock, s.push); s.sink = j.y + j.w * t + (j.up - j.w) / s.push * t * t / 2; if (s.clock >= s.push) { s.sink = JUMP.toes; s.air = 0; s.up = j.up; s.wall = s.wall && vault(s.wall); leave(s.wall ? s.wall.time : 2 * j.up / G); } }
      else if (s.mode === 3) {
        const a0 = s.air; s.clock += H; s.phase += s.turnBy * H; if (s.wall) { s.air = risen(s.wall, s.clock); s.up = (s.air - a0) / H; } else { s.air = s.air + s.up * H - G * H * H / 2; s.up -= G * H; } if (s.clock >= s.left - 1e-9 || s.air <= 0 && s.up < 0) {
          const v = min(0, s.up); s.air = 0; s.up = 0; s.mode = 0; s.sinkV = v; s.clock = 0; s.wall = null; const lead = 1 - s.foot; for (let i = 0; i < 2; i++) if (!trail(i)) land(F[i], i, .35 - v / 160); if (s.on) { const f = F[s.foot], p = frac(at0(lead) - at0(s.foot)); s.phase = floor(s.phase - at0(lead) + .5) + at0(lead) + 1e-9; s.f[lead] = 0; s.f[s.foot] = p; } s.tidy = .25;
        }
      }
      legs.level(d);
      if (s.mode === 0) { const w = JUMP.soft; s.sinkV += (-w * w * s.sink - 2 * w * s.sinkV) * H; s.sink += s.sinkV * H; }

      /* the upper body: what the arms ask of it now, a little better every step, and as fast as a back moves. With nothing in the hands the hips turn first, then the back, then the neck. */
      const leans = (s.go > 0 ? (d.right || d.left ? cur('lean', s.phase) : cur('lean', s.phase) * SPINE.more + SPINE.from) * s.go : 0) * (d.right || d.left ? mix(.55, mix(.85, mix(.38, .85, smooth(25.5, 20, max(from(d.right), from(d.left)))), smooth(5.5, 7.6, sp)), s.run) : 1) + clamp((s.ax * sy + s.az * cy) * 12 / G / RAD * .75, -10, 16) * (1 - (d.right || d.left ? 1 : .8) * d.crouch) /* low he is leaning already, and with a weapon his arms have nothing left for more */; const bow = max(0, -s.sink - .8) * JUMP.bow[s.mode ? 0 : 1] * (d.right || d.left ? .5 : 1) * (1 - d.crouch) * mix(1, s.mode ? 0 : .4, s.go) * (s.mode === 2 ? 1 - smooth(0, .45, s.clock / s.push) /* straight again before he leaves the ground */ : 1); s.lean += (leans + bow - s.lean) * (1 - exp(-H / .07));
      const h = d.right, g = d.left, told = (h ? h[0] + h[1] * 3 + h[2] * 7 + (h[3] || 0) * 5 + (h[7] || 0) : 0) + (g ? g[0] * 11 + g[1] * 13 + g[2] * 17 + (g[4] || 0) * 5 + (g[8] || 0) : 0) + d.crouch * (s.on ? 37 : 29) + d.aside * 31 + T.hips, view = d.pitch * 19 + d.aim * 23; s.hand = told === s.told ? s.hand + 1 : 0; s.told = told; s.same = view === s.view && s.hand ? s.same + 1 : 0; s.view = view;
      if (!h && !g) { const r = share(near(d.yaw - s.hipYaw) / RAD, [45, 80]); for (let i = 0; i < K; i++) s.goal[i] = i ? [0, mix(T.lean, 2, s.run), 0, mix(T.poke, 0, s.run) /* running, the gait itself has him lean */, 0, 0, 0, 0, 0, 15, 15, 0][i] : -r[1]; }
      else if (s.same < 160) { const hands = handsOf(d), hip = near(s.hipYaw - d.yaw); for (let i = s.hand < 30 ? 4 : s.same < 30 ? 2 : 1; i > 0; i--) { const k = s.turn = (s.turn + 1) % K, x = k === 5 || k === 6 || k === 9 ? !h : k === 7 || k === 8 || k === 10 ? !g : k === 11 ? !d.crouch : false; if (x) s.goal[k] = k === 11 ? T.closer ?? 0 : k > 8 ? 15 : 0; else better(s.goal, k, d, T, hip, s.lean, hands, 1); } }
      for (let i = 0; i < K; i++) { const w = (i > 8 ? 16 : 13) * (s.same < 40 ? 1.5 : 1); s.keyV[i] = clamp(s.keyV[i] + (w * w * (s.goal[i] - s.key[i]) - 2 * w * s.keyV[i]) * H, -QUICK[i], QUICK[i]); s.key[i] += s.keyV[i] * H; }

      { const A = JUMP.arms, k = mix(1, .35, s.go) * (1 - d.crouch), low = clamp((-s.sink - .8) / 3.2), to = s.mode === 1 ? A.back : s.mode === 2 ? A.up : s.mode === 3 ? A.fall : A.down, on1 = s.mode ? k : k * low, w = s.mode === 1 || s.mode === 2 ? 17 : 9; s.arms ??= [0, 0, 0, 0]; for (let j = 0; j < 2; j++) { s.arms[j + 2] += (w * w * (to[j] * on1 - s.arms[j]) - 2 * w * s.arms[j + 2]) * H; s.arms[j] += s.arms[j + 2] * H; } }
      { const first = T.right[1] > T.left[1] ? 1 : 0, to = d.crouch > .5 && !s.on && ground ? 1 : 0, w = to ? 3 : 7; if (s.lies === undefined) { s.lies = to; s.liesV = 0; s.front = first; s.frontV = 0; } s.liesV += (w * w * (to - s.lies) - 2 * w * s.liesV) * H; s.lies += s.liesV * H; s.frontV += (w * w * (first - s.front) - 2 * w * s.frontV) * H; s.front += s.frontV * H; now[Q.lies] = clamp(s.lies); now[Q.front] = clamp(s.front); }
      /* breath: quicker after running, and in step with the feet while they run */
      const work = clamp(sp / 18 + d.heavy * .2); s.effort += (work - s.effort) * H * (work > s.effort ? .12 : .035); s.breath += H * (s.run > .5 && s.on ? s.beat / 2 : mix(.24, .7, s.effort));

      /* the eye: over the place, at its height, rising and falling with the steps, down when the legs take a landing, and never higher than the legs reach */
      const n = now, b = Q.eye, p = s.phase, m = s.go, full = h || g, still1 = 1 - .7 * d.calm, sway = m && cur('side', p) * m; n[b] = d.aside * 12 + sway * .55 * still1; n[b + 1] = mix(eyes, low, d.crouch) - abs(d.aside) * 1.2 + (m && (cur('up', p) * mix(.92, .6, max(d.aim, d.calm)) - sunk() * (1 - d.crouch)) * m) + s.sink + .06 * sin(s.breath * TAU); n[b + 2] = 0; n[Q.hipYaw] = s.hipYaw + (m && cur('turn', p) * m * (full ? .75 : 1)) * RAD; n[Q.hipSide] = (m && cur('tilt', p) * m) * RAD; n[Q.lean] = s.lean; n[Q.chest] = (m && cur('chest', p) * m * (full ? h && g ? .3 : .6 : 1)) * RAD; n[Q.side] = -sway * .45 / 27; n[Q.breath] = s.breath; n[Q.base] = s.base + s.air / 12;
      for (let i = 0; i < 2; i++) { const a = Q.arm + i * 2; legs.print(n, Q.foot + i * 5, i); legs.swing(n, a, i); n[a] += (s.arms?.[0] ?? 0) * (i ? .75 : 1) /* nobody lifts both arms alike */; n[a + 1] += (s.arms?.[1] ?? 0) * (i ? .85 : 1); } for (let i = 0; i < K; i++) n[Q.key + i] = s.key[i];
      const t = body(d, n), hips = [1, -1].map(o => { const e = on(t.Rp, o * man.hip[0], man.hip[1], man.hip[2]); return [t.hips[0] + e[0], t.hips[1] + e[1], t.hips[2] + e[2]]; }), feet = legs.hang(d, n, Q.foot, n[Q.base], hips); n[b + 1] -= s.drop;

      /* where the weight of all of it is: the feet belong under it */
      let mx = 0, mz = 0; const put = (w, x, z) => { mx += w * x; mz += w * z; }, Rv = full && d.pitch ? pose(0, -d.pitch, 0) : null; put(WEIGHT.trunk, (t.hips[0] + t.neck[0]) / 2, (t.hips[2] + t.neck[2]) / 2 + .8); put(WEIGHT.head, t.head[0], t.head[2] + 1); let load = 0; for (let i = 0; i < 2; i++) {
        const e = hips[i], foot = feet[i], kn = legs.bend(d, n, Q.foot + i * 5, i, e, foot, t.u.hipYaw), A = foot.ankle; put(WEIGHT.thigh, mix(e[0], kn[0], .433), mix(e[2], kn[2], .433)); put(WEIGHT.shin, mix(kn[0], A[0], .433), mix(kn[2], A[2], .433)); put(WEIGHT.foot, (foot.heel[0] + foot.ball[0]) / 2, (foot.heel[2] + foot.ball[2]) / 2);
        const S = shoulderOf(t, i ? -1 : 1, 0, 0, man), W1 = i ? g : h, w = W1 ? Rv ? on(Rv, W1[0], W1[1], W1[2]) : W1 : null, X = w ? n[b] + w[0] : S[0], Z = w ? w[2] : S[2] + 3; put(WEIGHT.upper, mix(S[0], X, .25), mix(S[2], Z, .25)); put(WEIGHT.fore, mix(S[0], X, .8), mix(S[2], Z, .8)); if (W1 && d.load) { const l = d.load / man.weight * (h && g ? .5 : 1); put(l, X, Z + 3); load += l; }
      } const kc = 1 - exp(-H / .1); s.comX += (mx / (1 + load) - s.comX) * kc; s.comZ += (mz / (1 + load) - s.comZ) * kc;
    }

    /* ----- where everything is ----- */
    /** All above the legs, from the numbers of a step and what it is told now. */
    const body = (d, n) => { const hip = near(n[Q.hipYaw] - d.yaw), u = upper(n, Q.key, d, hip, n[Q.lean], n[Q.chest], n[Q.side], [n[0], n[1], n[2]]), tw = near(u.chestYaw - hip), lim = 44 * RAD; u.hipSide += n[Q.hipSide]; if (abs(tw) > lim) u.hipYaw = u.chestYaw - sign(tw) * lim; const t = trunk(u, man); t.u = u; return t; };
    const footIn = (d, n, i) => legs.footIn(d, n, Q.foot + i * 5, n[Q.base]);
    /** The whole body, from the feet to the hands, in its own frame: inches, right of, above and ahead of the floor under it as it looks. */
    function solve(d) {
      const t = body(d, q), P = out.P, A = out.angles, u = t.u, eye = P.eye = [q[0], q[1], q[2]], Rv = pose(0, -d.pitch, 0), breath = .1 * sin(q[Q.breath] * TAU); out.trunk = t; P.head = t.head; P.neck = t.neck; P.chest = t.chest; P.waist = t.waist; P.hips = t.hips; A.neckTurn = near(u.headYaw - u.chestYaw) / RAD; A.neckBend = (u.headLean - u.chestLean) / RAD; A.neckSide = (u.headRoll - u.chestSide) / RAD; A.backTurn = near(u.chestYaw - u.hipYaw) / RAD; A.backBend = (u.chestLean - u.hipLean) / RAD; A.backSide = (u.chestSide - u.hipSide) / RAD; out.short = 0; out.stretch = 0; const ahead = on(Rv, 0, 0, 1);
      /** A shoulder and the hand it holds out, with what is held so many inches closer. The blade goes with the hand before the arm is stretched out. miss: how far the hand is out of reach all the same. */
      const held = (i, closer) => { const o = i ? -1 : 1, h = seen(d[SIDES[i]], eye, Rv), w = back(h.at, ahead, closer), long = man.upper + man.fore; let ah = q[Q.key + 5 + i * 2], up = q[Q.key + 6 + i * 2] + breath, S = shoulderOf(t, o, ah, up, man); const far = hypot(w[0] - S[0], w[1] - S[1], w[2] - S[2]), need = far - long * .985; if (need > 0) { const v = off(t.Rc, [w[0] - S[0], w[1] - S[1], w[2] - S[2]]); ah = min(RANGES.bladeAhead[1], ah + max(0, v[2]) / far * need * 1.3); up = min(RANGES.bladeUp[1], up + max(0, v[1]) / far * need * 1.3); S = shoulderOf(t, o, ah, up, man); } return { S, w, way: h.way, ah, up, miss: need > 0 ? hypot(w[0] - S[0], w[1] - S[1], w[2] - S[2]) - long * .996 : 0 }; };
      let closer = d.right || d.left ? q[Q.key + 11] * d.crouch : 0, got = [d.right && held(0, closer), d.left && held(1, closer)]; const miss = max(got[0]?.miss ?? 0, got[1]?.miss ?? 0); if (miss > 0 && d.crouch) { /* low, with the arms at their end already: it comes that much closer still, for as long as the back takes to follow */ closer += min(.8, miss * 1.25) * d.crouch; got = [d.right && held(0, closer), d.left && held(1, closer)]; } out.closer = closer;
      /** The leg of that side, and, low on one knee, where an empty hand lies: over the front thigh just behind the knee with the forearm, or with the palm on the thigh of the knee that is down. */
      const legOf = i => { const o = i ? -1 : 1, g = footIn(d, q, i), e = on(t.Rp, o * man.hip[0], man.hip[1], man.hip[2]), hip = [t.hips[0] + e[0], t.hips[1] + e[1], t.hips[2] + e[2]], fy = near(q[Q.foot + i * 5 + 3] - d.yaw), ky = u.hipYaw + near(fy - u.hipYaw) * .8; return { g, hip, fy, kn: kneeOf(hip, g.ankle, [sin(ky), 0, cos(ky)], man) }; };
      const rest = (i, S, E, w, k) => {
        const { hip, kn } = legOf(i), K1 = kn.knee, front = i ? 1 - q[Q.front] : q[Q.front], o = i ? -1 : 1, m1 = mix(.44, 1.02, front), W = [mix(hip[0], K1[0], m1) - o * mix(-.8, 3.2, front), mix(hip[1], K1[1], m1) + mix(.8, 3.4, front), mix(hip[2], K1[2], m1) + mix(5.6, .4, front) /* the thigh of the knee that is down stands upright: the hand lies in front of it, outside the jacket */], pole = [S[0] + o * 9, S[1] - 9, S[2] - mix(5, 1, front)];
        const a = [mix(w[0], W[0], k), mix(w[1], W[1], k), mix(w[2], W[2], k)], b = [mix(E[0], pole[0], k), mix(E[1], pole[1], k), mix(E[2], pole[2], k)]; let x = a[0] - S[0], y = a[1] - S[1], z = a[2] - S[2]; const l = hypot(x, y, z), far = min(l, (man.upper + man.fore) * mix(.9995, .985, k)); x /= l; y /= l; z /= l;
        const at = (man.upper ** 2 + far * far - man.fore ** 2) / (2 * far), up1 = sqrt(max(0, man.upper ** 2 - at * at)), bx = b[0] - S[0], by = b[1] - S[1], bz = b[2] - S[2], al = bx * x + by * y + bz * z, n = unit([bx - al * x, by - al * y, bz - al * z]);
        return [[S[0] + x * at + n[0] * up1, S[1] + y * at + n[1] * up1, S[2] + z * at + n[2] * up1], [S[0] + x * far, S[1] + y * far, S[2] + z * far]];
      };
      for (let i = 0; i < 2; i++) {
        const c = i ? 'L' : 'R', o = i ? -1 : 1, H1 = d[SIDES[i]]; let ah = q[Q.key + 5 + i * 2], up = q[Q.key + 6 + i * 2] + breath, sw = q[Q.key + 9 + i], S, w, way = null, E = null;
        if (H1) ({ S, w, way, ah, up } = got[i]);
        else { const lies = q[Q.lies]; S = shoulderOf(t, o, ah, up, man); const a = q[Q.arm + i * 2] * RAD, e = q[Q.arm + i * 2 + 1] * RAD, Ry = pose(u.chestYaw, 0, 0), x = on(Ry, .12 * o * man.upper, -cos(a) * man.upper * .993, sin(a) * man.upper), y = on(Ry, -.22 * o * sin(e) * man.fore, -cos(a + e) * man.fore, sin(a + e) * man.fore); E = [S[0] + x[0], S[1] + x[1], S[2] + x[2]]; w = [E[0] + y[0], E[1] + y[1], E[2] + y[2]]; if (lies > .001) [E, w] = rest(i, S, E, w, lies); }
        const r = E ? jointsOf(S, E, w, null, o, t.Rc, arms[i]) : armOf(S, w, way, o, t.Rc, sw, man, arms[i]); if (E) r.short = 0; P['shoulder' + c] = S; P['elbow' + c] = E ?? [...r.elbow]; P['wrist' + c] = w; A['bladeAhead' + c] = ah; A['bladeUp' + c] = up; A['shoulderRaise' + c] = r.raise; A['shoulderOut' + c] = r.out; A['shoulderTurn' + c] = r.turn; A['elbow' + c] = r.bent; A['forearm' + c] = r.twist; A['wristBack' + c] = r.back; A['wristSide' + c] = r.little; out.short = max(out.short, r.short);
        const { g, hip, fy, kn } = legOf(i), th = unit([kn.knee[0] - hip[0], kn.knee[1] - hip[1], kn.knee[2] - hip[2]]), sh = unit([g.ankle[0] - kn.knee[0], g.ankle[1] - kn.knee[1], g.ankle[2] - kn.knee[2]]), b = off(t.Rp, th), pi = q[Q.foot + i * 5 + 4]; P['hip' + c] = hip; P['knee' + c] = kn.knee; P['ankle' + c] = g.ankle; P['ball' + c] = g.ball; P['heel' + c] = g.heel; out.stretch = max(out.stretch, kn.short); A['hipOut' + c] = asin(b[0] * o) / RAD; A['hipRaise' + c] = atan2(b[2], -b[1]) / RAD; A['hipTurn' + c] = -near(fy - u.hipYaw) / RAD * o; A['knee' + c] = kn.bent; A['ankle' + c] = asin(-(sin(fy) * cos(pi) * sh[0] + sin(pi) * sh[1] + cos(fy) * cos(pi) * sh[2])) / RAD;
      }
      out.next = s ? s.feet.map(f => [f.hx, f.hz]) : null; out.lift = q[Q.base] - d.at[1]; out.at = d.at; out.yaw = d.yaw; return out;
    }
    /** Where the weight is over the floor, in inches, in the frame of the body. */
    function weight(d = was) { const P = out.P; let m = 0, x = 0, y = 0, z = 0; const put = (w, a, b, t) => { m += w; x += w * mix(a[0], b[0], t); y += w * mix(a[1], b[1], t); z += w * mix(a[2], b[2], t); }; put(WEIGHT.trunk, P.hips, P.neck, .5); z += WEIGHT.trunk * .8; put(WEIGHT.head, P.head, P.eye, .3); for (const c of ['R', 'L']) { put(WEIGHT.upper, P['shoulder' + c], P['elbow' + c], .436); put(WEIGHT.fore, P['elbow' + c], P['wrist' + c], .682); put(WEIGHT.thigh, P['hip' + c], P['knee' + c], .433); put(WEIGHT.shin, P['knee' + c], P['ankle' + c], .433); put(WEIGHT.foot, P['heel' + c], P['ball' + c], .5); } if (d.load && (d.right || d.left)) { const w = d.load / man.weight; put(w, d.right ? P.wristR : P.wristL, d.left ? P.wristL : P.wristR, .5); z += w * 3; } return [x / m, y / m, z / m]; }

    /* ----- one frame ----- */
    const TURNS = [Q.hipYaw, Q.foot + 3, Q.foot + 8];
    /** Tells it what it does now, dt seconds after the last time, and gives where all of it is: the same whether the screen draws 60 or 120 frames a second. steps in what it gives: the feet that came down since the last time, which, when, and how hard. */
    function step(dt, told) {
      const d = copy(told); legs.heard(); if (!s) { begin(d); was = d; out.steps = legs.heard(); return solve(d); } const t0 = s.rest, far = hypot(d.at[0] - was.at[0], d.at[2] - was.at[2]); if (far > 6 && far > hypot(d.v[0], d.v[1]) * dt * 3) { /* put somewhere else */ begin(d); was = d; out.steps = legs.heard(); return solve(d); }
      const T = min(dt, .25), n = max(0, Math.ceil((T - t0) / H - 1e-5)), e = { ...d }; for (let i = 0; i < n; i++) { const at = t0 + (i + 1) * H, u = T > 1e-6 ? min(at / T, 1) : 1, more = max(0, at - T) /* a step may end a little after now: the way goes on */, l = (a, b) => a + (b - a) * u, list = (a, b) => a && b ? a.map((v, j) => l(v, b[j])) : b; e.at = list(was.at, d.at); e.at[0] += d.v[0] * more; e.at[2] += d.v[1] * more; e.v = list(was.v, d.v); for (const k of ['pitch', 'crouch', 'aside', 'aim', 'calm', 'limp', 'heavy']) e[k] = l(was[k], d[k]); e.yaw = was.yaw + near(d.yaw - was.yaw) * u; e.right = list(was.right, d.right); e.left = list(was.left, d.left); e.butt = list(was.butt, d.butt); const b = before; before = now; now = b; tick(e); }
      s.rest = max(0, t0 + n * H - T); const u = 1 - clamp(s.rest / H); for (let i = 0; i < Q.size; i++) q[i] = before[i] + (now[i] - before[i]) * u; for (const j of TURNS) q[j] = before[j] + near(now[j] - before[j]) * u; was = d; out.steps = legs.heard(); return solve(d);
    }
    /** Everything it remembers, as plain numbers, and back again: for the same body somewhere else. */
    const save = () => JSON.parse(JSON.stringify({ s, was, before: [...before], now: [...now] })), load = o => { const c = JSON.parse(JSON.stringify(o)); s = legs.take(c.s); was = c.was; before = Float64Array.from(c.before); now = Float64Array.from(c.now); };
    /** Both shoulders from the eye, in inches, as the view has them: what arms.js asks for. */
    const shoulders = () => { const Rv = pose(0, -was.pitch, 0), P = out.P, f = a => off(Rv, [a[0] - P.eye[0], a[1] - P.eye[1], a[2] - P.eye[2]]); return { right: f(P.shoulderR), left: f(P.shoulderL) }; };
    return { step, save, load, weight, shoulders, brace: d => { const c = copy(d); return Object.fromEntries(brace(c).map((v, i) => [KEYS[i], v])); }, get state() { return s; }, get out() { return out; }, man };
  }

  /** Which joints are past the end of what they can do (or past `most` of it): name, degrees, how far into the range. The worst first. */
  const past = (angles, most = 1) => { const l = []; for (const k in angles) { const n = RANGES[k] ? k : k.slice(0, -1), u = used(n, angles[k]); if (u > most) l.push({ joint: k, at: angles[k], used: u }); } return l.sort((a, b) => b.used - a.used); };
  /** One look at somebody who stands and does this: where all of him is, his joints, whether an arm is too short, and where his weight is. */
  const pose1 = (told, how) => { const b = make(how), o = b.step(0, told); return { ...o, weight: b.weight(), state: b.state }; };
  const core = { MAN, WEIGHT, RANGES, EASY, FAST, STAND, LAW, PUSH, JUMP, TAKEN, STRIDES, KEYS, LOW, H, used, toll, share, past, law, pace, high, vault, risen, gait, drawn, still, make, stand: pose1, math: { pose, on, off, near, trunk, armOf, jointsOf, kneeOf, footOf, shoulderOf } };
  if (typeof module === 'object' && module.exports) module.exports = core; root.Self = core;
})(typeof window === 'undefined' ? globalThis : window);
