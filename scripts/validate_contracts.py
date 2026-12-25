import json
from pathlib import Path
import sys

import yaml

ROOT = Path(__file__).resolve().parents[1]
CONTRACTS = ROOT / "contracts"


def load_yaml(path: Path):
    with path.open("r", encoding="utf-8") as handle:
        return yaml.safe_load(handle)


def main() -> int:
    errors = []
    for name in ("openapi.yaml", "internal.yaml"):
        path = CONTRACTS / name
        if not path.exists():
            errors.append(f"missing {path}")
            continue
        try:
            document = load_yaml(path)
            if not isinstance(document, dict) or "openapi" not in document or "paths" not in document:
                errors.append(f"{name}: invalid OpenAPI document")
        except yaml.YAMLError as exc:
            errors.append(f"{name}: {exc}")

    examples = CONTRACTS / "examples"
    if not examples.exists():
        errors.append("missing contracts/examples")
    else:
        json_files = sorted(examples.glob("*.json"))
        if not json_files:
            errors.append("contracts/examples has no JSON files")
        for path in json_files:
            try:
                with path.open("r", encoding="utf-8") as handle:
                    json.load(handle)
            except json.JSONDecodeError as exc:
                errors.append(f"{path.name}: {exc}")

    if errors:
        print("Contract validation failed:")
        for error in errors:
            print(f"- {error}")
        return 1

    print("Contract validation passed:")
    print("- openapi.yaml: valid YAML")
    print("- internal.yaml: valid YAML")
    print(f"- examples: {len(list(examples.glob('*.json')))} valid JSON files")
    return 0


if __name__ == "__main__":
    sys.exit(main())
