import argparse
import json
import sys
from datetime import datetime, timezone

from vibecheck.config import load_config
from vibecheck.fetch import FetchError
from vibecheck.report import build_report, render_markdown
from vibecheck.scan import run_scan


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="vibecheck",
        description="Plain-language security scanner for AI-built JS/TS apps",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)
    scan_parser = subparsers.add_parser(
        "scan", help="scan a GitHub repository URL or local directory"
    )
    scan_parser.add_argument("target", help="GitHub repository URL or local directory")
    scan_parser.add_argument(
        "--format",
        choices=("md", "json"),
        default="md",
        help="report format (default: md)",
    )
    scan_parser.add_argument(
        "--no-llm",
        action="store_true",
        help="do not send findings to an AI reviewer",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    cfg = load_config()
    use_llm = not args.no_llm
    try:
        result = run_scan(args.target, cfg=cfg, use_llm=use_llm)
    except FetchError as exc:
        print(str(exc), file=sys.stderr)
        return 1

    llm_enabled = use_llm and cfg.llm_enabled
    report = build_report(
        result,
        llm_enabled=llm_enabled,
        llm_provider=cfg.llm_model if llm_enabled else None,
        generated_at=datetime.now(timezone.utc),
    )
    if args.format == "json":
        print(json.dumps(report, indent=2))
    else:
        print(render_markdown(report))

    if result.status == "failed":
        details = [
            f"{item.name}: {item.error}"
            for item in result.results
            if item.status == "failed" and item.error
        ]
        print("\n".join(details) or "Scan failed.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
