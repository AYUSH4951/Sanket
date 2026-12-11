import { DEMO_ISL_SIGNS } from '../../services/signRecognition/signRecognitionService.ts';
import type { SignFrameInput, SignModelPredictor, SignPrediction } from '../../types';
import { createSignClient } from './signClient.ts';
import type { SignClient } from './signClient.ts';

export type FrameEncoder = (
  imageData: ImageData,
) => Promise<Blob | ArrayBuffer | Uint8Array<ArrayBuffer> | null>;

export interface SignPredictorOptions {
  client?: SignClient;
  encodeFrame?: FrameEncoder;
  connectTimeoutMs?: number;
}

async function defaultEncodeFrame(imageData: ImageData): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(imageData, 0, 0);
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.8);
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
  const encodeFrame = options.encodeFrame ?? defaultEncodeFrame;
  const connectTimeoutMs = options.connectTimeoutMs ?? 1200;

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

    if (frame.imageData) {
      const jpeg = await encodeFrame(frame.imageData);
      if (jpeg) {
        client.sendFrame(jpeg);
      }
    }

    const msg = client.getLastMessage();
    if (!msg) {
      return { label: 'Show a sign...', confidence: 0 };
    }
    if (msg.sentence) {
      return {
        label: msg.sentence,
        confidence: msg.confidence ?? 0.9,
        ...(msg.final ? { isFinal: true } : {}),
      };
    }
    if (msg.word) {
      return { label: msg.word, confidence: msg.confidence ?? 0.85 };
    }
    if (msg.state === 'SIGNING') {
      return { label: 'Signing...', confidence: 0 };
    }
    if (msg.state === 'PROCESSING') {
      return { label: 'Processing...', confidence: 0 };
    }

    return { label: 'Show a sign...', confidence: 0 };
  };
}
