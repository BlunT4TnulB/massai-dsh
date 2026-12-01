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
    versionCode = 21
    versionName = "2.19"
    // The local unit runs on the phone: 64-bit first, 32-bit where it is the only option.
    ndk {
      abiFilters += listOf("arm64-v8a", "armeabi-v7a")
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
  // No libraries on purpose: a WebView, a speech recogniser and a voice are enough,
  // and every dependency is weight in an app that must open in under a second.
}
