# CircleIcons

Turn legacy Android artwork into adaptive launcher layers and tintable notification icons. Check how the foreground fits a mask, inspect small details at 24 px, and export a resource tree ready for an Android project.

[Download the offline lab](docs/lab/CircleIcons-Lab.zip?raw=true) | [中文](README.md) | [Rendering and measurements](docs/RENDERING.md) | [Module releases](https://github.com/Vickylines/CircleIcons/releases)

## Try the ticket

Unzip the download and open `CircleIcons.html`. The browser UI is in Chinese. All processing runs locally.

1. Choose **批量检查** (batch check). The ticket starts selected. Compare the perforated line on the two enlarged thumbnails and the 24 px images beneath them.
2. Increase the foreground to 110%. Red indicates clipping. **适配** fits the foreground inside the safe circle.
3. Select **胶片** (film) or **星环** (orbit) to inspect enclosed spaces. Use **整组修正** to apply the suggested fixes. Click again to undo the group.

![Launcher geometry and notification detail on the ticket sample](docs/lab/batch.png)

The lab checks the actual pixels produced by each platform. Different resampling filters can give the same icon different findings. Inspect the 24 px suggestion before committing it. **逐格编辑** opens a grid with paint, erase, restore, undo and redo. Group corrections preserve manual pixel edits.

## Export to Android

Drop, paste or select up to 24 PNG, JPEG or WebP images. The batch ZIP contains a numbered directory per icon and a `report.csv` mapping each directory to its input name, scale and findings. Merge the selected `res` directory into `app/src/main/res`. Rename resources and update XML references when using multiple sets together.

Set `android:icon="@mipmap/ic_ci_launcher"` on the application and use `setSmallIcon(R.drawable.ic_ci_notification)` on notifications. Each set includes five densities, adaptive layers for Android 8.0+ and a monochrome layer for Android 13+. A separate [probe application](browser/probe) compiles the downloads and compares the resulting notification pixels at all five densities.

## Standalone app

Run the independent lab on Android 8.1 or later. Try the six examples or import an image with the system picker. **Check export** offers independent controls for the launcher foreground and the mdpi notification. The 256 px master stays available as a separate PNG.

<p>
  <img width="31%" src="docs/lab/paper-en.png" alt="Recovering the paper plane from two colors with identical RGB sums">
  <img width="31%" src="docs/lab/proof-ticket-en.png" alt="Fitting the ticket inside the safe area">
  <img width="31%" src="docs/lab/proof-orbit-en.png" alt="Comparing the orbit glyph before and after repair">
</p>

## Build

Use JDK 17, Android SDK 36 and the included Gradle wrapper. On Windows, use `gradlew.bat`.

```sh
./gradlew :lab:installDebug
./gradlew :rendering:testDebugUnitTest :rendering:lintRelease :lab:lintRelease
./gradlew :app:assemblePhoneRelease :app:lintPhoneRelease
```

The browser runs the same Java analysis compiled with TeaVM. The `inspection-api-35` artifact from [Actions](https://github.com/Vickylines/CircleIcons/actions/workflows/android.yml) includes the current offline page, screenshots and exports.

## System module

The module in `:app` requires a rooted AOSP, Pixel or LineageOS-style installation with a legacy Xposed-compatible framework. Enable the module for the desired processes, such as SystemUI, Launcher3, Pixel Launcher or Settings. Restart those processes. Existing adaptive launcher drawables and dynamic icons retain their native behavior.

The checks cover platform interfaces and Android Canvas rendering on emulators. Live integration varies with the launcher and the ROM. See [compatibility notes](docs/COMPATIBILITY.md) and [troubleshooting](docs/TROUBLESHOOTING.md).

[Apache License 2.0](LICENSE) | [Attribution](NOTICE.md)
