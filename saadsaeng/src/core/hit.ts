import { CONFIG } from '../config';
import type { BodyShape } from './body';
import { distance, distanceToRect, rectCenter, rectContains, type Point } from './geometry';

export type Zone = 'head' | 'body';

export interface ShotTarget {
  id: number;
  body: BodyShape;
  alive: boolean;
}

export type ShotResult =
  | { hit: true; targetId: number; zone: Zone; damage: number }
  | { hit: false; reason: 'no-person' | 'late' | 'not-ready' }
  | { hit: false; reason: 'outside'; targetId: number; distance: number }
  | { hit: false; reason: 'target-out'; targetId: number };

function zoneAt(aim: Point, body: BodyShape): Zone | null {
  if (body.head && distance(aim, body.head.center) <= body.head.radius) return 'head';
  return rectContains(body.frame, aim) ? 'body' : null;
}

/** ตัดสินการยิงหนึ่งนัด ทุกค่าอยู่ในพิกัดจอ */
export function judgeShot(aim: Point, targets: readonly ShotTarget[]): ShotResult {
  if (targets.length === 0) return { hit: false, reason: 'no-person' };

  const candidates = targets
    .flatMap((target) => {
      const zone = zoneAt(aim, target.body);
      if (!zone) return [];
      // กรอบซ้อนกัน: หัวมาก่อน จากนั้นเลือกคนที่เป้าอยู่ใกล้แกนกลางตัวมากกว่า
      const offAxis = Math.abs(aim.x - rectCenter(target.body.frame).x) / target.body.frame.w;
      return [{ target, zone, rank: (zone === 'head' ? 0 : 1) + offAxis }];
    })
    .sort((a, b) => a.rank - b.rank);

  const best = candidates.find((c) => c.target.alive);
  if (best) {
    return { hit: true, targetId: best.target.id, zone: best.zone, damage: CONFIG.damage[best.zone] };
  }
  if (candidates[0]) return { hit: false, reason: 'target-out', targetId: candidates[0].target.id };

  const nearest = targets
    .map((t) => ({ id: t.id, d: distanceToRect(t.body.frame, aim) }))
    .reduce((a, b) => (b.d < a.d ? b : a));
  return { hit: false, reason: 'outside', targetId: nearest.id, distance: nearest.d };
}

/** คำอธิบายผลการยิงสำหรับโหมด debug */
export function explainShot(r: ShotResult): string {
  if (r.hit) return `โดน เป้า ${r.targetId} ที่${r.zone === 'head' ? 'หัว' : 'ลำตัว'} -${r.damage}`;
  switch (r.reason) {
    case 'no-person':
      return 'พลาด: ไม่พบคนในภาพ';
    case 'outside':
      return `พลาด: นอกกรอบ ห่างเป้า ${r.targetId} อยู่ ${Math.round(r.distance)} px`;
    case 'target-out':
      return `ไม่นับ: เป้า ${r.targetId} เลือดหมดแล้ว`;
    case 'late':
      return 'พลาด: ผลตรวจจับมาช้าเกินกำหนด';
    case 'not-ready':
      return 'พลาด: ตัวตรวจจับยังไม่พร้อม';
  }
}
