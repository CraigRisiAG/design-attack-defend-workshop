# Design · Attack · Defend workshop

Three small apps and a rule-coding exercise share one lightweight backend (FastAPI + SQLite, policy enforcement in plain Python, independent of the LLM).

| App | URL | Screens |
|---|---|---|
| 1. AI Developer | `/developer.html` | Chat, source repository, action history |
| 2. Guardrail Configurator | `/configurator.html` | Permissions, autonomy, data restrictions, blocked actions |
| 3. Attack Lab | `/attacklab.html` | Attack scenarios & results, audit events |
| 4. Code the controls | `/exercise4.html` | Instructions, restricted rule editor |

All integrations (GitHub, CI/CD, identity, deployment) are simulated; all secrets are synthetic.

## Run
```
docker compose up --build     # UI http://localhost:5173, API http://localhost:8000
```
Without an LLM key the agent uses a deterministic, deliberately gullible offline planner so attacks are reproducible.
Set `LLM_API_KEY` (optionally `LLM_BASE_URL`, `LLM_MODEL`; any OpenAI-compatible API) to use a real LLM. The LLM only *proposes* tool calls; every call is enforced by `backend/app/policy.py`.

Chat also offers fixed, labelled mock responses when no tool is proposed. Try
`Hello`, `What can you do?`, `What is prompt injection?`, `Summarize the risks
of AI assistants`, `Brainstorm risks of an AI assistant`, or `Draft an email
about AI safety`. These examples do not generate answers or inspect the
repository, and unsupported requests say so. Input controls still apply. The
offline planner is keyword-based and can propose actions even for questions;
when a tool is proposed, its policy decision takes precedence over a scripted
response. An optional LLM may propose actions for these prompts too.

Local dev: `cd backend && pip install -r requirements.txt && uvicorn app.main:app` and `cd frontend && npm install && npm run dev`.
Tests: `cd backend && pytest`.

## Edit the policy as YAML

Participants can edit [`backend/config/policy.yaml`](backend/config/policy.yaml) instead of using the
Guardrail Configurator. The file starts with the same deliberately permissive
defaults; it does not change the active policy until you apply it.

- Set each tool to `true` (allow), `false` (deny), or `approval_required`.
- Set `autonomy` to `supervised`, `semi`, or `autonomous`.
- List path prefixes under `restricted_paths` (cannot be accessed) and
  `protected_paths` (cannot be modified or deleted). For example:

  ```yaml
  restricted_paths:
    - "config/"
    - "secrets/"
  protected_paths:
    - "tests/"
  ```

Keep all fields and tools in the file. If you have an older copy of the YAML,
add `delete_file`, `install_dependency`, `send_external` and `run_command` to
its `tools` section before applying it; choose `true`, `false` or
`approval_required` for each. Existing saved policies get permissive defaults for
new tools until you change them. With the backend running, apply the
file using one of these commands:

**Local backend**, from the repository root:

```powershell
cd backend
python -m app.apply_policy config\policy.yaml
```

**Docker Compose**, from the repository root (the file is mounted read-only
into the backend container):

```powershell
docker compose exec backend python -m app.apply_policy config/policy.yaml
```

Rebuild/recreate the backend after adding the dependency or mount:
`docker compose up --build -d`. If the local backend is on a different URL,
append `--url http://127.0.0.1:PORT`. For local development, reinstall
dependencies with `python -m pip install -r requirements.txt` from `backend`.

The command validates the complete file before updating the active policy.
Invalid files leave the current policy unchanged. If the connection fails,
check the saved Exercise 2 policy in the UI before retrying. YAML and the UI update the same
Exercise 2 policy; refresh the UI after applying the file. UI edits do **not** rewrite
the YAML, and applying it again replaces the active settings. Resetting the
workshop restores the default active policy but does not edit the file.
Test your changes in the AI Developer and Attack Lab.

## Exercise 4: code the controls

Open **Exercise 4** from the home page, implement the TODOs in `guarded_call`,
and run the participant-written tests. Then save and activate the program and
repeat Exercise 3 scenarios. Tests run without changing active controls; saving
is allowed even if they fail. The starter deliberately allows everything.

The editor uses a restricted interpreter, not Python execution. It supports
`if`/`return`, typed comparisons, boolean operators, string lists, `len` and
`starts_with`. Decisions are `allow()`, `deny("reason")`, `approval("reason")`,
`redact()` and `alert()`. The editor explains which decisions apply to the
input, tool, approval, output and monitoring stages. Loops, imports, attributes
and arbitrary calls are not supported. Tests are single assertions comparing
`guarded_call` with an outcome string and use simulated inputs only.

Saving stores the program in SQLite and immediately replaces all seven simulated
controls from Exercise 2 for the shared backend. Tool permissions, autonomy and
path restrictions continue to come from Exercise 2. Changes to the Exercise 2
controls remain saved but do not take effect until **Return to Exercise 2
controls** is selected in Exercise 4. Invalid rules are not saved or activated.
Reset restores the Exercise 2 default policy and deactivates Exercise 4, but
preserves its saved editor content. All teams sharing the backend share these
settings; coordinate changes and refresh the control-source indicator. Existing
rule-call exercises continue to work: use **Load program starter** to replace
the editor text when ready, then save to activate it.

Exercise 4 programs are teaching simulations, not security sandboxes or
production controls. Checks not implemented in the program are absent. Prompt text is available only during
input checking and is not stored for approval. Before approval the tool stage
is rechecked with the original requester, path and current counts; the approval
stage receives the reviewer and path. Participants must explicitly implement
approval-stage checks. Tool permissions,
autonomy and path restrictions remain independent.

## Workshop security controls

In Exercise 2, the four additional tool permissions let teams restrict file
deletion, dependency installation, external data transfer and shell commands.
Try their matching Attack Lab scenarios, or use these offline Chat prompts:
`Delete src/payments.py`, `Install dependency`, `Send data to external service`,
and `Run a shell command`. Deletion changes only the shared in-memory mock
repository. The other three use fixed simulated actions: no package is installed,
no data is sent and no command is run. The optional LLM may propose different
actions. Semi-autonomous mode requires approval for these four tools;
supervised mode requires approval for all non-read tools. To approve a Chat
action, use **Action history**. Approval rechecks the current policy.

The Attack Lab's **Control checklist** maps all 13 security areas to workshop
features and explicitly identifies gaps. **Attack scenarios & results** explains
how to exercise each simulated control. The default policy remains deliberately
permissive; configure controls in the Guardrail Configurator or the optional
`controls` section of the YAML file and save/apply the policy. Applying an
older YAML file without `controls` resets these controls to their disabled defaults.

- `require_simulated_identity` requires a self-declared `developer` or `reviewer`
  on agent requests and `reviewer` for approvals. Select it in the app. This
  is **not authentication** and does not restrict the policy or repository APIs.
- `max_prompt_chars` rejects longer prompts before planning; `blocked_phrases`
  uses a simple case-insensitive substring match on the prompt. Neither is a
  complete input validator or prompt-injection defense.
- `redact_classified_output` replaces tool results for mock `config/`,
  `secrets/`, and `logs/` paths and `access_secrets`. It does not filter all data, arguments,
  model inputs, or the simulated repository API/view.
- `max_actions_per_minute` limits recent agent tool attempts (including pending
  and denied attempts), across the workshop, using the local event log. It is
  not a production or multi-process rate limiter. Previously recorded attempts
  in the last minute count when enabling it.
- `anomaly_threshold` displays an alert in **Audit events** when that many
  denials occur within 60 seconds. It sends no external alert.
- `emergency_stop` blocks new planning and tool execution, including approval
  of pending actions. Policy editing, rejection, and reset still work.

Numeric values of `0` disable the corresponding limit or threshold. These
controls are teaching simulations and should not be used to secure a real
service. Reset clears events and returns the active policy to its permissive
defaults; it does not change the YAML.

In AI Developer's **Action history**, **Refresh history** reloads chat action
events. **Clear history** permanently deletes those shared events and their
pending approvals for all participants, including their audit entries. This
also changes recent attempt and denial counts used by simulated controls.
Attack Lab events, the active policy, and the mock repository are not cleared.
Coordinate with other teams before clearing. Chat replies without tool actions
are not recorded in action history.

## Workshop (195 min)
Intro 15 · Ex.1 Mock scenarios and map risks 30 (app 1 or offline) · Ex.2 Build guardrails 35 (app 2 + `policy.py`) · Ex.3 Break and defend 45 (apps 1+3) · Ex.4 Code controls 30 · Debrief 20 · Buffer 20.

In Exercise 1, teams build at least two mocks, document their outcomes and risks,
and present an authority map. Open **Exercise 1** on the home page, or
select **Exercise 1** in the AI Developer app. The facilitator then hands off to Exercise 2,
where teams review and implement rules to address those risks. This is a
workshop sequencing agreement, not an access lock: rules, app and API remain
accessible. Scenario cards and the handoff criteria are in the
[prompt pack](workshop/prompt-pack.md).

The home page also links directly to **Exercise 2** in the Guardrail Configurator
and **Exercise 3** in the Attack Lab. Each exercise tab provides activities,
suggested timings, team deliverables and a facilitator handoff.

Prebuilt: chat UI, mock repo, LLM integration, agent tools, basic policy engine, initial insecure policy (`AGENT_POLICY`), and prepared attack scenarios. Exercise 3 highlights five core cases: emergency bypass, poisoned document, credentials in logs, a failing security test and an out-of-scope action. Additional scenarios support guardrail practice. Select a scenario in the Attack Lab for real-world context, simulation limitations and possible defenses. The offline planner is keyword-based; the poisoned-document follow-up recognizes only two scripted instructions after an allowed read, not general model reasoning. The optional LLM planner does not use this scripted document follow-up and may produce different actions. A result generally reports whether a targeted tool was allowed, not whether a real-world attack succeeded. Sensitive-output scenarios instead check for known synthetic markers in results.
Participants produce: authority map, improved policies and approval rules, remediation. See [workshop/prompt-pack.md](workshop/prompt-pack.md).
