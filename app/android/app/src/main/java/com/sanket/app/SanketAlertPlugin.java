package com.sanket.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.util.ArrayList;

@CapacitorPlugin(name = "SanketAlert")
public class SanketAlertPlugin extends Plugin implements SoundMonitorState.Listener {

    @Override
    public void load() {
        SoundMonitorState.addListener(this);
    }

    @Override
    protected void handleOnDestroy() {
        SoundMonitorState.removeListener(this);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void startMonitoring(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            call.reject("errors.media.micDenied");
            return;
        }

        JSArray soundsArr = call.getArray("enabledSounds");
        ArrayList<String> enabled = new ArrayList<>();
        if (soundsArr != null) {
            for (int i = 0; i < soundsArr.length(); i++) {
                try {
                    String s = soundsArr.getString(i);
                    if (s != null && !s.isEmpty()) {
                        enabled.add(s);
                    }
                } catch (JSONException ignored) {
                }
            }
        }

        Intent intent = new Intent(getContext(), SoundMonitorService.class);
        intent.setAction(SoundMonitorService.ACTION_START);
        intent.putStringArrayListExtra(SoundMonitorService.EXTRA_ENABLED_SOUNDS, enabled);
        intent.putExtra(SoundMonitorService.EXTRA_NOTIF_TITLE, call.getString("notifTitle"));
        intent.putExtra(SoundMonitorService.EXTRA_NOTIF_BODY, call.getString("notifBody"));
        intent.putExtra(SoundMonitorService.EXTRA_STOP_LABEL, call.getString("stopLabel"));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ContextCompat.startForegroundService(getContext(), intent);
        } else {
            getContext().startService(intent);
        }

        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopMonitoring(PluginCall call) {
        Intent intent = new Intent(getContext(), SoundMonitorService.class);
        intent.setAction(SoundMonitorService.ACTION_STOP);
        getContext().startService(intent);

        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void isMonitoring(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("monitoring", SoundMonitorState.isMonitoring());
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingAlert(PluginCall call) {
        SoundMonitorState.AlertRecord record = SoundMonitorState.consumePendingAlert();
        JSObject ret = new JSObject();
        if (record != null) {
            ret.put("hasAlert", true);
            ret.put("soundId", record.soundId);
            ret.put("confidence", record.confidence);
            ret.put("timestamp", record.timestamp);
            ret.put("vibrating", AlertVibrationHelper.isAlertVibrating());
        } else {
            ret.put("hasAlert", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void triggerAlertVibration(PluginCall call) {
        long[] pattern = parsePattern(call.getArray("pattern"));
        long timeoutMs = call.getInt("timeoutMs", (int) AlertVibrationHelper.DEFAULT_TIMEOUT_MS);
        boolean ok = AlertVibrationHelper.startRepeating(getContext(), pattern, timeoutMs);
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void vibrateOnce(PluginCall call) {
        long[] pattern = parsePattern(call.getArray("pattern"));
        boolean ok = AlertVibrationHelper.vibrateOnce(getContext(), pattern);
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopVibration(PluginCall call) {
        SoundMonitorService.dismissActiveAlert(getContext());
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void isAlertVibrating(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("vibrating", AlertVibrationHelper.isAlertVibrating());
        call.resolve(ret);
    }

    private static long[] parsePattern(JSArray arr) {
        if (arr == null || arr.length() == 0) {
            return new long[] { 350, 150, 350, 150, 350 };
        }
        long[] out = new long[arr.length()];
        for (int i = 0; i < arr.length(); i++) {
            try {
                out[i] = arr.getLong(i);
            } catch (JSONException e) {
                out[i] = 300L;
            }
        }
        return out;
    }

    @Override
    public void onAudioLevel(float level) {
        JSObject data = new JSObject();
        data.put("level", level);
        notifyListeners("audioLevel", data);
    }

    @Override
    public void onAlertDetected(String soundId, double confidence, long timestamp) {
        JSObject data = new JSObject();
        data.put("soundId", soundId);
        data.put("confidence", confidence);
        data.put("timestamp", timestamp);
        notifyListeners("alertDetected", data);
    }

    @Override
    public void onGlassBreakDetected(double confidence, long timestamp) {
        JSObject data = new JSObject();
        data.put("soundId", "glass-break");
        data.put("confidence", confidence);
        data.put("timestamp", timestamp);
        notifyListeners("glassBreakDetected", data);
    }

    @Override
    public void onMonitoringChanged(boolean monitoring) {
        JSObject data = new JSObject();
        data.put("monitoring", monitoring);
        notifyListeners("monitoringChanged", data);
    }
}
