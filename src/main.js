// Start-up and the game loop.
import { TUNING } from './tuning.js';
import { ALL } from './levels/index.js';
import { Endless, buildStretches } from './endless.js';
import { buildTrack } from './track.js';
import { Run } from './sim.js';
import { botRun, makeBot, rankFor } from './bot.js';
import { InputFeed, Stepper } from './loop.js';
import { View, QUALITY } from './look/view.js';
import { PAINTS, VEHICLES } from './look/carModel.js';
import { vehiclePictures } from './ui/garage.js';
import { AudioEngine } from './audio/audio.js';
import { makeControls } from './ui/controls.js';
import { show, renderCards, bindSettings, showResults, distanceText, renderGarage } from './ui/menus.js';
import { makeDebug } from './ui/debug.js';
import { loadSave, writeSave, slot, formatTime } from './save.js';
import { loadAssets } from './assets.js';
import { HcGame, bestKey } from './hc/game.js';
import { COURSES } from './hc/courses.js';
import { jumpCue } from './ui/prompt.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const save = loadSave();
const settings = save.settings;
const feed = new InputFeed();
const stepper = new Stepper(performance.now());
const BUTTON_PX = { S: 96, M: 112, L: 132 };

let view, run, track, road = null, botTime, controls, audio = null, assets = { textures: {}, sounds: {} };
let state = 'loading';      // title, levels, play, pause, results
let back = 'title';         // where Settings returns to
let levelIndex = -1, builtFor = '';
let recording = [], ghostData = null, finishedAt = 0, last = performance.now(), alpha = 0;
let frozen = false, debugTick = null, fps = 60, loading = true;
const bestTimes = new Map();
const stretches = new Map();   // endless road pieces, built once
let noted = 0;
let hc = null, hcOn = false;   // the Hardcore courses have their own rules and picture

const calm = () => settings.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
const level = () => ALL[levelIndex];
const tempo = () => (level()?.pace > 1 ? 1.08 : 1);
const driven = () => Math.max(0, Math.floor(run.car.s - track.start.s));

/** A run from the start line. Endless lays a new road each time. */
function newRun() {
  if (!level().endless) { run.reset(); return; }
  road = new Endless(level(), stretches.get(level().id));
  track = road.track;
  run = new Run(track, { assist: settings.assist });
  view.useTrack(track);
}

/** Endless keeps the longest distance you have covered. */
function noteDistance() {
  if (!level()?.endless || !run) return;
  const d = driven(), key = level().id;
  if (d > (save.best[key]?.dist || 0)) { save.best[key] = { dist: d }; writeSave(save); }
}
const qualityName = () => (settings.quality === 'auto' ? save.autoQuality || 'high' : settings.quality);
const vibrate = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };
const nextPaint = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));

function botTimeFor(i, t) {
  const key = `${i}:${JSON.stringify(TUNING)}`;
  if (!bestTimes.has(key)) bestTimes.set(key, botRun(t).time);
  return bestTimes.get(key);
}

async function load(i, force = false) {
  const want = `${i}:${qualityName()}`;
  if (!force && builtFor === want) return;
  loading = true;
  $('loading').classList.add('on');
  await nextPaint();
  noteDistance();
  levelIndex = i;
  document.body.classList.toggle('endless', !!level().endless);
  if (level().endless) {
    if (!stretches.has(level().id)) stretches.set(level().id, buildStretches(level()));
    road = new Endless(level(), stretches.get(level().id));
    track = road.track;
  } else { road = null; track = buildTrack(level()); }
  view.paint = PAINTS[settings.paint]?.hex ?? PAINTS[0].hex;
  view.setQuality(qualityName(), { ratioScale: view.ratioScale, retro: settings.retro });
  view.load(track, assets.textures, road ? stretches.get(level().id) : null);
  run = new Run(track, { assist: settings.assist });
  botTime = road ? 0 : botTimeFor(i, track);
  builtFor = want;
  applyCues();
  $('loading').classList.remove('on');
  loading = false;
  last = performance.now();
}

/** Jump prompts: the painted zones on the road and the words above the buttons. */
function applyCues() {
  const roads = view.kit ? view.kit.map((k) => k.road) : view.road ? [view.road] : [];
  for (const r of roads) for (const m of r.cues || []) m.visible = settings.cues;
}

function setMode(hardcore) {
  hcOn = hardcore;
  document.body.classList.toggle('hc', hardcore);
  $('drift').textContent = hardcore ? 'BRAKE' : 'DRIFT';
}

async function startHc(i) {
  loading = true;
  $('loading').classList.add('on');
  await nextPaint();
  noteDistance();
  setMode(true);
  document.body.classList.remove('endless');
  view.setQuality(qualityName(), { ratioScale: view.ratioScale, retro: settings.retro });
  if (hc.index !== i) hc.load(i, PAINTS[settings.paint]?.hex ?? PAINTS[0].hex);
  restartHc();
  $('loading').classList.remove('on');
  loading = false;
}

/** A fresh visit: the try count starts again. */
function restartHc() {
  controls.release();
  feed.clear();
  hc.start();
  stepper.reset(performance.now());
  last = performance.now();
  alpha = 0;
  state = 'play';
  show(null);
  $('jump').textContent = 'JUMP';
  $('cue').className = '';
  $('jump').classList.remove('go', 'hold');
  audio?.setSong(hc.course.sky, 1.14);
}

function hcWin(result) {
  state = 'results';
  controls.release();
  const next = `S-rank ${formatTime(result.par * 1.25)} · ${result.tries} ${result.tries === 1 ? 'try' : 'tries'}`;
  showResults({ time: result.time, best: result.best, rank: result.rank, record: result.record, assist: settings.assist, note: next }, () => audio?.play('slam'));
}

// ---- sound
function initAudio() {
  if (audio) { if (audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {}); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phones */ }
    const ctx = new Ctx({ latencyHint: 'interactive' });
    audio = new AudioEngine(ctx);
    audio.startLoops();
    audio.volumes(settings);
    ctx.resume().catch(() => {});
    audio.setSong((level() || ALL[0]).theme, tempo());
    setInterval(() => audio.schedule(), 30);
    for (const [id, data] of Object.entries(assets.sounds)) {
      ctx.decodeAudioData(data.slice(0), (buffer) => {
        audio.files[id] = buffer;
        if (audio.songId === id) { audio.songId = null; audio.setSong(id); }
      }, () => {});
    }
  } catch { audio = null; }
}

// ---- race flow
function startRace() {
  if (hcOn) { restartHc(); return; }
  controls.release();
  feed.clear();
  noteDistance();
  newRun();
  run.assist = settings.assist;
  view.reset();
  stepper.reset(performance.now());
  recording = [];
  ghostData = road ? null : save.ghost[slot(level().id, settings.assist)] || null;
  finishedAt = 0;
  alpha = 0;
  state = 'play';
  show(null);
  audio?.setSong(level().theme, tempo());
}

function pause() {
  if (state !== 'play' || finishedAt) return;
  state = 'pause';
  controls.release();
  noteDistance();
  if (hcOn) {
    const best = save.best[bestKey(hc.course, settings.assist)];
    $('pause-note').textContent = `${hc.course.name}. ${hc.course.note}${best ? ` Best ${formatTime(best.time)}.` : ''}`;
  } else $('pause-note').textContent = road ? `${distanceText(driven())} this run. Longest ${distanceText(save.best[level().id]?.dist || 0)}.` : '';
  $('p-zoom').value = settings.zoom;
  show('paused');
}

function resume() {
  if (state !== 'pause') return;
  controls.release();
  feed.clear();
  stepper.reset(performance.now());
  state = 'play';
  show(null);
}

function toTitle() { noteDistance(); setMode(false); state = 'title'; newRun(); view.reset(); show('title'); }

const paintHex = () => PAINTS[settings.paint]?.hex ?? PAINTS[0].hex;

// ---- the garage
let garageFrom = 'title';
function openGarage(from) {
  garageFrom = from;
  state = 'garage';
  renderGarage(vehiclePictures(paintHex()), settings.vehicle, pickVehicle);
  show('garage');
}
function pickVehicle(id) {
  settings.vehicle = id;
  writeSave(save);
  view.setVehicle(id);
  hc.view.setCar(paintHex(), id);
  audio?.play('click');
  renderGarage(vehiclePictures(paintHex()), id, pickVehicle);
}
function closeGarage() {
  if (garageFrom === 'levels') toLevels();
  else { state = 'title'; show('title'); }
}
function toLevels() {
  controls.release();
  feed.clear();
  noteDistance();
  setMode(false);
  state = 'levels';
  newRun();
  view.reset();
  renderCards(save, async (i, hardcore) => {
    audio?.play('click');
    if (hardcore) { await startHc(i); return; }
    await load(i);
    startRace();
  }, () => writeSave(save));
  $('levels-garage').textContent = `Ride: ${(VEHICLES.find((v) => v.id === settings.vehicle) || VEHICLES[0]).name}`;
  show('levels');
}

function finishRace() {
  const key = slot(level().id, run.assist);
  const time = run.t;
  let rank = rankFor(time, botTime);
  if (run.assist && rank === 'S') rank = 'A';
  const old = save.best[key];
  const record = !old || time < old.time;
  if (record) { save.best[key] = { time, rank }; save.ghost[key] = recording; writeSave(save); }
  state = 'results';
  controls.release();
  showResults({ time, best: record ? time : old.time, rank, record, assist: run.assist }, () => audio?.play('slam'));
}

function onEvent(ev) {
  view.event(ev, run);
  if (ev.type === 'fall') noteDistance();
  if (road && ev.type === 'checkpoint') return;   // endless saves your place without a fuss
  if (ev.type === 'finish') finishedAt = performance.now();
  if (ev.type === 'land') vibrate(12);
  if (ev.type === 'boost') vibrate(30);
  if (ev.type === 'fall') vibrate(60);
  if (!audio) return;
  if (ev.type === 'land') audio.play('land', ev.impact);
  else if (ev.type === 'ring') audio.play('ring', ev.ring);
  else if (ev.type === 'hop') audio.play('jump');
  else if (ev.type === 'fall') { if (track.theme !== 'space') audio.play('fall'); }
  else if (['jump', 'boost', 'driftBoost', 'checkpoint', 'perfect', 'launch', 'finish'].includes(ev.type)) audio.play(ev.type);
}

function step(input) {
  run.step(input);
  if (road) road.ensure(run.car.s);
  else if (!run.finished) {
    const c = run.car;
    while (recording.length <= Math.floor(run.t * 20)) recording.push([Math.round(c.s * 10), Math.round(c.x * 10), Math.round(c.z * 10)]);
  }
  for (const ev of run.events) onEvent(ev);
  run.events.length = 0;
}

function ghostAt(t) {
  if (!ghostData || state !== 'play') return null;
  const k = t * 20, i = Math.floor(k);
  const a = ghostData[i], b = ghostData[i + 1];
  if (!a || !b) return null;
  const f = Math.abs(b[0] - a[0]) > 100 ? 0 : k - i;   // do not slide across a respawn
  return { s: (a[0] + (b[0] - a[0]) * f) / 10, x: (a[1] + (b[1] - a[1]) * f) / 10, z: (a[2] + (b[2] - a[2]) * f) / 10 };
}

// ---- keeping the frame rate
let sample = 0, frames = 0, warm = 1.2, splashWas = 0;
function watchFrameRate(dt) {
  if (dt > 0) fps += (1 / dt - fps) * 0.05;
  if (settings.quality !== 'auto' || settings.retro || document.hidden || frozen) return;
  const testing = state === 'title' && !save.autoQuality;   // first launch
  if (state !== 'play' && !testing) return;
  if (warm > 0) { warm -= dt; return; }
  sample += dt; frames++;
  if (sample < 2) return;
  const average = sample / frames;
  sample = 0; frames = 0; warm = 0.5;
  if (average <= 0.018) { if (testing) { save.autoQuality = view.quality.name; writeSave(save); } return; }
  // sharpness goes first, then one quality level
  const ratio = view.renderer.getPixelRatio();
  if (view.ratioScale > 0.8 && ratio > 1.15) view.setQuality(view.quality.name, { ratioScale: view.ratioScale * 0.78 });
  else if (view.quality.name !== 'low') {
    const next = view.quality.name === 'high' ? 'medium' : 'low';
    view.setQuality(next, { ratioScale: 1 });
    save.autoQuality = next;
    writeSave(save);
    if (testing) load(levelIndex, true);
  } else if (testing) { save.autoQuality = 'low'; writeSave(save); }
}

function draw(dt) {
  const idle = state === 'title' || state === 'levels' || state === 'garage' || (state === 'settings' && back === 'title');
  view.idle = idle;
  view.frame(run, alpha, dt, { ghost: ghostAt(run.t), reducedMotion: calm(), idle });
  view.render({ reducedMotion: calm() });
}

function hud() {
  if (state !== 'play') return;
  if (road) {
    $('timer').textContent = distanceText(driven());
    if (run.t < noted || run.t - noted > 5) { noted = run.t; noteDistance(); }
  } else {
    $('timer').textContent = formatTime(run.t);
    $('progress').firstElementChild.style.width = `${Math.min(100, (run.car.s / track.finishS) * 100)}%`;
  }
  const label = run.car.mode === 'flight' ? 'GLIDE' : 'JUMP';
  if ($('jump').textContent !== label) $('jump').textContent = label;
  const cue = settings.cues && !finishedAt ? jumpCue(run, track) : null;
  const kind = cue?.kind || '';
  if ($('cue').className !== kind) {
    $('cue').className = kind;
    $('cue').firstElementChild.textContent = { ready: 'READY', tap: 'JUMP!', hold: 'HOLD JUMP', release: 'LET GO' }[kind] || '';
    $('jump').classList.toggle('go', kind === 'tap' || kind === 'hold');
    $('jump').classList.toggle('hold', kind === 'release');
  }
  if (cue) $('cue').lastElementChild.style.transform = `scaleX(${cue.left ?? 1})`;
}

function sound() {
  if (!audio) return;
  const live = state === 'play' || state === 'results';
  if (hcOn) {
    const h = hc.sim.car;
    audio.drive({ speed: h.v * 1.8, mode: h.mode === 'ground' ? 'ground' : 'air', boost: h.boostT > 0, drift: false, on: live && h.mode !== 'dead' && !hc.won });
    audio.mood({ flying: false, boost: false, under: false });
    return;
  }
  const c = run.car;
  audio.drive({ speed: c.v, mode: c.mode, boost: c.boostT > 0, drift: c.drifting, on: live });
  // under the sea, and drifting away in space, the music goes distant
  audio.mood({ flying: live && c.mode === 'flight', boost: live && c.boostT > 0, under: live && (view.underwater === 1 || (track.theme === 'space' && c.mode === 'fall')) });
  if (view.underwater && !splashWas) audio.play('splash');
  splashWas = view.underwater;
}

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (loading || frozen) return;
  controls.poll();
  const running = state === 'play' || state === 'results';
  const still = state === 'pause' || (state === 'settings' && back === 'pause');
  if (hcOn) {
    if (running) alpha = stepper.advance(now, feed, (input) => hc.step(input));
    hc.draw(alpha, still ? 0 : dt, calm());
    if (state === 'play') hc.hud();
  } else {
    if (running) alpha = stepper.advance(now, feed, step);
    if (state === 'play' && finishedAt && now - finishedAt > 1300) finishRace();
    draw(still ? 0 : dt);
    hud();
  }
  sound();
  watchFrameRate(dt);
  debugTick?.();
}

// ---- settings
function applyLook() {
  document.body.classList.toggle('lefty', settings.lefty);
  document.documentElement.style.setProperty('--btn', `min(${BUTTON_PX[settings.buttons] || 112}px, 30vmin)`);
  // never smaller than the 96 px the plan asks for, unless the screen is tiny
  if (Math.min(innerWidth, innerHeight) >= 320) document.documentElement.style.setProperty('--btn', `${BUTTON_PX[settings.buttons] || 112}px`);
}

function settingChanged(key) {
  writeSave(save);
  if (key === 'music' || key === 'sfx' || key === 'mute') audio?.volumes(settings);
  if (key === 'lefty' || key === 'buttons') applyLook();
  if (key === 'paint') { view.setPaint(PAINTS[settings.paint].hex); hc.view.car?.setPaint(PAINTS[settings.paint].hex); }
  if (key === 'cues') { applyCues(); $('cue').className = ''; $('jump').classList.remove('go', 'hold'); }
  if (key === 'retro') view.setQuality(view.quality.name, { retro: settings.retro });
  if (key === 'zoom') { view.chase.zoom = settings.zoom; view.chase.fresh = true; hc.view.zoom = settings.zoom; }
  if (key === 'quality') { view.setQuality(qualityName(), { ratioScale: 1 }); warm = 1; }
  // turning Assist on part way through a run marks that run as assisted
  if (key === 'assist' && settings.assist && run) run.assist = true;
  // a Hardcore try cannot change its rules part way, so it starts over
  if (key === 'assist' && hcOn) hc.retry(false);
}

function openSettings(from) {
  back = from;
  state = 'settings';
  bindSettings(settings, settingChanged);
  show('settings');
}
async function closeSettings() {
  state = back === 'pause' ? 'pause' : 'title';
  show(back === 'pause' ? 'paused' : 'title');
  if (state === 'title') await load(levelIndex);
}

async function boot() {
  try {
    view = new View($('view'));
  } catch {
    $('loading').textContent = 'This game needs WebGL 2. Try an up-to-date Chrome or Safari.';
    $('loading').classList.add('on');
    return;
  }
  view.chase.zoom = settings.zoom;
  view.vehicle = settings.vehicle;
  hc = new HcGame({ view, save, sound: (name, value) => audio?.play(name, value), vibrate, onWin: hcWin });
  const size = () => { view.resize(innerWidth, innerHeight); applyLook(); if (frozen) draw(0); };
  addEventListener('resize', size);
  size();
  assets = await loadAssets();

  controls = makeControls({
    feed, pad: $('pad'), jumpButton: $('jump'), driftButton: $('drift'), stick: $('stick'), knob: $('stick').firstElementChild,
    dragPx: () => TUNING.dragPx, lefty: () => settings.lefty,
    active: () => state === 'play',
    onPause: () => (state === 'pause' ? resume() : pause()),
    onRestart: () => {
      // in Hardcore, R is the instant retry and keeps counting your tries
      if (hcOn && state === 'play') hc.retry();
      else if (state === 'play' || state === 'pause' || state === 'results') startRace();
    },
  });

  const click = (id, fn) => $(id).addEventListener('click', () => { initAudio(); audio?.play('click'); fn(); });
  click('play', toLevels);
  click('open-garage', () => openGarage('title'));
  click('levels-garage', () => openGarage('levels'));
  click('garage-done', closeGarage);
  click('open-settings', () => openSettings('title'));
  click('settings-done', closeSettings);
  click('resume', resume);
  click('restart', startRace);
  click('pause-settings', () => openSettings('pause'));
  click('quit', toLevels);
  click('retry', startRace);
  // the next track of the same kind
  click('next', async () => {
    if (hcOn) { await startHc((hc.index + 1) % COURSES.length); return; }
    await load(levelIndex - (levelIndex % 3) + ((levelIndex + 1) % 3));
    startRace();
  });
  $('retry-btn').addEventListener('pointerdown', (e) => { e.preventDefault(); if (hcOn && state === 'play') { feed.clear(); hc.retry(); } });
  $('p-zoom').addEventListener('input', (e) => { settings.zoom = +e.target.value; settingChanged('zoom'); });
  addEventListener('keydown', (e) => {
    const step = e.key === '-' ? 0.1 : e.key === '=' || e.key === '+' ? -0.1 : 0;   // - zooms out, = zooms in
    if (!step) return;
    settings.zoom = Math.round(Math.min(1.8, Math.max(0.7, settings.zoom + step)) * 100) / 100;
    $('p-zoom').value = $('s-zoom').value = settings.zoom;
    settingChanged('zoom');
  });
  click('r-tracks', toLevels);
  $('pause-btn').addEventListener('click', pause);
  document.querySelector('[data-go="title"]').addEventListener('click', toTitle);

  for (const type of ['contextmenu', 'gesturestart', 'dblclick', 'selectstart']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  // stop the page scrolling or zooming under a thumb
  for (const type of ['touchstart', 'touchmove']) $('pad').addEventListener(type, (e) => e.preventDefault(), { passive: false });
  addEventListener('keydown', initAudio, { once: true });
  addEventListener('pointerup', () => { if (audio && audio.ctx.state !== 'running' && !document.hidden) audio.ctx.resume().catch(() => {}); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); audio?.ctx.suspend().catch(() => {}); } else { audio?.ctx.resume().catch(() => {}); last = performance.now(); }
  });
  addEventListener('blur', () => controls.release());
  addEventListener('pagehide', noteDistance);
  $('view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); });
  $('view').addEventListener('webglcontextrestored', () => load(levelIndex, true));

  await load(0);
  state = 'title';
  show('title');
  if (params.has('debug')) {
    debugTick = makeDebug(() => run, async () => {
      await load(levelIndex, true);
      if (!hcOn && (state === 'play' || state === 'pause')) startRace();
    }, () => ({ ...view.stats(), fps, quality: view.quality.name }));
  }
  if (params.has('test')) exposeForTests();
  requestAnimationFrame(frame);
}

/** Hooks for automated screenshots and checks (?test=1). */
function exposeForTests() {
  let drive = null;
  window.__coyote = {
    get state() { return state; }, get run() { return run; }, get track() { return track; }, get audio() { return audio; }, get fps() { return fps; }, view, feed, settings, save, QUALITY, AudioEngine,
    freeze(on = true) { frozen = on; last = performance.now(); },
    async start(i, quality) { if (quality) settings.quality = quality; await load(i); startRace(); drive = makeBot(run); },
    /** Lets the bot drive until the car reaches distance s (or for `seconds`), then draws one frame. */
    drive({ to = Infinity, seconds = 60, hold = null, render = true } = {}) {
      drive ||= makeBot(run);
      let n = 0;
      const max = Math.round(seconds * 120);
      while (run.car.s < to && n < max && !run.finished) {
        const input = drive();
        if (hold) Object.assign(input, hold);
        step(input);
        n++;
        // keep particles, camera and springs moving as if frames were being drawn
        if (n % 4 === 0) { alpha = 1; view.frame(run, 1, 1 / 30, { reducedMotion: calm() }); }
      }
      alpha = 1;
      if (render) { view.idle = false; view.frame(run, 1, 1 / 60, { reducedMotion: calm() }); for (let i = 0; i < 12; i++) view.render({ reducedMotion: calm() }); hud(); }
      return { s: run.car.s, mode: run.car.mode, t: run.t, falls: run.falls, ...view.stats() };
    },
    get hc() { return hc; },
    startHc,
    draw() { if (hcOn) hc.draw(1, 1 / 60, false); else draw(1 / 60); return view.stats(); },
    finish() { finishRace(); },
  };
}

boot();
