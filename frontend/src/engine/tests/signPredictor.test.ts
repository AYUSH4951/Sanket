import { describe, it, expect, vi } from 'vitest';
import { DEMO_ISL_SIGNS } from '../../services/signRecognition/signRecognitionService.ts';
import type { SignClient, SignServerMessage } from '../ml/signClient.ts';
import { createSignPredictor } from '../ml/signPredictor.ts';

function makeMockClient(overrides: Partial<SignClient> = {}): SignClient {
  return {
    connect: vi.fn(),
    close: vi.fn(),
    sendFrame: vi.fn(() => true),
    reset: vi.fn(),
    getStatus: () => 'connected',
    isConnected: () => true,
    getLastMessage: () => null,
    ...overrides,
  };
}

describe('ml/signPredictor', () => {
  it('returns explicit demoLabel predictions without contacting the server', async () => {
    const client = makeMockClient();
    const predict = createSignPredictor({ client });

    const res = await predict({
      width: 640,
      height: 480,
      timestamp: 1,
      demoLabel: 'Thank You',
    });

    expect(res).toEqual({ label: 'Thank You', confidence: 0.94 });
    expect(client.connect).not.toHaveBeenCalled();
  });

  it('falls back to demo mode when the sign server is not reachable', async () => {
    const client = makeMockClient({
      getStatus: () => 'server not reachable',
      isConnected: () => false,
    });
    const predict = createSignPredictor({ client });

    const res = await predict({ width: 640, height: 480, timestamp: 1 });
    expect(res).toEqual({
      label: DEMO_ISL_SIGNS[0].label,
      confidence: DEMO_ISL_SIGNS[0].confidence,
    });
  });

  it('waits briefly while connecting instead of flashing demo fallback', async () => {
    let status: 'connecting' | 'connected' = 'connecting';
    const client = makeMockClient({
      getStatus: () => status,
      isConnected: () => status === 'connected',
      getLastMessage: () => ({ state: 'IDLE' }),
    });
    setTimeout(() => {
      status = 'connected';
    }, 30);

    const predict = createSignPredictor({ client, connectTimeoutMs: 500 });
    const res = await predict({ width: 640, height: 480, timestamp: 1 });
    expect(res).toEqual({ label: 'Show a sign...', confidence: 0 });
  });

  it('encodes frames and maps server word/sentence/state responses', async () => {
    let lastMsg: SignServerMessage | null = { state: 'SIGNING' };
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff]);
    const client = makeMockClient({
      getLastMessage: () => lastMsg,
    });
    const predict = createSignPredictor({
      client,
      encodeFrame: vi.fn(async () => jpeg),
    });

    const fakeImageData = { width: 2, height: 2, data: new Uint8ClampedArray(16) } as ImageData;
    expect(await predict({ imageData: fakeImageData, width: 2, height: 2, timestamp: 1 })).toEqual({
      label: 'Signing...',
      confidence: 0,
    });
    expect(client.sendFrame).toHaveBeenCalledWith(jpeg);

    lastMsg = { state: 'IDLE', word: 'hello', confidence: 0.91 };
    expect(await predict({ width: 2, height: 2, timestamp: 2 })).toEqual({
      label: 'hello',
      confidence: 0.91,
    });

    lastMsg = { state: 'IDLE', sentence: 'Hello friend.', confidence: 0.93 };
    expect(await predict({ width: 2, height: 2, timestamp: 3 })).toEqual({
      label: 'Hello friend.',
      confidence: 0.93,
    });
  });
});
