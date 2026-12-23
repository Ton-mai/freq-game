import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm?url';
import type { Landmark } from '../core/body';
import { createLandmarker, detectPoses, type Delegate } from './landmarker';
import { blockCrossOriginFetch } from './networkGuard';

export type WorkerRequest =
  | { type: 'init'; delegate: Delegate; modelUrl: string }
  | { type: 'detect'; frame: ImageBitmap; timestamp: number };

export type WorkerResponse =
  | { type: 'ready' }
  | { type: 'result'; poses: Landmark[][] }
  | { type: 'error'; message: string };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(m: WorkerResponse): void;
};

blockCrossOriginFetch();

let landmarker: PoseLandmarker | undefined;

scope.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      landmarker = await createLandmarker({
        modelUrl: data.modelUrl,
        delegate: data.delegate,
        wasmLoaderPath,
        wasmBinaryPath,
        // กำหนดเอง เพราะไลบรารีดูจาก user agent แล้วไม่รู้จัก Chrome บน iPhone
        canvas: new OffscreenCanvas(1, 1),
      });
      scope.postMessage({ type: 'ready' });
      return;
    }
    try {
      if (!landmarker) throw new Error('landmarker ยังไม่พร้อม');
      scope.postMessage({ type: 'result', poses: detectPoses(landmarker, data.frame, data.timestamp) });
    } finally {
      data.frame.close();
    }
  } catch (e) {
    scope.postMessage({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
