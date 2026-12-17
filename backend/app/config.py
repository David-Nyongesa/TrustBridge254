import os
from datetime import timedelta

from dotenv import load_dotenv

load_dotenv()


def database_url(name: str, default: str) -> str:
    url = os.getenv(name, default)
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return url.replace(prefix, "postgresql+psycopg://", 1)
    return url


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-key-change-me-in-production")
    SQLALCHEMY_DATABASE_URI = database_url(
        "DATABASE_URL",
        "postgresql+psycopg://trustbridge:trustbridge@localhost:5432/trustbridge_dev",
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    CORS_ORIGINS = [
        o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    ]
    BEHIND_PROXY = os.getenv("BEHIND_PROXY", "0") == "1"
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", SECRET_KEY)
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=7)

    RATELIMIT_ENABLED = os.getenv("RATELIMIT_ENABLED", "1") == "1"
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_HEADERS_ENABLED = True

    CLOUDINARY_URL = os.getenv("CLOUDINARY_URL", "")
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024

    PRIVACY_POLICY_VERSION = "2026-11"
    MESSAGING_BACKEND = os.getenv("MESSAGING_BACKEND", "console")
    DEV_OUTBOX = os.getenv("DEV_OUTBOX", "0") == "1"

    API_TITLE = "TrustBridge254 API"
    API_VERSION = "v1"
    OPENAPI_VERSION = "3.0.3"
    OPENAPI_URL_PREFIX = "/api"
    OPENAPI_SWAGGER_UI_PATH = "/docs"
    OPENAPI_SWAGGER_UI_URL = "https://cdn.jsdelivr.net/npm/swagger-ui-dist/"
    API_SPEC_OPTIONS = {
        "components": {
            "securitySchemes": {
                "bearerAuth": {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}
            }
        },
        "security": [{"bearerAuth": []}],
    }


class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = database_url(
        "TEST_DATABASE_URL",
        "postgresql+psycopg://trustbridge:trustbridge@localhost:5432/trustbridge_test",
    )
    MESSAGING_BACKEND = "memory"
    CLOUDINARY_URL = "cloudinary://key:secret@test-cloud"
    # The tests must behave the same on every machine, whatever is in the developer's .env.
    BEHIND_PROXY = False
    CORS_ORIGINS = ["http://localhost:5173"]
    DEV_OUTBOX = False
    FRONTEND_URL = "http://localhost:5173"
    RATELIMIT_ENABLED = True
    RATELIMIT_STORAGE_URI = "memory://"
