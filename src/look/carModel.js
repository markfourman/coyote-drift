// An original two-door sports car built from smooth cross-sections.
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

function wheel(radius, width, mats) {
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
    for (let k = 0; k < 6; k++) {
      const spoke = new THREE.BoxGeometry(0.045, radius * 0.5, radius * 0.11);
      spoke.translate(side * width * 0.42, radius * 0.36, 0);
      spoke.rotateX((k / 6) * Math.PI * 2);
      metal.push(spoke);
    }
  }
  spin.add(new THREE.Mesh(mergeGeometries(metal), mats.rim));
  const disc = new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, 0.05, 24);
  disc.rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(disc, mats.dark));
  return spin;
}

export function buildCar(paintHex = PAINTS[0].hex, { ghost = false } = {}) {
  const make = (params, Kind = THREE.MeshStandardMaterial) => ghost
    ? new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.16, depthWrite: false })
    : new Kind(params);
  const mats = {
    paint: make({ color: paintHex, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.25 }, THREE.MeshPhysicalMaterial),
    glass: make({ color: 0x0a1422, metalness: 0.9, roughness: 0.04, envMapIntensity: 1.6 }),
    dark: make({ color: 0x14161c, metalness: 0.3, roughness: 0.55 }),
    tyre: make({ color: 0x101114, metalness: 0, roughness: 0.88 }),
    rim: make({ color: 0xd8dde6, metalness: 1, roughness: 0.22 }),
    head: make({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 2.2 }),
    tail: make({ color: 0x550000, emissive: 0xff1a10, emissiveIntensity: 2.4 }),
    trim: make({ color: 0x7ff6ff, emissive: 0x35dcff, emissiveIntensity: 2.6 }),
  };

  const root = new THREE.Group();   // position and heading
  const body = new THREE.Group();   // leans and squashes
  root.add(body);
  const add = (geo, mat, parent = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !ghost; parent.add(m); return m; };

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

  // wheels and arches
  const wheels = [];
  for (const [x, z, front] of [[-0.99, -1.36, true], [0.99, -1.36, true], [-1.02, 1.36, false], [1.02, 1.36, false]]) {
    const steer = new THREE.Group();
    steer.position.set(x, 0.43, z);
    const spin = wheel(front ? 0.42 : 0.45, front ? 0.32 : 0.4, mats);
    steer.add(spin);
    root.add(steer);
    wheels.push({ steer, spin, front });
    const arch = new THREE.TorusGeometry(front ? 0.49 : 0.52, 0.065, 10, 24, Math.PI);
    arch.rotateY(Math.PI / 2);
    arch.translate(x * 0.985, 0.43, z);
    add(arch, mats.paint);
  }

  // fold-out fins
  const fins = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.9, 0.62, 0.25);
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
          for (let k = 0; k < a.itemSize; k++) { const j1 = (i + 1) * a.itemSize + k, j2 = (i + 2) * a.itemSize + k; const t = a.array[j1]; a.array[j1] = a.array[j2]; a.array[j2] = t; }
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
  return {
    group: root,
    body,
    wheels,
    mats,
    tail,
    /** pose: { dt, speed, steer, roll, pitch, squash, fins, braking } */
    animate({ dt, speed, steer, roll, pitch, squash, fins: wantFins, braking }) {
      finOpen += ((wantFins ? 1 : 0) - finOpen) * Math.min(1, dt * 9);
      for (const f of fins) {
        f.pivot.visible = finOpen > 0.03;
        f.pivot.rotation.z = f.side * (-1.35 + 1.42 * finOpen);
        f.pivot.scale.x = 0.25 + 0.75 * finOpen;
      }
      for (const w of wheels) {
        w.spin.rotation.x -= (speed / 0.43) * dt;
        if (w.front) w.steer.rotation.y = -steer * 0.42;
      }
      body.rotation.set(pitch, 0, roll);
      body.scale.set(1 + squash * 0.08, 1 - squash * 0.2, 1);
      if (!ghost) mats.tail.emissiveIntensity = braking ? 5 : 2.4;
    },
    setPaint(hex) { if (!ghost) mats.paint.color.setHex(hex); },
    triangles() {
      let n = 0;
      root.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      return n;
    },
  };
}
