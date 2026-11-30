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

  @Override protected void onServiceConnected() {
    instance = this;
  }

  @Override public void onAccessibilityEvent(AccessibilityEvent event) {
    // Deliberately quiet: nothing is observed until a script asks for something.
  }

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

  /** Run a small JSON script: [{"action":"click","text":"Search"},{"action":"wait","ms":800},…] */
  static void run(final String script) {
    final MassaiAutomationService service = instance;
    if (service == null) return;
    service.running = true;
    final JSONArray steps;
    try { steps = new JSONArray(script); } catch (Throwable error) { return; }
    final int[] index = {0};
    final Runnable step = new Runnable() {
      @Override public void run() {
        if (!service.running) return;
        if (index[0] >= steps.length()) { service.running = false; return; }
        JSONObject stepJson = steps.optJSONObject(index[0]++);
        int pause = 600;
        if (stepJson != null) {
          try {
            String action = stepJson.optString("action", "");
            if (action.equals("click")) { service.clickText(stepJson.optString("text", "")); pause = 700; }
            else if (action.equals("type")) { service.typeText(stepJson.optString("text", "")); pause = 500; }
            else if (action.equals("scroll")) { service.scroll(stepJson.optBoolean("down", true)); pause = 600; }
            else if (action.equals("back")) { service.performGlobalAction(GLOBAL_ACTION_BACK); pause = 500; }
            else if (action.equals("home")) { service.performGlobalAction(GLOBAL_ACTION_HOME); pause = 500; }
            else if (action.equals("recents")) { service.performGlobalAction(GLOBAL_ACTION_RECENTS); pause = 500; }
            else if (action.equals("notifications")) { service.performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS); pause = 500; }
            else if (action.equals("wait")) { pause = Math.max(0, Math.min(15000, stepJson.optInt("ms", 500))); }
          } catch (Throwable ignored) { }
        }
        service.handler.postDelayed(this, pause);
      }
    };
    service.handler.post(step);
  }

  private AccessibilityNodeInfo root() {
    try { return getRootInActiveWindow(); } catch (Throwable error) { return null; }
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
