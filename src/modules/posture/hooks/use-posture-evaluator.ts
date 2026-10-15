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
} from '../services/posture-evaluator-core.ts';
import { defaultAlertSynthesizer } from '../services/alert-synthesizer.ts';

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

  const [lastResult, setLastResult] = useState<EvaluationResult>({
    annotatedPoses: [],
    hasViolation: false,
    isConfirmedViolation: false,
    violationDuration: 0,
    reasons: [],
    violatingStudents: [],
  });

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
      if (isCalibrating && detectedPoses.length > 0) {
        calibManagerRef.current.addSample(detectedPoses[0].metrics);
        const calibResult: EvaluationResult = {
          annotatedPoses: detectedPoses.map((p) => ({
            ...p,
            isViolating: false,
            label: 'Đang hiệu chuẩn...',
          })),
          hasViolation: false,
          isConfirmedViolation: false,
          violationDuration: 0,
          reasons: [],
          violatingStudents: [],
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
          const spoken = res.reasons.length > 0 ? res.reasons[0] : 'Vui lòng ngồi thẳng lưng lên';
          defaultAlertSynthesizer.triggerFeedback(spoken, {
            playSound: options.soundEnabled,
            speak: options.speechEnabled,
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

        if (res.isConfirmedViolation && res.violatingStudents.length > 0) {
          const firstStudent = res.violatingStudents[0].split('(')[0].trim();
          defaultAlertSynthesizer.triggerFeedback(`Chú ý tư thế ngồi của ${firstStudent}`, {
            playSound: options.soundEnabled,
            speak: options.speechEnabled,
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
    setLastResult({
      annotatedPoses: [],
      hasViolation: false,
      isConfirmedViolation: false,
      violationDuration: 0,
      reasons: [],
      violatingStudents: [],
    });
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
