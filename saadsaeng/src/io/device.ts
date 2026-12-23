/** Safari บน iPhone ไม่มี navigator.vibrate จึงข้ามไปเงียบ ๆ */
export function vibrate(pattern: number | readonly number[]): void {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern as number | number[]);
}

/** Android เข้าเต็มจอและล็อกแนวนอนได้ iPhone ทำไม่ได้ จึงมีหน้าจอบอกให้หมุนเครื่องแทน */
export async function enterLandscape(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await (screen.orientation as { lock?: (o: string) => Promise<void> } | undefined)?.lock?.('landscape');
  } catch {
    /* ไม่รองรับ เล่นต่อได้ตามปกติ */
  }
}

export function exitFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

let wakeLock: WakeLockSentinel | null = null;

/** กันจอดับระหว่างเล่น */
export async function keepAwake(on: boolean): Promise<void> {
  try {
    if (!on) {
      await wakeLock?.release();
      wakeLock = null;
    } else if (!wakeLock || wakeLock.released) {
      wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
    }
  } catch {
    /* ไม่รองรับหรือแบตต่ำ */
  }
}
