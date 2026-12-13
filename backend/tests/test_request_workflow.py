import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql

from app.config import Settings
from app.main import create_app

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from scripts.demo_database import initialize  # noqa: E402

SERVICE = "20000000-0000-4000-8000-000000000001"
ACADEMICS = "10000000-0000-4000-8000-000000000002"


@pytest.fixture(scope="module")
def database_url():
    base = os.environ.get(
        "DEMO_TEST_DATABASE_URL", "postgresql://postgres@127.0.0.1:54329/postgres"
    )
    try:
        admin = psycopg.connect(base, autocommit=True, connect_timeout=3)
    except psycopg.OperationalError:
        if "DEMO_TEST_DATABASE_URL" in os.environ:
            raise
        pytest.skip("Start scripts/demo_database.py to run PostgreSQL workflow tests")
    name = f"campusguide_test_{uuid4().hex}"
    with admin:
        admin.execute(sql.SQL("create database {}").format(sql.Identifier(name)))
        try:
            params = psycopg.conninfo.conninfo_to_dict(base)
            params["dbname"] = name
            url = psycopg.conninfo.make_conninfo(**params)
            with psycopg.connect(url, autocommit=True) as connection:
                initialize(connection)
            yield url
        finally:
            admin.execute(sql.SQL("drop database {} with (force)").format(sql.Identifier(name)))


@pytest.fixture
def client(database_url):
    with TestClient(
        create_app(
            Settings(
                _env_file=None,
                app_env="test",
                demo_workflow_enabled=True,
                database_url=database_url,
            )
        )
    ) as value:
        yield value


def headers(actor="student", key=None):
    return {
        "Authorization": f"Bearer demo-{actor}",
        **({"Idempotency-Key": str(key)} if key else {}),
    }


def submit(client, key=None, **overrides):
    return client.post(
        "/api/v1/requests",
        headers=headers(key=key or uuid4()),
        json={
            "service_id": SERVICE,
            "title": "Sample fee request",
            "description": "Fictional question",
            **overrides,
        },
    )


def status(client, item, value, actor="staff", **extra):
    return client.patch(
        f"/api/v1/requests/{item['id']}/status",
        headers=headers(actor),
        json={
            "status": value,
            "expected_revision": item["revision"],
            **extra,
        },
    )


def test_create_is_atomic_and_idempotent(client, database_url):
    key = uuid4()
    first = submit(client, key)
    assert first.status_code == 201, first.text
    item = first.json()
    assert item["department_id"].endswith("000000000001")
    assert submit(client, key).json()["id"] == item["id"]
    assert submit(client, key, title="Changed").status_code == 409
    with psycopg.connect(database_url) as db:
        assert (
            db.execute(
                "select count(*) from request_events where request_id = %s", (item["id"],)
            ).fetchone()[0]
            == 1
        )
        assert (
            db.execute(
                "select count(*) from idempotency_records where key = %s", (key,)
            ).fetchone()[0]
            == 1
        )
    assert submit(client, department_id=ACADEMICS).status_code == 422
    assert submit(client, service_id="20000000-0000-4000-8000-000000000004").status_code == 422


def test_parallel_retries_create_one_request(client):
    key = uuid4()
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(lambda _: submit(client, key), range(4)))
    assert all(response.status_code == 201 for response in responses)
    assert len({response.json()["id"] for response in responses}) == 1


def test_owner_scope_and_internal_notes(client):
    item = submit(client).json()
    path = f"/api/v1/requests/{item['id']}"
    for actor in ("student-other", "staff-academics", "admin"):
        assert client.get(path, headers=headers(actor)).status_code == 404
        assert client.get(path + "/messages", headers=headers(actor)).status_code == 404
    assert client.get(path).status_code == 401
    assert client.get("/api/v1/staff/requests", headers=headers("admin")).status_code == 403
    note = client.post(
        f"/api/v1/staff/requests/{item['id']}/messages",
        headers=headers("staff"),
        json={"body": "Private demo note", "visibility": "internal", "expected_revision": 1},
    )
    assert note.status_code == 201, note.text
    for suffix in ("/messages", "/events"):
        result = client.get(path + suffix, headers=headers()).json()
        assert "Private demo note" not in str(result)
        assert "internal_note" not in str(result)
    assert (
        client.get(f"/api/v1/staff/requests/{item['id']}/messages", headers=headers()).status_code
        == 404
    )
    assert (
        client.post(
            path + "/messages",
            headers=headers(),
            json={"body": "Hidden", "visibility": "internal", "expected_revision": 2},
        ).status_code
        == 422
    )


def test_staff_reply_student_reply_resolution_and_close(client):
    item = submit(client).json()
    item = status(client, item, "in_progress").json()
    path = f"/api/v1/requests/{item['id']}"
    reply = client.post(
        f"/api/v1/staff/requests/{item['id']}/messages",
        headers=headers("staff"),
        json={"body": "Please provide a fictional date.", "expected_revision": item["revision"]},
    )
    assert reply.status_code == 201
    item = client.get(path, headers=headers()).json()
    item = status(client, item, "waiting_on_student").json()
    reply = client.post(
        path + "/messages",
        headers=headers(),
        json={"body": "A sample date.", "expected_revision": item["revision"]},
    )
    assert reply.status_code == 201
    item = client.get(path, headers=headers()).json()
    assert item["status"] == "waiting_on_student"  # A reply never changes state implicitly.
    item = status(client, item, "in_progress").json()
    assert status(client, item, "resolved").status_code == 422
    item = status(client, item, "resolved", resolution="Explained the demo process.").json()
    assert status(client, item, "in_progress", actor="staff").status_code == 409
    item = status(client, item, "in_progress", actor="student").json()
    assert item["resolution"] is None
    item = status(client, item, "resolved", resolution="Final demo resolution.").json()
    assert status(client, item, "closed", resolution="Changed resolution").status_code == 409
    item = status(client, item, "closed", resolution=item["resolution"]).json()
    assert item["status"] == "closed"
    assert (
        client.post(
            path + "/messages",
            headers=headers(),
            json={"body": "Reopen?", "expected_revision": item["revision"]},
        ).status_code
        == 409
    )
    assert status(client, item, "in_progress", actor="student").status_code == 409


def test_conflicts_reassignment_and_cancellation(client):
    item = submit(client).json()
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: status(client, item, "in_progress"), range(2)))
    assert sorted(response.status_code for response in responses) == [200, 409]
    item = next(response.json() for response in responses if response.status_code == 200)
    path = f"/api/v1/requests/{item['id']}"
    assert (
        client.patch(
            path + "/assignment",
            headers=headers(),
            json={"department_id": ACADEMICS, "expected_revision": item["revision"]},
        ).status_code
        == 403
    )
    transfer = client.patch(
        path + "/assignment",
        headers=headers("staff"),
        json={"department_id": ACADEMICS, "expected_revision": item["revision"]},
    )
    assert transfer.status_code == 200, transfer.text
    assert client.get(path, headers=headers("staff")).status_code == 404
    item = client.get(path, headers=headers("staff-academics")).json()
    assert item["department_id"] == ACADEMICS
    item = status(client, item, "cancelled", actor="student").json()
    assert item["status"] == "cancelled"
    assert status(client, item, "in_progress", actor="staff-academics").status_code == 409


def test_demo_disabled_and_production_guard():
    with TestClient(create_app(Settings(_env_file=None))) as client:
        assert client.get("/api/v1/requests/me", headers=headers()).status_code == 404
    with pytest.raises(ValueError, match="production"):
        create_app(Settings(_env_file=None, app_env="production", demo_workflow_enabled=True))


def test_failed_timeline_write_rolls_back_the_whole_submission(client, database_url):
    title = f"rollback-{uuid4()}"
    key = uuid4()
    with psycopg.connect(database_url, autocommit=True) as db:
        db.execute("""
            create function public.test_reject_event() returns trigger language plpgsql as $$
            begin raise exception 'test failure'; end $$;
            create trigger test_event_failure before insert on public.request_events
              for each row execute function public.test_reject_event();
        """)
        try:
            assert submit(client, key, title=title).status_code == 500
            assert (
                db.execute(
                    "select count(*) from support_requests where title = %s", (title,)
                ).fetchone()[0]
                == 0
            )
            assert (
                db.execute(
                    "select count(*) from idempotency_records where key = %s", (key,)
                ).fetchone()[0]
                == 0
            )
        finally:
            db.execute(
                "drop trigger test_event_failure on public.request_events; "
                "drop function public.test_reject_event();"
            )
    assert submit(client, key, title=title).status_code == 201


def test_queue_filters_sensitive_access_and_database_grants(client, database_url):
    item = submit(client).json()
    response = client.get("/api/v1/staff/requests?limit=1", headers=headers("staff"))
    assert response.status_code == 200, response.text
    assert len(response.json()["items"]) == 1
    assert "description" not in response.json()["items"][0]
    response = client.get(
        f"/api/v1/staff/requests?department_id={ACADEMICS}", headers=headers("staff")
    )
    assert response.json()["items"] == []
    with psycopg.connect(database_url, autocommit=True) as db:
        db.execute("update support_requests set sensitive = true where id = %s", (item["id"],))
        assert (
            client.get(f"/api/v1/requests/{item['id']}", headers=headers("staff")).status_code
            == 404
        )
        for role in ("anon", "authenticated"):
            db.execute(sql.SQL("set role {}").format(sql.Identifier(role)))
            try:
                with pytest.raises(psycopg.errors.InsufficientPrivilege):
                    db.execute("select public.submit_request(null, null, null, null, null, null)")
            finally:
                db.execute("reset role")
