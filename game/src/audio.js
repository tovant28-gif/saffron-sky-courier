// WebAudio synthesis only — engine hum, ring chimes, gear clunk, splash.
// No audio files, no network. Starts on the first user gesture.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    this.ctx = new AudioContext();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Two detuned saws through a lowpass = little piston engine.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 72;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 36;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    this.engineOsc.connect(filter);
    sub.connect(subGain).connect(filter);
    filter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.sub = sub;
  }

  setEngine(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const gain = this.muted || !flying ? 0 : 0.05 + throttle * 0.11;
    this.engineGain.gain.setTargetAtTime(gain, t, 0.12);
    const freq = 52 + throttle * 78 + speed * 0.22;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.12);
    this.sub.frequency.setTargetAtTime(freq / 2, t, 0.12);
  }

  tone(freq, dur = 0.16, type = 'sine', vol = 0.22, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  ring(combo = 1) {
    const base = 660 + Math.min(combo, 8) * 55;
    this.tone(base, 0.18, 'sine', 0.24);
    this.tone(base * 1.5, 0.26, 'sine', 0.2, 0.07);
  }

  miss() { this.tone(196, 0.3, 'triangle', 0.2); }

  gear() {
    this.tone(140, 0.12, 'square', 0.14);
    this.tone(88, 0.2, 'square', 0.16, 0.1);
  }

  warn() { this.tone(880, 0.12, 'square', 0.1); }

  landed() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.22, i * 0.13));
  }

  crashed() {
    this.tone(110, 0.7, 'sawtooth', 0.26);
    this.tone(73, 0.9, 'triangle', 0.24, 0.08);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
