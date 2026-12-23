import type { Landmark } from './body';

/** ท่ายืนหันหน้าเข้ากล้องสำหรับ unit test พิกัด 0..1 สูงประมาณ 0.7 ของภาพ */
export function standingPose(cx = 0.5, overrides: Record<number, Partial<Landmark>> = {}): Landmark[] {
  const at: Record<number, [number, number]> = {
    0: [0, 0.2], 7: [0.025, 0.19], 8: [-0.025, 0.19],
    11: [0.06, 0.3], 12: [-0.06, 0.3], 13: [0.07, 0.42], 14: [-0.07, 0.42], 15: [0.07, 0.52], 16: [-0.07, 0.52],
    23: [0.035, 0.53], 24: [-0.035, 0.53], 25: [0.035, 0.7], 26: [-0.035, 0.7], 27: [0.035, 0.86], 28: [-0.035, 0.86],
  };
  return Array.from({ length: 33 }, (_, i) => {
    const fallback: [number, number] = i <= 10 ? [0, 0.19] : i <= 22 ? [i % 2 ? 0.07 : -0.07, 0.53] : [i % 2 ? 0.035 : -0.035, 0.87];
    const [dx, y] = at[i] ?? fallback;
    return { x: cx + dx, y, visibility: 0.95, ...overrides[i] };
  });
}
