'use client';

import { useState, useRef, useCallback } from 'react';
import type { DetectedPose } from '../types/vision.types.ts';
import { analyzeSinglePose } from '../services/pose-analyzer.ts';

// Must match the exact @mediapipe/tasks-vision version in package.json
export const MEDIAPIPE_VERSION = '0.10.35';

const MODEL_SOURCES = [
  {
    wasm: '/mediapipe/wasm',
    model: '/models/pose_landmarker_lite.task',
  },
  {
    wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
    model:
      'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  },
] as const;

export function usePoseLandmarker() {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const landmarkerRef = useRef<any>(null);

  const loadModel = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    if (typeof window === 'undefined') return null;

    setIsLoading(true);
    setError(null);

    try {
      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');

      const create = async (source: (typeof MODEL_SOURCES)[number]) => {
        const vision = await FilesetResolver.forVisionTasks(source.wasm);
        // Try GPU delegate first, fallback to CPU if GPU context fails
        for (const delegate of ['GPU', 'CPU'] as const) {
          try {
            return await PoseLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: source.model, delegate },
              runningMode: 'VIDEO',
              numPoses: 6, // Up to 6 students simultaneously
              minPoseDetectionConfidence: 0.5,
              minPosePresenceConfidence: 0.5,
              minTrackingConfidence: 0.5,
            });
          } catch (delegateError) {
            if (delegate === 'CPU') throw delegateError;
            console.warn('[usePoseLandmarker] GPU delegate failed, falling back to CPU:', delegateError);
          }
        }
        throw new Error('unreachable');
      };

      // Bundled files first (offline), CDN only if they are missing
      let landmarkerInstance;
      let lastError: unknown;
      for (const source of MODEL_SOURCES) {
        try {
          landmarkerInstance = await create(source);
          break;
        } catch (sourceError) {
          lastError = sourceError;
          console.warn(`[usePoseLandmarker] Could not load model from ${source.wasm}:`, sourceError);
        }
      }
      if (!landmarkerInstance) throw lastError;

      landmarkerRef.current = landmarkerInstance;
      setIsLoaded(true);
      setIsLoading(false);
      return landmarkerInstance;
    } catch (err: any) {
      const message = `Không thể nạp mô hình AI MediaPipe: ${err.message || err}`;
      setError(message);
      setIsLoading(false);
      return null;
    }
  }, []);

  const detectInVideo = useCallback(
    (video: HTMLVideoElement, timestamp: number): DetectedPose[] => {
      if (!landmarkerRef.current || video.readyState < 2) {
        return [];
      }

      try {
        const result = landmarkerRef.current.detectForVideo(video, timestamp);
        const validPoses: DetectedPose[] = [];

        if (result?.landmarks && result.landmarks.length > 0) {
          for (const lm of result.landmarks) {
            // Landmarks are normalized per axis; the aspect ratio restores true angles
            const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 1;
            const metrics = analyzeSinglePose(lm, aspect);
            if (metrics) {
              validPoses.push({ landmarks: lm, metrics });
            }
          }
        }

        return validPoses;
      } catch (e) {
        console.warn('[usePoseLandmarker] Frame detection skipped:', e);
        return [];
      }
    },
    []
  );

  /** Personal mode tracks one person, classroom up to six: fewer poses means less work per frame. */
  const setMaxPoses = useCallback(async (n: number): Promise<void> => {
    try {
      await landmarkerRef.current?.setOptions({ numPoses: n });
    } catch (e) {
      console.warn('[usePoseLandmarker] Could not change numPoses:', e);
    }
  }, []);

  return {
    isLoaded,
    isLoading,
    error,
    loadModel,
    detectInVideo,
    setMaxPoses,
  };
}
