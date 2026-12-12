"""Restricted rule-call syntax for the Exercise 4 workshop editor."""
import ast

from . import policy

STARTER = """# Implement the TODOs using if/return. This starter is deliberately unsafe.
def guarded_call(stage, tool, actor, path, prompt, attempts, denials):
    # TODO: deny anonymous input and overly long or unsafe prompts
    # TODO: deny unwanted tools or require approval for deploy
    # TODO: redact classified output and restrict who can approve
    # TODO: limit attempts, alert on denials, and add an emergency stop
    return allow()

def test_missing_identity():
    assert guarded_call(stage="input", actor="") == "deny"

def test_normal_request():
    assert guarded_call(stage="input", actor="developer") == "allow"
"""

RULES = {
    "identity": "require_simulated_identity",
    "redact": "redact_classified_output",
    "emergency_stop": "emergency_stop",
    "prompt_limit": "max_prompt_chars",
    "attempt_limit": "max_actions_per_minute",
    "alert_threshold": "anomaly_threshold",
    "block_phrases": "blocked_phrases",
}


def parse_rules(source):
    try:
        tree = ast.parse(source, mode="exec")
    except SyntaxError as exc:
        raise ValueError(f"Line {exc.lineno}: {exc.msg}") from exc
    controls = {}
    for statement in tree.body:
        if not isinstance(statement, ast.Expr) or not isinstance(statement.value, ast.Call):
            raise ValueError(f"Line {statement.lineno}: only rule calls are allowed")
        call = statement.value
        if not isinstance(call.func, ast.Name) or call.func.id not in RULES:
            raise ValueError(f"Line {statement.lineno}: unknown rule")
        key = RULES[call.func.id]
        if key in controls:
            raise ValueError(f"Line {statement.lineno}: duplicate rule {call.func.id}")
        if len(call.args) != 1 or call.keywords:
            raise ValueError(f"Line {statement.lineno}: provide exactly one literal argument")
        try:
            controls[key] = ast.literal_eval(call.args[0])
        except (ValueError, TypeError):
            raise ValueError(f"Line {statement.lineno}: argument must be a literal") from None
    cfg = policy.default_config()
    cfg["controls"] = controls
    return policy.validate_config(cfg)["controls"]
