from vibecheck.models import Finding, ScanResult, ScannerResult


def make_finding(**overrides):
    fields = dict(
        scanner="gitleaks",
        rule_id="aws-access-token",
        severity="critical",
        file="index.js",
        line=3,
        snippet="const k = 'AKIA...'",
        message="Hardcoded AWS key",
    )
    fields.update(overrides)
    return Finding(**fields)


def test_finding_optional_fields_default_to_none():
    f = make_finding()
    assert f.package is None
    assert f.version is None
    assert f.explanation is None


def test_scanner_result_secrets_excluded_from_repr_and_serialization():
    r = ScannerResult(
        name="gitleaks",
        status="ok",
        findings=[make_finding()],
        secrets=["s3cr3t-value"],
    )
    assert r.secrets == ["s3cr3t-value"]
    assert "s3cr3t-value" not in repr(r)
    assert "s3cr3t-value" not in str(r.model_dump())
    assert "s3cr3t-value" not in r.model_dump_json()


def test_scan_result_status():
    def sr(status):
        return ScannerResult(name="s", status=status, findings=[])

    assert ScanResult(results=[sr("ok"), sr("ok")]).status == "complete"
    assert ScanResult(results=[sr("ok"), sr("partial")]).status == "partial"
    assert ScanResult(results=[sr("ok"), sr("failed")]).status == "partial"
    assert ScanResult(results=[sr("failed"), sr("failed")]).status == "failed"
    assert ScanResult(results=[]).status == "failed"


def test_scan_result_findings_concatenated():
    f1, f2 = make_finding(rule_id="a"), make_finding(rule_id="b")
    scan = ScanResult(results=[
        ScannerResult(name="a", status="ok", findings=[f1]),
        ScannerResult(name="b", status="ok", findings=[f2]),
    ])
    assert scan.findings == [f1, f2]
