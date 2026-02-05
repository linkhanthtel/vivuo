"""
Pytest configuration and shared fixtures for POS API tests.
Uses a temporary file-based SQLite DB so all connections (including TestClient's
thread) share the same database. In-memory SQLite would give each connection
a separate DB and cause "no such table" in tests.
"""
import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Import main so Base.metadata has all models (Product, Order, etc.)
from main import app, get_db, Base


def _make_engine():
    # Unique name per test; shared in-memory so TestClient (other thread) sees same DB.
    name = f"memdb_{uuid.uuid4().hex}"
    return create_engine(
        f"sqlite:///file:{name}?mode=memory&cache=shared&uri=true",
        connect_args={"check_same_thread": False},
    )


@pytest.fixture(scope="function")
def test_engine():
    """In-memory SQLite engine; new DB per test for isolation."""
    engine = _make_engine()
    Base.metadata.create_all(bind=engine)
    return engine


@pytest.fixture(scope="function")
def test_session(test_engine):
    """Session bound to test engine."""
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    return SessionLocal()


def get_test_db(engine):
    """Dependency that yields a session for the given engine (closed after request)."""
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="function")
def client(test_engine):
    """TestClient with get_db overridden to use in-memory DB."""
    # Ensure tables exist on this engine (same as test_engine fixture)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        yield from get_test_db(test_engine)

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as c:
            yield c
    finally:
        app.dependency_overrides.clear()
