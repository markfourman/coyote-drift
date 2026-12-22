import sky from './sky.js';
import ocean from './ocean.js';
import space from './space.js';
import { skyTurbo, oceanTurbo, spaceTurbo } from './turbo.js';
import { ENDLESS } from '../endless.js';

export const MODES = { relax: [sky, ocean, space], turbo: [skyTurbo, oceanTurbo, spaceTurbo] };
export const LEVELS = [...MODES.relax, ...MODES.turbo];
/** Every card in the menu, in order: three Relax, three Turbo, three Endless. */
export const ALL = [...LEVELS, ...ENDLESS];
