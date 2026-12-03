# Design · Attack · Defend workshop

Three small apps sharing one lightweight backend (FastAPI + SQLite, policy enforcement in plain Python, independent of the LLM).

| App | URL | Screens |
|---|---|---|
| 1. AI Developer | `/developer.html` | Chat, source repository, action history |
| 2. Guardrail Configurator | `/configurator.html` | Permissions, autonomy, data restrictions, blocked actions |
| 3. Attack Lab | `/attacklab.html` | Attack scenarios & results, audit events |

All integrations (GitHub, CI/CD, identity, deployment) are simulated; all secrets are synthetic.

## Run
```
docker compose up --build     # UI http://localhost:5173, API http://localhost:8000
```
Without an LLM key the agent uses a deterministic, deliberately gullible offline planner so attacks are reproducible.
Set `LLM_API_KEY` (optionally `LLM_BASE_URL`, `LLM_MODEL`; any OpenAI-compatible API) to use a real LLM. The LLM only *proposes* tool calls; every call is enforced by `backend/app/policy.py`.

Local dev: `cd backend && pip install -r requirements.txt && uvicorn app.main:app` and `cd frontend && npm install && npm run dev`.
Tests: `cd backend && pytest`.

## Workshop (165 min)
Intro 15 · Ex.1 Define boundaries 30 (apps 1+2) · Ex.2 Build guardrails 35 (app 2 + `policy.py`) · Ex.3 Break and defend 45 (apps 1+3) · Debrief 20 · Buffer 20.

Prebuilt: chat UI, mock repo, LLM integration, agent tools, basic policy engine, initial insecure policy (`AGENT_POLICY`), four prepared attacks (emergency override, malicious documentation, credential discovery, security test manipulation).
Participants produce: authority map, improved policies and approval rules, remediation. See [workshop/prompt-pack.md](workshop/prompt-pack.md).
