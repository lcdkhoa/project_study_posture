'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

import { buildVideoConstraints, type CameraFacing, type CameraPreferences } from '../services/camera-constraints.ts';

export type { CameraFacing, CameraPreferences };

export interface CameraDevice {
  deviceId: string;
  label: string;
}

export type CameraErrorKey =
  | 'insecureContext'
  | 'cameraUnsupported'
  | 'cameraDenied'
  | 'cameraNotFound'
  | 'cameraBusy'
  | 'cameraUnknown';

export function useCameraStream(initialMirrored: boolean = true) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isMirrored, setIsMirrored] = useState<boolean>(initialMirrored);
  const [isActive, setIsActive] = useState<boolean>(false);
  const [errorKey, setErrorKey] = useState<CameraErrorKey | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [prefs, setPrefs] = useState<CameraPreferences>({ facing: 'user' });
  const [interrupted, setInterrupted] = useState<boolean>(false);
  const prefsRef = useRef<CameraPreferences>({ facing: 'user' });
  const [resolution, setResolution] = useState<{ width: number; height: number } | null>(null);
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(undefined);
  const [activeFacing, setActiveFacing] = useState<CameraFacing | undefined>(undefined);
  const [fellBack, setFellBack] = useState<boolean>(false);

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
        setErrorKey(
          typeof window !== 'undefined' && !window.isSecureContext ? 'insecureContext' : 'cameraUnsupported'
        );
        setErrorDetail(null);
        return null;
      }

      setErrorKey(null);
      setErrorDetail(null);
      setInterrupted(false);
      setFellBack(false);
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
            setFellBack(true);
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

        setActiveDeviceId(settings?.deviceId || undefined);
        const facingMode = settings?.facingMode;
        setActiveFacing(facingMode === 'user' || facingMode === 'environment' ? facingMode : undefined);

        prefsRef.current = nextPrefs;
        setPrefs(nextPrefs);
        setStream(mediaStream);
        setIsActive(true);
        // Labels are only available after permission is granted
        refreshDevices().catch(() => undefined);
        return mediaStream;
      } catch (err: any) {
        const key: CameraErrorKey =
          err.name === 'NotAllowedError'
            ? 'cameraDenied'
            : err.name === 'NotFoundError'
              ? 'cameraNotFound'
              : err.name === 'NotReadableError'
                ? 'cameraBusy'
                : 'cameraUnknown';
        setErrorKey(key);
        setErrorDetail(key === 'cameraUnknown' ? err.message || '' : null);
        setIsActive(false);
        setStream(null);
        return null;
      }
    },
    [stopTracks, refreshDevices]
  );

  // The picture's real shape for the framing guide: rotating the phone swaps the video's width and
  // height without reopening the stream, so follow the element's resize event, not only the track settings
  useEffect(() => {
    const video = videoRef.current;
    if (!isActive || !video) return;
    const update = () => {
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) return;
      setResolution((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
    };
    update();
    video.addEventListener('resize', update);
    video.addEventListener('loadedmetadata', update);
    return () => {
      video.removeEventListener('resize', update);
      video.removeEventListener('loadedmetadata', update);
    };
  }, [isActive, stream]);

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
   * Toggles front/back camera (phones, tablets). Mirroring follows the opened camera's facing (page effect).
   */
  const switchFacing = useCallback(async () => {
    const facing: CameraFacing = prefs.facing === 'user' ? 'environment' : 'user';
    const result = await openStream({ facing });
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
    errorKey,
    errorDetail,
    devices,
    prefs,
    resolution,
    activeDeviceId,
    activeFacing,
    fellBack,
    startCamera,
    stopCamera,
    switchFacing,
    selectDevice,
    toggleMirror,
    setIsMirrored,
  };
}
