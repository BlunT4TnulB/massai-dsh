package ca.massai.assist;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * The private vault: values the person chooses to keep on THIS phone only, encrypted with a
 * key held by the Android Keystore. Nothing here is ever uploaded. The page only reaches it
 * through the bridge.
 */
public final class VaultStore {
  private static SharedPreferences prefs = null;

  private VaultStore() { }

  private static synchronized SharedPreferences open(Context context) throws Exception {
    if (prefs != null) return prefs;
    MasterKey key = new MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build();
    prefs = EncryptedSharedPreferences.create(
        context,
        "massai_vault",
        key,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
    return prefs;
  }

  private static String normalise(String label) {
    return String.valueOf(label == null ? "" : label).trim().toLowerCase(Locale.ROOT)
        .replaceAll("[^a-z0-9 _-]", "").replaceAll("\\s+", " ").substring(0, Math.min(48,
            String.valueOf(label == null ? "" : label).trim().toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9 _-]", "").replaceAll("\\s+", " ").length()));
  }

  public static boolean put(Context context, String label, String value) {
    try {
      String key = normalise(label);
      if (key.isEmpty() || value == null) return false;
      return open(context).edit().putString(key, value).commit();
    } catch (Throwable error) { return false; }
  }

  public static String get(Context context, String label) {
    try {
      return open(context).getString(normalise(label), "");
    } catch (Throwable error) { return ""; }
  }

  public static boolean remove(Context context, String label) {
    try {
      return open(context).edit().remove(normalise(label)).commit();
    } catch (Throwable error) { return false; }
  }

  public static String list(Context context) {
    try {
      List<String> keys = new ArrayList<>(open(context).getAll().keySet());
      Collections.sort(keys);
      StringBuilder out = new StringBuilder();
      for (String key : keys) {
        if (out.length() > 0) out.append(';');
        out.append(key);
      }
      return out.toString();
    } catch (Throwable error) { return ""; }
  }

  public static int count(Context context) {
    try { return open(context).getAll().size(); } catch (Throwable error) { return 0; }
  }
}
