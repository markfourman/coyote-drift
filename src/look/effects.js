// Fire, sparks, dust, spray, tyre marks, vapour trails and flying blocks.
import * as THREE from 'three';
import { dotTexture, rng } from './textures.js';

const R = rng(99);
const rnd = (a, b) => a + R() * (b - a);

class Points {
  constructor(scene, max, blending, map) {
    this.max = max;
    this.next = 0;
    this.items = Array.from({ length: max }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(), max: 1, s0: 1, s1: 1, a: 1, g: 0, drag: 0 }));
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    for (const [name, arr, n] of [['position', this.pos, 3], ['color', this.col, 3], ['size', this.size, 1], ['alpha', this.alpha, 1]]) {
      geo.setAttribute(name, new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage));
    }
    this.uniforms = { map: { value: map }, scale: { value: 500 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending,
      vertexShader: `attribute float size, alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); vA=alpha*smoothstep(.3,1.6,-mv.z); gl_PointSize=min(220., size*scale/max(.3,-mv.z)); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ float a=texture2D(map, gl_PointCoord).a*vA; if(a<.004) discard; gl_FragColor=vec4(vC,a); }`,
    });
    this.mesh = new THREE.Points(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    scene.add(this.mesh);
  }
  emit(p, v, color, { life = 0.6, size = 0.3, end = size, alpha = 1, gravity = 0, drag = 0 } = {}) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.max;
    it.p.copy(p); it.v.copy(v); it.c.copy(color);
    it.life = it.max = life; it.s0 = size; it.s1 = end; it.a = alpha; it.g = gravity; it.drag = drag;
  }
  update(dt) {
    this.items.forEach((it, i) => {
      if (it.life <= 0) { this.alpha[i] = 0; this.size[i] = 0; return; }
      it.life -= dt;
      it.v.y -= it.g * dt;
      if (it.drag) it.v.multiplyScalar(Math.max(0, 1 - it.drag * dt));
      it.p.addScaledVector(it.v, dt);
      const k = Math.max(0, it.life / it.max);
      this.pos.set([it.p.x, it.p.y, it.p.z], i * 3);
      this.col.set([it.c.r, it.c.g, it.c.b], i * 3);
      this.size[i] = it.s1 + (it.s0 - it.s1) * k;
      this.alpha[i] = it.a * Math.min(1, k * 2.2);
    });
    for (const a of Object.values(this.mesh.geometry.attributes)) a.needsUpdate = true;
  }
  clear() { for (const it of this.items) it.life = 0; this.update(0); }
}

/** A ribbon that trails behind a moving point. */
class Trail {
  constructor(scene, { length, width, color, opacity, blending = THREE.NormalBlending, flat = false }) {
    this.n = length;
    this.width = width;
    this.flat = flat;
    this.list = [];
    this.pos = new Float32Array(length * 6);
    this.alpha = new Float32Array(length * 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < length - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { color: { value: color }, opacity: { value: opacity } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending, polygonOffset: true, polygonOffsetFactor: -4,
      vertexShader: `attribute float alpha; varying float vA; void main(){ vA=alpha; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 color; uniform float opacity; varying float vA; void main(){ gl_FragColor=vec4(color, vA*opacity); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }
  /** point: where; side: unit vector across the ribbon; on: draw or leave a break */
  push(point, side, on) {
    this.list.unshift({ p: point.clone(), s: side.clone(), a: on ? 1 : 0 });
    if (this.list.length > this.n) this.list.pop();
  }
  update() {
    for (let i = 0; i < this.n; i++) {
      const it = this.list[i] || this.list[this.list.length - 1];
      if (!it) { this.alpha.fill(0); break; }
      const fade = this.list[i] ? 1 - i / this.n : 0;
      const w = this.width * (this.flat ? 1 : 0.4 + i / this.n * 1.8);
      this.pos.set([it.p.x - it.s.x * w, it.p.y - it.s.y * w, it.p.z - it.s.z * w, it.p.x + it.s.x * w, it.p.y + it.s.y * w, it.p.z + it.s.z * w], i * 6);
      this.alpha[i * 2] = this.alpha[i * 2 + 1] = it.a * (this.flat ? Math.min(1, fade * 2) : fade);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.alpha.needsUpdate = true;
  }
  clear() { this.list.length = 0; this.alpha.fill(0); this.mesh.geometry.attributes.alpha.needsUpdate = true; }
}

class Blocks {
  constructor(scene, max = 140) {
    this.items = Array.from({ length: max }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), size: 1 }));
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), max);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.next = 0;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, zero); this.mesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
    scene.add(this.mesh);
  }
  emit(p, v, color, size, life) {
    const it = this.items[this.next];
    it.p.copy(p); it.v.copy(v); it.size = size; it.life = it.max = life;
    it.spin.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9));
    this.mesh.setColorAt(this.next, color);
    this.mesh.instanceColor.needsUpdate = true;
    this.next = (this.next + 1) % this.items.length;
  }
  update(dt) {
    this.items.forEach((it, i) => {
      if (it.life <= 0) { this.m.makeScale(0, 0, 0); } else {
        it.life -= dt;
        it.v.y -= 24 * dt;
        it.p.addScaledVector(it.v, dt);
        const t = it.max - it.life;
        this.q.setFromEuler(this.e.set(it.spin.x * t, it.spin.y * t, it.spin.z * t));
        this.m.compose(it.p, this.q, this.s.setScalar(it.size * Math.max(0, Math.min(1, it.life * 3))));
      }
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { for (const it of this.items) it.life = 0; this.update(0); }
}

const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export function makeEffects(scene, theme) {
  const dot = dotTexture();
  const glow = new Points(scene, 500, THREE.AdditiveBlending, dot);
  const soft = new Points(scene, 500, THREE.NormalBlending, dot);
  const blocks = new Blocks(scene);
  const skids = [0, 1].map(() => new Trail(scene, { length: 90, width: 0.19, color: C(0x07070a), opacity: theme === 'space' ? 0.35 : 0.55, flat: true }));
  const streaks = theme === 'space' ? C(0x9fd4ff, 1.5) : C(0xffffff, 1.0);
  const vapour = [0, 1].map(() => new Trail(scene, { length: 24, width: 0.07, color: streaks, opacity: 0.45, blending: theme === 'space' ? THREE.AdditiveBlending : THREE.NormalBlending }));

  // specks of dust, light or spray hanging in the air near the camera
  const count = 160, box = 36;
  const specks = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) specks[i] = R() * box;
  const speckGeo = new THREE.BufferGeometry();
  const speckPos = new Float32Array(count * 3);
  speckGeo.setAttribute('position', new THREE.BufferAttribute(speckPos, 3).setUsage(THREE.DynamicDrawUsage));
  const speckMat = new THREE.PointsMaterial({ map: dot, size: theme === 'space' ? 0.09 : 0.11, transparent: true, opacity: theme === 'space' ? 0.8 : 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: theme === 'sky' ? 0xffe2b8 : theme === 'ocean' ? 0xdff6ff : 0xb8d8ff });
  const speckMesh = new THREE.Points(speckGeo, speckMat);
  speckMesh.frustumCulled = false;
  scene.add(speckMesh);

  const v = new THREE.Vector3(), p = new THREE.Vector3();
  const set = (o, x, y, z) => o.set(x, y, z);

  return {
    glow, soft, blocks, skids, vapour,
    speckCount(n) { speckGeo.setDrawRange(0, n); },
    fire(at, back, hot) {
      set(v, back.x * rnd(3, 9) + rnd(-1.5, 1.5), rnd(0.4, 3), back.z * rnd(3, 9) + rnd(-1.5, 1.5));
      glow.emit(at, v, hot ? C(0x3fc8ff, 2.6) : C(0xff7a18, 2.2), { life: rnd(0.12, 0.3), size: rnd(0.35, 0.7), end: 0.05 });
    },
    flame(at, back, speed) {
      v.copy(back).multiplyScalar(rnd(4, 10)).addScaledVector(back, -speed * 0.82);
      glow.emit(at, v, R() > 0.4 ? C(0x55c8ff, 2.4) : C(0xffa030, 2.4), { life: rnd(0.05, 0.11), size: rnd(0.3, 0.55), end: 0.08 });
    },
    dust(at, strength) {
      const c = theme === 'space' ? C(0x6f9cff, 0.8) : theme === 'ocean' ? C(0xeaf8ff) : C(0xf2dcc0);
      for (let i = 0; i < 26 * strength; i++) {
        p.set(at.x + rnd(-1.3, 1.3), at.y + rnd(0, 0.3), at.z + rnd(-1.3, 1.3));
        set(v, rnd(-9, 9), rnd(0.5, 4), rnd(-9, 9));
        soft.emit(p, v, c, { life: rnd(0.25, 0.6), size: rnd(0.4, 0.9), end: rnd(1.2, 2.2), alpha: 0.55, drag: 3 });
      }
    },
    burst(at, hex, n = 40, speed = 14) {
      for (let i = 0; i < n; i++) {
        set(v, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(speed * 0.4, speed));
        glow.emit(at, v, C(hex, 2.4), { life: rnd(0.25, 0.7), size: rnd(0.25, 0.6), end: 0.04, drag: 2.5 });
      }
    },
    cubes(at, forward, colours, n, speed, size = 0.4) {
      for (let i = 0; i < n; i++) {
        p.set(at.x + rnd(-4, 4), at.y + rnd(0, 1.5), at.z + rnd(-4, 4));
        v.copy(forward).multiplyScalar(speed * rnd(0.5, 1.2));
        v.x += rnd(-8, 8); v.y += rnd(3, 13); v.z += rnd(-8, 8);
        blocks.emit(p, v, C(colours[i % colours.length], 1.4), rnd(size * 0.5, size * 1.3), rnd(0.5, 1.1));
      }
    },
    splash(at, n = 70) {
      for (let i = 0; i < n; i++) {
        p.set(at.x + rnd(-2, 2), at.y, at.z + rnd(-2, 2));
        set(v, rnd(-7, 7), rnd(5, 17), rnd(-7, 7));
        soft.emit(p, v, C(0xf0fbff), { life: rnd(0.4, 1.0), size: rnd(0.1, 0.42), end: 0.05, alpha: 0.8, gravity: 22 });
      }
    },
    spray(at, forward, speed) {
      p.set(at.x + rnd(-5, 5), at.y + rnd(-1.5, 0.5), at.z + rnd(-5, 5));
      v.copy(forward).multiplyScalar(speed * 0.5); v.y += rnd(0, 4);
      soft.emit(p, v, C(0xf3fcff), { life: rnd(0.25, 0.6), size: rnd(0.08, 0.3), end: 0.04, alpha: 0.7, gravity: 6 });
    },
    update(dt, camera, viewHeight, carVel) {
      const scale = viewHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
      glow.uniforms.scale.value = soft.uniforms.scale.value = scale;
      glow.update(dt); soft.update(dt); blocks.update(dt);
      for (const t of skids) t.update();
      for (const t of vapour) t.update();
      // wrap the specks into a box around the camera so there are always some flying past
      for (let i = 0; i < count; i++) {
        for (let a = 0; a < 3; a++) {
          const c = a === 0 ? camera.position.x : a === 1 ? camera.position.y : camera.position.z;
          speckPos[i * 3 + a] = c - box / 2 + ((((specks[i * 3 + a] - c) % box) + box) % box);
        }
      }
      speckGeo.attributes.position.needsUpdate = true;
    },
    clear() { glow.clear(); soft.clear(); blocks.clear(); for (const t of skids) t.clear(); for (const t of vapour) t.clear(); },
  };
}
