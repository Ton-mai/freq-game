/**
 * MediaPipe Tasks 1.x ส่งสถิติการใช้งาน (ไม่ใช่ภาพ) ไปที่ odml.pa.googleapis.com เอง และไม่มีตัวเลือกให้ปิด
 * เกมนี้ไม่ควรส่งอะไรออกนอกเครื่อง จึงให้ fetch ใช้ได้เฉพาะโดเมนของเกม
 * หน้าเว็บมี CSP กันอีกชั้น แต่ CSP แบบ <meta> ไม่ครอบคลุม Web Worker จึงต้องกันตรงนี้ด้วย
 */
export function blockCrossOriginFetch(): void {
  const original = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (url.origin !== location.origin) {
      return Promise.reject(new TypeError(`บล็อกการเชื่อมต่อออกนอกเกม: ${url.host}`));
    }
    return original(input, init);
  };
}
