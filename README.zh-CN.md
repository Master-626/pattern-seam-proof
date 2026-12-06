# Pattern Seam Proof · 分幅纸样核稿台

[English / 完整说明](README.md) · [操作演示](https://master-626.github.io/pattern-seam-proof/) · [离线版](https://github.com/Master-626/pattern-seam-proof/releases/tag/v1.0.0) · [自动检查](https://github.com/Master-626/pattern-seam-proof/actions/workflows/verify.yml)

离线核对分幅缝纫纸样 PDF 与已确认的大版：为接边、缺口和定位标记指定检查窗口，比较合并图像及每张纸应保留的内容，再记录具名签核或复查意见。合并图完整，并不代表每张纸都没有缺墨。工具不负责拼版、修补 PDF、自动配准或判断服装合身度。

## 快速开始

解压离线版或使用完整源码，安装 **Node.js 22 或更高版本**后运行：

```sh
node cli.mjs serve --port 0
```

打开终端打印的本机网址，端口会自动选择。无需构建或安装 npm 运行依赖。导入的案例在浏览器中读取，不上传到外部服务；Python 仅用于从新 PDF 制备证据。

样例中，`overlap-dart` 合并图包含全部 **44 个**预期墨点，**A1** 却全部缺失；`rim-notch` 有超出容差的 **98 个**缺墨点。`fold-join` 两侧各 **32 个**预期墨点均匹配，但仍须核对后具名签核。方向键及 Home / End 可选择窗口，减少动态时保留静态图和数值。

## 核对自己的 PDF

在 **Source packet → Open registration editor** 填写页码、额外顺时针旋转、旋转后的裁切矩形、大版落点、检查窗口及各纸张责任区域，记录已知尺标和端点，下载配准 JSON。编辑器不打开 PDF，也不自动推断坐标。

使用 Python 3.12 和固定版本读取器，将示例路径替换为自己的文件，输出使用新名称：

```sh
python -m pip install --only-binary=:all: -r tools/pdf-requirements.txt
python tools/prepare_pdf.py --inspect examples/tiles.pdf
python tools/prepare_pdf.py examples/master.pdf examples/tiles.pdf examples/registration.json prepared.json
```

从 **Source packet** 导入生成的案例。制备过程不修改原 PDF；案例含局部设计证据，应妥善保管。坐标约定、离线安装和限制见 [PDF 操作说明](docs/pdf-control.md)。

## 保存与交接

离开前用 **Handoff → Save session** 保存会话，之后用 **Open session** 恢复；刷新页面不会自动保留工作。**CLI case JSON** 也可继续审查，证据报告和 CSV 则是只读交接文件，不能当作案例导入。

```sh
node cli.mjs audit prepared.json --out evidence.json
node cli.mjs audit prepared.json --format csv --out open-probes.csv --fail-on-findings
node tools/proof-packet.mjs prepared.json shift-copy.html
```

新增的 `--format csv` 与浏览器 **Open probes CSV** 使用相同格式，按原顺序导出所有未签核窗口，保留逐纸张指标和指纹，支持中文、引号与换行，并保护以公式符号开头的文本。全部签核时只输出表头；默认格式仍为 JSON。

不加 `--fail-on-findings` 时，退出码 `0` 仅表示运行成功；加上后，全部已签核返回 `0`，仍有未结项返回 `3`，参数、输入或读写错误返回 `2`。返回 `3` 前仍会写出报告。上述命令均拒绝覆盖现有目标。

缺页、缺覆盖、空白责任区域或无有效尺标不能视为通过；缺失图层显示为未覆盖。证据或配准变更会使旧签核过期，需重新核对。检查仅覆盖指定窗口，采用标称 72 dpi 和单个正交像素容差，不能替代实物打印核验。

## 开发与许可

运行 `npm test`、Python unittest、Playwright 及打包检查的方法见 [英文说明](README.md#development-and-verification)。CI 保留 Ubuntu / Windows、浏览器及原生 PDF 检查。移除 `docs/media/*` 的源码快照无法通过完整打包检查，应使用完整仓库验证。

[架构与限制](docs/architecture.md) · [需求与定位](docs/research.md)。代码与原创样稿采用 [MIT](LICENSE)；AI 辅助开发，未捆绑第三方纸样。
