import pytest
from fastapi import HTTPException

from app.permissions import require_type
from app.models import User


def test_wrong_user_type():
    with pytest.raises(HTTPException) as exc:
        require_type(User(id="employer-1", type="employer"), {"student"})
    assert exc.value.status_code == 403
