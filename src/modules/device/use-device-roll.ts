'use client';

import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import { rollFromGravity } from './device-roll.ts';

// A phone reports motion many times a second; silence for this long means no usable sensor
const FIRST_EVENT_TIMEOUT_MS = 1000;

type MotionPermission = 'granted' | 'denied' | 'default';
interface MotionEventWithPermission {
  requestPermission?: () => Promise<MotionPermission>;
}

/**
 * The phone's roll (degrees) from the accelerometer, kept in a ref so the frame loop can read it
 * without re-rendering. Laptops, refused permission and old browsers simply report no sensor.
 */
export function useDeviceRoll(): {
  rollRef: MutableRefObject<number | undefined>;
  requestAccess(): Promise<boolean>;
} {
  const rollRef = useRef<number | undefined>(undefined);
  const listenerRef = useRef<((e: DeviceMotionEvent) => void) | null>(null);
  const waitersRef = useRef<Array<() => void>>([]);

  const attach = useCallback(() => {
    if (listenerRef.current) return;
    const onMotion = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity;
      if (!g || typeof g.x !== 'number' || typeof g.y !== 'number') return;
      rollRef.current = rollFromGravity(g.x, g.y);
      const waiters = waitersRef.current;
      waitersRef.current = [];
      for (const resolve of waiters) resolve();
    };
    listenerRef.current = onMotion;
    window.addEventListener('devicemotion', onMotion);
  }, []);

  const waitForEvent = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        const onEvent = () => {
          clearTimeout(timer);
          resolve(true);
        };
        const timer = setTimeout(() => {
          waitersRef.current = waitersRef.current.filter((w) => w !== onEvent);
          resolve(false);
        }, FIRST_EVENT_TIMEOUT_MS);
        waitersRef.current.push(onEvent);
      }),
    []
  );

  /** Call at the very start of a tap handler: iPhone only asks for permission inside the tap. */
  const requestAccess = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') return false;
    try {
      // Called before any await so it still counts as part of the user's tap
      const ask = (DeviceMotionEvent as unknown as MotionEventWithPermission).requestPermission;
      const permission = typeof ask === 'function' ? ask.call(DeviceMotionEvent) : undefined;
      if (permission && (await permission) !== 'granted') return false;
      attach();
      return await waitForEvent();
    } catch {
      return false;
    }
  }, [attach, waitForEvent]);

  useEffect(
    () => () => {
      if (listenerRef.current) window.removeEventListener('devicemotion', listenerRef.current);
      listenerRef.current = null;
      waitersRef.current = [];
    },
    []
  );

  return { rollRef, requestAccess };
}
