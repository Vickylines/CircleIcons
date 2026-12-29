# 图标渲染与复现

`:app` 处理系统集成，`:lab` 提供独立的文件导入与预览界面。二者共同引用 `:rendering`。预览应用包含六张用 Android Canvas 绘制的样例，使用系统文件选择器，导入与导出在后台线程运行。

![离线桌面样本，可以切换蒙版、状态栏颜色和通知预览尺寸](lab/desktop.png)

## 为什么按灰度处理会丢图案

折纸样例的蓝色为 `(39, 117, 255)`，橙色为 `(255, 147, 9)`。两者通道总和都是 411。旧算法先按总和判断对比度，这枚图标经历系统着色后只剩方块。

1. `Artwork` 找出有效边界，统计高不透明度像素占比和加权亮度。已有透明轮廓的图形直接使用自身的 Alpha。
2. `PlateColor` 从四边内侧采样，对红绿蓝分别拟合线性背景。水平和垂直推算的中点应当接近。
3. `PlateMask` 将像素与背景的最大通道差转换为透明度，按前景信号的第 80 百分位归一化。背景连通性不影响通知图标内部的镂空。
4. 复杂背景的两组中点偏差过大，或预测前景超过矩形面积的 60% 时，使用 AOSP 单色投影路径。纯色、低信号和稀疏图形保留原始形状。

通知分析固定在 128 × 128，输出长边上限为 256 像素。桌面图标在 256 × 256 上分析，移除从外围连通的底色，并用系统蒙版渲染。浅色透明图形使用深色衬底。桌面端的圆形预览在系统结果上增加圆形裁切。系统蒙版由设备决定。

## 浏览器与 Android 共用的代码

`LauncherPlan` 负责有效边界、前景缩放、连通底色去除和背景渐变。边缘采样沿 48 条射线进行，方向用 20 位小数的定点数表示，使半像素位置在 JVM 和 JavaScript 中落到同一个采样点。通知图标复用 `PlateMask` 和 `MonoContrast`。[TeaVM](https://www.teavm.org/docs/tooling/gradle.html) 只在独立网页构建中运行。`BrowserRenderer` 通过 [JavaScript 接口](https://teavm.org/docs/runtime/jso.html) 读写类型化数组。

六组预设的 PNG 由设备生成。导入新图片或调整前景时，网页在本机用 Canvas 合成图层，沿用预设记录的系统蒙版。两端分别由 Canvas 和 Android Drawable 解码、缩放和抗锯齿。跨端测试逐字节比较分析过程的前景、背景、蒙版与透明度，归一化尺寸的容差为 `1e-6`。

两端从 `IconAsset` 读取同一份资源清单。参照 [Android 自适应图标的尺寸约定](https://developer.android.com/reference/android/graphics/drawable/AdaptiveIconDrawable)，432 像素的图层在中间 288 像素内显示，两侧各留 72 像素。桌面图标按 48 dp、通知图标按 24 dp 生成 mdpi 到 xxxhdpi 五档。单套资源包写入分层图片、XML 和使用说明。图片通过重新编码导出。

## 桌面裁切与小图检查

Android 的[自适应图标设计指南](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)给出 108 dp 的图层和中心直径 66 dp 的安全圆。`MaskProof` 把安全圆映射到 432 像素图层的中央，直径为 264 像素。

超出安全圆的比例按前景不透明度求和。蒙版裁切则逐点计算 `前景 Alpha × (1 − 蒙版 Alpha)`，再除以前景总量。前者衡量留白，后者衡量当前蒙版实际遮住的部分。车票的两角可以在安全圆外，同时完整显示在桌面上。

### 24 像素的虚线为什么会消失

把 256 像素的通知原稿缩到 24 像素，一格约覆盖原稿上的 114 个像素。车票的每段虚线只占其中一部分。缩放算法改变了线条的不透明度，某些格子就会低于轮廓检测阈值。

1. `Silhouette` 以 Alpha 128 为界。前景沿八个方向连通，透明区域沿四个方向连通。与画布边缘相接的透明区域属于外部。原稿中面积小于四分之一个目标像素的细碎区域略去。
2. `GlyphDetail` 将各笔画和孔洞投影到小图。只有双方的最大重叠对象相互对应，才算保留。这样即使孔洞总数不变，也能发现原位置闭合、别处又多出孔洞的情况。
3. 原稿在目标格内覆盖至少八分之一像素，缩图附近三行三列中整段消失时，记作细线缺口。
4. `GlyphProof` 先检查平台实际生成的缩图。遇到差异时，尝试按重叠面积采样、局部补笔、调整阈值、分开接触位置和修复边缘。边缘修复优先处理最接近阈值的像素，最多尝试 32 格。

候选图必须改善至少一项计数，并保持其他计数持平或更好。先比较轮廓差异总数，再看细线缺口和改动总量。Alpha 改动上限取面积采样结果总量的 20% 与一个实心像素中较大者。使用者分别决定五档修正，24 px 手工调整优先。

### 一处断笔要改多少格

1.4 在选定修正方案后调用 `GlyphProof.Search.compact`，先把仍在阈值同一侧的格子恢复成原始 Alpha。接着按改动量从大到小尝试恢复其余格子，再倒序检查一次。面积采样结果达到 144 的笔画与低至 111 的透明区域优先保留，以免大孔洞收缩成一个点。

`Silhouette.simple` 在八邻域中检查前景是否连成一段，`GlyphDetail.covered` 检查附近的细线。每一轮完成后再与原稿匹配，逐项核对丢失的笔画、闭合的孔洞、新增笔画、新增孔洞和细线缺口。五项都维持或改善才采用该轮结果。

[Android SDK 图标对照](SDK-ICONS.md)记录 1.3 与 1.4 的修正范围、轮廓变化和透明度误差。1.7 对仍有差异的缩图增加局部修正。[轮廓变化](CONTOURS.md)介绍窄缝处理、跨阈值扫描与三种浏览器的复现方法。

### 为什么要检查五个尺寸

以 [六图样例](lab/CircleIcons-Android.zip?raw=true) 中的星环为例。原稿里圆点与环分开。Chrome 159 生成的 96 px 缩图中，坐标 (56, 25) 的 Alpha 为 145，连到右上方的圆点。把这一格改为 111 后，超过阈值的像素分成两个连通区域，分别包含 105 格和 1,441 格。

[像素对照](lab/inspector.png)显示 11 × 11 局部网格。`GlyphRegions` 将相邻标记归成一处，优先落在跨过阈值的格子，再看 Alpha 改动量、与区域中心的距离及坐标顺序。勾选「轮廓 ≥ 128」可以直接观察连接关系。「逐格看改动」按 Alpha 变化的绝对值降序排列，相同幅度的格子按从上到下、从左到右排列。两种浏览方式分别保留选区。

打开离线页，先在「批量检查」中进入「项目导出」，直接下载。回到列表点「整组修正」后再次下载，最后在「项目导出」中修正其余尺寸，下载第三份。对比三份 `report.csv` 的导出轮廓差异和细线缺口两列。每次均使用同一组六个 API 35 样例，每个平台检查 30 张缩图。

| 平台 | 原始缩图 | 只修正 24 px | 五档分别修正 | 实际修改张数 |
| --- | --- | --- | --- | --- |
| Chrome 159 | 31 处差异，22 格缺口 | 14 处，16 格 | 0 处，0 格 | 12 / 30 |
| WebKit 26.6 | 20 处，0 格 | 15 处，0 格 | 0 处，0 格 | 12 / 30 |
| Android 15 模拟器 | 20 处，0 格 | 15 处，0 格 | 0 处，0 格 | 12 / 30 |

其中 Chrome 的 24 px 车票从 2 段笔画恢复到 8 段，胶片从 6 个孔洞恢复到 14 个。WebKit 原始缩图已经保留这两项细节。Android 一行来自设备生成的 `lab-density-api35.csv`，中列只替换 24 px 对应的读数。零差异表示在当前阈值和面积规则下，样例的笔画与孔洞逐一对应，细线检查也通过。

项目 ZIP 为每枚图标分配单独的文件名和 XML 引用。六枚图标共享 90 个资源文件和 3 份说明文件。样张直接引用这些 PNG，打印时收起下载链接。按图分包时每个目录使用同一套固定名称，另附带原文件名的 CSV。

## 本地验证

使用 JDK 17、Android SDK 36、Python 3、Node.js 22 以上版本和一台独立模拟器。Windows 下将 `./gradlew` 换成 `gradlew.bat`，并把设备编号改成本机的模拟器编号。

```sh
./gradlew :app:assemblePhoneRelease :app:lintPhoneRelease :rendering:testDebugUnitTest :rendering:lintRelease
./gradlew :app:assembleInspectionDebug :app:assembleInspectionDebugAndroidTest
./gradlew :lab:assembleDebug :lab:assembleDebugAndroidTest :lab:assembleRelease :lab:lintRelease
./gradlew -p browser generateJavaScript testClasses
node browser/test/kernel.mjs
node browser/test/proof.mjs
python scripts/run_inspection.py --serial emulator-5554 --with-lab
python scripts/export_lab.py --serial emulator-5554 --zip docs/lab/CircleIcons-Lab.zip
```

在浏览器打开 `artifacts/icon-lab.html`。导出脚本从实验室的调试包读取 24 张 PNG，将 JavaScript、样式和图片打包到一个文件。网页支持拖入、选择或粘贴图片。

以下命令在 Chromium 和 WebKit 中导出文件，随后分别取原生实验室和网页生成的资源包，编进独立验证应用。脚本会将测试包 `com.yusd.circleicons.probe` 安装到指定模拟器，在进程内加载图标并统计覆盖率。

```sh
npm ci --prefix browser
(cd browser && npx playwright install chromium webkit)
python scripts/inspect_lab.py artifacts/icon-lab.html --serial emulator-5554 --both
python scripts/check_pack.py artifacts/lab-resources-api35.zip --serial emulator-5554
python scripts/check_batch.py artifacts/browser/chromium-proofs.zip
python scripts/check_project.py docs/lab/CircleIcons-Android.zip --serial emulator-5554
```

上例使用 API 35。选择其他系统版本时，原生资源包文件名的 API 编号随之变化。`check_pack.py`、`check_batch.py` 和 `check_project.py` 可以单独核对 ZIP 完整性、目录、PNG 尺寸和 XML 图层引用。指定设备后，独立应用依次切换 160、240、320、480 和 640 dpi 的资源配置，逐点比对系统加载的通知图标与下载文件，每套共 18,576 个透明度值。另按每层 432 × 432 核对自适应图标的前景和背景，API 33 起再核对单色图层。

在 API 35 上，六图项目有 93 个文件，逐点比对 111,456 个通知像素和 3,359,232 个图层像素。满载项目用 24 张输入图测试命名冲突与中文文件名，363 个文件共检查 445,824 个通知像素和 13,436,928 个图层像素。两种浏览器分别编译并加载自己的导出结果。

| 验证层次 | 样本与检查 |
| --- | --- |
| 纯 Java | 37 项，含 4 × 4 全部 65,536 种掩码的逐格对照、中心格周围 256 种排列、两档面积阈值、渐变背景、细线和裁切 |
| Android 检查包 | 15 项，覆盖真实 Canvas 像素、动态资源、硬件位图、平台接口和批次测量 |
| 图标实验室 | 27 项，含竖屏导出栏、旋转、双栏、中英文 170% 与 200% 字号、深浅主题、轮廓与改动格的选区恢复、独立与整组修正、导出状态 |
| JVM 与浏览器 | 20 组渲染、160 组通知缩图和 32 组桌面蒙版，逐字节比对结果和标记位置 |
| 浏览器 | Chromium 与 WebKit，320 到 1440 像素，每个引擎对照 2,420 个放大格，回放触控拖动、画笔、键盘切换、改名、撤销和 24 张满载导出 |

在 320 dp 宽的手机上将字号调至 170% 或 200%。拖动星环选区，把三位数读数换成一位数，再切换逐格查看和轮廓定位。测试同时比较说明区与「采用」按钮在屏幕上的四条边，检查两列读数各占两行、两个开关的标签各占一行。

Android 11 模拟器将字号调至 200% 后，「笔画合并或消失」换成「不透明度相同」曾让按钮上移 14 像素。中文实际占两行时高 80 像素，系统按默认字体预留的两行只有 66 像素。检查窗现在按列宽测量七条说明，取最高值。下面两张图中，选区从 (14, 5) 移到 (23, 23)，按钮上沿都在第 503 像素处。

<p>
  <img width="35%" src="lab/zoom-30.png" alt="Android 11，笔画合并或消失，采用按钮上沿在 y=503">
  <img width="35%" src="lab/zoom-30-free.png" alt="Android 11，切至不透明度相同，按钮保持原位">
</p>

<p>
  <img width="30%" src="lab/pixels-27.png" alt="Android 8.1 模拟器上的 24 px 星环，放大格从 127 变为 144">
  <img width="30%" src="lab/zoom-27.png" alt="Android 8.1 模拟器的中文 200% 字号，两列读数对齐">
  <img width="30%" src="lab/zoom-35.png" alt="Android 15 模拟器的英文 200% 字号，固定底部采用按钮">
</p>

设备自动化测试以 ActivityMonitor 返回临时文件，覆盖图片解码、渲染、PNG 和 ZIP 写入。另在 API 35 上通过系统文件选择器保存两份星环资源包。只勾选 96 px 修正时，16 个文件中仅 xxxhdpi 通知图有变化，坐标 (56, 25) 的 Alpha 从 142 变为 111。平台接口检查覆盖模拟器中的方法和字段，真机上的模块启用与系统主题表现取决于设备环境。

## 检查五档尺寸的耗时

### 1.3 复用原稿扫描

`Silhouette` 按行扫描连通的像素段。`GlyphMaster` 只遍历一次 256 px 原稿，再按目标尺寸筛掉过小的区域。找到完整轮廓后，只对改动量更小的候选继续计算。浏览器保留各自的缩放步骤，将其余四档缩图按原尺寸排在一起，一次读取。

对照版本为 [2da364d](https://github.com/Vickylines/CircleIcons/commit/2da364d66e05de8df93ec6cd13a23f28d88e6700)。在该版本构建浏览器渲染器，用同一台模拟器导出 `baseline.html`，再从 [1.3](https://github.com/Vickylines/CircleIcons/tree/438b296969e709eccb5cce3c0585032ecf3c9759) 的离线包取出网页作为 `v13.html`。以下两条命令要求两个版本生成的图片逐格相同。使用本机 Chrome 时设置环境变量 `CHROME_CHANNEL=chrome`。

```sh
node browser/test/benchmark-density.mjs baseline.html v13.html chrome.json chromium
node browser/test/benchmark-density.mjs baseline.html v13.html webkit.json webkit
```

每批重新检查六枚图标的五档缩图。计时前逐格比对修正前后的 Alpha、标记和统计值。每次启动先预热三批，再交替运行九轮，每轮取两批的平均耗时。下表为三次独立启动共 27 个读数的中位数。使用 Windows 11 与 Core Ultra 9 275HX，计时包括缩放、读取和分析，图像解码、界面布局与打包另计。

| 浏览器 | 每档单独检查 | 复用原稿扫描 | 每批用时减少 |
| --- | --- | --- | --- |
| Chrome 159.0.8154.113 | 112.3 ms | 53.3 ms | 52.5% |
| WebKit 26.6 | 68 ms | 34.5 ms | 49.3% |

### 1.4 保留原始边缘

用两个版本的离线包重新测量。每轮使用相同的六枚图标，交替顺序测量一对各 30 张的缩图。计时前逐格核对原稿、原始缩图和标记。每一格的修正方向须与 1.3 一致，幅度可减小至零。三次独立启动共 27 对读数，单位为毫秒。

| 浏览器 | 1.3 中位数 | 1.4 中位数 | 逐对相减的中位数 | 改动格数，1.3 → 1.4 |
| --- | ---: | ---: | ---: | ---: |
| [Chrome 159](lab/timing14-chromium.json) | 52.70 | 50.65 | +4.15 | 3,766 → 36 |
| [WebKit 26.6](lab/timing14-webkit.json) | 33.50 | 36.50 | +2.00 | 3,142 → 26 |

两组中位数来自各自排序后的第 14 个读数。逐对相减则先计算每一轮 1.4 相比 1.3 增加的耗时，再排序取中位数。两个浏览器的配对结果都显示，缩小修正范围需要增加少量计算。

```sh
node browser/test/benchmark-density.mjs v13.html CircleIcons.html chrome.json chromium --repairs
node browser/test/benchmark-density.mjs v13.html CircleIcons.html webkit.json webkit --repairs
```

## 逐格编辑的耗时

画笔移动时只需要重新标记 24 像素画布。编辑器打开时建立一次原稿投影，之后调用 `inspectGlyph` 返回的读取函数。关闭编辑器时释放引用。

```sh
node browser/test/benchmark.mjs artifacts/icon-lab.html chromium
node browser/test/benchmark.mjs artifacts/icon-lab.html webkit
```

每批六个样例，每个样例重放 24 个落笔位置。计时前逐格比较标记和七项读数。预热两轮，交替运行九轮，表中为三次启动共 27 个读数的中位数，每批 144 次分析。两组都计入建立投影的开销，画布绘制与下载在计时范围外。测试设备运行 Windows 11。

| 浏览器 | 每次完整分析 | 每张图复用投影 |
| --- | --- | --- |
| Chrome 159.0.8154.113 | 122.2 ms | 4.8 ms |
| WebKit 26.6 | 78 ms | 4 ms |

## 七轮交替对照

保留旧版本的检查包，在当前目录运行上述构建命令，然后执行以下命令。基线代码为 [9c43211](https://github.com/Vickylines/CircleIcons/commit/9c43211c1c828bec8ab050286b56eca79710f5e6)。

```sh
git worktree add --detach ../circle-baseline 9c43211
./gradlew -p ../circle-baseline :app:assembleInspectionDebug
python scripts/benchmark_normalization.py --serial emulator-5554 --baseline ../circle-baseline/app/build/outputs/apk/inspection/debug/app-inspection-debug.apk
```

在同一台 Android 15 x86_64 模拟器上使用相同的测试 APK。每批包含三组 128 像素纯色底板和圆形前景，各处理四次。每次启动预热四批，记录 15 批。表中每一列是一次独立启动的中位数，轮次之间交换运行顺序。

| 每批 12 枚，单位 ms | 第 1 轮 | 第 2 轮 | 第 3 轮 | 第 4 轮 | 第 5 轮 | 第 6 轮 | 第 7 轮 | 中位数 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 原版 | 132.388 | 121.901 | 76.684 | 66.488 | 40.973 | 65.237 | 51.992 | 66.488 |
| 当前版 | 5.514 | 4.789 | 4.921 | 6.008 | 4.923 | 4.558 | 4.851 | 4.921 |

同批次的 ART 进程分配量按图标折算，中位数从 700,416 字节降至 72,362 字节，下降 89.7%。这个计数来自 `art.gc.bytes-allocated`，统计 Java 堆上的分配。位图的原生内存、复杂背景的备用路径和系统启动耗时另计。

升级构建工具前的一次独立重复实验得到 57.187 ms 和 5.072 ms，ART 分配量中位数一致。CPU 调度会影响模拟器计时，持续集成只校验图像与行为。
