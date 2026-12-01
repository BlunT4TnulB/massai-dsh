package ca.massai.assist;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.genai.common.DownloadCallback;
import com.google.mlkit.genai.common.FeatureStatus;
import com.google.mlkit.genai.common.GenAiException;
import com.google.mlkit.genai.prompt.GenerateContentRequest;
import com.google.mlkit.genai.prompt.GenerateContentResponse;
import com.google.mlkit.genai.prompt.Generation;
import com.google.mlkit.genai.prompt.java.GenerativeModelFutures;
import com.google.mlkit.genai.prompt.ImagePart;
import com.google.mlkit.genai.prompt.TextPart;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The phone's own brain: Gemini Nano through AICore, via the ML Kit GenAI Prompt API.
 * Zero model files in our app — AICore owns the weights. Every call is best-effort:
 * unsupported phones simply report unavailable and the GGUF unit or the server answers.
 */
public final class MassaiAicore {
  private static final ExecutorService EXEC = Executors.newSingleThreadExecutor();
  private static volatile boolean available = false;

  private MassaiAicore() { }

  public interface Status { void onStatus(String state, String note); }
  public interface Result { void onAnswer(String text); void onError(String message); }

  private static GenerativeModelFutures model() {
    return GenerativeModelFutures.from(Generation.INSTANCE.getClient());
  }

  public static boolean available() { return available; }

  private static String labelOf(int status) {
    if (status == FeatureStatus.AVAILABLE) return "available";
    if (status == FeatureStatus.DOWNLOADABLE) return "downloadable";
    if (status == FeatureStatus.DOWNLOADING) return "downloading";
    return "unavailable";
  }

  public static void checkStatus(Status callback) {
    try {
      ListenableFuture<Integer> future = model().checkStatus();
      future.addListener(() -> {
        try {
          int status = future.get();
          available = status == FeatureStatus.AVAILABLE;
          callback.onStatus(labelOf(status), "");
        } catch (Throwable error) {
          available = false;
          callback.onStatus("unavailable", String.valueOf(error));
        }
      }, EXEC);
    } catch (Throwable error) {
      available = false;
      callback.onStatus("unavailable", String.valueOf(error));
    }
  }

  public static void download(Status callback) {
    try {
      model().download(new DownloadCallback() {
        @Override public void onDownloadStarted(long totalBytes) {
          callback.onStatus("downloading", "started");
        }
        @Override public void onDownloadProgress(long totalBytesDownloaded) {
          callback.onStatus("downloading", String.valueOf(totalBytesDownloaded));
        }
        @Override public void onDownloadCompleted() {
          available = true;
          callback.onStatus("available", "complete");
        }
        @Override public void onDownloadFailed(GenAiException error) {
          callback.onStatus("unavailable", String.valueOf(error));
        }
      });
    } catch (Throwable error) {
      callback.onStatus("unavailable", String.valueOf(error));
    }
  }

  private static String textOf(GenerateContentResponse response) {
    try {
      if (response.getCandidates() != null && !response.getCandidates().isEmpty()) {
        String text = response.getCandidates().get(0).getText();
        if (text != null) return text;
      }
    } catch (Throwable ignored) { }
    return "";
  }

  public static void ask(String prompt, Result result) {
    try {
      GenerateContentRequest request = new GenerateContentRequest.Builder(new TextPart(prompt)).build();
      ListenableFuture<GenerateContentResponse> future = model().generateContent(request);
      future.addListener(() -> {
        try {
          result.onAnswer(textOf(future.get()));
        } catch (Throwable error) {
          result.onError(String.valueOf(error));
        }
      }, EXEC);
    } catch (Throwable error) {
      result.onError(String.valueOf(error));
    }
  }

  public static void askImage(String base64Jpeg, String prompt, Result result) {
    try {
      byte[] bytes = Base64.decode(base64Jpeg, Base64.DEFAULT);
      Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
      if (bitmap == null) { result.onError("could not read that photo"); return; }
      GenerateContentRequest request = new GenerateContentRequest.Builder(new ImagePart(bitmap), new TextPart(prompt)).build();
      ListenableFuture<GenerateContentResponse> future = model().generateContent(request);
      future.addListener(() -> {
        try {
          result.onAnswer(textOf(future.get()));
        } catch (Throwable error) {
          result.onError(String.valueOf(error));
        }
      }, EXEC);
    } catch (Throwable error) {
      result.onError(String.valueOf(error));
    }
  }
}
