'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

type FacingMode = 'user' | 'environment';

/**
 * useCamera
 * - Starts/stops a webcam stream on a provided <video> element.
 * - Captures a frame as a JPEG data URL.
 * - Supports switching between front ('user') and rear ('environment') cameras.
 * - Maintains last captured photo and basic state.
 */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [lastPhoto, setLastPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<FacingMode>('user');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);

  // Check for multiple cameras on mount
  useEffect(() => {
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const videoDevices = devices.filter((d) => d.kind === 'videoinput');
        setHasMultipleCameras(videoDevices.length > 1);
      })
      .catch(() => setHasMultipleCameras(false));
  }, []);

  const start = useCallback(async (mode?: FacingMode) => {
    if (isActive) return;
    setError(null);
    const targetMode = mode || facingMode;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: targetMode },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        throw new Error('Video element not ready.');
      }
      video.srcObject = stream;
      // Ensure inline playback on iOS Safari
      video.playsInline = true;
      // Autoplay
      await video.play().catch(async () => {
        // Wait for metadata before play on some browsers
        await new Promise<void>((resolve) => {
          video.onloadedmetadata = () => resolve();
        });
        await video.play();
      });
      setIsActive(true);
      setFacingMode(targetMode);
    } catch (e) {
      console.error('Failed to start camera', e);
      setError(e instanceof Error ? e.message : 'Failed to start camera');
      stop();
    }
  }, [isActive, facingMode]);

  const stop = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      video.srcObject = null;
    }
    setIsActive(false);
  }, []);

  const switchCamera = useCallback(async () => {
    if (!isActive) return;
    stop();
    const newMode = facingMode === 'user' ? 'environment' : 'user';
    await start(newMode);
  }, [isActive, facingMode, stop, start]);

  const capture = useCallback(async () => {
    if (!videoRef.current) throw new Error('Video element not ready');
    if (!isActive) throw new Error('Camera not active');
    setIsCapturing(true);
    try {
      const video = videoRef.current;
      const targetWidth = 800;
      const vw = video.videoWidth || targetWidth;
      const vh = video.videoHeight || targetWidth;
      const scale = targetWidth / vw;
      const width = targetWidth;
      const height = Math.max(1, Math.round(vh * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context not available');
      ctx.drawImage(video, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      setLastPhoto(dataUrl);
      return dataUrl;
    } finally {
      setIsCapturing(false);
    }
  }, [isActive]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    videoRef,
    isActive,
    isCapturing,
    lastPhoto,
    error,
    facingMode,
    hasMultipleCameras,
    start,
    stop,
    capture,
    switchCamera,
    setLastPhoto,
  };
}

export type UseCameraReturn = ReturnType<typeof useCamera>;
