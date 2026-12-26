# vibecheck-api

Command-line wrapper for [VibeCheck](https://github.com/vessel-69/vibecheck):
static security scans for JavaScript and TypeScript repositories.

This npm package launches the Python CLI published to PyPI as `vibecheck-api`.
It requires Python 3.11+, [uv](https://docs.astral.sh/uv/), and Docker with a
running daemon.

```sh
npx vibecheck-api scan https://github.com/owner/repo --no-llm --format json
```

Read the [repository README](https://github.com/vessel-69/vibecheck#readme)
for scanner setup, Docker image build, privacy, and options. Report security
issues through the [security policy](https://github.com/vessel-69/vibecheck/blob/main/SECURITY.md).
