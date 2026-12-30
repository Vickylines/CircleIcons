# 在自己的工程上测通知图

[读懂图标对照](DENSITY.md)　[工程格式](WORKSPACE.md)

准备 Node.js 24、JDK 17、Android SDK 36 和一台运行中的 Android 模拟器。命令在仓库根目录执行。示例序列号为 `emulator-5554`，可用 `adb devices` 查看本机序列号。Windows 把 `./gradlew` 换成 `.\gradlew.bat`。

## 生成测试资源

在图标实验室的「批量检查」中保存工程，命名为 `icons.circleicons`。也可以解压[构建工具包](lab/CircleIcons-Tools.zip?raw=true)，使用 `samples/revised.circleicons` 复测江岸通行。

```sh
./gradlew -p browser generateJavaScript
node browser/bin/density-seed.mjs icons.circleicons plates
./gradlew -p browser/density -Pplates=../../plates assembleDebug
adb -s emulator-5554 install -r browser/density/build/outputs/apk/debug/density-probe-debug.apk
node browser/bin/density-capture.mjs emulator-5554 scan scan35.jsonl.gz
```

采集按 1 dpi 步进。快速预览可以在最后补一个参数 `10`。用同一个应用在其他模拟器重复安装和采集，给每份记录取不同文件名。分析时把相同步长的记录放在一起。

## 选图和下载

```sh
node browser/bin/density-plan.mjs icons.circleicons plates picked scan35.jsonl.gz --limit 8 --report
```

`--limit` 限定新增 PNG 数量。默认策略逐项保护。增加 `--tradeoffs` 按整组总量选图。每次运行使用新的输出目录。合并三份记录时，把 `scan35.jsonl.gz scan30.jsonl.gz scan27.jsonl.gz` 依次写在选项前。

| picked 下的文件 | 用途 |
| --- | --- |
| `Density.html` | 离线选择两种策略和各档预算，检查像素、另存补图和换图明细 |
| `result.json` | 命令行选定的源文件、额外字节和预期计数 |
| `additional.zip` | 选中补图时生成，解压后把 res 合入目标应用 |
| `readings.json.gz` | 加上 `--report` 后生成，保存 Android 选图、源图大小和逐项读数 |
| `res` 和 `assets` | 用于下一步复测，包含完整测试资源和清单 |

## 编译复测

```sh
./gradlew -p browser/density -Pplates=../../picked assembleDebug
adb -s emulator-5554 install -r browser/density/build/outputs/apk/debug/density-probe-debug.apk
node browser/bin/density-capture.mjs emulator-5554 verify replay35.jsonl.gz
node browser/bin/density-confirm.mjs icons.circleicons picked/result.json scan35.jsonl.gz replay35.jsonl.gz --csv checks35.csv
```

在同一台模拟器上采用和采集阶段相同的步长。验证器逐档核对资源来源、画布尺寸与每格不透明度。终端汇总改善和变差的画面数，表格逐项记录系统、图标、密度和轮廓计数。

## 复算随仓库发布的案例

```sh
node --test browser/test/density-plan.mjs
node browser/test/density-study.mjs
```

第一条命令检查两张补图合用、费用相同和首尾密度等情形。第二条读取[实测数据](lab/density-readings.json.gz)，枚举各区间的全部补图组合。两项均可在离线环境运行。
