import type { SignFrameInput } from '../../types';
import { formatMediaError } from '../permissions/permissionsService';

export function isCameraSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
  );
}

export async function startCameraStream(
  facingMode: 'user' | 'environment' = 'user',
): Promise<MediaStream> {
  if (!isCameraSupported()) {
    throw new Error('Camera access is not supported in this browser.');
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
      audio: false,
    });
  } catch (err) {
    throw new Error(formatMediaError(err, 'camera'));
  }
}

export function stopCameraStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export const SIGN_CAMERA_CONFIG = {
  targetWidth: 320,
  targetHeight: 240,
  frameIntervalMs: 35, // ~28.6 FPS (within 25-30 FPS target)
} as const;

export function captureVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  maxWidth: number = SIGN_CAMERA_CONFIG.targetWidth,
  maxHeight: number = SIGN_CAMERA_CONFIG.targetHeight,
): SignFrameInput | null {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  const scale = Math.min(
    1,
    maxWidth / video.videoWidth,
    maxHeight / video.videoHeight,
  );
  const width = Math.max(2, Math.round(video.videoWidth * scale));
  const height = Math.max(2, Math.round(video.videoHeight * scale));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);

  return {
    imageData,
    width,
    height,
    timestamp: Date.now(),
  };
}
