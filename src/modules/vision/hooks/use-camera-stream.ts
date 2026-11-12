'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

export type CameraFacing = 'user' | 'environment';

export interface CameraDevice {
  deviceId: string;
  label: string;
}

export interface CameraPreferences {
  facing: CameraFacing;
  deviceId?: string;
}

/**
 * Builds getUserMedia constraints: an explicit webcam wins over front/back facing.
 */
export function buildVideoConstraints(prefs: CameraPreferences): MediaTrackConstraints {
  const base: MediaTrackConstraints = {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  };
  if (prefs.deviceId) {
    return { ...base, deviceId: { exact: prefs.deviceId } };
  }
  return { ...base, facingMode: { ideal: prefs.facing } };
}

export function useCameraStream(initialMirrored: boolean = true) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isMirrored, setIsMirrored] = useState<boolean>(initialMirrored);
  const [isActive, setIsActive] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [prefs, setPrefs] = useState<CameraPreferences>({ facing: 'user' });
  const [interrupted, setInterrupted] = useState<boolean>(false);
  const prefsRef = useRef<CameraPreferences>({ facing: 'user' });
  const [resolution, setResolution] = useState<{ width: number; height: number } | null>(null);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const all = await navigator.mediaDevices.enumerateDevices();
    const cams = all
      .filter((d) => d.kind === 'videoinput')
      .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
    setDevices(cams);
  }, []);

  const openStream = useCallback(
    async (nextPrefs: CameraPreferences) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError(
          typeof window !== 'undefined' && !window.isSecureContext
            ? 'Trình duyệt chặn Camera vì trang không chạy trên localhost hoặc HTTPS.'
            : 'Trình duyệt không hỗ trợ truy cập Camera (getUserMedia).'
        );
        return null;
      }

      setError(null);
      setInterrupted(false);
      stopTracks();
      try {
        let mediaStream: MediaStream;
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: buildVideoConstraints(nextPrefs),
            audio: false,
          });
        } catch (err: any) {
          // A saved webcam may have been unplugged: retry with the default camera
          if (nextPrefs.deviceId && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
            nextPrefs = { facing: nextPrefs.facing };
            mediaStream = await navigator.mediaDevices.getUserMedia({
              video: buildVideoConstraints(nextPrefs),
              audio: false,
            });
          } else {
            throw err;
          }
        }

        streamRef.current = mediaStream;
        // A call or another app taking the camera ends the track without any error
        mediaStream.getVideoTracks().forEach((track) => {
          track.addEventListener('ended', () => {
            if (streamRef.current === mediaStream) setInterrupted(true);
          });
        });
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play();
        }

        const settings = mediaStream.getVideoTracks()[0]?.getSettings();
        if (settings?.width && settings?.height) {
          setResolution({ width: settings.width, height: settings.height });
        }

        prefsRef.current = nextPrefs;
        setPrefs(nextPrefs);
        setStream(mediaStream);
        setIsActive(true);
        // Labels are only available after permission is granted
        refreshDevices().catch(() => undefined);
        return mediaStream;
      } catch (err: any) {
        const msg =
          err.name === 'NotAllowedError'
            ? 'Quyền truy cập Camera bị từ chối. Vui lòng cho phép Camera trong cài đặt trình duyệt.'
            : err.name === 'NotFoundError'
              ? 'Không tìm thấy Camera nào. Hãy cắm webcam rồi thử lại.'
              : err.name === 'NotReadableError'
                ? 'Camera đang được ứng dụng khác sử dụng (Zoom, Meet...). Hãy tắt ứng dụng đó rồi thử lại.'
                : `Lỗi kết nối Camera: ${err.message || 'Không rõ nguyên nhân'}`;
        setError(msg);
        setIsActive(false);
        setStream(null);
        return null;
      }
    },
    [stopTracks, refreshDevices]
  );

  const startCamera = useCallback(
    (initialPrefs?: CameraPreferences) => openStream(initialPrefs ?? prefs),
    [openStream, prefs]
  );

  const stopCamera = useCallback(() => {
    stopTracks();
    setStream(null);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
  }, [stopTracks]);

  /**
   * Toggles front/back camera (phones, tablets). Back camera is not mirrored.
   */
  const switchFacing = useCallback(async () => {
    const facing: CameraFacing = prefs.facing === 'user' ? 'environment' : 'user';
    const result = await openStream({ facing });
    if (result) setIsMirrored(facing === 'user');
    return result ? facing : null;
  }, [prefs.facing, openStream]);

  /**
   * Selects a specific webcam (laptops with a built-in and a USB camera).
   */
  const selectDevice = useCallback(
    (deviceId: string) => openStream({ facing: prefs.facing, deviceId: deviceId || undefined }),
    [prefs.facing, openStream]
  );

  const toggleMirror = useCallback(() => {
    setIsMirrored((prev) => !prev);
  }, []);

  useEffect(() => {
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const onChange = () => refreshDevices().catch(() => undefined);
    md.addEventListener('devicechange', onChange);
    return () => md.removeEventListener('devicechange', onChange);
  }, [refreshDevices]);

  // Returning to the tab: reopen an ended camera, or resume a video the browser paused
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const current = streamRef.current;
      if (!current) return;
      if (current.getVideoTracks().some((t) => t.readyState === 'ended')) {
        openStream(prefsRef.current).catch(() => undefined);
      } else if (videoRef.current?.paused) {
        videoRef.current.play().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [openStream]);

  // Cleanup on unmount
  useEffect(() => stopTracks, [stopTracks]);

  return {
    videoRef,
    stream,
    isActive,
    isMirrored,
    interrupted,
    error,
    devices,
    prefs,
    resolution,
    startCamera,
    stopCamera,
    switchFacing,
    selectDevice,
    toggleMirror,
    setIsMirrored,
  };
}
