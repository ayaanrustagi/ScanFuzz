# Contributing to ScanFuzz

Thanks for helping. Please keep patient files, identifiers, passwords and private server logs out of issues and pull requests. The bundled made-up files are enough to show most problems.

## Set up

You need Python 3.12 or newer, in a fresh environment.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install .
python -m unittest discover -s tests -v
```

The seven tests run the installed command. Three runs have to pass, and four have to fail because something was damaged on purpose.

## Where things are

- `scanfuzz/check.py` compares files and holds the rules.
- `scanfuzz/cli.py` reads the command line and the exported folder.
- `scanfuzz/loopback.py` is the temporary server the demo uses.
- `.github/images/figure.py` draws the readme figure from the test files.
- `site-src/` is the website. Its [readme](site-src/README.md) explains how to run it. Don't edit `docs/` by hand, because the build replaces it.

## Adding a check

Say what should pass and what should fail, and include one made-up example of each. Mention anything you assume about order, encoding or UIDs. Tests have to run without the internet.

Run `ruff format` and `ruff check` before you open a pull request.
