# CircleIcons

将带底色的旧图标转换为 Android 自适应图标和可着色的通知图标。在导出前，可以检查桌面上的裁切位置、找回小图里消失的笔画，或直接修改 24 像素缩图。

[下载离线实验室](docs/lab/CircleIcons-Lab.zip?raw=true)　[English](README.en.md)　[算法与实测](docs/RENDERING.md)　[系统模块发行版](https://github.com/Vickylines/CircleIcons/releases)

## 试一张车票

解压后打开 `CircleIcons.html`，进入「批量检查」。所有图片都在本机处理。

1. 选「车票」，观察票根上的虚线。左图用橙色标记差异，右图显示建议结果。放大图下方是原尺寸缩图。
2. 将前景调到 110%，观察哪些位置会被蒙版裁掉，再点「适配」。
3. 选「胶片」检查齿孔，选「星环」检查镂空。点「整组修正」后可以一键撤销。浏览器会检查自己实际生成的 PNG，因而各自的修正项目可能不同。

![车票的前景安全圆、蒙版预览与 24 像素通知图标](docs/lab/batch.png)

## 从图片到 Android 资源

单图模式可以查看底板、前景和三种着色效果。拖入或粘贴 PNG、JPEG、WebP 即可检查自己的图标。每批最多 24 张。

「逐格编辑」支持拖动画笔、擦除、取回原值和撤销。用方向键选格，空格落笔。整组修正会保留手工调整的通知图标。

![24 像素编辑器，右侧实时显示轮廓与细节统计](docs/lab/pixel-editor.png)

整组 ZIP 按序号分目录，`report.csv` 记录图名、缩放比例和修正前后的差异。选一个目录，将其中的 `res` 合并到 `app/src/main/res`。导入多套时先给资源改名，并同步更新 XML 引用。

- 桌面在清单的 `application` 上设置 `android:icon="@mipmap/ic_ci_launcher"`。
- 通知使用 `setSmallIcon(R.drawable.ic_ci_notification)`，由系统着色。
- 每套资源含五档桌面图标与通知图标、三个图层、两份自适应 XML 和使用说明。

## 独立 Android 应用

Android 8.1 及以上可直接体验六个样例，或通过系统文件选择器导入图片。「导出检查」可以单独选择前景适配和通知修正。后者只改动资源包中的 mdpi 通知图标，单独导出的 256 像素原稿保持原样。

<p>
  <img width="31%" src="docs/lab/paper-zh.png" alt="折纸的橙色与蓝色具有相同的 RGB 总和">
  <img width="31%" src="docs/lab/proof-ticket-zh.png" alt="车票在安全圆外的两个边角">
  <img width="31%" src="docs/lab/proof-orbit-zh.png" alt="修复星环的断点和镂空">
</p>

横屏时，选图和保存放在左侧，右侧显示当前效果。窄屏与大字号使用纵向布局。

![横屏检查星环并选择 24 像素修正](docs/lab/landscape.png)

## 本地构建

准备 JDK 17 和 Android SDK 36。Windows 使用 `gradlew.bat`。

```sh
./gradlew :lab:installDebug
./gradlew :rendering:testDebugUnitTest :rendering:lintRelease :lab:lintRelease
```

网页的图像分析由同一套 Java 代码编译而来，样例图取自 Android Canvas。[复现指南](docs/RENDERING.md)包含源码构建、像素比对和性能测量。[Actions](https://github.com/Vickylines/CircleIcons/actions/workflows/android.yml) 的 `inspection-api-35` 归档提供当前构建的网页、检查报告与下载样例。

## 系统模块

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
