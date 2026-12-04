import type { AlertKv } from "../alerts";
import { readFeed } from "../alerts";
import { applyBulletin, applyHomeFeed } from "./intel-html";
import { decodeAttr, setMeta, swapLeafText, swapOpenAttrs } from "./locale-html";

export const BRAND_ZH = "https://xeye.io/";
export const BRAND_EN = "https://xeye.io/?lang=en";

function walkStrings(value: unknown, map: Map<string, string>): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item) => walkStrings(item, map));
    return;
  }
  const obj = value as Record<string, unknown>;
  for (const [key, item] of Object.entries(obj)) {
    if (typeof item === "string" && map.has(item)) obj[key] = map.get(item);
    else walkStrings(item, map);
  }
}

/** Server HTML for /?lang=en. Chinese source stays in data-zh. */
export function renderBrandEnglish(html: string): string {
  const title = decodeAttr(html.match(/data-title-en="([^"]*)"/)?.[1] ?? "");
  const description = decodeAttr(html.match(/data-desc-en="([^"]*)"/)?.[1] ?? "");
  const map = new Map<string, string>();
  let out = html.replace('<html lang="zh-CN"', '<html lang="en"');
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${title.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</title>`);
  out = setMeta(out, "name", "description", description);
  out = setMeta(out, "property", "og:title", title);
  out = setMeta(out, "property", "og:description", description);
  out = setMeta(out, "property", "og:url", BRAND_EN);
  out = setMeta(out, "property", "og:locale", "en_US");
  out = setMeta(out, "property", "og:locale:alternate", "zh_CN");
  out = setMeta(out, "name", "twitter:title", title);
  out = setMeta(out, "name", "twitter:description", description);
  out = out.replace(`rel="canonical" href="${BRAND_ZH}"`, `rel="canonical" href="${BRAND_EN}"`);
  out = out.replace('id="lang-zh" href="/" aria-current="page"', 'id="lang-zh" href="/"');
  out = out.replace('id="lang-en" href="/?lang=en"', 'id="lang-en" href="/?lang=en" aria-current="page"');
  out = out.replace('id="lang-field" value="" disabled', 'id="lang-field" value="en"');
  out = swapLeafText(out, map);
  out = swapOpenAttrs(out);
  out = out.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/, (_full, json: string) => {
    const data = JSON.parse(json) as unknown;
    walkStrings(data, map);
    return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2)}\n    </script>`;
  });
  return out;
}

export async function brandHome(request: Request, fetchAsset: (input: Request) => Promise<Response>, alerts?: AlertKv): Promise<Response> {
  const url = new URL(request.url);
  const assetUrl = new URL(url.toString());
  assetUrl.pathname = "/index.html";
  assetUrl.search = "";
  const asset = await fetchAsset(new Request(assetUrl.toString(), { method: "GET" }));
  const source = await asset.text();
  const english = url.searchParams.get("lang") === "en";
  let body = english ? renderBrandEnglish(source) : source;
  try {
    const feed = await readFeed(alerts);
    const lang = english ? "en" : "zh";
    body = applyBulletin(body, feed);
    body = applyHomeFeed(body, feed, lang);
  } catch {
    /* An empty board stays as the calm line. */
  }
  const headers = new Headers();
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("content-language", english ? "en" : "zh-CN");
  headers.set("x-robots-tag", "all");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  const method = request.method.toUpperCase();
  return new Response(method === "HEAD" ? null : body, { status: asset.ok ? 200 : asset.status, headers });
}
