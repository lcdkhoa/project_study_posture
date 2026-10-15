'use client';

import { useState, useRef, useCallback } from 'react';
import type { DetectedPose } from '../types/vision.types.ts';
import { analyzeSinglePose } from '../services/pose-analyzer.ts';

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

      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );

      // Try GPU delegate first, fallback to CPU if GPU context fails
      let landmarkerInstance;
      try {
        landmarkerInstance = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 6, // Up to 6 students simultaneously
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch (gpuError) {
        console.warn('[usePoseLandmarker] GPU delegate failed, falling back to CPU:', gpuError);
        landmarkerInstance = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 6,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }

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
            const metrics = analyzeSinglePose(lm);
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

  return {
    isLoaded,
    isLoading,
    error,
    loadModel,
    detectInVideo,
  };
}
