const CANONICAL_HOST = "key.xeye.io";

function clientScheme(request: Request, url: URL): "http" | "https" {
  const forwarded = (request.headers.get("x-forwarded-proto") || "").split(",")[0]?.trim().toLowerCase();
  if (forwarded === "http" || forwarded === "https") return forwarded;
  const raw = request.headers.get("cf-visitor");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { scheme?: string };
      if (parsed.scheme === "http" || parsed.scheme === "https") return parsed.scheme;
    } catch {
      // ignore malformed CF-Visitor
    }
  }
  return url.protocol === "http:" ? "http" : "https";
}

function isLocalHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host.endsWith(".localhost");
}

/** Absolute https://key.xeye.io URL when the request is HTTP or on a workers.dev host. */
export function canonicalRedirectTarget(request: Request): string | null {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  if (isLocalHost(host)) return null;
  const workers = host.endsWith(".workers.dev");
  const apex = host === CANONICAL_HOST || host === `www.${CANONICAL_HOST}`;
  if (!workers && !apex) return null;
  const scheme = clientScheme(request, url);
  if (host === CANONICAL_HOST && scheme === "https") return null;
  const target = new URL(url.toString());
  target.protocol = "https:";
  target.hostname = CANONICAL_HOST;
  target.port = "";
  return target.toString();
}

export function redirectStatus(method: string): 301 | 308 {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}
