'use client';

import React, { useRef, useEffect, useCallback, useMemo, useState } from 'react';
import { VideoContainer } from '@/components/live/VideoContainer.tsx';
import { StartScreen } from '@/components/live/StartScreen.tsx';
import { StatusPill } from '@/components/live/StatusPill.tsx';
import { SessionChips } from '@/components/live/SessionChips.tsx';
import { BottomBar } from '@/components/live/BottomBar.tsx';
import { describeStatus } from '@/components/live/status-text.ts';
import { SettingsSheet } from '@/components/settings/SettingsSheet.tsx';
import { PersonalTelemetryPanel } from '@/components/personal/PersonalTelemetryPanel.tsx';
import { ClassroomMonitorGrid } from '@/components/classroom/ClassroomMonitorGrid.tsx';

import { useCameraStream } from '@/modules/vision/hooks/use-camera-stream.ts';
import { listCameraOptions } from '@/modules/vision/services/camera-labels.ts';
import { usePoseLandmarker } from '@/modules/vision/hooks/use-pose-landmarker.ts';
import { useIrisDistance } from '@/modules/vision/hooks/use-iris-distance.ts';
import {
  distanceCmFromIris,
  focalLengthFromFov,
  focalLengthFromKnownDistance,
} from '@/modules/vision/services/iris-distance.ts';
import { selectBaseline, rescaleEyeDistance } from '@/modules/posture/services/baseline-store.ts';
import { usePostureEvaluator } from '@/modules/posture/hooks/use-posture-evaluator.ts';
import { EMPTY_EVALUATION } from '@/modules/posture/services/posture-evaluator-core.ts';
import { useSessionTelemetry } from '@/modules/analytics/hooks/use-session-telemetry.ts';
import { useWakeLock } from '@/modules/device/use-wake-lock.ts';
import { useDeviceRoll } from '@/modules/device/use-device-roll.ts';
import { elapsedForFrame } from '@/lib/frame-time.ts';
import { createRateGate, DETECTION_INTERVAL_MS, UI_INTERVAL_MS } from '@/lib/rate-gate.ts';
import { useAppSettings } from '@/modules/settings/use-app-settings.ts';
import { CanvasRenderer } from '@/modules/vision/services/canvas-renderer.ts';
import { getViolationLabel } from '@/modules/posture/services/alert-phrases.ts';
import { defaultAlertSynthesizer } from '@/modules/posture/services/alert-synthesizer.ts';
import { advisoryMessage, getFailureMessage } from '@/modules/posture/services/calibration-guide.ts';
import { formatStudentId, getMessages, type Locale } from '@/modules/i18n/index.ts';
import { LocaleProvider } from '@/modules/i18n/LocaleContext.tsx';
import type { PostureThresholds } from '@/modules/posture/types/posture.types.ts';
import type { CameraView } from '@/modules/vision/types/vision.types.ts';
import type { EvaluationResult } from '@/modules/posture/types/posture.types.ts';

// How long a camera notice stays in the status strip
const NOTICE_SECONDS = 6;

export default function LiveMonitoringPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const lastIrisPxRef = useRef<number | undefined>(undefined);
  // Newest evaluation; React only sees it a few times a second (lastResult)
  const latestResultRef = useRef<EvaluationResult>(EMPTY_EVALUATION);
  const [lastResult, setLastResult] = useState<EvaluationResult>(EMPTY_EVALUATION);

  // Persisted settings (language, thresholds, audio, camera choice, layout)
  const { settings, isLoaded: settingsLoaded, updateSettings } = useAppSettings();
  const locale: Locale = settings.language;
  const messages = useMemo(() => getMessages(locale), [locale]);
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;
  const soundEnabled = settings.soundAlertEnabled;
  const speechEnabled = settings.speechAlertEnabled;

  const handleLocaleChange = useCallback(
    (next: Locale) => {
      updateSettings({ language: next });
      defaultAlertSynthesizer.setLocale(next);
    },
    [updateSettings]
  );

  // Camera & Vision Hooks
  const {
    videoRef,
    isActive: isCameraActive,
    isMirrored,
    errorKey: cameraErrorKey,
    errorDetail: cameraErrorDetail,
    interrupted: cameraInterrupted,
    devices: cameraDevices,
    prefs: cameraPrefs,
    resolution: cameraResolution,
    activeDeviceId,
    activeFacing,
    fellBack: cameraFellBack,
    startCamera,
    switchFacing,
    selectDevice,
    setIsMirrored,
  } = useCameraStream(true);

  const cameraOptions = useMemo(() => listCameraOptions(cameraDevices, locale), [cameraDevices, locale]);

  // Ruler-calibrated focal length of the camera in use (each camera has its own)
  const cameraFocalRatio = activeDeviceId ? settings.cameraFocalRatios[activeDeviceId] : undefined;

  // An interrupted camera (call, other app) shows the start screen again
  const rawCameraError = cameraErrorKey
    ? cameraErrorKey === 'cameraUnknown'
      ? messages.errors.cameraUnknown(cameraErrorDetail ?? '')
      : messages.errors[cameraErrorKey]
    : null;
  const cameraError = cameraInterrupted ? messages.errors.cameraInterrupted : rawCameraError;
  const isCameraRunning = isCameraActive && !cameraInterrupted;
  const [isPaused, setIsPaused] = useState(false);
  // Read after an await (the tilt-sensor wait), when the state captured by the tap may be stale
  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  // Short on-screen notice (camera changed, saved camera missing): the event log is hidden in
  // Cài đặt › Nâng cao, so these also show for a few seconds in the status strip
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), NOTICE_SECONDS * 1000);
  }, []);
  useEffect(
    () => () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    },
    []
  );

  // Tilt sensor for the "stand the phone up" step; the overlay reads it a few times a second
  const { rollRef, requestAccess: requestRollAccess } = useDeviceRoll();
  const [calibrationRollDeg, setCalibrationRollDeg] = useState<number | undefined>(undefined);

  const {
    isLoaded: isAiLoaded,
    isLoading: isLoadingAi,
    errorDetail: aiErrorDetail,
    loadModel,
    detectInVideo,
    setMaxPoses,
  } = usePoseLandmarker();
  const aiError = aiErrorDetail ? messages.errors.poseLoadFailed(aiErrorDetail) : null;

  // Optional second model: iris size gives the face-to-phone distance (the close-to-notebook
  // check compares it with the calibration; the cm value is shown for reference only)
  const { isAvailable: isIrisAvailable, loadModel: loadIrisModel, measureIrisPx } = useIrisDistance();

  // Session Telemetry Hook
  const {
    stats,
    logs,
    clockFormatted,
    goodPosturePercentage,
    addLog,
    updateTick,
    flush: flushStats,
    resetStats,
  } = useSessionTelemetry(locale);

  // Posture Evaluator Hook
  const {
    mode,
    setMode,
    view,
    setView,
    thresholds,
    setThresholds,
    delaySeconds,
    setDelaySeconds,
    baseline,
    setBaseline,
    calibration,
    isCalibrating,
    startCalibration,
    skipCountdown,
    cancelCalibration,
    isClassroomCalibrating,
    startClassroomCalibration,
    evaluateFrame,
    resetEvaluator: resetEvaluatorState,
  } = usePostureEvaluator({
    locale,
    onCalibrated: (b, advisory) => {
      const activeLocale = localeRef.current;
      const m = getMessages(activeLocale);
      addLog(m.logs.calibratedDone, 'success');
      if (advisory) addLog(advisoryMessage(advisory, b.levelChecked ?? false, activeLocale), 'info');
      updateSettings({
        personalBaselines: {
          [b.view]: {
          view: b.view,
          shoulderWidth: b.shoulderWidth,
          neckVerticalRatio: b.neckVerticalRatio,
          tiltOffsetDeg: b.tiltOffsetDeg ?? 0,
          headTiltOffsetDeg: b.headTiltOffsetDeg,
          neckAngleDeg: b.neckAngleDeg,
          trunkAngleDeg: b.trunkAngleDeg,
          eyeDistanceCm: b.eyeDistanceCm,
          cameraDeviceId: activeDeviceId,
          levelChecked: b.levelChecked,
          calibratedAt: b.calibratedAt ?? new Date().toISOString(),
          },
        },
      });
    },
    onCalibrationFailed: (state) => {
      const activeLocale = localeRef.current;
      if (state.failure) {
        addLog(getMessages(activeLocale).logs.calibrationFailed(getFailureMessage(state.failure, activeLocale)), 'alert');
      }
    },
    onClassroomCalibrated: (count) => {
      const m = getMessages(localeRef.current);
      addLog(
        count > 0 ? m.logs.classroomCalibrated(count) : m.logs.classroomCalibrateEmpty,
        count > 0 ? 'success' : 'alert'
      );
    },
  });

  const resetEvaluator = useCallback(() => {
    resetEvaluatorState();
    latestResultRef.current = EMPTY_EVALUATION;
    setLastResult(EMPTY_EVALUATION);
  }, [resetEvaluatorState]);

  // One person in personal mode is much cheaper than tracking six
  useEffect(() => {
    if (isAiLoaded) void setMaxPoses(mode === 'personal' ? 1 : 6);
  }, [isAiLoaded, mode, setMaxPoses]);

  // Apply saved settings once they have been read from this device (localStorage)
  const settingsAppliedRef = useRef(false);
  useEffect(() => {
    if (!settingsLoaded || settingsAppliedRef.current) return;
    settingsAppliedRef.current = true;
    setThresholds(settings.thresholds);
    setDelaySeconds(settings.detectionDelaySeconds);
    setIsMirrored(settings.mirrorCamera);
    setView(settings.cameraView);
  }, [settingsLoaded, settings, setThresholds, setDelaySeconds, setIsMirrored, setView]);

  // Mirror follows the camera that actually opened (front mirrored, back not); the toggle still works afterwards
  const mirrorKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeFacing && !activeDeviceId) return;
    const key = `${activeDeviceId ?? ''}:${activeFacing ?? ''}`;
    if (mirrorKeyRef.current === key) return;
    const first = mirrorKeyRef.current === null;
    mirrorKeyRef.current = key;
    // The very first camera keeps the saved mirror choice unless it is a back camera
    if (first && activeFacing !== 'environment') return;
    const mirrored = activeFacing !== 'environment';
    setIsMirrored(mirrored);
    updateSettings({ mirrorCamera: mirrored });
  }, [activeDeviceId, activeFacing, setIsMirrored, updateSettings]);

  useEffect(() => {
    if (!cameraFellBack) return;
    const message = getMessages(localeRef.current).logs.cameraFellBack;
    addLog(message, 'info');
    showNotice(message);
  }, [cameraFellBack, addLog, showNotice]);

  const cameraKeyRef = useRef<string | null>(null);
  // Reuse the saved calibration of this camera placement and camera: no need to calibrate every time
  useEffect(() => {
    if (!settingsLoaded) return;
    setBaseline(selectBaseline(settings.personalBaselines, view, activeDeviceId));

    // Tell the student once per camera change that the saved posture belongs to another camera
    const key = `${view}:${activeDeviceId ?? ''}`;
    if (cameraKeyRef.current === key) return;
    cameraKeyRef.current = key;
    const saved = settings.personalBaselines[view];
    if (saved?.cameraDeviceId && activeDeviceId && saved.cameraDeviceId !== activeDeviceId) {
      const message = getMessages(localeRef.current).logs.cameraChanged;
      addLog(message, 'info');
      showNotice(message);
    }
  }, [settingsLoaded, view, activeDeviceId, settings.personalBaselines, setBaseline, addLog, showNotice]);

  useEffect(() => {
    defaultAlertSynthesizer.setVolume(settings.alertVolume);
  }, [settings.alertVolume]);

  useEffect(() => {
    defaultAlertSynthesizer.setLocale(locale);
  }, [locale]);

  const handleThresholdsChange = useCallback(
    (next: PostureThresholds) => {
      setThresholds(next);
      updateSettings({ thresholds: next });
    },
    [setThresholds, updateSettings]
  );

  const handleDelayChange = useCallback(
    (delay: number) => {
      setDelaySeconds(delay);
      updateSettings({ detectionDelaySeconds: delay });
    },
    [setDelaySeconds, updateSettings]
  );

  const handleViewChange = useCallback(
    (next: CameraView) => {
      if (next === view) return;
      setView(next);
      updateSettings({ cameraView: next });
      const logsText = getMessages(localeRef.current).logs;
      addLog(next === 'side' ? logsText.viewSideHint : logsText.viewFrontHint, 'info');
    },
    [view, setView, updateSettings, addLog]
  );

  // One ruler measurement gives the camera's focal length, so iris size converts to real cm
  const handleCalibrateFocal = useCallback(
    (knownDistanceCm: number): boolean => {
      const irisPx = lastIrisPxRef.current;
      const width = videoRef.current?.videoWidth;
      if (irisPx === undefined || !width || !activeDeviceId) return false;
      const newRatio = focalLengthFromKnownDistance(irisPx, knownDistanceCm) / width;
      // The saved front baseline stored its cm with the old focal ratio: rescale it with the new one
      const oldRatio = settings.cameraFocalRatios[activeDeviceId] ?? focalLengthFromFov(width) / width;
      const saved = settings.personalBaselines.front;
      const fitsCamera = !!saved && (!saved.cameraDeviceId || !activeDeviceId || saved.cameraDeviceId === activeDeviceId);
      updateSettings({
        cameraFocalRatios: { ...settings.cameraFocalRatios, [activeDeviceId]: newRatio },
        ...(saved && fitsCamera ? { personalBaselines: { front: rescaleEyeDistance(saved, oldRatio, newRatio) } } : {}),
      });
      addLog(getMessages(localeRef.current).logs.rulerCalibrated(knownDistanceCm), 'success');
      return true;
    },
    [updateSettings, addLog, videoRef, settings.cameraFocalRatios, settings.personalBaselines.front, activeDeviceId]
  );

  const handleToggleMirror = useCallback(() => {
    setIsMirrored(!isMirrored);
    updateSettings({ mirrorCamera: !isMirrored });
  }, [isMirrored, setIsMirrored, updateSettings]);

  const handleSwitchFacing = useCallback(async () => {
    const facing = await switchFacing();
    const logsText = getMessages(localeRef.current).logs;
    if (facing) {
      // Mirror is set by the facing effect; focal ratios are kept per camera
      updateSettings({ cameraFacing: facing, cameraDeviceId: '' });
      addLog(facing === 'user' ? logsText.switchedFront : logsText.switchedBack, 'info');
    } else {
      addLog(logsText.switchFailed, 'alert');
    }
  }, [switchFacing, updateSettings, addLog]);

  // Camera off (start screen): only the saved choice changes; the next "Start camera" opens that camera
  const handleChooseFacing = useCallback(() => {
    const facing = settings.cameraFacing === 'user' ? 'environment' : 'user';
    updateSettings({ cameraFacing: facing, cameraDeviceId: '' });
  }, [settings.cameraFacing, updateSettings]);

  const handleSelectDevice = useCallback(
    async (deviceId: string) => {
      const res = await selectDevice(deviceId);
      if (res) {
        updateSettings({ cameraDeviceId: deviceId });
        const m = getMessages(localeRef.current);
        const label = cameraOptions.find((o) => o.deviceId === deviceId)?.name ?? m.common.defaultCamera;
        addLog(m.logs.usingCamera(label), 'info');
      }
    },
    [selectDevice, updateSettings, cameraOptions, addLog]
  );

  // Mode switch handler
  const handleModeChange = useCallback(
    (newMode: 'personal' | 'classroom') => {
      setMode(newMode);
      resetEvaluator();
      const logsText = getMessages(localeRef.current).logs;
      addLog(newMode === 'personal' ? logsText.modePersonal : logsText.modeClassroom, 'info');
    },
    [setMode, resetEvaluator, addLog]
  );

  // Calibration buttons are taps too. Unlocking audio and asking for the tilt sensor (iPhone)
  // must both happen before any await: browsers only allow them inside the tap
  const handleStartCalibration = useCallback(() => {
    if (isPaused) return;
    defaultAlertSynthesizer.unlock();
    void requestRollAccess().then((hasTiltSensor) => {
      // The sensor wait takes up to ~1 s: the student may have paused or left the app meanwhile
      if (isPausedRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      startCalibration(hasTiltSensor);
    });
  }, [isPaused, requestRollAccess, startCalibration]);

  const handleStartClassroomCalibration = useCallback(() => {
    defaultAlertSynthesizer.unlock();
    startClassroomCalibration();
  }, [startClassroomCalibration]);

  const handleTogglePause = useCallback(() => {
    // Drop the running violation timer so a stale one does not fire right after resuming
    if (!isPaused && mode === 'personal') resetEvaluator();
    setIsPaused(!isPaused);
  }, [isPaused, mode, resetEvaluator]);

  // A calibration in progress cannot continue while hidden (the student has left the frame);
  // a finished or failed panel stays
  useEffect(() => {
    if (!isCalibrating) return;
    const onHidden = () => {
      if (document.visibilityState === 'hidden') cancelCalibration();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, [isCalibrating, cancelCalibration]);

  useWakeLock(isCameraRunning && isAiLoaded && !isPaused);

  // Start camera and load pose model
  const handleStart = async () => {
    // Must stay before any await: browsers only honor audio started inside the tap
    defaultAlertSynthesizer.unlock();
    setIsPaused(false);
    const logsText = getMessages(localeRef.current).logs;
    addLog(logsText.loadingPoseModel, 'info');
    const model = await loadModel();
    if (!model) {
      addLog(logsText.loadPoseFailed, 'alert');
      return;
    }

    addLog(logsText.modelReady, 'success');
    // The iris model is optional; load it in the background
    loadIrisModel().then((m) => {
      if (!m) addLog(getMessages(localeRef.current).logs.irisUnavailable, 'info');
    });
    const mediaStream = await startCamera({
      facing: settings.cameraFacing,
      deviceId: settings.cameraDeviceId || undefined,
    });
    if (!mediaStream) {
      addLog(logsText.cameraOpenFailed, 'alert');
      return;
    }

    addLog(logsText.systemRunning, 'success');
  };

  // Main animation frame loop
  useEffect(() => {
    if (!isCameraRunning || !isAiLoaded) return;

    let isMounted = true;

    if (isPaused) {
      // Camera stays open; nothing is detected, evaluated or drawn
      canvasRef.current?.getContext('2d')?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      return;
    }

    // The loop runs every frame, but detection, evaluation and drawing run at ~15 Hz
    // and React is updated at ~5 Hz (phones overheat and lag otherwise)
    const detectGate = createRateGate(DETECTION_INTERVAL_MS);
    const uiGate = createRateGate(UI_INTERVAL_MS);
    let lastProcessedMs = performance.now();

    const processFrame = () => {
      if (!isMounted) return;

      const now = performance.now();
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2 && detectGate(now)) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // dt spans two processed frames, not two animation ticks: violation timers depend on it
          const dt = elapsedForFrame(lastProcessedMs, now);
          lastProcessedMs = now;

          // The canvas follows the video size (it changes when the phone rotates)
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 480;
          }

          // 1. Detect poses with MediaPipe
          const detectedPoses = detectInVideo(video, now);

          // 2. Eye distance from the iris (front camera, personal mode only)
          let eyeDistanceCm: number | undefined;
          if (mode === 'personal' && view === 'front') {
            const irisPx = measureIrisPx(video, now);
            lastIrisPxRef.current = irisPx;
            const width = video.videoWidth || canvas.width;
            const focalPx = cameraFocalRatio !== undefined ? cameraFocalRatio * width : focalLengthFromFov(width);
            if (irisPx !== undefined) eyeDistanceCm = distanceCmFromIris(irisPx, focalPx);
          }

          // 3. Evaluate posture against thresholds and mode
          const evalRes = evaluateFrame(
            detectedPoses,
            dt,
            isMirrored,
            { soundEnabled, speechEnabled },
            eyeDistanceCm,
            rollRef.current
          );
          latestResultRef.current = evalRes;

          // 4. Draw the skeleton over the live video
          const activeLocale = localeRef.current;
          CanvasRenderer.drawOverlay(ctx, evalRes.annotatedPoses, {
            isMirrored,
            showBoundingBoxes: mode === 'classroom',
            defaultLabel: getMessages(activeLocale).common.studentFallback,
          });

          // 5. Session telemetry accumulates every processed frame; alerts are never throttled
          if (detectedPoses.length > 0) {
            updateTick(dt, evalRes.hasViolation, evalRes.newAlerts, evalRes.violationKinds);
            for (const alert of evalRes.newAlerts) {
              const what = alert.kinds.map((k) => getViolationLabel(k, activeLocale)).join(', ');
              addLog(
                alert.studentId
                  ? `${formatStudentId(alert.studentId, activeLocale)}: ${what}`
                  : getMessages(activeLocale).logs.alertPrefix(what),
                'alert'
              );
            }
          }

          // 6. Only the visual state is throttled; a new alert is shown at once
          const uiDue = uiGate(now);
          if (uiDue || evalRes.newAlerts.length > 0) {
            setLastResult(evalRes);
            flushStats();
          }
          if (uiDue) {
            const roll = rollRef.current;
            setCalibrationRollDeg(roll === undefined ? undefined : Math.round(roll));
          }
        }
      }

      animFrameIdRef.current = requestAnimationFrame(processFrame);
    };

    animFrameIdRef.current = requestAnimationFrame(processFrame);

    return () => {
      isMounted = false;
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
      // Show the newest state when the loop stops (pause, mode change)
      setLastResult(latestResultRef.current);
      flushStats();
    };
  }, [
    isCameraRunning,
    isPaused,
    isAiLoaded,
    isMirrored,
    mode,
    view,
    cameraFocalRatio,
    soundEnabled,
    speechEnabled,
    detectInVideo,
    measureIrisPx,
    evaluateFrame,
    updateTick,
    flushStats,
    addLog,
    videoRef,
    rollRef,
  ]);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const isCalibrated = baseline.calibrated && baseline.view === view;
  const baseStatus = describeStatus({ evalResult: lastResult, mode, view, isCalibrated, isPaused, isCalibrating }, locale);
  const status = notice ? { ...baseStatus, detail: notice } : baseStatus;
  // While building up to an alert, show how long the deviation has lasted (personal mode)
  const violationSeconds =
    !isPaused && mode === 'personal' && lastResult.hasViolation ? lastResult.violationDuration : undefined;
  const showCalibration = calibration.phase !== 'idle';

  const measurements =
    mode === 'personal' ? (
      <PersonalTelemetryPanel
        evalResult={lastResult}
        baseline={baseline}
        thresholds={thresholds}
        view={view}
        focalCalibrated={cameraFocalRatio !== undefined}
      />
    ) : (
      <ClassroomMonitorGrid evalResult={lastResult} isCalibrating={isClassroomCalibrating} />
    );

  const barProps = {
    mode,
    isCalibrated,
    isCalibrating,
    isClassroomCalibrating,
    isPaused,
    onStartCalibration: handleStartCalibration,
    onStartClassroomCalibration: handleStartClassroomCalibration,
    onTogglePause: handleTogglePause,
    onOpenSettings: () => setIsSettingsOpen(true),
  };

  const chips = (
    <SessionChips
      clockFormatted={clockFormatted}
      goodPosturePercentage={goodPosturePercentage}
      alertCount={stats.alertCount}
    />
  );

  return (
    <LocaleProvider locale={locale} setLocale={handleLocaleChange}>
      {/* Phone: the camera fills the screen with controls on top. Laptop (lg): camera left, status column right */}
      <div className="h-[100dvh] w-full overflow-hidden bg-black lg:grid lg:grid-cols-[1fr_380px] lg:bg-slate-950">
        {isCameraRunning && <h1 className="sr-only">Posture Guard</h1>}

        <main className="relative h-[100dvh] min-w-0 lg:p-4">
          <div className="relative h-full w-full overflow-hidden lg:rounded-2xl lg:border lg:border-slate-800">
            <VideoContainer
              videoRef={videoRef}
              canvasRef={canvasRef}
              isActive={isCameraRunning}
              isMirrored={isMirrored}
              isDanger={!isPaused && lastResult.isConfirmedViolation}
              videoAspect={cameraResolution}
              calibration={calibration}
              calibrationRollDeg={calibrationRollDeg}
              isGuidanceMuted={settings.alertVolume === 0 || !speechEnabled}
              onRetryCalibration={handleStartCalibration}
              onCancelCalibration={cancelCalibration}
              onSkipCountdown={skipCountdown}
            />

            {/* Phone overlays; the calibration panel takes the status pill's place */}
            {isCameraRunning && !showCalibration && (
              <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 lg:hidden">
                <StatusPill status={status} violationSeconds={violationSeconds} />
              </div>
            )}
            {isCameraRunning && (
              <div className="absolute inset-x-0 bottom-0 z-30 flex flex-col gap-2 lg:hidden">
                {chips}
                <BottomBar variant="bar" {...barProps} />
              </div>
            )}
          </div>
        </main>

        {/* Only the readings scroll; status and buttons always stay in view */}
        <aside className="hidden h-[100dvh] min-w-0 flex-col gap-4 py-4 pr-4 lg:flex" aria-label={messages.aside.statusAria}>
          <StatusPill status={status} violationSeconds={violationSeconds} />
          {chips}
          <div className="min-h-0 flex-1 overflow-y-auto">{measurements}</div>
          <BottomBar variant="row" {...barProps} />
        </aside>

        {!isCameraRunning && (
          <StartScreen
            isLoading={isLoadingAi}
            errorText={cameraError || aiError}
            onStart={handleStart}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        <SettingsSheet
          open={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          mode={mode}
          onModeChange={handleModeChange}
          view={view}
          onViewChange={handleViewChange}
          isCalibrating={isCalibrating}
          cameraOptions={cameraOptions}
          activeDeviceId={activeDeviceId}
          onSelectDevice={handleSelectDevice}
          isCameraRunning={isCameraRunning}
          cameraFacing={isCameraRunning ? cameraPrefs.facing : settings.cameraFacing}
          onSwitchFacing={isCameraRunning ? handleSwitchFacing : handleChooseFacing}
          isMirrored={isMirrored}
          onToggleMirror={handleToggleMirror}
          delaySeconds={delaySeconds}
          onDelayChange={handleDelayChange}
          soundEnabled={soundEnabled}
          onToggleSound={(v) => updateSettings({ soundAlertEnabled: v })}
          speechEnabled={speechEnabled}
          onToggleSpeech={(v) => updateSettings({ speechAlertEnabled: v })}
          volume={settings.alertVolume}
          onVolumeChange={(v) => updateSettings({ alertVolume: v })}
          thresholds={thresholds}
          onThresholdsChange={handleThresholdsChange}
          measurements={measurements}
          focalCalibrated={cameraFocalRatio !== undefined}
          canMeasureIris={isIrisAvailable}
          onCalibrateFocal={handleCalibrateFocal}
          logs={logs}
          onResetStats={resetStats}
        />
      </div>
    </LocaleProvider>
  );
}
