"""Start a loopback-only demo database and apply pending migrations without deleting data."""

import hashlib
import subprocess
import time
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parents[1]
NAME = "campusguide-demo-db"
URL = "postgresql://postgres@127.0.0.1:54329/campusguide"
IMAGE = "pgvector/pgvector@sha256:e6d8e5e37ceb25639628e11ca011b90ff6f2b7beb9c2698b2575f3b0038a4c30"


def initialize(connection):
    connection.execute("""
        do $$ begin
          if not exists (select 1 from pg_roles where rolname = 'anon') then
            create role anon nologin;
          end if;
          if not exists (select 1 from pg_roles where rolname = 'authenticated') then
            create role authenticated nologin;
          end if;
        end $$;
        create schema if not exists auth;
        create table if not exists auth.users (id uuid primary key);
        create table if not exists public.demo_migrations (
          name text primary key, hash text not null
        );
    """)
    for path in sorted((ROOT / "supabase/migrations").glob("*.sql")):
        sql = path.read_text(encoding="utf-8")
        digest = hashlib.sha256(sql.encode()).hexdigest()
        row = connection.execute(
            "select hash from public.demo_migrations where name = %s", (path.name,)
        ).fetchone()
        if row:
            if row[0] != digest:
                raise RuntimeError(f"Applied migration changed: {path.name}")
            continue
        # Migration files own their transaction; record only a successful application.
        connection.execute(sql)
        connection.execute(
            "insert into public.demo_migrations values (%s, %s)", (path.name, digest)
        )
    connection.execute((ROOT / "supabase/seed.sql").read_text(encoding="utf-8"))
    connection.execute((ROOT / "data/demo_accounts.sql").read_text(encoding="utf-8"))


def main():
    found = subprocess.run(["docker", "inspect", NAME], capture_output=True, check=False)
    if found.returncode:
        subprocess.run(
            [
                "docker",
                "run",
                "--detach",
                "--name",
                NAME,
                "--label",
                "campusguide.local-demo=true",
                "-p",
                "127.0.0.1:54329:5432",
                "-e",
                "POSTGRES_HOST_AUTH_METHOD=trust",
                "-e",
                "POSTGRES_DB=campusguide",
                IMAGE,
            ],
            check=True,
        )
    else:
        label = subprocess.run(
            [
                "docker",
                "inspect",
                "--format",
                '{{index .Config.Labels "campusguide.local-demo"}}',
                NAME,
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        if label.stdout.strip() != "true":
            raise RuntimeError("Container name is already used by another project")
        subprocess.run(["docker", "start", NAME], check=True)
    for _ in range(45):
        try:
            connection = psycopg.connect(URL, autocommit=True, connect_timeout=2)
            break
        except psycopg.OperationalError:
            time.sleep(1)
    else:
        raise RuntimeError("Demo database did not become ready")
    with connection:
        initialize(connection)
    print("Demo database ready on 127.0.0.1:54329. Existing requests were kept.")


if __name__ == "__main__":
    main()
