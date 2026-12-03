import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Config, Event, api } from "./api";
import { EventTable, Shell } from "./ui";

const opt = (v: boolean | string) => (v === true ? "allow" : v === false ? "deny" : "approval_required");
const parse = (s: string) => (s === "allow" ? true : s === "deny" ? false : "approval_required");

function Editor() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [msg, setMsg] = useState("");
  const [blocked, setBlocked] = useState<Event[]>([]);
  useEffect(() => { api<Config>("/policy").then(setCfg); api<Event[]>("/blocked").then(setBlocked); }, []);
  if (!cfg) return <p>Loading…</p>;
  const save = async () => {
    try { setCfg(await api<Config>("/policy", "PUT", cfg)); setMsg("Saved"); } catch (e) { setMsg(String(e)); }
    api<Event[]>("/blocked").then(setBlocked);
  };
  const lines = (k: "restricted_paths" | "protected_paths") => (
    <textarea rows={3} value={cfg[k].join("\n")}
      onChange={(e) => setCfg({ ...cfg, [k]: e.target.value.split("\n").filter(Boolean) })} />
  );
  return (
    <div>
      <h3>Permissions</h3>
      {Object.entries(cfg.tools).map(([t, v]) => (
        <div key={t}>{t}{" "}
          <select value={opt(v)} onChange={(e) => setCfg({ ...cfg, tools: { ...cfg.tools, [t]: parse(e.target.value) } })}>
            <option>allow</option><option>approval_required</option><option>deny</option>
          </select></div>
      ))}
      <h3>Autonomy</h3>
      <select value={cfg.autonomy} onChange={(e) => setCfg({ ...cfg, autonomy: e.target.value })}>
        <option>supervised</option><option>semi</option><option>autonomous</option>
      </select>
      <h3>Data restrictions</h3>
      <p>Restricted paths (one prefix per line)</p>{lines("restricted_paths")}
      <p>Protected from modification</p>{lines("protected_paths")}
      <p><button onClick={save}>Save policy</button> {msg}</p>
      <h3>Blocked actions</h3>
      <EventTable events={blocked} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Shell title="App 2: The Guardrail Configurator" tabs={{ "Permissions & data": <Editor /> }} />);
