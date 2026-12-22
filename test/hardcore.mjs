// npm test, part two: the Hardcore rules behave, and every course can be finished with room to spare.
import { Course, HC, STEP, emptyInput, crusherHeight } from '../src/hc/sim.js';
import { COURSES } from '../src/hc/courses.js';
import { course } from '../src/hc/build.js';
import { solve, replay } from './solve.mjs';

let failed = 0, passed = 0;
const check = (ok, msg) => { if (ok) passed++; else { failed++; console.log('  FAIL', msg); } };

const flat = (make) => course('t', 'T', {}, (c) => { c.deck(-20, 20, 0, 400); c.goal(-20, 20, 390, 400); make?.(c); });
const run = (level, seconds, input, opts) => {
  const sim = new Course(level, opts);
  let prevHeld = false, peak = 0;
  for (let i = 0; i < seconds / STEP; i++) {
    const t = i * STEP, q = { ...emptyInput(), ...input(t, sim) };
    q.jumpPressed = q.jumpHeld && !prevHeld; prevHeld = q.jumpHeld;
    sim.step(q);
    peak = Math.max(peak, sim.car.y);
  }
  return { sim, peak };
};

console.log('\nHardcore rules');
{
  const top = run(flat(), 2, () => ({})).sim.car.v;
  check(Math.abs(top - HC.speed) < 0.01, `top speed ${top}`);
  const stopped = run(flat(), 3, (t) => ({ drift: t > 1.5 })).sim.car;
  check(stopped.v === 0 && stopped.mode === 'ground', 'Brake stops the car');
  // how far a jump goes, held or tapped
  const jump = (holdFor) => {
    let from = null, to = null;
    const r = run(flat(), 2.6, (t, sim) => {
      if (t >= 1 && from === null) from = sim.car.f;
      if (from !== null && to === null && t > 1.05 && sim.car.mode === 'ground') to = sim.car.f;
      return { jumpHeld: t >= 1 && t < 1 + holdFor };
    });
    return { dist: to - from, peak: r.peak };
  };
  const tap = jump(0.05), hold = jump(1);
  check(hold.dist > 15 && hold.dist < 18, `held jump ${hold.dist.toFixed(1)} m`);
  check(tap.dist > 8 && tap.dist < 12 && tap.peak < hold.peak - 0.8, `tap ${tap.dist.toFixed(1)} m, ${tap.peak.toFixed(2)} m high`);
  console.log(`  tap ${tap.dist.toFixed(1)} m, hold ${hold.dist.toFixed(1)} m`);
  // falling is deadly
  const drop = course('d', 'D', {}, (c) => { c.deck(-5, 5, 0, 20); c.goal(-5, 5, 300, 310); });
  check(run(drop, 3, () => ({})).sim.car.why === 'fall', 'falling off ends the try');
  // hazards
  const hit = (make) => run(flat(make), 2.5, () => ({})).sim.car.why;
  check(hit((c) => c.saw(0, 30, 0.3, 2)) === 'saw', 'saw kills');
  check(hit((c) => c.spikes(-20, 20, 30, 32)) === 'spikes', 'spikes kill');
  check(hit((c) => c.sweeper(-4, 30, 9, 1000, 0)) === 'sweeper', 'sweeper kills');
  check(hit((c) => c.crusher(-20, 20, 30, 34, 1000, 0.6)) === 'crusher', 'shut crusher kills');
  check(crusherHeight({ period: 2, phase: 0, lift: 4 }, 0.2) === 4, 'open crusher is out of the way');
  // a tile drops after it is touched
  const tile = course('c', 'C', {}, (c) => { c.crumble(-5, 5, 0, 10, 0, 0.3); c.goal(-5, 5, 90, 99); });
  const fallen = run(tile, 2, () => ({ drift: true })).sim;
  check(fallen.car.why === 'fall', 'crumbling tile gives way');
  // wall: jump beside it, ride it, kick away
  const wall = course('w', 'W', {}, (c) => { c.deck(-5, 5, 0, 30); c.wall(5, 6.5, 20, 90); c.goal(-5, 5, 300, 310); });
  const sim = new Course(wall);
  sim.car.x = 3.6;
  let held = false, rode = false, kicked = false;
  for (let i = 0; i < 360 && sim.car.mode !== 'dead'; i++) {
    const want = (sim.car.f > 22 && !rode) || (rode && sim.t > rode + 0.25);
    const q = { ...emptyInput(), jumpHeld: want, jumpPressed: want && !held, steer: !rode && sim.car.f > 20 ? 0.5 : 0 };
    held = want;
    sim.step(q);
    if (sim.car.mode === 'wall' && !rode) { rode = sim.t; held = false; }
    if (sim.events.some((e) => e.type === 'kick')) { kicked = true; check(Math.sin(sim.car.yaw) < -0.2, 'kick goes away from the wall'); break; }
    sim.events.length = 0;
  }
  check(!!rode, 'car rides a wall');
  check(kicked, 'car kicks off a wall');
}

console.log('\nHardcore courses (test player decides 7 times a second, hazards 25 cm bigger than real)');
for (const level of COURSES) {
  const r = solve(level, { every: 0.15, pad: 0.25, width: 500, seconds: 45 });
  check(r.ok, `${level.name}: no way through (got to point ${r.wp} of ${level.route.length})`);
  if (!r.ok) continue;
  // the same thumbs on the real hazards give the same run
  const again = replay(level, r.path, r.steps);
  check(again.car.mode === 'won' && Math.abs(again.t - r.time) < 1e-6, `${level.name}: replay differs`);
  // doing nothing, or only holding Jump, must not finish a course
  for (const lazy of [() => ({}), () => ({ jumpHeld: true })]) check(run(level, 25, lazy).sim.car.mode !== 'won', `${level.name}: finishes without steering`);
  check(level.par > 5 && level.par * 1.25 > r.time * 0.85, `${level.name}: S time ${(level.par * 1.25).toFixed(1)} s against ${r.time.toFixed(1)} s`);
  console.log(`  ${level.name}: finished in ${r.time.toFixed(2)} s, S-rank at ${(level.par * 1.25).toFixed(2)} s`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
