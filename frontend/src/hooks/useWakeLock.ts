import { useEffect, useRef, useState } from 'react';

export function useWakeLock(active: boolean) {
  const supported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [lockActive, setLockActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!active || !supported) {
      return;
    }

    let cancelled = false;

    const releaseSentinel = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        try {
          await current.release();
        } catch {
          // Ignore wake lock release errors
        }
      }
      if (!cancelled) {
        setLockActive(false);
      }
    };

    const requestSentinel = async () => {
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setLockActive(true);
        sentinel.addEventListener('release', () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
            setLockActive(false);
          }
        });
      } catch {
        if (!cancelled) {
          setLockActive(false);
        }
      }
    };

    void requestSentinel();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void requestSentinel();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseSentinel();
    };
  }, [active, supported]);

  return { supported, isLocked: active && lockActive };
}
