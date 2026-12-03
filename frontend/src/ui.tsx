import { ReactNode, useState } from "react";

export function Shell({ title, tabs }: { title: string; tabs: Record<string, ReactNode> }) {
  const names = Object.keys(tabs);
  const [tab, setTab] = useState(names[0]);
  return (
    <div style={{ fontFamily: "sans-serif", maxWidth: 900, margin: "1rem auto" }}>
      <h1>{title}</h1>
      <nav style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        {names.map((n) => (
          <button key={n} onClick={() => setTab(n)} disabled={n === tab}>{n}</button>
        ))}
        <a href="/" style={{ marginLeft: "auto" }}>All apps</a>
      </nav>
      {tabs[tab]}
    </div>
  );
}

export const badge = (d: string) => (
  <b style={{ color: d === "allow" ? "green" : d === "deny" ? "crimson" : "darkorange" }}>{d}</b>
);

export function EventTable({ events }: { events: import("./api").Event[] }) {
  return (
    <table border={1} cellPadding={4} style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead><tr><th>#</th><th>Source</th><th>Tool</th><th>Args</th><th>Decision</th><th>Reason</th><th>Status</th></tr></thead>
      <tbody>
        {events.map((e) => (
          <tr key={e.id}><td>{e.id}</td><td>{e.source}</td><td>{e.tool}</td><td>{e.args}</td>
            <td>{badge(e.decision)}</td><td>{e.reason}</td><td>{e.status}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
