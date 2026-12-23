import { CONFIG } from '../config';

/** เลือกช่วงห่างระหว่างการตรวจจับให้พอดีกับความเร็วเครื่อง */
export class DetectionSchedule {
  private cost: number | null = null;
  private backoff = 1;
  private warmedUp = false;

  constructor(private duty: number = CONFIG.schedule.workerDuty) {}

  setDuty(duty: number): void {
    this.duty = duty;
    this.cost = null;
    this.backoff = 1;
    this.warmedUp = false;
  }

  reportCost(ms: number): void {
    // เฟรมแรกของแต่ละโหมดรวมเวลาคอมไพล์ shader อาจช้าหลายวินาที ไม่ใช่ความเร็วจริง
    if (!this.warmedUp) {
      this.warmedUp = true;
      return;
    }
    const a = CONFIG.schedule.smoothing;
    this.cost = this.cost === null ? ms : this.cost + (ms - this.cost) * a;
  }

  /** เรียกวินาทีละครั้งด้วย FPS ของ UI */
  reportUiFps(fps: number): void {
    const { targetUiFps, maxBackoff } = CONFIG.schedule;
    this.backoff = fps < targetUiFps ? Math.min(maxBackoff, this.backoff * 1.25) : Math.max(1, this.backoff / 1.1);
  }

  get intervalMs(): number {
    const { maxFps, minFps, maxIntervalMs } = CONFIG.schedule;
    const fromCost = (this.cost ?? 0) / this.duty;
    const backedOff = Math.min(1000 / minFps, Math.max(1000 / maxFps, fromCost) * this.backoff);
    // ขั้นต่ำใช้กับการถอยเท่านั้น เครื่องที่ช้ากว่านั้นจริง ๆ ต้องเหลือเวลาให้ UI เสมอ
    return Math.min(maxIntervalMs, Math.max(fromCost, backedOff));
  }
}
