import ast
from pathlib import Path


BACKEND = Path(__file__).resolve().parents[1]


def test_only_identity_vault_imports_identity_model():
    allowed = {"identity_vault.py"}
    offenders = []
    for path in (BACKEND / "app").glob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if isinstance(node, ast.ImportFrom) and node.module == "app.identity_models":
                if path.name not in allowed:
                    offenders.append(path.name)
            if isinstance(node, ast.Import):
                if any(alias.name == "app.identity_models" for alias in node.names) and path.name not in allowed:
                    offenders.append(path.name)
    assert offenders == []
