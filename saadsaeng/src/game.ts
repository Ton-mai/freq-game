import { CONFIG } from './config';
import { buildBody, removeDuplicates, type BodyShape } from './core/body';
import { coverTransform, type Point, type Size } from './core/geometry';
import { HealthBook } from './core/health';
import { explainShot, judgeShot, type ShotResult } from './core/hit';
import { DetectionSchedule } from './core/schedule';
import { Tracker, type Track } from './core/tracker';
import { Weapon } from './core/weapon';
import type { PoseDetector } from './detect/detector';
import type { GameAudio } from './io/audio';
import type { Camera } from './io/camera';
import { vibrate } from './io/device';
import type { Hud, HudTarget } from './ui/hud';

export interface GameView {
  /** ตำแหน่งปากกระบอกปืนบนจอ */
  muzzle(): Point;
  onFire(): void;
  onAmmo(ammo: number, reload: number | null): void;
  onDebug(text: string): void;
}

/** วงจรหลักของโหมดฝึก: กล้อง -> ตรวจจับ -> ติดตาม -> ตัดสิน -> วาด */
export class Game {
  debug = false;

  private paused = false;
  private weapon = new Weapon();
  private tracker = new Tracker();
  private health = new HealthBook();
  private schedule = new DetectionSchedule();
  private targets: Track[] = [];
  private pendingShots: number[] = [];
  private view: Size = { w: 1, h: 1 };
  private raf = 0;
  private session = 0;

  private lastFrame = 0;
  private lastCaptureAt = -Infinity;
  private lastVideoTime = -1;
  private lastResultAt = -Infinity;
  private lastShot = 'ยังไม่ได้ยิง';
  private rejected = 0;
  private roundTrip = 0;
  private meter = { since: 0, frames: 0, detections: 0, fps: 0, dps: 0 };

  constructor(
    private camera: Camera,
    private detector: PoseDetector,
    private audio: GameAudio,
    private hud: Hud,
    private ui: GameView,
  ) {}

  start(): void {
    this.stop();
    this.weapon.reset();
    this.tracker.reset();
    this.health.reset();
    this.hud.reset();
    this.targets = [];
    this.lastShot = 'ยังไม่ได้ยิง';
    this.paused = false;
    this.lastFrame = performance.now();
    this.meter = { since: this.lastFrame, frames: 0, detections: 0, fps: 0, dps: 0 };
    this.ui.onAmmo(this.weapon.ammo, null);
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.session++;
    cancelAnimationFrame(this.raf);
    this.pendingShots = [];
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.pendingShots = [];
  }

  resize(size: Size): void {
    this.view = size;
    this.hud.resize(size);
    // กรอบเดิมคิดจากขนาดจอเก่า ใช้ต่อไม่ได้
    this.targets = [];
  }

  detectorChanged(): void {
    const main = this.detector.mode.startsWith('main');
    this.schedule.setDuty(main ? CONFIG.schedule.mainThreadDuty : CONFIG.schedule.workerDuty);
  }

  fire(): void {
    if (this.paused) return;
    const now = performance.now();
    const r = this.weapon.fire(now);
    if (r === 'empty') {
      this.audio.empty();
      vibrate(CONFIG.feedback.vibrateEmpty);
      this.lastShot = 'ยิงไม่ออก: กระสุนหมด';
    }
    if (r !== 'fired') return;

    this.audio.fire();
    vibrate(CONFIG.feedback.vibrateFire);
    this.hud.shoot(this.ui.muzzle(), now);
    this.ui.onFire();
    this.ui.onAmmo(this.weapon.ammo, null);

    if (this.detector.status === 'ready') this.pendingShots.push(now);
    else this.resolveShot({ hit: false, reason: 'not-ready' }, now);
  }

  reload(): void {
    if (this.paused) return;
    if (this.weapon.reload(performance.now())) this.audio.reload(CONFIG.weapon.reloadMs / 1000);
  }

  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(100, now - this.lastFrame);
    this.lastFrame = now;
    this.measure(now);

    if (this.weapon.update(now)) {
      this.audio.loaded();
      this.ui.onAmmo(this.weapon.ammo, null);
    }
    const reload = this.weapon.reloadProgress(now);
    if (reload !== null) this.ui.onAmmo(this.weapon.ammo, reload);

    const expired = this.pendingShots.filter((t) => now - t > CONFIG.shot.judgeTimeoutMs);
    if (expired.length) {
      this.pendingShots = this.pendingShots.filter((t) => !expired.includes(t));
      for (const _ of expired) this.resolveShot({ hit: false, reason: 'late' }, now);
    }

    this.maybeDetect(now);
    this.health.update(this.tracker.ids(), now);

    const fresh = now - this.lastResultAt < Math.max(CONFIG.detection.staleMs, this.schedule.intervalMs * 2);
    this.hud.draw(fresh ? this.targets.map((t) => this.toHud(t, now)) : [], now, dt, this.debug);
  };

  private toHud(t: Track, now: number): HudTarget {
    const h = this.health.get(t.id);
    const reviveIn = h.outAt === null ? null : (CONFIG.practiceReviveMs - (now - h.outAt)) / 1000;
    return { id: t.id, body: t.body, hp: h.hp, reviveIn };
  }

  private maybeDetect(now: number): void {
    if (this.paused || this.detector.busy || this.detector.status !== 'ready' || !this.camera.ready) return;
    const { video } = this.camera;
    // มีนัดรอตัดสิน: ถ่ายเฟรมทันทีโดยไม่รอรอบ
    const urgent = this.pendingShots.length > 0;
    if (!urgent && (now - this.lastCaptureAt < this.schedule.intervalMs || video.currentTime === this.lastVideoTime)) return;
    this.lastCaptureAt = now;
    this.lastVideoTime = video.currentTime;
    void this.detectOnce(video);
  }

  private async detectOnce(video: HTMLVideoElement): Promise<void> {
    const session = this.session;
    const capturedAt = performance.now();
    const size = { w: video.videoWidth, h: video.videoHeight };
    const poses = await this.detector.detect(video);
    if (!poses || session !== this.session || this.paused) return;

    const now = performance.now();
    this.roundTrip = now - capturedAt;
    this.schedule.reportCost(this.roundTrip);
    this.meter.detections++;

    const transform = coverTransform(size, this.view);
    const bodies = poses.map((p) => buildBody(p, transform)).filter((b): b is BodyShape => b !== null);
    this.rejected = poses.length - bodies.length;
    this.targets = this.tracker.update(removeDuplicates(bodies), capturedAt);
    this.lastResultAt = now;

    // ตัดสินด้วยเฟรมที่ถ่าย "หลัง" เหนี่ยวไก ภาพจึงตรงกับที่ผู้เล่นเห็น แม้ตัวตรวจจับจะช้า
    const ready = this.pendingShots.filter((t) => t <= capturedAt);
    this.pendingShots = this.pendingShots.filter((t) => t > capturedAt);
    for (const _ of ready) {
      const aim = { x: this.view.w / 2, y: this.view.h / 2 };
      const list = this.targets.map((t) => ({ id: t.id, body: t.body, alive: this.health.get(t.id).hp > 0 }));
      this.resolveShot(judgeShot(aim, list), now);
    }
  }

  private resolveShot(result: ShotResult, now: number): void {
    this.lastShot = explainShot(result);
    this.hud.result(result, now);
    if (!result.hit) return;
    const h = this.health.damage(result.targetId, result.damage, now);
    this.audio.hit(result.zone);
    if (h.hp === 0) this.audio.knockout();
    vibrate(CONFIG.feedback.vibrateHit);
  }

  private measure(now: number): void {
    const m = this.meter;
    m.frames++;
    const span = now - m.since;
    if (span < 1000) return;
    // ข้ามช่วงที่แท็บถูกพัก
    if (span < 2000) {
      m.fps = (m.frames * 1000) / span;
      m.dps = (m.detections * 1000) / span;
      if (!this.paused) this.schedule.reportUiFps(m.fps);
    }
    m.since = now;
    m.frames = 0;
    m.detections = 0;
    if (this.debug) this.ui.onDebug(this.debugText());
  }

  debugText(): string {
    const v = this.camera.video;
    return [
      `จอ ${this.meter.fps.toFixed(0)} FPS   ตรวจจับ ${this.meter.dps.toFixed(1)} ครั้ง/วิ`,
      `ตรวจจับใช้ ${this.roundTrip.toFixed(0)} ms   เว้นช่วง ${this.schedule.intervalMs.toFixed(0)} ms`,
      `โหมด ${this.detector.mode} (${this.detector.status})`,
      `กล้อง ${v.videoWidth}x${v.videoHeight}   จอ ${this.view.w}x${this.view.h}`,
      `พบ ${this.targets.length} คน   ตัดทิ้ง ${this.rejected}`,
      ...(this.detector.lastError ? [`ปัญหาล่าสุด ${this.detector.lastError}`] : []),
    ].join('\n');
  }

  get lastShotText(): string {
    return this.lastShot;
  }
}
