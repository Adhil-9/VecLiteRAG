"""Database configuration parser supporting PostgreSQL + PGVector and SQLite fallback."""

import os
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse


def parse_database_config(base_dir: Path) -> dict[str, Any]:
    """Build Django DATABASES['default'] from DATABASE_URL or POSTGRES_* env vars.

    Falls back to local SQLite only when DB_ENGINE is explicitly 'sqlite' or
    no PostgreSQL configuration is provided in local development.
    """
    database_url = os.getenv("DATABASE_URL", "").strip()
    db_engine = os.getenv("DB_ENGINE", "").strip().lower()

    if database_url:
        parsed = urlparse(database_url)
        if parsed.scheme in ("postgres", "postgresql"):
            return {
                "ENGINE": "django.db.backends.postgresql",
                "NAME": parsed.path.lstrip("/") or "vecliterag",
                "USER": unquote(parsed.username or "vecliterag"),
                "PASSWORD": unquote(parsed.password or ""),
                "HOST": parsed.hostname or "localhost",
                "PORT": str(parsed.port or 5432),
                "CONN_MAX_AGE": int(os.getenv("DB_CONN_MAX_AGE", "60")),
            }
        if parsed.scheme == "sqlite":
            sqlite_path = parsed.path.lstrip("/") or str(base_dir / "db.sqlite3")
            return {
                "ENGINE": "django.db.backends.sqlite3",
                "NAME": sqlite_path,
            }

    if db_engine == "postgresql" or os.getenv("POSTGRES_DB"):
        return {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.getenv("POSTGRES_DB", "vecliterag"),
            "USER": os.getenv("POSTGRES_USER", "vecliterag"),
            "PASSWORD": os.getenv("POSTGRES_PASSWORD", "vecliterag"),
            "HOST": os.getenv("POSTGRES_HOST", "localhost"),
            "PORT": os.getenv("POSTGRES_PORT", "5432"),
            "CONN_MAX_AGE": int(os.getenv("DB_CONN_MAX_AGE", "60")),
        }

    return {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": base_dir / "db.sqlite3",
    }
