# Changelog

## Unreleased

- The install steps now make a virtual environment and install the current code. They used to install `v0.1.0`, which prints a long NumPy message when a pixel differs.
- Added the MIT license, a security policy and citation details.
- Added `evaluation/`, the earlier test files and scripts, with their original history.
- Rebuilt the website. Its source is now in `site-src/`.
- Rewrote the Python for readability and moved the seven checks into `tests/`. The same files pass and fail. Pixel mismatches now give a short message.

## 0.1.0 (2026-12-24)

- First release: `scanfuzz demo`, `scanfuzz fixtures` and `scanfuzz verify`.
