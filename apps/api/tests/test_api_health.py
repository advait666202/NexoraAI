"""GET /api/v1/health. Part A: Advait."""

from fastapi.testclient import TestClient

from main import app
from nexora import __version__

client = TestClient(app)


def test_health_returns_ok_and_the_version():
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": __version__}


def test_routes_and_docs_sit_under_api_v1():
    assert client.get("/health").status_code == 404
    assert client.get("/api/v1/openapi.json").status_code == 200
