from fastapi import HTTPException

from app.models import User


def require_type(user: User, allowed: set[str]) -> None:
    if user.type not in allowed:
        raise HTTPException(status_code=403, detail="FORBIDDEN")
