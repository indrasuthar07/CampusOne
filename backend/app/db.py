"""Neon PostgreSQL connection pool and health helpers."""

from collections.abc import Iterator
from contextlib import contextmanager

from psycopg import Connection
from psycopg_pool import ConnectionPool

from app.config import Settings

_pool: ConnectionPool | None = None


def init_pool(settings: Settings) -> ConnectionPool | None:
    """Initialize the shared psycopg connection pool when a Neon DSN is configured."""
    global _pool
    dsn = settings.db_dsn
    if not dsn:
        return None
    if _pool is None:
        _pool = ConnectionPool(
            conninfo=dsn,
            min_size=1,
            max_size=5,
            kwargs={"connect_timeout": 10},
            open=True,
        )
    return _pool


def close_pool() -> None:
    """Close the shared connection pool on application shutdown."""
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


@contextmanager
def get_connection(settings: Settings | None = None) -> Iterator[Connection]:
    """Yield a pooled Neon connection (or open a short-lived one if pool isn't initialized)."""
    if _pool is not None:
        with _pool.connection() as conn:
            yield conn
        return
    resolved = settings or Settings()
    dsn = resolved.db_dsn
    if not dsn:
        raise RuntimeError("DATABASE_URL is not configured")
    with Connection.connect(dsn, connect_timeout=10) as conn:
        yield conn
