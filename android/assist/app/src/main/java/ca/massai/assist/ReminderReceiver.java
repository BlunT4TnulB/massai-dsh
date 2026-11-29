package ca.massai.assist;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Fires a reminder the person asked Massai to keep. Runs with no network and no activity. */
public class ReminderReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    try {
      String text = intent.getStringExtra("text");
      NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
      if (manager == null) return;
      NotificationChannel channel = new NotificationChannel("massai-reminders", "Massai reminders",
          NotificationManager.IMPORTANCE_DEFAULT);
      manager.createNotificationChannel(channel);
      PendingIntent open = PendingIntent.getActivity(context, 0,
          new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
          PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      Notification note = new Notification.Builder(context, "massai-reminders")
          .setSmallIcon(android.R.drawable.ic_popup_reminder)
          .setContentTitle("Massai — reminder")
          .setContentText(text == null ? "" : text)
          .setContentIntent(open)
          .setAutoCancel(true)
          .build();
      manager.notify((int) (System.currentTimeMillis() % 100000), note);
    } catch (Throwable ignored) { }
  }
}
