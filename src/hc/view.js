// The Hardcore courses drawn in a crisp low-poly style: clear blocks, bright hazards, a hard shadow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { THEMES, makeSkyDome } from '../look/sky.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildCar } from '../look/carModel.js';
import { offsetAt, crusherHeight, sweeperAngle, HC } from './sim.js';

const SKIN = {
  sky: { a: '#35c43a', b: '#1f9a2c', side: 0x8a5a36, rock: 0x9a6a48, moss: 0x4fae3c, trim: 0xf6ffd0 },
  ocean: { a: '#2fc9b4', b: '#1b9d92', side: 0x35586b, rock: 0x5c7482, moss: 0x3fa985, trim: 0xe6fbff },
};
const CAR_SCALE = 0.82;

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const checker = (a, b) => canvasTexture(128, (g, n) => {
  g.fillStyle = a; g.fillRect(0, 0, n, n);
  g.fillStyle = b; g.fillRect(0, 0, n / 2, n / 2); g.fillRect(n / 2, n / 2, n / 2, n / 2);
});
const stripes = (a, b) => canvasTexture(128, (g, n) => {
  g.fillStyle = a; g.fillRect(0, 0, n, n);
  g.fillStyle = b;
  for (let x = -n; x < n * 2; x += n / 2) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + n / 4, 0); g.lineTo(x + n / 4 - n, n); g.lineTo(x - n, n); g.fill(); }
});
const chevrons = (bg, fg) => canvasTexture(128, (g, n) => {
  g.fillStyle = bg; g.fillRect(0, 0, n, n);
  g.strokeStyle = fg; g.lineWidth = 18;
  for (let y = 16; y < n; y += 64) { g.beginPath(); g.moveTo(8, y + 34); g.lineTo(n / 2, y); g.lineTo(n - 8, y + 34); g.stroke(); }
});
const cracked = () => canvasTexture(128, (g, n) => {
  g.fillStyle = '#d9a760'; g.fillRect(0, 0, n, n);
  g.strokeStyle = '#7a5128'; g.lineWidth = 5; g.strokeRect(3, 3, n - 6, n - 6);
  g.lineWidth = 3; g.beginPath();
  g.moveTo(10, 30); g.lineTo(48, 52); g.lineTo(40, 86); g.lineTo(62, 122);
  g.moveTo(48, 52); g.lineTo(92, 40); g.lineTo(122, 62);
  g.moveTo(92, 40); g.lineTo(84, 8);
  g.stroke();
});

/** A box with its top texture repeating every `tile` metres, whatever its size. */
function slab(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const up = Math.abs(n.getY(i)) > 0.5, side = Math.abs(n.getX(i)) > 0.5;
    uv.setXY(i, uv.getX(i) * (side ? d : w) / tile, uv.getY(i) * (up ? d : h) / tile);
  }
  return g;
}

function sawGeometry(r, teeth = 18) {
  const s = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2, b = ((i + 0.72) / teeth) * Math.PI * 2;
    const p = [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8], q = [Math.cos(b) * r, Math.sin(b) * r];
    if (i === 0) s.moveTo(...p); else s.lineTo(...p);
    s.lineTo(...q);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: false }).translate(0, 0, -0.13);
}

export class HcView {
  constructor(view) {
    this.view = view;   // shares the renderer and the screen effects
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.3, 4000);
    this.scene = null;
    this.zoom = 1;
    this.camYaw = 0;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.v = new THREE.Vector3();
    this.one = new THREE.Vector3(1, 1, 1);
    this.tmp = { x: 0, y: 0, f: 0 };
  }

  dispose() {
    this.scene?.traverse((o) => {
      o.geometry?.dispose?.();
      for (const m of [o.material].flat()) { if (!m) continue; m.map?.dispose(); m.dispose(); }
    });
    this.scene = null;
  }

  load(level, paint, kind = 'coupe') {
    this.dispose();
    this.level = level;
    const theme = level.sky, T = THEMES[theme], skin = SKIN[theme];
    this.theme = T;
    const scene = (this.scene = new THREE.Scene());
    scene.fog = new THREE.FogExp2(T.fog, 0.0022);
    this.sky = makeSkyDome(theme, null);
    scene.add(this.sky.mesh);
    this.sun = new THREE.DirectionalLight(T.sunTint, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 });
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun, this.sun.target, new THREE.HemisphereLight(0xffffff, 0x6a5a70, 1.35));

    const flat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
    const textured = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, ...extra });
    this.mats = {
      top: textured(checker(skin.a, skin.b)),
      side: flat(skin.side),
      under: flat(0x3a2a26),
      move: textured(chevrons('#2b63d9', '#bfe3ff')),
      moveSide: flat(0x1c3f8f),
      crumble: textured(cracked()),
      crumbleSide: flat(0x9a6a34),
      wall: textured(chevrons('#ff7a1a', '#ffe08a'), { emissive: 0x6a2a00 }),
      wallSide: flat(0xd85f10, { emissive: 0x3a1400 }),
      trim: new THREE.MeshBasicMaterial({ color: skin.trim }),
      hazard: textured(stripes('#ffd21f', '#15151a')),
      steel: new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 0.75, roughness: 0.3, flatShading: true, emissive: 0x20242a }),
      red: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
      white: flat(0xf4f4f4),
      dark: flat(0x2a2d36),
      yellow: new THREE.MeshBasicMaterial({ color: 0xffe14a }),
      cyan: new THREE.MeshBasicMaterial({ color: 0x38f0ff }),
      line: new THREE.MeshBasicMaterial({ color: 0xff5050, transparent: true, opacity: 0.4, depthWrite: false }),
    };

    this.blocks = level.solids.map((s) => this.makeBlock(s));
    this.makeEdges(level);
    this.saws = level.saws.map((h) => this.makeSaw(h));
    level.spikes.forEach((h) => this.makeSpikes(h));
    this.sweepers = level.sweepers.map((w) => this.makeSweeper(w));
    this.crushers = level.crushers.map((c) => this.makeCrusher(c));
    this.pads = level.pads.map((p) => this.makePad(p));
    this.makeGoal(level.goal);
    this.makeRocks(level, skin);

    this.car = buildCar(paint, { kind });
    this.car.group.scale.setScalar(CAR_SCALE);
    this.lightPaint();
    scene.add(this.car.group);

    // the shadow shows where you are about to land
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1.05, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.45, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.shadow.renderOrder = this.ring.renderOrder = 3;
    this.fitShadow();
    scene.add(this.shadow, this.ring);

    this.makeDebris(this.car.colour);
    this.makeMarks();
    this.makeGhosts();
    this.snap();
    this.view.renderer.compile(scene, this.camera);
  }

  add(geo, mat, x, y, f, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, -f);
    m.castShadow = cast; m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  makeBlock(s) {
    const w = s.x1 - s.x0, h = s.y1 - s.y0, d = s.f1 - s.f0;
    const M = this.mats;
    let faces;
    if (s.kind === 'wall') {
      const face = M.wall.clone(), edge = M.wallSide.clone();
      faces = [face, face, edge, M.under, edge, edge];
    }
    else if (s.kind === 'crumble') faces = [M.crumbleSide, M.crumbleSide, M.crumble, M.under, M.crumbleSide, M.crumbleSide];
    else if (s.kind === 'move') faces = [M.moveSide, M.moveSide, M.move, M.under, M.moveSide, M.moveSide];
    else faces = [M.side, M.side, M.top, M.under, M.side, M.side];
    const geo = s.kind === 'crumble' ? slab(w - 0.12, h, d - 0.12, Math.max(w, d)) : slab(w, h, d, s.kind === 'deck' ? 4 : s.kind === 'wall' ? 3 : 4);
    const mesh = this.add(geo, faces, (s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, (s.f0 + s.f1) / 2, s.kind !== 'deck');
    // a moving block carries its own bright outline
    if (s.kind === 'move') mesh.add(new THREE.Mesh(this.outline(w, d, h / 2), M.trim));
    return { s, mesh, home: mesh.position.clone() };
  }

  outline(w, d, top, t = 0.22) {
    const bar = (bw, bd, x, z) => new THREE.BoxGeometry(bw, 0.07, bd).translate(x, top + 0.02, z);
    return mergeGeometries([bar(w, t, 0, d / 2 - t / 2), bar(w, t, 0, -d / 2 + t / 2), bar(t, d, w / 2 - t / 2, 0), bar(t, d, -w / 2 + t / 2, 0)]);
  }

  /** Bright lips on every block, and a striped strip wherever the route leaves one for thin air. */
  makeEdges(level) {
    const lips = [];
    for (const s of level.solids) {
      if (s.kind !== 'deck') continue;
      lips.push(this.outline(s.x1 - s.x0, s.f1 - s.f0, 0).translate((s.x0 + s.x1) / 2, s.y1, -(s.f0 + s.f1) / 2));
    }
    this.add(mergeGeometries(lips), this.mats.trim, 0, 0, 0, false);
    const on = (x, f, y) => level.solids.find((s) => s.kind !== 'wall' && Math.abs(s.y1 - y) < 2 && x >= s.x0 && x <= s.x1 && f >= s.f0 && f <= s.f1);
    const pts = [level.start, ...level.route];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.f - a.f);
      const ux = (b.x - a.x) / len, uf = (b.f - a.f) / len;
      let last = null;
      for (let d = 0; d <= len; d += 0.5) {
        const x = a.x + ux * d, f = a.f + uf * d, s = on(x, f, a.y ?? 0);
        if (last && !s && last.s.kind === 'deck') {
          const wide = Math.min(6, (Math.abs(ux) > Math.abs(uf) ? last.s.f1 - last.s.f0 : last.s.x1 - last.s.x0) - 0.6);
          const g = slab(wide, 0.05, 1.7, 1.7);
          const m = this.add(g, this.mats.hazard, last.x - ux * 0.9, last.s.y1 + 0.03, last.f - uf * 0.9, false);
          m.rotation.y = -Math.atan2(ux, uf);
        }
        last = s ? { s, x, f } : null;
      }
    }
  }

  makeSaw(h) {
    const root = new THREE.Group(), spin = new THREE.Group();
    const disc = new THREE.Mesh(sawGeometry(h.r), this.mats.steel);
    disc.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(h.r * 0.28, h.r * 0.28, 0.42, 10).rotateX(Math.PI / 2), this.mats.red);
    const band = new THREE.Mesh(new THREE.TorusGeometry(h.r * 0.58, 0.07, 4, 24), this.mats.red);
    spin.add(disc, hub, band);
    root.add(spin);
    if (h.axis === 'x') root.rotation.y = Math.PI / 2;
    if (h.axis === 'y') root.rotation.x = -Math.PI / 2;
    this.scene.add(root);
    if (h.move) {
      // the rail shows where it is going
      const dx = h.move.x || 0, dy = h.move.y || 0, df = h.move.f || 0, len = Math.hypot(dx, dy, df);
      const rail = this.add(new THREE.BoxGeometry(0.16, 0.16, len), this.mats.line, h.x + dx / 2, h.y + dy / 2, h.f + df / 2, false);
      rail.lookAt(h.x + dx, h.y + dy, -(h.f + df));
    }
    return { h, root, spin };
  }

  makeSpikes(h) {
    const w = h.x1 - h.x0, d = h.f1 - h.f0, cones = [];
    for (let x = 0.4; x < w - 0.2; x += 0.75) {
      for (let f = 0.4; f < d - 0.2; f += 0.75) cones.push(new THREE.ConeGeometry(0.3, 0.6, 4).translate(h.x0 + x, h.y + 0.3, -(h.f0 + f)));
    }
    this.add(mergeGeometries(cones), this.mats.steel, 0, 0, 0);
    this.add(new THREE.BoxGeometry(w, 0.05, d), this.mats.red, (h.x0 + h.x1) / 2, h.y + 0.02, (h.f0 + h.f1) / 2, false);
  }

  makeSweeper(w) {
    const root = new THREE.Group();
    root.position.set(w.x, w.y, -w.f);
    const n = 8, piece = w.len / n;
    for (let i = 0; i < n; i++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(piece, 0.42, 0.42), i % 2 ? this.mats.white : this.mats.red);
      seg.position.x = piece * (i + 0.5);
      seg.castShadow = true;
      root.add(seg);
    }
    this.scene.add(root);
    this.add(new THREE.CylinderGeometry(0.7, 0.9, 1.6, 8), this.mats.dark, w.x, w.y - 0.2, w.f);
    this.add(new THREE.RingGeometry(w.len - 0.15, w.len + 0.05, 48).rotateX(-Math.PI / 2), this.mats.line, w.x, w.y - 0.7, w.f, false);
    return { w, root };
  }

  makeCrusher(c) {
    const w = c.x1 - c.x0, d = c.f1 - c.f0, cx = (c.x0 + c.x1) / 2, cf = (c.f0 + c.f1) / 2;
    const block = this.add(slab(w, c.size, d, 2.2), [this.mats.hazard, this.mats.hazard, this.mats.dark, this.mats.hazard, this.mats.hazard, this.mats.hazard], cx, c.y + c.lift + c.size / 2, cf);
    for (const x of [c.x0 - 0.25, c.x1 + 0.25]) this.add(new THREE.BoxGeometry(0.4, c.lift + c.size + 1, 0.4), this.mats.dark, x, c.y + (c.lift + c.size) / 2, cf);
    const warn = this.add(new THREE.BoxGeometry(w - 0.4, 0.04, d), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.25, depthWrite: false }), cx, c.y + 0.04, cf, false);
    return { c, block, warn };
  }

  makePad(p) {
    const w = p.x1 - p.x0, d = p.f1 - p.f0;
    const map = p.kind === 'jump' ? chevrons('#ffcf1a', '#7a2f00') : chevrons('#0e3f56', '#38f0ff');
    const mesh = this.add(slab(w - 0.6, 0.14, d - 0.2, Math.min(w, d)), new THREE.MeshBasicMaterial({ map }), (p.x0 + p.x1) / 2, p.y + 0.07, (p.f0 + p.f1) / 2, false);
    return { p, mesh };
  }

  makeGoal(g) {
    const w = g.x1 - g.x0, cx = (g.x0 + g.x1) / 2;
    const flag = canvasTexture(64, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#111'; c.fillRect(0, 0, 32, 32); c.fillRect(32, 32, 32, 32); });
    const white = new THREE.MeshBasicMaterial({ map: flag });
    this.add(slab(w, 0.05, 2.4, 2.4), white, cx, g.y + 0.04, g.f0 + 1.2, false);
    for (const x of [g.x0 + 0.3, g.x1 - 0.3]) this.add(new THREE.BoxGeometry(0.5, 5.4, 0.5), this.mats.dark, x, g.y + 2.7, g.f0 + 1.2);
    this.add(slab(w - 0.4, 1.2, 0.4, 0.8), white, cx, g.y + 5, g.f0 + 1.2);
    const beam = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.add(new THREE.BoxGeometry(w - 1, 40, 0.1), beam, cx, g.y + 20, g.f0 + 1.2, false).castShadow = false;
  }

  /** Floating rocks give depth and a sense of speed. They stay clear of the course. */
  makeRocks(level, skin) {
    const f1 = Math.max(...level.solids.map((s) => s.f1)), x0 = Math.min(...level.solids.map((s) => s.x0)), x1 = Math.max(...level.solids.map((s) => s.x1));
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const rock = new THREE.IcosahedronGeometry(1, 0);
    const p = rock.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.3) p.setY(i, 0.3); else p.setY(i, y * 1.6); }
    rock.computeVertexNormals();
    const cap = new THREE.CylinderGeometry(0.86, 0.9, 0.14, 7).translate(0, 0.34, 0);
    const n = 70;
    const rocks = new THREE.InstancedMesh(rock, new THREE.MeshLambertMaterial({ color: skin.rock, flatShading: true }), n);
    const caps = new THREE.InstancedMesh(cap, new THREE.MeshLambertMaterial({ color: skin.moss, flatShading: true }), n);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, size = 2 + rnd() * rnd() * 14;
      const x = (side > 0 ? x1 + 16 : x0 - 16) + side * (rnd() * 110 + size);
      this.q.setFromEuler(this.e.set(0, rnd() * 6.3, (rnd() - 0.5) * 0.2));
      this.m.compose(this.v.set(x, -34 + rnd() * 44, -(rnd() * (f1 + 140) - 40)), this.q, this.one.set(size, size * (0.7 + rnd() * 0.7), size));
      rocks.setMatrixAt(i, this.m); caps.setMatrixAt(i, this.m);
    }
    this.one.set(1, 1, 1);
    this.scene.add(rocks, caps);
  }

  /** A different ride on the course that is already built. */
  setCar(paint, kind) {
    if (!this.car) return;
    const old = this.car;
    this.car = buildCar(paint, { kind });
    this.car.group.scale.setScalar(CAR_SCALE);
    this.lightPaint();
    this.car.group.position.copy(old.group.position);
    this.car.group.rotation.copy(old.group.rotation);
    this.scene.add(this.car.group);
    this.scene.remove(old.group);
    old.dispose();
    this.scene.remove(this.debris);
    this.makeDebris(this.car.colour);
    this.fitShadow();
    this.scene.remove(this.ghosts);
    this.makeGhosts();
  }

  /** Shiny paint needs something to reflect, or it reads far darker than its real colour. */
  lightPaint() {
    if (!this.studio) {
      const pmrem = new THREE.PMREMGenerator(this.view.renderer);
      this.studio = pmrem.fromScene(new RoomEnvironment(), 0.04);
      pmrem.dispose();
    }
    for (const m of Object.values(this.car.mats)) {
      if (!m.isMeshStandardMaterial) continue;
      m.envMap = this.studio.texture;
      m.envMapIntensity = 0.6;
    }
  }

  fitShadow() {
    const [w, l] = this.car.spec.shadow;
    this.shadow.scale.set(w, 1, l);
  }

  makeDebris(paint) {
    const n = 26;
    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), new THREE.MeshBasicMaterial(), n);
    const colours = [new THREE.Color(paint), new THREE.Color(0xff7a1a), new THREE.Color(0x202026), new THREE.Color(0xffe14a)];
    this.bits = [];
    for (let i = 0; i < n; i++) { this.debris.setColorAt(i, colours[i % 4]); this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3() }); }
    this.debris.visible = false;
    this.debris.frustumCulled = false;
    this.scene.add(this.debris);
    this.boom = 0;
  }

  explode(x, y, f, yaw, speed) {
    this.boom = 0.9;
    this.debris.visible = true;
    for (const b of this.bits) {
      b.p.set(x, y + 0.6, -f);
      b.v.set((Math.random() - 0.5) * 16 + Math.sin(yaw) * speed * 0.25, Math.random() * 14, (Math.random() - 0.5) * 16 - Math.cos(yaw) * speed * 0.25);
    }
  }

  /** A scorch mark where each try ended, so you can see where it keeps going wrong. */
  makeMarks() {
    this.marks = new THREE.InstancedMesh(new THREE.CircleGeometry(0.9, 9).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x3a0d0d, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 120);
    this.marks.count = 0;
    this.marks.frustumCulled = false;
    this.marked = 0;
    this.scene.add(this.marks);
  }

  mark(x, y, f) {
    this.q.setFromEuler(this.e.set(0, Math.random() * 6.3, 0));
    const s = 0.8 + Math.random() * 0.6;
    this.m.compose(this.v.set(x, y + 0.05, -f), this.q, this.one.set(s, 1, s));
    this.one.set(1, 1, 1);
    this.marks.setMatrixAt(this.marked % 120, this.m);
    this.marked++;
    this.marks.count = Math.min(120, this.marked);
    this.marks.instanceMatrix.needsUpdate = true;
  }

  /** Small stand-in cars for replaying every try at once. */
  makeGhosts() {
    const part = (w, h, d, y, z = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y, z);
    const shapes = {
      pickup: [part(1.9, 0.6, 3.9, 0.85), part(1.75, 0.65, 1.4, 1.45, -0.15), part(2.2, 0.9, 0.9, 0.45, -1.35), part(2.2, 0.9, 0.9, 0.45, 1.35)],
      suv: [part(1.8, 0.65, 3.6, 0.75), part(1.6, 0.6, 2.2, 1.35, 0.35), part(2.05, 0.75, 0.75, 0.4, -1.2), part(2.05, 0.75, 0.75, 0.4, 1.2)],
      scooter: [part(0.7, 0.2, 2.0, 0.55), part(0.2, 1.9, 0.2, 1.55, -1.1), part(1.6, 0.16, 0.16, 2.55, -1.05), part(0.35, 0.85, 0.85, 0.45, -1.4), part(0.35, 0.85, 0.85, 0.45, 1.25)],
    };
    const geo = mergeGeometries(shapes[this.car.spec.kind] || [part(1.6, 0.45, 3.1, 0.55), part(1.25, 0.45, 1.4, 1.0, 0.25), part(1.9, 0.6, 0.6, 0.35, -1.0), part(1.9, 0.6, 0.6, 0.35, 1.0)]);
    this.ghosts = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ flatShading: true }), 80);
    const c = new THREE.Color();
    for (let i = 0; i < 80; i++) this.ghosts.setColorAt(i, c.setHSL((0.98 + (i % 7) * 0.012) % 1, 0.85, 0.42 + (i % 3) * 0.08));
    this.ghosts.count = 0;
    this.ghosts.frustumCulled = false;
    this.scene.add(this.ghosts);
  }

  /** poses: [{x,y,f,yaw}] for every car still running in the replay. */
  drawGhosts(poses) {
    const n = Math.min(80, poses.length);
    for (let i = 0; i < n; i++) {
      const p = poses[i];
      this.q.setFromEuler(this.e.set(0, -p.yaw, 0));
      this.m.compose(this.v.set(p.x, p.y, -p.f), this.q, this.one.set(CAR_SCALE, CAR_SCALE, CAR_SCALE));
      this.ghosts.setMatrixAt(i, this.m);
    }
    this.one.set(1, 1, 1);
    this.ghosts.count = n;
    this.ghosts.instanceMatrix.needsUpdate = true;
  }

  snap() { this.fresh = true; }

  /** car: {x,y,f,yaw,v,u,mode,nx,nf}; sim: for the time, crumbling tiles and the ground below. */
  frame(sim, car, dt, { braking = false, shake = true, lift = 0 } = {}) {
    this.lift = lift;   // aim lower, so the car sits higher on screen
    const t = sim.t, o = this.tmp;
    for (const b of this.blocks) {
      const s = b.s;
      if (s.move) { offsetAt(s.move, t, o); b.mesh.position.set(b.home.x + o.x, b.home.y + o.y, b.home.z - o.f); }
      if (s.kind === 'crumble') {
        const at = sim.gone[s.id];
        const age = at === undefined ? -1 : t - at;
        const fallen = Math.max(0, age - s.delay);
        b.mesh.visible = fallen < 1.2;
        const jitter = age >= 0 && !fallen && shake ? 0.09 : 0;
        b.mesh.position.set(b.home.x + Math.sin(t * 90) * jitter, b.home.y - 14 * fallen * fallen + Math.cos(t * 77) * jitter, b.home.z);
      }
    }
    for (const { h, root, spin } of this.saws) {
      offsetAt(h.move, t, o);
      root.position.set(h.x + o.x, h.y + o.y, -(h.f + o.f));
      spin.rotation.z = -t * 14;
    }
    for (const { w, root } of this.sweepers) root.rotation.y = sweeperAngle(w, t);
    for (const { c, block, warn } of this.crushers) {
      const h = crusherHeight(c, t);
      block.position.y = c.y + h + c.size / 2;
      let u = (t / c.period + c.phase) % 1;
      if (u < 0) u += 1;
      warn.material.opacity = u > 0.3 && u < 0.56 ? (Math.floor(u * 40) % 2 ? 0.8 : 0.35) : 0.18;   // blinks before it drops
    }

    const car3 = this.car.group;
    const dead = car.mode === 'dead';
    car3.visible = !dead;
    car3.position.set(car.x, car.y, -car.f);
    car3.rotation.set(0, -car.yaw, 0);
    let roll = 0;
    if (car.mode === 'wall') {
      // tip onto the wall: the wheels point at it
      const right = car.nx * Math.cos(car.yaw) - car.nf * Math.sin(car.yaw);
      roll = right > 0 ? -1.05 : 1.05;
    }
    this.roll = (this.roll || 0) + (roll - (this.roll || 0)) * Math.min(1, dt * 14);
    this.car.animate({ dt, speed: car.v, steer: car.u, roll: this.roll - car.u * 0.06, pitch: car.mode === 'air' ? Math.max(-0.22, Math.min(0.22, car.vy * 0.016)) : 0, squash: 0, fins: false, braking });

    const ground = dead ? null : sim.groundBelow(car.x, car.f, car.y + 0.2, 0.3);
    this.shadow.visible = this.ring.visible = !!ground && car.mode !== 'wall';
    if (ground) {
      this.shadow.position.set(car.x, ground.y + 0.06, -car.f);
      this.ring.position.copy(this.shadow.position);
      this.ring.material.opacity = car.y - ground.y > 0.4 ? 0.85 : 0.2;
    }

    if (this.boom > 0) {
      this.boom -= dt;
      this.bits.forEach((b, i) => {
        b.v.y -= 30 * dt;
        b.p.addScaledVector(b.v, dt);
        this.q.setFromEuler(this.e.set(b.p.x * 2, b.p.y * 2, b.p.z));
        const k = Math.max(0, Math.min(1, this.boom * 2));
        this.m.compose(b.p, this.q, this.one.set(k, k, k));
        this.debris.setMatrixAt(i, this.m);
      });
      this.one.set(1, 1, 1);
      this.debris.instanceMatrix.needsUpdate = true;
      this.debris.visible = this.boom > 0;
    }

    this.aim(car, dt, shake);
    this.seeThrough(car);
    this.sun.position.set(car.x + 14, car.y + 40, -car.f + 16);
    this.sun.target.position.set(car.x, car.y, -car.f);
    this.sky.uniforms.time.value += dt;
  }

  aim(car, dt, shake) {
    const cam = this.camera, k = (tau) => (this.fresh ? 1 : 1 - Math.exp(-dt / tau));
    const falling = car.mode === 'dead' || car.y < (this.floorY ?? 0) - 2.5;
    if (this.fresh) { this.camYaw = car.yaw; this.floorY = car.y; this.cx = car.x; this.cf = car.f; this.cy = car.y; }
    if (car.mode === 'ground') this.floorY = car.y;
    let turn = Math.atan2(Math.sin(car.yaw - this.camYaw), Math.cos(car.yaw - this.camYaw));
    this.camYaw += turn * k(0.2);
    if (!falling) {
      this.cx += (car.x - this.cx) * k(0.05);
      this.cf += (car.f - this.cf) * k(0.05);
      this.cy += (car.y - this.cy) * k(0.16);
    }
    const aspect = cam.aspect, portrait = aspect < 1;
    const dist = 9.6 * this.zoom * (portrait ? 1.15 : 1), high = 5.6 * (0.4 + 0.6 * this.zoom) * (portrait ? 1.2 : 1);
    const sx = Math.sin(this.camYaw), sf = Math.cos(this.camYaw);
    cam.position.set(this.cx - sx * dist, this.cy + high, -(this.cf - sf * dist));
    cam.fov = Math.min(96, Math.max(58, (2 * Math.atan(Math.tan((40 * Math.PI) / 180) / aspect) * 180) / Math.PI));
    cam.updateProjectionMatrix();
    if (falling) cam.lookAt(car.x, car.y, -car.f);
    else cam.lookAt(this.cx + sx * 6, this.cy + 0.4 - (this.lift || 0), -(this.cf + sf * 6));
    this.fresh = false;
  }

  /** A wall between the camera and the car fades out. */
  seeThrough(car) {
    const cam = this.camera.position;
    for (const { s, mesh } of this.blocks) {
      if (s.kind !== 'wall') continue;
      let hides = false;
      // walk the line of sight from the camera to just short of the car
      for (let i = 0; i <= 14 && !hides; i++) {
        const k = i / 16;
        const x = cam.x + (car.x - cam.x) * k, y = cam.y + (car.y + 0.6 - cam.y) * k, f = -cam.z + (car.f + cam.z) * k;
        hides = x > s.x0 - 0.8 && x < s.x1 + 0.8 && f > s.f0 - 0.8 && f < s.f1 + 0.8 && y > s.y0 && y < s.y1 + 0.5;
      }
      for (const m of new Set(mesh.material)) {
        if (m === this.mats.under || m.transparent === hides) continue;
        m.transparent = hides; m.opacity = hides ? 0.3 : 1; m.depthWrite = !hides; m.needsUpdate = true;
      }
    }
  }

  render() {
    const c = this.camera;
    this.sky.mesh.position.set(0, 0, 0);
    c.aspect = this.view.width / this.view.height;
    this.view.post.render(this.scene, c, { blur: 0, inner: 0.2, streaks: 0, time: performance.now() / 1000, exposure: this.theme.exposure, saturation: 1.15, underwater: 0, fade: 1, aspect: c.aspect, grade: this.theme.grade });
  }

  stats() {
    const i = this.view.renderer.info.render;
    return { calls: i.calls, triangles: i.triangles };
  }
}
