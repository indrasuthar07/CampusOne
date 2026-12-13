import json
import logging
import time
from contextlib import asynccontextmanager
from http import HTTPStatus
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Receive, Scope, Send

from app.api.health import router as health_router
from app.api.portal import router as portal_router
from app.config import Settings
from app.db import close_pool, init_pool
from app.schemas.errors import ErrorDetail, ErrorResponse

logger = logging.getLogger("campusguide.requests")
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(handler)
logger.setLevel(logging.INFO)
logger.propagate = False


def error_response(request: Request, status: int, code: str, message: str) -> JSONResponse:
    payload = ErrorResponse(
        error=ErrorDetail(code=code, message=message, request_id=request.state.request_id)
    )
    return JSONResponse(status_code=status, content=payload.model_dump())


class RequestContextMiddleware:
    """Log allowlisted request metadata only, including for application failures."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request_id = str(uuid4())  # Never trust client-provided log identifiers.
        scope.setdefault("state", {})["request_id"] = request_id
        started = time.perf_counter()
        status = 500
        response_started = False

        async def send_with_id(message):
            nonlocal status, response_started
            if message["type"] == "http.response.start":
                response_started = True
                status = message["status"]
                message.setdefault("headers", []).append((b"x-request-id", request_id.encode()))
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        except Exception:
            # Do not log exception text: upstream messages may contain private input.
            if not response_started:
                response = error_response(
                    Request(scope), 500, "INTERNAL_ERROR", "An unexpected error occurred."
                )
                await response(scope, receive, send_with_id)
        finally:
            route = scope.get("route")
            logger.info(
                json.dumps(
                    {
                        "event": "http_request",
                        "request_id": request_id,
                        "method": scope["method"],
                        "route": getattr(route, "path", "unmatched"),
                        "status": status,
                        "duration_ms": round((time.perf_counter() - started) * 1000, 2),
                    }
                )
            )


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if settings.app_env != "test" and settings.db_dsn:
            init_pool(settings)
        try:
            yield
        finally:
            close_pool()

    app = FastAPI(title="CampusGuide API", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    if settings.demo_workflow_enabled:
        if settings.app_env == "production":
            raise ValueError("Demo identity must not be enabled in production")
        from app.api.requests import router as request_router

        app.include_router(request_router)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
        # Do not echo arbitrary exception details or user input into responses.
        try:
            phrase = HTTPStatus(exc.status_code).phrase
        except ValueError:
            phrase = "Request failed"
        response = error_response(request, exc.status_code, f"HTTP_{exc.status_code}", phrase)
        if exc.headers:
            response.headers.update(exc.headers)
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        return error_response(request, 422, "VALIDATION_ERROR", "Request validation failed.")

    app.include_router(health_router)
    if settings.demo_portal_enabled:
        if settings.app_env == "production":
            raise ValueError("Demo portal must not be enabled in production")
        app.include_router(portal_router)
    app.add_middleware(RequestContextMiddleware)
    # CORS wraps error responses as well as successful API responses.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
        expose_headers=["X-Request-ID"],
    )
    return app


app = create_app()
