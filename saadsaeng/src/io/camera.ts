import { CONFIG } from '../config';

export class Camera {
  private stream: MediaStream | null = null;
  private generation = 0;

  constructor(readonly video: HTMLVideoElement) {}

  /** ต้องเรียกจากการแตะของผู้ใช้ คืน false ถ้าถูกยกเลิกระหว่างรอสิทธิ์ */
  async start(): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException('no mediaDevices', window.isSecureContext ? 'NotSupportedError' : 'SecurityError');
    }
    this.stop();
    const generation = this.generation;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: CONFIG.camera.width },
        height: { ideal: CONFIG.camera.height },
      },
    });
    if (generation !== this.generation) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play();
    return true;
  }

  stop(): void {
    this.generation++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  /** กล้องอาจถูกระบบปิดตอนสลับแอป เปิดใหม่ถ้าจำเป็น */
  async resume(): Promise<void> {
    if (this.stream?.getVideoTracks()[0]?.readyState === 'live') await this.video.play();
    else await this.start();
  }

  get ready(): boolean {
    return this.stream !== null && this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && this.video.videoWidth > 0;
  }
}

export function cameraErrorMessage(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  switch (name) {
    case 'NotAllowedError':
      return 'เบราว์เซอร์ไม่ได้รับอนุญาตให้ใช้กล้อง เปิดสิทธิ์กล้องของเว็บนี้ในการตั้งค่า แล้วกดเปิดกล้องอีกครั้ง';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'ไม่พบกล้องในเครื่องนี้';
    case 'NotReadableError':
      return 'กล้องถูกแอปอื่นใช้อยู่ ปิดแอปนั้นแล้วกดเปิดกล้องอีกครั้ง';
    case 'SecurityError':
      return 'กล้องใช้ได้เฉพาะลิงก์ที่ขึ้นต้นด้วย https:// เท่านั้น';
    case 'NotSupportedError':
      return 'เบราว์เซอร์นี้ใช้กล้องไม่ได้ ลองเปิดลิงก์ด้วย Safari หรือ Chrome แทนเบราว์เซอร์ในแอปแชท';
    default:
      return `เปิดกล้องไม่สำเร็จ (${name || String(e)}) ลองกดเปิดกล้องอีกครั้ง`;
  }
}
