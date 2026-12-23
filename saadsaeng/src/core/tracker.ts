import { CONFIG } from '../config';
import type { BodyShape } from './body';
import { distance, iou, rectCenter } from './geometry';

export interface Track {
  id: number;
  body: BodyShape;
  lastSeen: number;
}

/** จับคู่คนเดิมข้ามเฟรมจากตำแหน่ง (เฟส 2 จะเพิ่มสีชุดเข้ามาช่วย) */
export class Tracker {
  private tracks: Track[] = [];

  update(bodies: readonly BodyShape[], now: number): Track[] {
    const cfg = CONFIG.tracking;
    this.tracks = this.tracks.filter((t) => now - t.lastSeen <= cfg.forgetMs);

    const pairs = this.tracks
      .flatMap((track) =>
        bodies.map((body) => {
          const size = Math.max(
            Math.hypot(track.body.frame.w, track.body.frame.h),
            Math.hypot(body.frame.w, body.frame.h),
          );
          const move = distance(rectCenter(track.body.frame), rectCenter(body.frame)) / size;
          return { track, body, move, cost: move - iou(track.body.frame, body.frame) };
        }),
      )
      .filter((p) => p.move <= cfg.maxMoveRatio)
      .sort((a, b) => a.cost - b.cost);

    const usedTracks = new Set<Track>();
    const usedBodies = new Set<BodyShape>();
    for (const { track, body } of pairs) {
      if (usedTracks.has(track) || usedBodies.has(body)) continue;
      usedTracks.add(track);
      usedBodies.add(body);
      track.body = body;
      track.lastSeen = now;
    }

    for (const body of bodies) {
      if (usedBodies.has(body)) continue;
      const id = this.freeId();
      if (id === null) break;
      this.tracks.push({ id, body, lastSeen: now });
    }
    return this.visible(now);
  }

  /** คนที่เห็นในเฟรมที่ถ่ายเมื่อ `at` */
  visible(at: number): Track[] {
    return this.tracks.filter((t) => t.lastSeen === at);
  }

  ids(): Set<number> {
    return new Set(this.tracks.map((t) => t.id));
  }

  reset(): void {
    this.tracks = [];
  }

  private freeId(): number | null {
    const used = this.ids();
    for (let id = 1; id <= CONFIG.tracking.maxTargets; id++) if (!used.has(id)) return id;
    // ที่เต็ม: ทิ้งเป้าที่หายไปนานที่สุดซึ่งไม่ได้อยู่ในเฟรมนี้
    const newest = Math.max(...this.tracks.map((t) => t.lastSeen));
    const oldest = this.tracks.reduce((a, b) => (b.lastSeen < a.lastSeen ? b : a));
    if (oldest.lastSeen === newest) return null;
    this.tracks = this.tracks.filter((t) => t !== oldest);
    return oldest.id;
  }
}
