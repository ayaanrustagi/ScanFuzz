"""Run the installed command seven times: three runs must pass, four must fail.

A test that cannot fail proves nothing, so each kind of damage gets its own case.
"""

import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import pydicom

from scanfuzz.check import swap_first_two_sources

COMMAND = Path(sys.executable).with_name("scanfuzz")


class ScanFuzzTest(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name) / "returned"
        self.seg = self.folder / "seg.dcm"

    def scanfuzz(self, *args, passes=True):
        """Run the command, then check that its exit code and JSON agree."""
        run = subprocess.run([COMMAND, *args], capture_output=True, text=True, check=False)
        self.assertEqual(run.returncode, 0 if passes else 1, run.stdout + run.stderr)
        report = json.loads(run.stdout)
        self.assertIs(report["passed"], passes)
        return report

    def make_files(self):
        return self.scanfuzz("fixtures", self.folder)

    def verify_error(self):
        return self.scanfuzz("verify", self.folder, passes=False)["error"]

    def test_demo_passes(self):
        self.scanfuzz("demo")

    def test_fixtures_makes_four_files(self):
        self.make_files()
        self.assertEqual(len(list(self.folder.glob("*.dcm"))), 4)

    def test_untouched_files_pass(self):
        self.make_files()
        self.scanfuzz("verify", self.folder)

    def test_existing_folder_is_not_overwritten(self):
        self.make_files()
        self.seg.write_bytes(b"mine")
        self.scanfuzz("fixtures", self.folder, passes=False)
        self.assertEqual(self.seg.read_bytes(), b"mine")

    def test_swapped_links_fail(self):
        self.make_files()
        seg = pydicom.dcmread(self.seg)
        swap_first_two_sources(seg)
        seg.save_as(self.seg)
        self.assertEqual(self.verify_error(), "frame source mismatch")

    def test_one_changed_pixel_fails(self):
        self.make_files()
        seg = pydicom.dcmread(self.seg)
        seg.PixelData = bytes([seg.PixelData[0] ^ 1]) + seg.PixelData[1:]
        seg.save_as(self.seg)
        self.assertEqual(self.verify_error(), "SEG pixel mismatch")

    def test_missing_file_fails(self):
        self.make_files()
        self.seg.unlink()
        self.assertIn("exactly four", self.verify_error())


if __name__ == "__main__":
    unittest.main()
