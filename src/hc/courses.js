// The Hardcore courses. x is right, f is forward, y is up, all in metres.
import { course } from './build.js';

const firstCut = course('first-cut', 'First Cut', { difficulty: 'Hard', sky: 'sky', par: 10, note: 'Jumps, saws and two sharp corners.' }, (c) => {
  c.deck(-5, 5, 0, 34);
  c.deck(-6, 6, 44, 84);
  c.saw(-2.8, 58, 0.2, 2);
  c.saw(2.8, 72, 0.2, 2);
  c.deck(-5, 5, 96, 118);
  c.deck(-6, 30, 118, 134);
  c.saw(-3.5, 131, 0.4, 1.8, 'f');
  c.deck(41, 68, 118, 134);
  c.saw(54, 119, 0.3, 1.9, 'x', { f: 14, period: 2.4 });
  c.deck(68, 84, 118, 146);
  c.deck(70, 82, 158, 188);
  c.goal(70, 82, 178, 188);
  c.route([0, 34], [0, 46], [0, 84], [0, 98], [0, 118], [8, 126], [30, 126], [43, 126], [66, 126], [76, 132], [76, 146], [76, 160], [76, 182]);
});

const switchback = course('switchback', 'Switchback', { difficulty: 'Harder', sky: 'sky', par: 8.4, note: 'Narrow beams, hairpins and a climb. Ease off before the corners.' }, (c) => {
  c.deck(-5, 5, 0, 22);
  c.deck(-1.8, 1.8, 22, 52);
  c.saw(0, 38, 0.3, 1.6, 'f', { x: 5.5, period: 2.2 });
  c.deck(-6, 8, 52, 64);
  c.deck(18, 36, 52, 64);
  c.saw(35, 63, 0.4, 1.8, 'x');
  c.deck(26, 36, 32, 52);
  c.crumble(26, 36, 8, 20, 0, 0.55);
  c.deck(45, 62, 6, 20);
  c.deck(50, 62, 29, 40, 1.6);
  c.deck(50, 62, 50, 62, 3.2);
  c.saw(56, 56, 3.5, 1.7, 'f', { x: 4.5, period: 2.4 });
  c.deck(48, 64, 74, 92, 4.8);
  c.goal(48, 64, 82, 92, 4.8);
  c.route([0, 22], [0, 50], [3, 58], [12, 58], [24, 58], [31, 50], [31, 34], [31, 15], [40, 13], [52, 14], [56, 22], [56, 34, 1.6], [56, 56, 3.2], [56, 80, 4.8], [56, 86, 4.8]);
});

const crumble = course('crumble', 'Crumble Run', { difficulty: 'Harder', sky: 'sky', par: 9.3, note: 'Tiles that fall. Tap for a short hop, hold for a long one.' }, (c) => {
  c.deck(-5, 5, 0, 30);
  c.crumble(2.5, 8.5, 38, 48);
  c.crumble(-8.5, -2.5, 55, 65);
  c.crumble(2.5, 8.5, 72, 82);
  c.crumble(-8, -2, 89, 99);
  c.deck(-5, 9, 108, 138);
  c.spikes(-5, 9, 119, 121);
  c.spikes(-5, 9, 131, 133);
  // a saw hangs over this gap: tap to stay under it
  c.saw(2, 143, 4.3, 1.7, 'f');
  c.deck(-4, 8, 147, 160);
  for (let i = 0; i < 6; i++) c.crumble(-0.5, 4.5, 160 + i * 6, 166 + i * 6, 0, 0.32);
  c.deck(-5, 9, 207, 232);
  c.goal(-5, 9, 220, 232);
  c.route([0, 30], [5.5, 43], [-5.5, 60], [5.5, 77], [-5, 94], [2, 112], [2, 136], [2, 150], [2, 168], [2, 195], [2, 212], [2, 226]);
});

const grinder = course('grinder', 'Meat Grinder', { difficulty: 'Brutal', sky: 'ocean', par: 8.9, note: 'Crushers, a spinning arm and a moving bridge. Brake is your friend.' }, (c) => {
  c.deck(-5, 5, 0, 30);
  c.deck(-4, 4, 30, 90);
  c.crusher(-5.2, 5.2, 44, 48, 2.6, 0);
  c.crusher(-5.2, 5.2, 60, 64, 2.6, 0.72);
  c.crusher(-5.2, 5.2, 76, 80, 2.6, 0.44);
  c.deck(-10, 10, 100, 124);
  c.sweeper(0, 112, 9.5, 2.8, 0);
  c.deck(-5, 5, 134, 150);
  c.deck(-4, 4, 152, 163, 0, { move: { f: 15, period: 4.6, hold: 0.18 }, thick: 1 });
  c.deck(-5, 5, 180, 212);
  c.saw(0, 194, 0.3, 1.9, 'f', { x: 3.4, period: 1.8 });
  c.saw(0, 194, 0.3, 1.9, 'f', { x: -3.4, period: 1.8 });
  c.goal(-5, 5, 202, 212);
  c.route([0, 30], [0, 54], [0, 70], [0, 92], [0, 103], [0, 122], [0, 136], [0, 148], [0, 172], [0, 184], [0, 206]);
});

const wallStreet = course('wall-street', 'Wall Street', { difficulty: 'Brutal', sky: 'sky', par: 10, note: 'Jump at an orange wall to ride it. Press Jump again to kick off.' }, (c) => {
  c.deck(-5, 5, 0, 32);
  c.wall(5, 6.5, 24, 62);
  c.deck(-5, 5, 62, 90);
  c.wall(-7, -5.5, 80, 116);
  c.wall(5.5, 7, 110, 146);
  c.wall(-7, -5.5, 140, 172);
  c.deck(-5, 5, 172, 206, -1.5);
  c.saw(0, 188, -1.2, 1.9, 'f', { x: 3, period: 2 });
  c.goal(-5, 5, 196, 206, -1.5);
  c.route([0, 26], [4, 46, 1], [0, 70], [-4, 98, 1], [4, 126, 1], [-4, 156, 1], [0, 182, -1.5], [0, 200, -1.5]);
});

const lift = course('lift-off', 'Lift Off', { difficulty: 'Savage', sky: 'ocean', par: 10.8, note: 'Launch pads, a lift and sliding blocks.' }, (c) => {
  c.deck(-5, 5, 0, 26);
  c.pad('jump', -5, 5, 20, 26);
  c.deck(-5, 5, 40, 62, 4);
  c.saw(0, 52, 4.3, 1.8, 'f', { x: 3.6, period: 2 });
  c.saw(0, 52, 4.3, 1.8, 'f', { x: -3.6, period: 2 });
  c.deck(-4, 4, 65, 75, 4, { move: { y: 6, period: 4.4, hold: 0.2 }, thick: 1 });
  c.deck(-5, 5, 79, 104, 10);
  c.spikes(-5, 5, 91, 93, 10);
  c.deck(-4, 4, 114, 124, 10, { move: { x: 8, period: 3.6, phase: 0, hold: 0.1 }, thick: 1 });
  c.deck(-4, 4, 134, 144, 10, { move: { x: -8, period: 3.6, phase: 0, hold: 0.1 }, thick: 1 });
  c.deck(-5, 5, 154, 178, 10);
  c.goal(-5, 5, 168, 178, 10);
  c.route([0, 18], [0, 44, 4], [0, 60, 4], [0, 70, 4], [0, 83, 10], [0, 102, 10], [0, 119, 10], [0, 139, 10], [0, 158, 10], [0, 172, 10]);
});

const kitchen = course('hells-kitchen', "Hell's Kitchen", { difficulty: 'Nightmare', sky: 'sky', par: 13.1, note: 'Everything at once. No checkpoints.' }, (c) => {
  c.deck(-5, 5, 0, 30);
  c.crumble(-4, 4, 38, 47);
  c.crumble(-4, 4, 55, 64);
  c.deck(-5, 5, 72, 100);
  c.spikes(-5, 5, 80, 82);
  c.crusher(-6.2, 6.2, 88, 92, 2.4, 0.1);
  c.wall(5, 6.5, 94, 134);
  c.deck(-5, 5, 134, 152);
  c.deck(-5, 40, 152, 166);
  c.saw(12, 154, 0.3, 2, 'x', { f: 10, period: 1.9 });
  c.saw(22, 164, 0.3, 2, 'x', { f: -10, period: 1.9 });
  c.pad('jump', 34, 40, 152, 166);
  c.deck(54, 76, 150, 168, 3);
  c.sweeper(66, 159, 8, 2.4, 0.25, 3.75);
  for (let i = 0; i < 4; i++) c.crumble(84 + i * 12, 92 + i * 12, 155, 163, 3, 0.35);
  c.deck(134, 158, 150, 168, 3);
  c.goal(146, 158, 150, 168, 3);
  c.route([0, 30], [0, 43], [0, 60], [0, 76], [0, 96], [4, 114, 1], [0, 140], [0, 156], [10, 159], [28, 159], [38, 159], [58, 159, 3], [74, 159, 3], [88, 159, 3], [100, 159, 3], [112, 159, 3], [124, 159, 3], [138, 159, 3], [152, 159, 3]);
});

export const COURSES = [firstCut, switchback, crumble, grinder, wallStreet, lift, kitchen];
