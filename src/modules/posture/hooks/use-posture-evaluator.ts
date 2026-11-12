'use client';

import { useState, useRef, useCallback } from 'react';
import type { CameraView, DetectedPose, PoseMetrics } from '../../vision/types/vision.types.ts';
import type {
  PostureMode,
  PostureBaseline,
  PostureThresholds,
  PostureTelemetry,
  EvaluationResult,
} from '../types/posture.types.ts';
import {
  evaluatePersonalPosture,
  evaluateClassroomPosture,
  pickPrimaryPose,
  createClassroomState,
  startClassroomCalibration as beginClassroomCalibration,
  EMPTY_EVALUATION,
  type ClassroomState,
} from '../services/posture-evaluator-core.ts';
import {
  IDLE_CALIBRATION,
  DEFAULT_CALIBRATION_CONFIG,
  isCalibrationActive,
  isCalibrationDisplayChanged,
  startCalibrationState,
  stepCalibration,
  type CalibrationAdvisory,
  type CalibrationEvent,
  type CalibrationState,
} from '../services/calibration-guide.ts';
import { DEFAULT_THRESHOLDS } from '../services/posture-science.ts';
import { smoothMetrics, smoothScalar } from '../../vision/services/metric-smoother.ts';
import { defaultAlertSynthesizer } from '../services/alert-synthesizer.ts';
import { ALERT_PHRASES, pickAlertClip } from '../services/alert-phrases.ts';

export const DEFAULT_BASELINE: PostureBaseline = {
  calibrated: false,
  view: 'front',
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
  onCalibrated?: (baseline: PostureBaseline, advisory?: CalibrationAdvisory) => void;
  onCalibrationFailed?: (state: CalibrationState) => void;
  onClassroomCalibrated?: (studentCount: number) => void;
}) {
  const [mode, setMode] = useState<PostureMode>(initialOptions?.defaultMode || 'personal');
  const [view, setView] = useState<CameraView>('front');
  const [thresholds, setThresholds] = useState<PostureThresholds>(
    initialOptions?.initialThresholds || { ...DEFAULT_THRESHOLDS }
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
  const classroomRef = useRef<ClassroomState>(createClassroomState());
  const [isClassroomCalibrating, setIsClassroomCalibrating] = useState<boolean>(false);
  const wasConfirmedRef = useRef<boolean>(false);
  const lastGoodJobRef = useRef<number>(-Infinity);

  // Smoothed measurements and last frame's flags (hysteresis)
  const smoothedRef = useRef<PoseMetrics | undefined>(undefined);
  const eyeDistanceRef = useRef<number | undefined>(undefined);
  const prevTelemetryRef = useRef<PostureTelemetry | undefined>(undefined);

  const updateCalibration = useCallback((next: CalibrationState) => {
    const prev = calibRef.current;
    calibRef.current = next;
    // Frame-by-frame progress stays in the ref; React only hears about changes the screen shows
    if (isCalibrationDisplayChanged(prev, next)) setCalibration(next);
  }, []);

  const speak = useCallback((clip: keyof typeof ALERT_PHRASES, options: AudioOptions) => {
    if (options.speechEnabled) void defaultAlertSynthesizer.playVoice(clip, ALERT_PHRASES[clip].text);
  }, []);

  const resetMeasurements = useCallback(() => {
    badDurationRef.current = 0;
    smoothedRef.current = undefined;
    prevTelemetryRef.current = undefined;
  }, []);

  const handleCalibrationEvents = useCallback(
    (events: CalibrationEvent[], options: AudioOptions) => {
      for (const ev of events) {
        if (ev.type === 'voice') speak(ev.clip, options);
        if (ev.type === 'completed') {
          setBaseline(ev.baseline);
          resetMeasurements();
          callbacksRef.current?.onCalibrated?.(ev.baseline, ev.advisory);
        }
        if (ev.type === 'failed') callbacksRef.current?.onCalibrationFailed?.(calibRef.current);
      }
    },
    [speak, resetMeasurements]
  );

  // Calibration action: the instruction voice plays on the next frame (needs audio options)
  const startCalibration = useCallback(() => {
    if (mode !== 'personal' || isCalibrationActive(calibRef.current)) return;
    const { state } = startCalibrationState(view);
    pendingStartVoiceRef.current = true;
    updateCalibration(state);
  }, [mode, view, updateCalibration]);

  const cancelCalibration = useCallback(() => {
    pendingStartVoiceRef.current = false;
    updateCalibration({ ...IDLE_CALIBRATION, view });
  }, [updateCalibration, view]);

  const startClassroomCalibration = useCallback(() => {
    beginClassroomCalibration(classroomRef.current);
    setIsClassroomCalibrating(true);
  }, []);

  const changeView = useCallback(
    (next: CameraView) => {
      setView(next);
      resetMeasurements();
      updateCalibration({ ...IDLE_CALIBRATION, view: next });
    },
    [resetMeasurements, updateCalibration]
  );

  /**
   * Frame evaluation step called per requestAnimationFrame.
   * `rawEyeDistanceCm` is the live iris measurement (front view), if a face was found.
   */
  const evaluateFrame = useCallback(
    (
      detectedPoses: DetectedPose[],
      dt: number,
      isMirrored: boolean,
      options: AudioOptions,
      rawEyeDistanceCm?: number
    ): EvaluationResult => {
      eyeDistanceRef.current = smoothScalar(eyeDistanceRef.current, rawEyeDistanceCm, dt, 0.6);
      const eyeDistanceCm = eyeDistanceRef.current;
      const calib = calibRef.current;

      if (mode === 'personal' && calib.phase !== 'idle' && calib.phase !== 'failed') {
        if (pendingStartVoiceRef.current) {
          pendingStartVoiceRef.current = false;
          handleCalibrationEvents(startCalibrationState(calib.view).events, options);
        }
        const primary = pickPrimaryPose(detectedPoses, calib.view);
        const cfg = { ...DEFAULT_CALIBRATION_CONFIG, asymmetryAdvisoryDeg: thresholds.maxShoulderAngle };
        const { state, events } = stepCalibration(calib, primary?.metrics, dt, cfg, eyeDistanceCm);
        if (state !== calib) updateCalibration(state);
        handleCalibrationEvents(events, options);

        if (isCalibrationActive(state)) {
          const calibResult: EvaluationResult = {
            ...EMPTY_EVALUATION,
            annotatedPoses: primary
              ? [{ ...primary, isViolating: false, isWarning: !!state.issue, label: 'Đang hiệu chuẩn...' }]
              : [],
          };
          return calibResult;
        }
      }

      let res: EvaluationResult;

      if (mode === 'personal') {
        const primary = pickPrimaryPose(detectedPoses, view);
        smoothedRef.current = primary ? smoothMetrics(smoothedRef.current, primary.metrics, dt) : undefined;
        const smoothedPoses = primary && smoothedRef.current ? [{ ...primary, metrics: smoothedRef.current }] : [];

        res = evaluatePersonalPosture(smoothedPoses, dt, badDurationRef.current, {
          view,
          baseline,
          thresholds,
          delaySeconds,
          eyeDistanceCm: view === 'front' ? eyeDistanceCm : undefined,
          previous: prevTelemetryRef.current,
        });
        badDurationRef.current = res.violationDuration;
        prevTelemetryRef.current = res.telemetry;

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
        const classroomRes = evaluateClassroomPosture(
          detectedPoses,
          dt,
          classroomRef.current,
          thresholds,
          delaySeconds,
          isMirrored
        );
        res = classroomRes;
        if (classroomRes.calibratedStudents !== undefined) {
          setIsClassroomCalibrating(false);
          callbacksRef.current?.onClassroomCalibrated?.(classroomRes.calibratedStudents);
        }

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

      return res;
    },
    [mode, view, baseline, thresholds, delaySeconds, handleCalibrationEvents, updateCalibration, speak]
  );

  const resetEvaluator = useCallback(() => {
    resetMeasurements();
    classroomRef.current = createClassroomState();
    setIsClassroomCalibrating(false);
    wasConfirmedRef.current = false;
  }, [resetMeasurements]);

  return {
    mode,
    setMode,
    view,
    setView: changeView,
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
    isClassroomCalibrating,
    startClassroomCalibration,
    evaluateFrame,
    resetEvaluator,
  };
}
