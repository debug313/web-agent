'use client';
import { useCamera } from '@/app/hooks/useCamera';
import { Button } from '@/app/components/ui/Button';
import { useCallback } from 'react';

type CameraCaptureProps = {
  onCapture: (dataUrl: string) => void | Promise<void>;
  disabled?: boolean;
  className?: string;
};

/**
 * CameraCapture (Modal version)
 * - Start/stop camera and show a live preview.
 * - Switch between front/rear cameras if available.
 * - Capture sends the current frame via onCapture.
 * - Shows the last captured photo with dismiss button.
 */
export function CameraCapture({
  onCapture,
  disabled = false,
  className = '',
}: CameraCaptureProps) {
  const {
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
  } = useCamera();

  const handleCapture = useCallback(async () => {
    try {
      const dataUrl = await capture();
      await onCapture(dataUrl);
    } catch (e) {
      console.error('Capture failed', e);
    }
  }, [capture, onCapture]);

  return (
    <div className={'p-6 ' + (className ?? '')}>
      <h2 className="text-xl font-semibold mb-4 text-[#ececec]">Camera</h2>

      {/* Error Display */}
      {error && (
        <div className="mb-4 text-sm text-red-400 bg-red-900/20 border border-red-800 rounded-lg px-4 py-2">
          {error}
        </div>
      )}

      {/* Video Preview - Full Width */}
      <video
        ref={videoRef}
        className={
          'w-full rounded-lg border border-[#404040] shadow-lg bg-black mb-4 ' +
          (isActive ? 'block' : 'hidden')
        }
        muted
        autoPlay
      />

      {/* Camera Controls */}
      {isActive ? (
        <div className="flex flex-wrap gap-3 mb-4">
          <Button
            onClick={handleCapture}
            variant="primary"
            disabled={disabled || isCapturing}
            className="flex-1"
          >
            {isCapturing ? 'Capturing...' : 'Capture Photo'}
          </Button>

          {hasMultipleCameras && (
            <Button
              onClick={switchCamera}
              variant="outline"
              className="flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              {facingMode === 'user' ? 'Rear' : 'Front'}
            </Button>
          )}

          <Button onClick={stop} variant="outline">
            Stop Camera
          </Button>
        </div>
      ) : (
        <Button onClick={() => start()} variant="primary" disabled={disabled} className="w-full mb-4">
          Start Camera
        </Button>
      )}

      {/* Captured Photo Preview with Dismiss */}
      {lastPhoto && (
        <div className="relative">
          <div className="text-sm text-[#a0a0a0] mb-2">Last captured photo:</div>
          <div className="relative inline-block">
            <img
              src={lastPhoto}
              alt="Last captured photo"
              className="max-w-xs rounded-lg border border-[#404040] shadow-md bg-white"
            />
            <button
              onClick={() => setLastPhoto(null)}
              className="absolute top-2 right-2 p-1.5 rounded-full bg-[#2f2f2f]/90 hover:bg-[#3a3a3a] transition-colors"
              title="Dismiss photo"
            >
              <svg className="w-4 h-4 text-[#ececec]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
