import { straight, curve, gap, boost, checkpoint, corkscrew, flight, mark } from '../pieces.js';

export default {
  id: 'space',
  name: 'Space',
  theme: 'space',
  difficulty: 'Very hard',
  width: 10,
  bpm: 174,
  paintStrips: 0,
  pieces: [
    straight(80),
    gap(44.9),                                                  // jump 1
    straight(62),
    gap(45.7, { dx: 2 }),                                       // jump 2
    straight(34), checkpoint(), straight(10), boost(), straight(82),
    gap(69.6),                                                  // jump 3, boosted
    straight(28), curve(-50, 90), straight(14), checkpoint(), straight(60),
    gap(42.2, { rise: 1.5 }),                                   // jump 4
    straight(30), mark('corkscrew'), corkscrew(130), straight(14), checkpoint(), straight(62),
    gap(47.3),                                                  // jump 5
    straight(62),
    gap(50.0, { rise: -1.0, dx: -2 }),                          // jump 6
    straight(30), checkpoint(), straight(50),
    flight(170, 220, { scenery: 'rocks' }),
    straight(28), curve(56, 68), straight(14), checkpoint(), straight(10), boost(), straight(82),
    gap(71.4),                                                  // jump 7, boosted
    straight(62),
    gap(48.1),                                                  // jump 8
    straight(30), checkpoint(), straight(50),
    flight(170, 220, { scenery: 'planet' }),
    straight(20), checkpoint(), straight(62),
    gap(43.4, { rise: 1.5, dx: 2 }),                            // jump 9
    straight(34), boost(), straight(82),
    gap(72.6),                                                  // jump 10, boosted
    straight(20), checkpoint(), straight(62),
    gap(48.9),                                                  // jump 11
    straight(62),
    gap(49.3, { dx: -2 }),                                      // jump 12
    straight(30), checkpoint(), mark('station'), straight(50),
    flight(170, 220, { scenery: 'station' }),
    straight(70),
  ],
};
