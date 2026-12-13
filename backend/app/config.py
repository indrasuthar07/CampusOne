from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_LOCAL = Path(__file__).resolve().parents[3] / ".env.local"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(ROOT_ENV_LOCAL), str(Path(__file__).resolve().parents[2] / ".env")),
        extra="ignore",
    )

    app_env: Literal["development", "test", "production"] = "development"
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:4173"]
    demo_workflow_enabled: bool = False
    demo_portal_enabled: bool = False
    database_url: str = "postgresql://postgres@127.0.0.1:54329/campusguide"
    database_url_pooled: str | None = None
    database_url_unpooled: str | None = None
    gemini_api_key: str | None = None

    @property
    def db_dsn(self) -> str | None:
        """Prefer pooled Neon URL for runtime queries, falling back to DATABASE_URL."""
        return self.database_url_pooled or self.database_url

    @property
    def db_direct_dsn(self) -> str | None:
        """Direct (unpooled) Neon URL for DDL and schema migrations."""
        return self.database_url_unpooled or self.database_url
