package ca.massai.assist;

import java.util.concurrent.atomic.AtomicLong;

/**
 * The device model: llama.cpp behind three calls. Loading and generating happen on a
 * worker thread; results return to the WebView through MainActivity.
 */
public final class MassaiLlama {
  private static final AtomicLong HANDLE = new AtomicLong(0);
  /** A second loaded model, so two local minds can answer side by side when RAM allows. */
  private static final AtomicLong SECOND = new AtomicLong(0);
  private static volatile String modelName = "";
  /** The file backing the second unit; used only to pick its chat template. */
  private static volatile String secondModelName = "";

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

  public static String modelPath() {
    return modelName;
  }

  public static synchronized boolean load(String path, int threads, int nCtx) {
    unload();
    long handle = nativeLoad(path, threads, nCtx);
    if (handle == 0) return false;
    HANDLE.set(handle);
    modelName = path == null ? "" : path;
    return true;
  }

  public static synchronized void unload() {
    long old = HANDLE.getAndSet(0);
    if (old != 0) nativeFree(old);
  }

  /** The instruction the small models are reminded of; kept short, because context is precious. */
  private static final String SYSTEM = "You are Massai, a warm, plain-spoken assistant on the person's own phone. "
      + "Answer in at most three short sentences unless asked for more. Never invent facts; say when unsure.";

  /** Wrap a question in the chat format the loaded model was trained on. */
  private static String template(String question) {
    return template(question, modelName);
  }

  /** The same templating for a named model file: the first and second units can differ. */
  private static String template(String question, String modelPath) {
    String name = modelPath.toLowerCase(java.util.Locale.ROOT);
    if (name.contains("gemma")) {
      return "<start_of_turn>user\n" + SYSTEM + "\n\n" + question + "<end_of_turn>\n<start_of_turn>model\n";
    }
    if (name.contains("llama-3") || name.contains("llama3") || name.contains("llama_3")) {
      return "<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n" + SYSTEM
          + "<|eot_id|><|start_header_id|>user<|end_header_id|>\n\n" + question
          + "<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n";
    }
    if (name.contains("qwen")) {
      return "<|im_start|>system\n" + SYSTEM + "<|im_end|>\n<|im_start|>user\n" + question
          + "<|im_end|>\n<|im_start|>assistant\n";
    }
    if (name.contains("phi")) {
      return "<|user|>\n" + question + "<|end|>\n<|assistant|>\n";
    }
    return "User: " + question + "\nAssistant:";
  }

  /** Trim anything the template left behind, so the page never speaks markup. */
  private static String clean(String raw) {
    if (raw == null) return "";
    String text = raw.trim();
    for (String stop : new String[]{"<|im_end|>", "<|eot_id|>", "<end_of_turn>", "<|end|>", "<|im_start|>", "<|start_header_id|>", "\nUser:", "\nuser:"}) {
      int at = text.indexOf(stop);
      if (at >= 0) text = text.substring(0, at);
    }
    return text.trim();
  }

  /** Generate one answer; call from a background thread. */
  public static String generate(String prompt, int maxTokens) {
    long handle = HANDLE.get();
    if (handle == 0) return "";
    return clean(nativeGenerate(handle, template(prompt), maxTokens));
  }

  // ---- The second unit: another GGUF beside the first, for phones with RAM to spare. ----

  /** Load the second model, releasing any second model already loaded first. */
  public static synchronized boolean loadSecond(String path, int threads, int nCtx) {
    unloadSecond();
    long handle = nativeLoad(path, threads, nCtx);
    if (handle == 0) return false;
    SECOND.set(handle);
    secondModelName = path == null ? "" : path;
    return true;
  }

  /** Is the second unit loaded and able to answer? */
  public static boolean secondReady() {
    long handle = SECOND.get();
    if (handle == 0) return false;
    return nativeReady(handle);
  }

  /** Generate one answer from the second model; call from a background thread. */
  public static String generateSecond(String prompt, int maxTokens) {
    long handle = SECOND.get();
    if (handle == 0) return "";
    return clean(nativeGenerate(handle, template(prompt, secondModelName), maxTokens));
  }

  /** Release the second model only; the first unit and its backend stay alive. */
  public static synchronized void unloadSecond() {
    long old = SECOND.getAndSet(0);
    secondModelName = "";
    if (old != 0) nativeFree(old);
  }
}
