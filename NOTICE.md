# Notices

`MonochromeIconFactory.java` and `MonoContrast.java` in the rendering module derive from Android Open Source Project / LineageOS.

Copyright (C) 2024 The Android Open Source Project. Licensed under the Apache License, Version 2.0.

[Upstream implementation](https://github.com/LineageOS/android_frameworks_libs_systemui/blob/lineage-22.2/iconloaderlib/src/com/android/launcher3/icons/MonochromeIconFactory.java)

CircleIcons adapts the package namespace, removes the AndroidX annotations and wraps notification glyphs in an unmasked inset. It uses PorterDuff SRC on Android 8.1 and shares the contrast calculation between the Android renderer and the offline preview.

The full license is in `LICENSE` and is also bundled in the APK at `assets/licenses/AOSP.txt`.

The standalone HTML preview contains JavaScript compiled with TeaVM 0.17.1 and its class library, released under Apache-2.0 by the TeaVM project. See https://github.com/konsoletyper/teavm.

Gradle Wrapper is distributed by the Gradle project under Apache-2.0. Its JAR and distribution are verified by the upstream SHA-256 checksums pinned during setup. Xposed API is a compile-only dependency and is not bundled in the release APK.
