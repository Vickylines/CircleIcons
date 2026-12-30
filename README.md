# CircleIcons

把带底色的旧图标变成 Android 自适应图标和可着色的通知图标。导出前可以检查桌面裁切，找出缩图里断开的笔画和闭合的孔洞，逐档选择要保留的修正。

[下载离线实验室](docs/lab/CircleIcons-Lab.zip?raw=true)　[六图 Android 资源包](docs/lab/CircleIcons-Android.zip?raw=true)　[算法与实测](docs/RENDERING.md)　[English](README.en.md)

## 只能多带一张通知图，补给谁

[下载《两档之间》](docs/lab/Density.zip?raw=true)　[测量与复算](docs/DENSITY.md)　[在自己的工程上试](docs/DENSITY-RUN.md)

![船锚在 380 dpi 下的两次绘制，左右对照原图和补图](docs/lab/density.png)

解压后打开 `Single.html`。在 Android 15 的 380 dpi 画面里，船锚两侧各有一个小孔。加一张 440 dpi 图，两个小孔都消失了。切到「总量优先」，程序会建议补有轨电车。点「看变差处」，看看车顶在 213 dpi 时发生了什么。

`Density.html` 可以把预算调到 8 张。把补图编译成应用，在三套模拟器上逐一加载 24 枚图标和 481 档密度。逐项保护方案让 210 个画面的计数改善，其余画面的五项计数保持原值。点「下载补图 ZIP」，把新增的 PNG 合入 Android 工程。

## 进港和离港，只换颜色够吗

打开离线实验室，选「批量检查」「进港与离港」。第一版用青色和橙色表示方向。两图变成单色通知后，五档都完全相同。

![两枚渡轮信号的箭头方向相反，24 像素下重合 99%](docs/lab/pier.png)

切到「加小箭头」，勾选「只看轮廓」。24 px 下，两支箭头只差两格。选「重画轮廓」，区别扩大到 128 格。也可以点「编辑 A」改一格，再导出 Android 项目。

[三版对照与 SDK 实测](docs/SIMILAR.md)　[命令行检查](docs/BUILD-KIT.md#查找同一包中的相似通知图)

## 江岸通行

[离线图册和演示](docs/lab/Harbour.zip?raw=true)　[核对两版](docs/VERSIONS.md)　[命令行构建工具](docs/lab/CircleIcons-Tools.zip?raw=true)

![江岸通行，选择 24 枚轮渡站图标中的船票，查看两版 Android 桌面图标](docs/lab/harbour.png)

解压后打开 `Harbour.html`，点「有改动 4」，选单车的 24 px 通知图。加了斜梁以后，孔洞从两个变成四个。点「查看像素」放大检查，点「下载资源」可取两套 SVG 原稿、可继续编辑的工程和 Android 项目。

在实验室打开「批量检查」「核对两版」，选入两份 Android 压缩包。360 份资源中有 48 份发生改动。选「车票示例」还可以试试从 90 份资源中找到唯一变化的一格。

## 船头为什么多了两个孔

![三幅渡轮通知图，右侧的放大窗显示两个橙色方格](docs/lab/sampling.png)

打开图册里的 `Sampling.html`，把阈值从 119 调到 120。WebKit 的船头多出两个小孔，另两端的形状保持原样。点「固定采样」，三个浏览器读到同样的不透明度。

用同一批 PNG 原稿测试两版图标，240 组通知图中有 22 组的笔画或孔洞数量因浏览器而异。勾选「导入 PNG 时固定采样」后，三端导出的工程和 Android 项目分别逐字节相同。用 [Node.js 24](docs/BUILD-KIT.md) 也可以重建这三个样例。[查看对照方法和完整读数](docs/SAMPLING.md)。

24 枚图标一起导出时，网页在后台同时处理最多三枚。WebKit 上项目打包的中位耗时从 2.64 秒降到 0.95 秒。点「取消」可以返回修改。

## 星环上方的圆点去哪了

解压离线实验室，打开 `CircleIcons.html`，选「批量检查」和「项目导出」。网页在本机处理图像。

1. 选「星环」，依次查看 24、36、48、72、96 px。橙色标出与原稿有差异的区域。
2. 在 96 px 点放大镜，选「轮廓 ≥ 128」。勾选「逐格看改动」，对照同一格的不透明度。拖动图标或按方向键可以查看周围的像素。
3. 采用这一档修正，再修正其余图片。点「撤销整组修正」，先前单独采用的选择会保留。

![从一份 Android 项目中同时检查六枚图标的五档通知缩图](docs/lab/project.png)

Chrome 159 生成的 96 px 星环里，圆点与环连成一笔。坐标 (56, 25) 的不透明度从 145 降至 111，圆点与环重新分开，圆点占 105 个像素。各平台会检查自己实际缩放的图片。

![星环边缘从超过阈值变为低于阈值，圆点与环分开](docs/lab/inspector.png)

换成 24 px，修正涉及多格时可以按改动量从大到小逐个查看。切回轮廓检查，选区回到刚才的位置。

## 找到笔画分开的一刻

点「轮廓变化」打开「菱窗示例」，再点「上一处变化」。阈值为 115 时，白色区域连成一片，内部出现 14 个小孔。点「下一处变化」，阈值升到 116，内外两段笔画重新分开，留下一圈连续的空隙。

[下载菱窗对照页和 255 行读数](docs/lab/Diamond.zip?raw=true)

![对照原稿、24 像素缩图与修正结果，斜纹表示笔画或孔洞数量有差异](docs/lab/contours.png)

换回自己的图标，拖动标尺观察五档缩图。下载对照页可以把当前三张轮廓和读数交给同伴。默认导出原始缩图，选择「采用这档修正」才会改变资源包。

[复现实测](docs/CONTOURS.md)。Chrome、Firefox 和 WebKit 共生成 4,325 张 Android SDK 矢量缩图。原始图有 407 处轮廓差异，上一版修正后剩 9 处，1.7 将这 9 处全部修复。

## 先选图，再看改了哪里

在「项目导出」里点「盲选」。先按原尺寸观察 A 和 B，选一张更容易认出的图。也可以下载单文件盲选页，发给同伴后收回 JSON。对照每张图的票数与像素变化，决定是否采纳。

一方获得过半票数才建议切换。手工调整的 24 px 图优先保留，整组选择可以撤销。[盲选与导出核对](docs/REVIEW.md)

![在相同背景和尺寸上对照两枚通知图标](docs/lab/review.png)

## 找出改动的一格

点「批量检查」「车票练习」「逐格编辑」「定位改动」。第 14 行、第 12 列从 1 变到 255。点「还原此格」观察白线长度，再点击「撤销」。[下载车票工程](docs/lab/boat-ticket.circleicons?raw=true)

在「批量检查」点「保存工程」。下次把 `icons.circleicons` 拖回页面，可继续改图、调整资源名或完成盲选。工程包含自选图标的工作副本。[工程内容与复测](docs/WORKSPACE.md)

## 把图标放进应用

可拖入、选择或粘贴 PNG、JPEG、WebP，每批最多 24 张。选「车票」，把前景调到 110% 观察裁切，再点「适配」。在[逐格编辑器](docs/lab/pixel-editor.png)中，可用画笔、橡皮或方向键和空格修改 24 px 图。批量修正保留手绘像素。

![车票前景与安全圆、蒙版预览和原尺寸通知图标](docs/lab/batch.png)

「项目导出」为每枚图标分配独立资源名。可直接编辑，重名时会定位到对应输入框。下载项目 ZIP 后，将 `res` 的内容合并到 `app/src/main/res`，保留子目录。

| 样例文件 | 用途 |
| --- | --- |
| `index.html` | 离线切换深浅状态栏，点击原尺寸 PNG，打印 A4 样张 |
| `report.csv` | 逐尺寸查看笔画、孔洞、细线缺口和导出方式 |
| `README.txt` | 复制每枚桌面图标和通知图标的引用 |
| `res/` | 五档桌面及通知图片、自适应图层和 XML |

车票在清单的 `application` 上使用 `android:icon="@mipmap/ic_ci_ticket_launcher"`，通知使用 `setSmallIcon(R.drawable.ic_ci_ticket_notification)`。六图样例在 [Android 验证应用](browser/probe)中编译并加载，逐点对照 111,456 个通知像素和三个自适应图层。

需要分开交付时，选「按图分包」。每个编号目录使用同一套短名称，外层 CSV 记录原文件名。共享项目包只写资源名。

## 独立 Android 应用

Android 8.1 及以上可直接打开图标实验室。选一个样例，或用系统文件选择器导入图片。进入「导出检查」后，可以分别设置桌面适配与五档通知修正。点[轮廓变化](docs/lab/contours-android.png)查看当前尺寸，旋转屏幕后可从原阈值继续。点「导出 CSV」保存全部 255 档读数。单独保存通知 PNG 时会保留 256 px 原稿。

<p>
  <img width="31%" src="docs/lab/paper-zh.png" alt="从通道总和相同的蓝色和橙色中提取折纸">
  <img width="31%" src="docs/lab/proof-ticket-zh.png" alt="车票边角与前景安全圆">
  <img width="31%" src="docs/lab/proof-orbit-zh.png" alt="选择星环的 96 像素修正">
</p>

竖屏浏览五档效果时，底部可以直接保存桌面 PNG、通知 PNG 或资源包。在[横屏](docs/lab/landscape.png)下，一边选图和保存，一边查看预览。在[像素对照](docs/lab/pixels-zh.png)中切换到[逐格看改动](docs/lab/pixel-edits.png)，旋转屏幕后仍可从上次选中的位置继续。

## 本地构建

准备 JDK 17 和 Android SDK 36。Windows 使用 `gradlew.bat`。

```sh
./gradlew :lab:installDebug
./gradlew :rendering:testDebugUnitTest :rendering:lintRelease :lab:lintRelease
```

网页的图像分析由同一套 Java 代码编译而来，样例图取自 Android Canvas。[复现指南](docs/RENDERING.md)包含源码构建、像素比对和性能测量。[Actions](https://github.com/Vickylines/CircleIcons/actions/workflows/android.yml) 的 `inspection-api-35` 归档提供当前构建的网页、检查报告与下载样例。

## 系统模块

[下载系统模块发行版](https://github.com/Vickylines/CircleIcons/releases)

`:app` 适用于启用传统 Xposed API 的 AOSP、Pixel 和 LineageOS 等系统。按使用场景选择 SystemUI、桌面、设置、应用安装器、文件管理器或分享面板等作用域。启用后重启对应进程。

- 桌面直接使用系统的自适应蒙版。原生自适应图标保留原有层次。
- 通知图标沿用系统明暗主题与壁纸着色。动画、状态列表、级别列表及其常见包装保留动态行为。
- 厂商定制桌面与 SystemUI 的接口差异见[兼容性说明](docs/COMPATIBILITY.md)。

```sh
./gradlew :app:assemblePhoneRelease :app:lintPhoneRelease
```

Windows 使用 `gradlew.bat`。本地构建的实验室签名与系统模块分开管理。

## 代码结构

| 目录 | 职责 |
| --- | --- |
| `rendering` | 图像采样、背景估计、轮廓提取、桌面蒙版 |
| `app` | 系统集成与兼容性检查 |
| `lab` | 独立 Android 预览、文件导入与导出、离线网页模板 |
| `browser` | TeaVM 编译、离线交互、逐像素回归、独立 Android 资源验证应用 |
| `scripts` | 设备测试、基准对照、资源包校验和网页打包 |

[Apache License 2.0](LICENSE)　[第三方代码说明](NOTICE.md)
