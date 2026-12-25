from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "contracts" / "examples"
DEST = ROOT / "backend" / "contracts" / "examples"


def main() -> None:
    DEST.mkdir(parents=True, exist_ok=True)
    for source in SOURCE.glob("*.json"):
        (DEST / source.name).write_bytes(source.read_bytes())
    print(f"Copied {len(list(SOURCE.glob('*.json')))} contract examples.")


if __name__ == "__main__":
    main()
