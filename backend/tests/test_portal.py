from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import psycopg
import pytest
import test_request_workflow as workflow
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.rag.chat import hybrid_retrieve
from app.rag.ingest import ingest_policy_document

database_url = workflow.database_url

BASE = "/api/v1/portal"
SERVICE = "20000000-0000-4000-8000-000000000001"
STUDENT = {"Authorization": "Bearer demo-student"}
ADMIN = {"Authorization": "Bearer demo-admin"}


@pytest.fixture
def client(database_url):
    settings = Settings(
        _env_file=None,
        app_env="test",
        demo_portal_enabled=True,
        database_url=database_url,
        database_url_pooled=None,
        gemini_api_key=None,
    )
    with TestClient(create_app(settings)) as client:
        yield client


def submit(client, key=None, **changes):
    return client.post(
        BASE + "/requests",
        headers={**STUDENT, "Idempotency-Key": str(key or uuid4())},
        json={
            "service_id": SERVICE,
            "title": "Fee assistance",
            "description": "Please explain the fee deferral process.",
            **changes,
        },
    )


def test_demo_boundary(client):
    assert client.get(BASE + "/admin/requests").status_code == 401
    assert client.get(BASE + "/admin/requests", headers=STUDENT).status_code == 403
    assert client.get(BASE + "/requests/me", headers=ADMIN).status_code == 403
    with TestClient(create_app(Settings(_env_file=None, app_env="test"))) as disabled:
        assert disabled.get(BASE + "/services", headers=STUDENT).status_code == 404
    with pytest.raises(ValueError):
        create_app(Settings(_env_file=None, app_env="production", demo_portal_enabled=True))


def test_request_retries_and_persisted_timeline(client):
    key = uuid4()
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: submit(client, key), range(2)))
    assert [r.status_code for r in responses] == [201, 201]
    first, second = [r.json() for r in responses]
    assert first["id"] == second["id"]
    assert first["events"] == second["events"]
    assert len(first["events"]) == 1
    assert submit(client, key, title="Changed title").status_code == 409
    saved = client.get(BASE + "/requests/me", headers=STUDENT).json()
    assert next(r for r in saved if r["id"] == first["id"])["events"] == first["events"]


def test_directory_only_and_identity_fields(client):
    services = client.get(BASE + "/services", headers=STUDENT).json()
    assert len(services) == 6
    for service in services:
        if not service["accepts_requests"]:
            assert submit(client, service_id=service["id"]).status_code == 409
    assert submit(client, title="   ").status_code == 422
    assert submit(client, sensitive=True).status_code == 422
    assert submit(client, owner_id=str(uuid4())).status_code == 422


def test_updates_require_fresh_revision_and_valid_transition(client):
    item = submit(client).json()
    path = BASE + "/admin/requests/" + item["id"]
    assert client.patch(path, headers=ADMIN, json={"status": "in_progress"}).status_code == 422
    assert (
        client.patch(
            path,
            headers=ADMIN,
            json={"status": "closed", "expected_revision": 1, "resolution": "Done"},
        ).status_code
        == 409
    )
    update = client.patch(
        path,
        headers=ADMIN,
        json={
            "status": "in_progress",
            "expected_revision": 1,
            "reply_message": "We are reviewing it.",
        },
    )
    assert update.status_code == 200
    assert update.json()["revision"] == 3
    assert (
        client.patch(
            path,
            headers=ADMIN,
            json={"status": "resolved", "expected_revision": 1, "resolution": "Done"},
        ).status_code
        == 409
    )
    current = next(
        r
        for r in client.get(BASE + "/requests/me", headers=STUDENT).json()
        if r["id"] == item["id"]
    )
    assert current["messages"][0]["body"] == "We are reviewing it."


def test_provider_failure_keeps_manual_draft(client):
    response = client.post(
        BASE + "/request-drafts",
        headers=STUDENT,
        json={"service_id": SERVICE, "summary": "I need fee support."},
    )
    assert response.status_code == 200
    assert "I need fee support." in response.json()["email_body"]
    assert (
        client.post(
            BASE + "/request-drafts",
            headers=STUDENT,
            json={"service_id": str(uuid4()), "summary": "Help please"},
        ).status_code
        == 422
    )
    unavailable = client.post(BASE + "/chat", headers=STUDENT, json={"question": "Fee support?"})
    assert unavailable.json()["chat"]["outcome"] == "service_unavailable"
    assert unavailable.json()["chat"]["citations"] == []


@pytest.fixture
def embeddings(monkeypatch):
    def embed(texts, **_kwargs):
        return [[1.0] + [0.0] * 3071 for _ in texts]

    monkeypatch.setattr("app.rag.ingest.embed_texts", embed)
    monkeypatch.setattr("app.rag.chat.embed_texts", embed)


def publish(conn, slug, text, **kwargs):
    return ingest_policy_document(
        conn,
        title="Rehearsal policy",
        category="finance",
        slug=slug,
        file_name="policy.md",
        mime_type="text/markdown",
        raw_bytes=text.encode(),
        force_create_separate=True,
        **kwargs,
    )


def test_policy_superseding_and_failed_publish(database_url, embeddings, client, monkeypatch):
    slug = "test-" + uuid4().hex
    with psycopg.connect(database_url) as conn:
        v1 = publish(conn, slug, "# Fees\nStudents may request a 14-day deferral.")
        revision = conn.execute(
            "select revision from documents where id = %s", (v1.document_id,)
        ).fetchone()[0]
        v2 = publish(
            conn,
            slug,
            "# Fees\nStudents may request a 30-day deferral.",
            expected_revision=revision,
        )
        retrieved = hybrid_retrieve(conn, question="deferral")
        own = [c for c in retrieved if c.document_id == v1.document_id]
        assert own and all(c.version_id == v2.version_id for c in own)
        assert all("14-day" not in c.content for c in own)
    old = client.get(BASE + f"/sources/{v1.version_id}", headers=STUDENT).json()
    assert old["state"] == "archived" and old["current"] is False

    def failure(*args, **kwargs):
        raise RuntimeError("Provider down")

    monkeypatch.setattr("app.rag.ingest.embed_texts", failure)
    with pytest.raises(RuntimeError), psycopg.connect(database_url) as conn:
        publish(conn, slug, "Replacement must not publish")
    with psycopg.connect(database_url) as conn:
        assert (
            conn.execute(
                "select current_version_id from documents where id = %s", (v1.document_id,)
            ).fetchone()[0]
            == v2.version_id
        )


def test_concurrent_policy_updates_reject_stale_editor(database_url, embeddings):
    slug = "race-" + uuid4().hex
    with psycopg.connect(database_url) as conn:
        initial = publish(conn, slug, "Initial policy content.")
        revision = conn.execute(
            "select revision from documents where id = %s", (initial.document_id,)
        ).fetchone()[0]

    def replace(_):
        try:
            with psycopg.connect(database_url) as conn:
                publish(conn, slug, "Updated policy content.", expected_revision=revision)
            return "published"
        except ValueError:
            return "stale"

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(replace, range(2))) == ["published", "stale"]


@pytest.mark.parametrize("restriction", ["expired", "future", "private", "not-current"])
def test_retrieval_excludes_ineligible_versions(database_url, embeddings, restriction):
    with psycopg.connect(database_url) as conn:
        item = publish(conn, "filter-" + uuid4().hex, "Filtered policy text.")
        if restriction == "expired":
            conn.execute(
                "update document_versions set valid_from = now() - interval '2 days', "
                "valid_until = now() - interval '1 day' where id = %s",
                (item.version_id,),
            )
        elif restriction == "future":
            conn.execute(
                "update document_versions set valid_from = now() + interval '1 day' where id = %s",
                (item.version_id,),
            )
        elif restriction == "private":
            conn.execute(
                "update documents set audience = 'staff' where id = %s", (item.document_id,)
            )
        else:
            conn.execute(
                "update documents set current_version_id = NULL where id = %s", (item.document_id,)
            )
        assert all(
            c.version_id != item.version_id for c in hybrid_retrieve(conn, question="policy")
        )


def test_invalid_expiry_does_not_publish(database_url, embeddings):
    with pytest.raises(ValueError), psycopg.connect(database_url) as conn:
        publish(
            conn,
            "invalid-" + uuid4().hex,
            "Policy text.",
            valid_until=datetime.now(UTC) - timedelta(days=1),
        )


def test_admin_upload_and_archive_api(client, embeddings):
    response = client.post(
        BASE + "/admin/documents/ingest",
        headers=ADMIN,
        data={
            "title": "API policy " + uuid4().hex,
            "category": "finance",
            "content_text": "Students can request a fee deferral.",
            "force_create_separate": "true",
        },
    )
    assert response.status_code == 200
    policy = response.json()
    assert policy["status"] == "published"
    status = client.get(BASE + f"/sources/{policy['version_id']}", headers=STUDENT)
    assert status.json()["current"] is True
    archived = client.post(
        BASE + f"/admin/documents/{policy['document_id']}/versions/{policy['version_id']}/archive",
        headers=ADMIN,
    )
    assert archived.status_code == 200
    assert (
        client.get(BASE + f"/sources/{policy['version_id']}", headers=STUDENT).json()["current"]
        is False
    )


def test_database_failure_is_sanitized(client, monkeypatch):
    def unavailable(*args):
        raise RuntimeError("private-database-password")

    monkeypatch.setattr("app.api.portal.get_connection", unavailable)
    response = client.get(BASE + "/services", headers=STUDENT)
    assert response.status_code == 500
    assert "private-database-password" not in response.text
    assert response.json()["error"]["request_id"]
