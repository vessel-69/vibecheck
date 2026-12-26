import json

import pytest

from vibecheck import cli
from vibecheck.config import Config
from vibecheck.fetch import FetchError
from vibecheck.models import Finding, ScannerResult, ScanResult


def _cfg(tmp_path):
    return Config(data_dir=tmp_path, db_path=tmp_path / "vibecheck.db")


def _scan(status="complete"):
    result_status = "ok" if status == "complete" else status
    gitleaks = ScannerResult(
        name="gitleaks",
        status=result_status,
        findings=[
            Finding(
                scanner="gitleaks",
                rule_id="aws-access-token",
                severity="critical",
                file="index.js",
                line=2,
                snippet='const key = "[REDACTED:aws-access-token]";',
                message="AWS Access Token",
            )
        ],
        error="gitleaks failed" if status == "failed" else None,
    )
    semgrep = ScannerResult(
        name="semgrep",
        status="failed" if status == "failed" else "ok",
        findings=[],
        error="semgrep failed" if status == "failed" else None,
    )
    osv = ScannerResult(
        name="osv",
        status="failed" if status == "failed" else "ok",
        findings=[],
        error="osv failed" if status == "failed" else None,
    )
    return ScanResult(results=[gitleaks, semgrep, osv])


def test_scan_default_markdown_to_stdout(tmp_path, monkeypatch, capsys):
    cfg = _cfg(tmp_path)
    calls = []

    def fake_run_scan(target, *, cfg, use_llm, on_stage=None):
        calls.append((target, cfg, use_llm))
        return _scan()

    monkeypatch.setattr(cli, "load_config", lambda: cfg)
    monkeypatch.setattr(cli, "run_scan", fake_run_scan)

    code = cli.main(["scan", "/tmp/my-app"])

    captured = capsys.readouterr()
    assert code == 0
    assert calls == [("/tmp/my-app", cfg, True)]
    assert "# VibeCheck report" in captured.out
    assert "aws-access-token" in captured.out
    assert captured.err == ""


def test_scan_json_format_and_no_llm(tmp_path, monkeypatch, capsys):
    cfg = _cfg(tmp_path)
    calls = []

    def fake_run_scan(target, *, cfg, use_llm, on_stage=None):
        calls.append(use_llm)
        return _scan()

    monkeypatch.setattr(cli, "load_config", lambda: cfg)
    monkeypatch.setattr(cli, "run_scan", fake_run_scan)

    code = cli.main(["scan", "https://github.com/owner/repo", "--format", "json", "--no-llm"])

    captured = capsys.readouterr()
    assert code == 0
    assert calls == [False]
    report = json.loads(captured.out)
    assert report["status"] == "complete"
    assert report["llm_enabled"] is False
    assert report["llm_provider"] is None
    assert report["findings"][0]["rule_id"] == "aws-access-token"
    assert captured.err == ""


def test_scan_partial_returns_zero(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(cli, "load_config", lambda: _cfg(tmp_path))
    monkeypatch.setattr(cli, "run_scan", lambda target, **kwargs: _scan("partial"))

    code = cli.main(["scan", "/tmp/my-app"])

    captured = capsys.readouterr()
    assert code == 0
    assert "partial" in captured.out.lower() or "did not finish" in captured.out


def test_scan_fetch_error_prints_stderr_and_returns_one(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(cli, "load_config", lambda: _cfg(tmp_path))

    def fake_run_scan(target, **kwargs):
        raise FetchError("clone failed: network down")

    monkeypatch.setattr(cli, "run_scan", fake_run_scan)

    code = cli.main(["scan", "https://github.com/owner/repo"])

    captured = capsys.readouterr()
    assert code == 1
    assert "clone failed: network down" in captured.err
    assert captured.out == ""


def test_scan_failed_status_returns_one(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(cli, "load_config", lambda: _cfg(tmp_path))
    monkeypatch.setattr(cli, "run_scan", lambda target, **kwargs: _scan("failed"))

    code = cli.main(["scan", "/tmp/my-app", "--format", "json"])

    captured = capsys.readouterr()
    assert code == 1
    report = json.loads(captured.out)
    assert report["status"] == "failed"
    assert "failed" in captured.err
