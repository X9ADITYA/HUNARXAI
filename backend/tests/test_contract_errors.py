import ast
from pathlib import Path


def test_no_secret_or_private_values_in_log_calls():
    backend = Path(__file__).resolve().parents[1]
    forbidden = ("token", "code", "name", "email", "phone")
    offenders = []
    for path in backend.rglob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if isinstance(node, ast.Call):
                func = node.func
                name = getattr(func, "attr", getattr(func, "id", ""))
                if name in {"info", "debug", "warning", "error", "exception"}:
                    text = ast.unparse(node)
                    if any(word in text.lower() for word in forbidden):
                        offenders.append(f"{path.name}: {text}")
    assert offenders == []
