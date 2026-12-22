// Draws the scene, then adds glow, speed blur, wind lines and the colour grade.
import * as THREE from 'three';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    const gl = renderer.getContext();
    this.hdr = !!(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'));
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
      .setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)));
    this.quad.frustumCulled = false;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.bright = pass(/* glsl */`
      uniform sampler2D map; uniform vec2 px; uniform float threshold; varying vec2 vUv;
      void main(){
        vec3 c = vec3(0.);
        for (int i=0;i<4;i++) c += max(texture2D(map, vUv + px*vec2(i<2?-1.:1., mod(float(i),2.)<.5?-1.:1.)).rgb, 0.);
        c *= .25;
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(min(c * smoothstep(threshold, threshold + .5, l), vec3(12.)), 1.);
      }`, { map: { value: null }, px: { value: new THREE.Vector2() }, threshold: { value: this.hdr ? 1.12 : 0.93 } });
    this.down = pass(/* glsl */`
      uniform sampler2D map; uniform vec2 px; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(map, vUv).rgb * 4.;
        c += texture2D(map, vUv + px).rgb + texture2D(map, vUv - px).rgb + texture2D(map, vUv + vec2(px.x,-px.y)).rgb + texture2D(map, vUv - vec2(px.x,-px.y)).rgb;
        gl_FragColor = vec4(c / 8., 1.);
      }`, { map: { value: null }, px: { value: new THREE.Vector2() } });
    this.final = pass(/* glsl */`
      uniform sampler2D map, glowA, glowB, glowC;
      uniform float glow, blur, inner, streaks, time, exposure, saturation, underwater, fade, aspect;
      uniform vec3 grade;
      varying vec2 vUv;
      float h(float x){ return fract(sin(x*91.3458)*47453.5453); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
      void main(){
        vec2 uv = vUv;
        if (underwater > 0.) uv += vec2(sin(uv.y*26.+time*3.), cos(uv.x*22.+time*2.4)) * .0035 * underwater;
        vec2 d = uv - .5;
        float edge = smoothstep(1. - inner*1.3, 1.22, length(d*2.));
        vec3 c = texture2D(map, uv).rgb;
        if (blur > .001 && edge > 0.) {
          vec3 sum = c;
          for (int i=1;i<7;i++) sum += texture2D(map, uv - d * (float(i)/6.) * .09 * blur * edge).rgb;
          c = sum / 7.;
        }
        if (glow > 0.) c += (texture2D(glowA, uv).rgb*.55 + texture2D(glowB, uv).rgb*.5 + texture2D(glowC, uv).rgb*.45) * glow;
        if (streaks > .001) {
          vec2 q = d * vec2(aspect, 1.);
          float a = atan(q.y, q.x), r = length(q) / length(vec2(aspect,1.)*.5);
          float cell = floor(a*42.);
          float on = step(.78, h(cell + floor(time*9. + h(cell)*7.)*13.));
          float thin = smoothstep(.5, 0., abs(fract(a*42.)-.5));
          float run = fract(r*1.6 - time*(2.6 + h(cell)) + h(cell*3.));
          c += vec3(.85,.93,1.) * on * thin * smoothstep(.5, .95, r) * smoothstep(0., .3, run) * smoothstep(1., .6, run) * streaks * .55;
        }
        c = mix(c, c*vec3(.45,.85,.95) + vec3(.0,.02,.035), underwater*.85);
        c *= exposure * grade;
        c = aces(c * .92);
        float l = dot(c, vec3(.299,.587,.114));
        c = clamp(mix(vec3(l), c, saturation), 0., 1.);
        c *= 1. - .22*smoothstep(.75, 1.45, length(d*2.));
        c = pow(c, vec3(1./2.2));
        c += (h(dot(gl_FragCoord.xy, vec2(.0673,.1137))) - .5) / 255.;
        gl_FragColor = vec4(c * fade, 1.);
      }`, {
      map: { value: null }, glowA: { value: null }, glowB: { value: null }, glowC: { value: null },
      glow: { value: 0 }, blur: { value: 0 }, inner: { value: 0.2 }, streaks: { value: 0 }, time: { value: 0 }, exposure: { value: 1 },
      saturation: { value: 1 }, grade: { value: new THREE.Vector3(1, 1, 1) }, underwater: { value: 0 }, fade: { value: 1 }, aspect: { value: 1 },
    });
    this.targets = [];
    this.scene = null;
  }

  /** glowScale: 0 off, 0.25 half quality, 0.5 full */
  setSize(width, height, { samples = 4, glowScale = 0.5 } = {}) {
    this.dispose();
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const make = (w, h, extra = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, depthBuffer: false, ...extra });
    this.scene = make(width, height, { depthBuffer: true, samples });
    this.glowScale = glowScale;
    if (glowScale > 0) {
      let w = Math.round(width * glowScale), h = Math.round(height * glowScale);
      for (let i = 0; i < 3; i++) { this.targets.push(make(w, h)); w >>= 1; h >>= 1; }
    }
  }

  dispose() {
    this.scene?.dispose();
    for (const t of this.targets) t.dispose();
    this.targets = [];
    this.scene = null;
  }

  draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.camera);
  }

  render(scene, camera, fx) {
    const r = this.renderer;
    r.info.reset();
    r.setRenderTarget(this.scene);
    r.render(scene, camera);
    const u = this.final.uniforms;
    u.map.value = this.scene.texture;
    if (this.targets.length) {
      let src = this.scene;
      this.bright.uniforms.map.value = src.texture;
      this.bright.uniforms.px.value.set(0.5 / this.targets[0].width, 0.5 / this.targets[0].height);
      this.draw(this.bright, this.targets[0]);
      for (let i = 1; i < 3; i++) {
        this.down.uniforms.map.value = this.targets[i - 1].texture;
        this.down.uniforms.px.value.set(1 / this.targets[i - 1].width, 1 / this.targets[i - 1].height);
        this.draw(this.down, this.targets[i]);
      }
      u.glowA.value = this.targets[0].texture; u.glowB.value = this.targets[1].texture; u.glowC.value = this.targets[2].texture;
      u.glow.value = 1;
    } else u.glow.value = 0;
    for (const k of ['blur', 'inner', 'streaks', 'time', 'exposure', 'saturation', 'underwater', 'fade', 'aspect']) if (fx[k] !== undefined) u[k].value = fx[k];
    if (fx.grade) u.grade.value.fromArray(fx.grade);
    this.draw(this.final, null);
  }
}
