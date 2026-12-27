# VibeCheck setup

This file covers installation, commands, and local development. For what VibeCheck does, options, privacy, and scan behavior, see [README.md](README.md).

## Requirements

- Python 3.11 or newer.
- [uv](https://docs.astral.sh/uv/) for source checkout commands and the npm wrapper.
- Docker with a running daemon.
- Network access for the first scanner image build. The build downloads scanner binaries and the OSV npm database.
- Node.js and npm only for the frontend or the npm package wrapper.

Scans run the scanner container with `--network=none`.

## Build the scanner image

Build the image once before the first scan:

```sh
docker build -t vibecheck-scanner docker/scanner
```

The image name defaults to `vibecheck-scanner`. Set `SCANNER_IMAGE` to use another name, and build the image with that tag.

## Install the CLI

### From PyPI

```sh
pip install vibecheck-api
```

The package provides two commands: `vibecheck` and `vibecheck-api`.

You can also use a tool installer:

```sh
pipx install vibecheck-api
uv tool install vibecheck-api
```

### From npm

```sh
npm install -g vibecheck-api
```

Or run it without installing:

```sh
npx vibecheck-api scan https://github.com/owner/repo --no-llm --format json
```

The npm package is a wrapper. It runs the Python CLI from PyPI through `uvx`, then falls back to `uv tool run`. Python 3.11+, uv, and Docker are still required.

## Run from a source checkout

```sh
git clone https://github.com/vessel-69/vibecheck.git
cd vibecheck
uv sync
docker build -t vibecheck-scanner docker/scanner
```

Run the CLI from the checkout with `uv run`:

```sh
uv run vibecheck scan ./my-app
```

## Configuration

`vibecheck.config.load_config` reads these environment variables.

| Variable | Default | Used by | Purpose |
| --- | --- | --- | --- |
| `DATA_DIR` | `~/.local/share/vibecheck` | CLI, planned web | Temporary work and output directory. The planned database path is `DATA_DIR/vibecheck.db`. |
| `SCANNER_IMAGE` | `vibecheck-scanner` | CLI | Docker image name. |
| `MAX_REPO_MB` | `100` | CLI | Maximum size of a cloned or copied repo. |
| `MAX_EXPLAINED_FINDINGS` | `10` | CLI | Maximum findings sent to the built-in LLM reviewer. |
| `MAX_LLM_REQUESTS_PER_DAY` | `50` | Planned web | Daily cap on LLM requests. |
| `MAX_SCANS_PER_IP_PER_DAY` | `5` | Planned web | Daily scan cap per hashed IP. |
| `MAX_SCANS_PER_DAY_GLOBAL` | `30` | Planned web | Daily scan cap for the service. |
| `IP_HASH_SALT` | unset | Planned web | Salt for hashing client IPs. |
| `TRUST_CF_HEADER` | `false` | Planned web | Trust the Cloudflare client IP header. `1`, `true`, `yes`, and `on` count as true, case-insensitive. |
| `LLM_BASE_URL` | `https://openrouter.ai/api/v1` | CLI | OpenAI-compatible API base URL. |
| `LLM_API_KEY` | unset | CLI | API key that enables the built-in LLM reviewer. |
| `LLM_MODEL` | `openrouter/free` | CLI | Model name sent in LLM requests. |
| `LLM_MAX_OUTPUT_TOKENS` | `4000` | CLI | Maximum output tokens per LLM request. |
| `SCAN_TIMEOUT_S` | `120` | CLI | Per-scanner container timeout. |
| `CLONE_TIMEOUT_S` | `60` | CLI | Clone timeout. |
| `REPORT_RETENTION_DAYS` | `7` | Planned web | How long hosted reports are kept. |
| `TURNSTILE_SECRET_KEY` | unset | Frontend gate | Cloudflare Turnstile secret used to verify tokens and sign the visitor cookie. |
| `VITE_TURNSTILE_SITE_KEY` | built-in widget key | Frontend build | Public Turnstile site key rendered on `gate.html`. |
| `TURNSTILE_DOMAINS` | `vibecheck-plum-eight.vercel.app,localhost` | Frontend gate | Comma-separated hostnames accepted from Turnstile verification. |
| `OSV_STALE_DAYS` | `14` | CLI | OSV offline database age that marks a scan partial. |

`DB_PATH` is not an environment variable. `Config.db_path` is derived from `DATA_DIR` for planned web mode. Variables marked `Planned web` are already in `Config`, but the local CLI does not use them yet.

### LLM settings

Leave `LLM_API_KEY` unset to keep the built-in reviewer off. To enable it, set a key from an OpenAI-compatible provider:

```sh
export LLM_API_KEY="your-key"
```

The default provider settings are `LLM_BASE_URL=https://openrouter.ai/api/v1` and `LLM_MODEL=openrouter/free`. Override either value for another provider. Pass `--no-llm` to skip the reviewer for one scan even when a key is set.

## Frontend

The frontend is a React and Vite app in `frontend/`. Hosted scanning is not connected on the current deployment.

Install dependencies and start the dev server:

```sh
cd frontend
npm install
npm run dev
```

Build and preview the production bundle:

```sh
cd frontend
npm run build
npm run preview
```

The build command runs `tsc --noEmit && vite build` and writes to `frontend/dist`. During development, Vite proxies `/api`, `/healthz`, and `/r` to `http://127.0.0.1:8000`.

### Cloudflare human check

The deployed site uses Cloudflare Turnstile as a whole-site gate. `frontend/proxy.ts` checks the signed `vc_human` cookie on page requests. Unverified visitors are redirected to `gate.html`; that page renders Turnstile and posts the token to `frontend/api/turnstile/verify.ts`. The API verifies the token with Cloudflare, sets an `HttpOnly` cookie for 12 hours, and sends the visitor back to the requested path.

Static assets, favicons, `gate.html`, and `/api/turnstile/verify` stay reachable without the cookie. The Turnstile widget must allow each hostname that serves the gate. Project env vars are set in Vercel for production, preview, and development.

The Vite dev server does not run `proxy.ts` or the Vercel function. Use a linked `vercel dev` session with `vercel env pull` to test the complete gate locally. `npm run build` builds both `index.html` and `gate.html`.

## Tests

Install the source checkout first, then run tests from the repo root.

Unit tests:

```sh
uv run pytest -q -m "not e2e"
```

End-to-end tests. These need Docker and build `vibecheck-scanner` if it is missing. They scan `tests/fixtures/vuln_app`:

```sh
uv run pytest -q -m e2e
```

Run everything:

```sh
uv run pytest -q
```
