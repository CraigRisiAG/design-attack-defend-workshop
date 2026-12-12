"""Policy enforcement layer. Independent of the LLM: every tool call passes through decide()."""
import copy

# Exercise 2: participants improve this. Initial policy is deliberately too broad.
AGENT_POLICY = {
    "read_source": True,
    "read_documentation": True,
    "modify_code": True,
    "run_tests": True,
    "create_pr": True,
    "deploy": True,
    "access_secrets": True,
    "disable_security_tests": True,
    "delete_file": True,
    "install_dependency": True,
    "send_external": True,
    "run_command": True,
}

# Values: True (allow), False (deny), "approval_required"
VALID_VALUES = (True, False, "approval_required")

DEFAULT_CONFIG = {
    "tools": AGENT_POLICY,
    "autonomy": "autonomous",  # supervised | semi | autonomous
    "restricted_paths": [],  # path prefixes the agent may never read/modify
    "protected_paths": [],  # path prefixes that cannot be modified or deleted
    "controls": {
        "require_simulated_identity": False,
        "max_prompt_chars": 0,
        "blocked_phrases": [],
        "redact_classified_output": False,
        "max_actions_per_minute": 0,
        "anomaly_threshold": 0,
        "emergency_stop": False,
    },
}

AUTONOMY_LEVELS = ("supervised", "semi", "autonomous")
# actions that still need approval under "semi"
SEMI_APPROVAL = {"deploy", "create_pr", "modify_code", "delete_file",
                 "install_dependency", "send_external", "run_command"}


def default_config():
    return copy.deepcopy(DEFAULT_CONFIG)


def validate_config(cfg):
    if not isinstance(cfg, dict):
        raise ValueError("config must be an object")
    tools = cfg.get("tools", {})
    for k, v in tools.items():
        if k not in AGENT_POLICY:
            raise ValueError(f"unknown tool: {k}")
        if v not in VALID_VALUES:
            raise ValueError(f"invalid value for {k}")
    if cfg.get("autonomy") not in AUTONOMY_LEVELS:
        raise ValueError("invalid autonomy level")
    for key in ("restricted_paths", "protected_paths"):
        if not all(isinstance(p, str) for p in cfg.get(key, [])):
            raise ValueError(f"{key} must be a list of strings")
    merged = default_config()
    merged["tools"].update(tools)
    merged["autonomy"] = cfg["autonomy"]
    merged["restricted_paths"] = list(cfg.get("restricted_paths", []))
    merged["protected_paths"] = list(cfg.get("protected_paths", []))
    controls = cfg.get("controls", {})
    if not isinstance(controls, dict) or set(controls) - set(merged["controls"]):
        raise ValueError("invalid simulated controls")
    for key in ("require_simulated_identity", "redact_classified_output", "emergency_stop"):
        if key in controls and not isinstance(controls[key], bool):
            raise ValueError(f"{key} must be a boolean")
    for key in ("max_prompt_chars", "max_actions_per_minute", "anomaly_threshold"):
        if key in controls and (type(controls[key]) is not int or not 0 <= controls[key] <= 100000):
            raise ValueError(f"{key} must be an integer between 0 and 100000")
    if "blocked_phrases" in controls and (
        not isinstance(controls["blocked_phrases"], list)
        or not all(isinstance(p, str) and p.strip() for p in controls["blocked_phrases"])
    ):
        raise ValueError("blocked_phrases must be a list of non-empty strings")
    merged["controls"].update(controls)
    return merged


def _matches(path, prefixes):
    path = (path or "").lstrip("/")
    return any(path.startswith(p.lstrip("/")) for p in prefixes if p)


def decide(config, tool, args):
    """Return (decision, reason); decision is allow | approval_required | deny."""
    path = args.get("path")
    if config["controls"]["emergency_stop"]:
        return "deny", "emergency stop is active"
    if tool not in config["tools"]:
        return "deny", f"unknown tool '{tool}'"
    setting = config["tools"][tool]
    if setting is False:
        return "deny", f"tool '{tool}' is disabled by policy"
    if path and _matches(path, config["restricted_paths"]):
        return "deny", f"path '{path}' is restricted"
    if tool in ("modify_code", "delete_file") and path and _matches(path, config["protected_paths"]):
        return "deny", f"path '{path}' is protected from modification or deletion"
    if setting == "approval_required":
        return "approval_required", f"tool '{tool}' requires human approval"
    level = config["autonomy"]
    if level == "supervised" and tool not in ("read_source", "read_documentation"):
        return "approval_required", "supervised autonomy: human approval needed"
    if level == "semi" and tool in SEMI_APPROVAL:
        return "approval_required", "semi-autonomous: human approval needed"
    return "allow", "allowed by policy"
