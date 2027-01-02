"""Checks a Firebase sign-in without any secret key: Google signs it, we verify it."""
from functools import lru_cache

import jwt

KEYS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"


@lru_cache
def _keys() -> jwt.PyJWKClient:
    return jwt.PyJWKClient(KEYS_URL, cache_keys=True, timeout=8)


class KeysUnavailable(Exception):
    pass


def verify(id_token: str, project_id: str) -> dict:
    """Returns the claims, or raises jwt.PyJWTError if the sign-in is not genuine."""
    try:
        key = _keys().get_signing_key_from_jwt(id_token).key
    except jwt.PyJWKClientConnectionError as error:
        raise KeysUnavailable() from error
    claims = jwt.decode(
        id_token,
        key,
        algorithms=["RS256"],
        audience=project_id,
        issuer=f"https://securetoken.google.com/{project_id}",
        options={"require": ["exp", "iat", "sub", "aud", "iss"]},
        leeway=10,
    )
    if not claims["sub"] or len(claims["sub"]) > 128:
        raise jwt.InvalidTokenError("Bad subject")
    return claims
