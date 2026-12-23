export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Size {
  w: number;
  h: number;
}

/** การวางวิดีโอแบบ object-fit: cover จัดกึ่งกลาง: จอ = วิดีโอ * scale + offset */
export interface CoverTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  video: Size;
}

export function coverTransform(video: Size, view: Size): CoverTransform {
  if (!(video.w > 0 && video.h > 0 && view.w > 0 && view.h > 0)) {
    throw new RangeError('ขนาดวิดีโอและจอต้องมากกว่า 0');
  }
  const scale = Math.max(view.w / video.w, view.h / video.h);
  return {
    scale,
    offsetX: (view.w - video.w * scale) / 2,
    offsetY: (view.h - video.h * scale) / 2,
    video,
  };
}

/** พิกัด 0..1 ของ MediaPipe เป็นพิกัด CSS pixel บนจอ */
export function videoToScreen(p: Point, t: CoverTransform): Point {
  return {
    x: p.x * t.video.w * t.scale + t.offsetX,
    y: p.y * t.video.h * t.scale + t.offsetY,
  };
}

export function screenToVideo(p: Point, t: CoverTransform): Point {
  return {
    x: (p.x - t.offsetX) / (t.video.w * t.scale),
    y: (p.y - t.offsetY) / (t.video.h * t.scale),
  };
}

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export const rectCenter = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

export function rectContains(r: Rect, p: Point): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

/** ระยะจากจุดถึงขอบกรอบ (0 ถ้าอยู่ข้างใน) */
export function distanceToRect(r: Rect, p: Point): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

export function iou(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  return inter / (a.w * a.h + b.w * b.h - inter);
}
