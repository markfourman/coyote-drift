// Says when to press, hold and let go on the track modes. Pure maths, so tests can follow it.
import { TUNING, gravityFor, airTime } from '../tuning.js';

/** Returns null, or { kind: 'ready' | 'tap' | 'hold' | 'release', left: 0..1 }. */
export function jumpCue(run, track) {
  const c = run.car;
  if (c.mode === 'flight' && c.flight) {
    // where would the car come down if Jump were let go now?
    const g = gravityFor(track.theme), fl = c.flight, h = Math.max(0, c.z - fl.e);
    const fall = (c.vz + Math.sqrt(c.vz * c.vz + 2 * g * h)) / g;
    const down = c.s + c.v * fall, mid = (fl.land0 + fl.land1) / 2;
    if (c.gliding) return { kind: down < mid ? 'hold' : 'release' };
    if (down < fl.land0 + 4) return { kind: 'hold' };
    return null;
  }
  if (c.mode !== 'ground' && c.mode !== 'coyote') return null;
  const g0 = gravityFor(track.theme);
  for (const g of track.gaps) {
    const end = g.s0 + g.speed * TUNING.coyote;
    if (c.s > end) continue;
    const start = g.s0 - g.speed * (airTime(g0, g.rise) - (g.G - TUNING.edgeForgive) / g.speed);
    if (c.s >= start) return { kind: 'tap', left: Math.max(0, (end - c.s) / (end - start)) };
    const lead = g.speed * 0.6;
    if (c.s >= start - lead) return { kind: 'ready', left: Math.max(0, (start - c.s) / lead) };
    return null;
  }
  return null;
}
