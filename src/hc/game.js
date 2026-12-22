// Running a Hardcore course: tries, instant restarts, saving, and the replay of every try at once.
import { Course, HC } from './sim.js';
import { COURSES } from './courses.js';
import { HcView } from './view.js';
import { formatTime, slot, writeSave } from '../save.js';

const EVERY = 4;                 // record one pose every four steps (30 a second)
const RESPAWN = 0.55, SKIP = 0.18;
const $ = (id) => document.getElementById(id);

export const rankFor = (time, par, assist) => {
  const r = time <= par * 1.25 ? 'S' : time <= par * 1.65 ? 'A' : 'B';
  return assist && r === 'S' ? 'A' : r;
};
export const bestKey = (course, assist) => slot(`hc:${course.id}`, assist);

export class HcGame {
  constructor({ view, save, sound, vibrate, onWin }) {
    this.view = new HcView(view);
    this.save = save;
    this.sound = sound;
    this.vibrate = vibrate;
    this.onWin = onWin;
    this.index = -1;
    this.sim = null;
    this.pose = {};
  }

  get course() { return COURSES[this.index]; }
  get assist() { return !!this.save.settings.assist; }

  load(index, paint) {
    this.index = index;
    this.view.load(this.course, paint, this.save.settings.vehicle);
    this.view.zoom = this.save.settings.zoom;
  }

  /** A fresh visit to the course: the try count and scorch marks start again. */
  start() {
    this.tries = [];
    this.replay = null;
    this.view.marks.count = this.view.marked = 0;
    this.view.drawGhosts([]);
    this.retry(false);
    const toast = $('toast');
    toast.querySelector('b').textContent = this.course.name;
    toast.querySelector('span').textContent = this.course.note;
    toast.classList.remove('go');
    void toast.offsetWidth;
    toast.classList.add('go');
  }

  /** Straight back to the start line. `count`: the unfinished try was a real one. */
  retry(count = true) {
    if (count && this.sim && this.sim.car.mode !== 'dead' && this.sim.car.mode !== 'won' && this.sim.t > 0.4) this.endTry();
    this.sim = new Course(this.course, { assist: this.assist });
    this.path = [];
    this.n = 0;
    this.won = false;
    this.view.boom = 0;
    this.view.debris.visible = false;
    this.view.snap();
  }

  endTry() {
    this.tries.push(this.path);
    if (this.tries.length > 79) this.tries.shift();
    this.path = [];
  }

  record() {
    const c = this.sim.car;
    this.path.push([c.x, c.y, c.f, c.yaw, c.v, c.mode === 'wall' ? 1 : c.mode === 'air' ? 2 : 0, c.nx, c.nf]);
  }

  step(input) {
    if (this.replay) return;
    const sim = this.sim, c = sim.car;
    this.braking = !!input.drift;
    if (c.mode === 'dead') {
      sim.step(input);
      if (c.deadT > RESPAWN || (input.jumpPressed && c.deadT > SKIP)) this.retry(false);
      return;
    }
    if (c.mode === 'won') { sim.step(input); return; }
    sim.step(input);
    if (this.n++ % EVERY === 0) this.record();
    for (const ev of sim.events) this.event(ev);
    sim.events.length = 0;
  }

  event(ev) {
    const c = this.sim.car;
    if (ev.type === 'jump' || ev.type === 'kick') { this.sound('jump'); if (ev.type === 'kick') this.vibrate(15); }
    else if (ev.type === 'land') { this.sound('land', ev.impact); this.vibrate(8); }
    else if (ev.type === 'pad') this.sound('launch');
    else if (ev.type === 'boost') { this.sound('boost'); this.vibrate(30); }
    else if (ev.type === 'grab') this.sound('driftBoost');
    else if (ev.type === 'crack') this.sound('click');
    else if (ev.type === 'die') {
      this.record();
      this.sound(ev.why === 'fall' ? 'fall' : 'crash');
      this.vibrate(70);
      if (ev.why !== 'fall') { this.view.explode(c.x, c.y, c.f, c.yaw, c.v); const g = this.sim.groundBelow(c.x, c.f, c.y + 0.5); if (g) this.view.mark(c.x, g.y, c.f); }
      else {
        // mark the last bit of ground this try touched
        for (let i = this.path.length - 1; i >= 0; i--) {
          const p = this.path[i];
          if (p[5] === 0) { this.view.mark(p[0], p[1], p[2]); break; }
        }
      }
      this.endTry();
    } else if (ev.type === 'finish') this.finish(ev.time);
  }

  finish(time) {
    this.record();
    this.endTry();
    const course = this.course, key = bestKey(course, this.assist), old = this.save.best[key];
    const rank = rankFor(time, course.par, this.assist);
    const record = !old || time < old.time;
    if (record) { this.save.best[key] = { time, rank, tries: this.tries.length }; writeSave(this.save); }
    this.sound('finish');
    this.vibrate(40);
    this.result = { time, rank, record, best: record ? time : old.time, tries: this.tries.length, par: course.par };
    this.won = true;
    this.wonAt = performance.now();
  }

  /** Every try drives again, all at once, and the one that made it leads. */
  startReplay() {
    this.replay = { t: 0, winner: this.tries[this.tries.length - 1], others: this.tries.slice(0, -1), gone: this.sim.gone, done: new Set() };
    this.view.debris.visible = false;
    this.view.boom = 0;
    this.view.snap();
  }

  poseAt(path, t, out) {
    const k = (t * 120) / EVERY, i = Math.floor(k);
    if (i >= path.length - 1) return null;
    const a = path[i], b = path[i + 1], f = k - i;
    out.x = a[0] + (b[0] - a[0]) * f; out.y = a[1] + (b[1] - a[1]) * f; out.f = a[2] + (b[2] - a[2]) * f;
    out.yaw = a[3] + Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3])) * f;
    out.v = a[4]; out.mode = a[5] === 1 ? 'wall' : a[5] === 2 ? 'air' : 'ground'; out.nx = a[6]; out.nf = a[7]; out.u = 0; out.vy = 0;
    return out;
  }

  drawReplay(dt) {
    const r = this.replay;
    r.t += dt;
    const poses = [];
    r.others.forEach((path, i) => {
      const p = this.poseAt(path, r.t, {});
      if (p) poses.push(p);
      else if (!r.done.has(i) && path.length > 1) {
        r.done.add(i);
        const end = path[path.length - 1];
        if (end[1] > this.course.floor + 3) this.view.explode(end[0], end[1], end[2], end[3], end[4]);
      }
    });
    const last = r.winner[r.winner.length - 1];
    const lead = this.poseAt(r.winner, r.t, this.pose) || { x: last[0], y: last[1], f: last[2], yaw: last[3], v: 0, mode: 'ground', u: 0, vy: 0, nx: 0, nf: 0 };
    if (r.t * 30 > r.winner.length + 50) { r.t = 0; r.done.clear(); this.view.snap(); }
    const sim = this.sim;
    const stand = { t: r.t, gone: r.gone, groundBelow: (x, f, y, g) => sim.groundBelow(x, f, y, g) };
    this.view.drawGhosts(poses);
    this.view.frame(stand, lead, dt, { shake: false, lift: 3.2 });
  }

  draw(alpha, dt, calm) {
    if (this.replay) this.drawReplay(dt);
    else {
      const c = this.sim.car, p = this.sim.prev, o = this.pose;
      Object.assign(o, c);
      if (c.mode !== 'dead') {
        o.x = p.x + (c.x - p.x) * alpha; o.y = p.y + (c.y - p.y) * alpha; o.f = p.f + (c.f - p.f) * alpha;
        o.yaw = p.yaw + (c.yaw - p.yaw) * alpha;
      }
      this.view.frame(this.sim, o, dt, { braking: this.braking, shake: !calm });
    }
    this.view.render();
    if (this.won && !this.replay && performance.now() - this.wonAt > 700) { this.startReplay(); this.onWin(this.result); }
  }

  hud() {
    if (!this.sim) return;
    $('timer').textContent = formatTime(this.sim.t);
    const n = this.tries.length + (this.sim.car.mode === 'dead' || this.won ? 0 : 1);
    const label = `Try ${n}`;
    if ($('tries').textContent !== label) $('tries').textContent = label;
  }
}
