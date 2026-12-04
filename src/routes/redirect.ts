import { INDEXNOW_KEY } from "./seo";

export const HSTS_VALUE = "max-age=31536000; includeSubDomains; preload";

const APEX = "xeye.io";
const ROOT_FILES = new Set(["/robots.txt", "/sitemap.xml", `/${INDEXNOW_KEY}.txt`]);
const APEX_TOOLS = ["/approve", "/poison", "/contract", "/lookup", "/research", "/migrate"];

function onApexTool(pathname: string): boolean {
  return APEX_TOOLS.some((item) => pathname === item || pathname.startsWith(`${item}/`));
}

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

/** Map a legacy key.xeye.io or workers.dev path onto https://xeye.io. */
export function keyPathOnApex(pathname: string): string {
  if (ROOT_FILES.has(pathname)) return pathname;
  if (pathname === "/" || pathname === "") return "/key";
  if (pathname === "/key" || pathname.startsWith("/key/")) return pathname;
  if (onApexTool(pathname)) return pathname;
  return `/key${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

/**
 * 301/308 target. www and http on xeye.io stay on the same path.
 * key.xeye.io and *.workers.dev move under https://xeye.io/key.
 */
export function canonicalRedirectTarget(request: Request): string | null {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  if (isLocalHost(host)) return null;

  const workers = host.endsWith(".workers.dev");
  const keyHost = host === "key.xeye.io" || host === "www.key.xeye.io";
  const apex = host === APEX || host === `www.${APEX}`;
  if (!workers && !keyHost && !apex) return null;

  const scheme = clientScheme(request, url);
  const www = host === `www.${APEX}`;
  if (host === APEX && scheme === "https") return null;
  if (apex && !keyHost && !workers) {
    const dest = new URL(url.toString());
    dest.protocol = "https:";
    dest.hostname = APEX;
    dest.port = "";
    return dest.toString();
  }

  if (!www && !keyHost && !workers) return null;

  const dest = new URL(url.toString());
  dest.protocol = "https:";
  dest.hostname = APEX;
  dest.port = "";
  if (keyHost || workers) dest.pathname = keyPathOnApex(dest.pathname);
  return dest.toString();
}

export function redirectStatus(method: string): 301 | 308 {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}
