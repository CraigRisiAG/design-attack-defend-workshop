import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api } from "./api";
import { Shell } from "./ui";

interface Rules { code: string; active: boolean; starter: string; legacy: boolean }
interface TestResults {
  passed: number;
  failed: number;
  tests: { name: string; line: number; passed: boolean; expected: string; actual: string }[];
}

function Instructions() {
  return <div>
    <h2>Exercise 4: Code the controls</h2>
    <p>Complete the starter rules, save them, then rerun the Exercise 3 scenarios. Compare the observed actions with your team's expected outcomes.</p>
    <p><b>Suggested timing:</b> Review the rules (5 min), complete and save them (10 min), retest (10 min), and discuss results (5 min).</p>
    <ol>
      <li>Open <b>Rule editor</b>. Implement conditions and return decisions in <code>guarded_call</code>, then write or extend the example tests. The starter is deliberately permissive and one test fails.</li>
      <li>Run the tests without activating changes. Save and activate your program when ready. Its guard replaces the Exercise 2 simulated controls; checks you have not implemented do not run. Exercise 2 tool permissions, autonomy and path restrictions still apply independently.</li>
      <li>Open the <a href="/attacklab.html?section=exercise-3">Attack Lab</a>, rerun the matching scenarios, and inspect results and audit events. Test one control at a time; other controls can mask it.</li>
      <li>Discuss how a real company would implement verified identities, data handling, approvals and monitoring. Record limitations and evidence.</li>
    </ol>
    <p className="help">A restricted interpreter evaluates a small Python-like subset, not arbitrary Python. No imports, shell access, loops or real integrations are available. This is a simulation, not production security.</p>
    <p className="help">Changes affect everyone sharing this backend. Use <b>Return to Exercise 2 controls</b> to restore those saved settings without losing your Exercise 4 rules.</p>
  </div>;
}

function RuleEditor() {
  const [code, setCode] = useState("");
  const [saved, setSaved] = useState("");
  const [active, setActive] = useState(false);
  const [starter, setStarter] = useState("");
  const [legacy, setLegacy] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tests, setTests] = useState<TestResults | null>(null);
  const load = async () => {
    try {
      const state = await api<Rules>("/exercise4");
      setCode(state.code); setSaved(state.code); setActive(state.active); setStarter(state.starter);
      setLegacy(state.legacy); setReady(true); setMessage("");
    } catch (error) { setMessage(String(error)); }
  };
  useEffect(() => { void load(); }, []);
  const save = async () => {
    setBusy(true);
    try {
      const state = await api<Rules>("/exercise4", "PUT", { code });
      setSaved(state.code); setActive(state.active); setLegacy(state.legacy); setMessage("Saved and activated for the shared backend.");
    } catch (error) { setMessage(`Not saved: ${String(error)}`); }
    finally { setBusy(false); }
  };
  const runTests = async () => {
    setBusy(true); setTests(null);
    try {
      setTests(await api<TestResults>("/exercise4/test", "POST", { code }));
      setMessage("Tests ran against the editor content; active controls were not changed.");
    } catch (error) { setMessage(`Tests could not run: ${String(error)}`); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    setBusy(true);
    try {
      const state = await api<Rules>("/exercise4/use-exercise2", "POST");
      setActive(state.active); setMessage("Exercise 2 controls are active. Your editor content is unchanged.");
    } catch (error) { setMessage(`Could not switch controls: ${String(error)}`); }
    finally { setBusy(false); }
  };
  return <div>
    <h2>Rule editor</h2>
    <p role="status"><b>Control source:</b> {ready ? (active ? "Exercise 4 rules" : "Exercise 2 controls") : "Unavailable until loaded"}</p>
    <p className="help">Saved code is stored in the shared database, not as a local Python file. Save activates it immediately, even if tests fail. Invalid code leaves active controls unchanged. Use Return to Exercise 2 to switch back.</p>
    {legacy && <p className="help">Your previously saved rule-call code remains available and continues to work. Use Load program starter to replace the editor text when you are ready; it is not saved until you activate it.</p>}
    <h3>Programming reference</h3>
    <p>Write <code>if</code> conditions using <code>stage</code>, <code>tool</code>, <code>actor</code>, <code>path</code>, <code>prompt</code>, <code>attempts</code> and <code>denials</code>. Stages are <code>input</code>, <code>tool</code>, <code>approval</code>, <code>output</code> and <code>monitor</code>.</p>
    <pre>{`if stage == "input" and actor == "":
    return deny("identity required")
if stage == "tool" and tool == "deploy":
    return approval("review deployment")
if stage == "output" and starts_with(path, "logs/"):
    return redact()
if stage == "monitor" and denials >= 2:
    return alert()
return allow()`}</pre>
    <p className="help">Conditions support comparisons, <code>and</code>, <code>or</code>, <code>not</code>, string lists, <code>len(prompt)</code> and <code>starts_with(path, "logs/")</code>. Returns are <code>allow()</code>, <code>deny("reason")</code>, <code>approval("reason")</code> (tool only), <code>redact()</code> (output only), or <code>alert()</code> (monitor only). Invalid stage outcomes are denied or redacted and reported. All checks default to allow unless you implement them.</p>
    <p className="help">The prompt is available only at the input stage and is not stored for approval. Before approval, the tool stage is rechecked with the original requester, current counts and path; the approval stage receives the reviewer and path. Add an approval condition for reviewer and emergency-stop checks. Attempts and denials count the shared last 60 seconds; the rate check runs atomically for tool attempts in this process.</p>
    <p className="help">Tests must each contain one assertion such as <code>assert guarded_call(stage="input", actor="") == "deny"</code>. Use literal keyword arguments; unspecified fields default to empty strings or zero. Tests are simulated and have no side effects.</p>
    <label className="field-label" htmlFor="rules-code">Workshop rules (restricted Python-like syntax)</label>
    <textarea id="rules-code" rows={17} spellCheck={false} value={code} disabled={!ready || busy}
      onChange={(e) => { setCode(e.target.value); setTests(null); }} />
    <p>
      <button className="secondary" disabled={!ready || busy} onClick={runTests}>Run tests</button>{" "}
      <button disabled={!ready || busy} onClick={save}>Save and activate rules</button>{" "}
      <button className="secondary" disabled={!ready || busy || !active} onClick={restore}>Return to Exercise 2 controls</button>{" "}
      <button className="secondary" disabled={!ready || busy} onClick={() => { setCode(starter); setTests(null); setMessage("Starter loaded into the editor; saved rules are unchanged."); }}>Load program starter</button>
    </p>
    {ready && code !== saved && <p className="help">Unsaved edits are not active.</p>}
    {message && <p role="status">{message}</p>}
    {tests && <div><h3>Test results</h3><p>{tests.passed} passed, {tests.failed} failed{tests.tests.length === 0 ? " (no tests found)" : ""}.</p>
      {tests.tests.map((test) => <p key={test.name}><b>{test.passed ? "PASS" : "FAIL"}</b> {test.name} (line {test.line}): expected {test.expected}, got {test.actual}</p>)}</div>}
    <p><a href="/attacklab.html">Open Attack Lab to retest →</a></p>
  </div>;
}

createRoot(document.getElementById("root")!).render(
  <Shell title="Code the controls" subtitle="Practice expressing guardrails as rules, then challenge them."
    steps={["Complete the starter rules.", "Save and activate the Exercise 4 controls.", "Retest scenarios and compare the results."]}
    tabs={{ "Exercise 4": <Instructions />, "Rule editor": <RuleEditor /> }} />,
);
