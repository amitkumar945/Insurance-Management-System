"""Application configuration.

The database is selected through the DATABASE_URL environment variable so the
same code runs on SQLite (zero-setup local development) and PostgreSQL
(the target production database).
"""
import os
from datetime import timedelta

from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))


def _normalize_db_url(url):
    """Render/Heroku hand out postgres:// URLs, SQLAlchemy 2 wants postgresql://."""
    if url and url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql://", 1)
    return url


# HS256 needs a key of at least 32 bytes (RFC 7518 §3.2). These development
# defaults meet that bar so tokens are valid out of the box; production must
# override both via environment variables — see check_production_secrets().
DEV_SECRET_KEY = "dev-only-flask-secret-key-change-me-in-production"
DEV_JWT_SECRET_KEY = "dev-only-jwt-signing-key-change-me-in-production"


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", DEV_SECRET_KEY)

    SQLALCHEMY_DATABASE_URI = _normalize_db_url(
        os.getenv("DATABASE_URL")
    ) or "sqlite:///" + os.path.join(BASE_DIR, "insurance.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", DEV_JWT_SECRET_KEY)
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(
        minutes=int(os.getenv("JWT_ACCESS_MINUTES", "60"))
    )
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(
        days=int(os.getenv("JWT_REFRESH_DAYS", "30"))
    )

    UPLOAD_FOLDER = os.getenv("UPLOAD_FOLDER", os.path.join(BASE_DIR, "uploads"))
    REPORT_FOLDER = os.getenv("REPORT_FOLDER", os.path.join(BASE_DIR, "reports"))
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_UPLOAD_MB", "10")) * 1024 * 1024
    ALLOWED_EXTENSIONS = {"pdf", "png", "jpg", "jpeg", "webp", "doc", "docx"}

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ]

    DEFAULT_PAGE_SIZE = 10
    MAX_PAGE_SIZE = 100


class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"


def check_production_secrets(app):
    """Refuse to boot with development secrets when APP_ENV=production.

    Deployments set APP_ENV=production (see render.yaml), so a missing or weak
    signing key fails fast at start-up instead of silently shipping tokens
    anyone could forge.
    """
    if app.testing or os.getenv("APP_ENV", "development").lower() != "production":
        return
    insecure = [
        name
        for name, value, default in (
            ("SECRET_KEY", app.config["SECRET_KEY"], DEV_SECRET_KEY),
            ("JWT_SECRET_KEY", app.config["JWT_SECRET_KEY"], DEV_JWT_SECRET_KEY),
        )
        if value == default or len(value) < 32
    ]
    if insecure:
        raise RuntimeError(
            "Refusing to start: set a strong value (32+ characters) for "
            f"{', '.join(insecure)} in the environment. "
            "Generate one with: python -c \"import secrets; print(secrets.token_urlsafe(48))\""
        )
