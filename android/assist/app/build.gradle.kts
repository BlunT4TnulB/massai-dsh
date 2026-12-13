plugins {
  id("com.android.application")
}

android {
  namespace = "ca.massai.assist"
  compileSdk = 34
  ndkVersion = "26.1.10909125"

  defaultConfig {
    applicationId = "ca.massai.assist"
    minSdk = 26
    targetSdk = 34
    versionCode = 238
    versionName = "8.88"
    // The local unit runs on the phone: 64-bit first, 32-bit where it is the only option.
    ndk {
      abiFilters += listOf("arm64-v8a")
    }
    externalNativeBuild {
      cmake {
        arguments += listOf("-DANDROID_STL=c++_shared")
      }
    }
  }

  externalNativeBuild {
    cmake {
      path = file("src/main/cpp/CMakeLists.txt")
      version = "3.22.1"
    }
  }

  buildTypes {
    release {
      isMinifyEnabled = false
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }
}

dependencies {
  // The phone brain: Gemini Nano through AICore (Pixel and friends). Small AAR, no model file;
  // every call is feature-detected, so unsupported phones simply fall back to the GGUF unit.
  implementation("com.google.mlkit:genai-prompt:1.0.0-beta2")
  // The private vault: AndroidX EncryptedSharedPreferences, key held by the Keystore.
  implementation("androidx.security:security-crypto:1.1.0-alpha06")
  // ADB-level shell without root: Shizuku (user installs Shizuku and starts it over wireless debugging).
  implementation("dev.rikka.shizuku:api:13.1.5")
  implementation("dev.rikka.shizuku:provider:13.1.5")
}
