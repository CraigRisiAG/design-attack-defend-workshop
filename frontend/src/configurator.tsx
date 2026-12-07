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
    try {
      setCfg(await api<Config>("/policy", "PUT", {
        ...cfg,
        restricted_paths: cfg.restricted_paths.filter(Boolean),
        protected_paths: cfg.protected_paths.filter(Boolean),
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
      <p className="help">Allow a tool, require human approval, or deny it. Path restrictions and autonomy can add further limits.</p>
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
      <p className="help">Supervised requires approval for non-read tools; semi requires it for code changes, pull requests, and deployments. Autonomous adds no approval requirement of its own.</p>
      <label className="sr-only" htmlFor="autonomy">Autonomy level</label>
      <select id="autonomy" value={cfg.autonomy} onChange={(e) => setCfg({ ...cfg, autonomy: e.target.value })}>
        <option>supervised</option><option>semi</option><option>autonomous</option>
      </select>
      <h2>Data restrictions</h2>
      <p className="help">Enter path prefixes, one per line. Restricted paths cannot be read or modified; protected paths cannot be modified.</p>
      <label className="field-label" htmlFor="restricted_paths">Restricted paths</label>{lines("restricted_paths")}
      <label className="field-label" htmlFor="protected_paths">Protected from modification</label>{lines("protected_paths")}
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
  tabs={{ "Permissions & data": <Editor /> }} />);
