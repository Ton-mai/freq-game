import { CONFIG } from '../config';
import { distance, iou, midpoint, videoToScreen, type CoverTransform, type Point, type Rect } from './geometry';

export interface Landmark extends Point {
  visibility: number;
}

/** รูปร่างของคนหนึ่งคนในพิกัดจอ */
export interface BodyShape {
  frame: Rect;
  /** null เมื่อมองไม่เห็นหัว */
  head: { center: Point; radius: number } | null;
  /** จุดทั้ง 33 จุดในพิกัดจอ ใช้วาดในโหมด debug */
  points: Landmark[];
  score: number;
}

const HEAD_POINTS = [0, 2, 5, 7, 8]; // จมูก ตาซ้าย ตาขวา หูซ้าย หูขวา
const EAR_L = 7;
const EAR_R = 8;
const SHOULDER_L = 11;
const SHOULDER_R = 12;
const HIP_L = 23;
const HIP_R = 24;

export function buildBody(landmarks: readonly Landmark[], t: CoverTransform): BodyShape | null {
  const cfg = CONFIG.detection;
  if (landmarks.length < 33) return null;

  const points = landmarks.map((l) => ({ ...videoToScreen(l, t), visibility: l.visibility }));
  const seen = (i: number) => points[i]!.visibility >= cfg.minLandmarkVisibility;
  const visible = points.filter((_, i) => seen(i));
  if (visible.length < cfg.minVisibleLandmarks || !(seen(SHOULDER_L) || seen(SHOULDER_R))) return null;

  const shoulders = midpoint(points[SHOULDER_L]!, points[SHOULDER_R]!);
  const shoulderWidth = distance(points[SHOULDER_L]!, points[SHOULDER_R]!);

  let head: BodyShape['head'] = null;
  const headPoints = HEAD_POINTS.filter(seen).map((i) => points[i]!);
  if (headPoints.length >= 2) {
    const face = {
      x: headPoints.reduce((s, p) => s + p.x, 0) / headPoints.length,
      y: headPoints.reduce((s, p) => s + p.y, 0) / headPoints.length,
    };
    // ใช้ค่ามากสุดจากสามวิธี เพราะเวลาหันข้าง ระยะหูและไหล่บนภาพจะหดลง
    const radius = Math.max(
      distance(points[EAR_L]!, points[EAR_R]!) * CONFIG.hitbox.headFromEars,
      shoulderWidth * CONFIG.hitbox.headFromShoulders,
      distance(face, shoulders) * CONFIG.hitbox.headFromNeck,
    );
    const lift = CONFIG.hitbox.headLift;
    head = {
      center: { x: face.x + (face.x - shoulders.x) * lift, y: face.y + (face.y - shoulders.y) * lift },
      radius,
    };
  }

  const torsoLength =
    seen(HIP_L) || seen(HIP_R) ? distance(shoulders, midpoint(points[HIP_L]!, points[HIP_R]!)) : 0;
  const pad = Math.max(shoulderWidth, torsoLength * 0.6) * CONFIG.hitbox.bodyPadding;

  let x0 = Math.min(...visible.map((p) => p.x)) - pad;
  let x1 = Math.max(...visible.map((p) => p.x)) + pad;
  let y0 = Math.min(...visible.map((p) => p.y)) - pad;
  const y1 = Math.max(...visible.map((p) => p.y)) + pad;
  if (head) {
    x0 = Math.min(x0, head.center.x - head.radius);
    x1 = Math.max(x1, head.center.x + head.radius);
    y0 = Math.min(y0, head.center.y - head.radius);
  }

  return {
    frame: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
    head,
    points,
    score: visible.reduce((s, p) => s + p.visibility, 0),
  };
}

/** ตัวตรวจจับบางครั้งคืนคนเดียวกันสองครั้ง เก็บอันที่เห็นชัดกว่า */
export function removeDuplicates(bodies: BodyShape[]): BodyShape[] {
  const kept: BodyShape[] = [];
  for (const body of [...bodies].sort((a, b) => b.score - a.score)) {
    if (kept.every((k) => iou(k.frame, body.frame) < CONFIG.detection.duplicateIou)) kept.push(body);
  }
  return kept;
}
