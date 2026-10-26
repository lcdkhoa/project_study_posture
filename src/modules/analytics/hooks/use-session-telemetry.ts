'use client';

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import type { SessionStats, LogEntry } from '../types/analytics.types.ts';
import type { SessionRecord } from '../../storage/types/storage.types.ts';
import type { PostureMode, AlertEvent, ViolationKind } from '../../posture/types/posture.types.ts';
import type { CameraView } from '../../vision/types/vision.types.ts';

const EMPTY_STATS: SessionStats = {
  totalSeconds: 0,
  badSeconds: 0,
  alertCount: 0,
  closeCount: 0,
  tiltCount: 0,
  slouchCount: 0,
  postureSeconds: { close: 0, tilt: 0, slouch: 0 },
};

export function useSessionTelemetry() {
  const [stats, setStats] = useState<SessionStats>(EMPTY_STATS);

  // Starts empty: a timestamp rendered on the server would not match the client (hydration error)
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const startTimeRef = useRef<string>(new Date().toISOString());

  const addLog = useCallback((message: string, type: 'info' | 'alert' | 'success' = 'info') => {
    const timestamp = new Date().toLocaleTimeString('vi-VN');
    const newEntry: LogEntry = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp,
      message,
      type,
    };
    setLogs((prev) => [newEntry, ...prev.slice(0, 99)]); // Keep last 100 logs
  }, []);

  useEffect(() => {
    addLog('Hệ thống AI Posture Guard sẵn sàng.', 'info');
  }, [addLog]);

  const updateTick = useCallback((dt: number, isBad: boolean, newAlerts: AlertEvent[] = [], kindsPresent: ViolationKind[] = []) => {
    setStats((prev) => {
      const postureSeconds = { ...prev.postureSeconds };
      for (const kind of kindsPresent) postureSeconds[kind] += dt;
      const next: SessionStats = {
        ...prev,
        totalSeconds: prev.totalSeconds + dt,
        badSeconds: isBad ? prev.badSeconds + dt : prev.badSeconds,
        postureSeconds,
      };

      // One alert per violation episode (rising edge), never per frame
      for (const alert of newAlerts) {
        next.alertCount++;
        if (alert.kinds.includes('close')) next.closeCount++;
        if (alert.kinds.includes('tilt')) next.tiltCount++;
        if (alert.kinds.includes('slouch')) next.slouchCount++;
      }

      return next;
    });
  }, []);

  const resetStats = useCallback(() => {
    setStats(EMPTY_STATS);
    startTimeRef.current = new Date().toISOString();
    addLog('Đã đặt lại thống kê phiên học.', 'info');
  }, [addLog]);

  const goodPosturePercentage = useMemo(() => {
    const total = Math.max(1, stats.totalSeconds);
    const good = Math.max(0, total - stats.badSeconds);
    return Math.max(0, Math.min(100, Math.round((good / total) * 100)));
  }, [stats.totalSeconds, stats.badSeconds]);

  const clockFormatted = useMemo(() => {
    const mins = String(Math.floor(stats.totalSeconds / 60)).padStart(2, '0');
    const secs = String(Math.floor(stats.totalSeconds % 60)).padStart(2, '0');
    return `${mins}:${secs}`;
  }, [stats.totalSeconds]);

  const buildSessionRecord = useCallback(
    (
      mode: PostureMode,
      extras: { title?: string; cameraView?: CameraView; screeningAdvice?: string } = {}
    ): Omit<SessionRecord, 'id'> => {
      const { title, cameraView, screeningAdvice } = extras;
      const now = new Date().toISOString();
      const goodSeconds = Math.max(0, stats.totalSeconds - stats.badSeconds);

      return {
        mode,
        title: title || (mode === 'personal' ? 'Phiên tự học cá nhân' : 'Giám sát lớp học'),
        startTime: startTimeRef.current,
        endTime: now,
        totalSeconds: Math.round(stats.totalSeconds),
        goodPostureSeconds: Math.round(goodSeconds),
        goodPosturePercentage,
        totalAlerts: stats.alertCount,
        violationsBreakdown: {
          closeCount: stats.closeCount,
          tiltCount: stats.tiltCount,
          slouchCount: stats.slouchCount,
        },
        cameraView,
        postureSeconds: {
          close: Math.round(stats.postureSeconds.close),
          tilt: Math.round(stats.postureSeconds.tilt),
          slouch: Math.round(stats.postureSeconds.slouch),
        },
        screeningAdvice,
        logs: logs.map((l) => ({
          timestamp: l.timestamp,
          message: l.message,
          type: l.type,
        })),
      };
    },
    [stats, goodPosturePercentage, logs]
  );

  return {
    stats,
    logs,
    clockFormatted,
    goodPosturePercentage,
    addLog,
    updateTick,
    resetStats,
    buildSessionRecord,
  };
}
