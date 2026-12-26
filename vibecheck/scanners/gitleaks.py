import json
from pathlib import Path

from vibecheck import sandbox
from vibecheck.config import Config
from vibecheck.models import Finding, ScannerResult
from vibecheck.redact import _mask_secret_all
from vibecheck.sandbox import SandboxTimeout


def _line_from_match(match: str, secret: str) -> str:
    lines = match.splitlines()
    if not lines:
        return ""
    if secret:
        for part in [secret, *(line for line in secret.splitlines() if line)]:
            for line in lines:
                if part in line:
                    return line.strip()
    return lines[0].strip()


def parse_gitleaks(raw: list[dict]) -> list[Finding]:
    if not isinstance(raw, list):
        raise ValueError("gitleaks output must be a JSON array")
    findings = []
    for item in raw:
        if not isinstance(item, dict):
            raise ValueError("gitleaks finding must be a JSON object")
        rule_id = str(item.get("RuleID") or "")
        secret = str(item.get("Secret") or "")
        file = str(item["File"]) if item.get("File") else None
        start_line = item.get("StartLine")
        try:
            line = int(start_line) if start_line is not None else None
        except (TypeError, ValueError):
            line = None
        match = str(item.get("Match") or "")
        description = str(item.get("Description") or "")
        snippet = _mask_secret_all(_line_from_match(match, secret), secret, rule_id)
        message = _mask_secret_all(description, secret, rule_id)
        findings.append(
            Finding(
                scanner="gitleaks",
                rule_id=rule_id,
                severity="critical",
                file=file,
                line=line,
                snippet=snippet,
                message=message,
            )
        )
    return findings


def _failed(error: str) -> ScannerResult:
    return ScannerResult(name="gitleaks", status="failed", findings=[], error=error)


def run_gitleaks(workdir: Path, out_dir: Path, cfg: Config) -> ScannerResult:
    try:
        sandbox.run_job("gitleaks", workdir, out_dir, cfg)
    except SandboxTimeout as exc:
        return _failed(str(exc) or "gitleaks timed out")
    path = Path(out_dir) / "gitleaks.json"
    try:
        raw = json.loads(path.read_text())
    except OSError as exc:
        return _failed(f"gitleaks produced no output file: {exc}")
    except json.JSONDecodeError as exc:
        return _failed(f"invalid gitleaks JSON: {exc}")
    try:
        findings = parse_gitleaks(raw)
    except ValueError as exc:
        return _failed(f"invalid gitleaks output: {exc}")
    secrets = [
        str(item["Secret"])
        for item in raw
        if isinstance(item, dict) and item.get("Secret")
    ]
    return ScannerResult(name="gitleaks", status="ok", findings=findings, secrets=secrets)
