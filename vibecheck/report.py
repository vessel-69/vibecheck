import re
from collections.abc import Mapping
from datetime import datetime

from vibecheck.models import Finding, ScanResult

PARTIAL_BANNER = "This scan did not finish — do not treat it as a pass."
DISCLAIMER = "No findings does not mean the app is secure."
REVOKE_LINE = (
    "Revoke and replace this key first — deleting it from the code is not enough."
)
UNEXPLAINED_LABEL = (
    "Could not be explained by the AI reviewer. Showing the scanner result."
)

_CHECKED_BY_SCANNER = {
    "gitleaks": "secrets in files",
    "osv": "known vulnerable packages",
    "semgrep": "fixed Semgrep ruleset",
}
_CHECKED = [
    "secrets in files",
    "known vulnerable packages",
    "fixed Semgrep ruleset",
]
_NOT_CHECKED = [
    "broken access rules",
    "logic flaws",
    "runtime behavior",
    "non-JS/TS code",
]
_URGENCY_ORDER = {"high": 0, "medium": 1, "low": 2}
_HIGH_SEVERITY = {"critical", "high", "error"}
_MEDIUM_SEVERITY = {"medium", "moderate", "warning"}


def _field(obj, name, default=None):
    if obj is None:
        return default
    if isinstance(obj, Mapping):
        return obj.get(name, default)
    return getattr(obj, name, default)


def _severity_urgency(severity: str | None) -> str:
    value = (severity or "").strip().lower()
    if value in _HIGH_SEVERITY:
        return "high"
    if value in _MEDIUM_SEVERITY:
        return "medium"
    return "low"


def _fix_prompt(finding: Finding) -> str:
    rule = finding.rule_id or "this finding"
    if finding.file and finding.line is not None:
        where = f"{finding.file} at line {finding.line}"
    elif finding.file:
        where = finding.file
    elif finding.line is not None:
        where = f"line {finding.line}"
    else:
        where = "the repository"
    return f"Fix {rule} in {where}."


def _finding_dict(finding: Finding, *, llm_enabled: bool) -> dict:
    explanation = finding.explanation if llm_enabled else None
    explained = explanation is not None
    urgency = None
    if explained:
        urgency = str(_field(explanation, "urgency") or "").strip().lower()
        if urgency not in _URGENCY_ORDER:
            urgency = None
    if urgency is None:
        urgency = _severity_urgency(finding.severity)

    how_to_fix = _field(explanation, "how_to_fix") if explained else None
    how_to_fix = str(how_to_fix) if how_to_fix is not None else None
    if finding.scanner == "gitleaks":
        if not how_to_fix:
            how_to_fix = REVOKE_LINE
        elif not how_to_fix.startswith(REVOKE_LINE):
            how_to_fix = f"{REVOKE_LINE}\n\n{how_to_fix}"

    def text(name):
        value = _field(explanation, name) if explained else None
        return str(value) if value is not None else None

    label = UNEXPLAINED_LABEL if llm_enabled and not explained else None
    return {
        "scanner": finding.scanner,
        "rule_id": finding.rule_id,
        "severity": finding.severity,
        "file": finding.file,
        "line": finding.line,
        "snippet": finding.snippet,
        "message": finding.message,
        "package": finding.package,
        "version": finding.version,
        "urgency": urgency,
        "verdict": text("verdict"),
        "what_could_happen": text("what_could_happen"),
        "where": text("where"),
        "how_to_fix": how_to_fix,
        "reason": text("reason"),
        "fix_prompt": _fix_prompt(finding),
        "label": label,
    }


def build_report(
    scan: ScanResult,
    *,
    llm_enabled: bool,
    llm_provider: str | None,
    generated_at: datetime,
) -> dict:
    skipped = [r for r in scan.results if r.skipped_reason]
    skipped_items = {
        _CHECKED_BY_SCANNER[r.name] for r in skipped if r.name in _CHECKED_BY_SCANNER
    }
    checked = [item for item in _CHECKED if item not in skipped_items]
    not_checked = list(_NOT_CHECKED)
    for result in skipped:
        item = _CHECKED_BY_SCANNER.get(result.name)
        if item and item not in not_checked:
            not_checked.append(item)

    status = scan.status
    warnings: list[str] = []
    if status != "complete":
        warnings.append(PARTIAL_BANNER)
    for result in scan.results:
        if result.skipped_reason:
            warnings.append(result.skipped_reason)
        elif result.status == "failed":
            warnings.append(f"{result.name} failed: {result.error or 'unknown error'}")
        elif result.status == "partial":
            warnings.append(
                f"{result.name} only partly finished: "
                f"{result.error or 'unknown error'}"
            )

    active: list[dict] = []
    dismissed: list[dict] = []
    for finding in scan.findings:
        explanation = finding.explanation if llm_enabled else None
        reason = _field(explanation, "reason") if explanation is not None else None
        is_false_positive = (
            explanation is not None
            and _field(explanation, "verdict") == "false_positive"
            and finding.scanner != "gitleaks"
            and isinstance(reason, str)
            and bool(reason.strip())
        )
        item = _finding_dict(finding, llm_enabled=llm_enabled)
        if is_false_positive:
            dismissed.append(item)
        else:
            active.append(item)
    active.sort(key=lambda item: _URGENCY_ORDER[item["urgency"]])

    return {
        "status": status,
        "generated_at": generated_at.isoformat(),
        "findings": active,
        "dismissed": dismissed,
        "checked": checked,
        "not_checked": not_checked,
        "warnings": warnings,
        "disclaimer": DISCLAIMER,
        "llm_enabled": llm_enabled,
        "llm_provider": llm_provider,
    }


def _escape_line(text: str) -> str:
    return re.sub(r"([\\`*_\[\]()#|~!])", r"\\\1", text)


def _html_escape(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _escape_inline(text: object) -> str:
    value = re.sub(r"[\r\n]+", " ", str(text))
    return _escape_line(_html_escape(value))


def _escape_text(text: object) -> str:
    value = _html_escape(str(text))
    return "\n".join(_escape_line(line) for line in value.splitlines())


def _fenced(text: object) -> str:
    content = "" if text is None else str(text)
    longest = max((len(run) for run in re.findall(r"`+", content)), default=0)
    fence = "`" * max(3, longest + 1)
    return f"{fence}\n{content.rstrip()}\n{fence}"


def _location(finding: dict) -> str:
    parts = []
    if finding.get("file"):
        loc = str(finding["file"])
        if finding.get("line") is not None:
            loc = f"{loc}:{finding['line']}"
        parts.append(loc)
    elif finding.get("line") is not None:
        parts.append(f"line {finding['line']}")
    if finding.get("package"):
        package = str(finding["package"])
        if finding.get("version"):
            package = f"{package}@{finding['version']}"
        parts.append(package)
    return ", ".join(parts)


def render_markdown(report: dict) -> str:
    lines = ["# VibeCheck report", "", f"**Status:** {report['status']}", ""]
    if report.get("llm_enabled"):
        provider = report.get("llm_provider") or "configured provider"
        lines += [f"**AI reviewer:** {_escape_inline(provider)}", ""]

    warnings = report.get("warnings") or []
    if warnings:
        lines += ["## Warnings", ""]
        for warning in warnings:
            lines += [f"- {_escape_inline(warning)}"]
        lines += [""]

    lines += ["## Findings", ""]
    findings = report.get("findings") or []
    if not findings:
        lines += ["No findings were reported by the scanners.", ""]
    for index, finding in enumerate(findings, 1):
        rule = _escape_inline(finding.get("rule_id") or "unknown rule")
        lines += [f"### {index}. [{finding['urgency']}] {rule}", ""]
        lines += [f"**Scanner:** {_escape_inline(finding.get('scanner') or '')}", ""]
        location = _location(finding)
        if location:
            lines += [f"**Location:** {_escape_inline(location)}", ""]
        if finding.get("label"):
            lines += [f"> {finding['label']}", ""]
        if finding.get("message"):
            lines += [f"**Scanner message:** {_escape_inline(finding['message'])}", ""]
        if finding.get("snippet"):
            lines += ["**Code snippet:**", "", _fenced(finding["snippet"]), ""]
        if finding.get("what_could_happen"):
            lines += [
                "**What could happen**",
                "",
                _escape_text(finding["what_could_happen"]),
                "",
            ]
        if finding.get("where"):
            lines += ["**Where**", "", _escape_text(finding["where"]), ""]
        if finding.get("how_to_fix"):
            lines += ["**How to fix**", "", _escape_text(finding["how_to_fix"]), ""]
        lines += ["**Fix prompt**", "", _fenced(finding.get("fix_prompt")), ""]

    dismissed = report.get("dismissed") or []
    if dismissed:
        lines += ["## Dismissed", ""]
        for finding in dismissed:
            rule = _escape_inline(finding.get("rule_id") or "unknown rule")
            lines += [f"### {rule}", ""]
            if finding.get("reason"):
                lines += ["**Reason:**", "", _escape_text(finding["reason"]), ""]
            if finding.get("message"):
                lines += [
                    f"**Scanner message:** {_escape_inline(finding['message'])}",
                    "",
                ]
            if finding.get("snippet"):
                lines += ["**Code snippet:**", "", _fenced(finding["snippet"]), ""]

    lines += ["## Checked", ""]
    lines += [f"- {_escape_inline(item)}" for item in report.get("checked") or []]
    lines += ["", "## Not checked", ""]
    lines += [f"- {_escape_inline(item)}" for item in report.get("not_checked") or []]
    lines += ["", "---", "", report.get("disclaimer") or DISCLAIMER, ""]
    return "\n".join(lines)
