import secrets
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_or_create_jwt_secret() -> str:
    secret_file = BASE_DIR / "storage" / ".jwt_secret"
    secret_file.parent.mkdir(parents=True, exist_ok=True)
    if secret_file.exists():
        val = secret_file.read_text(encoding="utf-8").strip()
        if len(val) >= 32:
            return val
    generated = secrets.token_urlsafe(48)
    secret_file.write_text(generated, encoding="utf-8")
    try:
        secret_file.chmod(0o600)
    except OSError:
        pass
    return generated


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR.parent / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ChurnGuard"
    app_version: str = "2.1.0"
    database_url: str = f"sqlite:///{BASE_DIR / 'storage' / 'churnguard.db'}"
    model_dir: str = str(BASE_DIR / "storage" / "models")

    # Security & Auth
    jwt_secret_key: str = ""
    jwt_expire_minutes: int = 720  # 12 hours
    demo_mode: bool = True  # Set DEMO_MODE=false in production to disable one-click demo login
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"

    churn_window_days: int = 60
    high_risk_threshold: float = 0.65

    # Default SMTP settings (can be overridden via Web UI by Admins)
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    smtp_from_email: str = "analytics@company.com"
    smtp_from_name: str = "ChurnGuard Analytics"

    # Optional LLM enhancement
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"


settings = Settings()
if not settings.jwt_secret_key:
    settings.jwt_secret_key = _load_or_create_jwt_secret()

# Ensure storage folders exist
Path(BASE_DIR / "storage").mkdir(parents=True, exist_ok=True)
Path(settings.model_dir).mkdir(parents=True, exist_ok=True)
