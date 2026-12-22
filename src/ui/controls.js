// Thumbs, keys and gamepads all become the same few inputs, stamped with the time they happened.
const clamp = (x) => Math.max(-1, Math.min(1, x));

export function makeControls({ feed, pad, jumpButton, driftButton, stick, knob, dragPx, lefty, active, onPause, onRestart }) {
  const pointers = new Map();
  const keys = new Set();
  let padState = { steer: 0, drift: false, jump: false, pause: false, restart: false };
  const now = () => performance.now();
  const stamp = (e) => (e.timeStamp > 0 && e.timeStamp <= now() + 5 ? e.timeStamp : now());

  const keySteer = () => (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  const touchSteer = () => { for (const p of pointers.values()) if (p.role === 'steer') return p.value; return null; };
  const steerNow = () => touchSteer() ?? (keySteer() || padState.steer);
  const driftNow = () => keys.has('drift') || padState.drift || [...pointers.values()].some((p) => p.role === 'drift');
  const jumpNow = () => keys.has('jump') || padState.jump || [...pointers.values()].some((p) => p.jumping);

  function send(time, extra = {}) {
    feed.push(time, { steer: steerNow(), drift: driftNow(), jumpHeld: jumpNow(), ...extra });
    jumpButton.classList.toggle('down', jumpNow());
    driftButton.classList.toggle('down', driftNow());
  }

  const inside = (el, x, y, grow = 1.15) => {
    const r = el.getBoundingClientRect();
    return Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) <= (r.width / 2) * grow;
  };

  pad.addEventListener('pointerdown', (e) => {
    if (!active()) return;
    e.preventDefault();
    try { pad.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    const x = e.clientX, y = e.clientY;
    const steerSide = lefty() ? x > window.innerWidth / 2 : x < window.innerWidth / 2;
    if (steerSide) {
      for (const [id, p] of pointers) if (p.role === 'steer') pointers.delete(id);
      pointers.set(e.pointerId, { role: 'steer', x0: x, value: 0 });
      stick.style.transform = `translate(${x}px, ${y}px)`;
      knob.style.transform = 'translate(0px, 0px)';
      stick.classList.add('on');
      send(stamp(e));
    } else if (inside(driftButton, x, y, 1.2)) {
      pointers.set(e.pointerId, { role: 'drift', jumping: false });
      send(stamp(e));
    } else {
      // anywhere else on this side is Jump, so a rushed thumb never misses
      pointers.set(e.pointerId, { role: 'jump', jumping: true });
      send(stamp(e), { press: true });
    }
  });

  pad.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p || !active()) return;
    if (p.role === 'steer') {
      const full = dragPx();
      let dx = e.clientX - p.x0;
      // the centre follows a long swipe, so turning back responds at once
      if (dx > full) { p.x0 = e.clientX - full; dx = full; }
      if (dx < -full) { p.x0 = e.clientX + full; dx = -full; }
      p.value = clamp(dx / full);
      knob.style.transform = `translate(${p.value * 44}px, 0px)`;
      send(stamp(e));
    } else if (p.role === 'drift') {
      // slide from Drift onto Jump to jump out of a drift with one thumb
      const on = inside(jumpButton, e.clientX, e.clientY, 1);
      if (on && !p.jumping) { p.jumping = true; send(stamp(e), { press: true }); }
      else if (!on && p.jumping) { p.jumping = false; send(stamp(e)); }
    }
  });

  const lift = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (p.role === 'steer') stick.classList.remove('on');
    send(stamp(e));
  };
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);
  pad.addEventListener('lostpointercapture', lift);

  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ShiftLeft: 'drift', ShiftRight: 'drift', ArrowDown: 'drift', KeyS: 'drift' };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) { onPause(); return; }
    if (e.code === 'KeyR' && !e.repeat) { onRestart(); return; }
    const k = KEYS[e.code];
    if (!k || !active()) return;
    e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    send(stamp(e), k === 'jump' ? { press: true } : {});
  });
  window.addEventListener('keyup', (e) => {
    const k = KEYS[e.code];
    if (k && keys.delete(k)) send(stamp(e));
  });

  return {
    release() {
      pointers.clear(); keys.clear();
      padState = { steer: 0, drift: false, jump: false, pause: padState.pause, restart: padState.restart };
      stick.classList.remove('on');
      send(now());
    },
    /** Called every frame: gamepads have no events to listen to. */
    poll() {
      const gp = [...(navigator.getGamepads?.() || [])].find(Boolean);
      if (!gp) return;
      const b = (i) => !!gp.buttons[i]?.pressed;
      let steer = gp.axes[0] || 0;
      steer = Math.abs(steer) < 0.12 ? 0 : clamp((steer - Math.sign(steer) * 0.12) / 0.85);
      if (b(14)) steer = -1;
      if (b(15)) steer = 1;
      const next = { steer, drift: b(1) || b(2) || b(5) || b(6) || b(7), jump: b(0), pause: b(9), restart: b(3) };
      const was = padState;
      padState = next;
      if (next.pause && !was.pause) onPause();
      if (next.restart && !was.restart) onRestart();
      if (active() && (next.steer !== was.steer || next.drift !== was.drift || next.jump !== was.jump)) send(now(), next.jump && !was.jump ? { press: true } : {});
    },
  };
}
