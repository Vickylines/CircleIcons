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

## 本地验证

使用 JDK 17、Android SDK 36 和一台独立模拟器。Windows 下将 `./gradlew` 换成 `gradlew.bat`，并把设备编号改成本机的模拟器编号。

```sh
./gradlew :app:assemblePhoneRelease :app:lintPhoneRelease :rendering:testDebugUnitTest :rendering:lintRelease
./gradlew :app:assembleInspectionDebug :app:assembleInspectionDebugAndroidTest
./gradlew :lab:assembleDebug :lab:assembleDebugAndroidTest :lab:assembleRelease :lab:lintRelease
python scripts/run_inspection.py --serial emulator-5554 --with-lab
python scripts/export_lab.py --serial emulator-5554
```

在浏览器打开 `artifacts/icon-lab.html`。导出脚本从实验室的调试包读取 24 张 PNG。网页用 Canvas 演示系统着色，下载时保留原始 PNG 字节。设备报告位于 `artifacts/`。

| 验证层次 | 样本与检查 |
| --- | --- |
| 纯 Java | 8 项，含 160 组不同尺寸与斜率的渐变环形样本 |
| Android 检查包 | 15 项，覆盖真实 Canvas 像素、动态资源、硬件位图、平台接口和批次测量 |
| 图标实验室 | 8 项，覆盖模块隔离、六组样例、两种蒙版导出、旋转、文件取消与异常输入 |
| 浏览器 | Chromium 和 WebKit 逐一比较 18 个 PNG 下载目标，切换三种着色方案，检查 320 到 1440 像素的布局 |

安卓上的文件测试通过系统 ActivityMonitor 返回临时文件，走实际图片解码、渲染与 PNG 写入路径。平台接口检查覆盖模拟器中的方法和字段，真机上的模块启用与系统主题表现取决于设备环境。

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
