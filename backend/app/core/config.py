from functools import lru_cache
import json
from typing import List, Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "FlowMart API"
    environment: str = "development"
    database_url: str  # required: MySQL only, e.g. mysql+pymysql://user:pass@host:3306/flowmart
    secret_key: str = "change-me-in-env"
    access_token_expire_minutes: int = 60
    google_client_id: Optional[str] = None
    admin_email: Optional[str] = None
    admin_password: Optional[str] = None
    admin_name: str = "FlowMart Admin"
    seed_demo_data: bool = True
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Workflow automation: LLM through OpenRouter
    openrouter_api_key: Optional[str] = None
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    agent_llm_model: str = "openai/gpt-4.1-mini"
    runbook_llm_model: Optional[str] = None  # falls back to agent_llm_model
    agent_run_max_turns: int = 30
    agent_run_max_tokens: int = 3000
    agent_run_timeout_seconds: int = 900
    run_worker_concurrency: int = 2

    # Workflow automation: connected apps through Composio
    composio_api_key: Optional[str] = None
    frontend_url: str = "http://localhost:5173"

    # Payments through Razorpay
    razorpay_key_id: Optional[str] = None
    razorpay_key_secret: Optional[str] = None
    razorpay_webhook_secret: Optional[str] = None
    payment_currency: str = "INR"

    # Outgoing email (SMTP). Without SMTP_HOST, emails are printed to the
    # server log instead of sent (not allowed when ENVIRONMENT=production).
    smtp_host: Optional[str] = None
    smtp_port: int = 587
    smtp_username: Optional[str] = None
    smtp_password: Optional[str] = None
    smtp_use_tls: bool = True        # STARTTLS (port 587)
    smtp_use_ssl: bool = False       # implicit TLS (port 465)
    mail_from_email: Optional[str] = None
    mail_from_name: str = "FlowMart"

    # Account security
    email_verification_expire_hours: int = 24
    verification_resend_seconds: int = 60
    login_otp_expire_minutes: int = 10
    login_otp_resend_seconds: int = 30
    login_otp_max_attempts: int = 5
    password_reset_expire_minutes: int = 30
    password_reset_resend_seconds: int = 60

    # Wallet credits
    signup_bonus_credits: int = 10
    run_cost_credits: int = 5          # charged per buyer run (admin runs are free)
    min_credits_to_run: int = 10       # balance needed before a run can start
    credit_price_inr: int = 5          # price of one credit
    min_topup_credits: int = 5
    max_topup_credits: int = 10000

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False, extra="ignore")

    @field_validator("database_url")
    @classmethod
    def _require_mysql(cls, value: str) -> str:
        if not value.startswith("mysql"):
            raise ValueError("DATABASE_URL must be a MySQL URL, e.g. mysql+pymysql://user:pass@host:3306/flowmart")
        return value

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
