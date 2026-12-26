from vibecheck.models import Finding
from vibecheck.redact import mask_secret, redact_findings


def test_mask_secret_replaces_every_occurrence():
    assert mask_secret("key=abc123 key=abc123", "abc123", "generic-api-key") == (
        "key=[REDACTED:generic-api-key] key=[REDACTED:generic-api-key]"
    )


def test_mask_secret_empty_secret_returns_text_unchanged():
    assert mask_secret("unchanged", "", "rule") == "unchanged"


def test_redact_findings_masks_secret_in_all_text_fields_of_all_scanners():
    secret = "sk_live_FAKE123"
    finding = Finding(
        scanner="semgrep",
        rule_id="js.hardcoded",
        severity="high",
        file=f"src/{secret}.ts",
        line=4,
        snippet=f'const key = "{secret}";',
        message=f"Found {secret}",
        package=f"pkg-{secret}",
        version=f"1.0-{secret}",
        explanation={"what_could_happen": f"leak {secret}", "where": [f"line {secret}"]},
    )

    redact_findings([finding], [secret])

    for field in ("file", "snippet", "message", "package", "version"):
        assert secret not in getattr(finding, field)
        assert "[REDACTED:js.hardcoded]" in getattr(finding, field)
    assert secret not in finding.explanation["what_could_happen"]
    assert secret not in finding.explanation["where"][0]


def test_redact_findings_masks_multiline_secret_and_each_line():
    secret = "BEGIN_KEY\nline_two_secret\nEND_KEY"
    finding = Finding(
        scanner="semgrep",
        rule_id="rule-1",
        severity="high",
        file="a.js",
        line=1,
        snippet="BEGIN_KEY\nline_two_secret\nEND_KEY",
        message="found line_two_secret",
    )

    redact_findings([finding], [secret])

    assert "BEGIN_KEY" not in finding.snippet
    assert "line_two_secret" not in finding.snippet
    assert "END_KEY" not in finding.message
    assert "[REDACTED:rule-1]" in finding.message


def test_redact_findings_masks_quoted_literals_of_eight_or_more_chars_in_snippets():
    finding = Finding(
        scanner="semgrep",
        rule_id="rule-1",
        severity="high",
        file="a.js",
        line=1,
        snippet='const a = "https://evil.example/steal"; const b = "short";',
        message='message keeps "a long quoted string"',
    )

    redact_findings([finding], [])

    assert "https://evil.example/steal" not in finding.snippet
    assert '[REDACTED]' in finding.snippet
    assert '"short"' in finding.snippet
    assert 'message keeps "a long quoted string"' == finding.message


def test_redact_findings_keeps_rule_marker_intact():
    finding = Finding(
        scanner="gitleaks",
        rule_id="stripe-key",
        severity="critical",
        file="config.ts",
        line=2,
        snippet='const key = "[REDACTED:stripe-key]";',
        message="Stripe key",
    )

    redact_findings([finding], ["sk_live_FAKE123"])

    assert "[REDACTED:stripe-key]" in finding.snippet
