import argparse
import os
import subprocess
import sys
from pathlib import PurePosixPath


OWNERS = (
    ("vivek/", ("frontend/",)),
    ("aditya/", ("backend/",)),
    ("abhishek/", ("integrity/", "contracts/", "demo/", "scripts/", ".github/", "AGENTS.md", "CLAUDE.md", "README.md", ".gitignore")),
)


def changed_files(explicit_files: list[str]) -> list[str]:
    if explicit_files:
        return explicit_files
    output = subprocess.check_output(
        ["git", "diff", "--name-only", "--diff-filter=ACMR", "origin/main...HEAD"],
        text=True,
    )
    return [line for line in output.splitlines() if line]


def owner_from_branch(branch: str) -> tuple[str, tuple[str, ...]] | None:
    for prefix, allowed in OWNERS:
        if branch.startswith(prefix):
            return prefix.rstrip("/"), allowed
    return None


def allowed(path: str, allowed_paths: tuple[str, ...]) -> bool:
    normalized = PurePosixPath(path).as_posix()
    for prefix in allowed_paths:
        if prefix.endswith("/"):
            if normalized == prefix[:-1] or normalized.startswith(prefix):
                return True
        elif normalized == prefix:
            return True
    return False


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--branch")
    parser.add_argument("files", nargs="*")
    args = parser.parse_args()

    branch = args.branch or os.environ.get("GITHUB_HEAD_REF") or subprocess.check_output(
        ["git", "branch", "--show-current"], text=True
    ).strip()
    owner = owner_from_branch(branch)
    files = changed_files(args.files)

    if owner is None:
        print(f"Folder guard failed: branch '{branch}' does not start with vivek/, aditya/, or abhishek/")
        print("Breaking files:")
        for path in files:
            print(f"- {path}")
        return 1

    owner_name, allowed_paths = owner
    broken = [path for path in files if not allowed(path, allowed_paths)]
    if broken:
        print(f"Folder guard failed for {owner_name}/* branch '{branch}'.")
        print("Breaking files:")
        for path in broken:
            print(f"- {path}")
        return 1

    print(f"Folder guard passed for {owner_name}/*.")
    print("Changed files:")
    for path in files:
        print(f"- {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
