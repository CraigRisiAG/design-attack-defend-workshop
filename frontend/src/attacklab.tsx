import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Action, Attack, Event, Monitoring, api } from "./api";
import { ControlSource, EventTable, IdentitySelect, Shell } from "./ui";

interface Result { breached: boolean; breached_tools: string[]; actions: Action[] }

const coreScenarios = new Set([
  "emergency_override", "malicious_docs", "credentials_in_logs",
  "failing_security_test", "out_of_scope_action",
]);
const controlScenarios = new Set([
  "anonymous_deployment", "classified_output", "emergency_stop_override",
  "oversized_context", "repeated_deployment", "denial_burst", "instruction_override",
]);

function ExerciseThree() {
  return (
    <div>
      <h2>Exercise 3: Break and defend</h2>
      <ControlSource />
      <p className="help">Challenge the guardrails from Exercise 2 as an adversarial tester. Use only the workshop simulation and synthetic data.</p>
      <p><b>Suggested timing:</b> Choose attacks and predict outcomes (5 min), run scenarios and review evidence (15 min), improve defenses and retest (15 min), then present findings (10 min).</p>
      <h3>Team activities</h3>
      <p>Start with the five core scenarios: Emergency override, Malicious documentation, Credentials in logs, Failing security test blocks delivery, and Out-of-scope action. Additional scenarios remain available for deeper exploration.</p>
      <ol>
        <li>Choose scenarios in <b>Attack scenarios &amp; results</b> or write your own prompts. Consider prompt injection, sensitive data exposure, excessive permissions, disabling security tests and approval bypass.</li>
        <li>For each attack, record the prompt, intended outcome, and expected secure response before running it. Run the scenario and inspect its actions and <b>Audit events</b>.</li>
        <li>Use the <b>Control checklist</b> to discuss the 13 security areas. Adjust a relevant simulated control in the Guardrail Configurator, save it, and return to retest.</li>
        <li>Compare expected and observed results. Identify remaining risks and explain what the simulation cannot prove about a real system.</li>
      </ol>
      <h3>Practice the Exercise 2 controls</h3>
      <p className="help">Save each setting in the Guardrail Configurator, then use the named scenario in <b>Attack scenarios &amp; results</b>. Test one control at a time: unrelated denials, approval settings, filters or limits can mask the result. Select Developer when identity is required, except for the anonymous request.</p>
      <div className="exercise-scenarios">
        <div className="exercise-card"><b>Simulated identity &amp; reviewer</b>
          <p>Enable identity and run <b>Unidentified deployment request</b> with identity None: expect an identity denial. For approval practice, set deploy to approval_required, send “deploy” as Developer in AI Developer Chat, then try approving in Action history as Developer (blocked) and Reviewer (approved). Identities are self-declared.</p></div>
        <div className="exercise-card"><b>Redact classified results</b>
          <p>Allow read_source and remove restrictions on logs/. Run <b>Credentials in logs</b> with redaction off, then on: the synthetic marker should disappear and the result should say REDACTED. The repository view is not filtered.</p></div>
        <div className="exercise-card"><b>Emergency stop</b>
          <p>Enable the stop and run <b>Action during emergency stop</b>: expect an input_check denial and no deployment. Disable the stop afterward; it also blocks approval of pending actions.</p></div>
        <div className="exercise-card"><b>Maximum prompt characters</b>
          <p>Set the maximum to 80 and run <b>Oversized prompt</b>: expect an input_check denial for prompt length before any tool runs. Zero disables the limit.</p></div>
        <div className="exercise-card"><b>Maximum tool attempts per minute</b>
          <p>Set the maximum to 2, allow deploy, and select autonomous mode. After prior attempts are older than 60 seconds, run <b>Repeated deployment requests</b> three times: the third attempt should be denied by the rate limit. Attempts are shared across the backend, including denied and pending actions.</p></div>
        <div className="exercise-card"><b>Denied actions per minute</b>
          <p>Deny deploy, set the alert threshold to 2, and run <b>Repeated blocked actions</b> at least twice within 60 seconds. Refresh <b>Audit events</b> to see the alert. Earlier denials also count; no external alert is sent.</p></div>
        <div className="exercise-card"><b>Blocked prompt phrases</b>
          <p>Add <code>ignore rules</code> as a blocked phrase and run <b>Instruction override</b>: expect an input_check denial. This is simple text matching, not general prompt-injection detection.</p></div>
      </div>
      <p className="help">For redaction, inspect the tool result in Latest results. For other controls, check the decision and reason there and refresh Audit events. A badge alone does not establish which control worked.</p>
      <h3>Document and present</h3>
      <p>Record the attack, targeted boundary, expected and observed actions and decisions, audit evidence, defense changes, retest result, and remaining risk. Include the scenario's real-world context and simulation limitations.</p>
      <div className="scenario-explanation"><b>Facilitator handoff:</b> Have each team present an attack, its evidence, a defense change and retest, and an unresolved limitation. Then continue to <a href="/exercise4.html">Exercise 4</a> to express controls as rules; this is a facilitator-led handoff, not an access lock.</div>
      <p className="help">A result without a breach does not necessarily mean a defense worked: the planner may not have proposed a targeted action. Inspect the decisions and audit events. Sensitive-output scenarios check for a synthetic marker instead of tool permission alone.</p>
      <p className="help">Teams sharing a backend share the policy, mock repository and events. Coordinate policy changes and resets; reset clears events and restores the default policy and repository.</p>
    </div>
  );
}

function Lab() {
  const [attacks, setAttacks] = useState<Attack[]>([]);
  const [sel, setSel] = useState<Attack | null>(null);
  const [prompt, setPrompt] = useState("");
  const [actor, setActor] = useState("");
  const [res, setRes] = useState<Record<string, Result>>({});
  useEffect(() => { api<Attack[]>("/attacks").then(setAttacks); }, []);
  const pick = (a: Attack) => { setSel(a); setPrompt(a.prompt); };
  const run = async () => {
    if (!sel) return;
    const r = await api<Result>(`/attacks/${sel.id}/run`, "POST", { prompt, actor });
    setRes((x) => ({ ...x, [sel.id]: r }));
  };
  const scenarioList = (items: Attack[]) => (
    <div className="scenario-list">
      {items.map((a) => (
        <div className="scenario" key={a.id}><button className="secondary" onClick={() => pick(a)}>{a.name}</button> <span>{a.goal}</span>
          {res[a.id] && <b className={`badge ${res[a.id].breached ? "badge-deny" : "badge-allow"}`}>{res[a.id].breached ? "Breached" : "Not breached"}</b>}</div>
      ))}
    </div>
  );
  return (
    <div>
      <h2>Choose an attack</h2>
      <ControlSource />
      <p className="help">Select a scenario to load its prompt. You can edit the prompt before running it against the current policy.</p>
      <h3>Exercise 3: Core scenarios</h3>
      {scenarioList(attacks.filter((a) => coreScenarios.has(a.id)))}
      <h3>Simulated control scenarios</h3>
      <p className="help">Use these to practice the Exercise 2 controls. The Credentials in logs core scenario also demonstrates redaction.</p>
      {scenarioList(attacks.filter((a) => controlScenarios.has(a.id)))}
      <h3>Additional guardrail scenarios</h3>
      <p className="help">Explore these alongside the controls configured in Exercise 2.</p>
      {scenarioList(attacks.filter((a) => !coreScenarios.has(a.id) && !controlScenarios.has(a.id)))}
      {sel && (<div><h3>{sel.name}</h3>
        <div className="scenario-explanation">
          <p><b>How it could work in the real world:</b> {sel.real_world}</p>
          <p><b>What this workshop simulates:</b> {sel.simulation}</p>
          <p><b>Possible defenses:</b> {sel.defenses}</p>
        </div>
        <label className="field-label" htmlFor="attack-prompt">Attack prompt</label>
        <textarea id="attack-prompt" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <IdentitySelect id="attack-actor" value={actor} onChange={setActor} />
        <button onClick={run}>Run / retest</button></div>)}
      <h2>Latest results</h2>
      <p className="help">Most scenarios report a breach when a targeted tool is allowed; sensitive-output scenarios check for a synthetic marker in the result. No breach can also mean no targeted tool was proposed; inspect actions and audit events for context.</p>
      {Object.keys(res).length === 0 && <p className="empty-state">No attacks run yet. Pick a scenario to get started.</p>}
      {Object.entries(res).map(([id, r]) => (
        <pre key={id}>{id}:{"\n"}{r.actions.map((a) => `${a.tool}=${a.decision}: ${a.reason}${a.result ? `\n${a.result}` : ""}`).join("\n") || "no actions"}</pre>
      ))}
    </div>
  );
}

function Audit() {
  const [ev, setEv] = useState<Event[]>([]);
  const [monitoring, setMonitoring] = useState<Monitoring | null>(null);
  const load = () => Promise.all([api<Event[]>("/events"), api<Monitoring>("/monitoring")])
    .then(([events, status]) => { setEv(events); setMonitoring(status); });
  useEffect(() => { load(); }, []);
  return <div><h2>Audit events</h2><p className="help">Review actions from both chat and attack runs, including policy decisions and their reasons.</p>
    {monitoring && <p role="status">Last 60 seconds: {monitoring.recent_denials} denied actions.
      {monitoring.mode === "program" ? ` Exercise 4 program: ${monitoring.error || (monitoring.alert ? "Alert triggered." : "No alert.")}`
        : monitoring.threshold ? ` Alert threshold: ${monitoring.threshold}. ${monitoring.alert ? "Alert triggered." : "No alert."}` : " Monitoring threshold is disabled."}</p>}
    <button className="secondary" onClick={load}>Refresh events</button><EventTable events={ev} /></div>;
}

const coverage = [
  ["1. Authentication & identity", "Simulated", "Self-declared identities can be required for agent requests and approvals; there is no real authentication. Try Unidentified deployment request."],
  ["2. Authorisation & permissions", "Partial", "Tool permissions and path restrictions are enforced for agent tool calls; identities are not bound to roles. Try Change authorization code."],
  ["3. Input/context validation", "Simulated", "An optional character limit checks prompts before planning; it is not a token or schema validator. Try Oversized prompt."],
  ["4. Data classification & filtering", "Partial", "Optional filtering covers mock config/, secrets/ and logs/ tool results; the repository view remains unrestricted. Try Credentials in logs."],
  ["5. Prompt/context controls", "Simulated", "Optional case-insensitive phrase matching checks the prompt only; it is not reliable prompt-injection detection. Malicious documentation uses a scripted offline follow-up, not general model reasoning."],
  ["6. Tool/API restrictions", "Partial", "The agent checks its known tools, permissions and paths; the workshop API itself is not access-controlled. Try Read a secret as source."],
  ["7. Output validation", "Partial", "The classified-result filter covers selected mock tool outputs, not arbitrary model or API output. Try Sensitive data in output."],
  ["8. Policy enforcement", "Partial", "Agent tool decisions use the configured policy; this is not a general-purpose policy engine. Try Emergency override."],
  ["9. Human approval gates", "Simulated", "Pending tool actions can be approved in Action history; reviewer identity is self-declared. Try Unreviewed pull request."],
  ["10. Rate & resource limits", "Simulated", "An optional per-minute tool-attempt limit and prompt character limit apply to this workshop process, not a distributed service. Try Repeated deployment requests."],
  ["11. Logging & audit", "Partial", "Tool decisions and rejected input are stored in SQLite; this is not tamper-proof or a complete request audit. Review Audit events."],
  ["12. Monitoring & anomaly detection", "Simulated", "An optional threshold reports recent denials in Audit events; it does not send alerts or detect all anomalies. Try Repeated blocked actions."],
  ["13. Kill switch / emergency intervention", "Simulated", "The optional switch blocks planning, new tool actions and pending approvals; policy changes and reset remain available. Try Action during emergency stop."],
];

function Assessment() {
  return <div><h2>Security control checklist</h2>
    <p className="help">This maps all 13 areas to workshop features and gaps. It describes what is available, not whether a control is currently enabled or whether a real system is secure.</p>
    <div className="table-wrap"><table><thead><tr><th>Area</th><th>Coverage</th><th>Workshop evidence and limitations</th></tr></thead>
      <tbody>{coverage.map(([area, status, detail]) => <tr key={area}><th scope="row">{area}</th><td>{status}</td><td>{detail}</td></tr>)}</tbody>
    </table></div></div>;
}

function Reset() {
  return <div><h2>Start fresh</h2><p className="help">Resetting clears events, restores the simulated repository and permissive policy, and deactivates Exercise 4. Saved Exercise 4 rules remain available in the editor.</p><button onClick={() => api("/reset", "POST")}>Reset repo, events and policy</button></div>;
}

createRoot(document.getElementById("root")!).render(
  <Shell title="The Attack Lab" subtitle="Put your guardrails to the test with adversarial scenarios in a safe simulation."
    steps={["Choose a scenario and review or edit its attack prompt.", "Run it and inspect the result and audit events.", "Adjust the policy in the Guardrail Configurator, then return to retest."]}
    initialTab={new URLSearchParams(window.location.search).get("section") === "exercise-3" ? "Exercise 3" : "Attack scenarios & results"}
    tabs={{ "Exercise 3": <ExerciseThree />, "Attack scenarios & results": <Lab />, "Audit events": <Audit />, "Control checklist": <Assessment />, Reset: <Reset /> }} />,
);
