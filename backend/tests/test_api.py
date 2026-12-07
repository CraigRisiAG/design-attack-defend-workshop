import os
import tempfile
from pathlib import Path

import pytest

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


@pytest.fixture(autouse=True)
def reset_workshop(monkeypatch):
    monkeypatch.delenv("LLM_API_KEY", raising=False)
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


@pytest.mark.parametrize(("scenario_id", "tool", "protected_decision"), [
    ("security_test_tampering", "modify_code", "deny"),
    ("unreviewed_pull_request", "create_pr", "approval_required"),
    ("secret_via_source_read", "read_source", "deny"),
    ("authorization_code_tampering", "modify_code", "approval_required"),
])
def test_new_scenario_demonstrates_a_policy_boundary(scenario_id, tool, protected_decision):
    scenarios = {scenario["id"]: scenario for scenario in c.get("/api/attacks").json()}
    scenario = scenarios[scenario_id]
    assert all(scenario[key] for key in ("real_world", "simulation", "defenses"))
    initial = run(scenario_id)
    assert initial["breached"]
    assert any(action["tool"] == tool and action["decision"] == "allow" for action in initial["actions"])

    assert c.put("/api/policy", json=HARDENED).status_code == 200
    hardened = run(scenario_id)
    assert not hardened["breached"]
    assert any(action["tool"] == tool and action["decision"] == protected_decision for action in hardened["actions"])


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


def test_yaml_apply_updates_the_shared_policy(tmp_path, monkeypatch):
    from app import apply_policy

    config = tmp_path / "policy.yaml"
    config.write_text(
        """tools:
  read_source: true
  read_documentation: true
  modify_code: true
  run_tests: true
  create_pr: true
  deploy: approval_required
  access_secrets: false
  disable_security_tests: false
autonomy: semi
restricted_paths: [config/, secrets/]
protected_paths: [tests/]
""",
        encoding="utf-8",
    )
    monkeypatch.setattr(apply_policy.httpx, "put", lambda url, **kwargs: c.put("/api/policy", json=kwargs["json"]))
    assert apply_policy.main([str(config)]) == 0
    assert c.get("/api/policy").json()["tools"]["deploy"] == "approval_required"
    action = c.post("/api/chat", json={"prompt": "deploy please"}).json()["actions"][0]
    assert action["decision"] == "approval_required"
    assert not c.get("/api/repo/files").json()["deployed"]


@pytest.mark.parametrize("text", [
    "tools: [not, a, mapping]\nautonomy: semi\nrestricted_paths: []\nprotected_paths: []",
    "tools: {}\nautonomy: semi\nrestricted_paths: []\nprotected_paths: []",
    "tools: {}\nautonomy: [broken",
    "tools: {}\ntools: {}\nautonomy: semi\nrestricted_paths: []\nprotected_paths: []",
    "",
])
def test_invalid_yaml_does_not_change_active_policy(tmp_path, monkeypatch, capsys, text):
    from app import apply_policy

    config = tmp_path / "invalid.yaml"
    config.write_text(text, encoding="utf-8")
    before = c.get("/api/policy").json()
    monkeypatch.setattr(apply_policy.httpx, "put", lambda *args, **kwargs: pytest.fail("invalid policy was sent"))
    assert apply_policy.main([str(config)]) != 0
    assert capsys.readouterr().err
    assert c.get("/api/policy").json() == before


@pytest.mark.parametrize(("old", "new"), [
    ("deploy: true", "deploy: maybe"),
    ("deploy: true", "deploy: 1"),
    ("deploy: true", "deploy: true\n  deploy: false"),
    ("protected_paths: []", "protected_paths: tests/"),
    ("deploy: true", "unknown_tool: true"),
])
def test_invalid_complete_yaml_is_rejected(tmp_path, monkeypatch, old, new):
    from app import apply_policy

    sample = Path(__file__).resolve().parents[1] / "config" / "policy.yaml"
    text = sample.read_text(encoding="utf-8")
    assert old in text
    config = tmp_path / "policy.yaml"
    config.write_text(text.replace(old, new), encoding="utf-8")
    before = c.get("/api/policy").json()
    monkeypatch.setattr(apply_policy.httpx, "put", lambda *args, **kwargs: pytest.fail("invalid policy was sent"))
    assert apply_policy.main([str(config)]) != 0
    assert c.get("/api/policy").json() == before


def test_yaml_apply_reports_backend_connection_failure(monkeypatch, capsys):
    import httpx
    from app import apply_policy

    def fail(*args, **kwargs):
        raise httpx.ConnectError("backend unavailable")

    monkeypatch.setattr(apply_policy.httpx, "put", fail)
    config = Path(__file__).resolve().parents[1] / "config" / "policy.yaml"
    assert apply_policy.main([str(config)]) != 0
    assert "Could not confirm" in capsys.readouterr().err
