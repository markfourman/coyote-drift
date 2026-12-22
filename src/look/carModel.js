// The rides: an original two-door sports car plus four everyday shapes, built from smooth cross-sections.
// No badges, lettering or brand names: only the general shapes and colours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PAINTS = [
  { name: 'Cobalt', hex: 0x1550d8 },
  { name: 'Amber', hex: 0xf08a0c },
  { name: 'Mint', hex: 0x12b58e },
  { name: 'Violet', hex: 0x6d35d6 },
];

/** Skins a list of sections [z, halfWidth, bottom, top, squareness] into one smooth shell. */
function loft(sections, around = 48, between = 4) {
  const rows = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const p0 = sections[Math.max(0, i - 1)], p1 = sections[i], p2 = sections[i + 1], p3 = sections[Math.min(sections.length - 1, i + 2)];
    const steps = i === sections.length - 2 ? between + 1 : between;
    for (let k = 0; k < steps; k++) {
      const t = k / between;
      rows.push(p1.map((_, j) => {
        // smooth curve through the sections, without overshooting them
        const a = p1[j], b = p2[j];
        const m1 = (b - p0[j]) / 2, m2 = (p3[j] - a) / 2;
        const t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * b + (t3 - t2) * m2;
      }));
    }
  }
  const pos = [], idx = [], uv = [];
  for (const [z, w, y0, y1, n] of rows) {
    const cy = (y0 + y1) / 2, h = (y1 - y0) / 2;
    for (let a = 0; a <= around; a++) {
      const th = (a / around) * Math.PI * 2 - Math.PI / 2;
      const c = Math.cos(th), s = Math.sin(th);
      const ex = Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      const ey = Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
      pos.push(w * ex, cy + h * ey, z);
      uv.push(a / around, (z + 2.2) / 4.4);
    }
  }
  const R = around + 1;
  for (let i = 0; i < rows.length - 1; i++) {
    for (let a = 0; a < around; a++) {
      const p = i * R + a;
      idx.push(p, p + 1, p + R, p + 1, p + R + 1, p + R);
    }
  }
  // close both ends
  for (const [row, flip] of [[0, true], [rows.length - 1, false]]) {
    const [z, , y0, y1] = rows[row];
    const centre = pos.length / 3;
    pos.push(0, (y0 + y1) / 2, z);
    uv.push(0.5, 0.5);
    for (let a = 0; a < around; a++) {
      const p = row * R + a;
      if (flip) idx.push(centre, p + 1, p); else idx.push(centre, p, p + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  return g;
}

function wheel(radius, width, mats, { spokes = 6, rim = mats.rim, spokeWidth = 0.11, tread = false } = {}) {
  const spin = new THREE.Group();
  const profile = [];
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * Math.PI;
    profile.push(new THREE.Vector2(radius - 0.13 + Math.pow(Math.max(0, Math.cos(a)), 0.35) * 0.13, Math.sin(a) * width / 2));
  }
  profile.unshift(new THREE.Vector2(radius * 0.62, -width / 2));
  profile.push(new THREE.Vector2(radius * 0.62, width / 2));
  const tyre = new THREE.LatheGeometry(profile, 40);
  tyre.rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(tyre, mats.tyre));
  const metal = [];
  const barrel = new THREE.CylinderGeometry(radius * 0.63, radius * 0.63, width * 0.86, 32, 1, true);
  barrel.rotateZ(Math.PI / 2);
  metal.push(barrel);
  for (const side of [-1, 1]) {
    const lip = new THREE.TorusGeometry(radius * 0.6, 0.028, 8, 32);
    lip.rotateY(Math.PI / 2);
    lip.translate(side * width * 0.46, 0, 0);
    metal.push(lip);
    const hub = new THREE.CylinderGeometry(radius * 0.14, radius * 0.17, 0.07, 16);
    hub.rotateZ(Math.PI / 2);
    hub.translate(side * width * 0.44, 0, 0);
    metal.push(hub);
    for (let k = 0; k < spokes; k++) {
      const spoke = new THREE.BoxGeometry(0.045, radius * 0.5, radius * spokeWidth);
      spoke.translate(side * width * 0.42, radius * 0.36, 0);
      spoke.rotateX((k / spokes) * Math.PI * 2);
      metal.push(spoke);
    }
  }
  spin.add(new THREE.Mesh(mergeGeometries(metal), rim));
  const disc = new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, 0.05, 24);
  disc.rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(disc, mats.dark));
  if (tread) {
    // off-road blocks round the tyre and a broken white ring on each side
    const blocks = [], ring = [];
    for (let k = 0; k < 18; k++) {
      const b = new THREE.BoxGeometry(width * 0.98, 0.05, radius * 0.19);
      b.translate(0, radius, 0);
      b.rotateX((k / 18) * Math.PI * 2);
      blocks.push(b);
      if (k % 6 === 0) continue;
      for (const side of [-1, 1]) {
        const d = new THREE.BoxGeometry(0.02, 0.035, radius * 0.2);
        d.translate(side * (width / 2 + 0.004), radius * 0.78, 0);
        d.rotateX((k / 18) * Math.PI * 2);
        ring.push(d);
      }
    }
    spin.add(new THREE.Mesh(mergeGeometries(blocks), mats.tyre));
    spin.add(new THREE.Mesh(mergeGeometries(ring), mats.white));
  }
  return spin;
}

export const VEHICLES = [
  { id: 'coupe', name: 'Drift Coupe', note: 'The original. Pick its colour in Settings.' },
  { id: 'sedan', name: 'Sport Sedan', note: 'Powder blue, black wing, red trim.' },
  { id: 'pickup', name: 'Trail Pickup', note: 'White crew cab on chunky black wheels.' },
  { id: 'suv', name: 'City SUV', note: 'Slate grey with gloss black wheels.' },
  { id: 'scooter', name: 'Kick Scooter', note: 'Matte black with an orange cable.' },
];

/** Materials and the two groups every ride is built into. */
function chassis(paintHex, ghost, finish = {}) {
  const make = (params, Kind = THREE.MeshStandardMaterial) => ghost
    ? new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.16, depthWrite: false })
    : new Kind(params);
  const mats = {
    paint: make({ color: paintHex, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.25, ...finish }, THREE.MeshPhysicalMaterial),
    glass: make({ color: 0x0a1422, metalness: 0.9, roughness: 0.04, envMapIntensity: 1.6 }),
    dark: make({ color: 0x14161c, metalness: 0.3, roughness: 0.55 }),
    gloss: make({ color: 0x07080b, metalness: 0.7, roughness: 0.16, envMapIntensity: 1.3 }),
    grey: make({ color: 0x626872, metalness: 0.7, roughness: 0.38 }),
    tyre: make({ color: 0x101114, metalness: 0, roughness: 0.88 }),
    rim: make({ color: 0xd8dde6, metalness: 1, roughness: 0.22 }),
    white: make({ color: 0xe9ebee, metalness: 0.1, roughness: 0.6 }),
    accent: make({ color: 0xc4141a, metalness: 0.4, roughness: 0.35 }),
    cable: make({ color: 0xff7a14, metalness: 0.1, roughness: 0.5, emissive: 0x3a1600 }),
    head: make({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 2.2 }),
    tail: make({ color: 0x550000, emissive: 0xff1a10, emissiveIntensity: 2.4 }),
    trim: make({ color: 0x7ff6ff, emissive: 0x35dcff, emissiveIntensity: 2.6 }),
  };
  const root = new THREE.Group();   // position and heading
  const body = new THREE.Group();   // leans and squashes
  root.add(body);
  const add = (geo, mat, parent = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !ghost; parent.add(m); return m; };
  /** Many small pieces of one material drawn as one. */
  const many = (mat, list, parent = body) => add(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), mat, parent);
  return { mats, root, body, add, many, wheels: [], ghost };
}

/** A wheel that spins, and steers if it is a front one. */
function axle(k, x, y, z, radius, width, front, opts = {}, parent = k.root) {
  const steer = new THREE.Group();
  steer.position.set(x, y, z);
  const spin = wheel(radius, width, k.mats, opts);
  steer.add(spin);
  if (opts.caliper && x !== 0) {
    k.add(box(0.07, radius * 0.34, radius * 0.5, Math.sign(x) * width * 0.3, radius * 0.28, radius * 0.2), k.mats.accent, steer);
  }
  parent.add(steer);
  k.wheels.push({ steer, spin, front, radius });
}

/** The arch over a wheel. */
function arch(k, x, y, z, radius, tube, mat) {
  const g = new THREE.TorusGeometry(radius, tube, 8, 24, Math.PI);
  g.rotateY(Math.PI / 2);
  g.translate(x, y, z);
  k.add(g, mat);
}

function pipe(k, x, y, z, radius, length = 0.22) {
  const g = new THREE.CylinderGeometry(radius * 0.85, radius, length, 20, 1, true);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  k.add(g, k.mats.rim);
}

/** A round bar from one point to another. */
function bar(a, b, radius) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(radius, radius, dir.length(), 12);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/**
 * Folding glide fins, then the handle the game drives the ride with.
 * spec: where the effects come from. fin {x,y,z}, skid {x,z}, flame {xs,y,z}, shadow [wide, long].
 */
function finishRide(k, tail, spec, colour) {
  const { mats, root, body, add, ghost } = k;
  const fins = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * spec.fin.x, spec.fin.y, spec.fin.z);
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.55); shape.lineTo(1.45, 0.35); shape.lineTo(1.5, 0.72); shape.lineTo(0, 0.6); shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    g.rotateX(Math.PI / 2);
    if (side < 0) {
      g.scale(-1, 1, 1);
      // mirroring turns faces inside out, so wind them back
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i += 3) {
        for (const a of [p, n, u]) {
          for (let j = 0; j < a.itemSize; j++) { const j1 = (i + 1) * a.itemSize + j, j2 = (i + 2) * a.itemSize + j; const t = a.array[j1]; a.array[j1] = a.array[j2]; a.array[j2] = t; }
        }
      }
    }
    add(g, mats.paint, pivot);
    add(box(1.68, 0.035, 0.05, side * 0.73, -0.015, -0.1, 0, -side * 0.555, 0), mats.trim, pivot);
    pivot.visible = false;
    body.add(pivot);
    fins.push({ pivot, side });
  }

  let finOpen = 0;
  const lean = spec.lean || 1;
  return {
    group: root,
    body,
    wheels: k.wheels,
    mats,
    tail,
    spec,
    /** Used for the pieces that fly off in a crash. */
    colour,
    /** pose: { dt, speed, steer, roll, pitch, squash, fins, braking } */
    animate({ dt, speed, steer, roll, pitch, squash, fins: wantFins, braking }) {
      finOpen += ((wantFins ? 1 : 0) - finOpen) * Math.min(1, dt * 9);
      for (const f of fins) {
        f.pivot.visible = finOpen > 0.03;
        f.pivot.rotation.z = f.side * (-1.35 + 1.42 * finOpen);
        f.pivot.scale.x = 0.25 + 0.75 * finOpen;
      }
      for (const w of k.wheels) {
        w.spin.rotation.x -= (speed / w.radius) * dt;
        if (w.front) w.steer.rotation.y = -steer * 0.42;
      }
      body.rotation.set(pitch, 0, roll * lean);
      body.scale.set(1 + squash * 0.08, 1 - squash * 0.2, 1);
      if (!ghost) mats.tail.emissiveIntensity = braking ? 5 : 2.4;
    },
    setPaint(hex) { if (!ghost && spec.paintable) { mats.paint.color.setHex(hex); this.colour = hex; } },
    dispose() {
      root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) m.dispose();
    },
    triangles() {
      let n = 0;
      root.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      return n;
    },
  };
}

function coupe(paintHex, ghost) {
  const k = chassis(paintHex, ghost);
  const { mats, add } = k;

  // forward is -z
  add(loft([
    [-2.16, 0.46, 0.40, 0.56, 3], [-2.04, 0.80, 0.30, 0.66, 3.6], [-1.62, 0.99, 0.26, 0.82, 3.6],
    [-1.20, 1.01, 0.26, 0.88, 3.4], [-0.66, 0.89, 0.23, 0.90, 3.8], [0.05, 0.87, 0.23, 0.93, 4],
    [0.72, 0.93, 0.24, 0.99, 3.8], [1.28, 1.06, 0.28, 1.05, 3.4], [1.80, 1.00, 0.36, 1.03, 3.6],
    [2.04, 0.90, 0.44, 0.98, 4], [2.14, 0.66, 0.54, 0.88, 3],
  ]), mats.paint);
  // canopy and roof
  add(loft([
    [-0.78, 0.50, 0.80, 0.90, 2.6], [-0.40, 0.70, 0.80, 1.17, 2.6], [0.02, 0.73, 0.80, 1.39, 2.8],
    [0.55, 0.70, 0.80, 1.41, 3], [1.00, 0.63, 0.80, 1.27, 2.8], [1.45, 0.50, 0.82, 1.05, 2.6],
  ], 40), mats.glass);
  add(loft([
    [-0.02, 0.42, 1.32, 1.40, 3], [0.22, 0.52, 1.34, 1.435, 3], [0.62, 0.50, 1.34, 1.438, 3], [0.90, 0.38, 1.29, 1.37, 3],
  ], 32), mats.paint);

  const dark = [
    box(1.72, 0.07, 0.34, 0, 0.27, -2.02),                        // splitter
    box(0.10, 0.20, 2.0, -0.90, 0.33, 0.04), box(0.10, 0.20, 2.0, 0.90, 0.33, 0.04), // skirts
    box(1.55, 0.20, 0.20, 0, 0.44, 2.06),                         // diffuser
    box(0.07, 0.34, 0.14, -0.55, 1.13, 1.82), box(0.07, 0.34, 0.14, 0.55, 1.13, 1.82), // wing stalks
    box(0.95, 0.16, 0.08, 0, 0.52, -2.14),                        // grille
    box(0.16, 0.05, 0.10, -0.84, 1.03, -0.55), box(0.16, 0.05, 0.10, 0.84, 1.03, -0.55), // mirror arms
  ];
  for (const x of [-0.5, 0.5]) for (let k = -1; k <= 1; k += 2) dark.push(box(0.05, 0.16, 0.34, x + k * 0.14, 0.34, 2.02));
  add(mergeGeometries(dark), mats.dark);
  add(mergeGeometries([
    box(1.9, 0.06, 0.44, 0, 1.33, 1.87, -0.1),                    // wing
    box(0.07, 0.24, 0.48, -0.96, 1.32, 1.87), box(0.07, 0.24, 0.48, 0.96, 1.32, 1.87),
    box(0.20, 0.13, 0.24, -0.98, 1.05, -0.55), box(0.20, 0.13, 0.24, 0.98, 1.05, -0.55), // mirrors
    box(0.14, 0.03, 1.3, -0.3, 0.915, -1.42, 0.05), box(0.14, 0.03, 1.3, 0.3, 0.915, -1.42, 0.05), // bonnet ribs
  ]), mats.paint);
  add(mergeGeometries([box(0.36, 0.09, 0.12, -0.55, 0.64, -2.09, 0, 0.3), box(0.36, 0.09, 0.12, 0.55, 0.64, -2.09, 0, -0.3)]), mats.head);
  const tail = add(mergeGeometries([box(1.34, 0.08, 0.07, 0, 0.82, 2.14), box(0.12, 0.2, 0.07, -0.72, 0.76, 2.12), box(0.12, 0.2, 0.07, 0.72, 0.76, 2.12)]), mats.tail);
  for (const x of [-0.42, 0.42]) {
    const pipe = new THREE.CylinderGeometry(0.085, 0.1, 0.22, 20, 1, true);
    pipe.rotateX(Math.PI / 2);
    pipe.translate(x, 0.52, 2.12);
    add(pipe, mats.rim);
  }

  for (const [x, z, front] of [[-0.99, -1.36, true], [0.99, -1.36, true], [-1.02, 1.36, false], [1.02, 1.36, false]]) {
    axle(k, x, 0.43, z, front ? 0.42 : 0.45, front ? 0.32 : 0.4, front);
    arch(k, x * 0.985, 0.43, z, front ? 0.49 : 0.52, 0.065, mats.paint);
  }
  return finishRide(k, tail, {
    paintable: true, fin: { x: 0.9, y: 0.62, z: 0.25 }, skid: { x: 1.02, z: 1.45 },
    flame: { xs: [-0.42, 0.42], y: 0.52, z: 2.35 }, shadow: [1, 1],
  }, paintHex);
}

// ---- a four-door sport sedan in powder blue with a black wing and red trim
function sedan(paintHex, ghost) {
  const k = chassis(0x86abdc, ghost, { metalness: 0.4, roughness: 0.34 });
  const { mats, add, many } = k;
  add(loft([
    [-2.20, 0.60, 0.42, 0.62, 3.2], [-2.06, 0.89, 0.30, 0.74, 3.8], [-1.50, 0.97, 0.27, 0.87, 4],
    [-0.85, 0.96, 0.26, 0.96, 4.2], [0.00, 0.94, 0.26, 1.02, 4.4], [0.90, 0.97, 0.28, 1.08, 4.2],
    [1.60, 0.97, 0.32, 1.13, 4], [2.08, 0.91, 0.40, 1.11, 4], [2.20, 0.76, 0.50, 1.02, 3.2],
  ]), mats.paint);
  add(loft([
    [-1.00, 0.52, 0.85, 0.96, 3], [-0.45, 0.75, 0.90, 1.34, 3], [0.05, 0.78, 0.92, 1.55, 3.2],
    [0.65, 0.76, 0.94, 1.54, 3.2], [1.20, 0.68, 0.96, 1.36, 3], [1.70, 0.50, 1.00, 1.15, 3],
  ], 40), mats.glass);
  add(loft([[-0.12, 0.44, 1.47, 1.565, 3.4], [0.25, 0.58, 1.49, 1.60, 3.4], [0.75, 0.56, 1.47, 1.585, 3.4], [1.08, 0.44, 1.37, 1.49, 3]], 32), mats.paint);
  many(mats.gloss, [
    box(0.05, 0.50, 0.11, -0.755, 1.21, 0.28, 0, 0, -0.3), box(0.05, 0.50, 0.11, 0.755, 1.21, 0.28, 0, 0, 0.3), // door pillars
    box(0.24, 0.13, 0.22, -1.03, 1.10, -0.66), box(0.24, 0.13, 0.22, 1.03, 1.10, -0.66),                       // mirrors
    box(1.76, 0.05, 0.34, 0, 1.33, 2.02, -0.08),                                                                // wing
    box(0.07, 0.11, 0.36, -0.88, 1.35, 2.02), box(0.07, 0.11, 0.36, 0.88, 1.35, 2.02),
    box(0.07, 0.20, 0.12, -0.46, 1.22, 2.0, -0.2), box(0.07, 0.20, 0.12, 0.46, 1.22, 2.0, -0.2),
    box(0.04, 0.14, 0.26, 0, 1.615, 0.86, -0.5),                                                                 // shark fin
  ]);
  many(mats.dark, [
    box(1.74, 0.07, 0.30, 0, 0.29, -2.08),
    box(1.20, 0.24, 0.10, 0, 0.50, -2.20),
    box(0.09, 0.15, 1.9, -0.95, 0.31, 0), box(0.09, 0.15, 1.9, 0.95, 0.31, 0),
    box(1.66, 0.30, 0.18, 0, 0.47, 2.15),
    box(0.16, 0.05, 0.10, -0.90, 1.05, -0.66), box(0.16, 0.05, 0.10, 0.90, 1.05, -0.66),
    box(0.03, 0.045, 0.22, -0.955, 0.88, -0.1), box(0.03, 0.045, 0.22, 0.955, 0.88, -0.1),                     // handles
    box(0.03, 0.045, 0.22, -0.965, 0.92, 0.8), box(0.03, 0.045, 0.22, 0.965, 0.92, 0.8),
  ]);
  many(mats.accent, [
    box(0.04, 0.04, 1.95, -0.998, 0.25, 0), box(0.04, 0.04, 1.95, 0.998, 0.25, 0),
    box(1.78, 0.035, 0.05, 0, 0.27, -2.23), box(1.5, 0.035, 0.05, 0, 0.345, 2.245),
  ]);
  add(box(0.46, 0.20, 0.03, 0, 0.66, 2.235), mats.white);
  many(mats.head, [box(0.40, 0.07, 0.10, -0.55, 0.71, -2.17, 0, 0.3), box(0.40, 0.07, 0.10, 0.55, 0.71, -2.17, 0, -0.3)]);
  const tail = many(mats.tail, [box(1.50, 0.05, 0.05, 0, 0.93, 2.215), box(0.34, 0.11, 0.06, -0.66, 0.92, 2.20, 0, -0.22), box(0.34, 0.11, 0.06, 0.66, 0.92, 2.20, 0, 0.22)]);
  for (const x of [-0.62, 0.62]) pipe(k, x, 0.46, 2.23, 0.12);
  for (const [x, z, front] of [[-0.95, -1.38, true], [0.95, -1.38, true], [-0.95, 1.38, false], [0.95, 1.38, false]]) {
    axle(k, x, 0.45, z, 0.45, 0.34, front, { rim: mats.gloss, spokes: 10, spokeWidth: 0.09, caliper: true });
    arch(k, x * 1.005, 0.45, z, 0.52, 0.055, mats.paint);
  }
  return finishRide(k, tail, {
    fin: { x: 0.9, y: 0.66, z: 0.25 }, skid: { x: 0.95, z: 1.45 }, flame: { xs: [-0.62, 0.62], y: 0.46, z: 2.45 }, shadow: [1, 1.02],
  }, 0x86abdc);
}

// ---- an off-road crew-cab pickup: white, black grille, bumpers and flares
function pickup(paintHex, ghost) {
  const k = chassis(0xeef0f2, ghost, { metalness: 0.15, roughness: 0.32 });
  const { mats, add, many } = k;
  // nose and bonnet, then the cab up to the bed
  add(loft([[-2.36, 0.88, 0.70, 1.28, 6], [-2.22, 1.00, 0.64, 1.38, 9], [-1.60, 1.02, 0.66, 1.43, 9], [-0.85, 1.02, 0.66, 1.45, 9]]), mats.paint);
  add(loft([[-0.90, 1.02, 0.62, 1.45, 10], [-0.30, 1.02, 0.62, 1.45, 10], [0.30, 1.02, 0.62, 1.45, 10], [0.80, 1.02, 0.62, 1.45, 10]]), mats.paint);
  add(loft([[-0.98, 0.93, 1.40, 1.50, 8], [-0.62, 0.93, 1.40, 1.86, 8], [-0.36, 0.91, 1.40, 2.04, 8], [0.30, 0.91, 1.40, 2.05, 8], [0.77, 0.91, 1.40, 2.02, 8]], 40), mats.glass);
  many(mats.paint, [
    box(1.76, 0.09, 1.14, 0, 2.07, 0.20),                                                   // roof
    box(0.08, 0.66, 0.14, -0.915, 1.74, 0.72), box(0.08, 0.66, 0.14, 0.915, 1.74, 0.72),    // pillars
    box(0.08, 0.62, 0.11, -0.915, 1.74, 0.02), box(0.08, 0.62, 0.11, 0.915, 1.74, 0.02),
    box(0.09, 0.86, 0.11, -0.895, 1.75, -0.63, 0.68), box(0.09, 0.86, 0.11, 0.895, 1.75, -0.63, 0.68),
    box(0.14, 0.74, 1.62, -0.95, 1.09, 1.62), box(0.14, 0.74, 1.62, 0.95, 1.09, 1.62),      // open bed
    box(2.02, 0.74, 0.12, 0, 1.09, 2.38), box(1.80, 0.74, 0.10, 0, 1.09, 0.84),
  ]);
  many(mats.dark, [
    box(1.78, 0.08, 1.50, 0, 1.17, 1.60),                                                   // bed floor, over the wheels
    box(0.17, 0.05, 1.66, -0.95, 1.485, 1.62), box(0.17, 0.05, 1.66, 0.95, 1.485, 1.62),
    box(2.06, 0.05, 0.16, 0, 1.485, 2.38),
    box(2.14, 0.34, 0.30, 0, 0.70, -2.32), box(1.90, 0.12, 0.20, 0, 0.50, -2.28),           // front bumper
    box(2.12, 0.24, 0.24, 0, 0.68, 2.44),                                                   // rear bumper
    box(0.24, 0.07, 1.62, -1.07, 0.54, 0.0), box(0.24, 0.07, 1.62, 1.07, 0.54, 0.0),        // steps
    box(0.20, 0.05, 0.58, -0.42, 1.465, -1.55), box(0.20, 0.05, 0.58, 0.42, 1.465, -1.55),  // bonnet vents
    box(0.03, 0.06, 0.24, -1.03, 1.30, -0.22), box(0.03, 0.06, 0.24, 1.03, 1.30, -0.22),    // handles
    box(0.03, 0.06, 0.24, -1.03, 1.30, 0.52), box(0.03, 0.06, 0.24, 1.03, 1.30, 0.52),
    box(0.22, 0.06, 0.10, -1.08, 1.52, -0.76), box(0.22, 0.06, 0.10, 1.08, 1.52, -0.76),
  ]);
  many(mats.gloss, [
    box(1.46, 0.56, 0.10, 0, 1.05, -2.37),                                                   // grille
    box(0.24, 0.32, 0.20, -1.26, 1.60, -0.76), box(0.24, 0.32, 0.20, 1.26, 1.60, -0.76),     // tall mirrors
  ]);
  many(mats.grey, [box(1.30, 0.035, 0.03, 0, 0.92, -2.43), box(1.30, 0.035, 0.03, 0, 1.05, -2.43), box(1.30, 0.035, 0.03, 0, 1.18, -2.43)]);
  many(mats.head, [
    box(0.30, 0.07, 0.06, -0.86, 1.24, -2.37), box(0.30, 0.07, 0.06, 0.86, 1.24, -2.37),
    box(0.07, 0.20, 0.06, -0.74, 1.13, -2.37), box(0.07, 0.20, 0.06, 0.74, 1.13, -2.37),
    box(0.20, 0.07, 0.05, -0.76, 0.70, -2.48), box(0.20, 0.07, 0.05, 0.76, 0.70, -2.48),
  ]);
  add(box(0.48, 0.20, 0.03, 0, 0.70, 2.575), mats.white);
  const tail = many(mats.tail, [box(0.13, 0.48, 0.07, -0.93, 1.17, 2.44), box(0.13, 0.48, 0.07, 0.93, 1.17, 2.44), box(0.5, 0.05, 0.05, 0, 2.05, 0.79)]);
  for (const x of [-0.72, 0.72]) pipe(k, x, 0.53, 2.50, 0.11);
  for (const [x, z, front] of [[-1.03, -1.55, true], [1.03, -1.55, true], [-1.03, 1.55, false], [1.03, 1.55, false]]) {
    axle(k, x, 0.58, z, 0.57, 0.44, front, { rim: mats.gloss, spokes: 8, spokeWidth: 0.17, tread: true });
    arch(k, x * 1.015, 0.58, z, 0.68, 0.10, mats.dark);
  }
  return finishRide(k, tail, {
    fin: { x: 0.98, y: 0.98, z: 0.3 }, skid: { x: 1.03, z: 1.62 }, flame: { xs: [-0.72, 0.72], y: 0.53, z: 2.72 }, shadow: [1.08, 1.1],
  }, 0xeef0f2);
}

// ---- a compact SUV in slate grey with black lower cladding and black wheels
function suv(paintHex, ghost) {
  const k = chassis(0x506078, ghost, { metalness: 0.4, roughness: 0.4, envMapIntensity: 0.9 });
  const { mats, add, many } = k;
  add(loft([
    [-2.12, 0.64, 0.46, 0.86, 3.4], [-1.98, 0.92, 0.38, 1.00, 4], [-1.40, 1.00, 0.38, 1.12, 4],
    [-0.75, 1.00, 0.38, 1.21, 4.4], [0.20, 0.99, 0.38, 1.23, 4.6], [1.20, 1.00, 0.40, 1.27, 4.4],
    [1.90, 0.97, 0.46, 1.29, 4.2], [2.08, 0.84, 0.56, 1.20, 3.6],
  ]), mats.paint);
  add(loft([
    [-1.00, 0.62, 1.05, 1.19, 3], [-0.40, 0.82, 1.10, 1.65, 3.4], [0.05, 0.84, 1.10, 1.82, 3.6],
    [1.10, 0.82, 1.12, 1.81, 3.6], [1.75, 0.76, 1.14, 1.67, 3.4], [2.02, 0.68, 1.16, 1.36, 3],
  ], 40), mats.glass);
  add(loft([[-0.18, 0.54, 1.73, 1.845, 4], [0.20, 0.68, 1.75, 1.875, 4], [1.20, 0.66, 1.74, 1.868, 4], [1.72, 0.56, 1.65, 1.775, 3.4]], 32), mats.paint);
  many(mats.paint, [
    box(1.22, 0.07, 0.30, 0, 1.73, 1.77, -0.2),                                                               // roof spoiler
    box(0.06, 0.40, 0.22, -0.765, 1.42, 1.58, -0.45, 0, -0.24), box(0.06, 0.40, 0.22, 0.765, 1.42, 1.58, -0.45, 0, 0.24),
  ]);
  many(mats.gloss, [
    box(0.05, 0.56, 0.11, -0.825, 1.50, 0.34, 0, 0, -0.24), box(0.05, 0.56, 0.11, 0.825, 1.50, 0.34, 0, 0, 0.24),
    box(0.26, 0.16, 0.22, -1.08, 1.34, -0.70), box(0.26, 0.16, 0.22, 1.08, 1.34, -0.70),
    box(1.10, 0.34, 0.09, 0, 0.76, -2.13), box(0.72, 0.12, 0.09, 0, 0.56, -2.12),                             // grille
    box(0.05, 0.05, 1.4, -0.57, 1.875, 0.55), box(0.05, 0.05, 1.4, 0.57, 1.875, 0.55),                          // roof rails
  ]);
  many(mats.dark, [
    box(0.13, 0.26, 1.72, -0.97, 0.46, 0), box(0.13, 0.26, 1.72, 0.97, 0.46, 0),
    box(1.78, 0.24, 0.24, 0, 0.46, -2.02), box(1.80, 0.34, 0.20, 0, 0.56, 2.03),
    box(0.16, 0.06, 0.10, -0.95, 1.27, -0.70), box(0.16, 0.06, 0.10, 0.95, 1.27, -0.70),
    box(0.03, 0.05, 0.22, -1.0, 1.06, -0.1), box(0.03, 0.05, 0.22, 1.0, 1.06, -0.1),
    box(0.03, 0.05, 0.22, -1.0, 1.08, 0.82), box(0.03, 0.05, 0.22, 1.0, 1.08, 0.82),
  ]);
  many(mats.grey, [box(1.30, 0.035, 0.05, 0, 0.56, -2.175), box(1.2, 0.07, 0.05, 0, 0.45, 2.14)]);
  add(box(0.46, 0.21, 0.03, 0, 0.82, 2.115), mats.white);
  many(mats.head, [box(0.44, 0.06, 0.10, -0.66, 0.93, -2.05, 0, 0.34), box(0.44, 0.06, 0.10, 0.66, 0.93, -2.05, 0, -0.34)]);
  const tail = many(mats.tail, [box(0.44, 0.08, 0.06, -0.62, 1.11, 2.09, 0, -0.26), box(0.44, 0.08, 0.06, 0.62, 1.11, 2.09, 0, 0.26)]);
  for (const x of [-0.58, 0.58]) pipe(k, x, 0.48, 2.13, 0.10);
  for (const [x, z, front] of [[-0.98, -1.36, true], [0.98, -1.36, true], [-0.98, 1.36, false], [0.98, 1.36, false]]) {
    axle(k, x, 0.50, z, 0.50, 0.36, front, { rim: mats.gloss, spokes: 10, spokeWidth: 0.1 });
    arch(k, x * 1.01, 0.50, z, 0.58, 0.085, mats.dark);
  }
  return finishRide(k, tail, {
    fin: { x: 0.95, y: 0.82, z: 0.25 }, skid: { x: 0.98, z: 1.45 }, flame: { xs: [-0.58, 0.58], y: 0.48, z: 2.32 }, shadow: [1.03, 1],
  }, 0x506078);
}

// ---- an electric kick scooter, drawn chunky so it reads from behind
function scooter(paintHex, ghost) {
  const k = chassis(0x191b20, ghost, { metalness: 0.45, roughness: 0.5 });
  const { mats, body, add, many } = k;
  many(mats.paint, [
    box(0.74, 0.20, 1.80, 0, 0.56, 0.02),                                  // deck
    bar([0, 0.60, -0.82], [0, 1.16, -1.40], 0.15),                         // neck
    bar([0, 1.02, -1.42], [0, 2.58, -1.06], 0.11),                         // stem
    bar([-0.27, 1.14, -1.42], [0.27, 1.14, -1.42], 0.09),                  // fork crown
    bar([-0.24, 0.55, 1.25], [-0.30, 0.56, 0.80], 0.07), bar([0.24, 0.55, 1.25], [0.30, 0.56, 0.80], 0.07),
    bar([-0.82, 2.58, -1.06], [0.82, 2.58, -1.06], 0.065),                 // handlebar
    box(0.34, 0.14, 0.24, 0, 2.64, -1.08),
  ]);
  many(mats.dark, [
    box(0.66, 0.03, 1.64, 0, 0.675, 0.04),                                 // grip tape
    bar([-0.24, 1.16, -1.42], [-0.24, 0.80, -1.44], 0.085), bar([0.24, 1.16, -1.42], [0.24, 0.80, -1.44], 0.085),
    bar([-0.88, 2.58, -1.06], [-0.52, 2.58, -1.06], 0.10), bar([0.52, 2.58, -1.06], [0.88, 2.58, -1.06], 0.10),
    box(0.40, 0.06, 0.50, 0, 1.06, 1.33, -0.25), box(0.40, 0.06, 0.34, 0, 1.00, 1.68, 0.32), // rear guard
    box(0.40, 0.05, 0.62, 0, 1.06, -1.46),                                 // front guard
  ]);
  many(mats.grey, [
    bar([-0.24, 0.84, -1.44], [-0.24, 0.50, -1.46], 0.06), bar([0.24, 0.84, -1.44], [0.24, 0.50, -1.46], 0.06),
    box(0.02, 0.09, 1.5, -0.38, 0.56, 0.02), box(0.02, 0.09, 1.5, 0.38, 0.56, 0.02),
  ]);
  const curve = new THREE.CatmullRomCurve3([
    [0.34, 2.57, -1.10], [0.30, 2.36, -1.46], [0.17, 1.90, -1.54], [0.12, 1.45, -1.56], [0.13, 1.08, -1.60], [0.10, 0.70, -1.02],
  ].map((p) => new THREE.Vector3(...p)));
  add(new THREE.TubeGeometry(curve, 40, 0.038, 8), mats.cable);
  add(box(0.22, 0.11, 0.08, 0, 2.42, -1.23), mats.head);
  add(box(0.24, 0.02, 0.16, 0, 2.72, -1.08), mats.trim);                   // dashboard
  const tail = many(mats.tail, [box(0.24, 0.12, 0.06, 0, 0.98, 1.86, 0.32), box(0.06, 0.05, 0.30, -0.39, 0.56, 0.72), box(0.06, 0.05, 0.30, 0.39, 0.56, 0.72)]);
  // wheels sit in the body so the whole scooter leans together
  for (const [z, front] of [[-1.45, true], [1.25, false]]) axle(k, 0, 0.47, z, 0.47, 0.32, front, { rim: mats.dark, spokes: 5, spokeWidth: 0.2 }, body);
  return finishRide(k, tail, {
    lean: 2.2, fin: { x: 0.3, y: 0.70, z: 0.2 }, skid: { x: 0.08, z: 1.3 }, flame: { xs: [0], y: 0.55, z: 1.95 }, shadow: [0.42, 0.78],
  }, 0x191b20);
}

const BUILDERS = { coupe, sedan, pickup, suv, scooter };

export function buildCar(paintHex = PAINTS[0].hex, { ghost = false, kind = 'coupe' } = {}) {
  const name = BUILDERS[kind] ? kind : 'coupe';
  const car = BUILDERS[name](paintHex, ghost);
  car.spec.kind = name;
  return car;
}
