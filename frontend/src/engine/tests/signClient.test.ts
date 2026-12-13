import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createSignClient, packTimestampedFrame } from '../ml/signClient.ts';
import type { SignClientStatus, SignServerMessage } from '../ml/signClient.ts';

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  readyState = 0;
  url: string;
  sent: unknown[] = [];
  private listeners = new Map<string, Set<(ev: unknown) => void>>();

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  send(data: unknown): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
    this.trigger('close', {});
  }

  trigger(type: string, ev: unknown): void {
    for (const fn of this.listeners.get(type) ?? []) {
      fn(ev);
    }
  }
}

describe('ml/signClient', () => {
  beforeEach(() => {
    MockWebSocket.instances = [];
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('connects, sends frames, and parses server messages', () => {
    const statuses: SignClientStatus[] = [];
    const messages: SignServerMessage[] = [];

    const client = createSignClient({
      url: 'ws://localhost:8000/ws/sign',
      WebSocketCtor: MockWebSocket as unknown as typeof WebSocket,
      onStatusChange: (s) => statuses.push(s),
      onMessage: (m) => messages.push(m),
    });

    client.connect();
    expect(statuses).toEqual(['connecting']);
    const ws = MockWebSocket.instances[0];
    expect(ws.url).toBe('ws://localhost:8000/ws/sign');

    ws.readyState = 1;
    ws.trigger('open', {});
    expect(client.isConnected()).toBe(true);
    expect(statuses).toEqual(['connecting', 'connected']);

    const bytes = new Uint8Array([1, 2, 3]);
    expect(client.sendFrame(bytes)).toBe(true);
    expect(ws.sent).toEqual([bytes]);

    ws.trigger('message', {
      data: JSON.stringify({ state: 'IDLE', word: 'hello', confidence: 0.91 }),
    });
    expect(messages).toEqual([{ state: 'IDLE', word: 'hello', confidence: 0.91 }]);
    expect(client.getLastMessage()).toEqual({ state: 'IDLE', word: 'hello', confidence: 0.91 });

    client.close();
    expect(client.getStatus()).toBe('disconnected');
  });

  it('reports "server not reachable" on close/error and reconnects', () => {
    const statuses: SignClientStatus[] = [];

    const client = createSignClient({
      url: 'ws://localhost:8000/ws/sign',
      WebSocketCtor: MockWebSocket as unknown as typeof WebSocket,
      reconnectDelayMs: 500,
      onStatusChange: (s) => statuses.push(s),
    });

    client.connect();
    const ws1 = MockWebSocket.instances[0];
    ws1.readyState = 3;
    ws1.trigger('close', {});

    expect(client.getStatus()).toBe('server not reachable');
    expect(client.sendFrame(new Uint8Array([1]))).toBe(false);

    vi.advanceTimersByTime(500);
    expect(MockWebSocket.instances).toHaveLength(2);
    expect(statuses).toEqual(['connecting', 'server not reachable', 'connecting']);

    client.close();
  });

  it('packs timestamped frames and reports busy while awaiting reply', async () => {
    const client = createSignClient({
      url: 'ws://localhost:8000/ws/sign',
      WebSocketCtor: MockWebSocket as unknown as typeof WebSocket,
    });
    client.connect();
    const ws = MockWebSocket.instances[0];
    ws.readyState = 1;
    ws.trigger('open', {});

    expect(client.isBusy?.()).toBe(false);
    const jpeg = new Uint8Array([0xff, 0xd8, 0xaa]);
    expect(await client.sendTimestampedFrame?.(jpeg, 1234.5)).toBe(true);
    expect(client.isBusy?.()).toBe(true);

    const packed = await packTimestampedFrame(jpeg, 1234.5);
    expect(ws.sent[0]).toEqual(packed);
    expect(packed[0]).toBe(0x53);
    expect(packed[1]).toBe(0x4b);
    expect(new DataView(packed.buffer).getFloat64(2, true)).toBe(1234.5);

    ws.trigger('message', {
      data: JSON.stringify({ state: 'IDLE', det: { lh: true, rh: false, pose: true } }),
    });
    expect(client.isBusy?.()).toBe(false);
    client.close();
  });
});
