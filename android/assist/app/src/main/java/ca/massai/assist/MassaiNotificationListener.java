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
      checkAutomationTriggers(posted, title, text);
    } catch (Throwable error) {
      Log.w("MassaiNotifications", "could not read a notification", error);
    }
  }

  // --- notification triggers: a macro that runs when a matching notification arrives -----------
  private static final java.util.Map<String, Long> TRIGGER_LAST = new java.util.HashMap<>();

  private void checkAutomationTriggers(StatusBarNotification posted, String title, String text) {
    String raw = "";
    try { raw = getSharedPreferences("massai", MODE_PRIVATE).getString("automation_notify_triggers", "[]"); } catch (Throwable ignored) { return; }
    org.json.JSONArray triggers;
    try { triggers = new org.json.JSONArray(raw); } catch (Throwable error) { return; }
    if (triggers.length() == 0) return;
    long now = System.currentTimeMillis();
    String packageName = posted.getPackageName();
    final String haystack = (title + " " + text).toLowerCase(java.util.Locale.ROOT);
    for (int index = 0; index < triggers.length(); index += 1) {
      org.json.JSONObject trigger = triggers.optJSONObject(index);
      if (trigger == null || !trigger.optBoolean("enabled", true)) continue;
      String wantedPackage = trigger.optString("package", "").trim();
      if (!wantedPackage.isEmpty() && !wantedPackage.equalsIgnoreCase(packageName)) continue;
      String contains = trigger.optString("contains", "").trim().toLowerCase(java.util.Locale.ROOT);
      if (!contains.isEmpty() && haystack.indexOf(contains) < 0) continue;
      String name = trigger.optString("name", "macro");
      if (!MassaiAutomationService.conditionSatisfied(this, trigger.optJSONObject("condition"))) continue;
      synchronized (TRIGGER_LAST) {
        Long last = TRIGGER_LAST.get(name);
        if (last != null && now - last < 3000) continue;
        TRIGGER_LAST.put(name, now);
      }
      final String macroName = name;
      final String script = trigger.optString("script", "[]");
      new android.os.Handler(getMainLooper()).postDelayed(new Runnable() {
        @Override public void run() {
          try {
            android.widget.Toast.makeText(MassaiNotificationListener.this, "Massai: " + macroName, android.widget.Toast.LENGTH_SHORT).show();
            appendRunLog(macroName, "notification");
            MassaiAutomationService.run(script);
          } catch (Throwable ignored) { }
        }
      }, 500);
    }
  }

  private void appendRunLog(String name, String trigger) {
    try {
      org.json.JSONArray log = new org.json.JSONArray(getSharedPreferences("massai", MODE_PRIVATE).getString("automation_run_log", "[]"));
      org.json.JSONObject row = new org.json.JSONObject();
      row.put("name", name);
      row.put("trigger", trigger);
      row.put("at", System.currentTimeMillis());
      row.put("ok", true);
      log.put(row);
      while (log.length() > 20) log.remove(0);
      getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_run_log", log.toString()).apply();
    } catch (Throwable ignored) { }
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
