# Changelog

## Unreleased

### Offline lab 1.9

- Import sRGB PNGs with fixed sampling to produce the same editable workspace and Android ZIP across Chrome, Firefox, WebKit and Node.js 24.
- Inspect two editions of the ferry and 23 other wayfinding signs at five sizes. Change the threshold, move the magnifier and export the full set of readings.
- Preview very narrow artwork at notification size and add a wider copy. Keep the original alongside it.
- Keep the editor responsive while encoding up to three icons at once. Cancel a running export and immediately reopen the project.
- Build and verify saved projects offline with the command-line kit. Its three samples include the original, revised and hand-edited Harbour collections.

### Offline lab 1.8

- Compare two Android project exports by resource name, purpose and density. Open a single changed pixel, swap editions, download the full CSV or share an offline detail page.
- Check the same files from Node.js with optional rules for removed resources, stroke and hole changes, threshold crossings or any visible change.
- Explore the 24 original Harbour icons with their source SVGs, two working Android projects and a print sheet.

### Icon Lab 1.7

- Inspect all 255 opacity thresholds. Compare the original, the scaled icon and its correction with a shared cursor in the browser and on Android.
- Repair narrow gaps and preserve local detail when reducing the artwork to a notification mask.

### Offline lab 1.6

- Save a project with source images, editable strokes and per-density choices. Reopen the project and undo a previous change.

### Offline lab 1.5

- Compare the two notification masks in a blind review at their original size, on light and dark surfaces, or magnified.
- Share a standalone HTML sheet, import JSON responses, and review a strict majority at each density before changing the export. Identical pairs share one question.
- Resume a partial review within the lab. One undo restores the previous selection across the project. Manual 24 px edits stay in place.

### Icon Lab 1.4

- Step through every changed pixel in order of the absolute change in opacity. Switch back to the same highlighted region on Android or in the browser.
- Keep the original antialiasing outside the repair. Restore redundant edge pixels while checking thin strokes, enclosed areas and the identity of each component.
- Keep the apply button in view when scrolling through a pixel comparison at 170% and 200% font sizes.
- Compare notification thumbnails with matching [Android SDK images](docs/SDK-ICONS.md) and with direct renders of vector paths at five sizes.

### Icon Lab 1.3

- Inspect and correct notification icons at 24, 36, 48, 72 and 96 px. Compare alpha values or threshold masks at the same coordinates on Android and in the browser.
- Keep all three exports visible while scrolling through comparisons on a phone.
- Export up to 24 named icons into a shared Android resource tree with a printable offline sheet, a per-density CSV and code references.
- Compare compiled notification assets and adaptive layers with the source PNGs in a separate Android app.
- Reuse the source silhouette across sizes, scan connected runs and stop testing candidates that cannot improve the result.

### Icon Lab 1.2

- Inspect actual launcher crops, recover 24 px strokes and counters, and opt into each correction separately.
- Batch-check up to 24 images offline. Edit individual pixels, undo grouped adjustments and export a CSV alongside numbered Android resources.
- Verify the notification alpha values selected by Android at each of the five densities.

### Shared rendering and export

- Share plate fitting, connected background removal, silhouette extraction and contrast adjustment between Android and an offline browser lab.
- Import local images, inspect adaptive layers and export transparent PNG or Android resources for five density buckets.
- Exercise the generated XML and PNG files in an independent Android application.
- Cross-check JVM and browser pixels on flat, transparent, textured and gradient artwork.

## 3.0.0-beta.1

- Replace Android-17-specific method assumptions with independent capability detection.
- Add Oreo/Pie Launcher3, older iconloaderlib and Pixel Launcher package paths.
- Support legacy String cache fingerprints and newer structured launcher state.
- Preserve status-bar tinting; support older SystemUI without conversation fields.
- Scope notification cache invalidation to ROMs that actually expose the required cache schema.
- Replace API-29-only blending with API-27-compatible PorterDuff compositing.
- Support hardware-backed bitmap input and bound generated status-icon bitmap size.
- Add Google variants of supported system packages to the recommended scope.
- Add reproducible Gradle builds, Android rendering/interface inspection, CI and public documentation.

## 2.3 (private device build)

- Repair opaque notification small icons before SystemUI tinting.
- Retain adaptive app artwork, package-update cache invalidation and profile badging.
- Verified on the original Pixel 4 XL / LineageOS device; not previously a portable public release.
