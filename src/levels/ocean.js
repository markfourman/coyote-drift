import { straight, curve, slope, gap, boost, checkpoint, loop, flight, mark } from '../pieces.js';

export default {
  id: 'ocean',
  name: 'Ocean',
  theme: 'ocean',
  difficulty: 'Hard',
  width: 11,
  bpm: 140,
  paintStrips: 3,
  seaLevel: -9,
  pieces: [
    straight(80),
    gap(25.2),                                                  // jump 1
    straight(64),
    gap(24.8, { rise: 0.4, bob: true }),                        // jump 2
    straight(28), curve(40, 100), straight(14), checkpoint(), straight(60),
    gap(26.8, { dx: 2 }),                                       // jump 3
    straight(64),
    gap(26.0, { rise: 0.4, bob: true, dx: -2 }),                // jump 4
    straight(36), checkpoint(), straight(10), boost(), straight(82),
    gap(41.2),                                                  // jump 5, boosted
    straight(30), mark('dive'), slope(50, -12.6), loop(18), slope(50, 12.6), straight(20), checkpoint(), straight(62),
    gap(25.5, { rise: 0.8, bob: true }),                        // jump 6
    straight(64),
    gap(28.0),                                                  // jump 7
    straight(26), slope(46, -5), straight(16), checkpoint(), mark('skim'), straight(56),
    flight(130, 180, { scenery: 'waves' }),
    straight(30), slope(46, 5), curve(-56, 66), straight(64),
    gap(27.2, { rise: 0.4, bob: true, dx: 2 }),                 // jump 8
    straight(36), checkpoint(), straight(10), boost(), straight(82),
    gap(43.0),                                                  // jump 9, boosted
    straight(64),
    gap(28.0, { rise: 0.4, bob: true, dx: -2 }),                // jump 10
    straight(30), checkpoint(), straight(54),
    mark('ship'),
    flight(130, 180, { scenery: 'ship', on: 'ship' }),
    mark('deck'),
    straight(90),
  ],
};
