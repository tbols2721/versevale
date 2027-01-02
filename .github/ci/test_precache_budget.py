import gzip
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from precache_budget import measure, verify, validate_config, LIMIT, release_limit

SOURCE = "b" * 40
BASE = "a" * 40


class PrecacheBudgetTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.config = {
            "schema": 1, "candidateVersionCode": 1059, "maximumIncreaseBytes": LIMIT,
            "baseline": {
                "versionCode": 1058, "source": BASE, "checkedRunId": 12, "artifactId": 34,
                "artifactSha256": "c" * 64, "workerRevision": "d" * 16,
                "precacheFiles": 5, "precacheBytes": 1,
            },
        }

    def tearDown(self):
        self.temp.cleanup()

    def fixture(self, size=100):
        (self.root / "assets").mkdir(exist_ok=True)
        blobs = {
            "index.html": b"<main>synthetic</main>",
            "release.json": json.dumps({"name": "Mappa Verbi", "source": SOURCE}).encode(),
            "whats-new.json": json.dumps({
                "mode": "release", "source": SOURCE, "versionCode": 1059,
                "versionName": "1.0.1059", "current": {"versionCode": 1059},
            }).encode(),
            "assets/a.js": b"x" * size,
            "assets/archive.gz": gzip.compress(b"synthetic data", mtime=0),
        }
        for path, data in blobs.items():
            (self.root / path).write_bytes(data)
        (self.root / ".nojekyll").write_bytes(b"")
        return self.rewrite_manifest(blobs)

    def rewrite_manifest(self, blobs=None, mutate=None):
        if blobs is None:
            blobs = {p.relative_to(self.root).as_posix(): p.read_bytes()
                     for p in self.root.rglob("*") if p.is_file() and p.name not in (".nojekyll", "sw.js")}
        files = sorted(blobs)
        digest = hashlib.sha256()
        integrity = {}
        for path in files:
            data = blobs[path]
            digest.update(path.encode())
            digest.update(data)
            variant = lambda b: {"bytes": len(b), "sha256": hashlib.sha256(b).hexdigest()}
            integrity[path] = [variant(data)]
            if path.endswith(".gz"):
                integrity[path].append(variant(gzip.decompress(data)))
        body = b"// fixture worker\n"
        digest.update(body)
        if mutate:
            mutate(files, integrity)
        first = ("const revision=" + json.dumps(digest.hexdigest()[:16])
                 + ", files=" + json.dumps(files) + ", integrity=" + json.dumps(integrity) + "\n")
        (self.root / "sw.js").write_bytes(first.encode() + body)
        return sum(map(len, blobs.values()))

    def test_only_1060_may_use_explicit_corpus_intake_cap(self):
        self.assertEqual(release_limit(1059), LIMIT)
        self.assertEqual(release_limit(1060), 4194304)
        self.assertEqual(release_limit(1061), LIMIT)
        self.config["baseline"]["versionCode"] = 1059
        self.config["candidateVersionCode"] = 1060
        self.config["maximumIncreaseBytes"] = 4194304
        self.assertEqual(validate_config(self.config), self.config["baseline"])
        total = self.fixture(4194304 + 100)
        path = self.root / "whats-new.json"
        data = json.loads(path.read_text())
        data.update(versionCode=1060, versionName="1.0.1060", current={"versionCode":1060})
        path.write_text(json.dumps(data))
        total = self.rewrite_manifest()
        self.config["baseline"]["precacheBytes"] = total - 4194304
        self.assertEqual(verify(self.root, SOURCE, BASE, self.config)["headroomBytes"], 0)
        (self.root / "assets/a.js").write_bytes(b"x" * (4194304 + 101))
        self.rewrite_manifest()
        with self.assertRaisesRegex(ValueError, "exceeds reviewed"):
            verify(self.root, SOURCE, BASE, self.config)
        self.config["candidateVersionCode"] = 1061
        self.config["baseline"]["versionCode"] = 1060
        with self.assertRaises(ValueError):
            validate_config(self.config)

    def test_exact_threshold_and_crossing(self):
        total = self.fixture(LIMIT + 100)
        self.config["baseline"]["precacheBytes"] = total - LIMIT
        result = verify(self.root, SOURCE, BASE, self.config)
        self.assertEqual(result["increaseBytes"], LIMIT)
        self.assertEqual(result["headroomBytes"], 0)
        self.fixture(LIMIT + 101)
        with self.assertRaisesRegex(ValueError, "exceeds reviewed"):
            verify(self.root, SOURCE, BASE, self.config)

    def test_measure_exact_declared_raw_bytes_not_gzip_expansion_or_worker(self):
        total = self.fixture()
        result = measure(self.root)
        self.assertEqual(result["precacheFiles"], 5)
        self.assertEqual(result["precacheBytes"], total)
        self.assertEqual(result["source"], SOURCE)

    def test_missing_unlisted_and_corrupt_assets(self):
        self.fixture()
        (self.root / "assets/a.js").write_bytes(b"y" * 100)
        with self.assertRaisesRegex(ValueError, "integrity mismatch"):
            measure(self.root)
        self.fixture()
        (self.root / "assets/a.js").unlink()
        with self.assertRaisesRegex(ValueError, "complete artifact"):
            measure(self.root)
        self.fixture()
        (self.root / "extra").write_text("not declared")
        with self.assertRaisesRegex(ValueError, "complete artifact"):
            measure(self.root)

    def test_missing_manifest_duplicate_path_and_bad_gzip_variant(self):
        self.fixture()
        (self.root / "sw.js").write_text("not a worker")
        with self.assertRaises(ValueError):
            measure(self.root)
        self.fixture()
        self.rewrite_manifest(mutate=lambda files, _: files.append(files[0]))
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            measure(self.root)
        self.fixture()
        self.rewrite_manifest(mutate=lambda _, table: table["assets/archive.gz"][1].update(bytes=0))
        with self.assertRaisesRegex(ValueError, "integrity mismatch"):
            measure(self.root)

    def test_bad_source_or_development_or_wrong_version_fail(self):
        self.fixture()
        with self.assertRaisesRegex(ValueError, "exact checked SHA"):
            verify(self.root, "e" * 40, BASE, self.config)
        for patch in ({"mode": "development"}, {"versionCode": 1058}, {"source": BASE}):
            self.fixture()
            path = self.root / "whats-new.json"
            data = json.loads(path.read_text())
            data.update(patch)
            path.write_text(json.dumps(data))
            self.rewrite_manifest()
            with self.assertRaisesRegex(ValueError, "release-mode"):
                verify(self.root, SOURCE, BASE, self.config)

    def test_same_version_wrong_or_missing_predecessor_fails(self):
        self.fixture()
        for predecessor in ("e" * 40, None, BASE.upper()):
            with self.assertRaisesRegex(ValueError, "pinned prior artifact"):
                verify(self.root, SOURCE, predecessor, self.config)

    def test_nonregular_and_truncated_worker_fail(self):
        self.fixture()
        (self.root / "link").symlink_to(self.root / "index.html")
        with self.assertRaisesRegex(ValueError, "Nonregular"):
            measure(self.root)
        (self.root / "link").unlink()
        worker = self.root / "sw.js"
        worker.write_bytes(worker.read_bytes() + b"modified")
        with self.assertRaisesRegex(ValueError, "revision mismatch"):
            measure(self.root)

    def test_config_cannot_raise_threshold_or_reuse_old_release(self):
        self.config["maximumIncreaseBytes"] = LIMIT + 1
        with self.assertRaises(ValueError):
            validate_config(self.config)
        self.config["maximumIncreaseBytes"] = LIMIT
        self.config["candidateVersionCode"] = 1058
        with self.assertRaises(ValueError):
            validate_config(self.config)


if __name__ == "__main__":
    unittest.main()
