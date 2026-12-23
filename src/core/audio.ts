/** Dźwięki syntezowane w przeglądarce (brak plików audio, brak płatnych API). */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxGain!: GainNode;
  private musicGain!: GainNode;
  private engOsc: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private skidSrc: AudioBufferSourceNode | null = null;
  private skidGain: GainNode | null = null;
  sound = true;
  music = true;
  private musicTimer: number | null = null;
  private step = 0;
  /** muzyka ściszona na czas wymowy lektora */
  ducked = false;

  /** musi być wywołane po geście użytkownika */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.connect(this.master);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);

    // silnik
    this.engOsc = this.ctx.createOscillator();
    this.engOsc.type = 'sawtooth';
    this.engOsc2 = this.ctx.createOscillator();
    this.engOsc2.type = 'square';
    this.engFilter = this.ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 500;
    this.engGain = this.ctx.createGain();
    this.engGain.gain.value = 0;
    this.engOsc.connect(this.engFilter);
    this.engOsc2.connect(this.engFilter);
    this.engFilter.connect(this.engGain);
    this.engGain.connect(this.sfxGain);
    this.engOsc.start();
    this.engOsc2.start();

    // szum (poślizg, uderzenia)
    const len = this.ctx.sampleRate * 1;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.skidSrc = this.ctx.createBufferSource();
    this.skidSrc.buffer = this.noiseBuf;
    this.skidSrc.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSrc.connect(bp);
    bp.connect(this.skidGain);
    this.skidGain.connect(this.sfxGain);
    this.skidSrc.start();
    this.apply();
    this.startMusic();
  }

  duck(on: boolean): void {
    this.ducked = on;
    this.apply();
  }

  apply(): void {
    if (!this.ctx) return;
    this.sfxGain.gain.value = this.sound ? 1 : 0;
    this.musicGain.gain.value = this.sound && this.music ? (this.ducked ? 0.025 : 0.14) : 0;
  }

  /**
   * Silnik z „biegami”: na każdym biegu obroty rosną, przy zmianie lekko spadają.
   * `base` – wysokość dźwięku danego auta (Hz na biegu jałowym).
   */
  setEngine(on: boolean, speedRatio: number, throttle: number, base = 52): void {
    if (!this.ctx || !this.engOsc || !this.engGain || !this.engFilter) return;
    const t = this.ctx.currentTime;
    const r = Math.min(1, Math.max(0, speedRatio));
    const gear = Math.min(3, Math.floor(r * 4));
    const within = r * 4 - gear;
    const f = base + gear * 16 + within * (gear === 0 ? 78 : 56) + throttle * 12;
    this.engOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engOsc2!.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(380 + speedRatio * 900 + throttle * 300, t, 0.05);
    this.engGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.04 + speedRatio * 0.03 : 0, t, 0.08);
  }

  setSkid(v: number): void {
    if (!this.ctx || !this.skidGain) return;
    this.skidGain.gain.setTargetAtTime(Math.min(0.12, v * 0.12), this.ctx.currentTime, 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, delay = 0, slide = 0): void {
    if (!this.ctx || !this.sound) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  coin(big = false): void {
    this.tone(big ? 784 : 988, 0.1, 'square', 0.1);
    this.tone(big ? 1175 : 1319, 0.22, 'square', 0.1, 0.07);
  }
  correct(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.22, i * 0.08));
  }
  /** łagodne „jeszcze nie” – bez brzęczenia jak kara */
  wrong(): void {
    this.tone(392, 0.12, 'sine', 0.14);
    this.tone(330, 0.18, 'sine', 0.14, 0.11);
  }
  fanfare(): void {
    [523, 659, 784, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.22, i * 0.12));
  }
  door(): void {
    this.tone(180, 0.12, 'square', 0.12, 0, 0.6);
    this.tone(120, 0.12, 'square', 0.1, 0.1, 0.8);
  }
  buy(): void {
    [392, 523, 659].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.2, i * 0.07));
  }
  /** zderzenie: chrzęst + metaliczny dźwięk (siła 0–1) */
  crash(power: number): void {
    this.bump(4 + power * 18);
    this.tone(220 + power * 60, 0.18, 'square', 0.1 + power * 0.1, 0.02, 0.5);
    this.tone(1400, 0.1, 'triangle', 0.05 + power * 0.07, 0.04, 0.6);
  }
  repair(): void {
    [392, 330, 392, 523, 659].forEach((f, i) => this.tone(f, 0.1, 'square', 0.12, i * 0.09));
  }
  arrive(): void {
    [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.24, i * 0.1));
    this.tone(1568, 0.5, 'sine', 0.18, 0.45);
  }
  click(): void {
    this.tone(660, 0.05, 'square', 0.08);
  }
  /** klakson auta z ruchu („przepraszam, chcę przejechać”) */
  horn(vol = 1): void {
    this.tone(392, 0.16, 'square', 0.09 * vol);
    this.tone(330, 0.16, 'square', 0.09 * vol);
    this.tone(392, 0.28, 'square', 0.09 * vol, 0.2);
    this.tone(330, 0.28, 'square', 0.09 * vol, 0.2);
  }

  bump(power: number): void {
    if (!this.ctx || !this.sound || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.5, 0.1 + power * 0.03), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    s.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    s.start(t);
    s.stop(t + 0.3);
    this.tone(90, 0.2, 'sine', 0.3, 0, 0.5);
  }

  // prosta, wesoła muzyka w tle (pentatonika)
  private startMusic(): void {
    if (!this.ctx || this.musicTimer !== null) return;
    const scale = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
    const bass = [130.8, 130.8, 174.6, 196, 130.8, 130.8, 196, 164.8];
    const melody = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 7, 5, 4, 2, 4, 3, 4, 5, 4, 2, 1, 0, 1, 2, 4, 2, 0, 1, 2, 0, -1];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.sound || !this.music) return;
      const t = this.ctx.currentTime;
      const note = (f: number, dur: number, type: OscillatorType, vol: number) => {
        const o = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        o.type = type;
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g);
        g.connect(this.musicGain);
        o.start(t);
        o.stop(t + dur + 0.05);
      };
      const m = melody[this.step % melody.length];
      if (m >= 0) note(scale[m], 0.35, 'triangle', 0.5);
      if (this.step % 2 === 0) note(bass[Math.floor(this.step / 4) % bass.length], 0.45, 'sine', 0.6);
      this.step++;
    }, 280);
  }
}
