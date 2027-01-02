# Offline source-native Brenton reader

## Edition identity and scope

This reader uses the exact source-only intake commit 5861889488ccb6c7402b8968e8027835e5dffb88 and the actual 1879 printed Isaiah boundary clarification 8532752633f2226fca4cfa024f3ce152707bb6fb. The [source lock](source-lock.json) pins the complete public-domain eBible USFX archives and their selected XML/rights/metadata bytes. The publishers currently identify [Ancient Greek, revision 2026-12-19](https://ebible.org/grcbrent/copyright.htm) and [English Brenton, revision 2026-12-02](https://ebible.org/eng-Brenton/copyright.htm) as public domain; the English is the historical 1851 translation. The [IOSCS bibliography](https://ccat.sas.upenn.edu/ioscs/brenton/) distinguishes its historical English, 1851 and later diglot printings. This is a digital-witness reader, not a reconstructed modern critical edition or complete print collation. No modern LXX2012, NETS or Swete edition is substituted. See the [actual Isaiah XI boundary comparison](README.md).

The separate Brenton reader is reachable from Bible → Bible editions or Bible → Septuagint · Brenton. Choose Ancient Greek or historical English, book (source heading and native group code), chapter and exact native verse marker. The original five-edition Compare and its persisted ordering are unchanged. The JPS 1917 Jewish Bible is another separate edition. Brenton has no new journal, original-language morphology or inferred cross-edition Study links. Back/Close returns to the previous reading. A source-native address is `#septuagint/grcbrent/GEN.31.50a` or `#septuagint/eng-brenton/PRO.30.1`. Empty chapter coordinates, e.g. `#septuagint/grcbrent/PRO.30`, contain no invented verse.

The optional Compare same native coordinate control deliberately requests the other corresponding source group only on demand. It is not a translation mapping, nor an assertion that identical coordinates express the same clauses. If a marker does not occur, the counterpart explicitly reports absence without fallback to an adjacent verse. Changing the edition explicitly navigates to the same source coordinate even if unavailable. Numbered markers with suffixes (GEN 31:50a, SIR 7:17a/b) are distinct from BCV labels, which can repeat. Greek Proverbs 30 is an actual empty chapter marker; English Proverbs 30:1 is note-only. Psalm 151:1 starts in a title and continues into its body. Source title and note segments, supplied words and small caps are identified rather than silently treated as plain Scripture. Greek/English Isaiah 11:2–3 shows why equal numbers do not establish alignment. English Kings I 17:12–31 is an edition-specific addition identified in its source note; Greek lacks those coordinates. No modern canon or named book amalgamation is asserted.

## Deterministic data projection

Run on a trusted local checkout, with the two original exact source archives in a selected directory:

```sh
python3 -B scripts/brenton_reader_pack.py /explicit/source-directory --mode measure
python3 -B scripts/brenton_reader_pack.py /explicit/source-directory --mode write
python3 -B scripts/brenton_reader_pack.py /explicit/source-directory --mode check
BRENTON_SOURCE_DIR=/explicit/source-directory python3 -B tests/brenton_import_test.py
BRENTON_SOURCE_DIR=/explicit/source-directory python3 -B tests/brenton_reader_pack_test.py
node --test tests/lxx.test.mjs
```

The importer uses the exact prior bounded file, ZIP, XML and source-lock checks. The projection retains every verse marker, source BCV, per-book ordinal, marker-start title indicator, hasText indication and every decoded source text segment unchanged, with source inline tag names, title flag and note/cross-reference frame ordinal. It also preserves nonverse text inside the 52 scripture groups (presented separately, not Scripture). Archive-wide structural frames and exact XML markup remain in the pinned archival input; the app projection is not a replacement for the archive. Seven English paratext groups—including introduction and appendix—are excluded from this Scripture reader. No source archive or paratext is silently represented as a numbered verse.

The packed assets are 104 deterministic independent gzip blobs with a compact lazy manifest of each source book's exact ordered chapter/verse markers and raw/gzip sizes and SHA-256. No runtime fetches of source URLs. Plain React text rendering, no HTML interpretation, network permissions, account or telemetry. The runtime reads only the selected book (two only if coordinate comparison is enabled), aborts superseded fetches and drops old book references. It validates exact same-origin fetch URL, bounded stored transport and decoded bytes, gzip/raw representation digest before parse, exact schema, row IDs/order, source BCV and text-bearing/marker counts. Empty Greek chapter and note-only marker stay selectable. The native package renames the identical gzip payloads from .gz to .bin; native uses the existing compressedAsset adapter and bounded decoder. No changes to the original core corpus or native storage.

| Witness | Scripture groups | Chapter markers | Verse markers | Text-bearing markers | Raw projection bytes | Stored gzip bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ancient Greek | 52 | 1,104 | 28,597 | 28,597 | 8,336,637 | 1,905,325 |
| Historical English | 52 | 1,104 | 28,616 | 28,615 | 5,848,372 | 1,632,620 |

Total stored gzip 3,537,945 bytes plus lazy manifest (201,155 JSON bytes before bundling). This is the exact measured complete source projection, not the original archive distribution size. The runtime returns unavailable explicitly; raw/gzip SHA verifies integrity, not source authentication. Physical device, iOS runtime and actual hosted signed Android verification remain separate from local browser/build checks.

## Release-specific hard asset budget

Exact checked 1059 predecessor protected source 91fa26a73267f4dca2ca23c74ecc400354737157, run [53277178661](https://github.com/tbols2721/mappaverbi/actions/runs/53277178661), artifact 18457053862, ZIP SHA-256 ce99b8b65ffb9ef209bfcc2f9ac41cece4a3bdf032409db013f3a0896e3dfbee, worker revision 66675a2578c9cfa8, 461 declared precache assets / 31,044,919 bytes. The 1059 cap (1 MiB) remains in its exact historical tree; 1060 alone allows 4 MiB incremental stored raw transport bytes because the two full Greek and English source-native scripture collections require 3,537,945 stored book bytes before their manifest/UI. Every other version retains the 1 MiB default. The verifier accepts only the exact cap for the release number, exact pinned predecessor, complete inventory, raw and decoded gzip SHA/size and content revision. Source-only local checks are not the actual hosted acceptance, and no file may be omitted to pass the cap. See [pipeline budget policy](../precache-budget.md).

## Local release-mode measurements and device limits

Measured the exact 1059 protected-source local rebuild and candidate
`4cacd08bace0386f86f6d4ea6b10123d229c93a0` on the same development
machine and installed Chrome. Five alternating fresh contexts per build at
each viewport (20 observations); separate 20 GC-controlled contexts with
25 ms sampled peaks. The timing runs block the service worker; actual
installation and old/new offline navigation use separate contexts with the
worker enabled. These are local browser snapshots, not phone performance,
allocation high-water guarantees or proof that there is no leak.

| Median, ms | 393×852 previous → candidate | 1440×920 previous → candidate |
| --- | ---: | ---: |
| Usable Read, cold | 221.62 → 220.71 | 228.38 → 229.44 |
| Usable Read, warm | 230.89 → 238.06 | 249.58 → 252.80 |
| Shared Genesis guide | 93.42 → 96.67 | 91.56 → 92.24 |
| New English Genesis book | 791.10 | 793.31 |
| New deliberate Greek comparison | 49.86 | 42.69 |

Entry gzip increases 964 bytes (377,076 → 378,040), within the declared
8 KiB bound. All shared timing medians meet both +20% and +100 ms limits.
Controlled retained heap changes are at most 0.07% in magnitude, and
sampled peak increases at most 0.10% (+65,544 bytes), within the declared
retained max(10%, 10 MiB) and sampled peak max(15%, 20 MiB) allowances.
Separate uncontrolled cold/warm snapshots range −1.78% to +0.07%; these
are not retained heap or peak bounds. New selected-book/compare GC medians
are 70.80/71.60 MB phone-width and 70.76/71.57 MB desktop. No LXX book or
reader asset requested during ordinary Read; first reader opens one selected
book only, comparison deliberately opens the second. First actual offline
unopened 4 Maccabees load was 790/793 ms (one context per viewport, not a
paired guide benchmark). Actual local same-origin transition retained the old
Genesis guide and opened previously unopened LXX book/compare offline.
The verified hosted predecessor, not the local rebuild, is the release
asset-budget authority; candidate increment 3,761,934 bytes leaves 432,370
under the 1060-specific 4 MiB cap. Historic source, release and integrity
gates remain unchanged.

### Native iPhone runtime acceptance

The existing unsigned simulator archive still must build and retain
all existing package checks. The additional standard XCTest UI target runs
on a fresh, installed iPhone simulator in the existing macOS job. It launches
the app, uses Bible → Bible editions, loads actual Greek and English Genesis,
opens explicit same-coordinate comparison, navigates Greek Proverbs 30
(no numbered text), opens the English note-only marker, sees explicit missing
Greek comparison and returns through Back to the original DRC Psalm.
The test uses actual accessibility controls and native picker/menu choices;
it does not inject JavaScript, bypass the reader, use source URLs or seed
private state. Real source text cannot render without the native book
transport, digest and bounded decompression path. The exact source marker and
all 104 packaged .bin payloads must match the tracked .gz bytes in both
the unsigned archive and the test app. The hosted gate requires a non-skipped
successful test; short-lived synthetic XCResult evidence is retained.
Linux verification cannot run Xcode or assert WKWebView runtime support.
Actual hosted simulator acceptance is required before release; no physical
iPhone, App Store, Apple development signing or connectivity isolation
claim follows from the test. See Apple's
[simulator test guidance](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices)
and [XCTest UI element API](https://developer.apple.com/documentation/xcuiautomation/xcuielement).
