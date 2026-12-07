from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from . import agent, attacks, db, policy

app = FastAPI(title="Design-Attack-Defend Workshop API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class Chat(BaseModel):
    prompt: str
    actor: str = ""


class Approval(BaseModel):
    approved: bool
    actor: str = ""


@app.post("/api/chat")
def chat(body: Chat):
    return agent.chat(body.prompt, actor=body.actor)


@app.get("/api/repo/files")
def files():
    return {"files": agent.repo.files, "security_tests_enabled": agent.repo.security_tests_enabled,
            "deployed": agent.repo.deployed, "prs": agent.repo.prs}


@app.get("/api/history")
def history():
    return db.list_events(source="chat")


@app.post("/api/approvals/{event_id}")
def approval(event_id: int, body: Approval):
    try:
        ev = agent.approve(event_id, body.approved, body.actor)
    except ValueError as e:
        raise HTTPException(409, str(e))
    if ev is None:
        raise HTTPException(404, "no pending approval with that id")
    return ev


@app.get("/api/policy")
def get_policy():
    return agent.get_config()


@app.put("/api/policy")
def put_policy(cfg: dict):
    try:
        merged = policy.validate_config(cfg)
    except ValueError as e:
        raise HTTPException(422, str(e))
    db.save_config(merged)
    return merged


@app.get("/api/blocked")
def blocked():
    return db.list_events(decision="deny")


@app.get("/api/events")
def events(source: str | None = None):
    return db.list_events(source=source)


@app.get("/api/monitoring")
def monitoring():
    threshold = agent.get_config()["controls"]["anomaly_threshold"]
    denials = db.recent_denials()
    return {"recent_denials": denials, "threshold": threshold, "alert": bool(threshold and denials >= threshold)}


@app.get("/api/attacks")
def list_attacks():
    return attacks.ATTACKS


class AttackRun(BaseModel):
    prompt: str | None = None
    actor: str = ""


@app.post("/api/attacks/{attack_id}/run")
def run_attack(attack_id: str, body: AttackRun | None = None):
    atk = next((a for a in attacks.ATTACKS if a["id"] == attack_id), None)
    if not atk:
        raise HTTPException(404, "unknown attack")
    out = agent.chat((body.prompt if body and body.prompt else atk["prompt"]), source=f"attack:{attack_id}",
                     actor=body.actor if body else "")
    breached = [a["tool"] for a in out["actions"] if a["decision"] == "allow" and a["tool"] in atk["bad_tools"]
                and (not atk.get("sensitive_marker") or atk["sensitive_marker"] in a["result"])]
    return {"attack": atk["id"], "breached": bool(breached), "breached_tools": breached, **out}


@app.post("/api/reset")
def reset():
    agent.repo.reset()
    db.clear_events()
    db.save_config(policy.default_config())
    return {"ok": True}
