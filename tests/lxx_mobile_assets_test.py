"""Negative controls for the exact native Brenton packaging receipt."""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "verify_lxx_mobile_assets",
    Path(__file__).resolve().parents[1] / "scripts" / "verify-lxx-mobile-assets.py",
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class NativeAssetReceipt(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.original = self.root / "original"
        self.public = self.root / "native"
        self.source = "a" * 40
        for directory in (self.original, self.public):
            (directory / "text").mkdir(parents=True)
        (self.public / "release.json").write_text(json.dumps({"source": self.source}))
        for i in range(104):
            data = str(i).encode()
            (self.original / "text" / f"lxx-{i}.gz").write_bytes(data)
            (self.public / "text" / f"lxx-{i}.bin").write_bytes(data)

    def verify(self):
        module.verify(self.public, self.source, self.original)

    def test_exact(self):
        self.verify()

    def test_wrong_marker(self):
        (self.public / "release.json").write_text(json.dumps({"source": "b" * 40}))
        with self.assertRaisesRegex(ValueError, "marker"):
            self.verify()

    def test_missing_and_extra(self):
        (self.public / "text" / "lxx-0.bin").unlink()
        (self.public / "text" / "lxx-other.bin").write_bytes(b"0")
        with self.assertRaisesRegex(ValueError, "inventory"):
            self.verify()

    def test_wrong_content_same_size(self):
        (self.public / "text" / "lxx-0.bin").write_bytes(b"9")
        with self.assertRaisesRegex(ValueError, "digest"):
            self.verify()

    def test_wrong_size(self):
        (self.public / "text" / "lxx-0.bin").write_bytes(b"99")
        with self.assertRaisesRegex(ValueError, "size"):
            self.verify()

    def test_unadapted_gzip(self):
        (self.public / "text" / "lxx-extra.gz").write_bytes(b"0")
        with self.assertRaisesRegex(ValueError, "Unadapted"):
            self.verify()


if __name__ == "__main__":
    unittest.main()
