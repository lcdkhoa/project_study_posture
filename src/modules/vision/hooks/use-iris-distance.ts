'use client';

import { useRef, useCallback, useState } from 'react';
import { irisDiameterPx } from '../services/iris-distance.ts';
import { MEDIAPIPE_VERSION } from './use-pose-landmarker.ts';

const FACE_MODEL_SOURCES = [
  {
    wasm: '/mediapipe/wasm',
    model: '/models/face_landmarker.task',
  },
  {
    wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
    model: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  },
] as const;

// Distance changes slowly; measuring 5 times a second keeps the pose model fast
const MEASURE_INTERVAL_MS = 200;
// A reading older than this is treated as "face not found"
const STALE_AFTER_MS = 1000;

/**
 * Measures the iris diameter in pixels with MediaPipe Face Landmarker.
 * The model is optional: if it cannot load, distance falls back to the shoulder-width scale.
 */
export function useIrisDistance() {
  const landmarkerRef = useRef<any>(null);
  const loadingRef = useRef<Promise<any> | null>(null);
  const lastRunRef = useRef<number>(-Infinity);
  const lastReadingRef = useRef<{ irisPx: number; at: number } | null>(null);
  const [isAvailable, setIsAvailable] = useState<boolean>(false);

  const loadModel = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    if (typeof window === 'undefined') return null;
    if (loadingRef.current) return loadingRef.current;

    loadingRef.current = (async () => {
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
      for (const source of FACE_MODEL_SOURCES) {
        try {
          const vision = await FilesetResolver.forVisionTasks(source.wasm);
          let instance: any;
          for (const delegate of ['GPU', 'CPU'] as const) {
            try {
              instance = await FaceLandmarker.createFromOptions(vision, {
                baseOptions: { modelAssetPath: source.model, delegate },
                runningMode: 'VIDEO',
                numFaces: 1,
              });
              break;
            } catch (delegateError) {
              if (delegate === 'CPU') throw delegateError;
              console.warn('[useIrisDistance] GPU delegate failed, falling back to CPU:', delegateError);
            }
          }
          landmarkerRef.current = instance;
          setIsAvailable(true);
          return instance;
        } catch (e) {
          console.warn(`[useIrisDistance] Could not load face model from ${source.model}:`, e);
        }
      }
      return null;
    })();
    return loadingRef.current;
  }, []);

  /**
   * Returns the latest iris diameter in pixels, or undefined when no face is seen.
   * Runs the face model at most every MEASURE_INTERVAL_MS.
   */
  const measureIrisPx = useCallback((video: HTMLVideoElement, timestamp: number): number | undefined => {
    const landmarker = landmarkerRef.current;
    if (!landmarker || video.readyState < 2) return undefined;

    if (timestamp - lastRunRef.current >= MEASURE_INTERVAL_MS) {
      lastRunRef.current = timestamp;
      try {
        const result = landmarker.detectForVideo(video, timestamp);
        const face = result?.faceLandmarks?.[0];
        const irisPx = face ? irisDiameterPx(face, video.videoWidth, video.videoHeight) : undefined;
        if (irisPx !== undefined) lastReadingRef.current = { irisPx, at: timestamp };
      } catch (e) {
        console.warn('[useIrisDistance] Frame skipped:', e);
      }
    }

    const reading = lastReadingRef.current;
    return reading && timestamp - reading.at <= STALE_AFTER_MS ? reading.irisPx : undefined;
  }, []);

  return { isAvailable, loadModel, measureIrisPx };
}
