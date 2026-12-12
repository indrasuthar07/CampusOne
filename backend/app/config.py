from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:4173"]
    demo_workflow_enabled: bool = False
    database_url: str = "postgresql://postgres@127.0.0.1:54329/campusguide"
