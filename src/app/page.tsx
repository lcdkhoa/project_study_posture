'use client';

import React, { useRef, useEffect, useCallback } from 'react';
import { Header } from '@/components/layout/Header.tsx';
import { VideoContainer } from '@/components/live/VideoContainer.tsx';
import { PersonalTelemetryPanel } from '@/components/personal/PersonalTelemetryPanel.tsx';
import { ClassroomMonitorGrid } from '@/components/classroom/ClassroomMonitorGrid.tsx';
import { SensitivitySliders } from '@/components/controls/SensitivitySliders.tsx';
import { AudioSettingsPanel } from '@/components/controls/AudioSettingsPanel.tsx';
import { SessionStatsPanel } from '@/components/analytics/SessionStatsPanel.tsx';

import { useCameraStream } from '@/modules/vision/hooks/use-camera-stream.ts';
import { usePoseLandmarker } from '@/modules/vision/hooks/use-pose-landmarker.ts';
import { useIrisDistance } from '@/modules/vision/hooks/use-iris-distance.ts';
import {
  distanceCmFromIris,
  focalLengthFromFov,
  focalLengthFromKnownDistance,
} from '@/modules/vision/services/iris-distance.ts';
import { MeasurementLog } from '@/modules/analytics/services/measurement-log.ts';
import { ReportExporter } from '@/modules/analytics/services/report-exporter.ts';
import { usePostureEvaluator } from '@/modules/posture/hooks/use-posture-evaluator.ts';
import { useSessionTelemetry } from '@/modules/analytics/hooks/use-session-telemetry.ts';
import { useAppSettings } from '@/modules/storage/hooks/use-app-settings.ts';
import { CanvasRenderer } from '@/modules/vision/services/canvas-renderer.ts';
import { VIOLATION_LABELS } from '@/modules/posture/services/alert-phrases.ts';
import { defaultAlertSynthesizer } from '@/modules/posture/services/alert-synthesizer.ts';
import {
  FAILURE_MESSAGES,
  advisoryFromBaseline,
  advisoryMessage,
} from '@/modules/posture/services/calibration-guide.ts';
import type { PostureThresholds } from '@/modules/posture/types/posture.types.ts';
import type { CameraView } from '@/modules/vision/types/vision.types.ts';

export default function LiveMonitoringPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const lastIrisPxRef = useRef<number | undefined>(undefined);
  const measurementLogRef = useRef<MeasurementLog>(new MeasurementLog());

  // Persisted settings (thresholds, audio, camera choice, layout)
  const { settings, isLoaded: settingsLoaded, updateSettings } = useAppSettings();
  const soundEnabled = settings.soundAlertEnabled;
  const speechEnabled = settings.speechAlertEnabled;
  const cameraFocalRatio = settings.cameraFocalRatio ?? undefined;

  // Camera & AI Vision Hooks
  const {
    videoRef,
    isActive: isCameraActive,
    isMirrored,
    error: cameraError,
    devices: cameraDevices,
    prefs: cameraPrefs,
    resolution: cameraResolution,
    startCamera,
    switchFacing,
    selectDevice,
    setIsMirrored,
  } = useCameraStream(true);

  const {
    isLoaded: isAiLoaded,
    isLoading: isLoadingAi,
    error: aiError,
    loadModel,
    detectInVideo,
  } = usePoseLandmarker();

  // Optional second model: eye-to-screen distance in cm from the iris size
  const { isAvailable: isIrisAvailable, loadModel: loadIrisModel, measureIrisPx } = useIrisDistance();

  // Session Telemetry Hook
  const {
    stats,
    logs,
    clockFormatted,
    goodPosturePercentage,
    addLog,
    updateTick,
    resetStats,
    buildSessionRecord,
  } = useSessionTelemetry();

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
    cancelCalibration,
    isClassroomCalibrating,
    startClassroomCalibration,
    evaluateFrame,
    resetEvaluator,
    lastResult,
  } = usePostureEvaluator({
    onCalibrated: (b, advisory) => {
      addLog('Đã hiệu chuẩn xong và lưu tư thế chuẩn của em.', 'success');
      if (advisory) addLog(advisoryMessage(advisory), 'info');
      updateSettings({
        personalBaseline: {
          view: b.view,
          shoulderWidth: b.shoulderWidth,
          neckVerticalRatio: b.neckVerticalRatio,
          tiltOffsetDeg: b.tiltOffsetDeg ?? 0,
          headTiltOffsetDeg: b.headTiltOffsetDeg,
          neckAngleDeg: b.neckAngleDeg,
          trunkAngleDeg: b.trunkAngleDeg,
          eyeDistanceCm: b.eyeDistanceCm,
          calibratedAt: b.calibratedAt ?? new Date().toISOString(),
        },
      });
    },
    onCalibrationFailed: (state) => {
      if (state.failure) addLog(`Hiệu chuẩn chưa được: ${FAILURE_MESSAGES[state.failure]}`, 'alert');
    },
    onClassroomCalibrated: (count) => {
      addLog(
        count > 0
          ? `Đã ghi mốc tư thế cho ${count} học sinh.`
          : 'Chưa ghi được mốc: không thấy học sinh nào ngồi yên đủ 3 giây.',
        count > 0 ? 'success' : 'alert'
      );
    },
  });

  // Apply saved settings once they arrive from the server
  const settingsAppliedRef = useRef(false);
  useEffect(() => {
    if (!settingsLoaded || settingsAppliedRef.current) return;
    settingsAppliedRef.current = true;
    setThresholds(settings.thresholds);
    setDelaySeconds(settings.detectionDelaySeconds);
    setIsMirrored(settings.mirrorCamera);
    setView(settings.cameraView);
    if (settings.personalBaseline) {
      // Reuse the saved calibration: no need to calibrate every time the app opens
      setBaseline({ calibrated: true, ...settings.personalBaseline });
    }
  }, [settingsLoaded, settings, setThresholds, setDelaySeconds, setIsMirrored, setBaseline, setView]);

  useEffect(() => {
    defaultAlertSynthesizer.setVolume(settings.alertVolume);
  }, [settings.alertVolume]);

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
      addLog(
        next === 'side'
          ? 'Camera bên hông: đặt camera ngang hông, cách 1–2 m, thấy rõ tai, vai và hông. Hãy hiệu chuẩn lại.'
          : 'Camera chính diện: ngồi giữa khung hình, thấy rõ đầu và hai vai. Hãy hiệu chuẩn lại nếu cần.',
        'info'
      );
    },
    [view, setView, updateSettings, addLog]
  );

  // One ruler measurement gives the camera's focal length, so iris size converts to real cm
  const handleCalibrateFocal = useCallback(
    (knownDistanceCm: number): boolean => {
      const irisPx = lastIrisPxRef.current;
      const width = videoRef.current?.videoWidth;
      if (irisPx === undefined || !width) return false;
      updateSettings({ cameraFocalRatio: focalLengthFromKnownDistance(irisPx, knownDistanceCm) / width });
      addLog(`Đã hiệu chỉnh khoảng cách camera theo thước: ${knownDistanceCm} cm.`, 'success');
      return true;
    },
    [updateSettings, addLog, videoRef]
  );

  const handleDownloadMeasurements = useCallback(() => {
    const log = measurementLogRef.current;
    if (log.size === 0) {
      addLog('Chưa có số liệu đo. Bật camera và ngồi trong khung hình trước.', 'alert');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    ReportExporter.downloadFile(log.toCsv(), `so-lieu-do-${stamp}.csv`, 'text/csv;charset=utf-8');
  }, [addLog]);

  const handleResetStats = useCallback(() => {
    resetStats();
    measurementLogRef.current.clear();
  }, [resetStats]);

  const handleToggleMirror = useCallback(() => {
    setIsMirrored(!isMirrored);
    updateSettings({ mirrorCamera: !isMirrored });
  }, [isMirrored, setIsMirrored, updateSettings]);

  const handleSwitchFacing = useCallback(async () => {
    const facing = await switchFacing();
    if (facing) {
      // switchFacing also sets mirror: on for the front camera, off for the back one
      // A different camera has a different focal length: the ruler calibration no longer applies
      updateSettings({ cameraFacing: facing, cameraDeviceId: '', mirrorCamera: facing === 'user', cameraFocalRatio: null });
      addLog(facing === 'user' ? 'Đã chuyển sang camera trước.' : 'Đã chuyển sang camera sau.', 'info');
    } else {
      addLog('Không chuyển được camera. Máy có thể chỉ có một camera.', 'alert');
    }
  }, [switchFacing, updateSettings, addLog]);

  const handleSelectDevice = useCallback(
    async (deviceId: string) => {
      const res = await selectDevice(deviceId);
      if (res) {
        updateSettings({ cameraDeviceId: deviceId, cameraFocalRatio: null });
        const label = cameraDevices.find((d) => d.deviceId === deviceId)?.label ?? 'camera mặc định';
        addLog(`Đang dùng ${label}.`, 'info');
      }
    },
    [selectDevice, updateSettings, cameraDevices, addLog]
  );

  // Mode switch handler
  const handleModeChange = useCallback(
    (newMode: 'personal' | 'classroom') => {
      setMode(newMode);
      resetEvaluator();
      addLog(
        newMode === 'personal'
          ? 'Đã chuyển sang Chế độ Cá nhân (1 Học sinh).'
          : 'Đã chuyển sang Chế độ Lớp học (Quét nhiều học sinh cùng lúc).',
        'info'
      );
    },
    [setMode, resetEvaluator, addLog]
  );

  // Start camera and load AI model
  const handleStart = async () => {
    addLog('Đang nạp mô hình AI MediaPipe PoseLandmarker...', 'info');
    const model = await loadModel();
    if (!model) {
      addLog('Không thể tải mô hình AI.', 'alert');
      return;
    }

    addLog('Mô hình AI đã sẵn sàng. Đang mở Camera...', 'success');
    // The iris model is optional; load it in the background
    loadIrisModel().then((m) => {
      if (!m) addLog('Không nạp được mô hình đo mống mắt; khoảng cách sẽ ước theo cỡ vai.', 'info');
    });
    const mediaStream = await startCamera({
      facing: settings.cameraFacing,
      deviceId: settings.cameraDeviceId || undefined,
    });
    if (!mediaStream) {
      addLog('Không thể mở Camera. Vui lòng cấp quyền!', 'alert');
      return;
    }

    lastTimeRef.current = performance.now();
    addLog('Hệ thống giám sát tư thế AI đang chạy.', 'success');
  };

  // Save completed session to Backend REST API
  const handleSaveSession = async () => {
    try {
      const advisory = mode === 'personal' ? advisoryFromBaseline(baseline, thresholds.maxShoulderAngle) : undefined;
      const record = buildSessionRecord(mode, {
        cameraView: mode === 'personal' ? view : undefined,
        screeningAdvice: advisory ? advisoryMessage(advisory) : undefined,
      });
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });

      if (res.ok) {
        const data = await res.json();
        addLog(`Đã lưu phiên học thành công vào hệ thống (ID: ${data.id})`, 'success');
      } else {
        addLog('Lỗi khi lưu phiên học lên máy chủ.', 'alert');
      }
    } catch (e: any) {
      addLog(`Lỗi lưu phiên: ${e.message}`, 'alert');
    }
  };

  // Main animation frame loop
  useEffect(() => {
    if (!isCameraActive || !isAiLoaded) return;

    let isMounted = true;

    const processFrame = () => {
      if (!isMounted) return;

      const now = performance.now();
      const dt = Math.min(0.5, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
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
            eyeDistanceCm
          );

          // 4. Render skeleton and boxes
          CanvasRenderer.renderFrame(ctx, video, evalRes.annotatedPoses, {
            isMirrored,
            showBoundingBoxes: mode === 'classroom',
          });

          // 5. Update session telemetry and the raw measurement log
          measurementLogRef.current.add(dt, evalRes.telemetry);
          if (detectedPoses.length > 0) {
            updateTick(dt, evalRes.hasViolation, evalRes.newAlerts, evalRes.violationKinds);
            for (const alert of evalRes.newAlerts) {
              const what = alert.kinds.map((k) => VIOLATION_LABELS[k]).join(', ');
              addLog(alert.studentId ? `${alert.studentId}: ${what}` : `Cảnh báo: ${what}`, 'alert');
            }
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
    };
  }, [
    isCameraActive,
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
    addLog,
    videoRef,
  ]);

  // Status text for Header
  let statusText = 'Chưa bật Camera';
  if (isLoadingAi) statusText = 'Đang nạp AI WASM...';
  else if (isCameraActive && isAiLoaded) statusText = 'AI Đang Giám Sát';
  else if (cameraError || aiError) statusText = 'Lỗi Khởi Động';

  const isLargeView = settings.largeView;

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <Header
        mode={mode}
        onModeChange={handleModeChange}
        statusText={statusText}
        isAiRunning={isCameraActive && isAiLoaded}
        soundEnabled={soundEnabled}
        onToggleSound={(v) => updateSettings({ soundAlertEnabled: v })}
        speechEnabled={speechEnabled}
        onToggleSpeech={(v) => updateSettings({ speechAlertEnabled: v })}
      />

      <main
        className={`flex-1 w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-6 ${
          isLargeView ? 'max-w-[1800px]' : 'max-w-7xl'
        }`}
      >
        {/* Camera, Canvas & Controls */}
        <div className={`${isLargeView ? 'lg:col-span-12' : 'lg:col-span-7'} flex flex-col gap-4`}>
          <VideoContainer
            videoRef={videoRef}
            canvasRef={canvasRef}
            isActive={isCameraActive}
            isLoadingAi={isLoadingAi}
            isMirrored={isMirrored}
            mode={mode}
            view={view}
            calibration={calibration}
            isCalibrated={baseline.calibrated && baseline.view === view}
            onCancelCalibration={cancelCalibration}
            evalResult={lastResult}
            delaySeconds={delaySeconds}
            cameraFacing={cameraPrefs.facing}
            cameraDevices={cameraDevices}
            cameraDeviceId={cameraPrefs.deviceId}
            isLargeView={isLargeView}
            videoAspect={cameraResolution}
            errorText={cameraError || aiError}
            onStartCamera={handleStart}
            onStartCalibration={startCalibration}
            onViewChange={handleViewChange}
            isClassroomCalibrating={isClassroomCalibrating}
            onStartClassroomCalibration={startClassroomCalibration}
            onDownloadMeasurements={handleDownloadMeasurements}
            onToggleMirror={handleToggleMirror}
            onSwitchFacing={handleSwitchFacing}
            onSelectDevice={handleSelectDevice}
            onToggleLargeView={() => updateSettings({ largeView: !isLargeView })}
            onResetStats={handleResetStats}
            onDelayChange={handleDelayChange}
            onSaveSession={handleSaveSession}
          />
        </div>

        {/* Telemetry, Sliders & Session Stats */}
        <div
          className={
            isLargeView
              ? 'lg:col-span-12 grid grid-cols-1 lg:grid-cols-2 gap-4 items-start'
              : 'lg:col-span-5 flex flex-col gap-4'
          }
        >
          {mode === 'personal' ? (
            <PersonalTelemetryPanel
              evalResult={lastResult}
              baseline={baseline}
              thresholds={thresholds}
              view={view}
              focalCalibrated={cameraFocalRatio !== undefined}
              canMeasureIris={isIrisAvailable}
              onCalibrateFocal={handleCalibrateFocal}
            />
          ) : (
            <ClassroomMonitorGrid evalResult={lastResult} isCalibrating={isClassroomCalibrating} />
          )}

          <SessionStatsPanel
            stats={stats}
            clockFormatted={clockFormatted}
            goodPosturePercentage={goodPosturePercentage}
            logs={logs}
          />

          <SensitivitySliders
            thresholds={thresholds}
            onThresholdsChange={handleThresholdsChange}
          />

          <AudioSettingsPanel
            volume={settings.alertVolume}
            soundEnabled={soundEnabled}
            speechEnabled={speechEnabled}
            onVolumeChange={(v) => updateSettings({ alertVolume: v })}
          />
        </div>
      </main>
    </div>
  );
}
