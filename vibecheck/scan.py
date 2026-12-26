import os
import shutil
import stat
import tempfile
from collections.abc import Callable
from pathlib import Path
from urllib.parse import urlparse

from vibecheck import fetch
from vibecheck.config import Config
from vibecheck.models import ScanResult
from vibecheck.redact import _secret_variants, mask_secret, redact_findings
from vibecheck.scanners import gitleaks, osv, semgrep

_SUPPRESSION_FILES = frozenset(
    {".gitleaks.toml", ".gitleaksignore", ".semgrepignore", "osv-scanner.toml"}
)


def _is_url(target: str) -> bool:
    return bool(urlparse(target).scheme)


def _copy_local(source: Path, dest: Path, *, max_mb: int) -> None:
    if source.is_symlink() or not source.is_dir():
        raise fetch.FetchError(f"Local target is not a directory: {source}")
    cap = max_mb * 1024 * 1024
    total = 0
    try:
        for dirpath, dirnames, filenames in os.walk(source, followlinks=False):
            dirnames[:] = [
                name
                for name in dirnames
                if not os.path.islink(os.path.join(dirpath, name))
            ]
            rel = os.path.relpath(dirpath, source)
            target_dir = dest if rel == "." else dest / rel
            target_dir.mkdir(parents=True, exist_ok=True)
            for name in filenames:
                src_path = os.path.join(dirpath, name)
                try:
                    info = os.lstat(src_path)
                except OSError as exc:
                    raise fetch.FetchError(f"Cannot read local file: {exc}") from None
                if stat.S_ISLNK(info.st_mode) or not stat.S_ISREG(info.st_mode):
                    continue
                total += info.st_size
                if total > cap:
                    raise fetch.FetchError(
                        f"Local repository exceeds {max_mb} MB limit"
                    )
                try:
                    shutil.copy2(src_path, target_dir / name, follow_symlinks=False)
                except OSError as exc:
                    raise fetch.FetchError(f"Cannot copy local file: {exc}") from None
    except OSError as exc:
        raise fetch.FetchError(f"Cannot copy local target: {exc}") from None


def _remove_suppression_files(workdir: Path) -> None:
    for dirpath, dirnames, filenames in os.walk(workdir, followlinks=False):
        for name in list(dirnames) + filenames:
            if name not in _SUPPRESSION_FILES:
                continue
            path = os.path.join(dirpath, name)
            if os.path.islink(path) or os.path.isfile(path):
                os.unlink(path)
            if name in dirnames:
                dirnames.remove(name)


def _redact(results) -> None:
    secrets = [secret for result in results for secret in result.secrets if secret]
    if not secrets:
        return
    findings = [finding for result in results for finding in result.findings]
    redact_findings(findings, secrets)
    variants = _secret_variants(secrets)
    for result in results:
        for field in ("error", "skipped_reason"):
            value = getattr(result, field)
            if value:
                for secret in variants:
                    value = mask_secret(value, secret, result.name)
                setattr(result, field, value)


def run_scan(
    target: str,
    *,
    cfg: Config,
    use_llm: bool,
    on_stage: Callable[[str], None] | None = None,
) -> ScanResult:
    if not target or not target.strip():
        raise fetch.FetchError("Target is required")
    data_dir = Path(cfg.data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)
    work: Path | None = None
    out_dir: Path | None = None
    try:
        if _is_url(target):
            fetch.validate_repo_url(target)
            work = Path(tempfile.mkdtemp(dir=data_dir))
            out_dir = Path(tempfile.mkdtemp(dir=data_dir))
            if on_stage is not None:
                on_stage("fetch")
            fetch.clone_repo(
                target,
                work,
                max_mb=cfg.max_repo_mb,
                timeout_s=cfg.clone_timeout_s,
            )
        else:
            source = Path(target)
            if source.is_symlink() or not source.is_dir():
                raise fetch.FetchError(f"Local target is not a directory: {source}")
            work = Path(tempfile.mkdtemp(dir=data_dir))
            out_dir = Path(tempfile.mkdtemp(dir=data_dir))
            if on_stage is not None:
                on_stage("fetch")
            _copy_local(source, work, max_mb=cfg.max_repo_mb)

        _remove_suppression_files(work)
        if on_stage is not None:
            on_stage("scan")
        results = [
            gitleaks.run_gitleaks(work, out_dir, cfg),
            semgrep.run_semgrep(work, out_dir, cfg),
            osv.run_osv(work, out_dir, cfg),
        ]
        _redact(results)
        return ScanResult(results=results)
    finally:
        for path in (work, out_dir):
            if path is not None:
                shutil.rmtree(path, ignore_errors=True)
