'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { SessionStats, LogEntry } from '../types/analytics.types.ts';
import type { AlertEvent, ViolationKind } from '../../posture/types/posture.types.ts';
import { DEFAULT_LOCALE, getMessages, intlLocale, type Locale } from '../../i18n/index.ts';

const EMPTY_STATS: SessionStats = {
  totalSeconds: 0,
  badSeconds: 0,
  alertCount: 0,
  closeCount: 0,
  tiltCount: 0,
  slouchCount: 0,
  postureSeconds: { close: 0, tilt: 0, slouch: 0 },
};

export function useSessionTelemetry(locale: Locale = DEFAULT_LOCALE) {
  const [stats, setStats] = useState<SessionStats>(EMPTY_STATS);
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;

  // Starts empty: a timestamp rendered on the server would not match the client (hydration error)
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const addLog = useCallback((message: string, type: 'info' | 'alert' | 'success' = 'info') => {
    const timestamp = new Date().toLocaleTimeString(intlLocale(localeRef.current));
    const newEntry: LogEntry = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp,
      message,
      type,
    };
    setLogs((prev) => [newEntry, ...prev.slice(0, 99)]); // Keep last 100 logs
  }, []);

  useEffect(() => {
    addLog(getMessages(localeRef.current).logs.ready, 'info');
  }, [addLog]);

  // Ticks accumulate here on every processed frame; flush() publishes them to React a few times a second
  const statsRef = useRef<SessionStats>(EMPTY_STATS);

  const updateTick = useCallback((dt: number, isBad: boolean, newAlerts: AlertEvent[] = [], kindsPresent: ViolationKind[] = []) => {
    const prev = statsRef.current;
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
    statsRef.current = next;
  }, []);

  const flush = useCallback(() => {
    setStats(statsRef.current);
  }, []);

  const resetStats = useCallback(() => {
    statsRef.current = EMPTY_STATS;
    setStats(EMPTY_STATS);
    addLog(getMessages(localeRef.current).logs.statsReset, 'info');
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

  return {
    stats,
    logs,
    clockFormatted,
    goodPosturePercentage,
    addLog,
    updateTick,
    flush,
    resetStats,
  };
}
