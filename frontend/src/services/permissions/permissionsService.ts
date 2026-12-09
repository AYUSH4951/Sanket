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
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return `Access to the ${deviceLabel} requires HTTPS or localhost.`;
  }

  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return `${deviceLabel === 'camera' ? 'Camera' : 'Microphone'} permission was denied. Enable it in your browser site settings and try again.`;
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return `No ${deviceLabel} was found on this device.`;
      case 'NotReadableError':
      case 'TrackStartError':
        return `Your ${deviceLabel} is busy in another app. Close other apps using it and retry.`;
      case 'OverconstrainedError':
        return `Requested ${deviceLabel} settings are not supported on this device.`;
      case 'SecurityError':
        return `Browser security settings blocked ${deviceLabel} access.`;
      default:
        return err.message || `Unable to access the ${deviceLabel}.`;
    }
  }

  if (err instanceof Error) {
    return err.message;
  }

  return `Unable to access the ${deviceLabel}.`;
}
