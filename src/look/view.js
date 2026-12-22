// Ties the race to the picture.
import * as THREE from 'three';
import { TUNING, gravityFor, glideFor, speedsFor } from '../tuning.js';
import { toWorld, frameAt, segmentAt, deckHeight } from '../track.js';
import { buildRoad, makeRoadMaterials, rampLift } from './road.js';
import { buildScenery } from './scenery.js';
import { THEMES, makeSkyDome } from './sky.js';
import { buildCar } from './carModel.js';
import { shadowTexture } from './textures.js';
import { makeEffects } from './effects.js';
import { ChaseCamera } from './camera.js';
import { Post } from './post.js';

export const QUALITY = {
  low: { name: 'low', far: 520, pixelRatio: 1.25, samples: 2, glow: 0, shadow: 1024, puffs: 40, fancyWater: false, reflect: false, specks: 60 },
  medium: { name: 'medium', far: 800, pixelRatio: 1.75, samples: 4, glow: 0.25, shadow: 1024, puffs: 120, fancyWater: true, reflect: false, specks: 110 },
  high: { name: 'high', far: 1300, pixelRatio: 2, samples: 4, glow: 0.5, shadow: 2048, puffs: 250, fancyWater: true, reflect: true, specks: 160 },
};

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (a, b, dt, tau) => a + (b - a) * (1 - Math.exp(-dt / tau));

function disposeAll(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose?.();
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v && v.isTexture) v.dispose();
      m.dispose?.();
    }
  });
}

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.post = new Post(this.renderer);
    this.chase = new ChaseCamera();
    this.quality = QUALITY.medium;
    this.ratioScale = 1;
    this.retro = false;
    this.time = 0;
    this.paint = 0x1550d8;
    this.vehicle = 'coupe';
    this.scene = null;
    this.width = 1; this.height = 1;
    this.tmp = [0, 0, 0];
    this.f = {};
    this.v = new THREE.Vector3();
    this.m = new THREE.Matrix4();
  }

  setQuality(name, { ratioScale = 1, retro = this.retro } = {}) {
    this.quality = QUALITY[name] || QUALITY.medium;
    this.ratioScale = ratioScale;
    this.retro = retro;
    this.resize(this.width, this.height);
    if (this.sun && this.sun.shadow.mapSize.x !== this.quality.shadow) {
      this.sun.shadow.mapSize.set(this.quality.shadow, this.quality.shadow);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.effects?.speckCount(this.quality.specks);
  }

  resize(width, height) {
    this.width = width; this.height = height;
    const dpr = window.devicePixelRatio || 1;
    let ratio = Math.max(1, Math.min(dpr, this.quality.pixelRatio) * this.ratioScale);
    if (dpr < 1) ratio = dpr;
    if (this.retro) ratio = Math.min(0.5, 240 / Math.max(1, Math.min(width, height)));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.canvas.style.imageRendering = this.retro ? 'pixelated' : 'auto';
    this.chase.camera.aspect = width / height;
    this.chase.camera.updateProjectionMatrix();
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.pixelHeight = size.y;
    this.post.setSize(size.x, size.y, { samples: this.retro ? 0 : this.quality.samples, glowScale: this.retro ? 0 : this.quality.glow });
    this.reflection?.setSize(size.x >> 1, size.y >> 1);
  }

  load(track, assets = {}, stretches = null) {
    if (this.scene) { disposeAll(this.scene); this.environment?.dispose(); this.reflection?.dispose(); this.reflection = null; }
    const theme = track.theme, T = THEMES[theme];
    this.track = track;
    this.theme = T;
    const scene = (this.scene = new THREE.Scene());
    scene.fog = new THREE.FogExp2(T.fog, T.fogDensity);

    const pano = theme === 'sky' ? assets['sky-clouds'] : theme === 'ocean' ? assets['ocean-horizon'] : null;
    this.sky = makeSkyDome(theme, pano || null);
    scene.add(this.sky.mesh);
    // light the whole level from its own sky, so paint and water reflect what is really there
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envSky = makeSkyDome(theme, pano || null);
    envScene.add(envSky.mesh);
    if (theme === 'space') {
      const glow = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.MeshBasicMaterial({ color: 0x1c5cc8 }));
      glow.position.set(0, -95, -30);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(60, 26), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fc4ff).multiplyScalar(1.6), side: THREE.DoubleSide }));
      panel.position.set(-55, 30, 30);
      panel.lookAt(0, 0, 0);
      envScene.add(glow, panel);
    }
    this.environment = pmrem.fromScene(envScene, 0.015, 0.1, 400);
    pmrem.dispose();
    disposeAll(envScene);
    scene.environment = this.environment.texture;
    scene.environmentIntensity = T.envBoost;

    this.sun = new THREE.DirectionalLight(T.sunTint, T.sunLight);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.quality.shadow, this.quality.shadow);
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 220 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sunDir = T.sunDir.clone();
    // a low sun still needs to reach the road, so lift it for shadow purposes
    if (this.sunDir.y < 0.34) { this.sunDir.y = 0.34; this.sunDir.normalize(); }
    scene.add(this.sun, this.sun.target);
    scene.add(new THREE.HemisphereLight(T.fill, T.hemiGround, theme === 'space' ? 0.7 : 0.55));
    const back = new THREE.DirectionalLight(T.fill, theme === 'sky' ? 1.0 : 0.6);
    back.position.set(-0.3, 0.5, 1);
    scene.add(back);

    this.mats = makeRoadMaterials(theme);
    const painted = assets[`road-${theme}`];
    if (painted) {
      // a square picture covers the full road width, so it repeats half as often along the road
      painted.repeat.set(1, 0.5);
      this.mats.top.map.dispose(); this.mats.top.map = painted; this.mats.top.normalScale.set(0.3, 0.3);
    }
    if (track.endless) this.loadStretches(stretches, assets);
    else {
      this.kit = null;
      this.road = buildRoad(track, this.mats);
      scene.add(this.road.root);
      this.scenery = buildScenery(track, this.quality, assets);
      scene.add(this.scenery.group);
    }

    this.car = buildCar(this.paint, { kind: this.vehicle });
    this.ghost = buildCar(0xffffff, { ghost: true, kind: this.vehicle });
    this.ghost.group.visible = false;
    scene.add(this.car.group, this.ghost.group);

    // one crisp shadow straight under the car, drawn at road height even over a gap
    const shade = shadowTexture();
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 5.3).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: shade, color: 0x000000, transparent: true, opacity: 0.68, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.66, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(theme === 'space' ? 0x58d8ff : 0xffffff).multiplyScalar(theme === 'space' ? 1.6 : 1), transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
    this.halo.scale.set(0.85, 1, 1.3);
    this.shadow.renderOrder = 3; this.halo.renderOrder = 3;
    this.fitShadow();
    scene.add(this.shadow, this.halo);

    // where the car will come down in a flight
    this.marker = new THREE.Group();
    this.markerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.marker.add(new THREE.Mesh(new THREE.RingGeometry(2.1, 2.8, 48).rotateX(-Math.PI / 2), this.markerMat));
    this.marker.add(new THREE.Mesh(new THREE.CircleGeometry(0.9, 32).rotateX(-Math.PI / 2), this.markerMat));
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    this.markerBeam = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 9, 32, 1, true).translate(0, 4.5, 0), beamMat);
    this.marker.add(this.markerBeam);
    this.marker.visible = false;
    scene.add(this.marker);

    this.effects = makeEffects(scene, theme);
    this.cullList = this.kit ? [] : this.farThings([...this.road.root.children, ...this.scenery.group.children]);
    // the posts' shadows are the first thing a weaker phone can do without
    if (this.quality.name === 'low') for (const road of this.kit ? this.kit.map((k) => k.road) : [this.road]) road.root.traverse((o) => { if (o.isInstancedMesh) o.castShadow = false; });
    this.effects.speckCount(this.quality.specks);

    if (theme === 'ocean' && this.quality.reflect) this.makeReflection();
    this.reset();
    this.renderer.compile(scene, this.chase.camera);
  }

  /** Endless road: every stretch is built once, hidden, then moved into place when its turn comes. */
  loadStretches(stretches, assets) {
    const scene = this.scene;
    const far = buildScenery(stretches[0], this.quality, assets, { part: 'global' });
    scene.add(far.group);
    this.kit = stretches.map((T, i) => {
      const road = buildRoad(T, this.mats, { leg: i ? 'middle' : 'start' });
      const near = buildScenery(T, this.quality, assets, { part: 'local', seed: i + 1, landmark: i % 3 === 1 });
      const root = new THREE.Group();
      root.add(road.root, near.group);
      scene.add(root);
      return { road, near, root };
    });
    this.road = { root: null, startArch: this.kit[0].road.startArch, movers: [], gates: [], rings: [], animated: this.kit.flatMap((k) => k.road.animated) };
    scene.updateMatrixWorld(true);
    for (const k of this.kit) {
      k.cull = this.farThings([...k.road.root.children, ...k.near.group.children], k.road);
      k.root.visible = false;
    }
    this.live = [];
    this.placed = 0;
    this.scenery = { group: far.group, update: (t, camera) => { far.update(t, camera); for (const l of this.live) l.kit.near.update(t, camera); } };
  }

  /** A new run on the same tracks: a fresh endless road, or the same road from the start. */
  useTrack(track) {
    if (this.track === track) return;
    this.track = track;
    this.reset();
  }

  clearStretches() {
    for (const l of this.live) l.kit.root.visible = false;
    this.live = [];
    this.placed = 0;
    this.road.rings.length = 0;
    this.road.movers = [];
  }

  /** Takes away stretches left behind and puts out the ones coming up. */
  syncStretches(s) {
    const track = this.track, legs = track.legs;
    let changed = false;
    this.live = this.live.filter((l) => {
      if (l.leg.s1 >= s - 260) return true;
      l.kit.root.visible = false;
      l.kit.road.rings.forEach((_, k) => delete this.road.rings[l.leg.flights + k]);
      changed = true;
      return false;
    });
    while (this.placed < legs.length && legs[this.placed].s0 < s + 1100) {
      const leg = legs[this.placed++];
      if (leg.s1 < s - 260) continue;
      const kit = this.kit[leg.index];
      kit.root.position.set(...leg.at);
      kit.root.visible = true;
      kit.road.rings.forEach((list, k) => {
        this.road.rings[leg.flights + k] = list;
        for (const r of list) { r.visible = true; r.scale.setScalar(1); r.material.opacity = 1; }
      });
      this.live.push({ leg, kit });
      changed = true;
    }
    if (changed) {
      this.road.movers = this.live.flatMap(({ leg, kit }) => kit.road.movers.map((m) => ({ group: m.group, seg: track.segments.find((q) => q.platform === m.seg.platform + leg.platform) })));
    }
  }

  cullStretches(eye) {
    const at = new THREE.Vector3();
    for (const { leg, kit } of this.live) {
      for (const { obj, sphere } of kit.cull) obj.visible = at.copy(sphere.center).add(kit.root.position).distanceTo(eye) - sphere.radius < this.quality.far;
    }
  }

  /** High quality only: a second, small render of what stands above the sea. */
  makeReflection() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.reflection = new THREE.WebGLRenderTarget(size.x >> 1, size.y >> 1, { type: this.post.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType });
    let water = null;
    this.scenery.group.traverse((o) => { if (o.material?.uniforms?.sea) water = o; });
    this.water = water;
    if (water) { water.material.uniforms.mirror.value = this.reflection.texture; water.material.uniforms.useMirror.value = 1; }
    this.mirrorCam = new THREE.PerspectiveCamera();
  }

  drawReflection() {
    const sea = this.track.level.seaLevel, cam = this.chase.camera;
    if (!this.reflection || !this.water || cam.position.y < sea + 0.5) return;
    const m = this.mirrorCam;
    m.fov = cam.fov; m.aspect = cam.aspect; m.near = cam.near; m.far = 900;
    m.position.copy(cam.position); m.position.y = 2 * sea - cam.position.y;
    cam.getWorldDirection(this.v); this.v.y *= -1;
    m.up.set(0, 1, 0).applyQuaternion(cam.quaternion); m.up.y *= -1;
    m.lookAt(this.v.add(m.position));
    m.updateProjectionMatrix();
    const r = this.renderer, hidden = [this.water, this.sky.mesh, this.shadow, this.halo, this.marker];
    const was = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    const clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -sea)];
    r.setRenderTarget(this.reflection);
    r.clear();
    r.render(this.scene, m);
    r.clippingPlanes = [];
    r.setClearColor(clear, alpha);
    hidden.forEach((o, i) => { o.visible = was[i]; });
  }

  setPaint(hex) { this.paint = hex; this.car?.setPaint(hex); }

  /** Swaps the ride in the level that is already on screen. */
  setVehicle(kind) {
    this.vehicle = kind;
    if (!this.car) return;
    const old = [this.car, this.ghost], seen = this.ghost.group.visible;
    this.car = buildCar(this.paint, { kind });
    this.ghost = buildCar(0xffffff, { ghost: true, kind });
    this.ghost.group.visible = seen;
    for (const [i, next] of [this.car, this.ghost].entries()) {
      next.group.position.copy(old[i].group.position);
      next.group.quaternion.copy(old[i].group.quaternion);
      this.scene.add(next.group);
      this.scene.remove(old[i].group);
      old[i].dispose();
    }
    this.car.group.updateMatrixWorld(true);
    this.fitShadow();
  }

  /** The shadow under the car is as wide and long as the ride. */
  fitShadow() {
    const [w, l] = this.car.spec.shadow;
    this.shadow.scale.set(w, 1, l);
    this.halo.scale.set(0.85 * w, 1, 1.3 * l);
  }

  reset() {
    this.chase.reset();
    this.effects?.clear();
    this.yaw = 0; this.squash = 0; this.squashV = 0; this.splashed = false;
    this.ringFade = new Map();
    if (this.kit) this.clearStretches();
    this.road.rings.forEach((list) => { for (const r of list) { r.visible = true; r.scale.setScalar(1); r.material.opacity = 1; } });
    for (const g of this.road.gates) g.mat.color.setHex(0x8894a8);
  }

  carPoint(x, y, z, out = new THREE.Vector3()) { return out.set(x, y, z).applyMatrix4(this.car.group.matrixWorld); }

  event(ev, run) {
    const c = run.car, fx = this.effects;
    const at = this.carPoint(0, 0.4, 0);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.car.group.quaternion);
    if (ev.type === 'land') {
      this.chase.land(ev.impact);
      this.squashV += Math.min(9, ev.impact * 0.42);
      fx.dust(at, Math.min(1.6, ev.impact / 14));
    } else if (ev.type === 'boost') {
      fx.cubes(this.carPoint(0, 0.5, -6), fwd, [0xff8a12, 0xffd23f, 0xffffff], 46, c.v * 0.55, 0.42);
    } else if (ev.type === 'jump' || ev.type === 'hop') {
      fx.dust(at, 0.35);
    } else if (ev.type === 'checkpoint') {
      const g = this.road.gates[ev.n];
      if (g) g.mat.color.setHex(0x3dffb0).multiplyScalar(2);
    } else if (ev.type === 'ring') {
      const mesh = this.road.rings[ev.flight - 1]?.[ev.ring];
      if (mesh) {
        this.ringFade.set(mesh, 0);
        fx.burst(mesh.getWorldPosition(new THREE.Vector3()), 0xffc12e, 46, 18);
      }
    } else if (ev.type === 'launch') {
      fx.burst(at, this.track.theme === 'space' ? 0x58c8ff : 0xffffff, 40, 16);
    } else if (ev.type === 'perfect' || ev.type === 'driftBoost') {
      fx.burst(at, ev.type === 'perfect' ? 0xffd23f : 0x3fc8ff, 36, 13);
    } else if (ev.type === 'finish') {
      fx.cubes(this.carPoint(0, 1, -10), fwd, [0xffd23f, 0x18f0c0, 0x3f8cff, 0xffffff, 0xff6ad5], 130, c.v * 0.6, 0.75);
    } else if (ev.type === 'fall') {
      this.splashed = false;
      if (this.track.theme === 'sky') fx.dust(at, 1.6);
    } else if (ev.type === 'respawn') {
      this.chase.reset();
      for (const t of fx.skids) t.clear();
      for (const t of fx.vapour) t.clear();
      const fl = run.track.flights.filter((f) => f.launch > c.s);
      for (const f of fl) for (const r of this.road.rings[f.index - 1] || []) { r.visible = true; r.scale.setScalar(1); r.material.opacity = 1; this.ringFade.delete(r); }
    }
  }

  /** Solid things that can be left out when they are far off in the haze. */
  farThings(things, road = this.road) {
    const list = [], box = new THREE.Box3(), skip = new Set([road.startArch, ...road.rings.flat()]);
    this.scene.updateMatrixWorld(true);
    for (const obj of things) {
      if (skip.has(obj)) continue;
      let custom = false;
      obj.traverse((o) => { if (o.material?.isShaderMaterial || o.geometry?.isInstancedBufferGeometry) custom = true; });
      if (custom) continue;
      box.setFromObject(obj);
      if (box.isEmpty()) continue;
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      if (sphere.radius < 350) list.push({ obj, sphere });
    }
    return list;
  }

  predictLanding(car, held) {
    const fl = car.flight, track = this.track;
    let z = car.z, vz = car.vz, s = car.s, x = car.x;
    const g = held ? glideFor(track.theme) : gravityFor(track.theme);
    for (let i = 0; i < 600; i++) {
      const dt = 1 / 60;
      z += vz * dt - 0.5 * g * dt * dt; vz -= g * dt; s += car.v * dt;
      x = Math.min(fl.off + speedsFor(track.pace).flightHalf, Math.max(fl.off - speedsFor(track.pace).flightHalf, x + car.lat * dt));
      if (z <= fl.e && vz < 0) break;
    }
    const good = s >= fl.land0 - TUNING.edgeForgive && s <= fl.land1 && Math.abs(x - fl.off) <= 8.6;
    return { s, x, good };
  }

  /** run: the race, alpha: how far between physics steps, dt: seconds since the last frame */
  frame(run, alpha, dt, { ghost = null, reducedMotion = false, idle = false } = {}) {
    const track = this.track, a = run.prev, b = run.car;
    this.time += dt;
    const car = { ...b, s: lerp(a.s, b.s, alpha), x: lerp(a.x, b.x, alpha), z: lerp(a.z, b.z, alpha), deck: lerp(a.deck, b.deck, alpha), u: lerp(a.u, b.u, alpha) };

    if (this.kit) this.syncStretches(car.s);
    for (const m of this.road.movers) m.group.position.y = deckHeight(m.seg, run.t, run.settled.get(m.seg.platform)) - m.seg.e;
    if (this.road.startArch) this.road.startArch.visible = !idle;
    const eye = this.chase.camera.position;
    for (const { obj, sphere } of this.cullList) obj.visible = sphere.center.distanceTo(eye) - sphere.radius < this.quality.far;
    if (this.kit) this.cullStretches(eye);
    for (const t of this.road.animated) t.tex.offset.y = -((this.time * t.speed) % 1);

    // car pose
    const air = car.mode === 'air' || car.mode === 'flight';
    let yaw = Math.atan2(car.lat, Math.max(12, car.v)) * 0.85 + (car.drifting ? Math.sign(car.u) * 0.34 : 0);
    if (air && car.vz < 0 && (car.z - car.deck) / Math.max(2, -car.vz) < 0.15) yaw = 0;
    this.yaw = ease(this.yaw, yaw, dt, 0.035);
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(1 / 120, left);
      this.squashV += (-this.squash * 210 - this.squashV * 17) * h;
      this.squash += this.squashV * h;
    }
    let lift = rampLift(track, car.s);
    if (car.mode === 'flight') lift = 1.5 * Math.max(0, 1 - car.flightT / 0.5);
    frameAt(track, car.s, this.f);
    const f = this.f;
    toWorld(track, car.s, car.x, car.z + lift + 0.02, this.tmp);
    const root = this.car.group;
    root.position.set(...this.tmp);
    this.m.makeBasis(this.v.set(...f.r), new THREE.Vector3(...f.u), new THREE.Vector3(...f.t).negate());
    root.quaternion.setFromRotationMatrix(this.m).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this.yaw));
    const falling = car.mode === 'fall';
    let pitch = air ? Math.max(-0.22, Math.min(0.3, car.vz * 0.022)) : lift > 0.05 ? 0.17 * (lift / 1.5) : 0;
    let roll = air ? -car.u * (25 * Math.PI / 180) : car.u * 0.055;
    if (falling) { pitch = -car.fallT * 1.9; roll = car.fallT * 2.3; }
    const squash = Math.max(-0.4, Math.min(1, this.squash));
    this.car.animate({ dt, speed: idle ? 0 : car.v, steer: car.u, roll, pitch, squash, fins: car.mode === 'flight', braking: car.drifting });
    root.updateMatrixWorld(true);

    // shadow
    const deckY = car.deck + (car.mode === 'flight' ? 0 : rampLift(track, car.s)) + 0.045;
    toWorld(track, car.s, car.x, deckY, this.tmp);
    this.shadow.position.set(...this.tmp);
    this.shadow.quaternion.copy(root.quaternion);
    const rise = Math.max(0, car.z - car.deck);
    this.shadow.material.opacity = 0.72 - Math.min(0.3, rise * 0.014);
    this.shadow.visible = !falling;
    this.halo.position.copy(this.shadow.position);
    this.halo.quaternion.copy(this.shadow.quaternion);
    this.halo.visible = !falling && (rise > 0.3 || track.theme === 'space') && (track.theme === 'space' || !segmentAt(track, car.s) || car.mode === 'flight');

    // landing marker
    this.marker.visible = car.mode === 'flight';
    if (this.marker.visible) {
      const p = this.predictLanding(car, b.gliding);
      toWorld(track, p.s, p.x, car.flight.e + 0.12, this.tmp);
      this.marker.position.set(...this.tmp);
      this.markerMat.color.setHex(p.good ? 0x22ffc4 : 0xff4438).multiplyScalar(1.9);
      this.markerBeam.material.color.setHex(p.good ? 0x22ffc4 : 0xff4438);
      // grow with distance so it can be read from the launch
      const far = Math.max(1, Math.min(2.2, (p.s - car.s) / 45));
      const pulse = far * (1 + Math.sin(this.time * 9) * 0.08);
      this.marker.scale.set(pulse, 1, pulse);
    }

    // light and shadow follow the car
    this.sun.target.position.copy(root.position);
    this.sun.position.copy(root.position).addScaledVector(this.sunDir, 90);

    this.chase.update(track, car, dt, { reducedMotion });
    const cam = this.chase.camera;
    if (idle) {
      // the title screen: a slow sway around the parked car
      const k = Math.sin(this.time * 0.22);
      const c = Math.cos(k * 0.5), s = Math.sin(k * 0.5) ;
      const back = new THREE.Vector3(...f.t).multiplyScalar(-8.2 * c).addScaledVector(new THREE.Vector3(...f.r), 8.2 * s + 1.2);
      cam.position.copy(root.position).add(back).addScaledVector(new THREE.Vector3(...f.u), 2.7);
      cam.up.set(...f.u);
      cam.fov = cam.aspect < 1 ? 70 : 46;
      cam.updateProjectionMatrix();
      cam.lookAt(this.v.copy(root.position).addScaledVector(new THREE.Vector3(...f.u), 0.9));
    }
    this.sky.uniforms.time.value = this.time;
    this.scenery.update(this.time, cam);

    this.particles(run, car, dt);
    for (const [mesh, t] of this.ringFade) {
      const n = t + dt * 3;
      this.ringFade.set(mesh, n);
      mesh.scale.setScalar(1 + n * 0.6);
      mesh.material.opacity = Math.max(0, 1 - n);
      if (n >= 1) { mesh.visible = false; this.ringFade.delete(mesh); }
    }
    this.road.rings.forEach((list) => { for (const r of list) if (r.visible) r.rotateZ(dt * 0.5); });

    // ghost of your best run
    const g = ghost;
    this.ghost.group.visible = !!g;
    if (g) {
      frameAt(track, g.s, this.f);
      toWorld(track, g.s, g.x, g.z + rampLift(track, g.s), this.tmp);
      this.ghost.group.position.set(...this.tmp);
      this.m.makeBasis(this.v.set(...this.f.r), new THREE.Vector3(...this.f.u), new THREE.Vector3(...this.f.t).negate());
      this.ghost.group.quaternion.setFromRotationMatrix(this.m);
      this.ghost.group.visible = this.ghost.group.position.distanceTo(root.position) > 2.5;
      this.ghost.animate({ dt, speed: 40, steer: 0, roll: 0, pitch: 0, squash: 0, fins: false });
    }
  }

  particles(run, car, dt) {
    const fx = this.effects, theme = this.track.theme;
    const cam = this.chase.camera;
    const q = this.car.group.quaternion;
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const fwd = back.clone().negate();
    const grounded = car.mode === 'ground';
    const drift = car.drifting && grounded;
    const { skid, fin, flame } = this.car.spec;
    [-1, 1].forEach((side, i) => {
      const wheel = this.carPoint(side * skid.x, 0.06, skid.z);
      if (drift && dt > 0) for (let k = 0; k < 2; k++) fx.fire(wheel, back, car.driftT >= TUNING.driftHold);
      fx.skids[i].push(wheel, right, drift);
      fx.vapour[i].push(this.carPoint(side * (fin.x + 1.39), fin.y, fin.z + 0.7), right, car.mode === 'flight');
    });
    if (car.boostT > 0 && car.mode !== 'fall' && dt > 0) for (const x of flame.xs) for (let k = 0; k < 2; k++) fx.flame(this.carPoint(x, flame.y, flame.z), back, car.v);
    if (theme === 'ocean') {
      const sea = this.track.level.seaLevel;
      const y = this.car.group.position.y;
      if (car.mode === 'flight' && y - sea < 9 && dt > 0) for (let k = 0; k < 3; k++) fx.spray(this.v.set(this.car.group.position.x, sea + 1.6, this.car.group.position.z), fwd, car.v);
      const under = cam.position.y < sea;
      // break the surface with a splash, both on the dive and on a fall
      if (this.wasY !== undefined && (this.wasY - sea) * (y - sea) < 0 && Math.abs(this.wasY - y) < 6) fx.splash(new THREE.Vector3(this.car.group.position.x, sea + 0.2, this.car.group.position.z), 90);
      this.wasY = y;
      this.underwater = under ? 1 : 0;
    } else this.underwater = 0;
    const carVel = fwd.multiplyScalar(car.v);
    fx.update(dt, cam, this.pixelHeight, carVel);
    this.current = car;
  }

  render({ reducedMotion = false, fade = 1 } = {}) {
    const car = this.current || {};
    const flying = car.mode === 'flight';
    const boosting = car.boostT > 0 && !flying;
    const calm = reducedMotion || car.mode === 'fall' || this.idle;
    const turbo = this.track.pace > 1;
    this.blur = ease(this.blur || 0, calm ? 0 : boosting ? 1 : flying ? 0.75 : turbo ? 0.45 : 0, 1 / 60, 0.12);
    this.streak = ease(this.streak || 0, calm ? 0 : boosting ? 1 : turbo ? 0.35 : 0, 1 / 60, 0.1);
    if (this.quality.reflect) this.drawReflection();
    const cam = this.chase.camera;
    this.post.render(this.scene, cam, {
      blur: this.blur, inner: flying ? 0.15 : 0.2, streaks: this.streak, time: this.time, exposure: this.theme.exposure,
      grade: this.theme.grade, saturation: this.theme.saturation, underwater: this.underwater || 0, fade, aspect: cam.aspect,
    });
  }

  stats() { return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles }; }
}
