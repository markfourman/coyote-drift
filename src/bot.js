// A simple driver that presses in the middle of every timing window.
// It proves each level can be finished and sets the rank times.
import { TUNING, airTime, speedsFor } from './tuning.js';
import { frameAt, segmentAt } from './track.js';
import { Run, STEP, emptyInput, unshapeSteer } from './sim.js';

export function makeBot(run, { offsetMs = 0 } = {}) {
  const tr = run.track;
  let pressedFor = -1;
  const frame = {};
  return function drive() {
    const c = run.car;
    const sp = speedsFor(tr.pace);
    const input = emptyInput();
    if (c.mode === 'flight') {
      const fl = c.flight;
      input.jumpHeld = c.flightT < fl.idealHold;
      const ring = fl.rings.find((r) => r.s > c.s + 0.5);
      let goal = fl.off;
      let time = (fl.land0 - c.s) / c.v;
      if (ring) { goal = ring.x; time = (ring.s - c.s) / c.v; }
      const want = (goal - c.x) / Math.max(0.12, time * 0.7);
      input.steer = unshapeSteer(want / sp.flightSteer);
      return input;
    }
    // steering: aim for the middle of the road and lean into bends
    const seg = segmentAt(tr, c.s) || tr.segments.find((g) => g.s0 > c.s) || tr.segments.at(-1);
    const ahead = frameAt(tr, c.s + 3 * tr.pace, frame).k;
    const push = sp.push * c.v * c.v * ahead;
    let want = (seg.off - c.x) * 3.5 + push;
    const tight = tr.samples.length && Math.abs(sp.push * sp.cruise ** 2 * frameAt(tr, c.s + 8 * tr.pace, frame).k) > sp.steer * 0.95;
    const inBend = Math.abs(ahead) > 0.009 / (tr.pace > 1 ? 2.5 : 1) && c.mode === 'ground';
    input.drift = (tight || (c.drifting && inBend)) && c.mode === 'ground';
    let max = sp.steer * (input.drift ? TUNING.driftTurn : 1);
    input.steer = unshapeSteer(want / max);

    const g = tr.gaps.find((q) => q.s0 > c.s - 6 * tr.pace && q.index > pressedFor);
    if (g) {
      const before = (airTime(run.gravity, g.rise) - (g.G - TUNING.edgeForgive) / g.speed - TUNING.coyote) / 2 - offsetMs / 1000;
      if (c.s >= g.s0 - g.speed * before && (c.mode === 'ground' || c.mode === 'coyote')) {
        input.jumpPressed = true;
        input.jumpHeld = true;
        pressedFor = g.index;
      }
    }
    return input;
  };
}

/** After a fall or restart the bot forgets which jumps it has already taken. */
export function botRun(track, opts = {}) {
  const run = new Run(track, opts);
  let drive = makeBot(run, opts);
  const log = [];
  for (let i = 0; i < 120 * 240 && !run.finished; i++) {
    const input = drive();
    run.step(input);
    for (const ev of run.events) {
      log.push({ ...ev, t: run.t, s: run.car.s });
      if (ev.type === 'respawn') drive = makeBot(run, opts);
    }
    run.events.length = 0;
    if (run.falls > 3) break;
  }
  return { run, time: run.t, finished: run.finished, falls: run.falls, log };
}

export function rankFor(time, botTime) {
  if (time <= botTime * 1.03) return 'S';
  if (time <= botTime * 1.1) return 'A';
  if (time <= botTime * 1.25) return 'B';
  return 'C';
}
