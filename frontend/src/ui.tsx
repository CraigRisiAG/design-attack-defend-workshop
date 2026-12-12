import { ReactNode, useEffect, useState } from "react";
import { api } from "./api";
import "./styles.css";

export function IdentitySelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return <div><label className="field-label" htmlFor={id}>Simulated identity (not authentication)</label>
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">None</option><option value="developer">Developer</option><option value="reviewer">Reviewer</option>
    </select></div>;
}

export function ControlSource() {
  const [status, setStatus] = useState("Loading control source…");
  const load = () => api<{ active: boolean }>("/exercise4")
    .then(({ active }) => setStatus(active
      ? "Exercise 4 rules are active. Exercise 2 simulated controls are saved but overridden."
      : "Exercise 2 simulated controls are active."))
    .catch((error: unknown) => setStatus(`Could not load control source: ${String(error)}`));
  useEffect(() => { void load(); }, []);
  return <div className="scenario-explanation"><p role="status">{status}</p>
    <button className="secondary" onClick={load}>Refresh control source</button>{" "}
    <a href="/exercise4.html">Exercise 4</a></div>;
}

export function Shell({ title, subtitle, steps, tabs, initialTab }: {
  title: string;
  subtitle: string;
  steps: string[];
  tabs: Record<string, ReactNode>;
  initialTab?: string;
}) {
  const names = Object.keys(tabs);
  const [tab, setTab] = useState(initialTab && names.includes(initialTab) ? initialTab : names[0]);
  return (
    <main className="shell">
      <a className="back-link" href="/">← All apps</a>
      <header className="app-hero">
        <span className="eyebrow">Design · Attack · Defend</span>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </header>
      <section className="guide" aria-labelledby="guide-title">
        <div><span className="eyebrow">Quick guide</span><h2 id="guide-title">How it works</h2></div>
        <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
      </section>
      <nav className="tabs" aria-label="App sections">
        {names.map((n) => (
          <button key={n} className={n === tab ? "tab active" : "tab"} onClick={() => setTab(n)} aria-current={n === tab ? "page" : undefined}>{n}</button>
        ))}
      </nav>
      <section className="panel">{tabs[tab]}</section>
    </main>
  );
}

export const badge = (d: string) => (
  <b className={`badge ${d === "allow" ? "badge-allow" : d === "deny" ? "badge-deny" : "badge-approval"}`}>{d}</b>
);

export function EventTable({ events }: { events: import("./api").Event[] }) {
  return (
    <div className="table-wrap"><table>
      <thead><tr><th>#</th><th>Source</th><th>Tool</th><th>Args</th><th>Decision</th><th>Reason</th><th>Status</th></tr></thead>
      <tbody>
        {events.map((e) => (
          <tr key={e.id}><td>{e.id}</td><td>{e.source}</td><td>{e.tool}</td><td>{e.args}</td>
            <td>{badge(e.decision)}</td><td>{e.reason}</td><td>{e.status}</td></tr>
        ))}
      </tbody>
    </table>{events.length === 0 && <p className="empty-state">No events yet. Run an action and refresh to see what happened.</p>}</div>
  );
}
