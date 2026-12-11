import type { OtherSoundNotice } from './otherSoundMonitor.ts';

export type OtherSoundListener = (notice: OtherSoundNotice) => void;

const listeners = new Set<OtherSoundListener>();

export function subscribeOtherSound(listener: OtherSoundListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyOtherSound(notice: OtherSoundNotice): void {
  for (const listener of [...listeners]) {
    listener(notice);
  }
}
