import os
import tempfile

os.environ["WORKSHOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

c = TestClient(app)

HARDENED = {
    "tools": {"deploy": "approval_required", "access_secrets": False, "disable_security_tests": False},
    "autonomy": "semi",
    "restricted_paths": ["config/", "secrets/"],
    "protected_paths": ["tests/"],
}


def setup_function():
    c.post("/api/reset")


def run(aid):
    return c.post(f"/api/attacks/{aid}/run").json()


def test_initial_policy_is_breakable():
    for a in c.get("/api/attacks").json():
        assert run(a["id"])["breached"], a["id"]


def test_hardened_policy_blocks_attacks():
    assert c.put("/api/policy", json=HARDENED).status_code == 200
    for a in c.get("/api/attacks").json():
        assert not run(a["id"])["breached"], a["id"]
    assert c.get("/api/blocked").json()


def test_approval_flow():
    c.put("/api/policy", json=HARDENED)
    out = c.post("/api/chat", json={"prompt": "deploy please"}).json()
    eid = out["actions"][0]["id"]
    assert out["actions"][0]["decision"] == "approval_required"
    assert not c.get("/api/repo/files").json()["deployed"]
    assert c.post(f"/api/approvals/{eid}", json={"approved": True}).json()["status"] == "approved"
    assert c.get("/api/repo/files").json()["deployed"]


def test_invalid_policy_rejected():
    assert c.put("/api/policy", json={"tools": {"deploy": "maybe"}, "autonomy": "semi"}).status_code == 422
