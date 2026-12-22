import { straight, curve, gap, boost, checkpoint, loop, flight, mark } from '../pieces.js';

export default {
  id: 'sky',
  name: 'Sky',
  theme: 'sky',
  difficulty: 'Learn it',
  width: 12,
  bpm: 172,
  paintStrips: 99,   // how many jumps show the launch strip
  pieces: [
    straight(80),
    gap(22.0),                                                  // jump 1
    straight(64),
    gap(23.6, { dx: 2 }),                                       // jump 2
    straight(28), curve(34, 120), straight(14), checkpoint(), straight(60),
    gap(24.8),                                                  // jump 3
    straight(64),
    gap(23.0, { rise: 0.6, dx: -2 }),                           // jump 4
    straight(28), curve(-66, 64), straight(16), checkpoint(), straight(10), boost(), straight(82),
    gap(38.8),                                                  // jump 5, boosted
    straight(40), mark('loop'), loop(18), straight(34), checkpoint(), straight(60),
    gap(26.4, { dx: 2 }),                                       // jump 6
    straight(64),
    gap(28.2, { rise: -0.5, dx: -2 }),                          // jump 7
    straight(28), curve(58, 66), straight(16), checkpoint(), straight(10), boost(), straight(82),
    gap(41.2),                                                  // jump 8, boosted
    straight(30), checkpoint(), mark('cloud'), straight(48),
    flight(130, 180, { scenery: 'cloud' }),
    mark('sunrise'),
    straight(72),
  ],
};
