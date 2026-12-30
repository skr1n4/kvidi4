// Звуки: свисток мадам Хуч и удары. Генерируются через WebAudio, файлы не нужны.
let ctx = null;

export function beep(freq = 880, dur = 0.25, type = 'square', vol = 0.12) {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch { /* звук необязателен */ }
}

// Свисток судьи мадам Хуч
export function whistle() {
  beep(2400, 0.12, 'sine', 0.2);
  setTimeout(() => beep(2600, 0.25, 'sine', 0.2), 130);
}

export function thud() { beep(120, 0.2, 'sawtooth', 0.15); }
