# Pattern Seam Proof · 分幅纸样核稿台

[![分幅核稿台实景封面](docs/media/cover.png)](https://master-626.github.io/pattern-seam-proof/)
[English](README.md) · [观看实际操作](https://master-626.github.io/pattern-seam-proof/) · [下载离线包](https://github.com/Master-626/pattern-seam-proof/releases/tag/v1.0.0) · [公开测试](https://github.com/Master-626/pattern-seam-proof/actions/workflows/verify.yml)

处理家用分幅 PDF 时，叠起来的图案看似完整，不等于每张纸都保留了应有的标记。核稿台让纸样编辑指定接边与外围的检查窗口，对照已确认的大版和各分幅页的真实渲染结果，再逐项签核。它不负责拼版、修改纸样、驱动打印机，也不判断衣服是否合身。

### 用原创 Mallow 口袋样稿走一遍

解压发行包，安装 Node 22 或更高版本后运行 **`node cli.mjs serve`**，打开终端打印的本机地址。无需安装 npm 依赖。端口被占用时使用 `--port 0`。

1. 点 **rim-notch** 看外围缺口。右页有覆盖，但超出一像素容差的缺墨仍有 **98 像素**。
2. 点 **overlap-dart**。合并两页，44 个预期墨点全在；切换到 **A1**，这 44 个点全部缺失。另一页的完整图形会遮住这个问题，不能替 A1 过关。留下具名备注并标记复查。
3. 切到 **fold-join**：接边两侧各有 32 个预期墨点，两个指定分区都一致，但初始状态仍是待签。核对后才署名签该检查窗口。**left-notch** 是另一个独立的正常对照。
4. 导出证据或可打印交接稿；要继续改作业应保存会话或原始案例，不把证据报告当作输入。

[合并对照](docs/media/trace-before.png) · [单页贡献对照](docs/media/trace-after.png) · [键盘焦点](docs/media/focus.png) · [320px 窄屏](docs/media/narrow.png)。可以只用键盘选检查窗口和图层。减少动态时保留同样的静态图、数值和文字，不靠动画识别结果。

### 核自己的 PDF

在 **Registration mat** 读入配准方案或从空白开始。逐页填 PDF 页码、额外顺时针旋转、旋转后的裁切矩形、在大版上的落点。为要检查的位置指定矩形及每一张相关纸的责任区域；录入已知尺标和实见端点，再下载配准 JSON。未给出的坐标不会自动补齐。

阅读已准备好的作业和签核不需要 Python。首次从 PDF 准备证据时，使用 Python 3.12 和固定版本的可选读取器：

```sh
python -m pip install --only-binary=:all: -r tools/pdf-requirements.txt
python tools/prepare_pdf.py --inspect examples/tiles.pdf
python tools/prepare_pdf.py examples/master.pdf examples/tiles.pdf examples/registration.json prepared.json
node cli.mjs audit prepared.json --out report.json
node tools/proof-packet.mjs prepared.json shift-copy.html
```

与目标系统相同的平台可预先用 `pip download --only-binary=:all: -r tools/pdf-requirements.txt -d wheels` 备齐 wheel，再在离线机用 `pip install --no-index --find-links wheels -r tools/pdf-requirements.txt` 安装。打开新生成的作业即可核对，不接触外部服务。作业内含局部图案证据，应按未公开的设计稿保管。

**失败处理：** 缺校准、缺页、区域无覆盖或证据不足不能算“空白通过”。先导出旧会话，再修正配准，重新生成到新文件名；原签核仅属于原证据。命令不会覆盖现有目标。加 `--fail-on-findings` 时，只有全部窗口具名签核才返回 0；未结项返回 3，输入、参数或读写错误返回 2。数字尺标通过不代表实际打印尺寸正确。

[架构与容差](docs/architecture.md) · [需求及同类工具定位](docs/research.md) · [PDF 原生样例核验](docs/pdf-control.md)。代码与原创口袋样稿采用 [MIT](LICENSE)；AI 辅助开发，未再分发第三方纸样。
