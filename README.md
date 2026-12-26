# VibeCheck

VibeCheck scans a JavaScript or TypeScript app for common security problems and
writes a report listing what it checked, what it found, and what it did not
check. It is meant for apps built with AI coding tools.

## Status

Local CLI mode is what runs today:

- shallow clone or local directory copy into a temporary work area
- Gitleaks, Semgrep, and OSV-Scanner run inside the `vibecheck-scanner` Docker image
- secret redaction across findings and scanner errors
- optional AI-written explanations from an OpenAI-compatible LLM API, with
  prompt-injection defense and a raw scanner fallback
- markdown and JSON reports with scan status, checked/not-checked lists, and disclaimers

Hosted web mode is planned, not built yet: the FastAPI app, SQLite job queue,
background worker, public report URLs, per-IP and global scan limits, and
report retention. The settings for it exist in `Config`, but they do nothing in
the local CLI today.

## Install

Install the CLI from PyPI:

```sh
pip install vibecheck-api
```

`pipx install vibecheck-api` and `uv tool install vibecheck-api` also work. The
package provides `vibecheck` and `vibecheck-api` commands. Scanning still needs
Docker and the `vibecheck-scanner` image built once from `docker/scanner` (see
[Setup](#setup)).

## Requirements

- Python 3.11 or newer
- [uv](https://docs.astral.sh/uv/), needed for the source checkout commands and the npm wrapper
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
| `--no-llm` | off | Skip the built-in AI reviewer; no findings are sent to `LLM_BASE_URL` and the report shows scanner output only |

Exit codes: `0` for complete or partial scans, `1` for a failed scan or a target
error. Target errors go to stderr.

A partial scan includes the warning `This scan did not finish — do not treat it
as a pass.` Every report ends with `No findings does not mean the app is
secure.`

Without `LLM_API_KEY`, or with `--no-llm`, the built-in reviewer does not run:
`llm_enabled` is `false`, no LLM request is made, and findings show the raw
scanner output plus a generic `fix_prompt`.

JSON output includes `status`, `generated_at`, `findings`, `dismissed`,
`checked`, `not_checked`, `warnings`, `disclaimer`, `llm_enabled`, and
`llm_provider`.

## Free explanations

Two free routes to get plain-language explanations:

1. **OpenCode free models:** run `uv run vibecheck scan <target> --no-llm --format json` inside OpenCode and let one of its free models explain the report, following `AGENTS.md`. VibeCheck makes no LLM call in this route; the agent reads the scan output and repository.
2. **Your own free API key:** set `LLM_API_KEY` to a free key from an OpenAI-compatible provider such as OpenRouter, and omit `--no-llm`. Defaults are `LLM_BASE_URL=https://openrouter.ai/api/v1` and `LLM_MODEL=openrouter/free`; override either for another provider. Free tiers may train on what you send, so check the provider's terms.

## Privacy and data sent

With `--no-llm`, VibeCheck makes no LLM request. Scanner containers run with
`--network=none`. VibeCheck itself uses the network only to clone a GitHub URL
you pass and to fetch scanner downloads during `docker build`.

Without `--no-llm`, if `LLM_API_KEY` is set, VibeCheck sends up to
`MAX_EXPLAINED_FINDINGS` findings to the OpenAI-compatible API at
`LLM_BASE_URL` using `LLM_MODEL`. That includes code snippets from the scanned
files. Gitleaks secrets are masked as `[REDACTED:<rule_id>]` before anything is
sent to the LLM. The request goes directly from your machine to that provider.

VibeCheck sends nothing, but your agent sends what it reads to its model, and some free models train on it.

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
5. If the built-in reviewer is enabled, findings are sorted with Gitleaks
   first, then by severity, and up to `MAX_EXPLAINED_FINDINGS` are sent for
   JSON explanations. Failed, malformed, or stray responses leave findings as
   raw scanner results; the report labels them as unexplained.
6. Temp work and output directories are removed in `finally`, on success and on
   error. Local directories are never changed or deleted.

## Configuration

Environment variables read by `vibecheck.config.load_config`:

| Variable | Default | Used by | Purpose |
| --- | --- | --- | --- |
| `DATA_DIR` | `~/.local/share/vibecheck` | CLI, planned web | Temp work/output directory; the DB path is `DATA_DIR/vibecheck.db` |
| `SCANNER_IMAGE` | `vibecheck-scanner` | CLI | Docker image name |
| `MAX_REPO_MB` | `100` | CLI | Maximum size of a cloned or copied repo |
| `MAX_EXPLAINED_FINDINGS` | `10` | CLI | Maximum findings sent to the built-in LLM reviewer |
| `MAX_LLM_REQUESTS_PER_DAY` | `50` | Planned web | Daily cap on LLM requests |
| `MAX_SCANS_PER_IP_PER_DAY` | `5` | Planned web | Daily scan cap per hashed IP |
| `MAX_SCANS_PER_DAY_GLOBAL` | `30` | Planned web | Daily scan cap for the service |
| `IP_HASH_SALT` | unset | Planned web | Salt for hashing client IPs |
| `TRUST_CF_HEADER` | `false` | Planned web | Trust the Cloudflare client IP header |
| `LLM_BASE_URL` | `https://openrouter.ai/api/v1` | CLI | OpenAI-compatible API base URL |
| `LLM_API_KEY` | unset | CLI | API key that enables the built-in LLM reviewer |
| `LLM_MODEL` | `openrouter/free` | CLI | Model name sent in LLM requests |
| `LLM_MAX_OUTPUT_TOKENS` | `4000` | CLI | Maximum output tokens per LLM request |
| `SCAN_TIMEOUT_S` | `120` | CLI | Per-scanner container timeout |
| `CLONE_TIMEOUT_S` | `60` | CLI | Clone timeout |
| `REPORT_RETENTION_DAYS` | `7` | Planned web | How long hosted reports are retained |
| `OSV_STALE_DAYS` | `14` | CLI | OSV offline database age that marks the scan partial |

`DB_PATH` is not an environment variable. `Config.db_path` is derived as
`DATA_DIR/vibecheck.db` for the planned web mode. `TRUST_CF_HEADER` treats `1`,
`true`, `yes`, and `on` as true (case-insensitive). "Planned web" variables are
already in `Config` but are not used by the CLI today.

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
- `vibecheck/llm.py`: OpenAI-compatible LLM client, explanation schema, injection defense
- `vibecheck/report.py`: report model and markdown renderer
- `vibecheck/cli.py`: command-line entry point
- `docker/scanner/`: scanner image and bundled rules

## License

MIT. See `LICENSE`.
