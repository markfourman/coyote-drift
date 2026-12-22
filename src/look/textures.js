// Every surface is painted in code, so the game needs no picture files.
import * as THREE from 'three';

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tiling value noise, 0 to 1. */
export function noise2(seed, period) {
  const r = rng(seed);
  const g = Array.from({ length: period * period }, r);
  const at = (x, y) => g[((y % period) + period) % period * period + (((x % period) + period) % period)];
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = sm(x - xi), fy = sm(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
    return a + (b - a) * fy;
  };
}

export function fbm(seed, base, octaves = 4) {
  const layers = Array.from({ length: octaves }, (_, i) => noise2(seed + i * 17, base << i));
  return (u, v) => {
    let s = 0, w = 0.5, t = 0;
    for (let i = 0; i < octaves; i++) { s += layers[i](u * (base << i), v * (base << i)) * w; t += w; w *= 0.5; }
    return s / t;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTexture(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

/** Turns a painter(u, v) -> [r, g, b, height, rough] into colour, bump and roughness textures. */
function surface(w, h, paint, strength = 2) {
  const col = canvas(w, h), nrm = canvas(w, h), rgh = canvas(w, h);
  const cd = new ImageData(w, h), nd = new ImageData(w, h), rd = new ImageData(w, h);
  const height = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const [r, g, b, ht, ro] = paint((x + 0.5) / w, (y + 0.5) / h);
      cd.data.set([r, g, b, 255], i * 4);
      height[i] = ht;
      const q = Math.max(0, Math.min(255, ro * 255));
      rd.data.set([q, q, q, 255], i * 4);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const dx = (height[y * w + ((x + 1) % w)] - height[y * w + ((x - 1 + w) % w)]) * strength;
      const dy = (height[((y + 1) % h) * w + x] - height[((y - 1 + h) % h) * w + x]) * strength;
      const l = Math.hypot(dx, dy, 1);
      nd.data.set([(-dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], i * 4);
    }
  }
  col.getContext('2d').putImageData(cd, 0, 0);
  nrm.getContext('2d').putImageData(nd, 0, 0);
  rgh.getContext('2d').putImageData(rd, 0, 0);
  return { map: toTexture(col), normalMap: toTexture(nrm, { srgb: false }), roughnessMap: toTexture(rgh, { srgb: false }) };
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Road tops. u runs across the road, v along it; one repeat is half a road width long. */
export function roadSurface(theme, size = 512) {
  const n = fbm(5, 8, 5), fine = noise2(9, 128), r = rng(3);
  const tone = Array.from({ length: 64 }, r);
  if (theme === 'sky') {
    const cream = [236, 222, 190], terra = [190, 96, 62];
    return surface(size, size / 2, (u, v) => {
      const tx = u * 4, ty = v * 2;
      const ix = Math.floor(tx), iy = Math.floor(ty);
      const fx = tx - ix, fy = ty - iy;
      const d = Math.min(fx, 1 - fx, fy, 1 - fy);
      const bevel = step(0.012, 0.07, d);
      const grain = n(u, v * 0.5), speck = fine(u * 128, v * 64);
      const base = (ix + iy) % 2 ? terra : cream;
      let c = base.map((k) => k * (0.86 + 0.2 * grain + 0.06 * (tone[(iy * 4 + ix) % 64] - 0.5)));
      if (speck > 0.78) c = c.map((k) => k * 0.86);
      c = mix([112, 94, 80], c, bevel);
      return [...c, bevel * 1.0 + grain * 0.25 + speck * 0.06, 0.62 + 0.25 * (1 - bevel) + 0.1 * grain];
    }, 2.2);
  }
  if (theme === 'ocean') {
    return surface(size, size / 2, (u, v) => {
      const lane = u * 6, ix = Math.floor(lane), fx = lane - ix;
      const row = v * 2 + (ix % 2) * 0.5, fy = row - Math.floor(row);
      const d = Math.min(fx, 1 - fx, fy * 2, (1 - fy) * 2);
      const gapK = step(0.015, 0.06, d);
      const teal = ix === 0 || ix === 5;
      const grain = n(u, v * 0.5), streak = fine(u * 128, v * 4);
      let c = (teal ? [22, 134, 148] : [208, 214, 212]).map((k) => k * (0.88 + 0.14 * grain + 0.08 * (streak - 0.5)));
      c = mix([54, 74, 82], c, gapK);
      const wet = step(0.45, 0.62, n(u * 2 % 1, v));
      c = c.map((k) => k * (1 - 0.16 * wet));
      return [...c, gapK * 0.8 + streak * 0.12, 0.42 - 0.34 * wet + 0.2 * (1 - gapK)];
    }, 1.8);
  }
  // space: dark glass with a fine grid
  return surface(size, size / 2, (u, v) => {
    const gx = u * 8, gy = v * 4;
    const dx = Math.abs(gx - Math.round(gx)), dy = Math.abs(gy - Math.round(gy));
    const line = 1 - step(0.008, 0.03, Math.min(dx, dy));
    const grain = n(u, v * 0.5);
    const c = mix([14, 19, 34].map((k) => k * (0.7 + 0.8 * grain)), [44, 74, 118], line);
    return [...c, 1 - line * 0.5 + grain * 0.05, 0.12 + 0.1 * grain + 0.3 * line];
  }, 1.0);
}

/** Glowing grid for the glass road. */
export function spaceGlow(size = 512) {
  const c = canvas(size, size / 2), g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size / 2);
  g.strokeStyle = 'rgba(70,150,255,0.55)';
  g.lineWidth = 2;
  for (const x of [0.02, 0.98]) { g.beginPath(); g.moveTo(x * size, 0); g.lineTo(x * size, size / 2); g.stroke(); }
  g.strokeStyle = 'rgba(70,150,255,0.3)';
  g.beginPath(); g.moveTo(0, 1); g.lineTo(size, 1); g.stroke();
  g.fillStyle = 'rgba(120,200,255,0.75)';
  for (let y = 16; y < size / 2; y += 64) g.fillRect(size / 2 - 3, y, 6, 30);
  return toTexture(c);
}

export function sideSurface(theme, size = 256) {
  const n = fbm(11, 6, 5), fine = noise2(21, 64);
  const colours = { sky: [[176, 148, 122], [86, 66, 56]], ocean: [[196, 204, 204], [44, 66, 74]], space: [[52, 60, 80], [12, 14, 24]] }[theme];
  return surface(size, size, (u, v) => {
    const ty = v * 3, row = Math.floor(ty), fy = ty - row;
    const tx = u * 2 + (row % 2) * 0.5, fx = tx - Math.floor(tx);
    const d = Math.min(fx * 2, (1 - fx) * 2, fy, 1 - fy);
    const k = step(0.02, 0.11, d);
    const grain = n(u, v), speck = fine(u * 64, v * 64);
    let c = colours[0].map((q) => q * (0.72 + 0.45 * grain + 0.12 * (speck - 0.5)));
    c = mix(colours[1], c, k);
    return [...c, k + grain * 0.6 + speck * 0.15, theme === 'space' ? 0.35 : 0.85];
  }, 2.5);
}

/** A soft round cloud puff with lumpy edges. */
export function puffTexture(seed = 4, size = 256) {
  const c = canvas(size, size), g = c.getContext('2d');
  const d = new ImageData(size, size);
  const n = fbm(seed, 4, 5);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const r = Math.hypot((u - 0.5) * 2, (v - 0.54) * 2.5);
      const k = n(u, v);
      const a = step(0.02, 0.55, 1 - r + (k - 0.55) * 1.25) * step(0, 0.22, 1 - Math.hypot(u - 0.5, v - 0.5) * 2);
      const shade = Math.min(1, Math.max(0, 1.05 - v * 0.75 + (k - 0.5) * 0.7));
      d.data.set([shade * 255, shade * 255, shade * 255, a * 255], (y * size + x) * 4);
    }
  }
  g.putImageData(d, 0, 0);
  return toTexture(c, { srgb: false, repeat: false });
}

/** Soft dot used by sparks, spray and dust. */
export function dotTexture(size = 64) {
  const c = canvas(size, size), g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return toTexture(c, { srgb: false, repeat: false });
}

/** The crisp shadow under the car. */
export function shadowTexture(size = 256) {
  const c = canvas(size, size), g = c.getContext('2d');
  const s = size;
  g.filter = 'blur(3px)';
  g.fillStyle = '#000';
  const round = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x * s, y * s, w * s, h * s, r * s); g.fill(); };
  round(0.24, 0.07, 0.52, 0.86, 0.17);
  for (const x of [0.14, 0.72]) for (const y of [0.14, 0.66]) round(x, y, 0.14, 0.2, 0.04);
  return toTexture(c, { srgb: false, repeat: false });
}

/** Arrow strip for launch paint and boost pads (white on clear, tinted by material). */
export function chevronTexture(fill = 0.18, size = 256) {
  const c = canvas(size, size), g = c.getContext('2d');
  g.fillStyle = `rgba(255,255,255,${fill})`;
  g.fillRect(0, 0, size, size);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size * 0.035, size);
  g.fillRect(size * 0.965, 0, size * 0.035, size);
  for (let k = 0; k < 2; k++) {
    const y = k * size / 2;
    g.beginPath();
    g.moveTo(size * 0.14, y + size * 0.38);
    g.lineTo(size * 0.5, y + size * 0.08);
    g.lineTo(size * 0.86, y + size * 0.38);
    g.lineTo(size * 0.86, y + size * 0.5);
    g.lineTo(size * 0.5, y + size * 0.22);
    g.lineTo(size * 0.14, y + size * 0.5);
    g.closePath();
    g.fill();
  }
  return toTexture(c);
}

export function checkerTexture() {
  const c = canvas(256, 64), g = c.getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#11151f' : '#f6f3ea'; g.fillRect(x * 32, y * 32, 32, 32); }
  return toTexture(c);
}

export function bannerTexture(text, bg = '#0d1b3d', fg = '#ffd34d') {
  const c = canvas(512, 128), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.fillStyle = fg;
  g.font = 'italic 900 84px "Arial Black", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 70, 480);
  return toTexture(c, { repeat: false });
}
