from typing import Literal

from pydantic import BaseModel, Field


class Finding(BaseModel):
    scanner: str
    rule_id: str
    severity: str
    file: str | None
    line: int | None
    snippet: str
    message: str
    package: str | None = None
    version: str | None = None
    explanation: object | None = None


class ScannerResult(BaseModel):
    name: str
    status: Literal["ok", "partial", "failed"]
    findings: list[Finding]
    error: str | None = None
    skipped_reason: str | None = None
    # In memory only: never logged, printed, or serialized.
    secrets: list[str] = Field(default_factory=list, repr=False, exclude=True)


class ScanResult(BaseModel):
    results: list[ScannerResult]

    @property
    def status(self) -> Literal["failed", "partial", "complete"]:
        if all(r.status == "failed" for r in self.results):
            return "failed"
        if any(r.status != "ok" for r in self.results):
            return "partial"
        return "complete"

    @property
    def findings(self) -> list[Finding]:
        return [f for r in self.results for f in r.findings]
