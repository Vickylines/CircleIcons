# 进港和离港，只换颜色够吗

打开[离线实验室](lab/CircleIcons-Lab.zip?raw=true)里的 `CircleIcons.html`，选「批量检查」「进港与离港」。三版信号分别用颜色、小箭头和整体轮廓表示方向。点「只看轮廓」，把不透明度阈值放在 128。

| 24 px 通知图 | 原位重合度 | 不透明度不同的格数 | 轮廓不同的格数 |
| --- | ---: | ---: | ---: |
| 只换颜色 | 100% | 0 | 0 |
| 加小箭头 | 99.0% | 24 | 2 |
| 重画轮廓 | 57.5% | 234 | 128 |

![第二版的两支箭头藏在船头，中间标出了差异](lab/pier.png)

图标下方的小图保留导出尺寸。看第二版时，试着只看这两张小图，判断哪一艘要进港。再切到第三版，进港用下箭头和码头，离港用上箭头和船头。[六枚原稿](../browser/src/js/pier.mjs)通过同一套导出流程得到[完整读数](lab/pier.csv)。

在 24 px 下点「编辑 A」，修改一格并采用。列表重新排序，右侧保留当前配对。选「原始缩图」可以查看手工修改和自动修正之前的版本。回到「项目导出」下载 Android ZIP，或回到「批量检查」保存可继续修改的工程。

## 一组图标里先看哪两张

打开自己的工程，选「项目导出」「相似图标」。选择尺寸后，列表按该尺寸的重合度降序排列。遇到靠颜色区分的同组动作，先看排在前面的几对。最终取舍还要看图标的实际用途。同一个关闭动作复用图形，也会得到高重合度。

两张通知图在同一格的不透明度记作 A 和 B，各取 0 到 255 的整数。把每格较小的值加起来，乘二，再除以两图的不透明度总和。两图中有一张为空时，表格留空。只有逐格完全相同时，原位读数才会显示 100%。

选「平移对齐」会让第二张图在半径 1 dp 内尝试整数像素位移。在 24 px 下有 5 个位置，在 96 px 下有 49 个位置。分母始终包含移出边缘的笔画。重合度相同时先选位移最短的，再按从上到下、从左到右取第一个。以《江岸通行》修订版为例，24 px 公交车和船票原位重合 50.9%，船票上移一格后重合 64.3%。对齐只用于查看。

「只看轮廓」用选定的阈值把每格分成前景和背景。两格读数为 119 与 121 时，只有阈值 120 和 121 能看出不同。程序记录每个差异区间的起止点，累加一次就能算出全部 255 档。点「差异最多」会跳到不同格数最多的第一档。

[命令行工具](BUILD-KIT.md#查找同一包中的相似通知图)可将相同检查放到构建流程里。CSV 覆盖当前版本的全部配对和尺寸，原位和平移后的重合度分别保存在两列。轮廓列始终按原位计算。

## Android SDK 中的三个关闭图标

使用 [Android SDK 36 第 2 版](SDK-ICONS.md)的矢量图标。每个浏览器先按原稿像素去重，再从原始缩图取五档通知图。三个浏览器共检查 621,360 组配对与尺寸。表中的轮廓阈值为 128。

| 浏览器 | 图标数 | 图标对数 | 24 px 不透明度相同 | 24 px 轮廓相同 | 五档轮廓都相同 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Chrome 153](lab/pairs-chromium.json) | 288 | 41,328 | 0 | 12 | 1 |
| [Firefox 155](lab/pairs-firefox.json) | 289 | 41,616 | 3 | 9 | 2 |
| [WebKit 26.6](lab/pairs-webkit.json) | 288 | 41,328 | 1 | 10 | 1 |

在 Firefox 中，`ic_clear_material.xml`、`ic_close.xml` 和 `notification_close_button_icon.xml` 生成了完全相同的 24 px 图。到 36 px 时，这三对图分别相差 55、24 和 45 格。WebKit 在 24 px 时前两张完全相同，36 px 时相差 43 格。

在 Chrome 中，`ic_mic.xml` 和 `ic_mic_allowed.xml` 的 24 px 通知图只有三格各差一级。按 128 划出的轮廓完全相同。逐级检查后，255 档中有 252 档完全相同。

## 搜索耗时

用修订版的 24 枚图标比较两种实现。直接扫描逐格取较小值。优化版按行记录连续的全不透明区间，在另一张图中用两次前缀和读数求出整段的覆盖量，单独处理半透明边缘。每轮包含 120 张图的预处理和 1,380 次比较。页面绘制、PNG 解码和文件读写单独进行。

| 七轮中位数，毫秒 | 直接扫描 | 按行计算 | 按行计算并检查 255 档轮廓 |
| --- | ---: | ---: | ---: |
| [Chrome](lab/pairs-time-chromium.json) | 118.2 | 22.6 | 31.4 |
| [Firefox](lab/pairs-time-firefox.json) | 239 | 72 | 81 |
| [WebKit](lab/pairs-time-webkit.json) | 218 | 31 | 38 |

三种实现各预热一次，每轮轮换运行顺序，逐项检查重合度与位移。计时来自同一台 Windows 电脑。

## 装入 Android 后的读数

原版六图、手工改一格的六图和《江岸通行》修订版各测三次，分别装到 API 27、30 和 35 的模拟器上。[九次安装记录](lab/pier-android.csv)合计核对 2,006,208 个通知图像素的不透明度，以及 47,029,248 个桌面图层像素。前两版系统检查前景和背景，API 35 另查单色图层。九次读数都与各自的导出包一致。

## 复测

在仓库根目录解压离线实验室和[构建工具](lab/CircleIcons-Tools.zip?raw=true)，分别放在 `artifacts/lab` 和 `artifacts/kit`。使用 Node.js 24，设置 `ANDROID_HOME` 并安装 SDK 36。将 `chromium` 换成 `firefox` 或 `webkit` 可以复测其他浏览器。

```sh
npm ci --prefix browser --ignore-scripts
node --test browser/test/silhouettes.mjs
node artifacts/kit/browser/bin/demo.mjs
node browser/test/similar-view.mjs artifacts/lab/CircleIcons.html artifacts/results chromium artifacts/kit/samples/revised.circleicons
node browser/test/benchmark-similar.mjs artifacts/lab/CircleIcons.html artifacts/kit/output/revised.zip artifacts/time.json chromium
cc -O3 -std=c11 browser/test/similar-reference.c -o artifacts/reference
node browser/test/sdk-icons.mjs artifacts/lab/CircleIcons.html artifacts/sdk.json chromium --vectors --similar --reference=artifacts/reference
```

最后一条命令输出 `artifacts/sdk.json.similar.json`。独立的 C 程序逐像素枚举位移，用区间并集计算相同阈值的数量。两套程序按图标对和尺寸顺序写出 12 列小端整数，再比较 SHA-256。三端合计枚举 13,048,560 个位置，7,456,320 个整数全部一致。

安装测试使用上面生成的三个压缩包。将下方示例里的 `emulator-5554` 换成测试模拟器的序列号，再用 `chromium-drawn.zip` 和 `chromium-ferry.zip` 分别复测。

```sh
python scripts/check_project.py artifacts/results/chromium-pier.zip --serial emulator-5554
```
