// The car and the race. Fixed 120 steps a second, no physics engine, no graphics.
import { TUNING, gravityFor, glideFor, speedsFor } from './tuning.js';
import { frameAt, segmentAt, deckHeight } from './track.js';

export const STEP = 1 / 120;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function shapeSteer(u) {
  const a = Math.abs(u), k = TUNING.steerLinear;
  return Math.sign(u) * (k * a + (1 - k) * a * a);
}
export function unshapeSteer(y) {
  const a = Math.min(1, Math.abs(y)), k = TUNING.steerLinear;
  const v = k >= 0.999 ? a : (-k + Math.sqrt(k * k + 4 * (1 - k) * a)) / (2 * (1 - k));
  return Math.sign(y) * v;
}

export const emptyInput = () => ({ steer: 0, drift: false, jumpHeld: false, jumpPressed: false });

export class Run {
  constructor(track, { assist = false } = {}) {
    this.track = track;
    this.assist = assist;
    this.frame = {};
    this.reset();
  }

  reset() {
    const tr = this.track;
    this.t = 0;
    this.finished = false;
    this.events = [];
    this.settled = new Map();
    this.checkpoint = -1;
    this.falls = 0;
    this.ringsHit = new Set();
    this.lastJump = null;
    this.car = this.freshCar(tr.start.s, 0);
    this.prev = { ...this.car };
  }

  freshCar(s, v) {
    const seg = segmentAt(this.track, s) || this.track.segments[0];
    const e = deckHeight(seg, this.t || 0, this.settled?.get(seg.platform));
    return {
      s, x: seg.off, z: e, vz: 0, v, u: 0, lat: 0, mode: 'ground', deck: e, offSide: false,
      coyoteT: 0, bufferT: 0, boostT: 0, easeT: 0, padHeld: false,
      driftT: 0, driftBoostT: 0, drifting: false, airT: 0, fallT: 0, flight: null, flightT: 0,
      gliding: false, seg: seg.platform, missed: -1,
    };
  }

  emit(type, data) { this.events.push({ type, ...data }); }

  get gravity() { return gravityFor(this.track.theme); }
  get speeds() { return speedsFor(this.track.pace); }
  get coyoteTime() { return this.assist ? TUNING.coyoteAssist : TUNING.coyote; }

  /** The gap whose run-up the car is in, if any. */
  zoneAt(s) {
    for (const g of this.track.gaps) if (s >= g.zoneStart && s < g.s0 + 4) return g;
    return null;
  }

  nextGap(s = this.car.s) { return this.track.gaps.find((g) => g.s1 > s) || null; }

  step(input) {
    const tr = this.track, c = this.car, dt = STEP;
    Object.assign(this.prev, c);
    if (this.finished) { this.coast(dt); return; }
    this.t += dt;

    // steering follows the thumb almost instantly, and stops when the thumb does
    const target = clamp(input.steer, -1, 1);
    c.u += (target - c.u) * (1 - Math.exp(-dt / TUNING.steerTau));
    if (target === 0 && Math.abs(c.u) < 0.05) c.u = 0;

    if (c.mode === 'fall') { this.stepFall(dt); return; }

    const sp = this.speeds;
    const zone = this.zoneAt(c.s);
    const inFlight = c.mode === 'flight';
    const grounded = c.mode === 'ground';

    // drift
    const driftingNow = input.drift && grounded && Math.abs(c.u) > 0.2;
    if (driftingNow) c.driftT += dt;
    if (!input.drift) {
      if (c.driftT >= TUNING.driftHold && !zone) { c.driftBoostT = TUNING.driftBoostTime; this.emit('driftBoost'); }
      c.driftT = 0;
    }
    c.drifting = driftingNow;

    // speed
    let goal = sp.cruise, rate = sp.accel;
    if (inFlight) goal = sp.launch;
    else if (zone && zone.boost) { goal = sp.boost; rate = sp.boostAccel; c.boostT = Math.max(c.boostT, 0.4); c.easeT = 0; }
    else if (zone) { c.boostT = 0; c.easeT = 0; c.driftBoostT = 0; rate = sp.accel * 1.6; }
    else if (c.boostT > 0) {
      goal = sp.boost; rate = sp.boostAccel;
      if (c.mode === 'ground') { c.boostT -= dt; if (c.boostT <= 0) { c.boostT = 0; c.easeT = TUNING.boostEase; } }
    } else if (c.easeT > 0) {
      c.easeT = Math.max(0, c.easeT - dt);
      goal = sp.cruise + (sp.boost - sp.cruise) * (c.easeT / TUNING.boostEase);
    } else if (c.driftBoostT > 0) { goal = sp.driftBoost; rate = sp.accel * 2; c.driftBoostT -= dt; }
    else if (driftingNow) goal = sp.drift;
    if (c.v < goal) c.v = Math.min(goal, c.v + rate * dt);
    else if (c.v > goal && (c.mode === 'ground' || zone)) c.v = Math.max(goal, c.v - sp.brake * dt);

    // move
    const sPrev = c.s;
    c.s += c.v * dt;
    let lat = shapeSteer(c.u) * (inFlight ? sp.flightSteer : sp.steer * (driftingNow ? TUNING.driftTurn : 1));
    if (grounded) lat -= sp.push * c.v * c.v * frameAt(tr, c.s, this.frame).k;
    c.lat = lat;
    c.x += lat * dt;
    if (inFlight) c.x = clamp(c.x, c.flight.off - sp.flightHalf, c.flight.off + sp.flightHalf);

    // the jump press is remembered for a moment in case it came just before landing
    if (input.jumpPressed && !inFlight) c.bufferT = TUNING.jumpBuffer;
    else c.bufferT = Math.max(0, c.bufferT - dt);
    if (input.jumpPressed) {
      const g = this.nextGap(c.s - 3);
      if (g && g.s0 - c.s < 70 * tr.pace) this.lastJump = { gap: g.index, beforeEdgeMs: ((g.s0 - c.s) / c.v) * 1000 };
    }

    this.stepVertical(input, sPrev, dt);
    this.passThings(sPrev);
  }

  jump() {
    const c = this.car;
    c.mode = 'air';
    c.vz = TUNING.jumpSpeed;
    c.airT = 0;
    c.bufferT = 0;
    this.emit('jump');
  }

  stepVertical(input, sPrev, dt) {
    const tr = this.track, c = this.car;
    if (c.mode === 'ground') {
      const seg = segmentAt(tr, c.s);
      if (!seg) {
        // grace runs from the edge itself, not from the step that noticed it
        const edge = tr.gaps.find((g) => c.s >= g.s0 && c.s < g.s1);
        c.mode = 'coyote';
        c.coyoteT = this.coyoteTime - (edge ? (c.s - edge.s0) / c.v : 0);
      } else {
        c.seg = seg.platform;
        c.z = c.deck = deckHeight(seg, this.t, this.settled.get(seg.platform));
        if (Math.abs(c.x - seg.off) > seg.width / 2 + 0.6) { c.mode = 'air'; c.vz = 0; c.airT = 0; c.offSide = true; return; }
        if (c.bufferT > 0) this.jump();
        return;
      }
    }
    if (c.mode === 'coyote') {
      if (c.bufferT > 0 && c.coyoteT >= -1e-9) { this.jump(); return; }
      c.coyoteT -= dt;
      if (c.coyoteT < -1e-9) { c.mode = 'air'; c.vz = 0; c.airT = 0; }
      return;
    }

    // airborne
    const flying = c.mode === 'flight';
    c.gliding = flying && input.jumpHeld;
    const g = flying && input.jumpHeld ? glideFor(tr.theme) : this.gravity;
    const zPrev = c.z;
    c.z += c.vz * dt - 0.5 * g * dt * dt;
    c.vz -= g * dt;
    c.airT += dt;
    if (flying) { c.flightT += dt; this.checkRings(sPrev); }

    const seg = segmentAt(tr, c.s, TUNING.edgeForgive);
    if (seg && Math.abs(c.x - seg.off) <= seg.width / 2 + 0.6) {
      const e = deckHeight(seg, this.t, this.settled.get(seg.platform));
      // judge the far edge at the exact point the car crosses it
      const lip = seg.s0 - TUNING.edgeForgive;
      if (sPrev < lip && zPrev + (c.z - zPrev) * ((lip - sPrev) / (c.s - sPrev)) < e - 0.002) c.missed = seg.platform;
      if (c.z <= e && c.vz <= 0 && c.missed !== seg.platform && zPrev >= e - 0.06) { this.land(seg, e); return; }
    }
    if (c.z < c.deck - (flying ? 7 : 5)) this.fall();
  }

  land(seg, e) {
    const c = this.car;
    const impact = -c.vz;
    const flying = c.mode === 'flight';
    const airT = c.airT;
    c.mode = 'ground';
    c.missed = -1;
    c.z = c.deck = e;
    c.vz = 0;
    c.seg = seg.platform;
    c.offSide = false;
    c.gliding = false;
    if (seg.bob && !this.settled.has(seg.platform)) this.settled.set(seg.platform, this.t);
    if (flying) {
      const fl = c.flight;
      const all = fl.rings.every((_, i) => this.ringsHit.has(`${fl.index}:${i}`));
      if (all) { c.boostT = TUNING.boostTime; this.emit('perfect'); }
      c.flight = null;
    }
    this.emit('land', { impact, airT, flying });
    if (c.bufferT > 0) this.jump();
  }

  checkRings(sPrev) {
    const c = this.car, fl = c.flight;
    fl.rings.forEach((r, i) => {
      if (sPrev < r.s && c.s >= r.s && Math.hypot(c.x - r.x, c.z + 0.6 - r.h) < 4) {
        this.ringsHit.add(`${fl.index}:${i}`);
        this.emit('ring', { flight: fl.index, ring: i });
      }
    });
  }

  passThings(sPrev) {
    const tr = this.track, c = this.car;
    if (c.mode === 'fall') return;
    for (const pad of tr.boosts) {
      if (sPrev < pad.s && c.s >= pad.s && Math.abs(c.z - c.deck) < 9) {
        c.boostT = TUNING.boostTime; c.easeT = 0; this.emit('boost');
      }
    }
    for (const fl of tr.flights) {
      if (sPrev < fl.launch && c.s >= fl.launch && c.mode !== 'flight') {
        c.mode = 'flight'; c.flight = fl; c.flightT = 0; c.airT = 0;
        c.z = c.deck = fl.e; c.vz = TUNING.launchUp; c.v = this.speeds.launch;
        c.boostT = 0; c.easeT = 0; c.bufferT = 0; c.drifting = false;
        for (let i = 0; i < 5; i++) this.ringsHit.delete(`${fl.index}:${i}`);
        this.emit('launch');
      }
    }
    for (const h of tr.hops) {
      if (sPrev < h.s && c.s >= h.s && (c.mode === 'ground' || c.mode === 'coyote')) {
        c.mode = 'air'; c.vz = h.vz; c.airT = 0; c.v = Math.max(c.v, this.speeds.launch); c.boostT = 0.5; this.emit('hop');
      }
    }
    for (let i = this.checkpoint + 1; i < tr.checkpoints.length; i++) {
      if (c.s >= tr.checkpoints[i].s) { this.checkpoint = i; this.emit('checkpoint', { n: i }); }
    }
    if (c.s >= tr.finishS && !this.finished) { this.finished = true; this.emit('finish', { time: this.t }); }
  }

  fall() {
    const c = this.car;
    if (c.mode === 'fall') return;
    c.mode = 'fall';
    c.fallT = 0;
    c.gliding = false;
    c.drifting = false;
    this.falls++;
    this.emit('fall');
  }

  stepFall(dt) {
    const c = this.car;
    c.fallT += dt;
    c.s += c.v * dt * 0.4;
    c.z += c.vz * dt;
    c.vz -= this.gravity * dt * 0.6;
    if (c.fallT >= TUNING.respawnTime - 1e-9) this.respawn();
  }

  respawn() {
    const tr = this.track;
    const cp = tr.checkpoints[this.checkpoint];
    const s = cp ? cp.s : tr.start.s;
    for (const seg of tr.segments) if (seg.s0 > s) this.settled.delete(seg.platform);
    const here = segmentAt(tr, s);
    if (here) this.settled.set(here.platform, -10);
    const u = this.car.u;
    this.car = this.freshCar(s, cp ? this.speeds.cruise : 0);
    this.car.u = u;
    Object.assign(this.prev, this.car);
    this.emit('respawn');
  }

  coast(dt) {
    const c = this.car;
    c.v = Math.max(0, c.v - 18 * this.track.pace ** 2 * dt);
    c.s = Math.min(this.track.length - 3, c.s + c.v * dt);
    const seg = segmentAt(this.track, c.s);
    if (seg) { c.z = c.deck = seg.e; c.mode = 'ground'; c.x += (seg.off - c.x) * 2 * dt; }
    c.u *= 0.9; c.lat = 0;
  }
}
