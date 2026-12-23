import { CONFIG } from '../config';
import type { Landmark } from '../core/body';
import { createMainEngine, createWorkerEngine, type Engine } from './engines';

export const MODES = ['worker-GPU', 'worker-CPU', 'main-GPU', 'main-CPU'] as const;
export type Mode = (typeof MODES)[number];
export type DetectorStatus = 'loading' | 'ready' | 'failed';

const create: Record<Mode, () => Promise<Engine>> = {
  'worker-GPU': () => createWorkerEngine('GPU'),
  'worker-CPU': () => createWorkerEngine('CPU'),
  'main-GPU': () => createMainEngine('GPU'),
  'main-CPU': () => createMainEngine('CPU'),
};

/** ตัวตรวจจับที่ไล่ลองโหมดจากเร็วไปช้า และเปลี่ยนโหมดเองเมื่อค้างหรือผิดพลาดซ้ำ */
export class PoseDetector {
  status: DetectorStatus = 'loading';
  mode: Mode = MODES[0];
  lastError = '';
  busy = false;
  onChange: () => void = () => {};

  private engine: Engine | null = null;
  private errors = 0;
  private frames = 0;
  private lastTimestamp = 0;
  private generation = 0;

  async start(from: Mode = MODES[0]): Promise<void> {
    const generation = ++this.generation;
    this.engine?.close();
    this.engine = null;
    this.setStatus('loading');

    for (const mode of MODES.slice(MODES.indexOf(from))) {
      this.mode = mode;
      try {
        const engine = await create[mode]();
        if (generation !== this.generation) return engine.close();
        this.engine = engine;
        this.errors = 0;
        this.frames = 0;
        this.setStatus('ready');
        return;
      } catch (e) {
        if (generation !== this.generation) return;
        this.fail(e);
      }
    }
    this.setStatus('failed');
  }

  /** คืน null เมื่อเฟรมนี้ใช้ไม่ได้ */
  async detect(video: HTMLVideoElement): Promise<Landmark[][] | null> {
    const engine = this.engine;
    if (!engine || this.busy) return null;
    this.busy = true;
    // MediaPipe บังคับให้ timestamp เพิ่มขึ้นเสมอ
    const timestamp = (this.lastTimestamp = Math.max(this.lastTimestamp + 1, Math.round(performance.now())));
    const limit = this.frames === 0 ? CONFIG.detection.firstFrameStallMs : CONFIG.detection.stallMs;
    let timer = 0;
    try {
      const poses = await Promise.race([
        engine.detect(video, timestamp),
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new StallError()), limit);
        }),
      ]);
      this.errors = 0;
      this.frames++;
      return poses;
    } catch (e) {
      if (engine !== this.engine) return null;
      this.fail(e);
      this.errors++;
      if (e instanceof StallError || this.errors >= CONFIG.detection.maxErrors) this.nextMode();
      return null;
    } finally {
      clearTimeout(timer);
      this.busy = false;
    }
  }

  /** สลับโหมดเองจากหน้า debug */
  cycle(): void {
    void this.start(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]);
  }

  private nextMode(): void {
    const next = MODES[MODES.indexOf(this.mode) + 1];
    if (next) void this.start(next);
    else {
      this.engine?.close();
      this.engine = null;
      this.setStatus('failed');
    }
  }

  private fail(e: unknown): void {
    this.lastError = `${this.mode}: ${e instanceof Error ? e.message : String(e)}`;
    console.warn('[detector]', this.lastError);
  }

  private setStatus(s: DetectorStatus): void {
    this.status = s;
    this.onChange();
  }
}

class StallError extends Error {
  constructor() {
    super('ตัวตรวจจับไม่ตอบสนอง');
  }
}
