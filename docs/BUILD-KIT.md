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

## 查找同一包中的相似通知图

```sh
node browser/bin/similar.mjs output/revised.zip
node browser/bin/similar.mjs output/revised.zip --format csv > pairs.csv
node browser/bin/similar.mjs output/revised.zip --fail-on identical
```

默认列出最接近的十对图标，每对取重合度最高的尺寸。`csv` 和 `json` 输出全表。修订版的 24 枚图标共有 276 对、1,380 个读数。24 px 公交车和船票在原位重合 50.9%，船票上移一格后重合 64.3%。

| `--fail-on` | 退出码为 1 的条件 |
| --- | --- |
| `identical` | 任一尺寸的两张非空图逐格不透明度相同 |
| `aligned` | 原位相同，或在 1 dp 内平移后相同 |
| `outline` | 原位按 128 划出的非空轮廓相同 |
| `empty` | 有一张图完全透明 |

默认只生成报告。输入应为图标实验室或 `build.mjs` 生成的项目 ZIP，包含每枚图标的五档通知图。用法或文件格式有误时退出码为 2。

表中 `left`、`right` 是两图不透明度总和，`fixed`、`best` 是原位和对齐后逐格取小值的总和。重合度为小值总和的两倍除以两图总和，范围为 0 至 1。空白图的比值列留空。正的 `dx`、`dy` 分别表示将第二张图向右、向下移动的像素数。

`different` 记录原位不透明度不同的格数。`left_ink`、`right_ink`、`outline` 记录在阈值 128 下各自的前景格数和轮廓不同的格数。`same` 统计阈值从 1 到 255 时，两张图轮廓完全相同的档数。
