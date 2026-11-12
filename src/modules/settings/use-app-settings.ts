'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  parseStoredSettings,
  type SettingsPatch,
  type SystemSettings,
} from './settings-schema.ts';

function readStored(): SystemSettings {
  try {
    return parseStoredSettings(localStorage.getItem(SETTINGS_STORAGE_KEY));
  } catch {
    // Storage blocked (private mode, site data disabled)
    return parseStoredSettings(null);
  }
}

function writeStored(settings: SystemSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {
    console.warn('[useAppSettings] Save failed:', e);
  }
}

/**
 * Loads settings from localStorage after mount (avoids an SSR mismatch) and
 * saves changes back (debounced), so thresholds, audio and camera choices
 * survive a page refresh.
 */
export function useAppSettings(saveDelayMs: number = 300) {
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const latestRef = useRef<SystemSettings>(DEFAULT_SETTINGS);
  const dirtyRef = useRef<boolean>(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const stored = readStored();
    latestRef.current = stored;
    setSettings(stored);
    setIsLoaded(true);
  }, []);

  const flush = useCallback(() => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    writeStored(latestRef.current);
  }, []);

  const updateSettings = useCallback(
    (patch: SettingsPatch) => {
      const next: SystemSettings = {
        ...latestRef.current,
        ...patch,
        thresholds: { ...latestRef.current.thresholds, ...(patch.thresholds || {}) },
        personalBaselines: { ...latestRef.current.personalBaselines, ...(patch.personalBaselines || {}) },
      };
      latestRef.current = next;
      dirtyRef.current = true;
      setSettings(next);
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
