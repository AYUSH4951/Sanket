export type SignServerState = 'IDLE' | 'SIGNING' | 'PROCESSING';

export type SignClientStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'server not reachable';

export interface SignServerMessage {
  state: SignServerState;
  word?: string;
  confidence?: number;
  sentence?: string;
  final?: boolean;
}

export interface SignClientOptions {
  url?: string;
  WebSocketCtor?: typeof WebSocket;
  reconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  onMessage?: (msg: SignServerMessage) => void;
  onStatusChange?: (status: SignClientStatus) => void;
}

export interface SignClient {
  connect: () => void;
  close: () => void;
  sendFrame: (jpeg: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>) => boolean;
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

export function createSignClient(options: SignClientOptions = {}): SignClient {
  const {
    url = getDefaultSignServerUrl(),
    WebSocketCtor = globalThis.WebSocket,
    reconnectDelayMs = 1500,
    maxReconnectDelayMs = 10000,
    onMessage,
    onStatusChange,
  } = options;

  let ws: WebSocket | null = null;
  let status: SignClientStatus = 'disconnected';
  let lastMessage: SignServerMessage | null = null;
  let manuallyClosed = false;
  let retryAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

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
      setStatus('connected');
    });

    ws.addEventListener('message', (event: MessageEvent) => {
      if (typeof event.data !== 'string') return;
      try {
        const parsed = JSON.parse(event.data) as SignServerMessage;
        if (parsed && typeof parsed.state === 'string') {
          const isBareIdleHeartbeat =
            parsed.state === 'IDLE' &&
            !parsed.word &&
            !parsed.sentence &&
            !parsed.final;
          const hasLatchedResult = Boolean(
            lastMessage && (lastMessage.word || lastMessage.sentence || lastMessage.final),
          );
          if (!isBareIdleHeartbeat || !hasLatchedResult) {
            lastMessage = parsed;
          }
          onMessage?.(parsed);
        }
      } catch {
        // Ignore malformed JSON frames
      }
    });

    ws.addEventListener('error', () => {
      if (!manuallyClosed) {
        setStatus('server not reachable');
      }
    });

    ws.addEventListener('close', () => {
      ws = null;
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

  function sendFrame(jpeg: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>): boolean {
    if (!ws || ws.readyState !== 1) {
      return false;
    }
    ws.send(jpeg);
    return true;
  }

  function reset(): void {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'reset' }));
    }
  }

  return {
    connect,
    close,
    sendFrame,
    reset,
    getStatus: () => status,
    isConnected: () => status === 'connected' && ws?.readyState === 1,
    getLastMessage: () => lastMessage,
  };
}
