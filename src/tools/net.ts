import { fetchWithTimeout, json } from "../utils/http";

const UA = "XeyeLabs/1.0 (+https://xeye.io)";
const cache = new Map<string, { at: number; value: unknown }>();
const TTL_MS = 10 * 60 * 1000;

export async function cachedJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;
  const res = await fetchWithTimeout(url, { headers: { accept: "application/json", "user-agent": UA } }, timeoutMs);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const value = await json<T>(res);
  cache.set(url, { at: Date.now(), value });
  return value;
}

export async function rpc(endpoints: string[], method: string, params: unknown[], timeoutMs = 7000): Promise<unknown> {
  let last = "rpc failed";
  for (const endpoint of endpoints) {
    try {
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: { "content-type": "application/json", "user-agent": UA },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        },
        timeoutMs
      );
      const data = await json<{ result?: unknown; error?: { message?: string } }>(res);
      if (data.error) throw new Error(data.error.message || "RPC error");
      return data.result;
    } catch (error) {
      last = error instanceof Error ? error.message : "RPC error";
    }
  }
  throw new Error(last);
}

export function padAddress(address: string): string {
  return address.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}
