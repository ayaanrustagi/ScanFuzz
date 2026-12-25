# Contributing to ScanFuzz

Start with a small, reproducible example using the bundled synthetic data. Please keep patient files, identifiers, credentials and private server logs out of issues and pull requests.

## Local checks

Use Python 3.12 in an isolated environment with the environment activated.

```sh
python -m pip install .
python acceptance.py
```

The script exercises the installed CLI from a temporary directory. Expect three successes (demo, fixture creation, unchanged export) and four intentional failures (overwrite attempt, swapped references, changed pixel, missing file). The script itself should exit successfully.

## Where changes belong

- Comparator and expected identifiers live in `scanfuzz/check.py`.
- Command parsing and offline exports live in `scanfuzz/cli.py`.
- The loopback simulation lives in `scanfuzz/test_local.py`.
- The website's source is in `site-src/`, and its readme explains how to run it. Don't edit `docs/` by hand, because the build replaces it.

For a proposed check, describe what should pass and what should fail. Include a synthetic positive example and a negative control. Explain any assumptions about ordering, encoding or UIDs. Keep automated tests local and avoid live service dependencies.
