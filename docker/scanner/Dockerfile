# syntax=docker/dockerfile:1
# Tool versions pinned to what was tested on 2026-12-26:
#   semgrep 1.190.0 (PyPI)
#   gitleaks v8.30.1 (linux x64 release tarball)
#   osv-scanner v2.8.1 (linux amd64 release binary)
# Bundled Semgrep rules are project-owned MIT-licensed rules (see
# semgrep-rules/LICENSE); the upstream semgrep-rules repository is under the
# Semgrep Rules License, which forbids making rules available as a service.
FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONDONTWRITEBYTECODE=1

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl python3 python3-venv \
 && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/semgrep-venv \
 && /opt/semgrep-venv/bin/pip install --no-cache-dir semgrep==1.190.0 \
 && ln -s /opt/semgrep-venv/bin/semgrep /usr/local/bin/semgrep

RUN curl -fsSL --retry 3 -o /tmp/gitleaks.tar.gz \
      https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz \
 && tar -xzf /tmp/gitleaks.tar.gz -C /usr/local/bin gitleaks \
 && rm /tmp/gitleaks.tar.gz

RUN curl -fsSL --retry 3 -o /usr/local/bin/osv-scanner \
      https://github.com/google/osv-scanner/releases/download/v2.8.1/osv-scanner_linux_amd64 \
 && chmod 0755 /usr/local/bin/osv-scanner

# Bake the OSV npm offline database (the scanner only scans JS/TS lockfiles).
RUN mkdir -p /opt/osv-db/osv-scalibr/npm \
 && curl -fsSL --retry 3 -o /opt/osv-db/osv-scalibr/npm/all.zip \
      https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip \
 && date -u +%Y-%m-%d > /opt/osv-db/date

COPY semgrep-rules /opt/semgrep-rules
COPY gitleaks.toml /opt/gitleaks/gitleaks.toml
RUN touch /opt/gitleaks/.gitleaksignore
COPY run.sh /usr/local/bin/run.sh
RUN chmod 0755 /usr/local/bin/run.sh

WORKDIR /
ENTRYPOINT ["/usr/local/bin/run.sh"]
