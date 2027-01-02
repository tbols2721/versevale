"""Verify exact declared precache bytes and the reviewed release-specific growth budget.

No JavaScript execution or network. The baseline is from an independently
verified checked main artifact, not a local rebuild or the expanded gzip size.
"""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import stat

MAX_FILES = 8192
MAX_ENTRY = 32 * 1024 * 1024
MAX_TOTAL = 256 * 1024 * 1024
MAX_DECODED = 16 * 1024 * 1024
MAX_WORKER = 2 * 1024 * 1024
LIMIT = 1048576
# One reviewed release-specific full-corpus intake; all other versions retain the default.
def release_limit(version):
    return 4194304 if type(version) is int and version == 1060 else LIMIT
SHA = re.compile(r"[a-f0-9]{64}")
COMMIT = re.compile(r"[a-f0-9]{40}")
REVISION = re.compile(r"[a-f0-9]{16}")
REQUIRED = {".nojekyll", "sw.js", "release.json", "whats-new.json", "index.html"}


def need(condition, reason):
    if not condition:
        raise ValueError(reason)


def strict_pairs(pairs):
    output = {}
    for key, value in pairs:
        need(key not in output, "Duplicate JSON key")
        output[key] = value
    return output


DECODER = json.JSONDecoder(object_pairs_hook=strict_pairs)


def exact_keys(value, keys):
    return type(value) is dict and set(value) == set(keys)


def hex_string(pattern, value):
    return type(value) is str and pattern.fullmatch(value) is not None


def integer(value, minimum, maximum):
    return type(value) is int and minimum <= value <= maximum


def load_json(path, max_bytes):
    return DECODER.decode(read_regular(path, max_bytes).decode("utf-8"))


def read_regular(path, max_bytes):
    info = path.lstat()
    need(stat.S_ISREG(info.st_mode) and 0 <= info.st_size <= max_bytes,
         "Nonregular or oversized artifact file")
    with path.open("rb") as source:
        data = source.read(max_bytes + 1)
    need(len(data) == info.st_size <= max_bytes, "Artifact size changed")
    return data


def parse_worker(worker):
    line, separator, body = worker.partition(b"\n")
    need(separator and body, "Missing complete worker declaration")
    line = line.decode("ascii")
    start = re.match(r'const revision="([a-f0-9]{16})", files=', line)
    need(start is not None, "Missing exact worker revision and inventory")
    files, end = DECODER.raw_decode(line, start.end())
    marker = ", integrity="
    need(line[end:end + len(marker)] == marker, "Missing integrity declaration")
    integrity, end = DECODER.raw_decode(line, end + len(marker))
    need(end == len(line), "Trailing manifest content")
    need(type(files) is list and 0 < len(files) <= MAX_FILES
         and all(type(path) is str for path in files), "Invalid inventory")
    need(files == sorted(set(files)) and exact_keys(integrity, files),
         "Duplicate or mismatched inventory")
    for path in files:
        posix = PurePosixPath(path)
        need(re.fullmatch(r"[A-Za-z0-9._/-]+", path) is not None
             and bool(posix.parts) and not posix.is_absolute()
             and str(posix) == path and all(p not in (".", "..") for p in posix.parts),
             "Invalid precache path")
    return start.group(1), files, integrity, body


def check_variant(entry, blob, path):
    need(exact_keys(entry, ("bytes", "sha256"))
         and integer(entry["bytes"], 0, MAX_ENTRY)
         and entry["bytes"] == len(blob)
         and hex_string(SHA, entry["sha256"])
         and entry["sha256"] == hashlib.sha256(blob).hexdigest(),
         "Precache integrity mismatch: " + path)


def measure(root):
    root = Path(root)
    need(root.is_dir() and not root.is_symlink(), "Expected regular artifact directory")
    revision, files, integrity, body = parse_worker(read_regular(root / "sw.js", MAX_WORKER))
    actual, total = set(), 0
    for path in root.rglob("*"):
        info = path.lstat()
        if stat.S_ISDIR(info.st_mode):
            continue
        need(stat.S_ISREG(info.st_mode), "Nonregular artifact member")
        actual.add(path.relative_to(root).as_posix())
        need(len(actual) <= MAX_FILES + 2, "Too many artifact members")
    need(REQUIRED <= actual and set(files) == actual - {".nojekyll", "sw.js"},
         "Declared precache assets differ from complete artifact")
    digest = hashlib.sha256()
    for path in files:
        data = read_regular(root / path, MAX_ENTRY)
        total += len(data)
        need(total <= MAX_TOTAL, "Precache exceeds artifact safety bound")
        digest.update(path.encode("utf-8"))
        digest.update(data)
        variants = integrity[path]
        gz = path.endswith(".gz")
        need(type(variants) is list and len(variants) == (2 if gz else 1),
             "Unexpected integrity representation")
        check_variant(variants[0], data, path)
        if gz:
            with gzip.GzipFile(fileobj=io.BytesIO(data)) as source:
                decoded = source.read(MAX_DECODED + 1)
            need(len(decoded) <= MAX_DECODED, "Gzip expansion exceeds bound")
            check_variant(variants[1], decoded, path)
    digest.update(body)
    need(digest.hexdigest()[:16] == revision, "Worker content revision mismatch")
    marker = load_json(root / "release.json", 1024)
    need(exact_keys(marker, ("name", "source")) and marker["name"] == "Mappa Verbi"
         and hex_string(COMMIT, marker["source"]), "Invalid exact release marker")
    return {"source": marker["source"], "workerRevision": revision,
            "precacheFiles": len(files), "precacheBytes": total}


def validate_config(config):
    need(exact_keys(config, ("schema", "candidateVersionCode", "maximumIncreaseBytes", "baseline"))
         and type(config["schema"]) is int and config["schema"] == 1
         and type(config["maximumIncreaseBytes"]) is int and config["maximumIncreaseBytes"] == release_limit(config["candidateVersionCode"]),
         "Invalid precache budget policy")
    baseline = config["baseline"]
    need(exact_keys(baseline, ("versionCode", "source", "checkedRunId", "artifactId",
                               "artifactSha256", "workerRevision", "precacheFiles", "precacheBytes"))
         and integer(baseline["versionCode"], 1001, 2100000000)
         and integer(config["candidateVersionCode"], 1001, 2100000000)
         and config["candidateVersionCode"] == baseline["versionCode"] + 1
         and hex_string(COMMIT, baseline["source"])
         and integer(baseline["checkedRunId"], 1, 2**63 - 1)
         and integer(baseline["artifactId"], 1, 2**63 - 1)
         and hex_string(SHA, baseline["artifactSha256"])
         and hex_string(REVISION, baseline["workerRevision"])
         and integer(baseline["precacheFiles"], 1, MAX_FILES)
         and integer(baseline["precacheBytes"], 1, MAX_TOTAL), "Invalid exact prior artifact pin")
    return baseline


def verify(root, source, predecessor, config):
    baseline = validate_config(config)
    need(hex_string(COMMIT, predecessor) and predecessor == baseline["source"],
         "Checked predecessor does not match the pinned prior artifact")
    need(hex_string(COMMIT, source) and source != baseline["source"], "Invalid candidate source")
    measured = measure(root)
    need(measured["source"] == source, "Candidate marker does not match exact checked SHA")
    changelog = load_json(Path(root) / "whats-new.json", MAX_ENTRY)
    version = config["candidateVersionCode"]
    need(type(changelog) is dict and changelog.get("mode") == "release"
         and changelog.get("source") == source and type(changelog.get("versionCode")) is int
         and changelog["versionCode"] == version
         and changelog.get("versionName") == "1.0." + str(version)
         and type(changelog.get("current")) is dict
         and type(changelog["current"].get("versionCode")) is int
         and changelog["current"]["versionCode"] == version,
         "Artifact is not the exact release-mode candidate version")
    delta = measured["precacheBytes"] - baseline["precacheBytes"]
    limit = release_limit(version)
    report = {**measured, "versionCode": version, "baseline": baseline,
              "increaseBytes": delta, "maximumIncreaseBytes": limit,
              "headroomBytes": limit - delta}
    # Emit the actual measured values even on a size failure.
    print(json.dumps(report, sort_keys=True), flush=True)
    need(delta <= limit, "Precache growth exceeds reviewed release-specific budget")
    return report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("--source")
    parser.add_argument("--base", help="Exact checked first-parent predecessor SHA")
    parser.add_argument("--measure-only", action="store_true",
                        help="Read-only diagnostic measurement; not an acceptance gate")
    args = parser.parse_args()
    if args.measure_only:
        need(args.source is None and args.base is None, "Measurement is not acceptance")
        print(json.dumps(measure(args.root), sort_keys=True))
    else:
        config = load_json(Path(__file__).resolve().parents[2] / "release/precache-budget.json", 16384)
        verify(args.root, args.source, args.base, config)


if __name__ == "__main__":
    main()
