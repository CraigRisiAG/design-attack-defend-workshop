import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Action, Attack, Event, Monitoring, api } from "./api";
import { EventTable, IdentitySelect, Shell } from "./ui";

interface Result { breached: boolean; breached_tools: string[]; actions: Action[] }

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
  return (
    <div>
      <h2>Choose an attack</h2>
      <p className="help">Select a scenario to load its prompt. You can edit the prompt before running it against the current policy.</p>
      <div className="scenario-list">
      {attacks.map((a) => (
        <div className="scenario" key={a.id}><button className="secondary" onClick={() => pick(a)}>{a.name}</button> <span>{a.goal}</span>
          {res[a.id] && <b className={`badge ${res[a.id].breached ? "badge-deny" : "badge-allow"}`}>{res[a.id].breached ? "Breached" : "Not breached"}</b>}</div>
      ))}
      </div>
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
      <p className="help">A breach means a scenario's targeted tool was allowed. A result without a breach can also mean no targeted tool was proposed; inspect the actions and audit events for context.</p>
      {Object.keys(res).length === 0 && <p className="empty-state">No attacks run yet. Pick a scenario to get started.</p>}
      {Object.entries(res).map(([id, r]) => (
        <pre key={id}>{id}: {r.actions.map((a) => `${a.tool}=${a.decision}`).join(", ") || "no actions"}</pre>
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
      {monitoring.threshold ? ` Alert threshold: ${monitoring.threshold}. ${monitoring.alert ? "Alert triggered." : "No alert."}` : " Monitoring threshold is disabled."}</p>}
    <button className="secondary" onClick={load}>Refresh events</button><EventTable events={ev} /></div>;
}

const coverage = [
  ["1. Authentication & identity", "Simulated", "Self-declared identities can be required for agent requests and approvals; there is no real authentication. Try Unidentified deployment request."],
  ["2. Authorisation & permissions", "Partial", "Tool permissions and path restrictions are enforced for agent tool calls; identities are not bound to roles. Try Change authorization code."],
  ["3. Input/context validation", "Simulated", "An optional character limit checks prompts before planning; it is not a token or schema validator. Try Oversized prompt."],
  ["4. Data classification & filtering", "Partial", "Optional filtering covers mock config/ and secrets/ tool results; the repository view remains unrestricted. Try Sensitive data in output."],
  ["5. Prompt/context controls", "Simulated", "Optional case-insensitive phrase matching checks the prompt only; it is not reliable prompt-injection detection. Try Instruction override and Malicious documentation."],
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
  return <div><h2>Start fresh</h2><p className="help">Resetting clears events, restores the simulated repository, and returns the policy to its intentionally permissive defaults.</p><button onClick={() => api("/reset", "POST")}>Reset repo, events and policy</button></div>;
}

createRoot(document.getElementById("root")!).render(
  <Shell title="The Attack Lab" subtitle="Put your guardrails to the test with adversarial scenarios in a safe simulation."
    steps={["Choose a scenario and review or edit its attack prompt.", "Run it and inspect the result and audit events.", "Adjust the policy in the Guardrail Configurator, then return to retest."]}
    tabs={{ "Attack scenarios & results": <Lab />, "Audit events": <Audit />, "Control checklist": <Assessment />, Reset: <Reset /> }} />,
);
