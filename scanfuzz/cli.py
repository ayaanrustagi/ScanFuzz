"""Check that segmentation masks still point to the right CT slice after storage."""

import argparse
import json
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory

import pydicom

from .check import CASE, Mismatch, compare, load_case, require, round_trip


class ExportFolder:
    """Lets compare() read four exported files as if they came from an archive."""

    def __init__(self, folder):
        paths = list(folder.glob("*.dcm"))
        require(len(paths) == 4, "Expected exactly four .dcm files in the export directory")
        self.files = {d.SOPInstanceUID: d for d in map(pydicom.dcmread, paths)}
        require(len(self.files) == 4, "Duplicate instance UID")

    def retrieve_instance(self, study, series, uid):
        require(uid in self.files, f"Missing expected instance {uid}")
        return self.files[uid]


def demo():
    """Pass a clean round trip twice, and prove that swapped links are caught."""
    # Imported here because the other commands don't need the DICOMweb client.
    from dicomweb_client.api import DICOMfileClient

    from .loopback import loopback_archive

    with loopback_archive() as client:
        round_trip(client)
    with TemporaryDirectory() as folder:
        round_trip(DICOMfileClient(Path(folder).as_uri()))
    with loopback_archive(swap_sources=True) as client:
        try:
            round_trip(client)
        except Mismatch as mismatch:
            require(str(mismatch) == "frame source mismatch", f"wrong failure: {mismatch}")
        else:
            raise Mismatch("swapped references were not detected")
    return "Loopback and disk checks passed. Swapped references detected."


def fixtures(folder):
    copytree(CASE, folder)
    return "Copied four synthetic DICOM files"


def verify(folder):
    compare(ExportFolder(folder), load_case())
    return "Matched identifiers, decoded pixels and three source references"


def parse_arguments():
    parser = argparse.ArgumentParser(prog="scanfuzz", description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("demo", help="run the check on this computer, with no archive needed")
    make = commands.add_parser("fixtures", help="copy the four synthetic files to a new folder")
    make.add_argument("folder", type=Path)
    read = commands.add_parser("verify", help="compare four exported files with the originals")
    read.add_argument("folder", type=Path)
    return parser.parse_args()


def main():
    """Print one line of JSON. Return 0 for a match and 1 for anything else."""
    args = parse_arguments()
    actions = {
        "demo": demo,
        "fixtures": lambda: fixtures(args.folder),
        "verify": lambda: verify(args.folder),
    }
    try:
        result = {"action": args.action, "passed": True, "detail": actions[args.action]()}
    except Exception as error:  # noqa: BLE001 - scripts need JSON for every kind of failure
        result = {"action": args.action, "passed": False, "error": str(error)}
    print(json.dumps(result))
    return 0 if result["passed"] else 1
