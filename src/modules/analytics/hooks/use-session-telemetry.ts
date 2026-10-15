'use client';

import { useState, useCallback, useMemo, useRef } from 'react';
import type { SessionStats, LogEntry } from '../types/analytics.types.ts';
import type { SessionRecord } from '../../storage/types/storage.types.ts';
import type { PostureMode } from '../../posture/types/posture.types.ts';

export function useSessionTelemetry() {
  const [stats, setStats] = useState<SessionStats>({
    totalSeconds: 0,
    badSeconds: 0,
    alertCount: 0,
    closeCount: 0,
    tiltCount: 0,
    slouchCount: 0,
  });

  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'init',
      timestamp: new Date().toLocaleTimeString('vi-VN'),
      message: 'Hệ thống AI Posture Guard sẵn sàng.',
      type: 'info',
    },
  ]);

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

  const updateTick = useCallback(
    (
      dt: number,
      isBad: boolean,
      violations?: { close?: boolean; tilt?: boolean; slouch?: boolean; alertTriggered?: boolean }
    ) => {
      setStats((prev) => {
        const totalSeconds = prev.totalSeconds + dt;
        const badSeconds = isBad ? prev.badSeconds + dt : prev.badSeconds;
        let alertCount = prev.alertCount;
        let closeCount = prev.closeCount;
        let tiltCount = prev.tiltCount;
        let slouchCount = prev.slouchCount;

        if (violations?.alertTriggered) {
          alertCount++;
          if (violations.close) closeCount++;
          if (violations.tilt) tiltCount++;
          if (violations.slouch) slouchCount++;
        }

        return {
          totalSeconds,
          badSeconds,
          alertCount,
          closeCount,
          tiltCount,
          slouchCount,
        };
      });
    },
    []
  );

  const resetStats = useCallback(() => {
    setStats({
      totalSeconds: 0,
      badSeconds: 0,
      alertCount: 0,
      closeCount: 0,
      tiltCount: 0,
      slouchCount: 0,
    });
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
    (mode: PostureMode, title?: string): Omit<SessionRecord, 'id'> => {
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
