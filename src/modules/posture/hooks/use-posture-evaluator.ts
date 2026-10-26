'use client';

import { useState, useRef, useCallback } from 'react';
import type { DetectedPose } from '../../vision/types/vision.types.ts';
import type {
  PostureMode,
  PostureBaseline,
  PostureThresholds,
  EvaluationResult,
} from '../types/posture.types.ts';
import { CalibrationManager } from '../services/calibration-manager.ts';
import {
  evaluatePersonalPosture,
  evaluateClassroomPosture,
  pickPrimaryPose,
  EMPTY_EVALUATION,
} from '../services/posture-evaluator-core.ts';
import { defaultAlertSynthesizer } from '../services/alert-synthesizer.ts';
import { pickAlertClip } from '../services/alert-phrases.ts';

export function usePostureEvaluator(initialOptions?: {
  defaultMode?: PostureMode;
  initialThresholds?: PostureThresholds;
  delaySeconds?: number;
}) {
  const [mode, setMode] = useState<PostureMode>(initialOptions?.defaultMode || 'personal');
  const [thresholds, setThresholds] = useState<PostureThresholds>(
    initialOptions?.initialThresholds || {
      maxShoulderAngle: 8,
      maxProximityRatio: 125,
      minNeckRatio: 78,
    }
  );
  const [delaySeconds, setDelaySeconds] = useState<number>(initialOptions?.delaySeconds || 3);

  const [baseline, setBaseline] = useState<PostureBaseline>({
    calibrated: false,
    shoulderWidth: 0.35,
    neckVerticalRatio: 0.56,
  });

  const [isCalibrating, setIsCalibrating] = useState<boolean>(false);
  const [calibrationCountdown, setCalibrationCountdown] = useState<number>(3);
  const calibManagerRef = useRef<CalibrationManager>(new CalibrationManager());

  // Mutable timers for frame-rate independent tracking
  const badDurationRef = useRef<number>(0);
  const studentTimersRef = useRef<Record<string, number>>({});

  const [lastResult, setLastResult] = useState<EvaluationResult>(EMPTY_EVALUATION);

  // Calibration action
  const startCalibration = useCallback(() => {
    if (mode !== 'personal' || isCalibrating) return;

    calibManagerRef.current.reset();
    setIsCalibrating(true);
    setCalibrationCountdown(3);

    let count = 3;
    const interval = setInterval(() => {
      count--;
      if (count > 0) {
        setCalibrationCountdown(count);
      } else {
        clearInterval(interval);
        const newBaseline = calibManagerRef.current.calculateBaseline();
        setBaseline(newBaseline);
        setIsCalibrating(false);
      }
    }, 1000);
  }, [mode, isCalibrating]);

  // Frame evaluation step called per requestAnimationFrame
  const evaluateFrame = useCallback(
    (
      detectedPoses: DetectedPose[],
      dt: number,
      isMirrored: boolean,
      options: { soundEnabled: boolean; speechEnabled: boolean }
    ): EvaluationResult => {
      // If currently calibrating in personal mode, collect samples
      const primary = pickPrimaryPose(detectedPoses);
      if (isCalibrating && primary) {
        // Sample the same person the evaluator will track: the closest one
        calibManagerRef.current.addSample(primary.metrics);
        const calibResult: EvaluationResult = {
          ...EMPTY_EVALUATION,
          annotatedPoses: [{ ...primary, isViolating: false, label: 'Đang hiệu chuẩn...' }],
        };
        setLastResult(calibResult);
        return calibResult;
      }

      let res: EvaluationResult;

      if (mode === 'personal') {
        res = evaluatePersonalPosture(
          detectedPoses,
          dt,
          badDurationRef.current,
          baseline,
          thresholds,
          delaySeconds
        );
        badDurationRef.current = res.violationDuration;

        if (res.isConfirmedViolation) {
          const { clip, text } = pickAlertClip('personal', res.violationKinds);
          defaultAlertSynthesizer.triggerFeedback(text, {
            playSound: options.soundEnabled,
            speak: options.speechEnabled,
            clip,
          });
        }
      } else {
        res = evaluateClassroomPosture(
          detectedPoses,
          dt,
          studentTimersRef.current,
          thresholds,
          delaySeconds,
          isMirrored
        );

        const firstViolator = res.annotatedPoses.find((p) => p.isViolating);
        if (res.isConfirmedViolation && firstViolator) {
          const { clip, text } = pickAlertClip('classroom', res.violationKinds, firstViolator.studentId);
          defaultAlertSynthesizer.triggerFeedback(text, {
            playSound: options.soundEnabled,
            speak: options.speechEnabled,
            clip,
          });
        }
      }

      setLastResult(res);
      return res;
    },
    [mode, baseline, thresholds, delaySeconds, isCalibrating]
  );

  const resetEvaluator = useCallback(() => {
    badDurationRef.current = 0;
    studentTimersRef.current = {};
    setLastResult(EMPTY_EVALUATION);
  }, []);

  return {
    mode,
    setMode,
    thresholds,
    setThresholds,
    delaySeconds,
    setDelaySeconds,
    baseline,
    setBaseline,
    isCalibrating,
    calibrationCountdown,
    startCalibration,
    evaluateFrame,
    resetEvaluator,
    lastResult,
  };
}
