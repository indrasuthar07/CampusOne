"""Generate the agreed future API without registering placeholders in main.app."""

from fastapi import FastAPI

from app.api.contracts import router
from app.api.health import router as health_router
from app.schemas.workflow import OWNER_TRANSITIONS, STAFF_TRANSITIONS


def build_openapi() -> dict:
    app = FastAPI(
        title="CampusGuide API contract",
        version="0.1.0",
        description=(
            "API contract. Health and the opt-in local demo request workflow are implemented. "
            "All /api/v1 operations require verified bearer tokens and server-side authorization "
            "when implemented. Saved chat and ServiceNow endpoints are deferred."
        ),
        generate_unique_id_function=lambda route: route.name,
    )
    app.include_router(health_router)
    app.include_router(router)
    schema = app.openapi()
    schema["x-request-transitions"] = {
        "owner": OWNER_TRANSITIONS,
        "department_staff": STAFF_TRANSITIONS,
    }
    for path, operations in schema["paths"].items():
        for operation in operations.values():
            operation["x-implementation-status"] = (
                "implemented"
                if path == "/health/live"
                else "demo-only"
                if path.startswith(("/api/v1/requests", "/api/v1/staff/requests"))
                else "planned"
            )
            for code, response in operation["responses"].items():
                headers = response.setdefault("headers", {})
                headers["X-Request-ID"] = {"schema": {"type": "string", "format": "uuid"}}
                if code == "429":
                    headers["Retry-After"] = {"schema": {"type": "integer", "minimum": 1}}
    return schema
