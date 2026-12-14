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
        String action = intent.getAction();
        if (SoundMonitorService.ACTION_DISMISS_ALERT.equals(action)) {
            SoundMonitorService.dismissActiveAlert(context);
            context.stopService(new Intent(context, SoundMonitorService.class));
            SoundMonitorState.setMonitoring(false);
            SoundMonitorState.emitAlertDismissed();
        } else if (SoundMonitorService.ACTION_STOP.equals(action)) {
            SoundMonitorService.dismissActiveAlert(context);
            context.stopService(new Intent(context, SoundMonitorService.class));
            SoundMonitorState.setMonitoring(false);
            SoundMonitorState.emitAlertDismissed();
        }
    }
}
