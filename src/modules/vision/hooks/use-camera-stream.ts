'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

export function useCameraStream(initialMirrored: boolean = true) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isMirrored, setIsMirrored] = useState<boolean>(initialMirrored);
  const [isActive, setIsActive] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const startCamera = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Trình duyệt không hỗ trợ truy cập Camera (getUserMedia).');
      return null;
    }

    setError(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }

      setStream(mediaStream);
      setIsActive(true);
      return mediaStream;
    } catch (err: any) {
      const msg = err.name === 'NotAllowedError'
        ? 'Quyền truy cập Camera bị từ chối. Vui lòng cho phép Camera trong cài đặt trình duyệt.'
        : `Lỗi kết nối Camera: ${err.message || 'Không rõ nguyên nhân'}`;
      setError(msg);
      setIsActive(false);
      return null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
  }, [stream]);

  const toggleMirror = useCallback(() => {
    setIsMirrored((prev) => !prev);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  return {
    videoRef,
    stream,
    isActive,
    isMirrored,
    error,
    startCamera,
    stopCamera,
    toggleMirror,
    setIsMirrored,
  };
}
