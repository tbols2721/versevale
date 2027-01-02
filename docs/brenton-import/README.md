# Brenton Septuagint: source-native intake experiment

This records the original offline pinned source-only importer experiment, before app integration. For the later source-native reader, exact data projection and release-specific tests, see [reader.md](reader.md). No automatic semantic comparison map is asserted.

## Identified editions and rights

- [eBible Greek Brenton](https://ebible.org/bible/details.php?id=grcbrent),
  [publisher rights page](https://ebible.org/grcbrent/copyright.htm): ancient
  Greek compilation attributed to Sir Lancelot C. L. Brenton, explicitly public
  domain, source revision 2026-12-19.
- [eBible English Brenton](https://ebible.org/bible/details.php?id=eng-Brenton),
  [publisher rights page](https://ebible.org/eng-Brenton/copyright.htm):
  original archaic English translation, publisher explicitly public domain
  (1851), source revision 2026-12-02. Not modernized LXX2012 or a modern critical
  edition. Both USFX metadata files name 1851 and archive copyright files match
  the publisher rights statement. Exact archive and constituent hashes are in
  `source-lock.json`. These are reproducibility pins, not a verified publisher
  signature. CSS, PGP files, and other ancillary archive files are not imported.
- [Bagster 1851 bibliographic witness](https://books.google.com/books/about/Greek_Septuagint_version_of_the_Old_Test.html?id=zsfUr9Tr7RIC).
  [International Organization for Septuagint and Cognate Studies historical
  edition discussion](https://ccat.sas.upenn.edu/ioscs/brenton/) distinguishes
  the 1844 English edition, 1851 bibliographic witness and apparent 1870 diglot.
  The actual English archive labels its introduction 1870. We identify the
  **eBible digital revisions**, not a claim that every row matches a particular
  page in a verified 1851 physical printing. The sample below is from an
  actual later print image; full collation remains a separate task.
- Swete (1887–1894) is a distinct critical edition, not substituted here. The
  [First1KGreek](https://github.com/OpenGreekAndLatin/First1KGreek) digital witness
  needs separate edition-level and CC BY-SA treatment. No Swete content imported.

## Reproducible local intake

Keep the two original pinned USFX ZIPs in an explicitly selected local directory,
outside the application build. Exact HTTPS URLs are recorded in the lock. Do
not refresh silently if a publisher releases updated bytes; review the new
revision and update lock/tests deliberately. No network is used by the importer.

```sh
python3 -B scripts/brenton_import.py /absolute/path/to/brenton-archives
BRENTON_SOURCE_DIR=/absolute/path/to/brenton-archives python3 -B tests/brenton_import_test.py
python3 -B scripts/brenton_import.py /absolute/path/to/brenton-archives --json > /explicit/scratch/native-editions.json
```

The importer verifies bounded regular source archives using the existing
descriptor-anchored source reader (Linux), exact archive and selected-member
hashes before parsing, maximum archive/expanded/XML size, unique safe member
names and XML depth/node/tag/field limits. No extraction, network, HTML,
DTD/entities or modification of output paths. Standard output is either the
coverage inventory or full JSON with two independent editions and no mapping.
Use only trusted pinned source input; errors fail closed. For future UI
rendering treat all text and attributes as source data, never as HTML.

## Actual coverage and representation

| Source | Scripture groups | Chapter markers in scripture | Verse markers | Text-bearing verse markers |
|---|---:|---:|---:|---:|
| Greek | 52 | 1104 | 28,597 | 28,597 |
| English | 52 | 1104 | 28,616 | 28,615 |

English additionally has seven source paratext groups FRT, INT, BAK, OTH, XXA,
XXB and XXC (no verse markers); BAK has one chapter marker and 73 printed verse
labels in appendix prose. These are not new scripture rows. Native groups retain
source order, including EZR 23 chapters, PSA 151, separate ESG, SUS, BEL, DAG
and MAN, 1ES, 3MA and 4MA. No imposed Protestant/Catholic/Orthodox canon,
modern book division, Psalm numbering conversion or forced Esther/Daniel merge.
Source codes are provisional native identifiers, not modern book titles.

Every marker retains exact native book/chapter/verse ID (including suffixes),
source BCV, per-book ordinal, whether its marker starts in a heading, and text
segments with structural path, inline tags and grouping-frame metadata. A
marker can span the start of a title and following body (Psalm 151:1); do not
hide the complete row just because the marker starts in a heading. English
supplied words, italics, small caps, footnote/crossreference segments, callers
and source frame identity are separate from reading text. Text is decoded as
UTF-8 without Unicode normalization. Nonverse text is tracked independently
with chapter and preceding verse ordinal; purely structural whitespace outside
verses and empty markup are not exported, so retain the exact locked raw archive
for archival fidelity. No verse is synthesized from note-only content.

## Witness differences and no inferred alignment

Actual native coordinate intersection is 28,595; Greek-only SIR 7:17a/b,
English-only 1SA 17:12–31 and PRO 30:1. Source English 1SA 17:11 footnote
expressly identifies the following twenty verses as an Alexandrine witness
absent from its Vatican text. PRO 30:1 is a note-only marker directing the
reader to chapter 24; `hasText=false`. Do not misrepresent it as a present
verse or supply invented scripture. These coordinate counts are **not**
translation equivalence. Greek 132 and English 130 marker IDs differ from
generated BCV (including repeated BCV); e.g. GEN 31:50 and 31:50a are distinct
rows, both sharing source BCV GEN.31.50. Do not key on BCV alone or silently
discard suffixes.

Isaiah 11:2–3 is an actual range fixture: the Greek marker 3 starts with the
verb meaning 'will fill him', whereas the English rendering places that verb
at the end of marker 2. Shared row numbers do not promise clause alignment,
even for these paired publisher editions. The actual [Bagster 1879 diglot, printed
p. 847, Isaiah XI](https://archive.org/details/septuagintversio1879bren/page/n862/mode/1up)
was visually inspected in the [archived scan image](https://archive.org/download/septuagintversio1879bren/page/n862.jpg),
SHA-256 312f7cfbc00a436d1dfe130d6806b5b56dfbaedeec7e838143e910895bc494e2.
Greek margin 3 is on the knowledge-and-piety line, *before* the verb. In the
locked digital Greek, knowledge/piety is in verse marker 2 and the verb starts
marker 3. The English printed superscript 3 follows the filling clause,
consistent with its digital marker. This is a concrete print/digital boundary
difference, not a license to silently repair the source. Any future compared range requires
an explicitly audited mapping that names both native witnesses; keep unavailable
rows and note-only markers visible as unavailable. Do not infer alignment to
Masoretic Hebrew, Vulgate or the five current Mappa editions by arithmetic.
No new semantic crosswalk is asserted by this experiment.
