import { CONFIG } from '../config';

export type FireResult = 'fired' | 'cooldown' | 'reloading' | 'empty';

export class Weapon {
  ammo: number = CONFIG.weapon.magazine;
  private readyAt = 0;
  private reloadStart: number | null = null;

  fire(now: number): FireResult {
    this.update(now);
    if (this.reloadStart !== null) return 'reloading';
    if (now < this.readyAt) return 'cooldown';
    if (this.ammo === 0) return 'empty';
    this.ammo--;
    this.readyAt = now + CONFIG.weapon.cooldownMs;
    return 'fired';
  }

  reload(now: number): boolean {
    this.update(now);
    if (this.reloadStart !== null || this.ammo === CONFIG.weapon.magazine) return false;
    this.reloadStart = now;
    return true;
  }

  /** คืน true ในจังหวะที่รีโหลดเสร็จ */
  update(now: number): boolean {
    if (this.reloadStart === null || now - this.reloadStart < CONFIG.weapon.reloadMs) return false;
    this.reloadStart = null;
    this.ammo = CONFIG.weapon.magazine;
    return true;
  }

  /** 0..1 ระหว่างรีโหลด หรือ null */
  reloadProgress(now: number): number | null {
    if (this.reloadStart === null) return null;
    return Math.min(1, (now - this.reloadStart) / CONFIG.weapon.reloadMs);
  }

  reset(): void {
    this.ammo = CONFIG.weapon.magazine;
    this.readyAt = 0;
    this.reloadStart = null;
  }
}
