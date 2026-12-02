# Why review the output?

In [PDFStitcher issue 196](https://github.com/cfcurtis/pdfstitcher/issues/196), a user describes uniform trim removing wanted content at the outer perimeter. A maintainer offered an overlap/margin workaround; both the original author and a later commenter reported that it helped. This is evidence of a specific edge-sensitive workflow, **not** a claim that the current application cannot produce usable output.

[PDFStitcher's page-tiling guide](https://www.pdfstitcher.org/docs/page-tiling) documents placement order, rotation, trim and margins when combining pages. Here the editor starts from an approved master and an already produced proof. They check selected registered regions and their individual page contributions. This is post-output review, not a substitute layout algorithm. Our proposed per-sheet signoff is a design inference, not a feature request or endorsement by those users. A generic visual PDF diff cannot by itself establish which sheet is responsible for ink in an overlap.

The synthetic Mallow pocket is original. Every mark used for acceptance is rendered from our own vector PDFs. An optional upstream grid control checks real PDF dimensions and rotation; it is not bundled and does not establish that actual garments print to scale. See [the native-control notes](pdf-control.md).
