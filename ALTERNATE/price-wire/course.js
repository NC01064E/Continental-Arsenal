// The training rooms, the plain math: the rooms and what is in them, walking without going through walls, what a round or a blade does in ballistic gel,
// and the score. Checked by test/course.test.mjs. house.js draws it, and train.js is the course itself, with its controls.
// The rooms are measured in feet: x to the right, y up, z the way you walk through them. Gel is measured in inches, from the floor under the middle of the target.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;
  function dice(seed = 1) { let a = seed >>> 0; const next = () => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; next.normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(TAU * next()); return next; }

  /* ---------- the rooms ---------- */
  const HINGE = .5;            // a finished target folds back at a hinge half a foot up its stand
  const TALL = 9, THICK = .5, DOOR = [3.8, 7.2], EYES = 5.4, BODY = .95;      // ceiling, walls, a doorway's width and height, how high your eyes are, and how much room you take up
  /**
   * w, d: how wide and deep. bars: where its two strip lights run, as parts of its width. in, out: where the doorways are, from the middle. walls: inner ones, [x0, z0, x1, z1, height]. props: [x, z, wide, deep, high, 'crate' | 'desk' | 'drum' | 'pillar'].
   * spots: where a target can stand, [x, z, how it behaves]. hold: spots for the ones you must not hit. count, held: how many of each stand there in one run.
   * How one behaves: 'still'; 'slide' goes side to side on a rail; 'turn' stands edge-on and turns to face you once you are in the room, for as long as `shows` says.
   */
  const ROOMS = [
    { name: 'Front room', say: 'Two targets in plain sight.', w: 20, d: 22, in: 0, out: -5, props: [[6.5, 9, 3, 3, 3, 'crate'], [-7.6, 13, 2.4, 5, 2.6, 'desk']], spots: [[-5.5, 17.5, 'still'], [5.6, 18, 'still'], [0, 19.4, 'still'], [8, 14.5, 'still']], hold: [], count: 2, held: 0 },
    { name: 'Hallway', bars: [.5, .5], say: 'Doorways on both sides. Look before you walk past.', w: 24, d: 34, in: 0, out: 0, walls: [[-4, 0, -3.5, 8], [-4, 13, -3.5, 34], [3.5, 0, 4, 18], [3.5, 23, 4, 34]], props: [[-9.6, 5, 2.4, 2.4, 2.4, 'crate'], [9.4, 26, 2.2, 4, 2.6, 'desk']], spots: [[-9, 11.6, 'still'], [8.6, 21.6, 'still'], [-1.4, 31, 'still'], [-8.2, 16.5, 'still'], [9.2, 16, 'still']], hold: [[1.7, 31.6, 'still']], count: 3, held: 1 },
    { name: 'Office', say: 'Desks and half walls. Some targets are partly hidden.', w: 28, d: 28, in: 6, out: -8, walls: [[-3, 9, -2.5, 19, 4.2], [-3, 18.5, 5, 19, 4.2]], props: [[8.5, 13, 6, 2.6, 2.6, 'desk'], [-9, 8, 2.6, 6, 2.6, 'desk'], [10.5, 22, 3, 3, 3, 'crate']], spots: [[8.5, 16.4, 'still'], [-11, 14, 'still'], [1, 22.4, 'still'], [11.4, 25.4, 'turn'], [-6.6, 12.4, 'still'], [4.6, 25.4, 'still']], hold: [[-7, 24.6, 'still'], [6.6, 21.6, 'still'], [-11.6, 21, 'still']], count: 4, held: 1 },
    { name: 'Dark room', say: 'The lights are out. Use a light or night vision, or let your eyes adjust.', dark: true, w: 26, d: 28, in: 4, out: 7, walls: [[-2, 8, 5.5, 8.5], [-7, 17, -6.5, 28]], props: [[7.5, 14.5, 2.6, 2.6, 2.6, 'drum'], [-9.6, 11, 3.2, 3.2, 3.2, 'crate']], spots: [[2, 12, 'still'], [-9.8, 23.5, 'still'], [10.6, 20.5, 'still'], [-3.4, 24.6, 'still'], [-10.6, 6.4, 'still']], hold: [[2.6, 24.8, 'still'], [10.4, 10.8, 'still']], count: 3, held: 1 },
    { name: 'Long bay', say: 'Out to 25 yards, and two of them move.', w: 26, d: 78, in: -6, out: 0, props: [[-6.4, 9, 4, 1.6, 3.6, 'crate'], [4.6, 15, 4, 1.6, 3.6, 'crate'], [-9.6, 42, 2.4, 2.4, 9, 'pillar'], [9.6, 42, 2.4, 2.4, 9, 'pillar'], [0, 52, 3, 3, 3, 'crate']], spots: [[-7.5, 34, 'still'], [7.6, 50, 'still'], [-4, 74, 'still'], [4.6, 73, 'still'], [0, 40, 'slide'], [0, 62, 'slide']], hold: [[8.8, 74, 'still'], [-8.8, 58, 'still']], count: 5, held: 1, always: 'slide' },
    { name: 'Last room', bars: [.36, .64], say: 'They turn to face you, and turn away again.', w: 32, d: 32, in: 0, out: 0, props: [[-7, 13, 1.8, 1.8, 9, 'pillar'], [7, 13, 1.8, 1.8, 9, 'pillar'], [0, 21, 5, 2.4, 3, 'crate'], [-12, 24, 3, 3, 3, 'drum']], spots: [[-11, 17.5, 'turn'], [11, 17.5, 'turn'], [-5, 27.5, 'turn'], [5.4, 28, 'turn'], [0, 29, 'turn'], [12.4, 26, 'turn']], hold: [[-1.8, 25.4, 'turn'], [8.4, 23, 'turn']], count: 5, held: 2 },
  ];
  /** A turning target faces you for 2.6 seconds, then stands edge-on for 1.5. */
  const SHOWS = [2.6, 1.5];

  const box = (x0, y0, z0, x1, y1, z1, is, room, more) => ({ at: [Math.min(x0, x1), y0, Math.min(z0, z1)], to: [Math.max(x0, x1), y1, Math.max(z0, z1)], is, room, ...more });
  /** The whole course for one seed: rooms in a row, each one's doorway leading into the next. Gives { seed, rooms, boxes, targets, start }. */
  function lay(seed = 1) {
    const d = dice(seed), rooms = [], boxes = [], targets = []; let door = 0, z = 0;
    ROOMS.forEach((R, i) => {
      const way = d() < .5 ? -1 : 1, x = door - R.in * way, X = v => x + v * way, out = X(R.out), room = { i, name: R.name, say: R.say, dark: !!R.dark, bars: way < 0 ? (R.bars ?? [.27, .73]).map(v => 1 - v).reverse() : R.bars ?? [.27, .73], x0: x - R.w / 2, x1: x + R.w / 2, z0: z, z1: z + R.d, in: door, out, targets: [] }; rooms.push(room);
      const put = (a, b, c, e, h, is) => boxes.push(box(X(a), 0, z + b, X(c), h, z + e, is, i));
      boxes.push(box(room.x0 - THICK, 0, room.z0, room.x0, TALL, room.z1, 'wall', i), box(room.x1, 0, room.z0, room.x1 + THICK, TALL, room.z1, 'wall', i));
      for (const [a, b, c, e, h = TALL] of R.walls ?? []) put(a, b, c, e, h, 'wall'); for (const [a, b, w, deep, h, is] of R.props) put(a - w / 2, b - deep / 2, a + w / 2, b + deep / 2, h, is);
      const pick = (list, n, first) => { const pool = [...list], got = []; if (first) for (const s of pool.filter(s => s[2] === first)) { got.push(s); pool.splice(pool.indexOf(s), 1); } while (got.length < n && pool.length) got.push(pool.splice(Math.floor(d() * pool.length), 1)[0]); return got; };
      for (const [list, n, hold] of [[R.spots, R.count, false], [R.hold, R.held, true]]) for (const [a, b, how] of pick(list, n, hold ? null : R.always)) { const t = { id: targets.length, room: i, hold, how, x: X(a), z: z + b, face: Math.atan2(door - X(a), -(b - 2)), turn: how === 'turn' ? Math.PI / 2 : 0, late: d() * 1.6, swing: d() * TAU, slide: 0, hits: [], down: false, seen: -1 }; targets.push(t); room.targets.push(t.id); }
      // the wall between this room and the next, with a doorway in it
      const wide = Math.max(...[R, ROOMS[i + 1]].filter(Boolean).map(r => r.w)) + 8, w0 = out - wide, w1 = out + wide, [dw, dh] = DOOR;
      boxes.push(box(w0, 0, room.z1, out - dw / 2, TALL, room.z1 + THICK, 'wall', i, { between: true }), box(out + dw / 2, 0, room.z1, w1, TALL, room.z1 + THICK, 'wall', i, { between: true }), box(out - dw / 2, dh, room.z1, out + dw / 2, TALL, room.z1 + THICK, 'wall', i, { between: true }), box(out - dw / 2, 0, room.z1 + .12, out + dw / 2, dh, room.z1 + THICK - .12, 'door', i, { door: i }));
      door = out; z = room.z1 + THICK;
    });
    const a = rooms[0]; boxes.push(box(a.x0 - THICK, 0, -THICK, a.x1 + THICK, TALL, 0, 'wall', 0));
    return { seed, rooms, boxes, targets, start: { x: 0, z: 2.2, yaw: 0 } };
  }
  /** Which room a place is in. In a doorway it is the one behind. */
  const roomAt = (course, z) => { const i = course.rooms.findIndex(r => z < r.z1 + THICK); return i < 0 ? course.rooms.length - 1 : i; };

  /* ---------- walking ---------- */
  /** How far a door is open, 0 to 1. A door you can walk under is out of the way. */
  const solid = (b, open) => b.door == null || (open[b.door] ?? 0) < .8;
  /** Takes a step from [x, z] by [dx, dz], sliding along whatever is in the way. */
  function step(course, [x, z], [dx, dz], open = []) {
    const wx = BODY + 2 + Math.abs(dx), wz = BODY + 2 + Math.abs(dz), near = course.boxes.filter(b => solid(b, open) && b.at[1] < EYES && b.at[0] - wx < x && b.to[0] + wx > x && b.at[2] - wz < z && b.to[2] + wz > z), n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .3));
    for (let i = 0; i < n; i++) {
      x += dx / n; z += dz / n;
      for (let again = 0; again < 3; again++) for (const b of near) { const px = clamp(x, b.at[0], b.to[0]), pz = clamp(z, b.at[2], b.to[2]), ex = x - px, ez = z - pz, far = Math.hypot(ex, ez); if (far >= BODY) continue; if (far > 1e-6) { x = px + ex / far * BODY; z = pz + ez / far * BODY; } else { const out = [[b.at[0] - BODY - x, 0], [b.to[0] + BODY - x, 0], [0, b.at[2] - BODY - z], [0, b.to[2] + BODY - z]].sort((p, q) => Math.hypot(...p) - Math.hypot(...q))[0]; x += out[0]; z += out[1]; } }
      for (const t of course.targets) { if (gone(t)) continue; const tx = t.x + t.slide, ex = x - tx, ez = z - t.z, far = Math.hypot(ex, ez), least = BODY + .55; if (far < least && far > 1e-6) { x = tx + ex / far * least; z = t.z + ez / far * least; } }
    }
    return [x, z];
  }
  /** Where a line meets a drum: { far, face }, or null when it goes past. A drum is as wide as the shorter side of its box. */
  function barrel(b, from, way) {
    const r = Math.min(b.to[0] - b.at[0], b.to[2] - b.at[2]) / 2, x = from[0] - (b.at[0] + b.to[0]) / 2, z = from[2] - (b.at[2] + b.to[2]) / 2, A = way[0] ** 2 + way[2] ** 2, B = x * way[0] + z * way[2], q = B * B - A * (x * x + z * z - r * r), h = b.to[1]; let best = null;
    if (way[1] < -1e-9) { const t = (h - from[1]) / way[1]; if (t > 0 && Math.hypot(x + way[0] * t, z + way[2] * t) <= r) best = { far: t, face: [0, 1, 0] }; }
    if (q > 0 && A > 1e-12) { const t = (-B - Math.sqrt(q)) / A, y = from[1] + way[1] * t; if (t > 0 && y >= b.at[1] && y <= h && t < (best?.far ?? Infinity)) best = { far: t, face: [(x + way[0] * t) / r, 0, (z + way[2] * t) / r] }; }
    return best;
  }
  /** Where a line first meets a wall, a prop, a door or the floor: { far, box, face }, or null. */
  function meets(course, from, way, open = [], most = 400, leave = null) {
    let best = null; const try2 = (far, b, face) => { if (far > 1e-4 && far < (best?.far ?? most)) best = { far, box: b, face }; };
    if (way[1] < -1e-6) try2(-from[1] / way[1], null, [0, 1, 0]); if (way[1] > 1e-6) try2((TALL - from[1]) / way[1], null, [0, -1, 0]);
    for (const b of course.boxes) {
      if (leave?.includes(b)) continue; const lift = b.door != null ? (open[b.door] ?? 0) * DOOR[1] : 0; let t0 = -Infinity, t1 = Infinity, axis = 0;
      for (let i = 0; i < 3 && t0 <= t1; i++) { const lo = b.at[i] + (i === 1 ? lift : 0), hi = b.to[i] + (i === 1 ? lift : 0); if (Math.abs(way[i]) < 1e-9) { if (from[i] < lo || from[i] > hi) t1 = -Infinity; continue; } let a = (lo - from[i]) / way[i], c = (hi - from[i]) / way[i]; if (a > c) [a, c] = [c, a]; if (a > t0) { t0 = a; axis = i; } t1 = Math.min(t1, c); }
      if (t0 > t1 || t1 <= 0) continue; if (b.is === 'drum') { const m = barrel(b, from, way); if (m) try2(m.far, b, m.face); } else if (t0 > 0) try2(t0, b, [0, 1, 2].map(i => i === axis ? -Math.sign(way[i]) : 0));
    }
    return best;
  }
  /** Whether a target has folded down, out of the way. */
  const gone = t => (t.tip ?? 0) > .7;
  /** Whether nothing solid stands between two places. */
  const clear = (course, a, b, open) => { const v = b.map((x, i) => x - a[i]), l = Math.hypot(...v), m = meets(course, a, v.map(x => x / l), open, l - .05); return !m; };

  /* ---------- the gel ---------- */
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
  const rod = (p, a, b, r0, r1) => { const g = p.map((v, i) => v - a[i]), h = b.map((v, i) => v - a[i]), t = clamp((g[0] * h[0] + g[1] * h[1] + g[2] * h[2]) / (h[0] ** 2 + h[1] ** 2 + h[2] ** 2)); return Math.hypot(...g.map((v, i) => v - h[i] * t)) - mix(r0, r1, t); };
  /**
   * How far a place is outside the gel, in inches; below 0 is inside. A head, neck and torso the size of an adult's, 9 inches through the chest. One you must not hit has its hands up.
   * house.js has the same shape for the picture, and test/course.test.mjs compares the two line by line.
   */
  /**
   * What the mold gave the gel, over its plain shape: chest, collarbones, belly, shoulder blades and the features of a shop-window head. Each row is one soft rise (or hollow, less than 0), the same left and right:
   * [how high in inches, how far from the middle, how wide, how high up, how tall, how much higher it lies for every inch outward, 1 front, -1 back or 0 all round, and for the ears: how far back, how deep]. house.js writes its own version from these rows, so a round goes in where you see the skin.
   */
  const MOLD = [
    [.42, 3.9, 3, 50.9, 2.6, 0, 1], [-.17, 3.9, 2.4, 47.8, .5, 0, 1], [-.24, 0, .75, 50.4, 4, 0, 1], [.24, 3.7, 2.7, 55.1, .45, .14, 1], [-.17, 2.9, 1.9, 56.5, .55, .12, 1], [.17, 3.5, 2.2, 47.9, .8, -1.15, 1],
    [-.15, 0, .5, 39.6, 5, 0, 1], [-.14, 3.8, .6, 40, 4.6, 0, 1], [-.10, 0, 3, 43.4, .34, 0, 1], [-.10, 0, 3, 40.3, .34, 0, 1], [-.09, 0, 2.9, 37.3, .34, 0, 1], [-.26, 0, .36, 35.7, .42, 0, 1],
    [.28, 8.6, 1.8, 51.6, 3, 0, 0], [.34, 3.3, 1.7, 57.4, 1.3, 0, 0], [-.30, 0, .9, 44, 10, 0, -1], [.30, 4.2, 2, 50.6, 3.3, 0, -1], [-.14, 4.4, 2, 46.6, .7, .2, -1],
    [.16, .9, 1.5, 66.75, .42, 0, 1], [-.30, 1.25, .85, 65.75, .62, 0, 1], [.17, 1.25, .5, 65.72, .30, 0, 1], [.34, 2.3, .9, 62.4, .9, .5, 1], [.50, 0, .5, 64.75, .95, 0, 1], [.26, 0, .6, 63.95, .36, 0, 1], [-.12, 0, .8, 63.2, .25, 0, 1], [.18, 1.9, .7, 64.5, .6, 0, 1], [.14, 0, .85, 62.4, .44, 0, 1], [-.13, 0, .95, 62.42, .13, 0, 1], [.42, 0, 1, 60.9, .7, 0, 1],
    [.42, 3, .8, 65, .95, 0, 0, .95, .40], [-.24, 3.1, .8, 65.1, .5, 0, 0, .9, .20],
  ];
  /** Above this height a row belongs to the head, and only the head has it. RISE: no row, nor any few that lie together, stands higher. */
  const NECK = 59.3, RISE = .85;
  function molded([x, y, z]) { const s = Math.abs(x), f = smooth(-.3, 2.2, -z), b = smooth(-.3, 2.2, z); let h = 0; for (const [up, x0, w, y0, t, lean, side, z0, d] of MOLD) if ((y > NECK) === (y0 > NECK)) h += up * Math.exp(-(((s - x0) / w) ** 2 + ((y - y0 - lean * s) / t) ** 2 + (d ? ((z - z0) / d) ** 2 : 0))) * (side > 0 ? f : side < 0 ? b : 1); return h; }
  function gel(p, hold = false) { const d = plain(p, hold); return d > 1.5 ? d - RISE : d < -2 ? d : d - molded(p); }
  function plain([x, y, z], hold) {
    const t = clamp((y - 27) / 31), top = clamp((y - 52.5) / 7), w = (6.5 + 2.6 * smooth(.32, .86, t)) * Math.sqrt(1 - top * top * .86), deep = (4.1 + .5 * smooth(.35, .8, t)) * Math.sqrt(1 - top * top * .5);
    const k = Math.cbrt((Math.abs(x) / w) ** 3 + (Math.abs(z) / deep) ** 3), side = (k - 1) * Math.min(w, deep) * .82, cap = Math.abs(y - 42.6) - 15.8, a = Math.max(side + 1.2, 0), b = Math.max(cap + 1.2, 0), torso = Math.min(Math.max(side, cap) + 1.2, 0) + Math.hypot(a, b) - 1.2;
    const hx = x / 3.05, hy = (y - 65.4) / 4.7, hz = z / 3.9, hr = Math.hypot(hx, hy, hz), head = (hr - 1) * 3.05 * .92; let all = smin(smin(torso, rod([x, y, z], [0, 55, -.2], [0, 62, .2], 2.5, 2.2), 1.6), head, 1.1);
    if (hold) { const q = [Math.abs(x), y, z]; all = smin(all, Math.min(rod(q, [7.6, 54.6, 0], [12.4, 58.6, .8], 2.3, 1.9), rod(q, [12.4, 58.6, .8], [11.2, 71.5, 1.2], 1.9, 1.5)), 1.4); } return all;
  }
  /** Where a line goes into the gel and where it comes out: { in, out }, how far along it in inches, or null. */
  function through(from, way, hold, most = 200) {
    let s = 0, into = null; for (let i = 0; i < 160 && s < most; i++) { const d = gel(from.map((v, k) => v + way[k] * s), hold); if (d < .02) { into = s; break; } s += Math.max(.03, d * .8); } if (into == null) return null;
    s = into + .1; for (let i = 0; i < 400 && s < into + 40; i++) { const d = gel(from.map((v, k) => v + way[k] * s), hold); if (d > 0 && s - into > .25) break; s += Math.max(.06, Math.min(.5, -d * .8)); } return { in: into, out: s };
  }
  /** What a hit is worth by where it is: the head or the middle of the chest 5, around it 3, the edges 1. */
  function zone([x, y], end) {
    if (end) { const a = [x, y, arguments[0][2]], d = end.map((v, i) => v - a[i]), k = clamp(-(a[0] * d[0] + a[2] * d[2]) / (d[0] ** 2 + d[2] ** 2 || 1)); x += d[0] * k; y += d[1] * k; }   // the nearest its channel comes to the middle, so a round that stops short doesn't count for the middle
    if (y > 60.6 && Math.abs(x) < 3.4) return { name: 'Head', worth: 5, count: 2 }; if (Math.abs(x) <= 3 && y >= 44 && y <= 56) return { name: 'Center', worth: 5, count: 1 }; if (Math.abs(x) <= 6 && y >= 34 && y <= 57.5) return { name: 'Chest', worth: 3, count: 1 }; return { name: 'Edge', worth: 1, count: .5 };
  }

  /** How a bullet behaves in gel, from the words in its name: 'ball' stays whole, 'opens' mushrooms, 'breaks' tumbles or comes apart, as light and match rifle bullets do. */
  function habit(name, fps, grains) { if (/buck|birdshot|pellet/i.test(name)) return 'ball'; if (/slug/i.test(name)) return 'opens'; if (/JHP|HP\b|hollow|HST|Gold Dot|Critical|FTX|XTP|V-?Crown|Ranger|SCHP|TTSX|TSX|TAC-TX|Barnes|soft point|\bJ?SP\b|SST|expand|defen[sc]e|Hydra/i.test(name) && !/BTHP|OTM|match/i.test(name)) return 'opens'; if (fps > 1900) return 'breaks'; return 'ball'; }
  /**
   * What a bullet does in 10% ballistic gel, estimated: { depth, hole, burst, peak }. depth: how far it would go, in inches. hole: the channel it leaves, its radius. burst: how far the gel is thrown aside for a few
   * thousandths of a second, and peak: how deep that is. Fitted by hand to published tests of 9mm, .45, 5.56, .308 and buckshot; most loads here have no test of their own.
   */
  function wound({ name = '', grains, wide, fps }) {
    const how = habit(name, fps, grains), fast = fps > 1900, after = wide * (how === 'opens' ? (/slug/i.test(name) ? 1.25 : fast ? 1.9 : mix(1.45, 1.66, smooth(800, 1150, fps))) : how === 'breaks' ? 2 : 1), dense = grains / 7000 / after ** 2, push = Math.log(1 + (fps / 600) ** 2) / 1.543, energy = grains * fps * fps / 450437;
    const depth = clamp(14 * (dense / .0492) ** .62 * push * (fast && how !== 'ball' ? Math.min(1, .42 + .0015 * grains) : 1), 2, 60); return { how, depth, hole: after / 2 * (how === 'breaks' ? 1.7 : 1), burst: Math.min(6.5, .35 + .085 * Math.sqrt(energy)), peak: how === 'ball' ? depth * .35 : fast ? Math.min(6, depth * .32) : Math.min(3, depth * .2), energy };
  }
  /* what a round goes through on its way: a light pistol round is stopped by a solid piece of furniture, a heavy or a fast one is not. Everything is counted in inches of gel, so that one number holds for all of it */
  /** How deep it would go if nothing opened it up: wood, plaster and sheet steel fill a hollow point, and it goes on like a solid one. A light fast one breaks up on what it meets. */
  function bores({ name = '', grains, wide, fps }) { const how = habit(name, fps, grains), dense = grains / 7000 / wide ** 2, push = Math.log(1 + (fps / 600) ** 2) / 1.543; return clamp(14 * (dense / .0492) ** .62 * push * (fps > 1900 && grains < 100 ? how === 'breaks' ? .5 : .72 : 1), 2, 90); }
  /** What something solid takes out of a round, and Infinity when nothing gets through. b: { is, thin, at, to }. thin: how many inches of wood it is worth, where a place says so. inches: how far the line runs inside it. */
  function takes(b, inches) {
    if (!b?.at || b.between || b.door != null) return Infinity; if (b.thin) return b.thin * 2.2; const t = Math.max(.5, inches);
    switch (b.is) {
      case 'wood': case 'crate': case 'desk': return 2.2 * Math.min(t, 8 + .25 * t);                      // boards with something behind them, or a beam all the way through
      case 'plaster': case 'wall': return t <= 9 ? 12 : t <= 15 ? 12 + (t - 9) * 5 : Infinity;             // boards on studs; thicker than that it is brick
      case 'metal': case 'drum': return t < 5 ? 40 : t < 40 ? 34 : Math.min(34 + (t - 40) * .3, 60);       // two skins of sheet steel, and what is in a machine or a car. A post is thicker steel
      case 'cloth': return Math.min(8 + .5 * t, 24); case 'glass': return 1; default: return Infinity;     // stone, water and the ground
    }
  }
  /** How far a line runs inside a box: { inches, out, face }. out: feet from where the line starts to where it leaves, face: the side it leaves by. */
  function across(b, from, way) { let t0 = 0, t1 = Infinity, axis = 0; for (let i = 0; i < 3; i++) { if (Math.abs(way[i]) < 1e-9) continue; let a = (b.at[i] - from[i]) / way[i], c = (b.to[i] - from[i]) / way[i]; if (a > c) [a, c] = [c, a]; if (a > t0) t0 = a; if (c < t1) { t1 = c; axis = i; } } return { inches: Math.max(0, t1 - t0) * 12, out: t1, face: [0, 1, 2].map(i => i === axis ? Math.sign(way[i]) : 0) }; }
  /** The kinds of cover a round gets through and still hurts whoever is behind, for the page where you choose. */
  const COVERS = [['table tops', { is: 'wood', thin: 2 }, 24], ['inner walls', { is: 'plaster' }, 6], ['sofas', { is: 'cloth', thin: 14 }, 30], ['counters', { is: 'wood' }, 20], ['cars', { is: 'metal' }, 70]];
  const covers = bullet => { const deep = bores(bullet); return COVERS.filter(([, b, inches]) => slowed(bullet.fps, deep, takes({ ...b, at: [0, 0, 0], to: [1, 1, 1] }, inches)) > bullet.fps * .3).map(x => x[0]); };
  /** What is left of a bullet's speed after `inches` of gel it could go `depth` into. */
  const LEAST = 250; /* feet a second: slower than that it falls down */ const slowed = (fps, depth, inches) => fps * Math.sqrt(Math.max(0, 1 - inches / depth));

  /**
   * A shot through the rooms: everything it meets, in order, until it stops. from, way: in feet. bullet: { name, grains, wide, fps }.
   * Gives { hits: [{ target, at, end, zone, deep, out, fps, wound }], thin: what it went through, [{ far, box, face, out, back }], stop: { far, box, face } or null }. at and end: where it went in and where it stopped or came out, in the target's own inches.
   */
  function shoot(course, from, way, bullet, open = []) {
    let wall = null, start = 0, quick = bullet.fps, leave = []; const thin = [];
    for (let i = 0; i < 5; i++) { const s = meets(course, from.map((v, k) => v + way[k] * start), way, open, 400 - start, leave); if (!s) break; s.far += start; const x = s.box ? across(s.box, from, way) : null, take = x ? takes(s.box, x.inches) : Infinity, left = slowed(quick, bores({ ...bullet, fps: quick }), take); if (!(left > LEAST) || i > 3) { wall = s; break; } thin.push({ far: s.far, take, box: s.box, face: s.face, out: x.out, back: x.face }); quick = left; leave = [...leave, s.box]; start = s.far + .02; }
    const most = wall?.far ?? 400, met = []; for (const t of course.targets) { if (gone(t)) continue; const l = local(t, from, way), hit = through(l.from, l.way, t.hold, most * 12); if (hit && hit.in < most * 12) met.push({ t, l, hit }); } for (const c of thin) met.push({ c, hit: { in: c.far * 12 } }); met.sort((a, b) => a.hit.in - b.hit.in);
    let fps = bullet.fps; const hits = [], went = []; for (const { t, l, hit, c } of met) {
      if (c) { fps = slowed(fps, bores({ ...bullet, fps }), c.take); if (!(fps > LEAST)) return { hits, thin: went, stop: { far: c.far, box: c.box, face: c.face } }; went.push(c); continue; }
      const w = wound({ ...bullet, fps }), thick = hit.out - hit.in, deep = Math.min(w.depth, thick), at = l.from.map((v, i) => v + l.way[i] * hit.in), end = l.from.map((v, i) => v + l.way[i] * (hit.in + deep)), out = w.depth > thick; hits.push({ target: t.id, at, end, zone: zone(at, end), deep, out, fps, wound: w, far: hit.in / 12 });
      if (!out) return { hits, thin: went, stop: null }; fps = slowed(fps, w.depth, thick); if (fps < 150) return { hits, thin: went, stop: null };
    }
    return { hits, thin: went, stop: wall };
  }
  /** A line in the rooms, seen from a target: in inches, with the target's front toward -z. */
  function local(t, from, way) {
    const a = t.face + t.turn, c = Math.cos(a), s = Math.sin(a), tc = Math.cos(t.tip ?? 0), ts = Math.sin(t.tip ?? 0), rot = (x, y, z) => { const X = -(x * c - z * s), Z = -(x * s + z * c); return [X, y * tc + Z * ts, Z * tc - y * ts]; };
    return { from: rot(from[0] - t.x - t.slide, from[1] - HINGE, from[2] - t.z).map((v, i) => v * 12 + (i === 1 ? HINGE * 12 : 0)), way: rot(...way) };
  }
  /** Where a target's own place is in the rooms: from its inches to feet. */
  function world(t, [x, y, z]) { const a = t.face + t.turn, c = Math.cos(a), s = Math.sin(a), tc = Math.cos(t.tip ?? 0), ts = Math.sin(t.tip ?? 0), Y = y / 12 - HINGE, Z0 = z / 12, X = x / 12, y1 = Y * tc - Z0 * ts, z1 = Z0 * tc + Y * ts; return [t.x + t.slide - (X * c + z1 * s), y1 + HINGE, t.z - (-X * s + z1 * c)]; }

  /* ---------- blades ---------- */
  /** Your arm reaches about 2.2 feet past your eyes. */
  const ARM = 2.2;
  /**
   * A cut or a thrust at whatever is in front of you. from, way: where you look, in feet. swipe: [x, y], which way the edge travels across your view, or null for a thrust. long: the blade, in inches.
   * Gives the same kind of hit as a bullet, or null when nothing is near enough. Depths are estimates: a thrust goes in most of the blade's length, and a cut goes deeper with a longer blade.
   */
  function strike(course, from, way, swipe, long, open = []) {
    const reach = (ARM + long / 12 * (swipe ? .8 : .92)) * 12, wall = meets(course, from, way, open), most = Math.min(reach, (wall?.far ?? 400) * 12); let best = null;
    for (const t of course.targets) { if (gone(t)) continue; const l = local(t, from, way), list = swipe ? [0, -.09, .09, -.18, .18] : [0], hit = list.map(k => { const w = l.way.map((v, i) => v + (i === 1 ? swipe?.[1] ?? 0 : 0) * k), across = swipe ? swipe[0] * k : 0, right = [-l.way[2], 0, l.way[0]].map(v => v * -across), v = w.map((q, i) => q + right[i]), n = Math.hypot(...v), u = v.map(q => q / n); return { way: u, hit: through(l.from, u, t.hold, most) }; }).filter(h => h.hit && h.hit.in <= most).sort((a, b) => a.hit.in - b.hit.in)[0]; if (hit && hit.hit.in < (best?.hit.in ?? Infinity)) best = { t, l, ...hit }; }
    if (!best) return null; const { t, l, hit, way: u } = best, thick = hit.out - hit.in, left = (reach - hit.in), deep = swipe ? Math.min(thick * .8, clamp(.7 + long * .16, .8, 5.2), left) : Math.min(thick + 1, long * .92, left), at = l.from.map((v, i) => v + u[i] * hit.in), z = zone(at);
    const span = swipe ? clamp(long * .62, 2.5, 13) : clamp(.5 + long * .05, .6, 1.8), dir = swipe ? [swipe[0] * u[2], swipe[1], -swipe[0] * u[0]] : [0, 1, 0], half = span / 2;
    return { target: t.id, at, end: at.map((v, i) => v + u[i] * Math.max(.3, deep)), zone: { ...z, count: deep >= (swipe ? 1.2 : 2.5) ? z.count : z.count * .5 }, deep, out: !swipe && deep >= thick, cut: dir.map(v => v * half), thrust: !swipe, wound: { hole: .06, burst: 0, peak: 0, how: 'blade' }, fps: 0, far: hit.in / 12 };
  }

  /* ---------- the count and the score ---------- */
  /** A target is done after two hits to the body or one to the head. Buckshot counts every pellet, so one good hit does it. */
  const done = t => t.hits.reduce((n, h) => n + h.zone.count, 0) >= 2;
  /** Adds a hit, and says whether that finished the target. */
  function mark(t, hit) { t.hits.push(hit); const was = t.down; t.down ||= !t.hold && done(t); return t.down && !was; }
  /** How long a room should take, in seconds. blade: with a knife or a sword you have to walk up to every one. slow: how long the gun takes between shots. */
  function par(course, i, { blade = false, slow = .16 } = {}) { const r = course.rooms[i], list = r.targets.map(id => course.targets[id]).filter(t => !t.hold), walk = r.z1 - r.z0, spread = list.reduce((n, t) => n + Math.abs(t.x - (r.x0 + r.x1) / 2), 0); return Math.round((blade ? walk / 4.6 + spread / 5 + list.length * 3 : walk / 6 + list.length * (1.7 + Math.min(1.6, slow) * 1.5)) * 1.25 + (r.dark ? 4 : 0) + (list.some(t => t.how === 'turn') ? 5 : 0) + 2); }
  /**
   * One room, 0 to 100: the two best hits on each target against two in the center, then less for time over par, 15 off for hitting one you must not, and 2 off for every round that hits nothing.
   * all: every hit in the room. missed: rounds that hit no gel. seconds: from the first step in to the last target.
   */
  function grade(course, i, { seconds, missed = 0, timed = true, par: limit = par(course, i) }) {
    const list = course.rooms[i].targets.map(id => course.targets[id]), aims = list.filter(t => !t.hold), held = list.filter(t => t.hold && t.hits.length).length, best = t => { const h = t.hits.map(x => x.zone); const head = h.some(z => z.count === 2); if (head) return 10; return h.map(z => z.worth).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0); };
    const aim = aims.reduce((n, t) => n + Math.min(10, best(t)), 0) / (aims.length * 10 || 1), late = timed ? clamp((seconds - limit) / (limit * 2)) : 0; return { score: Math.round(clamp(100 * aim * (1 - .5 * late) - 15 * held - 2 * missed, 0, 100)), aim, late, held, missed, seconds, par: limit };
  }
  /** Every room together: the average, and what it adds up to. */
  const total = grades => ({ score: Math.round(grades.reduce((n, g) => n + g.score, 0) / (grades.length || 1)), seconds: grades.reduce((n, g) => n + g.seconds, 0), held: grades.reduce((n, g) => n + g.held, 0), missed: grades.reduce((n, g) => n + g.missed, 0) });

  /* ---------- what the targets do ---------- */
  /** Moves the targets on. since: seconds since you came into their room, or below 0. Reduced motion doesn't stop them, because moving is what they are for. */
  function run(t, since) {
    if (t.how === 'slide') t.slide = Math.sin(t.swing + Math.max(0, since) * .75) * 6.4 * (t.down ? 0 : 1) + (t.down ? t.slide : 0);
    if (t.how === 'turn') { const on = since - .5 - t.late, [open, shut] = SHOWS, k = on < 0 ? 0 : (on % (open + shut)), shown = t.down ? 1 : on < 0 ? 0 : smooth(0, .18, k) * (1 - smooth(open, open + .18, k)); t.turn = (1 - shown) * Math.PI / 2; } return t;
  }

  /* ---------- finding the way ---------- */
  /** Where to aim at a target from a place, or null when a wall or a prop hides it: the middle of its chest, else its head. */
  function aimAt(course, from, t, open = []) { for (const y of [50, 65]) { const p = world(t, [0, y, 0]); if (clear(course, from, p, open)) return p; } return null; }
  /**
   * The way for "Walk for me", from [x, z] in room i: to the nearest place where a target that is still up can be seen from no farther than `reach` feet, or out of the door once they are all down.
   * You are in the room before you stop for a target, so nobody is left standing in a doorway.
   * Gives { to: [x, z], left, target }: where to head next, how many feet are left, and which target it is for (or null). to is null when you are already there.
   */
  function route(course, [x, z], i, reach = 30, open = []) {
    const r = course.rooms[i], up = r.targets.map(id => course.targets[id]).filter(t => !t.hold && !t.down), last = i === course.rooms.length - 1; if (!up.length && last) return { to: null, left: 0, target: null };
    const near = t => (p => Math.hypot(p[0] - t.x - t.slide, p[1] - t.z)), good = p => up.length ? p[1] > r.z0 + 1.5 && up.filter(t => near(t)(p) <= reach && aimAt(course, [p[0], EYES, p[1]], t, open)).sort((a, b) => near(a)(p) - near(b)(p))[0] : p[1] > r.z1 + THICK + 1 ? r : null;
    const here = good([x, z]); if (here) return { to: null, left: 0, target: up.length ? here.id : null }; const found = search(course, [x, z], i, good, open); if (!found) return { to: null, left: Infinity, target: null };
    const next = found.path.find(p => Math.hypot(p[0] - x, p[1] - z) > 1.2) ?? found.path.at(-1); return { to: next, left: found.path.length * CELL, target: up.length ? found.hit.id : null };
  }
  /** From where you are toward where the way leads: [x, z, close]. Full speed until .3 ft before it, then slower and slower, but all the way: a target may be in sight from that very place only. close: time to look for the next way. */
  function toward([x, z], to) { const dx = to[0] - x, dz = to[1] - z, far = Math.hypot(dx, dz), close = far <= .3, k = close ? 1 / .6 : 1 / far; return [dx * k, dz * k, close]; }
  const CELL = .75;
  /** Whether you could stand somewhere: clear of every wall and prop, and of every target that is still up. */
  const stands = (course, [a, c], open = [], slack = .02) => !course.boxes.some(b => solid(b, open) && b.at[1] < EYES && Math.hypot(a - clamp(a, b.at[0], b.to[0]), c - clamp(c, b.at[2], b.to[2])) < BODY - slack) && !course.targets.some(t => !gone(t) && Math.hypot(a - t.x - t.slide, c - t.z) < BODY + .5);
  /** The shortest walk in room i from [x, z] to a place that `good` says yes to: { path, hit }, or null. path: places three quarters of a foot apart. hit: what `good` gave. each: looks at every other place each way, up to `most` steps out, and stops the search by saying yes. */
  function search(course, [x, z], i, good, open = [], each = null, most = Infinity) {
    const r = course.rooms[i], x0 = r.x0 - 3, z0 = r.z0 - 2.5, nx = Math.ceil((r.x1 - r.x0 + 6) / CELL), nz = Math.ceil((r.z1 - r.z0 + 8) / CELL), at = n => [x0 + (n % nx + .5) * CELL, z0 + (Math.floor(n / nx) + .5) * CELL], known = new Int8Array(nx * nz), free = n => { if (!known[n]) known[n] = stands(course, at(n), open) ? 1 : -1; return known[n] > 0; };
    // from the nearest free places around you, outward
    const was = new Int32Array(nx * nz).fill(-2), steps = new Int16Array(nx * nz), queue = [], cx = Math.floor((x - x0) / CELL), cz = Math.floor((z - z0) / CELL); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const a = cx + dx, c = cz + dz, n = c * nx + a; if (a >= 0 && c >= 0 && a < nx && c < nz && free(n)) { was[n] = -1; queue.push(n); } }
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q], way = () => { const path = []; for (let k = n; k >= 0; k = was[k]) path.unshift(at(k)); return path; }, hit = good(at(n)); if (hit) return { path: way(), hit }; if (steps[n] >= most) return null; if (each && n % nx % 2 && Math.floor(n / nx) % 2 && each(at(n), way)) return null;
      const a = n % nx, c = Math.floor(n / nx); for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const p = a + dx, s = c + dz, m = s * nx + p; if (p < 0 || s < 0 || p >= nx || s >= nz || was[m] !== -2) continue; if (!free(m) || dx && dz && (!free(c * nx + p) || !free(s * nx + a))) continue; was[m] = n; steps[m] = steps[n] + 1; queue.push(m); }
    }
    return null;
  }

  /* ---------- maneuvers ---------- */
  /** How high your eyes are in a crouch, and how far your head goes when you lean, in feet. */
  const LOW = 3.3, LEAN = 1.25, turnTo = a => Math.atan2(Math.sin(a), Math.cos(a)), along = (list, step) => list.filter((p, i) => i === list.length - 1 || i % step === step - 1);
  /** The ones to choose from: what each is called, and what it does. */
  const MOVES = [
    { id: 'lean', name: 'Lean out', say: 'Lean toward the side that shows you more. Do it again, or take a step, to come back.' }, { id: 'peek', name: 'Quick peek', say: 'Lean out and back in under a second.' },
    { id: 'slice', name: 'Slice the corner', say: 'Circle the corner ahead, a little at a time, and stop when a target comes into view.' }, { id: 'left', name: 'Step in left', say: 'Go through the open door and along the wall to your left.' },
    { id: 'right', name: 'Step in right', say: 'Go through the open door and along the wall to your right.' }, { id: 'side', name: 'Sidestep', say: 'One quick step to whichever side has more room.' },
    { id: 'back', name: 'Back to cover', say: 'Move to the nearest place no target can see, still facing them.' }, { id: 'low', name: 'Crouch', say: 'Steadier and slower, and low cover hides you. Do it again to stand.' }, { id: 'turn', name: 'Turn around', say: 'Face the way you came.' },
  ];
  /** The targets that are up and could be seen from an eye, [x, y, z]. One that stands edge-on counts only when `edge` says so. */
  const inView = (course, eye, open = [], { edge = true, most = 90 } = {}) => course.targets.filter(t => !t.hold && !t.down && (edge || t.turn < .8) && Math.hypot(t.x + t.slide - eye[0], t.z - eye[2]) < most && aimAt(course, eye, t, open));
  /** How far your head can go to one side, -1 left or 1 right, before your shoulder meets something. */
  function leanRoom(course, [x, z], yaw, side, open = []) { const m = meets(course, [x, EYES - .6, z], [Math.cos(yaw) * side, 0, -Math.sin(yaw) * side], open, LEAN + .5); return m ? clamp(m.far - .5, 0, LEAN) : LEAN; }
  /** The side to lean to, -1 or 1: the one that shows more targets, then the one that shows more of the room. 0 when there is no space on either. */
  function leanSide(course, [x, z], yaw, open = [], eyes = EYES) {
    const worth = side => { const far = leanRoom(course, [x, z], yaw, side, open); if (far < .35) return -1; const eye = [x + Math.cos(yaw) * side * far, eyes, z - Math.sin(yaw) * side * far], seen = inView(course, eye, open).filter(t => Math.abs(turnTo(Math.atan2(t.x + t.slide - eye[0], t.z - eye[2]) - yaw)) < 1.1).length; let room = 0; for (let k = -5; k <= 5; k++) { const a = yaw + k * .15; room += Math.min(40, meets(course, eye, [Math.sin(a), 0, Math.cos(a)], open)?.far ?? 40); } return seen * 1e4 + room; };
    const l = worth(-1), r = worth(1); return l < 0 && r < 0 ? 0 : r >= l ? 1 : -1;
  }
  /** The nearest corner ahead that something could hide behind: { at: [x, z], out: [x, z] }, or null. out points straight away from it. */
  function corner(course, [x, z], yaw, open = [], eyes = EYES, most = 13) {
    const tall = course.boxes.filter(b => solid(b, open) && b.at[1] < 1 && b.to[1] > eyes), inside = (a, c) => tall.some(b => a > b.at[0] - .01 && a < b.to[0] + .01 && c > b.at[2] - .01 && c < b.to[2] + .01); let best = null;
    for (const b of tall) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx < 0 ? b.at[0] : b.to[0], cz = sz < 0 ? b.at[2] : b.to[2], far = Math.hypot(cx - x, cz - z), off = Math.abs(turnTo(Math.atan2(cx - x, cz - z) - yaw)); if (far < .9 || far > most || off > 1.2) continue; const score = far + off * 4; if (score >= (best?.score ?? Infinity)) continue;
      if (inside(cx + sx * .3, cz + sz * .3) || inside(cx + sx * .3, cz - sz * .3) || inside(cx - sx * .3, cz + sz * .3) || !clear(course, [x, eyes, z], [cx + sx * .12, eyes, cz + sz * .12], open)) continue; best = { at: [cx, cz], out: [sx, sz], score };
    }
    return best && { at: best.at, out: best.out };
  }
  /**
   * What to do for a maneuver, from where you stand. from: { at: [x, z], yaw, room, open, low, lean }.
   * Gives { path, look, pace, stops } to walk it, facing look[n] on the way to path[n]; stops: wait while a target is in view. Or { lean, hold } to lean to a side, for `hold` seconds or until you say, { low } to crouch or stand,
   * { spin } to turn by an angle. Or { why }: what is missing, in words.
   */
  function maneuver(id, course, { at, yaw, room, open = [], low = false, lean = 0 }) {
    const [x, z] = at, eyes = low ? LOW : EYES, r = course.rooms[room], next = course.rooms[room + 1];
    if (id === 'low') return { low: !low }; if (id === 'turn') return { spin: Math.PI };
    if (id === 'lean' || id === 'peek') { if (lean && id === 'lean') return { lean: 0 }; const side = leanSide(course, at, yaw, open, eyes); return side ? { lean: side, hold: id === 'peek' ? .55 : Infinity } : { why: 'No room to lean here.' }; }
    if (id === 'side') { const ways = [-1, 1].map(s => { const to = step(course, at, [Math.cos(yaw) * s * 4, -Math.sin(yaw) * s * 4], open); return { to, far: Math.hypot(to[0] - x, to[1] - z), seen: inView(course, [to[0], eyes, to[1]], open).length }; }).filter(w => w.far > 1.2).sort((a, b) => b.seen - a.seen || b.far - a.far); return ways[0] ? { path: [ways[0].to], look: [null], pace: 10.5 } : { why: 'No room to step aside.' }; }
    if (id === 'slice') {
      const c = corner(course, at, yaw, open, eyes); if (!c) return { why: 'No corner ahead to slice.' }; const [cx, cz] = c.at, a0 = Math.atan2(x - cx, z - cz), turn = turnTo(Math.atan2(...c.out) - a0), way = Math.sign(turn) || 1, span = Math.abs(turn) + 1.0;
      for (const R of [clamp(Math.hypot(x - cx, z - cz), 2.2, 5.5), 3, 2, 1.5]) { const path = []; for (let a = .14; a <= span; a += .14) { const p = [cx + Math.sin(a0 + a * way) * R, cz + Math.cos(a0 + a * way) * R]; if (!stands(course, p, open)) { if (path.length) break; continue; } path.push(p); } if (path.length >= 4) return { path, look: path.map(([a, b]) => [cx + (cx - a) / R * 6, cz + (cz - b) / R * 6]), pace: 2.6, stops: true }; }
      return { why: 'No room to circle that corner.' };
    }
    if (id === 'left' || id === 'right') {
      if (!next) return { why: 'This is the last room.' }; if ((open[room] ?? 0) < .8) return { why: 'The door is still shut.' }; const s = id === 'left' ? -1 : 1, to = search(course, at, room, p => Math.abs(p[0] - r.out) < .9 && p[1] > r.z1 - 1.6 && p[1] < r.z1 + 2, open); if (!to && !(Math.abs(x - r.out) < 1.6 && Math.abs(z - r.z1) < 2.2)) return { why: 'No way to the door from here.' };
      const path = along(to?.path ?? [], 2), look = path.map(() => [r.out + s * 5, next.z0 + 12]), deep = next.z0 + 2.2, put = p => { path.push(p); look.push([clamp(r.out + s * 12, next.x0 + 1, next.x1 - 1), next.z0 + 9]); }; put([r.out + s * .3, next.z0 + 1.5]);
      for (let k = 1.2; k <= 9; k += .8) { const p = [r.out + s * k, deep]; if (p[0] < next.x0 + 1.4 || p[0] > next.x1 - 1.4 || !stands(course, p, open)) break; put(p); } look[look.length - 1] = [(next.x0 + next.x1) / 2, (next.z0 + next.z1) / 2]; return { path, look, pace: 7.4 };
    }
    if (id === 'back') {
      const eye = [x, eyes, z], who = inView(course, eye, open); if (!who.length) return { why: 'Nothing can see you here.' }; const near = t => Math.hypot(t.x + t.slide - x, t.z - z), t = who.sort((a, b) => near(a) - near(b))[0], list = course.targets.filter(q => !q.hold && !q.down && Math.abs(q.room - room) < 2);
      // only what is in this room and the ones beside it can hide you, and only within about 20 feet. The best place: out of sight standing, else crouched, else where the fewest see you
      const part = { ...course, targets: list, boxes: course.boxes.filter(b => Math.abs(b.room - room) < 2) }, sees = (p, h, most) => { let n = 0; for (const q of list) if (aimAt(part, [p[0], h, p[1]], q, open) && ++n >= most) break; return n; }; let best = { n: who.length, low: false, path: null };
      search(part, at, room, () => false, open, (p, path) => { if (!best.n && best.low === false) return true; const crouched = sees(p, LOW, best.n + (best.low && !best.n ? 0 : 1)); if (crouched > best.n || crouched >= who.length) return false; if (!crouched && !sees(p, EYES, 1)) { best = { n: 0, low: false, path: path() }; return true; } if (crouched < best.n || !best.path) best = { n: crouched, low: true, path: path() }; return false; }, 28);
      if (!best.path) return { why: 'No cover near you.' }; const path = along(best.path, 2); return { path, look: path.map(() => [t.x + t.slide, t.z]), pace: 6.6, low: best.low || low, left: best.n };
    }
    return { why: 'Unknown maneuver.' };
  }

  /**
   * How a pistol is held with two hands: 0 is the isosceles stance, square to them with both arms out; 1 is the Weaver, half turned away with the left elbow bent and down.
   * When each is used follows the Marine Corps pistol manual (MCRP 3-01B, chapters 4 and 5): isosceles for anything close and quick and over the top of cover, Weaver for a careful shot at somebody far off or mostly hidden, and round the side of a corner.
   * far: feet to whoever you aim at, or null. part: how much of them shows, 0 to 1. side: leaning out or circling a corner. over: something low right in front of you. was: the stance you are in, so it doesn't flicker between the two.
   * The manual gives no distances and no amounts: near, far, few, steady (how much of the wander is left in a Weaver) and slow (how much longer it takes to come back from a shot) are estimates.
   */
  const STANCE = { near: 36, far: 48, few: 18, steady: .88, slow: 1.15, walk: 5 };
  const stance = ({ kind, far = null, part = 1, aim = false, pace = 0, side = false, over = false, was = 0 }) => { if (kind !== 'pistol') return 0; if (side) return 1; if (over || !aim || far == null || pace > STANCE.walk) return 0; const from = part < .5 ? STANCE.few : was > .5 ? STANCE.near : STANCE.far; return far > from ? 1 : 0; };

  /* ---------- what the rooms are made of, as triangles ---------- */
  /** What a surface is, for house.js. */
  const MADE = { wall: 0, crate: 1, desk: 2, drum: 3, pillar: 4, door: 5, floor: 7, ceiling: 8, lamp: 9, neon: 10, steel: 11, sign: 12, name: 13, lit: 14, board: 15, paint: 16, zinc: 17, red: 18, dark: 19, paper: 20 };
  /** How far things step back from the box they keep you out of. A crate: its boards, how wide its frame is, half the width of the brace across them, and how far that steps back. A cabinet: its drawers, its ends and its foot, how thick its top is and how high its foot. A drum: its lid, and its side between the ribs. */
  const SUNK = { crate: .055, rim: .30, brace: .13, over: .012, drawer: .095, end: .112, foot: .22, top: .13, plinth: .24, lid: .085, skin: .055 };
  /** How far along its wall a room's fuse box hangs. */
  const FUSES = .30;
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, over3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** Two triangles from four corners, in order around them. Every corner is twelve numbers: where, the way it faces, where it is on its own surface in feet, and k: what it is, its room, and how wide and high that surface is. */
  function face(out, p, n, uv, k) { for (const i of [0, 1, 2, 0, 2, 3]) out.push(...p[i], ...n, ...uv[i], ...k); }
  /** A side to build on: o is its lower left corner, u and v go along it and n out of it. */
  const side = (o, u, v, n) => ({ at: (a, b, d = 0) => o.map((x, i) => x + u[i] * a + v[i] * b + n[i] * d), way: (a, b, d) => unit(u.map((x, i) => x * a + v[i] * b + n[i] * d)), u, v, n });
  /** The four sides and the top of a box, each with its width and height. */
  const sidesOf = ([x0, y0, z0], [x1, y1, z1]) => [[[x0, y0, z0], [1, 0, 0], [0, 1, 0], [0, 0, -1], x1 - x0, y1 - y0], [[x0, y0, z1], [1, 0, 0], [0, 1, 0], [0, 0, 1], x1 - x0, y1 - y0], [[x0, y0, z0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], z1 - z0, y1 - y0], [[x1, y0, z0], [0, 0, 1], [0, 1, 0], [1, 0, 0], z1 - z0, y1 - y0], [[x0, y1, z0], [1, 0, 0], [0, 0, 1], [0, 1, 0], x1 - x0, z1 - z0]].map(([o, u, v, n, W, H]) => ({ ...side(o, u, v, n), W, H }));
  /**
   * A plate on a side, from depth d0 up to d1, its edges cut at an angle so that they catch the light. edges: below, right, above, left. 'full' has the cut and the wall under it, 'cut' only the cut, 'bare' leaves room for one, and 'flush' runs on to the end.
   */
  function plate(out, s, [a0, b0, a1, b1], d0, d1, cut, k, edges = ['full', 'full', 'full', 'full'], lip = k) {
    const B = Math.min(cut, d1 - d0, (a1 - a0) / 3, (b1 - b0) / 3), e = edges.map(x => x === 'flush' ? 0 : B), rim = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], top = [[a0 + e[3], b0 + e[0]], [a1 - e[1], b0 + e[0]], [a1 - e[1], b1 - e[2]], [a0 + e[3], b1 - e[2]]];
    face(out, top.map(([a, b]) => s.at(a, b, d1)), s.way(0, 0, 1), top, k);
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([x, y], i) => { const j = (i + 1) % 4; if (edges[i] !== 'full' && edges[i] !== 'cut') return; face(out, [s.at(...rim[i], d1 - B), s.at(...rim[j], d1 - B), s.at(...top[j], d1), s.at(...top[i], d1)], s.way(x, y, 1), [rim[i], rim[j], top[j], top[i]], k); if (edges[i] === 'full' && d1 - B - d0 > 1e-4) face(out, [s.at(...rim[i], d0), s.at(...rim[j], d0), s.at(...rim[j], d1 - B), s.at(...rim[i], d1 - B)], s.way(x, y, 0), [rim[i], rim[j], rim[j], rim[i]], lip); });
  }
  /** A box with its edges cut. bare: sides nobody can see, as 'x-', 'y+' and so on. */
  function block(out, lo, hi, cut, kind, room, bare = []) {
    const B = Math.min(cut, ...lo.map((v, i) => (hi[i] - v) / 3)), size = hi.map((v, i) => v - lo[i]), put = (axis, s, a, sa, b, sb, inA = B, inB = B, inC = 0) => { const p = [0, 0, 0]; p[axis] = s > 0 ? hi[axis] - inC : lo[axis] + inC; p[a] = sa > 0 ? hi[a] - inA : lo[a] + inA; p[b] = sb > 0 ? hi[b] - inB : lo[b] + inB; return p; };
    for (let c = 0; c < 3; c++) for (const s of [-1, 1]) {
      const [a, b] = [[2, 1], [0, 2], [0, 1]][c], n = [0, 0, 0], k = [kind, room, size[a], size[b]], uv = p => [p[a] - lo[a], p[b] - lo[b]]; n[c] = s; if (bare.includes('xyz'[c] + (s > 0 ? '+' : '-'))) continue; const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => put(c, s, a, x, b, y)); face(out, q, n, q.map(uv), k);
      if (B > 1e-4) for (const t of [-1, 1]) for (const [e, g] of [[a, b], [b, a]]) { if (e < c) continue; const m = [0, 0, 0]; m[c] = s; m[e] = t; if (bare.includes('xyz'[e] + (t > 0 ? '+' : '-'))) continue; const r = [put(c, s, e, t, g, -1), put(c, s, e, t, g, 1), put(c, s, e, t, g, 1, 0, B, B), put(c, s, e, t, g, -1, 0, B, B)]; face(out, r, unit(m), r.map(uv), k); }
    }
  }
  /** A round bar from one place to another. ends: whether it has flat ends. */
  function pipe(out, from, to, r, kind, room, n = 8, ends = false) {
    const way = unit(to.map((v, i) => v - from[i])), a = unit(over3(way, Math.abs(way[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), b = over3(way, a), L = Math.hypot(...to.map((v, i) => v - from[i])), k = [kind, room, r * 6.2832, L], ring = t => a.map((v, i) => v * Math.cos(t) + b[i] * Math.sin(t));
    for (let i = 0; i < n; i++) { const t0 = i / n * TAU, t1 = (i + 1) / n * TAU, n0 = ring(t0), n1 = ring(t1), p = (o, w) => o.map((v, j) => v + w[j] * r), q = [[p(from, n0), n0, [t0 * r, 0]], [p(from, n1), n1, [t1 * r, 0]], [p(to, n1), n1, [t1 * r, L]], [p(to, n0), n0, [t0 * r, L]]]; for (const j of [0, 1, 2, 0, 2, 3]) out.push(...q[j][0], ...q[j][1], ...q[j][2], ...k); if (ends) for (const [o, w] of [[from, way.map(v => -v)], [to, way]]) for (const [m, u] of [[o, [r, r]], [p(o, n0), [r, 0]], [p(o, n1), [0, r]]]) out.push(...m, ...w, ...u, ...k); }
  }
  /** Something turned on a lathe: line is its outline from the bottom up, as [how wide, how high]. Where the outline lies flat it is a lid. */
  function turned(out, x, z, line, kind, room, n = 32) {
    const R = Math.max(...line.map(p => p[0])), H = line.at(-1)[1] - line[0][1], y = line[0][1];
    for (let s = 1; s < line.length; s++) { const [r0, y0] = line[s - 1], [r1, y1] = line[s], d = unit([y1 - y0, r0 - r1]), lid = Math.abs(d[1]) > .97, k = [kind, room, R * 2, lid ? R * 2 : H];
      for (let i = 0; i < n; i++) { const t = [i / n * TAU, (i + 1) / n * TAU], c = (r, h, a) => { const X = Math.cos(a) * r, Z = Math.sin(a) * r; return [x + X, h, z + Z, Math.cos(a) * d[0], d[1], Math.sin(a) * d[0], ...(lid ? [X + R, Z + R] : [a * R, h - y]), ...k]; }, q = [c(r0, y0, t[0]), c(r0, y0, t[1]), c(r1, y1, t[1]), c(r1, y1, t[0])]; for (const j of r0 < 1e-6 ? [0, 2, 3] : r1 < 1e-6 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) out.push(...q[j]); } }
  }
  /** A plain box, as walls are: its surface is called what the room calls it, so concrete runs on from one to the next. */
  function boxOf(out, [x0, y0, z0], [x1, y1, z1], kind, room, { back = room, top = y1 < TALL - .01, own = false } = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, U = (a, b, m, n) => [[a, b], [m, b], [m, n], [a, n]], ux = own ? U(0, 0, w, h) : U(x0, y0, x1, y1), uz = own ? U(0, 0, d, h) : U(z0, y0, z1, y1), uy = own ? U(0, 0, w, d) : U(x0, z0, x1, z1);
    face(out, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], ux, [kind, room, w, h]); face(out, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], ux, [kind, back, w, h]);
    face(out, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], uz, [kind, room, d, h]); face(out, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], uz, [kind, room, d, h]);
    if (top) face(out, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], uy, [kind, room, w, d]); if (y0 > .01) face(out, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], uy, [kind, room, w, d]);
  }
  /** A crate: boards behind a frame, and one across them to keep it square. */
  function crate(out, b) {
    const r = SUNK.rim, D = SUNK.crate, C1 = .014; sidesOf(b.at, b.to).forEach((s, i) => { const { W, H } = s, k = [MADE.crate, b.room, W, H], q = [[r, r], [W - r, r], [W - r, H - r], [r, H - r]], lid = i === 4, end = i < 2 ? 'cut' : 'bare', low = lid ? 'bare' : 'flush', high = lid ? 'bare' : 'cut';
      face(out, q.map(([a, c]) => s.at(a, c, -D)), s.n, q, k);
      plate(out, s, [0, 0, r, H], -D, 0, C1, k, [low, 'full', high, lid ? 'bare' : end]); plate(out, s, [W - r, 0, W, H], -D, 0, C1, k, [low, lid ? 'bare' : end, high, 'full']); plate(out, s, [r, 0, W - r, r], -D, 0, C1, k, [low, 'flush', 'full', 'flush']); plate(out, s, [r, H - r, W - r, H], -D, 0, C1, k, ['full', 'flush', high, 'flush']);
      if (!lid && W > 2 && H > 2) { const L = Math.hypot(W - r, H - r), c = (W - r) / L, e = (H - r) / L, f = i % 3 ? -1 : 1, u = s.u.map((v, j) => v * c * f + s.v[j] * e), v = s.u.map((v, j) => -v * e * f + s.v[j] * c), o = s.at(f > 0 ? r / 2 : W - r / 2, r / 2).map((x, j) => x - v[j] * SUNK.brace); plate(out, side(o, u, v, s.n), [0, 0, L, SUNK.brace * 2], -D, -SUNK.over, .012, [MADE.board, b.room, L, .26]); } });
  }
  /** A steel cabinet with drawers on its two long sides, under a wooden top. */
  function cabinet(out, b, d) {
    const [x0, , z0] = b.at, [x1, h, z1] = b.to, I = SUNK.top, P = SUNK.plinth, lo = [x0 + I, P - .02, z0 + I], hi = [x1 - I, h - I, z1 - I], long = x1 - x0 > z1 - z0, room = b.room;
    block(out, [x0, h - I, z0], [x1, h, z1], .022, MADE.desk, room); block(out, [x0 + SUNK.foot, 0, z0 + SUNK.foot], [x1 - SUNK.foot, P, z1 - SUNK.foot], 0, MADE.dark, room, ['y-', 'y+']); block(out, lo, hi, .012, MADE.paint, room, ['y+']);
    sidesOf(lo, hi).slice(0, 4).forEach((s, i) => { const { W, H } = s; if (i < 2 !== long) { plate(out, s, [.10, .10, W - .10, H - .10], 0, SUNK.top - SUNK.end, .012, [MADE.paint, room, W, H]); return; }
      const many = Math.max(1, Math.round(W / 1.45)), g = .028, w = (W - g) / many, rows = 2, t = (H - g) / rows; for (let c = 0; c < many; c++) for (let r = 0; r < rows; r++) { const a0 = g + c * w, a1 = a0 + w - g, b0 = g + r * t, b1 = b0 + t - g, m = (a0 + a1) / 2, y = b1 - .20, q = SUNK.top - SUNK.drawer; plate(out, s, [a0, b0, a1, b1], 0, q, .012, [MADE.paint, room, a1 - a0, b1 - b0]); for (const e of [-.20, .20]) pipe(out, s.at(m + e, y, q), s.at(m + e, y, q + .052), .014, MADE.zinc, room, 6); pipe(out, s.at(m - .25, y, q + .056), s.at(m + .25, y, q + .056), .020, MADE.zinc, room, 8, true); plate(out, s, [m - .17, y - .32, m + .17, y - .17], q, q + .010, .006, [MADE.zinc, room, .34, .15]); const e = [[m - .15, y - .30], [m + .15, y - .30], [m + .15, y - .19], [m - .15, y - .19]]; face(out, e.map(([a, c2]) => s.at(a, c2, q + .0115)), s.n, e, [MADE.paper, room, 0, 0]); } });
    for (let i = 0; i < 3; i++) { const cx = mix(x0 + .7, x1 - .7, d()), cz = mix(z0 + .7, z1 - .7, d()), a = d() * .9 - .45 + (long ? 0 : Math.PI / 2), c = Math.cos(a), s = Math.sin(a), w = .354, l = .458; face(out, [[-w, -l], [w, -l], [w, l], [-w, l]].map(([u, v]) => [cx + u * c - v * s, h + .004 + i * .002, cz + u * s + v * c]), [0, 1, 0], [[0, 0], [w * 2, 0], [w * 2, l * 2], [0, l * 2]], [MADE.paper, room, w * 2, l * 2]); }
  }
  /** A steel drum: two ribs rolled into it, a rim, and a sunk lid with its two plugs. */
  function drum(out, b) {
    const r = Math.min(b.to[0] - b.at[0], b.to[2] - b.at[2]) / 2, H = b.to[1], x = (b.at[0] + b.to[0]) / 2, z = (b.at[2] + b.to[2]) / 2, q = r - SUNK.skin, rib = h => [[q, h - .10], [q + .035, h - .06], [r, h - .02], [r, h + .02], [q + .035, h + .06], [q, h + .10]];
    turned(out, x, z, [[r, 0], [r, .07], [q, .12], ...rib(H / 3), ...rib(H * 2 / 3), [q, H - .11], [r, H - .07], [r, H - .012], [r - .012, H], [q + .006, H], [q - .006, H - SUNK.lid], [0, H - SUNK.lid]], MADE.drum, b.room, 36); for (const [s, w] of [[.62, .11], [-.62, .065]]) turned(out, x + r * s, z, [[w, H - .085], [w, H - .035], [w * .72, H - .030], [0, H - .030]], MADE.steel, b.room, 12);
  }
  /** A concrete pillar. Its corners are cut, as a form leaves them. */
  function pillar(out, b) {
    const c = .11, [x0, y0, z0] = b.at, [x1, y1, z1] = b.to, k = [MADE.pillar, b.room, x1 - x0, y1 - y0], up = (p, q, n, a, e) => face(out, [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], unit(n), [[a, y0], [e, y0], [e, y1], [a, y1]], k);
    for (const [z, n] of [[z0, -1], [z1, 1]]) up([x0 + c, z], [x1 - c, z], [0, 0, n], x0 + c, x1 - c); for (const [x, n] of [[x0, -1], [x1, 1]]) up([x, z0 + c], [x, z1 - c], [n, 0, 0], z0 + c, z1 - c);
    for (const [x, n] of [[x0, 1], [x1, -1]]) for (const [z, m] of [[z0, 1], [z1, -1]]) up([x + n * c, z], [x, z + m * c], [-n, 0, -m], x, x + c * 1.4);
  }
  /** A door that goes up: a steel leaf with pressed panels. It belongs to the room in front of it, and its far side is lit by the one behind. */
  function door(out, b, back) {
    const [x0, y0, z0] = b.at, [x1, y1, z1] = b.to, t = .03; boxOf(out, [x0, y0, z0 + t], [x1, y1, z1 - t], MADE.door, b.room, { back, top: true, own: true });
    for (const [s, room] of [[sidesOf([x0, y0, z0 + t], [x1, y1, z1 - t])[0], b.room], [sidesOf([x0, y0, z0 + t], [x1, y1, z1 - t])[1], back]]) for (let c = 0; c < 2; c++) for (let r = 0; r < 6; r++) { const W = s.W / 2, H = s.H / 6; plate(out, s, [c * W + .05, r * H + .05, (c + 1) * W - .05, (r + 1) * H - .05], 0, t, .022, [MADE.door, room, s.W, s.H], undefined, [MADE.door, b.room, s.W, s.H]); }
  }
  /** The frame around a doorway, on one side of its wall. s: that side, as a place to build on, with x along it. */
  function frame(out, s, a, b, h, room) { const J = .26, k = [MADE.paint, room, J, h], d = .06; plate(out, s, [a - J, 0, a, h + J], 0, d, .016, k, ['flush', 'full', 'full', 'full']); plate(out, s, [b, 0, b + J, h + J], 0, d, .016, k, ['flush', 'full', 'full', 'full']); plate(out, s, [a, h, b, h + J], 0, d, .016, [MADE.paint, room, b - a, J], ['full', 'flush', 'full', 'flush']); }
  /** Everything on a room's walls and under its ceiling: lamps, neon, the fire main, cables, a fuse box and an extinguisher. None of it is in your way. */
  function fittings(out, signs, r, last) {
    const { i, x0, x1, z0, z1, out: o } = r, [dw, dh] = DOOR, P = MADE.paint, Z = MADE.zinc, wall = z1 + THICK, deep = z1 - z0;
    for (const [y, n, kind] of [[0, 1, MADE.floor], [TALL, -1, MADE.ceiling]]) face(out, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, n, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [kind, i, 1, 1]);
    face(out, [[o - 2, 0, z1], [o + 2, 0, z1], [o + 2, 0, wall], [o - 2, 0, wall]], [0, 1, 0], [[o - 2, z1], [o + 2, z1], [o + 2, wall], [o - 2, wall]], [MADE.floor, i, 1, 1]);
    /* the strip lights: a tray with a ribbed cover over two tubes, in lengths of about four feet */
    for (const q of new Set(r.bars)) { const x = mix(x0, x1, q), a = z0 + 1.5, b = z1 - 1.5, n = Math.floor((b - a) / 4 + .5); boxOf(out, [x - .22, 8.72, a], [x + .22, 8.90, b], MADE.lamp, i, { top: false, own: true }); block(out, [x - .30, 8.86, a - .1], [x + .30, TALL, b + .1], .02, P, i, ['y+']); for (const z of [a - .05, b + .05]) block(out, [x - .255, 8.69, z - .05], [x + .255, 8.88, z + .05], .012, P, i, ['y+']); for (let j = 1; j < n; j++) { const z = mix(a, b, j / n); block(out, [x - .232, 8.708, z - .018], [x + .232, 8.88, z + .018], 0, P, i, ['y+']); } }
    /* the neon: a glass tube on clips in front of a steel channel */
    for (const [x, s] of [[x0, 1], [x1, -1]]) { const lo = (a, b) => Math.min(x + a * s, x + b * s), hi = (a, b) => Math.max(x + a * s, x + b * s); pipe(out, [x + .16 * s, 8.45, z0 + .4], [x + .16 * s, 8.45, z1 - .4], .05, MADE.neon, i, 10, true); boxOf(out, [lo(0, .06), 8.35, z0 + .3], [hi(0, .06), 8.55, z1 - .3], MADE.steel, i, { own: true }); for (let j = 0, n = Math.round(deep / 3); j <= n; j++) { const z = mix(z0 + .55, z1 - .55, j / n); block(out, [lo(.05, .22), 8.392, z - .022], [hi(.05, .22), 8.508, z + .022], 0, MADE.steel, i); }
      /* a cable in its pipe along the wall, down to a box: a switch on one side, the fuses on the other */
      const c = x + .045 * s, y = 7.35, zc = z0 + deep * (s > 0 ? .42 : FUSES); pipe(out, [c, y, z0], [c, y, z1], .040, Z, i, 8); for (let j = 0, n = Math.round(deep / 6); j <= n; j++) { const z = mix(z0 + .8, z1 - .8, j / n); block(out, [lo(0, .012), y - .10, z - .03], [hi(0, .012), y + .10, z + .03], 0, Z, i); pipe(out, [c, y, z - .03], [c, y, z + .03], .050, Z, i, 8, true); } block(out, [lo(0, .15), y - .19, zc - .19], [hi(0, .15), y + .19, zc + .19], .014, P, i);
      if (s > 0) { pipe(out, [c, 4.2, zc], [c, y - .19, zc], .040, Z, i, 8); block(out, [lo(0, .11), 3.92, zc - .12], [hi(0, .11), 4.24, zc + .12], .014, P, i); block(out, [lo(.11, .125), 3.96, zc - .09], [hi(.11, .125), 4.20, zc + .09], .005, Z, i); block(out, [lo(.12, .17), 4.05, zc - .018], [hi(.12, .17), 4.12, zc + .018], .004, MADE.dark, i); }
      else { pipe(out, [c, 5.0, zc], [c, y - .19, zc], .040, Z, i, 8); block(out, [lo(0, .24), 2.6, zc - .72], [hi(0, .24), 5.0, zc + .72], .022, P, i); const f = side([x + .24 * s, 2.6, zc - .72], [0, 0, 1], [0, 1, 0], [s, 0, 0]); plate(out, f, [.07, .07, 1.37, 2.33], 0, .022, .014, [P, i, 1.30, 2.26]); pipe(out, f.at(.22, 1.2, .022), f.at(.22, 1.2, .06), .055, Z, i, 12, true); block(out, [lo(.29, .31), 3.72, zc - .56], [hi(.29, .31), 3.88, zc - .44], .004, MADE.dark, i); for (const v of [.25, 2.1]) pipe(out, f.at(1.40, v, -.01), f.at(1.40, v + .18, -.01), .028, Z, i, 8, true); } }
    /* the fire main */
    { const x = (x0 + x1) / 2 + .95, y = 8.76, red = MADE.red; pipe(out, [x, y, z0], [x, y, z1], .085, red, i, 12); for (let j = 0, n = Math.max(1, Math.round(deep / 8)); j <= n; j++) { const z = mix(z0 + 1.1, z1 - 1.1, j / n); pipe(out, [x, y, z - .035], [x, y, z + .035], .097, Z, i, 12, true); pipe(out, [x, y + .09, z], [x, TALL, z], .016, Z, i, 6); } for (let j = 0, n = Math.max(1, Math.round(deep / 10)); j < n; j++) { const z = mix(z0, z1, (j + .5) / n); pipe(out, [x, y, z - .09], [x, y, z + .09], .108, red, i, 12, true); pipe(out, [x, 8.50, z], [x, y - .08, z], .030, Z, i, 8); pipe(out, [x, 8.485, z], [x, 8.50, z], .072, Z, i, 12, true); } }
    /* the way out: its frame on both sides, and the lamp over it */
    frame(out, side([0, 0, z1], [1, 0, 0], [0, 1, 0], [0, 0, -1]), o - dw / 2, o + dw / 2, dh, i); if (!last) frame(out, side([0, 0, wall], [1, 0, 0], [0, 1, 0], [0, 0, 1]), o - dw / 2, o + dw / 2, dh, i + 1);
    block(out, [o - .98, 7.56, z1 - .09], [o + .98, 7.82, z1], .02, P, i, ['z+']); boxOf(out, [o - .90, 7.60, z1 - .13], [o + .90, 7.78, z1 - .08], MADE.sign, i, { own: true });
    if (i === 0) { const s = side([-1.9, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]); frame(out, side([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]), -1.9, 1.9, dh, 0); for (const c of [0, 1.9]) for (const [a, b] of [[.1, 2.5], [2.6, 4.4], [4.5, 7.1]]) plate(out, s, [c + .05, a, c + 1.85, b], 0, .035, .02, [P, 0, 1.8, b - a]); face(out, [[0, 0], [3.8, 0], [3.8, dh], [0, dh]].map(([a, b]) => s.at(a, b, .004)), [0, 0, 1], [[0, 0], [3.8, 0], [3.8, dh], [0, dh]], [P, 0, 3.8, dh]); pipe(out, s.at(1.72, 3.3, .09), s.at(1.72, 4.1, .09), .03, Z, 0, 8, true); pipe(out, s.at(2.08, 3.3, .09), s.at(2.08, 4.1, .09), .03, Z, 0, 8, true); }
    /* the room's name on one side of the way out, and an extinguisher on the other */
    const to = o - x0 > 8.2 ? -1 : 1, x = o + to * 5, w = 2.6; if (x - w > x0 && x + w < x1) face(signs, [[x - w, 4.1, z1 - .015], [x + w, 4.1, z1 - .015], [x + w, 6.1, z1 - .015], [x - w, 6.1, z1 - .015]], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], [MADE.name, i, 1, 1]);
    const e = o - to * (dw / 2 + 1.0); if (e > x0 + .5 && e < x1 - .5) { const z = z1 - .27; turned(out, e, z, [[.17, 2.30], [.20, 2.34], [.20, 3.36], [.185, 3.44], [.14, 3.52], [.07, 3.57], [.05, 3.60], [0, 3.60]], MADE.red, i, 24); pipe(out, [e, 3.58, z], [e, 3.70, z], .045, Z, i, 10, true); block(out, [e - .03, 3.68, z - .20], [e + .03, 3.73, z + .05], .008, MADE.dark, i); block(out, [e - .025, 3.77, z - .18], [e + .025, 3.81, z + .04], .008, MADE.dark, i); const hose = [[.05, 3.66, 0], [.20, 3.62, -.02], [.27, 3.45, -.04], [.27, 3.1, -.05], [.24, 2.75, -.06]].map(([a, y, d]) => [e + a, y, z + d]); for (let j = 1; j < hose.length; j++) pipe(out, hose[j - 1], hose[j], .026, MADE.dark, i, 8, j === 4); block(out, [e - .06, 2.6, z + .19], [e + .06, 3.3, z1], .008, MADE.steel, i); for (const y of [2.7, 3.2]) turned(out, e, z, [[.201, y], [.208, y + .005], [.208, y + .055], [.201, y + .06]], MADE.steel, i, 24); const s = side([e - .22, 4.35, z1], [1, 0, 0], [0, 1, 0], [0, 0, -1]); plate(out, s, [0, 0, .44, .62], 0, .012, .006, [MADE.red, i, .44, .62]); }
  }
  /** The whole course: every room's triangles, the names on the walls, the stand a target is on, and what throws shadows in each room, a little smaller than it looks, so that nothing lies in its own. */
  function shapes(course) {
    const parts = course.rooms.map(() => []), signs = [], stands = course.rooms.map(() => []), d = dice(course.seed + 77), end = course.rooms.length - 1;
    for (const b of course.boxes) {
      const out = parts[b.room], back = Math.min(b.room + 1, end), kind = MADE[b.is], r = course.rooms[b.room], low = b.is === 'wall' && b.to[1] < TALL - .01;
      if (b.is === 'crate') crate(out, b); else if (b.is === 'desk') cabinet(out, b, d); else if (b.is === 'drum') drum(out, b); else if (b.is === 'pillar') pillar(out, b); else if (b.is === 'door') door(out, b, back); else { boxOf(out, b.at, b.to, kind, b.room, { back: b.between ? back : b.room, top: false }); if (low) block(out, [b.at[0] - .05, b.to[1] - .09, b.at[2] - .05], [b.to[0] + .05, b.to[1] + .012, b.to[2] + .05], .02, MADE.steel, b.room); }
      if (b.is === 'door' || b.between || !(b.at[0] > r.x0 - .1 && b.to[0] < r.x1 + .1 && b.at[2] > r.z0 - .1)) continue; const cx = (b.at[0] + b.to[0]) / 2, cz = (b.at[2] + b.to[2]) / 2, w = (b.to[0] - b.at[0]) / 2, l = (b.to[2] - b.at[2]) / 2, put = (a, c) => stands[b.room].push([cx - a, b.at[1], cz - c, 1, cx + a, b.to[1], cz + c, kind]);
      if (b.is === 'drum') { const q = Math.min(w, l); put(q * .94, q * .30); put(q * .30, q * .94); put(q * .70, q * .70); } else { const s = { crate: .10, desk: .16, pillar: .065 }[b.is] ?? 0; put(w - s, l - s); }
    }
    course.rooms.forEach((r, i) => { fittings(parts[i], signs, r, i === end); const z = r.z0 + (r.z1 - r.z0) * FUSES, s = .03; stands[i].push([r.x1 - .24 + s, 2.6 + s, z - .72 + s, 1, r.x1, 5.0 - s, z + .72 - s, MADE.paint]); });   // the fuse box hangs out far enough to throw a shadow too
    for (const t of course.targets) if (t.how === 'slide') { block(parts[t.room], [t.x - 7, 0, t.z - .18], [t.x + 7, .10, t.z + .18], .02, MADE.steel, t.room, ['y-']); block(parts[t.room], [t.x - 7, .10, t.z - .05], [t.x + 7, .115, t.z + .05], 0, MADE.dark, t.room, ['y-']); }
    const stand = []; turned(stand, 0, 0, [[.95, 0], [.95, .07], [.92, .10], [.62, .10]], MADE.steel, 0, 40); turned(stand, 0, 0, [[.62, .10], [.60, .16], [.16, .17], [0, .17]], MADE.lit, 0, 40); turned(stand, 0, 0, [[.17, .165], [.17, .30], [.11, .34], [.11, 2.27], [.16, 2.29], [.16, 2.35], [0, 2.35]], MADE.steel, 0, 20);
    return { parts, signs, stand, stands };
  }
  /** How far behind the front of its box something really is where a line from `from` along `way` met it, along that line. m: what meets() gave. */
  function sunk(m, from, way) {
    const b = m?.box, n = m?.face; if (!b || !n) return 0; const p = from.map((v, i) => v + way[i] * m.far), c = Math.abs(way[0] * n[0] + way[1] * n[1] + way[2] * n[2]); let d = 0;
    if (b.is === 'crate') {
      const k = n[0] ? 0 : n[1] ? 1 : 2, [a, h] = [[2, 1], [0, 2], [0, 1]][k], W = b.to[a] - b.at[a], H = b.to[h] - b.at[h], x = p[a] - b.at[a], y = p[h] - b.at[h], r = SUNK.rim; if (Math.min(x, y, W - x, H - y) > r) d = SUNK.crate;
      if (d && k !== 1 && W > 2 && H > 2) { const f = (k === 2) === (n[k] < 0) ? 1 : -1, L = Math.hypot(W - r, H - r); if (Math.abs(((x - (f > 0 ? r / 2 : W - r / 2)) * f * (H - r) - (y - r / 2) * (W - r)) / L) < SUNK.brace) d = SUNK.over; }
    } else if (b.is === 'desk' && !n[1]) { const long = b.to[0] - b.at[0] > b.to[2] - b.at[2] ? 2 : 0; d = p[1] > b.to[1] - SUNK.top ? 0 : p[1] < SUNK.plinth ? SUNK.foot : n[long] ? SUNK.drawer : SUNK.end; }
    else if (b.is === 'drum') { const h = b.to[1], y = p[1], r = Math.min(b.to[0] - b.at[0], b.to[2] - b.at[2]) / 2, rib = Math.min(Math.abs(y - h / 3), Math.abs(y - h * 2 / 3)) < .05 || y < .09 || y > h - .09; d = !n[1] ? rib ? 0 : SUNK.skin : Math.hypot(p[0] - (b.at[0] + b.to[0]) / 2, p[2] - (b.at[2] + b.to[2]) / 2) > r - SUNK.skin ? 0 : SUNK.lid; }
    return Math.min(d / Math.max(c, .2), .4);
  }
  /** What a line meets, and how far away the thing itself is there: for holes, a laser's dot and whatever falls. */
  function touch(course, from, way, open, most) { const m = meets(course, from, way, open, most); return m && { ...m, far: m.far + sunk(m, from, way) }; }

  const core = { shapes, touch, sunk, MADE, SUNK, dice, stance, STANCE, ROOMS, TALL, THICK, DOOR, EYES, BODY, SHOWS, lay, roomAt, step, meets, clear, gel, MOLD, NECK, RISE, molded, through, zone, habit, wound, bores, takes, across, covers, slowed, LEAST, shoot, local, world, gone, HINGE, ARM, strike, done, mark, par, grade, total, run, aimAt, route, toward, search, stands, LOW, LEAN, MOVES, inView, leanRoom, leanSide, corner, maneuver };
  if (typeof module === 'object') module.exports = core; root.CourseCore = core;
})(globalThis);
