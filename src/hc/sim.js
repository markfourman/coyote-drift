// Hardcore courses: a free-driving car, blocks and hazards, 120 steps a second.
// Pure maths with no graphics, so a solver can prove every course can be finished.
// Ground plane is (x = right, f = forward); y is height.

export const STEP = 1 / 120;
export const HC = {
  speed: 24, accel: 60, brake: 75,       // m/s and m/s²
  airAccel: 25, airBrake: 40, airMin: 9, // holding Brake in the air shortens a jump
  turn: 3.1, airTurn: 2.5,               // radians a second at full lock
  gravity: 40, jump: 13.5, cut: 5,       // letting go early caps the climb at `cut`
  coyote: 0.09, coyoteAssist: 0.16, buffer: 0.12,
  kickOut: 13, kickUp: 14, wallMin: 9, wallSlip: 0.12, wallMaxFall: 3,
  pad: 20, boost: 34, boostTime: 0.9,
  radius: 0.8, tall: 1.2,
  grace: 0.55,                           // how far past an edge the car still counts as on it
  lip: 0.3,                              // how far below a ledge the car still climbs onto it
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x) => x * x * (3 - 2 * x);
const shape = (u) => u * (0.4 + 0.6 * Math.abs(u));

/** Ping-pong position from 0 to 1 with a rest at each end. */
export function swing(move, t) {
  const hold = move.hold ?? 0.15, span = 0.5 - hold;
  let u = (t / move.period + (move.phase || 0)) % 1;
  if (u < 0) u += 1;
  if (u < hold) return 0;
  if (u < 0.5) return smooth((u - hold) / span);
  if (u < 0.5 + hold) return 1;
  return 1 - smooth((u - 0.5 - hold) / span);
}

export function offsetAt(move, t, out) {
  if (!move) { out.x = out.y = out.f = 0; return out; }
  const k = swing(move, t);
  out.x = (move.x || 0) * k; out.y = (move.y || 0) * k; out.f = (move.f || 0) * k;
  return out;
}

/** Crusher: how far above the floor its underside is. It waits, slams, rests and lifts. */
export function crusherHeight(c, t) {
  let u = (t / c.period + c.phase) % 1;
  if (u < 0) u += 1;
  if (u < 0.5) return c.lift;                                  // open
  if (u < 0.56) return c.lift * (1 - (u - 0.5) / 0.06);        // slam
  if (u < 0.74) return 0;                                      // shut
  return c.lift * smooth((u - 0.74) / 0.26);                   // lift
}

export const sweeperAngle = (w, t) => w.phase * Math.PI * 2 + (t / w.period) * Math.PI * 2;

export const emptyInput = () => ({ steer: 0, drift: false, jumpHeld: false, jumpPressed: false });

const A = { x: 0, y: 0, f: 0 }, B = { x: 0, y: 0, f: 0 };

export class Course {
  /** pad: extra margin on hazards, used by tests to prove there is slack for a human. */
  constructor(level, { pad = 0, assist = false } = {}) {
    this.level = level;
    // Assist: smaller hazards and a longer grace after an edge
    this.pad = assist ? -0.15 : pad;
    this.coyote = assist ? HC.coyoteAssist : HC.coyote;
    this.reset();
  }

  reset() {
    const s = this.level.start;
    this.t = 0;
    this.events = [];
    this.gone = {};    // crumbling tiles: id -> time first touched
    this.car = {
      x: s.x, y: s.y, f: s.f, yaw: s.yaw || 0, v: 0, vy: 0, u: 0, mode: 'ground', on: -1,
      coyote: 0, buffer: 0, cut: false, airT: 0, boostT: 0, noSteer: 0, wall: -1, nx: 0, nf: 0,
      wallCoyote: 0, noGrab: -1, noGrabT: 0, padHit: -1, why: '', deadT: 0,
    };
    this.prev = { ...this.car };
  }

  clone() {
    const c = Object.create(Course.prototype);
    c.level = this.level; c.pad = this.pad; c.coyote = this.coyote; c.t = this.t; c.events = [];
    c.gone = this.gone;   // copied only when it changes
    c.car = { ...this.car };
    c.prev = c.car;
    return c;
  }

  emit(type, data) { this.events.push({ type, ...data }); }

  solidOn(s) {
    if (s.kind !== 'crumble') return true;
    const at = this.gone[s.id];
    return at === undefined || this.t - at <= s.delay;
  }

  /** Highest block top under a point, no higher than `max`. */
  groundBelow(x, f, max, grace = HC.grace) {
    let best = -Infinity, hit = null;
    for (const s of this.level.solids) {
      offsetAt(s.move, this.t, A);
      const top = s.y1 + A.y;
      if (top > max || top <= best) continue;
      if (x < s.x0 + A.x - grace || x > s.x1 + A.x + grace || f < s.f0 + A.f - grace || f > s.f1 + A.f + grace) continue;
      if (!this.solidOn(s)) continue;
      best = top; hit = s;
    }
    return hit ? { y: best, solid: hit } : null;
  }

  step(input) {
    const c = this.car, dt = STEP;
    Object.assign(this.prev, c);
    if (c.mode === 'dead' || c.mode === 'won') { c.deadT += dt; return; }
    const before = this.t;
    this.t += dt;
    const level = this.level, braking = !!input.drift;

    // ride a moving block
    if (c.mode === 'ground' && c.on >= 0) {
      const s = level.solids[c.on];
      if (s.move) {
        offsetAt(s.move, before, A); offsetAt(s.move, this.t, B);
        c.x += B.x - A.x; c.f += B.f - A.f; c.y += B.y - A.y;
      }
    }

    // steering
    c.u += (clamp(input.steer, -1, 1) - c.u) * (1 - Math.exp(-dt / 0.035));
    if (input.steer === 0 && Math.abs(c.u) < 0.05) c.u = 0;
    if (c.noSteer > 0) c.noSteer -= dt;
    else if (c.mode !== 'wall') c.yaw += shape(c.u) * (c.mode === 'ground' ? HC.turn : HC.airTurn) * dt;

    // speed
    if (c.boostT > 0) c.boostT -= dt;
    if (c.mode === 'ground') {
      const goal = braking ? 0 : c.boostT > 0 ? HC.boost : HC.speed;
      if (c.v < goal) c.v = Math.min(goal, c.v + HC.accel * dt);
      else c.v = Math.max(goal, c.v - (braking ? HC.brake : 24) * dt);
    } else if (c.mode === 'air') {
      if (braking) c.v = Math.max(Math.min(c.v, HC.airMin), c.v - HC.airBrake * dt);
      else if (c.v < HC.speed) c.v = Math.min(HC.speed, c.v + HC.airAccel * dt);
    }

    c.x += Math.sin(c.yaw) * c.v * dt;
    c.f += Math.cos(c.yaw) * c.v * dt;

    this.sides();
    this.jumping(input, dt);
    this.vertical(dt);
    this.pads();
    if (c.on >= 0 && c.mode === 'ground') {
      const s = level.solids[c.on];
      if (s.kind === 'crumble' && this.gone[s.id] === undefined) {
        this.gone = { ...this.gone, [s.id]: this.t };
        this.emit('crack', { id: s.id });
      }
    }
    this.hazards();
  }

  /** Blocks push the car out sideways. In the air, a ride wall catches it. */
  sides() {
    const c = this.car, R = HC.radius;
    let touching = false;
    for (const s of this.level.solids) {
      offsetAt(s.move, this.t, A);
      if (c.y + HC.lip >= s.y1 + A.y || c.y + HC.tall <= s.y0 + A.y) continue;
      const x0 = s.x0 + A.x, x1 = s.x1 + A.x, f0 = s.f0 + A.f, f1 = s.f1 + A.f;
      const reach = c.mode === 'wall' && c.wall === s.id ? R + 0.05 : R;
      const dx = c.x - clamp(c.x, x0, x1), df = c.f - clamp(c.f, f0, f1);
      const d2 = dx * dx + df * df;
      if (d2 > reach * reach || !this.solidOn(s)) continue;
      let nx, nf, push;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        nx = dx / d; nf = df / d; push = R - d;
      } else {
        const l = c.x - x0, r = x1 - c.x, b = c.f - f0, t = f1 - c.f, m = Math.min(l, r, b, t);
        nx = m === l ? -1 : m === r ? 1 : 0;
        nf = m === b ? -1 : m === t ? 1 : 0;
        push = m + R;
      }
      if (push > 0) { c.x += nx * push; c.f += nf * push; }
      let vx = Math.sin(c.yaw) * c.v, vf = Math.cos(c.yaw) * c.v;
      const into = vx * nx + vf * nf;
      vx -= Math.min(0, into) * nx; vf -= Math.min(0, into) * nf;
      const along = Math.hypot(vx, vf);
      if (c.mode === 'wall' && c.wall === s.id) { touching = true; continue; }
      if (s.kind === 'wall' && c.mode === 'air' && along >= HC.wallMin && !(c.noGrab === s.id && c.noGrabT > 0) && (nx === 0 || nf === 0)) {
        c.mode = 'wall'; c.wall = s.id; c.nx = nx; c.nf = nf; c.cut = false; c.on = -1;
        c.yaw = Math.atan2(vx, vf); c.v = Math.max(along, 18); c.vy = clamp(c.vy, -1, 8);
        touching = true;
        this.emit('grab');
      } else if (into < 0) {
        // slide along the face; only the speed that still points the car's way is kept
        c.v = Math.max(0, vx * Math.sin(c.yaw) + vf * Math.cos(c.yaw));
      }
    }
    if (c.mode === 'wall' && !touching) { c.mode = 'air'; c.wallCoyote = this.coyote; }
  }

  jumping(input, dt) {
    const c = this.car;
    if (input.jumpPressed) c.buffer = HC.buffer;
    else if (c.buffer > 0) c.buffer -= dt;
    if (c.noGrabT > 0) c.noGrabT -= dt;
    if (c.buffer > 0) {
      if (c.mode === 'ground' || (c.mode === 'air' && c.coyote > 0)) this.leap(HC.jump, true, 'jump');
      else if (c.mode === 'wall' || (c.mode === 'air' && c.wallCoyote > 0)) this.kick();
    }
    if (c.mode === 'air') { c.coyote -= dt; c.wallCoyote -= dt; }
    if (c.cut && c.vy > HC.cut && !input.jumpHeld) { c.vy = HC.cut; c.cut = false; }
  }

  leap(up, cut, type) {
    const c = this.car;
    c.mode = 'air'; c.vy = up; c.cut = cut; c.airT = 0; c.coyote = 0; c.buffer = 0; c.wallCoyote = 0; c.on = -1;
    this.emit(type);
  }

  kick() {
    const c = this.car;
    const vx = Math.sin(c.yaw) * c.v + c.nx * HC.kickOut, vf = Math.cos(c.yaw) * c.v + c.nf * HC.kickOut;
    c.v = Math.min(27, Math.hypot(vx, vf));
    c.yaw = Math.atan2(vx, vf);
    c.noSteer = 0.14; c.noGrab = c.wall; c.noGrabT = 0.3;
    this.leap(HC.kickUp, true, 'kick');
  }

  vertical(dt) {
    const c = this.car;
    if (c.mode === 'ground') {
      const g = this.groundBelow(c.x, c.f, c.y + HC.lip);
      if (g && g.y >= c.y - 0.35) { c.y = g.y; c.on = g.solid.id; return; }
      c.mode = 'air'; c.vy = 0; c.on = -1; c.coyote = this.coyote; c.airT = 0; c.cut = false;
      return;
    }
    const y0 = c.y;
    if (c.mode === 'wall') {
      c.vy = c.vy > 0 ? c.vy - HC.gravity * dt : Math.max(-HC.wallMaxFall, c.vy - HC.gravity * HC.wallSlip * dt);
      c.y += c.vy * dt;
    } else {
      c.y += c.vy * dt - 0.5 * HC.gravity * dt * dt;
      c.vy -= HC.gravity * dt;
      c.airT += dt;
    }
    if (c.vy <= 0) {
      const g = this.groundBelow(c.x, c.f, y0 + HC.lip);
      if (g && c.y <= g.y) {
        const impact = -c.vy;
        c.y = g.y; c.vy = 0; c.mode = 'ground'; c.on = g.solid.id; c.cut = false; c.noGrab = -1;
        this.emit('land', { impact, airT: c.airT });
        if (c.buffer > 0) this.leap(HC.jump, true, 'jump');
      }
    }
  }

  pads() {
    const c = this.car;
    let on = -1;
    if (c.mode === 'ground') {
      for (const p of this.level.pads) {
        if (c.x < p.x0 || c.x > p.x1 || c.f < p.f0 || c.f > p.f1 || Math.abs(c.y - p.y) > 0.3) continue;
        on = p.id;
        if (c.padHit === p.id) break;
        if (p.kind === 'jump') this.leap(HC.pad, false, 'pad');
        else { c.boostT = HC.boostTime; c.v = Math.max(c.v, HC.boost); this.emit('boost'); }
        break;
      }
    }
    c.padHit = on >= 0 ? on : c.mode === 'ground' ? -1 : c.padHit;
  }

  die(why) {
    const c = this.car;
    c.mode = 'dead'; c.why = why; c.deadT = 0;
    this.emit('die', { why });
  }

  hazards() {
    const c = this.car, L = this.level, pad = this.pad, t = this.t;
    if (c.y < L.floor) return this.die('fall');
    const cy = c.y + 0.6;
    for (const h of L.saws) {
      offsetAt(h.move, t, A);
      const dx = c.x - (h.x + A.x), dy = cy - (h.y + A.y), df = c.f - (h.f + A.f);
      if (Math.abs(dx) > h.r + 1.5 || Math.abs(df) > h.r + 1.5 || Math.abs(dy) > h.r + 1.5) continue;
      const flat = h.axis === 'x' ? dx : h.axis === 'y' ? dy : df;
      const radial = Math.sqrt(Math.max(0, dx * dx + dy * dy + df * df - flat * flat));
      const over = Math.max(0, radial - h.r);
      if (over * over + flat * flat < (0.72 + pad) ** 2) return this.die('saw');
    }
    for (const h of L.spikes) {
      if (c.x > h.x0 - pad && c.x < h.x1 + pad && c.f > h.f0 - pad && c.f < h.f1 + pad && c.y < h.y + 0.45 + pad * 0.5 && c.y > h.y - 1) return this.die('spikes');
    }
    for (const w of L.sweepers) {
      if (c.y > w.y + 0.2 + pad * 0.5 || c.y + HC.tall < w.y - 0.2) continue;
      const a = sweeperAngle(w, t), ex = Math.cos(a) * w.len, ef = Math.sin(a) * w.len;
      const px = c.x - w.x, pf = c.f - w.f;
      const k = clamp((px * ex + pf * ef) / (w.len * w.len), 0, 1);
      if (Math.hypot(px - ex * k, pf - ef * k) < 0.85 + pad) return this.die('sweeper');
    }
    for (const q of L.crushers) {
      const m = 0.55 + pad;
      if (c.x < q.x0 - m || c.x > q.x1 + m || c.f < q.f0 - m || c.f > q.f1 + m) continue;
      const bottom = q.y + crusherHeight(q, t);
      if (c.y + 1 > bottom - pad * 0.5 && c.y < bottom + q.size) return this.die('crusher');
    }
    const g = L.goal;
    if (c.x > g.x0 && c.x < g.x1 && c.f > g.f0 && c.f < g.f1 && c.y > g.y - 0.5 && c.y < g.y + 5) {
      c.mode = 'won'; c.deadT = 0;
      this.emit('finish', { time: t });
    }
  }
}
