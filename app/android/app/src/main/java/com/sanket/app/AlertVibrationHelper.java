package com.sanket.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import java.util.ArrayList;
import java.util.List;

public final class AlertVibrationHelper {

    public static final long DEFAULT_TIMEOUT_MS = 60_000L;

    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static Runnable pendingAutoStop;
    private static volatile boolean alertVibrating = false;
    private static VibratorManager cachedManager;
    private static Vibrator cachedVibrator;

    private AlertVibrationHelper() {}

    private static synchronized void ensureVibrator(Context context) {
        if (context == null) return;
        Context appCtx = context.getApplicationContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (cachedManager == null) {
                cachedManager = (VibratorManager) appCtx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            }
            if (cachedVibrator == null && cachedManager != null) {
                cachedVibrator = cachedManager.getDefaultVibrator();
            }
        } else if (cachedVibrator == null) {
            cachedVibrator = (Vibrator) appCtx.getSystemService(Context.VIBRATOR_SERVICE);
        }
    }

    /**
     * Unrolls a JS [on, off, on, ...] vibration pattern into a FINITE Android waveform
     * totaling up to `timeoutMs` (using repeat = -1 so hardware stops automatically even
     * if CPU sleeps during Doze).
     */
    private static long[] buildFiniteWaveform(long[] jsPattern, long timeoutMs) {
        long[] base = (jsPattern == null || jsPattern.length == 0)
                ? new long[] { 400L, 250L }
                : jsPattern;

        List<Long> cycle = new ArrayList<>(base.length + 1);
        long cycleDuration = 0L;
        for (int i = 0; i < base.length; i++) {
            long d = Math.max(40L, base[i]);
            cycle.add(d);
            cycleDuration += d;
        }
        // If base ended on an ON phase (odd length), append a clean OFF pause between cycles
        if (base.length % 2 == 1) {
            long pause = 300L;
            cycle.add(pause);
            cycleDuration += pause;
        }

        List<Long> timings = new ArrayList<>();
        timings.add(0L); // start immediately (index 0 = initial wait)

        long target = timeoutMs > 0L ? timeoutMs : DEFAULT_TIMEOUT_MS;
        long elapsed = 0L;
        while (elapsed < target && timings.size() < 400) {
            for (long seg : cycle) {
                if (elapsed >= target) break;
                timings.add(seg);
                elapsed += seg;
            }
        }

        long[] out = new long[timings.size()];
        for (int i = 0; i < timings.size(); i++) {
            out[i] = timings.get(i);
        }
        return out;
    }

    private static long[] buildSingleWaveform(long[] jsPattern) {
        long[] base = (jsPattern == null || jsPattern.length == 0)
                ? new long[] { 350L, 150L, 350L }
                : jsPattern;
        long[] timings = new long[1 + base.length];
        timings[0] = 0L;
        for (int i = 0; i < base.length; i++) {
            timings[i + 1] = Math.max(40L, base[i]);
        }
        return timings;
    }

    @SuppressWarnings("deprecation")
    private static void vibrateEffect(Context context, VibrationEffect effect) {
        ensureVibrator(context);
        if (cachedVibrator == null || !cachedVibrator.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            VibrationAttributes attrs = new VibrationAttributes.Builder()
                    .setUsage(VibrationAttributes.USAGE_ALARM)
                    .build();
            cachedVibrator.vibrate(effect, attrs);
        } else {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            cachedVibrator.vibrate(effect, attrs);
        }
    }

    private static synchronized void cancelHardwareInternal(Context context) {
        ensureVibrator(context);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && cachedManager != null) {
            try {
                cachedManager.cancel();
            } catch (Exception ignored) {
            }
        }
        if (cachedVibrator != null) {
            try {
                cachedVibrator.cancel();
            } catch (Exception ignored) {
            }
        }
    }

    public static synchronized boolean isAlertVibrating() {
        return alertVibrating;
    }

    public static synchronized boolean startRepeating(Context context, long[] jsPattern, long timeoutMs) {
        if (context == null) return false;
        final Context appCtx = context.getApplicationContext();
        ensureVibrator(appCtx);
        if (cachedVibrator == null || !cachedVibrator.hasVibrator()) {
            return false;
        }

        if (pendingAutoStop != null) {
            MAIN_HANDLER.removeCallbacks(pendingAutoStop);
            pendingAutoStop = null;
        }

        cancelHardwareInternal(appCtx);

        long clampedTimeout = timeoutMs > 0L ? timeoutMs : DEFAULT_TIMEOUT_MS;
        long[] timings = buildFiniteWaveform(jsPattern, clampedTimeout);
        VibrationEffect effect = VibrationEffect.createWaveform(timings, -1); // FINITE: guaranteed OS stop
        MAIN_HANDLER.post(() -> vibrateEffect(appCtx, effect));
        alertVibrating = true;

        pendingAutoStop = () -> SoundMonitorService.dismissActiveAlert(appCtx);
        MAIN_HANDLER.postDelayed(pendingAutoStop, clampedTimeout + 250L);
        return true;
    }

    public static synchronized boolean vibrateOnce(Context context, long[] jsPattern) {
        if (context == null) return false;
        final Context appCtx = context.getApplicationContext();
        ensureVibrator(appCtx);
        if (cachedVibrator == null || !cachedVibrator.hasVibrator()) {
            return false;
        }
        if (alertVibrating) {
            return true;
        }
        long[] timings = buildSingleWaveform(jsPattern);
        VibrationEffect effect = VibrationEffect.createWaveform(timings, -1);
        MAIN_HANDLER.post(() -> vibrateEffect(appCtx, effect));
        return true;
    }

    public static synchronized void stop(Context context) {
        if (pendingAutoStop != null) {
            MAIN_HANDLER.removeCallbacks(pendingAutoStop);
            pendingAutoStop = null;
        }
        alertVibrating = false;
        if (context == null) return;
        final Context appCtx = context.getApplicationContext();
        cancelHardwareInternal(appCtx);
        MAIN_HANDLER.post(() -> cancelHardwareInternal(appCtx));
    }
}
