"""Apply bootstrap roles, SQL migrations, and seed data idempotently to Neon Postgres."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from psycopg import Connection  # noqa: E402

from app.config import Settings  # noqa: E402


def main() -> None:
    settings = Settings(_env_file=(str(ROOT / ".env.local"), str(ROOT / "backend" / ".env")))
    dsn = settings.db_direct_dsn
    if not dsn:
        raise SystemExit("DATABASE_URL_UNPOOLED or DATABASE_URL is not configured")

    with Connection.connect(dsn, autocommit=False) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT EXISTS(SELECT 1 FROM information_schema.schemata "
                "WHERE schema_name = 'auth')"
            )
            has_auth = bool(cur.fetchone()[0])
            if not has_auth:
                print("Applying supabase/tests/bootstrap.sql (auth schema & roles)...")
                cur.execute((ROOT / "supabase/tests/bootstrap.sql").read_text(encoding="utf-8"))

            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS public._applied_migrations (
                    filename TEXT PRIMARY KEY,
                    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )
                """
            )
            cur.execute("SELECT filename FROM public._applied_migrations")
            applied = {row[0] for row in cur.fetchall()}

            for migration in sorted((ROOT / "supabase/migrations").glob("*.sql")):
                if migration.name in applied:
                    print(f"Skipping already applied migration: {migration.name}")
                    continue
                print(f"Applying migration: {migration.name}")
                cur.execute(migration.read_text(encoding="utf-8"))
                cur.execute(
                    "INSERT INTO public._applied_migrations (filename) VALUES (%s)",
                    (migration.name,),
                )

            print("Applying supabase/seed.sql...")
            cur.execute((ROOT / "supabase/seed.sql").read_text(encoding="utf-8"))
            print("Applying data/demo_accounts.sql...")
            cur.execute((ROOT / "data/demo_accounts.sql").read_text(encoding="utf-8"))
        conn.commit()
    print("Neon schema and seed applied successfully.")


if __name__ == "__main__":
    main()
