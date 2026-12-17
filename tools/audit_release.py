"""Validate the archive radio pack using the shipped Ogg streams as fixtures."""
import hashlib
import json
from functools import lru_cache
from build import ROOT, chapter_registry

CHAPTERS = chapter_registry()
RADIO_CHAPTERS = [c for c in CHAPTERS if c.get("radio")]
CHAPTER_IDS = {c["number"]: tuple(c["radio"]["ids"]) for c in RADIO_CHAPTERS}
# S15: a caption-only line (chapter 15's narrator T-07, subtitles only by the brief) has no recording: the banks hold
# the voiced lines, radio.json keeps every line.
VOICED_IDS = {c["number"]: tuple(i for i in c["radio"]["ids"] if i not in c["radio"].get("captionOnly", ())) for c in RADIO_CHAPTERS}
RADIO_BANKS = tuple(sum((VOICED_IDS[c["number"]] for c in RADIO_CHAPTERS if c["radio"]["bank"] == bank), ())
                    for bank in sorted({c["radio"]["bank"] for c in RADIO_CHAPTERS}))
ACT1_IDS = RADIO_BANKS[0]

def sha(data):
    return hashlib.sha256(data).hexdigest()


@lru_cache(maxsize=1)
def archived_takes():
    folder = ROOT / 'assets/audio/radio'
    index = json.loads((folder/'index.json').read_text('utf8'))
    banks = {}
    takes = {}
    for ident in ACT1_IDS:
        key = 'raven-'+ident
        if key not in index['takes']:
            continue
        i, offset, length, _ = index['takes'][key]
        if i not in banks:
            bank = index['banks'][i]
            banks[i] = (folder/bank['file']).read_bytes()
            assert sha(banks[i]) == bank['sha256']
        takes[ident] = banks[i][offset:offset+length]
    return takes


def ogg_seconds(data):
    """Measure the final PCM position in a single Vorbis or Opus logical stream."""
    offset = 0
    samples = 0
    while offset < len(data):
        assert data[offset:offset+4] == b"OggS" and offset+27 <= len(data)
        segments = data[offset+26]
        header = offset+27+segments
        end = header+sum(data[offset+27:header])
        assert end <= len(data)
        if offset == 0:
            if data[header:header+7] == b"\x01vorbis":
                rate = int.from_bytes(data[header+12:header+16], "little")
                skip = 0
            elif data[header:header+8] == b"OpusHead":
                rate = 48000
                skip = int.from_bytes(data[header+10:header+12], "little")
            else:
                raise ValueError("Unsupported Ogg radio codec")
        granule = int.from_bytes(data[offset+6:offset+14], "little", signed=True)
        if granule >= 0:
            samples = granule
        offset = end
    assert samples > skip and rate > 0
    return round((samples-skip)/rate, 6)


def audit_act1(index, read_asset, source, allow_missing=False):
    return audit_raven_radio(index, read_asset, source, allow_missing, (ACT1_IDS,))


def audit_raven_radio(index, read_asset, source, allow_missing=False, acts=RADIO_BANKS):
    banks = [(i, b) for i, b in enumerate(index["banks"]) if b["file"].startswith("raven-")]
    for i, bank in enumerate(banks, 1):
        assert bank[1]["file"] == f"raven-act{i}.bin"
    assert banks and len(banks) <= len(acts)

    takes = {k.removeprefix("raven-"): v for k, v in index["takes"].items() if k.startswith("raven-")}
    assert set(takes) <= set().union(*acts)
    missing = []
    for act, ids in enumerate(acts):
        ordinal, bank = banks[act] if act < len(banks) else (-1, None)
        blob = read_asset("assets/audio/radio/" + bank["file"]) if bank else b""
        if bank:
            assert len(blob) == bank["bytes"] and sha(blob) == bank["sha256"]
        spans = []
        for ident in ids:
            if ident not in takes:
                missing.append(ident)
                continue
            bank_id, start, size, seconds = takes[ident]
            assert bank_id == ordinal and type(start) is int and type(size) is int
            assert start >= 0 and size > 0 and start + size <= len(blob)
            data = blob[start:start+size]
            assert data.startswith(b"OggS") and data == source(ident).read_bytes(), ident
            assert seconds == ogg_seconds(data), ident
            spans.append((start, size))
        offset = 0
        for start, size in sorted(spans):
            assert start == offset
            offset += size
        assert offset == len(blob)
    if missing:
        print("Warning: missing voice:" if allow_missing else "Missing voice:", ", ".join(missing), flush=True)
        assert allow_missing, "missing radio recordings"
    return missing

