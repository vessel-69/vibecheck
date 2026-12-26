from dataclasses import FrozenInstanceError
from pathlib import Path

import pytest

from vibecheck.config import Config, load_config


def test_defaults():
    cfg = load_config({})
    assert cfg.data_dir == Path.home() / ".local/share/vibecheck"
    assert cfg.db_path == cfg.data_dir / "vibecheck.db"
    assert cfg.scanner_image == "vibecheck-scanner"
    assert cfg.max_repo_mb == 100
    assert cfg.max_explained_findings == 10
    assert cfg.max_llm_requests_per_day == 50
    assert cfg.max_scans_per_ip_per_day == 5
    assert cfg.max_scans_per_day_global == 30
    assert cfg.ip_hash_salt == ""
    assert cfg.trust_cf_header is False
    assert cfg.llm_base_url == "https://openrouter.ai/api/v1"
    assert cfg.llm_api_key is None
    assert cfg.llm_model == "openrouter/free"
    assert cfg.llm_max_output_tokens == 4000
    assert cfg.scan_timeout_s == 120
    assert cfg.clone_timeout_s == 60
    assert cfg.report_retention_days == 7
    assert cfg.osv_stale_days == 14
    assert cfg.llm_enabled is False


def test_llm_enabled_with_key_and_default_base_url():
    cfg = load_config({"LLM_API_KEY": "sk-test"})
    assert cfg.llm_enabled is True


def test_empty_llm_base_url_disables_llm():
    cfg = load_config({"LLM_API_KEY": "sk-test", "LLM_BASE_URL": ""})
    assert cfg.llm_enabled is False


def test_missing_llm_api_key_disables_llm():
    cfg = load_config({"LLM_BASE_URL": "http://localhost:11434/v1"})
    assert cfg.llm_enabled is False


def test_max_repo_mb_override():
    assert load_config({"MAX_REPO_MB": "5"}).max_repo_mb == 5


def test_other_env_overrides():
    cfg = load_config({
        "DATA_DIR": "/tmp/vc",
        "SCANNER_IMAGE": "custom-scanner",
        "MAX_EXPLAINED_FINDINGS": "3",
        "MAX_LLM_REQUESTS_PER_DAY": "7",
        "MAX_SCANS_PER_IP_PER_DAY": "2",
        "MAX_SCANS_PER_DAY_GLOBAL": "9",
        "IP_HASH_SALT": "pepper",
        "TRUST_CF_HEADER": "1",
        "LLM_BASE_URL": "http://localhost:11434/v1",
        "LLM_API_KEY": "sk-test",
        "LLM_MODEL": "local-model",
        "LLM_MAX_OUTPUT_TOKENS": "1000",
        "SCAN_TIMEOUT_S": "30",
        "CLONE_TIMEOUT_S": "15",
        "REPORT_RETENTION_DAYS": "3",
        "OSV_STALE_DAYS": "5",
    })
    assert cfg.data_dir == Path("/tmp/vc")
    assert cfg.db_path == Path("/tmp/vc/vibecheck.db")
    assert cfg.scanner_image == "custom-scanner"
    assert cfg.max_explained_findings == 3
    assert cfg.max_llm_requests_per_day == 7
    assert cfg.max_scans_per_ip_per_day == 2
    assert cfg.max_scans_per_day_global == 9
    assert cfg.ip_hash_salt == "pepper"
    assert cfg.trust_cf_header is True
    assert cfg.llm_base_url == "http://localhost:11434/v1"
    assert cfg.llm_api_key == "sk-test"
    assert cfg.llm_model == "local-model"
    assert cfg.llm_max_output_tokens == 1000
    assert cfg.scan_timeout_s == 30
    assert cfg.clone_timeout_s == 15
    assert cfg.report_retention_days == 3
    assert cfg.osv_stale_days == 5
    assert cfg.llm_enabled is True


def test_config_is_frozen():
    cfg = load_config({})
    with pytest.raises(FrozenInstanceError):
        cfg.max_repo_mb = 1
