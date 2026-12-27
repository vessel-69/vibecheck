# VibeCheck

VibeCheck is a static security scanner for JavaScript and TypeScript apps, including apps built with AI coding tools. It looks for hardcoded secrets, vulnerable npm packages, and risky code patterns, then writes a report that lists what ran, what it found, and what it skipped.

It reads your code but does not run the app. The scanners run in a Docker container with no network access, and the report tells you when a check fails or does not finish.

## Status

The local CLI is what works today. Hosted web scanning is planned, not built yet. The current settings for hosted mode exist in `Config`, but they do nothing in local CLI mode. The frontend is a static landing and install page until the web backend is built.

## Why use it

- Catch API keys, tokens, and credentials before pushing or sharing a repo.
- Check lockfiles against the OSV vulnerability database.
- Find common JavaScript and TypeScript risks with a fixed Semgrep ruleset.
- Keep scan limits visible. Skipped checks and scanner failures show up in the report instead of looking like a clean result.
- Run the scanners locally in a locked-down container. With `--no-llm`, no code leaves your machine for an LLM.
- Get plain-language explanations and fix prompts when you enable the optional AI reviewer.

VibeCheck is a static scanner, not a penetration test. It does not run your app, probe live websites, or prove that an app is secure.

## Features

- Targets a local directory or a public GitHub repository.
- Clones GitHub targets at depth 1 into a temporary directory, checks the size limit, and deletes the copy after the scan.
- Deletes repository copies of `.gitleaks.toml`, `.gitleaksignore`, `.semgrepignore`, and `osv-scanner.toml` before scanning so a repo cannot suppress its own findings.
- Runs Gitleaks, Semgrep, and OSV-Scanner inside the `vibecheck-scanner` Docker image.
- Runs scanner containers with `--network=none`, a read-only source mount, dropped capabilities, memory and CPU limits, and a process limit.
- Masks Gitleaks secrets as `[REDACTED:<rule_id>]` in findings and scanner errors before report generation or AI requests.
- Supports markdown and JSON reports with scan status, checked and not-checked lists, warnings, and a disclaimer.
- Supports optional AI explanations from an OpenAI-compatible API. Failed or malformed responses leave the raw scanner findings in place.
- Cleans up temporary work and output directories on success and on error. Local directories are never changed or deleted.

## What it checks

- Gitleaks: hardcoded secrets in files.
- Semgrep: a fixed ruleset for JavaScript and TypeScript risks.
- OSV-Scanner: known vulnerable npm packages from the lockfile.

## What it does not check

- Broken access rules.
- Logic flaws.
- Runtime behavior.
- Non-JavaScript or non-TypeScript code.

## Install

See [SETUP.md](SETUP.md) for installation from PyPI or npm, the Docker image build, source setup, configuration, frontend development, and tests.

## How to use

Run a scan on a local directory or public GitHub repository:

```sh
vibecheck scan ./my-app
vibecheck scan https://github.com/owner/repo --format md
vibecheck scan ./my-app --format json
```

Both `vibecheck` and `vibecheck-api` run the CLI. If you are running from a source checkout, prefix commands with `uv run`, for example `uv run vibecheck scan ./my-app`.

### Options

| Flag | Default | Meaning |
| --- | --- | --- |
| `--format` | `md` | Output format: `md` or `json` |
| `--no-llm` | off | Skip the built-in AI reviewer. No findings are sent to `LLM_BASE_URL`, and the report shows scanner output only. |

Exit codes: `0` for complete or partial scans, `1` for a failed scan or a target error. Target errors go to stderr.

A partial scan includes a warning that the scan did not finish and must not be treated as a pass. Every report ends with `No findings does not mean the app is secure.`

JSON output includes `status`, `generated_at`, `findings`, `dismissed`, `checked`, `not_checked`, `warnings`, `disclaimer`, `llm_enabled`, and `llm_provider`.

### Free explanations

Two free ways to get plain-language explanations:

1. **OpenCode free models:** run `vibecheck scan <target> --no-llm --format json` inside OpenCode and let a free model explain the report using `AGENTS.md`. VibeCheck makes no LLM call in this route. The agent reads the scan output and repository.
2. **Your own API key:** set `LLM_API_KEY` to a key from an OpenAI-compatible provider such as OpenRouter, then leave `--no-llm` off. Defaults are `LLM_BASE_URL=https://openrouter.ai/api/v1` and `LLM_MODEL=openrouter/free`. Override either value for another provider. Free tiers may train on what you send, so check the provider's terms.

Without `LLM_API_KEY`, or with `--no-llm`, the built-in reviewer does not run. `llm_enabled` is `false`, no LLM request is made, and findings show raw scanner output plus a generic `fix_prompt`.

## Privacy and data sent

With `--no-llm`, VibeCheck makes no LLM request. Scanner containers run with `--network=none`. VibeCheck itself uses the network only to clone a GitHub URL you pass and to fetch scanner downloads during `docker build`.

Without `--no-llm`, if `LLM_API_KEY` is set, VibeCheck sends up to `MAX_EXPLAINED_FINDINGS` findings to the OpenAI-compatible API at `LLM_BASE_URL` using `LLM_MODEL`. That includes code snippets from the scanned files. Gitleaks secrets are masked as `[REDACTED:<rule_id>]` before anything is sent to the LLM. The request goes directly from your machine to that provider.

VibeCheck sends nothing, but your agent sends what it reads to its model, and some free models train on it.

The website uses Cloudflare Turnstile to verify human visitors before serving page content. The check runs through Cloudflare and sets a signed cookie in your browser for 12 hours. The local CLI and scanner do not use Turnstile.

## How a scan runs

1. A GitHub URL is validated as `https://github.com/{owner}/{repo}` and cloned with `git clone --depth 1 --no-tags` into a fresh temporary directory under `DATA_DIR`. A local directory is copied into a temporary directory. Symlinks are skipped and the copy is capped at `MAX_REPO_MB`.
2. Files named `.gitleaks.toml`, `.gitleaksignore`, `.semgrepignore`, and `osv-scanner.toml` are deleted from the copy at any depth.
3. Each scanner runs through `docker run --rm --network=none --read-only --tmpfs /tmp --memory=1g --cpus=1 --pids-limit=128 --cap-drop=ALL --security-opt no-new-privileges --user <uid>:<gid> -e HOME=/tmp -v <workdir>:/src:ro -v <out_dir>:/out vibecheck-scanner <job>`.
4. Secret values reported by Gitleaks are masked as `[REDACTED:<rule_id>]` in all findings and scanner error text before a report is built.
5. If the built-in reviewer is enabled, findings are sorted with Gitleaks first, then by severity. Up to `MAX_EXPLAINED_FINDINGS` findings are sent for JSON explanations. Failed, malformed, or stray responses leave findings as raw scanner results and mark them as unexplained.
6. Temporary work and output directories are removed in `finally`, on success and on error. Local directories are never changed or deleted.

## Configuration and development

Environment variables, LLM configuration, frontend development, and test commands are in [SETUP.md](SETUP.md). The main modules are:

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

## Security and license

Report security issues through the [security policy](SECURITY.md). The project is MIT licensed. See [LICENSE](LICENSE).
