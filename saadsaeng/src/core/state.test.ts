import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { buildBody } from './body';
import { coverTransform } from './geometry';
import { HealthBook } from './health';
import { DetectionSchedule } from './schedule';
import { standingPose } from './testPose';
import { Tracker } from './tracker';
import { Weapon } from './weapon';

const t = coverTransform({ w: 1280, h: 720 }, { w: 1280, h: 720 });
const body = (cx: number) => buildBody(standingPose(cx), t)!;

describe('Weapon', () => {
  it('ยิงได้ 17 นัดแล้วหมด', () => {
    const w = new Weapon();
    let now = 0;
    for (let i = 0; i < 17; i++) expect(w.fire((now += 1000))).toBe('fired');
    expect(w.fire((now += 1000))).toBe('empty');
  });

  it('คูลดาวน์กันยิงรัว', () => {
    const w = new Weapon();
    expect(w.fire(1000)).toBe('fired');
    expect(w.fire(1000 + CONFIG.weapon.cooldownMs - 1)).toBe('cooldown');
    expect(w.fire(1000 + CONFIG.weapon.cooldownMs)).toBe('fired');
    expect(w.ammo).toBe(15);
  });

  it('รีโหลดแล้วเต็ม ระหว่างนั้นยิงไม่ได้', () => {
    const w = new Weapon();
    expect(w.reload(0)).toBe(false);
    w.fire(0);
    expect(w.reload(1000)).toBe(true);
    expect(w.reload(1100)).toBe(false);
    expect(w.fire(1200)).toBe('reloading');
    expect(w.update(1000 + CONFIG.weapon.reloadMs)).toBe(true);
    expect(w.ammo).toBe(17);
  });
});

describe('Tracker', () => {
  it('คนเดิมได้เลขเดิมแม้ลำดับผลตรวจจับสลับ', () => {
    const tr = new Tracker();
    const [a, b] = tr.update([body(0.2), body(0.7)], 0);
    const next = tr.update([body(0.68), body(0.23)], 50);
    const byX = [...next].sort((p, q) => p.body.frame.x - q.body.frame.x);
    expect(byX.map((x) => x.id)).toEqual([a!.id, b!.id]);
  });

  it('หายแวบเดียวได้เลขเดิม หายนานถูกลืม', () => {
    const tr = new Tracker();
    tr.update([body(0.2)], 0);
    expect(tr.update([], 100)).toEqual([]);
    expect(tr.update([body(0.22)], 500)[0]!.id).toBe(1);
    tr.update([], 501 + CONFIG.tracking.forgetMs);
    expect(tr.ids().size).toBe(0);
  });

  it('ที่เต็มแล้วมีคนใหม่ ใช้เลขของคนที่หายไปนานสุด', () => {
    const tr = new Tracker();
    tr.update([body(0.1), body(0.4), body(0.7)], 0);
    tr.update([body(0.1), body(0.4), body(0.7), body(0.95)], 50);
    const ids = tr.update([body(0.1), body(0.4), body(0.7), body(2)], 100).map((x) => x.id);
    expect(new Set(ids).size).toBe(4);
  });
});

describe('HealthBook', () => {
  it('ลดเลือด หมดแล้วพัก แล้วกลับมาเต็ม', () => {
    const h = new HealthBook();
    h.damage(1, 34, 0);
    h.damage(1, 34, 0);
    expect(h.get(1).hp).toBe(32);
    expect(h.damage(1, 34, 10).hp).toBe(0);
    h.update(new Set([1]), 11);
    expect(h.get(1).hp).toBe(0);
    h.update(new Set([1]), 10 + CONFIG.practiceReviveMs);
    expect(h.get(1).hp).toBe(100);
  });
});

describe('DetectionSchedule', () => {
  const withCost = (duty: number, ms: number) => {
    const s = new DetectionSchedule(duty);
    s.reportCost(9000); // เฟรม warm-up ต้องไม่ถูกนับ
    s.reportCost(ms);
    return s;
  };

  it('เครื่องเร็วไม่เกินเพดาน เครื่องช้าถูกลดความถี่', () => {
    expect(withCost(0.5, 5).intervalMs).toBeCloseTo(1000 / CONFIG.schedule.maxFps);
    expect(withCost(0.5, 80).intervalMs).toBeCloseTo(160);
    expect(withCost(0.35, 280).intervalMs).toBeCloseTo(800);
    expect(withCost(0.35, 5000).intervalMs).toBe(CONFIG.schedule.maxIntervalMs);
  });

  it('เปลี่ยนโหมดแล้วเริ่มวัดใหม่', () => {
    const s = withCost(0.5, 200);
    s.setDuty(0.5);
    s.reportCost(9000);
    expect(s.intervalMs).toBeCloseTo(1000 / CONFIG.schedule.maxFps);
  });

  it('UI ช้าทำให้ถอย และฟื้นเมื่อ UI กลับมาเร็ว แต่ไม่ต่ำกว่าขั้นต่ำ', () => {
    const s = new DetectionSchedule();
    const base = s.intervalMs;
    for (let i = 0; i < 30; i++) s.reportUiFps(10);
    expect(s.intervalMs).toBeGreaterThan(base * 2);
    expect(s.intervalMs).toBeLessThanOrEqual(1000 / CONFIG.schedule.minFps);
    for (let i = 0; i < 60; i++) s.reportUiFps(60);
    expect(s.intervalMs).toBeCloseTo(base);
  });
});
