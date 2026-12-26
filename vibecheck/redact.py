import re
from collections.abc import Iterable
from typing import Any

from pydantic import BaseModel

from vibecheck.models import Finding

_QUOTED = re.compile(r"""(["'`])((?:\\.|(?!\1)[^\\\n])*)\1""")
_TEXT_FIELDS = (
    "scanner", "rule_id", "severity", "file", "snippet", "message", "package", "version",
)


def mask_secret(text: str, secret: str, rule_id: str) -> str:
    if not secret:
        return text
    return text.replace(secret, f"[REDACTED:{rule_id}]")


def _mask_secret_all(text: str, secret: str, rule_id: str) -> str:
    text = mask_secret(text, secret, rule_id)
    if "\n" in secret or "\r" in secret:
        for line in secret.splitlines():
            text = mask_secret(text, line, rule_id)
    return text


def _secret_variants(secrets: Iterable[str]) -> list[str]:
    variants = set()
    for secret in secrets:
        if not secret:
            continue
        variants.add(secret)
        if "\n" in secret or "\r" in secret:
            variants.update(line for line in secret.splitlines() if line)
    return sorted(variants, key=len, reverse=True)


def _mask_quoted_literal(match: re.Match[str]) -> str:
    quote, body = match.group(1), match.group(2)
    if len(body) < 8 or "[REDACTED" in body:
        return match.group(0)
    return f"{quote}[REDACTED]{quote}"


def _mask_obj(value: Any, variants: list[str], rule_id: str) -> Any:
    if isinstance(value, str):
        for secret in variants:
            value = mask_secret(value, secret, rule_id)
        return value
    if isinstance(value, list):
        return [_mask_obj(item, variants, rule_id) for item in value]
    if isinstance(value, dict):
        return {key: _mask_obj(item, variants, rule_id) for key, item in value.items()}
    if isinstance(value, BaseModel):
        for name in type(value).model_fields:
            setattr(value, name, _mask_obj(getattr(value, name), variants, rule_id))
        return value
    return value


def redact_findings(findings: Iterable[Finding], secrets: Iterable[str]) -> list[Finding]:
    variants = _secret_variants(secrets)
    result = list(findings)
    for finding in result:
        rule_id = finding.rule_id
        for field in _TEXT_FIELDS:
            value = getattr(finding, field)
            if isinstance(value, str):
                for secret in variants:
                    value = mask_secret(value, secret, rule_id)
                setattr(finding, field, value)
        finding.explanation = _mask_obj(finding.explanation, variants, rule_id)
        finding.snippet = _QUOTED.sub(_mask_quoted_literal, finding.snippet)
    return result
