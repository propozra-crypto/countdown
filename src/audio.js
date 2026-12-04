export class ProceduralAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.volume = 0.45;
    this.muted = false;
    this.noiseBuffer = null;
  }

  unlock() {
    if (!this.context) {
      const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContextClass) return false;
      this.context = new AudioContextClass();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.context.destination);
      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.context.state === 'suspended') this.context.resume();
    return true;
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value) || 0));
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.context.currentTime, 0.03);
  }

  setMuted(value) {
    this.muted = Boolean(value);
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.context.currentTime, 0.03);
  }

  play(name = 'ui', variation = 0) {
    if (this.muted || !this.context || this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const presets = {
      step: { type: 'noise', duration: 0.055, frequency: 0, gain: 0.075, filter: 850 },
      break: { type: 'noise', duration: 0.19, frequency: 0, gain: 0.2, filter: 1450 },
      place: { type: 'tone', duration: 0.11, frequency: 210 + variation * 18, endFrequency: 115, gain: 0.17, wave: 'triangle' },
      pickup: { type: 'tone', duration: 0.19, frequency: 520, endFrequency: 940, gain: 0.16, wave: 'sine' },
      jump: { type: 'tone', duration: 0.16, frequency: 150, endFrequency: 360, gain: 0.13, wave: 'sine' },
      hurt: { type: 'tone', duration: 0.24, frequency: 120, endFrequency: 62, gain: 0.2, wave: 'sawtooth' },
      craft: { type: 'tone', duration: 0.22, frequency: 360, endFrequency: 760, gain: 0.15, wave: 'triangle' },
      ui: { type: 'tone', duration: 0.075, frequency: 470, endFrequency: 580, gain: 0.08, wave: 'sine' },
      smelt: { type: 'noise', duration: 0.09, frequency: 0, gain: 0.04, filter: 520 },
    };
    const preset = presets[name] ?? presets.ui;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(preset.gain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + preset.duration);
    gain.connect(this.master);

    if (preset.type === 'noise') {
      const source = this.context.createBufferSource();
      const filter = this.context.createBiquadFilter();
      source.buffer = this.noiseBuffer;
      source.playbackRate.value = 0.65 + Math.random() * 0.8;
      filter.type = 'lowpass';
      filter.frequency.value = preset.filter;
      source.connect(filter);
      filter.connect(gain);
      source.start(now);
      source.stop(now + preset.duration);
      return;
    }

    const oscillator = this.context.createOscillator();
    oscillator.type = preset.wave;
    oscillator.frequency.setValueAtTime(preset.frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, preset.endFrequency), now + preset.duration);
    oscillator.connect(gain);
    oscillator.start(now);
    oscillator.stop(now + preset.duration);
  }

  _createNoiseBuffer() {
    const length = Math.floor(this.context.sampleRate * 0.25);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    return buffer;
  }
}
