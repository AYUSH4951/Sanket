package com.sanket.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AlertActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        Context appCtx = context.getApplicationContext();
        String action = intent.getAction();
        if (SoundMonitorService.ACTION_DISMISS_ALERT.equals(action)
                || SoundMonitorService.ACTION_STOP.equals(action)) {
            SoundMonitorService.dismissActiveAlert(appCtx);
            appCtx.stopService(new Intent(appCtx, SoundMonitorService.class));
            SoundMonitorState.setMonitoring(false);
            SoundMonitorState.emitAlertDismissed();
        }
    }
}
