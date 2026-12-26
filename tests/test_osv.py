import json
import subprocess
from datetime import datetime, timedelta, timezone

from vibecheck.config import Config
from vibecheck.scanners import osv
from vibecheck.sandbox import SandboxTimeout


def _cfg(tmp_path):
    return Config(data_dir=tmp_path, db_path=tmp_path / "vibecheck.db")


def _today():
    return datetime.now(timezone.utc).date()


def _sample():
    return {
        "results": [
            {
                "source": {"path": "package-lock.json", "type": "lockfile"},
                "packages": [
                    {
                        "package": {
                            "name": "lodash",
                            "version": "4.17.20",
                            "ecosystem": "npm",
                        },
                        "vulnerabilities": [
                            {
                                "id": "GHSA-35jh-r3h4-6jhm",
                                "summary": "Command Injection in lodash",
                                "database_specific": {"severity": "HIGH"},
                            }
                        ],
                    }
                ],
            }
        ]
    }


def _setup_run(tmp_path, monkeypatch, *, db_age_days=2, write_db_date=True, raw=None):
    workdir = tmp_path / "work"
    workdir.mkdir()
    (workdir / "package-lock.json").write_text("{}")
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "osv.json").write_text(json.dumps(_sample() if raw is None else raw))
    if write_db_date:
        day = _today() - timedelta(days=db_age_days)
        (out_dir / "osv-db-date").write_text(day.isoformat() + "\n")
    return workdir, out_dir


def test_parse_osv_maps_fields():
    findings = osv.parse_osv(_sample())

    assert len(findings) == 1
    f = findings[0]
    assert f.scanner == "osv"
    assert f.rule_id == "GHSA-35jh-r3h4-6jhm"
    assert f.severity == "HIGH"
    assert f.package == "lodash"
    assert f.version == "4.17.20"
    assert f.file == "package-lock.json"
    assert f.line is None
    assert f.snippet == ""
    assert f.message == "Command Injection in lodash"


def test_parse_osv_multiple_vulns_and_default_severity():
    raw = _sample()
    raw["results"][0]["packages"][0]["vulnerabilities"].append(
        {"id": "GHSA-xxxx-yyyy-zzzz", "summary": "Another issue"}
    )

    findings = osv.parse_osv(raw)

    assert [f.rule_id for f in findings] == [
        "GHSA-35jh-r3h4-6jhm",
        "GHSA-xxxx-yyyy-zzzz",
    ]
    assert findings[1].severity == "unknown"


def test_parse_osv_rejects_non_dict():
    try:
        osv.parse_osv(["not", "an", "object"])
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError")


def test_run_osv_fresh_db_ok(tmp_path, monkeypatch):
    workdir, out_dir = _setup_run(tmp_path, monkeypatch, db_age_days=2)

    def fake_run_job(job, workdir, out, cfg):
        assert job == "osv"
        return subprocess.CompletedProcess(["docker"], 0, "", "")

    monkeypatch.setattr(osv.sandbox, "run_job", fake_run_job)

    result = osv.run_osv(workdir, out_dir, _cfg(tmp_path))

    assert result.status == "ok"
    assert result.error is None
    assert result.skipped_reason is None
    assert len(result.findings) == 1
    assert result.findings[0].rule_id == "GHSA-35jh-r3h4-6jhm"


def test_run_osv_stale_db_is_partial_and_keeps_findings(tmp_path, monkeypatch):
    workdir, out_dir = _setup_run(tmp_path, monkeypatch, db_age_days=15)
    monkeypatch.setattr(
        osv.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = osv.run_osv(workdir, out_dir, _cfg(tmp_path))

    assert result.status == "partial"
    assert "15 days" in result.error
    assert len(result.findings) == 1


def test_run_osv_missing_db_date_is_partial(tmp_path, monkeypatch):
    workdir, out_dir = _setup_run(tmp_path, monkeypatch, write_db_date=False)
    monkeypatch.setattr(
        osv.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = osv.run_osv(workdir, out_dir, _cfg(tmp_path))

    assert result.status == "partial"
    assert result.error == "OSV database date unknown"
    assert len(result.findings) == 1


def test_run_osv_unparseable_db_date_is_partial(tmp_path, monkeypatch):
    workdir, out_dir = _setup_run(tmp_path, monkeypatch, write_db_date=False)
    (out_dir / "osv-db-date").write_text("not-a-date\n")
    monkeypatch.setattr(
        osv.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = osv.run_osv(workdir, out_dir, _cfg(tmp_path))

    assert result.status == "partial"
    assert result.error == "OSV database date unknown"


def test_run_osv_no_lockfile_is_skipped(tmp_path, monkeypatch):
    workdir = tmp_path / "work"
    workdir.mkdir()
    out_dir = tmp_path / "out"
    out_dir.mkdir()

    def fail_if_called(*args):
        raise AssertionError("run_job must not run without a lockfile")

    monkeypatch.setattr(osv.sandbox, "run_job", fail_if_called)

    result = osv.run_osv(workdir, out_dir, _cfg(tmp_path))

    assert result.status == "ok"
    assert result.findings == []
    assert result.error is None
    assert (
        result.skipped_reason
        == "No lockfile found, so dependencies were not checked."
    )


def test_run_osv_nested_lockfile_is_not_skipped(tmp_path, monkeypatch):
    workdir = tmp_path / "work"
    (workdir / "apps/web").mkdir(parents=True)
    (workdir / "apps/web/yarn.lock").write_text("")
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "osv.json").write_text(json.dumps(_sample()))
    day = _today() - timedelta(days=2)
    (out_dir / "osv-db-date").write_text(day.isoformat())

    def fake_run_job(job, workdir, out, cfg):
        assert job == "osv"
        return subprocess.CompletedProcess(["docker"], 0, "", "")

    monkeypatch.setattr(osv.sandbox, "run_job", fake_run_job)

    result = osv.run_osv(workdir, out_dir, _cfg(tmp_path))

    assert result.skipped_reason is None
    assert result.status == "ok"


def test_run_osv_timeout_fails(tmp_path, monkeypatch):
    workdir = tmp_path / "work"
    workdir.mkdir()
    (workdir / "pnpm-lock.yaml").write_text("")

    def raise_timeout(*args):
        raise SandboxTimeout("osv timed out after 5s")

    monkeypatch.setattr(osv.sandbox, "run_job", raise_timeout)

    result = osv.run_osv(workdir, tmp_path, _cfg(tmp_path))

    assert result.status == "failed"
    assert "timed out" in result.error


def test_run_osv_garbage_json_fails_without_echoing_output(tmp_path, monkeypatch):
    workdir, out_dir = _setup_run(
        tmp_path, monkeypatch, raw="{not json RAW_SCANNER_OUTPUT"
    )
    # _setup_run json.dumps()'d the raw value; overwrite with literal garbage.
    (out_dir / "osv.json").write_text("{not json RAW_SCANNER_OUTPUT")
    monkeypatch.setattr(
        osv.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = osv.run_osv(workdir, out_dir, _cfg(tmp_path))

    assert result.status == "failed"
    assert result.findings == []
    assert result.error
    assert "RAW_SCANNER_OUTPUT" not in result.error


def test_run_osv_missing_output_file_fails(tmp_path, monkeypatch):
    workdir, out_dir = _setup_run(tmp_path, monkeypatch)
    (out_dir / "osv.json").unlink()
    monkeypatch.setattr(
        osv.sandbox,
        "run_job",
        lambda *args: subprocess.CompletedProcess(["docker"], 0, "", ""),
    )

    result = osv.run_osv(workdir, out_dir, _cfg(tmp_path))

    assert result.status == "failed"
    assert result.findings == []
    assert result.error
