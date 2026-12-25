import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.seed import run_seed


if __name__ == "__main__":
    run_seed()
    print("Demo seed complete.")
