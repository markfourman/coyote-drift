// Best times, ghosts and settings stay on the device. The game still runs if storage is blocked.
const KEY = 'coyote-drift-v1';

const fresh = () => ({
  settings: { music: 0.7, sfx: 0.8, mute: false, assist: false, retro: false, reducedMotion: null, quality: 'auto', lefty: false, buttons: 'M', paint: 0, vehicle: 'coupe', zoom: 1, mode: 'hardcore', cues: true, seen: 0 },
  autoQuality: null,
  best: {},
  ghost: {},
});

export function loadSave() {
  const data = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      Object.assign(data.settings, raw.settings);
      // the first visit after Hardcore arrived opens on it
      if (!raw.settings?.seen) { data.settings.mode = 'hardcore'; }
      data.autoQuality = raw.autoQuality ?? null;
      Object.assign(data.best, raw.best);
      Object.assign(data.ghost, raw.ghost);
    }
  } catch { /* blocked or damaged: start fresh */ }
  data.settings.seen = 3;
  return data;
}

export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* blocked or full: keep playing */ }
}

export const slot = (level, assist) => (assist ? `${level}:assist` : level);

export function formatTime(t) {
  if (t === undefined || t === null) return '--:--.--';
  const c = Math.round(t * 100);
  return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}
