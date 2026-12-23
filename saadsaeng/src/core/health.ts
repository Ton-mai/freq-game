import { CONFIG } from '../config';

export interface Health {
  hp: number;
  outAt: number | null;
}

/** เลือดของเป้าในโหมดฝึกเครื่องเดียว */
export class HealthBook {
  private book = new Map<number, Health>();

  get(id: number): Health {
    let h = this.book.get(id);
    if (!h) this.book.set(id, (h = { hp: CONFIG.maxHealth, outAt: null }));
    return h;
  }

  damage(id: number, amount: number, now: number): Health {
    const h = this.get(id);
    if (h.hp > 0) {
      h.hp = Math.max(0, h.hp - amount);
      if (h.hp === 0) h.outAt = now;
    }
    return h;
  }

  /** ลืมเป้าที่ไม่ถูกติดตามแล้ว และคืนเลือดให้เป้าที่พักครบเวลา */
  update(known: ReadonlySet<number>, now: number): void {
    for (const [id, h] of this.book) {
      if (!known.has(id)) this.book.delete(id);
      else if (h.outAt !== null && now - h.outAt >= CONFIG.practiceReviveMs) {
        h.hp = CONFIG.maxHealth;
        h.outAt = null;
      }
    }
  }

  reset(): void {
    this.book.clear();
  }
}
