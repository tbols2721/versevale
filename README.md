# Mappa Verbi

[Open Mappa Verbi](https://tbols2721.github.io/mappaverbi/) to read Scripture, pray the Rosary and study the early Church in its Roman setting. This independent Catholic study tool runs in your browser without an account.

## Android installation

After the first signed build is published, download the latest installable
[MappaVerbi Android APK](https://github.com/tbols2721/mappaverbi/releases/latest/download/MappaVerbi.apk)
from [GitHub Releases](https://github.com/tbols2721/mappaverbi/releases).
Each release includes the APK, SHA-256 checksum and exact source/version/signer
metadata. A newer successfully checked main commit gets a new immutable version
tag. The highest Android version remains the stable latest download.

An existing debug APK uses a different signing certificate and cannot be
updated in place using the new release key. Export your existing Bible journal
backup before changing signing lineage; device-local Study Along completion and
interface preferences are not in that backup and can be lost. Do not uninstall
the old app merely to test an update. Subsequent APKs signed by the same release identity can
update in place. See [Android release policy](release/README.md).

## Name and data compatibility

Mappa Verbi (MappaVerbi on Android and iPhone) was previously called Versevale. The canonical web address is `https://tbols2721.github.io/mappaverbi/`. Existing hash routes are unchanged. The old project URL is `https://tbols2721.github.io/versevale/`; GitHub does not automatically redirect a renamed project's Pages URL. The old Pages URL may stop working; use the new address with the same hash route. No legacy redirect site is required for this rebuild. The browser storage key `versevale:1`, backup schema 1, chapter ordering, and native application identifier remain unchanged. Older `versevale-*.json` backups can still be imported. New exports use the `mappaverbi-` filename prefix. No automatic copying between browser profiles or native apps occurs.

The repository and Pages project use the new slug **mappaverbi**. [GitHub's repository rename documentation](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository) excludes project-site URLs from automatic redirects. Do not recreate the old repository slug: that would break GitHub's repository redirects. Because both Pages paths use the same browser origin, the existing browser storage is available at the new path in the same profile. The new path has its own service-worker/cache scope. Old offline installations and cached copies can remain at the old path until they reconnect; install the new app from the new address if needed. Export a backup before clearing site data. See [migration and release verification](docs/pages-migration.md).

## Choose an interface

Classic remains the default. Select **Emerald** or **Crimson** in the top interface switcher for an optional study workspace. The same reading, editions, notes, bookmarks and progress are preserved across interfaces. The historical atlas has its own parchment and navy workspace.

## Terminal reader

Run `npm run cli -- read John 3:16` or `npm run cli` for interactive local reading. See [the terminal reader guide](cli/README.md) for commands, JSON output, keyboard navigation and offline behavior. The CLI does not write personal study data.

## Guided studies

Choose **Bible → Guided studies** or use the question below a related verse. The [study directory](https://tbols2721.github.io/mappaverbi/#learn) contains 42 readings across eight questions. Search by place, passage or topic. Each reading includes the Douay–Rheims text, an explanation, sources and a map. Select a pin or place name, then open a related reading. Some pins represent a later interpretation, council or regional setting. They do not imply a personal journey.

- [Why were some birds unclean?](https://tbols2721.github.io/mappaverbi/#learn/food/1) Follow Deuteronomy 14 through Mark and Acts.
- [Why does the shepherd set a table?](https://tbols2721.github.io/mappaverbi/#learn/shepherd/1) Read the psalm with Ezekiel, John and Augustine.
- [Why does Jesus give Peter keys?](https://tbols2721.github.io/mappaverbi/#learn/peter/1) Start with a royal steward in Isaiah.
- [What does Jesus mean by “my body”?](https://tbols2721.github.io/mappaverbi/#learn/eucharist/1) Connect the bread of life with the supper and the Church in Corinth.
- [Why call Mary the Mother of God?](https://tbols2721.github.io/mappaverbi/#learn/mary/1) Follow the question to the Council of Ephesus.
- [How can Jesus weep and raise Lazarus?](https://tbols2721.github.io/mappaverbi/#learn/leo/1) Read the argument in section IV of Leo’s Tome.
- [Why pray for the dead?](https://tbols2721.github.io/mappaverbi/#learn/departed/1) Distinguish an explicit teaching in 2 Maccabees from a possible parallel in 2 Timothy.
- [What does water have to do with new life?](https://tbols2721.github.io/mappaverbi/#learn/baptism/1) Read about cleansing, baptism and resurrection.

Each study ends with a question and feedback. The browser saves the current reading and completion status, and includes both in backups. **Copy link** shares the reading without personal notes or progress. Sources are in [the study data](src/guidedStudies.js).

## Study Along: The Chosen

Open **Bible → Guided studies → The Chosen Study Along** for an independent
Scripture companion. The January 1, 2027 catalogue covers all 46 published
numbered episodes in Seasons 1–6 (Season 6 has six), plus four published
Christmas-special listings. It contains 209 original episode-study cards and
59 independently researched prayer and practice glossary entries, with 500
source records. Holy Night is a composite special, not a new numbered episode.
Announced films are listed separately, not marked as published. See the
[official Season 6 distribution schedule](https://www.thechosen.tv/en-us/explore/where-to-watch-season-6)
and [official Christmas listings](https://watch.thechosen.tv/the-chosen-christmas).

Choose a season or a special, an episode, and a bundled Scripture edition.
[Season 1 episode 1](https://tbols2721.github.io/mappaverbi/#learn/chosen/1)
retains its original address; [Season 6 episode 1](https://tbols2721.github.io/mappaverbi/#learn/chosen/S6E1)
and [the prayer glossary](https://tbols2721.github.io/mappaverbi/#learn/chosen/prayers)
have new addresses. Episode notes are collapsed initially to avoid spoilers.
Official Related Scripture, editorial context, Jewish prayer practice and
Catholic interpretation have distinct labels. Where an official episode's
related-reading field or discussion could not be independently verified, the
app identifies the gap rather than assuming one. Distributor and season
directory links are distinguished from individual official episode and
Roundtable links. Source dates refer to the catalogue review, not antiquity.

The glossary separates biblical prayers and ancient witnesses from later
recorded rabbinic or liturgical customs. It identifies what the dated source
supports and what remains uncertain. It does not claim any exact prayer,
scene, dialogue, speaker or tune from a series episode. Read from the bundled
Scripture editions, compare the exact passage and study its context. Where
verse numbering is different, the selected-edition range is used; absent
verses are not replaced with another edition.

Links to episode and discussion websites open separately only when selected;
no video, transcript, third-party media or commercial guide text is embedded
or downloaded. Completion remains stored on the device separately from
journal backup. The terminal companion is read-only:

```sh
npm run cli -- study-along list
npm run cli -- study-along list S6
npm run cli -- study-along S6E1
npm run cli -- study-along SPECIAL-1
npm run cli -- study-along prayers
```

See [terminal commands](cli/README.md#study-along-the-chosen).

## Historical evidence and reception

Open [Historical evidence](https://tbols2721.github.io/mappaverbi/#learn/history)
from Guided studies. Explore 57 original evidence cards across nine categories,
with 79 link-only source records: canonical witnesses, Jewish and Roman
writers, early Christian reception, archaeological objects, disputed claims,
canon formation, legal context and Catholic teaching. Each card records a date,
what the evidence establishes, its limitations, and sources, with links to
related Scripture and Atlas locations when supported. A historical witness,
theology and the dramatization have different evidentiary roles. Historical
method does not itself demonstrate a miracle or theological truth.

Read [the source audit](docs/historical-evidence-source-audit.md) for scope,
selection, publication rights and unresolved historical questions. The evidence-card catalogue links third-party material. Its named local historical archive reader uses separate reviewed redistributable source editions.

## Study a passage

Tap the text of a verse or select **Study** in the reader, a chapter or search results. To study a range, search for `John 3:14–21`. Select any verse number to move through that passage. The address preserves your place, edition and study section.

1. Start with the **Verse guide** for [John 3:16](https://tbols2721.github.io/mappaverbi/#study/John.3.16/drc/guide/14-21). Read the explanation, then see why Romans 8:32 belongs beside it.
2. Open **Context** for [Genesis 4:4](https://tbols2721.github.io/mappaverbi/#study/Gen.4.4/drc/context/1-16). Read the surrounding lines and compare a second translation. Select any line to study it.
3. Open **History** for [2 Maccabees 12:46](https://tbols2721.github.io/mappaverbi/#study/2Macc.12.46/drc/setting/38-46). Read what happened after the battle before interpreting Judas’s action.
4. Open **Interpretation** for [Matthew 16:18](https://tbols2721.github.io/mappaverbi/#study/Matt.16.18/drc/reading). Follow the links to Isaiah, the Catechism, Peter and John Chrysostom. See [Catechism §§109–119](https://www.vatican.va/content/catechism/en/part_one/section_one/chapter_two/article_3/iii_the_holy_spirit%2C_interpreter_of_scripture.html) for the principles of Catholic interpretation.
5. Under **Cross-references**, look for explained parallels, citations from Haydock and ranked [OpenBible references](https://www.openbible.info/labs/cross-references/). Shared wording is labeled separately. OpenBible follows a 66-book index. A range in that index opens at its first verse.
6. Use **Commentaries** to distinguish historical Catholic notes from editorial explanations and translation aids. Follow external links for the [USCCB notes](https://bible.usccb.org/bible), [Haydock](https://haydockcommentary.com/) and selected Fathers, including [Augustine’s 124 tractates on John](https://www.newadvent.org/fathers/1701.htm).
7. Open **Early Church** for [1 Maccabees 2:62](https://tbols2721.github.io/mappaverbi/#study/1Macc.2.62/drc/fathers/61-64) to see why Cyprian quoted Mattathias when writing to Cornelius. Try [1 Chronicles 6:35](https://tbols2721.github.io/mappaverbi/#study/1Chr.6.35/drc/fathers/34-38) for Jerome on Samuel’s ancestry and [John 11:35](https://tbols2721.github.io/mappaverbi/#study/John.11.35/drc/fathers/32-44) for the full fourth section of Leo’s Tome and the Definition of Chalcedon.

**Compare → All editions** displays every available parallel for a verse. Highlight differences between English texts. A missing chapter or verse stays unfilled. Use the two-edition view to adjust the alignment manually. **Study this chapter** keeps the current verse selected and gives you every verse number in the chapter.

**History** has 13 interactive maps for selected books and passages. Try [the Jordan crossing](https://tbols2721.github.io/mappaverbi/#study/Deut.14.12/drc/setting/11-20), [the two Caesareas](https://tbols2721.github.io/mappaverbi/#study/Matt.16.18/drc/setting) or [the churches of Roman Asia](https://tbols2721.github.io/mappaverbi/#study/Rev.2.1/drc/setting).

### What the study library covers

The library includes historical introductions for all 73 Catholic books, 1,334 chapter summaries, 147 additional chapter guides, 102 guides to groups of chapters or recurring lists, 27 extended passage studies and 4,639 verse guides with an explained companion passage. The 72 entries on the repeated offerings in Numbers 7 use a common structure.

All 35,808 Douay–Rheims verses have a study guide, historical annotation or language note for that verse or its range. Depth varies. Some notes explain one word. The latest set adds a distinct original explanation and a reason to compare a second passage for each of the 2,807 previous gaps. Seven more guides cover passages with different verse divisions. Run `node scripts/coverage.mjs` for overlapping totals in all five editions.

### How to read the Early Church material

The 47 guided readings connect passages to early Christian writers, councils and the Roman world. Related passages share readings. **Documented use** identifies a quotation, textual variant or narrative reference checked in the linked writing. **Thematic comparison** is a suggested way to read two texts together. The related council question is separate. A link does not imply the council interpreted the verse or the writer attended the council. See the [African Code, canon 24](https://www.newadvent.org/fathers/3816.htm) for a regional list of books suitable for public reading.

The offline source index connects 18,007 Scripture numbers with 8,819 sections in 37 volumes of the [Christian Classics Ethereal Library](https://ccel.org/fathers). It includes 97,999 distinct address and section pairs. A number can come from a range, an editor’s note, a disputed text or an allusion. Some references in the historical editions use different numbering or contain errors. Compare wording before citing. You can consult the index offline through the study tab. External documents require a connection.

- To rebuild the index, pass the downloads directory from the [pinned ThML archive](https://github.com/kyle-mirich/church-fathers-schaff-set/tree/7297825d520102f640c86b5798282e7570456c68/ccel_fathers_complete/downloads) to `node scripts/patristic.mjs`. The script extracts bibliographic identifiers, expands same-chapter ranges and removes duplicate section matches. It does not import the text of the works.
- Historical sources include the [Challoner revision](https://www.gutenberg.org/ebooks/8300) and the [1883 Haydock edition](https://github.com/cmahte/ENG-B-Haydock1883-pd-PSFM/tree/0332c84aedf35638a0d87b0185cc01eb14a65492). The latter supplies 18,813 linked references.
- Translation notes use separate data files in `public/study/language-*.gz`. Source material © 2026 by unfoldingWord. The original work by unfoldingWord is available from https://www.unfoldingword.org/utn. Mappa Verbi selects, abridges, reformats, indexes and compresses observations and phrase glosses from a [pinned transcription](https://github.com/ding0t/en_tn/tree/b37199ee5efa8aff74cffd0f1994c44865b6a217). The adapted files retain the [CC BY-SA 4.0 license](https://creativecommons.org/licenses/by-sa/4.0/). No endorsement is implied.

## Church history

Open **Church** for [St. Peter](https://tbols2721.github.io/mappaverbi/#church/popes/peter), [early Fathers and writers](https://tbols2721.github.io/mappaverbi/#church/fathers/ignatius) and [the first seven ecumenical councils](https://tbols2721.github.io/mappaverbi/#church/councils/nicaea). Open the dropdown and type a name, place, date or controversy. Select a result by tapping, clicking or using arrow keys and Enter. Escape closes a list.

The directory follows the [Holy See’s list of 267 pontificates](https://www.vatican.va/content/vatican/en/holy-father.html). It counts repeated terms separately. The first 95 have study profiles, from Peter through Adrian I. Later entries provide dates and archive links. Dates for many early bishops are approximate. Profiles distinguish works attributed to the person, accounts by others and later traditions. A link to a related council can indicate influence on a later debate. It does not imply attendance.

## Learn to pray

In the [Rosary](https://tbols2721.github.io/mappaverbi/#rosary), expand **How to pray the Rosary** for the order and prayer texts. Select **Begin** to start at the crucifix. Follow the gold ring. Drag to turn the 3D model, tap a bead to reach its prayer, and use **Next** for each prayer in order. Select the medal to reach the closing prayers. Use **Resume** to continue a saved Rosary. The three finishes are lapis, ivory pearl and garnet.

Pinch, scroll or use the zoom buttons for a closer view. With the model focused, press the arrow keys to rotate, + or − to zoom and Home to reset. Use the expand icon for a larger view. Devices without WebGL 2 get a highlighted two-dimensional diagram and the same guided steps. The [Three.js r180](https://github.com/mrdoob/three.js/tree/r180/build) renderer loads when you open the Rosary and is cached with the app for offline use. See [its license](public/THREE-LICENSE.txt).

Use **Hear the prayer** with a supported speech voice. Latin voices may require installation. See the [USCCB guide](https://www.usccb.org/how-to-pray-the-rosary).

## Apostles and witnesses

Select **Apostles** and choose a person from the dropdown. The 22 profiles cover the original Twelve, Matthias, Paul, Barnabas and seven women in the Gospels and Acts. See [Matthew 10](https://bible.usccb.org/bible/matthew/10), [Acts 1](https://bible.usccb.org/bible/acts/1), [Acts 14](https://bible.usccb.org/bible/acts/14) and [Benedict XVI on women at the service of the Gospel](https://www.vatican.va/content/benedict-xvi/en/audiences/2007/documents/hf_ben-xvi_aud_20070214.html).

- Open [Peter](https://tbols2721.github.io/mappaverbi/#apostles/peter) and compare his Gospel story with the testimony of early Christian writers under **History**.
- On [Mary’s map](https://tbols2721.github.io/mappaverbi/#apostles/mary/map), choose Ephesus. The pin represents the council of 431. Map symbols distinguish Scripture, later tradition and historical context. A place associated with a person does not establish a travel route.
- Read [Mary Magdalene’s Gospel passages](https://tbols2721.github.io/mappaverbi/#apostles/magdalene/scripture) alongside [Mary of Bethany’s](https://tbols2721.github.io/mappaverbi/#apostles/bethany/scripture). See the [2021 decree](https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2021/02/02/210202c.html) on the Bethany siblings.
- Open [Paul’s sources](https://tbols2721.github.io/mappaverbi/#apostles/paul/sources) for Church teaching, historical texts, books and scholarship. Entries indicate what a source can help you investigate. External books and papers may require library access.
- Use **Copy link** to share a person and section. Reading notes and bookmarks stay private to the browser profile.

Profiles, maps and Bible text are included in the offline library. External references require a connection. Map locations are approximate. For geographic research, consult [Pleiades](https://pleiades.stoa.org/) and [OpenBible](https://www.openbible.info/geo/).

## Start with St. Leo the Great

1. Open **History → St. Leo and the Tome**. Select **I. How do you test a teaching?**
2. Read [Psalm 35:4 in the Douay–Rheims](https://tbols2721.github.io/mappaverbi/#Ps.35.4/drc). Consider which sources Leo asks a teacher to consult.
3. Switch from **Study guide** to **Letter text**. Select a footnote number to read the translator’s note. Each of the six sections has its own guide and progress marker.
4. Return to the Tome and select **Leo’s world** to locate Rome, Constantinople and Chalcedon. Select **Chalcedon** in the Tome overview to see how the council received the letter in 451.

The letter and notes use [Charles Lett Feltoe’s 1895 translation](https://github.com/kyle-mirich/church-fathers-schaff-set/blob/7297825d520102f640c86b5798282e7570456c68/ccel_fathers_complete/downloads/NPNF2_12/NPNF2_12.txt). The guides are separate editorial commentary. For context, see [Benedict XVI on Leo](https://www.vatican.va/content/benedict-xvi/en/audiences/2008/documents/hf_ben-xvi_aud_20080305.html) and the [proceedings of Chalcedon](https://www.newadvent.org/fathers/3811.htm).

## Explore and pray

- Select the **sunrise** for reading plans, the day’s suggested mysteries, [Mass readings from the USCCB](https://bible.usccb.org/) and study paths linked to the [Catechism](https://www.vatican.va/content/catechism/en.html).
- Press `/` to search for words or a reference such as `2 Maccabees 12:46`. Use the arrow keys or swipe to change verses. Select **Compare** to see a second edition.
- Open **Rosary** to pray in English or Latin. Choose from all 20 mysteries and resume at your last step. See the [USCCB prayer order](https://www.usccb.org/how-to-pray-the-rosary) and [Rosarium Virginis Mariae](https://www.vatican.va/content/john-paul-ii/en/apost_letters/2002/documents/hf_jp-ii_apl_20021016_rosarium-virginis-mariae.html).
- Search **Saints** by place or name. Dates are customary Roman observances. Local calendars can differ.
- In **Atlas**, choose a map collection, then a source-linked place or passage. The Exodus, Old Testament events, Roman-world periods and other collections use modern geography and clearly identified historic or regional anchors. Pan, zoom, compare editions, read context and open related study. No exact unknown event sites, ancient political borders or reconstructed journeys are asserted.
- Choose **Maccabean embassies and Roman alliance** under Old Testament events > Maccabean period, or open the context from one of the four reviewed envoys or Rome/Jerusalem dictionary entries in DRC, Vulgate or CPDV. The two city markers are general Republican-era context, not a route or exact event site; Sparta remains text-only. [Identity and source ledger](docs/maccabean-diplomacy.md).
- Choose **John the Baptist** in the Atlas map collection, or open it from a reviewed passage in **History & map** or John’s exact dictionary identity. Select a life-stage reading group, then named references, narrative/allusion context or evidence outside Scripture. The reviewed five-edition audit includes 339 selected verse rows per edition (90 explicitly named Baptist verses in DRC/VUL/CPDV; 89 in KJV/WEB). Select individual verses, read the current edition, and show the associated source and its limits. Aenon and the ancient textual Bethany location have no map marker; Al-Maghtas is a traditional property coordinate, not a proved baptism point. [Source and coverage method](docs/john-baptist-atlas-provenance.md).
- In **Deep study** or **Research**, open **Perspectives & law · reviewed sample** in Understand for selected passages. Compare named Catholic, Orthodox, Protestant and Jewish sources only within the reported scope. Historical accounts, later religious interpretation and legal sources retain their dates and limits. Roman and Jewish legal context is available under **History & map** where the passage has reviewed evidence. These are bounded pilots, not universal interpretations or modern legal rulings. [Perspective method](docs/passage-perspectives-pilot.md) · [Roman historical context](docs/roman-context-provenance.md) · [Legal context](docs/legal-context-provenance.md).

## Editions and sources

| Included edition | Language | Books |
| --- | --- | ---: |
| Douay–Rheims, Challoner revision (default) | English | 73 |
| Clementine Vulgate | Latin | 73 |
| Catholic Public Domain Version | English | 73 |
| King James Version | English | 66 |
| World English Bible | English | 66 |

Numbering follows each source. Parallel passages are approximate where editions divide chapters or verses differently. Check the surrounding chapter before citing a passage. Mappa Verbi claims no ecclesiastical approval.

See the [source directory](src/links.json) and [credits, data revisions and rights notices](public/NOTICES.txt). Special rights apply to the King James Version in the United Kingdom.

## Foundational documents archive

The [repository archive](documents/foundational/README.md) contains the selected historical council documents and seven letters of Ignatius as local text files, with precise edition, printed page, scan links and checksums. This is a separate archival library, not a second copy bundled into the app. The [historical primary texts](documents/historical/README.md) and [Jewish historical primary texts](documents/jewish-historical/README.md) are now also available in the [in-app historical documents reader](https://tbols2721.github.io/mappaverbi/#learn/archive). The app loads the exact reviewed files one at a time, checks each document and section against the archived SHA-256 manifest, and displays edition-specific source records, rights and scope limits. No original scan, modern translation or remote API result is bundled. See [reader method and verification](docs/historical-document-reader.md).

## Offline use and personal data

Stay connected on the first visit until **Settings → Offline reading** confirms readiness. External references require a connection. Listening depends on available speech voices.

Notes, bookmarks, prayer position and progress stay in the browser profile. Use **Journal → Backup → Export backup** before clearing site data or switching devices. Local records and JSON backups are unencrypted. Other users of the profile and scripts on the same web origin can read local records.

## Run locally

Use Node.js 20.19.x or 22.12.0 and later with npm. The repository includes the Scripture data, map geometry, fonts and artwork.

```sh
npm ci
npm run dev
```

To test and preview the production build, run these commands from the project root.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run preview
```

The browser test starts its own preview server and saves screenshots in `test-results/`. Serve the contents of `dist/` over HTTPS or localhost to enable the offline worker.

## Rebuild the data (optional)

Use Python 3 with the standard library and Node.js. Run these scripts from the project root. They replace generated assets.

- For Scripture, put `DRC.csv`, `VulgClementine.csv` and `CPDV.csv` from [Scrollmapper](https://github.com/scrollmapper/bible_databases/tree/59b18c5af5845728c275d5b7178ad0d024172b1f/formats/csv) in an input directory. Copy the [Midvash](https://github.com/midvash/bible-data/tree/9586bd8228a747962df1ee8692730422fb7eb2ec/versions/en) folders `versions/en/kjv/books` and `versions/en/web/books` under the same directory, preserving those paths. Run `python3 scripts/pack.py /path/to/input` to write the 19 compressed files in `public/text/`. The script fills three gaps in the Challoner export documented in the credits.
- For the atlas, save [Natural Earth’s 1:50m land data](https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_50m_land.geojson) as `land.geojson` in the input directory. To retain the existing lake outlines, run `node -p 'JSON.stringify(require("./src/coast.json")[1].map(ring => [ring]))' > /path/to/input/water.json`. Run `python3 scripts/coast.py /path/to/input` to regenerate `src/coast.json`.


To rebuild the cross-reference table, download the [OpenBible TSV snapshot](https://github.com/neuu-org/bible-crossrefs-dataset/tree/main/data/00_raw/openbible) with Git blob ID `fbc9881188f0ff1980f7e76c0ff837eee81a08ab`. Run `node scripts/references.mjs /path/to/cross_references.txt` after generating the Bible files. This regenerates `src/cross.bin`. Source data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [NOTICES](public/NOTICES.txt) for the transformations.


To rebuild study notes, first generate the Bible files. Use the revisions in [NOTICES](public/NOTICES.txt). Run `python3 scripts/challoner.py /path/to/8300.txt` with the ASCII text, `node scripts/haydock.mjs` and `python3 scripts/language.py`. The last two scripts can also read local source directories supplied as arguments. Run `node scripts/coverage.mjs` and `npm test` to verify the result.

## CI security checks

See [Pipeline and operating runbook](PIPELINE.md) for the exact source, native,
Android release, Pages publication, and recovery procedures.

Pull requests and pushes run a checksum-verified, redacted Gitleaks scan of the tracked snapshot (not Git history), and CodeQL with a fail-closed high-severity/error gate. Third-party Actions are pinned to commit SHAs. The full npm lock is audited for high/critical advisories. Pull requests test local build and browser flows; the dedicated read-only published site audit runs only by explicit dispatch on exact checked main (see [PIPELINE.md](PIPELINE.md#5-publish-and-verify-github-pages)).

### Reading modes

See [Read, Study, Deep study and Research](docs/reading-modes.md) for the mobile and desktop work areas, local preferences, and research-note export.

- [Read mode chapter and source notes](docs/read-annotations.md)

- [Original paper texture and existing artwork provenance](docs/artwork-provenance.md)

- [Compare edition order](docs/compare-edition-order.md)

- [Optional book reading and exact resume anchors](docs/book-reading.md)
- [Road atlas pilot and geographic data provenance](docs/road-atlas-pilot.md)

## Expanded verse explanations

The [editorial plan and coverage ledger](docs/verse-meaning-editorial-plan.md) record the initial Psalm example and all available native Matthew, Mark, Luke, John, Acts and all five Pentateuch books’ verse explanations, exact edition coverage, review status, and remaining gaps. Older commentary is retained; the new layer is not whole-Bible coverage or a live AI service. Mark has 678 semantic guides covering 3,387 available native edition anchors, with three explicitly unavailable Latin-family separate Mark 4:41 anchors, and edition-specific mapping at Mark 8–9. Luke adds 1,151 guides covering 5,754 actual native anchors across the five editions. WEB Luke 17:36 is explicitly unavailable; the other four editions retain their own verse. John adds 880 guides covering 4,396 actual native anchors; John 6:51–52 and 11:56–57 have explicit edition-specific divisions. All four Gospel books have exact native verse-guide coverage, not exhaustive commentary or a scholarly consensus. Acts adds 1,008 original reviewed guides and 5,023 selectable native edition rows; 17 semantic guide-edition cells are explicitly unavailable. See the [Acts source intake and exact mappings](docs/acts-runtime-integration.md). Leviticus adds 859 independently agent-reviewed guides covering 4,292 available native rows; the final Sinai colophon has no separate Latin-family 26:46. See the [Leviticus source intake](docs/leviticus-runtime-integration.md). Numbers adds 1,290 independently agent-reviewed guides covering 6,440 exact native edition rows, including ten explicit guide-edition nulls and distinct chapter boundaries. See the [Numbers source intake](docs/numbers-runtime-integration.md). Exodus adds 1,213 original independently agent-reviewed guides covering 6,059 exact native edition rows, including six unavailable guide-edition mappings at the chapter 40 combined clauses. See the [Exodus source intake](docs/exodus-runtime-integration.md). Deuteronomy adds 959 independently agent-reviewed guides covering 4,795 native edition rows, with no unavailable cells in the five bundled editions. External Hebrew and NABRE numbering is separately identified. See the [Deuteronomy source intake](docs/deuteronomy-runtime-integration.md). Genesis adds 1,533 independently agent-reviewed guides covering 7,656 exact native edition rows, including nine explicit unavailable semantic cells and chapter 49–50 native offsets. All five Pentateuch books now have an exact guide for every available native row. See the [Genesis source intake](docs/genesis-runtime-integration.md). Independent agent review is not human scholarly review. The traditional Mark 16:9–20 ending remains in all five bundled editions with manuscript differences disclosed.

## What’s new

Open Settings → What's new to see offline notes for this build and recent verified Android releases. See the [repository changelog](CHANGELOG.md) and [release policy](release/README.md#version-matched-changelog).


## Septuagint · Brenton

Open **Bible → Bible editions → Septuagint · Brenton** to read the two historical, public-domain eBible Greek and English digital witnesses. Each has 52 source-native scripture groups, with independent numbering, exact suffixes, source notes and visible empty/note-only markers. Choose **Compare same native coordinate** deliberately: it is not semantic translation alignment. The core five editions and their Compare order, JPS 1917 and journal are unchanged. No modern critical edition, exhaustive commentary or verified crosswalk is asserted. Book text is loaded locally on demand, and all compressed books are included in the offline bundle. See the [Brenton edition sources, exact intake and reader limits](docs/brenton-import/reader.md).
