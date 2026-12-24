from tempfile import TemporaryDirectory
from pathlib import Path
from dicomweb_client.api import DICOMfileClient
from .check import run

if __name__ == '__main__':
    with TemporaryDirectory() as folder:
        run(DICOMfileClient(Path(folder).as_uri()))
