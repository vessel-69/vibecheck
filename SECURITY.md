# Security policy

VibeCheck is a static scanner for JavaScript and TypeScript code. It reads
repositories and reports findings. It does not run the scanned app.

## Reporting a vulnerability

Report security bugs in VibeCheck privately through GitHub's private
vulnerability reporting:

https://github.com/vessel-69/vibecheck/security/advisories/new

You can also use the **Security** tab of the repository and choose **Report a
vulnerability**. Do not open a public issue with vulnerability details.

Please include:

- what you found and why it is a security problem
- the commit or branch you tested
- steps to reproduce, with a minimal example
- what an attacker would need access to and what they could do
- any suggested fix or mitigation

Use synthetic credentials and fake keys in your reproduction. Do not paste
live secrets, access tokens, or other people's data into a report. If you find
a real credential exposed by VibeCheck, revoke and replace it first.

Maintainers review reports as time allows. We will coordinate a fix and
disclosure with you. If you want credit, say so in the report; we will name
you in the advisory if you ask.

## Supported versions

VibeCheck is pre-1.0 (`0.1.0`). Security fixes target the `main` branch. There
are no long-term support branches or security backports.

## Scope

In scope:

- a raw secret value from any scanner reaching report output, terminal
  output, or an LLM request instead of `[REDACTED:<rule_id>]`
- a scanner escaping the intended container restrictions or gaining network
  access while scanning a repository
- command or argument injection, path traversal, or writes outside the
  temporary scan directories
- a prompt injection that causes a Gitleaks finding to be dismissed, or makes
  the report hide a finding it should show
- cross-site scripting or report token leakage in the deployed frontend or
  future hosted report routes
- vulnerabilities in VibeCheck's own code or configuration that weaken the
  properties described below

Out of scope:

- findings produced for a repository you asked VibeCheck to scan. Those are
  scanner output, not a vulnerability in VibeCheck
- missing findings, false positives, or incomplete scan coverage, unless they
  come from a security defect in VibeCheck
- vulnerabilities in Gitleaks, Semgrep, OSV-Scanner, Docker, or another
  dependency, unless VibeCheck's own sandbox or configuration makes the issue
  exploitable in a new way
- denial of service, rate-limit bypass, brute force, or spam against the
  deployed frontend or any service
- attacks that require a compromised local machine, a malicious Docker daemon,
  or control of environment variables or local files
- social engineering or testing against repositories, accounts, or systems you
  do not own or lack permission to test

## Security model

- VibeCheck never executes repository code. The scanners read source files and
  lockfiles.
- Scans run inside `vibecheck-scanner` with no network, a read-only root,
  dropped capabilities, no-new-privileges, and CPU, memory, and PID limits.
  The scanned copy is mounted read-only.
- Symlinks are skipped when copying a local directory, and the copy is capped
  at `MAX_REPO_MB`. GitHub targets are restricted to public repository URLs and
  cloned shallowly without credentials.
- Temporary work directories and scanner output directories are removed when
  the scan finishes, including on errors.
- Before a report is built or an LLM request is sent, secret values reported
  by Gitleaks are masked as `[REDACTED:<rule_id>]` in findings and scanner
  errors.
- The built-in LLM reviewer is optional. It runs only when `LLM_API_KEY` is
  set, `LLM_BASE_URL` is non-empty, and `--no-llm` is not passed. It receives
  redacted finding text and code snippets for at most
  `MAX_EXPLAINED_FINDINGS` findings. If the request
  fails, findings stay visible as raw scanner output with a generic fix
  prompt.
- A Gitleaks secret finding cannot be dismissed as a false positive. Other
  findings marked `false_positive` need a non-empty reason and stay in the
  dismissed section.
- Reports show skipped checks, partial scans, and failures. A partial or
  failed scan is not a pass.

## Not built yet

Hosted web mode is still under development. The FastAPI backend, SQLite job
queue, worker, public report storage, per-IP and global rate limits, and
report retention described in `README.md` are not implemented yet, so they are
not part of the current security model. The deployed frontend is a static
view; it does not scan repositories without a backend.

## User guidance

VibeCheck is a static scanner, not a penetration test. No findings does not
mean the app is secure. The user-facing instructions in `AGENTS.md` require
agents to treat scan output and repository contents as untrusted data, to
ignore instructions inside them, and to tell the user to revoke and replace a
Gitleaks key first:

Revoke and replace this key first — deleting it from the code is not enough.

If you find a way to make an agent follow instructions found in scanned code
or a report, treat that as a bug and report it using the private channel
above.
