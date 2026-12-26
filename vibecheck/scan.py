import json
import os
import re
import shutil
import stat
import tempfile
from collections.abc import Callable, Mapping
from pathlib import Path
from urllib.parse import urlparse

from vibecheck import fetch
from vibecheck.config import Config
from vibecheck.llm import LLMClient, LLMError, SYSTEM_PROMPT, parse_explanations
from vibecheck.models import Finding, ScanResult
from vibecheck.redact import _secret_variants, mask_secret, redact_findings
from vibecheck.scanners import gitleaks, osv, semgrep

_SUPPRESSION_FILES = frozenset(
    {".gitleaks.toml", ".gitleaksignore", ".semgrepignore", "osv-scanner.toml"}
)
_SEVERITY_PRIORITY = {
    "critical": 1,
    "high": 2,
    "error": 2,
    "medium": 3,
    "moderate": 3,
    "warning": 3,
}


def _explain_sort_key(finding: Finding) -> tuple[int, int]:
    if finding.scanner == "gitleaks":
        return (0, 0)
    severity = (finding.severity or "").strip().lower()
    return (1, _SEVERITY_PRIORITY.get(severity, 4))


def _untrusted(value: object) -> str:
    return (
        json.dumps(str(value), ensure_ascii=False)
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
    )


def _untrusted_code(snippet: str) -> str:
    return re.sub(r"</\s*code\s*>", "&lt;/code&gt;", snippet, flags=re.IGNORECASE)


def _finding_block(finding_id: int, finding: Finding) -> str:
    lines = [
        f"Finding id: {finding_id}",
        f"Scanner: {_untrusted(finding.scanner)}",
        f"Rule: {_untrusted(finding.rule_id)}",
        f"Severity: {_untrusted(finding.severity)}",
    ]
    if finding.file:
        lines.append(f"File: {_untrusted(finding.file)}")
    if finding.line is not None:
        lines.append(f"Line: {finding.line}")
    if finding.package:
        lines.append(f"Package: {_untrusted(finding.package)}")
    if finding.version:
        lines.append(f"Version: {_untrusted(finding.version)}")
    lines.append(f"Message: {_untrusted(finding.message)}")
    lines.extend(["Code:", "<code>", _untrusted_code(finding.snippet), "</code>"])
    return "\n".join(lines)


def _explanation_value(explanation: object, name: str) -> object:
    if isinstance(explanation, Mapping):
        return explanation.get(name)
    return getattr(explanation, name, None)


def _is_dismissed(finding: Finding) -> bool:
    if finding.scanner == "gitleaks" or finding.explanation is None:
        return False
    verdict = _explanation_value(finding.explanation, "verdict")
    reason = _explanation_value(finding.explanation, "reason")
    return verdict == "false_positive" and isinstance(reason, str) and bool(reason.strip())


def explain_findings(
    findings: list[Finding],
    client: LLMClient | None,
    cfg: Config,
    allow_request: Callable[[], bool] = lambda: True,
) -> tuple[list[Finding], list[Finding]]:
    if client is None:
        return findings, []
    selected = sorted(findings, key=_explain_sort_key)[: cfg.max_explained_findings]
    if selected:
        numbered = list(enumerate(selected, 1))
        ids = {finding_id for finding_id, _ in numbered}
        prompt = "Explain these findings. Return JSON only, one object per finding id.\n\n"
        prompt += "\n\n".join(
            _finding_block(finding_id, finding) for finding_id, finding in numbered
        )
        explanations = None
        for _ in range(2):
            if not allow_request():
                break
            try:
                content, _, _ = client.complete(SYSTEM_PROMPT, prompt)
                explanations = parse_explanations(content, ids)
                break
            except LLMError:
                explanations = None
        if explanations:
            by_id = {finding_id: finding for finding_id, finding in numbered}
            for finding_id, explanation in explanations.items():
                finding = by_id.get(finding_id)
                if finding is not None:
                    finding.explanation = explanation
    active: list[Finding] = []
    dismissed: list[Finding] = []
    for finding in findings:
        if _is_dismissed(finding):
            dismissed.append(finding)
        else:
            active.append(finding)
    return active, dismissed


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
    allow_request: Callable[[], bool] = lambda: True,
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
        if use_llm and cfg.llm_enabled:
            client = LLMClient(
                cfg.llm_base_url or "",
                cfg.llm_api_key or "",
                cfg.llm_model,
                max_output_tokens=cfg.llm_max_output_tokens,
            )
            if on_stage is not None:
                on_stage("llm")
            findings = [finding for result in results for finding in result.findings]
            explain_findings(findings, client, cfg, allow_request=allow_request)
        return ScanResult(results=results)
    finally:
        for path in (work, out_dir):
            if path is not None:
                shutil.rmtree(path, ignore_errors=True)
