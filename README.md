# Pattern Seam Proof

**An offline review workbench for checking tiled sewing-pattern PDFs against an approved master, one registered window at a time.**

[中文简介与操作说明](README.zh-CN.md) · [Studio walkthrough](https://master-626.github.io/pattern-seam-proof/) · [Offline edition](https://github.com/Master-626/pattern-seam-proof/releases/tag/v1.0.0) · [CI checks](https://github.com/Master-626/pattern-seam-proof/actions/workflows/verify.yml)

[![Pattern Seam Proof light table](docs/media/cover.png)](https://master-626.github.io/pattern-seam-proof/)

A combined proof can look complete while one sheet has lost a notch, fold line or registration mark. Pattern Seam Proof compares both the combined image and each named sheet's required contribution, then records a review against that exact source evidence. It includes a browser light table, a registration editor, a command-line audit and an optional native PDF preparation tool.

## Quick start

Download and extract the offline edition, or use a complete source checkout. With **Node.js 22 or newer**, run:

```sh
node cli.mjs serve --port 0
```

Open the `http://127.0.0.1:…/` address printed in the terminal. Port `0` selects a free port; omit the option to use `8806`. Keep the terminal running while reviewing. Use the local server rather than opening `index.html` directly.

**There is no runtime npm install or build step.** The prepared sample opens immediately. Python is needed only to prepare a new case from PDFs; Playwright is a development dependency for browser checks. The local server binds to loopback and serves an explicit asset list. Imported cases are read in your browser, and the application does not upload them to a service.

## Try the included sample

The original Mallow pocket exercise comes with its master PDF, tiled PDF, registration and prepared case in [`examples/`](examples/). It is a digital proof exercise, not a graded sewing pattern.

| Probe | What to inspect |
| --- | --- |
| `fold-join` | Both required sides contain their 32 expected ink pixels. Matching evidence starts **unsigned** and still needs a named review. |
| `rim-notch` | The right sheet covers the region but loses **98 ink pixels** beyond the one-pixel tolerance. Coverage alone is not a match. |
| `overlap-dart` | The combined proof contains all **44 expected pixels**, but **A1** contributes none of them. Select A1 to see why A2 cannot clear its defect. |
| `left-notch` | An independent matching perimeter mark. Signing it does not clear another probe. |

Select `overlap-dart`, compare **Master**, **Proof** and **Overlay**, then switch from the combined view to **Tile A1**. Record a named flag and note. On `fold-join`, inspect both required regions before signing. The **Handoff** tab lists every probe that is not signed.

## Review your own PDFs

1. **Describe the registration.** Open **Source packet → Open registration editor**. Import a registration JSON or start an empty plan. Set each tile's one-based PDF page, additional clockwise quarter-turn, crop after rotation and top-left placement on the master. Declare probe rectangles and the subregion each named tile must supply. Record a known ruler length and its observed endpoints on the master and a tile. Placement is explicit; the editor does not open or automatically align PDFs.
2. **Prepare the evidence locally.** Install Python 3.12 and the pinned optional reader, then run the adapter with a new output filename:

   ```sh
   python -m pip install --only-binary=:all: -r tools/pdf-requirements.txt
   python tools/prepare_pdf.py --inspect examples/tiles.pdf
   python tools/prepare_pdf.py examples/master.pdf examples/tiles.pdf examples/registration.json prepared.json
   ```

   Replace the example inputs with your approved master, exact tiled proof and downloaded registration. The adapter reads the PDFs without modifying them. Its output retains bounded ink masks and an overview, not the complete source PDFs. See [PDF preparation and coordinate conventions](docs/pdf-control.md) before choosing coordinates.
3. **Inspect and review.** In **Source packet**, choose the self-contained prepared case JSON. Compare the combined proof and individual required tile regions. A probe can be signed only when the evidence matches and a reviewer supplies a name or initials and a note. A flag leaves the probe open.
4. **Save before leaving.** Use **Handoff → Save session** to keep the prepared case and recorded reviews. Reopen it with **Open session**. Use evidence JSON, open-probe CSV or a printable packet for handoff. There is no automatic persistence across reloads.

For an air-gapped workstation, acquire wheels on a matching platform first:

```sh
python -m pip download --only-binary=:all: -r tools/pdf-requirements.txt -d wheels
python -m pip install --no-index --find-links wheels -r tools/pdf-requirements.txt
```

Keep the original PDFs and registration separately if you will need to regenerate evidence. Prepared cases and reports contain design details and should be handled like the source pattern.

## Files and handoff formats

| File | Purpose | How to use it |
| --- | --- | --- |
| Registration JSON | Page placement, ruler witnesses and required probe windows; no sampled PDF evidence | Edit in the registration editor; pass to `prepare_pdf.py` |
| Prepared case / **CLI case JSON** | Self-contained masks, source metadata and any recorded reviews | Open as a case in the light table, or pass to the CLI |
| **Save session** JSON | Prepared case plus source and audit fingerprints | Reopen with **Open session**; both fingerprints are checked |
| **Evidence JSON** | Audit findings, counts, review status and per-tile metrics | Read-only handoff; not a case or session input |
| **Open probes CSV** | Every probe whose status is not `signed`, with metrics and fingerprints | Spreadsheet or batch handoff; available in the browser and CLI |
| Printable HTML packet | Combined and individual tile overlays with findings and review details | Generate with `proof-packet.mjs`, then open or print in a browser |

The CLI also supports local `masterFile`, `tilesFile`, `probesFile` and `reviewsFile` JSON references, resolved relative to the case file. Use one inline value or one file reference for each field. The browser requires a self-contained case.

## Command-line audit

```sh
# Copy the prepared sample to a new file.
node cli.mjs demo my-case.json

# JSON remains the default output format; without --out it goes to stdout.
node cli.mjs audit my-case.json
node cli.mjs audit my-case.json --format json --out evidence.json

# Export the same open-probe CSV as the browser's Handoff tab.
node cli.mjs audit my-case.json --format csv --out open-probes.csv

# Gate a batch workflow on every probe being signed.
node cli.mjs audit my-case.json --format csv --out pending.csv --fail-on-findings

# Generate a standalone, read-only print handoff.
node tools/proof-packet.mjs my-case.json shift-copy.html
```

CSV includes `probe`, `label`, `finding`, `review`, `reason`, `metrics_json`, `source_id` and `audit_id`. It preserves probe order and per-tile metrics, quotes cells, protects formula-shaped text and uses a UTF-8 BOM with CRLF line endings. A fully signed case produces the header only. Use `--out` to write the file directly without shell-dependent encoding changes.

| Audit exit code | Meaning |
| --- | --- |
| `0` | Audit completed; with `--fail-on-findings`, every probe is signed |
| `3` | Audit completed, but `--fail-on-findings` found at least one probe that is not signed |
| `2` | Invalid arguments, invalid input or a read/write failure |

Without `--fail-on-findings`, exit `0` means the audit ran successfully, not that the proof is approved. The sample intentionally returns `3` when that flag is used. Output is still written before exit `3`, and the gate always evaluates the full case in either output format.

Commands that create cases, reports or printable packets refuse to overwrite an existing target. Supply a new filename. Missing option values and unsupported formats are rejected.

## Interpretation, recovery and accessibility

- **Scope:** only declared windows are compared. The tool does not tile or repair PDFs, infer registration, certify physical print scale or predict garment fit.
- **Pixel policy:** samples use a fixed 72 nominal dpi raster, grayscale below 160 as ink and at most one orthogonal pixel of positional tolerance within each comparison window. Very fine or low-contrast detail can be missed. The overview is for navigation, not measurement.
- **Insufficient evidence stays open:** missing pages, missing coverage, blank required regions or invalid calibration do not become a clean match. A missing tile mask remains visible as uncovered evidence in both Proof and Overlay.
- **Reviews follow the source:** changing registration or evidence makes previous reviews stale. Correct the inputs, prepare a new case and review it again. Fingerprints detect mismatched records; they do not prove reviewer identity.
- **Recovery:** invalid imports retain the current case. Save a session before switching jobs or regenerating evidence. An evidence report cannot replace a resumable case.
- **Keyboard and motion:** use arrow keys in the probe index; Home and End select its first and last visible probes. Forms and layer controls are keyboard-accessible. Reduced-motion settings retain the static evidence, counts and text.

See [architecture, limits and review rules](docs/architecture.md), [native PDF controls](docs/pdf-control.md) and [workflow research](docs/research.md) for the full model and its boundaries.

## Development and verification

Use the repository's existing runners; no build or lint step is required:

```sh
# Dependency-free Node unit and CLI checks.
npm test

# Native PDF integration checks (requires the optional reader above).
python -m unittest discover -s tests -p "test_pdf*.py" -v

# Browser checks (install Google Chrome, or set CHROME_PATH to its executable).
npm ci --ignore-scripts
npm run test:browser

# Build twice, compare bytes, extract and audit the offline distribution.
python tools/package_smoke.py
```

Set `PATTERN_PYTHON` to your Python executable when running browser checks to also prepare and audit a browser-authored registration. `PATTERN_GRID_PDF` enables the optional external PDF control described in [the native PDF notes](docs/pdf-control.md); its absence skips only that test.

[`.github/workflows/verify.yml`](.github/workflows/verify.yml) runs Node and package checks on Ubuntu and Windows, plus browser and native PDF jobs. New tests are picked up by its existing commands. The runtime and offline kit use explicit file lists in `runtime.json` and `kit-members.json`; keep both lists current when adding a browser module.

The package smoke test requires every listed release member, including `docs/media/*`. A source-only snapshot with images removed cannot complete that check; use a complete checkout for release verification. Do not remove missing media from the manifest to turn a partial snapshot into a release.

## License

Code and original Mallow fixtures are [MIT licensed](LICENSE). The project includes AI-assisted software and original demo artwork; no third-party sewing patterns are bundled.
