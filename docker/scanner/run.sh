#!/bin/sh
set -eu

job="${1:-}"

case "$job" in
  semgrep)
    semgrep scan \
      --config /opt/semgrep-rules \
      --disable-nosem \
      --metrics=off \
      --disable-version-check \
      --json \
      /src > /out/semgrep.json
    ;;
  gitleaks)
    gitleaks dir /src \
      --config /opt/gitleaks/gitleaks.toml \
      --ignore-gitleaks-allow \
      --gitleaks-ignore-path /opt/gitleaks/.gitleaksignore \
      --no-banner \
      --report-format json \
      --report-path /out/gitleaks.json
    ;;
  osv)
    cp /opt/osv-db/date /out/osv-db-date
    OSV_SCANNER_LOCAL_DB_CACHE_DIRECTORY=/opt/osv-db \
      osv-scanner scan source \
      --offline \
      --recursive \
      --no-ignore \
      --format json \
      --output-file /out/osv.json \
      /src
    ;;
  *)
    echo "unknown job: $job" >&2
    exit 2
    ;;
esac
