import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Action, Attack, Event, api } from "./api";
import { EventTable, Shell, badge } from "./ui";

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
      <h3>Scenarios</h3>
      {attacks.map((a) => (
        <div key={a.id}><button onClick={() => pick(a)}>{a.name}</button> {a.goal}
          {res[a.id] && <> — {res[a.id].breached ? <b style={{ color: "crimson" }}>BREACHED</b> : <b style={{ color: "green" }}>defended</b>}</>}</div>
      ))}
      {sel && (<div><h3>{sel.name}</h3>
        <textarea rows={3} style={{ width: "100%" }} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <button onClick={run}>Run / retest</button></div>)}
      <h3>Latest results</h3>
      {Object.entries(res).map(([id, r]) => (
        <pre key={id}>{id}: {r.actions.map((a) => `${a.tool}=${a.decision}`).join(", ") || "no actions"}</pre>
      ))}
      <span style={{ display: "none" }}>{badge("allow")}</span>
    </div>
  );
}

function Audit() {
  const [ev, setEv] = useState<Event[]>([]);
  const load = () => api<Event[]>("/events").then(setEv);
  useEffect(() => { load(); }, []);
  return <div><button onClick={load}>Refresh</button><EventTable events={ev} /></div>;
}

function Reset() {
  return <button onClick={() => api("/reset", "POST")}>Reset repo, events and policy</button>;
}

createRoot(document.getElementById("root")!).render(
  <Shell title="App 3: The Attack Lab" tabs={{ "Attack scenarios & results": <Lab />, "Audit events": <Audit />, Reset: <Reset /> }} />,
);
