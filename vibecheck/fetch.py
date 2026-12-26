import os
import re
import shutil
import signal
import subprocess
import time
from pathlib import Path

_REPO_URL = re.compile(r"^https://github\.com/([A-Za-z0-9][A-Za-z0-9-]*)/([A-Za-z0-9._-]+)$")


class FetchError(Exception):
    pass


def validate_repo_url(url: str) -> tuple[str, str]:
    candidate = url.removesuffix("/").removesuffix(".git")
    match = _REPO_URL.fullmatch(candidate)
    if not match or match.group(2) in {".", ".."}:
        raise FetchError("Expected a GitHub repo URL like https://github.com/owner/repo")
    return match.group(1), match.group(2)


def _dir_bytes(root: Path) -> int:
    total = 0
    for dirpath, dirnames, filenames in os.walk(root):
        for name in dirnames + filenames:
            try:
                total += os.lstat(os.path.join(dirpath, name)).st_size
            except OSError:
                continue
    return total


def _kill(proc: subprocess.Popen) -> None:
    try:
        os.killpg(proc.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    proc.wait()


def clone_repo(url: str, dest: Path, *, max_mb: int, timeout_s: int) -> None:
    dest = Path(dest)
    if dest.is_symlink() or (dest.exists() and (not dest.is_dir() or any(dest.iterdir()))):
        raise FetchError(f"Clone destination must be empty: {dest}")
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}
    proc = subprocess.Popen(
        ["git", "clone", "--depth", "1", "--no-tags", url, str(dest)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        env=env,
        start_new_session=True,
    )
    cap = max_mb * 1024 * 1024
    deadline = time.monotonic() + timeout_s
    try:
        while True:
            remaining = deadline - time.monotonic()
            try:
                code = proc.wait(timeout=min(1.0, max(0.0, remaining)))
            except subprocess.TimeoutExpired:
                code = None
            if _dir_bytes(dest) > cap:
                _kill(proc)
                shutil.rmtree(dest, ignore_errors=True)
                raise FetchError(f"Clone exceeded {max_mb} MB")
            if code is not None:
                break
            if time.monotonic() >= deadline:
                _kill(proc)
                shutil.rmtree(dest, ignore_errors=True)
                raise FetchError(f"Clone timed out after {timeout_s}s")
    except BaseException:
        if proc.poll() is None:
            _kill(proc)
        raise
    if code != 0:
        raise FetchError(f"git clone failed with exit code {code}")
