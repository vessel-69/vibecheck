import os
import re
import subprocess
from pathlib import Path

import pytest

from vibecheck import sandbox
from vibecheck.config import Config
from vibecheck.sandbox import SandboxTimeout, build_docker_args, run_job

SCANNER_DIR = Path(__file__).resolve().parent.parent / "docker" / "scanner"


def _cfg(tmp_path, timeout_s=5):
    return Config(data_dir=tmp_path, db_path=tmp_path / "vibecheck.db", scan_timeout_s=timeout_s)


def _fake_docker(tmp_path, monkeypatch, log, *, sleep=False, stdout=""):
    fake_bin = tmp_path / "bin"
    fake_bin.mkdir(exist_ok=True)
    docker = fake_bin / "docker"
    body = f"#!/bin/sh\nprintf '%s\\n' \"$*\" >> '{log}'\n"
    if sleep:
        body += 'if [ "$1" = "run" ]; then exec sleep 30; fi\n'
    if stdout:
        body += f"printf '%s\\n' '{stdout}'\n"
    body += "exit 0\n"
    docker.write_text(body)
    docker.chmod(0o755)
    monkeypatch.setenv("PATH", f"{fake_bin}:{os.environ['PATH']}")


def _args_pair(args, flag, value):
    return any(args[i] == flag and args[i + 1] == value for i in range(len(args) - 1))


def test_build_docker_args_has_all_required_flags(monkeypatch):
    monkeypatch.setattr(sandbox.os, "getuid", lambda: 1234)
    monkeypatch.setattr(sandbox.os, "getgid", lambda: 5678)
    args = build_docker_args("gitleaks", Path("/w"), Path("/o"), "img", "n1")

    assert args[:2] == ["docker", "run"]
    for flag in ("--rm", "--network=none", "--read-only", "--memory=1g", "--cpus=1", "--pids-limit=128",
                 "--cap-drop=ALL"):
        assert flag in args
    assert _args_pair(args, "--tmpfs", "/tmp")
    assert _args_pair(args, "--security-opt", "no-new-privileges")
    assert _args_pair(args, "--user", "1234:5678")
    assert _args_pair(args, "-e", "HOME=/tmp")
    assert _args_pair(args, "-v", "/w:/src:ro")
    assert _args_pair(args, "-v", "/o:/out")
    assert _args_pair(args, "--name", "n1")
    assert args[-2:] == ["img", "gitleaks"]


def test_build_docker_args_root_host_uses_1000(monkeypatch):
    monkeypatch.setattr(sandbox.os, "getuid", lambda: 0)
    monkeypatch.setattr(sandbox.os, "getgid", lambda: 0)
    args = build_docker_args("semgrep", Path("/w"), Path("/o"), "img", "n1")
    assert _args_pair(args, "--user", "1000:1000")


def test_run_job_returns_completed_process(tmp_path, monkeypatch):
    log = tmp_path / "docker.log"
    _fake_docker(tmp_path, monkeypatch, log, stdout="ok")
    monkeypatch.setattr(sandbox.os, "getuid", lambda: 1234)
    monkeypatch.setattr(sandbox.os, "getgid", lambda: 5678)
    workdir = tmp_path / "w"
    out_dir = tmp_path / "o"
    workdir.mkdir()
    out_dir.mkdir()

    proc = run_job("semgrep", workdir, out_dir, _cfg(tmp_path))

    assert proc.returncode == 0
    assert proc.stdout.strip() == "ok"
    logged = log.read_text()
    assert logged.startswith("run ")
    assert f"-v {workdir}:/src:ro" in logged
    assert f"-v {out_dir}:/out" in logged
    assert "--user 1234:5678" in logged
    assert logged.rstrip().endswith("vibecheck-scanner semgrep")
    assert "--name vibecheck-semgrep-" in logged


def test_run_job_timeout_kills_container(tmp_path, monkeypatch):
    log = tmp_path / "docker.log"
    _fake_docker(tmp_path, monkeypatch, log, sleep=True)
    monkeypatch.setattr(sandbox.os, "getuid", lambda: 1234)
    monkeypatch.setattr(sandbox.os, "getgid", lambda: 5678)
    workdir = tmp_path / "w"
    out_dir = tmp_path / "o"
    workdir.mkdir()
    out_dir.mkdir()

    with pytest.raises(SandboxTimeout):
        run_job("gitleaks", workdir, out_dir, _cfg(tmp_path, timeout_s=1))

    lines = log.read_text().splitlines()
    run_args = lines[0].split()
    name = run_args[run_args.index("--name") + 1]
    assert any(line == f"kill {name}" for line in lines[1:])


def test_run_job_chowns_workdir_and_out_dir_when_root(tmp_path, monkeypatch):
    log = tmp_path / "docker.log"
    _fake_docker(tmp_path, monkeypatch, log)
    monkeypatch.setattr(sandbox.os, "getuid", lambda: 0)
    monkeypatch.setattr(sandbox.os, "getgid", lambda: 0)

    calls = []

    def fake_chown(path, uid, gid, *, follow_symlinks=True):
        calls.append((Path(path), uid, gid, follow_symlinks))

    monkeypatch.setattr(sandbox.os, "chown", fake_chown)

    workdir = tmp_path / "w"
    workdir.mkdir()
    (workdir / "file.txt").write_text("x")
    outside = tmp_path / "outside.txt"
    outside.write_text("keep")
    (workdir / "link").symlink_to(outside)
    out_dir = tmp_path / "o"
    out_dir.mkdir()

    run_job("gitleaks", workdir, out_dir, _cfg(tmp_path))

    chowned = {path for path, *_ in calls}
    assert {workdir, workdir / "file.txt", workdir / "link", out_dir} <= chowned
    assert outside not in chowned
    assert all(uid == 1000 and gid == 1000 and follow is False for _, uid, gid, follow in calls)


def test_run_job_does_not_chown_when_not_root(tmp_path, monkeypatch):
    log = tmp_path / "docker.log"
    _fake_docker(tmp_path, monkeypatch, log)
    monkeypatch.setattr(sandbox.os, "getuid", lambda: 1234)
    monkeypatch.setattr(sandbox.os, "getgid", lambda: 5678)
    monkeypatch.setattr(sandbox.os, "chown", lambda *a, **k: pytest.fail("chown should not be called"))
    workdir = tmp_path / "w"
    out_dir = tmp_path / "o"
    workdir.mkdir()
    out_dir.mkdir()

    run_job("semgrep", workdir, out_dir, _cfg(tmp_path))


def test_run_sh_disables_repo_suppression_and_copies_osv_date():
    script = SCANNER_DIR / "run.sh"
    text = script.read_text()
    assert re.search(r"--disable-nosem\b", text)
    assert re.search(r"--ignore-gitleaks-allow\b", text)
    assert re.search(r"--config\s+/opt/gitleaks/gitleaks\.toml\b", text)
    assert re.search(r"cp\s+/opt/osv-db/date\s+/out/osv-db-date\b", text)
    assert re.search(r"--offline\b", text)
    for job in ("semgrep", "gitleaks", "osv"):
        assert f"/out/{job}.json" in text
    subprocess.run(["sh", "-n", str(script)], check=True)


def test_dockerfile_bakes_rules_and_osv_db():
    text = (SCANNER_DIR / "Dockerfile").read_text()
    assert "/opt/semgrep-rules" in text
    assert "/opt/osv-db/osv-scalibr/npm/all.zip" in text
    assert "/opt/osv-db/date" in text
    assert "gitleaks.toml" in text
    assert "semgrep" in text and "gitleaks" in text and "osv-scanner" in text


def test_bundled_semgrep_rules_are_mit_licensed():
    rules_dir = SCANNER_DIR / "semgrep-rules"
    assert list(rules_dir.glob("*.yml"))
    assert "MIT License" in (rules_dir / "LICENSE").read_text()
    assert "useDefault = true" in (SCANNER_DIR / "gitleaks.toml").read_text()
