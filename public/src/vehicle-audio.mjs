// Procedural audio: no downloads or recorded vehicle samples required.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function engineSound({ speed = 0, pedal = 0, model = 1, fuel = 100, driving = true } = {}) {
  const v = Math.abs(speed), load = clamp(Math.abs(pedal), 0, 1);
  const electric = model === 13, bike = model >= 12;
  if (!driving || fuel <= 0) return { frequency: 40, harmonic: 80, cutoff: 500, volume: 0 };
  if (electric) {
    // Electric motors are quiet at rest and produce a rising whine under load.
    const frequency = 85 + v * 12 + load * 58;
    return { frequency, harmonic: frequency * 2, cutoff: 1200, volume: clamp(v / 8 + load * 0.4, 0, 1) * 0.045 };
  }
  // Approximate RPM with automatic gear changes rather than a flat idle tone.
  const gearSpeed = bike ? 7 : 10;
  const gear = Math.floor(v / gearSpeed);
  const rev = clamp((v - gear * gearSpeed) / gearSpeed + load * 0.3, 0, 1.25);
  const frequency = (bike ? 35 : 29) + rev * (bike ? 94 : 75) + Math.min(gear, 5) * 5;
  return {
    frequency,
    harmonic: frequency * (bike ? 2 : 3),
    cutoff: 210 + rev * 680 + load * 330,
    volume: 0.07 + load * 0.075 + Math.min(v / 30, 1) * 0.035
  };
}

export function createVehicleAudio(getContext = () => globalThis.AudioContext || globalThis.webkitAudioContext) {
  let ctx, engine, pending;
  const ramp = (param, value, time = 0.055) => param.setTargetAtTime(value, ctx.currentTime, time);
  function init() {
    if (ctx) return ctx;
    const Audio = getContext();
    if (!Audio) return null;
    try {
      ctx = new Audio();
    } catch {
      return null;
    }
    return ctx;
  }
  // Web Audio must be created/resumed from a real user gesture on mobile, too.
  function unlock() {
    const a = init();
    if (!a || a.state === 'closed') return Promise.resolve(false);
    if (a.state === 'running') return Promise.resolve(true);
    if (!pending) {
      try {
        pending = Promise.resolve(a.resume()).then(() => a.state === 'running', () => false).finally(() => { pending = null; });
      } catch { return Promise.resolve(false); }
    }
    return pending;
  }
  function createEngine() {
    const low = ctx.createOscillator(), high = ctx.createOscillator();
    const mix = ctx.createGain(), filter = ctx.createBiquadFilter(), volume = ctx.createGain();
    low.type = 'triangle';
    high.type = 'sawtooth';
    low.frequency.value = 30;
    high.frequency.value = 90;
    mix.gain.value = 0.32;
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    filter.Q.value = 0.8;
    volume.gain.value = 0;
    low.connect(filter);
    high.connect(mix);
    mix.connect(filter);
    filter.connect(volume);
    volume.connect(ctx.destination);
    low.start();
    high.start();
    return { low, high, filter, volume };
  }
  function update(state) {
    if (!ctx || ctx.state !== 'running') return;
    const sound = engineSound(state);
    if (!engine && !sound.volume) return;
    if (!engine) engine = createEngine();
    ramp(engine.low.frequency, sound.frequency);
    ramp(engine.high.frequency, sound.harmonic);
    ramp(engine.filter.frequency, sound.cutoff);
    ramp(engine.volume.gain, sound.volume, 0.045);
  }
  function silence() {
    if (engine && ctx.state !== 'closed') ramp(engine.volume.gain, 0, 0.025);
  }
  function tone(hz, duration, gain, type = 'sine', cutoff = 2200) {
    if (!ctx || ctx.state !== 'running') return;
    const osc = ctx.createOscillator(), amp = ctx.createGain(), filter = ctx.createBiquadFilter();
    const t = ctx.currentTime;
    osc.type = type;
    osc.frequency.value = hz;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.025, duration / 3));
    amp.gain.setValueAtTime(gain, t + duration * 0.68);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    osc.onended = () => { osc.disconnect(); filter.disconnect(); amp.disconnect(); };
    osc.start(t);
    osc.stop(t + duration + 0.015);
  }
  async function horn(model = 1) {
    if (!(await unlock())) return false;
    const bike = model >= 12;
    tone(bike ? 480 : 392, 0.42, 0.20, 'sawtooth', 1850);
    tone(bike ? 570 : 494, 0.42, 0.15, 'triangle', 1850);
    return true;
  }
  return { unlock, update, silence, horn, tone };
}
