// The building blocks of a level. A level is just a list of these.
export const straight = (len) => ({ type: 'straight', len });
export const curve = (angle, radius) => ({ type: 'curve', angle, radius }); // + is right
export const slope = (len, rise) => ({ type: 'slope', len, rise });
export const loop = (radius = 18) => ({ type: 'loop', radius });
export const corkscrew = (len, radius = 9) => ({ type: 'corkscrew', len, radius });
export const gap = (length, opts = {}) => ({ type: 'gap', length, ...opts });
export const boost = () => ({ type: 'boost' });
export const checkpoint = () => ({ type: 'checkpoint' });
export const flight = (landStart, landEnd, opts = {}) => ({ type: 'flight', landStart, landEnd, ...opts });
export const mark = (name) => ({ type: 'mark', name }); // a place for scenery
