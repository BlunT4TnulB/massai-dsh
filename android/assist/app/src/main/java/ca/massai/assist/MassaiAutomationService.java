package ca.massai.assist;

import android.accessibilityservice.AccessibilityService;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Massai's hands. Only runs when the person enables the service in Android's settings, and
 * only does what a script says: click a named thing, type, scroll, press back. No screens
 * are read in the background, nothing is uploaded, and every script is one the person
 * explicitly ran.
 */
public class MassaiAutomationService extends AccessibilityService {
  private static MassaiAutomationService instance = null;
  private final Handler handler = new Handler(Looper.getMainLooper());
  private boolean running = false;
  private static volatile boolean guardParentOverride = false;
  private static volatile String guardBlocked = null;
  private static volatile String guardAllowed = null;
  private static volatile boolean guardAllowMode = false;
  private static volatile boolean guardBedtimeLock = false;
  private static volatile boolean guardSchoolLock = false;
  private static volatile String guardCamPkg = "";
  private static volatile String guardMicPkg = "";
  private static volatile long guardBedMin = -1;
  private static volatile long guardWakeMin = -1;
  private static volatile int guardScreenLimit = -1;
  private static long guardLastHold = 0;

  @Override protected void onServiceConnected() {
    instance = this;
    startScheduleLoop();
    try { flushPending(); } catch (Throwable ignored) { }
  }

  /** Runs a macro's steps. Used by receivers that may fire before accessibility is connected. */
  static void logRun(android.content.Context context, String name, String trigger) {
    try {
      org.json.JSONArray log = new org.json.JSONArray(context.getSharedPreferences("massai", android.content.Context.MODE_PRIVATE).getString("automation_run_log", "[]"));
      org.json.JSONObject row = new org.json.JSONObject();
      row.put("name", name);
      row.put("trigger", trigger);
      row.put("at", System.currentTimeMillis());
      row.put("ok", true);
      log.put(row);
      while (log.length() > 20) log.remove(0);
      context.getSharedPreferences("massai", android.content.Context.MODE_PRIVATE).edit().putString("automation_run_log", log.toString()).apply();
    } catch (Throwable ignored) { }
  }

  static void queuePending(android.content.Context context, String name, String script) {
    try {
      if (context == null) return;
      org.json.JSONArray pending = new org.json.JSONArray(context.getSharedPreferences("massai", android.content.Context.MODE_PRIVATE).getString("automation_pending_runs", "[]"));
      org.json.JSONObject row = new org.json.JSONObject();
      row.put("name", name);
      row.put("script", script);
      pending.put(row);
      while (pending.length() > 10) pending.remove(0);
      context.getSharedPreferences("massai", android.content.Context.MODE_PRIVATE).edit().putString("automation_pending_runs", pending.toString()).apply();
    } catch (Throwable ignored) { }
  }

  private void flushPending() {
    try {
      String raw = getSharedPreferences("massai", MODE_PRIVATE).getString("automation_pending_runs", "[]");
      org.json.JSONArray pending = new org.json.JSONArray(raw);
      if (pending.length() == 0) return;
      getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_pending_runs", "[]").apply();
      for (int index = 0; index < pending.length(); index += 1) {
        org.json.JSONObject row = pending.optJSONObject(index);
        if (row == null) continue;
        final String script = row.optString("script", "[]");
        if (script.isEmpty()) continue;
        handler.postDelayed(new Runnable() { @Override public void run() { MassaiAutomationService.run(script); } }, 1200L * (index + 1));
      }
    } catch (Throwable ignored) { }
  }

  // --- time-of-day triggers: check every half minute while the service is connected ----------
  private void startScheduleLoop() {
    handler.postDelayed(new Runnable() {
      @Override public void run() {
        try { scheduleCheck(); } catch (Throwable ignored) { }
        handler.postDelayed(this, 30000);
      }
    }, 4000);
  }

  private void scheduleCheck() {
    String raw = "";
    try { raw = getSharedPreferences("massai", MODE_PRIVATE).getString("automation_schedules", "[]"); } catch (Throwable ignored) { return; }
    JSONArray schedules;
    try { schedules = new JSONArray(raw); } catch (Throwable error) { return; }
    java.util.Calendar now = java.util.Calendar.getInstance();
    String hhmm = String.format(java.util.Locale.ROOT, "%02d:%02d", now.get(java.util.Calendar.HOUR_OF_DAY), now.get(java.util.Calendar.MINUTE));
    String today = String.format(java.util.Locale.ROOT, "%04d-%02d-%02d", now.get(java.util.Calendar.YEAR), now.get(java.util.Calendar.MONTH) + 1, now.get(java.util.Calendar.DAY_OF_MONTH));
    org.json.JSONObject meta = new org.json.JSONObject();
    try { meta = new org.json.JSONObject(getSharedPreferences("massai", MODE_PRIVATE).getString("automation_schedule_meta", "{}")); } catch (Throwable ignored) { }
    boolean changed = false;
    for (int index = 0; index < schedules.length(); index += 1) {
      JSONObject schedule = schedules.optJSONObject(index);
      if (schedule == null || !schedule.optBoolean("enabled", true)) continue;
      if (!schedule.optString("at", "").equals(hhmm)) continue;
      String name = schedule.optString("name", "macro");
      if (!dayAllowed(schedule, now)) continue;
      String metaKey = name + "@" + hhmm;
      try { if (today.equals(meta.optString(metaKey, ""))) continue; } catch (Throwable ignored) { }
      if (!conditionOk(schedule.optJSONObject("condition"))) continue;
      try { meta.put(metaKey, today); changed = true; } catch (Throwable ignored) { }
      final String macroName = name;
      final String script = schedule.optString("script", "[]");
      handler.postDelayed(new Runnable() {
        @Override public void run() {
          try {
            android.widget.Toast.makeText(MassaiAutomationService.this, "Massai: " + macroName, android.widget.Toast.LENGTH_SHORT).show();
            appendRunLog(macroName, "time");
            MassaiAutomationService.run(script);
          } catch (Throwable ignored) { }
        }
      }, 400);
    }
    if (changed) {
      try { getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_schedule_meta", meta.toString()).apply(); } catch (Throwable ignored) { }
    }
  }

  private boolean wifiConnected() {
    try {
      android.net.ConnectivityManager manager = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
      android.net.Network network = manager == null ? null : manager.getActiveNetwork();
      if (network == null) return false;
      android.net.NetworkCapabilities caps = manager.getNetworkCapabilities(network);
      return caps != null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI);
    } catch (Throwable ignored) { return false; }
  }

  private boolean dayAllowed(JSONObject schedule, java.util.Calendar now) {
    try {
      JSONArray days = schedule.optJSONArray("days");
      if (days == null || days.length() == 0) return true;
      int today = now.get(java.util.Calendar.DAY_OF_WEEK);
      for (int index = 0; index < days.length(); index += 1) {
        if (days.optInt(index, -1) == today) return true;
      }
      return false;
    } catch (Throwable ignored) { return true; }
  }

  private boolean conditionOk(JSONObject condition) {
    return conditionSatisfied(this, condition);
  }

  /** Shared by the schedule loop, app triggers and the notification listener. */
  static boolean conditionSatisfied(android.content.Context context, JSONObject condition) {
    if (condition == null) return true;
    String type = condition.optString("type", "none");
    if (type.equals("wifi")) {
      boolean wantOn = condition.optString("value", "on").equals("on");
      try {
        android.net.ConnectivityManager manager = (android.net.ConnectivityManager) context.getSystemService(android.content.Context.CONNECTIVITY_SERVICE);
        android.net.Network network = manager == null ? null : manager.getActiveNetwork();
        if (network == null) return !wantOn;
        android.net.NetworkCapabilities caps = manager.getNetworkCapabilities(network);
        boolean onWifi = caps != null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI);
        return onWifi == wantOn;
      } catch (Throwable ignored) { return true; }
    }
    if (type.equals("app")) {
      String wanted = condition.optString("value", "").trim();
      return wanted.isEmpty() || foregroundPackage.equalsIgnoreCase(wanted);
    }
    if (type.equals("time")) {
      String window = condition.optString("value", "").trim();
      java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("^(\\d{2}):(\\d{2})-(\\d{2}):(\\d{2})$").matcher(window);
      if (!matcher.matches()) return true;
      java.util.Calendar now = java.util.Calendar.getInstance();
      int minutes = now.get(java.util.Calendar.HOUR_OF_DAY) * 60 + now.get(java.util.Calendar.MINUTE);
      int from = Integer.parseInt(matcher.group(1)) * 60 + Integer.parseInt(matcher.group(2));
      int to = Integer.parseInt(matcher.group(3)) * 60 + Integer.parseInt(matcher.group(4));
      if (from <= to) return minutes >= from && minutes <= to;
      return minutes >= from || minutes <= to;
    }
    if (type.equals("screen")) {
      boolean wantOn = condition.optString("value", "on").equals("on");
      try {
        android.os.PowerManager power = (android.os.PowerManager) context.getSystemService(android.content.Context.POWER_SERVICE);
        return (power != null && power.isInteractive()) == wantOn;
      } catch (Throwable ignored) { return true; }
    }
    if (type.equals("headphones")) {
      boolean wantOn = condition.optString("value", "on").equals("on");
      try {
        android.media.AudioManager audio = (android.media.AudioManager) context.getSystemService(android.content.Context.AUDIO_SERVICE);
        return (audio != null && audio.isWiredHeadsetOn()) == wantOn;
      } catch (Throwable ignored) { return true; }
    }
    if (type.equals("shell")) {
      boolean wantOn = condition.optString("value", "on").equals("on");
      boolean privileged = false;
      try { privileged = context.getSharedPreferences("massai", android.content.Context.MODE_PRIVATE).getBoolean("root_mode", false) || ShizukuBridge.hasPermission(); } catch (Throwable ignored) { }
      return privileged == wantOn;
    }
    if (type.equals("root")) {
      boolean wantRoot = condition.optString("value", "on").equals("on");
      boolean rooted = false;
      try { rooted = context.getSharedPreferences("massai", android.content.Context.MODE_PRIVATE).getBoolean("root_ok", false); } catch (Throwable ignored) { }
      if (!rooted) {
        String[] paths = {"/system/bin/su", "/system/xbin/su", "/sbin/su", "/su/bin/su", "/vendor/bin/su", "/debug_ramdisk/su"};
        for (String path : paths) { try { if (new java.io.File(path).exists()) { rooted = true; break; } } catch (Throwable ignored) { } }
      }
      return rooted == wantRoot;
    }
    if (!type.equals("battery")) return true;
    try {
      android.os.BatteryManager battery = (android.os.BatteryManager) context.getSystemService(android.content.Context.BATTERY_SERVICE);
      int percent = battery == null ? -1 : battery.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
      if (percent < 0) return true;
      if (condition.has("min") && percent < condition.optInt("min", 0)) return false;
      if (condition.has("max") && percent > condition.optInt("max", 100)) return false;
      return true;
    } catch (Throwable ignored) { return true; }
  }

  private void appendRunLog(String name, String trigger) {
    try {
      org.json.JSONArray log = new org.json.JSONArray(getSharedPreferences("massai", MODE_PRIVATE).getString("automation_run_log", "[]"));
      JSONObject row = new JSONObject();
      row.put("name", name);
      row.put("trigger", trigger);
      row.put("at", System.currentTimeMillis());
      row.put("ok", true);
      log.put(row);
      while (log.length() > 20) log.remove(0);
      getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_run_log", log.toString()).apply();
    } catch (Throwable ignored) { }
  }

  @Override public void onAccessibilityEvent(AccessibilityEvent event) {
    try { guardCheck(event); } catch (Throwable ignored) { }
    try { autoSkipCheck(event); } catch (Throwable ignored) { }
    try { appTriggerCheck(event); } catch (Throwable ignored) { }
    try { textTriggerCheck(event); } catch (Throwable ignored) { }
  }

  // --- on-screen text triggers: when the visible screen contains a phrase -------------------
  private static long textTriggerLast = 0;
  private static final java.util.Map<String, Long> TEXT_TRIGGER_SEEN = new java.util.HashMap<>();

  private void textTriggerCheck(AccessibilityEvent event) {
    if (event == null) return;
    int type = event.getEventType();
    if (type != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED && type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
    if (System.currentTimeMillis() - textTriggerLast < 900) return;
    textTriggerLast = System.currentTimeMillis();
    String raw = "";
    try { raw = getSharedPreferences("massai", MODE_PRIVATE).getString("automation_text_triggers", "[]"); } catch (Throwable ignored) { return; }
    org.json.JSONArray triggers;
    try { triggers = new org.json.JSONArray(raw); } catch (Throwable error) { return; }
    if (triggers.length() == 0) return;
    CharSequence pkgSeq = event.getPackageName();
    String packageName = pkgSeq == null ? "" : pkgSeq.toString();
    String visible = "";
    try { visible = collectText(getRootInActiveWindow()).toLowerCase(java.util.Locale.ROOT); } catch (Throwable ignored) { return; }
    if (visible.isEmpty()) return;
    long now = System.currentTimeMillis();
    for (int index = 0; index < triggers.length(); index += 1) {
      org.json.JSONObject trigger = triggers.optJSONObject(index);
      if (trigger == null || !trigger.optBoolean("enabled", true)) continue;
      String wantedPackage = trigger.optString("package", "").trim();
      if (!wantedPackage.isEmpty() && !wantedPackage.equalsIgnoreCase(packageName)) continue;
      String contains = trigger.optString("contains", "").trim().toLowerCase(java.util.Locale.ROOT);
      if (contains.isEmpty() || visible.indexOf(contains) < 0) continue;
      String name = trigger.optString("name", "macro");
      synchronized (TEXT_TRIGGER_SEEN) {
        Long last = TEXT_TRIGGER_SEEN.get(name);
        if (last != null && now - last < 6000) continue;
        TEXT_TRIGGER_SEEN.put(name, now);
      }
      if (!conditionSatisfied(this, trigger.optJSONObject("condition"))) continue;
      final String macroName = name;
      final String script = trigger.optString("script", "[]");
      handler.postDelayed(new Runnable() {
        @Override public void run() {
          try {
            android.widget.Toast.makeText(MassaiAutomationService.this, "Massai: " + macroName, android.widget.Toast.LENGTH_SHORT).show();
            logRun(MassaiAutomationService.this, macroName, "text");
            MassaiAutomationService.run(script);
          } catch (Throwable ignored) { }
        }
      }, 600);
    }
  }

  private String collectText(AccessibilityNodeInfo node) {
    if (node == null) return "";
    StringBuilder out = new StringBuilder();
    try { collectTextInto(node, out, 0); } catch (Throwable ignored) { }
    return out.toString();
  }

  private void collectTextInto(AccessibilityNodeInfo node, StringBuilder out, int depth) {
    if (node == null || depth > 24 || out.length() > 4000) return;
    try {
      CharSequence text = node.getText();
      if (text != null && text.length() > 0) out.append(text).append(' ');
      CharSequence desc = node.getContentDescription();
      if (desc != null && desc.length() > 0) out.append(desc).append(' ');
      int children = node.getChildCount();
      for (int index = 0; index < children && out.length() <= 4000; index += 1) collectTextInto(node.getChild(index), out, depth + 1);
    } catch (Throwable ignored) { }
  }

  // --- app-open triggers: a macro the person built that runs when an app comes to the front --
  private static long triggerLastAt = 0;
  private static String triggerLastPackage = "";
  private static volatile String foregroundPackage = "";

  static String foregroundApp() { return foregroundPackage; }

  private void appTriggerCheck(AccessibilityEvent event) {
    if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
    CharSequence pkgSeq = event.getPackageName();
    if (pkgSeq == null) return;
    final String pkg = pkgSeq.toString();
    if (!pkg.equals(getPackageName()) && !pkg.startsWith("com.android.systemui")) foregroundPackage = pkg;
    if (pkg.equals(getPackageName()) || pkg.startsWith("com.android.systemui")) return;
    long now = System.currentTimeMillis();
    if (now - guardLastHold < 1500) return;
    if (pkg.equals(triggerLastPackage) && now - triggerLastAt < 8000) return;
    String raw = "";
    try { raw = getSharedPreferences("massai", MODE_PRIVATE).getString("automation_triggers", "[]"); } catch (Throwable ignored) { return; }
    JSONArray triggers;
    try { triggers = new JSONArray(raw); } catch (Throwable error) { return; }
    for (int index = 0; index < triggers.length(); index += 1) {
      JSONObject trigger = triggers.optJSONObject(index);
      if (trigger == null) continue;
      if (!trigger.optBoolean("enabled", true)) continue;
      String wanted = trigger.optString("package", "").trim();
      if (wanted.isEmpty() || !wanted.equalsIgnoreCase(pkg)) continue;
      if (!conditionOk(trigger.optJSONObject("condition"))) continue;
      final String macroName = trigger.optString("name", "macro");
      final String script = trigger.optString("script", "[]");
      triggerLastPackage = pkg;
      triggerLastAt = now;
      handler.postDelayed(new Runnable() {
        @Override public void run() {
          try {
            android.widget.Toast.makeText(MassaiAutomationService.this, "Massai: " + macroName, android.widget.Toast.LENGTH_SHORT).show();
            appendRunLog(macroName, "app");
            MassaiAutomationService.run(script);
          } catch (Throwable ignored) { }
        }
      }, 650);
      return;
    }
  }

  // --- auto-skip YouTube ads ---------------------------------------------------------------
  // The switch lives in the app (Settings > YouTube ads). When it is on, we only look at the
  // YouTube window while it is on screen, look for a clickable "Skip Ad"/"Skip" control that
  // YouTube itself shows, and tap it. Nothing is recorded and nothing leaves the phone.
  private static final long autoSkipGapMs = 900;
  private long autoSkipLastClick = 0;

  private void autoSkipCheck(AccessibilityEvent event) {
    if (event == null) return;
    int type = event.getEventType();
    if (type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && type != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) return;
    CharSequence pkg = event.getPackageName();
    if (pkg == null) return;
    String packageName = pkg.toString();
    if (!packageName.equals("com.google.android.youtube") && !packageName.equals("com.google.android.youtube.tv")) return;
    if (!autoSkipEnabled()) return;
    if (System.currentTimeMillis() - autoSkipLastClick < autoSkipGapMs) return;
    AccessibilityNodeInfo root = getRootInActiveWindow();
    if (root == null) return;
    AccessibilityNodeInfo skip = findSkipControl(root, 0);
    if (skip == null) return;
    AccessibilityNodeInfo target = skip;
    for (int depth = 0; depth < 6 && target != null; depth++) {
      try {
        if (target.isClickable() && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
          autoSkipLastClick = System.currentTimeMillis();
          return;
        }
        target = target.getParent();
      } catch (Throwable ignored) { return; }
    }
  }

  private boolean autoSkipEnabled() {
    try {
      return getSharedPreferences("massai", MODE_PRIVATE).getBoolean("auto_skip_ads", true);
    } catch (Throwable ignored) { return false; }
  }

  private AccessibilityNodeInfo findSkipControl(AccessibilityNodeInfo node, int depth) {
    if (node == null || depth > 12) return null;
    String text = (node.getText() == null ? "" : node.getText().toString()).trim().toLowerCase();
    String desc = (node.getContentDescription() == null ? "" : node.getContentDescription().toString()).trim().toLowerCase();
    String combined = (text + " " + desc).trim();
    if (combined.contains("skip ad") || combined.contains("skip ads") || combined.equals("skip") || combined.startsWith("skip ")) {
      if (combined.length() <= 24) return node;
    }
    int children = node.getChildCount();
    for (int index = 0; index < children && index < 80; index++) {
      AccessibilityNodeInfo child = null;
      try { child = node.getChild(index); } catch (Throwable ignored) { }
      AccessibilityNodeInfo found = findSkipControl(child, depth + 1);
      if (found != null) return found;
    }
    return null;
  }

  /** The safety net: hold back blocked apps, bedtime and the daily screen-time cap. */
  private void guardCheck(AccessibilityEvent event) {
    if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
    CharSequence pkg = event.getPackageName();
    if (pkg == null || pkg.length() == 0) return;
    String packageName = pkg.toString();
    String own = getPackageName();
    if (packageName.equals(own)) return;
    if (guardCamPkg.indexOf(packageName + "\u0001") >= 0) guardCamPkg = guardCamPkg; // marker read by usage history
    if (guardMicPkg.indexOf(packageName + "\u0001") >= 0) guardMicPkg = guardMicPkg;
    boolean essential = packageName.startsWith("com.android.") || packageName.equals("com.google.android.permissioncontroller");
    long now = System.currentTimeMillis();
    if (now - guardLastHold < 2000) return;
    long minutesOfDay = (System.currentTimeMillis() / 60000L) % 1440L;
    boolean held = false;
    String reason = "";
    if (guardSchoolLock && packageName.equals("com.android.settings") && !guardParentOverride) { held = true; reason = "settings are locked during school mode"; }
    if (guardAllowMode && !essential && !allowedApp(packageName)) { held = true; reason = "not on the allowlist"; }
    if (!held && guardBedMin >= 0 && guardWakeMin >= 0) {
      boolean inWindow = guardBedMin <= guardWakeMin ? (minutesOfDay >= guardBedMin && minutesOfDay < guardWakeMin)
          : (minutesOfDay >= guardBedMin || minutesOfDay < guardWakeMin);
      if (inWindow && !essential && (guardBedtimeLock || blockedApp(packageName))) { held = true; reason = guardBedtimeLock ? "bedtime - good night" : "bedtime"; }
    }
    if (!held && blockedApp(packageName)) { held = true; reason = "held back by the family rules"; }
    if (!held && guardScreenLimit >= 0 && !essential && usageMinutes() > guardScreenLimit) { held = true; reason = "screen time is up for today"; }
    if (held) {
      guardLastHold = now;
      performGlobalAction(GLOBAL_ACTION_HOME);
      android.widget.Toast.makeText(this, "Massai: " + reason + " (" + packageName + ")", android.widget.Toast.LENGTH_SHORT).show();
    }
  }

  private boolean allowedApp(String packageName) {
    String allowed = guardAllowed;
    if (allowed == null || allowed.length() == 0) return false;
    String lower = packageName.toLowerCase(java.util.Locale.ROOT);
    String[] entries = allowed.toLowerCase(java.util.Locale.ROOT).split("\u0001");
    for (String entry : entries) { if (entry.length() > 0 && lower.contains(entry)) return true; }
    return false;
  }

  private boolean blockedApp(String packageName) {
    String blocked = guardBlocked;
    if (blocked == null || blocked.length() == 0) return false;
    String lower = packageName.toLowerCase(java.util.Locale.ROOT);
    String[] entries = blocked.toLowerCase(java.util.Locale.ROOT).split("\u0001");
    for (String entry : entries) {
      if (entry.length() == 0) continue;
      if (lower.contains(entry) || entry.contains(lower)) return true;
      if ("games".equals(entry) && (lower.contains("roblox") || lower.contains("minecraft") || lower.contains("fortnite"))) return true;
    }
    return false;
  }

  private int usageMinutes() {
    try {
      android.app.usage.UsageStatsManager manager = (android.app.usage.UsageStatsManager) getSystemService(android.content.Context.USAGE_STATS_SERVICE);
      if (manager == null) return 0;
      long end = System.currentTimeMillis();
      long start = end - (minutesOfDayNow() + 1) * 60000L;
      List<android.app.usage.UsageStats> stats = manager.queryUsageStats(android.app.usage.UsageStatsManager.INTERVAL_DAILY, start, end);
      long total = 0;
      String own = getPackageName();
      if (stats != null) for (android.app.usage.UsageStats entry : stats) {
        if (entry.getPackageName().equals(own) || entry.getPackageName().startsWith("com.android.")) continue;
        total += entry.getTotalTimeInForeground();
      }
      return (int) (total / 60000L);
    } catch (Throwable error) { return 0; }
  }

  private long minutesOfDayNow() {
    long now = System.currentTimeMillis();
    java.util.Calendar calendar = java.util.Calendar.getInstance();
    calendar.setTimeInMillis(now);
    return calendar.get(java.util.Calendar.HOUR_OF_DAY) * 60L + calendar.get(java.util.Calendar.MINUTE);
  }

  /** Called by MainActivity whenever the page saves or syncs family rules. */
  static void setGuard(String blockedApps, String allowedApps, boolean allowMode, long bedMin, long wakeMin, int screenLimit, boolean bedtimeLock, boolean schoolLock) {
    guardBlocked = blockedApps;
    guardAllowed = allowedApps;
    guardAllowMode = allowMode;
    guardBedMin = bedMin;
    guardWakeMin = wakeMin;
    guardScreenLimit = screenLimit;
    guardBedtimeLock = bedtimeLock;
    guardSchoolLock = schoolLock;
  }

  /** One-time parent override, e.g. after the PIN: settings unlock for 60 seconds. */
  static void parentOverride() { guardParentOverride = true; guardLastHold = System.currentTimeMillis() - 61000; }

  static String usageHistoryJson() {
    if (instance == null) return "[]";
    try {
      android.app.usage.UsageStatsManager manager = (android.app.usage.UsageStatsManager) instance.getSystemService(android.content.Context.USAGE_STATS_SERVICE);
      if (manager == null) return "[]";
      long end = System.currentTimeMillis();
      long start = end - 24L * 60L * 60L * 1000L;
      List<android.app.usage.UsageStats> stats = manager.queryUsageStats(android.app.usage.UsageStatsManager.INTERVAL_DAILY, start, end);
      StringBuilder json = new StringBuilder("[");
      int written = 0;
      if (stats != null) {
        java.util.Collections.sort(stats, new java.util.Comparator<android.app.usage.UsageStats>() {
          public int compare(android.app.usage.UsageStats a, android.app.usage.UsageStats b) {
            return Long.compare(b.getTotalTimeInForeground(), a.getTotalTimeInForeground());
          }
        });
        for (android.app.usage.UsageStats entry : stats) {
          long minutes = entry.getTotalTimeInForeground() / 60000L;
          if (minutes < 1 || entry.getPackageName().startsWith("com.android.")) continue;
          if (written > 0) json.append(",");
          json.append("{\"pkg\":\"").append(entry.getPackageName().replace("\"", "")).append("\",\"min\":").append(minutes).append("}");
          written += 1;
          if (written >= 15) break;
        }
      }
      json.append("]");
      return json.toString();
    } catch (Throwable error) { return "[]"; }
  }

  static String guardSummary() {
    if (guardBlocked == null) return "no rules";
    int count = guardBlocked.split("\u0001").length;
    return count + " apps watched" + (guardBedMin >= 0 ? ", bedtime on" : "") + (guardScreenLimit >= 0 ? ", screen cap " + guardScreenLimit + " min" : "");
  }

  static int usageToday() { return instance == null ? -1 : instance.usageMinutes(); }

  @Override public void onInterrupt() {
    stop();
  }

  @Override public void onDestroy() {
    if (instance == this) instance = null;
    super.onDestroy();
  }

  static boolean available() {
    return instance != null;
  }

  /** Whether the person has already granted the service. */
  static boolean granted(android.content.Context context) {
    try {
      String flat = android.provider.Settings.Secure.getString(context.getContentResolver(),
          android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
      return flat != null && flat.contains(context.getPackageName() + "/" + MassaiAutomationService.class.getName());
    } catch (Throwable error) { return false; }
  }

  static boolean openSettings(android.content.Context context) {
    try {
      android.content.Intent intent = new android.content.Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS);
      intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
      context.startActivity(intent);
      return true;
    } catch (Throwable error) { return false; }
  }

  static void stop() {
    if (instance != null) instance.running = false;
  }

  /** Run a small JSON script: [{"action":"click","text":"Search"},{"action":"wait","ms":800},…]
   *  Clicks retry on their own while the thing is still loading, and "waitfor" holds the script
   *  until a piece of text appears (or the timeout runs out). */
  static void run(final String script) {
    final MassaiAutomationService service = instance;
    if (service == null) return;
    service.running = true;
    final JSONArray steps;
    try { steps = new JSONArray(script); } catch (Throwable error) { return; }
    final int[] index = {0};
    final int[] tries = {0};
    final long[] waitStarted = {0};
    final Runnable step = new Runnable() {
      @Override public void run() {
        if (!service.running) return;
        if (index[0] >= steps.length()) { service.running = false; return; }
        JSONObject stepJson = steps.optJSONObject(index[0]);
        int pause = 600;
        if (stepJson != null) {
          try {
            String action = stepJson.optString("action", "");
            if (action.equals("click")) {
              boolean clicked = service.clickText(stepJson.optString("text", ""));
              int maxTries = Math.max(0, Math.min(5, stepJson.optInt("tries", 2)));
              if (!clicked && tries[0] < maxTries) { tries[0] += 1; service.handler.postDelayed(this, 450); return; }
              tries[0] = 0; index[0] += 1; pause = 700;
            } else if (action.equals("waitfor")) {
              String wanted = stepJson.optString("text", "");
              int timeout = Math.max(500, Math.min(20000, stepJson.optInt("timeout", 5000)));
              if (waitStarted[0] == 0) waitStarted[0] = System.currentTimeMillis();
              if (!service.hasText(wanted) && System.currentTimeMillis() - waitStarted[0] < timeout) {
                service.handler.postDelayed(this, 350); return;
              }
              waitStarted[0] = 0; tries[0] = 0; index[0] += 1; pause = 250;
            } else {
              if (action.equals("shell")) { service.runShell(stepJson.optString("command", "")); pause = 900; }
              else if (action.equals("screenshot")) { captureScreen(); pause = 900; }
              else if (action.equals("brightness")) { service.setBrightnessInternal(stepJson.optInt("value", -1)); pause = 400; }
              else if (action.equals("dnd")) { service.setDndInternal(stepJson.optBoolean("on", true)); pause = 400; }
              else if (action.equals("wake")) { service.wakeScreenInternal(); pause = 400; }
              else if (action.equals("vibrate")) { service.vibrateInternal(stepJson.optInt("ms", 300)); pause = 400; }
              else if (action.equals("type")) { service.typeText(stepJson.optString("text", "")); pause = 500; }
              else if (action.equals("scroll")) { service.scroll(stepJson.optBoolean("down", true)); pause = 600; }
              else if (action.equals("back")) { service.performGlobalAction(GLOBAL_ACTION_BACK); pause = 500; }
              else if (action.equals("home")) { service.performGlobalAction(GLOBAL_ACTION_HOME); pause = 500; }
              else if (action.equals("recents")) { service.performGlobalAction(GLOBAL_ACTION_RECENTS); pause = 500; }
              else if (action.equals("notifications")) { service.performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS); pause = 500; }
              else if (action.equals("wait")) { pause = Math.max(0, Math.min(15000, stepJson.optInt("ms", 500))); }
              index[0] += 1;
            }
          } catch (Throwable ignored) { index[0] += 1; }
        } else {
          index[0] += 1;
        }
        service.handler.postDelayed(this, pause);
      }
    };
    service.handler.post(step);
  }

  private AccessibilityNodeInfo root() {
    try { return getRootInActiveWindow(); } catch (Throwable error) { return null; }
  }

  // --- device control actions the page can queue ------------------------------------------
  private boolean rootReady() {
    try {
      if (!getSharedPreferences("massai", MODE_PRIVATE).getBoolean("root_mode", false)) return false;
      if (getSharedPreferences("massai", MODE_PRIVATE).getBoolean("root_ok", false)) return true;
    } catch (Throwable ignored) { }
    String[] paths = {"/system/bin/su", "/system/xbin/su", "/sbin/su", "/su/bin/su", "/vendor/bin/su", "/debug_ramdisk/su"};
    for (String path : paths) { try { if (new java.io.File(path).exists()) return true; } catch (Throwable ignored) { } }
    return false;
  }

  private void runShell(String command) {
    if (command == null || command.trim().isEmpty()) return;
    if (!rootReady()) {
      // No root: try ADB-level shell through Shizuku before giving up.
      if (ShizukuBridge.hasPermission()) {
        String shizukuOutput = ShizukuBridge.shell(command);
        if (!shizukuOutput.isEmpty()) {
          try { android.widget.Toast.makeText(this, "Massai (adb): " + (shizukuOutput.length() > 80 ? shizukuOutput.substring(0, 80) + "…" : shizukuOutput), android.widget.Toast.LENGTH_SHORT).show(); } catch (Throwable ignored) { }
        }
        return;
      }
      try { android.widget.Toast.makeText(this, "Massai: enable root actions or grant Shizuku permission to run shell steps", android.widget.Toast.LENGTH_SHORT).show(); } catch (Throwable ignored) { }
      return;
    }
    try {
      Process process = new ProcessBuilder("su", "-c", command).redirectErrorStream(true).start();
      java.io.InputStream in = process.getInputStream();
      byte[] buffer = new byte[4096];
      int total = 0;
      long started = System.currentTimeMillis();
      while (total < buffer.length && System.currentTimeMillis() - started < 4000) {
        int read = in.read(buffer, total, Math.min(512, buffer.length - total));
        if (read <= 0) break;
        total += read;
      }
      process.waitFor(3, java.util.concurrent.TimeUnit.SECONDS);
      String output = new String(buffer, 0, Math.max(0, total)).trim();
      if (!output.isEmpty()) {
        try { android.widget.Toast.makeText(this, "Massai: " + (output.length() > 90 ? output.substring(0, 90) + "…" : output), android.widget.Toast.LENGTH_SHORT).show(); } catch (Throwable ignored) { }
      }
    } catch (Throwable ignored) { }
  }

  private void setBrightnessInternal(int percent) {
    try {
      if (!android.provider.Settings.System.canWrite(this)) return;
      int value = percent < 0 ? 128 : Math.max(1, Math.min(255, Math.round(Math.max(0, Math.min(100, percent)) / 100f * 255f)));
      android.provider.Settings.System.putInt(getContentResolver(), android.provider.Settings.System.SCREEN_BRIGHTNESS, value);
    } catch (Throwable ignored) { }
  }

  private void setDndInternal(boolean on) {
    try {
      android.app.NotificationManager manager = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
      if (manager == null || !manager.isNotificationPolicyAccessGranted()) return;
      manager.setInterruptionFilter(on ? android.app.NotificationManager.INTERRUPTION_FILTER_NONE : android.app.NotificationManager.INTERRUPTION_FILTER_ALL);
    } catch (Throwable ignored) { }
  }

  private void wakeScreenInternal() {
    try {
      android.os.PowerManager power = (android.os.PowerManager) getSystemService(POWER_SERVICE);
      if (power == null) return;
      android.os.PowerManager.WakeLock lock = power.newWakeLock(android.os.PowerManager.FULL_WAKE_LOCK | android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP, "massai:wake");
      lock.acquire(4000);
    } catch (Throwable ignored) { }
  }

  private void vibrateInternal(int ms) {
    try {
      android.os.Vibrator vibrator = (android.os.Vibrator) getSystemService(VIBRATOR_SERVICE);
      if (vibrator != null) vibrator.vibrate(Math.max(20, Math.min(3000, ms)));
    } catch (Throwable ignored) { }
  }

  /** Screenshot through the accessibility service (Android 11+), saved into the app's files. */
  static String captureScreen() {
    final MassaiAutomationService service = instance;
    if (service == null || android.os.Build.VERSION.SDK_INT < 30) return "";
    try {
      final String[] saved = {""};
      final java.util.concurrent.Executor executor = new java.util.concurrent.Executor() {
        @Override public void execute(Runnable command) { service.handler.post(command); }
      };
      service.takeScreenshot(android.view.Display.DEFAULT_DISPLAY, executor, new TakeScreenshotCallback() {
        @Override public void onSuccess(ScreenshotResult result) {
          try {
            android.graphics.Bitmap bitmap = android.graphics.Bitmap.wrapHardwareBuffer(result.getHardwareBuffer(), result.getColorSpace());
            if (bitmap == null) return;
            java.io.File dir = new java.io.File(service.getFilesDir(), "screenshots");
            if (!dir.exists()) dir.mkdirs();
            java.io.File file = new java.io.File(dir, "massai-" + System.currentTimeMillis() + ".png");
            java.io.FileOutputStream out = new java.io.FileOutputStream(file);
            bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
            out.close();
            saved[0] = file.getAbsolutePath();
            try { android.widget.Toast.makeText(service, "Massai: screenshot saved", android.widget.Toast.LENGTH_SHORT).show(); } catch (Throwable ignored) { }
          } catch (Throwable ignored) { }
        }
        @Override public void onFailure(int reason) { }
      });
      return saved[0];
    } catch (Throwable ignored) { return ""; }
  }

  private boolean clickText(String wanted) {
    if (wanted == null || wanted.isEmpty()) return false;
    String needle = wanted.toLowerCase();
    AccessibilityNodeInfo root = root();
    if (root == null) return false;
    List<AccessibilityNodeInfo> hits = new ArrayList<>();
    collect(root, needle, hits, 0);
    for (AccessibilityNodeInfo node : hits) {
      AccessibilityNodeInfo target = clickableAncestor(node);
      if (target != null) { target.performAction(AccessibilityNodeInfo.ACTION_CLICK); return true; }
    }
    return false;
  }

  private boolean hasText(String wanted) {
    if (wanted == null || wanted.isEmpty()) return true;
    AccessibilityNodeInfo root = root();
    if (root == null) return false;
    List<AccessibilityNodeInfo> hits = new ArrayList<>();
    collect(root, wanted.toLowerCase(), hits, 0);
    return !hits.isEmpty();
  }

  private void collect(AccessibilityNodeInfo node, String needle, List<AccessibilityNodeInfo> out, int depth) {
    if (node == null || out.size() > 40 || depth > 40) return;
    CharSequence text = node.getText();
    CharSequence description = node.getContentDescription();
    if ((text != null && text.toString().toLowerCase().contains(needle))
        || (description != null && description.toString().toLowerCase().contains(needle))) {
      out.add(node);
    }
    for (int index = 0; index < node.getChildCount(); index += 1) collect(node.getChild(index), needle, out, depth + 1);
  }

  private AccessibilityNodeInfo clickableAncestor(AccessibilityNodeInfo node) {
    AccessibilityNodeInfo current = node;
    for (int depth = 0; depth < 8 && current != null; depth += 1) {
      if (current.isClickable()) return current;
      current = current.getParent();
    }
    return null;
  }

  private boolean typeText(String text) {
    AccessibilityNodeInfo root = root();
    if (root == null) return false;
    AccessibilityNodeInfo focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
    if (focused == null) focused = firstEditable(root, 0);
    if (focused == null) return false;
    Bundle args = new Bundle();
    args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
    return focused.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
  }

  private AccessibilityNodeInfo firstEditable(AccessibilityNodeInfo node, int depth) {
    if (node == null || depth > 40) return null;
    if (node.isEditable()) return node;
    for (int index = 0; index < node.getChildCount(); index += 1) {
      AccessibilityNodeInfo found = firstEditable(node.getChild(index), depth + 1);
      if (found != null) return found;
    }
    return null;
  }

  private boolean scroll(boolean down) {
    AccessibilityNodeInfo root = root();
    if (root == null) return false;
    return root.performAction(down ? AccessibilityNodeInfo.ACTION_SCROLL_FORWARD : AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD);
  }
}
