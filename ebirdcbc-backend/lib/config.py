"""
Environment configuration.

Required variables are read once at import time, and the app refuses to start
without them rather than silently falling back to insecure defaults.
"""

import os


def _require(*names: str) -> str:
    """Return the first of `names` that is set, or raise if none are."""
    for name in names:
        value = os.getenv(name)
        if value:
            return value
    raise RuntimeError(
        f"Missing required environment variable: {' or '.join(names)}. "
        "See AGENTS.md for the list of variables."
    )


# Postgres connection string. SUPABASE_URL is the historical name.
DATABASE_URL = _require("DATABASE_URL", "SUPABASE_URL")

# Must be a Fernet key (Fernet.generate_key()): it signs login tokens and
# encrypts the stored eBird passwords. Changing it invalidates both.
SECRET_KEY = _require("SECRET_KEY")

EBIRD_API_KEY = _require("EBIRD_API_KEY")

# Comma separated. Empty by default because the frontend proxies every request
# through its own API routes, so browsers never call the backend directly.
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]
