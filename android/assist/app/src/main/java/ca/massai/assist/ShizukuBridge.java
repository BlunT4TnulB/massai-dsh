package ca.massai.assist;

import android.content.pm.PackageManager;

/**
 * ADB-level shell through Shizuku: the app asks Shizuku for permission once, and from then on shell
 * steps can run with ADB privileges without root. Everything is opt-in and never used unless a
 * macro asks for a shell command.
 */
public final class ShizukuBridge {
  static final int REQUEST_CODE = 4201;

  static boolean installed(android.content.Context context) {
    try { context.getPackageManager().getPackageInfo("moe.shizuku.privileged.api", 0); return true; } catch (Throwable ignored) { return false; }
  }

  static boolean running() {
    try { return rikka.shizuku.Shizuku.pingBinder(); } catch (Throwable ignored) { return false; }
  }

  static boolean hasPermission() {
    try {
      return running() && rikka.shizuku.Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED;
    } catch (Throwable ignored) { return false; }
  }

  static boolean requestPermission() {
    try {
      if (!running()) return false;
      rikka.shizuku.Shizuku.requestPermission(REQUEST_CODE);
      return true;
    } catch (Throwable ignored) { return false; }
  }

  /** Run a shell command with ADB privileges; returns its output (trimmed) or "" on failure. */
  static String shell(String command) {
    if (command == null || command.trim().isEmpty() || !hasPermission()) return "";
    java.lang.Process process = null;
    try {
      process = rikka.shizuku.Shizuku.newProcess(new String[]{"sh", "-c", command}, null, null);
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
      return new String(buffer, 0, Math.max(0, total)).trim();
    } catch (Throwable ignored) {
      return "";
    } finally {
      try { if (process != null) process.destroy(); } catch (Throwable ignored) { }
    }
  }
}
