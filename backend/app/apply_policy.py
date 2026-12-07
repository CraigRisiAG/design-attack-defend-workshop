"""Apply a participant-edited YAML policy to the running workshop backend."""
import argparse
import sys
from pathlib import Path

import httpx
import yaml

from . import policy


class PolicyLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        self.flatten_mapping(node)
        seen = set()
        for key_node, _ in node.value:
            key = self.construct_object(key_node, deep=deep)
            if not isinstance(key, str):
                raise yaml.constructor.ConstructorError(
                    None, None, "policy keys must be strings", key_node.start_mark
                )
            if key in seen:
                raise yaml.constructor.ConstructorError(
                    None, None, f"duplicate key: {key}", key_node.start_mark
                )
            seen.add(key)
        return super().construct_mapping(node, deep=deep)


def load_policy(path):
    with Path(path).open(encoding="utf-8") as file:
        cfg = yaml.load(file, Loader=PolicyLoader)
    if not isinstance(cfg, dict):
        raise ValueError("policy must be a mapping")
    expected = {"tools", "autonomy", "restricted_paths", "protected_paths"}
    if not expected <= set(cfg) or set(cfg) - expected - {"controls"}:
        raise ValueError(f"policy must contain {', '.join(sorted(expected))} and optional controls")
    tools = cfg["tools"]
    if not isinstance(tools, dict) or set(tools) != set(policy.AGENT_POLICY):
        raise ValueError(f"tools must contain exactly: {', '.join(sorted(policy.AGENT_POLICY))}")
    for name, value in tools.items():
        if not (isinstance(value, bool) or value == "approval_required"):
            raise ValueError(f"{name} must be true, false, or approval_required")
    if not isinstance(cfg["autonomy"], str) or cfg["autonomy"] not in policy.AUTONOMY_LEVELS:
        raise ValueError("autonomy must be supervised, semi, or autonomous")
    for name in ("restricted_paths", "protected_paths"):
        if not isinstance(cfg[name], list) or not all(isinstance(item, str) and item for item in cfg[name]):
            raise ValueError(f"{name} must be a list of non-empty path prefixes")
    return policy.validate_config(cfg)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", help="path to the YAML policy file")
    parser.add_argument("--url", default="http://127.0.0.1:8000", help="running backend URL")
    args = parser.parse_args(argv)
    try:
        cfg = load_policy(args.file)
    except (OSError, UnicodeError, yaml.YAMLError, ValueError) as exc:
        print(f"Policy was not applied: {exc}", file=sys.stderr)
        return 1
    try:
        response = httpx.put(f"{args.url.rstrip('/')}/api/policy", json=cfg, timeout=10)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        print(f"Could not confirm whether the policy was applied: {exc}", file=sys.stderr)
        return 1
    print("Policy applied. Refresh the Guardrail Configurator to see the active settings.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
