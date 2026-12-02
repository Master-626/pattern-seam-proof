# Prepare a registered digital proof

Use your original approved master PDF, the exact tiled PDF intended for distribution and a registration file for the chosen pages. The workbench uses the prepared case offline. Only **making a new case from native PDFs** requires Python and PDFium. The bundled exercise is ready to open without them.

## Read a page before choosing coordinates

From an activated local Python 3.12 environment:

```sh
python -m pip install --only-binary=:all: -r tools/pdf-requirements.txt
python tools/prepare_pdf.py --inspect examples/master.pdf
python tools/prepare_pdf.py --inspect examples/tiles.pdf
python tools/prepare_pdf.py examples/master.pdf examples/tiles.pdf examples/registration.json mallow-case.json
node cli.mjs audit mallow-case.json --out mallow-report.json
```

Install from a trusted Python package source. On an offline workstation, bring a matching trusted wheel and use `python -m pip install --no-index --find-links PATH_TO_WHEELS -r tools/pdf-requirements.txt`. The adapter pins `pypdfium2==5.13.0` and needs no Pillow, browser tooling, PDF editor or system Ghostscript. It reads PDF page contents as data and never saves changes to either PDF. Every output case must have a **new name**. `--inspect` prints page sizes, native rotation, visible bounds and the file digest; it does not arrange pages.

In [the original registration](../examples/registration.json), the master is **312 × 216** display units. Tile A1 covers x = 0…164 on the master. A2 comes from an exported page **216 × 164 before its additional rotation**. The operator specifies a clockwise quarter turn; after rotation the 164 × 216 crop is placed at x = 148. Their 16-unit horizontal overlap is intentional. The order of pages in a PDF does not determine their placement.

## Registration conventions

- `masterPage` and each tile's `page` are **one-based**. Explicitly declare an expected but missing tile with `page:null`, its ID and its planned crop/placement. Do not silently reuse another page.
- The probe rectangle `[left,top,right,bottom]` is in the displayed master frame, from top left. Left/top are included; right/bottom are excluded. Integer positions at 72 nominal dpi give one sample per default canvas unit.
- For a tile: honor its intrinsic PDF rotation, apply the declared **additional clockwise** `rotate` (0/90/180/270), cut its `crop` rectangle **in that rotated view**, then place the cropped top left at master coordinates `at:[x,y]`. No scale, mirror, feature search, or automatic centering. Native `bbox` is separate: the PDF-space intersection of the visible boxes, not the input crop tuple. See [PDFium's Python page rendering reference](https://pypdfium2.readthedocs.io/en/stable/python_api.html#pypdfium2.PdfPage.render).
- Each `seam` or `perimeter` probe names a master rectangle and one or more `required` tile subrectangles, also **master-absolute**. Make each required area include a recognizable master ink mark, not just paper. At an interior join, declare which side each sheet should supply. If a mark should survive on **both** overlapping sheets, require both over the same subrectangle.
- Name the digital scale mark on the master and on one identified tile. The endpoints `a` and `b` refer to **full visible source pages before tile cropping**, after any applicable rotation. Supply their independently known `lengthMm`. The adapter checks for dark ink within two pixels of each endpoint and compares geometric length to the stated length (0.5 mm tolerance). An absent or invalid calibration leaves the evidence insufficient. Two points test this *one declared digital length*, not every axis, PDF layer, printer or physical sheet. PDFium does not provide a user-unit multiplier for non-default page units; this workflow makes no physical-scale claim for such PDFs.

## What the masks retain

PDFium rasterizes visible page content in grayscale on opaque white. Forms and annotations are not part of the proof. No layer selection is performed. Samples below grey 160 are marked as ink. Prepared masks use `1` for ink, `0` for covered white and `.` for uncovered tile area. Each mask has the same width and height as its probe. The overview is a separate, reduced representation of actual master ink (at most 128 samples on the longer axis); never measure against it.

The audit checks each named required layer as well as the combined tile image. It tolerates a one-pixel *orthogonal* ink displacement, not an arbitrary resizing allowance. A missing registration, missing coverage, blank required region or missing calibration is not a match. No conclusion follows for content outside the declared windows or small/light marks below the sampled resolution. Use a flattened, unambiguous proof export if optional layers, interactive forms, colors or annotations carry essential meaning. Use a separately measured print sample to check physical output.

Limits for preparing new cases: 32 MB per input PDF; maximum 512 pages per document; at most 64 registered tile entries; maximum 12 million pixels and 16,384 pixels per axis on one rendered page; 48 million total rendered pixels. Up to 256 probes of 160 × 160 pixels each, with a two-million-cell cap on masks and required comparison work. A limit or a crop outside its rotated page rejects the preparation. No partial approval is produced. Correct the registration and write to a fresh output.

## Reproduce the original Mallow proof

The included asymmetric pocket outline, fold line, notches, dart registration mark and scale ruler were authored for this exercise. These are sample digital proofs, **not a graded sewing pattern**. All marks are vector geometry; the PDFs contain no fonts or stock art.

| Probe ID | Expected observation from the included files |
|---|---|
| `fold-join` | Fold line crosses A1 and rotated A2. Both required halves and their combined line agree. No signoff until a reviewer records it. |
| `rim-notch` | A2's legitimate PDF content is clipped at the right; 101 reference ink samples are missing in the raw comparison (98 after the one-pixel rule). |
| `overlap-dart` | The combined rendering is identical to the master here. A1 is missing all 44 dart samples; A2 alone shows the entire mark. Required A1 evidence keeps it open. |
| `left-notch` | The separate notch on A1 matches. A decision here does not clear the right rim. |

Original PDF fingerprints: master `9a76d0cd67c296944eb7c6cf72119e3b992b6f0b2ae0ead157a23a8efd6ec850`; tiles `48d9b7721f10b647cea8729f782786744976b8a58a8608001e9e5780b12052b6`. From source, `python tools/make_fixture.py new-mallow-sources` recreates the PDFs and registration in a new directory using just the standard library. Both bytes and repeated rendering are covered in the native suite: `python -m unittest discover -s tests -p test_pdf_native.py -v`. The tests also exercise an intrinsic 90° rotation, nonzero post-rotation crop, faulty or absent scale, missing tile, failed preparation and no-overwrite recovery.

## Independent native syntax control (optional; not bundled)

The optional `PATTERN_GRID_PDF` test reads PDFStitcher's [pinned nine-page grid PDF](https://raw.githubusercontent.com/cfcurtis/pdfstitcher/c39ba74fda556fb36c4aa44eb71014e0d40ca061/tests/files/simple_grid_9.pdf). Original size 6,699 bytes; SHA-256 `50b9d11f62d4f365927a4dc53098d31054e9be380dbb083fd52f7c80059fe8fb`. The file was read as data, not executed or included in this distribution. Set the variable to your local copy and rerun the native suite; without it, only this one test is skipped.

All nine pages have a 612 × 792 visible canvas and render to **identical** grids with 17,408 dark pixels per page in the local reference run. They are a useful native renderer and page-order check, **not** evidence that nine pages reconstruct one full pattern. Real seam and clipping checks use the project's own Mallow PDFs above.
