# 用 Android SDK 图标检查缩图修正

[1.7 版实测](CONTOURS.md)增加了 Firefox、几何图形与 255 档不透明度检查。下文保留 1.3 和 1.4 的对照记录。

修复一个断笔，需要改动多少像素？图标实验室 1.3 会尝试整张图的面积采样。1.4 沿用这一步，再找出可以恢复原值的像素，保留平台绘制的抗锯齿边缘。[算法与星环示例](RENDERING.md)说明了每一步的判断。

## 288 枚矢量图标

固定算法后，从 Android SDK 36 第 2 版取出 288 枚图标。每枚生成 24、36、48、72 和 96 px 五张缩图，每个浏览器各检查 1,440 张。

| 浏览器 | 改动像素，1.3 → 1.4 | 轮廓差异，原始 → 1.3 → 1.4 | 细线缺口，原始 → 1.3 → 1.4 |
| --- | ---: | ---: | ---: |
| [Chrome 159](lab/sdk-vector-chromium.json) | 10,423 → 179 | 132 → 1 → 1 | 49 → 0 → 0 |
| [WebKit 26.6](lab/sdk-vector-webkit.json) | 8,343 → 166 | 139 → 6 → 6 | 23 → 0 → 0 |

轮廓差异统计笔画和孔洞的丢失与新增。细线缺口按格计。每张图的两项计数均与 1.3 持平或改善。Chrome 的修正少改了 98.3% 的像素，WebKit 少改了 98.0%。

### 与原始路径直接绘制的结果比较

另走一条绘制路径，按目标边长的 8 倍渲染矢量图，每组 8 × 8 像素的平均 Alpha 作为该格的参照值。对照组直接读取路径，修正算法只读取 256 px 原稿及其缩图。

| 浏览器 | 读数 | 原始缩图 | 1.3 | 1.4 |
| --- | --- | ---: | ---: | ---: |
| Chrome | 轮廓与参照相异的格数 | 11,235 | 12,041 | 11,344 |
| Chrome | Alpha 绝对误差之和 | 9,809,405 | 9,744,168 | 9,813,728 |
| WebKit | 轮廓与参照相异的格数 | 11,034 | 11,907 | 11,152 |
| WebKit | Alpha 绝对误差之和 | 9,470,451 | 9,290,669 | 9,467,707 |

按 Alpha 128 划分前景，1.4 比 1.3 更接近直接绘制的轮廓，原始缩图最接近。按所有格子的透明度误差之和，1.3 最小。细线可能恰好落在两格之间，两格的平均覆盖都低于一半。加深其中一格能接上笔画，也会增加这一格的透明度误差。实验室默认保留原始缩图，可在「逐格看改动」中选择每一档的处理方式。

## 172 枚多密度 PNG

另取 SDK 中同时提供四档 PNG 的图标，以三倍图为输入，与同名的一倍、一点五倍和两倍图比较。24 dp 走通知导出路径。32 dp 用相同的 Java 内核检查 32、48 和 64 px。

| 浏览器 | 输入 | 缩图 | 改动像素，1.3 → 1.4 | 轮廓差异，原始 → 1.3 → 1.4 | 细线缺口，原始 → 1.3 → 1.4 |
| --- | --- | ---: | ---: | ---: | ---: |
| [Chrome](lab/sdk-png-chromium.json) | 46 枚 24 dp | 138 | 3,773 → 128 | 51 → 2 → 2 | 67 → 0 → 0 |
| Chrome | 126 枚 32 dp | 378 | 39,655 → 2,659 | 1,261 → 601 → 601 | 3,819 → 503 → 468 |
| [WebKit](lab/sdk-png-webkit.json) | 46 枚 24 dp | 138 | 1,902 → 65 | 42 → 6 → 6 | 2 → 0 → 0 |
| WebKit | 126 枚 32 dp | 378 | 36,541 → 1,589 | 870 → 281 → 281 | 2,212 → 654 → 642 |

32 dp 的图标仍有细节损失。遇到密集笔画，先在原尺寸看整体形状，再放大检查交点。反复出现问题的尺寸适合单独绘制。

## 复现

使用 Node.js 22、Playwright 1.63、Chrome 159.0.8154.113 和 WebKit 26.6。将 `ANDROID_HOME` 指向装有 Android 36 平台的 SDK 目录。在仓库根目录用 Bash 执行。

```bash
set -eu
npm ci --prefix browser
(cd browser && npx playwright install webkit)
export CHROME_CHANNEL=chrome
d=$(mktemp -d)
echo "$d"
git show 438b296:docs/lab/CircleIcons-Lab.zip > "$d/previous.zip"
unzip -q "$d/previous.zip" -d "$d/old"
unzip -q docs/lab/CircleIcons-Lab.zip -d "$d/new"
for engine in chromium webkit; do
  for kind in png vector; do
    flags=()
    if [ "$kind" = vector ]; then flags=(--vectors); fi
    for v in old new; do
      node browser/test/sdk-icons.mjs "$d/$v/CircleIcons.html" \
        "$d/$v-$kind-$engine.json" "$engine" "${flags[@]}"
    done
    node browser/test/compare-sdk.mjs "$d/old-$kind-$engine.json" \
      "$d/new-$kind-$engine.json" "$d/sdk-$kind-$engine.json"
  done
done
```

[采样程序](../browser/test/sdk-icons.mjs)只取平面填充的方形矢量，要求路径由纯黑或纯白填充。PNG 选用 `ic_` 或 `stat_` 开头的方图，排除九宫格与带两位帧号的文件。输入及各尺寸参照均需同时包含阈值两侧的像素。每组按输入 Alpha 去重。

[对照程序](../browser/test/compare-sdk.mjs)逐张核对原稿、初始缩图和参照图的摘要。`touched` 是相对原始缩图改动的格数，`shift` 是改动的绝对值之和，按 1.3、1.4 排列。`issues`、`thin`、`errors`、`abs` 依次记录轮廓差异、细线缺口、与参照轮廓相异的格数和 Alpha 绝对误差之和，按原始、1.3、1.4 排列。
