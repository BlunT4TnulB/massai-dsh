package ca.massai.assist;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.os.BatteryManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.os.Build;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.ArrayList;
import java.util.Locale;

/**
 * The assist surface: what opens when the assistant button is held.
 *
 * It is a single WebView pointed at the same /ask page everyone uses, plus three native
 * pieces the web cannot do on Android: a speech recogniser for the question, a voice for
 * the answer, and the action that made the app the assist handler at all.
 */
public class MainActivity extends Activity {
  private static final String HOME = "https://massai-itu.ca/assist?assist=1";
  private static final int MIC = 41;
  private static final int NOTIFICATIONS = 42;
  private static final String REMINDER_CHANNEL = "massai-reminders";

  private WebView web;
  private SpeechRecognizer recognizer;
  private TextToSpeech voice;
  private boolean listening;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    // A crash on one aggressive OEM build must not mean a dead app: the WebView is built
    // first, and every optional native piece (TTS, speech recognition, immersive mode) is
    // guarded, so a phone without Google's speech service still opens the mind.
    try {
      goImmersive();
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    } catch (Throwable ignored) { }
    web = new WebView(this);
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setCacheMode(WebSettings.LOAD_DEFAULT);
    web.setBackgroundColor(0xFF0B0A09);
    web.setWebViewClient(new WebViewClient() {
      @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        super.onReceivedError(view, request, error);
        // No line? The mind still turns: load the copy shipped inside the app.
        if (request.isForMainFrame()) loadOfflineMind();
      }
    });
    web.addJavascriptInterface(new Host(), "MassaiHost");
    setContentView(web);

    try {
      NotificationManager manager = getSystemService(NotificationManager.class);
      if (manager != null) {
        NotificationChannel channel = new NotificationChannel(REMINDER_CHANNEL, "Massai reminders",
            NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("Reminders Massai keeps for you, on this phone.");
        manager.createNotificationChannel(channel);
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
          && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATIONS);
      }
    } catch (Throwable ignored) { }

    try {
      voice = new TextToSpeech(this, status -> {
        if (status == TextToSpeech.SUCCESS && voice != null) {
          try { voice.setLanguage(Locale.getDefault()); } catch (Throwable ignored) { }
        }
      });
    } catch (Throwable ignored) { voice = null; }

    try {
      // Not every phone ships a recognition service (this is what crashed one device).
      if (SpeechRecognizer.isRecognitionAvailable(this)) {
        recognizer = SpeechRecognizer.createSpeechRecognizer(this);
        if (recognizer != null) recognizer.setRecognitionListener(new Listener());
      }
    } catch (Throwable ignored) { recognizer = null; }

    if (googleDescribe() && connected()) web.loadUrl(HOME);
    else loadOfflineMind();
    if (connected()) listen();
  }

  /** Whether this phone has Google's speech recognition installed. */
  private boolean googleDescribe() {
    try {
      return PackageManager.PERMISSION_GRANTED == checkSelfPermission(Manifest.permission.RECORD_AUDIO)
        && SpeechRecognizer.isRecognitionAvailable(this);
    } catch (Throwable error) { return false; }
  }

  /** Whether the phone currently has a network. */
  private boolean connected() {
    try {
      ConnectivityManager manager = getSystemService(ConnectivityManager.class);
      if (manager == null) return true;
      NetworkCapabilities caps = manager.getNetworkCapabilities(manager.getActiveNetwork());
      return caps != null && (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
          || caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
          || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET));
    } catch (Throwable error) { return true; }
  }

  /** The mind as it ships inside the app: works with no connection at all. */
  private void loadOfflineMind() {
    try {
      java.io.InputStream in = getAssets().open("mind.html");
      byte[] buffer = new byte[(int) in.available()];
      int read = in.read(buffer);
      in.close();
      String html = new String(buffer, 0, Math.max(read, 0), "UTF-8");
      web.loadDataWithBaseURL("https://massai-itu.ca/", html, "text/html", "UTF-8", null);
    } catch (Throwable error) {
      web.loadUrl("about:blank");
    }
  }

  /** Hide the system bars; on API 30 the modern controller, on older the legacy flags. */
  private void goImmersive() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      getWindow().setDecorFitsSystemWindows(false);
      WindowInsetsController controller = getWindow().getInsetsController();
      if (controller != null) {
        controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
        controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
      }
    } else {
      getWindow().getDecorView().setSystemUiVisibility(
          View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
              | View.SYSTEM_UI_FLAG_FULLSCREEN
              | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
              | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
              | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
              | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
  }

  @Override public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    // Coming back from the keyboard or a permission dialog can restore the bars; put them away.
    if (hasFocus) goImmersive();
  }

  /** Ask the system for one sentence. No wake word, no listening in the background. */
  private void listen() {
    if (recognizer == null) {
      // No native ears: use the page's own microphone or its box.
      web.evaluateJavascript("try { if (window.massai && window.massai.listen) window.massai.listen(); else if (window.massai) window.massai.focus(); } catch (e) { }", null);
      return;
    }
    if (listening) return;
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
      return;
    }
    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
    intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
    try {
      listening = true;
      recognizer.startListening(intent);
    } catch (Throwable error) {
      listening = false;
    }
  }

  @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
    super.onRequestPermissionsResult(code, permissions, results);
    if (code == MIC && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) listen();
  }

  @Override public boolean onKeyDown(int keyCode, KeyEvent event) {
    // The side button pressed again while open: another question.
    if (keyCode == KeyEvent.KEYCODE_HEADSETHOOK || keyCode == KeyEvent.KEYCODE_SEARCH) {
      listen();
      return true;
    }
    return super.onKeyDown(keyCode, event);
  }

  @Override protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    // The assist gesture fires again: ask again rather than reopen.
    listen();
  }

  @Override protected void onDestroy() {
    if (recognizer != null) recognizer.destroy();
    if (voice != null) { voice.stop(); voice.shutdown(); }
    if (web != null) web.destroy();
    super.onDestroy();
  }

  /** The bridge the page reads: the answer comes back here to be spoken. */
  private final class Host {
    @JavascriptInterface public void speak(String text) {
      if (text == null || text.isEmpty() || voice == null) return;
      runOnUiThread(() -> {
        try { voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "massai-answer"); } catch (Throwable ignored) { }
      });
    }

    /** Open another app by a spoken name — the beginning of Massai reaching outward. */
    @JavascriptInterface public boolean openApp(String spoken) {
      String wanted = spoken == null ? "" : spoken.trim().toLowerCase(Locale.ROOT);
      if (wanted.isEmpty()) return false;
      String[] known = {
        "com.spotify.music", "com.netflix.mediaclient", "com.google.android.youtube",
        "com.google.android.apps.maps", "com.google.android.deskclock", "com.android.camera2",
        "com.android.camera", "com.google.android.apps.nest", "com.nest.android",
        "com.google.android.gm", "com.google.android.apps.photos", "com.whatsapp",
        "com.android.settings", "com.google.android.dialer", "com.android.contacts"
      };
      try {
        for (String pkg : known) {
          String label = labelOf(pkg);
          if (label == null) continue;
          if (label.toLowerCase(Locale.ROOT).contains(wanted) || pkg.toLowerCase(Locale.ROOT).contains(wanted.replace(' ', '.'))) {
            return launch(pkg);
          }
        }
        // "open camera" style shorthands that are not package substrings.
        if (wanted.contains("camera")) return launch("com.android.camera2") || launch("com.android.camera");
        if (wanted.contains("map")) return launch("com.google.android.apps.maps");
        if (wanted.contains("clock") || wanted.contains("alarm")) return launch("com.google.android.deskclock");
      } catch (Throwable ignored) { }
      return false;
    }

    private String labelOf(String pkg) {
      try {
        PackageManager pm = getPackageManager();
        return String.valueOf(pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)));
      } catch (Throwable error) { return null; }
    }

    private boolean launch(String pkg) {
      try {
        Intent intent = getPackageManager().getLaunchIntentForPackage(pkg);
        if (intent == null) return false;
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Post a notification now. Works with no connection; it is the phone's own voice. */
    @JavascriptInterface public boolean notifyNow(String title, String text) {
      try {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return false;
        PendingIntent open = PendingIntent.getActivity(MainActivity.this, 0,
            new Intent(MainActivity.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification note = new Notification.Builder(MainActivity.this, REMINDER_CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(title == null || title.isEmpty() ? "Massai" : title)
            .setContentText(text == null ? "" : text)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build();
        manager.notify((int) (System.currentTimeMillis() % 100000), note);
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Schedule a reminder on the phone's own clock: fires offline, after the app is gone. */
    @JavascriptInterface public boolean scheduleReminder(String text, long delayMillis) {
      try {
        if (delayMillis <= 0 || delayMillis > 1000L * 60 * 60 * 24 * 30) return false;
        AlarmManager alarms = getSystemService(AlarmManager.class);
        if (alarms == null) return false;
        Intent fire = new Intent(MainActivity.this, ReminderReceiver.class)
            .putExtra("text", text == null ? "" : text);
        PendingIntent pending = PendingIntent.getBroadcast(MainActivity.this,
            (int) (System.currentTimeMillis() % 100000), fire,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        alarms.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
            android.os.SystemClock.elapsedRealtime() + delayMillis, pending);
        return true;
      } catch (Throwable error) { return false; }
    }

    /** The battery, for when the mind wants to notice the phone itself. */
    @JavascriptInterface public int battery() {
      try {
        BatteryManager manager = getSystemService(BatteryManager.class);
        if (manager == null) return -1;
        return manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
      } catch (Throwable error) { return -1; }
    }

    /** Open a URL in the phone's browser. */
    @JavascriptInterface public boolean openUrl(String url) {
      try {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
        return true;
      } catch (Throwable error) { return false; }
    }
  }

  /** One shot: hear a sentence, hand it to the page, let the page do the rest. */
  private final class Listener implements RecognitionListener {
    @Override public void onResults(Bundle results) {
      listening = false;
      ArrayList<String> heard = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
      if (heard == null || heard.isEmpty()) return;
      String question = heard.get(0).replace("'", "\\'");
      runOnUiThread(() -> web.evaluateJavascript("window.massai && window.massai.ask('" + question + "')", null));
    }
    @Override public void onError(int error) { listening = false; }
    @Override public void onReadyForSpeech(Bundle params) { }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float rms) { }
    @Override public void onBufferReceived(byte[] buffer) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onPartialResults(Bundle partial) { }
    @Override public void onEvent(int type, Bundle params) { }
  }
}
