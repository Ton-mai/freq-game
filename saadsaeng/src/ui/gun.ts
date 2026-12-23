import { CONFIG } from '../config';
import type { Point } from '../core/geometry';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** ปืนของเล่นมุมล่างขวา: แรงถีบ แสงปากกระบอก และระดับแสงในถัง */
export class Gun {
  private flash: SVGGElement;
  private fill: SVGRectElement;

  constructor(
    private el: HTMLElement,
    private scene: HTMLElement,
  ) {
    this.flash = el.querySelector('#flash')!;
    this.fill = el.querySelector('#tank-fill')!;
  }

  muzzle(): Point {
    const m = this.flash.getScreenCTM();
    if (!m) return { x: innerWidth * 0.7, y: innerHeight };
    const p = new DOMPoint(22, 101).matrixTransform(m);
    return { x: p.x, y: p.y };
  }

  kick(): void {
    const { recoilMs, shakePx } = CONFIG.feedback;
    this.flash.animate(
      [
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: 0.35 },
        { opacity: 0, offset: 1 },
      ],
      { duration: 110 },
    );
    this.el.animate(
      [
        { transform: 'none' },
        { transform: 'translate(16px, 9px) rotate(5deg)', offset: 0.2 },
        { transform: 'none' },
      ],
      { duration: recoilMs, easing: 'ease-out' },
    );
    if (reducedMotion.matches) return;
    // เลื่อนภาพและกรอบไปพร้อมกัน จึงไม่มีผลกับการเล็ง
    this.scene.animate(
      [
        { transform: 'none' },
        { transform: `translateY(${shakePx}px) scale(1.02)`, offset: 0.2 },
        { transform: 'none' },
      ],
      { duration: recoilMs, easing: 'ease-out' },
    );
  }

  /** ระดับในถัง 0..1 */
  level(v: number): void {
    this.fill.style.transform = `scaleY(${v})`;
  }
}
