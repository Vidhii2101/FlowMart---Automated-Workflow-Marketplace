from functools import lru_cache
import json
from typing import List, Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "FlowMart API"
    environment: str = "development"
    database_url: str = "sqlite:///./flowmart.db"
    secret_key: str = "change-me-in-env"
    access_token_expire_minutes: int = 60
    google_client_id: Optional[str] = None
    admin_email: Optional[str] = None
    admin_password: Optional[str] = None
    admin_name: str = "FlowMart Admin"
    seed_demo_data: bool = True
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False, extra="ignore")

    def get_cors_origins(self) -> List[str]:
        try:
            parsed = json.loads(self.cors_origins)
            if isinstance(parsed, list):
                return parsed
        except json.JSONDecodeError:
            pass
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
