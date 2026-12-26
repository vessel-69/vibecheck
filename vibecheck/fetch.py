import re

_REPO_URL = re.compile(r"^https://github\.com/([A-Za-z0-9][A-Za-z0-9-]*)/([A-Za-z0-9._-]+)$")


class FetchError(Exception):
    pass


def validate_repo_url(url: str) -> tuple[str, str]:
    candidate = url.removesuffix("/").removesuffix(".git")
    match = _REPO_URL.fullmatch(candidate)
    if not match or match.group(2) in {".", ".."}:
        raise FetchError("Expected a GitHub repo URL like https://github.com/owner/repo")
    return match.group(1), match.group(2)
