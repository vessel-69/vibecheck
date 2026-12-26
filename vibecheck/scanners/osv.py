import json
from datetime import date, datetime, timezone
from pathlib import Path

from vibecheck import sandbox
from vibecheck.config import Config
from vibecheck.models import Finding, ScannerResult
from vibecheck.sandbox import SandboxTimeout

_LOCKFILES = {"package-lock.json", "yarn.lock", "pnpm-lock.yaml"}
_NO_LOCKFILE = "No lockfile found, so dependencies were not checked."


def parse_osv(raw: dict) -> list[Finding]:
    if not isinstance(raw, dict):
        raise ValueError("osv output must be a JSON object")
    results = raw.get("results", [])
    if not isinstance(results, list):
        raise ValueError("osv results must be a JSON array")
    findings = []
    for result in results:
        if not isinstance(result, dict):
            raise ValueError("osv result must be a JSON object")
        source = result.get("source")
        if not isinstance(source, dict):
            source = {}
        file = str(source["path"]) if source.get("path") else None
        packages = result.get("packages", [])
        if not isinstance(packages, list):
            raise ValueError("osv packages must be a JSON array")
        for entry in packages:
            if not isinstance(entry, dict):
                raise ValueError("osv package must be a JSON object")
            package = entry.get("package")
            if not isinstance(package, dict):
                package = {}
            name = str(package["name"]) if package.get("name") else None
            version = str(package["version"]) if package.get("version") else None
            vulnerabilities = entry.get("vulnerabilities", [])
            if not isinstance(vulnerabilities, list):
                raise ValueError("osv vulnerabilities must be a JSON array")
            for vuln in vulnerabilities:
                if not isinstance(vuln, dict):
                    raise ValueError("osv vulnerability must be a JSON object")
                db_specific = vuln.get("database_specific")
                if not isinstance(db_specific, dict):
                    db_specific = {}
                findings.append(
                    Finding(
                        scanner="osv",
                        rule_id=str(vuln.get("id") or ""),
                        severity=str(db_specific.get("severity") or "unknown"),
                        file=file,
                        line=None,
                        snippet="",
                        message=str(vuln.get("summary") or ""),
                        package=name,
                        version=version,
                    )
                )
    return findings


def _failed(error: str) -> ScannerResult:
    return ScannerResult(name="osv", status="failed", findings=[], error=error)


def _has_lockfile(workdir: Path) -> bool:
    return any(
        path.is_file() and path.name in _LOCKFILES
        for path in Path(workdir).rglob("*")
    )


def _db_date(out_dir: Path) -> date | None:
    try:
        text = (Path(out_dir) / "osv-db-date").read_text().strip()
        return date.fromisoformat(text)
    except (OSError, ValueError):
        return None


def run_osv(workdir: Path, out_dir: Path, cfg: Config) -> ScannerResult:
    if not _has_lockfile(workdir):
        return ScannerResult(
            name="osv",
            status="ok",
            findings=[],
            skipped_reason=_NO_LOCKFILE,
        )
    try:
        sandbox.run_job("osv", workdir, out_dir, cfg)
    except SandboxTimeout as exc:
        return _failed(str(exc) or "osv timed out")
    path = Path(out_dir) / "osv.json"
    try:
        raw = json.loads(path.read_text())
    except OSError as exc:
        return _failed(f"osv produced no output file: {exc}")
    except json.JSONDecodeError as exc:
        return _failed(f"invalid osv JSON: {exc}")
    try:
        findings = parse_osv(raw)
    except ValueError as exc:
        return _failed(f"invalid osv output: {exc}")
    db_date = _db_date(out_dir)
    if db_date is None:
        return ScannerResult(
            name="osv",
            status="partial",
            findings=findings,
            error="OSV database date unknown",
        )
    age = (datetime.now(timezone.utc).date() - db_date).days
    if age > cfg.osv_stale_days:
        return ScannerResult(
            name="osv",
            status="partial",
            findings=findings,
            error=f"OSV database is {age} days old",
        )
    return ScannerResult(name="osv", status="ok", findings=findings)
