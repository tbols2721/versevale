#!/usr/bin/env python3
"""Verify exact stored Brenton payloads in a newly built native public directory."""
import hashlib
import json
import re
import sys
from pathlib import Path


def verify(public: Path, source: str, original: Path) -> None:
    if not re.fullmatch(r"[0-9a-f]{40}", source):
        raise ValueError("Expected an exact source SHA")
    if json.loads((public / "release.json").read_bytes())["source"] != source:
        raise ValueError("Native source marker mismatch")
    reference = {p.stem: p for p in (original / "text").glob("lxx-*.gz")}
    packaged = {p.stem: p for p in (public / "text").glob("lxx-*.bin")}
    if len(reference) != 104 or reference.keys() != packaged.keys():
        raise ValueError("Native Brenton book inventory mismatch")
    if list((public / "text").glob("lxx-*.gz")):
        raise ValueError("Unadapted native gzip transport")
    for key, path in reference.items():
        candidate = packaged[key]
        if path.is_symlink() or candidate.is_symlink() or not path.is_file() or not candidate.is_file():
            raise ValueError("Nonregular Brenton payload")
        if path.stat().st_size != candidate.stat().st_size:
            raise ValueError("Native Brenton size mismatch: " + key)
        if hashlib.sha256(path.read_bytes()).digest() != hashlib.sha256(candidate.read_bytes()).digest():
            raise ValueError("Native Brenton digest mismatch: " + key)
    print("Native source marker and all 104 Brenton .bin payloads match exact tracked gzip bytes")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: verify-lxx-mobile-assets.py NATIVE_PUBLIC EXACT_SOURCE_SHA")
    verify(Path(sys.argv[1]), sys.argv[2], Path(__file__).resolve().parents[1] / "public")
