import json
import subprocess
from pathlib import Path

from vibecheck.config import Config
from vibecheck.scanners import gitleaks
from vibecheck.sandbox import SandboxTimeout

SECRET = "sk_live_FAKE123"


def _cfg(tmp_path):
    return Config(data_dir=tmp_path, db_path=tmp_path / "vibecheck.db")


def _sample():
    return [
        {
            "RuleID": "stripe-access-token",
            "Description": "Stripe Access Token",
            "File": "src/config.ts",
            "StartLine": 12,
            "Secret": SECRET,
            "Match": f'const stripeKey = "{SECRET}";',
        }
    ]


def test_parse_gitleaks_maps_fields_and_masks_secret():
    f = gitleaks.parse_gitleaks(_sample())[0]

    assert f.scanner == "gitleaks"
    assert f.rule_id == "stripe-access-token"
    assert f.severity == "critical"
    assert f.file == "src/config.ts"
    assert f.line == 12
    assert f.snippet == 'const stripeKey = "[REDACTED:stripe-access-token]";'
    assert f.message == "Stripe Access Token"
    assert SECRET not in f.snippet + f.message


def test_parse_gitleaks_uses_line_containing_secret_from_multiline_match():
    raw = [
        {
            "RuleID": "custom-key",
            "Description": "Custom key",
            "File": "app.js",
            "StartLine": 3,
            "Secret": SECRET,
            "Match": f"const a = 1;\nconst key = '{SECRET}';\nconst b = 2;\n",
        }
    ]

    f = gitleaks.parse_gitleaks(raw)[0]

    assert f.snippet == "const key = '[REDACTED:custom-key]';"
    assert SECRET not in f.snippet


def test_parse_gitleaks_masks_secret_in_description():
    raw = _sample()
    raw[0]["Description"] = f"Stripe key {SECRET}"

    f = gitleaks.parse_gitleaks(raw)[0]

    assert SECRET not in f.message
    assert "[REDACTED:stripe-access-token]" in f.message


def test_run_gitleaks_returns_ok_findings_and_raw_secrets(tmp_path, monkeypatch):
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "gitleaks.json").write_text(json.dumps(_sample()))

    def fake_run_job(job, workdir, out, cfg):
        assert job == "gitleaks"
        return subprocess.CompletedProcess(["docker"], 1, "", "")

    monkeypatch.setattr(gitleaks.sandbox, "run_job", fake_run_job)

    result = gitleaks.run_gitleaks(tmp_path, out_dir, _cfg(tmp_path))

    assert result.status == "ok"
    assert result.error is None
    assert len(result.findings) == 1
    assert result.findings[0].severity == "critical"
    assert result.secrets == [SECRET]
    assert SECRET not in result.findings[0].snippet + result.findings[0].message
    assert SECRET not in repr(result)
    assert SECRET not in str(result.model_dump())


def test_run_gitleaks_missing_file_fails(tmp_path, monkeypatch):
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    monkeypatch.setattr(
        gitleaks.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 1, "", ""),
    )

    result = gitleaks.run_gitleaks(tmp_path, out_dir, _cfg(tmp_path))

    assert result.status == "failed"
    assert result.findings == []
    assert result.error


def test_run_gitleaks_unparseable_json_fails(tmp_path, monkeypatch):
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "gitleaks.json").write_text("{not json")
    monkeypatch.setattr(
        gitleaks.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = gitleaks.run_gitleaks(tmp_path, out_dir, _cfg(tmp_path))

    assert result.status == "failed"
    assert result.error


def test_run_gitleaks_timeout_fails(tmp_path, monkeypatch):
    def raise_timeout(*args):
        raise SandboxTimeout("gitleaks timed out after 5s")

    monkeypatch.setattr(gitleaks.sandbox, "run_job", raise_timeout)

    result = gitleaks.run_gitleaks(tmp_path, tmp_path, _cfg(tmp_path))

    assert result.status == "failed"
    assert "timed out" in result.error


def test_run_gitleaks_non_list_json_fails(tmp_path, monkeypatch):
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "gitleaks.json").write_text(json.dumps({"not": "a list"}))
    monkeypatch.setattr(
        gitleaks.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = gitleaks.run_gitleaks(tmp_path, out_dir, _cfg(tmp_path))

    assert result.status == "failed"
    assert result.error
