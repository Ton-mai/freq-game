import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { buildBody, removeDuplicates } from './body';
import { coverTransform } from './geometry';
import { explainShot, judgeShot, type ShotTarget } from './hit';
import { standingPose } from './testPose';

const t = coverTransform({ w: 1280, h: 720 }, { w: 1280, h: 720 });
const target = (id: number, cx = 0.5, alive = true): ShotTarget => ({
  id,
  alive,
  body: buildBody(standingPose(cx), t)!,
});

describe('buildBody', () => {
  it('กรอบครอบทุกจุดที่เห็นและครอบหัว', () => {
    const b = target(1).body;
    for (const p of b.points) {
      expect(p.x).toBeGreaterThan(b.frame.x);
      expect(p.x).toBeLessThan(b.frame.x + b.frame.w);
      expect(p.y).toBeLessThan(b.frame.y + b.frame.h);
    }
    expect(b.frame.y).toBeLessThanOrEqual(b.head!.center.y - b.head!.radius);
  });

  it('ไม่ใช้จุดที่มองไม่เห็นมาขยายกรอบ', () => {
    const b = buildBody(standingPose(0.5, { 15: { x: 0.95, visibility: 0.1 } }), t)!;
    expect(b.frame.x + b.frame.w).toBeLessThan(0.7 * 1280);
  });

  it('ปฏิเสธเมื่อเห็นจุดน้อยเกินไปหรือไม่เห็นไหล่', () => {
    expect(buildBody(standingPose().map((l) => ({ ...l, visibility: 0.1 })), t)).toBeNull();
    expect(buildBody(standingPose(0.5, { 11: { visibility: 0 }, 12: { visibility: 0 } }), t)).toBeNull();
    expect(buildBody([], t)).toBeNull();
  });

  it('หันข้าง หัวยังมีขนาดใช้ได้', () => {
    const side = standingPose().map((l) => ({ ...l, x: 0.5 + (l.x - 0.5) * 0.1 }));
    expect(buildBody(side, t)!.head!.radius).toBeGreaterThan(25);
  });

  it('ตัดคนที่ถูกตรวจซ้ำ แต่ไม่ตัดคนที่ยืนข้างกัน', () => {
    expect(removeDuplicates([target(1).body, target(2, 0.505).body])).toHaveLength(1);
    expect(removeDuplicates([target(1).body, target(2, 0.6).body])).toHaveLength(2);
  });
});

describe('judgeShot', () => {
  const px = (x: number, y: number) => ({ x: x * 1280, y: y * 720 });

  it('หัว -34', () => {
    expect(judgeShot(px(0.5, 0.19), [target(1)])).toEqual({ hit: true, targetId: 1, zone: 'head', damage: 34 });
  });

  it('ลำตัว -20', () => {
    expect(judgeShot(px(0.5, 0.42), [target(1)])).toEqual({ hit: true, targetId: 1, zone: 'body', damage: 20 });
  });

  it('มุมบนของกรอบที่อยู่นอกวงหัวนับเป็นลำตัว', () => {
    const f = target(1).body.frame;
    expect(judgeShot({ x: f.x + 1, y: f.y + 1 }, [target(1)])).toMatchObject({ hit: true, zone: 'body' });
  });

  it('ขอบกรอบนับว่าโดน พ้นขอบไม่โดน และบอกระยะ', () => {
    const f = target(1).body.frame;
    const y = f.y + f.h / 2;
    expect(judgeShot({ x: f.x, y }, [target(1)]).hit).toBe(true);
    expect(judgeShot({ x: f.x - 12, y }, [target(1)])).toEqual({
      hit: false, reason: 'outside', targetId: 1, distance: 12,
    });
  });

  it('ไม่มีคนในภาพ', () => {
    expect(judgeShot(px(0.5, 0.5), [])).toEqual({ hit: false, reason: 'no-person' });
  });

  it('เลือกคนที่เป้าอยู่ใกล้แกนกลางตัว ไม่ขึ้นกับลำดับ', () => {
    const both = [target(1, 0.45), target(2, 0.55)];
    expect(judgeShot(px(0.53, 0.45), both)).toMatchObject({ hit: true, targetId: 2 });
    expect(judgeShot(px(0.47, 0.45), [...both].reverse())).toMatchObject({ hit: true, targetId: 1 });
  });

  it('ไม่ลดเลือดคนที่ออกแล้ว', () => {
    expect(judgeShot(px(0.5, 0.42), [target(1, 0.5, false)])).toEqual({ hit: false, reason: 'target-out', targetId: 1 });
  });

  it('ใช้ได้เมื่อวิดีโอถูกตัดขอบ: กลางจอยังตรงกับกลางภาพ', () => {
    const view = { w: 844, h: 390 };
    const cropped = { id: 1, alive: true, body: buildBody(standingPose(), coverTransform({ w: 1280, h: 720 }, view))! };
    expect(judgeShot({ x: view.w / 2, y: view.h / 2 }, [cropped]).hit).toBe(true);
    expect(judgeShot({ x: 60, y: view.h / 2 }, [cropped]).hit).toBe(false);
  });

  it('หัว 3 นัดหรือลำตัว 5 นัดจึงเลือดหมด', () => {
    expect(Math.ceil(CONFIG.maxHealth / CONFIG.damage.head)).toBe(3);
    expect(Math.ceil(CONFIG.maxHealth / CONFIG.damage.body)).toBe(5);
  });

  it('อธิบายเหตุผลได้', () => {
    expect(explainShot({ hit: false, reason: 'outside', targetId: 2, distance: 12.4 })).toContain('12 px');
  });
});
