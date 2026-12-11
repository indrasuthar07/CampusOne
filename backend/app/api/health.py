from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: str
    service: str


@router.get("/health/live", response_model=HealthResponse)
async def live() -> HealthResponse:
    """Process liveness only; intentionally does not contact external services."""
    return HealthResponse(status="ok", service="campusguide-api")
