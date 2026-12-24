"""Loopback HTTP double implementing only the requests in this test."""
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from urllib.parse import urlsplit
import io
import json
import unittest
import requests
from dicomweb_client.api import DICOMwebClient
from .check import dicom, run, source

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def respond(self, mime, payload):
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        if self.path != '/studies':
            return self.send_error(404)
        raw = self.rfile.read(int(self.headers['Content-Length']))
        envelope = b'Content-Type: '+self.headers['Content-Type'].encode()+b'\r\n\r\n'+raw
        receipt = dicom.Dataset()
        receipt.ReferencedSOPSequence = []
        for part in BytesParser(policy=default).parsebytes(envelope).iter_parts():
            d = dicom.dcmread(io.BytesIO(part.get_payload(decode=True)))
            self.server.items[d.StudyInstanceUID,d.SeriesInstanceUID,d.SOPInstanceUID] = d
            ref = dicom.Dataset()
            ref.ReferencedSOPInstanceUID = d.SOPInstanceUID
            ref.ReferencedSOPClassUID = d.SOPClassUID
            receipt.ReferencedSOPSequence.append(ref)
        self.respond('application/dicom+json',receipt.to_json().encode())

    def do_GET(self):
        parts = urlsplit(self.path).path.strip('/').split('/')
        if len(parts) not in (5,6) or parts[::2]!=['studies','series','instances']:
            return self.send_error(404)
        if len(parts)==5:
            rows = [{'00080018':{'vr':'UI','Value':[uid]}} for st,se,uid in self.server.items
                    if (st,se)==(parts[1],parts[3])]
            return self.respond('application/dicom+json',json.dumps(rows).encode())
        d = self.server.items[parts[1],parts[3],parts[5]]
        if self.server.swap and d.Modality=='SEG':
            a,b = map(source,d.PerFrameFunctionalGroupsSequence[:2])
            a.ReferencedSOPInstanceUID,b.ReferencedSOPInstanceUID = b.ReferencedSOPInstanceUID,a.ReferencedSOPInstanceUID
        buf = io.BytesIO()
        d.save_as(buf,enforce_file_format=True)
        self.respond('multipart/related; type="application/dicom"; boundary=fixture',
                     b'--fixture\r\nContent-Type: application/dicom\r\n\r\n'+buf.getvalue()+b'\r\n--fixture--\r\n')

class TestArchive(unittest.TestCase):
    def exercise(self,swap):
        with HTTPServer(('127.0.0.1',0),Handler) as server, requests.Session() as session:
            session.trust_env = False
            server.items = {}
            server.swap = swap
            thread = Thread(target=server.serve_forever)
            thread.start()
            try:
                run(DICOMwebClient(f'http://127.0.0.1:{server.server_port}',session=session,timeout=5))
            finally:
                server.shutdown()
                thread.join()

    def test_roundtrip(self):
        self.exercise(False)

    def test_wrong_slice(self):
        with self.assertRaisesRegex(AssertionError,'frame source mismatch'):
            self.exercise(True)

if __name__=='__main__':
    unittest.main(verbosity=2)
