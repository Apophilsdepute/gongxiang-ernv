#!/usr/bin/env bash
# AUTH-DEMO-FINAL-POLISH: builds the lightweight runtime packages and the separate engineering evidence archive from
# the COMMITTED candidate (a clean tree is required). Run on Linux with Node 24:
#
#   bash scripts/package-release.sh [output directory, default release-packages/]
#
# Runtime packages hold only what is needed to run: the built client (dist/), the server-side source, production
# dependencies, the notices and the operational documents. Never included: tests, historical documents, recordings,
# the private or source artwork (assets-source/), any data folder or database, .env files, secrets, event codes or
# visitor data. The production dependencies are pure JavaScript, so the Linux-built node_modules also runs on Windows.
set -euo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd)
OUT=${1:-$REPO/release-packages}
SHA=$(git -C "$REPO" rev-parse --short HEAD)
FULL=$(git -C "$REPO" rev-parse HEAD)
test -z "$(git -C "$REPO" status --porcelain)" || { echo "working tree not clean"; exit 1; }
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
git -C "$REPO" archive --format=tar HEAD | tar -x -C "$STAGE/"
(cd "$STAGE" && npm ci --no-audit --no-fund >/dev/null && npm run build >/dev/null && rm -rf node_modules && npm ci --omit=dev --no-audit --no-fund >/dev/null)

RUNTIME_DOCS=(docs/release/CLASSROOM_RELEASE.md docs/release/OWNER_CHECKLIST.md docs/release/AUDIENCE_RUNBOOK.md docs/release/ASSET_MANIFEST.md docs/release/FINAL_POLISH_REPORT.md)
mkdir -p "$OUT"
for kind in presenter audience; do
  D=$(mktemp -d)
  R=$D/qzz-$kind
  mkdir -p "$R/docs/release" "$R/src"
  cp -a "$STAGE/dist" "$STAGE/node_modules" "$STAGE/package.json" "$STAGE/package-lock.json" "$STAGE/NOTICE.md" "$STAGE/THIRD_PARTY_NOTICES.md" "$R/"
  # Server side only: the client source is already built into dist/.
  for d in server store domain presentation audience demo; do cp -a "$STAGE/src/$d" "$R/src/"; done
  for f in "${RUNTIME_DOCS[@]}"; do cp "$STAGE/$f" "$R/docs/release/"; done
  if [ $kind = presenter ]; then
    printf 'qzz final-polish candidate (presenter, Windows)\ncommit %s\nbuilt %s\nInstall into a NEW folder (e.g. C:\\qzz-final); never over C:\\qzz-classroom.\nSteps: docs/release/FINAL_POLISH_REPORT.md section "Windows presenter".\nNo database is included: run npm run presentation:build first.\n' "$FULL" "$(date -u +%FT%TZ)" > "$R/RELEASE.txt"
    NAME=qzz-presenter-final-$SHA.zip
    rm -f "$OUT/$NAME"
    (cd "$D" && zip -qr -X "$OUT/$NAME" qzz-presenter)
  else
    printf 'qzz final-polish candidate (audience instance, Linux)\ncommit %s\nbuilt %s\nSteps: docs/release/AUDIENCE_RUNBOOK.md and docs/release/FINAL_POLISH_REPORT.md section "Linux audience".\nNo database, event code or secret is included.\n' "$FULL" "$(date -u +%FT%TZ)" > "$R/RELEASE.txt"
    NAME=qzz-audience-final-$SHA.tar.gz
    rm -f "$OUT/$NAME"
    tar -C "$D" --owner=0 --group=0 -czf "$OUT/$NAME" qzz-audience
  fi
  rm -rf "$D"
done

# The engineering evidence archive: screenshots, recordings, reports (never shipped with the runtime).
EV=qzz-evidence-final-$SHA.zip
rm -f "$OUT/$EV"
(cd "$STAGE" && zip -qr -X "$OUT/$EV" docs/release)
cd "$OUT" && sha256sum "qzz-presenter-final-$SHA.zip" "qzz-audience-final-$SHA.tar.gz" "$EV" | tee "SHA256SUMS-final-$SHA.txt" && ls -la "qzz-presenter-final-$SHA.zip" "qzz-audience-final-$SHA.tar.gz" "$EV"
