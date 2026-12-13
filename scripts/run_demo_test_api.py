"""Run the browser-test API against its own temporary database."""

import os
import sys
from pathlib import Path
from uuid import uuid4

import psycopg
import uvicorn
from demo_database import initialize
from psycopg import sql

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.config import Settings
from app.main import create_app


def main():
    base = os.environ.get(
        "DEMO_TEST_DATABASE_URL", "postgresql://postgres@127.0.0.1:54329/postgres"
    )
    name = f"campusguide_browser_{uuid4().hex}"
    with psycopg.connect(base, autocommit=True) as admin:
        admin.execute(sql.SQL("create database {}").format(sql.Identifier(name)))
        try:
            params = psycopg.conninfo.conninfo_to_dict(base)
            params["dbname"] = name
            url = psycopg.conninfo.make_conninfo(**params)
            with psycopg.connect(url, autocommit=True) as connection:
                initialize(connection)
            settings = Settings(
                _env_file=None,
                app_env="test",
                demo_workflow_enabled=True,
                demo_portal_enabled=True,
                database_url=url,
                database_url_pooled=None,
                gemini_api_key=None,
            )
            uvicorn.run(create_app(settings), host="127.0.0.1", port=8000, access_log=False)
        finally:
            admin.execute(sql.SQL("drop database {} with (force)").format(sql.Identifier(name)))


if __name__ == "__main__":
    main()
