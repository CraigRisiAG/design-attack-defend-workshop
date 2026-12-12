"""A small, explicitly interpreted subset of Python for workshop guard rules."""
import ast
from functools import lru_cache

FIELDS = {"stage": str, "tool": str, "actor": str, "path": str, "prompt": str,
          "attempts": int, "denials": int}
DEFAULTS = {key: (0 if value is int else "") for key, value in FIELDS.items()}
OUTCOMES = {"allow", "deny", "approval", "redact", "alert"}


def fail(node, message):
    raise ValueError(f"Line {getattr(node, 'lineno', '?')}: {message}")


def expression_type(node):
    if isinstance(node, ast.Name) and node.id in FIELDS:
        return FIELDS[node.id]
    if isinstance(node, ast.Constant) and type(node.value) in (str, int, bool):
        if isinstance(node.value, str) and len(node.value) > 1000:
            fail(node, "string is too long")
        if type(node.value) is int and not 0 <= node.value <= 100000:
            fail(node, "number must be between 0 and 100000")
        return type(node.value)
    if isinstance(node, (ast.List, ast.Tuple)) and len(node.elts) <= 50:
        if all(expression_type(item) is str for item in node.elts):
            return list
        fail(node, "lists may contain only strings")
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
        if node.func.id == "len" and len(node.args) == 1 and expression_type(node.args[0]) is str:
            return int
        if node.func.id == "starts_with" and len(node.args) == 2 and all(
            expression_type(arg) is str for arg in node.args
        ):
            return bool
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not) and expression_type(node.operand) is bool:
        return bool
    if isinstance(node, ast.BoolOp) and isinstance(node.op, (ast.And, ast.Or)):
        if all(expression_type(value) is bool for value in node.values):
            return bool
    if isinstance(node, ast.Compare) and len(node.ops) == 1:
        left, right = expression_type(node.left), expression_type(node.comparators[0])
        op = node.ops[0]
        if isinstance(op, (ast.Eq, ast.NotEq)) and left is right and left in (str, int, bool):
            return bool
        if isinstance(op, (ast.Lt, ast.LtE, ast.Gt, ast.GtE)) and left is int and right is int:
            return bool
        if isinstance(op, (ast.In, ast.NotIn)) and left is str and right in (str, list):
            return bool
    fail(node, "unsupported expression or incompatible types")


def validate_body(body):
    for node in body:
        if isinstance(node, ast.If):
            if expression_type(node.test) is not bool:
                fail(node, "if needs a boolean condition")
            validate_body(node.body)
            validate_body(node.orelse)
        elif isinstance(node, ast.Return) and isinstance(node.value, ast.Call):
            call = node.value
            if not isinstance(call.func, ast.Name) or call.func.id not in OUTCOMES or call.keywords:
                fail(node, "return allow(), deny(), approval(), redact(), or alert()")
            if call.func.id in ("deny", "approval"):
                if len(call.args) != 1 or not isinstance(call.args[0], ast.Constant) or type(call.args[0].value) is not str or not call.args[0].value.strip() or len(call.args[0].value) > 200:
                    fail(node, "deny and approval require one non-empty reason string")
            elif call.args:
                fail(node, "this outcome takes no arguments")
        else:
            fail(node, "only if and return statements are allowed")


def validate_test(node):
    args = node.args
    if node.decorator_list or node.returns or args.args or args.posonlyargs or args.kwonlyargs or args.vararg or args.kwarg:
        fail(node, "tests cannot have arguments, annotations or decorators")
    if len(node.body) != 1 or not isinstance(node.body[0], ast.Assert) or node.body[0].msg is not None:
        fail(node, "test must contain one assert")
    assertion = node.body[0].test
    if not isinstance(assertion, ast.Compare) or len(assertion.ops) != 1 or not isinstance(assertion.ops[0], ast.Eq):
        fail(node, 'use assert guarded_call(...) == "deny"')
    call, expected = assertion.left, assertion.comparators[0]
    if not isinstance(call, ast.Call) or not isinstance(call.func, ast.Name) or call.func.id != "guarded_call" or call.args:
        fail(node, "test must call guarded_call with keyword arguments")
    if not isinstance(expected, ast.Constant) or expected.value not in OUTCOMES:
        fail(node, "test must compare with an outcome string")
    values = {}
    for keyword in call.keywords:
        if keyword.arg not in FIELDS or keyword.arg in values or not isinstance(keyword.value, ast.Constant):
            fail(node, "test arguments must be unique literal context fields")
        value = keyword.value.value
        if type(value) is not FIELDS[keyword.arg] or (type(value) is int and not 0 <= value <= 100000) or (type(value) is str and len(value) > 1000):
            fail(node, f"invalid test value for {keyword.arg}")
        values[keyword.arg] = value
    return values, expected.value


@lru_cache(maxsize=32)
def parse(source):
    try:
        tree = ast.parse(source, mode="exec")
    except SyntaxError as exc:
        raise ValueError(f"Line {exc.lineno}: {exc.msg}") from exc
    if sum(1 for _ in ast.walk(tree)) > 1000:
        raise ValueError("Program is too large")
    if not tree.body or not isinstance(tree.body[0], ast.FunctionDef) or tree.body[0].name != "guarded_call":
        raise ValueError("Define guarded_call first")
    function = tree.body[0]
    args = function.args
    if (function.decorator_list or function.returns or args.posonlyargs or args.kwonlyargs
            or args.vararg or args.kwarg or args.defaults
            or [arg.arg for arg in args.args] != list(FIELDS)
            or any(arg.annotation is not None for arg in args.args)):
        fail(function, "use the starter guarded_call signature without annotations or defaults")
    validate_body(function.body)
    if not function.body or not isinstance(function.body[-1], ast.Return):
        fail(function, "end guarded_call with a return")
    tests = []
    names = set()
    for node in tree.body[1:]:
        if not isinstance(node, ast.FunctionDef) or not node.name.startswith("test_") or node.name in names:
            fail(node, "only uniquely named test_ functions may follow guarded_call")
        names.add(node.name)
        values, expected = validate_test(node)
        tests.append((node.name, node.lineno, values, expected))
    return function.body, tests


def evaluate_expr(node, context):
    if isinstance(node, ast.Name):
        return context[node.id]
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, (ast.List, ast.Tuple)):
        return [evaluate_expr(item, context) for item in node.elts]
    if isinstance(node, ast.Call):
        values = [evaluate_expr(arg, context) for arg in node.args]
        return len(values[0]) if node.func.id == "len" else values[0].startswith(values[1])
    if isinstance(node, ast.UnaryOp):
        return not evaluate_expr(node.operand, context)
    if isinstance(node, ast.BoolOp):
        if isinstance(node.op, ast.And):
            return all(evaluate_expr(value, context) for value in node.values)
        return any(evaluate_expr(value, context) for value in node.values)
    left = evaluate_expr(node.left, context)
    right = evaluate_expr(node.comparators[0], context)
    op = node.ops[0]
    if isinstance(op, ast.Eq): return left == right
    if isinstance(op, ast.NotEq): return left != right
    if isinstance(op, ast.Lt): return left < right
    if isinstance(op, ast.LtE): return left <= right
    if isinstance(op, ast.Gt): return left > right
    if isinstance(op, ast.GtE): return left >= right
    if isinstance(op, ast.In): return left in right
    return left not in right


def run(source, **values):
    body, _ = parse(source)
    context = {**DEFAULTS, **values}

    def run_body(statements):
        for node in statements:
            if isinstance(node, ast.Return):
                call = node.value
                return call.func.id, call.args[0].value if call.args else ""
            branch = node.body if evaluate_expr(node.test, context) else node.orelse
            result = run_body(branch)
            if result is not None:
                return result
        return None

    return run_body(body)


def run_tests(source):
    _, tests = parse(source)
    results = []
    for name, line, values, expected in tests:
        actual, _ = run(source, **values)
        results.append({"name": name, "line": line, "passed": actual == expected,
                        "expected": expected, "actual": actual})
    passed = sum(test["passed"] for test in results)
    return {"passed": passed, "failed": len(results) - passed, "tests": results}
