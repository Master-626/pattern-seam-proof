# Pattern Seam Proof

[![Pattern Seam Proof · actual registered proof detail](docs/media/cover.png)](https://master-626.github.io/pattern-seam-proof/)
[中文操作说明](README.zh-CN.md) · [Watch the studio walkthrough](https://master-626.github.io/pattern-seam-proof/) · [Get the offline edition](https://github.com/Master-626/pattern-seam-proof/releases/tag/v1.0.0) · [Public checks](https://github.com/Master-626/pattern-seam-proof/actions/workflows/verify.yml)

**A finished tiled PDF can look right as a whole and still lose a mark on one sheet.** This local review bench lets a pattern editor name the places that matter, compare the actual rendered sheet contributions against an approved large page, and sign or flag each probe with evidence. It doesn't tile PDFs or predict garment fit.

### Try the Mallow pocket

Unzip the release, run **`node cli.mjs serve`** with Node 22+, and open the printed loopback address. There's no runtime npm install. `--port 0` chooses a free port. The included review job came from the two original PDFs in [examples](examples/), not a staged screenshot.

| Probe | What the recorded samples show |
|---|---|
| **fold-join** | 32 expected dark pixels on each required side of the fold; no losses. The matching probe is initially **unsigned**. |
| **rim-notch** | The right sheet covers the area but the cut-off mark loses 98 ink pixels beyond the one-pixel tolerance. Coverage isn't the same as ink. |
| **overlap-dart** | Combined image: all 44 pixels present. Inspect **A1** alone: it contributes none of the 44 required pixels. The second sheet cannot clear A1. |
| **left-notch** | An unaffected perimeter mark. It remains separate from the rim defect. |

Select **overlap-dart** on the map or in the probe list. Compare the combined proof and the A1 layer; inspect the per-tile counts. Record a named flag. On **fold-join**, compare master and proof before signing. Save a session before leaving; export the raw case for the CLI or the evidence report for a reviewer. Neither marking a fault nor signing one matching region approves the whole pattern.

[![Combined overlay](docs/media/trace-before.png)](docs/media/trace-before.png) [![Named sheet evidence](docs/media/trace-after.png)](docs/media/trace-after.png)

### Bring your own proofs

1. In **Registration mat**, import a known plan or start an empty one. Supply each tile's PDF page, quarter-turn, crop after rotation, and top-left placement on the master. Mark the source ruler endpoints and their known length. Declare each probe and the exact subregion each named tile must cover. Nothing is auto-aligned. Download the registration JSON; the mat has not touched either PDF.
2. To render new PDFs, install Python 3.12 and the pinned **optional** reader. The prepared light-table job, CLI audit, and print handoff don't need Python. For air-gapped use, acquire wheels on a system matching the target first: `python -m pip download --only-binary=:all: -r tools/pdf-requirements.txt -d wheels`; on the target use `python -m pip install --no-index --find-links wheels -r tools/pdf-requirements.txt`.
3. Run the commands below with **new output filenames**, then open the prepared case in the light table. The output includes small evidence masks and an overview, not the full input PDF files. Treat it as unpublished design data.

```sh
python -m pip install --only-binary=:all: -r tools/pdf-requirements.txt
python tools/prepare_pdf.py --inspect examples/tiles.pdf
python tools/prepare_pdf.py examples/master.pdf examples/tiles.pdf examples/registration.json prepared.json
node cli.mjs audit prepared.json --out evidence.json
node tools/proof-packet.mjs prepared.json shift-copy.html
```

**Keyboard and motion.** The buttons, probe list, layer selector and review forms work from the keyboard. The transition helps locate a change; the selected layer, magnified static image, numeric counts and text remain available without animation. [Keyboard focus](docs/media/focus.png) · [320px view](docs/media/narrow.png).

**Failure and recovery.** A missing page or missing calibration is not blank paper. Keep that region open, correct the placement/scale evidence, and regenerate to a **new** job; earlier reviews are bound to the prior source. Keep a saved case/session before switching jobs. Invalid input or an existing output is refused. `node cli.mjs audit prepared.json --fail-on-findings` returns 3 until every reported probe is signed, 2 on invalid usage/input/I/O, 0 when clear. No scanner, printer, physical test or external server is involved.

[Architecture, pixel policy and limits](docs/architecture.md) · [First-hand workflow and alternatives](docs/research.md) · [Native PDF control](docs/pdf-control.md). Code and original Mallow fixtures are [MIT](LICENSE). AI-assisted software and original demo artwork; no third-party pattern, testimonials or external sample data are included.
