"""Local interoperability checks for the four bundled objects."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from shutil import copytree
import sys
from .check import dicom, require, run

CASES = Path(__file__).parent / 'cases/odd-multi-frame'

class Export:
    """Read-only adapter. Storage and indexing are outside this comparison."""
    def __init__(self, folder):
        paths = list(folder.glob('*.dcm'))
        require(len(paths)==4, 'Expected exactly four .dcm files in the export directory')
        objects = [dicom.dcmread(p) for p in paths]
        self.by_uid = {d.SOPInstanceUID:d for d in objects}
        require(len(self.by_uid)==4, 'Duplicate instance UID')

    def retrieve_instance(self, study, series, uid):
        require(uid in self.by_uid, 'Missing expected instance '+str(uid))
        return self.by_uid[uid]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action',required=True)
    sub.add_parser('demo',help='Run temporary local archive and swapped-reference tests')
    for cmd,help_text in [('fixtures','Copy synthetic files to a new directory'),
                          ('verify','Check four exported synthetic files offline')]:
        sub.add_parser(cmd,help=help_text).add_argument('folder',type=Path)
    args = parser.parse_args()
    try:
        if args.action=='fixtures':
            copytree(CASES,args.folder)
            detail = 'Copied four synthetic DICOM files'
        elif args.action=='verify':
            from .check import compare, fixtures
            compare(Export(args.folder), fixtures())
            detail = 'Matched identifiers, decoded pixels and three source references'
        else:
            from .test_local import TestArchive
            from dicomweb_client.api import DICOMfileClient
            TestArchive('test_roundtrip').test_roundtrip()
            TestArchive('test_wrong_slice').test_wrong_slice()
            with TemporaryDirectory() as tmp:
                run(DICOMfileClient(Path(tmp).as_uri()))
            detail = 'Loopback and disk checks passed. Swapped references detected.'
    except Exception as exc:
        print(json.dumps(dict(action=args.action,passed=False,error=str(exc))))
        return 1
    print(json.dumps(dict(action=args.action,passed=True,detail=detail)))
    return 0
