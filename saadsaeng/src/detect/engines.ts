import wasmLoaderPath from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import type { Landmark } from '../core/body';
import type { Delegate } from './landmarker';
import type { WorkerRequest, WorkerResponse } from './pose.worker';

export interface Engine {
  detect(video: HTMLVideoElement, timestamp: number): Promise<Landmark[][]>;
  close(): void;
}

const modelUrl = () => new URL('models/pose_landmarker_lite.task', document.baseURI).href;

/** ทางหลัก: ประมวลผลใน Web Worker เพื่อไม่ให้ UI ค้าง */
export async function createWorkerEngine(delegate: Delegate): Promise<Engine> {
  const worker = new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module' });
  let pending: { resolve(m: WorkerResponse): void; reject(e: Error): void } | null = null;

  const settle = (fn: (p: NonNullable<typeof pending>) => void) => {
    const p = pending;
    pending = null;
    if (p) fn(p);
  };
  worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) =>
    settle((p) => (data.type === 'error' ? p.reject(new Error(data.message)) : p.resolve(data)));
  worker.onerror = (e) => settle((p) => p.reject(new Error(e.message || 'เปิด Web Worker ไม่ได้')));

  const request = (msg: WorkerRequest, transfer: Transferable[] = []) =>
    new Promise<WorkerResponse>((resolve, reject) => {
      pending = { resolve, reject };
      worker.postMessage(msg, transfer);
    });

  try {
    await request({ type: 'init', delegate, modelUrl: modelUrl() });
  } catch (e) {
    worker.terminate();
    throw e;
  }

  return {
    async detect(video, timestamp) {
      const frame = await createImageBitmap(video);
      const res = await request({ type: 'detect', frame, timestamp }, [frame]);
      return res.type === 'result' ? res.poses : [];
    },
    close() {
      settle((p) => p.reject(new Error('ปิดตัวตรวจจับแล้ว')));
      worker.terminate();
    },
  };
}

/** ทางสำรองสำหรับเบราว์เซอร์ที่ใช้ WebGL ใน worker ไม่ได้ */
export async function createMainEngine(delegate: Delegate): Promise<Engine> {
  const { createLandmarker, detectPoses } = await import('./landmarker');
  const landmarker = await createLandmarker({ modelUrl: modelUrl(), delegate, wasmLoaderPath, wasmBinaryPath });
  return {
    detect: async (video, timestamp) => detectPoses(landmarker, video, timestamp),
    close: () => landmarker.close(),
  };
}
