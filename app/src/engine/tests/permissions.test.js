import { describe, it, expect, vi } from 'vitest';
import { on } from '../core/bus.js';
import { checkPermission, requestPermission } from '../core/permissions.js';

describe('core/permissions', () => {
  it('returns insecure-context when isSecureContext is false', async () => {
    const env = { isSecureContext: false, navigator: {} };
    expect(await checkPermission('camera', env)).toBe('insecure-context');

    const events = [];
    const unsub = on('perm:change', (e) => events.push(e));
    expect(await requestPermission('microphone', env)).toBe('insecure-context');
    expect(events).toEqual([{ kind: 'microphone', state: 'insecure-context' }]);
    unsub();
  });

  it('returns unsupported when mediaDevices.getUserMedia is missing', async () => {
    const env = { isSecureContext: true, navigator: {} };
    expect(await checkPermission('camera', env)).toBe('unsupported');
    expect(await requestPermission('camera', env)).toBe('unsupported');
  });

  it('queries navigator.permissions when available and falls back to prompt on error', async () => {
    const envGranted = {
      isSecureContext: true,
      navigator: {
        mediaDevices: { getUserMedia: vi.fn() },
        permissions: { query: vi.fn().mockResolvedValue({ state: 'granted' }) },
      },
    };
    expect(await checkPermission('camera', envGranted)).toBe('granted');

    const envThrows = {
      isSecureContext: true,
      navigator: {
        mediaDevices: { getUserMedia: vi.fn() },
        permissions: { query: vi.fn().mockRejectedValue(new TypeError('unsupported')) },
      },
    };
    expect(await checkPermission('microphone', envThrows)).toBe('prompt');
  });

  it('requests permission, stops media tracks, and emits perm:change', async () => {
    const stop = vi.fn();
    const env = {
      isSecureContext: true,
      navigator: {
        mediaDevices: {
          getUserMedia: vi.fn().mockResolvedValue({
            getTracks: () => [{ stop }],
          }),
        },
      },
    };

    const events = [];
    const unsub = on('perm:change', (e) => events.push(e));

    const state = await requestPermission('camera', env);
    expect(state).toBe('granted');
    expect(env.navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ video: true });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ kind: 'camera', state: 'granted' }]);

    unsub();
  });

  it('returns denied on NotAllowedError and emits perm:change', async () => {
    const err = new Error('Permission denied');
    err.name = 'NotAllowedError';
    const env = {
      isSecureContext: true,
      navigator: {
        mediaDevices: {
          getUserMedia: vi.fn().mockRejectedValue(err),
        },
      },
    };

    const events = [];
    const unsub = on('perm:change', (e) => events.push(e));

    const state = await requestPermission('microphone', env);
    expect(state).toBe('denied');
    expect(events).toEqual([{ kind: 'microphone', state: 'denied' }]);

    unsub();
  });
});
