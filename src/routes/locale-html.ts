import { readFeed, type AlertKv } from "../alerts";
import { applyBulletin } from "./intel-html";

export const ZH_PAGE = "https://xeye.io/key";
export const EN_PAGE = "https://xeye.io/key?lang=en";

const EN_HOWTO_NAME = "Check whether a public key is exposed, then move it to a hardware wallet";

export function decodeAttr(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function encodeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function encodeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function setMeta(html: string, attr: "name" | "property", key: string, value: string): string {
  const re = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`, "g");
  return html.replace(re, `$1${encodeAttr(value)}$2`);
}

export function swapLeafText(html: string, map: Map<string, string>): string {
  return html.replace(
    /<([a-zA-Z][\w:-]*)([^<>]*?)\sdata-en="([^"]*)"([^<>]*)>([^<]*)<\/\1>/g,
    (full, tag: string, before: string, en: string, after: string, inner: string) => {
      if (/\sdata-zh=/.test(before) || /\sdata-zh=/.test(after)) return full;
      const zh = inner.trim();
      const english = decodeAttr(en);
      if (zh) map.set(zh, english);
      return `<${tag}${before} data-zh="${encodeAttr(zh)}" data-en="${en}"${after}>${encodeText(english)}</${tag}>`;
    }
  );
}

export function swapOpenAttrs(html: string): string {
  return html.replace(/<([a-zA-Z][\w:-]*)(\s[^<>]*?)>/g, (full, tag: string, attrs: string) => {
    if (!/data-en-(?:placeholder|label|title)=/.test(attrs)) return full;
    const read = (name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1];
    const write = (name: string, value: string) => {
      const encoded = encodeAttr(value);
      if (new RegExp(`(?:^|\\s)${name}="`).test(attrs)) {
        attrs = attrs.replace(new RegExp(`((?:^|\\s)${name}=")[^"]*(")`), `$1${encoded}$2`);
      } else {
        attrs += ` ${name}="${encoded}"`;
      }
    };
    const pairs: Array<[string, string, string]> = [
      ["data-en-placeholder", "placeholder", "data-zh-placeholder"],
      ["data-en-label", "aria-label", "data-zh-label"],
      ["data-en-title", "title", "data-zh-title"],
    ];
    for (const [enName, attr, zhName] of pairs) {
      const en = read(enName);
      const zh = read(attr);
      if (!en || zh == null || new RegExp(`(?:^|\\s)${zhName}="`).test(attrs)) continue;
      write(zhName, decodeAttr(zh));
      write(attr, decodeAttr(en));
    }
    return `<${tag}${attrs}>`;
  });
}

function translateTree(value: unknown, map: Map<string, string>): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item) => translateTree(item, map));
    return;
  }
  const obj = value as Record<string, unknown>;
  for (const [key, item] of Object.entries(obj)) {
    if (typeof item === "string") {
      if (map.has(item)) obj[key] = map.get(item);
      else if (item.startsWith(`${ZH_PAGE}#`)) obj[key] = `${EN_PAGE}${item.slice(ZH_PAGE.length)}`;
    } else {
      translateTree(item, map);
    }
  }
}

function englishJsonLd(html: string, map: Map<string, string>): string {
  return html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/, (_full, json: string) => {
    const data = JSON.parse(json) as { "@graph": Array<Record<string, unknown>> };
    for (const node of data["@graph"]) {
      const type = node["@type"];
      if (type === "FAQPage" || type === "HowTo") {
        translateTree(node, map);
        node.inLanguage = "en";
      }
      if (type === "HowTo") node.name = EN_HOWTO_NAME;
      if (type === "WebApplication") node.name = "Quantum Key Risk Check";
      if ((type === "WebSite" || type === "WebApplication") && (node.url === ZH_PAGE || node.url === `${ZH_PAGE}/`)) {
        node.url = EN_PAGE;
      }
      if (type === "FAQPage") node["@id"] = `${EN_PAGE}#faq`;
      if (type === "HowTo") node["@id"] = `${EN_PAGE}#howto`;
    }
    return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2)}\n    </script>`;
  });
}

/** Server HTML for /?lang=en. Chinese source stays in data-zh so the toggle can switch back. */
export function renderEnglishDocument(html: string): string {
  const title = decodeAttr(html.match(/data-title-en="([^"]*)"/)?.[1] ?? "");
  const description = decodeAttr(html.match(/data-desc-en="([^"]*)"/)?.[1] ?? "");
  const map = new Map<string, string>();
  let out = html.replace("<html lang=\"zh-CN\"", "<html lang=\"en\"");
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${encodeText(title)}</title>`);
  out = setMeta(out, "name", "description", description);
  out = setMeta(out, "property", "og:title", title);
  out = setMeta(out, "property", "og:description", description);
  out = setMeta(out, "property", "og:url", EN_PAGE);
  out = setMeta(out, "property", "og:locale", "en_US");
  out = setMeta(out, "property", "og:locale:alternate", "zh_CN");
  out = setMeta(out, "name", "twitter:title", title);
  out = setMeta(out, "name", "twitter:description", description);
  out = out.replace(`rel="canonical" href="${ZH_PAGE}"`, `rel="canonical" href="${EN_PAGE}"`);
  out = out.replace('class="brand-link" href="/key"', 'class="brand-link" href="/key?lang=en"');
  out = out.replace('class="foot-mark" href="/key"', 'class="foot-mark" href="/key?lang=en"');
  out = swapLeafText(out, map);
  out = swapOpenAttrs(out);
  out = englishJsonLd(out, map);
  return out;
}

export async function localizedHome(
  request: Request,
  fetchAsset: (input: Request) => Promise<Response>,
  assetPath = "/key/index.html",
  alerts?: AlertKv
): Promise<Response> {
  const url = new URL(request.url);
  const assetUrl = new URL(url.toString());
  assetUrl.pathname = assetPath;
  assetUrl.search = "";
  const asset = await fetchAsset(new Request(assetUrl.toString(), { method: "GET" }));
  const source = await asset.text();
  const english = url.searchParams.get("lang") === "en";
  let body = english ? renderEnglishDocument(source) : source;
  try {
    body = applyBulletin(body, await readFeed(alerts));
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
