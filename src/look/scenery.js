// Everything around the road: balloons and turbines, lighthouse and ship, planet, station and rocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frameAt, flightPath } from '../track.js';
import { rng, fbm, puffTexture } from './textures.js';
import { THEMES, makeCloudSea, makeWater, makePuffs } from './sky.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/** World point beside the road. */
function beside(track, s, x, y) {
  const f = frameAt(track, s);
  return new THREE.Vector3(f.p[0] + f.r[0] * x, f.p[1] + y, f.p[2] + f.r[2] * x);
}
/** True when nothing of the road comes within `clear` metres (seen from above). */
function clearOfRoad(track, p, clear) {
  const a = track.samples;
  for (let i = 0; i < a.length; i += 6) {
    const dx = a[i].p[0] - p.x, dz = a[i].p[2] - p.z;
    if (dx * dx + dz * dz < clear * clear) return false;
  }
  return true;
}
function place(track, r, count, fn) {
  let made = 0;
  for (let tries = 0; tries < count * 12 && made < count; tries++) if (fn(r, made)) made++;
}
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
function coloured(geo, pick) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3(), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); k.set(pick(v)); c.set([k.r, k.g, k.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

function balloon(hexA, hexB) {
  const profile = [[0.9, 0], [2.6, 1.4], [5.2, 4.2], [6.4, 7.4], [5.9, 10.2], [3.9, 12.4], [1.6, 13.5], [0.01, 13.8]].map(([x, y]) => new THREE.Vector2(x, y));
  const env = coloured(new THREE.LatheGeometry(profile, 48).toNonIndexed(), (v) => (Math.floor((Math.atan2(v.z, v.x) / Math.PI + 1) * 8) % 2 ? hexA : hexB));
  env.computeVertexNormals();
  const basket = coloured(new THREE.BoxGeometry(1.9, 1.4, 1.9).toNonIndexed(), () => 0x7a4a2a);
  basket.translate(0, -3.2, 0);
  const ropes = [];
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
    const g = coloured(new THREE.CylinderGeometry(0.04, 0.04, 2.7, 5).toNonIndexed(), () => 0x54402e);
    g.translate(x, -1.3, z);
    ropes.push(g);
  }
  const mesh = new THREE.Mesh(mergeGeometries([env, basket, ...ropes]), std(0xffffff, { vertexColors: true, roughness: 0.55 }));
  return mesh;
}

function turbine() {
  const g = new THREE.Group();
  const white = std(0xf3efe8, { roughness: 0.4, metalness: 0.2 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.1, 78, 14), white);
  tower.position.y = -39;
  const nacelle = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 2.6, 6, 14).rotateX(Math.PI / 2), white);
  const rotor = new THREE.Group();
  const blade = new THREE.Shape();
  blade.moveTo(-0.5, 1); blade.quadraticCurveTo(-1.9, 6, -0.25, 24); blade.quadraticCurveTo(0.5, 10, 0.55, 1); blade.closePath();
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.18, bevelEnabled: false });
  const blades = [0, 1, 2].map((i) => bg.clone().rotateZ((i * Math.PI * 2) / 3));
  blades.push(new THREE.SphereGeometry(1.1, 16, 12).toNonIndexed());
  rotor.add(new THREE.Mesh(mergeGeometries(blades), white));
  rotor.position.z = 2.9;
  g.add(tower, nacelle, rotor);
  return { group: g, rotor };
}

function lighthouse() {
  const g = new THREE.Group();
  const tower = coloured(new THREE.CylinderGeometry(3, 4.6, 30, 24, 10).toNonIndexed(), (v) => (Math.floor((v.y + 15) / 6) % 2 ? 0x1f4f7a : 0xf4efe4));
  const t = new THREE.Mesh(tower, std(0xffffff, { vertexColors: true }));
  t.position.y = 17;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 0.8, 24), std(0x263544, { metalness: 0.5 }));
  deck.position.y = 32.4;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 3.4, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe4a0).multiplyScalar(2.4) }));
  lamp.position.y = 34.5;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.6, 16), std(0x1f4f7a));
  roof.position.y = 37.5;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(5, 70, 20, 1, true).rotateZ(Math.PI / 2).translate(35, 0, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = 34.5;
  g.add(t, deck, lamp, roof, beam);
  return { group: g, beam };
}

function rockGeometry(seed, detail = 3) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const n = fbm(seed, 3, 4);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.62 + 0.75 * n((v.x + v.z * 0.6) * 0.37 + 0.5, (v.y - v.z * 0.4) * 0.37 + 0.5);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A container ship laid under the last Ocean flight and the finishing straight. */
function ship(track, fl, seaLevel, plain) {
  const g = new THREE.Group();
  const s0 = fl.launch + 34, s1 = track.length + 34;
  const f = frameAt(track, fl.launch);
  const origin = V(f.p), fwd = V(f.t).setY(0).normalize(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  const at = (s, x, y) => origin.clone().addScaledVector(fwd, s - fl.launch).addScaledVector(right, fl.off + x).setY(y);
  const basis = new THREE.Matrix4().makeBasis(right, new THREE.Vector3(0, 1, 0), fwd.clone().negate());
  const L = s1 - s0;
  const outline = new THREE.Shape();
  outline.moveTo(-17, 0); outline.lineTo(17, 0); outline.lineTo(17, L - 46); outline.quadraticCurveTo(16, L - 14, 0, L); outline.quadraticCurveTo(-16, L - 14, -17, L - 46); outline.closePath();
  const deckY = f.p[1] + fl.e - 6.4;
  const hull = (from, to, colour) => {
    const geo = new THREE.ExtrudeGeometry(outline, { depth: to - from, bevelEnabled: false, curveSegments: 16 });
    geo.rotateX(-Math.PI / 2);        // outline length now runs along -z, depth along +y
    const mesh = new THREE.Mesh(geo, std(colour, { roughness: 0.55, metalness: 0.3 }));
    mesh.applyMatrix4(basis);
    mesh.position.copy(at(s0, 0, from));
    g.add(mesh);
  };
  hull(seaLevel - 3, seaLevel + 0.6, 0x7a2b22);
  hull(seaLevel + 0.6, deckY, 0x16324f);
  // containers, stacked no higher than the road allows
  const colours = [0xd9622b, 0x1f7a8c, 0xe0b23a, 0x3b5b92, 0x8a3b4a, 0x4f8a5b, 0xc9c5bb];
  const r = rng(77);
  const list = [];
  const top = f.p[1] + fl.e - 2.25;
  for (let s = s0 + 8; s < s1 - 60; s += 13) {
    for (let x = -13.2; x <= 13.3; x += 3.3) {
      const under = Math.abs(x) < 9.5;
      const tiers = Math.max(1, Math.floor((top - deckY) / 2.6 - (under ? 0 : r() * 1.4) + (under ? 0 : 1)));
      for (let t = 0; t < tiers; t++) if (r() > 0.04) list.push([s, x, deckY + 1.3 + t * 2.6, colours[Math.floor(r() * colours.length)]]);
    }
  }
  const rib = [new THREE.BoxGeometry(3.05, 2.5, 12.2)];
  for (let z = -5.4; !plain && z <= 5.5; z += 1.2) for (const x of [-1.55, 1.55]) rib.push(new THREE.BoxGeometry(0.08, 2.2, 0.35).translate(x, 0, z));
  const boxes = new THREE.InstancedMesh(mergeGeometries(rib), std(0xffffff, { roughness: 0.6, metalness: 0.2 }), list.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  list.forEach(([s, x, y, hex], i) => { m.copy(basis).setPosition(at(s, x, y)); boxes.setMatrixAt(i, m); boxes.setColorAt(i, c.set(hex)); });
  boxes.computeBoundingSphere();
  g.add(boxes);
  // bridge tower to one side of the finish
  const white = std(0xe8ece9, { roughness: 0.5 });
  const tower = new THREE.Mesh(mergeGeometries([
    new THREE.BoxGeometry(9, 20, 11).translate(0, 10, 0), new THREE.BoxGeometry(12, 3, 12).translate(0, 21.4, 0),
    new THREE.CylinderGeometry(1.6, 2, 7, 14).translate(0, 26, 1),
  ]), white);
  tower.applyMatrix4(basis);
  tower.position.copy(at(track.finishS + 6, -12.5, deckY));
  const windows = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.9, 12.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fe8ff).multiplyScalar(1.3) }));
  windows.applyMatrix4(basis);
  windows.position.copy(at(track.finishS + 6, -12.5, deckY + 22));
  g.add(tower, windows);
  return g;
}

function planet(texture) {
  const g = new THREE.Group();
  const n = fbm(31, 5, 6), cl = fbm(57, 7, 6), w = 768, h = 384;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const lat = (y / h - 0.5) * Math.PI;
    for (let x = 0; x < w; x++) {
      const lon = (x / w) * Math.PI * 2;
      const px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon);
      // three flat slices of noise blended by direction, so there is no seam
      const wx = px * px, wy = py * py, wz = pz * pz;
      const sample = (fn, k) => fn(py * k + 0.3, pz * k + 0.1) * wx + fn(px * k + 0.7, pz * k + 0.4) * wy + fn(px * k + 0.2, py * k + 0.9) * wz;
      const land = sample(n, 0.62), cloud = sample(cl, 0.9);
      img.data.set([Math.max(0, Math.min(255, (land - 0.54) * 1800)), Math.max(0, Math.min(255, (cloud - 0.49) * 900)), land * 255, 255], (y * w + x) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  const sunDir = THEMES.space.sunDir;
  const uniforms = { map: { value: map }, sunDir: { value: sunDir }, time: { value: 0 } };
  const R = 620;
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 72), new THREE.ShaderMaterial({
    uniforms, fog: false,
    vertexShader: `varying vec3 vN, vW; varying vec2 vUv; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sunDir; uniform float time; varying vec3 vN, vW; varying vec2 vUv;
      void main(){
        vec3 n=normalize(vN), v=normalize(cameraPosition-vW);
        vec4 t=texture2D(map, vUv); float cl=texture2D(map, vUv+vec2(time*.0016,0.)).g;
        vec3 sea=mix(vec3(.006,.05,.17), vec3(.015,.16,.33), t.b);
        vec3 land=mix(vec3(.04,.13,.07), vec3(.24,.19,.1), smoothstep(.55,.75,t.b));
        vec3 c=mix(sea, land, t.r);
        float d=dot(n, sunDir);
        c += vec3(.55,.62,.7)*pow(max(dot(reflect(-sunDir,n),v),0.),24.)*(1.-t.r)*.6;
        c=mix(c, vec3(.78,.82,.88), cl*.9);
        vec3 lit=c*smoothstep(-.12,.55,d)*1.15;
        float city=step(.985, fract(sin(dot(floor(vUv*vec2(900.,450.)), vec2(12.99,78.23)))*43758.5))*t.r*(1.-cl);
        lit += vec3(1.,.7,.35)*city*smoothstep(.05,-.2,d)*1.4;
        float rim=pow(1.-max(dot(n,v),0.), 2.6);
        lit += vec3(.12,.42,1.)*rim*smoothstep(-.3,.5,d)*1.5 + vec3(.004,.012,.035);
        gl_FragColor=vec4(lit,1.);
      }`,
  }));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 96, 64), new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sunDir } }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec3 vN, vW; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 sunDir; varying vec3 vN, vW; void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW);
      float k=clamp(-dot(n,v)/.31, 0., 1.); gl_FragColor=vec4(vec3(.15,.48,1.)*k*k*1.3*smoothstep(-.35,.45,dot(n,sunDir)), 1.); }`,
  }));
  g.add(globe, halo);
  if (texture) {
    // an optional painted planet replaces the built one
    globe.visible = halo.visible = false;
    const card = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, fog: false, depthWrite: false }));
    card.scale.set(R * 2, R * 2, 1);
    g.add(card);
  }
  return { group: g, uniforms };
}

function station(track, fl) {
  const g = new THREE.Group();
  const hull = std(0x9aa6c0, { metalness: 0.85, roughness: 0.3 }), dark = std(0x222a40, { metalness: 0.6, roughness: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x58c8ff).multiplyScalar(2.3) });
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc870).multiplyScalar(1.8) });
  const spinners = [];
  const path = flightPath(track.theme, fl.idealHold, fl.speed);
  for (const [frac, R] of [[0.42, 27], [0.62, 31]]) {
    const q = path[Math.floor(path.length * frac)];
    const s = fl.launch + q.d;
    const f = frameAt(track, s);
    const holder = new THREE.Group();
    holder.position.copy(beside(track, s, fl.off, fl.e + q.h * 0.55));
    holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(f.r), V(f.u), V(f.t).negate()));
    const spin = new THREE.Group();
    spin.add(new THREE.Mesh(new THREE.TorusGeometry(R, 1.7, 14, 96), hull));
    spin.add(new THREE.Mesh(new THREE.TorusGeometry(R - 1.75, 0.16, 8, 128), glow));
    const mods = [], lights = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const m = new THREE.BoxGeometry(4.2, 3.6, 5.2);
      m.rotateZ(a).translate(Math.cos(a) * (R + 0.8), Math.sin(a) * (R + 0.8), 0);
      (i % 2 ? mods : []).push(m);
      const l = new THREE.BoxGeometry(0.4, 2.2, 0.3);
      l.rotateZ(a).translate(Math.cos(a) * (R + 0.2), Math.sin(a) * (R + 0.2), 2.7);
      lights.push(l);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const wing = new THREE.BoxGeometry(12, 4.4, 0.25);
      wing.rotateZ(a).translate(Math.cos(a) * (R + 9), Math.sin(a) * (R + 9), 0);
      mods.push(wing);
    }
    spin.add(new THREE.Mesh(mergeGeometries(mods), dark), new THREE.Mesh(mergeGeometries(lights), warm));
    holder.add(spin);
    g.add(holder);
    spinners.push(spin);
  }
  return { group: g, spinners };
}

/**
 * quality: { puffs, fancyWater, far }
 * Endless mode builds the parts apart: 'global' (sea, water or planet, which follow the camera)
 * and 'local' (everything beside one stretch of road).
 */
export function buildScenery(track, quality, assets = {}, { part = 'all', seed = 0, landmark = true } = {}) {
  const near = part !== 'global', far = part !== 'local';
  const theme = track.theme, T = THEMES[theme];
  const group = new THREE.Group();
  const r = rng((theme === 'sky' ? 12 : theme === 'ocean' ? 34 : 56) + seed * 101);
  const updaters = [];
  const puffTex = puffTexture(4), puffList = [], closeList = [];
  const L = track.length;
  // a single stretch gets its share of what a whole track would have
  const share = part === 'local' ? Math.min(1, L / 2500) : 1;
  const count = (n) => Math.max(1, Math.round(n * share));
  // stretches sit end to end, so their clouds and rocks must not spill over each other
  const lead = part === 'local' ? 0 : 40, over = part === 'local' ? 0 : 200;

  // clouds or spray close to each flight path, so speed can be felt
  for (const fl of near ? track.flights : []) {
    const path = flightPath(theme, fl.idealHold, fl.speed);
    for (let i = 1; i < 30; i++) {
      const q = path[Math.floor((i / 30) * (path.length - 1))];
      const side = i % 2 ? 1 : -1;
      if (theme === 'sky') closeList.push([...beside(track, fl.launch + q.d, fl.off + side * (11 + r() * 8), fl.e + q.h - 3 + r() * 7).toArray(), 5 + r() * 7, 0.55 + r() * 0.3, 0.62]);
    }
  }

  if (theme === 'sky' && far) {
    const sea = makeCloudSea();
    group.add(sea.mesh);
    updaters.push((t, cam) => { sea.uniforms.time.value = t; sea.mesh.position.x = cam.position.x; sea.mesh.position.z = cam.position.z; });
  }
  if (theme === 'sky' && near) {
    const colours = [[0xd8532f, 0xf6e2b8], [0x176f8f, 0xf2b63c], [0x6c3f8f, 0xf0d9c2], [0x2f8a62, 0xf7e6a8], [0xc23b63, 0xf5c9a0]];
    place(track, r, count(16), (_, i) => {
      const s = 40 + (L - 60) * (i + r() * 0.6) / count(16);
      const p = beside(track, s, (r() < 0.5 ? -1 : 1) * (34 + r() * 100), -14 + r() * 34);
      if (!clearOfRoad(track, p, 26)) return false;
      const b = balloon(...colours[i % colours.length]);
      b.position.copy(p);
      const k = 0.8 + r() * 0.8, y0 = p.y, ph = r() * 6;
      b.scale.setScalar(k);
      group.add(b);
      updaters.push((t) => { b.position.y = y0 + Math.sin(t * 0.35 + ph) * 1.4; b.rotation.y = t * 0.05 + ph; });
      return true;
    });
    place(track, r, count(13), (_, i) => {
      const s = 70 + (L + 120) * (i + r() * 0.5) / count(13);
      const p = beside(track, s, (i % 2 ? 1 : -1) * (52 + r() * 90), -4 + r() * 16);
      if (!clearOfRoad(track, p, 38)) return false;
      const w = turbine();
      w.group.position.copy(p);
      w.group.rotation.y = -0.3 + r() * 0.6;
      group.add(w.group);
      const speed = 0.6 + r() * 0.5;
      updaters.push((t) => { w.rotor.rotation.z = t * speed; });
      return true;
    });
    // banks of cloud below and beside the road
    for (let s = -lead; s < L + over; s += 9) {
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1;
        const p = beside(track, s, side * (20 + r() * 110), -50 + r() * 30);
        if (clearOfRoad(track, p, 14)) puffList.push([...p.toArray(), 16 + r() * 34, 0.5 + r() * 0.4, 0.55]);
      }
    }
    // the cloud the car bursts out of before the big flight
    for (const mk of track.marks.filter((m) => m.name === 'cloud')) {
      for (let i = 0; i < 34; i++) {
        const s = mk.s + r() * 34;
        closeList.push([...beside(track, s, (r() - 0.5) * 26, 0.5 + r() * 7).toArray(), 7 + r() * 9, 0.34 + r() * 0.25, 0.65]);
      }
    }
  }

  if (theme === 'ocean' && far) {
    const seaY = track.level.seaLevel;
    const water = makeWater(seaY, quality.fancyWater);
    group.add(water.mesh);
    updaters.push((t, cam) => { water.uniforms.time.value = t; water.uniforms.centre.value.set(cam.position.x, cam.position.z); });
  }
  if (theme === 'ocean' && near) {
    const seaY = track.level.seaLevel;
    let lhAt = null;
    if (landmark) {
      const lh = lighthouse();
      lhAt = beside(track, part === 'local' ? L * 0.5 : 980, 74, 0);
      lh.group.position.set(lhAt.x, seaY, lhAt.z);
      group.add(lh.group);
      updaters.push((t) => { lh.beam.rotation.y = t * 0.8; });
    }
    const rockMat = std(0x5d6660, { roughness: 0.92 });
    const rocks = [rockGeometry(3), rockGeometry(8), rockGeometry(15)];
    const addRock = (p, sx, sy, sz, i) => {
      const m = new THREE.Mesh(rocks[i % 3], rockMat);
      m.position.set(p.x, seaY, p.z);
      m.scale.set(sx, sy, sz);
      m.rotation.y = r() * 6;
      group.add(m);
    };
    if (lhAt) addRock(lhAt, 14, 5, 14, 0);
    place(track, r, count(34), (_, i) => {
      const p = beside(track, r() * L, (r() < 0.5 ? -1 : 1) * (28 + r() * 150), 0);
      if (!clearOfRoad(track, p, 24)) return false;
      addRock(p, 4 + r() * 9, 3 + r() * 14, 4 + r() * 9, i);
      return true;
    });
    // buoys with lamps flick past beside the road
    const buoyGeo = new THREE.CylinderGeometry(0.5, 0.9, 1.8, 10).translate(0, 0.5, 0);
    const lampGeo = new THREE.SphereGeometry(0.34, 10, 8).translate(0, 1.8, 0);
    const buoyMat = std(0xe8742c, { roughness: 0.45 }), lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0b0).multiplyScalar(2) });
    const m = new THREE.Matrix4();
    // in stretches, so the far ones can be left out
    for (let from = 0; from < L; from += 480) {
      const spots = [];
      for (let s = from + 20; s < Math.min(L, from + 480); s += 16) for (const d of [-1, 1]) spots.push(beside(track, s, d * (13 + r() * 3), 0));
      if (!spots.length) continue;
      const buoys = new THREE.InstancedMesh(buoyGeo, buoyMat, spots.length);
      const lamps = new THREE.InstancedMesh(lampGeo, lampMat, spots.length);
      let n = 0;
      for (const p of spots) { if (!clearOfRoad(track, p, 9)) continue; m.makeTranslation(p.x, seaY, p.z); buoys.setMatrixAt(n, m); lamps.setMatrixAt(n, m); n++; }
      buoys.count = lamps.count = n;
      buoys.computeBoundingSphere(); lamps.computeBoundingSphere();
      group.add(buoys, lamps);
    }
    for (const fl of track.flights) if (fl.scenery === 'ship') group.add(ship(track, fl, seaY, quality.puffs <= 40));
    for (let s = 0; s < L + over; s += 40) {
      const p = beside(track, s, (r() < 0.5 ? -1 : 1) * (80 + r() * 160), 14 + r() * 30);
      puffList.push([...p.toArray(), 30 + r() * 40, 0.3 + r() * 0.25, 0.45]);
    }
  }

  if (theme === 'space' && far) {
    const pl = planet(assets.planet);
    group.add(pl.group);
    updaters.push((t, cam) => {
      pl.uniforms.time.value = t;
      // far enough away that it barely moves as you drive
      pl.group.position.set(cam.position.x * 0.92 - 120, -720 + cam.position.y * 0.6, cam.position.z - 560);
      pl.group.rotation.y = t * 0.004 + 0.6;
    });
  }
  if (theme === 'space' && near) {
    const rockMat = std(0x6b6472, { roughness: 0.95, flatShading: true });
    const rocks = [rockGeometry(5, 2), rockGeometry(9, 2), rockGeometry(21, 2)];
    const items = [[], [], []];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    place(track, r, count(210), (_, i) => {
      const p = beside(track, r() * (L + over * 1.5), (r() < 0.5 ? -1 : 1) * (24 + r() * r() * 220), -50 + r() * 100);
      if (!clearOfRoad(track, p, 22)) return false;
      const k = 1 + r() * r() * 9;
      items[i % 3].push({ p, k, axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), rate: (r() - 0.5) * 0.7 });
      return true;
    });
    for (const fl of track.flights) {
      if (fl.scenery !== 'rocks') continue;
      const path = flightPath(theme, fl.idealHold, fl.speed);
      for (let i = 2; i < 26; i++) {
        const node = path[Math.floor((i / 27) * (path.length - 1))];
        const p = beside(track, fl.launch + node.d, fl.off + (i % 2 ? 1 : -1) * (13 + r() * 8), fl.e + node.h - 5 + r() * 9);
        items[i % 3].push({ p, k: 0.9 + r() * 2.6, axis: new THREE.Vector3(r() - 0.5, 1, r() - 0.5).normalize(), rate: (r() - 0.5) * 1.6 });
      }
    }
    items.forEach((list, gi) => {
      const mesh = new THREE.InstancedMesh(rocks[gi], rockMat, list.length);
      mesh.frustumCulled = false;
      group.add(mesh);
      const set = (t) => {
        list.forEach((it, i) => { q.setFromAxisAngle(it.axis, t * it.rate); m.compose(it.p, q, sc.setScalar(it.k)); mesh.setMatrixAt(i, m); });
        mesh.instanceMatrix.needsUpdate = true;
      };
      set(0);
      updaters.push(set);
    });
    for (const fl of track.flights) {
      if (fl.scenery !== 'station') continue;
      const st = station(track, fl);
      group.add(st.group);
      updaters.push((t) => st.spinners.forEach((s, i) => { s.rotation.z = t * (i ? -0.11 : 0.14); }));
    }
  }

  // cloud layers: the ones near the flight path come first so low quality keeps them
  const budget = Math.max(quality.puffs * share, 1);
  const lit = theme === 'ocean' ? new THREE.Color(0xf2f8ff) : new THREE.Color(0xfff0e2);
  const shade = theme === 'ocean' ? new THREE.Color(0x8aa9c4) : new THREE.Color(0xc48f9f);
  const look = { lit, shade, fogColor: T.fog, fogDensity: T.fogDensity };
  if (closeList.length) group.add(makePuffs(closeList.slice(0, Math.round(budget * 0.9) + 20), puffTex, look));
  if (puffList.length) group.add(makePuffs(puffList.filter((_, i) => i % Math.max(1, Math.round(puffList.length / (budget * 1.4))) === 0), puffTex, look));

  return { group, update(t, camera) { for (const u of updaters) u(t, camera); } };
}
