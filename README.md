# CircleIcons

把老应用的桌面图标放进 Android 自适应蒙版，从带底色的通知图标中提取可着色的轮廓。系统模块和独立预览应用共用同一个渲染库。

[English](README.en.md)　[算法和实测](docs/RENDERING.md)　[兼容性](docs/COMPATIBILITY.md)　[系统模块发行版](https://github.com/Vickylines/CircleIcons/releases)

## 图标实验室

在普通 Android 8.1 及以上设备上打开六组样例，或通过系统文件选择器导入一张图片。切换圆形和系统蒙版，比较夜间、日间、彩色三种状态栏效果，可以导出单张透明 PNG，也可以一次生成可编译的 Android 资源包。图片只在本机处理。

<p>
  <img width="31%" src="docs/lab/paper-zh.png" alt="橙蓝两色具有相同的 RGB 总和，处理后可辨认折纸飞机">
  <img width="31%" src="docs/lab/orbit-zh.png" alt="渐变底板与星环的镂空">
  <img width="31%" src="docs/lab/cloud-zh.png" alt="给白色图案添加深色衬底">
</p>

在「折纸」样例中，橙色和蓝色的 RGB 总和都是 411。按灰度比较会丢失轮廓。现在对每个通道分别估计背景，再把前景色与背景色的差值转成透明度。通知小图标最终由系统着色。

## 从一张图到 Android 资源包

在浏览器离线版中拖入 PNG、JPEG 或 WebP 图片，也可以直接粘贴。点「看图层」检查底板和前景，拖动滑块调整桌面图标的留白。切到 24 像素预览，检查通知里的镂空和细线。

![浏览器中的底板、前景、系统蒙版和通知轮廓](docs/lab/layers.png)

网页和 Android 应用生成同一套资源。把 ZIP 中的 `res` 合并到 `app/src/main/res`，在清单的 `application` 元素上使用 `android:icon="@mipmap/ic_ci_launcher"`。通知使用 `setSmallIcon(R.drawable.ic_ci_notification)`。资源包包含五种密度，Android 8.0 起使用自适应图层，Android 13 起可使用单色主题图层。

## 快速运行

准备 JDK 17 和 Android SDK 36。下面的命令安装独立的图标实验室。

```sh
./gradlew :lab:installDebug
```

网页内置的六组样本来自 Android 设备。导入图片时，浏览器运行由同一套 Java 源码编译的分析算法。在 [Actions](https://github.com/Vickylines/CircleIcons/actions/workflows/android.yml) 的本分支成功构建中，下载 `inspection-api-35`，解压后打开 `icon-lab-api35.html`。也可以按[本地步骤](docs/RENDERING.md)生成。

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
