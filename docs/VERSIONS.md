# 找出资源包里的改动

[下载《江岸通行》图册和离线演示](lab/Harbour.zip?raw=true)　[下载图标实验室](lab/CircleIcons-Lab.zip?raw=true)

## 从一张船票开始

在实验室打开「批量检查」「核对两版」「车票示例」。六枚图标共有 90 份资源。选中 24 px 通知图，第 14 行第 12 列的不透明度由 1 升到 255，笔画由两处变为三处。按方向键检查邻格，按「定位变化」回到原点。交换两版保留选区，增加和消失的方向随之改变。

「保存对照页」会把当前资源的两张点阵图、读数和视图一起保存。接收者可以离线放大和选点。CSV 列出整个项目，坐标从左上角 (0, 0) 开始。

## 轮渡站的 24 枚图标

打开 `Harbour.html`，选择「有改动 4」。单车加了斜梁，船票移动了撕票线，时刻表增加了刻度，渡轮缩短了船首中线。图册中的方角原稿按 48 格绘制，列表用圆角展示。右侧对照图取自 Android 项目文件。

选择单车的 24 px 通知图，点「查看像素」。孔洞由两个变为四个。在「下载资源」里保存两版 Android 压缩包，回到图标实验室选入这两个文件，可复查全部差异。

| 这两包中实际导出的资源 | 数量 |
| --- | ---: |
| 文件相同 | 312 |
| 笔画或孔洞的连通关系变化 | 6 |
| 连通关系相同，越过阈值 128 | 21 |
| 其余绘制像素变化 | 21 |

四枚图标各有 12 张图片变化，合计 73,383 个像素。两版共 624 张 PNG 和 96 份配置。另附两套 SVG 原稿、两份可继续编辑的工程与 360 行对照表。下载文件的摘要见[本页样本记录](lab/harbour-chromium.json)。

## 比较规则

只接收实验室「项目导出」直接生成的 STORE ZIP，每包最多 24 枚图标、96 MiB。程序按资源路径、用途、密度配对，检查目录与数据，跳过说明页、预览页和原报告。资源名称变更按移除和新增记录。

1. 比较文件字节。对不同的 PNG 按行还原 8 位 RGBA，保留半透明像素的原始通道值。通知与主题图标由系统着色，只取 Alpha。彩色图层忽略完全透明处的 RGB。
2. 对蒙版用 Alpha ≥ 128 定义前景。笔画按八邻域相连，孔洞按四邻域连通，触及外边界的背景归入外部。
3. 记录两版区域的重叠关系。一个旧区域覆盖两个新区域代表分开，反向代表相连。失去全部重叠时分别记消失和新增。总数相同也能发现一次分开与一次相连。
4. 同时解码最多四对图片。重复图形按用途和双方校验值找候选，再核对两边原始字节，复用该对的测量值。换向时反转配对关系和读数，重新排序。

单元测试用独立位集算法逐对核查 262,144 组 3 × 3 蒙版，另测五种 PNG 行过滤器、分段数据、重名路径、校验值和命令行退出码。

## 构建时检查

在项目根目录使用 Node.js 24。两个输入文件与网页使用同一格式。

```sh
node browser/bin/compare.mjs before.zip after.zip
node browser/bin/compare.mjs before.zip after.zip --format json --fail-on shape
node browser/bin/compare.mjs before.zip after.zip --format csv > changes.csv
```

| 规则 | 触发条件 |
| --- | --- |
| `never` | 默认只报告 |
| `removed` | 移除资源 |
| `shape` | 上述情况或笔画、孔洞连通关系有变 |
| `mask` | 上述情况或蒙版像素越过阈值 128 |
| `any` | 任意有效改动，包括新增、颜色和配置变更 |

通过返回 0，命中规则返回 1，参数或输入错误返回 2。编码不同而绘制值相同的 PNG 单独计数。

## 测量

图册使用[固定采样](SAMPLING.md)，三端修订前后的变化像素数都是 73,383。下表保留使用浏览器缩放时的对照数据。固定两套 432 px 原图，各含 24 张。每个浏览器分别生成两份项目，再比较同一浏览器中的两版。三组都找出了同样四枚图标与 48 处文件变化。Android 15 模拟器逐包安装测试，每包匹配 445,824 个通知像素和 13,436,928 个自适应图层像素。

| 导出环境 | 连通变化 | 越过阈值 | 其余像素变化 | 变化像素总数 |
| --- | ---: | ---: | ---: | ---: |
| [Chrome 159](lab/canvas-chromium.json) | 6 | 21 | 21 | 78,915 |
| [Firefox 155](lab/canvas-firefox.json) | 6 | 21 | 21 | 65,207 |
| [WebKit 26.6](lab/canvas-webkit.json) | 7 | 20 | 21 | 65,311 |

WebKit 的第七处是渡轮 48 px 通知图，改稿后孔洞从三个变为五个。相同原图交给不同的浏览器做高质量缩放也会出现差异。图册内的 `Sampling.html` 可以逐格核对这两处变化。

性能测试换一组问题。取 Chrome 和 WebKit 导出的同一版图标，让三种引擎分别读取这对固定文件。360 份资源里有 294 组不同的 PNG 配对，三种引擎都报告 611,530 格变化。下表单位为毫秒。

| 检查环境 | 首次读取与比较，优化前 → 后 | 反向重算 | 直接反转 | 点击换向至两帧回调 |
| --- | ---: | ---: | ---: | ---: |
| [Chrome](lab/versions-chromium.json) | 764.5 → 580.9 | 439.15 | 0.025 | 11.95 |
| [Firefox](lab/versions-firefox.json) | 846.5 → 670.0 | 684.50 | 0.090 | 31.00 |
| [WebKit](lab/versions-webkit.json) | 4,915.5 → 1,440.5 | 1,584.50 | 0.040 | 58.50 |

首次比较从内存中的 ZIP 字节开始，计入目录和校验。对照版本为 `099d20b`，交替运行七轮，去掉首轮取中位数。每轮反转 100 次计单次均值，每轮都与反向重算的整份报告核对。界面另测 12 次，去掉前两次。原始记录也包含重复图标较多的对照组。

## 复现

先按[实验室构建步骤](RENDERING.md)生成 `CircleIcons.html`。以下命令从仓库根目录运行，Chromium 先生成原图，后两项沿用这一批 PNG。用 `CHROME_CHANNEL=chrome` 可以选择本机 Chrome。

```sh
npm ci --prefix browser
node --test browser/test/asset-changes.mjs
node browser/test/harbour.mjs CircleIcons.html artifacts/river chromium
node browser/test/harbour.mjs CircleIcons.html artifacts/river firefox
node browser/test/harbour.mjs CircleIcons.html artifacts/river webkit
node browser/test/benchmark-packs.mjs baseline.html CircleIcons.html chromium artifacts/river/chromium-project-full.zip artifacts/river/webkit-project-full.zip artifacts/first.json
node browser/test/benchmark-versions.mjs CircleIcons.html chromium artifacts/river/chromium-project-full.zip artifacts/river/webkit-project-full.zip artifacts/swap.json
```

按[采样对照说明](SAMPLING.md)可重建完整图册。测速时用两次实验室构建所得的网页作为 `baseline.html` 与 `CircleIcons.html`。下载页的逐图检查使用打包时附带的摘要，独立于本机绘制结果。
