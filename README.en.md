# CircleIcons

Convert legacy icons into adaptive launcher layers and tintable notifications. Check the actual crop, find missing strokes and filled holes, then choose a correction at each Android density.

[Download the offline lab](docs/lab/CircleIcons-Lab.zip?raw=true) | [Six-icon Android resource pack](docs/lab/CircleIcons-Android.zip?raw=true) | [中文](README.md) | [Rendering and measurements](docs/RENDERING.md)

## Room for one more PNG

[Download the offline density study](docs/lab/Density.zip?raw=true) | [Measurements](docs/DENSITY.md) | [Run the probe](docs/DENSITY-RUN.md)

Open `Single.html`. At 380 dpi on the Android 15 emulator the anchor has two tiny holes in its arms. Adding a 440 dpi PNG closes them. Select 总量优先 to spend the same one-file allowance on the tram. Choose 看变差处 to inspect a window that fills in at 213 dpi.

In `Density.html`, raise the allowance to eight and select 逐项保护. Across 24 icons, 481 density settings and three Android emulators, the extra 12,918 bytes improve 210 renderings while preserving the five measured counts in every other rendering. Download the additional resources with 下载补图 ZIP.

## Can you tell the ferries apart?

Open the offline lab, then choose 批量检查 and 进港与离港. The first pair uses teal and orange to distinguish arrival from departure. After tinting, the two notifications share every alpha value at all five densities.

![Arrival and departure at 24 px, with the two arrowheads compared in the centre](docs/lab/pier.png)

Select 加小箭头 and check 只看轮廓. At 24 px and an alpha cutoff of 128, just two pixels separate the silhouettes. Choose 重画轮廓 to compare the new pier and bow. The difference grows to 128 pixels. Edit one icon, save the project and run `node browser/bin/similar.mjs project.zip --format csv` to inspect every pair in the Android export.

[Measurements and replication steps](docs/SIMILAR.md) | [Node.js kit](docs/lab/CircleIcons-Tools.zip?raw=true)

## Harbour, a set of 24 wayfinding icons

[Download the interactive gallery and printable sheet](docs/lab/Harbour.zip?raw=true) | [Comparison method and measurements](docs/VERSIONS.md)

![Two editions of the ticket sign alongside the complete Harbour collection](docs/lab/harbour.png)

Open `Harbour.html` and select the bicycle. At 24 px, the new frame takes the notification mask from two holes to four. The gallery includes editable SVGs, both workspaces and Android projects, and a CSV with all 360 resources. Four revised designs account for 48 changed files.

## Why did the ferry gain two holes?

![Ferry masks and magnified insets with two orange pixels in WebKit](docs/lab/sampling.png)

Open `Sampling.html` from the gallery. Switch the threshold from 119 to 120. Two extra holes appear in the WebKit mask. Switch to fixed sampling to see all three engines agree. The page includes both editions at five sizes and works offline.

At threshold 128, browser scaling produced different stroke or hole counts in 22 of the 240 comparisons. With fixed sampling on the same sRGB PNGs, Chrome, Firefox and WebKit saved identical workspaces and byte-for-byte identical Android ZIPs. The [sampling study](docs/SAMPLING.md) includes the original measurements and timing logs. Moving raster generation and encoding to background workers cut the median export time for 24 icons from 2.64 s to 0.95 s in WebKit.

[Download the offline build kit](docs/lab/CircleIcons-Tools.zip?raw=true) and run `node browser/bin/demo.mjs` in the extracted folder with Node.js 24 to reproduce the original, revised and hand-edited projects. Run it again to verify the files on disk.

To check your own exports, compare the two project ZIPs in the offline lab or run the same analysis with Node.js 24.

```sh
node browser/bin/compare.mjs before.zip after.zip --format json --fail-on shape
```

The shape rule flags removed resources and changes in the connectivity of strokes and holes. Exit codes are 0 for a pass, 1 for a matching change and 2 for invalid input.

## Where did the little moon go?

Unzip the lab and open `CircleIcons.html`. The browser UI is in Chinese. All image processing runs locally.

1. Choose **批量检查** (batch check), then **项目导出** (project export). Select **星环** (orbit) and compare 24, 36, 48, 72 and 96 px.
2. At 96 px, open the magnifier. Select **轮廓 ≥ 128** to see which pixels count as ink. Drag the overview or use the arrow keys to compare the same position in both grids.
3. Apply this correction first, apply the rest as a group, then undo the group. Your individual choice stays in place.

![Five densities, one resource name and a before and after preview](docs/lab/project.png)

In Chrome 159, a single pixel joins the moon to the ring in the 96 px image. Changing its alpha at (56, 25) from 145 to 111 separates the 105-pixel moon. Each platform checks its own resampled pixels.

![The inspector shows the same pixel in both outlines](docs/lab/inspector.png)

Choose **逐格看改动** to step through edits, starting with the largest change in opacity. Switch back to return to the same highlighted region. The [Android inspector](docs/lab/pixel-edits.png) keeps both positions when you rotate the phone.

## When do two strokes separate?

Open **轮廓变化** (Contours) and choose **菱窗示例**. Select **上一处变化** to move to 115. The two diamonds touch, leaving 14 small holes. Select **下一处变化** to move to 116. A continuous channel separates them again.

[Download the interactive diamond and its 255 CSV rows](docs/lab/Diamond.zip?raw=true)

![The two bands compare counts with the original at 255 alpha thresholds](docs/lab/contours.png)

Return to your own icon to try the five sizes. Download a standalone comparison page with just the three alpha masks and their counts. In the [Android lab](docs/lab/contours-android.png) you can rotate the phone and export all 255 rows to CSV. Moving the slider leaves the resource pack intact.

[Tests on Android SDK vectors](docs/CONTOURS.md) covered 4,325 thumbnails across Chrome, Firefox and WebKit. Raw thumbnails had 407 contour discrepancies. Nine remained after the previous pass, and 1.7 resolved all nine. The table reports separate results for PNGs and the difference from independently rendered pixels.

## Try a blind comparison

Choose **盲选** in the project export dialog. Pick the more recognizable icon at its original size, switch backgrounds or zoom in. You can also download a standalone review sheet, send it to a teammate and import their JSON response.

Only a strict majority can suggest a change. Review the totals for each size, apply the changes together or undo them in one step. Hand edits at 24 px take precedence. The [test guide](docs/REVIEW.md) explains the pairing and export checks.

![Two notification icon candidates on the same background](docs/lab/review.png)

## Find one changed pixel

Open **批量检查 → 车票练习 → 逐格编辑 → 定位改动**. On row 14, column 12, opacity changed from 1 to 255. Click **还原此格** to shorten the line by a pixel, then **撤销** to undo. You can also drag the [ticket project](docs/lab/boat-ticket.circleicons?raw=true) into the lab.

In **批量检查**, choose **保存工程**. Drop `icons.circleicons` back into the lab to restore the list, resource names, hand edits and current ballot. The [project file](docs/WORKSPACE.md) contains working copies of imported images. Use the standalone review sheet to collect feedback.

## Use the output in an Android app

Drop, paste or select up to 24 PNG, JPEG or WebP images. To see where the launcher mask clips the artwork, select **车票** (ticket), set the foreground to 110% and choose **适配** to fit. The [pixel editor](docs/lab/pixel-editor.png) offers a brush, eraser, restore and undo at 24 px. Use the arrows and Space to edit with the keyboard. Batch fixes preserve hand edits.

**项目导出** assigns each icon a separate Android resource name. Edit a name to change both the launcher and notification references. Extract the ZIP and merge its `res` tree into `app/src/main/res`.

| File | Contents |
| --- | --- |
| `index.html` | Offline contact sheet with light and dark backgrounds, PNG links and an A4 print layout |
| `report.csv` | Stroke, hole and thin-line findings for each size and the correction used |
| `README.txt` | Launcher and notification references for each icon |
| `res/` | Five launcher and notification sizes, adaptive layers and XML |

For the ticket, set `android:icon="@mipmap/ic_ci_ticket_launcher"` on the application and use `setSmallIcon(R.drawable.ic_ci_ticket_notification)`. A [probe app](browser/probe) builds the six-icon ZIP and compares 111,456 notification alpha values and all three adaptive layers on Android.

To distribute each icon separately, choose **按图分包**. Each numbered folder uses the same short resource names. The outer CSV includes input filenames. The combined project uses only the resource names.

## Standalone app

On Android 8.1 or later, try one of the six samples or import an image with the system picker. **Check export** controls the launcher fit and each of the five notification sizes independently. Saving a standalone PNG preserves the 256 px notification master.

<p>
  <img width="31%" src="docs/lab/paper-en.png" alt="Recovering a plane from two colors with identical RGB sums">
  <img width="31%" src="docs/lab/proof-ticket-en.png" alt="Fitting the ticket inside the safe area">
  <img width="31%" src="docs/lab/proof-orbit-en.png" alt="Inspecting the 96 px orbit icon">
</p>

On a phone, the three export controls stay visible while you scroll through the previews. The [pixel inspector](docs/lab/pixels-en.png) keeps the selected point on rotation. Large text and narrow screens use a stacked layout.

## Build

Use JDK 17, Android SDK 36 and the included Gradle wrapper. On Windows, use `gradlew.bat`.

```sh
./gradlew :lab:installDebug
./gradlew :rendering:testDebugUnitTest :rendering:lintRelease :lab:lintRelease
./gradlew :app:assemblePhoneRelease :app:lintPhoneRelease
```

The browser runs the same Java analysis compiled with TeaVM. The `inspection-api-35` artifact from [Actions](https://github.com/Vickylines/CircleIcons/actions/workflows/android.yml) includes the current offline page, screenshots and exports.

## System module

[Module releases](https://github.com/Vickylines/CircleIcons/releases)

The module in `:app` requires a rooted AOSP, Pixel or LineageOS-style installation with a legacy Xposed-compatible framework. Enable the module for the desired processes, such as SystemUI, Launcher3, Pixel Launcher or Settings. Restart those processes. Existing adaptive launcher drawables and dynamic icons retain their native behavior.

The checks cover platform interfaces and Android Canvas rendering on emulators. Live integration varies with the launcher and the ROM. See [compatibility notes](docs/COMPATIBILITY.md) and [troubleshooting](docs/TROUBLESHOOTING.md).

[Apache License 2.0](LICENSE) | [Attribution](NOTICE.md)
