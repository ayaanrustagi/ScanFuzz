"""Compare a CT series and its segmentation before and after storage.

A DICOM segmentation (SEG) is one file that holds a stack of mask frames. Each
frame names the CT slice it was drawn on through this chain of attributes:

    PerFrameFunctionalGroupsSequence
      DerivationImageSequence
        SourceImageSequence
          ReferencedSOPInstanceUID

If an archive changes that UID, every pixel can still be correct while a mask
points to the wrong slice. This module compares the UIDs as well as the pixels.
"""

from pathlib import Path
from time import sleep

import numpy as np
import pydicom

CASE = Path(__file__).parent / "cases" / "odd-multi-frame"
IDENTIFIERS = ("StudyInstanceUID", "SeriesInstanceUID", "SOPInstanceUID", "SOPClassUID")
SOP_INSTANCE_UID_TAG = "00080018"
SEARCH_ATTEMPTS = 20
SEARCH_WAIT_SECONDS = 0.25


class Mismatch(AssertionError):
    """The returned files differ from the originals."""


def require(condition, reason):
    """Raise Mismatch with a readable reason unless the condition holds."""
    if not condition:
        raise Mismatch(reason)


def source_reference(frame):
    """Return the item that names the CT slice a mask frame was drawn on."""
    return frame.DerivationImageSequence[0].SourceImageSequence[0]


def source_uids(seg):
    """Return the CT slice UID of every mask frame, in stored order."""
    return [
        source_reference(frame).ReferencedSOPInstanceUID
        for frame in seg.PerFrameFunctionalGroupsSequence
    ]


def swap_first_two_sources(seg):
    """Trade the slice links of the first two frames. No pixel changes."""
    first, second = (source_reference(f) for f in seg.PerFrameFunctionalGroupsSequence[:2])
    first.ReferencedSOPInstanceUID, second.ReferencedSOPInstanceUID = (
        second.ReferencedSOPInstanceUID,
        first.ReferencedSOPInstanceUID,
    )


def load_case():
    """Read the bundled files: three CT slices, then the segmentation."""
    case = [pydicom.dcmread(path) for path in sorted(CASE.glob("*.dcm"))]
    require([d.Modality for d in case] == ["CT", "CT", "CT", "SEG"], "fixture incomplete")
    *slices, seg = case
    require(set(source_uids(seg)) == {s.SOPInstanceUID for s in slices}, "fixture references")
    return case


def compare(client, case):
    """Retrieve every file and compare identifiers, pixels and slice links."""
    for original in case:
        returned = client.retrieve_instance(
            original.StudyInstanceUID, original.SeriesInstanceUID, original.SOPInstanceUID
        )
        for name in IDENTIFIERS:
            require(getattr(returned, name) == getattr(original, name), f"{name} mismatch")
        require(
            np.array_equal(returned.pixel_array, original.pixel_array),
            f"{original.Modality} pixel mismatch",
        )
        if original.Modality == "SEG":
            require(source_uids(returned) == source_uids(original), "frame source mismatch")


def round_trip(client):
    """Store the case, wait until it can be searched, then compare what returns."""
    case = load_case()
    receipt = client.store_instances(case)
    stored = {item.ReferencedSOPInstanceUID for item in receipt.ReferencedSOPSequence}
    require(not getattr(receipt, "FailedSOPSequence", []), "archive refused a file")
    require(stored == {d.SOPInstanceUID for d in case}, "archive receipt is incomplete")
    for series in sorted({d.SeriesInstanceUID for d in case}):
        wait_for_series(client, series, [d for d in case if d.SeriesInstanceUID == series])
    compare(client, case)


def wait_for_series(client, series, members):
    """Poll the archive's search until it lists exactly these files."""
    expected = sorted(d.SOPInstanceUID for d in members)
    for _ in range(SEARCH_ATTEMPTS):
        found = client.search_for_instances(
            study_instance_uid=members[0].StudyInstanceUID, series_instance_uid=series
        )
        if sorted(item[SOP_INSTANCE_UID_TAG]["Value"][0] for item in found) == expected:
            return
        sleep(SEARCH_WAIT_SECONDS)
    raise Mismatch("search does not list the stored files")
