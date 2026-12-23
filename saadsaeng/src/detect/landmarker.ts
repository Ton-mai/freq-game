import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { CONFIG } from '../config';
import type { Landmark } from '../core/body';

export type Delegate = 'GPU' | 'CPU';

export interface LandmarkerSource {
  modelUrl: string;
  wasmLoaderPath: string;
  wasmBinaryPath: string;
  delegate: Delegate;
  canvas?: OffscreenCanvas;
}

export function createLandmarker(src: LandmarkerSource): Promise<PoseLandmarker> {
  const { numPoses, minPoseDetectionConfidence, minPosePresenceConfidence, minTrackingConfidence } = CONFIG.detection;
  return PoseLandmarker.createFromOptions(
    { wasmLoaderPath: src.wasmLoaderPath, wasmBinaryPath: src.wasmBinaryPath },
    {
      baseOptions: { modelAssetPath: src.modelUrl, delegate: src.delegate },
      runningMode: 'VIDEO',
      numPoses,
      minPoseDetectionConfidence,
      minPosePresenceConfidence,
      minTrackingConfidence,
      ...(src.canvas ? { canvas: src.canvas } : {}),
    },
  );
}

export function detectPoses(lm: PoseLandmarker, frame: TexImageSource, timestamp: number): Landmark[][] {
  return lm
    .detectForVideo(frame, timestamp)
    .landmarks.map((pose) => pose.map(({ x, y, visibility }) => ({ x, y, visibility })));
}
