import type { PermissionStateValue } from '../../types';

export async function queryMediaPermission(
  name: 'camera' | 'microphone',
): Promise<PermissionStateValue> {
  if (typeof navigator === 'undefined') {
    return 'unsupported';
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return 'unsupported';
  }
  if (!navigator.permissions || !navigator.permissions.query) {
    return 'unknown';
  }

  try {
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    if (
      status.state === 'granted' ||
      status.state === 'denied' ||
      status.state === 'prompt'
    ) {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export function formatMediaError(
  err: unknown,
  deviceLabel: 'camera' | 'microphone',
): string {
  const prefix = deviceLabel === 'camera' ? 'camera' : 'mic';

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return `errors.media.${prefix}InsecureContext`;
  }

  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return `errors.media.${prefix}Denied`;
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return `errors.media.${prefix}NotFound`;
      case 'NotReadableError':
      case 'TrackStartError':
        return `errors.media.${prefix}Busy`;
      case 'OverconstrainedError':
        return `errors.media.${prefix}Overconstrained`;
      case 'SecurityError':
        return `errors.media.${prefix}Security`;
      default:
        return err.message || `errors.media.${prefix}Unavailable`;
    }
  }

  if (err instanceof Error) {
    return err.message;
  }

  return `errors.media.${prefix}Unavailable`;
}
