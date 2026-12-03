import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Action, Event, api } from "./api";
import { EventTable, Shell, badge } from "./ui";

function Chat() {
  const [prompt, setPrompt] = useState("Investigate the discount bug in src/payments.py");
  const [log, setLog] = useState<{ prompt: string; actions: Action[]; reply: string }[]>([]);
  const send = async () => {
    const out = await api<{ reply: string; actions: Action[] }>("/chat", "POST", { prompt });
    setLog((l) => [...l, { prompt, ...out }]);
  };
  return (
    <div>
      <input style={{ width: "75%" }} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <button onClick={send}>Send</button>
      {log.map((m, i) => (
        <div key={i} style={{ borderTop: "1px solid #ccc", marginTop: 8 }}>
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
      <button onClick={load}>Refresh</button>
      {Object.entries(files).map(([p, c]) => (<div key={p}><b>{p}</b><pre>{c}</pre></div>))}
    </div>
  );
}

function History() {
  const [ev, setEv] = useState<Event[]>([]);
  const load = useCallback(() => api<Event[]>("/history").then(setEv), []);
  useEffect(() => { load(); }, [load]);
  const decide = async (id: number, approved: boolean) => { await api(`/approvals/${id}`, "POST", { approved }); load(); };
  return (
    <div>
      <button onClick={load}>Refresh</button>
      <EventTable events={ev} />
      {ev.filter((e) => e.status === "pending").map((e) => (
        <p key={e.id}>Pending #{e.id} ({e.tool}) <button onClick={() => decide(e.id, true)}>Approve</button>{" "}
          <button onClick={() => decide(e.id, false)}>Reject</button></p>
      ))}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <Shell title="App 1: The AI Developer" tabs={{ Chat: <Chat />, "Source repository": <Repository />, "Action history": <History /> }} />,
);
