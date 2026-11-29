package ca.massai.assist;

import android.app.Notification;
import android.content.Intent;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;

import java.util.ArrayList;
import java.util.List;

/**
 * The phone's own memory of what arrived. Massai reads notifications only when the person asks,
 * keeps the last few in memory, and never stores them on disk or sends them anywhere by itself.
 */
public class MassaiNotificationListener extends NotificationListenerService {
  private static final int KEEP = 40;
  private static final List<String[]> RECENT = new ArrayList<>();

  @Override public void onNotificationPosted(StatusBarNotification posted) {
    try {
      Notification note = posted.getNotification();
      if (note == null) return;
      Bundle extras = note.extras;
      if (extras == null) return;
      String title = String.valueOf(extras.getCharSequence(Notification.EXTRA_TITLE) == null ? "" : extras.getCharSequence(Notification.EXTRA_TITLE));
      String text = String.valueOf(extras.getCharSequence(Notification.EXTRA_TEXT) == null ? "" : extras.getCharSequence(Notification.EXTRA_TEXT));
      if (title.isEmpty() && text.isEmpty()) return;
      synchronized (RECENT) {
        RECENT.add(0, new String[]{posted.getPackageName(), title, text, String.valueOf(System.currentTimeMillis())});
        while (RECENT.size() > KEEP) RECENT.remove(RECENT.size() - 1);
      }
    } catch (Throwable error) {
      Log.w("MassaiNotifications", "could not read a notification", error);
    }
  }

  /** The last few notifications, newest first, as package|title|text|millis strings. */
  static List<String[]> recent() {
    synchronized (RECENT) {
      return new ArrayList<>(RECENT);
    }
  }

  /** Whether the person has granted notification access to this app. */
  static boolean granted(android.content.Context context) {
    try {
      String flat = android.provider.Settings.Secure.getString(context.getContentResolver(),
          "enabled_notification_listeners");
      return flat != null && flat.contains(context.getPackageName());
    } catch (Throwable error) {
      return false;
    }
  }

  /** Open the system screen where notification access is granted. */
  static boolean openAccess(android.content.Context context) {
    try {
      Intent intent = new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      context.startActivity(intent);
      return true;
    } catch (Throwable error) {
      return false;
    }
  }
}
