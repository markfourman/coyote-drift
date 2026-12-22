// Chase camera. It lives in road coordinates, so loops and corkscrews carry it with them.
import * as THREE from 'three';
import { TUNING } from '../tuning.js';
import { frameAt, toWorld } from '../track.js';
import { rampLift } from './road.js';

const ease = (from, to, dt, tau) => from + (to - from) * (1 - Math.exp(-dt / Math.max(1e-4, tau)));

export class ChaseCamera {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.3, 4000);
    this.up = new THREE.Vector3(0, 1, 0);
    this.look = new THREE.Vector3();
    this.frame = {};
    this.p = [0, 0, 0];
    this.zoom = 1;
    this.reset();
  }

  reset() { this.fresh = true; this.roll = 0; this.dip = 0; this.dipV = 0; }

  land(impact) { this.dipV -= Math.min(2.6, impact * 0.13); }

  /** car: interpolated state, run: the race, opts: { reducedMotion } */
  update(track, car, dt, opts) {
    const cam = this.camera;
    const flying = car.mode === 'flight';
    const boosting = car.boostT > 0 && !flying;
    const falling = car.mode === 'fall';
    // the player's own zoom moves the camera back and up; Turbo looks further down the road
    const turbo = track.pace > 1, zoom = this.zoom;
    const dist = (flying ? TUNING.camDistFlight : boosting ? TUNING.camDistBoost : TUNING.camDist) * zoom * (turbo ? 1.08 : 1);
    let fov = flying ? TUNING.fovFlight : boosting ? TUNING.fovBoost : TUNING.fovRoad + (turbo ? 6 : 0);
    if (opts.reducedMotion) fov = TUNING.fovRoad;
    const height = (flying ? TUNING.camHeight * 0.66 : TUNING.camHeight) * (0.4 + 0.6 * zoom);
    const lift = car.deck + rampLift(track, car.s);
    const rise = car.z - car.deck;
    const z = flying ? car.z : lift + rise * 0.78;

    if (this.fresh) { this.x = car.x; this.z = z; this.dist = dist; this.h = height; this.fov = fov; }
    this.dist = ease(this.dist, dist, dt, 0.22);
    this.h = ease(this.h, height, dt, 0.3);
    this.fov = ease(this.fov, fov, dt, 0.11);
    this.x = ease(this.x, car.x, dt, TUNING.camLag);
    this.z = ease(this.z, z, dt, TUNING.camLag * 0.6);
    // a damped spring gives the small dip on landing
    // stepped finely: a stiff spring blows up if a slow phone gives it one big step
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(1 / 120, left);
      this.dipV += (-this.dip * 180 - this.dipV * 19) * h;
      this.dip += this.dipV * h;
    }

    const aspect = cam.aspect;
    // narrow screens need a taller view so the next platform stays visible
    let vfov = this.fov;
    const wantH = (2 * Math.atan(Math.tan((58 * Math.PI) / 360) * (this.fov / TUNING.fovRoad)) * 180) / Math.PI;
    const needV = (2 * Math.atan(Math.tan((wantH * Math.PI) / 360) / aspect) * 180) / Math.PI;
    if (needV > vfov) vfov = Math.min(100, needV);
    else if (aspect > 1.9) vfov *= 0.94;
    cam.fov = vfov * (aspect > 1.3 ? 0.9 : 1);
    cam.updateProjectionMatrix();

    if (!falling) {
      const camS = car.s - this.dist;
      const tall = aspect < 1 ? 1.25 : 1;
      toWorld(track, camS, this.x * 0.96, this.z + this.h * tall + this.dip, this.p);
      cam.position.set(...this.p);
      // when the road dips under the sea the camera goes under too, or the car would be hidden
      const sea = track.level.seaLevel;
      if (sea !== undefined) {
        toWorld(track, car.s, car.x, car.z, this.p);
        const deep = Math.max(0, Math.min(1, (sea + 0.9 - this.p[1]) / 1.4));
        if (deep > 0) cam.position.y += (Math.min(cam.position.y, sea - 1.2) - cam.position.y) * deep;
      }
      let lookS = car.s + TUNING.camLookAhead * (turbo ? 1.8 : 1) - this.dist * 0.2;
      let lookH = this.z * 0.7 + car.deck * 0.3 + 0.7;
      let lookX = this.x * 0.8;
      if (flying && car.flight) {
        const fl = car.flight;
        const mid = fl.land0 + 14;
        lookS = Math.max(car.s + 26, mid);
        const near = Math.max(0, Math.min(1, (lookS - car.s - 26) / 70));
        lookH = car.deck + (car.z - car.deck) * (0.62 - 0.4 * near);
        lookX = this.x * 0.7 + fl.off * 0.3;
      }
      toWorld(track, lookS, lookX, lookH, this.p);
      if (this.fresh) this.look.set(...this.p);
      else {
        const k = 1 - Math.exp(-dt / 0.06);
        this.look.lerp(new THREE.Vector3(...this.p), flying ? k : 1);
      }
      frameAt(track, camS + this.dist * 0.6, this.frame);
      const want = new THREE.Vector3(...this.frame.u);
      // lean with the car in flight
      const roll = flying && !opts.reducedMotion ? -car.u * (8 * Math.PI / 180) : 0;
      this.roll = ease(this.roll, roll, dt, 0.12);
      want.applyAxisAngle(new THREE.Vector3(...this.frame.t), -this.roll);
      if (this.fresh) this.up.copy(want);
      else this.up.lerp(want, 1 - Math.exp(-dt / 0.05)).normalize();
    } else {
      // stay put and watch it drop
      toWorld(track, car.s, car.x, car.z, this.p);
      this.look.lerp(new THREE.Vector3(...this.p), 1 - Math.exp(-dt / 0.15));
    }
    cam.up.copy(this.up);
    const aim = this.look.clone();
    if (!falling) {
      // if the road curls away (loops, dives), turn towards the car so it stays on screen
      toWorld(track, car.s, car.x, car.z + 0.7, this.p);
      const toCar = new THREE.Vector3(...this.p).sub(cam.position).normalize();
      const toAim = aim.clone().sub(cam.position);
      const reach = toAim.length();
      toAim.normalize();
      const angle = toAim.angleTo(toCar);
      const limit = Math.atan(0.52 * Math.tan((cam.fov * Math.PI) / 360));
      if (angle > limit && angle < Math.PI - 0.01) {
        const axis = new THREE.Vector3().crossVectors(toAim, toCar).normalize();
        toAim.applyAxisAngle(axis, angle - limit);
        aim.copy(cam.position).addScaledVector(toAim, reach);
      }
    }
    cam.lookAt(aim);
    this.fresh = false;
  }
}
