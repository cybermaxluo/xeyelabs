export async function fetchWithTimeout(resource: string, options: RequestInit = {}, timeoutMs = 5000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(resource, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
  }
}

export async function json<R = unknown>(res: Response): Promise<R> {
  const txt = await res.text();
  try {
    return JSON.parse(txt) as R;
  } catch {
    throw new Error(`Invalid JSON from ${res.url} (${res.status})`);
  }
}

