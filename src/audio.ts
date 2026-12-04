import type { Effect } from './model';

export class AudioBed {
  private context?: AudioContext;
  private output?: GainNode;
  private hum?: GainNode;
  private volume = .42;

  unlock(): void {
    if (!this.context) {
      try {
        const ctx = new AudioContext();
        this.context = ctx;
        this.output = ctx.createGain(); this.output.gain.value = this.volume * .42; this.output.connect(ctx.destination);
        this.hum = ctx.createGain(); this.hum.gain.value = .012; this.hum.connect(this.output);
        for (const frequency of [46.25, 69.3, 92.5, 138.6]) {
          const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = frequency;
          osc.connect(this.hum); osc.start();
        }
      } catch { return; }
    }
    void this.context.resume().catch(() => {});
  }
  setVolume(volume: number): void {
    this.volume = volume;
    if (this.context && this.output) this.output.gain.setTargetAtTime(volume * .42, this.context.currentTime, .07);
  }
  combat(active: boolean): void {
    if (this.context && this.hum) this.hum.gain.setTargetAtTime(active ? .044 : .012, this.context.currentTime, .24);
  }
  private tone(start: number, end: number, time: number, gain: number, wave: OscillatorType = 'triangle', offset = 0): void {
    if (!this.context || !this.output || this.volume === 0) return;
    const ctx = this.context;
    const now = ctx.currentTime + offset;
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = wave; osc.frequency.setValueAtTime(start, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), now + time);
    amp.gain.setValueAtTime(.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + .012);
    amp.gain.exponentialRampToValueAtTime(.0001, now + time);
    osc.connect(amp); amp.connect(this.output);
    osc.start(now); osc.stop(now + time + .014);
  }
  ui(): void { this.tone(367, 288, .12, .18, 'sine'); }
  clear(): void {
    this.tone(146, 146, .43, .17);
    this.tone(220, 220, .53, .19, 'sine', .09);
    this.tone(329, 329, .65, .16, 'sine', .23);
  }
  play(events: Effect[]): void {
    const heard = new Set<string>();
    for (const e of events) {
      if (heard.has(e.type)) continue;
      heard.add(e.type);
      switch (e.type) {
        case 'attack': this.tone(e.size > 70 ? 185 : 385, 66, .115, .18); break;
        case 'impact': this.tone(113, 42, .13, .18, 'triangle'); break;
        case 'dodge': this.tone(220, 475, .16, .12, 'sine'); break;
        case 'skill': this.tone(231, 90, .32, .23); this.tone(479, 180, .29, .1, 'sine', .036); break;
        case 'hurt': this.tone(82, 29, .22, .37, 'sawtooth'); break;
        case 'death': this.tone(167, 55, .19, .1); break;
        case 'heal': this.tone(383, 704, .25, .19, 'sine'); break;
        case 'burst': this.tone(78, 30, .26, .29); break;
        case 'phase': this.tone(99, 27, .9, .29, 'sawtooth'); this.tone(294, 65, .74, .16, 'triangle', .12); break;
      }
    }
  }
}
