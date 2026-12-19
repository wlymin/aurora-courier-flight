/* Aurora Courier — synthesized sound. No audio files: the twin engines,
   wind, ring chimes and landing fanfare are all WebAudio oscillators
   and filtered noise, started on the first user gesture. */
"use strict";
window.AC = window.AC || {};

AC.Audio = {
  ctx: null, master: null, engineOsc: null, engineGain: null,
  windGain: null, muted: false,

  start() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = this.ctx = new Ctx();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);

    // Twin-engine drone: two detuned saws through a low-pass filter.
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 420; filter.Q.value = 2;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc = [];
    for (const detune of [-7, 6]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth"; osc.frequency.value = 72; osc.detune.value = detune;
      osc.connect(filter); osc.start();
      this.engineOsc.push(osc);
    }
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineFilter = filter;

    // Wind: looping noise through a band-pass.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass"; band.frequency.value = 640; band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    noise.connect(band); band.connect(this.windGain);
    this.windGain.connect(this.master);
    noise.start();
  },

  /* Called every frame with throttle 0..1 and airspeed m/s. */
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 58 + throttle * 74 : 0;
    for (const osc of this.engineOsc) osc.frequency.setTargetAtTime(rpm, t, 0.12);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 700, t, 0.15);
    this.engineGain.gain.setTargetAtTime(flying ? 0.035 + throttle * 0.05 : 0, t, 0.2);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.11, speed / 900) : 0, t, 0.25);
  },

  tone(freq, at, dur, type, vol) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || "sine"; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.16, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },

  chime() { this.tone(880, 0, 0.5, "sine", 0.18); this.tone(1318, 0.09, 0.65, "sine", 0.15); },
  warn() { this.tone(220, 0, 0.22, "square", 0.07); this.tone(220, 0.28, 0.22, "square", 0.07); },
  thud() {
    this.tone(64, 0, 0.55, "sine", 0.4);
    this.tone(42, 0.05, 0.8, "triangle", 0.35);
  },
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, i * 0.14, 0.7, "triangle", 0.18));
    this.tone(1318, 0.6, 1.1, "sine", 0.16);
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
    return this.muted;
  },
};
