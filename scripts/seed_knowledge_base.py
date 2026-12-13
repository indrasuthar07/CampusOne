"""Seed the 6 initial university support policy documents into Neon pgvector."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from psycopg import Connection  # noqa: E402

from app.config import Settings  # noqa: E402
from app.rag.ingest import ingest_policy_document  # noqa: E402

SEED_DOCS = [
    (
        "hostel-fee-and-hardship-policy.md",
        "hostel-fee-and-hardship-policy",
        "Hostel Fee Deferral & Emergency Financial Hardship Policy",
        "finance",
    ),
    (
        "wellbeing-and-counselling-support.md",
        "wellbeing-and-counselling-support",
        "Student Wellbeing, Triage & Counselling Support Policy",
        "wellbeing",
    ),
    (
        "extenuating-circumstances-and-extensions.md",
        "extenuating-circumstances-and-extensions",
        "Extenuating Circumstances & Assignment Extensions Policy",
        "academics",
    ),
    (
        "hostel-accommodation-and-maintenance.md",
        "hostel-accommodation-and-maintenance",
        "Hostel Accommodation, Room Changes & Maintenance Policy",
        "hostel",
    ),
    (
        "career-and-campus-employment.md",
        "career-and-campus-employment",
        "Careers, Campus Part-Time Jobs & Paid Internships Policy",
        "careers",
    ),
    (
        "it-and-student-administration.md",
        "it-and-student-administration",
        "IT Helpdesk & Student Administration Policy",
        "it_admin",
    ),
]


def main() -> None:
    settings = Settings(_env_file=(str(ROOT / ".env.local"), str(ROOT / "backend" / ".env")))
    if not settings.db_dsn:
        raise SystemExit("DATABASE_URL not configured")
    docs_dir = ROOT / "data" / "sample_documents"

    with Connection.connect(settings.db_dsn) as conn:
        for file_name, slug, title, category in SEED_DOCS:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id FROM public.documents WHERE slug = %s",
                    (slug,),
                )
                if cur.fetchone():
                    print(f"Already seeded: {slug}")
                    continue
            raw = (docs_dir / file_name).read_bytes()
            res = ingest_policy_document(
                conn,
                title=title,
                slug=slug,
                category=category,
                file_name=file_name,
                mime_type="text/markdown",
                raw_bytes=raw,
                force_create_separate=True,
                settings=settings,
            )
            print(f"Seeded {slug} -> v{res.version_number} ({res.chunk_count} chunks)")


if __name__ == "__main__":
    main()
