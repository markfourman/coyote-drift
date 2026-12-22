// ?debug=1 shows every handling number, the next jump's window and how your last press went.
import { TUNING, airTime, gravityFor, windowMs } from '../tuning.js';

export function makeDebug(getRun, rebuild, stats) {
  const box = document.createElement('div');
  box.id = 'debug';
  const out = document.createElement('pre');
  box.appendChild(out);
  const button = (text, fn) => { const b = document.createElement('button'); b.textContent = text; b.onclick = () => fn(b); box.appendChild(b); };
  button('Copy settings', async (b) => {
    const text = JSON.stringify(TUNING, null, 2);
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; }
    catch { const t = document.createElement('textarea'); t.value = text; box.appendChild(t); t.select(); b.textContent = 'Select and copy below'; }
  });
  button('Rebuild track', rebuild);
  button('Hide', () => { box.style.width = box.style.width ? '' : '80px'; box.style.bottom = box.style.bottom ? '' : 'auto'; box.style.height = box.style.height ? '' : '40px'; });
  for (const key of Object.keys(TUNING)) {
    const start = TUNING[key];
    const label = document.createElement('label');
    const name = document.createElement('span'), value = document.createElement('span'), input = document.createElement('input');
    name.textContent = key;
    value.textContent = start;
    input.type = 'range';
    input.min = 0;
    input.max = start * 2 || 1;
    input.step = start / 100 || 0.01;
    input.value = start;
    input.oninput = () => { TUNING[key] = +input.value; value.textContent = +(+input.value).toFixed(4); };
    label.append(name, value, input);
    box.appendChild(label);
  }
  document.body.appendChild(box);
  let tick = 0;
  return () => {
    if (++tick % 10) return;
    const run = getRun();
    if (!run) return;
    const c = run.car, g = run.nextGap();
    const lines = [`speed ${c.v.toFixed(1)} m/s  ${c.mode}`, `at ${c.s.toFixed(0)} m  falls ${run.falls}`];
    if (g) lines.push(`jump ${g.index}: window ${windowMs(g.G, g.speed, gravityFor(run.track.theme), g.rise, run.coyoteTime).toFixed(0)} ms`);
    if (run.lastJump) {
      const j = run.track.gaps[run.lastJump.gap - 1];
      const early = 1000 * (airTime(gravityFor(run.track.theme), j.rise) - (j.G - TUNING.edgeForgive) / j.speed);
      const at = run.lastJump.beforeEdgeMs, centre = (early - run.coyoteTime * 1000) / 2, off = at - centre;
      lines.push(`last press (jump ${j.index}): ${at >= 0 ? `${at.toFixed(0)} ms before` : `${(-at).toFixed(0)} ms after`} edge`);
      lines.push(`${Math.abs(off).toFixed(0)} ms ${off > 0 ? 'early' : 'late'} of the middle`);
    }
    const s = stats();
    lines.push(`draws ${s.calls}  tris ${(s.triangles / 1000).toFixed(0)}k  ${s.fps.toFixed(0)} fps  ${s.quality}`);
    out.textContent = lines.join('\n');
  };
}
