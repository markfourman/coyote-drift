// Little helpers that turn a course description into the lists the rules and the view read.

export function course(id, name, info, make) {
  const L = {
    id, name, ...info, floor: -9,
    start: { x: 0, f: 4, y: 0, yaw: 0 },
    solids: [], saws: [], spikes: [], sweepers: [], crushers: [], pads: [], goal: null, route: [],
  };
  const solid = (kind, x0, x1, f0, f1, y0, y1, extra = {}) => {
    const s = { id: L.solids.length, kind, x0, x1, f0, f1, y0, y1, move: null, ...extra };
    L.solids.push(s);
    return s;
  };
  make({
    start: (x, f, y = 0, yaw = 0) => { L.start = { x, f, y, yaw }; },
    /** A block you can drive on; y is its top. */
    deck: (x0, x1, f0, f1, y = 0, extra = {}) => solid(extra.move ? 'move' : 'deck', x0, x1, f0, f1, y - (extra.thick || 2.4), y, extra),
    /** A tile that drops away a moment after you touch it. */
    crumble: (x0, x1, f0, f1, y = 0, delay = 0.4) => solid('crumble', x0, x1, f0, f1, y - 1, y, { delay }),
    /** An orange wall you can ride in the air and kick off. */
    wall: (x0, x1, f0, f1, y0 = -4, y1 = 5.5) => solid('wall', x0, x1, f0, f1, y0, y1),
    saw: (x, f, y, r, axis = 'f', move = null) => L.saws.push({ x, f, y, r, axis, move }),
    spikes: (x0, x1, f0, f1, y = 0) => L.spikes.push({ x0, x1, f0, f1, y }),
    sweeper: (x, f, len, period, phase = 0, y = 0.75) => L.sweepers.push({ x, f, y, len, period, phase }),
    crusher: (x0, x1, f0, f1, period, phase, y = 0) => L.crushers.push({ x0, x1, f0, f1, y, period, phase, lift: 4.2, size: 3 }),
    pad: (kind, x0, x1, f0, f1, y = 0) => L.pads.push({ id: L.pads.length, kind, x0, x1, f0, f1, y }),
    goal: (x0, x1, f0, f1, y = 0) => { L.goal = { x0, x1, f0, f1, y }; },
    /** Points the course runs through, for the tests and the finish line arrow. */
    route: (...points) => { L.route = points.map(([x, f, y = 0]) => ({ x, f, y })); },
  });
  return L;
}
