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

public final class AlertVibrationHelper {

    public static final long DEFAULT_TIMEOUT_MS = 60_000L;

    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static Runnable pendingAutoStop;
    private static volatile boolean alertVibrating = false;

    private AlertVibrationHelper() {}

    private static Vibrator getVibrator(Context context) {
        if (context == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    private static long[] toAndroidWaveform(long[] jsPattern, boolean addTailPauseForRepeat) {
        if (jsPattern == null || jsPattern.length == 0) {
            return new long[] { 0L, 500L, 250L };
        }
        boolean needsTail = addTailPauseForRepeat && (jsPattern.length % 2 == 1);
        long[] timings = new long[1 + jsPattern.length + (needsTail ? 1 : 0)];
        timings[0] = 0L;
        for (int i = 0; i < jsPattern.length; i++) {
            timings[i + 1] = Math.max(40L, jsPattern[i]);
        }
        if (needsTail) {
            timings[timings.length - 1] = 280L;
        }
        return timings;
    }

    @SuppressWarnings("deprecation")
    private static void vibrateEffect(Vibrator vibrator, VibrationEffect effect) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            VibrationAttributes attrs = new VibrationAttributes.Builder()
                    .setUsage(VibrationAttributes.USAGE_ALARM)
                    .build();
            vibrator.vibrate(effect, attrs);
        } else {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            vibrator.vibrate(effect, attrs);
        }
    }

    public static synchronized boolean isAlertVibrating() {
        return alertVibrating;
    }

    public static synchronized boolean startRepeating(Context context, long[] jsPattern, long timeoutMs) {
        Vibrator vibrator = getVibrator(context);
        if (vibrator == null || !vibrator.hasVibrator()) {
            return false;
        }

        if (pendingAutoStop != null) {
            MAIN_HANDLER.removeCallbacks(pendingAutoStop);
            pendingAutoStop = null;
        }

        vibrator.cancel();

        long[] timings = toAndroidWaveform(jsPattern, true);
        VibrationEffect effect = VibrationEffect.createWaveform(timings, 0);
        vibrateEffect(vibrator, effect);
        alertVibrating = true;

        final Context appCtx = context.getApplicationContext();
        long clampedTimeout = timeoutMs > 0L ? timeoutMs : DEFAULT_TIMEOUT_MS;
        pendingAutoStop = () -> stop(appCtx);
        MAIN_HANDLER.postDelayed(pendingAutoStop, clampedTimeout);
        return true;
    }

    public static synchronized boolean vibrateOnce(Context context, long[] jsPattern) {
        Vibrator vibrator = getVibrator(context);
        if (vibrator == null || !vibrator.hasVibrator()) {
            return false;
        }
        if (alertVibrating) {
            return true;
        }
        long[] timings = toAndroidWaveform(jsPattern, false);
        VibrationEffect effect = VibrationEffect.createWaveform(timings, -1);
        vibrateEffect(vibrator, effect);
        return true;
    }

    public static synchronized void stop(Context context) {
        if (pendingAutoStop != null) {
            MAIN_HANDLER.removeCallbacks(pendingAutoStop);
            pendingAutoStop = null;
        }
        alertVibrating = false;
        Vibrator vibrator = getVibrator(context);
        if (vibrator != null) {
            vibrator.cancel();
        }
    }
}
