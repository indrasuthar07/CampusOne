import io
import json
import logging
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.config import Settings
from app.main import create_app, logger


@pytest.fixture
def client():
    app = create_app(Settings(app_env="test", _env_file=None))

    class Input(BaseModel):
        count: int

    @app.post("/test/validate")
    def validate(body: Input):
        return body

    @app.get("/test/fail/{item_id}")
    def fail(item_id: str):
        raise RuntimeError("private exception body")

    with TestClient(app) as test_client:
        yield test_client


def test_liveness_and_generated_request_ids(client):
    first = client.get("/health/live", headers={"X-Request-ID": "untrusted"})
    second = client.get("/health/live")
    assert first.json() == {"status": "ok", "service": "campusguide-api"}
    UUID(first.headers["x-request-id"])
    assert first.headers["x-request-id"] != second.headers["x-request-id"]


@pytest.mark.parametrize(
    "path,status,code",
    [
        ("/missing", 404, "HTTP_404"),
        ("/test/fail/private-path", 500, "INTERNAL_ERROR"),
    ],
)
def test_errors_have_safe_envelopes(client, path, status, code):
    response = client.get(path, headers={"Origin": "http://localhost:5173"})
    assert response.status_code == status
    assert response.json()["error"]["code"] == code
    assert response.json()["error"]["request_id"] == response.headers["x-request-id"]
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "private" not in response.text


def test_validation_and_logs_do_not_expose_input(client):
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    logger.addHandler(handler)
    try:
        response = client.post(
            "/test/validate?token=private-query",
            json={"count": "private-body"},
            headers={"Authorization": "Bearer private-token"},
        )
        client.get("/test/fail/private-path")
    finally:
        logger.removeHandler(handler)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "private" not in response.text + stream.getvalue()
    records = [json.loads(line) for line in stream.getvalue().splitlines()]
    assert records[1]["route"] == "/test/fail/{item_id}"
    assert records[1]["status"] == 500


def test_cors_rejects_unapproved_origin(client):
    response = client.options(
        "/health/live",
        headers={
            "Origin": "https://unapproved.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers
