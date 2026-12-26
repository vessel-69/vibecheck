import json
from pathlib import Path

from vibecheck import sandbox
from vibecheck.config import Config
from vibecheck.models import Finding, ScannerResult
from vibecheck.sandbox import SandboxTimeout


def _error_message(error: object) -> str:
    if isinstance(error, dict):
        return str(error.get("message") or error.get("type") or "semgrep error")
    return str(error)


def parse_semgrep(raw: dict) -> tuple[list[Finding], list[str]]:
    if not isinstance(raw, dict):
        raise ValueError("semgrep output must be a JSON object")
    results = raw.get("results", [])
    if not isinstance(results, list):
        raise ValueError("semgrep results must be a JSON array")
    findings = []
    for item in results:
        if not isinstance(item, dict):
            raise ValueError("semgrep result must be a JSON object")
        extra = item.get("extra")
        if not isinstance(extra, dict):
            extra = {}
        start = item.get("start")
        if not isinstance(start, dict):
            start = {}
        raw_line = start.get("line")
        try:
            line = int(raw_line) if raw_line is not None else None
        except (TypeError, ValueError):
            line = None
        findings.append(
            Finding(
                scanner="semgrep",
                rule_id=str(item.get("check_id") or ""),
                severity=str(extra.get("severity") or ""),
                file=str(item["path"]) if item.get("path") else None,
                line=line,
                snippet=str(extra.get("lines") or ""),
                message=str(extra.get("message") or ""),
            )
        )
    raw_errors = raw.get("errors") or []
    if not isinstance(raw_errors, list):
        raise ValueError("semgrep errors must be a JSON array")
    errors = [_error_message(error) for error in raw_errors]
    return findings, errors


def _failed(error: str) -> ScannerResult:
    return ScannerResult(name="semgrep", status="failed", findings=[], error=error)


def run_semgrep(workdir: Path, out_dir: Path, cfg: Config) -> ScannerResult:
    try:
        sandbox.run_job("semgrep", workdir, out_dir, cfg)
    except SandboxTimeout as exc:
        return _failed(str(exc) or "semgrep timed out")
    path = Path(out_dir) / "semgrep.json"
    try:
        raw = json.loads(path.read_text())
    except OSError as exc:
        return _failed(f"semgrep produced no output file: {exc}")
    except json.JSONDecodeError as exc:
        return _failed(f"invalid semgrep JSON: {exc}")
    try:
        findings, errors = parse_semgrep(raw)
    except ValueError as exc:
        return _failed(f"invalid semgrep output: {exc}")
    if errors:
        return ScannerResult(
            name="semgrep",
            status="partial",
            findings=findings,
            error="; ".join(errors),
        )
    return ScannerResult(name="semgrep", status="ok", findings=findings)
