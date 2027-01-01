// A helicopter that comes for you: how it flies, what a round does to it, and how it comes down. Plain math: ride.js has the rules around it, the drawing is elsewhere.
// A light machine with one turbine; the shape is made up, the numbers are what such machines have: 2,650 lb in the air, 420 hp, a main rotor 27 ft across at 480 turns a minute, at most 225 ft/s ahead. It can only speed up by tilting, as they do.
// Feet and seconds; x right, y up, z ahead; yaw 0 looks along z and grows to the right, pitch grows nose down, roll grows right side down. Its own middle is on the cabin floor under the mast.
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), near = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt)), turnTo = a => Math.atan2(Math.sin(a), Math.cos(a)), G = 32.17;
  const ROTOR = 13.5, FASTEST = 225, TILT = .52, DRAG = G * Math.tan(.105) / 211 ** 2, CLIMB = 30;
  /* What a round can meet: middle and half sizes of a rounded body, and what going through costs it, in foot-pounds. */
  const PARTS = [
    { id: 'engine', at: [0, 6.0, -1.4], r: [1.0, .85, 1.9], cost: 900, is: 'metal' }, { id: 'tail', at: [.35, 4.5, -17.6], r: [.55, .95, .95], cost: 500, is: 'metal' }, { id: 'pilot', at: [.95, 2.9, 3.3], r: [.62, 1.35, .62], cost: 330, is: 'flesh' },
    { id: 'cabin', at: [0, 2.5, 1.4], r: [2.5, 2.7, 4.9], cost: 35, is: 'metal' }, { id: 'boom', at: [0, 4.2, -10], r: [.62, .62, 7.6], cost: 35, is: 'metal' }];
  /* How much of a round's work each one takes before it gives up, in foot-pounds. */
  const LASTS = { engine: 2600, tail: 1300, pilot: 420 };

  /** From its own feet into the place; and a direction only. */
  function turned(t, [x, y, z]) { const cr = Math.cos(t.roll), sr = Math.sin(t.roll), cp = Math.cos(t.pitch), sp = Math.sin(t.pitch), cy = Math.cos(t.yaw), sy = Math.sin(t.yaw), a = x * cr + y * sr, b = -x * sr + y * cr, c = z * cp + b * sp; return [a * cy + c * sy, -z * sp + b * cp, -a * sy + c * cy]; }
  const carried = (t, p) => { const q = turned(t, p); return [t.x + q[0], t.y + q[1], t.z + q[2]]; };
  /** And back again. */
  function own(t, [X, Y, Z]) { const cr = Math.cos(t.roll), sr = Math.sin(t.roll), cp = Math.cos(t.pitch), sp = Math.sin(t.pitch), cy = Math.cos(t.yaw), sy = Math.sin(t.yaw), a = X * cy - Z * sy, c = X * sy + Z * cy, b = c * sp + Y * cp; return [a * cr - b * sr, a * sr + b * cr, c * cp - Y * sp]; }

  /** side: which side of the road it comes up on, 1 is right. vel: how fast it goes already, [x, z]: it comes along low over the water, unseen, as fast as you ride, and only then climbs. */
  const make = ({ side = 1, x = 0, y = 0, z = 0, yaw = 0, seed = 1, vel = [0, 0] } = {}) => ({ side, x, y, z, yaw, seed, vx: vel[0], vy: 0, vz: vel[1], roll: 0, pitch: Math.atan(DRAG * (vel[0] ** 2 + vel[1] ** 2) / G), spin: 0, blades: 0, t: 0, took: { engine: 0, tail: 0, pilot: 0 }, lost: null, lostAt: 0, smoke: 0, down: null });
  /** Where whoever is at the gun stands: in the door toward the road. gunAt: what the gun swings about. */
  const door = t => carried(t, [-t.side * 1.35, .10, .10]), gunAt = t => carried(t, [-t.side * 2.45, 2.55, .10]), lamp = t => carried(t, [0, -.2, 4.6]);
  /** The end of its barrel, 2.32 ft before what it swings about, when it looks at `to`: there the rounds start and the gas burns. */
  const muzzle = (t, to) => { const g = gunAt(t), x = to[0] - g[0], z = to[2] - g[2], l = Math.hypot(x, z) || 1; return [g[0] + x / l * 2.32, g[1] + .03, g[2] + z / l * 2.32]; };

  /** One moment of flying. to: where it wants to be and how that place moves: { at: [x, y, z], vel: [x, z], yaw }. floor(x, z): how high the ground or the water is. clear(x, z): how far it is from what it must not touch, sideways, and which way is out: [feet, x, z]. */
  function fly(t, to, dt, floor = () => -14, clear = null) {
    t.t += dt; if (t.down) { /* in the water it goes under within seconds; on land it lies where it fell */ const k = Math.exp(-3 * dt); t.vx *= k; t.vz *= k; t.x += t.vx * dt; t.z += t.vz * dt; t.spin *= k; t.yaw = turnTo(t.yaw + t.spin * dt); if (t.down.wet) t.y -= 3.2 * dt; else t.y = Math.max(t.y - 12 * dt, t.down.at[1] + 1.9); return t; } const S = Math.sin(t.yaw), C = Math.cos(t.yaw), ahead = t.vx * S + t.vz * C; let vx, vz, vy;
    if (!t.lost) {
      vx = to.vel[0] + clamp((to.at[0] - t.x) * .75, -55, 55); vz = to.vel[1] + clamp((to.at[2] - t.z) * .75, -60, 60); vy = clamp((to.at[1] - t.y) * 1.1, -CLIMB, CLIMB);
      const room = clear?.(t.x, t.z); if (room && room[0] < ROTOR + 12) { const k = (ROTOR + 12 - room[0]) * 2.2; vx += room[1] * k; vz += room[2] * k; }
      const fast = Math.hypot(vx, vz); if (fast > FASTEST) { vx *= FASTEST / fast; vz *= FASTEST / fast; }
      t.spin = near(t.spin, clamp(turnTo(to.yaw - t.yaw) * 1.6, -.9, .9), 3, dt);
    } else {
      /* What it is like when something gives up: without the engine the blades keep turning in the air from below and it comes down at 28 ft/s; without the tail rotor nothing holds the body against the turning blades; without the pilot it falls over to the side it leans. Always away from the bridge. For the first two seconds it still holds itself up beside you: that is what whoever flies it fights for, and from the road, a hundred feet over the water, it is all there is to see. */
      const since = t.t - t.lostAt, late = clamp((since - 1.7) / .8), way = to.yaw, s = t.side * (6 + 34 * late); vx = to.vel[0] * (1 - late * .5) + s * Math.cos(way); vz = to.vel[1] * (.97 - late * .12) - s * Math.sin(way);
      if (t.lost === 'engine') { vy = Math.sin(since * 5) * 5 * (1 - late) - 34 * late; t.spin = near(t.spin, t.side * .25 * late + Math.sin(since * 6.1) * .5 * (1 - late), 3, dt); } else if (t.lost === 'tail') { vy = 3 * (1 - late) - 46 * late; t.spin = clamp(t.spin + (1.8 - t.spin * .32) * dt, -6, 6); } else { vy = 9 * (1 - late) - 95 * late; t.spin = near(t.spin, t.side * .7, 1.5, dt); }
    }
    const ax = (vx - t.vx) * 1.5, az = (vz - t.vz) * 1.5, drag = DRAG * ahead * Math.abs(ahead), most = Math.tan(TILT) * G, on = clamp(ax * S + az * C + drag, -most, most), aside = clamp(ax * C - az * S, -most, most), wild = t.lost === 'pilot' ? clamp((t.t - t.lostAt - 1.1) * .6) * t.side : 0;
    t.pitch = near(t.pitch, Math.atan(on / G) + Math.abs(wild) * .5, 3.2, dt); t.roll = near(t.roll, Math.atan(aside / G) + wild * 1.1, 3.2, dt);
    const f = Math.tan(clamp(t.pitch, -.9, .9)) * G - drag, a = Math.tan(clamp(t.roll, -.9, .9)) * G; t.vx += (f * S + a * C) * dt; t.vz += (f * C - a * S) * dt; t.vy += clamp((vy - t.vy) * 2.4, -G * .9, G * .45) * dt;
    t.yaw = turnTo(t.yaw + t.spin * dt); t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt; t.blades = (t.blades + (t.lost === 'engine' ? 36 : 50.3) * dt) % (Math.PI * 2); t.smoke = clamp((t.took.engine / LASTS.engine - .35) * 1.6);
    const low = floor(t.x, t.z); if (t.lost && t.y < low + 1.2) { t.down ??= { at: [t.x, low, t.z], hard: Math.hypot(t.vx, t.vy, t.vz), wet: low < 0, t: t.t }; } else if (!t.lost && t.y < low + 7) { t.y = low + 7; t.vy = Math.max(0, t.vy); }
    return t;
  }

  /** What a line meets, nearest first: { far, out, part, is, n }. Its own man in the door is somebody of ride.js. */
  function meets(t, from, way, most = 700) {
    const o = own(t, [from[0] - t.x, from[1] - t.y, from[2] - t.z]), w = own(t, way), out = []; for (const p of PARTS) { const q = o.map((v, i) => (v - p.at[i]) / p.r[i]), d = w.map((v, i) => v / p.r[i]), a = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, b = q[0] * d[0] + q[1] * d[1] + q[2] * d[2], c = q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - 1, k = b * b - a * c; if (k <= 0) continue; const s = Math.sqrt(k), far = (-b - s) / a, end = (-b + s) / a; if (end < 0 || far > most) continue; const at = Math.max(0, far), n = q.map((v, i) => (v + d[i] * at) / p.r[i]), l = Math.hypot(...n) || 1; out.push({ far: at, out: end, part: p.id, is: p.is, cost: p.cost, n: turned(t, n.map(v => v / l)) }); }
    return out.sort((x, y) => x.far - y.far);
  }
  /** A round with so much work in it goes into a part. What is left of it, and whether that part has just given up. */
  function harm(t, hit, ftlb) { const did = Math.min(ftlb, hit.cost), left = ftlb - did; let gave = null; if (hit.part in LASTS) { const was = t.took[hit.part]; t.took[hit.part] = was + did; if (!t.lost && t.took[hit.part] >= LASTS[hit.part]) { gave = t.lost = hit.part; t.lostAt = t.t; } } return { left, gave }; }

  const core = { make, fly, meets, harm, door, gunAt, muzzle, lamp, carried, turned, own, PARTS, LASTS, ROTOR, FASTEST, TILT };
  if (typeof module === 'object') module.exports = core; root.Heli = core;
})(globalThis);
