"""A temporary DICOMweb archive on 127.0.0.1, used by the demo and the tests.

It keeps files in memory and answers only the three requests ScanFuzz makes:
store (STOW-RS), search (QIDO-RS) and retrieve (WADO-RS). It is not a general
DICOMweb server.
"""

import io
import json
from contextlib import contextmanager
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from urllib.parse import urlsplit

import pydicom
import requests
from dicomweb_client.api import DICOMwebClient

from .check import SOP_INSTANCE_UID_TAG, swap_first_two_sources

DICOM_JSON = "application/dicom+json"


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        """Keep request lines out of the command's JSON output."""

    def respond(self, content_type, payload):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        """Store every file in a multipart request and return a receipt."""
        if self.path != "/studies":
            return self.send_error(404)
        body = self.rfile.read(int(self.headers["Content-Length"]))
        message = b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + body
        receipt = pydicom.Dataset()
        receipt.ReferencedSOPSequence = []
        for part in BytesParser(policy=default).parsebytes(message).iter_parts():
            stored = pydicom.dcmread(io.BytesIO(part.get_payload(decode=True)))
            key = (stored.StudyInstanceUID, stored.SeriesInstanceUID, stored.SOPInstanceUID)
            self.server.files[key] = stored
            item = pydicom.Dataset()
            item.ReferencedSOPClassUID = stored.SOPClassUID
            item.ReferencedSOPInstanceUID = stored.SOPInstanceUID
            receipt.ReferencedSOPSequence.append(item)
        self.respond(DICOM_JSON, receipt.to_json().encode())

    def do_GET(self):
        """Answer studies/<uid>/series/<uid>/instances, with or without /<uid>."""
        parts = urlsplit(self.path).path.strip("/").split("/")
        if len(parts) not in (5, 6) or parts[::2] != ["studies", "series", "instances"]:
            return self.send_error(404)
        if len(parts) == 5:
            return self.search(study=parts[1], series=parts[3])
        return self.retrieve(tuple(parts[1::2]))

    def search(self, study, series):
        rows = [
            {SOP_INSTANCE_UID_TAG: {"vr": "UI", "Value": [uid]}}
            for stored_study, stored_series, uid in self.server.files
            if (stored_study, stored_series) == (study, series)
        ]
        self.respond(DICOM_JSON, json.dumps(rows).encode())

    def retrieve(self, key):
        if key not in self.server.files:
            return self.send_error(404)
        stored = self.server.files[key]
        if self.server.swap_sources and stored.Modality == "SEG":
            swap_first_two_sources(stored)
        buffer = io.BytesIO()
        stored.save_as(buffer, enforce_file_format=True)
        self.respond(
            'multipart/related; type="application/dicom"; boundary=scanfuzz',
            b"--scanfuzz\r\nContent-Type: application/dicom\r\n\r\n"
            + buffer.getvalue()
            + b"\r\n--scanfuzz--\r\n",
        )


@contextmanager
def loopback_archive(swap_sources=False):
    """Yield a client for a fresh archive, which can swap two links on purpose."""
    with HTTPServer(("127.0.0.1", 0), Handler) as server, requests.Session() as session:
        server.files = {}
        server.swap_sources = swap_sources
        session.trust_env = False  # Ignore proxy settings, so nothing leaves this computer.
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            address = f"http://127.0.0.1:{server.server_port}"
            yield DICOMwebClient(address, session=session, timeout=5)
        finally:
            server.shutdown()
            thread.join()
