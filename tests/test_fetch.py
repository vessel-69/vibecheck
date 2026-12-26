import os
import subprocess

import pytest

from vibecheck.fetch import FetchError, clone_repo, validate_repo_url


@pytest.mark.parametrize("url,expected", [
    ("https://github.com/acme/app", ("acme", "app")),
    ("https://github.com/acme/app/", ("acme", "app")),
    ("https://github.com/acme/app.git", ("acme", "app")),
])
def test_validate_repo_url_accepts(url, expected):
    assert validate_repo_url(url) == expected


@pytest.mark.parametrize("url", [
    "http://github.com/acme/app", "https://gitlab.com/acme/app",
    "git@github.com:acme/app.git", "https://github.com/acme",
    "https://github.com/acme/app/tree/main", "file:///etc/passwd", "",
])
def test_validate_repo_url_rejects(url):
    with pytest.raises(FetchError):
        validate_repo_url(url)


@pytest.fixture
def local_repo(tmp_path):
    repo = tmp_path / "repo"
    repo.mkdir()
    for args in (["init", "-q"], ["config", "user.email", "t@example.com"],
                 ["config", "user.name", "T"]):
        subprocess.run(["git", *args], cwd=repo, check=True)
    (repo / "README.md").write_text("# hi\n")
    subprocess.run(["git", "add", "README.md"], cwd=repo, check=True)
    subprocess.run(["git", "commit", "-qm", "init"], cwd=repo, check=True)
    return repo


def test_clone_repo_clones(local_repo, tmp_path):
    dest = tmp_path / "dest"
    clone_repo(str(local_repo), dest, max_mb=100, timeout_s=30)
    assert (dest / "README.md").read_text() == "# hi\n"


def test_clone_repo_max_mb_zero_removes_dest(local_repo, tmp_path):
    dest = tmp_path / "dest"
    with pytest.raises(FetchError):
        clone_repo(str(local_repo), dest, max_mb=0, timeout_s=30)
    assert not dest.exists()


def test_clone_repo_missing_source(tmp_path):
    dest = tmp_path / "dest"
    with pytest.raises(FetchError):
        clone_repo(str(tmp_path / "missing"), dest, max_mb=100, timeout_s=30)


def test_clone_repo_timeout(tmp_path, monkeypatch):
    fake_bin = tmp_path / "bin"
    fake_bin.mkdir()
    git = fake_bin / "git"
    git.write_text("#!/bin/sh\nexec sleep 30\n")
    git.chmod(0o755)
    monkeypatch.setenv("PATH", f"{fake_bin}:{os.environ['PATH']}")
    dest = tmp_path / "dest"
    with pytest.raises(FetchError):
        clone_repo("https://example.invalid/x", dest, max_mb=100, timeout_s=1)


def test_clone_repo_does_not_follow_symlinks(tmp_path):
    big = tmp_path / "big.bin"
    big.write_bytes(b"x" * 2_000_000)
    repo = tmp_path / "repo"
    repo.mkdir()
    for args in (["init", "-q"], ["config", "user.email", "t@example.com"],
                 ["config", "user.name", "T"]):
        subprocess.run(["git", *args], cwd=repo, check=True)
    (repo / "link").symlink_to(big)
    subprocess.run(["git", "add", "link"], cwd=repo, check=True)
    subprocess.run(["git", "commit", "-qm", "init"], cwd=repo, check=True)
    dest = tmp_path / "dest"
    clone_repo(str(repo), dest, max_mb=1, timeout_s=30)
    assert (dest / "link").is_symlink()
