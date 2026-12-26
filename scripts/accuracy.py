"""Measure the share of active VibeCheck findings labelled real."""

import json
import sys


def accuracy(labels: list[dict]) -> float:
    active = [label for label in labels if label.get("section") == "active"]
    if not active:
        return 0.0
    real = sum(1 for label in active if label.get("truth") == "real")
    return real / len(active)


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1:
        print("usage: accuracy.py <labels.json>", file=sys.stderr)
        return 2
    with open(args[0], encoding="utf-8") as fh:
        labels = json.load(fh)
    print(f"{accuracy(labels) * 100:.1f}%")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
