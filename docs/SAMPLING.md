# 同一张图，三种缩放结果

[离线对照页和图册](lab/Harbour.zip?raw=true)　[图标实验室](lab/CircleIcons-Lab.zip?raw=true)　[离线构建工具](lab/CircleIcons-Tools.zip?raw=true)

## 船头多出的两个孔

打开 `Sampling.html`，依次点 119 和 120。WebKit 的渡轮从三个孔变为五个。点 129，两个小孔又消失了。

![渡轮整图和 9 × 9 像素局部，WebKit 多出两个橙色方格](lab/sampling.png)

三幅图取自同一份修订稿的 48 px 通知图。第 21 行第 23 列，Chrome、Firefox 和 WebKit 的不透明度分别为 165、133 和 119。阈值从 119 升到 120 时，WebKit 在船头两边各空出一格。升到 129 时，下面一格也变成背景，两个小孔各自连入了更大的空隙。

切到「固定采样」，这一格的三个读数都变成 165。点图或按方向键可以逐格查看。选「下一处差异」会跳到下一个归属不同的格子。切换图标、尺寸和版本后，导出的 CSV 按当前阈值重算全套读数。

## 同一批图的结果

《江岸通行》共 24 枚图标。初版和修订版各导出五档通知图，共 240 组。网页展示的是三套实际导出记录。浏览器版本与原稿摘要可在表中查看。

| 按阈值 128 核对 | 浏览器缩放 | 固定采样 |
| --- | ---: | ---: |
| 至少一格不透明度有差别 | 240 组 | 0 组 |
| 至少一格分处阈值两边 | 220 组 | 0 组 |
| 笔画或孔洞数量出现分歧 | 22 组 | 0 组 |

同一版图标横向比较，核对的是三个浏览器的输出。初版中，Chrome 和 WebKit 使用浏览器缩放时有 288 份资源的绘制值不同。改用固定采样，三个浏览器分别保存的工程逐字节一致，Android 项目 ZIP 也逐字节一致。两版之间的设计改动保留了下来。

| 环境 | 浏览器缩放 | 固定采样 | 固定采样下两版的变化像素 |
| --- | --- | --- | ---: |
| Chrome 159 | [原始记录](lab/canvas-chromium.json) | [记录](lab/harbour-chromium.json) | 73,383 |
| Firefox 155 | [原始记录](lab/canvas-firefox.json) | [记录](lab/harbour-firefox.json) | 73,383 |
| WebKit 26.6 | [原始记录](lab/canvas-webkit.json) | [记录](lab/harbour-webkit.json) | 73,383 |

[生成脚本](../browser/fixtures/build-sampling.mjs)先比较三份固定采样包，再取各浏览器缩放结果和一份固定结果，共 960 张透明度图。逐张遍历 1 至 255，分别用 Java 的连通区域合并和 JavaScript 的逐区遍历计算笔画与孔洞，两种方法在 244,800 次对照中给出相同读数。笔画按八邻域连通，背景按四邻域连通。图像边界以外视为背景。

## 把自己的 PNG 交给同事

1. 进入「批量检查」，勾选「导入 PNG 时固定采样」。选择长边至多 4096 px、单张至多 20 MiB 的 sRGB PNG。带其他色彩配置的原稿先转成 sRGB。
2. 调整蒙版、前景比例、通知图及资源名。图案过窄时可先看原宽和加宽的两张 24 px 预览，再加一份副本。
3. 保存工程，在另一台电脑上打开。工程保留每张图的导入方式。要在命令行构建，加入工程的图标都使用固定采样。
4. 用「项目导出」下载 Android 项目，也可以用[构建工具](BUILD-KIT.md)从工程直接生成或复查 ZIP。

固定采样读取 PNG 的颜色与透明度值，按 sRGB 解释。缩小按覆盖面积加权，放大在像素中心之间插值。两个方向采用 16 位小数权重，颜色乘以透明度后参与求和，最后一次取整。工程保留直通透明度的 RGBA 样本。屏幕画布只用于预览。

同一份工程中的图标顺序、名字、蒙版、修正选项和手绘格子都会影响输出。网页和命令行共用渲染器、PNG 行过滤器、定长编码及 ZIP 写入逻辑。对照时使用相同版本的实验室、蒙版和构建工具。

## 24 枚图标一起导出

在 1280 × 900 的桌面窗口中打开修订版工程。点击「保存工程」和「下载项目 ZIP」，分别计时到网页触发文件下载。下表为中位耗时，单位为毫秒。

| 环境 | 保存工程，改动前 → 后 | 下载项目，改动前 → 后 | 下载期间最长计时间隔，改动前 → 后 |
| --- | ---: | ---: | ---: |
| [Chrome 159](lab/export-chromium.json) | 881.8 → 432.6 | 1,693 → 729.8 | 162.3 → 15.7 |
| [Firefox 155](lab/export-firefox.json) | 898.5 → 577 | 1,568.5 → 500 | 82 → 25 |
| [WebKit 26.6](lab/export-webkit.json) | 968 → 410.5 | 2,640 → 948 | 140.5 → 21.5 |

[改动前的实验室](https://github.com/Vickylines/CircleIcons/tree/5f86723528f8090486e3fde166d6a8b51cec1e62)在页面上依次处理图标。新版把图层合成、图片编码和工程压缩放到后台，每批最多三枚，按原顺序写入。第一个版本和第二个版本交替先跑，共七轮，去掉预热轮。每轮用 SHA-256 核对两个版本的工程与 ZIP，合计 84 个文件。两个版本保存的内容一致。

每隔 8 毫秒请求一次计时回调，取单次导出中相邻回调间隔的最大值，再取各轮中位数。这个指标反映页面处理其他事件的机会，受系统调度和浏览器计时精度影响。[取消测试](../browser/test/export-jobs.mjs)分别在保存、分包、项目首张和末张时取消，立即重开后对照 312 张图片。

## 复现

按[构建说明](RENDERING.md)准备 `CircleIcons.html`、JavaScript 渲染器和浏览器。在仓库根目录运行下列命令。首轮由 Chromium 从 SVG 绘制两版 PNG，后续各轮读取相同的文件。

```sh
npm ci --prefix browser
npm test --prefix browser
for engine in chromium firefox webkit; do
  node browser/test/harbour.mjs CircleIcons.html artifacts/river "$engine"
  node browser/test/harbour.mjs CircleIcons.html artifacts/fixed "$engine" artifacts/river
  node browser/test/fixed-workspace.mjs CircleIcons.html artifacts/fixed/chromium-revised.circleicons artifacts/edit "$engine"
  node browser/test/fixed-sources.mjs CircleIcons.html artifacts/sizes "$engine"
done
node browser/fixtures/build-sampling.mjs artifacts/river artifacts/fixed artifacts/sheet
for engine in chromium firefox webkit; do
  node browser/test/sampling-view.mjs artifacts/sheet "$engine" artifacts/sheet
done
python scripts/export_harbour.py artifacts/fixed artifacts/exhibit artifacts/sheet
python scripts/export_tools.py artifacts/fixed artifacts/edit artifacts/exhibit/CircleIcons-Tools.zip
```

复测导出速度时，将旧版 `CircleIcons-Lab.zip`、当前实验室和构建工具分别解压到 `before`、`after` 和 `tools`。

```sh
node browser/test/export-jobs.mjs after/CircleIcons.html tools chromium
node browser/test/benchmark-build.mjs before/CircleIcons.html after/CircleIcons.html tools timing.json chromium 7
```

[编辑测试](../browser/test/fixed-workspace.mjs)把船票改名为 `river_pass`，换系统蒙版，前景缩到 88%，调整一格通知图，接受另五项修正，关闭后再打开。三个浏览器与命令行构建出的编辑版均为 1,819,552 字节。Android 15 模拟器逐项核对了 445,824 个通知图像素和 13,436,928 个自适应图层像素。
