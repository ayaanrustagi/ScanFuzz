"""Draw the readme figure from the bundled test files.

Run from the repository root, with ScanFuzz installed:

    python .github/images/figure.py
"""

from pathlib import Path

from scanfuzz.check import load_case, source_uids, swap_first_two_sources

CELL = 13
ROW_HEIGHT = 122
PANEL_WIDTH = 500
FRAME_X, SLICE_X = 76, 292
TOP = 104
THEMES = {
    "light": {"ink": "#1f2328", "soft": "#59636e", "grid": "#d1d9e0", "good": "#0969da", "bad": "#d1242f"},
    "dark": {"ink": "#f0f6fc", "soft": "#9198a1", "grid": "#3d444d", "good": "#4493f8", "bad": "#f85149"},
}  # fmt: skip


def text(x, y, words, colour, size=17, weight=400, anchor="start"):
    return (
        f'<text x="{x}" y="{y}" fill="{colour}" font-size="{size}" font-weight="{weight}" '
        f'text-anchor="{anchor}">{words}</text>'
    )


def pixels(x, y, mask, colour, theme):
    """One image as a grid of squares, with the marked pixels filled."""
    rows, columns = mask.shape
    squares = "".join(
        f'<rect x="{x + c * CELL}" y="{y + r * CELL}" width="{CELL}" height="{CELL}" '
        f'fill="{colour if mask[r, c] else "none"}" stroke="{theme["grid"]}"/>'
        for r in range(rows)
        for c in range(columns)
    )
    border = (
        f'<rect x="{x}" y="{y}" width="{columns * CELL}" height="{rows * CELL}" '
        f'fill="none" stroke="{theme["soft"]}" stroke-width="1.5"/>'
    )
    return squares + border


def arrow(x1, y1, x2, y2, colour):
    """A link from a mask frame to the slice it names, ending in a dot."""
    line = f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{colour}" stroke-width="2.5"/>'
    return f'{line}<circle cx="{x2}" cy="{y2}" r="5" fill="{colour}"/>'


def panel(left, title, slices, seg, truth, theme):
    """Mask frames on the left, and the slice each one points to on the right."""
    rows = [s.SOPInstanceUID for s in reversed(slices)]  # Frame 1 belongs to the last slice.
    frames = seg.pixel_array
    height, width = frames.shape[1] * CELL, frames.shape[2] * CELL
    links = source_uids(seg)
    wrong = sum(a != b for a, b in zip(links, truth, strict=True))
    parts = [
        text(left, 30, title, theme["ink"], 20, 600),
        text(left + FRAME_X, 82, "Mask frame", theme["soft"]),
        text(left + SLICE_X, 82, "CT slice", theme["soft"]),
    ]
    for i, uid in enumerate(links):
        colour = theme["good"] if uid == truth[i] else theme["bad"]
        frame_y, slice_y = TOP + i * ROW_HEIGHT, TOP + rows.index(uid) * ROW_HEIGHT
        start, end = left + FRAME_X + width + 6, left + SLICE_X - 8
        parts += [
            text(
                left + FRAME_X - 16, frame_y + height / 2 + 6, i + 1, theme["ink"], 20, 600, "end"
            ),
            text(
                left + SLICE_X + width + 16,
                frame_y + height / 2 + 6,
                len(rows) - i,
                theme["ink"],
                20,
                600,
            ),
            pixels(left + FRAME_X, frame_y, frames[i], colour, theme),
            pixels(left + SLICE_X, slice_y, frames[i], colour, theme),
            arrow(start, frame_y + height / 2, end, slice_y + height / 2, colour),
        ]
    below = TOP + 3 * ROW_HEIGHT + 14
    verdict = f"{wrong} of 3 wrong" if wrong else "3 of 3 correct"
    parts += [
        text(left + FRAME_X, below, "Pixels", theme["soft"]),
        text(left + FRAME_X + 72, below, "identical", theme["good"], 17, 600),
        text(left + SLICE_X - 20, below, "Links", theme["soft"]),
        text(left + SLICE_X + 40, below, verdict, theme["bad" if wrong else "good"], 17, 600),
    ]
    return "".join(parts)


def figure(theme):
    *slices, seg = load_case()
    truth = source_uids(seg)
    before = panel(0, "a. As stored", slices, seg, truth, theme)
    swap_first_two_sources(seg)
    after = panel(PANEL_WIDTH, "b. After two links are swapped", slices, seg, truth, theme)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 500" '
        "font-family=\"-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif\">"
        f"{before}{after}</svg>\n"
    )


if __name__ == "__main__":
    for name, theme in THEMES.items():
        Path(__file__).with_name(f"figure-{name}.svg").write_text(figure(theme))
