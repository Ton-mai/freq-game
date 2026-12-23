import { CONFIG } from '../config';
import type { BodyShape } from '../core/body';
import type { Rect, Point, Size } from '../core/geometry';
import type { ShotResult } from '../core/hit';

export interface HudTarget {
  id: number;
  body: BodyShape;
  hp: number;
  /** วินาทีที่เหลือก่อนกลับมา หรือ null ถ้ายังเล่นอยู่ */
  reviveIn: number | null;
}

interface Shown {
  frame: Rect;
  hp: number;
}

interface Popup {
  text: string;
  head: boolean;
  at: Point;
  born: number;
}

const INK = '#073349';
const FOAM = '#f6feff';
const MANGO = '#ffc526';
const PINK = '#ff3f7f';
const LEAF = '#35d79a';
const FONT = '"Mitr", sans-serif';

// เส้นเชื่อมจุดร่างกายหลัก สำหรับ debug
const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [0, 7], [0, 8],
] as const;

/** วาดทุกอย่างที่ทับภาพกล้องลง canvas เดียว */
export class Hud {
  private ctx: CanvasRenderingContext2D;
  private size: Size = { w: 0, h: 0 };
  private shown = new Map<number, Shown>();
  private popups: Popup[] = [];
  private beam: { from: Point; at: number } | null = null;
  private burst: { at: number; result: ShotResult } | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(size: Size): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.size = size;
    this.canvas.width = Math.round(size.w * dpr);
    this.canvas.height = Math.round(size.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.shown.clear();
  }

  shoot(from: Point, now: number): void {
    this.beam = { from, at: now };
  }

  result(result: ShotResult, now: number): void {
    this.burst = { at: now, result };
    if (result.hit) {
      const jitter = (Math.random() - 0.5) * 30;
      this.popups.push({
        text: `-${result.damage}`,
        head: result.zone === 'head',
        at: { x: this.size.w / 2 + 48 + jitter, y: this.size.h / 2 - 28 },
        born: now,
      });
    }
  }

  reset(): void {
    this.shown.clear();
    this.popups = [];
    this.beam = null;
    this.burst = null;
  }

  draw(targets: readonly HudTarget[], now: number, dt: number, debug: boolean): void {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.size.w, this.size.h);

    const ids = new Set(targets.map((t) => t.id));
    for (const id of this.shown.keys()) if (!ids.has(id)) this.shown.delete(id);
    for (const t of targets) {
      if (debug) this.drawPose(t.body);
      this.drawTarget(t, dt);
    }
    this.drawBeam(now);
    this.drawReticle(now);
    this.drawPopups(now);
  }

  private drawTarget(t: HudTarget, dt: number): void {
    const { ctx } = this;
    // ไล่กรอบตามผลล่าสุดให้ดูลื่น (การตัดสินใช้กรอบจริง ไม่ใช้ค่านี้)
    const s = this.shown.get(t.id) ?? { frame: { ...t.body.frame }, hp: t.hp };
    const k = 1 - Math.exp(-dt / 45);
    for (const key of ['x', 'y', 'w', 'h'] as const) s.frame[key] += (t.body.frame[key] - s.frame[key]) * k;
    s.hp += (t.hp - s.hp) * (1 - Math.exp(-dt / 90));
    this.shown.set(t.id, s);

    const out = t.reviveIn !== null;
    const { x, y, w, h } = s.frame;
    ctx.globalAlpha = out ? 0.55 : 1;

    // กรอบเป็นมุมโค้งสี่มุม
    const c = Math.min(w, h) * 0.22;
    const r = Math.min(14, c);
    ctx.beginPath();
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]] as const) {
      ctx.moveTo(cx, cy + sy * c);
      ctx.lineTo(cx, cy + sy * r);
      ctx.quadraticCurveTo(cx, cy, cx + sx * r, cy);
      ctx.lineTo(cx + sx * c, cy);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = out ? '#b9d3dc' : FOAM;
    ctx.stroke();

    // ป้ายเลือดเหนือตัว ถ้าชิดขอบให้ดันกลับเข้าจอ
    const bw = Math.max(104, Math.min(170, w));
    const bx = clamp(x + w / 2 - bw / 2, 8, this.size.w - bw - 8);
    const by = clamp(y - 38, 8, this.size.h - 40);
    ctx.fillStyle = INK;
    roundRect(ctx, bx, by, bw, 30, 11);
    ctx.fill();
    ctx.font = `500 13px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = FOAM;
    ctx.textAlign = 'left';
    ctx.fillText(out ? 'หมดเลือด' : `เป้า ${t.id}`, bx + 9, by + 15);
    ctx.textAlign = 'right';
    ctx.fillText(out ? `กลับมาใน ${Math.ceil(t.reviveIn!)}` : String(t.hp), bx + bw - 9, by + 15);

    ctx.fillStyle = '#ffffff33';
    roundRect(ctx, bx + 8, by + 20, bw - 16, 5, 2.5);
    ctx.fill();
    const ratio = clamp(s.hp / CONFIG.maxHealth, 0, 1);
    if (ratio > 0.01) {
      ctx.fillStyle = ratio > 0.5 ? LEAF : ratio > 0.25 ? MANGO : PINK;
      roundRect(ctx, bx + 8, by + 20, Math.max(5, (bw - 16) * ratio), 5, 2.5);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawPose(b: BodyShape): void {
    const { ctx } = this;
    const min = CONFIG.detection.minLandmarkVisibility;
    ctx.lineWidth = 2;
    ctx.strokeStyle = MANGO;
    ctx.beginPath();
    for (const [i, j] of BONES) {
      const p = b.points[i]!;
      const q = b.points[j]!;
      if (p.visibility < min || q.visibility < min) continue;
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    for (const p of b.points) {
      ctx.fillStyle = p.visibility >= min ? PINK : '#ffffff55';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // กรอบจริงที่ใช้ตัดสิน และวงหัว
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PINK;
    ctx.strokeRect(b.frame.x, b.frame.y, b.frame.w, b.frame.h);
    if (b.head) {
      ctx.beginPath();
      ctx.arc(b.head.center.x, b.head.center.y, b.head.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  /** หยดหกหยดล้อมจุดกลาง กระเด็นออกเมื่อโดน */
  private drawReticle(now: number): void {
    const { ctx } = this;
    const age = this.burst ? (now - this.burst.at) / 260 : 1;
    const active = age < 1 && this.burst;
    const hit = active && this.burst!.result.hit;
    const head = active && this.burst!.result.hit && this.burst!.result.zone === 'head';
    const push = hit ? Math.sin(age * Math.PI) * (head ? 16 : 10) : 0;

    ctx.save();
    ctx.translate(this.size.w / 2, this.size.h / 2);
    ctx.fillStyle = head ? PINK : hit ? MANGO : FOAM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      dropPath(ctx, 13 + push, hit ? 15 : 12);
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  private drawBeam(now: number): void {
    if (!this.beam) return;
    const age = (now - this.beam.at) / CONFIG.feedback.beamMs;
    if (age >= 1) return;
    const { ctx } = this;
    const { from } = this.beam;
    const to = { x: this.size.w / 2, y: this.size.h / 2 };
    const at = (k: number) => ({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
    const a = at(Math.max(0, age * 1.3 - 0.3));
    ctx.lineCap = 'round';
    for (const [width, color] of [[13, '#ff3f7f88'], [6, MANGO], [2.5, '#ffffff']] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width * (1 - age * 0.6);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
  }

  private drawPopups(now: number): void {
    const { ctx } = this;
    this.popups = this.popups.filter((p) => now - p.born < CONFIG.feedback.popupMs);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const p of this.popups) {
      const age = (now - p.born) / CONFIG.feedback.popupMs;
      ctx.globalAlpha = 1 - age ** 3;
      ctx.font = `600 ${p.head ? 34 : 26}px ${FONT}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = INK;
      ctx.fillStyle = p.head ? '#ff8fb3' : MANGO;
      const y = p.at.y - (1 - (1 - age) ** 2) * 42;
      ctx.strokeText(p.text, p.at.x, y);
      ctx.fillText(p.text, p.at.x, y);
    }
    ctx.globalAlpha = 1;
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** หยดปลายแหลมชี้เข้าหาจุดกลาง */
function dropPath(ctx: CanvasRenderingContext2D, start: number, len: number): void {
  const r = 3.4;
  ctx.beginPath();
  ctx.moveTo(start, 0);
  ctx.quadraticCurveTo(start + len * 0.6, -r * 0.4, start + len - r, -r);
  ctx.arc(start + len - r, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(start + len * 0.6, r * 0.4, start, 0);
  ctx.closePath();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  // Safari ก่อน 16 ไม่มี roundRect
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}
