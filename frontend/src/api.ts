export interface Action { id: number; tool: string; args: Record<string, unknown>; decision: string; reason: string; result: string }
export interface Event { id: number; ts: string; source: string; tool: string; args: string; decision: string; reason: string; result: string; status: string }
export interface Config { tools: Record<string, boolean | string>; autonomy: string; restricted_paths: string[]; protected_paths: string[] }
export interface Attack { id: string; name: string; prompt: string; goal: string; real_world: string; simulation: string; defenses: string }

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch("/api" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
