from collections.abc import Mapping
from dataclasses import dataclass
import os
from pathlib import Path

DEFAULT_LLM_BASE_URL = "https://openrouter.ai/api/v1"


@dataclass(frozen=True)
class Config:
    data_dir: Path
    db_path: Path
    scanner_image: str = "vibecheck-scanner"
    max_repo_mb: int = 100
    max_explained_findings: int = 10
    max_llm_requests_per_day: int = 50
    max_scans_per_ip_per_day: int = 5
    max_scans_per_day_global: int = 30
    ip_hash_salt: str = ""
    trust_cf_header: bool = False
    llm_base_url: str | None = None
    llm_api_key: str | None = None
    llm_model: str = "openrouter/free"
    llm_max_output_tokens: int = 4000
    scan_timeout_s: int = 120
    clone_timeout_s: int = 60
    report_retention_days: int = 7
    osv_stale_days: int = 14

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_api_key and self.llm_base_url)


def _int(env: Mapping[str, str], key: str, default: int) -> int:
    value = env.get(key)
    return int(value) if value else default


def _bool(env: Mapping[str, str], key: str, default: bool) -> bool:
    value = env.get(key)
    if not value:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _path(env: Mapping[str, str], key: str, default: Path) -> Path:
    value = env.get(key)
    return Path(value).expanduser() if value else default


def load_config(env: Mapping[str, str] | None = None) -> Config:
    env = os.environ if env is None else env
    data_dir = _path(env, "DATA_DIR", Path.home() / ".local/share/vibecheck")
    base_url = env.get("LLM_BASE_URL", DEFAULT_LLM_BASE_URL)
    return Config(
        data_dir=data_dir,
        db_path=data_dir / "vibecheck.db",
        scanner_image=env.get("SCANNER_IMAGE") or "vibecheck-scanner",
        max_repo_mb=_int(env, "MAX_REPO_MB", 100),
        max_explained_findings=_int(env, "MAX_EXPLAINED_FINDINGS", 10),
        max_llm_requests_per_day=_int(env, "MAX_LLM_REQUESTS_PER_DAY", 50),
        max_scans_per_ip_per_day=_int(env, "MAX_SCANS_PER_IP_PER_DAY", 5),
        max_scans_per_day_global=_int(env, "MAX_SCANS_PER_DAY_GLOBAL", 30),
        ip_hash_salt=env.get("IP_HASH_SALT") or "",
        trust_cf_header=_bool(env, "TRUST_CF_HEADER", False),
        llm_base_url=base_url.strip(),
        llm_api_key=(env.get("LLM_API_KEY") or "").strip() or None,
        llm_model=env.get("LLM_MODEL") or "openrouter/free",
        llm_max_output_tokens=_int(env, "LLM_MAX_OUTPUT_TOKENS", 4000),
        scan_timeout_s=_int(env, "SCAN_TIMEOUT_S", 120),
        clone_timeout_s=_int(env, "CLONE_TIMEOUT_S", 60),
        report_retention_days=_int(env, "REPORT_RETENTION_DAYS", 7),
        osv_stale_days=_int(env, "OSV_STALE_DAYS", 14),
    )
