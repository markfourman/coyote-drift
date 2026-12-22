// Screens, level cards, settings and the results slam.
import { ALL } from '../levels/index.js';
import { formatTime, slot } from '../save.js';
import { PAINTS, VEHICLES } from '../look/carModel.js';
import thumbs from '../thumbs.js';
import { COURSES } from '../hc/courses.js';
import { bestKey } from '../hc/game.js';

const $ = (id) => document.getElementById(id);
const FALLBACK = {
  sky: 'linear-gradient(170deg,#3f74c9,#ffc08a 62%,#a97f9f)',
  ocean: 'linear-gradient(180deg,#0d55a8,#b6dcee 52%,#0c5070 54%,#033a52)',
  space: 'radial-gradient(circle at 50% 135%,#1c6cd8 0 42%,#0b2a66 52%,#02030a 68%)',
};

export function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
  document.body.classList.toggle('playing', id === null);
}

const MODE_LIST = [
  { id: 'hardcore', name: 'Hardcore', hint: 'Short, mean obstacle courses with instant retries. Steer with one thumb; Jump and Brake with the other. Hold Jump longer to jump further.' },
  { id: 'relax', name: 'Relax', hint: 'Slide one thumb to steer, touch the other side to jump. In a flight, hold Jump to glide and let go to dive.' },
  { id: 'turbo', name: 'Turbo', hint: 'Twice as fast, with less time to press. Jump on the glowing strips where a track still has them.' },
  { id: 'endless', name: 'Endless', hint: 'Gentle jumps and no timer. Fall and you are back within a couple of seconds.' },
];
export const distanceText = (m) => (m < 1000 ? `${Math.floor(m)} m` : `${(Math.floor(m / 10) / 100).toFixed(2)} km`);

export function renderCards(save, pick, changed) {
  const mode = MODE_LIST.find((m) => m.id === save.settings.mode) || MODE_LIST[0];
  const tabs = $('tabs');
  tabs.textContent = '';
  for (const m of MODE_LIST) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = m.name;
    b.classList.toggle('sel', m === mode);
    b.onclick = () => { save.settings.mode = m.id; changed(); renderCards(save, pick, changed); };
    tabs.appendChild(b);
  }
  $('mode-hint').textContent = mode.hint;

  const box = $('cards');
  box.textContent = '';
  if (mode.id === 'hardcore') { courseCards(box, save, pick); return; }
  const assist = save.settings.assist, first = (MODE_LIST.indexOf(mode) - 1) * 3;
  ALL.slice(first, first + 3).forEach((level, i) => {
    const best = save.best[level.endless ? level.id : slot(level.id, assist)];
    const card = document.createElement('button');
    card.className = 'card';
    card.innerHTML = '<div class="pic"></div><div class="info"><b></b><span class="rank"></span><small class="d"></small><small class="t"></small></div>';
    card.querySelector('.pic').style.background = thumbs[level.theme] ? `url(${thumbs[level.theme]}) center/cover` : FALLBACK[level.theme];
    card.querySelector('b').textContent = `${i + 1}. ${level.name}`;
    card.querySelector('.d').textContent = level.difficulty;
    card.querySelector('.t').textContent = level.endless
      ? (best ? `Longest ${distanceText(best.dist)}` : 'Not driven yet')
      : best ? `Best ${formatTime(best.time)}${assist ? ' (assist)' : ''}` : 'Not finished yet';
    card.querySelector('.rank').textContent = (!level.endless && best?.rank) || '';
    card.addEventListener('click', () => pick(first + i));
    box.appendChild(card);
  });
}

/** A little map of each course: blocks, walls and saws, start on the left. */
function courseMap(course) {
  const c = document.createElement('canvas');
  c.width = 420; c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = course.sky === 'ocean' ? '#12415c' : '#3d3566';
  g.fillRect(0, 0, c.width, c.height);
  const all = course.solids;
  const x0 = Math.min(...all.map((s) => s.x0)), x1 = Math.max(...all.map((s) => s.x1));
  const f0 = Math.min(...all.map((s) => s.f0)), f1 = Math.max(...all.map((s) => s.f1));
  // forward runs left to right
  const k = Math.min((c.width - 24) / (f1 - f0), (c.height - 24) / (x1 - x0));
  const ox = (c.width - (f1 - f0) * k) / 2, oy = (c.height - (x1 - x0) * k) / 2;
  const box = (s, fill) => { g.fillStyle = fill; g.fillRect(ox + (s.f0 - f0) * k, oy + (s.x0 - x0) * k, (s.f1 - s.f0) * k, Math.max(3, (s.x1 - s.x0) * k)); };
  const green = course.sky === 'ocean' ? '#2fc9b4' : '#35c43a';
  for (const s of all) box(s, { deck: green, crumble: '#e0ae66', move: '#4f86ff', wall: '#ff7a1a' }[s.kind]);
  g.fillStyle = '#ff3b3b';
  const dot = (x, f, r) => { g.beginPath(); g.arc(ox + (f - f0) * k, oy + (x - x0) * k, Math.max(3, r * k), 0, 7); g.fill(); };
  for (const h of course.saws) dot(h.x, h.f, h.r);
  for (const h of course.spikes) box(h, '#f4f4f4');
  for (const h of course.crushers) box(h, '#ff3b3b');
  for (const w of course.sweepers) { g.strokeStyle = '#ff3b3b'; g.lineWidth = 3; g.beginPath(); g.arc(ox + (w.f - f0) * k, oy + (w.x - x0) * k, w.len * k, 0, 7); g.stroke(); }
  box(course.goal, '#ffffff');
  return c.toDataURL();
}

function courseCards(box, save, pick) {
  const assist = save.settings.assist;
  COURSES.forEach((course, i) => {
    const best = save.best[bestKey(course, assist)];
    const card = document.createElement('button');
    card.className = 'card';
    card.innerHTML = '<div class="pic"></div><div class="info"><b></b><span class="rank"></span><small class="d"></small><small class="t"></small></div>';
    card.querySelector('.pic').style.background = `url(${courseMap(course)}) center/contain no-repeat ${course.sky === 'ocean' ? '#12415c' : '#3d3566'}`;
    card.querySelector('b').textContent = `${i + 1}. ${course.name}`;
    card.querySelector('.d').textContent = course.difficulty;
    card.querySelector('.t').textContent = best ? `Best ${formatTime(best.time)}${assist ? ' (assist)' : ''}` : 'Not beaten yet';
    card.querySelector('.rank').textContent = best?.rank || '';
    card.addEventListener('click', () => pick(i, true));
    box.appendChild(card);
  });
}

/** One card per ride. pictures: id -> image address. */
export function renderGarage(pictures, chosen, pick) {
  const box = $('rides');
  box.textContent = '';
  for (const v of VEHICLES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'ride';
    card.classList.toggle('sel', v.id === chosen);
    card.setAttribute('aria-pressed', v.id === chosen);
    const img = document.createElement('img');
    img.alt = '';
    if (pictures[v.id]) img.src = pictures[v.id];
    const name = document.createElement('b');
    name.textContent = v.name;
    const note = document.createElement('small');
    note.textContent = v.note;
    card.append(img, name, note);
    card.addEventListener('click', () => pick(v.id));
    box.appendChild(card);
  }
}

export function bindSettings(settings, changed) {
  const range = (id, key) => { $(id).value = settings[key]; $(id).oninput = (e) => { settings[key] = +e.target.value; changed(key); }; };
  const check = (id, key, value = settings[key]) => { $(id).checked = !!value; $(id).onchange = (e) => { settings[key] = e.target.checked; changed(key); }; };
  const seg = (id, key, options, paint) => {
    const box = $(id);
    box.textContent = '';
    for (const [value, label, colour] of options) {
      const b = document.createElement('button');
      b.type = 'button';
      if (paint) { b.className = 'swatch'; b.style.background = colour; b.setAttribute('aria-label', label); } else b.textContent = label;
      b.classList.toggle('sel', settings[key] === value);
      b.onclick = () => { settings[key] = value; for (const c of box.children) c.classList.toggle('sel', c === b); changed(key); };
      box.appendChild(b);
    }
  };
  range('s-music', 'music');
  range('s-sfx', 'sfx');
  range('s-zoom', 'zoom');
  check('s-mute', 'mute');
  check('s-assist', 'assist');
  check('s-cues', 'cues');
  check('s-retro', 'retro');
  check('s-motion', 'reducedMotion', settings.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches);
  check('s-lefty', 'lefty');
  seg('s-quality', 'quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Mid'], ['high', 'High']]);
  seg('s-buttons', 'buttons', [['S', 'S'], ['M', 'M'], ['L', 'L']]);
  seg('s-paint', 'paint', PAINTS.map((p, i) => [i, p.name, `#${p.hex.toString(16).padStart(6, '0')}`]), true);
}

export function showResults({ time, best, rank, record, assist, note = '' }, onSlam) {
  $('r-note').textContent = note;
  $('r-time').textContent = formatTime(time);
  $('r-best').textContent = record ? (assist ? 'NEW BEST (ASSIST)' : 'NEW BEST!') : `Best ${formatTime(best)}`;
  $('r-rank').textContent = rank;
  for (const [i, id] of ['r-time', 'r-best', 'r-rank'].entries()) {
    const el = $(id);
    el.classList.remove('slam');
    void el.offsetWidth; // restart the animation
    el.classList.add('slam');
    setTimeout(() => onSlam?.(), i * 400);
  }
  show('results');
}
