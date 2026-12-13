from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.config import Settings
from app.db import get_connection

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: str
    service: str


class DbHealthResponse(BaseModel):
    status: str
    database: str
    pgvector: bool
    tables: int


@router.get("/health/live", response_model=HealthResponse)
async def live() -> HealthResponse:
    """Process liveness only; intentionally does not contact external services."""
    return HealthResponse(status="ok", service="campusguide-api")


@router.get("/health/db", response_model=DbHealthResponse)
def db_health() -> DbHealthResponse:
    """Verify live Neon PostgreSQL connectivity and pgvector availability."""
    settings = Settings()
    if not settings.db_dsn:
        raise HTTPException(status_code=503, detail="Database not configured")
    try:
        with get_connection(settings) as conn, conn.cursor() as cur:
            cur.execute("SELECT current_database()")
            db_name = cur.fetchone()[0]
            cur.execute("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'vector')")
            has_vector = bool(cur.fetchone()[0])
            cur.execute(
                "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'"
            )
            table_count = int(cur.fetchone()[0])
        return DbHealthResponse(
            status="ok",
            database=db_name,
            pgvector=has_vector,
            tables=table_count,
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
