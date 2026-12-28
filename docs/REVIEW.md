# 图标盲选

用手机打开单文件盲选页，看原尺寸下哪枚通知图标更容易认出。主项目保留像素检查、手工修改和最终导出权。

## 发出和收回

1. 解压[离线实验室](lab/CircleIcons-Lab.zip?raw=true)，打开 `CircleIcons.html`。点「批量检查」「项目导出」「盲选」。
2. 可以自己逐组作答，也可以点「下载盲选页」，把生成的 HTML 交给同伴。盲选页只带成对的通知缩图和编号。分享前请先看一遍图形，确认适合发给接收者。
3. 同伴切换深浅背景，按原尺寸或放大查看。每组选择 A、B 或「辨识度相近」。完成后下载 JSON，交回项目作者。
4. 在原项目点「导入选择记录」，可同时选择多份 JSON。点击结果行可查看对应尺寸的原图、修正和像素对照。
5. 点击「采纳」后才会调整导出，回到项目可以一次撤销。点「保存全部记录」可把整组选择带到下一次工作中。

## 如何计票

- 原图和修正的左右位置、题目顺序分别打乱。原图在左右出现的次数相差至多一次。相同的一对缩图只问一次，建议应用到项目中所有对应尺寸。
- 一方票数超过记录总数的一半才建议改用该版本。「辨识度相近」计入总数。例如，三份记录中两票选修正、一票选相近，建议采用修正。一票原图、一票修正、一票相近，沿用当前选择。
- 两幅图的 Alpha 字节分别生成 SHA-256 摘要，按整组内容确定项目编号。修改文件名和调整顺序仍可导入。换图、修改形状或改变浏览器绘制结果时，以当前组重新出题。
- 同一页反复下载沿用记录编号，导入时后一个版本覆盖前一个版本。新开的页面生成新编号。页面计数表示收到的独立记录数。
- 关掉盲选窗口，再次进入可接着作答。换电脑前，回到批量列表[保存工程](WORKSPACE.md)，保留当前题组的记录和作答进度。

## 核对导出

在仓库根目录用 Node.js 24、Python 3 和已安装的 Chrome 执行。完整构建步骤见[图像分析与导出](RENDERING.md)。

```sh
npm ci --prefix browser
(cd browser && npx playwright install webkit)
python3 -m zipfile -e docs/lab/CircleIcons-Lab.zip artifacts/review
node --test browser/test/review-model.mjs
CHROME_CHANNEL=chrome node browser/test/review.mjs artifacts/review/CircleIcons.html artifacts/browser both
```

[规则测试](../browser/test/review-model.mjs)覆盖 1 到 120 道题、重复题合并、整批导入和过半计票。[浏览器测试](../browser/test/review.mjs)解码真实 Android 资源包里的原图与修正图，以像素识别盲选页上的 A 和 B。脚本按指定条件作答，重新导出，逐张核对目标 PNG、其他资源与手工调整的 24 px 图。撤销后逐文件比对整包。测试中的选择由脚本生成。

## 在 Android 上复现

启动 Android 15 测试模拟器。把下面的序列号换成 `adb devices` 显示的值。

```sh
python3 scripts/check_project.py artifacts/browser/chromium-review-chosen.zip --serial emulator-5554
python3 scripts/check_project.py artifacts/browser/webkit-review-chosen.zip --serial emulator-5554
```

六枚样例共生成 12 组对照。其中一组各有一票选择「修正」和「辨识度相近」，其余 11 组各有两票选择「修正」。两份导出包各有 93 个条目。[资源测试](../scripts/check_project.py)分别编译并安装两份资源。Android 15 逐一比对五档通知图的 111,456 个透明度值，以及前景、背景、单色三层的 3,359,232 个像素。
