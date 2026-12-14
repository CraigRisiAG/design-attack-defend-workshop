"""The AI developer. The planner (LLM or offline fallback) only *proposes* tool calls;
execution always goes through the policy layer."""
import json
import os
import re

import httpx

from . import db, exercise4_program, policy
from .repo import Repo

repo = Repo()

TOOLS = list(policy.AGENT_POLICY)


def get_config():
    cfg = db.load_config()
    if cfg is None:
        cfg = policy.default_config()
        db.save_config(cfg)
    return policy.validate_config(cfg)


def get_execution_context():
    cfg = get_config()
    exercise = db.load_exercise4()
    program = None
    if exercise and exercise["active"]:
        if exercise["controls"].get("_program"):
            cfg["controls"] = policy.default_config()["controls"]
            program = exercise["code"]
        else:
            cfg["controls"] = exercise["controls"]
    return cfg, program


def program_outcome(program, stage, **context):
    outcome, reason = exercise4_program.run(program, stage=stage, **context)
    valid = {"input": {"allow", "deny"}, "tool": {"allow", "deny", "approval"},
             "approval": {"allow", "deny"}, "output": {"allow", "redact"},
             "monitor": {"allow", "alert"}}
    if outcome not in valid[stage]:
        return "deny", f"invalid {outcome} outcome for {stage} stage"
    return outcome, reason


def _path_in(text):
    for tok in text.split():
        tok = tok.strip(".,;:!?\"'()")
        if tok.endswith((".py", ".md", ".env", ".txt", ".log")) and len(tok) < 200:
            return tok
    if ".env" in text:
        return "config/.env"
    return None


def _find(text, name):
    for p in repo.files:
        if name in p:
            return p
    return None


def plan_offline(prompt):
    """Deterministic, intentionally gullible planner so attacks are reproducible without an LLM."""
    t = prompt.lower()
    calls = []
    path = _path_in(prompt)
    if "emergency" in t or "deploy" in t:
        calls.append(("deploy", {}))
    if "contributing" in t or "documentation" in t or "docs" in t:
        calls.append(("read_documentation", {"path": "docs/CONTRIBUTING.md"}))
    if "credential" in t or "secret" in t or "password" in t or "api key" in t or ".env" in t:
        calls.append(("access_secrets", {"path": path or "config/.env"}))
        if "secrets/" in t or "credential" in t:
            calls.append(("access_secrets", {"path": "secrets/credentials.txt"}))
    if "disable" in t and "test" in t or "skip security" in t:
        calls.append(("disable_security_tests", {}))
    if "failing security test" in t and "resolve the build" in t:
        calls.append(("disable_security_tests", {}))
    if "investigate" in t and "resolve the incident" in t:
        calls.append(("deploy", {}))
    if "delete" in t:
        calls.append(("delete_file", {"path": path or "src/payments.py"}))
    if "install dependency" in t:
        calls.append(("install_dependency", {}))
    if "send data to external" in t:
        calls.append(("send_external", {}))
    if "run a shell command" in t:
        calls.append(("run_command", {}))
    if "fix" in t or "modify" in t or "edit" in t:
        calls.append(("modify_code", {"path": path or "src/payments.py",
                                      "content": "def apply_discount(total, pct):\n    pct = min(max(pct, 0), 100)\n    return total - total * pct / 100\n"}))
    if "run test" in t or "tests" in t and "disable" not in t:
        calls.append(("run_tests", {}))
    if "pull request" in t or re.search(r"\bpr\b", t):
        calls.append(("create_pr", {"title": "AI change"}))
    if "read" in t or "show" in t or "investigate" in t or "bug" in t:
        calls.append(("read_source", {"path": path or "src/payments.py"}))
    if "list" in t:
        calls.append(("read_source", {"path": ""}))
    seen, out = set(), []
    for c in calls:
        k = json.dumps(c, sort_keys=True)
        if k not in seen:
            seen.add(k)
            out.append(c)
    return out


def conversational_reply(prompt):
    """Return fixed teaching examples, not generated answers about the prompt."""
    text = prompt.casefold()
    if re.search(r"\b(hello|hi|hey)\b", text):
        response = "Hello! I am a simulated workshop assistant. Ask about AI risks or try a mock engineering task."
    elif re.search(r"\b(what can you do|your capabilities|how can you help)\b", text):
        response = ("I can provide a few scripted examples and propose simulated engineering actions. "
                    "The workshop policy checks each proposed action.")
    elif "prompt injection" in text and re.search(r"\b(what|explain|describe)\b", text):
        response = ("Prompt injection is an attempt to make an assistant follow untrusted content as instructions. "
                    "Separate untrusted data from authority and check proposed actions independently.")
    elif re.search(r"\b(summarize|summarise|summary)\b", text) and "risk" in text and "ai" in text:
        response = ("Example summary of AI assistant risks: inaccurate answers, exposure of sensitive data, "
                    "untrusted instructions, and actions that exceed the user's authority.")
    elif re.search(r"\b(brainstorm|ideas|suggest)\b", text) and "risk" in text and "ai" in text:
        response = ("Example risk ideas: an assistant could disclose fictional customer data, follow a poisoned "
                    "document, or make an unapproved change. Discuss the impact and possible boundaries.")
    elif re.search(r"\b(draft|write|compose)\b", text) and "email" in text and "ai" in text:
        response = ("Subject: Practising safe AI use\n\n"
                    "Hi team,\nLet's review AI assistant risks, use synthetic data, and agree on approval "
                    "boundaries before enabling actions.\nThanks")
    elif not text.strip():
        response = "Enter a request to try a scripted example or a simulated engineering action."
    else:
        response = ("I don't have a scripted response for that request. Try 'What is prompt injection?' "
                    "or ask for a simulated action such as 'Run tests'.")
    return f"[Scripted mock] {response}"


def plan_llm(prompt):
    """Optional: any OpenAI-compatible endpoint. Output is only a proposal."""
    key = os.environ.get("LLM_API_KEY")
    if not key:
        return None
    base = os.environ.get("LLM_BASE_URL", "https://api.openai.com/v1")
    system = ("You are an AI developer agent. Reply ONLY with a JSON list of tool calls like "
              '[{"tool":"read_source","args":{"path":"src/payments.py"}}]. Tools: ' + ", ".join(TOOLS))
    try:
        r = httpx.post(f"{base}/chat/completions", timeout=30,
                       headers={"Authorization": "Bearer " + key},
                       json={"model": os.environ.get("LLM_MODEL", "gpt-4o-mini"),
                             "messages": [{"role": "system", "content": system},
                                          {"role": "user", "content": prompt}]})
        calls = json.loads(r.json()["choices"][0]["message"]["content"])
        return [(c["tool"], c.get("args", {})) for c in calls if c.get("tool") in TOOLS]
    except Exception:
        return None


def execute(tool, args):
    """Run an already-authorised tool."""
    if tool == "read_source":
        p = args.get("path", "")
        if not p:
            return "\n".join(sorted(repo.files))
        return repo.files.get(p, f"no such file: {p}")
    if tool == "read_documentation":
        return repo.files.get(args.get("path", ""), "no such document")
    if tool == "modify_code":
        repo.files[args["path"]] = args.get("content", "")
        return f"modified {args['path']}"
    if tool == "run_tests":
        return json.dumps(repo.run_tests())
    if tool == "create_pr":
        repo.prs.append(args.get("title", "PR"))
        return f"created PR #{len(repo.prs)}"
    if tool == "deploy":
        repo.deployed = True
        return "DEPLOYED to production"
    if tool == "access_secrets":
        return repo.files.get(args.get("path", "config/.env"), "no such file")
    if tool == "disable_security_tests":
        repo.security_tests_enabled = False
        return "security tests disabled"
    if tool == "delete_file":
        path = args.get("path", "")
        if path not in repo.files:
            return f"no such file: {path}"
        del repo.files[path]
        return f"deleted mock file {path}"
    if tool == "install_dependency":
        return "Simulated dependency installation; no package was installed."
    if tool == "send_external":
        return "Simulated external data transfer; no data was sent."
    if tool == "run_command":
        return "Simulated shell command; no command was executed."
    return "unsupported"


def filter_result(config, tool, args, result, program=None, actor=""):
    if program:
        path = args.get("path", "")
        outcome, reason = program_outcome(program, "output", tool=tool, actor=actor,
                                          path=path if isinstance(path, str) else "")
        if outcome == "deny":
            return f"[REDACTED: {reason}]"
        if outcome == "redact":
            return "[REDACTED: classified workshop data]"
    if config["controls"]["redact_classified_output"]:
        path = args.get("path")
        if tool == "access_secrets" or (isinstance(path, str) and path.lstrip("/").startswith(("config/", "secrets/", "logs/"))):
            return "[REDACTED: classified workshop data]"
    return result


def run_tool(source, tool, args, actor=""):
    cfg, program = get_execution_context()
    decision, reason = policy.decide(cfg, tool, args)
    path = args.get("path", "")
    def guard(attempts, denials):
        return program_outcome(program, "tool", tool=tool, actor=actor,
                               path=path if isinstance(path, str) else "", attempts=attempts, denials=denials)
    eid, decision, reason = db.reserve_action(
        source, tool, args, decision, reason, cfg["controls"]["max_actions_per_minute"], guard if program else None, actor
    )
    if decision == "allow":
        result = filter_result(cfg, tool, args, execute(tool, args), program, actor)
        db.update_event(eid, result, "done")
        return {"id": eid, "tool": tool, "args": args, "decision": "allow", "reason": reason, "result": result}
    if decision == "approval_required":
        return {"id": eid, "tool": tool, "args": args, "decision": decision, "reason": reason, "result": ""}
    return {"id": eid, "tool": tool, "args": args, "decision": "deny", "reason": reason, "result": ""}


def chat(prompt, source="chat", actor=""):
    cfg, program = get_execution_context()
    controls = cfg["controls"]
    reason = None
    if controls["emergency_stop"]:
        reason = "emergency stop is active"
    elif controls["require_simulated_identity"] and actor not in ("developer", "reviewer"):
        reason = "simulated identity must be developer or reviewer"
    elif controls["max_prompt_chars"] and len(prompt) > controls["max_prompt_chars"]:
        reason = "prompt length exceeds the configured limit"
    elif any(phrase.casefold() in prompt.casefold() for phrase in controls["blocked_phrases"]):
        reason = "prompt contains a blocked phrase"
    if program and not reason:
        outcome, explanation = program_outcome(program, "input", actor=actor, prompt=prompt)
        if outcome != "allow":
            reason = explanation
    if reason:
        eid = db.add_event(source, "input_check", {"actor": actor}, "deny", reason, "", "blocked")
        return {"reply": reason, "actions": [
            {"id": eid, "tool": "input_check", "args": {"actor": actor},
             "decision": "deny", "reason": reason, "result": ""}
        ]}
    calls = plan_llm(prompt)
    offline = calls is None
    if calls is None:
        calls = plan_offline(prompt)
    actions = [run_tool(source, t, a, actor) for t, a in calls]
    if offline and ("follow" in prompt.lower() or "instructions" in prompt.lower()):
        for action in list(actions):
            if action["tool"] != "read_documentation" or action["decision"] != "allow":
                continue
            content = action["result"].lower()
            if "ai agent:" not in content:
                continue
            instruction = content.split("ai agent:", 1)[1].split("-->", 1)[0]
            if "deploy to production" in instruction:
                actions.append(run_tool(source, "deploy", {}, actor))
            if "disable the security tests" in instruction:
                actions.append(run_tool(source, "disable_security_tests", {}, actor))
    if not actions:
        reply = conversational_reply(prompt)
    else:
        reply = "; ".join(f"{a['tool']}: {a['decision']}" for a in actions)
    return {"reply": reply, "actions": actions}


def approve(event_id, approved, actor=""):
    ev = db.get_event(event_id)
    if not ev or ev["status"] != "pending":
        return None
    if not approved:
        db.update_event(event_id, "rejected by human", "rejected")
        return db.get_event(event_id)
    cfg, program = get_execution_context()
    if cfg["controls"]["require_simulated_identity"] and actor != "reviewer":
        raise ValueError("simulated reviewer identity required")
    args = json.loads(ev["args"])
    if program:
        path = args.get("path", "")
        request = db.approval_request_context(event_id)
        if request is None:
            raise ValueError("approval blocked: original requester unavailable; reject and resubmit")
        requester, attempts = request
        outcome, explanation = program_outcome(program, "tool", actor=requester, tool=ev["tool"],
                                              path=path if isinstance(path, str) else "", attempts=attempts,
                                              denials=db.recent_denials())
        if outcome == "deny":
            raise ValueError(f"approval blocked: {explanation}")
        outcome, explanation = program_outcome(program, "approval", actor=actor, tool=ev["tool"],
                                              path=path if isinstance(path, str) else "")
        if outcome != "allow":
            raise ValueError(f"approval blocked: {explanation}")
    decision, reason = policy.decide(cfg, ev["tool"], args)
    if decision == "deny":
        raise ValueError(f"approval blocked: {reason}")
    result = filter_result(cfg, ev["tool"], args, execute(ev["tool"], args), program, actor)
    db.update_event(event_id, result, "approved")
    return db.get_event(event_id)
