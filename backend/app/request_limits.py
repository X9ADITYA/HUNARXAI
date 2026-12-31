from fastapi import HTTPException
from fastapi.responses import JSONResponse


class RequestBodyLimitMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if (
            scope["type"] != "http"
            or not scope["path"].startswith("/api/")
            or scope["method"] not in {"POST", "PUT", "PATCH", "DELETE"}
        ):
            await self.app(scope, receive, send)
            return

        max_size = 1024 * 1024
        if scope["path"].endswith("/snapshot"):
            max_size = 101 * 1024
        elif scope["path"] == "/api/hiring/profile/resume":
            max_size = 2 * 1024 * 1024
        elif scope["path"].startswith("/api/teach/") and scope["path"].endswith(("/doubt", "/answer")):
            max_size = 3 * 1024 * 1024  # up to 2 MB of speech and the typed text
        headers = dict(scope.get("headers", []))
        content_length = headers.get(b"content-length")
        if content_length is not None:
            try:
                declared_size = int(content_length)
            except ValueError:
                declared_size = 0
            if declared_size > max_size:
                response = JSONResponse(
                    status_code=422,
                    content={
                        "error": {
                            "code": "VALIDATION",
                            "message": "Request body exceeds the allowed size.",
                        }
                    },
                )
                await response(scope, receive, send)
                return

        received_size = 0

        async def receive_limited():
            nonlocal received_size
            message = await receive()
            if message["type"] == "http.request":
                received_size += len(message.get("body", b""))
                if received_size > max_size:
                    raise HTTPException(
                        status_code=422,
                        detail="Request body exceeds the allowed size.",
                    )
            return message

        await self.app(scope, receive_limited, send)
