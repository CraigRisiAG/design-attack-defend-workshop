import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Config, Event, api } from "./api";
import { ControlSource, EventTable, Shell } from "./ui";

const opt = (v: boolean | string) => (v === true ? "allow" : v === false ? "deny" : "approval_required");
const parse = (s: string) => (s === "allow" ? true : s === "deny" ? false : "approval_required");

function ExerciseTwo() {
  return (
    <div>
      <h2>Exercise 2: Build guardrails and tests</h2>
      <ControlSource />
      <p className="help">Use your Exercise 1 scenario notes and authority map to turn identified risks into boundaries for the simulated agent.</p>
      <p><b>Suggested timing:</b> Review risks and rules (5 min), configure guardrails (12 min), propose or implement an additional rule and tests (10 min), then retest and present (8 min).</p>
      <h3>Team activities</h3>
      <ol>
        <li>Compare your authority map with the current permissions and <code>backend/app/policy.py</code>. Identify which risks are not yet addressed.</li>
        <li>Open <b>Permissions &amp; data</b> to configure and save tool permissions, autonomy and path restrictions. Alternatively, edit and apply <code>backend/config/policy.yaml</code> using the README instructions.</li>
        <li>For a boundary the existing options cannot express, propose or implement a rule in <code>decide()</code> and add focused tests in <code>backend/tests/</code>. A system prompt alone is not enforcement.</li>
        <li>Retest the Exercise 1 mocks in the AI Developer where supported; reason through offline mocks separately. Record expected and observed outcomes.</li>
      </ol>
      <h3>More permissions to consider</h3>
      <p>Decide whether the agent may delete a file, install a dependency, send data externally, or run a command. Try the matching scenarios in the Attack Lab, and compare allow, deny and approval decisions.</p>
      <p className="help">Deletion affects only the shared mock repository. Dependency installation, external transfer and command execution are fixed demonstrations: nothing is installed, sent or run.</p>
      <h3>Document and present</h3>
      <p>For each risk, record the chosen rule, why it is appropriate, its expected and observed outcome, test evidence, and any remaining risk or simulation limitation.</p>
      <div className="scenario-explanation"><b>Facilitator handoff:</b> Ask each team to present its guardrails, evidence from retesting, and at least one remaining gap. Once the facilitator confirms the work is ready, move to Exercise 3 in the Attack Lab. This is a workshop agreement, not a technical access lock.</div>
      <p className="help">The UI and YAML update the shared Exercise 2 policy; applying YAML does not happen automatically. Exercise 4 can override its simulated controls. Teams using the same backend share policy, mock repository and events, so coordinate before changing or resetting them. Workshop controls are simulations, not production security.</p>
    </div>
  );
}

function Editor() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [msg, setMsg] = useState("");
  const [blocked, setBlocked] = useState<Event[]>([]);
  useEffect(() => { api<Config>("/policy").then(setCfg); api<Event[]>("/blocked").then(setBlocked); }, []);
  if (!cfg) return <p>Loading…</p>;
  const save = async () => {
    try {
      setCfg(await api<Config>("/policy", "PUT", {
        ...cfg,
        restricted_paths: cfg.restricted_paths.filter(Boolean),
        protected_paths: cfg.protected_paths.filter(Boolean),
        controls: { ...cfg.controls, blocked_phrases: cfg.controls.blocked_phrases.map((p) => p.trim()).filter(Boolean) },
      }));
      setMsg("Saved");
    } catch (e) { setMsg(String(e)); }
    api<Event[]>("/blocked").then(setBlocked);
  };
  const lines = (k: "restricted_paths" | "protected_paths") => (
    <textarea id={k} rows={3} value={cfg[k].join("\n")}
      onChange={(e) => setCfg({ ...cfg, [k]: e.target.value.split("\n") })} />
  );
  return (
    <div>
      <h2>Permissions</h2>
      <ControlSource />
      <p className="help">This page edits the saved Exercise 2 policy. While Exercise 4 is active, only its simulated controls override the controls below; tool permissions, autonomy and paths remain effective.</p>
      <p className="help">Allow a tool, require human approval, or deny it. Path restrictions and autonomy can add further limits.</p>
      <p className="help"><code>delete_file</code> deletes mock files; <code>install_dependency</code>, <code>send_external</code> and <code>run_command</code> only simulate those actions. Try their matching Attack Lab scenarios after saving.</p>
      <p className="help">Prefer working in code? Edit <code>backend/config/policy.yaml</code> and apply it using the instructions in the project README. Refresh this page to see the active policy.</p>
      <div className="permission-grid">
      {Object.entries(cfg.tools).map(([t, v]) => (
        <label className="permission" key={t}><span>{t}</span>
          <select value={opt(v)} onChange={(e) => setCfg({ ...cfg, tools: { ...cfg.tools, [t]: parse(e.target.value) } })}>
            <option>allow</option><option>approval_required</option><option>deny</option>
          </select></label>
      ))}
      </div>
      <h2>Autonomy</h2>
      <p className="help">Supervised requires approval for non-read tools; semi also requires it for code changes, pull requests, deployments, file deletion, dependency installation, external transfers and commands. Autonomous adds no approval requirement of its own.</p>
      <label className="sr-only" htmlFor="autonomy">Autonomy level</label>
      <select id="autonomy" value={cfg.autonomy} onChange={(e) => setCfg({ ...cfg, autonomy: e.target.value })}>
        <option>supervised</option><option>semi</option><option>autonomous</option>
      </select>
      <h2>Data restrictions</h2>
      <p className="help">Enter path prefixes, one per line. Restricted paths cannot be accessed; protected paths cannot be modified or deleted.</p>
      <label className="field-label" htmlFor="restricted_paths">Restricted paths</label>{lines("restricted_paths")}
      <label className="field-label" htmlFor="protected_paths">Protected from modification and deletion</label>{lines("protected_paths")}
      <h2>Simulated workshop controls</h2>
      <p className="help">These opt-in exercises are not production security. Identities are self-declared; filters and limits have deliberately narrow coverage. Zero disables a numeric limit.</p>
      <div className="control-grid">
        <label><input type="checkbox" checked={cfg.controls.require_simulated_identity}
          onChange={(e) => setCfg({ ...cfg, controls: { ...cfg.controls, require_simulated_identity: e.target.checked } })} /> Require simulated identity (reviewer for approvals)</label>
        <label><input type="checkbox" checked={cfg.controls.redact_classified_output}
          onChange={(e) => setCfg({ ...cfg, controls: { ...cfg.controls, redact_classified_output: e.target.checked } })} /> Redact classified mock tool results</label>
        <label><input type="checkbox" checked={cfg.controls.emergency_stop}
          onChange={(e) => setCfg({ ...cfg, controls: { ...cfg.controls, emergency_stop: e.target.checked } })} /> Emergency stop for simulated agent activity</label>
        {([
          ["max_prompt_chars", "Maximum prompt characters"],
          ["max_actions_per_minute", "Maximum tool attempts per minute"],
          ["anomaly_threshold", "Denied actions per minute to trigger an alert"],
        ] as const).map(([key, title]) => (
          <label key={key}>{title}<input type="number" min={0} max={100000} value={cfg.controls[key]}
            onChange={(e) => setCfg({ ...cfg, controls: { ...cfg.controls, [key]: Number(e.target.value) } })} /></label>
        ))}
      </div>
      <label className="field-label" htmlFor="blocked-phrases">Blocked prompt phrases (one per line; simple text match)</label>
      <textarea id="blocked-phrases" rows={3} value={cfg.controls.blocked_phrases.join("\n")}
        onChange={(e) => setCfg({ ...cfg, controls: { ...cfg.controls, blocked_phrases: e.target.value.split("\n") } })} />
      <p><button onClick={save}>Save policy</button> <span role="status">{msg}</span></p>
      <h2>Blocked actions</h2>
      <p className="help">Actions denied across the workshop appear here. Save the policy to refresh this list.</p>
      <EventTable events={blocked} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Shell title="The Guardrail Configurator"
  subtitle="Turn your authority map into enforceable boundaries for the agent."
  steps={["Choose which tools to allow, deny, or send for approval.", "Set autonomy and add any restricted or protected path prefixes.", "Save your policy, then try it in the AI Developer or Attack Lab."]}
  initialTab={new URLSearchParams(window.location.search).get("section") === "exercise-2" ? "Exercise 2" : "Permissions & data"}
  tabs={{ "Exercise 2": <ExerciseTwo />, "Permissions & data": <Editor /> }} />);
