/** Procedural chiptune music and effects; starts only after a user gesture. */
class AudioSystem {
  private context?: AudioContext;
  private timer?: ReturnType<typeof setInterval>;
  private step = 0;
  private theme = 'village';
  muted = false;

  unlock(): void {
    try {
      this.context ??= new AudioContext();
      void this.context.resume();
      if (!this.timer) this.timer = setInterval(() => this.beat(), 260);
    } catch { /* Audio is optional on unsupported devices. */ }
  }

  setTheme(theme: string): void { this.theme = theme; }
  toggle(): boolean { this.muted = !this.muted; return this.muted; }

  private tone(hz: number, seconds: number, volume: number, type: OscillatorType = 'triangle'): void {
    const ctx = this.context;
    if (!ctx || ctx.state !== 'running' || this.muted || document.hidden) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, ctx.currentTime);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + seconds + 0.02);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }

  private beat(): void {
    const notes = this.theme === 'ruins' ? [45, 52, 48, 55, 45, 51, 48, 52]
      : this.theme === 'forest' ? [57, 60, 64, 60, 55, 59, 62, 59]
      : [60, 64, 67, 72, 69, 67, 64, 62];
    const note = notes[this.step % notes.length];
    this.tone(440 * 2 ** ((note - 69) / 12), 0.23, 0.035);
    if (this.step % 4 === 0) this.tone(440 * 2 ** ((note - 81) / 12), 0.7, 0.035, 'sine');
    this.step++;
  }

  effect(kind: 'attack' | 'hurt' | 'loot' | 'dash' | 'quest'): void {
    const pitches = { attack: 180, hurt: 85, loot: 880, dash: 330, quest: 660 };
    this.tone(pitches[kind], 0.14, 0.08, kind === 'hurt' ? 'sawtooth' : 'square');
    if (kind === 'quest' || kind === 'loot') {
      setTimeout(() => this.tone(pitches[kind] * 1.5, 0.22, 0.06), 100);
    }
  }
}
export const audio = new AudioSystem();
