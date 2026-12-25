"""Turn the four brain meshes into two small 3D textures: distance and tissue.

The tissue pattern (folds, grey ribbon) is invented for the picture.
It is not a scan of anybody.  Usage: python3 volume.py lobes.bin out_dir preview.png
"""

import gzip
import struct
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage as nd

FINE = 2  # supersampling while voxelising
SHAPE = np.array([176, 164, 136])  # x front/back, y up, z left/right
STEP = 2.12 / 176


def read_parts(path):
    raw, at, parts = Path(path).read_bytes(), 0, []
    for _ in range(4):
        n, m = struct.unpack_from("<II", raw, at)
        at += 8
        pts = np.frombuffer(raw, "<i2", 3 * n, at).reshape(-1, 3) / 30000
        at += 10 * n
        tri = np.frombuffer(raw, "<u2", m, at).reshape(-1, 3)
        at += 2 * m
        parts.append((pts, tri))
    return parts


def fill(pts, tri, shape, step):
    """Parity fill with rays along x."""
    origin = -shape * step / 2
    flips = np.zeros(shape + [1, 0, 0], np.uint8)
    grid = (pts - origin) / step - 0.5 + np.array([0, 1.3e-4, 2.7e-4])
    for a, b, c in grid[tri]:
        lo = np.maximum(np.ceil(np.minimum(np.minimum(a, b), c)[1:]).astype(int), 0)
        hi = np.minimum(np.floor(np.maximum(np.maximum(a, b), c)[1:]).astype(int), shape[1:] - 1)
        if (hi < lo).any():
            continue
        y, z = np.mgrid[lo[0] : hi[0] + 1, lo[1] : hi[1] + 1]
        det = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])
        if abs(det) < 1e-12:
            continue
        u = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / det
        v = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / det
        ok = (u >= 0) & (v >= 0) & (u + v < 1)
        x = np.ceil(a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]))[ok].astype(int)
        np.add.at(flips, (np.clip(x, 0, shape[0]), y[ok], z[ok]), 1)
    return np.cumsum(flips, 0, dtype=np.uint8)[:-1] % 2 == 1


def smooth_noise(rng, shape, size):
    f = nd.gaussian_filter(rng.standard_normal(shape).astype(np.float32), size, mode="wrap")
    return f / f.std()


def main(source, out, preview):
    shape, step = SHAPE * FINE, STEP / FINE
    solid = np.zeros(shape, bool)
    for pts, tri in read_parts(source):
        solid |= fill(pts, tri, shape, step)
    solid = nd.binary_closing(solid, np.ones((1, 7, 1)), iterations=1)
    solid = nd.binary_opening(solid, iterations=1)
    label, _ = nd.label(solid)
    solid = label == np.bincount(label.ravel())[1:].argmax() + 1
    solid = nd.binary_fill_holes(solid)
    sdf = (nd.distance_transform_edt(~solid) - nd.distance_transform_edt(solid)).astype(
        np.float32
    ) * step
    sdf = nd.gaussian_filter(sdf, 1.0)[::FINE, ::FINE, ::FINE]
    del solid, label

    rng = np.random.default_rng(7)
    x, y, z = [((np.arange(n) + 0.5) * STEP - n * STEP / 2).astype(np.float32) for n in SHAPE]
    X, Y, Z = np.meshgrid(x, y, z, indexing="ij")

    # The outer hull ignores the grooves. Grooves in the surface are pushed inwards as folds.
    hull = nd.binary_closing(np.pad(sdf < 0, 14), nd.generate_binary_structure(3, 1), iterations=5)[
        14:-14, 14:-14, 14:-14
    ]
    hull |= sdf < 0
    depth, near = nd.distance_transform_edt(hull, return_indices=True)
    depth = depth.astype(np.float32) * STEP
    warp = [smooth_noise(rng, sdf.shape, 5) * 1.6 for _ in range(3)]
    at = [np.clip(np.rint(n + w), 0, s - 1).astype(int) for n, w, s in zip(near, warp, sdf.shape)]
    groove = np.where(hull, nd.gaussian_filter(np.maximum(sdf, -0.004), 0.7), 0)[
        at[0], at[1], at[2]
    ]
    maze = smooth_noise(rng, sdf.shape, 2.5) - smooth_noise(rng, sdf.shape, 6) * 0.35
    band = np.abs(nd.gaussian_filter(maze, 0.6))
    reach = 0.17 + 0.05 * smooth_noise(rng, sdf.shape, 9)
    fold = (groove > 0.006) & (groove < 0.03) & (depth < reach * 1.1)
    fold |= (band < 0.19) & (depth < reach * 1.1) & (depth > 0.012)
    fissure = (
        (np.abs(Z + 0.012 * smooth_noise(rng, sdf.shape, 7)) < 0.011)
        & (Y > -0.05 + 0.25 * (np.abs(X) > 0.5))
        & (depth < 0.5)
    )
    fluid = fold | fissure | (sdf > 0)
    ribbon = nd.distance_transform_edt(~fluid).astype(np.float32) * STEP
    grey = 1 - np.clip((ribbon - 0.030) / 0.014, 0, 1)
    nuclei = np.exp(
        -(((X + 0.05) / 0.17) ** 2 + ((Y - 0.0) / 0.12) ** 2 + ((np.abs(Z) - 0.20) / 0.075) ** 2)
    )
    grain = smooth_noise(rng, sdf.shape, 1.1) * 0.035 + smooth_noise(rng, sdf.shape, 8) * 0.03
    white = 0.46 + 0.10 * np.clip(ribbon / 0.12, 0, 1)
    tissue = white * (1 - grey) + 0.92 * grey
    tissue = tissue * (1 - nuclei * 0.7) + 0.74 * nuclei * 0.7 + grain
    tissue = np.where(fluid, 0.10, tissue)
    tissue = nd.gaussian_filter(tissue.astype(np.float32), 0.55)
    tissue *= np.clip(0.5 - sdf / STEP * 0.5, 0, 1)

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    dist8 = np.clip(sdf / 0.32 * 127 + 128, 0, 255).astype(np.uint8)
    tis8 = np.clip(tissue * 255, 0, 255).astype(np.uint8)
    tis8 = (tis8 // 4) * 4
    # WebGL wants x fastest, then y, then z.
    blob = b"".join(v.transpose(2, 1, 0).tobytes() for v in (dist8, tis8))
    (out / "scan.bin").write_bytes(gzip.compress(blob, 9))
    print("scan.bin", (out / "scan.bin").stat().st_size, "filled", float((sdf < 0).mean()))

    from PIL import Image

    rows = [
        np.concatenate([tis8[:, j, :].T for j in (55, 80, 100, 118)], 1),
        np.concatenate([np.pad(tis8[:, ::-1, k].T, ((0, 0), (0, 0))) for k in (40, 60, 75, 95)], 1),
    ]
    Image.fromarray(np.concatenate(rows, 0)).resize((1408, 600), 1).save(preview)


main(*sys.argv[1:4])
