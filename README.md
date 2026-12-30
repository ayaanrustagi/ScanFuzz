# ScanFuzz

**A test that checks whether segmentation masks still point to the right CT slice after a medical image archive stores and returns them.**

[![Tests](https://github.com/ayaanrustagi/ScanFuzz/actions/workflows/check.yml/badge.svg)](https://github.com/ayaanrustagi/ScanFuzz/actions/workflows/check.yml)
[![Release](https://img.shields.io/github/v/release/ayaanrustagi/ScanFuzz)](https://github.com/ayaanrustagi/ScanFuzz/releases/latest)
[![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-blue)](pyproject.toml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[The problem](#the-problem) · [Method](#method) · [Evaluation](#evaluation) · [Run it](#run-it) · [Limitations](#limitations) · [Interactive website](https://ayaanrustagi.github.io/ScanFuzz/)

## The problem

A CT scan is stored as a stack of image files, one per slice. A DICOM segmentation is one more file that holds a stack of masks, and each mask frame can name the slice it was drawn on by that slice's unique ID [[1](#references), [2](#references)].

If those IDs get mixed up, every pixel can still be correct while a mask belongs to the wrong slice. Software that follows the link then draws the mark in the wrong place. A test that only compares pixels reports success.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/figure-dark.svg">
  <img src=".github/images/figure-light.svg" width="100%" alt="Two panels. In panel a, three mask frames each link to their own CT slice. In panel b, the links of frames 1 and 2 cross over, so two of the three are wrong while the pixels are identical.">
</picture>

**Figure 1.** The bundled test case, drawn from its own pixels by [`figure.py`](.github/images/figure.py). Each frame has 7 × 9 pixels, three of them marked. In (b) no pixel has changed, but frames 1 and 2 now name each other's slice.

## Method

ScanFuzz stores a small made-up study, reads it back and compares three things.

| Compared | DICOM attributes | Condition |
| --- | --- | --- |
| Identity | Study, Series and SOP Instance UID, SOP Class UID | All four files return with the same values |
| Pixels | Decoded pixel data | Every value is equal |
| Links | Referenced SOP Instance UID, inside the Source Image Sequence of each frame | Every frame names its original slice, in the same order |

The study has three CT slices and one binary segmentation with three frames. Its shape is chosen to be awkward:

- **Frames run in the opposite order to the slices.** Software that assumes frame 1 belongs to slice 1 gets it wrong.
- **Each frame has 63 one-bit pixels.** That isn't a whole number of bytes, so frames 2 and 3 start in the middle of a byte.
- **Each frame has a different mask.** Mixed-up frames can't look the same.

The demo uses the DICOMweb store, search and retrieve services [[3](#references)] through [`dicomweb-client`](https://github.com/ImagingDataCommons/dicomweb-client). It talks to a temporary server on the same computer, so it needs no hospital system.

## Evaluation

**Can it fail?** Seven tests run on every change. Three have to pass and four have to fail, each for a different kind of damage.

| Test | Expected result |
| --- | --- |
| Round trip through a local server and a folder, plus a deliberate swap that must be caught | Pass |
| Create the four test files | Pass |
| Check untouched files | Pass |
| Swap two slice links | Fail: `frame source mismatch` |
| Flip one mask pixel | Fail: `SEG pixel mismatch` |
| Delete one file | Fail: four files expected |
| Write over an existing folder | Fail, and the folder is left alone |

The code is in [`tests/test_scanfuzz.py`](tests/test_scanfuzz.py), and [every run is public](https://github.com/ayaanrustagi/ScanFuzz/actions/workflows/check.yml).

**A real archive.** The same kind of three-slice study was sent to [Dicoogle 3.6.0](https://github.com/bioinformatics-ua/dicoogle/releases/tag/3.6.0), an open source archive, on one local computer. Identifiers, pixels and all three links came back correct. That run used DICOM C-STORE and a [separate script](evaluation/dicoogle), which is included with its steps.

**Related work upstream.** ITK, an open medical imaging toolkit, returned 255 for the marked pixels of a one-bit mask. My change adds a setting that returns 1 and leaves the default as it was. It was merged in November 2026 ([pull request 7175](https://github.com/InsightSoftwareConsortium/ITK/pull/7175)). [`evaluation/cross-reader`](evaluation/cross-reader) compares ITK's readers with pydicom, using that change.

## Run it

You need Python 3.12 or newer. You don't need an archive, a login or patient data. The first two lines make a fresh environment, so your other Python packages stay as they are.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install https://github.com/ayaanrustagi/ScanFuzz/archive/refs/heads/main.zip
scanfuzz demo
```

The last command prints:

```json
{"action": "demo", "passed": true, "detail": "Loopback and disk checks passed. Swapped references detected."}
```

If the install ends with `No matching distribution found for dicomweb-client`, your Python is too old. Check it with `python3 --version`.

### Check an archive export

1. Run `scanfuzz fixtures input` to create the four test files.
2. Import them into a test archive you are allowed to use. Export them into one folder named `returned`, with names ending in `.dcm`.
3. Run `scanfuzz verify returned`. It only reads files on your computer.

Every command prints one line of JSON. It exits with 0 on a match and 1 on anything else, so it works in a script.

## Limitations

- **One study.** A pass covers four small files. It doesn't show that an archive follows the whole DICOM standard or is safe for a hospital.
- **Blank CT slices.** Every CT pixel is 0, so the pixel check says little about CT data. The masks do have a pattern.
- **Links only, not positions.** The segmentation also stores each frame's position in space. ScanFuzz doesn't compare those positions, and software that uses them may still draw a mask correctly when its link is wrong.
- **A mismatch isn't always a bug.** Some archives change IDs or reorder frames on purpose.
- **Made-up data.** Don't use ScanFuzz on patient scans.

## Repository

| Path | Contents |
| --- | --- |
| [`scanfuzz/check.py`](scanfuzz/check.py) | The comparison. Start here |
| [`scanfuzz/cli.py`](scanfuzz/cli.py) | The `scanfuzz` command |
| [`scanfuzz/loopback.py`](scanfuzz/loopback.py) | The temporary server used by the demo |
| [`scanfuzz/cases/`](scanfuzz/cases) | The four DICOM test files |
| [`tests/`](tests) | The seven tests |
| [`evaluation/`](evaluation) | Earlier work: first test files, reader comparison and Dicoogle scripts |
| [`site-src/`](site-src) | Source of the [website](https://ayaanrustagi.github.io/ScanFuzz/), which is built into `docs/` |

The `evaluation/` folder was made in November and December 2026 on [a branch of my ITK copy](https://github.com/ayaanrustagi/ITK/tree/scanfuzz-synthetic-fixtures/ScanFuzz-fixtures). It was copied here later with its original commit dates.

To report a problem or add a test, see the [contribution guide](CONTRIBUTING.md).

## Citation and license

Built by [Ayaan Rustagi](https://www.ayaanrustagi.com/) with AI help. To cite it, use "Cite this repository" at the top of the GitHub page, which reads [`CITATION.cff`](CITATION.cff). The code is under the [MIT license](LICENSE). The website uses other people's work, credited in [its own readme](site-src/README.md#credits).

## References

1. DICOM PS3.3, [A.51 Segmentation IOD](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_A.51.html). What a segmentation file contains.
2. DICOM PS3.3, [C.7.6.16.2 Common Functional Group Macros](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.7.6.16.2.html). The Derivation Image macro holds the link from a frame to its source image.
3. DICOM PS3.18, [Web Services](https://dicom.nema.org/medical/dicom/current/output/chtml/part18/PS3.18.html). The store, search and retrieve requests.
