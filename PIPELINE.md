# Mappa Verbi pipeline and operating runbook

The source repository is `tbols2721/mappaverbi`. The protected source branch is
`main`. The public reader is [Mappa Verbi](https://tbols2721.github.io/mappaverbi/).
The installable Android APK is distributed through [GitHub Releases](https://github.com/tbols2721/mappaverbi/releases).
The Pages deployment and Android release are separate outputs from the same
checked source. A successful source merge is not proof that either output has
been published. Record the exact source SHA, workflow run IDs, artifact digests,
and publication status for each deployment.

## 1. Workflow map

| Workflow | Trigger | Required evidence / output |
|---|---|---|
| [Check Mappa Verbi](.github/workflows/check.yml) | Pull request, every main push, manual dispatch | `test` and `CodeQL source analysis`; exact push also retains a checked Pages build for seven days |
| [Audit published Mappa Verbi](.github/workflows/published-audit.yml) | Explicit manual dispatch on main with exact source SHA and successful checked web push run ID | Read-only canonical live artifact and complete published browser verification; no signing/publishing, separate 15-minute runner |
| [Native mobile builds](.github/workflows/mobile.yml) | Relevant PR paths, every main push | `Android debug APK and offline emulator`, `iPhone unsigned simulator build`; debug/test artifacts, not distribution signing |
| [Android installable release](.github/workflows/android-release.yml) | PR to main, every main push, explicit recovery dispatch | PR validates a disposable synthetic-signed upgrade; main release waits for all four exact successful source/native jobs before signing and publishing |

Every main push, including a documentation-only update, triggers the native
checks and release queue. The native PR workflow has path filters; do not infer
native success from a job that did not run. Changes to archival texts can affect
the actual packaged app even under `documents/`. Verify those changes through
the reader, integrity and native tests. Review native PR path coverage when
adding new package inputs. A successful main gate requires actual completed
push checks, not PR checks, a skipped job, or another SHA.

Use a separate worktree for changes. Keep the original checkout and user data
untouched. Review dependencies, notices, source citations and archive integrity
with the corresponding code. Use normal protected PR merges, not a bypass.
Do not force-push protected history or replace published release assets.

## 2. Reproduce the source checks

Use Node.js 22, the lockfile, and a separate test browser/profile. See
[AGENTS.md](AGENTS.md) for repository guidance. The hosted workflow is the
authoritative gate. The following commands reproduce its main source steps.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm audit --audit-level=high --registry=https://registry.npmjs.org
python3 .github/ci/test-sarif.py
bash .github/ci/secret-scan.sh
npm test
MAPPAVERBI_BUILD_SOURCE="$(git rev-parse HEAD)" npm run build
export CHROME_PATH="$(command -v google-chrome)"
npm run test:browser
node tests/atlas.browser.mjs
node tests/atlas-refinement.browser.mjs
node tests/perspectives-panel.browser.mjs
node tests/migration.browser.mjs
```

Set `CHROME_PATH` to a known installed compatible Chrome executable if the
example command is not valid on that machine. Do not use a personal browser
profile or real journal. The browser test runs the production build with
synthetic records. A source SHA marker is valid only when the checkout is clean
and matches that SHA. Do not label a modified local build as a published commit.

The source workflow uses a checksum-verified Gitleaks tool to scan the tracked
snapshot with redacted results. It does not establish that Git history is clean.
The npm audit rejects high/critical advisories in the complete lockfile. The
pinned CodeQL action scans the full configured JavaScript/TypeScript scope
(`src`, `scripts`, `cli`, `vite.config.js`) with security-extended queries. It
writes local SARIF and the separate policy gate rejects malformed results,
error-level and high-severity findings. It does not upload SARIF or databases.
Review exact job logs and the gate outcome; a GitHub security API warning is
not a reason to increase workflow permissions. A clean scan is not proof that
all vulnerabilities are absent. Third-party Actions use commit SHA pins.

## 3. Offline and archival content

`npm run build` runs Vite and [offline.mjs](scripts/offline.mjs). It creates a
source marker `dist/release.json`, hashes the build inventory, and constructs a
scope-specific offline service worker. The canonical web path is `/mappaverbi/`.
Cache cleanup must affect only this scope; do not clear unrelated caches or
change the established `versevale:1` data namespace. Native sync uses
[mobile-bundle.mjs](scripts/mobile-bundle.mjs) to copy the checked assets and
remove the web service worker from the native bundle. Gzip content is renamed
with `.bin` in native packaging; the bytes are not recompressed.

The Bible corpus, source rights and attribution are documented in
[NOTICES](public/NOTICES.txt). Historical archive text loads lazily from
allowlisted bundled files. Integrity is checked before display. The
[historical document reader](docs/historical-document-reader.md) documents
provenance, rights, source/edition limits, and its focused regression tests.
Do not import an unverified edition, a protected translation without permission,
or archive text that fails its manifest. Missing sources must remain explicit.
Neither source checks nor an APK build independently prove scholarly accuracy.

## 4. Native checks and signing

See [mobile build instructions](mobile/README.md). The Android build uses JDK 21,
SDK 36, the checksum-pinned Gradle wrapper and a disposable API 35 emulator.
The test verifies real native WebView flows, offline behavior, relevant plugin
boundaries, immediate force-stop/relaunch preference persistence, and synthetic
study records. Run it only on one isolated throwaway emulator. Never use a
physical device or a personal journal as an automated test target.

The iPhone job uses macOS/Xcode, synchronizes the same source-derived assets,
compiles an unsigned simulator bundle, and verifies the expected bundle and
privacy configuration. This is not an App Store signed build, a physical-device
test, or proof of all iOS networking and lifecycle behavior. Android omits the
Internet permission and disables native HTTP/cookie plugins. iOS has no
corresponding Internet permission; the application does not initiate native
network requests, but the framework is not a complete network-isolation boundary.

The [Android release policy](release/README.md) is authoritative for production
signing, deterministic versions, immutable assets, and recovery. The gate
checks exact successful push runs against the protected first-parent main
history. The version code is `1000 + git rev-list --first-parent --count <source>`;
the tag is `android-v1.0.<versionCode>`. The queue holds up to 100 pending runs.
Older checked versions may publish later, but must not replace a newer latest
version. A PR never uses production signing credentials.

The signing environment is `mappaverbi-release`, restricted to main. The two
encrypted GitHub secret names are `MAPPAVERBI_RELEASE_KEYSTORE_B64` and
`MAPPAVERBI_RELEASE_PASSWORD`; the dedicated key alias is `mappaverbi-release`.
Do not copy credential values to source, command arguments, logs or artifacts.
The only committed signing identity is its [public fingerprint](release/signing-cert.sha256).
The signing job stages the keystore privately, verifies its public certificate,
signs, verifies sole v2/v3 signer and deletes the temporary key. The publication
job has `contents:write` but no access to signing secrets. It verifies every
published asset before marking the release complete. Keep the owner's encrypted
recovery copy separate from GitHub. Never replace the signing key to fix CI.

Validate a completed release using its three assets and the pinned Android SDK
`apksigner` and `aapt2` tools. Compare `release-metadata.json` against the exact
source, tag, package ID, code, checksum and certificate. Use
`sha256sum -c MappaVerbi.apk.sha256` and
`apksigner verify --print-certs MappaVerbi.apk`. Check non-debuggable package
metadata, no INTERNET permission, and APK bundled source marker. The synthetic
upgrade tests use a disposable signer, not the production signer; compare the
production fingerprint against the prior release for continuity. Old debug APKs
cannot upgrade in place to the dedicated release signer. Backups and data-loss
caveats are in the release policy. Do not uninstall or install on a user's device
without explicit approval.

## 5. Publish and verify GitHub Pages

Pages is served from the `gh-pages` branch root. There is no automatic Pages
push from the source workflow. Publication is a distinct, explicit operation.
Use an approved authenticated GitHub CLI and a clean disposable worktree; never
print auth tokens. Exact artifact name and source marker are mandatory.

```sh
repo=tbols2721/mappaverbi
source=$(gh api "repos/$repo/git/ref/heads/main" --jq .object.sha)
gh run list -R "$repo" --commit "$source" --workflow check.yml
gh run list -R "$repo" --commit "$source" --workflow mobile.yml
```

1. Confirm the intended repository and the exact main source. Inspect the exact
   push runs with `gh run view <run-id> -R "$repo" --json headSha,event,status,conclusion,jobs`.
   Require all four named real source and native jobs successful. Do not select
   an unrelated manual or PR result.
2. Download the successful web push artifact with
   `gh run download <web-run-id> -R "$repo" --name "mappaverbi-site-$source" --dir <new-empty-dir>`.
   Check that `release.json` identifies exactly that source. Inspect inventory
   for only expected regular build files; require `.nojekyll`, `sw.js`, and all
   expected offline assets, no symlinks, unexpected control files or extra content.
   Record sorted relative paths, file sizes and SHA-256 digests.
3. Fetch the current `gh-pages` tip and create a disposable linked worktree
   from it. Replace only the site files in that worktree with the verified
   artifact, including `.nojekyll`. Stage and compare the complete Git tree to
   the artifact inventory and byte hashes. Commit as a normal child of the
   current Pages tip. Do not delete or reset the source checkout.
4. Recheck that remote source `main` still equals `$source` and `gh-pages`
   still equals the staged commit's parent. If either advanced, stop and review
   rather than pushing a stale deployment. Push the exact prepared child with
   a normal non-force fast-forward to `refs/heads/gh-pages`.
5. Confirm GitHub Pages build status and exact deployed `gh-pages` commit using
   `gh api "repos/$repo/pages/builds/latest"`. Verify the canonical
   `https://tbols2721.github.io/mappaverbi/release.json` source marker and every
   served regular artifact file against the staged SHA-256 inventory. `.nojekyll`
   is a Pages control file, not a required served asset. Permit bounded time for
   Pages/CDN propagation; a stale marker is not a successful deployment.
6. Dispatch the dedicated read-only audit once the site bytes match and its
   workflow is present on the current checked main:
   `gh workflow run published-audit.yml -R "$repo" --ref main -f source_sha="$source" -f checked_run_id="<successful-web-push-run-id>"`.
   Identify the actual matching dispatch with the exact source SHA. Require its
   published audit job to pass; record the run and public URL. It requires
   the exact current main, successful web source and CodeQL checks, and exactly
   one unexpired site artifact from that push. It downloads the artifact by
   verified ID, checks GitHub's SHA-256 and byte size, extracts a bounded
   regular-file inventory and validates the release marker and exact release-mode
   changelog bytes against the checked first-parent source. The unchanged
   full published-browser test compares the canonical live marker, worker and
   static asset bytes before exercising the live reader using synthetic data.
   It rechecks current main and the canonical release marker after the audit
   to detect a concurrent source advance or Pages deployment. This workflow has
   an independent 15-minute job budget and never rebuilds, pushes, signs or publishes. It
   does not replace any required source/native check. Do not run it before
   the checked artifact is deployed. The previous `verify_published` input on
   `check.yml` is retired on current main: that workflow now runs source checks
   only, while the dedicated audit verifies the published artifact. For an
   older already-deployed source without `published-audit.yml`, use the same
   full standalone published browser suite against the exact checked artifact;
   distinguish this from a successful hosted audit. Do not mark a canceled or
   failed hosted audit passed. Diagnose the failure before a retry.

Artifact retention is seven days. Do not substitute a PR artifact, unreviewed
local build, or another SHA to make an expired artifact look current. Recover
by rerunning the exact successful main workflow or using an explicitly reviewed
and checked source. Do not force-push Pages. If a verified rollback is required,
review the specific older artifact/source and publish it as a new normal child
with the correct marker; use separate verification appropriate to that source.

## 6. Diagnose failures without weakening the gates

| Failure | Response |
|---|---|
| Dependency download or runner outage | Inspect the exact log. If infrastructure failed, rerun the same failed job after the issue resolves. Do not change dependency pins or use an untrusted mirror to pass. |
| Dependency, Gitleaks, SARIF or integrity gate fails | Stop publication. Fix the narrow cause on a branch and review a new exact candidate. Use redacted output; do not expose secrets or bypass findings. |
| Browser/native test fails or hangs | Use finite stage logs, synthetic fixtures and an isolated profile/emulator. Preserve assertions; diagnose the failed operation rather than adding arbitrary waits or disabling tests. |
| Required exact main check missing, skipped, canceled or timed out | No release. Recover the original exact failed run after resolving the blocker; never replace it with a different SHA or mark a skipped check successful. |
| Signing fingerprint, APK metadata, digest or tag mismatch | Stop. Do not publish, overwrite assets, rotate the key, or remove an immutable release. Follow exact draft recovery in the release policy only if existing bytes match. |
| Pages artifact/marker/live byte mismatch | Stop before publication where possible; inspect exact checked artifact, path, commit and serving status. Never report success until the canonical bytes and browser test pass. |
| User device differs from emulator | Record the platform and actual limitation. Preserve the user's data and current app. Do not claim device/store acceptance based on compilation or a synthetic fixture. |

The [release policy](release/README.md), [mobile runbook](mobile/README.md) and
[historical reader documentation](docs/historical-document-reader.md) remain the
component-specific references. Update this runbook when a workflow, required
check name, artifact, signing boundary, or deployment mechanism changes.


## Changelog acceptance

Maintain `release/changelog.json` and the generated `CHANGELOG.md` together.
See [release notes policy](release/README.md#version-matched-changelog).
Protected main build embeds the exact checked source/version, and Android
release packaging independently verifies the offline payload against canonical
notes before accessing the signing key. PR/debug/iPhone unsigned developer
builds do not claim publication. The verified signed APK supplies GitHub's
version-matched notes; the publisher compares the resulting body without
overwriting an immutable release. The dedicated published web verifier uses the
same exact release mode and full first-parent history to check the downloaded
artifact's changelog bytes; it does not rebuild the site.


### Native source Septuagint intake (1060)

The [Brenton reader source/rights and reproduction guide](docs/brenton-import/reader.md) records exact archival pins, 104 compressed book assets, local source-only and actual runtime tests. Native packaging uses the existing .gz → identical .bin adapter, no new permission, dependency, secret or service. The [precache budget](docs/precache-budget.md) records the exact checked 1059 predecessor and the unique 1060 full-corpus 4 MiB incremental allowance; every other release retains the 1 MiB default. Normal independent PR artifact inspection, exact main gate, prior signer and signed upgrade checks remain mandatory.

The iPhone job additionally runs an actual source-native Brenton UI gate on an installed, fresh iPhone simulator with standard XCTest. Both the ordinary unsigned simulator archive and the tested native app must contain the exact source marker and all 104 byte-identical Brenton assets. The separate simulator-local XCTest runner may use ad hoc signing only; the existing unsigned archive, Android signing keys and release steps are unchanged. A successful UI test, not merely compile or package presence, is required. The synthetic result bundle has two-day artifact retention; an absent/skipped/failed test fails the job. See the [reader's runtime evidence and benchmark method](docs/brenton-import/reader.md#native-iphone-runtime-acceptance). No physical iPhone claim.

The hosted web `test` job has a 15-minute outer infrastructure timeout. In PR
56 [run 53318125585, job 165120295079](https://github.com/tbols2721/mappaverbi/actions/runs/53318125585/job/165120295079), the former 10-minute limit
ended the job after 602 seconds (15:32:52Z–15:42:54Z on 2027-01-02) with the
final conclusion cancelled, even though every individual test, exact
release-mode PR ZIP upload, identity check and cleanup step succeeded.
The bound allows reasonable hosted-runner variance while still failing
a hung job. All individual test deadlines, assertions, named required
checks, permissions, dependency pins, exact artifact verification, release
budget and signing/publishing gates remain unchanged. A cancelled job is
not accepted as a successful required check.
