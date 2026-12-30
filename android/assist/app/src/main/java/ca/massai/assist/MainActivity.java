package ca.massai.assist;

import android.Manifest;
import org.json.JSONArray;
import org.json.JSONObject;
import android.os.Environment;
import android.app.Activity;
import android.provider.AlarmClock;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.os.BatteryManager;
import android.os.StatFs;
import java.io.File;
import java.io.FileInputStream;
import java.io.ByteArrayOutputStream;
import android.database.Cursor;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.app.ActivityManager;
import android.app.DownloadManager;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaPlayer;
import android.media.audiofx.Equalizer;
import android.content.ContentUris;
import android.provider.MediaStore;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.NoiseSuppressor;
import android.media.MediaRecorder;
import android.util.Base64;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.content.ComponentName;
import android.content.SharedPreferences;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import android.provider.CallLog;
import android.provider.Settings;
import android.provider.ContactsContract;
import android.provider.Telephony;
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
import android.speech.tts.Voice;
import android.os.Build;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.ArrayList;
import java.util.List;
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
  /** The door, which is what a first launch should show even if a guest cookie exists. */
  private static final String DOOR = "https://massai-itu.ca/enter?next=%2Fassist%3Fassist%3D1";
  private static final int MIC = 41;
  private static final int NOTIFICATIONS = 42;
  private static final int INBOX = 43;
  private static final int CONTACTS = 44;
  private static final int MEDIA = 45;
  private static final String REMINDER_CHANNEL = "massai-reminders";
  private static final String PREFS = "massai";

  private WebView web;
  private SpeechRecognizer recognizer;
  private TextToSpeech voice;
  private volatile String voiceListJson = "[]";
  private boolean listening;
  /** Set once the parking-page check has rescued the view, so it cannot loop. */
  private boolean parkingRescueDone;

  private static volatile MainActivity INSTANCE = null;

  static void postJs(String js) {
    MainActivity activity = INSTANCE;
    if (activity == null) return;
    activity.runOnUiThread(() -> {
      try { activity.web.evaluateJavascript(js, null); } catch (Throwable ignored) { }
    });
  }

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    INSTANCE = this;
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
      @Override public void onPageFinished(WebView view, String url) {
        super.onPageFinished(view, url);
        // A domain can answer 200 with a parked placeholder instead of the mind. The
        // embedded copy is the real thing, so fall back when the page announces itself
        // as a registrar or parking page (and never loop on our own offline document).
        if (parkingRescueDone) return;
        try {
          view.evaluateJavascript(
              "((document.title||'') + ' ' + ((document.body&&document.body.innerText)||'')).slice(0,400)",
              new ValueCallback<String>() {
                @Override public void onReceiveValue(String value) {
                  String text = value == null ? "" : value.toLowerCase(Locale.US);
                  if (text.contains("cloudflare") || text.contains("registrar")
                      || text.contains("parked") || text.contains("parking page")) {
                    parkingRescueDone = true;
                    loadOfflineMind();
                  }
                }
              });
        } catch (Throwable ignored) { }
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
          try {
            voice.setLanguage(Locale.getDefault());
            String savedVoice = getSharedPreferences(PREFS, MODE_PRIVATE).getString("voice_name", "");
            if (!savedVoice.isEmpty()) applyVoiceName(savedVoice);
            refreshVoiceList();
            voice.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
              @Override public void onStart(String id) { speakingAloud = true; startBargeMonitor(); }
              @Override public void onRangeStart(String id, int start, int end, int frame) {
                // Follow the real voice: the page's mouth pulses as each word is spoken.
                try {
                  if (web == null) return;
                  final int from = start;
                  final int to = end;
                  new android.os.Handler(getMainLooper()).post(() -> {
                    try {
                      if (web != null) web.evaluateJavascript("try { if (window.__massaiSpeakRange) window.__massaiSpeakRange(" + from + "," + to + "); } catch (e) { }", null);
                    } catch (Throwable ignored) { }
                  });
                } catch (Throwable ignored) { }
              }
              @Override public void onDone(String id) {
                // A streamed answer queues several sentences; only give the ears back when the
                // voice has really finished, not after each sentence.
                new android.os.Handler(getMainLooper()).postDelayed(() -> {
                  if (voice != null && voice.isSpeaking()) return;
                  speakingAloud = false;
                  stopBargeMonitor();
                  restartEars();
                }, 160);
              }
              @Override public void onError(String id) {
                new android.os.Handler(getMainLooper()).postDelayed(() -> {
                  if (voice != null && voice.isSpeaking()) return;
                  speakingAloud = false;
                  stopBargeMonitor();
                  restartEars();
                }, 160);
              }
            });
          } catch (Throwable ignored) { }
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

    // First launch on this install shows the door: sign in with Google, or enter as guest.
    // Later launches go straight to the mind, because the device is remembered.
    boolean firstLaunch = !getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("seen_door", false);
    try { getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("seen_door", true).apply(); } catch (Throwable ignored) { }
    if (googleDescribe() && connected()) web.loadUrl(firstLaunch ? DOOR : HOME);
    else loadOfflineMind();
    // Opening the mind is staring, not speaking. The microphone is not touched until a
    // tap, a hold, the assist gesture, or "live conversation" asks for it.
    earsPaused = !getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("hands_free", false);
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

  @Override protected void onResume() {
    super.onResume();
    earsOn = true;
    earsPaused = false;
    earFailures = 0;
    earBackoffUntil = 0;
    handsFree = getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("hands_free", false);
    // Migration: builds before 2.14 shipped the wake word on, which let the recogniser
    // take audio focus and pause music a second after opening. Switch it off once.
    boolean migrated = getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("mic_policy_v2", false);
    if (!migrated) {
      getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("wake_word_on", false).putBoolean("mic_policy_v2", true).apply();
    }
    wakeWordOn = getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("wake_word_on", false);
    // Staring at the mind never opens the microphone. Only live chat does on its own; a tap,
    // a hold, the assist gesture, or the wake-word switch are the other ways in.
    if (handsFree && recognizer != null && !listening) listen();
  }

  @Override protected void onPause() {
    super.onPause();
    earsOn = false;
    if (recognizer != null) {
      try { recognizer.cancel(); } catch (Throwable ignored) { }
      listening = false;
    }
  }

  /** Whether the app is in front and may listen. Never in the background. */
  private boolean earsOn = false;
  /** Consecutive failures, so a broken microphone is not retried every half second. */
  private int earFailures = 0;
  /** Until this time, the ears stay shut (backoff after a failure). */
  private long earBackoffUntil = 0;
  /** After too many failures, listening pauses until the person asks again. */
  private boolean earsPaused = false;
  /** Hands-free listening is opt-in; by default a tap or the assist gesture starts one turn. */
  private boolean handsFree = false;
  /** Consecutive silent turns while hands-free, so a quiet room stops the blinking. */
  private int silentTurns = 0;
  /** Wake-word listening: on by default, so saying "Massai" engages the microphone. */
  private boolean wakeWordOn = false;
  /** True while the person is holding to talk, so release ends the turn. */
  private boolean holdTalking = false;
  /** True while the phone is speaking: the ears must not hear their own voice. */
  private boolean speakingAloud = false;
  /** Native barge-in: a quiet mic monitor while the phone speaks in live chat. */
  private volatile boolean bargeMonitoring = false;
  private volatile Thread bargeThread = null;
  private volatile AudioRecord bargeRecorder = null;
  private static final int BARGE_RATE = 16000;
  private static final double BARGE_RMS = 2000;
  /** The voice memo in progress, and where it is being written. */
  private MediaRecorder recorder = null;
  private File memoFile = null;
  /** Music-friendly capture: our own AudioRecord, which asks for no audio focus. */
  private AudioRecord freeRecorder = null;
  /** Local music: the person's own files, through MediaStore, played by the phone. */
  private MediaPlayer localPlayer = null;
  /** The equaliser attached to our own player: presets and per-band control. */
  private Equalizer equalizer = null;
  private float[] eqBandsSaved = null;
  private final List<String[]> localTracks = new ArrayList<>();
  private int localIndex = -1;
  private Thread freeThread = null;
  private final ByteArrayOutputStream freeBuffer = new ByteArrayOutputStream();
  private volatile boolean freeRecording = false;
  private static final int FREE_RATE = 16000;

  /** Ask the system for one sentence. No wake word, no listening in the background. */
  private void listen() {
    if (recognizer == null) {
      // No native ears: use the page's own microphone or its box.
      web.evaluateJavascript("try { if (window.massai && window.massai.listen) window.massai.listen(); else if (window.massai) window.massai.focus(); } catch (e) { }", null);
      return;
    }
    if (listening) return;
    if (earsPaused && System.currentTimeMillis() < earBackoffUntil + 2000) return;
    if (System.currentTimeMillis() < earBackoffUntil) return;
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
      return;
    }
    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
    intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
    // Offline, ask the phone to use its on-device recogniser rather than the network.
    if (!connected()) intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
    try {
      listening = true;
      recognizer.startListening(intent);
    } catch (Throwable error) {
      listening = false;
      noteEarFailure();
      restartEars();
    }
  }

  @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
    super.onRequestPermissionsResult(code, permissions, results);
    if (code == MIC && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) listen();
  }

  @Override public boolean onKeyDown(int keyCode, KeyEvent event) {
    // The side button pressed again while open: another question.
    if (keyCode == KeyEvent.KEYCODE_HEADSETHOOK || keyCode == KeyEvent.KEYCODE_SEARCH) {
      earsPaused = false;
      earFailures = 0;
      earBackoffUntil = 0;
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

  /**
   * Keep the ears on while the app is in front, but never in a tight loop: each failure
   * doubles the wait (0.6 s → 1.2 → 2.4 → 4.8 → 8 s) and after five in a row the ears
   * pause entirely. A flashing microphone indicator every half second is the sound of an
   * app fighting the phone, not of an assistant listening.
   */
  private void restartEars() {
    if (!earsOn || recognizer == null || earsPaused) return;
    // Push-to-talk only: one turn per gesture, and the ears close until the next tap.
    if (!handsFree && !wakeWordOn && !speakingAloud) return;
    if (speakingAloud) {
      // The answer is being spoken; listening to our own voice is how an assistant ends up
      // interrupting itself and blinking the microphone.
      new android.os.Handler(getMainLooper()).postDelayed(() -> { if (earsOn && !speakingAloud) listen(); }, 900);
      return;
    }
    // Live chat restarts quickly (a conversation); wake-word listening restarts slowly, so
    // the privacy indicator settles into a calm rhythm instead of a flicker.
    long delay = (handsFree ? 600L : 1500L) << Math.min(3, earFailures);
    new android.os.Handler(getMainLooper()).postDelayed(() -> {
      if (earsOn && !earsPaused && System.currentTimeMillis() >= earBackoffUntil) listen();
    }, delay);
  }

  /** Turn hands-free on or off, from the bridge or from the silence guard itself. */
  private void setHandsFreeState(boolean on) {
    handsFree = on;
    try { getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("hands_free", on).apply(); } catch (Throwable ignored) { }
    if (on) {
      earsPaused = false;
      earFailures = 0;
      earBackoffUntil = 0;
      silentTurns = 0;
      if (recognizer != null && !listening) listen();
    } else {
      try { if (recognizer != null) recognizer.cancel(); } catch (Throwable ignored) { }
      listening = false;
      stopBargeMonitor();
    }
  }

  /** A failed attempt: count it, back off, and pause if it keeps failing. */
  private void noteEarFailure() {
    earFailures += 1;
    earBackoffUntil = System.currentTimeMillis() + (600L << Math.min(4, earFailures));
    if (earFailures >= 5) {
      earsPaused = true;
      try {
        web.evaluateJavascript("try { flashNote('the microphone is resting - say massai or tap to try again.'); } catch (e) { }", null);
      } catch (Throwable ignored) { }
    }
  }

  /** Pick a phone voice by its Android name; an empty name means the phone default. */
  private boolean applyVoiceName(String wanted) {
    if (voice == null) return false;
    if (wanted == null || wanted.isEmpty()) {
      try { voice.setLanguage(Locale.getDefault()); return true; } catch (Throwable ignored) { return false; }
    }
    try {
      java.util.Set<Voice> voices = voice.getVoices();
      if (voices != null) {
        for (Voice candidate : voices) {
          if (candidate != null && wanted.equals(candidate.getName())) {
            voice.setVoice(candidate);
            return true;
          }
        }
      }
    } catch (Throwable ignored) { }
    return false;
  }

  /** Build the voice list the page's voice picker reads (name, locale, readable label). */
  private void refreshVoiceList() {
    try {
      if (voice == null) return;
      java.util.Set<Voice> voices = voice.getVoices();
      JSONArray items = new JSONArray();
      if (voices != null) {
        for (Voice candidate : voices) {
          try {
            if (candidate == null) continue;
            JSONObject item = new JSONObject();
            item.put("name", candidate.getName());
            Locale locale = candidate.getLocale();
            item.put("locale", locale == null ? "" : locale.toString());
            item.put("lang", locale == null ? "" : locale.getLanguage());
            String label = (locale == null ? "" : locale.getDisplayName()) + " · " + candidate.getName();
            if (candidate.isNetworkConnectionRequired()) label += " · online";
            item.put("label", label.trim());
            items.put(item);
          } catch (Throwable ignored) { }
        }
      }
      voiceListJson = items.toString();
    } catch (Throwable ignored) { }
  }

  /**
   * Native hands-free barge-in: while the phone is speaking in live chat, listen on a quiet
   * AudioRecord with echo cancellation. If the person talks over the voice for about 300 ms,
   * stop the voice and hand the page a chance to open its ears (window.__massaiBarge).
   * It is off outside live chat (handsFree false) and can be disabled with setBargeIn(false).
   */
  private void startBargeMonitor() {
    if (!handsFree || bargeMonitoring || voice == null) return;
    try {
      if (!getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("barge_in", true)) return;
      if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return;
      // Without echo cancellation the voice itself would trigger the monitor; tap-to-interrupt stays.
      try { if (!AcousticEchoCanceler.isAvailable()) return; } catch (Throwable ignored) { return; }
      int minimum = AudioRecord.getMinBufferSize(BARGE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
      if (minimum <= 0) minimum = 4096;
      final AudioRecord record = new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, BARGE_RATE,
          AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(minimum, 8192));
      if (record.getState() != AudioRecord.STATE_INITIALIZED) { try { record.release(); } catch (Throwable ignored) { } return; }
      try { if (AcousticEchoCanceler.isAvailable()) { AcousticEchoCanceler aec = AcousticEchoCanceler.create(record.getAudioSessionId()); if (aec != null) aec.setEnabled(true); } } catch (Throwable ignored) { }
      try { if (NoiseSuppressor.isAvailable()) { NoiseSuppressor ns = NoiseSuppressor.create(record.getAudioSessionId()); if (ns != null) ns.setEnabled(true); } } catch (Throwable ignored) { }
      record.startRecording();
      bargeRecorder = record;
      bargeMonitoring = true;
      final long startedAt = System.currentTimeMillis();
      bargeThread = new Thread(() -> {
        byte[] buffer = new byte[2560];
        int voicedChunks = 0;
        while (bargeMonitoring) {
          int read;
          try { read = record.read(buffer, 0, buffer.length); } catch (Throwable error) { break; }
          if (read <= 0) {
            try { Thread.sleep(20); } catch (InterruptedException error) { break; }
            continue;
          }
          double sum = 0;
          int count = 0;
          for (int i = 0; i + 1 < read; i += 2) {
            int sample = (short) ((buffer[i] & 0xFF) | (buffer[i + 1] << 8));
            sum += (double) sample * sample;
            count += 1;
          }
          double rms = count > 0 ? Math.sqrt(sum / count) : 0;
          long now = System.currentTimeMillis();
          // Ignore the first 600 ms: the voice's onset can leak past echo cancellation.
          if (now - startedAt > 600 && rms > BARGE_RMS) voicedChunks += 1;
          else if (rms < BARGE_RMS * 0.6) voicedChunks = 0;
          if (voicedChunks >= 4) {
            voicedChunks = 0;
            bargeMonitoring = false;
            nativeBargeIn();
            break;
          }
          try { Thread.sleep(10); } catch (InterruptedException error) { break; }
        }
      }, "massai-barge");
      bargeThread.start();
    } catch (Throwable error) {
      stopBargeMonitor();
    }
  }

  /** Stop and release the barge monitor. Safe to call from any thread (including itself). */
  private void stopBargeMonitor() {
    bargeMonitoring = false;
    Thread thread = bargeThread;
    AudioRecord record = bargeRecorder;
    boolean current = thread == Thread.currentThread();
    if (thread != null && !current) {
      try { if (record != null) record.stop(); } catch (Throwable ignored) { }
      try { thread.join(200); } catch (Throwable ignored) { }
    }
    if (record != null) {
      try { if (record.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) record.stop(); } catch (Throwable ignored) { }
      try { record.release(); } catch (Throwable ignored) { }
    }
    if (!current) { bargeRecorder = null; bargeThread = null; }
  }

  /** Someone spoke over the voice: hush it, tell the page, and give the ears back. */
  private void nativeBargeIn() {
    stopBargeMonitor();
    speakingAloud = false;
    runOnUiThread(() -> {
      try { if (voice != null) voice.stop(); } catch (Throwable ignored) { }
      try {
        if (web != null) web.evaluateJavascript("try { if (window.__massaiBarge) window.__massaiBarge(); } catch (e) { }", null);
      } catch (Throwable ignored) { }
    });
    new android.os.Handler(getMainLooper()).postDelayed(() -> {
      if (!listening && !speakingAloud) restartEars();
    }, 300);
  }

  /** Speak if there is a voice, without ever throwing. */
  private void speakSafely(String text) {
    if (voice == null) return;
    try { voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "massai-answer"); } catch (Throwable ignored) { }
  }

  private static final int REQUEST_PICK_MODEL = 4301;
  private static final int REQUEST_EXPORT_MODEL = 4302;
  private static final int REQUEST_SAVE_TEXT = 4303;
  private static final int REQUEST_PICK_IMAGE = 4304;
  private static volatile boolean DOWNLOAD_CANCEL = false;
  private static volatile String PENDING_EXPORT = "";
  private static volatile String PENDING_SAVE_TEXT = "";
  private static volatile String PENDING_SAVE_NAME = "massai.txt";

  @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    super.onActivityResult(requestCode, resultCode, data);
    if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
    final android.net.Uri destination = data.getData();
    if (requestCode == REQUEST_PICK_IMAGE) {
      new Thread(() -> {
        try {
          java.io.InputStream raw = getContentResolver().openInputStream(destination);
          android.graphics.BitmapFactory.Options options = new android.graphics.BitmapFactory.Options();
          options.inJustDecodeBounds = true;
          android.graphics.BitmapFactory.decodeStream(raw, null, options);
          try { raw.close(); } catch (Throwable ignored) { }
          raw = getContentResolver().openInputStream(destination);
          int sample = 1;
          int longest = Math.max(options.outWidth, options.outHeight);
          while (longest / sample > 1200) sample *= 2;
          options.inJustDecodeBounds = false;
          options.inSampleSize = sample;
          android.graphics.Bitmap bitmap = android.graphics.BitmapFactory.decodeStream(raw, null, options);
          try { raw.close(); } catch (Throwable ignored) { }
          if (bitmap == null) throw new java.io.IOException("could not read the photo");
          java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
          bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, 82, out);
          String base64 = android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP);
          String name = displayNameOf(destination);
          postJs("window.__massaiImagePicked && window.__massaiImagePicked(true," + JSONObject.quote(base64) + "," + JSONObject.quote(name == null ? "photo" : name) + ")");
        } catch (Throwable error) {
          postJs("window.__massaiImagePicked && window.__massaiImagePicked(false,'','')");
        }
      }, "massai-image-pick").start();
      return;
    }
    if (requestCode == REQUEST_EXPORT_MODEL) {
      final String sourcePath = PENDING_EXPORT;
      PENDING_EXPORT = "";
      new Thread(() -> {
        try {
          java.io.File source = new java.io.File(sourcePath);
          java.io.InputStream in = new java.io.FileInputStream(source);
          java.io.OutputStream out = getContentResolver().openOutputStream(destination);
          byte[] buffer = new byte[1024 * 1024];
          int read;
          while ((read = in.read(buffer)) > 0) out.write(buffer, 0, read);
          in.close();
          out.close();
          postJs("window.__massaiModelExported && window.__massaiModelExported(true," + JSONObject.quote(source.getName()) + ")");
        } catch (Throwable error) {
          postJs("window.__massaiModelExported && window.__massaiModelExported(false," + JSONObject.quote(String.valueOf(error)) + ")");
        }
      }, "massai-model-export").start();
      return;
    }
    if (requestCode == REQUEST_SAVE_TEXT) {
      final String text = PENDING_SAVE_TEXT;
      new Thread(() -> {
        try {
          java.io.OutputStream out = getContentResolver().openOutputStream(destination);
          out.write(text.getBytes(java.nio.charset.StandardCharsets.UTF_8));
          out.close();
          postJs("window.__massaiTextSaved && window.__massaiTextSaved(true," + JSONObject.quote(PENDING_SAVE_NAME) + ")");
        } catch (Throwable error) {
          postJs("window.__massaiTextSaved && window.__massaiTextSaved(false," + JSONObject.quote(String.valueOf(error)) + ")");
        }
      }, "massai-text-save").start();
      return;
    }
    if (requestCode != REQUEST_PICK_MODEL) return;
    final android.net.Uri uri = data.getData();
    new Thread(() -> {
      java.io.File target = null;
      try {
        java.io.File dir = new java.io.File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "models");
        if (!dir.exists()) dir.mkdirs();
        String name = displayNameOf(uri);
        if (name == null || !name.toLowerCase(java.util.Locale.ROOT).endsWith(".gguf")) name = "model-" + System.currentTimeMillis() + ".gguf";
        target = new java.io.File(dir, name);
        java.io.InputStream in = getContentResolver().openInputStream(uri);
        java.io.FileOutputStream out = new java.io.FileOutputStream(target);
        byte[] buffer = new byte[1024 * 1024];
        long total = 0;
        int read;
        while ((read = in.read(buffer)) > 0) { out.write(buffer, 0, read); total += read; }
        in.close();
        out.close();
        postJs("window.__massaiModelPicked && window.__massaiModelPicked(true," + JSONObject.quote(target.getName()) + "," + JSONObject.quote(String.valueOf(total)) + ")");
      } catch (Throwable error) {
        postJs("window.__massaiModelPicked && window.__massaiModelPicked(false," + JSONObject.quote(String.valueOf(error)) + ")");
      }
    }, "massai-model-pick").start();
  }

  private String displayNameOf(android.net.Uri uri) {
    try {
      android.database.Cursor cursor = getContentResolver().query(uri, null, null, null, null);
      if (cursor == null) return null;
      int index = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
      String name = null;
      if (index >= 0 && cursor.moveToFirst()) name = cursor.getString(index);
      cursor.close();
      return name;
    } catch (Throwable ignored) { return null; }
  }

  @Override protected void onDestroy() {
    if (INSTANCE == this) INSTANCE = null;
    stopBargeMonitor();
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

    /** Queue one more sentence of a streamed answer, so the voice keeps flowing. */
    @JavascriptInterface public void speakQueue(String text) {
      if (text == null || text.isEmpty() || voice == null) return;
      runOnUiThread(() -> {
        try { speakingAloud = true; voice.speak(text, TextToSpeech.QUEUE_ADD, null, "massai-answer"); } catch (Throwable ignored) { }
      });
    }

    /** Hush the phone's voice at once - the instant behind tapping the mic in live talk. */
    @JavascriptInterface public boolean stopSpeaking() {
      speakingAloud = false;
      stopBargeMonitor();
      runOnUiThread(() -> { try { if (voice != null) voice.stop(); } catch (Throwable ignored) { } });
      return true;
    }

    /** The phone's voices, as JSON, for the page's voice picker. */
    @JavascriptInterface public String listVoices() { return voiceListJson; }

    /** The phone voice chosen for Massai (empty = the phone default). */
    @JavascriptInterface public String currentVoice() {
      try { return getSharedPreferences(PREFS, MODE_PRIVATE).getString("voice_name", ""); } catch (Throwable ignored) { return ""; }
    }

    /** Native barge-in: talk over the voice in live chat to interrupt it. On by default. */
    @JavascriptInterface public boolean setBargeIn(boolean on) {
      try { getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("barge_in", on).apply(); } catch (Throwable ignored) { }
      if (!on) stopBargeMonitor();
      return true;
    }

    @JavascriptInterface public boolean bargeInEnabled() {
      try { return getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("barge_in", true); } catch (Throwable ignored) { return true; }
    }

    /** Choose a phone voice by its Android name; an empty name returns to the phone default. */
    @JavascriptInterface public boolean setVoice(String name) {
      final String wanted = name == null ? "" : name.trim();
      runOnUiThread(() -> {
        try {
          SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
          if (wanted.isEmpty()) {
            prefs.edit().remove("voice_name").apply();
            if (voice != null) { try { voice.setLanguage(Locale.getDefault()); } catch (Throwable ignored) { } }
            return;
          }
          if (applyVoiceName(wanted)) prefs.edit().putString("voice_name", wanted).apply();
        } catch (Throwable ignored) { }
      });
      return true;
    }

    /** Open another app by a spoken name — the beginning of Massai reaching outward. */
    @JavascriptInterface public boolean openApp(String spoken) {
      String wanted = spoken == null ? "" : spoken.trim().toLowerCase(Locale.ROOT);
      if (wanted.isEmpty()) return false;
      String[] known = {
        "com.spotify.music", "com.netflix.mediaclient", "com.google.android.youtube",
        "com.google.android.apps.maps", "com.google.android.deskclock", "com.google.android.apps.docs", "com.android.camera2",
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

    /** Media control: the phone's own mixer, no network involved. */
    @JavascriptInterface public boolean media(String what) {
      try {
        AudioManager audio = getSystemService(AudioManager.class);
        if (audio == null) return false;
        String command = what == null ? "" : what.trim().toLowerCase(Locale.ROOT);
        int key = 0;
        if (command.equals("next")) key = KeyEvent.KEYCODE_MEDIA_NEXT;
        else if (command.equals("prev") || command.equals("previous")) key = KeyEvent.KEYCODE_MEDIA_PREVIOUS;
        else if (command.equals("pause") || command.equals("stop")) key = KeyEvent.KEYCODE_MEDIA_PAUSE;
        else if (command.equals("play")) key = KeyEvent.KEYCODE_MEDIA_PLAY;
        else if (command.equals("toggle") || command.equals("playpause")) key = KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        if (key != 0) {
          audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, key));
          audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, key));
          return true;
        }
        if (command.equals("volup") || command.equals("louder") || command.equals("volumeup")) {
          audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI);
          return true;
        }
        if (command.equals("voldown") || command.equals("quieter") || command.equals("volumedown")) {
          audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI);
          return true;
        }
        if (command.equals("mute")) {
          audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, AudioManager.FLAG_SHOW_UI);
          return true;
        }
      } catch (Throwable ignored) { }
      return false;
    }

    /** Ask the phone for the inbox permissions the first time they are actually needed. */
    @JavascriptInterface public boolean requestInboxPermissions() {
      try {
        runOnUiThread(() -> requestPermissions(new String[]{
            Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_SMS}, INBOX));
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Missed calls, newest first, as name|number|minutesAgo pairs. */
    @JavascriptInterface public String missedCalls() {
      try {
        if (checkSelfPermission(Manifest.permission.READ_CALL_LOG) != PackageManager.PERMISSION_GRANTED) return "permission";
        Cursor cursor = getContentResolver().query(CallLog.Calls.CONTENT_URI,
            new String[]{CallLog.Calls.NUMBER, CallLog.Calls.CACHED_NAME, CallLog.Calls.DATE},
            CallLog.Calls.TYPE + " = " + CallLog.Calls.MISSED_TYPE, null, CallLog.Calls.DATE + " DESC LIMIT 5");
        if (cursor == null) return "";
        StringBuilder out = new StringBuilder();
        while (cursor.moveToNext() && out.length() < 600) {
          String name = cursor.getString(1);
          String number = cursor.getString(0);
          long when = cursor.getLong(2);
          long minutes = Math.max(0, (System.currentTimeMillis() - when) / 60000L);
          if (out.length() > 0) out.append(';');
          out.append(name == null || name.isEmpty() ? number : name).append('|')
             .append(number == null ? "" : number).append('|').append(minutes);
        }
        cursor.close();
        return out.toString();
      } catch (Throwable error) { return "error"; }
    }

    /** Whether Massai may read notifications, and what it must do to be allowed. */
    @JavascriptInterface public String notificationsAccess() {
      if (MassaiNotificationListener.granted(MainActivity.this)) return "granted";
      MassaiNotificationListener.openAccess(MainActivity.this);
      return "open";
    }

    /** The last few notifications, newest first, as package|title|text|millis. */
    @JavascriptInterface public String recentNotifications() {
      try {
        StringBuilder out = new StringBuilder();
        for (String[] row : MassaiNotificationListener.recent()) {
          if (out.length() > 0) out.append('\u0001');
          String text = row.length > 2 ? row[2].replace('\u0001', ' ') : "";
          String title = row.length > 1 ? row[1].replace('\u0001', ' ') : "";
          if (title.isEmpty() && text.isEmpty()) continue;
          out.append(row[0]).append('|').append(title).append('|').append(text).append('|').append(row[3]);
        }
        return out.toString();
      } catch (Throwable error) { return "error"; }
    }

    /** Ask the phone for the permissions a call needs, the first time it is asked for. */
    @JavascriptInterface public boolean requestContactsPermissions() {
      try {
        runOnUiThread(() -> requestPermissions(new String[]{
            Manifest.permission.READ_CONTACTS, Manifest.permission.CALL_PHONE}, CONTACTS));
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Call someone by the name they are saved under: look up, then dial. */
    @JavascriptInterface public String callContact(String spoken) {
      if (spoken == null || spoken.trim().isEmpty()) return "";
      try {
        if (checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return "permission";
        String wanted = spoken.trim().toLowerCase(Locale.ROOT);
        String[] projection = new String[]{ContactsContract.Contacts._ID, ContactsContract.Contacts.DISPLAY_NAME};
        android.database.Cursor cursor = getContentResolver().query(
            ContactsContract.Contacts.CONTENT_URI, projection,
            ContactsContract.Contacts.DISPLAY_NAME + " LIKE ?", new String[]{"%" + wanted + "%"},
            ContactsContract.Contacts.DISPLAY_NAME + " ASC LIMIT 1");
        if (cursor == null) return "notfound";
        String contactId = null;
        String name = null;
        if (cursor.moveToFirst()) {
          contactId = cursor.getString(0);
          name = cursor.getString(1);
        }
        cursor.close();
        if (contactId == null) return "notfound";
        android.database.Cursor phones = getContentResolver().query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            new String[]{ContactsContract.CommonDataKinds.Phone.NUMBER},
            ContactsContract.CommonDataKinds.Phone.CONTACT_ID + " = ?", new String[]{contactId}, null);
        String number = null;
        if (phones != null) {
          if (phones.moveToFirst()) number = phones.getString(0);
          phones.close();
        }
        if (number == null) return "nonumber";
        Intent dial = new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + number));
        if (checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
          dial = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + number));
        }
        dial.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(dial);
        return name == null ? number : name;
      } catch (Throwable error) { return "error"; }
    }

    /** Recent text messages, newest first, as sender|minutesAgo|body triples. */
    @JavascriptInterface public String recentMessages() {
      try {
        if (checkSelfPermission(Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) return "permission";
        Cursor cursor = getContentResolver().query(Telephony.Sms.CONTENT_URI,
            new String[]{Telephony.Sms.ADDRESS, Telephony.Sms.DATE, Telephony.Sms.BODY}, null, null,
            Telephony.Sms.DATE + " DESC LIMIT 5");
        if (cursor == null) return "";
        StringBuilder out = new StringBuilder();
        while (cursor.moveToNext() && out.length() < 1200) {
          String from = cursor.getString(0);
          long when = cursor.getLong(1);
          String body = cursor.getString(2);
          if (body == null) body = "";
          if (body.length() > 120) body = body.substring(0, 120) + "...";
          long minutes = Math.max(0, (System.currentTimeMillis() - when) / 60000L);
          if (out.length() > 0) out.append(';');
          out.append(from == null ? "unknown" : from).append('|').append(minutes).append('|')
             .append(body.replace(';', ','));
        }
        cursor.close();
        return out.toString();
      } catch (Throwable error) { return "error"; }
    }

    /** Set a clock alarm through the system's own alarm screen. */
    @JavascriptInterface public boolean setAlarm(int hour, int minute, String label) {
      try {
        Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM)
            .putExtra(AlarmClock.EXTRA_HOUR, hour)
            .putExtra(AlarmClock.EXTRA_MINUTES, minute)
            .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            .putExtra(AlarmClock.EXTRA_MESSAGE, label == null ? "Massai" : label);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
        return true;
      } catch (Throwable error) { return false; }
    }

    /** The torch, for finding things in the dark with no signal. */
    @JavascriptInterface public boolean torch(boolean on) {
      try {
        CameraManager cameras = getSystemService(CameraManager.class);
        if (cameras == null) return false;
        for (String id : cameras.getCameraIdList()) {
          CameraCharacteristics info = cameras.getCameraCharacteristics(id);
          Boolean flash = info.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
          Integer facing = info.get(CameraCharacteristics.LENS_FACING);
          if (flash != null && flash && facing != null && facing == CameraCharacteristics.LENS_FACING_BACK) {
            cameras.setTorchMode(id, on);
            return true;
          }
        }
      } catch (Throwable ignored) { }
      return false;
    }

    /** Open the phone's own settings, by panel name. */
    @JavascriptInterface public boolean settings(String panel) {
      try {
        String action = Settings.ACTION_SETTINGS;
        String name = panel == null ? "" : panel.toLowerCase(Locale.ROOT);
        if (name.contains("wifi")) action = Settings.ACTION_WIFI_SETTINGS;
        else if (name.contains("bluetooth")) action = Settings.ACTION_BLUETOOTH_SETTINGS;
        else if (name.contains("battery")) action = Settings.ACTION_BATTERY_SAVER_SETTINGS;
        else if (name.contains("storage")) action = Settings.ACTION_INTERNAL_STORAGE_SETTINGS;
        else if (name.contains("accessibility")) action = Settings.ACTION_ACCESSIBILITY_SETTINGS;
        else if (name.contains("notification access")) action = Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS;
        else if (name.contains("battery optim")) action = Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS;
        else if (name.contains("notif")) action = Settings.ACTION_APP_NOTIFICATION_SETTINGS;
        else if (name.contains("app") && name.contains("massai")) action = Settings.ACTION_APPLICATION_DETAILS_SETTINGS;
        Intent intent = new Intent(action);
        if (action.equals(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)) {
          intent.setData(Uri.parse("package:" + getPackageName()));
        }
        if (action.equals(Settings.ACTION_APP_NOTIFICATION_SETTINGS)) {
          intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
        return true;
      } catch (Throwable error) { return false; }
    }

    /** The phone's own storage, and what Massai is using of it: total|free|cache|app bytes. */
    @JavascriptInterface public String storage() {
      try {
        File data = getFilesDir();
        StatFs stats = new StatFs(data.getAbsolutePath());
        long total = stats.getBlockCountLong() * stats.getBlockSizeLong();
        long free = stats.getAvailableBlocksLong() * stats.getBlockSizeLong();
        return total + "|" + free + "|" + dirSize(getCacheDir()) + "|" + dirSize(data);
      } catch (Throwable error) { return "error"; }
    }

    /** Empty Massai's own cache: the only storage it is allowed to clean on its own. */
    @JavascriptInterface public long cleanCache() {
      try { return emptyDir(getCacheDir()); } catch (Throwable error) { return -1; }
    }

    private long dirSize(File file) {
      if (file == null || !file.exists()) return 0;
      if (file.isFile()) return file.length();
      File[] children = file.listFiles();
      long total = 0;
      if (children != null) for (File child : children) total += dirSize(child);
      return total;
    }

    private long emptyDir(File dir) {
      if (dir == null || !dir.exists()) return 0;
      long freed = 0;
      File[] children = dir.listFiles();
      if (children == null) return 0;
      for (File child : children) {
        freed += dirSize(child);
        deleteTree(child);
      }
      return freed;
    }

    private void deleteTree(File file) {
      if (file.isDirectory()) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
      }
      //noinspection ResultOfMethodCallIgnored
      file.delete();
    }

    /** Hands-free on or off. Off means one turn per tap; on means it keeps listening. */
    @JavascriptInterface public void setHandsFree(boolean on) {
      setHandsFreeState(on);
    }

    /** Installed launcher apps, so the macro builder can offer a real picker. */
    @JavascriptInterface public String listApps() {
      try {
        android.content.Intent main = new android.content.Intent(android.content.Intent.ACTION_MAIN);
        main.addCategory(android.content.Intent.CATEGORY_LAUNCHER);
        java.util.List<android.content.pm.ResolveInfo> apps = getPackageManager().queryIntentActivities(main, 0);
        java.util.List<String> seen = new java.util.ArrayList<>();
        org.json.JSONArray out = new org.json.JSONArray();
        java.util.Collections.sort(apps, new java.util.Comparator<android.content.pm.ResolveInfo>() {
          public int compare(android.content.pm.ResolveInfo a, android.content.pm.ResolveInfo b) {
            String la = String.valueOf(a.loadLabel(getPackageManager())).toLowerCase(java.util.Locale.ROOT);
            String lb = String.valueOf(b.loadLabel(getPackageManager())).toLowerCase(java.util.Locale.ROOT);
            return la.compareTo(lb);
          }
        });
        for (android.content.pm.ResolveInfo info : apps) {
          if (info.activityInfo == null) continue;
          String pkg = info.activityInfo.packageName;
          if (pkg.equals(getPackageName()) || seen.contains(pkg)) continue;
          seen.add(pkg);
          JSONObject row = new JSONObject();
          row.put("label", String.valueOf(info.loadLabel(getPackageManager())));
          row.put("package", pkg);
          out.put(row);
        }
        return out.toString();
      } catch (Throwable error) { return "[]"; }
    }

    /** App-open triggers: the macro builder pushes them here; the accessibility service reads them. */
    @JavascriptInterface public void setAutomationTriggers(String json) {
      try {
        if (json == null || json.length() > 20000) return;
        new org.json.JSONArray(json);
        getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_triggers", json).apply();
      } catch (Throwable ignored) { }
    }

    @JavascriptInterface public String automationTriggers() {
      try { return getSharedPreferences("massai", MODE_PRIVATE).getString("automation_triggers", "[]"); } catch (Throwable ignored) { return "[]"; }
    }

    /** Time-of-day triggers: the service checks these while accessibility is connected. */
    @JavascriptInterface public void setAutomationSchedules(String json) {
      try {
        if (json == null || json.length() > 20000) return;
        new org.json.JSONArray(json);
        getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_schedules", json).apply();
      } catch (Throwable ignored) { }
    }

    @JavascriptInterface public String automationSchedules() {
      try { return getSharedPreferences("massai", MODE_PRIVATE).getString("automation_schedules", "[]"); } catch (Throwable ignored) { return "[]"; }
    }

    /** Life-event triggers: boot, unlock, headphones. */
    @JavascriptInterface public void setAutomationEventTriggers(String json) {
      try {
        if (json == null || json.length() > 20000) return;
        new org.json.JSONArray(json);
        getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_event_triggers", json).apply();
      } catch (Throwable ignored) { }
    }

    @JavascriptInterface public String automationEventTriggers() {
      try { return getSharedPreferences("massai", MODE_PRIVATE).getString("automation_event_triggers", "[]"); } catch (Throwable ignored) { return "[]"; }
    }

    /** Screen-text triggers: matched by the accessibility service while it sees the screen. */
    @JavascriptInterface public void setAutomationTextTriggers(String json) {
      try {
        if (json == null || json.length() > 20000) return;
        new org.json.JSONArray(json);
        getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_text_triggers", json).apply();
      } catch (Throwable ignored) { }
    }

    @JavascriptInterface public String automationTextTriggers() {
      try { return getSharedPreferences("massai", MODE_PRIVATE).getString("automation_text_triggers", "[]"); } catch (Throwable ignored) { return "[]"; }
    }

    /** Charger/battery triggers: stored for the receiver to match locally. */
    @JavascriptInterface public void setAutomationPowerTriggers(String json) {
      try {
        if (json == null || json.length() > 20000) return;
        new org.json.JSONArray(json);
        getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_power_triggers", json).apply();
      } catch (Throwable ignored) { }
    }

    @JavascriptInterface public String automationPowerTriggers() {
      try { return getSharedPreferences("massai", MODE_PRIVATE).getString("automation_power_triggers", "[]"); } catch (Throwable ignored) { return "[]"; }
    }

    /** Notification triggers: stored for the listener service to match locally. */
    @JavascriptInterface public void setAutomationNotificationTriggers(String json) {
      try {
        if (json == null || json.length() > 20000) return;
        new org.json.JSONArray(json);
        getSharedPreferences("massai", MODE_PRIVATE).edit().putString("automation_notify_triggers", json).apply();
      } catch (Throwable ignored) { }
    }

    @JavascriptInterface public String automationNotificationTriggers() {
      try { return getSharedPreferences("massai", MODE_PRIVATE).getString("automation_notify_triggers", "[]"); } catch (Throwable ignored) { return "[]"; }
    }

    @JavascriptInterface public boolean notificationAccessGranted() {
      try { return MassaiNotificationListener.granted(MainActivity.this); } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public void openNotificationSettings() {
      try { MassaiNotificationListener.openAccess(MainActivity.this); } catch (Throwable ignored) { }
    }

    /** The trigger-run log the page shows next to manual runs. */
    /** The package currently in front, as last seen by the accessibility service. */
    @JavascriptInterface public String foregroundApp() {
      try { return MassaiAutomationService.foregroundApp(); } catch (Throwable ignored) { return ""; }
    }

    // --- device control: root, brightness, wi-fi settings, do not disturb, screen wake ----------

    /** Root status: is a superuser binary present, and has the person switched root actions on? */
    @JavascriptInterface public String rootStatus() {
      JSONObject out = new JSONObject();
      try {
        boolean enabled = getSharedPreferences("massai", MODE_PRIVATE).getBoolean("root_mode", false);
        boolean checked = getSharedPreferences("massai", MODE_PRIVATE).getBoolean("root_checked", false);
        boolean ok = getSharedPreferences("massai", MODE_PRIVATE).getBoolean("root_ok", false) || rootBinaryFound();
        out.put("rooted", ok);
        out.put("enabled", enabled);
        out.put("checked", checked);
      } catch (Throwable ignored) { }
      return out.toString();
    }

    /** Ask for superuser once (the prompt appears on the phone) and remember the answer. */
    @JavascriptInterface public boolean rootCheck() {
      boolean ok = false;
      try {
        Process process = new ProcessBuilder("su", "-c", "id").redirectErrorStream(true).start();
        ok = process.waitFor(5, java.util.concurrent.TimeUnit.SECONDS) && process.exitValue() == 0;
        if (!ok) { try { process.destroy(); } catch (Throwable ignored) { } }
        byte[] buffer = new byte[128];
        try { java.io.InputStream in = process.getInputStream(); int read = in.read(buffer); if (read > 0) { ok = ok || new String(buffer, 0, read).indexOf("uid=0") >= 0; } } catch (Throwable ignored) { }
      } catch (Throwable ignored) { ok = false; }
      try { getSharedPreferences("massai", MODE_PRIVATE).edit().putBoolean("root_checked", true).putBoolean("root_ok", ok).apply(); } catch (Throwable ignored) { }
      return ok;
    }

    @JavascriptInterface public boolean setRootMode(boolean on) {
      try { getSharedPreferences("massai", MODE_PRIVATE).edit().putBoolean("root_mode", on).apply(); } catch (Throwable ignored) { }
      return on;
    }

    private boolean rootBinaryFound() {
      String[] paths = {"/system/bin/su", "/system/xbin/su", "/sbin/su", "/su/bin/su", "/system/sbin/su", "/vendor/bin/su", "/debug_ramdisk/su"};
      for (String path : paths) { try { if (new java.io.File(path).exists()) return true; } catch (Throwable ignored) { } }
      return false;
    }

    /** Shizuku: ADB-level shell without root once the person installs and starts it. */
    @JavascriptInterface public String shizukuStatus() {
      JSONObject out = new JSONObject();
      try {
        out.put("installed", ShizukuBridge.installed(MainActivity.this));
        out.put("running", ShizukuBridge.running());
        out.put("permission", ShizukuBridge.hasPermission());
      } catch (Throwable ignored) { }
      return out.toString();
    }

    @JavascriptInterface public boolean requestShizuku() {
      runOnUiThread(() -> { try { ShizukuBridge.requestPermission(); } catch (Throwable ignored) { } });
      return true;
    }

    @JavascriptInterface public void openShizukuPage() {
      try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://shizuku.rikka.app/"))); } catch (Throwable ignored) { }
    }

    @JavascriptInterface public boolean writeSettingsAllowed() {
      try { return android.provider.Settings.System.canWrite(MainActivity.this); } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public void openWriteSettings() {
      try {
        Intent intent = new Intent(android.provider.Settings.ACTION_MANAGE_WRITE_SETTINGS);
        intent.setData(android.net.Uri.parse("package:" + getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
      } catch (Throwable ignored) { }
    }

    @JavascriptInterface public int brightness() {
      try { return Math.round(android.provider.Settings.System.getInt(getContentResolver(), android.provider.Settings.System.SCREEN_BRIGHTNESS, 128) / 255f * 100f); } catch (Throwable ignored) { return -1; }
    }

    @JavascriptInterface public boolean setBrightness(int percent) {
      try {
        if (!writeSettingsAllowed()) { openWriteSettings(); return false; }
        int value = Math.max(1, Math.min(255, Math.round(Math.max(0, Math.min(100, percent)) / 100f * 255f)));
        android.provider.Settings.System.putInt(getContentResolver(), android.provider.Settings.System.SCREEN_BRIGHTNESS, value);
        return true;
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public boolean dndAccess() {
      try {
        android.app.NotificationManager manager = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        return manager != null && manager.isNotificationPolicyAccessGranted();
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public void openDndSettings() {
      try { startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)); } catch (Throwable ignored) { }
    }

    @JavascriptInterface public boolean setDnd(boolean on) {
      try {
        android.app.NotificationManager manager = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager == null || !manager.isNotificationPolicyAccessGranted()) { openDndSettings(); return false; }
        manager.setInterruptionFilter(on ? android.app.NotificationManager.INTERRUPTION_FILTER_NONE : android.app.NotificationManager.INTERRUPTION_FILTER_ALL);
        return true;
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public boolean wakeScreen() {
      try {
        android.os.PowerManager power = (android.os.PowerManager) getSystemService(POWER_SERVICE);
        if (power == null) return false;
        android.os.PowerManager.WakeLock lock = power.newWakeLock(android.os.PowerManager.FULL_WAKE_LOCK | android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP, "massai:wake");
        lock.acquire(4000);
        return true;
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public int thermalStatus() {
      try {
        if (android.os.Build.VERSION.SDK_INT < 29) return 0;
        android.os.PowerManager power = (android.os.PowerManager) getSystemService(POWER_SERVICE);
        return power == null ? 0 : power.getCurrentThermalStatus();
      } catch (Throwable ignored) { return 0; }
    }

    @JavascriptInterface public boolean charging() {
      try {
        android.content.Intent intent = registerReceiver(null, new android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED));
        if (intent == null) return false;
        int status = intent.getIntExtra(android.os.BatteryManager.EXTRA_STATUS, -1);
        return status == android.os.BatteryManager.BATTERY_STATUS_CHARGING || status == android.os.BatteryManager.BATTERY_STATUS_FULL;
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public boolean screenOn() {
      try {
        android.os.PowerManager power = (android.os.PowerManager) getSystemService(POWER_SERVICE);
        return power != null && power.isInteractive();
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public boolean headphones() {
      try {
        android.media.AudioManager audio = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
        return audio != null && audio.isWiredHeadsetOn();
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public boolean vibrate(int ms) {
      try {
        android.os.Vibrator vibrator = (android.os.Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (vibrator == null) return false;
        vibrator.vibrate(Math.max(20, Math.min(3000, ms)));
        return true;
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public String takeScreenshot() {
      try { return MassaiAutomationService.captureScreen(); } catch (Throwable ignored) { return ""; }
    }

    /** Whether the phone is on wifi right now - used by macro conditions. */
    @JavascriptInterface public boolean wifiState() {
      try {
        android.net.ConnectivityManager manager = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        android.net.Network network = manager == null ? null : manager.getActiveNetwork();
        if (network == null) return false;
        android.net.NetworkCapabilities caps = manager.getNetworkCapabilities(network);
        return caps != null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI);
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public String automationRunLog() {
      try { return getSharedPreferences("massai", MODE_PRIVATE).getString("automation_run_log", "[]"); } catch (Throwable ignored) { return "[]"; }
    }

    /** Auto-skip YouTube ads: the page asks the bridge, the accessibility service does the tap. */
    @JavascriptInterface public String autoSkipStatus() {
      JSONObject out = new JSONObject();
      try {
        out.put("supported", true);
        out.put("enabled", getSharedPreferences("massai", MODE_PRIVATE).getBoolean("auto_skip_ads", true));
        out.put("serviceEnabled", accessibilityServiceEnabled());
      } catch (Throwable ignored) { }
      return out.toString();
    }

    @JavascriptInterface public boolean setAutoSkip(boolean on) {
      try { getSharedPreferences("massai", MODE_PRIVATE).edit().putBoolean("auto_skip_ads", on).apply(); } catch (Throwable ignored) { }
      return on;
    }

    @JavascriptInterface public void openAccessibilitySettings() {
      try { startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); } catch (Throwable ignored) { }
    }

    @JavascriptInterface public boolean openYouTube() {
      try {
        Intent launch = getPackageManager().getLaunchIntentForPackage("com.google.android.youtube");
        if (launch != null) { launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(launch); return true; }
      } catch (Throwable ignored) { }
      try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://m.youtube.com"))); return true; } catch (Throwable ignored) { return false; }
    }

    private boolean accessibilityServiceEnabled() {
      try {
        String enabled = Settings.Secure.getString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        return enabled != null && enabled.contains(getPackageName()) && enabled.contains("MassaiAutomationService");
      } catch (Throwable ignored) { return false; }
    }

    @JavascriptInterface public boolean handsFree() {
      return handsFree;
    }

    /** Press and keep holding: the microphone stays on until release. */
    @JavascriptInterface public boolean holdTalkStart() {
      earsPaused = false;
      earFailures = 0;
      earBackoffUntil = 0;
      holdTalking = true;
      if (recognizer == null) return false;
      try { if (listening) recognizer.cancel(); } catch (Throwable ignored) { }
      listening = false;
      listen();
      return true;
    }

    /** Release: finish this turn and go quiet (unless live chat or the wake word is on). */
    @JavascriptInterface public void holdTalkEnd() {
      holdTalking = false;
      try { if (listening && recognizer != null) recognizer.stopListening(); } catch (Throwable ignored) { }
    }

    /** Live chat: continuous conversation, on or off. */
    @JavascriptInterface public void setLiveChat(boolean on) { setHandsFreeState(on); }
    @JavascriptInterface public boolean liveChat() { return handsFree; }

    /** Wake word: whether saying "Massai" is heard while the mind is on screen. */
    @JavascriptInterface public void setWakeWordOn(boolean on) {
      wakeWordOn = on;
      try { getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("wake_word_on", on).apply(); } catch (Throwable ignored) { }
      if (on) {
        earsPaused = false;
        earFailures = 0;
        earBackoffUntil = 0;
        if (recognizer != null && !listening) listen();
      } else if (!handsFree) {
        try { if (recognizer != null) recognizer.cancel(); } catch (Throwable ignored) { }
        listening = false;
      }
    }
    @JavascriptInterface public boolean wakeWordOn() { return wakeWordOn; }

    /** One turn, now: this is what the mic button and the assist gesture do. */
    @JavascriptInterface public boolean listenNow() {
      earsPaused = false;
      earFailures = 0;
      earBackoffUntil = 0;
      // A tap is a barge-in: the voice stops first, then the ears open.
      speakingAloud = false;
      stopBargeMonitor();
      runOnUiThread(() -> { try { if (voice != null) voice.stop(); } catch (Throwable ignored) { } });
      if (recognizer == null) return false;
      try { if (listening) recognizer.cancel(); } catch (Throwable ignored) { }
      listening = false;
      listen();
      return true;
    }

    /** The chosen wake word, so the page and the phone agree. */
    @JavascriptInterface public void setWakeWord(String word) {
      try {
        String clean = word == null ? "massai" : word.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9 ]", "");
        if (clean.isEmpty()) clean = "massai";
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("wake_word", clean).apply();
      } catch (Throwable ignored) { }
    }

    @JavascriptInterface public String wakeWord() {
      try { return getSharedPreferences(PREFS, MODE_PRIVATE).getString("wake_word", "massai"); }
      catch (Throwable error) { return "massai"; }
    }

    /** The transcriptions of the chosen word, learned from the person saying it. */
    @JavascriptInterface public void setWakeVariants(String variants) {
      try {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("wake_variants", variants == null ? "" : variants).apply();
      } catch (Throwable ignored) { }
    }

    /** Start a memo. The file lives in the app's cache until it is transcribed. */
    @JavascriptInterface public boolean startMemo() {
      try {
        if (recorder != null) return false;
        File file = new File(getCacheDir(), "memo-" + System.currentTimeMillis() + ".m4a");
        MediaRecorder next = new MediaRecorder();
        next.setAudioSource(MediaRecorder.AudioSource.MIC);
        next.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        next.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
        next.setAudioEncodingBitRate(64000);
        next.setAudioSamplingRate(16000);
        next.setMaxDuration(90_000);
        next.setOutputFile(file.getAbsolutePath());
        next.prepare();
        next.start();
        recorder = next;
        memoFile = file;
        return true;
      } catch (Throwable error) {
        recorder = null;
        memoFile = null;
        return false;
      }
    }

    /** Stop the memo and hand the audio back as base64, for transcription. */
    @JavascriptInterface public String stopMemo() {
      try {
        if (recorder == null || memoFile == null) return "none";
        try { recorder.stop(); } catch (Throwable ignored) { }
        try { recorder.release(); } catch (Throwable ignored) { }
        recorder = null;
        File file = memoFile;
        memoFile = null;
        if (!file.exists()) return "none";
        byte[] audio = new byte[(int) file.length()];
        FileInputStream in = new FileInputStream(file);
        int read = in.read(audio);
        in.close();
        //noinspection ResultOfMethodCallIgnored
        file.delete();
        if (read <= 0) return "none";
        return Base64.encodeToString(audio, Base64.NO_WRAP);
      } catch (Throwable error) {
        return "error";
      }
    }

    /** What is playing, from the phone's own media sessions (needs notification access). */
    @JavascriptInterface public String nowPlaying() {
      try {
        if (!MassaiNotificationListener.granted(MainActivity.this)) return "permission";
        MediaSessionManager manager = getSystemService(MediaSessionManager.class);
        if (manager == null) return "none";
        ComponentName listener = new ComponentName(MainActivity.this, MassaiNotificationListener.class);
        java.util.List<MediaController> sessions = manager.getActiveSessions(listener);
        for (MediaController controller : sessions) {
          android.media.MediaMetadata metadata = controller.getMetadata();
          if (metadata == null) continue;
          String title = metadata.getString(android.media.MediaMetadata.METADATA_KEY_TITLE);
          String artist = metadata.getString(android.media.MediaMetadata.METADATA_KEY_ARTIST);
          if (title == null && artist == null) continue;
          String packageName = controller.getPackageName();
          return (title == null ? "" : title) + "|" + (artist == null ? "" : artist) + "|" + (packageName == null ? "" : packageName);
        }
        return "none";
      } catch (Throwable error) { return "error"; }
    }

    /** Memory, in the phone's own numbers: total|available|lowMemory. */
    @JavascriptInterface public String memory() {
      try {
        ActivityManager manager = getSystemService(ActivityManager.class);
        if (manager == null) return "error";
        ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
        manager.getMemoryInfo(info);
        return info.totalMem + "|" + info.availMem + "|" + (info.lowMemory ? "1" : "0");
      } catch (Throwable error) { return "error"; }
    }

    /** Is this phone rooted? Deeper care is offered only when it is true. */
    @JavascriptInterface public boolean rooted() {
      try {
        String[] paths = {"/system/bin/su", "/system/xbin/su", "/sbin/su", "/system/sd/xbin/su", "/data/local/xbin/su", "/data/local/bin/su", "/system/app/Superuser.apk", "/system/app/SuperSU"};
        for (String path : paths) if (new File(path).exists()) return true;
        String tags = android.os.Build.TAGS;
        if (tags != null && tags.contains("test-keys")) return true;
        return new File("/system/bin/failsafe/su").exists();
      } catch (Throwable error) { return false; }
    }

    /** The heaviest processes, with root only. Never automatic: the person asks. */
    @JavascriptInterface public String heavyProcesses() {
      if (!rooted()) return "noroot";
      try {
        Process process = Runtime.getRuntime().exec(new String[]{"su", "-c", "ps -A -o PID,RSS,ARGS --sort=-RSS 2>/dev/null | head -n 14"});
        BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) {
          String trimmed = line.trim();
          if (trimmed.isEmpty()) continue;
          String[] parts = trimmed.split("\\s+", 3);
          if (parts.length < 3) continue;
          try { Long.parseLong(parts[0].trim()); } catch (Throwable notANumber) { continue; }
          if (out.length() > 0) out.append(';');
          out.append(parts[0]).append('|').append(parts[1]).append('|').append(parts[2].replace(';', ' '));
          if (out.length() > 900) break;
        }
        reader.close();
        try { process.waitFor(); } catch (Throwable ignored) { }
        return out.length() == 0 ? "none" : out.toString();
      } catch (Throwable error) { return "error"; }
    }

    /** Stop one package, with root only, and only when named explicitly. */
    @JavascriptInterface public boolean stopApp(String packageName) {
      if (!rooted() || packageName == null) return false;
      String pkg = packageName.trim();
      if (!pkg.matches("[a-zA-Z0-9._]{3,80}")) return false;
      try {
        Process process = Runtime.getRuntime().exec(new String[]{"su", "-c", "am force-stop " + pkg});
        process.waitFor();
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Whether the person has granted Massai's hands (the accessibility service). */
    @JavascriptInterface public boolean automationGranted() {
      return MassaiAutomationService.granted(MainActivity.this);
    }

    /** Open the one screen that grants them. */
    @JavascriptInterface public boolean openAutomationSettings() {
      return MassaiAutomationService.openSettings(MainActivity.this);
    }

    /** Run a small automation script: a JSON array of steps. Only what the person asked for. */
    @JavascriptInterface public boolean automate(String script) {
      if (script == null || script.length() > 20000 || !MassaiAutomationService.available()) return false;
      MassaiAutomationService.run(script);
      return true;
    }

    @JavascriptInterface public void automationStop() {
      MassaiAutomationService.stop();
    }

    /** Family rules from the page: blocked apps, bedtime, screen-time cap. Enforced by the service. */
    @JavascriptInterface public boolean setGuardRules(String json) {
      try {
        if (json == null) return false;
        org.json.JSONObject rules = new org.json.JSONObject(json);
        org.json.JSONArray blocked = rules.optJSONArray("blockedApps");
        StringBuilder list = new StringBuilder();
        if (blocked != null) for (int i = 0; i < blocked.length(); i += 1) {
          String entry = String.valueOf(blocked.opt(i)).trim().toLowerCase(java.util.Locale.ROOT);
          if (entry.length() == 0) continue;
          if (list.length() > 0) list.append("\u0001");
          list.append(entry);
        }
        String bedtime = rules.optString("bedtime", "");
        String[] parts = bedtime.split(":");
        long bedMin = -1, wakeMin = -1;
        if (parts.length >= 2) {
          try { bedMin = Long.parseLong(parts[0].trim()) * 60 + Long.parseLong(parts[1].trim()); } catch (Throwable ignored) { }
          String wake = rules.optString("wake", "07:00");
          String[] wakeParts = wake.split(":");
          try { wakeMin = Long.parseLong(wakeParts[0].trim()) * 60 + Long.parseLong(wakeParts[1].trim()); } catch (Throwable ignored) { }
        }
        int screen = rules.optInt("screenTimeMinutes", -1);
        boolean allowMode = rules.optBoolean("allowMode", false);
        boolean bedtimeLock = rules.optBoolean("bedtimeLock", false);
        StringBuilder allowedList = new StringBuilder();
        org.json.JSONArray allowed = rules.optJSONArray("allowedApps");
        if (allowed != null) for (int i = 0; i < allowed.length(); i += 1) {
          String entry = String.valueOf(allowed.opt(i)).trim().toLowerCase(java.util.Locale.ROOT);
          if (entry.length() == 0) continue;
          if (allowedList.length() > 0) allowedList.append("\u0001");
          allowedList.append(entry);
        }
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("guard_rules", json).apply();
        boolean schoolLock = rules.optBoolean("schoolMode", false);
        MassaiAutomationService.setGuard(list.toString(), allowedList.toString(), allowMode, bedMin, wakeMin, screen, bedtimeLock, schoolLock);
        return true;
      } catch (Throwable error) { return false; }
    }

    /** What the safety net is doing right now, for the parental panel. */
    @JavascriptInterface public String guardStatus() {
      String summary = MassaiAutomationService.guardSummary();
      boolean granted = MassaiAutomationService.granted(MainActivity.this);
      return (granted ? "on" : "off") + "|" + summary;
    }

    /** Per-app usage history (top 15 by minutes today) for the parent feed. */
    @JavascriptInterface public String usageHistory() {
      return MassaiAutomationService.usageHistoryJson();
    }

    /** Last known location as "lat,lon", or "perm" when the permission is missing. */
    @JavascriptInterface public String locationCheck() {
      try {
        String fine = android.Manifest.permission.ACCESS_FINE_LOCATION;
        if (checkSelfPermission(fine) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
          runOnUiThread(() -> requestPermissions(new String[]{fine, android.Manifest.permission.ACCESS_COARSE_LOCATION}, 711));
          return "perm";
        }
        android.location.LocationManager manager = (android.location.LocationManager) getSystemService(android.content.Context.LOCATION_SERVICE);
        if (manager == null) return "none";
        android.location.Location best = null;
        for (String provider : java.util.Arrays.asList(android.location.LocationManager.GPS_PROVIDER, android.location.LocationManager.NETWORK_PROVIDER, android.location.LocationManager.PASSIVE_PROVIDER)) {
          try {
            android.location.Location loc = manager.getLastKnownLocation(provider);
            if (loc != null && (best == null || loc.getTime() > best.getTime())) best = loc;
          } catch (Throwable ignored) { }
        }
        return best == null ? "none" : best.getLatitude() + "," + best.getLongitude();
      } catch (Throwable error) { return "none"; }
    }

    /** One-time unlock of settings after the parent PIN, for 60 seconds. */
    @JavascriptInterface public void parentOverride() { MassaiAutomationService.parentOverride(); }

    /** Minutes of screen time today, from Android usage stats; -1 when permission is missing. */
    @JavascriptInterface public String usageMinutes() {
      int minutes = MassaiAutomationService.usageToday();
      boolean has = false;
      try {
        android.app.usage.UsageStatsManager manager = (android.app.usage.UsageStatsManager) getSystemService(android.content.Context.USAGE_STATS_SERVICE);
        if (manager != null) { List<android.app.usage.UsageStats> probe = manager.queryUsageStats(android.app.usage.UsageStatsManager.INTERVAL_DAILY, System.currentTimeMillis() - 60000L, System.currentTimeMillis()); has = probe != null; }
      } catch (Throwable ignored) { }
      return (has ? String.valueOf(minutes) : "-1");
    }

    /** Root firewall: point the blocked domains at 127.0.0.1 in the hosts file, between markers. */
    @JavascriptInterface public boolean rootHostsApply(String jsonDomains) {
      try {
        java.util.List<String> domains = new java.util.ArrayList<String>();
        if (jsonDomains != null) {
          org.json.JSONArray array = new org.json.JSONArray(jsonDomains);
          for (int i = 0; i < array.length(); i += 1) {
            String domain = String.valueOf(array.opt(i)).trim().toLowerCase(java.util.Locale.ROOT);
            if (domain.length() > 0 && !domains.contains(domain)) domains.add(domain);
          }
        }
        StringBuilder script = new StringBuilder();
        script.append("mount -o rw,remount /system 2>/dev/null;");
        script.append("sed -i '/# MASS AI BEGIN/,/# MASS AI END/d' /system/etc/hosts 2>/dev/null;");
        script.append("echo '# MASS AI BEGIN' >> /system/etc/hosts;");
        for (String domain : domains) script.append("echo '127.0.0.1 ").append(domain).append("' >> /system/etc/hosts;");
        script.append("echo '# MASS AI END' >> /system/etc/hosts;");
        script.append("mount -o ro,remount /system 2>/dev/null;");
        Process process = Runtime.getRuntime().exec(new String[]{"su", "-c", script.toString()});
        process.waitFor();
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Remove the Massai section of the hosts file, restoring the original. */
    @JavascriptInterface public boolean rootHostsRestore() {
      try {
        String script = "mount -o rw,remount /system 2>/dev/null; sed -i '/# MASS AI BEGIN/,/# MASS AI END/d' /system/etc/hosts 2>/dev/null; mount -o ro,remount /system 2>/dev/null;";
        Process process = Runtime.getRuntime().exec(new String[]{"su", "-c", script});
        process.waitFor();
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Open the usage-access screen, once, so the screen-time cap can count minutes. */
    @JavascriptInterface public boolean openUsageSettings() {
      try {
        android.content.Intent intent = new android.content.Intent(android.provider.Settings.ACTION_USAGE_ACCESS_SETTINGS);
        intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
        return true;
      } catch (Throwable error) { return false; }
    }

    /** What this device is, for choosing a local model it can actually run. */
    @JavascriptInterface public String deviceProfile() {
      try {
        int cores = Runtime.getRuntime().availableProcessors();
        ActivityManager manager = getSystemService(ActivityManager.class);
        ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
        String memory = "0|0";
        if (manager != null) {
          manager.getMemoryInfo(info);
          memory = Math.round(info.totalMem / 1073741824.0 * 10) / 10.0 + "|" + Math.round(info.availMem / 1073741824.0 * 10) / 10.0;
        }
        String abi = android.os.Build.SUPPORTED_ABIS.length > 0 ? android.os.Build.SUPPORTED_ABIS[0] : "";
        return cores + "|" + memory + "|" + Build.VERSION.SDK_INT + "|" + abi + "|" + android.os.Build.MODEL;
      } catch (Throwable error) { return "error"; }
    }

    /** Download a local model pack into the app's own storage, with a system notification. */
    @JavascriptInterface public String startModelDownload(String url, String name) {
      try {
        if (url == null || !url.startsWith("https://huggingface.co/")) return "badurl";
        String file = (name == null ? "model.gguf" : name).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9._-]", "-");
        if (!file.endsWith(".gguf")) file = file + ".gguf";
        DownloadManager manager = getSystemService(DownloadManager.class);
        if (manager == null) return "error";
        DownloadManager.Request request = new DownloadManager.Request(android.net.Uri.parse(url))
            .setTitle("Massai model: " + file)
            .setDescription("a local model pack, kept on this phone")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalFilesDir(MainActivity.this, android.os.Environment.DIRECTORY_DOWNLOADS, "models/" + file)
            .setAllowedOverMetered(true);
        long id = manager.enqueue(request);
        String saved = getSharedPreferences(PREFS, MODE_PRIVATE).getString("model_downloads", "");
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("model_downloads", saved + id + "|" + file + ";").apply();
        return String.valueOf(id);
      } catch (Throwable error) { return "error"; }
    }

    /** How the downloads are doing: name|status|downloaded|total;… */
    @JavascriptInterface public String modelDownloads() {
      try {
        String saved = getSharedPreferences(PREFS, MODE_PRIVATE).getString("model_downloads", "");
        if (saved == null || saved.isEmpty()) return "";
        DownloadManager manager = getSystemService(DownloadManager.class);
        if (manager == null) return "";
        StringBuilder out = new StringBuilder();
        for (String entry : saved.split(";")) {
          if (entry.trim().isEmpty()) continue;
          String[] parts = entry.split("\\|", 2);
          if (parts.length < 2) continue;
          long id;
          try { id = Long.parseLong(parts[0]); } catch (Throwable error) { continue; }
          android.database.Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(id));
          if (cursor == null) continue;
          if (cursor.moveToFirst()) {
            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            long done = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            if (out.length() > 0) out.append(';');
            out.append(parts[1]).append('|').append(status).append('|').append(done).append('|').append(total);
          }
          cursor.close();
        }
        return out.toString();
      } catch (Throwable error) { return "error"; }
    }

    /** Model packs already on this phone: name|bytes;… */
    @JavascriptInterface public String installedModels() {
      try {
        java.io.File dir = new java.io.File(getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS), "models");
        if (!dir.exists()) return "";
        java.io.File[] files = dir.listFiles();
        if (files == null) return "";
        StringBuilder out = new StringBuilder();
        for (java.io.File file : files) {
          if (!file.getName().endsWith(".gguf")) continue;
          if (out.length() > 0) out.append(';');
          out.append(file.getName()).append('|').append(file.length());
        }
        return out.toString();
      } catch (Throwable error) { return "error"; }
    }

    /** Delete a pack the person no longer wants. */
    @JavascriptInterface public boolean deleteModel(String name) {
      try {
        String file = (name == null ? "" : name).replaceAll("[^a-zA-Z0-9._-]", "-");
        java.io.File dir = new java.io.File(getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS), "models");
        java.io.File target = new java.io.File(dir, file);
        return target.exists() && target.delete();
      } catch (Throwable error) { return false; }
    }

    /**
     * Listen without pausing music. The system recogniser takes audio focus; a plain
     * AudioRecord does not. Echo cancellation is switched on where the phone offers it,
     * so the music coming out of the speaker is subtracted instead of transcribed.
     */
    @JavascriptInterface public boolean musicListenStart() {
      try {
        if (freeRecording) return false;
        int minimum = AudioRecord.getMinBufferSize(FREE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minimum <= 0) minimum = 4096;
        AudioRecord record = new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, FREE_RATE,
            AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(minimum, 8192));
        if (record.getState() != AudioRecord.STATE_INITIALIZED) { record.release(); return false; }
        try { if (AcousticEchoCanceler.isAvailable()) { AcousticEchoCanceler aec = AcousticEchoCanceler.create(record.getAudioSessionId()); if (aec != null) aec.setEnabled(true); } } catch (Throwable ignored) { }
        try { if (NoiseSuppressor.isAvailable()) { NoiseSuppressor ns = NoiseSuppressor.create(record.getAudioSessionId()); if (ns != null) ns.setEnabled(true); } } catch (Throwable ignored) { }
        freeBuffer.reset();
        freeRecorder = record;
        freeRecording = true;
        record.startRecording();
        final long deadline = System.currentTimeMillis() + 30000;
        freeThread = new Thread(() -> {
          byte[] chunk = new byte[3200];
          while (freeRecording && System.currentTimeMillis() < deadline) {
            int read = record.read(chunk, 0, chunk.length);
            if (read > 0) { synchronized (freeBuffer) { freeBuffer.write(chunk, 0, read); } }
          }
        });
        freeThread.start();
        return true;
      } catch (Throwable error) {
        freeRecording = false;
        try { if (freeRecorder != null) freeRecorder.release(); } catch (Throwable ignored) { }
        freeRecorder = null;
        return false;
      }
    }

    /** Stop and hand back a WAV, base64, for transcription. Music never paused. */
    @JavascriptInterface public String musicListenStop() {
      try {
        if (!freeRecording) return "none";
        freeRecording = false;
        if (freeThread != null) { try { freeThread.join(600); } catch (Throwable ignored) { } freeThread = null; }
        try { if (freeRecorder != null) { freeRecorder.stop(); freeRecorder.release(); } } catch (Throwable ignored) { }
        freeRecorder = null;
        byte[] pcm;
        synchronized (freeBuffer) { pcm = freeBuffer.toByteArray(); }
        if (pcm.length < 3200) return "none";
        return Base64.encodeToString(wavOf(pcm), Base64.NO_WRAP);
      } catch (Throwable error) {
        return "error";
      }
    }

    /** A minimal 16 kHz mono PCM WAV around the captured bytes. */
    private byte[] wavOf(byte[] pcm) {
      int total = pcm.length;
      java.nio.ByteBuffer header = java.nio.ByteBuffer.allocate(44).order(java.nio.ByteOrder.LITTLE_ENDIAN);
      header.put("RIFF".getBytes());
      header.putInt(36 + total);
      header.put("WAVE".getBytes());
      header.put("fmt ".getBytes());
      header.putInt(16);
      header.putShort((short) 1);
      header.putShort((short) 1);
      header.putInt(FREE_RATE);
      header.putInt(FREE_RATE * 2);
      header.putShort((short) 2);
      header.putShort((short) 16);
      header.put("data".getBytes());
      header.putInt(total);
      byte[] out = new byte[44 + total];
      System.arraycopy(header.array(), 0, out, 0, 44);
      System.arraycopy(pcm, 0, out, 44, total);
      return out;
    }

    /** Is the phone offering echo cancellation? Only then can music and mic coexist well. */
    @JavascriptInterface public boolean musicModeSupported() {
      try { return AcousticEchoCanceler.isAvailable(); } catch (Throwable error) { return false; }
    }

    /** The private vault: encrypted on this phone, never uploaded. */
    @JavascriptInterface public boolean vaultPut(String label, String value) {
      try { return VaultStore.put(MainActivity.this, label, value); } catch (Throwable error) { return false; }
    }

    @JavascriptInterface public String vaultGet(String label) {
      try { return VaultStore.get(MainActivity.this, label); } catch (Throwable error) { return ""; }
    }

    @JavascriptInterface public boolean vaultRemove(String label) {
      try { return VaultStore.remove(MainActivity.this, label); } catch (Throwable error) { return false; }
    }

    @JavascriptInterface public String vaultList() {
      try { return VaultStore.list(MainActivity.this); } catch (Throwable error) { return ""; }
    }

    @JavascriptInterface public int vaultCount() {
      try { return VaultStore.count(MainActivity.this); } catch (Throwable error) { return 0; }
    }

    /** The phone's own brain (Gemini Nano through AICore): status, download, ask, image. */
    @JavascriptInterface public boolean aicoreAvailable() {
      try { return MassaiAicore.available(); } catch (Throwable error) { return false; }
    }

    @JavascriptInterface public void aicoreStatus() {
      try {
        MassaiAicore.checkStatus((state, note) -> postJs("window.__massaiAicoreStatus && window.__massaiAicoreStatus("
            + JSONObject.quote(state) + "," + JSONObject.quote(note) + ")"));
      } catch (Throwable error) {
        postJs("window.__massaiAicoreStatus && window.__massaiAicoreStatus('unavailable',"
            + JSONObject.quote(String.valueOf(error)) + ")");
      }
    }

    @JavascriptInterface public void aicoreDownload() {
      try {
        MassaiAicore.download((state, note) -> postJs("window.__massaiAicoreStatus && window.__massaiAicoreStatus("
            + JSONObject.quote(state) + "," + JSONObject.quote(note) + ")"));
      } catch (Throwable error) {
        postJs("window.__massaiAicoreStatus && window.__massaiAicoreStatus('unavailable',"
            + JSONObject.quote(String.valueOf(error)) + ")");
      }
    }

    @JavascriptInterface public void aicoreAsk(String prompt) {
      try {
        MassaiAicore.ask(prompt == null ? "" : prompt, new MassaiAicore.Result() {
          @Override public void onAnswer(String text) {
            postJs("window.__massaiAicoreAnswer && window.__massaiAicoreAnswer(" + JSONObject.quote(text) + ")");
          }
          @Override public void onError(String message) {
            postJs("window.__massaiAicoreError && window.__massaiAicoreError(" + JSONObject.quote(message) + ")");
          }
        });
      } catch (Throwable error) {
        postJs("window.__massaiAicoreError && window.__massaiAicoreError(" + JSONObject.quote(String.valueOf(error)) + ")");
      }
    }

    @JavascriptInterface public void aicoreImage(String base64, String prompt) {
      try {
        MassaiAicore.askImage(base64 == null ? "" : base64, prompt == null ? "describe this image" : prompt,
            new MassaiAicore.Result() {
              @Override public void onAnswer(String text) {
                postJs("window.__massaiAicoreImage && window.__massaiAicoreImage(" + JSONObject.quote(text) + ")");
              }
              @Override public void onError(String message) {
                postJs("window.__massaiAicoreError && window.__massaiAicoreError(" + JSONObject.quote(message) + ")");
              }
            });
      } catch (Throwable error) {
        postJs("window.__massaiAicoreError && window.__massaiAicoreError(" + JSONObject.quote(String.valueOf(error)) + ")");
      }
    }

    /** Is a device model loaded and able to answer? */
    @JavascriptInterface public boolean localModelReady() {
      try { return MassaiLlama.ready(); } catch (Throwable error) { return false; }
    }

    /** Which GGUF files are installed, newest first: name|path;… */
    @JavascriptInterface public String localModelList() {
      try {
        File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "models");
        File[] files = dir.listFiles((d, name) -> name.toLowerCase(java.util.Locale.ROOT).endsWith(".gguf"));
        if (files == null || files.length == 0) return "none";
        java.util.Arrays.sort(files, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        StringBuilder out = new StringBuilder();
        for (File file : files) {
          if (out.length() > 0) out.append(';');
          out.append(file.getName()).append('|').append(file.getAbsolutePath());
        }
        return out.toString();
      } catch (Throwable error) { return "none"; }
    }

    /** Refuse a model that cannot fit; a killed process is a worse answer than a clear refusal. */
    private String memoryRefusal(java.io.File model) {
      try {
        android.app.ActivityManager manager = getSystemService(android.app.ActivityManager.class);
        if (manager == null) return null;
        android.app.ActivityManager.MemoryInfo info = new android.app.ActivityManager.MemoryInfo();
        manager.getMemoryInfo(info);
        long need = model.length() * 2L;
        if (info.availMem < need) {
          long freeMb = info.availMem / (1024 * 1024);
          long needMb = need / (1024 * 1024);
          return "not enough free memory: " + model.getName() + " needs about " + needMb
              + " MB and this phone has " + freeMb + " MB free. try a smaller pack (0.5B or 1B).";
        }
      } catch (Throwable ignored) { }
      return null;
    }

    /** Load the newest installed model on a worker thread. */
    /** Local unit status for the model shelf: loaded?, which file, and what is installed. */
    @JavascriptInterface public String localModelStatus() {
      org.json.JSONObject out = new org.json.JSONObject();
      try {
        out.put("ready", MassaiLlama.ready());
        out.put("name", MassaiLlama.modelPath());
        out.put("installed", localModelList());
      } catch (Throwable ignored) { }
      return out.toString();
    }

    /** Installed model files with sizes, for the model shelf. */
    @JavascriptInterface public String localModelInstalledJson() {
      org.json.JSONArray out = new org.json.JSONArray();
      try {
        java.io.File dir = modelsDir();
        java.io.File[] files = dir.listFiles((d, name) -> name.toLowerCase(java.util.Locale.ROOT).endsWith(".gguf"));
        if (files == null) return out.toString();
        java.util.Arrays.sort(files, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        for (java.io.File file : files) {
          org.json.JSONObject row = new org.json.JSONObject();
          row.put("name", file.getName());
          row.put("path", file.getAbsolutePath());
          row.put("bytes", file.length());
          row.put("modified", file.lastModified());
          out.put(row);
        }
      } catch (Throwable ignored) { }
      return out.toString();
    }

    /** Total RAM in MB, so the shelf can choose a model that actually fits. */
    @JavascriptInterface public int deviceRamMb() {
      try {
        android.app.ActivityManager manager = getSystemService(android.app.ActivityManager.class);
        if (manager == null) return 0;
        android.app.ActivityManager.MemoryInfo info = new android.app.ActivityManager.MemoryInfo();
        manager.getMemoryInfo(info);
        return (int) (info.totalMem / (1024L * 1024L));
      } catch (Throwable ignored) { return 0; }
    }

    /** Download a .gguf straight into the app's model folder, hashing it as it goes. */
    @JavascriptInterface public boolean localModelDownload(String url, String filename) {
      if (url == null || !url.toLowerCase(java.util.Locale.ROOT).startsWith("http")) return false;
      final String safeName = sanitizeModelName(filename);
      DOWNLOAD_CANCEL = false;
      new Thread(() -> {
        final String label = safeName == null ? "model.gguf" : safeName;
        java.io.File part = null;
        try {
          java.io.File dir = modelsDir();
          java.io.File target = new java.io.File(dir, label);
          part = new java.io.File(dir, label + ".part");
          java.net.HttpURLConnection connection = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
          connection.setInstanceFollowRedirects(true);
          connection.setConnectTimeout(20000);
          connection.setReadTimeout(30000);
          connection.setRequestProperty("User-Agent", "MassaiAssist");
          connection.connect();
          long total = connection.getContentLengthLong();
          java.io.InputStream in = connection.getInputStream();
          java.io.FileOutputStream out = new java.io.FileOutputStream(part);
          java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
          byte[] buffer = new byte[1024 * 1024];
          long received = 0;
          long lastPost = 0;
          int read;
          while ((read = in.read(buffer)) > 0) {
            if (DOWNLOAD_CANCEL) {
              out.close();
              in.close();
              connection.disconnect();
              part.delete();
              postJs("window.__massaiModelProgress && window.__massaiModelProgress('cancelled',0,0," + JSONObject.quote(label) + ",'')");
              return;
            }
            out.write(buffer, 0, read);
            digest.update(buffer, 0, read);
            received += read;
            long now = System.currentTimeMillis();
            if (now - lastPost > 400) {
              lastPost = now;
              postJs("window.__massaiModelProgress && window.__massaiModelProgress('progress'," + received + "," + Math.max(0, total) + "," + JSONObject.quote(label) + ",'')");
            }
          }
          out.close();
          in.close();
          connection.disconnect();
          String sha = hex(digest.digest());
          if (!part.renameTo(target)) throw new java.io.IOException("could not finish the download");
          postJs("window.__massaiModelProgress && window.__massaiModelProgress('done'," + target.length() + "," + target.length() + "," + JSONObject.quote(target.getName()) + "," + JSONObject.quote(sha) + ")");
        } catch (Throwable error) {
          try { if (part != null) part.delete(); } catch (Throwable ignored) { }
          postJs("window.__massaiModelProgress && window.__massaiModelProgress('error',0,0," + JSONObject.quote(label) + "," + JSONObject.quote(String.valueOf(error)) + ")");
        }
      }, "massai-model-download").start();
      return true;
    }

    @JavascriptInterface public void localModelDownloadCancel() { DOWNLOAD_CANCEL = true; }

    private String sanitizeModelName(String filename) {
      try {
        if (filename == null) return null;
        String cleaned = filename.replaceAll("[^A-Za-z0-9._-]", "-");
        if (!cleaned.toLowerCase(java.util.Locale.ROOT).endsWith(".gguf")) cleaned = cleaned + ".gguf";
        return cleaned;
      } catch (Throwable ignored) { return null; }
    }

    private String hex(byte[] bytes) {
      StringBuilder out = new StringBuilder();
      for (byte value : bytes) out.append(String.format(java.util.Locale.ROOT, "%02x", value));
      return out.toString();
    }

    private java.io.File modelsDir() {
      java.io.File dir = new java.io.File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "models");
      if (!dir.exists()) dir.mkdirs();
      return dir;
    }

    /** Export a copy of an installed model to a folder the person chooses (SD card, cloud drive). */
    @JavascriptInterface public void localModelExport(String path) {
      try {
        if (path == null || !path.endsWith(".gguf")) { postJs("window.__massaiModelExported && window.__massaiModelExported(false,'not a model file')"); return; }
        PENDING_EXPORT = path;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/octet-stream");
        intent.putExtra(Intent.EXTRA_TITLE, new java.io.File(path).getName());
        startActivityForResult(intent, REQUEST_EXPORT_MODEL);
      } catch (Throwable error) { postJs("window.__massaiModelExported && window.__massaiModelExported(false," + JSONObject.quote(String.valueOf(error)) + ")"); }
    }

    /** Save a small text file (the preservation manifest) where the person chooses. */
    @JavascriptInterface public void saveTextFile(String filename, String text) {
      try {
        PENDING_SAVE_TEXT = text == null ? "" : text;
        PENDING_SAVE_NAME = new java.io.File(filename == null ? "massai.txt" : filename.replaceAll("[^A-Za-z0-9._-]", "-")).getName();
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("text/plain");
        intent.putExtra(Intent.EXTRA_TITLE, PENDING_SAVE_NAME);
        startActivityForResult(intent, REQUEST_SAVE_TEXT);
      } catch (Throwable error) { postJs("window.__massaiTextSaved && window.__massaiTextSaved(false,'could not open the saver')"); }
    }

    /** Hash an installed model file so a preserved copy can be verified later. */
    @JavascriptInterface public void localModelSha256(String path) {
      final String source = path == null ? "" : path;
      new Thread(() -> {
        try {
          java.io.File file = new java.io.File(source);
          if (!file.exists()) throw new java.io.IOException("missing file");
          java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
          java.io.FileInputStream in = new java.io.FileInputStream(file);
          byte[] buffer = new byte[1024 * 1024];
          int read;
          while ((read = in.read(buffer)) > 0) digest.update(buffer, 0, read);
          in.close();
          postJs("window.__massaiModelHashed && window.__massaiModelHashed(" + JSONObject.quote(source) + "," + JSONObject.quote(hex(digest.digest())) + ")");
        } catch (Throwable error) {
          postJs("window.__massaiModelHashed && window.__massaiModelHashed(" + JSONObject.quote(source) + ",'')");
        }
      }, "massai-model-sha").start();
    }

    /** Pick a photo for the photo reader; returns a downscaled jpeg as base64. */
    @JavascriptInterface public void pickImage() {
      runOnUiThread(() -> {
        try {
          Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
          intent.addCategory(Intent.CATEGORY_OPENABLE);
          intent.setType("image/*");
          startActivityForResult(intent, REQUEST_PICK_IMAGE);
        } catch (Throwable error) {
          postJs("window.__massaiImagePicked && window.__massaiImagePicked(false,'','')");
        }
      });
    }

    /** Delete a model file from the app's folder to free space. */
    @JavascriptInterface public boolean localModelDelete(String path) {
      try {
        if (path == null) return false;
        java.io.File target = new java.io.File(path);
        java.io.File dir = modelsDir();
        if (!target.getCanonicalPath().startsWith(dir.getCanonicalPath())) return false;
        if (!target.getName().toLowerCase(java.util.Locale.ROOT).endsWith(".gguf")) return false;
        return target.delete();
      } catch (Throwable ignored) { return false; }
    }

    /** Pick a .gguf from the phone's files app; it is copied into the app's model folder. */
    @JavascriptInterface public void localModelPick() {
      runOnUiThread(() -> {
        try {
          Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
          intent.addCategory(Intent.CATEGORY_OPENABLE);
          intent.setType("*/*");
          intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/octet-stream", "application/x-gguf", "*/*"});
          startActivityForResult(intent, REQUEST_PICK_MODEL);
        } catch (Throwable error) {
          postJs("window.__massaiModelPicked && window.__massaiModelPicked(false," + JSONObject.quote(String.valueOf(error)) + ")");
        }
      });
    }

    @JavascriptInterface public void localModelLoadLatest() {
      new Thread(() -> {
        try {
          File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "models");
          File[] files = dir.listFiles((d, name) -> name.toLowerCase(java.util.Locale.ROOT).endsWith(".gguf"));
          if (files == null || files.length == 0) {
            postJs("window.__massaiLocalLoaded && window.__massaiLocalLoaded(false,'no model installed')");
            return;
          }
          java.util.Arrays.sort(files, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
          File chosen = files[0];
          String refusal = memoryRefusal(chosen);
          if (refusal != null) {
            postJs("window.__massaiLocalLoaded && window.__massaiLocalLoaded(false," + JSONObject.quote(refusal) + ")");
            return;
          }
          int threads = Math.max(2, Math.min(6, Runtime.getRuntime().availableProcessors()));
          boolean ok = MassaiLlama.load(chosen.getAbsolutePath(), threads, 4096);
          postJs("window.__massaiLocalLoaded && window.__massaiLocalLoaded(" + ok + "," + JSONObject.quote(chosen.getName()) + ")");
        } catch (Throwable error) {
          postJs("window.__massaiLocalLoaded && window.__massaiLocalLoaded(false," + JSONObject.quote(String.valueOf(error)) + ")");
        }
      }, "massai-local-load").start();
    }

    /** Load one specific model file. */
    @JavascriptInterface public void localModelLoad(String path) {
      new Thread(() -> {
        try {
          String refusal = path == null ? "no model" : memoryRefusal(new java.io.File(path));
          if (refusal != null) {
            postJs("window.__massaiLocalLoaded && window.__massaiLocalLoaded(false," + JSONObject.quote(refusal) + ")");
            return;
          }
          int threads = Math.max(2, Math.min(6, Runtime.getRuntime().availableProcessors()));
          boolean ok = path != null && MassaiLlama.load(path, threads, 4096);
          postJs("window.__massaiLocalLoaded && window.__massaiLocalLoaded(" + ok + "," + JSONObject.quote(String.valueOf(path)) + ")");
        } catch (Throwable error) {
          postJs("window.__massaiLocalLoaded && window.__massaiLocalLoaded(false," + JSONObject.quote(String.valueOf(error)) + ")");
        }
      }, "massai-local-load").start();
    }

    /** Release the model (memory goes back to the phone). */
    @JavascriptInterface public void localModelUnload() {
      try { MassaiLlama.unload(); } catch (Throwable ignored) { }
    }

    /** One answer from the device model; the result comes back as a JS callback. */
    @JavascriptInterface public void localAsk(String prompt, int maxTokens) {
      final String question = prompt == null ? "" : prompt;
      final int limit = maxTokens <= 0 ? 240 : Math.min(600, maxTokens);
      new Thread(() -> {
        try {
          String answer = MassaiLlama.generate(question, limit);
          if (answer == null || answer.trim().isEmpty()) {
            postJs("window.__massaiLocalError && window.__massaiLocalError('the model produced nothing')");
            return;
          }
          postJs("window.__massaiLocalAnswer && window.__massaiLocalAnswer(" + JSONObject.quote(answer) + ")");
        } catch (Throwable error) {
          postJs("window.__massaiLocalError && window.__massaiLocalError(" + JSONObject.quote(String.valueOf(error)) + ")");
        }
      }, "massai-local-ask").start();
    }

    /** Load a second model beside the first; true/false goes back to the page when it lands. */
    @JavascriptInterface public void localModelLoadSecond(String path) {
      new Thread(() -> {
        try {
          String refusal = path == null ? "no second model" : memoryRefusal(new java.io.File(path));
          if (refusal != null) {
            postJs("window.__massaiLocalSecondLoaded && window.__massaiLocalSecondLoaded(false)");
            return;
          }
          int threads = Math.max(2, Math.min(6, Runtime.getRuntime().availableProcessors()));
          boolean ok = MassaiLlama.loadSecond(path, threads, 4096);
          postJs("window.__massaiLocalSecondLoaded && window.__massaiLocalSecondLoaded(" + ok + ")");
        } catch (Throwable error) {
          postJs("window.__massaiLocalSecondLoaded && window.__massaiLocalSecondLoaded(false)");
        }
      }, "massai-local-second-load").start();
    }

    /** Is the second loaded model ready to answer? */
    @JavascriptInterface public boolean localModelSecondReady() {
      try { return MassaiLlama.secondReady(); } catch (Throwable error) { return false; }
    }

    /** One answer from the second model; the result comes back as a JS callback. */
    @JavascriptInterface public void localModelAskSecond(String prompt, int maxTokens) {
      final String question = prompt == null ? "" : prompt;
      final int limit = maxTokens <= 0 ? 240 : Math.min(600, maxTokens);
      new Thread(() -> {
        try {
          String answer = MassaiLlama.generateSecond(question, limit);
          if (answer == null || answer.trim().isEmpty()) {
            postJs("window.__massaiLocalSecondError && window.__massaiLocalSecondError(" + JSONObject.quote("the second model produced nothing") + ")");
            return;
          }
          postJs("window.__massaiLocalSecondAnswer && window.__massaiLocalSecondAnswer(" + JSONObject.quote(answer) + ")");
        } catch (Throwable error) {
          postJs("window.__massaiLocalSecondError && window.__massaiLocalSecondError(" + JSONObject.quote(String.valueOf(error)) + ")");
        }
      }, "massai-local-second-ask").start();
    }

    /** Release the second model only; the first model keeps running. */
    @JavascriptInterface public void localModelUnloadSecond() {
      try { MassaiLlama.unloadSecond(); } catch (Throwable ignored) { }
    }

    /** Ask for the audio permission Android requires to read the person's music. */
    @JavascriptInterface public boolean localMusicPermission() {
      try {
        String permission = Build.VERSION.SDK_INT >= 33
          ? "android.permission.READ_MEDIA_AUDIO"
          : Manifest.permission.READ_EXTERNAL_STORAGE;
        if (checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) return true;
        runOnUiThread(() -> requestPermissions(new String[]{permission}, MEDIA));
        return false;
      } catch (Throwable error) { return false; }
    }

    /** The songs on this phone, newest? no — alphabetical, as the store gives them: title|artist|id;… */
    @JavascriptInterface public String listLocalMusic() {
      try {
        String permission = Build.VERSION.SDK_INT >= 33
          ? "android.permission.READ_MEDIA_AUDIO"
          : Manifest.permission.READ_EXTERNAL_STORAGE;
        if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
          runOnUiThread(() -> requestPermissions(new String[]{permission}, MEDIA));
          return "permission";
        }
        localTracks.clear();
        String[] projection = {MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST};
        android.database.Cursor cursor = getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
            projection, MediaStore.Audio.Media.IS_MUSIC + " != 0", null,
            MediaStore.Audio.Media.TITLE + " ASC LIMIT 600");
        if (cursor == null) return "";
        StringBuilder out = new StringBuilder();
        int count = 0;
        while (cursor.moveToNext() && count < 600) {
          String id = cursor.getString(0);
          String title = cursor.getString(1);
          String artist = cursor.getString(2);
          localTracks.add(new String[]{title == null ? "unknown" : title, artist == null ? "" : artist, id});
          if (out.length() > 0) out.append(';');
          out.append(localTracks.get(localTracks.size() - 1)[0]).append('|')
             .append(localTracks.get(localTracks.size() - 1)[1]);
          count += 1;
        }
        cursor.close();
        return out.length() == 0 ? "empty" : out.toString();
      } catch (Throwable error) { return "error"; }
    }

    /** Play one of those songs by name (or by index when the name is a number). */
    @JavascriptInterface public String playLocalMusic(String wanted) {
      try {
        if (localTracks.isEmpty()) { String listed = listLocalMusic(); if (listed.equals("permission") || listed.equals("error")) return listed; }
        if (localTracks.isEmpty()) return "empty";
        String needle = wanted == null ? "" : wanted.trim().toLowerCase(Locale.ROOT);
        int found = -1;
        if (needle.isEmpty() || needle.equals("music") || needle.equals("my music")) found = 0;
        else {
          for (int i = 0; i < localTracks.size(); i += 1) {
            if (localTracks.get(i)[0].toLowerCase(Locale.ROOT).contains(needle)) { found = i; break; }
          }
        }
        if (found < 0) return "notfound";
        String[] track = localTracks.get(found);
        localIndex = found;
        android.net.Uri uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, Long.parseLong(track[2]));
        if (localPlayer != null) { try { localPlayer.release(); } catch (Throwable ignored) { } localPlayer = null; }
        MediaPlayer player = new MediaPlayer();
        player.setAudioAttributes(new android.media.AudioAttributes.Builder()
            .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_MUSIC).build());
        player.setDataSource(MainActivity.this, uri);
        player.setOnCompletionListener(mp -> { try { playNextLocal(); } catch (Throwable ignored) { } });
        player.prepare();
        player.start();
        localPlayer = player;
        attachEqualizer(player);
        return track[0] + "|" + track[1];
      } catch (Throwable error) { return "error"; }
    }

    @JavascriptInterface public boolean pauseLocalMusic() {
      try { if (localPlayer != null && localPlayer.isPlaying()) { localPlayer.pause(); return true; } } catch (Throwable ignored) { }
      return false;
    }

    @JavascriptInterface public boolean resumeLocalMusic() {
      try { if (localPlayer != null && !localPlayer.isPlaying()) { localPlayer.start(); return true; } } catch (Throwable ignored) { }
      return false;
    }

    @JavascriptInterface public void stopLocalMusic() {
      try { if (localPlayer != null) { localPlayer.stop(); localPlayer.release(); } } catch (Throwable ignored) { }
      localPlayer = null;
      localIndex = -1;
    }

    @JavascriptInterface public String playNextLocal() {
      try {
        if (localTracks.isEmpty()) return "empty";
        localIndex = localIndex < 0 ? 0 : (localIndex + 1) % localTracks.size();
        String[] track = localTracks.get(localIndex);
        android.net.Uri uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, Long.parseLong(track[2]));
        if (localPlayer != null) { try { localPlayer.release(); } catch (Throwable ignored) { } }
        MediaPlayer player = new MediaPlayer();
        player.setAudioAttributes(new android.media.AudioAttributes.Builder()
            .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_MUSIC).build());
        player.setDataSource(MainActivity.this, uri);
        player.setOnCompletionListener(mp -> { try { playNextLocal(); } catch (Throwable ignored) { } });
        player.prepare();
        player.start();
        localPlayer = player;
        attachEqualizer(player);
        return track[0] + "|" + track[1];
      } catch (Throwable error) { return "error"; }
    }

    /** Attach (or reattach) the equaliser to the current player and restore its shape. */
    private void attachEqualizer(MediaPlayer player) {
      try {
        if (equalizer != null) { try { equalizer.release(); } catch (Throwable ignored) { } equalizer = null; }
        if (player == null) return;
        Equalizer next = new Equalizer(0, player.getAudioSessionId());
        next.setEnabled(true);
        equalizer = next;
        if (eqBandsSaved != null) {
          short[] range = next.getBandLevelRange();
          for (int band = 0; band < next.getNumberOfBands() && band < eqBandsSaved.length; band += 1) {
            float level = Math.max(range[0], Math.min(range[1], eqBandsSaved[band]));
            next.setBandLevel((short) band, (short) level);
          }
        }
      } catch (Throwable ignored) { equalizer = null; }
    }

    /** The equaliser's own bands: count|centres in Hz|range in millibels. */
    @JavascriptInterface public String eqInfo() {
      try {
        if (equalizer == null) return "none";
        short[] range = equalizer.getBandLevelRange();
        StringBuilder out = new StringBuilder();
        out.append(equalizer.getNumberOfBands()).append('|');
        StringBuilder centres = new StringBuilder();
        for (short band = 0; band < equalizer.getNumberOfBands(); band += 1) {
          int hz = equalizer.getCenterFreq(band) / 1000;
          if (centres.length() > 0) centres.append(',');
          centres.append(hz);
        }
        out.append(centres).append('|').append(range[0]).append(',').append(range[1]);
        return out.toString();
      } catch (Throwable error) { return "none"; }
    }

    /** The current levels, in millibels, comma separated. */
    @JavascriptInterface public String eqLevels() {
      try {
        if (equalizer == null) return "none";
        StringBuilder out = new StringBuilder();
        for (short band = 0; band < equalizer.getNumberOfBands(); band += 1) {
          if (out.length() > 0) out.append(',');
          out.append(equalizer.getBandLevel(band));
        }
        return out.toString();
      } catch (Throwable error) { return "none"; }
    }

    /** Presets, chosen by name. Levels are in millibels, as the platform's EQ wants. */
    @JavascriptInterface public boolean eqPreset(String name) {
      try {
        if (equalizer == null || localPlayer == null) return false;
        String wanted = name == null ? "flat" : name.trim().toLowerCase(Locale.ROOT);
        short[] range = equalizer.getBandLevelRange();
        int bands = equalizer.getNumberOfBands();
        float[] levels = new float[bands];
        if (wanted.equals("bass")) { for (int i = 0; i < bands; i += 1) levels[i] = i == 0 ? 900 : i == 1 ? 600 : i == 2 ? 200 : i == 3 ? -100 : -200; }
        else if (wanted.equals("treble")) { for (int i = 0; i < bands; i += 1) levels[i] = i == 0 ? -200 : i == 1 ? -100 : i == 2 ? 100 : i == 3 ? 500 : 800; }
        else if (wanted.equals("vocal")) { for (int i = 0; i < bands; i += 1) levels[i] = i == 0 ? -200 : i == 1 ? 0 : i == 2 ? 700 : i == 3 ? 500 : -100; }
        else if (wanted.equals("night")) { for (int i = 0; i < bands; i += 1) levels[i] = i == 0 ? 300 : i == 1 ? 150 : i == 2 ? -250 : i == 3 ? -300 : -350; }
        else { for (int i = 0; i < bands; i += 1) levels[i] = 0; }
        eqBandsSaved = levels;
        for (int i = 0; i < bands; i += 1) {
          short level = (short) Math.max(range[0], Math.min(range[1], levels[i]));
          equalizer.setBandLevel((short) i, level);
        }
        try { getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("eq_bands", joinLevels(levels)).putString("eq_preset", wanted).apply(); } catch (Throwable ignored) { }
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Set one band by its index in eqInfo's list (level in millibels). */
    @JavascriptInterface public boolean eqBand(int band, int level) {
      try {
        if (equalizer == null) return false;
        short[] range = equalizer.getBandLevelRange();
        if (band < 0 || band >= equalizer.getNumberOfBands()) return false;
        short wanted = (short) Math.max(range[0], Math.min(range[1], level));
        equalizer.setBandLevel((short) band, wanted);
        if (eqBandsSaved == null) eqBandsSaved = new float[equalizer.getNumberOfBands()];
        eqBandsSaved[band] = wanted;
        try { getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("eq_bands", joinLevels(eqBandsSaved)).putString("eq_preset", "custom").apply(); } catch (Throwable ignored) { }
        return true;
      } catch (Throwable error) { return false; }
    }

    private String joinLevels(float[] levels) {
      StringBuilder out = new StringBuilder();
      for (float level : levels) { if (out.length() > 0) out.append(','); out.append(Math.round(level)); }
      return out.toString();
    }

    /** Try to equalise the phone's overall output. Only possible on some rooted builds. */
    @JavascriptInterface public String eqSystemAttempt() {
      try {
        if (!rooted()) return "noroot";
        Equalizer system = new Equalizer(0, 0);
        system.setEnabled(true);
        system.release();
        return "maybe";
      } catch (Throwable error) { return "no"; }
    }

    /** Set the music stream volume to an absolute level (0–100). */
    @JavascriptInterface public boolean setMediaVolume(int level) {
      try {
        AudioManager audio = getSystemService(AudioManager.class);
        if (audio == null) return false;
        int max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        int wanted = Math.max(0, Math.min(max, Math.round(max * Math.max(0, Math.min(100, level)) / 100f)));
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, wanted, AudioManager.FLAG_SHOW_UI);
        return true;
      } catch (Throwable error) { return false; }
    }

    /** Seek the local music player, in milliseconds. */
    @JavascriptInterface public boolean localSeek(int ms) {
      try {
        if (localPlayer == null) return false;
        localPlayer.seekTo(Math.max(0, ms));
        return true;
      } catch (Throwable error) { return false; }
    }

    @JavascriptInterface public String localMusicState() {
      try {
        if (localPlayer == null) return "none";
        boolean playing = localPlayer.isPlaying();
        int position = localPlayer.getCurrentPosition();
        int duration = localPlayer.getDuration();
        String track = localIndex >= 0 && localIndex < localTracks.size() ? localTracks.get(localIndex)[0] : "";
        return (playing ? "playing" : "paused") + "|" + track + "|" + position + "|" + duration;
      } catch (Throwable error) { return "none"; }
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
      if (heard == null || heard.isEmpty()) { noteEarFailure(); restartEars(); return; }
      String said = heard.get(0).toLowerCase(Locale.ROOT);
      String question = heard.get(0).replace("'", "\\'");
      // The chosen wake word, or massai: either summons.
      String custom = getSharedPreferences(PREFS, MODE_PRIVATE).getString("wake_word", "massai");
      String variantList = getSharedPreferences(PREFS, MODE_PRIVATE).getString("wake_variants", "");
      java.util.List<String> candidates = new java.util.ArrayList<>();
      if (custom != null && !custom.isEmpty()) candidates.add(custom.toLowerCase(Locale.ROOT));
      if (variantList != null) {
        for (String variant : variantList.split("\\|")) {
          if (!variant.trim().isEmpty()) candidates.add(variant.trim().toLowerCase(Locale.ROOT));
        }
      }
      candidates.add("massai");
      candidates.add("masai");
      int summon = -1;
      String usedWord = "";
      for (String candidate : candidates) {
        int found = said.indexOf(candidate);
        if (found != -1 && (summon == -1 || found < summon)) { summon = found; usedWord = candidate; }
      }
      int summonLength = usedWord.length();
      if (summon >= 0) {
        String rest = heard.get(0).substring(Math.min(heard.get(0).length(), summon + summonLength)).replaceAll("^[,.]?\\s*", "");
        if (!rest.isEmpty()) question = rest.replace("'", "\\'");
        else { speakSafely("yes?"); restartEars(); return; }
      }
      earFailures = 0;
      silentTurns = 0;
      earBackoffUntil = 0;
      String command = question;
      runOnUiThread(() -> web.evaluateJavascript("window.massai && window.massai.ask('" + command + "')", null));
      restartEars();
    }
    @Override public void onError(int error) {
      listening = false;
      // ERROR_NO_MATCH and ERROR_SPEECH_TIMEOUT mean silence, not a broken microphone: do
      // not let them count toward the pause, but still wait a beat before asking again.
      boolean silence = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
      if (!silence) noteEarFailure();
      if (silence && handsFree) {
        silentTurns += 1;
        if (silentTurns >= 3) {
          silentTurns = 0;
          setHandsFreeState(false);
          try { web.evaluateJavascript("try { flashNote('live chat is off - say massai or tap the mic.'); } catch (e) { }", null); } catch (Throwable ignored) { }
          return;
        }
      }
      restartEars();
    }
    @Override public void onReadyForSpeech(Bundle params) { }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float rms) { }
    @Override public void onBufferReceived(byte[] buffer) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onPartialResults(Bundle partial) { }
    @Override public void onEvent(int type, Bundle params) { }
  }
}
