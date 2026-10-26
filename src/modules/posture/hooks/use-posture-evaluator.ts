'use client';

import { useState, useRef, useCallback } from 'react';
import type { DetectedPose } from '../../vision/types/vision.types.ts';
import type {
  PostureMode,
  PostureBaseline,
  PostureThresholds,
  EvaluationResult,
} from '../types/posture.types.ts';
import {
  evaluatePersonalPosture,
  evaluateClassroomPosture,
  pickPrimaryPose,
  EMPTY_EVALUATION,
} from '../services/posture-evaluator-core.ts';
import {
  IDLE_CALIBRATION,
  isCalibrationActive,
  startCalibrationState,
  stepCalibration,
  type CalibrationEvent,
  type CalibrationState,
} from '../services/calibration-guide.ts';
import { defaultAlertSynthesizer } from '../services/alert-synthesizer.ts';
import { ALERT_PHRASES, pickAlertClip } from '../services/alert-phrases.ts';

export const DEFAULT_BASELINE: PostureBaseline = {
  calibrated: false,
  shoulderWidth: 0.35,
  neckVerticalRatio: 0.56,
  tiltOffsetDeg: 0,
};

// Praise at most this often so it never becomes noise
const GOOD_JOB_COOLDOWN_MS = 20000;

interface AudioOptions {
  soundEnabled: boolean;
  speechEnabled: boolean;
}

export function usePostureEvaluator(initialOptions?: {
  defaultMode?: PostureMode;
  initialThresholds?: PostureThresholds;
  delaySeconds?: number;
  onCalibrated?: (baseline: PostureBaseline) => void;
  onCalibrationFailed?: (state: CalibrationState) => void;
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

  const [baseline, setBaseline] = useState<PostureBaseline>(DEFAULT_BASELINE);

  // Calibration runs frame by frame; the ref is the source of truth inside the RAF loop
  const calibRef = useRef<CalibrationState>(IDLE_CALIBRATION);
  const [calibration, setCalibration] = useState<CalibrationState>(IDLE_CALIBRATION);
  const callbacksRef = useRef(initialOptions);
  callbacksRef.current = initialOptions;
  const pendingStartVoiceRef = useRef(false);

  // Mutable timers for frame-rate independent tracking
  const badDurationRef = useRef<number>(0);
  const studentTimersRef = useRef<Record<string, number>>({});
  const wasConfirmedRef = useRef<boolean>(false);
  const lastGoodJobRef = useRef<number>(-Infinity);

  const [lastResult, setLastResult] = useState<EvaluationResult>(EMPTY_EVALUATION);

  const updateCalibration = useCallback((next: CalibrationState) => {
    calibRef.current = next;
    setCalibration(next);
  }, []);

  const speak = useCallback((clip: keyof typeof ALERT_PHRASES, options: AudioOptions) => {
    if (options.speechEnabled) defaultAlertSynthesizer.playVoice(clip, ALERT_PHRASES[clip].text);
  }, []);

  const handleCalibrationEvents = useCallback(
    (events: CalibrationEvent[], options: AudioOptions) => {
      for (const ev of events) {
        if (ev.type === 'voice') speak(ev.clip, options);
        if (ev.type === 'completed') {
          setBaseline(ev.baseline);
          badDurationRef.current = 0;
          callbacksRef.current?.onCalibrated?.(ev.baseline);
        }
        if (ev.type === 'failed') callbacksRef.current?.onCalibrationFailed?.(calibRef.current);
      }
    },
    [speak]
  );

  // Calibration action: the instruction voice plays on the next frame (needs audio options)
  const startCalibration = useCallback(() => {
    if (mode !== 'personal' || isCalibrationActive(calibRef.current)) return;
    const { state } = startCalibrationState();
    pendingStartVoiceRef.current = true;
    updateCalibration(state);
  }, [mode, updateCalibration]);

  const cancelCalibration = useCallback(() => {
    pendingStartVoiceRef.current = false;
    updateCalibration({ ...IDLE_CALIBRATION });
  }, [updateCalibration]);

  // Frame evaluation step called per requestAnimationFrame
  const evaluateFrame = useCallback(
    (detectedPoses: DetectedPose[], dt: number, isMirrored: boolean, options: AudioOptions): EvaluationResult => {
      const primary = pickPrimaryPose(detectedPoses);
      const calib = calibRef.current;

      if (calib.phase !== 'idle' && calib.phase !== 'failed') {
        if (pendingStartVoiceRef.current) {
          pendingStartVoiceRef.current = false;
          handleCalibrationEvents(startCalibrationState().events, options);
        }
        const { state, events } = stepCalibration(calib, primary?.metrics, dt);
        if (state !== calib) updateCalibration(state);
        handleCalibrationEvents(events, options);

        if (isCalibrationActive(state)) {
          const calibResult: EvaluationResult = {
            ...EMPTY_EVALUATION,
            annotatedPoses: primary
              ? [{ ...primary, isViolating: false, isWarning: !!state.issue, label: 'Đang hiệu chuẩn...' }]
              : [],
          };
          setLastResult(calibResult);
          return calibResult;
        }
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
        } else if (wasConfirmedRef.current && !res.hasViolation && res.annotatedPoses.length > 0) {
          // The student fixed their posture after an alert: encourage them
          const now = performance.now();
          if (now - lastGoodJobRef.current >= GOOD_JOB_COOLDOWN_MS) {
            lastGoodJobRef.current = now;
            speak('good-job', options);
          }
        }
        if (res.isConfirmedViolation || !res.hasViolation) {
          wasConfirmedRef.current = res.isConfirmedViolation;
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
    [mode, baseline, thresholds, delaySeconds, handleCalibrationEvents, updateCalibration, speak]
  );

  const resetEvaluator = useCallback(() => {
    badDurationRef.current = 0;
    studentTimersRef.current = {};
    wasConfirmedRef.current = false;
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
    calibration,
    isCalibrating: isCalibrationActive(calibration),
    startCalibration,
    cancelCalibration,
    evaluateFrame,
    resetEvaluator,
    lastResult,
  };
}
