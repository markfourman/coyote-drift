// Sky dome, the light it casts, the cloud sea, the ocean and the puffs that float in them.
import * as THREE from 'three';

const col = (h) => new THREE.Color(h);
const dir = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

export const THEMES = {
  sky: {
    zenith: col(0x2f66c4), horizon: col(0xffc08a), below: col(0xd99aa2), sunColor: col(0xffb257), sunDir: dir(0.34, 0.2, -0.92),
    cloud: 0.85, cloudLit: col(0xfff0dc), cloudShade: col(0xa97f9f), storm: 0, stars: 0,
    fog: col(0xf0b595), fogDensity: 0.0019, sunLight: 3.1, sunTint: col(0xffd2a0), fill: col(0x9fb8ff), hemiGround: col(0xd8a090),
    exposure: 0.92, grade: [1.04, 1.0, 0.97], saturation: 1.18, envBoost: 1.0,
  },
  ocean: {
    zenith: col(0x0d55a8), horizon: col(0xb6dcee), below: col(0x0c5070), sunColor: col(0xfff0d0), sunDir: dir(-0.34, 0.5, -0.8),
    cloud: 0.5, cloudLit: col(0xffffff), cloudShade: col(0x7f9bb4), storm: 1, stars: 0,
    fog: col(0x9fc8de), fogDensity: 0.0021, sunLight: 3.0, sunTint: col(0xfff1da), fill: col(0xaad8ff), hemiGround: col(0x2a6a78),
    exposure: 1.0, grade: [0.98, 1.01, 1.04], saturation: 1.1, envBoost: 1.0,
  },
  space: {
    zenith: col(0x010207), horizon: col(0x070d24), below: col(0x01030b), sunColor: col(0xffffff), sunDir: dir(0.55, 0.42, -0.72),
    cloud: 0, cloudLit: col(0x000000), cloudShade: col(0x000000), storm: 0, stars: 1,
    fog: col(0x050a1a), fogDensity: 0.0007, sunLight: 3.6, sunTint: col(0xffffff), fill: col(0x3f7dff), hemiGround: col(0x1d4fbf),
    exposure: 1.05, grade: [0.97, 0.99, 1.06], saturation: 1.08, envBoost: 1.6,
  },
};

export const NOISE_GLSL = /* glsl */`
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y); }
float fbm4(vec2 p){ float s=0., w=.5; for(int i=0;i<4;i++){ s+=w*vnoise(p); p=p*2.03+vec2(17.1,9.2); w*=.5; } return s/.9375; }
`;

const SKY_FN = /* glsl */`
uniform vec3 zenith, horizon, below, sunColor, sunDir;
vec3 skyBase(vec3 d){
  float h = d.y;
  vec3 c = h > 0. ? mix(horizon, zenith, pow(h, .52)) : mix(horizon, below, pow(-h, .4));
  float sd = max(dot(d, sunDir), 0.);
  c += sunColor * (pow(sd, 6.)*.15 + pow(sd, 60.)*.4);
  return c;
}
`;

export function makeSkyDome(theme, panorama = null) {
  const T = THEMES[theme];
  const uniforms = {
    zenith: { value: T.zenith }, horizon: { value: T.horizon }, below: { value: T.below }, sunColor: { value: T.sunColor }, sunDir: { value: T.sunDir },
    cloudLit: { value: T.cloudLit }, cloudShade: { value: T.cloudShade }, cloud: { value: T.cloud }, storm: { value: T.storm }, stars: { value: T.stars },
    time: { value: 0 }, pano: { value: panorama }, usePano: { value: panorama ? 1 : 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform vec3 cloudLit, cloudShade; uniform float cloud, storm, stars, time, usePano; uniform sampler2D pano;
      ${SKY_FN}
      ${NOISE_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = skyBase(d);
        float sd = max(dot(d, sunDir), 0.);
        if (usePano > .5 && d.y > -.25) {
          float u = atan(d.x, -d.z) / 6.2831853 + .5;
          float v = clamp(.5 + asin(clamp(d.y, -1., 1.)) / 1.5708, 0., 1.);
          c = mix(c, texture2D(pano, vec2(u, v)).rgb, smoothstep(-.25, -.05, d.y) * (1. - smoothstep(.55, .9, d.y)));
        }
        if (cloud > 0. && usePano < .5) {
          vec2 p = d.xz / (abs(d.y) + .16);
          float n = fbm4(p*1.25 + vec2(time*.004, 0.));
          float m = smoothstep(.48, .78, n) * smoothstep(.0, .07, d.y) * (1. - smoothstep(.28, .8, d.y));
          float edge = smoothstep(.48, .62, n) * (1. - smoothstep(.62, .85, n));
          vec3 cc = mix(cloudShade, cloudLit, clamp(edge*1.3 + pow(sd, 3.)*.7 + (1.-n)*.3, 0., 1.));
          c = mix(c, cc, m * cloud);
        }
        if (storm > 0.) {
          float a = max(dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(.55, 0., -.84))), 0.);
          float n = fbm4(vec2(atan(d.x, -d.z)*5., d.y*14.) + time*.01);
          float m = smoothstep(.72, .98, a) * smoothstep(-.02, .02, d.y) * (1. - smoothstep(.06, .3, d.y + (n-.5)*.22));
          c = mix(c, mix(vec3(.028,.047,.078), vec3(.16,.22,.3), n*n), m * storm * .92);
        }
        // sun rays and disc
        vec3 right = normalize(cross(sunDir, vec3(0.,1.,0.))), up = cross(right, sunDir);
        float ang = atan(dot(d, up), dot(d, right));
        float rays = vnoise(vec2(ang*9., time*.12)) * vnoise(vec2(ang*23. + 5., time*.07));
        c += sunColor * rays * pow(sd, 9.) * .24 * (1. - stars);
        c += sunColor * smoothstep(.99935, .99965, sd) * 9.;
        if (stars > 0.) {
          vec2 g = vec2(atan(d.x, -d.z)*90., asin(d.y)*140.);
          vec2 id = floor(g); float h = hash21(id);
          vec2 o = fract(g) - .5 - (vec2(hash21(id+3.1), hash21(id+7.7)) - .5)*.6;
          c += vec3(.8,.87,1.) * step(.955, h) * smoothstep(.16, .0, length(o)) * (.5 + 2.6*hash21(id+1.3));
          float neb = fbm4(vec2(atan(d.x,-d.z)*2.2, d.y*3.5));
          c += vec3(.045,.02,.085) * smoothstep(.42, .85, neb) * (1. - abs(d.y));
        }
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/** Sea of clouds far below the Sky level. */
export function makeCloudSea() {
  const T = THEMES.sky;
  const uniforms = {
    time: { value: 0 }, lit: { value: col(0xffd9bc) }, shade: { value: col(0x9d7aa8) }, deep: { value: col(0x6f5f96) },
    sunDir: { value: T.sunDir }, sunColor: { value: T.sunColor }, fogColor: { value: T.fog },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`
      varying vec3 vW; uniform float time; uniform vec3 lit, shade, deep, sunDir, sunColor, fogColor;
      ${NOISE_GLSL}
      float h(vec2 p){ return fbm4(p*.011 + vec2(time*.012, time*.004))*.78 + fbm4(p*.043 - time*.01)*.22; }
      void main(){
        vec2 p = vW.xz; float a = h(p);
        float b = h(p + normalize(sunDir.xz)*11.);
        float light = clamp((a - b)*5. + .5, 0., 1.);
        vec3 c = mix(deep, shade, smoothstep(.28, .5, a));
        c = mix(c, lit, smoothstep(.42, .74, a) * light);
        vec3 v = normalize(vW - cameraPosition);
        float dist = length(vW.xz - cameraPosition.xz);
        c += sunColor * pow(max(dot(v, sunDir*vec3(1.,-1.,1.)), 0.), 10.) * .35;
        c = mix(c, fogColor, smoothstep(120., 900., dist));
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 1, 1).rotateX(-Math.PI / 2), mat);
  mesh.position.y = -62;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Moving ocean. A disc of rings that stays under the camera, dense nearby and sparse far away. */
export function makeWater(seaLevel, detail) {
  const T = THEMES.ocean;
  const around = detail ? 128 : 80;
  const radii = [0];
  for (let r = 2.5; r < 1100; r *= detail ? 1.075 : 1.11) radii.push(r);
  radii.push(1100);
  const pos = [], idx = [];
  for (const r of radii) for (let a = 0; a <= around; a++) pos.push(Math.cos((a / around) * Math.PI * 2) * r, 0, Math.sin((a / around) * Math.PI * 2) * r);
  for (let i = 0; i < radii.length - 1; i++) {
    for (let a = 0; a < around; a++) {
      const p = i * (around + 1) + a, q = p + around + 1;
      idx.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const uniforms = {
    time: { value: 0 }, sea: { value: seaLevel }, centre: { value: new THREE.Vector2() },
    zenith: { value: T.zenith }, horizon: { value: T.horizon }, below: { value: T.below }, sunColor: { value: T.sunColor }, sunDir: { value: T.sunDir },
    fogColor: { value: T.fog }, fancy: { value: detail ? 1 : 0 }, mirror: { value: null }, useMirror: { value: 0 },
  };
  const WAVES = /* glsl */`
    // direction, length, height
    const vec4 W[5] = vec4[5](vec4(.96,.28,46.,.42), vec4(.52,.85,27.,.24), vec4(-.3,.95,15.,.12), vec4(.8,-.6,8.5,.06), vec4(-.9,-.44,5.,.03));
    vec3 waves(vec2 p, float t, float fade){
      float h=0.; vec2 g=vec2(0.);
      for(int i=0;i<5;i++){ float k=6.2831853/W[i].z; float a=W[i].w*(i>2?fade:1.); float ph=dot(W[i].xy,p)*k + t*sqrt(9.8*k);
        h+=sin(ph)*a; g+=W[i].xy*cos(ph)*a*k; }
      return vec3(h,g);
    }`;
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform float time, sea; uniform vec2 centre; varying vec3 vW; varying vec4 vClip;
      ${WAVES}
      void main(){
        vec3 w = position + vec3(centre.x, sea, centre.y);
        float fade = 1. - smoothstep(60., 260., length(position.xz));
        w.y += waves(w.xz, time, fade).x * (1. - smoothstep(300., 700., length(position.xz)));
        vW = w; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); vClip = gl_Position;
      }`,
    fragmentShader: /* glsl */`
      uniform float time, fancy, useMirror; uniform vec3 fogColor; uniform sampler2D mirror; varying vec3 vW; varying vec4 vClip;
      ${SKY_FN}
      ${NOISE_GLSL}
      ${WAVES}
      void main(){
        float dist = length(vW - cameraPosition);
        float fade = 1. - smoothstep(50., 300., dist);
        vec3 w = waves(vW.xz, time, fade);
        vec2 g = w.yz * (1. - smoothstep(200., 800., dist)*.8);
        vec2 q = vW.xz*.55 + vec2(time*.7, time*.3);
        float n0 = vnoise(q);
        g += (vec2(vnoise(q+vec2(.35,0.)) - n0, vnoise(q+vec2(0.,.35)) - n0)) * .9 * fade;
        vec3 n = normalize(vec3(-g.x, 1., -g.y));
        vec3 v = normalize(cameraPosition - vW);
        if (!gl_FrontFacing) {
          // the surface seen from underneath
          float k = pow(max(dot(-v, n), 0.), 3.);
          gl_FragColor = vec4(mix(vec3(.004,.06,.09), vec3(.2,.62,.66), k + n0*.12), 1.);
          return;
        }
        float fres = .03 + .97*pow(1. - max(dot(n, v), 0.), 5.);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 body = mix(vec3(.002,.035,.07), vec3(.012,.19,.2), clamp(w.x*.9 + .35, 0., 1.));
        body += vec3(.02,.12,.1) * pow(max(dot(v, -sunDir*vec3(1.,-1.,1.))*.5+.5, 0.), 4.) * clamp(w.x+.3, 0., 1.);
        vec3 sky = skyBase(r);
        if (useMirror > .5) {
          // the mirrored render, rippled by the waves
          vec2 m = vClip.xy/vClip.w*.5 + .5 + n.xz*.05;
          vec4 t = texture2D(mirror, clamp(m, .002, .998));
          sky = mix(sky, t.rgb / max(t.a, .001), t.a);
          fres = max(fres, .12*t.a);
        }
        vec3 c = mix(body, sky, clamp(fres, 0., .92));
        if (fancy > .5) {
          c += sunColor * pow(max(dot(r, sunDir), 0.), 520.) * 14. * (1. - smoothstep(300., 900., dist));
          float foam = smoothstep(.34, .72, w.x) * smoothstep(.45, .8, fbm4(vW.xz*.45 + time*.25));
          foam += smoothstep(.76, .93, fbm4(vW.xz*.09 - time*.03)) * .35;
          c = mix(c, vec3(.82,.9,.93), clamp(foam, 0., 1.) * .8 * fade);
        }
        c = mix(c, fogColor, smoothstep(160., 1000., dist));
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Billboard cloud puffs drawn in one call. list: [x, y, z, size, alpha, squash] */
export function makePuffs(list, texture, { lit, shade, fogColor, fogDensity }) {
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  const at = new Float32Array(list.length * 3), data = new Float32Array(list.length * 3);
  list.forEach((p, i) => { at.set(p.slice(0, 3), i * 3); data.set([p[3], p[4], p[5] ?? 0.62], i * 3); });
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(at, 3));
  geo.setAttribute('iData', new THREE.InstancedBufferAttribute(data, 3));
  geo.instanceCount = list.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: texture }, lit: { value: lit }, shade: { value: shade }, fogColor: { value: fogColor }, fogDensity: { value: fogDensity } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec3 iPos, iData; varying vec2 vUv; varying float vA, vFog;
      uniform float fogDensity;
      void main(){
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(iPos, 1.);
        mv.xy += position.xy * iData.x * vec2(1., iData.z);
        vA = iData.y * smoothstep(iData.x*.08 + 1.5, iData.x*.55 + 6., -mv.z);
        float f = fogDensity * .55 * -mv.z; vFog = 1. - exp(-f*f);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 lit, shade, fogColor; varying vec2 vUv; varying float vA, vFog;
      void main(){
        vec4 t = texture2D(map, vUv);
        vec3 c = mix(shade, lit, smoothstep(.25, .95, t.r));
        c = mix(c, fogColor, vFog);
        float a = t.a * vA;
        if (a < .004) discard;
        gl_FragColor = vec4(c, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
