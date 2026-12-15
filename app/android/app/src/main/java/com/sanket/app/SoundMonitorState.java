package com.sanket.app;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;

public final class SoundMonitorState {

    public interface Listener {
        void onAudioLevel(float level);
        void onAlertDetected(String soundId, double confidence, long timestamp);
        void onAlertDismissed();
        void onGlassBreakDetected(double confidence, long timestamp);
        void onMonitoringChanged(boolean monitoring);
        void onMonitoringError(String message);
    }

    public static final class AlertRecord {
        public final String soundId;
        public final double confidence;
        public final long timestamp;

        public AlertRecord(String soundId, double confidence, long timestamp) {
            this.soundId = soundId;
            this.confidence = confidence;
            this.timestamp = timestamp;
        }
    }

    private static volatile boolean monitoring = false;
    private static volatile boolean appInForeground = false;
    private static final Set<String> ENABLED_SOUNDS = new HashSet<>();
    private static volatile AlertRecord pendingAlert = null;
    private static final CopyOnWriteArraySet<Listener> LISTENERS = new CopyOnWriteArraySet<>();

    private SoundMonitorState() {}

    public static void addListener(Listener listener) {
        if (listener != null) {
            LISTENERS.add(listener);
        }
    }

    public static void removeListener(Listener listener) {
        LISTENERS.remove(listener);
    }

    public static void setAppInForeground(boolean foreground) {
        appInForeground = foreground;
    }

    public static boolean isAppInForeground() {
        return appInForeground;
    }

    public static synchronized void setEnabledSounds(Set<String> sounds) {
        ENABLED_SOUNDS.clear();
        if (sounds != null) {
            ENABLED_SOUNDS.addAll(sounds);
        }
    }

    public static synchronized Set<String> getEnabledSounds() {
        return Collections.unmodifiableSet(new HashSet<>(ENABLED_SOUNDS));
    }

    public static boolean isMonitoring() {
        return monitoring;
    }

    public static void setMonitoring(boolean active) {
        monitoring = active;
        for (Listener l : LISTENERS) {
            l.onMonitoringChanged(active);
        }
    }

    public static void emitMonitoringError(String message) {
        for (Listener l : LISTENERS) {
            l.onMonitoringError(message);
        }
    }

    public static void emitAudioLevel(float level) {
        for (Listener l : LISTENERS) {
            l.onAudioLevel(level);
        }
    }

    public static synchronized void recordAndEmitAlert(String soundId, double confidence, long timestamp) {
        pendingAlert = new AlertRecord(soundId, confidence, timestamp);
        for (Listener l : LISTENERS) {
            l.onAlertDetected(soundId, confidence, timestamp);
        }
    }

    public static void emitAlertDismissed() {
        for (Listener l : LISTENERS) {
            l.onAlertDismissed();
        }
    }

    public static synchronized AlertRecord consumePendingAlert() {
        AlertRecord record = pendingAlert;
        pendingAlert = null;
        return record;
    }

    public static synchronized void clearPendingAlert() {
        pendingAlert = null;
    }

    public static void emitGlassBreak(double confidence, long timestamp) {
        for (Listener l : LISTENERS) {
            l.onGlassBreakDetected(confidence, timestamp);
        }
    }
}
