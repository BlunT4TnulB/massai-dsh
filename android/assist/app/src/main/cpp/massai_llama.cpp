// The local mind: llama.cpp behind a very small JNI surface.
// Load one GGUF, generate one answer at a time. Contexts are per-answer so the
// KV cache can never leak between questions.
#include <jni.h>
#include <android/log.h>
#include <atomic>
#include <mutex>
#include <string>
#include <vector>
#include <cstdlib>

#include "llama.h"

#define LOG_TAG "MassaiLlama"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

struct Mind {
  llama_model * model = nullptr;
  const llama_vocab * vocab = nullptr;
  int threads = 4;
  int n_ctx = 4096;
};

// llama.cpp's backend is one process-wide thing shared by every loaded model. Two
// models can be loaded at once now, so the backend must outlive all of them: count the
// live models and only start/stop the backend on the 0<->1 edges. Before, every free
// tore the backend down under whichever other model was still loaded.
static std::atomic<int> g_backend_refs{0};
// Guards the 0<->1 transitions so a load can never race a free.
static std::mutex g_backend_mutex;

extern "C" JNIEXPORT jlong JNICALL
Java_ca_massai_assist_MassaiLlama_nativeLoad(JNIEnv * env, jobject, jstring path, jint threads, jint n_ctx) {
  const char * cpath = env->GetStringUTFChars(path, nullptr);
  if (cpath == nullptr) return 0;
  std::lock_guard<std::mutex> backend_guard(g_backend_mutex);
  // The backend has to be up before a model file is read. Start it only when no other
  // model already holds it; this model takes its reference only if the load succeeds.
  if (g_backend_refs.load() == 0) llama_backend_init();
  llama_model_params mparams = llama_model_default_params();
  mparams.n_gpu_layers = 0;
  llama_model * model = llama_model_load_from_file(cpath, mparams);
  env->ReleaseStringUTFChars(path, cpath);
  if (model == nullptr) {
    // Nothing was loaded: if no model held the backend, give it back.
    if (g_backend_refs.load() == 0) llama_backend_free();
    LOGE("model load failed");
    return 0;
  }
  auto * mind = new Mind();
  mind->model = model;
  mind->vocab = llama_model_get_vocab(model);
  mind->threads = threads > 0 ? threads : 4;
  mind->n_ctx = n_ctx > 0 ? n_ctx : 4096;
  g_backend_refs.fetch_add(1);
  LOGI("model loaded, n_ctx=%d threads=%d backend_refs=%d", mind->n_ctx, mind->threads, g_backend_refs.load());
  return reinterpret_cast<jlong>(mind);
}

extern "C" JNIEXPORT jboolean JNICALL
Java_ca_massai_assist_MassaiLlama_nativeReady(JNIEnv *, jobject, jlong handle) {
  return reinterpret_cast<Mind *>(handle) != nullptr;
}

extern "C" JNIEXPORT jstring JNICALL
Java_ca_massai_assist_MassaiLlama_nativeGenerate(JNIEnv * env, jobject, jlong handle, jstring prompt, jint max_tokens) {
  auto * mind = reinterpret_cast<Mind *>(handle);
  if (mind == nullptr || mind->model == nullptr) return env->NewStringUTF("");
  const char * cprompt = env->GetStringUTFChars(prompt, nullptr);
  std::string text = cprompt == nullptr ? "User: Hello\nAssistant:" : cprompt;
  if (cprompt != nullptr) env->ReleaseStringUTFChars(prompt, cprompt);

  llama_context_params cparams = llama_context_default_params();
  cparams.n_ctx = mind->n_ctx;
  cparams.n_batch = 512;
  cparams.n_threads = mind->threads;
  cparams.n_threads_batch = mind->threads;
  llama_context * ctx = llama_init_from_model(mind->model, cparams);
  if (ctx == nullptr) {
    LOGE("context failed");
    return env->NewStringUTF("");
  }

  // Prompt -> tokens.
  int n_prompt = -llama_tokenize(mind->vocab, text.c_str(), (int32_t) text.size(), nullptr, 0, true, true);
  std::vector<llama_token> tokens(n_prompt > 0 ? n_prompt : 0);
  if (n_prompt <= 0 || llama_tokenize(mind->vocab, text.c_str(), (int32_t) text.size(), tokens.data(), (int32_t) tokens.size(), true, true) < 0) {
    llama_free(ctx);
    return env->NewStringUTF("");
  }

  llama_batch batch = llama_batch_get_one(tokens.data(), (int32_t) tokens.size());
  if (llama_decode(ctx, batch) != 0) {
    llama_free(ctx);
    return env->NewStringUTF("");
  }

  auto sparams = llama_sampler_chain_default_params();
  llama_sampler * smpl = llama_sampler_chain_init(sparams);
  llama_sampler_chain_add(smpl, llama_sampler_init_top_k(40));
  llama_sampler_chain_add(smpl, llama_sampler_init_top_p(0.95f, 1));
  llama_sampler_chain_add(smpl, llama_sampler_init_temp(0.7f));
  llama_sampler_chain_add(smpl, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

  std::string out;
  const llama_token eos = llama_vocab_eos(mind->vocab);
  char piece[128];
  for (int i = 0; i < max_tokens; i += 1) {
    llama_token id = llama_sampler_sample(smpl, ctx, -1);
    if (id == eos) break;
    llama_sampler_accept(smpl, id);
    int n = llama_token_to_piece(mind->vocab, id, piece, sizeof(piece), 0, true);
    if (n > 0) out.append(piece, n);
    llama_batch next = llama_batch_get_one(&id, 1);
    if (llama_decode(ctx, next) != 0) break;
    if (out.size() > 16000) break;
  }
  llama_sampler_free(smpl);
  llama_free(ctx);
  return env->NewStringUTF(out.c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_ca_massai_assist_MassaiLlama_nativeFree(JNIEnv *, jobject, jlong handle) {
  auto * mind = reinterpret_cast<Mind *>(handle);
  if (mind == nullptr) return;
  if (mind->model != nullptr) llama_model_free(mind->model);
  delete mind;
  // Drop this model's share of the backend; only the last model stops it.
  std::lock_guard<std::mutex> backend_guard(g_backend_mutex);
  if (g_backend_refs.fetch_sub(1) == 1) {
    llama_backend_free();
    LOGI("backend freed, no models left");
  }
}
