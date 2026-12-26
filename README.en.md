# CircleIcons

CircleIcons fits legacy launcher artwork to the device's adaptive mask and extracts tintable notification glyphs from opaque artwork. The system module and the standalone Android app share the same rendering library.

[中文](README.md) | [Rendering and measurements](docs/RENDERING.md) | [Compatibility](docs/COMPATIBILITY.md) | [Module releases](https://github.com/Vickylines/CircleIcons/releases)

## Icon Lab

Run the standalone app on Android 8.1 or later. Start with six examples or import a still image using the system picker. Compare circular and native launcher masks, preview dark, light and tinted status bars, then save a 432 px launcher PNG or a 256 px white notification glyph. The Android app and browser lab can also export an Android resource ZIP. All image processing stays on the device.

<p>
  <img width="31%" src="docs/lab/paper-en.png" alt="Recovering a paper plane from colors with identical RGB sums">
  <img width="31%" src="docs/lab/orbit-en.png" alt="An open ring against a diagonal gradient">
  <img width="31%" src="docs/lab/cloud-en.png" alt="White artwork on a contrasting launcher background">
</p>

The orange and blue in the paper plane both have an RGB sum of 411. A grayscale comparison loses the aircraft. Estimating the background independently in each channel recovers its shape and leaves tinting to SystemUI.

## Build

Use JDK 17, Android SDK 36 and the included Gradle wrapper. On Windows, use `gradlew.bat`.

```sh
./gradlew :lab:installDebug
./gradlew :rendering:testDebugUnitTest :rendering:lintRelease :lab:lintRelease
./gradlew :app:assemblePhoneRelease :app:lintPhoneRelease
```

The offline desktop preview is packaged from Android renders. Download an `inspection-api-35` artifact from a successful [workflow run](https://github.com/Vickylines/CircleIcons/actions/workflows/android.yml) on this branch and open `icon-lab-api35.html`. The browser accepts dropped, pasted and selected PNG, JPEG and WebP files. It uses the same Java image analysis compiled with TeaVM. Inspect the foreground and background, adjust the inset, then preview the white notification glyph at 24 px.

![Background and foreground layers in the offline lab](docs/lab/layers.png)

Merge the downloaded `res` directory into `app/src/main/res`. Use `android:icon="@mipmap/ic_ci_launcher"` on the application and `setSmallIcon(R.drawable.ic_ci_notification)` on notifications. The ZIP includes five densities, adaptive layers for Android 8.0+ and a monochrome layer for Android 13+. The test application under `browser/probe` compiles the generated files and loads them on Android.

## System module

The module in `:app` requires a rooted AOSP, Pixel or LineageOS-style installation with a legacy Xposed-compatible framework. Enable the module for the desired processes, such as SystemUI, Launcher3, Pixel Launcher or Settings. Restart those processes. Existing adaptive launcher drawables and dynamic icons retain their native behavior.

The checks cover platform interfaces and Android Canvas rendering on emulators. Live integration varies with the launcher and the ROM. See [compatibility notes](docs/COMPATIBILITY.md) and [troubleshooting](docs/TROUBLESHOOTING.md).

[Apache License 2.0](LICENSE) | [Attribution](NOTICE.md)
