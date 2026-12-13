import { describe, it, expect, vi } from 'vitest';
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

  it('throws an explicit error when the sign server is not reachable', async () => {
    const client = makeMockClient({
      getStatus: () => 'server not reachable',
      isConnected: () => false,
    });
    const predict = createSignPredictor({ client });

    await expect(
      predict({ width: 640, height: 480, timestamp: 1 }),
    ).rejects.toThrow(/not reachable/i);
  });

  it('reports connecting status while WebSocket handshake is pending', async () => {
    const client = makeMockClient({
      getStatus: () => 'connecting',
      isConnected: () => false,
    });
    const predict = createSignPredictor({ client, connectTimeoutMs: 0 });

    const res = await predict({ width: 640, height: 480, timestamp: 1 });
    expect(res).toEqual({ label: 'Connecting to sign server...', confidence: 0 });
  });

  it('waits briefly for WebSocket handshake to finish before failing or giving status', async () => {
    let ready = false;
    const client = makeMockClient({
      getStatus: () => (ready ? 'connected' : 'connecting'),
      isConnected: () => ready,
      getLastMessage: () => (ready ? { state: 'SIGNING' } : null),
    });
    setTimeout(() => {
      ready = true;
    }, 50);

    const predict = createSignPredictor({ client, connectTimeoutMs: 500 });
    const res = await predict({ width: 640, height: 480, timestamp: 1 });
    expect(res).toEqual({ label: 'Signing...', confidence: 0 });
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

    const fakeImageData = {
      width: 2,
      height: 2,
      data: new Uint8ClampedArray(16),
    } as ImageData;
    expect(
      await predict({ imageData: fakeImageData, width: 2, height: 2, timestamp: 1 }),
    ).toEqual({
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

    lastMsg = { state: 'IDLE', sentence: 'Hello friend.', confidence: 0.93, final: true };
    expect(await predict({ width: 2, height: 2, timestamp: 4 })).toEqual({
      label: 'Hello friend.',
      confidence: 0.93,
      isFinal: true,
    });
  });

  it('skips encoding when busy and forwards top3, committed, and detection', async () => {
    const encodeFrame = vi.fn(async () => new Uint8Array([0xff, 0xd8]));
    const client = makeMockClient({
      isBusy: () => true,
      getLastMessage: () => ({
        state: 'IDLE',
        word: 'hello',
        confidence: 0.44,
        committed: false,
        top3: [
          { label: 'hello', confidence: 0.44 },
          { label: 'morning', confidence: 0.18 },
          { label: 'good', confidence: 0.09 },
        ],
        det: { lh: false, rh: true, pose: true },
      }),
    });
    const predict = createSignPredictor({ client, encodeFrame });
    const fakeImageData = {
      width: 2,
      height: 2,
      data: new Uint8ClampedArray(16),
    } as ImageData;

    const res = await predict({ imageData: fakeImageData, width: 2, height: 2, timestamp: 99 });
    expect(encodeFrame).not.toHaveBeenCalled();
    expect(res).toEqual({
      label: 'hello',
      confidence: 0.44,
      committed: false,
      top3: [
        { label: 'hello', confidence: 0.44 },
        { label: 'morning', confidence: 0.18 },
        { label: 'good', confidence: 0.09 },
      ],
      detection: { lh: false, rh: true, pose: true },
    });
  });
});
