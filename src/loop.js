// Fixed-step clock. Inputs carry the time they happened, so the frame rate never changes a jump.
import { STEP, emptyInput } from './sim.js';

export const STEP_MS = STEP * 1000;

export class InputFeed {
  constructor() { this.queue = []; this.state = emptyInput(); }
  /** change: { steer?, drift?, jumpHeld?, press? } */
  push(time, change) {
    let i = this.queue.length;
    while (i > 0 && this.queue[i - 1].time > time) i--;
    this.queue.splice(i, 0, { time, change });
  }
  upTo(time) {
    while (this.queue.length && this.queue[0].time <= time) {
      const { press, ...rest } = this.queue.shift().change;
      Object.assign(this.state, rest);
      if (press) this.state.jumpPressed = true;
    }
    return this.state;
  }
  clear() { this.queue.length = 0; Object.assign(this.state, emptyInput()); }
}

export class Stepper {
  constructor(now = 0) { this.sim = now; }
  reset(now) { this.sim = now; }
  /** Runs every step that is due and returns how far we are into the next one (0 to 1). */
  advance(now, feed, onStep) {
    if (now - this.sim > 250) this.sim = now - 250;
    while (this.sim + STEP_MS <= now + 1e-6) {
      this.sim += STEP_MS;
      const input = feed.upTo(this.sim);
      onStep(input);
      input.jumpPressed = false;
    }
    return Math.min(1, Math.max(0, (now - this.sim) / STEP_MS));
  }
}
