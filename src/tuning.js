// Every handling number lives here. Open the game with ?debug=1 to tune them live.
export const TUNING = {
  // speed (m/s)
  cruise: 40,
  boostSpeed: 60,
  boostTime: 1.2,
  boostEase: 0.8,
  accel: 25,
  boostAccel: 90,
  // jumping
  jumpSpeed: 14,
  gravityRoad: 35,      // Sky and Ocean
  gravitySpace: 22,
  coyote: 0.06,
  coyoteAssist: 0.14,
  jumpBuffer: 0.08,
  edgeForgive: 0.4,
  runUp: 32,
  // steering
  steerTau: 0.03,       // smoothing: 90% of the thumb in about 70 ms
  steerLinear: 0.35,    // 0 = very soft near the middle, 1 = straight line
  steerSpeed: 14,       // sideways m/s at full lock
  flightSteerSpeed: 18,
  flightHalfWidth: 14,
  curvePush: 0.7,       // how hard bends push the car outward
  dragPx: 60,           // thumb travel for full lock
  // drift
  driftSpeed: 35,
  driftTurn: 1.6,
  driftHold: 0.5,
  driftBoostSpeed: 46,
  driftBoostTime: 0.5,
  // flight
  launchSpeed: 60,
  launchUp: 22,
  glideRoad: 14,
  glideSpace: 11,
  // respawn
  respawnTime: 0.6,
  // camera
  camHeight: 3.5,
  camDist: 8,
  camDistBoost: 11,
  camDistFlight: 10,
  camLookAhead: 20,
  camLag: 0.12,
  fovRoad: 65,
  fovBoost: 85,
  fovFlight: 95,
};

/** Turbo tracks run at pace 2: twice as fast along the road, and quicker to steer. */
export function speedsFor(pace = 1) {
  const quick = pace > 1;
  return {
    cruise: TUNING.cruise * pace, boost: TUNING.boostSpeed * pace, accel: TUNING.accel * pace, boostAccel: TUNING.boostAccel * pace,
    drift: TUNING.driftSpeed * pace, driftBoost: TUNING.driftBoostSpeed * pace, launch: TUNING.launchSpeed * pace,
    runUp: TUNING.runUp * pace, brake: 40 * pace,
    steer: TUNING.steerSpeed * (quick ? 1.5 : 1), flightSteer: TUNING.flightSteerSpeed * (quick ? 1.5 : 1),
    flightHalf: TUNING.flightHalfWidth * (quick ? 1.3 : 1),
    push: TUNING.curvePush / (quick ? 1.8 : 1),
  };
}

export const gravityFor = (theme) => (theme === 'space' ? TUNING.gravitySpace : TUNING.gravityRoad);
export const glideFor = (theme) => (theme === 'space' ? TUNING.glideSpace : TUNING.glideRoad);

/** Seconds in the air for a jump that lands h metres higher than it left. */
export function airTime(g, h = 0, up = TUNING.jumpSpeed) {
  return (up + Math.sqrt(Math.max(0, up * up - 2 * g * h))) / g;
}

/** How long the player has to press Jump and still make it, in milliseconds. */
export function windowMs(gap, speed, g, rise = 0, coyote = TUNING.coyote) {
  return 1000 * (airTime(g, rise) - (gap - TUNING.edgeForgive) / speed + coyote);
}
