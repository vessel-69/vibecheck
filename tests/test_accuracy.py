import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts.accuracy import accuracy


def test_accuracy_counts_real_active_ratio():
    labels = [
        {"finding_id": "1", "truth": "real", "section": "active"},
        {"finding_id": "2", "truth": "real", "section": "active"},
        {"finding_id": "3", "truth": "real", "section": "active"},
        {"finding_id": "4", "truth": "not_real", "section": "active"},
        {"finding_id": "5", "truth": "not_real", "section": "dismissed"},
        {"finding_id": "6", "truth": "real", "section": "dismissed"},
    ]
    assert accuracy(labels) == 0.75


def test_accuracy_no_active_findings_is_zero():
    assert accuracy([]) == 0.0
    assert accuracy(
        [{"finding_id": "1", "truth": "real", "section": "dismissed"}]
    ) == 0.0


def test_cli_reads_labels_and_prints_percentage(tmp_path):
    labels = [
        {"finding_id": "1", "truth": "real", "section": "active"},
        {"finding_id": "2", "truth": "real", "section": "active"},
        {"finding_id": "3", "truth": "real", "section": "active"},
        {"finding_id": "4", "truth": "not_real", "section": "active"},
        {"finding_id": "5", "truth": "not_real", "section": "dismissed"},
        {"finding_id": "6", "truth": "real", "section": "dismissed"},
    ]
    path = tmp_path / "labels.json"
    path.write_text(json.dumps(labels), encoding="utf-8")

    result = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "accuracy.py"), str(path)],
        capture_output=True,
        text=True,
        check=True,
    )

    assert result.stdout.strip() == "75.0%"
