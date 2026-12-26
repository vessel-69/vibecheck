import json
import os
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import pytest

from vibecheck import scan
from vibecheck.config import Config
from vibecheck.fetch import FetchError
from vibecheck.models import Finding, ScannerResult
from vibecheck.report import build_report, render_markdown

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "vuln_app"
RAW_SECRET = "AKIA7Q2Z9X4M8N6P3R5A"
SUPPRESSION_FILES = [
    ".gitleaks.toml",
    ".gitleaksignore",
    ".semgrepignore",
    "osv-scanner.toml",
]


def _cfg(tmp_path, *, max_repo_mb=100, data_dir=None):
    data = data_dir if data_dir is not None else tmp_path / "data"
    return Config(data_dir=data, db_path=data / "vibecheck.db", max_repo_mb=max_repo_mb)


def _ok(name, findings=None, secrets=None):
    return ScannerResult(
        name=name,
        status="ok",
        findings=findings or [],
        secrets=secrets or [],
    )


def _snapshot(root):
    snap = {}
    for path in sorted(Path(root).rglob("*")):
        rel = str(path.relative_to(root))
        if path.is_symlink():
            snap[rel] = ("symlink", os.readlink(path))
        elif path.is_file():
            snap[rel] = ("file", path.read_bytes(), path.stat().st_mode)
        elif path.is_dir():
            snap[rel] = ("dir",)
    return snap


def _record_stage(stages):
    return lambda stage: stages.append(stage)


def test_local_copy_skips_symlinks_and_original_is_unchanged_after_success(tmp_path, monkeypatch):
    source = tmp_path / "src"
    source.mkdir()
    (source / "index.js").write_text("const x = 1;\n")
    outside_file = tmp_path / "outside.txt"
    outside_file.write_text("outside secret")
    outside_dir = tmp_path / "outside"
    outside_dir.mkdir()
    (outside_dir / "secret.txt").write_text("dir secret")
    (source / "link.txt").symlink_to(outside_file)
    (source / "linkdir").symlink_to(outside_dir)
    before = _snapshot(source)

    seen = {}

    def fake_gitleaks(workdir, out_dir, cfg):
        seen["workdir"] = Path(workdir)
        seen["files"] = sorted(p.name for p in Path(workdir).rglob("*"))
        assert not (Path(workdir) / "link.txt").exists()
        assert not (Path(workdir) / "link.txt").is_symlink()
        assert not (Path(workdir) / "linkdir").exists()
        assert not (Path(workdir) / "linkdir").is_symlink()
        return _ok("gitleaks")

    monkeypatch.setattr(scan.gitleaks, "run_gitleaks", fake_gitleaks)
    monkeypatch.setattr(
        scan.semgrep,
        "run_semgrep",
        lambda workdir, out_dir, cfg: _ok("semgrep"),
    )
    monkeypatch.setattr(
        scan.osv,
        "run_osv",
        lambda workdir, out_dir, cfg: _ok("osv"),
    )

    cfg = _cfg(tmp_path)
    result = scan.run_scan(str(source), cfg=cfg, use_llm=False)

    assert result.status == "complete"
    assert seen["workdir"] != source
    assert "link.txt" not in seen["files"]
    assert "linkdir" not in seen["files"]
    assert _snapshot(source) == before
    assert list(cfg.data_dir.iterdir()) == []


def test_local_copy_enforces_size_cap_and_cleans_up(tmp_path, monkeypatch):
    source = tmp_path / "src"
    source.mkdir()
    (source / "large.bin").write_bytes(b"x" * (1024 * 1024 + 1))
    before = _snapshot(source)

    def must_not_scan(*args):
        raise AssertionError("scanners must not run when the copy exceeds the cap")

    monkeypatch.setattr(scan.gitleaks, "run_gitleaks", must_not_scan)
    monkeypatch.setattr(scan.semgrep, "run_semgrep", must_not_scan)
    monkeypatch.setattr(scan.osv, "run_osv", must_not_scan)

    cfg = _cfg(tmp_path, max_repo_mb=1)
    with pytest.raises(FetchError):
        scan.run_scan(str(source), cfg=cfg, use_llm=False)

    assert _snapshot(source) == before
    assert list(cfg.data_dir.iterdir()) == []


def test_scanner_failure_cleans_temp_dirs_and_original_is_unchanged(tmp_path, monkeypatch):
    source = tmp_path / "src"
    source.mkdir()
    (source / "index.js").write_text("eval(input);\n")
    before = _snapshot(source)

    monkeypatch.setattr(
        scan.gitleaks,
        "run_gitleaks",
        lambda workdir, out_dir, cfg: _ok("gitleaks"),
    )

    def boom(*args):
        raise RuntimeError("scanner crashed")

    monkeypatch.setattr(scan.semgrep, "run_semgrep", boom)
    monkeypatch.setattr(scan.osv, "run_osv", lambda *args: _ok("osv"))

    cfg = _cfg(tmp_path)
    with pytest.raises(RuntimeError, match="scanner crashed"):
        scan.run_scan(str(source), cfg=cfg, use_llm=False)

    assert _snapshot(source) == before
    assert list(cfg.data_dir.iterdir()) == []


def test_failed_scanner_result_keeps_original_and_cleans_temp_dirs(tmp_path, monkeypatch):
    source = tmp_path / "src"
    source.mkdir()
    (source / "index.js").write_text("eval(input);\n")
    before = _snapshot(source)
    failed = ScannerResult(name="gitleaks", status="failed", findings=[], error="no output")
    monkeypatch.setattr(scan.gitleaks, "run_gitleaks", lambda *args: failed)
    monkeypatch.setattr(scan.semgrep, "run_semgrep", lambda *args: _ok("semgrep"))
    monkeypatch.setattr(scan.osv, "run_osv", lambda *args: _ok("osv"))

    cfg = _cfg(tmp_path)
    result = scan.run_scan(str(source), cfg=cfg, use_llm=False)

    assert result.status == "partial"
    assert _snapshot(source) == before
    assert list(cfg.data_dir.iterdir()) == []


def test_suppression_files_removed_at_any_depth_before_scanning(tmp_path, monkeypatch):
    source = tmp_path / "src"
    shutil.copytree(FIXTURE, source)
    nested = source / "packages" / "web"
    nested.mkdir(parents=True)
    for name in SUPPRESSION_FILES:
        (nested / name).write_text("suppression from a nested directory\n")
    before = _snapshot(source)

    checked = []

    def fake_gitleaks(workdir, out_dir, cfg):
        workdir = Path(workdir)
        remaining = [
            str(path.relative_to(workdir))
            for path in workdir.rglob("*")
            if path.name in SUPPRESSION_FILES
        ]
        checked.append(remaining)
        return _ok("gitleaks")

    monkeypatch.setattr(scan.gitleaks, "run_gitleaks", fake_gitleaks)
    monkeypatch.setattr(scan.semgrep, "run_semgrep", lambda *args: _ok("semgrep"))
    monkeypatch.setattr(scan.osv, "run_osv", lambda *args: _ok("osv"))

    cfg = _cfg(tmp_path)
    scan.run_scan(str(source), cfg=cfg, use_llm=False)

    assert checked == [[]]
    assert _snapshot(source) == before
    for name in SUPPRESSION_FILES:
        assert (source / name).is_file()
        assert (nested / name).is_file()
    assert list(cfg.data_dir.iterdir()) == []


def test_secret_on_semgrep_flagged_line_is_redacted_everywhere(tmp_path, monkeypatch):
    source = tmp_path / "src"
    source.mkdir()
    (source / "index.js").write_text(
        f'function run(input) {{ const awsKey = "{RAW_SECRET}"; return eval(input); }}\n'
    )

    def fake_gitleaks(workdir, out_dir, cfg):
        return _ok(
            "gitleaks",
            findings=[
                Finding(
                    scanner="gitleaks",
                    rule_id="aws-access-token",
                    severity="critical",
                    file="index.js",
                    line=1,
                    snippet='const awsKey = "[REDACTED:aws-access-token]";',
                    message="AWS Access Token",
                )
            ],
            secrets=[RAW_SECRET],
        )

    def fake_semgrep(workdir, out_dir, cfg):
        return _ok(
            "semgrep",
            findings=[
                Finding(
                    scanner="semgrep",
                    rule_id="vibecheck-js-eval",
                    severity="ERROR",
                    file="index.js",
                    line=1,
                    snippet=f'function run(input) {{ const awsKey = "{RAW_SECRET}"; return eval(input); }}',
                    message="Calling eval() runs attacker-controlled strings as JavaScript.",
                )
            ],
        )

    monkeypatch.setattr(scan.gitleaks, "run_gitleaks", fake_gitleaks)
    monkeypatch.setattr(scan.semgrep, "run_semgrep", fake_semgrep)
    monkeypatch.setattr(scan.osv, "run_osv", lambda *args: _ok("osv"))

    cfg = _cfg(tmp_path)
    result = scan.run_scan(str(source), cfg=cfg, use_llm=False)

    assert result.status == "complete"
    assert all(RAW_SECRET not in f.snippet and RAW_SECRET not in f.message for f in result.findings)
    assert RAW_SECRET not in result.model_dump_json()
    report = build_report(
        result,
        llm_enabled=False,
        llm_provider=None,
        generated_at=datetime.now(timezone.utc),
    )
    assert RAW_SECRET not in json.dumps(report)
    assert RAW_SECRET not in render_markdown(report)


def test_secret_in_scanner_error_is_redacted_from_report(tmp_path, monkeypatch):
    source = tmp_path / "src"
    source.mkdir()
    (source / "index.js").write_text(f'const key = "{RAW_SECRET}";\n')
    monkeypatch.setattr(
        scan.gitleaks,
        "run_gitleaks",
        lambda *args: _ok("gitleaks", secrets=[RAW_SECRET]),
    )
    monkeypatch.setattr(
        scan.semgrep,
        "run_semgrep",
        lambda *args: ScannerResult(
            name="semgrep",
            status="partial",
            findings=[],
            error=f"scanner warning about {RAW_SECRET}",
        ),
    )
    monkeypatch.setattr(scan.osv, "run_osv", lambda *args: _ok("osv"))

    result = scan.run_scan(str(source), cfg=_cfg(tmp_path), use_llm=False)
    report = build_report(
        result,
        llm_enabled=False,
        llm_provider=None,
        generated_at=datetime.now(timezone.utc),
    )

    assert RAW_SECRET not in json.dumps(report)
    assert RAW_SECRET not in render_markdown(report)
    assert RAW_SECRET not in result.results[1].error


def test_url_target_validates_clones_and_cleans_temp_dirs(tmp_path, monkeypatch):
    cfg = _cfg(tmp_path)
    calls = []

    def fake_validate(url):
        calls.append(("validate", url))
        return ("owner", "repo")

    def fake_clone(url, dest, *, max_mb, timeout_s):
        calls.append(("clone", url, Path(dest), max_mb, timeout_s))
        assert Path(dest).parent == cfg.data_dir
        (Path(dest) / "index.js").write_text("const x = 1;\n")

    monkeypatch.setattr(scan.fetch, "validate_repo_url", fake_validate)
    monkeypatch.setattr(scan.fetch, "clone_repo", fake_clone)
    monkeypatch.setattr(scan.gitleaks, "run_gitleaks", lambda *args: _ok("gitleaks"))
    monkeypatch.setattr(scan.semgrep, "run_semgrep", lambda *args: _ok("semgrep"))
    monkeypatch.setattr(scan.osv, "run_osv", lambda *args: _ok("osv"))

    stages = []
    result = scan.run_scan(
        "https://github.com/owner/repo",
        cfg=cfg,
        use_llm=False,
        on_stage=_record_stage(stages),
    )

    assert result.status == "complete"
    assert calls[0] == ("validate", "https://github.com/owner/repo")
    assert calls[1][0] == "clone"
    assert calls[1][3:] == (cfg.max_repo_mb, cfg.clone_timeout_s)
    assert stages == ["fetch", "scan"]
    assert list(cfg.data_dir.iterdir()) == []


def test_empty_target_raises_fetch_error(tmp_path):
    cfg = _cfg(tmp_path)
    with pytest.raises(FetchError):
        scan.run_scan("", cfg=cfg, use_llm=False)
    if cfg.data_dir.exists():
        assert list(cfg.data_dir.iterdir()) == []


def test_invalid_url_raises_fetch_error_without_temp_dirs(tmp_path):
    cfg = _cfg(tmp_path)
    with pytest.raises(FetchError):
        scan.run_scan("https://gitlab.com/owner/repo", cfg=cfg, use_llm=False)
    if cfg.data_dir.exists():
        assert list(cfg.data_dir.iterdir()) == []


def _ensure_image():
    inspect = subprocess.run(
        ["docker", "image", "inspect", "vibecheck-scanner"],
        capture_output=True,
        text=True,
    )
    if inspect.returncode != 0:
        subprocess.run(
            ["docker", "build", "-t", "vibecheck-scanner", "docker/scanner"],
            cwd=Path(__file__).resolve().parents[1],
            check=True,
        )


@pytest.mark.e2e
def test_scan_vulnerable_fixture_end_to_end(tmp_path):
    _ensure_image()
    cfg = _cfg(tmp_path)
    original = _snapshot(FIXTURE)

    result = scan.run_scan(str(FIXTURE), cfg=cfg, use_llm=False)

    assert [f for f in result.findings if f.scanner == "gitleaks"]
    assert [f for f in result.findings if f.scanner == "semgrep"]
    dependency_findings = [f for f in result.findings if f.scanner == "osv"]
    assert dependency_findings
    assert any(f.package == "lodash" for f in dependency_findings)

    report = build_report(
        result,
        llm_enabled=False,
        llm_provider=None,
        generated_at=datetime.now(timezone.utc),
    )
    report_json = json.dumps(report)
    assert RAW_SECRET not in report_json
    assert RAW_SECRET not in render_markdown(report)
    assert RAW_SECRET not in result.model_dump_json()

    assert _snapshot(FIXTURE) == original
    assert list(cfg.data_dir.iterdir()) == []
