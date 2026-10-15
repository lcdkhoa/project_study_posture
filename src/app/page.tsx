'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Header } from '@/components/layout/Header.tsx';
import { VideoContainer } from '@/components/live/VideoContainer.tsx';
import { PersonalTelemetryPanel } from '@/components/personal/PersonalTelemetryPanel.tsx';
import { ClassroomMonitorGrid } from '@/components/classroom/ClassroomMonitorGrid.tsx';
import { SensitivitySliders } from '@/components/controls/SensitivitySliders.tsx';
import { SessionStatsPanel } from '@/components/analytics/SessionStatsPanel.tsx';

import { useCameraStream } from '@/modules/vision/hooks/use-camera-stream.ts';
import { usePoseLandmarker } from '@/modules/vision/hooks/use-pose-landmarker.ts';
import { usePostureEvaluator } from '@/modules/posture/hooks/use-posture-evaluator.ts';
import { useSessionTelemetry } from '@/modules/analytics/hooks/use-session-telemetry.ts';
import { CanvasRenderer } from '@/modules/vision/services/canvas-renderer.ts';

export default function LiveMonitoringPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(performance.now());

  // Camera & AI Vision Hooks
  const {
    videoRef,
    isActive: isCameraActive,
    isMirrored,
    error: cameraError,
    startCamera,
    toggleMirror,
  } = useCameraStream(true);

  const {
    isLoaded: isAiLoaded,
    isLoading: isLoadingAi,
    error: aiError,
    loadModel,
    detectInVideo,
  } = usePoseLandmarker();

  // Audio and notification toggles
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Posture Evaluator Hook
  const {
    mode,
    setMode,
    thresholds,
    setThresholds,
    delaySeconds,
    setDelaySeconds,
    baseline,
    isCalibrating,
    calibrationCountdown,
    startCalibration,
    evaluateFrame,
    resetEvaluator,
    lastResult,
  } = usePostureEvaluator();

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
      addLog('Không thể tải mô hình AI. Kiểm tra kết nối mạng!', 'alert');
      return;
    }

    addLog('Mô hình AI đã sẵn sàng. Đang mở Camera...', 'success');
    const mediaStream = await startCamera();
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
            speechEnabled: soundEnabled,
          });

          // 3. Render skeleton and boxes
          CanvasRenderer.renderFrame(ctx, video, evalRes.annotatedPoses, {
            isMirrored,
            showBoundingBoxes: mode === 'classroom',
          });

          // 4. Update session telemetry
          if (detectedPoses.length > 0) {
            const hasConfirmed = evalRes.isConfirmedViolation;
            const reasons = evalRes.reasons;
            updateTick(dt, evalRes.hasViolation, {
              alertTriggered: hasConfirmed,
              close: reasons.some((r) => r.includes('gần')),
              tilt: reasons.some((r) => r.includes('vai')),
              slouch: reasons.some((r) => r.includes('cổ') || r.includes('gù')),
            });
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
    detectInVideo,
    evaluateFrame,
    updateTick,
    videoRef,
  ]);

  // Log calibration status changes
  useEffect(() => {
    if (baseline.calibrated) {
      addLog('Đã hoàn tất hiệu chuẩn mẫu tư thế cá nhân.', 'success');
    }
  }, [baseline.calibrated, addLog]);

  // Status text for Header
  let statusText = 'Chưa bật Camera';
  if (isLoadingAi) statusText = 'Đang nạp AI WASM...';
  else if (isCameraActive && isAiLoaded) statusText = 'AI Đang Giám Sát';
  else if (cameraError || aiError) statusText = 'Lỗi Khởi Động';

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <Header
        mode={mode}
        onModeChange={handleModeChange}
        statusText={statusText}
        isAiRunning={isCameraActive && isAiLoaded}
        soundEnabled={soundEnabled}
        onToggleSound={setSoundEnabled}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Camera, Canvas & Controls (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <VideoContainer
            videoRef={videoRef}
            canvasRef={canvasRef}
            isActive={isCameraActive}
            isLoadingAi={isLoadingAi}
            isMirrored={isMirrored}
            mode={mode}
            isCalibrating={isCalibrating}
            calibrationCountdown={calibrationCountdown}
            evalResult={lastResult}
            delaySeconds={delaySeconds}
            onStartCamera={handleStart}
            onStartCalibration={startCalibration}
            onToggleMirror={toggleMirror}
            onResetStats={resetStats}
            onDelayChange={setDelaySeconds}
            onSaveSession={handleSaveSession}
          />
        </div>

        {/* Right Column: Telemetry, Sliders & Session Stats (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {mode === 'personal' ? (
            <PersonalTelemetryPanel
              evalResult={lastResult}
              baseline={baseline}
              thresholds={thresholds}
            />
          ) : (
            <ClassroomMonitorGrid evalResult={lastResult} />
          )}

          <SensitivitySliders
            thresholds={thresholds}
            onThresholdsChange={setThresholds}
          />

          <SessionStatsPanel
            stats={stats}
            clockFormatted={clockFormatted}
            goodPosturePercentage={goodPosturePercentage}
            logs={logs}
          />
        </div>
      </main>
    </div>
  );
}
