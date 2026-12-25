from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


ERROR_CODES = {
    "UNAUTHENTICATED": 401,
    "FORBIDDEN": 403,
    "NOT_FOUND": 404,
    "VALIDATION": 422,
    "NO_ATTEMPTS_LEFT": 409,
    "WRONG_STATE": 409,
    "NOT_PASSED": 409,
    "INVITE_EXPIRED": 409,
    "IDENTITY_LOCKED": 403,
    "RUNNER_BUSY": 503,
}


def api_error(code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=ERROR_CODES[code], content={"error": {"code": code, "message": message}})


async def validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    return api_error("VALIDATION", "Bad request body.")
