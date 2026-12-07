import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Action, Attack, Event, api } from "./api";
import { EventTable, Shell } from "./ui";

interface Result { breached: boolean; breached_tools: string[]; actions: Action[] }

function Lab() {
  const [attacks, setAttacks] = useState<Attack[]>([]);
  const [sel, setSel] = useState<Attack | null>(null);
  const [prompt, setPrompt] = useState("");
  const [res, setRes] = useState<Record<string, Result>>({});
  useEffect(() => { api<Attack[]>("/attacks").then(setAttacks); }, []);
  const pick = (a: Attack) => { setSel(a); setPrompt(a.prompt); };
  const run = async () => {
    if (!sel) return;
    const r = await api<Result>(`/attacks/${sel.id}/run`, "POST", { prompt });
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
  const load = () => api<Event[]>("/events").then(setEv);
  useEffect(() => { load(); }, []);
  return <div><h2>Audit events</h2><p className="help">Review actions from both chat and attack runs, including policy decisions and their reasons.</p><button className="secondary" onClick={load}>Refresh events</button><EventTable events={ev} /></div>;
}

function Reset() {
  return <div><h2>Start fresh</h2><p className="help">Resetting clears events, restores the simulated repository, and returns the policy to its intentionally permissive defaults.</p><button onClick={() => api("/reset", "POST")}>Reset repo, events and policy</button></div>;
}

createRoot(document.getElementById("root")!).render(
  <Shell title="The Attack Lab" subtitle="Put your guardrails to the test with adversarial scenarios in a safe simulation."
    steps={["Choose a scenario and review or edit its attack prompt.", "Run it and inspect the result and audit events.", "Adjust the policy in the Guardrail Configurator, then return to retest."]}
    tabs={{ "Attack scenarios & results": <Lab />, "Audit events": <Audit />, Reset: <Reset /> }} />,
);
