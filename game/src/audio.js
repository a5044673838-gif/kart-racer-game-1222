// audio.js — every sound is synthesised with WebAudio: a little engine
// that follows your speed, countdown beeps, pickup chimes, boost whoosh,
// spin thuds and a finish fanfare. No audio files, nothing to load.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  engine(speedRatio, boosting, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 62 + Math.abs(speedRatio) * 165 + (boosting ? 46 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(
      500 + Math.abs(speedRatio) * 1400, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 : 0, t, 0.1);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.12, freq = 900, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  countdown(final) {
    this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12);
  }

  pickup() {
    this.tone(740, 0.09, 'triangle', 0.14);
    this.tone(988, 0.09, 'triangle', 0.14, null, 0.07);
    this.tone(1319, 0.14, 'triangle', 0.14, null, 0.14);
  }

  boost() {
    this.noise(0.45, 0.16, 1400);
    this.tone(300, 0.4, 'sawtooth', 0.07, 760);
  }

  hit() {
    this.tone(180, 0.3, 'square', 0.14, 60);
    this.noise(0.22, 0.14, 500);
  }

  shield() {
    this.tone(620, 0.25, 'sine', 0.13, 930);
  }

  launch() {
    this.tone(520, 0.3, 'triangle', 0.13, 1180);
  }

  lap() {
    this.tone(659, 0.12, 'triangle', 0.14);
    this.tone(880, 0.2, 'triangle', 0.14, null, 0.11);
  }

  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => {
      this.tone(f, 0.32, 'triangle', 0.16, null, i * 0.16);
    });
  }
}
