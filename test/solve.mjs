// Searches for a way through a Hardcore course using only the player's own controls.
import { Course, STEP } from '../src/hc/sim.js';

const ACTIONS = [];
for (const jump of [false, true]) for (const steer of [-1, -0.45, 0, 0.45, 1]) ACTIONS.push({ steer, drift: false, jumpHeld: jump });
for (const jump of [false, true]) for (const steer of [-1, 0, 1]) ACTIONS.push({ steer, drift: true, jumpHeld: jump });

/** Beam search. `every` is how often the pretend player may change what their thumbs are doing. */
export function solve(level, { every = 0.1, width = 500, pad = 0, seconds = 60, onDepth = null } = {}) {
  const steps = Math.round(every / STEP);
  let beam = [{ sim: new Course(level, { pad }), wp: 0, held: false, score: 0, from: null, act: null }];
  let furthest = 0, at = null;
  const depthMax = Math.round(seconds / every);
  for (let depth = 0; depth < depthMax && beam.length; depth++) {
    const seen = new Map();
    for (const node of beam) {
      for (const act of ACTIONS) {
        const sim = node.sim.clone();
        let wp = node.wp;
        const input = { steer: act.steer, drift: act.drift, jumpHeld: act.jumpHeld, jumpPressed: act.jumpHeld && !node.held };
        for (let i = 0; i < steps; i++) {
          sim.step(input);
          input.jumpPressed = false;
          sim.events.length = 0;
          const c = sim.car;
          if (c.mode === 'dead' || c.mode === 'won') break;
          const p = level.route[wp];
          if (p && (c.x - p.x) ** 2 + (c.f - p.f) ** 2 < 36 && c.y > p.y - 2.5) wp++;
        }
        const c = sim.car;
        // a car that has dropped well below the course cannot get back: do not waste effort on it
        const low = Math.min(level.route[Math.max(0, wp - 1)].y, level.route[Math.min(wp, level.route.length - 1)].y);
        if (c.mode === 'dead' || (c.mode === 'air' && c.vy <= 0 && c.y < low - 3)) continue;
        const child = { sim, wp, held: act.jumpHeld, from: node, act };
        if (c.mode === 'won') return { ok: true, time: sim.t, path: unwind(child), steps };
        const p = level.route[Math.min(wp, level.route.length - 1)];
        child.score = wp * 1000 - Math.hypot(c.x - p.x, c.f - p.f);
        const key = `${Math.round(c.x / 0.8)},${Math.round(c.f / 0.8)},${Math.round(c.y / 0.8)},${Math.round(c.yaw / 0.2)},${Math.round(c.v / 4)},${c.mode[0]},${+act.jumpHeld},${wp}`;
        const old = seen.get(key);
        if (!old || old.score < child.score) seen.set(key, child);
      }
    }
    const all = [...seen.values()].sort((a, b) => b.score - a.score);
    // keep places spread out, so waiting for a gap is not crowded out by rushing at it
    const buckets = new Map(), next = [], spare = [];
    for (const n of all) {
      const k = `${Math.round(n.sim.car.x / 3)},${Math.round(n.sim.car.f / 3)},${n.wp}`;
      const used = buckets.get(k) || 0;
      if (used < 8) { buckets.set(k, used + 1); next.push(n); if (next.length >= width) break; }
      else if (spare.length < width) spare.push(n);
    }
    beam = next.concat(spare.slice(0, width - next.length));
    if (beam[0] && beam[0].score > furthest) { furthest = beam[0].score; at = beam[0]; }
    onDepth?.(depth, beam);
  }
  const c = at?.sim.car;
  return { ok: false, wp: at?.wp ?? 0, at: c ? [c.x.toFixed(1), c.f.toFixed(1), c.y.toFixed(1), c.mode] : null, alive: beam.length };
}

function unwind(node) {
  const out = [];
  for (let n = node; n.from; n = n.from) out.push(n.act);
  return out.reverse();
}

/** Plays a found path back on a fresh course. */
export function replay(level, path, steps, onStep) {
  const sim = new Course(level);
  let held = false;
  for (const act of path) {
    const input = { steer: act.steer, drift: act.drift, jumpHeld: act.jumpHeld, jumpPressed: act.jumpHeld && !held };
    held = act.jumpHeld;
    for (let i = 0; i < steps; i++) {
      sim.step(input);
      input.jumpPressed = false;
      onStep?.(sim);
      if (sim.car.mode === 'won' || sim.car.mode === 'dead') return sim;
    }
  }
  return sim;
}
