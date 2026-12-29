# CircleIcons 构建工具

解压后在本目录使用 Node.js 24。渲染器和三份《江岸通行》工程都在包内，全程可离线运行。

```sh
node browser/bin/demo.mjs
```

首次运行在 `output` 中生成三个 Android 项目。再次运行会对照已有文件逐字节复查。各包摘要见 `samples/outputs.json`。

| 项目 | 内容 |
| --- | --- |
| `original.zip` | 24 枚轮渡站导向图标 |
| `revised.zip` | 修改单车、时刻表、渡轮和船票，共 48 份资源 |
| `edited.zip` | 在修订版上改船票名称、蒙版、前景比例和一个像素，另采用五处缩图修正 |

打开各包里的 `index.html` 可看导出样张。`report.csv` 记录每个尺寸的笔画、孔洞和细线检查结果。合入 Android 项目时，复制 `res` 下的目录和文件到 `app/src/main/res`。

## 构建自己的工程

在图标实验室的「批量检查」里勾选「导入 PNG 时固定采样」，添加原稿，调整后保存为 `icons.circleicons`。构建工具读取全部由固定采样 PNG 组成的工程。

```sh
node browser/bin/build.mjs icons.circleicons --out icons.zip
node browser/bin/build.mjs icons.circleicons --check icons.zip
node browser/bin/compare.mjs output/original.zip output/revised.zip --format csv > changes.csv
```

`--out` 创建新文件，`--check` 核对已有压缩包。只给工程名时打印预期大小和 SHA-256。退出码 0 表示一致，1 表示差异，2 表示输入或构建错误。

## 在合并前检查资源

```sh
node browser/bin/compare.mjs before.zip after.zip --fail-on shape
```

`removed` 检查资源移除，`shape` 加查笔画和孔洞的连通变化，`mask` 加查蒙版越过不透明度 128 的变化。`any` 覆盖新增、移除、配置和全部可见改动。命中规则返回 1。默认只打印报告。
