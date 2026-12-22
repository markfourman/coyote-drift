// Endless mode: a few ready-made stretches of road, laid end to end in a random order.
// Every stretch starts and ends level, straight and pointing the same way, so any two join up.
import { straight, curve, slope, gap, boost, checkpoint, loop, corkscrew, flight } from './pieces.js';
import { TUNING, airTime, gravityFor } from './tuning.js';
import { buildTrack } from './track.js';

const WIDTH = 12;
const base = (theme, name, bpm, extra = {}) => ({
  id: `${theme}-endless`, name, theme, width: WIDTH, bpm, pace: 1, paintStrips: Infinity, endless: true, difficulty: 'No timer', pieces: [], ...extra,
});
export const ENDLESS = [base('sky', 'Sky', 172), base('ocean', 'Ocean', 140, { seaLevel: -9 }), base('space', 'Space', 174)];

/** Gentle on purpose: about a third of a second to press Jump. */
export const RELAX_MS = 340;

function layouts(theme) {
  const length = (ms, v, rise = 0) => Math.round((v * (airTime(gravityFor(theme), rise) + TUNING.coyote - ms / 1000) + TUNING.edgeForgive) * 10) / 10;
  // a checkpoint follows every jump, so a fall only costs a couple of seconds
  const after = [straight(24), checkpoint(), straight(60)];
  const jump = (opts = {}) => [gap(length(RELAX_MS, TUNING.cruise, opts.rise), opts), ...after];
  const boosted = (opts = {}) => [boost(), straight(82), gap(length(RELAX_MS - 40, TUNING.boostSpeed, opts.rise), opts), ...after];
  // right, left, left, right: ends where it started, side to side
  const chicane = (d = 1) => [curve(28 * d, 130), curve(-28 * d, 130), curve(-28 * d, 130), curve(28 * d, 130), straight(70)];
  const bob = theme === 'ocean';
  const stunt = theme === 'ocean' ? [slope(50, -12.6), loop(18), slope(50, 12.6), ...after]
    : theme === 'space' ? [corkscrew(130), ...after]
      : [loop(18), ...after];
  const soar = (scenery) => [
    flight(...(theme === 'space' ? [140, 260] : [95, 205]), { scenery }),
    straight(30), checkpoint(), straight(60),
  ];
  const view = theme === 'sky' ? 'cloud' : theme === 'ocean' ? 'waves' : 'rocks';

  return [
    // the opening stretch is always the same
    [...jump(), ...jump(), ...jump({ dx: 2 }), ...jump({ dx: -2 })],
    [...jump(), ...jump({ dx: 3 }), ...jump({ dx: -3 }), ...chicane()],
    [...chicane(-1), ...jump({ rise: 0.6, bob }), ...jump({ rise: -0.6 })],
    [...boosted(), ...stunt, ...jump()],
    [...jump(), ...soar(view), ...jump({ bob })],
    [...chicane(), ...jump({ dx: -3 }), ...boosted(), ...jump({ dx: 3 })],
    [...jump({ rise: 0.6, bob }), ...jump({ rise: -0.6 }), ...stunt, ...jump()],
    [...boosted(), ...jump({ bob }), ...chicane(-1), ...jump()],
    [...soar(theme === 'space' ? 'station' : view), ...jump({ dx: 2, bob }), ...jump({ dx: -2 })],
  ];
}

/** Builds each stretch once. Lengths are whole road tiles, so the surface pattern has no seam. */
export function buildStretches(level) {
  return layouts(level.theme).map((body, i) => {
    const head = i === 0 ? [straight(60), checkpoint(), straight(60)] : [straight(24), checkpoint(), straight(60)];
    const pieces = [...head, ...body, straight(24)];
    const trial = buildTrack({ ...level, pieces });
    const pad = Math.ceil(trial.length / WIDTH) * WIDTH - trial.length;
    return buildTrack({ ...level, pieces: [...pieces, straight(pad > 0.01 ? pad : WIDTH)] });
  });
}

/** The road as the car sees it: one track that keeps growing. */
export class Endless {
  constructor(level, stretches, random = Math.random) {
    this.stretches = stretches;
    this.random = random;
    this.track = {
      level, theme: level.theme, width: level.width, pace: 1, endless: true, length: 0, samples: [], segments: [], gaps: [],
      flights: [], boosts: [], checkpoints: [], hops: [], bends: [], marks: [], finishS: Infinity, start: { s: 6 },
    };
    this.legs = this.track.legs = [];
    this.end = [0, 0, 0];
    this.append(0);
    this.ensure(0);
  }

  /** Lays one more stretch on the end. */
  append(index) {
    const T = this.stretches[index], tr = this.track;
    const at = tr.length, o = this.end.slice();
    const last = tr.segments.at(-1);
    const platform = last ? last.platform : 0;
    const gaps = tr.gaps.length, flights = tr.flights.length;
    const shift = (s) => s + at;
    for (let i = last ? 1 : 0; i < T.samples.length; i++) {
      const q = T.samples[i];
      tr.samples.push({ s: shift(q.s), p: [q.p[0] + o[0], q.p[1] + o[1], q.p[2] + o[2]], t: q.t, u: q.u, k: q.k });
    }
    for (const seg of T.segments) {
      // the first platform of a stretch is the last platform of the one before
      if (last && seg.platform === 0) { last.s1 = shift(seg.s1); continue; }
      tr.segments.push({ ...seg, s0: shift(seg.s0), s1: shift(seg.s1), platform: seg.platform + platform });
    }
    for (const g of T.gaps) tr.gaps.push({ ...g, index: g.index + gaps, s0: shift(g.s0), s1: shift(g.s1), zoneStart: shift(g.zoneStart), from: g.from + platform, to: g.to + platform });
    for (const f of T.flights) {
      tr.flights.push({ ...f, index: f.index + flights, launch: shift(f.launch), land0: shift(f.land0), land1: shift(f.land1), cont: shift(f.cont), rings: f.rings.map((r) => ({ ...r, s: shift(r.s) })) });
    }
    for (const b of T.boosts) tr.boosts.push({ ...b, s: shift(b.s), platform: b.platform + platform });
    for (const c of T.checkpoints) tr.checkpoints.push({ s: shift(c.s), platform: c.platform + platform, gapsBefore: c.gapsBefore + gaps });
    for (const h of T.hops) tr.hops.push({ s: shift(h.s), vz: h.vz });
    for (const [a, b] of T.bends) tr.bends.push([shift(a), shift(b)]);
    const end = T.samples[T.samples.length - 1].p;
    this.end = [o[0] + end[0], o[1] + end[1], o[2] + end[2]];
    tr.length = at + T.length;
    this.legs.push({ index, s0: at, s1: tr.length, at: o, platform, gaps, flights });
  }

  /** Any stretch that is not still in sight. */
  pick(s) {
    const busy = new Set(this.legs.filter((l) => l.s1 > s - 320).map((l) => l.index));
    const free = [];
    for (let i = 1; i < this.stretches.length; i++) if (!busy.has(i)) free.push(i);
    return free.length ? free[Math.floor(this.random() * free.length)] : 1;
  }

  /** Keeps `ahead` metres of road in front of distance s. */
  ensure(s, ahead = 1000) {
    let grew = false;
    while (this.track.length - s < ahead) { this.append(this.pick(s)); grew = true; }
    return grew;
  }
}
