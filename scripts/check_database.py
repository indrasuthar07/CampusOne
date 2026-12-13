"""Replay migrations and assertions in isolated disposable PostgreSQL databases.

Requires Docker. No host ports, persistent volumes or remote credentials are used.
The auth.users/roles shim checks foreign keys, not Supabase authentication behavior.
"""

import subprocess
import time
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
IMAGE = "pgvector/pgvector@sha256:e6d8e5e37ceb25639628e11ca011b90ff6f2b7beb9c2698b2575f3b0038a4c30"


def run(*args: str, sql: str | None = None) -> str:
    result = subprocess.run(
        args, input=sql, text=True, encoding="utf-8", capture_output=True, check=False
    )
    if result.returncode:
        raise RuntimeError(result.stderr or result.stdout)
    return result.stdout


def main() -> None:
    name = f"campusguide-schema-{uuid4().hex[:12]}"
    run(
        "docker",
        "run",
        "--detach",
        "--rm",
        "--network",
        "none",
        "--name",
        name,
        "-e",
        "POSTGRES_HOST_AUTH_METHOD=trust",
        IMAGE,
    )
    try:
        for _ in range(60):
            ready = subprocess.run(
                ["docker", "exec", name, "pg_isready", "-U", "postgres"],
                capture_output=True,
                check=False,
            )
            if ready.returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError("Test database did not become ready")
        for database in ("replay_one", "replay_two"):
            run("docker", "exec", name, "createdb", "-U", "postgres", database)

            def sql_file(path: Path, database: str = database) -> None:
                run(
                    "docker",
                    "exec",
                    "-i",
                    name,
                    "psql",
                    "-X",
                    "-v",
                    "ON_ERROR_STOP=1",
                    "-U",
                    "postgres",
                    "-d",
                    database,
                    sql=path.read_text(encoding="utf-8"),
                )

            # Roles are cluster-wide; remove them after the first replay below.
            sql_file(ROOT / "supabase/tests/bootstrap.sql")
            for path in sorted((ROOT / "supabase/migrations").glob("*.sql")):
                sql_file(path)
            sql_file(ROOT / "supabase/seed.sql")
            sql_file(ROOT / "supabase/seed.sql")
            sql_file(ROOT / "supabase/tests/constraints.sql")
            run("docker", "exec", name, "dropdb", "-U", "postgres", database)
            run(
                "docker",
                "exec",
                name,
                "psql",
                "-X",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                "postgres",
                "-c",
                "DROP ROLE anon; DROP ROLE authenticated;",
            )
            print(f"{database}: migrations, repeatable seed and integrity checks passed")
    finally:
        run("docker", "rm", "--force", name)


if __name__ == "__main__":
    main()
