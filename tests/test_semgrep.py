import json
import subprocess

from vibecheck.config import Config
from vibecheck.scanners import semgrep
from vibecheck.sandbox import SandboxTimeout


def _cfg(tmp_path):
    return Config(data_dir=tmp_path, db_path=tmp_path / "vibecheck.db")


def _sample():
    return {
        "results": [
            {
                "check_id": "vibecheck-js-eval",
                "path": "src/app.js",
                "start": {"line": 7, "col": 3},
                "extra": {
                    "severity": "ERROR",
                    "lines": "eval(userInput);",
                    "message": "Calling eval() runs attacker-controlled strings as JavaScript.",
                },
            }
        ],
        "errors": [],
    }


def test_parse_semgrep_maps_fields():
    findings, errors = semgrep.parse_semgrep(_sample())

    assert errors == []
    assert len(findings) == 1
    f = findings[0]
    assert f.scanner == "semgrep"
    assert f.rule_id == "vibecheck-js-eval"
    assert f.severity == "ERROR"
    assert f.file == "src/app.js"
    assert f.line == 7
    assert f.snippet == "eval(userInput);"
    assert f.message == "Calling eval() runs attacker-controlled strings as JavaScript."


def test_parse_semgrep_returns_error_messages():
    raw = _sample()
    raw["errors"] = [
        {"code": 2, "level": "error", "message": "Syntax error in src/broken.js"},
        {"code": 3, "level": "warning", "message": "Rule timeout"},
    ]

    findings, errors = semgrep.parse_semgrep(raw)

    assert len(findings) == 1
    assert errors == ["Syntax error in src/broken.js", "Rule timeout"]


def test_run_semgrep_returns_ok_findings(tmp_path, monkeypatch):
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "semgrep.json").write_text(json.dumps(_sample()))

    def fake_run_job(job, workdir, out, cfg):
        assert job == "semgrep"
        return subprocess.CompletedProcess(["docker"], 0, "", "")

    monkeypatch.setattr(semgrep.sandbox, "run_job", fake_run_job)

    result = semgrep.run_semgrep(tmp_path, out_dir, _cfg(tmp_path))

    assert result.status == "ok"
    assert result.error is None
    assert len(result.findings) == 1
    assert result.findings[0].rule_id == "vibecheck-js-eval"


def test_run_semgrep_errors_partial(tmp_path, monkeypatch):
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    raw = _sample()
    raw["errors"] = [
        {"code": 2, "level": "error", "message": "Syntax error in src/broken.js"},
        {"code": 3, "level": "warning", "message": "Rule timeout"},
    ]
    (out_dir / "semgrep.json").write_text(json.dumps(raw))
    monkeypatch.setattr(
        semgrep.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 2, "", ""),
    )

    result = semgrep.run_semgrep(tmp_path, out_dir, _cfg(tmp_path))

    assert result.status == "partial"
    assert "Syntax error in src/broken.js" in result.error
    assert "Rule timeout" in result.error
    assert len(result.findings) == 1


def test_run_semgrep_garbage_file_fails(tmp_path, monkeypatch):
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "semgrep.json").write_text("{not json RAW_SCANNER_OUTPUT")
    monkeypatch.setattr(
        semgrep.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = semgrep.run_semgrep(tmp_path, out_dir, _cfg(tmp_path))

    assert result.status == "failed"
    assert result.findings == []
    assert result.error
    assert "RAW_SCANNER_OUTPUT" not in result.error


def test_run_semgrep_timeout_fails(tmp_path, monkeypatch):
    def raise_timeout(*args):
        raise SandboxTimeout("semgrep timed out after 5s")

    monkeypatch.setattr(semgrep.sandbox, "run_job", raise_timeout)

    result = semgrep.run_semgrep(tmp_path, tmp_path, _cfg(tmp_path))

    assert result.status == "failed"
    assert "timed out" in result.error


def test_run_semgrep_non_dict_json_fails(tmp_path, monkeypatch):
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "semgrep.json").write_text(json.dumps(["not", "an", "object"]))
    monkeypatch.setattr(
        semgrep.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = semgrep.run_semgrep(tmp_path, out_dir, _cfg(tmp_path))

    assert result.status == "failed"
    assert result.error
