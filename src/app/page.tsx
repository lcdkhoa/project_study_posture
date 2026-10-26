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
import { usePostureEvaluator } from '@/modules/posture/hooks/use-posture-evaluator.ts';
import { useSessionTelemetry } from '@/modules/analytics/hooks/use-session-telemetry.ts';
import { useAppSettings } from '@/modules/storage/hooks/use-app-settings.ts';
import { CanvasRenderer } from '@/modules/vision/services/canvas-renderer.ts';
import { VIOLATION_LABELS } from '@/modules/posture/services/alert-phrases.ts';
import { defaultAlertSynthesizer } from '@/modules/posture/services/alert-synthesizer.ts';
import { FAILURE_MESSAGES } from '@/modules/posture/services/calibration-guide.ts';
import type { PostureThresholds } from '@/modules/posture/types/posture.types.ts';

export default function LiveMonitoringPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  // Persisted settings (thresholds, audio, camera choice, layout)
  const { settings, isLoaded: settingsLoaded, updateSettings } = useAppSettings();
  const soundEnabled = settings.soundAlertEnabled;
  const speechEnabled = settings.speechAlertEnabled;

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
    evaluateFrame,
    resetEvaluator,
    lastResult,
  } = usePostureEvaluator({
    onCalibrated: (b) => {
      addLog('Đã hiệu chuẩn xong và lưu tư thế chuẩn của em.', 'success');
      updateSettings({
        personalBaseline: {
          shoulderWidth: b.shoulderWidth,
          neckVerticalRatio: b.neckVerticalRatio,
          tiltOffsetDeg: b.tiltOffsetDeg ?? 0,
          calibratedAt: b.calibratedAt ?? new Date().toISOString(),
        },
      });
    },
    onCalibrationFailed: (state) => {
      if (state.failure) addLog(`Hiệu chuẩn chưa được: ${FAILURE_MESSAGES[state.failure]}`, 'alert');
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
    if (settings.personalBaseline) {
      // Reuse the saved calibration: no need to calibrate every time the app opens
      setBaseline({ calibrated: true, ...settings.personalBaseline });
    }
  }, [settingsLoaded, settings, setThresholds, setDelaySeconds, setIsMirrored, setBaseline]);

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

  const handleToggleMirror = useCallback(() => {
    setIsMirrored(!isMirrored);
    updateSettings({ mirrorCamera: !isMirrored });
  }, [isMirrored, setIsMirrored, updateSettings]);

  const handleSwitchFacing = useCallback(async () => {
    const facing = await switchFacing();
    if (facing) {
      // switchFacing also sets mirror: on for the front camera, off for the back one
      updateSettings({ cameraFacing: facing, cameraDeviceId: '', mirrorCamera: facing === 'user' });
      addLog(facing === 'user' ? 'Đã chuyển sang camera trước.' : 'Đã chuyển sang camera sau.', 'info');
    } else {
      addLog('Không chuyển được camera. Máy có thể chỉ có một camera.', 'alert');
    }
  }, [switchFacing, updateSettings, addLog]);

  const handleSelectDevice = useCallback(
    async (deviceId: string) => {
      const res = await selectDevice(deviceId);
      if (res) {
        updateSettings({ cameraDeviceId: deviceId });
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
      const record = buildSessionRecord(mode);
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

          // 2. Evaluate posture against thresholds and mode
          const evalRes = evaluateFrame(detectedPoses, dt, isMirrored, {
            soundEnabled,
            speechEnabled,
          });

          // 3. Render skeleton and boxes
          CanvasRenderer.renderFrame(ctx, video, evalRes.annotatedPoses, {
            isMirrored,
            showBoundingBoxes: mode === 'classroom',
          });

          // 4. Update session telemetry
          if (detectedPoses.length > 0) {
            updateTick(dt, evalRes.hasViolation, evalRes.newAlerts);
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
    soundEnabled,
    speechEnabled,
    detectInVideo,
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
            calibration={calibration}
            isCalibrated={baseline.calibrated}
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
            onToggleMirror={handleToggleMirror}
            onSwitchFacing={handleSwitchFacing}
            onSelectDevice={handleSelectDevice}
            onToggleLargeView={() => updateSettings({ largeView: !isLargeView })}
            onResetStats={resetStats}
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
            />
          ) : (
            <ClassroomMonitorGrid evalResult={lastResult} />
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
