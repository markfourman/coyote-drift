// Optional picture and music files. Everything works without them.
import * as THREE from 'three';

const image = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });

/** Cross-fades the left and right edges so a panorama wraps without a seam. */
function wrapPanorama(img) {
  const c = document.createElement('canvas');
  const blend = Math.round(img.width * 0.06);
  c.width = img.width - blend; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  for (let i = 0; i < blend; i += 4) {
    g.globalAlpha = 1 - i / blend;
    g.drawImage(img, img.width - blend + i, 0, 4, img.height, i, 0, 4, img.height);
  }
  g.globalAlpha = 1;
  return c;
}

/** Cuts a planet on a black background out into a disc. */
function cutDisc(img) {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) {
    const i = (y * c.width + x) * 4;
    if (d[i] + d[i + 1] + d[i + 2] > 45) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const size = Math.max(x1 - x0, y1 - y0) || c.width;
  const out = document.createElement('canvas');
  out.width = out.height = 1024;
  const o = out.getContext('2d');
  o.beginPath(); o.arc(512, 512, 511, 0, Math.PI * 2); o.clip();
  o.drawImage(c, (x0 + x1) / 2 - size / 2, (y0 + y1) / 2 - size / 2, size, size, 0, 0, 1024, 1024);
  return out;
}

export async function loadAssets() {
  const textures = {}, sounds = {};
  if (window.COYOTE_NO_ASSETS || location.protocol === 'file:') return { textures, sounds };
  try {
    const res = await fetch('assets/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return { textures, sounds };
    const files = (await res.json()).files || [];
    await Promise.all(files.map(async (file) => {
      try {
        const name = file.replace(/\.\w+$/, '');
        if (/\.(mp3|ogg|m4a)$/i.test(file)) {
          const r = await fetch(`assets/${file}`);
          if (r.ok) sounds[name.replace('music-', '')] = await r.arrayBuffer();
          return;
        }
        if (name === 'cover') return;
        let pic = await image(`assets/${file}`);
        if (name === 'sky-clouds' || name === 'ocean-horizon') pic = wrapPanorama(pic);
        if (name === 'space-planet') pic = cutDisc(pic);
        const t = new THREE.Texture(pic);
        t.colorSpace = THREE.SRGBColorSpace;
        if (name.startsWith('road-')) { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8; }
        else t.wrapS = THREE.RepeatWrapping;
        t.needsUpdate = true;
        textures[name === 'space-planet' ? 'planet' : name] = t;
      } catch { /* a missing or broken file is simply skipped */ }
    }));
  } catch { /* offline or no assets folder */ }
  return { textures, sounds };
}
