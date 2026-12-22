// Turns a list of pieces into a road. Pure maths, no graphics, so tests can run it.
import { TUNING, gravityFor, glideFor, speedsFor } from './tuning.js';

const DS = 1;
const BANK = 0.16;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ortho = (u, t) => norm(add(u, t, -dot(u, t)));
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const UP = [0, 1, 0];
const fwd = (yaw) => [Math.sin(yaw), 0, -Math.cos(yaw)];
const rgt = (yaw) => [Math.cos(yaw), 0, Math.sin(yaw)];

export function buildTrack(level) {
  const theme = level.theme;
  const width = level.width;
  const pace = level.pace || 1;
  const sp = speedsFor(pace);
  const samples = [];
  const segments = [];
  const gaps = [];
  const flights = [];
  const boosts = [];
  const checkpoints = [];
  const hops = [];
  const bends = [];  // [s0, s1] of anything that is not straight and flat
  const marks = [];
  let s = 0;
  let pos = [0, level.startHeight || 0, 0];
  let yaw = 0;
  let platform = 0;

  const emit = (p, t, u, k) => samples.push({ s, p, t, u, k });
  emit(pos, fwd(0), UP, 0);

  let seg = null;
  const openSeg = (e, off, extra = {}) => {
    seg = { s0: s, s1: s, e, off, width, bob: 0, platform: platform++, kind: 'road', ...extra };
    segments.push(seg);
  };
  const closeSeg = () => { seg.s1 = s; };
  openSeg(0, 0);
  let lastPad = null;

  const straightRun = (len) => {
    const n = Math.max(1, Math.ceil(len / DS));
    const t = fwd(yaw);
    const p0 = pos;
    const s0 = s;
    for (let i = 1; i <= n; i++) {
      s = s0 + (len * i) / n;
      pos = add(p0, t, (len * i) / n);
      emit(pos, t, UP, 0);
    }
  };

  for (const piece of level.pieces) {
    if (piece.type === 'straight') {
      straightRun(piece.len);
    } else if (piece.type === 'curve') {
      const dir = Math.sign(piece.angle);
      const R = piece.radius;
      const len = (Math.abs(piece.angle) * Math.PI / 180) * R;
      const n = Math.ceil(len / DS);
      const k = dir / R;
      const p0 = pos, y0 = yaw, s0 = s;
      for (let i = 1; i <= n; i++) {
        const q = (len * i) / n;
        const y = y0 + k * q;
        s = s0 + q;
        pos = [p0[0] + (Math.cos(y0) - Math.cos(y)) / k, p0[1], p0[2] - (Math.sin(y) - Math.sin(y0)) / k];
        const bank = BANK * smooth(Math.min(q, len - q) / 14);
        const u = norm(add(add([0, 0, 0], UP, Math.cos(bank)), rgt(y), dir * Math.sin(bank)));
        // bends ease in and out so the outward push never arrives all at once
        emit(pos, fwd(y), u, k * smooth(Math.min(q, len - q) / 10 + 0.15));
        yaw = y;
      }
      bends.push([s0, s]);
    } else if (piece.type === 'slope') {
      const n = Math.ceil(piece.len / DS);
      const f = fwd(yaw);
      const p0 = pos, s0 = s;
      let prev = p0;
      for (let i = 1; i <= n; i++) {
        const q = (piece.len * i) / n;
        const x = q / piece.len;
        const y = piece.rise * (1 - Math.cos(Math.PI * x)) / 2;
        const dy = piece.rise * Math.PI * Math.sin(Math.PI * x) / (2 * piece.len);
        pos = [p0[0] + f[0] * q, p0[1] + y, p0[2] + f[2] * q];
        s += Math.hypot(pos[0] - prev[0], pos[1] - prev[1], pos[2] - prev[2]);
        prev = pos;
        const t = norm([f[0], dy, f[2]]);
        emit(pos, t, ortho(UP, t), 0);
      }
      bends.push([s0, s]);
    } else if (piece.type === 'loop' || piece.type === 'corkscrew') {
      const f = fwd(yaw), r = rgt(yaw), p0 = pos, s0 = s;
      const R = piece.radius;
      const shift = width + 3;
      const at = piece.type === 'loop'
        ? (a) => add(add(add(p0, f, R * Math.sin(a * 2 * Math.PI)), UP, R * (1 - Math.cos(a * 2 * Math.PI))), r, shift * smooth(a))
        : (a) => { const phi = 2 * Math.PI * smooth(a); return add(add(add(p0, f, piece.len * a), UP, R * (1 - Math.cos(phi))), r, R * Math.sin(phi)); };
      const up = piece.type === 'loop'
        ? (a) => add(add([0, 0, 0], f, -Math.sin(a * 2 * Math.PI)), UP, Math.cos(a * 2 * Math.PI))
        : (a) => { const phi = 2 * Math.PI * smooth(a); return add(add([0, 0, 0], UP, Math.cos(phi)), r, -Math.sin(phi)); };
      const approx = piece.type === 'loop' ? 2 * Math.PI * R + 6 : piece.len + 20;
      const n = Math.ceil(approx / DS);
      let prev = p0;
      for (let i = 1; i <= n; i++) {
        const a = i / n;
        pos = at(a);
        s += Math.hypot(pos[0] - prev[0], pos[1] - prev[1], pos[2] - prev[2]);
        prev = pos;
        const t = norm(add(at(Math.min(1, a + 1e-4)), at(Math.max(0, a - 1e-4)), -1));
        emit(pos, t, ortho(up(a), t), 0);
      }
      bends.push([s0, s]);
    } else if (piece.type === 'gap') {
      closeSeg();
      const rise = piece.rise || 0;
      const amp = piece.bob ? 0.4 : 0;
      const g = {
        index: gaps.length + 1, s0: s, G: piece.length, rise, bob: !!piece.bob,
        boost: !!(lastPad && lastPad.platform === seg.platform),
      };
      g.zoneStart = g.boost ? lastPad.s : g.s0 - sp.runUp;
      g.speed = g.boost ? sp.boost : sp.cruise;
      const lastBend = bends.length ? bends[bends.length - 1][1] : 0;
      g.straightRun = g.s0 - lastBend;
      const from = seg;
      straightRun(piece.length);
      g.s1 = s;
      // a bobbing platform is lowered so that its highest point equals the listed rise
      openSeg(from.e + rise - amp, from.off + (piece.dx || 0), {
        bob: amp, phase: (gaps.length * 0.37) % 1, kind: piece.on || 'road',
      });
      g.from = from.platform;
      g.to = seg.platform;
      gaps.push(g);
    } else if (piece.type === 'boost') {
      lastPad = { s, platform: seg.platform, off: seg.off, width: seg.width };
      boosts.push(lastPad);
    } else if (piece.type === 'checkpoint') {
      checkpoints.push({ s, platform: seg.platform, gapsBefore: gaps.length });
    } else if (piece.type === 'mark') {
      marks.push({ name: piece.name, s });
    } else if (piece.type === 'flight') {
      closeSeg();
      const launch = s;
      const e = seg.e, off = seg.off;
      const tail = piece.tail || (theme === 'space' ? 30 : 20) * pace;
      const fl = { index: flights.length + 1, speed: sp.launch, launch, land0: launch + piece.landStart, land1: launch + piece.landEnd, cont: launch + piece.landEnd + tail, e, off, scenery: piece.scenery || null, gapsBefore: gaps.length };
      straightRun(piece.landStart);
      openSeg(e, off, { width: piece.width || (pace > 1 ? 14 : 16), kind: 'strip' });
      straightRun(piece.landEnd - piece.landStart);
      closeSeg();
      straightRun(tail);
      openSeg(e, off, { kind: piece.on || 'road' });
      const g = gravityFor(theme);
      hops.push({ s: fl.land1, vz: (g * ((tail + 6) / sp.launch)) / 2 });
      flights.push(fl);
    }
  }
  closeSeg();
  const length = s;
  const track = {
    level, theme, width, pace, length, samples, segments, gaps, flights, boosts, checkpoints, hops, bends, marks,
    finishS: length - 35 * pace,
    start: { s: 6 },
  };
  for (const fl of flights) fl.rings = makeRings(track, fl);
  return track;
}

/** Position and direction of the road centre line at distance s. */
export function frameAt(track, s, out = {}) {
  const a = track.samples;
  let lo = 0, hi = a.length - 1;
  if (s <= a[0].s) hi = 1;
  else if (s >= a[hi].s) lo = hi - 1;
  else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m].s <= s) lo = m; else hi = m; }
  const A = a[lo], B = a[lo + 1] || A;
  const f = B.s > A.s ? (s - A.s) / (B.s - A.s) : 0;
  const p = out.p || (out.p = [0, 0, 0]);
  const t = out.t || (out.t = [0, 0, 0]);
  const u = out.u || (out.u = [0, 0, 0]);
  const r = out.r || (out.r = [0, 0, 0]);
  const c = Math.min(1, Math.max(0, f));
  for (let i = 0; i < 3; i++) {
    p[i] = A.p[i] + (B.p[i] - A.p[i]) * f;
    t[i] = A.t[i] + (B.t[i] - A.t[i]) * c;
    u[i] = A.u[i] + (B.u[i] - A.u[i]) * c;
  }
  const tl = Math.hypot(t[0], t[1], t[2]) || 1;
  t[0] /= tl; t[1] /= tl; t[2] /= tl;
  const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
  u[0] -= d * t[0]; u[1] -= d * t[1]; u[2] -= d * t[2];
  const ul = Math.hypot(u[0], u[1], u[2]) || 1;
  u[0] /= ul; u[1] /= ul; u[2] /= ul;
  const x = cross(t, u);
  r[0] = x[0]; r[1] = x[1]; r[2] = x[2];
  out.k = A.k + (B.k - A.k) * c;
  return out;
}

/** World position of a point given as (distance along road, sideways, height). */
export function toWorld(track, s, x, h, out = [0, 0, 0]) {
  const f = frameAt(track, s);
  for (let i = 0; i < 3; i++) out[i] = f.p[i] + f.r[i] * x + f.u[i] * h;
  return out;
}

/** The road under distance s, or null over a gap. The far lip reaches back a little to forgive near misses. */
export function segmentAt(track, s, forgive = 0) {
  const a = track.segments;
  let lo = 0, hi = a.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m].s0 - forgive <= s) lo = m; else hi = m - 1; }
  const g = a[lo];
  return s >= g.s0 - forgive && s < g.s1 ? g : null;
}

/** Deck height of a road piece at run time t. A bobbing platform settles once the car has landed on it. */
export function deckHeight(seg, t, settledAt) {
  if (!seg.bob) return seg.e;
  let k = 1;
  if (settledAt !== undefined) { const x = Math.min(1, Math.max(0, (t - settledAt) / 0.6)); k = 1 - x * x * (3 - 2 * x); }
  return seg.e + seg.bob * k * Math.sin(2 * Math.PI * (t / 2 + seg.phase));
}

/** Where a flight ends up if Jump is held for `hold` seconds after launch, then released. */
export function flightPath(theme, hold, speed = TUNING.launchSpeed, dt = 1 / 120) {
  const g = gravityFor(theme), glide = glideFor(theme);
  const out = [{ t: 0, d: 0, h: 0 }];
  let h = 0, v = TUNING.launchUp, t = 0, d = 0;
  while (t < 8) {
    const a = t < hold - 1e-9 ? glide : g;
    h += v * dt - 0.5 * a * dt * dt;
    v -= a * dt;
    t += dt;
    d += speed * dt;
    out.push({ t, d, h });
    if (h <= 0 && v < 0) break;
  }
  return out;
}

/** The hold time that lands in the middle of the strip. */
export function idealHold(theme, fl) {
  const target = (fl.land0 + fl.land1) / 2 - fl.launch;
  let lo = 0, hi = 4;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (flightPath(theme, m, fl.speed).at(-1).d < target) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

function makeRings(track, fl) {
  const hold = idealHold(track.theme, fl);
  const path = flightPath(track.theme, hold, fl.speed);
  const total = path.at(-1).t;
  const side = fl.index % 2 ? 1 : -1;
  const sway = [4, 7, 2, -5, -7].map((x) => x * (track.pace > 1 ? 1.4 : 1));
  fl.idealHold = hold;
  return [0.16, 0.32, 0.49, 0.66, 0.82].map((frac, i) => {
    const q = path[Math.round(frac * (path.length - 1))];
    return { s: fl.launch + q.d, x: fl.off + side * sway[i], h: fl.e + q.h + 0.6, t: frac * total };
  });
}
