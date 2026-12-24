import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import sys
import pydicom

with TemporaryDirectory() as tmp:
    def check(*args, success=True):
        result = subprocess.run([str(Path(sys.executable).with_name("scanfuzz")), *args],
                                cwd=tmp, capture_output=True, text=True)
        print(result.stdout[:160], result.stderr[:200],flush=True)
        assert result.returncode == (0 if success else 1)
        assert json.loads(result.stdout)['passed'] is success
    check('demo')
    check('fixtures','out')
    check('verify','out')
    seg = Path(tmp)/'out/seg.dcm'
    original = seg.read_bytes()
    ds = pydicom.dcmread(seg)
    a,b = [f.DerivationImageSequence[0].SourceImageSequence[0] for f in ds.PerFrameFunctionalGroupsSequence[:2]]
    a.ReferencedSOPInstanceUID,b.ReferencedSOPInstanceUID = b.ReferencedSOPInstanceUID,a.ReferencedSOPInstanceUID
    ds.save_as(seg)
    edited = seg.read_bytes()
    check('fixtures','out',success=False)
    assert seg.read_bytes()==edited
    check('verify','out',success=False)
    seg.write_bytes(original)
    ds = pydicom.dcmread(seg)
    ds.PixelData = bytes([ds.PixelData[0]^1])+ds.PixelData[1:]
    ds.save_as(seg)
    check('verify','out',success=False)
    seg.unlink()
    check('verify','out',success=False)
