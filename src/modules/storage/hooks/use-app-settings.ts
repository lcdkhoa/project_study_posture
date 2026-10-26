'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { SystemSettings } from '../types/storage.types.ts';
import { DEFAULT_THRESHOLDS } from '../../posture/services/posture-science.ts';

// Client-side mirror of DEFAULT_SETTINGS (the repo module imports node:fs)
const CLIENT_DEFAULTS: SystemSettings = {
  thresholds: { ...DEFAULT_THRESHOLDS },
  cameraView: 'front',
  detectionDelaySeconds: 3,
  soundAlertEnabled: true,
  speechAlertEnabled: true,
  mirrorCamera: true,
  alertVolume: 0.8,
  cameraFacing: 'user',
  largeView: false,
};

/**
 * Loads settings from /api/settings once and saves changes back (debounced),
 * so thresholds, audio and camera choices survive a page refresh.
 */
export function useAppSettings(saveDelayMs: number = 600) {
  const [settings, setSettings] = useState<SystemSettings>(CLIENT_DEFAULTS);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const pendingRef = useRef<Partial<SystemSettings>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SystemSettings | null) => {
        if (!cancelled && data) {
          setSettings({ ...CLIENT_DEFAULTS, ...data, thresholds: { ...CLIENT_DEFAULTS.thresholds, ...data.thresholds } });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const flush = useCallback(() => {
    const patch = pendingRef.current;
    pendingRef.current = {};
    if (Object.keys(patch).length === 0) return;
    fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch((e) => console.warn('[useAppSettings] Save failed:', e));
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<SystemSettings>) => {
      setSettings((prev) => ({
        ...prev,
        ...patch,
        thresholds: { ...prev.thresholds, ...(patch.thresholds || {}) },
      }));
      pendingRef.current = {
        ...pendingRef.current,
        ...patch,
        ...(patch.thresholds
          ? { thresholds: { ...(pendingRef.current.thresholds || {}), ...patch.thresholds } as SystemSettings['thresholds'] }
          : {}),
      };
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, saveDelayMs);
    },
    [flush, saveDelayMs]
  );

  // Save anything still pending when leaving the page
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      flush();
    };
  }, [flush]);

  return { settings, isLoaded, updateSettings };
}
