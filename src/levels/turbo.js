// The Turbo tracks: twice the speed, more jumps and much less time to hit them.
import { straight, curve, slope, gap, boost, checkpoint, loop, corkscrew, flight, mark } from '../pieces.js';
import { TUNING, airTime, gravityFor, speedsFor } from '../tuning.js';

const PACE = 2;
const speed = speedsFor(PACE);

/**
 * A gap sized so that the press window is exactly `ms` long.
 * Write the difficulty, get the length.
 */
function jumps(theme) {
  return (ms, { boosted = false, ...opts } = {}) => {
    const v = boosted ? speed.boost : speed.cruise;
    const air = airTime(gravityFor(theme), opts.rise || 0);
    const length = v * (air + TUNING.coyote - ms / 1000) + TUNING.edgeForgive;
    return gap(Math.round(length * 10) / 10, opts);
  };
}

const sky = jumps('sky');
export const skyTurbo = {
  id: 'sky-turbo', name: 'Sky', theme: 'sky', pace: PACE, difficulty: 'Fast', width: 12, bpm: 172, paintStrips: 3,
  pieces: [
    straight(160),
    sky(240),                                                   // jump 1
    straight(96),
    sky(230, { dx: 3 }),                                        // jump 2
    straight(60), curve(30, 260), straight(30), checkpoint(), straight(124),
    sky(220),                                                   // jump 3
    straight(88),
    sky(210, { rise: 0.8, dx: -3 }),                            // jump 4
    straight(60), curve(-45, 200), straight(30), checkpoint(), straight(30), boost(), straight(165),
    sky(210, { boosted: true }),                                // jump 5
    straight(90), mark('loop'), loop(32), straight(70), checkpoint(), straight(124),
    sky(200, { dx: 3 }),                                        // jump 6
    straight(84),
    sky(200, { rise: -0.8, dx: -3 }),                           // jump 7
    straight(60), curve(50, 190), straight(30), checkpoint(), straight(30), boost(), straight(165),
    sky(190, { boosted: true }),                                // jump 8
    straight(60), checkpoint(), mark('cloud'), straight(110),
    flight(270, 350, { scenery: 'cloud' }),
    mark('sunrise'),
    straight(70), checkpoint(), straight(124),
    sky(190, { dx: 2 }),                                        // jump 9
    straight(84),
    sky(180, { dx: -4 }),                                       // jump 10
    straight(180),
  ],
};

const sea = jumps('ocean');
export const oceanTurbo = {
  id: 'ocean-turbo', name: 'Ocean', theme: 'ocean', pace: PACE, difficulty: 'Faster', width: 11, bpm: 140, paintStrips: 1, seaLevel: -9,
  pieces: [
    straight(160),
    sea(210),                                                   // jump 1
    straight(90),
    sea(200, { rise: 0.6, bob: true }),                         // jump 2
    straight(60), curve(36, 240), straight(30), checkpoint(), straight(124),
    sea(200, { dx: 3 }),                                        // jump 3
    straight(84),
    sea(190, { rise: 0.6, bob: true, dx: -3 }),                 // jump 4
    straight(60), checkpoint(), straight(30), boost(), straight(165),
    sea(190, { boosted: true }),                                // jump 5
    straight(60), mark('dive'), slope(90, -14), loop(30), slope(90, 14), straight(40), checkpoint(), straight(124),
    sea(180, { rise: 1.0, bob: true }),                         // jump 6
    straight(84),
    sea(180, { dx: 4 }),                                        // jump 7
    straight(50), slope(90, -5), straight(40), checkpoint(), mark('skim'), straight(110),
    flight(270, 350, { scenery: 'waves' }),
    straight(60), slope(90, 5), curve(-50, 190), straight(124),
    sea(180, { rise: 0.6, bob: true, dx: 3 }),                  // jump 8
    straight(60), checkpoint(), straight(30), boost(), straight(165),
    sea(170, { boosted: true }),                                // jump 9
    straight(90),
    sea(170, { rise: 0.6, bob: true, dx: -4 }),                 // jump 10
    straight(60), checkpoint(), straight(124),
    sea(160, { dx: 4 }),                                        // jump 11
    straight(80),
    sea(160, { rise: 0.8, bob: true, dx: -4 }),                 // jump 12
    straight(40), checkpoint(), straight(110),
    mark('ship'),
    flight(270, 350, { scenery: 'ship', on: 'ship' }),
    mark('deck'),
    straight(130),
  ],
};

const moon = jumps('space');
export const spaceTurbo = {
  id: 'space-turbo', name: 'Space', theme: 'space', pace: PACE, difficulty: 'Brutal', width: 10, bpm: 174, paintStrips: 0,
  pieces: [
    straight(160),
    moon(190),                                                  // jump 1
    straight(90),
    moon(180, { dx: 3 }),                                       // jump 2
    straight(60), checkpoint(), straight(30), boost(), straight(165),
    moon(180, { boosted: true }),                               // jump 3
    straight(90), curve(-40, 260), straight(30), checkpoint(), straight(124),
    moon(170, { rise: 2 }),                                     // jump 4
    straight(80), mark('corkscrew'), corkscrew(260, 14), straight(40), checkpoint(), straight(124),
    moon(170),                                                  // jump 5
    straight(88),
    moon(170, { rise: -1.5, dx: -3 }),                          // jump 6
    straight(60), checkpoint(), straight(110),
    flight(365, 440, { scenery: 'rocks' }),
    straight(60), curve(45, 220), straight(30), checkpoint(), straight(30), boost(), straight(165),
    moon(160, { boosted: true }),                               // jump 7
    straight(90),
    moon(160),                                                  // jump 8
    straight(60), checkpoint(), straight(110),
    flight(365, 440, { scenery: 'planet' }),
    straight(60), checkpoint(), straight(124),
    moon(160, { rise: 2, dx: 3 }),                              // jump 9
    straight(60), boost(), straight(165),
    moon(150, { boosted: true }),                               // jump 10
    straight(60), checkpoint(), straight(124),
    moon(150),                                                  // jump 11
    straight(84),
    moon(150, { dx: -4 }),                                      // jump 12
    straight(60), checkpoint(), straight(124),
    moon(140, { dx: 4 }),                                       // jump 13
    straight(80),
    moon(140, { dx: -4 }),                                      // jump 14
    straight(60), checkpoint(), mark('station'), straight(110),
    flight(365, 440, { scenery: 'station' }),
    straight(130),
  ],
};
