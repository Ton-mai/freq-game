/** เสียงทั้งหมดสังเคราะห์สดด้วย Web Audio ไม่มีไฟล์เสียง */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private noise: AudioBuffer | null = null;

  /** ต้องเรียกตรง ๆ ในการแตะของผู้ใช้ (ข้อบังคับของ iOS) */
  unlock(): void {
    if (!this.ctx) {
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      try {
        // Safari 17+: ให้ได้ยินแม้เปิดสวิตช์ปิดเสียงข้างเครื่อง
        if (session) session.type = 'playback';
      } catch {
        /* เครื่องไม่รองรับ ใช้ค่าเดิม */
      }
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      const gain = ctx.createGain();
      gain.gain.value = 0.7;
      gain.connect(limiter).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.out = gain;
    }
    void this.ctx.resume();
  }

  fire(): void {
    this.tone('sawtooth', 1500, 190, 0.16, 0.28);
    this.tone('sine', 420, 90, 0.12, 0.5);
    this.splash(3200, 0.12, 0.4);
  }

  hit(zone: 'head' | 'body'): void {
    this.tone('triangle', 740, 740, 0.09, 0.45);
    this.tone('triangle', zone === 'head' ? 1480 : 990, zone === 'head' ? 1480 : 990, 0.16, 0.45, 0.07);
  }

  knockout(): void {
    [988, 784, 587, 392].forEach((f, i) => this.tone('square', f, f, 0.13, 0.16, 0.12 + i * 0.1));
  }

  empty(): void {
    this.tone('square', 160, 110, 0.05, 0.2);
  }

  /** เสียงเติมน้ำลงถัง */
  reload(seconds: number): void {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const f = 260 + i * 55;
      this.tone('sine', f, f * 1.7, 0.09, 0.35, (i / n) * seconds);
    }
  }

  loaded(): void {
    this.tone('triangle', 520, 1040, 0.1, 0.4);
  }

  private tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0): void {
    if (!this.ctx || !this.out) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    osc.connect(this.envelope(t, dur, vol));
    osc.start(t);
    osc.stop(t + dur);
  }

  private splash(freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.out) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(freq / 4, t + dur);
    src.connect(filter).connect(this.envelope(t, dur, vol));
    src.start(t);
    src.stop(t + dur);
  }

  private envelope(t: number, dur: number, vol: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    g.connect(this.out!);
    return g;
  }
}
