import { DEMO_ISL_SIGNS } from '../../services/signRecognition/signRecognitionService.ts';
import type { SignFrameInput, SignModelPredictor, SignPrediction } from '../../types';
import { createSignClient } from './signClient.ts';
import type { SignClient } from './signClient.ts';

export const SIGN_PREDICTOR_CONFIG = {
  jpegQuality: 0.7,
  connectTimeoutMs: 1200,
} as const;

export type FrameEncoder = (
  imageData: ImageData,
) => Promise<Blob | ArrayBuffer | Uint8Array<ArrayBuffer> | null>;

export interface SignPredictorOptions {
  client?: SignClient;
  encodeFrame?: FrameEncoder;
  connectTimeoutMs?: number;
  jpegQuality?: number;
}

let reusableEncodeCanvas: HTMLCanvasElement | null = null;

async function defaultEncodeFrame(
  imageData: ImageData,
  quality: number,
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  if (!reusableEncodeCanvas) {
    reusableEncodeCanvas = document.createElement('canvas');
  }
  const canvas = reusableEncodeCanvas;
  if (canvas.width !== imageData.width) {
    canvas.width = imageData.width;
  }
  if (canvas.height !== imageData.height) {
    canvas.height = imageData.height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(imageData, 0, 0);
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

async function waitForConnection(
  client: SignClient,
  timeoutMs: number,
): Promise<boolean> {
  if (client.isConnected()) return true;
  if (client.getStatus() === 'server not reachable' || timeoutMs <= 0) {
    return false;
  }

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 40));
    if (client.isConnected()) return true;
    if (client.getStatus() === 'server not reachable') return false;
  }
  return client.isConnected();
}

/**
 * Create a SignModelPredictor bridging `predictSign(frame)` to the WebSocket
 * sign server client. Never fabricates live predictions when the server is offline.
 */
export function createSignPredictor(
  options: SignPredictorOptions = {},
): SignModelPredictor {
  const client = options.client ?? createSignClient();
  const jpegQuality = options.jpegQuality ?? SIGN_PREDICTOR_CONFIG.jpegQuality;
  const encodeFrame =
    options.encodeFrame ?? ((img: ImageData) => defaultEncodeFrame(img, jpegQuality));
  const connectTimeoutMs =
    options.connectTimeoutMs ?? SIGN_PREDICTOR_CONFIG.connectTimeoutMs;

  return async function predictSignAdapter(
    frame: SignFrameInput,
  ): Promise<SignPrediction> {
    if (frame.demoLabel) {
      const match = DEMO_ISL_SIGNS.find((item) => item.label === frame.demoLabel);
      return {
        label: frame.demoLabel,
        confidence: match ? match.confidence : 0.9,
      };
    }

    if (client.getStatus() === 'disconnected') {
      client.connect();
    }

    const connected = await waitForConnection(client, connectTimeoutMs);
    const status = client.getStatus();
    if (status === 'server not reachable') {
      throw new Error(
        'Sign server is not reachable. Start backend/server.py or use Demo Mode samples below.',
      );
    }

    if (!connected) {
      return { label: 'Connecting to sign server...', confidence: 0 };
    }

    // Skip encoding/sending if previous frame is still being sent or processed
    if (frame.imageData && !client.isBusy?.()) {
      const jpeg = await encodeFrame(frame.imageData);
      if (jpeg) {
        if (client.sendTimestampedFrame) {
          await client.sendTimestampedFrame(jpeg, frame.timestamp);
        } else {
          client.sendFrame(jpeg);
        }
      }
    }

    const msg = client.getLastMessage();
    if (!msg) {
      return { label: 'Show a sign...', confidence: 0 };
    }

    const extra: Partial<SignPrediction> = {
      ...(msg.top3 ? { top3: msg.top3 } : {}),
      ...(typeof msg.committed === 'boolean' ? { committed: msg.committed } : {}),
      ...(typeof msg.rejected === 'boolean' ? { rejected: msg.rejected } : {}),
      ...(typeof msg.segmentId === 'number' ? { segmentId: msg.segmentId } : {}),
      ...(Array.isArray(msg.glosses) ? { glosses: msg.glosses } : {}),
      ...(msg.det ? { detection: msg.det } : {}),
      ...(msg.debug ? { debug: msg.debug } : {}),
    };

    if (msg.sentence) {
      return {
        label: msg.sentence,
        confidence: msg.confidence ?? 0.9,
        ...(msg.final ? { isFinal: true } : {}),
        ...extra,
      };
    }
    if (msg.word) {
      return {
        label: msg.word,
        confidence: msg.confidence ?? 0.85,
        ...extra,
      };
    }
    if (msg.state === 'SIGNING') {
      return { label: 'Signing...', confidence: 0, ...extra };
    }
    if (msg.state === 'PROCESSING') {
      return { label: 'Processing...', confidence: 0, ...extra };
    }

    return { label: 'Show a sign...', confidence: 0, ...extra };
  };
}
