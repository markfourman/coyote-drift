// All music and sound is made in code, so the game is never silent. MP3 files can replace the music.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export const SONGS = {
  sky: {
    bpm: 172,
    // Am9, Fmaj7, Cmaj7, G6: two bars each
    chords: [[57, 60, 64, 67, 71], [53, 57, 60, 64, 69], [55, 59, 60, 64, 67], [55, 59, 62, 64, 71]],
    roots: [33, 29, 36, 31],
    kick: [0, 10], snare: [4, 12], ghost: [7, 15], hat: [0, 2, 4, 6, 8, 10, 11, 12, 14],
    bass: [[0, 5], [7, 2], [10, 4]], bassType: 'sine',
    keys: [[0, 2], [3, 3], [6, 1], [10, 4], [12, 2]], keysType: 'triangle',
    lead: [76, null, 74, null, 72, null, 71, 72, null, null, 69, null, 71, null, 72, 74],
  },
  ocean: {
    bpm: 140,
    // Dm9, Bbmaj7, Gm9, A7
    chords: [[50, 53, 57, 60, 64], [46, 50, 53, 57, 62], [43, 46, 50, 53, 57], [45, 49, 52, 55, 61]],
    roots: [26, 34, 31, 33],
    kick: [0, 3, 10], snare: [4, 12], ghost: [7, 9, 15], hat: [0, 2, 3, 6, 8, 10, 11, 14],
    bass: [[0, 7], [8, 3], [11, 3]], bassType: 'sine',
    keys: [[2, 4], [5, 2], [8, 3], [11, 1], [14, 2]], keysType: 'sine',
    lead: [74, null, null, 77, null, 76, null, 72, null, null, 69, null, 72, null, 74, null],
  },
  space: {
    bpm: 174,
    // Em, C, Am, B
    chords: [[52, 55, 59, 64, 67], [48, 52, 55, 59, 64], [45, 52, 57, 60, 64], [47, 51, 54, 59, 63]],
    roots: [28, 36, 33, 35],
    kick: [0, 10, 11], snare: [4, 12], ghost: [14], hat: [2, 6, 8, 10, 14],
    bass: [[0, 6], [6, 4], [11, 5]], bassType: 'reese',
    keys: [[0, 0], [1, 2], [2, 4], [3, 1], [4, 3], [5, 0], [6, 2], [7, 4], [8, 1], [9, 3], [10, 0], [11, 2], [12, 4], [13, 1], [14, 3], [15, 2]], keysType: 'square',
    lead: [76, null, null, null, 79, null, null, 78, null, null, 71, null, null, null, 74, null],
  },
};

export class AudioEngine {
  constructor(ctx) {
    this.ctx = ctx;
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -12; out.ratio.value = 6; out.attack.value = 0.003; out.release.value = 0.18;
    out.connect(ctx.destination);
    this.master = g(0.9); this.master.connect(out);
    this.music = g(0.7); this.sfx = g(0.8);
    this.sfx.connect(this.master);
    // one-off sounds sit well above the music; the engine and wind loops do not
    this.shots = g(2.8); this.shots.connect(this.sfx);
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 6500; this.filter.Q.value = 0.6;
    this.lift = g(1);
    this.filter.connect(this.lift); this.lift.connect(this.music); this.music.connect(this.master);
    this.drums = g(1); this.bass = g(1); this.pads = g(1); this.keys = g(1); this.lead = g(0.8);
    for (const b of [this.drums, this.bass, this.pads, this.keys, this.lead]) b.connect(this.filter);

    // one shared echo and a room made from fading noise
    const echo = ctx.createDelay(1); echo.delayTime.value = 0.26;
    const back = g(0.34); echo.connect(back); back.connect(echo); echo.connect(this.filter);
    this.echo = g(0.35); this.echo.connect(echo);
    const len = Math.floor(ctx.sampleRate * 1.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    let seed = 12345;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = rand() * Math.pow(1 - i / len, 3); }
    const room = ctx.createConvolver(); room.buffer = ir;
    const wet = g(0.22); room.connect(wet); wet.connect(this.filter);
    this.room = g(1); this.room.connect(room);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = rand();

    this.song = null; this.step = 0; this.next = 0; this.files = {}; this.fileSource = null; this.loops = null;
  }

  // ---- building blocks
  tone(bus, type, freq, at, dur, vol, { attack = 0.004, slide = 0, send = null, cutoff = 0, detune = 0 } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, at); o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let tail = o;
    if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f); tail = f; }
    tail.connect(g); g.connect(bus);
    if (send) g.connect(send);
    o.start(at); o.stop(at + dur + 0.02);
  }

  hiss(bus, at, dur, vol, { type = 'highpass', freq = 6000, to = 0, q = 0.7, attack = 0.002 } = {}) {
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = type; f.frequency.setValueAtTime(freq, at); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); g.connect(bus);
    src.start(at, (at * 7.13) % 1.5); src.stop(at + dur + 0.02);
  }

  // ---- music
  setSong(id, tempo = 1) {
    this.tempo = tempo;
    if (this.songId === id) return;
    this.songId = id;
    this.song = SONGS[id];
    this.step = 0;
    this.next = this.ctx.currentTime + 0.06;
    this.fileSource?.stop(); this.fileSource = null;
    const buf = this.files[id];
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true; src.connect(this.filter); src.start();
      this.fileSource = src;
    }
  }

  stopSong() { this.songId = null; this.song = null; this.fileSource?.stop(); this.fileSource = null; }

  /** Writes notes a little ahead of time. Call often. */
  schedule(until = this.ctx.currentTime + 0.14) {
    if (!this.song || this.fileSource) return;
    const stepLen = 60 / (this.song.bpm * (this.tempo || 1)) / 4;
    if (this.next < this.ctx.currentTime - 0.2) this.next = this.ctx.currentTime + 0.02;
    while (this.next < until) { this.playStep(this.step++, this.next, stepLen); this.next += stepLen; }
  }

  playStep(step, at, len) {
    const S = this.song;
    const s = step % 16, bar = Math.floor(step / 16), chordIndex = Math.floor(bar / 2) % 4;
    const chord = S.chords[chordIndex], root = S.roots[chordIndex];
    const part = bar % 32;                 // 0-7 opening, 8-23 full, 24-31 with melody and breakdown
    const full = part >= 4, breakdown = part >= 24 && part < 28;

    if (s === 0 && bar % 2 === 0) {
      for (const [i, n] of chord.slice(0, 4).entries()) {
        for (const d of [-9, 9]) this.tone(this.pads, 'sawtooth', NOTE(n), at, len * 31, 0.022, { attack: 0.18, cutoff: this.songId === 'space' ? 900 : 1500, detune: d + i, send: this.room });
      }
    }
    if (!breakdown) {
      if (S.kick.includes(s)) this.tone(this.drums, 'sine', 150, at, 0.16, 0.75, { slide: 44, attack: 0.002 });
      if (S.snare.includes(s)) {
        this.tone(this.drums, 'triangle', 210, at, 0.11, 0.28, { slide: 150 });
        this.hiss(this.drums, at, 0.15, 0.3, { type: 'bandpass', freq: 2100, q: 0.6 });
      }
      if (full && S.ghost.includes(s) && bar % 2 === 1) this.hiss(this.drums, at, 0.06, 0.09, { type: 'bandpass', freq: 2500 });
      if (S.hat.includes(s)) this.hiss(this.drums, at, s % 4 === 2 ? 0.07 : 0.035, s % 4 === 2 ? 0.11 : 0.07, { freq: 8200 });
      if (s === 0 && bar % 8 === 0) this.hiss(this.drums, at, 1.1, 0.13, { freq: 4500 });
    } else if (s % 4 === 0) this.hiss(this.drums, at, 0.05, 0.05, { freq: 9000 });

    for (const [when, steps] of S.bass) {
      if (s !== when) continue;
      const f = NOTE(root + (when === 10 && bar % 2 ? 12 : 0));
      if (S.bassType === 'reese') {
        for (const d of [-14, 14]) this.tone(this.bass, 'sawtooth', f * 2, at, len * steps, 0.12, { detune: d, cutoff: 380 + 260 * ((bar % 4) / 3) });
        this.tone(this.bass, 'sine', f, at, len * steps, 0.32);
      } else {
        this.tone(this.bass, 'sine', f * 2, at, len * steps, 0.36, { slide: f * 2 * (when === 11 ? 0.94 : 1) });
        this.tone(this.bass, 'sawtooth', f * 2, at, len * steps * 0.8, 0.06, { cutoff: 320 });
      }
    }

    for (const [when, note] of S.keys) {
      if (s !== when || (!full && when % 2)) continue;
      const f = NOTE(chord[(note + (bar % 4 === 3 ? 1 : 0)) % chord.length] + 12);
      const space = this.songId === 'space';
      this.tone(this.keys, S.keysType, f, at, space ? len * 1.6 : len * 4, space ? 0.032 : 0.11, { send: this.echo, cutoff: space ? 2600 : 0 });
      if (!space) this.tone(this.keys, 'sine', f * 2, at, len * 2, 0.03);
    }

    // the melody only takes the front when you fly
    const m = S.lead[s];
    if (m && (part >= 8 || this.flying) && bar % 2 === 0) {
      this.tone(this.lead, 'sawtooth', NOTE(m + (bar % 4 === 2 ? -2 : 0)), at, len * 3.4, 0.05, { cutoff: 3200, send: this.echo, attack: 0.02 });
      this.tone(this.lead, 'square', NOTE(m - 12), at, len * 3, 0.025, { cutoff: 1800, send: this.room });
    }
  }

  /** How the music bends to what the car is doing. */
  mood({ flying, boost, under }) {
    const t = this.ctx.currentTime;
    if (flying !== this.flying) {
      this.drums.gain.setTargetAtTime(flying ? 0 : 1, t, flying ? 0.09 : 0.004);
      this.lead.gain.setTargetAtTime(flying ? 1.7 : 0.8, t, 0.1);
      this.pads.gain.setTargetAtTime(flying ? 1.7 : 1, t, 0.15);
      if (!flying && this.flying !== undefined && this.song) this.hiss(this.music, t, 0.9, 0.16, { freq: 3800 });
      this.flying = flying;
    }
    this.filter.frequency.setTargetAtTime(under ? 420 : boost || flying ? 17000 : 6500, t, under ? 0.05 : 0.15);
    this.lift.gain.setTargetAtTime(boost ? 1.28 : 1, t, 0.1);
  }

  volumes({ music, sfx, mute }) {
    const t = this.ctx.currentTime;
    for (const [node, v] of [[this.music, music], [this.sfx, sfx]]) {
      // before anything has played, set it outright so muted really is silent
      if (t < 0.05) node.gain.value = mute ? 0 : v;
      else node.gain.setTargetAtTime(mute ? 0 : v, t, 0.02);
    }
  }

  // ---- engine, wind and tyres run all the time and only change volume
  startLoops() {
    if (this.loops) return;
    const ctx = this.ctx;
    const g = () => { const n = ctx.createGain(); n.gain.value = 0; n.connect(this.sfx); return n; };
    const filt = (type, freq, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
    const engineGain = g(), engineFilter = filt('lowpass', 600, 2);
    engineFilter.connect(engineGain);
    const oscs = [['sawtooth', 1], ['square', 0.503], ['sawtooth', 1.497]].map(([type, ratio]) => {
      const o = ctx.createOscillator(), v = ctx.createGain();
      o.type = type; o.frequency.value = 80 * ratio; v.gain.value = ratio > 1 ? 0.25 : 0.5;
      o.connect(v); v.connect(engineFilter); o.start();
      return { o, ratio };
    });
    const noisy = (filter) => {
      const src = ctx.createBufferSource(), gain = g();
      src.buffer = this.noise; src.loop = true; src.connect(filter); filter.connect(gain); src.start();
      return { gain, filter };
    };
    this.loops = { engineGain, engineFilter, oscs, wind: noisy(filt('bandpass', 900, 0.5)), road: noisy(filt('lowpass', 260)), skid: noisy(filt('bandpass', 2300, 7)) };
  }

  drive({ speed = 0, mode = 'ground', boost = false, drift = false, on = false }) {
    if (!this.loops) return;
    const L = this.loops, t = this.ctx.currentTime;
    const flying = mode === 'flight', ground = mode === 'ground';
    const base = 34 + speed * 1.9 + (boost ? 26 : 0) + (mode === 'air' ? 14 : 0);
    for (const { o, ratio } of L.oscs) o.frequency.setTargetAtTime(base * ratio, t, 0.06);
    L.engineFilter.frequency.setTargetAtTime(260 + speed * 11, t, 0.08);
    L.engineGain.gain.setTargetAtTime(on && mode !== 'fall' ? (flying ? 0.025 : 0.085) : 0, t, flying ? 0.2 : 0.05);
    L.wind.gain.gain.setTargetAtTime(on ? (flying ? 0.34 : boost ? 0.2 : 0.02 * (speed / 40)) : 0, t, 0.12);
    L.wind.filter.frequency.setTargetAtTime(flying ? 700 + speed * 8 : 1300, t, 0.2);
    L.road.gain.gain.setTargetAtTime(on && ground ? 0.16 * Math.min(1, speed / 40) : 0, t, 0.03);
    L.skid.gain.gain.setTargetAtTime(on && drift ? 0.13 : 0, t, 0.02);
  }

  // ---- one-off sounds
  play(name, value = 0) {
    const t = this.ctx.currentTime + 0.005, bus = this.shots;
    const beep = (f, at, dur, vol, type = 'sine', opts) => this.tone(bus, type, f, at, dur, vol, opts);
    switch (name) {
      case 'jump': beep(220, t, 0.16, 0.22, 'triangle', { slide: 520 }); this.hiss(bus, t, 0.14, 0.1, { type: 'bandpass', freq: 900, to: 2600 }); break;
      case 'land': beep(120, t, 0.18, Math.min(0.6, 0.2 + value * 0.015), 'sine', { slide: 45 }); this.hiss(bus, t, 0.12, 0.16, { type: 'lowpass', freq: 900 }); break;
      case 'boost': beep(110, t, 0.7, 0.16, 'sawtooth', { slide: 660, cutoff: 2400 }); this.hiss(bus, t, 0.8, 0.28, { type: 'bandpass', freq: 500, to: 5000, attack: 0.05 }); break;
      case 'driftBoost': beep(330, t, 0.3, 0.14, 'square', { slide: 990, cutoff: 2600 }); break;
      case 'checkpoint': beep(NOTE(79), t, 0.25, 0.14); beep(NOTE(86), t + 0.09, 0.35, 0.14); break;
      case 'ring': beep(NOTE(76 + [0, 2, 4, 7, 9][value]), t, 0.45, 0.2, 'triangle'); beep(NOTE(88 + [0, 2, 4, 7, 9][value]), t, 0.25, 0.07); break;
      case 'perfect': [0, 4, 7, 12, 16].forEach((n, i) => beep(NOTE(72 + n), t + i * 0.05, 0.3, 0.12, 'triangle')); break;
      case 'launch': this.hiss(bus, t, 1.2, 0.3, { type: 'bandpass', freq: 300, to: 3200, attack: 0.08 }); beep(160, t, 0.5, 0.16, 'sawtooth', { slide: 640, cutoff: 1800 }); break;
      case 'fall': beep(420, t, 0.55, 0.18, 'triangle', { slide: 80 }); break;
      case 'crash': this.hiss(bus, t, 0.45, 0.5, { type: 'lowpass', freq: 3200, to: 200 }); beep(150, t, 0.3, 0.35, 'sawtooth', { slide: 40, cutoff: 1400 }); break;
      case 'splash': this.hiss(bus, t, 0.8, 0.45, { type: 'lowpass', freq: 2600, to: 300 }); break;
      case 'finish': [0, 4, 7, 12].forEach((n, i) => beep(NOTE(67 + n), t + i * 0.09, 0.9, 0.16, 'sawtooth', { cutoff: 3000 })); break;
      case 'slam': beep(90, t, 0.25, 0.5, 'sine', { slide: 40 }); this.hiss(bus, t, 0.1, 0.2, { type: 'bandpass', freq: 1500 }); break;
      case 'click': beep(660, t, 0.07, 0.1, 'square', { cutoff: 2200 }); break;
    }
  }
}
