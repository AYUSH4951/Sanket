import { emit } from './bus.js';

const VALID_KINDS = new Set(['camera', 'microphone']);

function assertValidKind(kind) {
  if (!VALID_KINDS.has(kind)) {
    throw new TypeError(`Unsupported permission kind: ${String(kind)}`);
  }
}

function isSecure(env) {
  return env?.isSecureContext !== false;
}

/**
 * Check current permission state for 'camera' or 'microphone'.
 * @param {'camera' | 'microphone'} kind
 * @param {{ isSecureContext?: boolean, navigator?: any }} [env]
 * @returns {Promise<'granted' | 'denied' | 'prompt' | 'unsupported' | 'insecure-context'>}
 */
export async function checkPermission(kind, env = globalThis) {
  assertValidKind(kind);

  if (!isSecure(env)) {
    return 'insecure-context';
  }

  const nav = env?.navigator;
  if (!nav?.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }

  if (typeof nav.permissions?.query === 'function') {
    try {
      const status = await nav.permissions.query({ name: kind });
      if (status?.state === 'granted' || status?.state === 'denied' || status?.state === 'prompt') {
        return status.state;
      }
    } catch {
      // Permissions API may not support camera/microphone query in all browsers
    }
  }

  return 'prompt';
}

/**
 * Request 'camera' or 'microphone' permission via getUserMedia, stop tracks
 * immediately, and emit 'perm:change'.
 * @param {'camera' | 'microphone'} kind
 * @param {{ isSecureContext?: boolean, navigator?: any }} [env]
 * @returns {Promise<'granted' | 'denied' | 'prompt' | 'unsupported' | 'insecure-context'>}
 */
export async function requestPermission(kind, env = globalThis) {
  assertValidKind(kind);

  let state;
  if (!isSecure(env)) {
    state = 'insecure-context';
    emit('perm:change', { kind, state });
    return state;
  }

  const getUserMedia = env?.navigator?.mediaDevices?.getUserMedia;
  if (typeof getUserMedia !== 'function') {
    state = 'unsupported';
    emit('perm:change', { kind, state });
    return state;
  }

  const constraints = kind === 'camera' ? { video: true } : { audio: true };
  try {
    const stream = await getUserMedia.call(env.navigator.mediaDevices, constraints);
    if (stream && typeof stream.getTracks === 'function') {
      for (const track of stream.getTracks()) {
        track.stop?.();
      }
    }
    state = 'granted';
  } catch (err) {
    if (err?.name === 'NotFoundError' || err?.name === 'NotSupportedError') {
      state = 'unsupported';
    } else {
      state = 'denied';
    }
  }

  emit('perm:change', { kind, state });
  return state;
}
