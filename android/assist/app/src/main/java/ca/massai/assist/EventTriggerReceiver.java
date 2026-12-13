package ca.massai.assist;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Life events that can start a macro: boot, unlock, headphones. Everything is matched locally from
 * the preferences the page wrote; nothing is uploaded.
 */
public class EventTriggerReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    try {
      if (context == null || intent == null) return;
      String action = intent.getAction();
      String wanted = "";
      if ("android.intent.action.BOOT_COMPLETED".equals(action)) wanted = "boot";
      else if ("android.intent.action.USER_PRESENT".equals(action)) wanted = "unlock";
      else if ("android.intent.action.HEADSET_PLUG".equals(action)) {
        wanted = intent.getIntExtra("state", 0) == 1 ? "headset-in" : "headset-out";
      } else return;
      String raw = context.getSharedPreferences("massai", Context.MODE_PRIVATE).getString("automation_event_triggers", "[]");
      org.json.JSONArray triggers;
      try { triggers = new org.json.JSONArray(raw); } catch (Throwable ignored) { return; }
      for (int index = 0; index < triggers.length(); index += 1) {
        org.json.JSONObject trigger = triggers.optJSONObject(index);
        if (trigger == null || !trigger.optBoolean("enabled", true)) continue;
        if (!wanted.equals(trigger.optString("value", ""))) continue;
        if (!MassaiAutomationService.conditionSatisfied(context, trigger.optJSONObject("condition"))) continue;
        final String name = trigger.optString("name", "macro");
        final String script = trigger.optString("script", "[]");
        if (!MassaiAutomationService.available()) {
          MassaiAutomationService.queuePending(context, name, script);
          continue;
        }
        try { android.widget.Toast.makeText(context, "Massai: " + name, android.widget.Toast.LENGTH_SHORT).show(); } catch (Throwable ignored) { }
        MassaiAutomationService.logRun(context, name, "event");
        MassaiAutomationService.run(script);
      }
    } catch (Throwable ignored) { }
  }
}
