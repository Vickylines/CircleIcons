# 轮廓变化

[下载菱窗示例](lab/Diamond.zip?raw=true)，解压后打开 `Diamond.html`。左图按原稿绘制，中图是 24 px 缩图，右图是修正结果。点「上一处变化」和「下一处变化」就能在 115 与 116 之间切换。

内外两道菱形本来隔着一圈空隙。取像素中心采样后，两道边在下半部粘连。14 格的不透明度从 255 降到 115，阈值升到 116 时它们同时熄灭，内外两道边重新分开。把原稿旋转或镜像，八种方向都应得到同一结果。[方向测试](../rendering/src/test/java/com/yusd/circleicons/ContourRepairTest.java)逐格核对修正图。

## 检查自己的图标

- 网页端在「批量检查」中打开「项目导出」，选「轮廓变化」。可在五档尺寸间切换。24 px 有手工修改时，右图展示手工结果。
- Android 端打开「导出检查」，选尺寸，再点「轮廓变化」。滑动标尺后可以旋转屏幕，或导出当前尺寸的 CSV。
- 网页下载的对照页保留三张图的透明度、六列计数和当前阈值。文件名、桌面原图、其他图标和盲选记录留在工程里。对照页含图标轮廓，分享前可先打开查看。

色带比较笔画和孔洞数量。实色表示与原稿一致，斜纹表示有差异。正式检查在阈值 128 逐个匹配位置，另查细线缺口。滑动标尺只改变预览，导出沿用项目中的选择。

## 如何修复窄缝

[局部修正](../rendering/src/main/java/com/yusd/circleicons/ContourRepair.java)在面积采样和边缘恢复后处理剩余差异。笔画允许对角相接，孔洞只沿上下左右相连。长缝消失时，算法按原稿覆盖量和当前透明度分别比较接触边的两侧，尝试同时断开较弱的一侧。随后按误差检查附近最多 32 个边缘点。

与进入这一步时相比，最终候选必须减少轮廓差异，保留原有匹配，保持或减少各类缺失、新增和细线缺口。相对原稿面积投影的透明度绝对误差也只能持平或下降。相对原始缩图的改动预算取投影透明度总和的五分之一，最低为一个完整像素。

## 三种浏览器的实测

用同一批 Android SDK 36 第 2 版资源，对照[上一版实验室](https://github.com/Vickylines/CircleIcons/tree/50fa1a2ba9308e8bbea516ba02990ee2cb30d67f)与 1.7。每对输入的原稿、原始缩图和独立参照图逐字节相同。下表的差异列依次为原始、上一版和 1.7，改动格数比较两个修正版。点击浏览器名称查看原始记录。

| 来源 | 浏览器 | 缩图 | 轮廓差异 | 改动格数 | 1.7 细线缺口 |
| --- | --- | ---: | ---: | ---: | ---: |
| 矢量 | [Chrome 159](lab/contour-vector-chromium.json) | 1,440 | 132 → 1 → 0 | 179 → 185 | 0 |
| 矢量 | [Firefox 155](lab/contour-vector-firefox.json) | 1,445 | 136 → 2 → 0 | 172 → 174 | 0 |
| 矢量 | [WebKit 26.6](lab/contour-vector-webkit.json) | 1,440 | 139 → 6 → 0 | 166 → 172 | 0 |
| PNG | [Chrome 159](lab/contour-png-chromium.json) | 516 | 1,312 → 603 → 583 | 2,787 → 2,767 | 468 |
| PNG | [Firefox 155](lab/contour-png-firefox.json) | 516 | 504 → 46 → 42 | 991 → 995 | 314 |
| PNG | [WebKit 26.6](lab/contour-png-webkit.json) | 516 | 912 → 287 → 272 | 1,654 → 1,647 | 642 |

矢量按每个浏览器的母版像素去重，Firefox 多保留了一幅。每幅矢量生成五档缩图。172 枚 PNG 各取三档已发布资源作参照，小尺寸图经过单独设计时，笔画和间距也可能不同。[旧版对照](SDK-ICONS.md)列出取样条件。

**轮廓和像素有时指向不同的选择。** WebKit 的矢量缩图修复了 6 处轮廓差异，相比直接绘制的参照图，透明度绝对误差总和从 9,467,707 降至 9,467,472，按阈值 128 比较的相异像素从 11,152 增至 11,158。需要保留原有边缘时，可在像素对照中逐档决定。

## 独立几何试验

[几何样本](../browser/src/test/java/com/yusd/circleicons/ContourStudy.java)按六组方程，各取 32 种位置、角度和间距组合，再取五档尺寸和两种采样方式。参照图直接对方程做 8 × 8 面积采样。[分组结果](lab/contour-study.csv)包含 1,920 张缩图。

| 指标 | 上一版 | 1.7 |
| --- | ---: | ---: |
| 轮廓差异 | 777 | 409 |
| 细线缺口 | 93 | 21 |
| 相对参照图的透明度绝对误差 | 26,571,812 | 26,534,162 |
| 相对原始缩图的透明度改动量 | 1,520,371 | 1,583,201 |

两版输出不同的 82 张图都更接近独立参照，其中 49 张通过全部轮廓和细线检查。

## 255 档如何计算

[ContourProfile](../rendering/src/main/java/com/yusd/circleicons/ContourProfile.java)按透明度分桶。笔画从高到低合并，背景从低到高合并。贴边的透明区域连入外部节点。每个像素在每次扫描中加入一次。处于同一透明度的像素全部合并后再记录结果。原稿过滤小于四分之一目标像素的区域。

六枚图标各取五档尺寸，每档比较三张图，共 90 张轮廓、22,950 组计数。JVM 对照算法只在跨过实际像素值时重新做连通区域标记。两种计算结果逐项与网页核对。预热三轮后测七轮，JVM 交替执行顺序。下列为整批计算的中位数，单位为毫秒，图像解码、界面绘制和文件导出单独计。

| 输入 | JVM 分档重算 | JVM 双向扫描 | 网页双向扫描 |
| --- | ---: | ---: | ---: |
| Chrome | [1,826.48](lab/contour-bench-jvm-chromium.json) | 39.24 | [57.4](lab/contour-bench-chromium.json) |
| Firefox | [2,186.43](lab/contour-bench-jvm-firefox.json) | 40.05 | [113](lab/contour-bench-firefox.json) |
| WebKit | [1,930.68](lab/contour-bench-jvm-webkit.json) | 25.36 | [73](lab/contour-bench-webkit.json) |

Windows 上使用 JDK 17.0.21。相同 Chrome 输入的[另一轮 JVM 记录](lab/contour-bench-repeat.json)为 1,850.57 和 20.57 毫秒。机器负载会影响用时，测试按计数一致性验收。

## 复现

按[构建指南](RENDERING.md)配置 Android SDK、JDK 和浏览器。把两个版本的 `CircleIcons.html` 分别放到 `artifacts/old.html` 和 `artifacts/new.html`。在仓库根目录执行。Windows 命令行下的 Java 类路径分隔符换成分号。

```bash
./gradlew -p browser testClasses
CP=browser/build/classes/java/test:browser/build/classes/java/main
java -cp "$CP" com.yusd.circleicons.ContourStudy > artifacts/study.csv
diff -u docs/lab/contour-study.csv artifacts/study.csv
export CHROME_CHANNEL=chrome
for browser in chromium firefox webkit; do
  node browser/test/profile.mjs artifacts/new.html artifacts/checks "$browser"
  python scripts/diamond_example.py artifacts/checks --browser "$browser"
  node browser/test/benchmark-profile.mjs artifacts/new.html "$browser" artifacts/"$browser".json artifacts/"$browser".tsv
  java -Xmx512m -cp "$CP" com.yusd.circleicons.ProfileTiming artifacts/"$browser".tsv
  for source in png vector; do
    flag=""
    if [ "$source" = vector ]; then flag="--vectors"; fi
    prefix="artifacts/$source-$browser"
    for version in old new; do
      node browser/test/sdk-icons.mjs "artifacts/$version.html" "$prefix-$version.json" "$browser" $flag
    done
    node browser/test/compare-sdk.mjs "$prefix-old.json" "$prefix-new.json" "$prefix.json" --contours
  done
done
```
