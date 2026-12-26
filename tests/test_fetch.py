import pytest

from vibecheck.fetch import FetchError, validate_repo_url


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
