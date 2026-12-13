// Emberline Tactics — tiny synthesized sound effects (WebAudio, no assets).
// A soft pluck for UI, thuds for hits, a whoosh for arrows, chimes for healing.
let ctx = null;

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function playSound(kind, muted) {
  if (muted) return;
  switch (kind) {
    case 'click': tone(660, 0.07, 'triangle', 0.06); break;
    case 'move': tone(300, 0.12, 'sine', 0.05, 420); break;
    case 'shoot': tone(1200, 0.16, 'sawtooth', 0.04, 300); break;
    case 'hit': tone(160, 0.18, 'square', 0.10, 70); break;
    case 'miss': tone(900, 0.14, 'sine', 0.05, 1400); break;
    case 'fire': tone(220, 0.4, 'sawtooth', 0.08, 60); tone(90, 0.45, 'square', 0.08, 45, 0.03); break;
    case 'heal': tone(784, 0.25, 'sine', 0.08); tone(1175, 0.35, 'sine', 0.07, null, 0.09); break;
    case 'stun': tone(1400, 0.2, 'triangle', 0.07, 700); break;
    case 'death': tone(392, 0.5, 'triangle', 0.09, 98); break;
    case 'turn': tone(523, 0.12, 'triangle', 0.06); tone(784, 0.16, 'triangle', 0.06, null, 0.08); break;
    case 'victory': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.14)); break;
    case 'defeat': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.08, null, i * 0.16)); break;
    default: break;
  }
}
