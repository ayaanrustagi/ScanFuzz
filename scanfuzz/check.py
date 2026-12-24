"""Synthetic CT/SEG comparison for a fresh local test archive."""
from pathlib import Path
from time import sleep
import numpy as np
import pydicom as dicom

def source(frame):
    return frame.DerivationImageSequence[0].SourceImageSequence[0]

def mapping(seg):
    return [source(f).ReferencedSOPInstanceUID for f in seg.PerFrameFunctionalGroupsSequence]

def require(ok, reason):
    if not ok:
        raise AssertionError(reason)

def fixtures():
    files = sorted((Path(__file__).parent/'cases/odd-multi-frame').glob('*.dcm'))
    data = [dicom.dcmread(p) for p in files]
    require(len(data)==4 and [d.Modality for d in data]==['CT']*3+['SEG'], 'fixture incomplete')
    study = data[0].StudyInstanceUID
    ids = {d.SOPInstanceUID for d in data}
    require(set(mapping(data[-1])) == ids-{data[-1].SOPInstanceUID}, 'fixture references')
    return data

def run(client):
    data = fixtures()
    study = data[0].StudyInstanceUID
    ids = {d.SOPInstanceUID for d in data}
    receipt = client.store_instances(data)
    require(not getattr(receipt,'FailedSOPSequence',[]), 'STOW failed')
    require({r.ReferencedSOPInstanceUID for r in receipt.ReferencedSOPSequence}==ids,'STOW receipt')
    for series in sorted({d.SeriesInstanceUID for d in data}):
        expected = {d.SOPInstanceUID for d in data if d.SeriesInstanceUID==series}
        for attempt in range(20):
            found = client.search_for_instances(study_instance_uid=study, series_instance_uid=series)
            if {x['00080018']['Value'][0] for x in found}==expected and len(found)==len(expected):
                break
            sleep(.25)
        else:
            raise AssertionError('QIDO series membership')
    compare(client, data)

def compare(client, data):
    study = data[0].StudyInstanceUID
    for d in data:
        out = client.retrieve_instance(study,d.SeriesInstanceUID,d.SOPInstanceUID)
        for key in ('StudyInstanceUID','SeriesInstanceUID','SOPInstanceUID','SOPClassUID'):
            require(getattr(out,key)==getattr(d,key),key)
        np.testing.assert_array_equal(out.pixel_array,d.pixel_array)
        if d.Modality=='SEG':
            require(mapping(out)==mapping(d),'frame source mismatch')
