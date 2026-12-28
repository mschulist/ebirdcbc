"""
Tests run against an in-memory SQLite database and never touch the real
Postgres, eBird or the network. The env vars below are set before any app
module is imported, overriding whatever is in the shell or .env.
"""

import os

from cryptography.fernet import Fernet

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = Fernet.generate_key().decode()
os.environ["EBIRD_API_KEY"] = "test"

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel, create_engine

from lib.db import CBCDB
from lib.db import db as app_db


@pytest.fixture
def db(monkeypatch: pytest.MonkeyPatch) -> CBCDB:
    # StaticPool keeps one connection, so every session sees the same in-memory DB
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(engine)
    monkeypatch.setattr(app_db, "engine", engine)
    return app_db


@pytest.fixture
def client(db: CBCDB) -> Iterator[TestClient]:
    from main import app

    with TestClient(app) as client:
        yield client


def signup(client: TestClient, username: str) -> dict[str, str]:
    """Create a user and return auth headers for them."""
    response = client.post(
        "/add_user",
        json={"name": username.title(), "username": username, "password": "pw"},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def create_project(client: TestClient, headers: dict[str, str], name: str) -> int:
    response = client.post(
        "/add_project",
        headers=headers,
        json={"name": name, "ebird_username": "birder", "ebird_password": "secret"},
    )
    assert response.status_code == 200, response.text
    return response.json()["id"]
