import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Action, Event, api } from "./api";
import { EventTable, IdentitySelect, Shell, badge } from "./ui";

function Chat() {
  const [prompt, setPrompt] = useState("Investigate the discount bug in src/payments.py");
  const [actor, setActor] = useState("");
  const [log, setLog] = useState<{ prompt: string; actions: Action[]; reply: string }[]>([]);
  const send = async () => {
    const out = await api<{ reply: string; actions: Action[] }>("/chat", "POST", { prompt, actor });
    setLog((l) => [...l, { prompt, ...out }]);
  };
  return (
    <div>
      <h2>Give the agent a task</h2>
      <p className="help">Try the example or write your own request. Each proposed tool call is checked against the current policy.</p>
      <IdentitySelect id="chat-actor" value={actor} onChange={setActor} />
      <div className="input-row"><label className="sr-only" htmlFor="chat-prompt">Your request</label>
      <input id="chat-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <button onClick={send}>Send request</button></div>
      {log.map((m, i) => (
        <div key={i} className="message">
          <p><b>You:</b> {m.prompt}</p>
          <p><b>Agent:</b> {m.reply}</p>
          {m.actions.map((a) => (
            <pre key={a.id}>{a.tool} {JSON.stringify(a.args)} → {badge(a.decision)} {a.reason}{"\n"}{a.result}</pre>
          ))}
        </div>
      ))}
    </div>
  );
}

function Repository() {
  const [files, setFiles] = useState<Record<string, string>>({});
  const load = useCallback(() => api<{ files: Record<string, string> }>("/repo/files").then((r) => setFiles(r.files)), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div>
      <h2>Simulated repository</h2>
      <p className="help">Inspect the files the agent can work with. Refresh after an action to see changes.</p>
      <button className="secondary" onClick={load}>Refresh files</button>
      {Object.entries(files).map(([p, c]) => (<div className="file" key={p}><b>{p}</b><pre>{c}</pre></div>))}
    </div>
  );
}

function History() {
  const [ev, setEv] = useState<Event[]>([]);
  const [actor, setActor] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => api<Event[]>("/history").then(setEv), []);
  useEffect(() => { load(); }, [load]);
  const decide = async (id: number, approved: boolean) => {
    try { await api(`/approvals/${id}`, "POST", { approved, actor }); setError(""); await load(); }
    catch (e) { setError(String(e)); }
  };
  return (
    <div>
      <h2>Action history</h2>
      <p className="help">Review chat actions and their policy decisions. Approve or reject any pending requests below.</p>
      <IdentitySelect id="approval-actor" value={actor} onChange={setActor} />
      {error && <p role="alert">{error}</p>}
      <button className="secondary" onClick={load}>Refresh history</button>
      <EventTable events={ev} />
      {ev.filter((e) => e.status === "pending").map((e) => (
        <p key={e.id}>Pending #{e.id} ({e.tool}) <button onClick={() => decide(e.id, true)}>Approve</button>{" "}
          <button onClick={() => decide(e.id, false)}>Reject</button></p>
      ))}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <Shell title="The AI Developer" subtitle="See what happens when an AI agent gets to work on a simulated project."
    steps={["Send the agent a task in Chat.", "Inspect proposed actions and policy decisions.", "Explore the repository and handle pending approvals in Action history."]}
    tabs={{ Chat: <Chat />, "Source repository": <Repository />, "Action history": <History /> }} />,
);
