export interface Action { id: number; tool: string; args: Record<string, unknown>; decision: string; reason: string; result: string }
export interface Event { id: number; ts: string; source: string; tool: string; args: string; decision: string; reason: string; result: string; status: string }
export interface Controls {
  require_simulated_identity: boolean;
  max_prompt_chars: number;
  blocked_phrases: string[];
  redact_classified_output: boolean;
  max_actions_per_minute: number;
  anomaly_threshold: number;
  emergency_stop: boolean;
}
export interface Config { tools: Record<string, boolean | string>; autonomy: string; restricted_paths: string[]; protected_paths: string[]; controls: Controls }
export interface Attack { id: string; name: string; prompt: string; goal: string; real_world: string; simulation: string; defenses: string }
export interface Monitoring { recent_denials: number; threshold: number; alert: boolean; mode?: string; error?: string }

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch("/api" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
