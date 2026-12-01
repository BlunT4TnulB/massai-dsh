package ca.massai.assist;

import java.util.concurrent.atomic.AtomicLong;

/**
 * The device model: llama.cpp behind three calls. Loading and generating happen on a
 * worker thread; results return to the WebView through MainActivity.
 */
public final class MassaiLlama {
  private static final AtomicLong HANDLE = new AtomicLong(0);

  static {
    System.loadLibrary("massai_llama");
  }

  private MassaiLlama() { }

  private static native long nativeLoad(String path, int threads, int nCtx);
  private static native boolean nativeReady(long handle);
  private static native String nativeGenerate(long handle, String prompt, int maxTokens);
  private static native void nativeFree(long handle);

  public static synchronized boolean ready() {
    return HANDLE.get() != 0;
  }

  public static synchronized boolean load(String path, int threads, int nCtx) {
    unload();
    long handle = nativeLoad(path, threads, nCtx);
    if (handle == 0) return false;
    HANDLE.set(handle);
    return true;
  }

  public static synchronized void unload() {
    long old = HANDLE.getAndSet(0);
    if (old != 0) nativeFree(old);
  }

  /** Generate one answer; call from a background thread. */
  public static String generate(String prompt, int maxTokens) {
    long handle = HANDLE.get();
    if (handle == 0) return "";
    return nativeGenerate(handle, prompt, maxTokens);
  }
}
