import type { SignCandidate, SignDebugInfo, SignDetectionInfo } from '../../types';

export const SIGN_CLIENT_CONFIG = {
  reconnectDelayMs: 1500,
  maxReconnectDelayMs: 10000,
  busyStaleMs: 600,
} as const;

export type SignServerState = 'IDLE' | 'SIGNING' | 'PROCESSING';

export type SignClientStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'server not reachable';

export interface SignServerMessage {
  state: SignServerState;
  segmentId?: number;
  word?: string;
  confidence?: number;
  sentence?: string;
  glosses?: string[];
  final?: boolean;
  committed?: boolean;
  rejected?: boolean;
  top3?: SignCandidate[];
  det?: SignDetectionInfo;
  debug?: SignDebugInfo;
}

export interface SignClientOptions {
  url?: string;
  WebSocketCtor?: typeof WebSocket;
  reconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  busyStaleMs?: number;
  onMessage?: (msg: SignServerMessage) => void;
  onStatusChange?: (status: SignClientStatus) => void;
}

export interface SignClient {
  connect: () => void;
  close: () => void;
  sendFrame: (jpeg: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>) => boolean;
  sendTimestampedFrame?: (
    jpeg: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>,
    timestampMs: number,
  ) => Promise<boolean>;
  isBusy?: () => boolean;
  undo?: () => void;
  reset: () => void;
  getStatus: () => SignClientStatus;
  isConnected: () => boolean;
  getLastMessage: () => SignServerMessage | null;
}

export function getDefaultSignServerUrl(): string {
  const envUrl = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
    ?.VITE_SIGN_SERVER_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim();
  }
  if (typeof window !== 'undefined' && window.location?.host) {
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${window.location.host}/ws/sign`;
  }
  return 'ws://localhost:8000/ws/sign';
}

export async function packTimestampedFrame(
  jpeg: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>,
  timestampMs: number,
): Promise<Uint8Array<ArrayBuffer>> {
  let bytes: Uint8Array;
  if (jpeg instanceof Uint8Array) {
    bytes = jpeg;
  } else if (jpeg instanceof ArrayBuffer) {
    bytes = new Uint8Array(jpeg);
  } else {
    bytes = new Uint8Array(await jpeg.arrayBuffer());
  }

  const out = new Uint8Array(10 + bytes.length);
  out[0] = 0x53; // 'S'
  out[1] = 0x4b; // 'K'
  const view = new DataView(out.buffer);
  view.setFloat64(2, timestampMs, true);
  out.set(bytes, 10);
  return out;
}

export function createSignClient(options: SignClientOptions = {}): SignClient {
  const {
    url = getDefaultSignServerUrl(),
    WebSocketCtor = globalThis.WebSocket,
    reconnectDelayMs = SIGN_CLIENT_CONFIG.reconnectDelayMs,
    maxReconnectDelayMs = SIGN_CLIENT_CONFIG.maxReconnectDelayMs,
    busyStaleMs = SIGN_CLIENT_CONFIG.busyStaleMs,
    onMessage,
    onStatusChange,
  } = options;

  let ws: WebSocket | null = null;
  let status: SignClientStatus = 'disconnected';
  let lastMessage: SignServerMessage | null = null;
  let manuallyClosed = false;
  let retryAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let awaitingReply = false;
  let lastSentAt = 0;

  function setStatus(next: SignClientStatus): void {
    if (status === next) return;
    status = next;
    onStatusChange?.(status);
  }

  function clearReconnectTimer(): void {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function scheduleReconnect(): void {
    if (manuallyClosed || reconnectTimer !== null) return;
    const delay = Math.min(maxReconnectDelayMs, reconnectDelayMs * 2 ** retryAttempt);
    retryAttempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!manuallyClosed) {
        openSocket();
      }
    }, delay);
  }

  function openSocket(): void {
    if (typeof WebSocketCtor !== 'function') {
      setStatus('server not reachable');
      return;
    }
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) {
      return;
    }

    setStatus('connecting');
    try {
      ws = new WebSocketCtor(url);
    } catch {
      ws = null;
      setStatus('server not reachable');
      scheduleReconnect();
      return;
    }

    ws.addEventListener('open', () => {
      retryAttempt = 0;
      awaitingReply = false;
      setStatus('connected');
    });

    ws.addEventListener('message', (event: MessageEvent) => {
      awaitingReply = false;
      if (typeof event.data !== 'string') return;
      try {
        const parsed = JSON.parse(event.data) as SignServerMessage;
        if (parsed && typeof parsed.state === 'string') {
          const isBareIdleHeartbeat =
            parsed.state === 'IDLE' &&
            !parsed.word &&
            !parsed.sentence &&
            !parsed.final &&
            !parsed.top3 &&
            !parsed.debug &&
            !Array.isArray(parsed.glosses);
          const hasLatchedResult = Boolean(
            lastMessage &&
              (lastMessage.word ||
                lastMessage.sentence ||
                lastMessage.final ||
                lastMessage.top3 ||
                lastMessage.debug),
          );
          if (!isBareIdleHeartbeat || !hasLatchedResult) {
            lastMessage = parsed;
          } else if (parsed.det && lastMessage) {
            lastMessage = { ...lastMessage, det: parsed.det };
          }
          onMessage?.(parsed);
        }
      } catch {
        // Ignore malformed JSON frames
      }
    });

    ws.addEventListener('error', () => {
      awaitingReply = false;
      if (!manuallyClosed) {
        setStatus('server not reachable');
      }
    });

    ws.addEventListener('close', () => {
      ws = null;
      awaitingReply = false;
      if (manuallyClosed) {
        setStatus('disconnected');
      } else {
        setStatus('server not reachable');
        scheduleReconnect();
      }
    });
  }

  function connect(): void {
    manuallyClosed = false;
    clearReconnectTimer();
    openSocket();
  }

  function close(): void {
    manuallyClosed = true;
    awaitingReply = false;
    clearReconnectTimer();
    if (ws) {
      try {
        ws.close();
      } catch {
        // Ignore close errors
      }
      ws = null;
    }
    setStatus('disconnected');
  }

  function isBusy(): boolean {
    if (!ws || ws.readyState !== 1) return false;
    if (typeof ws.bufferedAmount === 'number' && ws.bufferedAmount > 0) {
      return true;
    }
    if (awaitingReply && Date.now() - lastSentAt < busyStaleMs) {
      return true;
    }
    return false;
  }

  function sendFrame(jpeg: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>): boolean {
    if (!ws || ws.readyState !== 1) {
      return false;
    }
    awaitingReply = true;
    lastSentAt = Date.now();
    ws.send(jpeg);
    return true;
  }

  async function sendTimestampedFrame(
    jpeg: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>,
    timestampMs: number,
  ): Promise<boolean> {
    if (!ws || ws.readyState !== 1) {
      return false;
    }
    const packed = await packTimestampedFrame(jpeg, timestampMs);
    if (!ws || ws.readyState !== 1) {
      return false;
    }
    awaitingReply = true;
    lastSentAt = Date.now();
    ws.send(packed);
    return true;
  }

  function undo(): void {
    awaitingReply = false;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'undo' }));
    }
  }

  function reset(): void {
    awaitingReply = false;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'reset' }));
    }
  }

  return {
    connect,
    close,
    sendFrame,
    sendTimestampedFrame,
    isBusy,
    undo,
    reset,
    getStatus: () => status,
    isConnected: () => status === 'connected' && ws?.readyState === 1,
    getLastMessage: () => lastMessage,
  };
}
