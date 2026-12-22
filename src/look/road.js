// Builds the visible road from the track data.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frameAt } from '../track.js';
import { TUNING, gravityFor, airTime } from '../tuning.js';
import { roadSurface, sideSurface, spaceGlow, chevronTexture, checkerTexture, bannerTexture } from './textures.js';

const CHUNK = 240;
const DEPTH = 1.5;

/** The launch ramps are a shape you see; the physics stays flat. */
export function rampLift(track, s) {
  for (const fl of track.flights) {
    const q = (s - (fl.launch - 16)) / 16;
    if (q > 0 && q <= 1) return 1.5 * q * q;
  }
  return 0;
}

export function makeRoadMaterials(theme) {
  const top = roadSurface(theme);
  const side = sideSurface(theme);
  const wet = theme === 'ocean', glass = theme === 'space';
  const topMat = new THREE.MeshPhysicalMaterial({
    map: top.map, normalMap: top.normalMap, roughnessMap: top.roughnessMap,
    roughness: 1, metalness: glass ? 0.55 : 0,
    clearcoat: wet ? 0.7 : glass ? 1 : 0, clearcoatRoughness: 0.08,
    envMapIntensity: glass ? 1.5 : wet ? 1.0 : 0.75,
  });
  if (glass) { topMat.emissive = new THREE.Color(0xffffff); topMat.emissiveMap = spaceGlow(); topMat.emissiveIntensity = 1.5; }
  const tint = { sky: 0xe9d3ae, ocean: 0x1d96a8, space: 0x39445f }[theme];
  return {
    top: topMat,
    lip: new THREE.MeshStandardMaterial({ color: tint, roughness: wet ? 0.3 : 0.6, metalness: glass ? 0.8 : 0.05 }),
    side: new THREE.MeshStandardMaterial({ map: side.map, normalMap: side.normalMap, roughness: glass ? 0.35 : 0.85, metalness: glass ? 0.6 : 0, vertexColors: true }),
    under: new THREE.MeshStandardMaterial({ map: side.map, color: 0x6a625e, roughness: 1, vertexColors: true }),
    edgeGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color({ sky: 0xffc35a, ocean: 0x7ffbe4, space: 0x3fb4ff }[theme]).multiplyScalar(theme === 'space' ? 2.6 : 1.7) }),
  };
}

/** A strip of triangles following the road between s0 and s1. `profile` is a list of [x, y] across it. */
export function ribbon(track, s0, s1, profile, { e = 0, off = 0, uv, shade, step = 1.5, lift = true } = {}) {
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  const m = profile.length;
  const pos = new Float32Array((n + 1) * m * 3), uvs = new Float32Array((n + 1) * m * 2), col = new Float32Array((n + 1) * m * 3);
  const idx = [];
  const f = {};
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    frameAt(track, s, f);
    const up = e + (lift ? rampLift(track, s) : 0);
    for (let j = 0; j < m; j++) {
      const [x, y] = profile[j];
      const k = i * m + j;
      for (let a = 0; a < 3; a++) pos[k * 3 + a] = f.p[a] + f.r[a] * (off + x) + f.u[a] * (up + y);
      const [u, v] = uv ? uv(x, y, s) : [j / (m - 1), s];
      uvs[k * 2] = u; uvs[k * 2 + 1] = v;
      const c = shade ? shade(x, y) : 1;
      col.set([c, c, c], k * 3);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j, b = a + m;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function endCap(track, s, seg, facing) {
  const hw = seg.width / 2, f = frameAt(track, s);
  const lift = rampLift(track, s);
  const outline = [[-hw, -0.18], [-hw + 0.18, 0], [hw - 0.18, 0], [hw, -0.18], [hw, -DEPTH], [hw - 0.8, -DEPTH - 0.45], [-hw + 0.8, -DEPTH - 0.45], [-hw, -DEPTH]];
  const pos = [], uv = [], col = [], idx = [];
  const put = (x, y, c) => {
    for (let a = 0; a < 3; a++) pos.push(f.p[a] + f.r[a] * (seg.off + x) + f.u[a] * (seg.e + lift + y));
    uv.push(x / 3, y / 1.5); col.push(c, c, c);
  };
  put(0, -0.8, 0.85);
  outline.forEach(([x, y]) => put(x, y, y > -0.5 ? 1 : 0.6));
  for (let i = 0; i < outline.length; i++) {
    const a = 1 + i, b = 1 + ((i + 1) % outline.length);
    if (facing < 0) idx.push(0, a, b); else idx.push(0, b, a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Collects geometry by material and by stretch of track so off-screen stretches are skipped. */
class Bucket {
  constructor() { this.map = new Map(); }
  add(mat, chunk, geo, flags = {}) {
    const key = mat.uuid + ':' + chunk;
    if (!this.map.has(key)) this.map.set(key, { mat, list: [], flags });
    this.map.get(key).list.push(geo);
  }
  build(parent) {
    for (const { mat, list, flags } of this.map.values()) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.receiveShadow = !!flags.receive;
      mesh.castShadow = !!flags.cast;
      mesh.renderOrder = flags.order || 0;
      parent.add(mesh);
    }
  }
}

function solidAt(track, s, x, y, geo) {
  const f = frameAt(track, s);
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.r), new THREE.Vector3(...f.u), new THREE.Vector3(...f.t).negate());
  m.setPosition(f.p[0] + f.r[0] * x + f.u[0] * y, f.p[1] + f.r[1] * x + f.u[1] * y, f.p[2] + f.r[2] * x + f.u[2] * y);
  geo.applyMatrix4(m);
  if (!geo.attributes.color) geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  return geo;
}

function postParts(theme) {
  const body = theme === 'space'
    ? new THREE.CylinderGeometry(0.09, 0.16, 1.5, 8)
    : theme === 'ocean'
      ? new THREE.CylinderGeometry(0.13, 0.17, 1.2, 10)
      : new THREE.CylinderGeometry(0.16, 0.22, 0.9, 10);
  const h = theme === 'space' ? 1.5 : theme === 'ocean' ? 1.2 : 0.9;
  body.translate(0, h / 2 - 0.2, 0);
  const lamp = theme === 'space' ? new THREE.OctahedronGeometry(0.24, 1) : new THREE.SphereGeometry(0.19, 12, 8);
  lamp.translate(0, h, 0);
  body.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(body.attributes.position.count * 3).fill(1), 3));
  return { body, lamp };
}

/** `leg` marks one stretch of endless road: 'start' or 'middle'. Its far end (and a middle one's near end) joins another. */
export function buildRoad(track, mats, { leg = null } = {}) {
  const theme = track.theme;
  const root = new THREE.Group();
  const bucket = new Bucket();
  const movers = [];
  const animated = [];   // textures that scroll

  const paintTex = chevronTexture(0.22), padTex = chevronTexture(0.3);
  const paintMat = new THREE.MeshBasicMaterial({ map: paintTex, color: new THREE.Color(0x18f0c0).multiplyScalar(1.15), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, color: new THREE.Color(0xff8a12).multiplyScalar(1.9), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  animated.push({ tex: paintTex, speed: 1.6 }, { tex: padTex, speed: 3.2 });
  const padBar = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a12).multiplyScalar(2.2) });

  const metal = new THREE.MeshStandardMaterial({ color: theme === 'space' ? 0x586484 : theme === 'ocean' ? 0xdfe6e8 : 0x8a5a44, roughness: 0.4, metalness: 0.5, vertexColors: true });
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color({ sky: 0xffc36a, ocean: 0xff7a3a, space: 0x46c8ff }[theme]).multiplyScalar(2.4) });
  const parts = postParts(theme);
  const lastPlatform = track.segments.at(-1).platform;
  const firstSeg = track.segments[0], finalSeg = track.segments.at(-1);

  for (const seg of track.segments) {
    const hw = seg.width / 2;
    const joinsBehind = leg === 'middle' && seg === firstSeg, joinsAhead = leg && seg === finalSeg;
    const s0 = seg.platform === 0 && !joinsBehind ? -30 : seg.s0;
    const s1 = seg.platform === lastPlatform && !leg ? seg.s1 + 120 * track.pace : seg.s1;
    const mover = seg.bob ? { seg, group: new THREE.Group() } : null;
    const local = mover ? new Bucket() : bucket;
    const stripLike = seg.kind === 'strip';
    for (let a = s0; a < s1 - 0.01; a += CHUNK) {
      const b = Math.min(s1, a + CHUNK);
      const chunk = mover ? 0 : Math.floor(Math.max(0, a) / CHUNK);
      const base = { e: seg.e, off: seg.off };
      local.add(mats.top, chunk, ribbon(track, a, b, [[-hw + 0.18, 0], [-hw / 2, 0], [0, 0], [hw / 2, 0], [hw - 0.18, 0]], {
        ...base, uv: (x, y, s) => [(x + hw) / (2 * hw), s / (seg.width / 2)],
      }), { receive: true });
      for (const d of [-1, 1]) {
        const flip = (p) => (d > 0 ? p : p.slice().reverse());
        local.add(mats.lip, chunk, ribbon(track, a, b, flip([[d * (hw - 0.18), 0], [d * hw, -0.18]]), base), { receive: true });
        local.add(mats.side, chunk, ribbon(track, a, b, flip([[d * hw, -0.18], [d * hw, -DEPTH]]), {
          ...base, uv: (x, y, s) => [s / 3, y / 1.5], shade: (x, y) => (y > -0.5 ? 1 : 0.55),
        }));
        local.add(mats.under, chunk, ribbon(track, a, b, flip([[d * hw, -DEPTH], [d * (hw - 0.8), -DEPTH - 0.45]]), {
          ...base, uv: (x, y, s) => [s / 3, x / 3], shade: () => 0.55,
        }));
        // glowing line along the edge
        if (theme === 'space' || stripLike) {
          local.add(mats.edgeGlow, chunk, ribbon(track, a, b, flip([[d * (hw - 0.34), 0.015], [d * (hw - 0.2), 0.015]]), base));
        }
      }
      local.add(mats.under, chunk, ribbon(track, a, b, [[hw - 0.8, -DEPTH - 0.45], [-hw + 0.8, -DEPTH - 0.45]], {
        ...base, uv: (x, y, s) => [s / 3, x / 3], shade: () => 0.4,
      }));
    }
    const chunk0 = mover ? 0 : Math.floor(Math.max(0, s0) / CHUNK), chunk1 = mover ? 0 : Math.floor(s1 / CHUNK);
    if (!joinsBehind) local.add(mats.side, chunk0, endCap(track, s0, seg, -1));
    if (!joinsAhead) local.add(mats.side, chunk1, endCap(track, s1, seg, 1));
    // bright lips make gap edges readable at speed
    if (seg.platform > 0 && !joinsBehind) local.add(mats.edgeGlow, chunk0, solidAt(track, s0 + 0.15, seg.off, seg.e - 0.12 + rampLift(track, s0), new THREE.BoxGeometry(seg.width - 0.3, 0.12, 0.12)));
    if (!joinsAhead) local.add(mats.edgeGlow, chunk1, solidAt(track, s1 - 0.15, seg.off, seg.e - 0.12 + rampLift(track, s1), new THREE.BoxGeometry(seg.width - 0.3, 0.12, 0.12)));

    // posts every 8 m give the eye something to count
    const spots = [];
    for (let s = Math.ceil((s0 + 2) / 8) * 8; s < s1 - 2; s += 8) for (const d of [-1, 1]) spots.push([s, seg.off + d * (hw + 0.12)]);
    const groups = new Map();
    for (const sp of spots) {
      const c = mover ? 0 : Math.floor(Math.max(0, sp[0]) / CHUNK);
      if (!groups.has(c)) groups.set(c, []);
      groups.get(c).push(sp);
    }
    for (const list of groups.values()) {
      const body = new THREE.InstancedMesh(parts.body, metal, list.length);
      const lamp = new THREE.InstancedMesh(parts.lamp, lampMat, list.length);
      const m = new THREE.Matrix4(), f = {};
      list.forEach(([s, x], i) => {
        frameAt(track, s, f);
        const up = seg.e + rampLift(track, s);
        m.makeBasis(new THREE.Vector3(...f.r), new THREE.Vector3(...f.u), new THREE.Vector3(...f.t).negate());
        m.setPosition(f.p[0] + f.r[0] * x + f.u[0] * up, f.p[1] + f.r[1] * x + f.u[1] * up, f.p[2] + f.r[2] * x + f.u[2] * up);
        body.setMatrixAt(i, m); lamp.setMatrixAt(i, m);
      });
      body.castShadow = true;
      body.computeBoundingSphere(); lamp.computeBoundingSphere();
      (mover ? mover.group : root).add(body, lamp);
    }
    if (mover) { local.build(mover.group); movers.push(mover); root.add(mover.group); }
  }

  const moverFor = (s) => movers.find((m) => s >= m.seg.s0 - 0.01 && s <= m.seg.s1 + 0.01);
  const segFor = (s) => track.segments.find((g) => s >= g.s0 - 0.01 && s <= g.s1 + 0.01) || track.segments[0];
  const painted = new Map(movers.map((m) => [m, new Bucket()]));
  const paint = (mat, a, b, order, width) => {
    const seg = segFor((a + b) / 2);
    const hw = (width || seg.width) / 2 - 0.3;
    const g = ribbon(track, a, b, [[-hw, 0.025], [0, 0.025], [hw, 0.025]], {
      e: seg.e, off: seg.off, uv: (x, y, s) => [(x + hw) / (2 * hw), (s - a) / 5], step: 0.75,
    });
    const mover = moverFor((a + b) / 2);
    if (mover) painted.get(mover).add(mat, 0, g, { order });
    else bucket.add(mat, Math.floor(Math.max(0, a) / CHUNK), g, { order });
  };

  // launch strips show the exact window in which a press will make it.
  // With jump prompts on, every gap gets one, plus three amber bars that count you in.
  const cueMat = paintMat.clone(), countMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb000).multiplyScalar(1.5), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  cueMat.color.set(0x3dff6a).multiplyScalar(1.5);
  cueMat.opacity = 1;
  const g0 = gravityFor(theme);
  for (const g of track.gaps) {
    const early = airTime(g0, g.rise) - (g.G - TUNING.edgeForgive) / g.speed;
    const from = g.s0 - g.speed * early;
    paint(g.index > track.level.paintStrips ? cueMat : paintMat, from, g.s0 - 0.2, 1);
    for (let k = 1; k <= 3; k++) {
      const s = from - g.speed * 0.2 * k;
      paint(countMat, s - 0.7 * track.pace, s, 1);
    }
  }

  const arch = (s, width, e, off, height, barMat, legMat, banner) => {
    const holder = moverFor(s)?.group || root;
    const chunkGeo = [];
    for (const d of [-1, 1]) chunkGeo.push(solidAt(track, s, off + d * (width / 2 + 0.5), e + height / 2 - 0.4, new THREE.BoxGeometry(0.42, height + 0.8, 0.42)));
    const legs = new THREE.Mesh(mergeGeometries(chunkGeo), legMat);
    legs.castShadow = true;
    const bar = new THREE.Mesh(solidAt(track, s, off, e + height, new THREE.BoxGeometry(width + 1.4, 0.34, 0.34)), barMat);
    const group = new THREE.Group();
    group.add(legs, bar);
    holder.add(group);
    if (banner) {
      const geo = solidAt(track, s - 0.25, off, e + height + 1.3, new THREE.PlaneGeometry(width * 0.86, width * 0.86 / 4));
      group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: banner, side: THREE.DoubleSide })));
    }
    return group;
  };

  for (const pad of track.boosts) {
    paint(padMat, pad.s, pad.s + 7 * track.pace, 2);
    const seg = segFor(pad.s);
    arch(pad.s + 3.5, seg.width, seg.e, seg.off, 5.2, padBar, metal);
  }

  // endless checkpoints are silent and have no gate
  const gates = (leg ? [] : track.checkpoints).map((cp) => {
    const seg = segFor(cp.s);
    const mat = new THREE.MeshBasicMaterial({ color: 0x8894a8 });
    const bar = new THREE.Group(), tips = [], legs = [];
    for (const d of [-1, 1]) {
      tips.push(solidAt(track, cp.s, seg.off + d * (seg.width / 2 + 0.45), seg.e + 3.3, new THREE.SphereGeometry(0.34, 14, 10)));
      legs.push(solidAt(track, cp.s, seg.off + d * (seg.width / 2 + 0.45), seg.e + 1.4, new THREE.CylinderGeometry(0.1, 0.16, 3.6, 8)));
    }
    bar.add(new THREE.Mesh(mergeGeometries(tips), mat), new THREE.Mesh(mergeGeometries(legs), metal));
    (moverFor(cp.s)?.group || root).add(bar);
    return { mat, s: cp.s };
  });

  // landing strips
  for (const fl of track.flights) {
    const wide = track.pace > 1 ? 14 : 16;
    paint(paintMat, fl.land0 + 1, fl.land0 + 16 * track.pace, 1, wide);
    paint(padMat, fl.land1 - 9 * track.pace, fl.land1 - 0.4, 2, wide);
    paint(padMat, fl.launch - 14 * track.pace, fl.launch - 0.3, 2);
  }

  // start and finish arches
  let startArch = null;
  if (leg !== 'middle') startArch = arch(22, firstSeg.width, firstSeg.e, firstSeg.off, 6, mats.edgeGlow, metal, bannerTexture('COYOTE DRIFT'));
  if (!leg) {
    const last = segFor(track.finishS);
    arch(track.finishS, last.width, last.e, last.off, 6, mats.edgeGlow, metal, bannerTexture('FINISH', '#10131c', '#ffffff'));
    const checker = checkerTexture();
    const line = ribbon(track, track.finishS - 1.5, track.finishS + 1.5, [[-last.width / 2 + 0.2, 0.03], [last.width / 2 - 0.2, 0.03]], {
      e: last.e, off: last.off, uv: (x, y, s) => [(x + last.width / 2) / last.width * 1, (s - track.finishS + 1.5) / 3], step: 0.75,
    });
    root.add(new THREE.Mesh(line, new THREE.MeshStandardMaterial({ map: checker, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })));
  }

  // flight rings
  const ringGeo = new THREE.TorusGeometry(3.5, 0.24, 12, 56);
  const rings = track.flights.map((fl) => fl.rings.map((r) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc12e).multiplyScalar(2.1), transparent: true });
    const mesh = new THREE.Mesh(ringGeo, mat);
    const f = frameAt(track, r.s);
    mesh.position.set(f.p[0] + f.r[0] * r.x + f.u[0] * r.h, f.p[1] + f.r[1] * r.x + f.u[1] * r.h, f.p[2] + f.r[2] * r.x + f.u[2] * r.h);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.r), new THREE.Vector3(...f.u), new THREE.Vector3(...f.t).negate()));
    root.add(mesh);
    return mesh;
  }));

  bucket.build(root);
  for (const [mover, list] of painted) list.build(mover.group);
  const cues = [];
  root.traverse((o) => { if (o.isMesh && (o.material === cueMat || o.material === countMat)) cues.push(o); });
  return { root, startArch, movers, gates, rings, animated, paintMat, padMat, cues };
}
