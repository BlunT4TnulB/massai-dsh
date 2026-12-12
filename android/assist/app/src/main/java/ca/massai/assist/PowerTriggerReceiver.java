package ca.massai.assist;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Charger and battery events that start a macro. Everything is matched locally from the
 * preferences the page wrote; nothing is uploaded and the receiver does nothing unless a trigger
 * the person switched on matches the event.
 */
public class PowerTriggerReceiver extends BroadcastReceiver {
  private static long lastAt = 0;
  private static String lastKey = "";

  @Override public void onReceive(Context context, Intent intent) {
    try {
      if (context == null || intent == null) return;
      String action = intent.getAction();
      String wanted;
      if ("android.intent.action.ACTION_POWER_CONNECTED".equals(action)) wanted = "charging";
      else if ("android.intent.action.ACTION_POWER_DISCONNECTED".equals(action)) wanted = "unplugged";
      else if ("android.intent.action.BATTERY_LOW".equals(action)) wanted = "low";
      else return;
      String raw = context.getSharedPreferences("massai", Context.MODE_PRIVATE).getString("automation_power_triggers", "[]");
      org.json.JSONArray triggers;
      try { triggers = new org.json.JSONArray(raw); } catch (Throwable ignored) { return; }
      long now = System.currentTimeMillis();
      for (int index = 0; index < triggers.length(); index += 1) {
        org.json.JSONObject trigger = triggers.optJSONObject(index);
        if (trigger == null || !trigger.optBoolean("enabled", true)) continue;
        if (!wanted.equals(trigger.optString("value", ""))) continue;
        String name = trigger.optString("name", "macro");
        String key = name + "|" + wanted;
        if (key.equals(lastKey) && now - lastAt < 4000) continue;
        if (!MassaiAutomationService.conditionSatisfied(context, trigger.optJSONObject("condition"))) continue;
        lastKey = key;
        lastAt = now;
        final String macroName = name;
        final String script = trigger.optString("script", "[]");
        try {
          android.widget.Toast.makeText(context, "Massai: " + macroName, android.widget.Toast.LENGTH_SHORT).show();
        } catch (Throwable ignored) { }
        appendRunLog(context, macroName, "power");
        MassaiAutomationService.run(script);
      }
    } catch (Throwable ignored) { }
  }

  private void appendRunLog(Context context, String name, String trigger) {
    try {
      org.json.JSONArray log = new org.json.JSONArray(context.getSharedPreferences("massai", Context.MODE_PRIVATE).getString("automation_run_log", "[]"));
      org.json.JSONObject row = new org.json.JSONObject();
      row.put("name", name);
      row.put("trigger", trigger);
      row.put("at", System.currentTimeMillis());
      row.put("ok", true);
      log.put(row);
      while (log.length() > 20) log.remove(0);
      context.getSharedPreferences("massai", Context.MODE_PRIVATE).edit().putString("automation_run_log", log.toString()).apply();
    } catch (Throwable ignored) { }
  }
}
