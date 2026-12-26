# VibeCheck

VibeCheck scans a JavaScript or TypeScript app for common security problems and
writes a report listing what it checked, what it found, and what it did not
check. It is meant for apps built with AI coding tools.

## Status

This version has the CLI scanner pipeline:

- shallow clone or local directory copy into a temporary work area
- Gitleaks, Semgrep, and OSV-Scanner run inside the `vibecheck-scanner` Docker image
- secret redaction across findings and scanner errors
- markdown and JSON reports with scan status, checked/not-checked lists, and disclaimers

Not in this version yet: AI-written explanations for findings, `AGENTS.md`
local-agent setup, the FastAPI web app, SQLite job queue, and background worker.
The `--no-llm` flag is accepted for forward compatibility; the LLM pass is not
wired in yet, so the report shows scanner output only.

## Requirements

- Python 3.11 or newer and [uv](https://docs.astral.sh/uv/)
- Docker with a running daemon
- Network access for the first image build (downloads scanner binaries and the OSV database)

Scans themselves run a container with `--network=none`.

## Setup

```sh
git clone git@github.com:vessel-69/vibecheck.git
cd vibecheck
uv sync
docker build -t vibecheck-scanner docker/scanner
```

## Usage

```sh
uv run vibecheck scan <target> [--format md|json] [--no-llm]
```

`<target>` is either a local directory or a public GitHub URL:

```sh
uv run vibecheck scan ./my-app
uv run vibecheck scan https://github.com/owner/repo --format md
uv run vibecheck scan ./my-app --format json
```

Options:

| Flag | Default | Meaning |
| --- | --- | --- |
| `--format` | `md` | Output format: `md` or `json` |
| `--no-llm` | off | Skip the AI reviewer; accepted now, effect starts when the LLM pass lands |

Exit codes: `0` for complete or partial scans, `1` for a failed scan or a target
error. Target errors go to stderr.

A partial scan includes the warning `This scan did not finish — do not treat it
as a pass.` Every report ends with `No findings does not mean the app is
secure.`

JSON output includes `status`, `generated_at`, `findings`, `dismissed`,
`checked`, `not_checked`, `warnings`, `disclaimer`, `llm_enabled`, and
`llm_provider`.

## What it checks

- Gitleaks: hardcoded secrets in files
- Semgrep: a fixed Semgrep ruleset for JavaScript and TypeScript
- OSV-Scanner: known vulnerable npm packages from the lockfile

## What it does not check

- broken access rules
- logic flaws
- runtime behavior
- non-JS/TS code

It is a static scanner, not a penetration test. It does not run the app or
probe live websites, and a clean report is not proof that an app is secure.

## How a scan runs

1. A GitHub URL is validated as `https://github.com/{owner}/{repo}` and cloned
   with `git clone --depth 1 --no-tags` into a fresh temp directory under
   `DATA_DIR`. A local directory is copied into a temp directory; symlinks are
   skipped and the copy is capped at `MAX_REPO_MB`.
2. Files named `.gitleaks.toml`, `.gitleaksignore`, `.semgrepignore`, and
   `osv-scanner.toml` are deleted from the copy at any depth so a repo cannot
   suppress its own findings.
3. Each scanner runs through `docker run --rm --network=none --read-only
   --tmpfs /tmp --memory=1g --cpus=1 --pids-limit=128 --cap-drop=ALL
   --security-opt no-new-privileges --user <uid>:<gid> -e HOME=/tmp
   -v <workdir>:/src:ro -v <out_dir>:/out vibecheck-scanner <job>`.
4. Secret values reported by Gitleaks are masked as `[REDACTED:<rule_id>]` in
   all findings and scanner error text before a report is built.
5. Temp work and output directories are removed in `finally`, on success and on
   error. Local directories are never changed or deleted.

## Configuration

Environment variables read by `vibecheck.config.load_config`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATA_DIR` | `~/.local/share/vibecheck` | Temp work and output directories |
| `SCANNER_IMAGE` | `vibecheck-scanner` | Docker image name |
| `MAX_REPO_MB` | `100` | Maximum size of a cloned or copied repo |
| `CLONE_TIMEOUT_S` | `60` | Clone timeout |
| `SCAN_TIMEOUT_S` | `120` | Per-scanner container timeout |
| `OSV_STALE_DAYS` | `14` | OSV offline database age that marks the scan partial |

Other fields in `Config` are placeholders for planned web and LLM work.

## Development

Run unit tests:

```sh
uv run pytest -q -m "not e2e"
```

Run end-to-end tests (requires Docker; builds `vibecheck-scanner` if missing and
scans `tests/fixtures/vuln_app`):

```sh
uv run pytest -q -m e2e
```

Run everything:

```sh
uv run pytest -q
```

Main modules:

- `vibecheck/config.py`: environment-backed settings
- `vibecheck/fetch.py`: GitHub URL validation, shallow clone, size and timeout caps
- `vibecheck/scan.py`: pipeline orchestration and cleanup
- `vibecheck/sandbox.py`: Docker run arguments, timeout handling, ownership setup
- `vibecheck/scanners/`: per-tool JSON parsers and runner adapters
- `vibecheck/redact.py`: secret masking
- `vibecheck/report.py`: report model and markdown renderer
- `vibecheck/cli.py`: command-line entry point
- `docker/scanner/`: scanner image and bundled rules

## License

MIT. See `LICENSE`.
