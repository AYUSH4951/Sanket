package com.sanket.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import com.google.mediapipe.tasks.audio.audioclassifier.AudioClassifier;
import com.google.mediapipe.tasks.audio.audioclassifier.AudioClassifierResult;
import com.google.mediapipe.tasks.audio.core.RunningMode;
import com.google.mediapipe.tasks.components.containers.AudioData;
import com.google.mediapipe.tasks.components.containers.Category;
import com.google.mediapipe.tasks.components.containers.ClassificationResult;
import com.google.mediapipe.tasks.components.containers.Classifications;
import com.google.mediapipe.tasks.core.BaseOptions;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class SoundMonitorService extends Service {

    private static final String TAG = "SanketSoundMonitor";

    public static final String ACTION_START = "com.sanket.app.action.START_MONITOR";
    public static final String ACTION_STOP = "com.sanket.app.action.STOP_MONITOR";
    public static final String ACTION_DISMISS_ALERT = "com.sanket.app.action.DISMISS_ALERT";

    public static final String EXTRA_ENABLED_SOUNDS = "enabled_sounds";
    public static final String EXTRA_NOTIF_TITLE = "notif_title";
    public static final String EXTRA_NOTIF_BODY = "notif_body";
    public static final String EXTRA_STOP_LABEL = "stop_label";

    private static final String CHANNEL_MONITOR = "sanket_monitor_channel";
    private static final String CHANNEL_ALERT = "sanket_alert_channel";
    private static final int MONITOR_NOTIFICATION_ID = 4101;
    public static final int ALERT_NOTIFICATION_ID = 4102;
    private static final int GLASS_BREAK_NOTIFICATION_ID = 4103;

    private static final int SAMPLE_RATE = 16000;
    private static final int WINDOW_SAMPLES = 15600;
    private static final int READ_CHUNK_SAMPLES = 1560; // ~97.5ms UI responsiveness
    private static final int HOP_CHUNKS = 4;            // 4 * 1560 = 6240 samples (~0.39s hop)

    private static final float MIN_CHUNK_RMS = 0.010f;
    private static final float MIN_DOORBELL_PEAK = 0.08f;
    private static final float GLASS_MIN_RMS = 0.045f;
    private static final float GLASS_MIN_PEAK = 0.35f;
    private static final float GLASS_MIN_CONF = 0.38f;
    private static final long GLASS_COOLDOWN_MS = 5000L;

    private static final float SUSTAINED_MIN_CONF = 0.35f; // baby-cry, fire-alarm (~2.93s continuous)
    private static final int SUSTAINED_CONSECUTIVE = 6;    // 0.975 + 5*0.39 = 2.925s
    private static final float HORN_MIN_CONF = 0.40f;      // vehicle-horn (~1.37s)
    private static final int HORN_CONSECUTIVE = 2;
    private static final float DOORBELL_MIN_CONF = 0.34f;  // catches brief chimes (< 1s) immediately
    private static final int DOORBELL_CONSECUTIVE = 1;

    private static final long COOLDOWN_MS = 5000L;
    private static final long DOORBELL_TIMEOUT_MS = 15_000L;

    private static final int SPEECH_INDEX = 0;
    private static final int MUSIC_INDEX = 132;
    private static final int SILENCE_INDEX = 494;

    private static final Map<Integer, String> YAMNET_CATEGORY_MAP = new HashMap<>();
    private static final Map<Integer, Float> YAMNET_CATEGORY_WEIGHTS = new HashMap<>();
    private static final Set<Integer> GLASS_BREAK_INDICES = new HashSet<>();

    static {
        // Baby Cry
        YAMNET_CATEGORY_MAP.put(19, "baby-cry");
        YAMNET_CATEGORY_MAP.put(20, "baby-cry");
        YAMNET_CATEGORY_MAP.put(21, "baby-cry");
        YAMNET_CATEGORY_MAP.put(22, "baby-cry");
        // Doorbell (ding-dong, electric buzzer, chime, bell)
        YAMNET_CATEGORY_MAP.put(349, "doorbell");
        YAMNET_CATEGORY_MAP.put(350, "doorbell");
        YAMNET_CATEGORY_MAP.put(195, "doorbell"); YAMNET_CATEGORY_WEIGHTS.put(195, 0.85f); // Bell
        YAMNET_CATEGORY_MAP.put(200, "doorbell"); YAMNET_CATEGORY_WEIGHTS.put(200, 0.80f); // Chime
        YAMNET_CATEGORY_MAP.put(392, "doorbell"); YAMNET_CATEGORY_WEIGHTS.put(392, 0.85f); // Buzzer
        YAMNET_CATEGORY_MAP.put(477, "doorbell"); YAMNET_CATEGORY_WEIGHTS.put(477, 0.85f); // Ding
        // Vehicle Horn
        YAMNET_CATEGORY_MAP.put(302, "vehicle-horn");
        YAMNET_CATEGORY_MAP.put(312, "vehicle-horn");
        YAMNET_CATEGORY_MAP.put(325, "vehicle-horn");
        // Fire Alarm & Emergency Sirens
        YAMNET_CATEGORY_MAP.put(317, "fire-alarm");
        YAMNET_CATEGORY_MAP.put(318, "fire-alarm");
        YAMNET_CATEGORY_MAP.put(319, "fire-alarm");
        YAMNET_CATEGORY_MAP.put(390, "fire-alarm");
        YAMNET_CATEGORY_MAP.put(391, "fire-alarm");
        YAMNET_CATEGORY_MAP.put(393, "fire-alarm");
        YAMNET_CATEGORY_MAP.put(394, "fire-alarm");

        // Glass / Plate Breaking
        GLASS_BREAK_INDICES.add(435); // Glass
        GLASS_BREAK_INDICES.add(437); // Shatter
        GLASS_BREAK_INDICES.add(463); // Smash
        GLASS_BREAK_INDICES.add(464); // Breaking
    }

    private volatile boolean running = false;
    private Thread workerThread;
    private AudioRecord audioRecord;
    private AudioClassifier audioClassifier;
    private PowerManager.WakeLock wakeLock;

    private String lastStreakId = null;
    private int streakCount = 0;
    private final Map<String, Long> lastAcceptedAt = new HashMap<>();
    private long lastGlassBreakAt = 0L;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;

        if (ACTION_DISMISS_ALERT.equals(action) || ACTION_STOP.equals(action)) {
            dismissActiveAlert(this);
            stopAudioLoop();
            stopSelf();
            return START_NOT_STICKY;
        }

        ArrayList<String> enabledList = intent != null ? intent.getStringArrayListExtra(EXTRA_ENABLED_SOUNDS) : null;
        if (enabledList != null && !enabledList.isEmpty()) {
            SoundMonitorState.setEnabledSounds(new HashSet<>(enabledList));
        }

        String title = intent != null ? intent.getStringExtra(EXTRA_NOTIF_TITLE) : null;
        String body = intent != null ? intent.getStringExtra(EXTRA_NOTIF_BODY) : null;
        String stopLabel = intent != null ? intent.getStringExtra(EXTRA_STOP_LABEL) : null;

        ensureNotificationChannels(this);
        cancelAlertNotification(this);
        AlertVibrationHelper.stop(this);
        SoundMonitorState.clearPendingAlert();

        Notification notif = buildMonitoringNotification(
                title != null && !title.isEmpty() ? title : "Sanket Alert Mode Active",
                body != null && !body.isEmpty() ? body : "Listening offline for alarms, baby cry, doorbell, horn & glass break",
                stopLabel != null && !stopLabel.isEmpty() ? stopLabel : "Stop"
        );

        int fgType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                : 0;
        ServiceCompat.startForeground(this, MONITOR_NOTIFICATION_ID, notif, fgType);

        startAudioLoop();
        return START_REDELIVER_INTENT;
    }

    @Override
    public void onDestroy() {
        stopAudioLoop();
        super.onDestroy();
    }

    public static void dismissActiveAlert(Context context) {
        if (context == null) return;
        Context appCtx = context.getApplicationContext();
        AlertVibrationHelper.stop(appCtx);
        SoundMonitorState.clearPendingAlert();
        cancelAlertNotification(appCtx);
        SoundMonitorState.emitAlertDismissed();
    }

    public static void cancelAlertNotification(Context context) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(ALERT_NOTIFICATION_ID);
            nm.cancel(GLASS_BREAK_NOTIFICATION_ID);
        }
    }

    private synchronized void startAudioLoop() {
        if (running) {
            return;
        }
        if (ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "RECORD_AUDIO permission missing; cannot start SoundMonitorService");
            SoundMonitorState.setMonitoring(false);
            stopSelf();
            return;
        }

        acquireWakeLock();
        resetStabilizer();
        running = true;
        SoundMonitorState.setMonitoring(true);

        workerThread = new Thread(this::runAudioPipeline, "SanketAudioMonitor");
        workerThread.start();
    }

    private synchronized void stopAudioLoop() {
        running = false;
        SoundMonitorState.setMonitoring(false);
        if (workerThread != null) {
            workerThread.interrupt();
            workerThread = null;
        }
        releaseAudioResources();
        releaseWakeLock();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
    }

    private void resetStabilizer() {
        lastStreakId = null;
        streakCount = 0;
        lastAcceptedAt.clear();
    }

    private void acquireWakeLock() {
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Sanket:SoundMonitorWakeLock");
                wakeLock.setReferenceCounted(false);
            }
        }
        if (wakeLock != null && !wakeLock.isHeld()) {
            wakeLock.acquire();
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
    }

    private void releaseAudioResources() {
        if (audioRecord != null) {
            try {
                audioRecord.stop();
            } catch (Exception ignored) {
            }
            try {
                audioRecord.release();
            } catch (Exception ignored) {
            }
            audioRecord = null;
        }
        if (audioClassifier != null) {
            try {
                audioClassifier.close();
            } catch (Exception ignored) {
            }
            audioClassifier = null;
        }
    }

    private void runAudioPipeline() {
        try {
            BaseOptions baseOptions = BaseOptions.builder()
                    .setModelAssetPath("yamnet.tflite")
                    .build();
            AudioClassifier.AudioClassifierOptions options = AudioClassifier.AudioClassifierOptions.builder()
                    .setBaseOptions(baseOptions)
                    .setRunningMode(RunningMode.AUDIO_CLIPS)
                    .setScoreThreshold(0.01f)
                    .build();
            audioClassifier = AudioClassifier.createFromOptions(this, options);

            int minBufBytes = AudioRecord.getMinBufferSize(
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
            );
            int bufferBytes = Math.max(minBufBytes * 2, WINDOW_SAMPLES * 2);
            audioRecord = new AudioRecord(
                    MediaRecorder.AudioSource.MIC,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    bufferBytes
            );

            if (audioRecord.getState() != AudioRecord.STATE_INITIALIZED) {
                Log.e(TAG, "AudioRecord failed to initialize");
                SoundMonitorState.emitMonitoringError("Microphone unavailable on this device.");
                stopAudioLoop();
                stopSelf();
                return;
            }

            AudioData.AudioDataFormat format = AudioData.AudioDataFormat.builder()
                    .setNumOfChannels(1)
                    .setSampleRate((float) SAMPLE_RATE)
                    .build();
            AudioData audioData = AudioData.create(format, WINDOW_SAMPLES);

            float[] ringWindow = new float[WINDOW_SAMPLES];
            float[] normalizedWindow = new float[WINDOW_SAMPLES];
            short[] readBuf = new short[READ_CHUNK_SAMPLES];
            int filledSamples = 0;
            int chunksSinceHop = 0;

            audioRecord.startRecording();

            while (running && !Thread.currentThread().isInterrupted()) {
                int readCount = audioRecord.read(readBuf, 0, READ_CHUNK_SAMPLES);
                if (readCount <= 0) {
                    continue;
                }

                // Shift ringWindow left and append new float samples [-1, 1]
                System.arraycopy(ringWindow, readCount, ringWindow, 0, WINDOW_SAMPLES - readCount);
                double chunkSumSq = 0.0;
                for (int i = 0; i < readCount; i++) {
                    float f = readBuf[i] / 32768.0f;
                    ringWindow[WINDOW_SAMPLES - readCount + i] = f;
                    chunkSumSq += f * f;
                }
                float chunkRms = (float) Math.sqrt(chunkSumSq / readCount);
                SoundMonitorState.emitAudioLevel(Math.min(1.0f, chunkRms * 5.0f));

                filledSamples = Math.min(WINDOW_SAMPLES, filledSamples + readCount);
                chunksSinceHop++;

                if (filledSamples < WINDOW_SAMPLES || chunksSinceHop < HOP_CHUNKS) {
                    continue;
                }
                chunksSinceHop = 0;

                // Measure full-window RMS and peak
                double sumSq = 0.0;
                float maxAbs = 0.0f;
                for (int i = 0; i < WINDOW_SAMPLES; i++) {
                    float v = ringWindow[i];
                    sumSq += v * v;
                    float av = Math.abs(v);
                    if (av > maxAbs) maxAbs = av;
                }
                float windowRms = (float) Math.sqrt(sumSq / WINDOW_SAMPLES);

                if (windowRms < MIN_CHUNK_RMS && maxAbs < MIN_DOORBELL_PEAK) {
                    lastStreakId = null;
                    streakCount = 0;
                    continue;
                }

                float scale = maxAbs > 1e-6f ? (0.95f / maxAbs) : 1.0f;
                for (int i = 0; i < WINDOW_SAMPLES; i++) {
                    normalizedWindow[i] = ringWindow[i] * scale;
                }

                audioData.load(normalizedWindow, 0, normalizedWindow.length);
                AudioClassifierResult result = audioClassifier.classify(audioData);
                evaluateResult(result, windowRms, maxAbs);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error in native audio monitoring loop", e);
            SoundMonitorState.emitMonitoringError(e.getMessage() != null ? e.getMessage() : "Unable to start audio monitoring.");
        } finally {
            releaseAudioResources();
            if (running) {
                running = false;
                SoundMonitorState.setMonitoring(false);
            }
        }
    }

    private void evaluateResult(AudioClassifierResult result, float windowRms, float maxAbs) {
        if (result == null || result.classificationResults().isEmpty()) {
            return;
        }

        Set<String> enabled = SoundMonitorState.getEnabledSounds();
        String bestCategoryId = null;
        float bestCategoryScore = 0f;
        float bestGlassScore = 0f;

        for (ClassificationResult cr : result.classificationResults()) {
            if (cr.classifications().isEmpty()) continue;
            List<Category> cats = cr.classifications().get(0).categories();

            float silenceScore = 0f;
            float speechScore = 0f;
            float musicScore = 0f;
            float frameGlassScore = 0f;
            Map<String, Float> catScores = new HashMap<>();

            for (Category c : cats) {
                int idx = c.index();
                float score = c.score();
                if (idx == SILENCE_INDEX) silenceScore = Math.max(silenceScore, score);
                if (idx == SPEECH_INDEX) speechScore = Math.max(speechScore, score);
                if (idx == MUSIC_INDEX) musicScore = Math.max(musicScore, score);

                if (GLASS_BREAK_INDICES.contains(idx)) {
                    frameGlassScore = Math.min(1.0f, frameGlassScore + score);
                }

                String mapped = YAMNET_CATEGORY_MAP.get(idx);
                if (mapped != null) {
                    float weight = YAMNET_CATEGORY_WEIGHTS.containsKey(idx) ? YAMNET_CATEGORY_WEIGHTS.get(idx) : 1.0f;
                    float prev = catScores.containsKey(mapped) ? catScores.get(mapped) : 0f;
                    catScores.put(mapped, Math.min(1.0f, prev + score * weight));
                }
            }

            if (silenceScore >= 0.5f) {
                continue;
            }

            // Evaluate glass / plate breaking (short sharp impact)
            if (frameGlassScore > bestGlassScore) {
                boolean dominated = speechScore > 0.45f && speechScore > frameGlassScore * 1.25f;
                if (!dominated) {
                    bestGlassScore = frameGlassScore;
                }
            }

            String frameBestId = null;
            float frameBestScore = 0f;
            for (Map.Entry<String, Float> entry : catScores.entrySet()) {
                if (entry.getValue() > frameBestScore) {
                    frameBestScore = entry.getValue();
                    frameBestId = entry.getKey();
                }
            }

            if (frameBestId != null && frameBestScore > 0f) {
                boolean speechDom = speechScore > 0.45f && speechScore > frameBestScore * 1.25f;
                boolean musicDom = musicScore > 0.50f && musicScore > frameBestScore * 1.35f;
                if (!speechDom && !musicDom && frameBestScore > bestCategoryScore) {
                    bestCategoryScore = frameBestScore;
                    bestCategoryId = frameBestId;
                }
            }
        }

        long now = System.currentTimeMillis();

        // 1. Short impact: Glass / Plate Breaking
        if (bestGlassScore >= GLASS_MIN_CONF
                && (windowRms >= GLASS_MIN_RMS || maxAbs >= GLASS_MIN_PEAK)
                && (now - lastGlassBreakAt >= GLASS_COOLDOWN_MS)) {
            lastGlassBreakAt = now;
            AlertVibrationHelper.vibrateOnce(this, new long[] { 450, 150, 450, 150, 450, 150, 450 });
            postGlassBreakNotification();
            SoundMonitorState.emitGlassBreak(bestGlassScore, now);
        }

        // 2. Enabled 4 safety categories (per-category duration & confidence gates)
        if (bestCategoryId == null || !enabled.contains(bestCategoryId)) {
            lastStreakId = null;
            streakCount = 0;
            return;
        }

        float reqConf = getMinConfidence(bestCategoryId);
        int reqConsecutive = getRequiredConsecutiveWindows(bestCategoryId);
        if (bestCategoryScore < reqConf) {
            lastStreakId = null;
            streakCount = 0;
            return;
        }

        if (bestCategoryId.equals(lastStreakId)) {
            streakCount++;
        } else {
            lastStreakId = bestCategoryId;
            streakCount = 1;
        }

        if (streakCount < reqConsecutive) {
            return;
        }

        Long prev = lastAcceptedAt.get(bestCategoryId);
        if (prev != null && (now - prev) < COOLDOWN_MS) {
            return;
        }

        lastAcceptedAt.put(bestCategoryId, now);
        streakCount = 0;
        lastStreakId = null;

        triggerConfirmedCategoryAlert(bestCategoryId, bestCategoryScore, now);
    }

    private float getMinConfidence(String soundId) {
        if ("doorbell".equals(soundId)) {
            return DOORBELL_MIN_CONF;
        }
        if ("vehicle-horn".equals(soundId)) {
            return HORN_MIN_CONF;
        }
        return SUSTAINED_MIN_CONF;
    }

    private int getRequiredConsecutiveWindows(String soundId) {
        if ("doorbell".equals(soundId)) {
            return DOORBELL_CONSECUTIVE;
        }
        if ("vehicle-horn".equals(soundId)) {
            return HORN_CONSECUTIVE;
        }
        return SUSTAINED_CONSECUTIVE;
    }

    private long getTimeoutMs(String soundId) {
        if ("doorbell".equals(soundId)) {
            return DOORBELL_TIMEOUT_MS;
        }
        return AlertVibrationHelper.DEFAULT_TIMEOUT_MS;
    }

    private long[] getVibrationPattern(String soundId) {
        switch (soundId) {
            case "fire-alarm":
                return new long[] { 600, 120, 600, 120, 600, 120, 900 };
            case "baby-cry":
                return new long[] { 320, 140, 320, 140, 320 };
            case "vehicle-horn":
                return new long[] { 450, 100, 750 };
            case "doorbell":
            default:
                // Distinct crisp "ding-dong" double-tap pulse for doorbell
                return new long[] { 180, 90, 180, 320, 180, 90, 380 };
        }
    }

    private String getAlertTitle(String soundId) {
        switch (soundId) {
            case "fire-alarm":
                return "Fire Alarm / Siren Detected";
            case "baby-cry":
                return "Baby Cry Detected";
            case "vehicle-horn":
                return "Vehicle Horn Detected";
            case "doorbell":
                return "Doorbell Detected";
            default:
                return "Safety Sound Detected";
        }
    }

    private void triggerConfirmedCategoryAlert(String soundId, float confidence, long timestamp) {
        running = false;
        SoundMonitorState.setMonitoring(false);

        long timeoutMs = getTimeoutMs(soundId);
        AlertVibrationHelper.startRepeating(
                this,
                getVibrationPattern(soundId),
                timeoutMs
        );
        postCategoryAlertNotification(soundId, confidence, timeoutMs);
        SoundMonitorState.recordAndEmitAlert(soundId, confidence, timestamp);

        // Stop recording hardware cleanly after firing alert so it stays off until user restarts
        releaseAudioResources();
        releaseWakeLock();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private static void ensureNotificationChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel monitorChannel = new NotificationChannel(
                CHANNEL_MONITOR,
                "Sanket Background Listening",
                NotificationManager.IMPORTANCE_LOW
        );
        monitorChannel.setDescription("Keeps safety sound alert detection active while screen is off or using other apps.");
        monitorChannel.setSound(null, null);
        monitorChannel.enableVibration(false);
        nm.createNotificationChannel(monitorChannel);

        NotificationChannel alertChannel = new NotificationChannel(
                CHANNEL_ALERT,
                "Sanket Sound Alerts",
                NotificationManager.IMPORTANCE_HIGH
        );
        alertChannel.setDescription("Urgent vibration alerts for Fire Alarm, Baby Cry, Doorbell, Vehicle Horn, and Glass Breaking.");
        alertChannel.enableVibration(false); // Managed explicitly via AlertVibrationHelper USAGE_ALARM
        alertChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alertChannel);
    }

    private Notification buildMonitoringNotification(String title, String body, String stopLabel) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(
                this, 10, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, AlertActionReceiver.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getBroadcast(
                this, 11, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_MONITOR)
                .setContentTitle(title)
                .setContentText(body)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(openPi)
                .addAction(android.R.drawable.ic_media_pause, stopLabel, stopPi)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .build();
    }

    private void postCategoryAlertNotification(String soundId, float confidence, long timeoutMs) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(
                this, 20, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent dismissIntent = new Intent(this, AlertActionReceiver.class);
        dismissIntent.setAction(ACTION_DISMISS_ALERT);
        PendingIntent dismissPi = PendingIntent.getBroadcast(
                this, 21, dismissIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String title = getAlertTitle(soundId);
        long timeoutSec = Math.max(1L, timeoutMs / 1000L);
        String body = String.format("Confidence %d%% — Tap Dismiss to stop vibration (auto-stops in %ds).", Math.round(confidence * 100), timeoutSec);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ALERT)
                .setContentTitle(title)
                .setContentText(body)
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setTimeoutAfter(timeoutMs)
                .setContentIntent(openPi)
                .setDeleteIntent(dismissPi)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Dismiss", dismissPi);

        // Only pop full-screen intent when user is NOT already in the app
        if (!SoundMonitorState.isAppInForeground()) {
            builder.setFullScreenIntent(openPi, true);
        }

        nm.notify(ALERT_NOTIFICATION_ID, builder.build());
    }

    private void postGlassBreakNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(
                this, 30, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ALERT)
                .setContentTitle("Glass / Plate Breaking Detected")
                .setContentText("Sudden sharp crash or shattering sound heard nearby.")
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_EVENT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(openPi)
                .build();

        nm.notify(GLASS_BREAK_NOTIFICATION_ID, notification);
    }
}
