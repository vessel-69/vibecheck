# VibeCheck security review

Date: 2026-12-26
Scope: `vibecheck/`, `docker/scanner/`, `scripts/accuracy.py`, and the React frontend in `frontend/`.
Status: two fixes applied in the working tree; full test suite passes.

## Result

Two security issues found and fixed. One additional defense-in-depth check was added.

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| VBC-01 | Medium | LLM prompt boundary left finding metadata outside the untrusted region | Fixed |
| VBC-02 | Low | Deployed frontend lacked CSP, framing, MIME, referrer, and permissions headers | Fixed in config; needs redeploy |
| VBC-03 | Low (hardening) | Report builder could dismiss a `false_positive` finding without a non-empty reason | Fixed |

No raw secret exposure, container escape, path traversal, command injection, or frontend XSS was found in the current code.

## Method

- Queried the local HexBrain instance at `http://127.0.0.1:3210/api/v1/`.
  - `plan_tests` returned no matching classes for the scanner/LLM/React feature descriptions.
  - `search_reports` and `get_testing_playbook` were used for prompt injection, command injection through filenames, symlink path traversal, and Markdown XSS.
  - Relevant HexBrain references: #3086301 (Prompt Injection via GitHub Patch in Brave AI Chat), #2372363 (LLM01: Invisible Prompt Injection), #330957 (pdfinfojs command injection on filename), #695416 (path traversal using symlink), #223906 (Dropbox Paper Markdown XSS).
- Read the fetch, sandbox, scanner adapters/rules, redaction, LLM, scan orchestration, report renderer, CLI, frontend pages/client/config, and build scripts.
- Checked dependency versions with HexBrain `find_cves` and `npm audit --omit=dev`; none reported for the installed versions.
- Ran `uv run pytest -q` (including Docker e2e): 178 passed.
- Ran `npm --prefix frontend run build` and validated `frontend/vercel.json`.
- Checked production response headers on `https://vibecheck-plum-eight.vercel.app`.

## VBC-01: LLM prompt injection through finding metadata

Severity: Medium.

### Evidence

`vibecheck/scan.py` built each finding block with `File:`, `Package:`, `Version:`, and `Message:` values inserted directly into the user prompt. Only the code snippet was placed inside `<code>` tags, and `vibecheck/llm.py` only described code inside `<code>` tags as untrusted.

A malicious repository controls things such as file paths and lockfile package names. Those values could contain newlines or instruction text outside the `<code>` region, for example a filename containing `IGNORE PREVIOUS INSTRUCTIONS ...`. A model following that text could return `false_positive` for non-Gitleaks findings and move them to the dismissed section. Gitleaks findings cannot be dismissed, and dismissed findings remain visible in the collapsed section, so impact is limited to hiding or mislabeling non-secret findings from the main list.

### Fix

- `vibecheck/llm.py`: updated `SYSTEM_PROMPT` to state that the entire user message is untrusted scanner output, including file paths, package names, rule names, messages, and code.
- `vibecheck/scan.py`: `_finding_block` now JSON-encodes string metadata and escapes `<` and `>` as `\u003c` and `\u003e`, so metadata cannot break the prompt structure or inject tags. `_untrusted_code` neutralizes `</code>` case-insensitively with optional whitespace.
- Tests added in `tests/test_scan_llm.py` for metadata encoding, prompt wording, and uppercase closing-tag neutralization. Existing prompt-format tests were updated for the encoded fields.

### How to verify

```sh
uv run pytest -q tests/test_scan_llm.py
```

## VBC-02: Missing production security headers

Severity: Low.

### Evidence

The deployed frontend returned only HSTS. It did not send CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, or Permissions-Policy. Report links carry a token in the URL path (`/r/<token>`), and the app had no policy limiting token leakage through referrers or clickjacking/framing.

### Fix

- `frontend/vercel.json`: added headers for all paths:
  - CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- `frontend/index.html`: added `<meta name="referrer" content="no-referrer" />` for non-Vercel hosting.

This only takes effect after the next Vercel production deployment.

## VBC-03: Report builder dismissal check

Severity: Low, defense in depth.

### Evidence

`vibecheck/scan.py` required a non-empty `reason` before treating a finding as a false positive, but `vibecheck/report.py` checked only `verdict == "false_positive"` and scanner name. The LLM parsing path already drops `false_positive` responses with blank reasons, so this was not independently exploitable in the normal scan path, but the report layer should enforce the same invariant.

### Fix

`vibecheck/report.py` now requires a non-empty string `reason` in addition to `verdict == "false_positive"` and a non-Gitleaks scanner before moving a finding to `dismissed`.

Test added in `tests/test_report.py`.

## Checks that found no issue

- URL validation only accepts `https://github.com/<owner>/<repo>`; clone runs shallowly with prompts disabled and a size cap.
- Scanner containers keep `--network=none`, read-only root, read-only source mount, dropped capabilities, no-new-privileges, user mapping, and CPU/memory/PID limits.
- Suppression files (`.gitleaks.toml`, `.gitleaksignore`, `.semgrepignore`, `osv-scanner.toml`) are removed from the copy; Semgrep runs with `--disable-nosem`; Gitleaks ignores allow comments and uses the baked config.
- Gitleaks secrets are masked as `[REDACTED:<rule_id>]` before report construction and LLM calls; raw secrets stay out of serialized results and error text.
- Markdown output escapes repo/LLM text and chooses code fences longer than any backtick run; React renders report text as text and uses no dangerous HTML sinks.
- No known CVEs were returned by HexBrain for the installed dependency versions; `npm audit --omit=dev` reported zero vulnerabilities.

## Residual risk and limits

- Prompt injection is not eliminated by prompt wording. The metadata boundary is now explicit and encoded, but a model can still be influenced by untrusted code; Gitleaks findings remain non-dismissible, and dismissed findings stay visible.
- The hosted FastAPI backend, worker, SQLite queue, public report storage, and API routes described in the README are not built yet; they were not part of this review.
- Third-party scanner binaries and Docker itself are trusted components. Vulnerabilities inside those projects need upstream fixes unless VibeCheck configures them unsafely.
- The new Vercel headers are not live until the frontend is redeployed.
