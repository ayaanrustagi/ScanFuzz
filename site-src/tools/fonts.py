"""Cut the title typeface down to the one weight and width the page uses."""

import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

files, out = Path(sys.argv[1]), Path(sys.argv[2])
wide = TTFont(files / "hubot-sans/files/hubot-sans-latin-standard-normal.woff2")
wide = instantiateVariableFont(wide, {"wdth": 125, "wght": 800})
# The font license keeps the name "Hubot" for the original, so a cut version needs its own.
for record in wide["name"].names:
    if record.nameID in (1, 3, 4, 6, 16):
        wide["name"].setName(
            "ScanFuzzWide", record.nameID, record.platformID, record.platEncID, record.langID
        )
wide.flavor = "woff2"
wide.save(out / "wide.woff2")
