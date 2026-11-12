'use client';

import { useEffect, useState } from 'react';

/**
 * Keeps the screen on while `active` (phones dim and lock the screen,
 * which would stop the camera). The lock is released by the browser when the
 * tab is hidden, so it is requested again on return.
 */
export function useWakeLock(active: boolean): { isSupported: boolean } {
  const [isSupported, setIsSupported] = useState(false);

  useEffect(() => {
    setIsSupported(typeof navigator !== 'undefined' && 'wakeLock' in navigator);
  }, []);

  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          lock.release().catch(() => undefined);
          return;
        }
        sentinel = lock;
      } catch {
        /* denied (e.g. low battery): the app still works without it */
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) void acquire();
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      sentinel?.release().catch(() => undefined);
      sentinel = null;
    };
  }, [active]);

  return { isSupported };
}
