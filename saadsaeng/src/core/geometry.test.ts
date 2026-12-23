import { describe, expect, it } from 'vitest';
import { coverTransform, distanceToRect, iou, screenToVideo, videoToScreen } from './geometry';

describe('coverTransform', () => {
  it('จอกว้างกว่าวิดีโอ: เต็มความกว้าง ตัดบนล่าง', () => {
    const t = coverTransform({ w: 1280, h: 720 }, { w: 844, h: 390 });
    expect(t.scale).toBeCloseTo(844 / 1280);
    expect(t.offsetX).toBeCloseTo(0);
    expect(t.offsetY).toBeCloseTo((390 - 720 * (844 / 1280)) / 2);
    expect(t.offsetY).toBeLessThan(0);
  });

  it('จอแคบกว่าวิดีโอ: เต็มความสูง ตัดซ้ายขวา', () => {
    const t = coverTransform({ w: 1280, h: 720 }, { w: 400, h: 400 });
    expect(t.scale).toBeCloseTo(400 / 720);
    expect(t.offsetY).toBeCloseTo(0);
    expect(videoToScreen({ x: 0, y: 0 }, t).x).toBeCloseTo((400 - 1280 * (400 / 720)) / 2);
  });

  it('วิดีโอแนวตั้งบนจอแนวนอน', () => {
    const t = coverTransform({ w: 720, h: 1280 }, { w: 844, h: 390 });
    expect(t.scale).toBeCloseTo(844 / 720);
    // แถวบนสุดของภาพอยู่นอกจอ
    expect(videoToScreen({ x: 0.5, y: 0 }, t).y).toBeLessThan(-500);
  });

  it('กลางวิดีโออยู่กลางจอเสมอ', () => {
    for (const view of [{ w: 844, h: 390 }, { w: 390, h: 844 }, { w: 1024, h: 768 }]) {
      const p = videoToScreen({ x: 0.5, y: 0.5 }, coverTransform({ w: 640, h: 480 }, view));
      expect(p.x).toBeCloseTo(view.w / 2);
      expect(p.y).toBeCloseTo(view.h / 2);
    }
  });

  it('แปลงไปกลับได้ค่าเดิม', () => {
    const t = coverTransform({ w: 1920, h: 1080 }, { w: 740, h: 360 });
    const p = screenToVideo(videoToScreen({ x: 0.23, y: 0.81 }, t), t);
    expect(p.x).toBeCloseTo(0.23);
    expect(p.y).toBeCloseTo(0.81);
  });

  it('ไม่ยอมรับขนาดศูนย์ (วิดีโอยังไม่พร้อม)', () => {
    expect(() => coverTransform({ w: 0, h: 0 }, { w: 844, h: 390 })).toThrow(RangeError);
  });
});

describe('กรอบ', () => {
  const r = { x: 10, y: 10, w: 20, h: 20 };
  it('ระยะถึงกรอบ', () => {
    expect(distanceToRect(r, { x: 15, y: 15 })).toBe(0);
    expect(distanceToRect(r, { x: 33, y: 34 })).toBe(5);
  });
  it('IoU', () => {
    expect(iou(r, r)).toBe(1);
    expect(iou(r, { x: 100, y: 100, w: 5, h: 5 })).toBe(0);
    expect(iou(r, { x: 20, y: 10, w: 20, h: 20 })).toBeCloseTo(1 / 3);
  });
});
