<div align="center">
<img src="docs/art/share.jpg" width="640" alt="A scanner ring around a glowing brain scan, in front of the word ScanFuzz">
<h1>ScanFuzz</h1>
<p><strong>Does every segmentation mask still point to the right CT slice?</strong></p>

[![Tests](https://github.com/ayaanrustagi/ScanFuzz/actions/workflows/check.yml/badge.svg)](https://github.com/ayaanrustagi/ScanFuzz/actions/workflows/check.yml)
[![Release](https://img.shields.io/github/v/release/ayaanrustagi/ScanFuzz?color=3876ef)](https://github.com/ayaanrustagi/ScanFuzz/releases/latest)
![Python](https://img.shields.io/badge/Python-3.12-3876ef)

[Interactive demo](https://ayaanrustagi.github.io/ScanFuzz/#swap) · [Quick start](#quick-start) · [Contribute](CONTRIBUTING.md) · [Report an issue](https://github.com/ayaanrustagi/ScanFuzz/issues/new/choose)
</div>

ScanFuzz compares a synthetic CT series and its segmentation before and after storage. Two frame references can trade places while every pixel stays identical. The included demo simulates that mistake and checks that the comparison catches it.

## Quick start

Use a fresh Python 3.12 environment. No hospital archive, credentials or patient data are needed.

```sh
python -m pip install https://github.com/ayaanrustagi/ScanFuzz/archive/refs/tags/v0.1.0.zip
scanfuzz demo
```

The demo runs a temporary HTTP test double on loopback, checks the swapped-reference case and exercises a file-backed archive. A passing result means the checker handled all three scenarios.

## Check an archive export

1. Run `scanfuzz fixtures input` to create a new directory containing three synthetic CT slices and one binary SEG.
2. Import those files into a disposable archive you have permission to test. Export all four objects into a separate flat directory named `returned` with lowercase `.dcm` extensions.
3. Run `scanfuzz verify returned`. Verification reads local files only. Remove the synthetic study from the test archive when finished.

| Check | Expected outcome |
| --- | --- |
| Identity | Four unique instances with the original study, series, instance and SOP class UIDs |
| Pixel data | All decoded arrays match the originals |
| References | Each SEG frame refers to the original source CT instance in the same order |

Commands emit JSON. A match exits with 0. A comparison or file error exits with 1.

```json
{"action":"verify","passed":false,"error":"frame source mismatch"}
```

## Interpretation

A mismatch warrants investigation. Deliberate UID remapping or frame reordering can also trigger a failure. These checks do not establish spatial registration, DICOM conformance or clinical safety. The demo is synthetic and does not establish compatibility with a specific vendor.

## Development

Run `python -m pip install .` and `python acceptance.py` from a checkout. See the [contribution guide](CONTRIBUTING.md) for the seven command checks and project layout.

Created by Ayaan Rustagi with AI-assisted development. The interactive model and generated fallback illustration are separate from the synthetic DICOM fixtures. See [design and model credits](DESIGN.md).
