import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import { renderEnglishDocument } from "../src/routes/locale-html";
import { canonicalRedirectTarget, redirectStatus } from "../src/routes/redirect";
import { renderBrandEnglish } from "../src/routes/brand-html";
import { INDEXNOW_KEY, SEO_CONTENT_TYPES, seoAssetResponse } from "../src/routes/seo";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const BOTS = [
  "Googlebot",
  "Bingbot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "ClaudeBot",
  "Claude-SearchBot",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
  "*",
];

describe("crawler files", () => {
  const robots = read("public/robots.txt");
  const headers = read("public/_headers");

  it("allows named crawlers and blocks /api/", () => {
    for (const bot of BOTS) {
      expect(robots).toContain(`User-agent: ${bot}`);
    }
    expect(robots).toContain("Allow: /");
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Disallow: /key/api/");
    expect(robots).toContain("Disallow: /approve/api/");
    expect(robots).toContain("Disallow: /poison/api/");
    expect(robots).toContain("Disallow: /contract/api/");
    expect(robots).toContain("Sitemap: https://xeye.io/sitemap.xml");
    expect(robots.toLowerCase()).not.toContain("noindex");
  });

  it("publishes zh and en sitemap urls with hreflang", () => {
    const xml = read("public/sitemap.xml");
    expect(xml).toContain("<loc>https://xeye.io/</loc>");
    expect(xml).toContain("<loc>https://xeye.io/?lang=en</loc>");
    expect(xml).toContain("<loc>https://xeye.io/key</loc>");
    expect(xml).toContain("<loc>https://xeye.io/key?lang=en</loc>");
    expect(xml).toContain('hreflang="zh-CN"');
    expect(xml).toContain('hreflang="en"');
    expect(xml).toContain('hreflang="x-default"');
    expect(xml).toContain("<lastmod>2026-12-04</lastmod>");
    expect(xml).toContain("<changefreq>weekly</changefreq>");
    expect(xml).toContain("<priority>1.0</priority>");
  });

  it("sets markdown and text content types without noindex", () => {
    expect(SEO_CONTENT_TYPES["/robots.txt"]).toBe("text/plain; charset=utf-8");
    expect(SEO_CONTENT_TYPES["/sitemap.xml"]).toBe("application/xml; charset=utf-8");
    expect(SEO_CONTENT_TYPES["/llms.txt"]).toBe("text/markdown; charset=utf-8");
    expect(SEO_CONTENT_TYPES["/llms-full.txt"]).toBe("text/markdown; charset=utf-8");
    expect(headers).toContain("Content-Type: text/markdown; charset=utf-8");
    expect(headers.toLowerCase()).not.toContain("noindex");
  });

  it("strips a noindex header if an asset response carried one", async () => {
    const response = await seoAssetResponse(
      new Request("https://key.xeye.io/llms.txt"),
      async () => new Response("# Quantum Key Risk Check\n", { headers: { "x-robots-tag": "noindex" } }),
      "/llms.txt"
    );
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("x-robots-tag")).toBe("all");
    expect(await response.text()).toContain("# Quantum Key Risk Check");
  });
});

describe("llm discovery files", () => {
  it("follows the llms.txt outline", () => {
    const hub = read("public/llms.txt");
    expect(hub.startsWith("# Xeye Labs\n")).toBe(true);
    expect(hub).toContain("https://xeye.io/key");
    expect(hub).toContain("https://xeye.io/key/llms-full.txt");
    expect(hub).toContain("seed phrase");
    expect(hub).toContain("https://xeye.io/migrate");
    expect(hub).toContain("Quantum-Safe Migration");
    expect(hub).not.toContain("not published");
    expect(hub).not.toContain("AI agent");
    const full = read("public/llms-full.txt");
    expect(full).toContain("https://xeye.io/migrate");
    expect(full).toContain("Quantum-Safe Migration");
    expect(full).toContain("BIP-360");
    expect(full).not.toContain("not published");
    expect(full).not.toContain("AI agent");
    const text = read("public/key/llms.txt");
    expect(text.startsWith("# Quantum Key Risk Check\n")).toBe(true);
    expect(text).toMatch(/\n> Quantum Key Risk Check/);
    expect(text).toContain("does not ask for a seed phrase");
    expect(text).toContain("https://xeye.io/key/llms-full.txt");
    expect(text).toContain("Xeye Labs");
  });

  it("keeps the long reference citation-ready", () => {
    const text = read("public/key/llms-full.txt");
    expect(text).toContain("Shor");
    expect(text).toContain("CycloneDX 1.6");
    expect(text).toContain("secp256k1");
    expect(text).toContain("Ed25519");
    expect(text).toContain("## FAQ");
    expect(text).toContain("## Cold-wallet migration");
    expect(text).toContain("BIP 16");
    expect(text).toContain("redeem script");
    expect(text).toContain("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa");
    expect(text).toContain("04678afdb0fe5548271967f1a67130b7105cd6a828e03909a67962e0ea1f61deb649f6bc3f4cef38c4f35504e51ec112de5c384df7ba0b8d578a4c702b6bf11d5f");
    expect(text).not.toContain("so the verdict is hash only");
    expect(text).not.toContain("P2PKH, P2SH, P2WPKH");
  });
});

describe("page metadata", () => {
  const html = read("public/key/index.html");

  it("ships a 1200x630 png", () => {
    const png = readFileSync(resolve(root, "public/key/og-image.png"));
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it("parses JSON-LD and keeps FAQ answers on the page", () => {
    const block = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const json = block?.[1];
    expect(json).toBeTruthy();
    const data = JSON.parse(json ?? "") as { "@graph": Array<Record<string, unknown>> };
    const types = data["@graph"].map((node) => node["@type"]);
    expect(types).toEqual(expect.arrayContaining(["Organization", "WebSite", "WebApplication", "FAQPage", "HowTo"]));
    const faq = data["@graph"].find((node) => node["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(5);
    for (const item of faq.mainEntity) {
      expect(html).toContain(item.name);
      expect(html).toContain(item.acceptedAnswer.text);
    }
    const howto = data["@graph"].find((node) => node["@type"] === "HowTo") as {
      step: Array<{ name: string; text: string }>;
    };
    for (const step of howto.step) {
      expect(html).toContain(step.name);
      expect(html).toContain(step.text);
    }
    const app = data["@graph"].find((node) => node["@type"] === "WebApplication") as {
      isAccessibleForFree: boolean;
      offers: { price: string };
      applicationCategory: string;
    };
    expect(app.applicationCategory).toBe("SecurityApplication");
    expect(app.isAccessibleForFree).toBe(true);
    expect(app.offers.price).toBe("0");
    expect(html).toContain('rel="canonical" href="https://xeye.io/key"');
    expect(html).toContain('rel="alternate" hreflang="zh-CN" href="https://xeye.io/key"');
    expect(html).toContain('rel="alternate" hreflang="en" href="https://xeye.io/key?lang=en"');
    expect(html).toContain('rel="alternate" hreflang="x-default" href="https://xeye.io/key"');
    expect(html).toContain('class="brand-link" href="/key"');
    expect(html).not.toContain('class="brand-link" href="https://xeye.io"');
    expect(html).toContain('rel="alternate" type="text/markdown" href="/key/llms.txt"');
    expect(html).toContain('name="twitter:site" content="@cybermaxluo"');
    expect(html).toContain("Xeye Labs");
    expect(html).toContain('data-en="Part of Xeye Labs"');
    expect(html).not.toContain("Xeye Team");
    expect(html).toContain("summary_large_image");
    expect(html).not.toContain("noindex");
  });

  it("points every X card at a real status URL and defaults to official embeds", () => {
    const urls = [...html.matchAll(/data-x-url="([^"]+)"/g)].map((match) => match[1]);
    expect(urls).toEqual([
      "https://x.com/AnthropicAI/status/2128328091781226844",
      "https://x.com/elonmusk/status/2128358091607642482",
      "https://x.com/eastdakota/status/2128381823898337691",
      "https://x.com/Cloudflare/status/2128465067951665343",
      "https://x.com/adam3us/status/2128378072122695864",
      "https://x.com/n1ckler/status/2128251420768166204",
    ]);
    const js = read("public/key/app.js");
    expect(js).toContain("https://platform.twitter.com/widgets.js");
    expect(js).toContain("createTweet");
    expect(js).toContain('conversation: "none"');
    expect(js).toContain("dnt: true");
    expect(js).toContain('align: "center"');
    expect(js).toContain('localStorage.setItem(X_PREF, xMode)');
    expect(js).not.toContain("localStorage.setItem(X_PREF, \"embed\")");
    expect(html).toContain('data-en="Compact cards"');
    expect(html).toContain(">极简卡片<");
  });

  it("switches the document title with the language", () => {
    const js = read("public/key/app.js");
    expect(html).toContain('data-title-zh="量子密钥风险检测 — Xeye Labs"');
    expect(html).toContain('data-title-en="Quantum Key Risk Check — Xeye Labs"');
    expect(html).toContain("<title>量子密钥风险检测 — Xeye Labs</title>");
    expect(html).toContain(">量子密钥风险检测</h1>");
    expect(html).toContain('"name": "量子密钥风险检测"');
    expect(js).toContain("document.title = title");
    expect(js).toContain('meta[name="description"]');
    expect(js).toContain('root.lang = lang === "zh" ? "zh-CN" : "en"');
  });

  it("serves English head, FAQ, and canonical at the English renderer", () => {
    const en = renderEnglishDocument(html);
    expect(en).toContain('<html lang="en"');
    expect(en).toContain("<title>Quantum Key Risk Check — Xeye Labs</title>");
    expect(en).toContain('rel="canonical" href="https://xeye.io/key?lang=en"');
    expect(en).toContain('property="og:title" content="Quantum Key Risk Check — Xeye Labs"');
    expect(en).toContain('property="og:locale" content="en_US"');
    expect(en).toContain('name="twitter:title" content="Quantum Key Risk Check — Xeye Labs"');
    expect(en).toContain('hreflang="zh-CN"');
    expect(en).toContain('hreflang="en"');
    expect(en).toContain(">Quantum Key Risk Check</h1>");
    const block = en.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const data = JSON.parse(block?.[1] ?? "") as { "@graph": Array<Record<string, unknown>> };
    const appNode = data["@graph"].find((node) => node["@type"] === "WebApplication");
    expect(appNode?.name).toBe("Quantum Key Risk Check");
    const faq = data["@graph"].find((node) => node["@type"] === "FAQPage") as {
      inLanguage: string;
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.inLanguage).toBe("en");
    expect(faq.mainEntity[0]?.name).toBe("Does this page ask for a seed phrase or a private key?");
    const exposure = faq.mainEntity.find((item) => item.name.startsWith("When is a public key"));
    expect(exposure?.acceptedAnswer.text).toContain("BIP 16");
    expect(exposure?.acceptedAnswer.text).toContain("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa");
    expect(exposure?.acceptedAnswer.text).not.toContain("P2SH, or P2WPKH");
    expect(en).toContain(exposure?.acceptedAnswer.text ?? "");
    const howto = data["@graph"].find((node) => node["@type"] === "HowTo") as {
      name: string;
      step: Array<{ name: string; text: string; url: string }>;
    };
    expect(howto.name).toBe("Check whether a public key is exposed, then move it to a hardware wallet");
    expect(howto.step[0]?.url).toBe("https://xeye.io/key?lang=en#guide");
    expect(en).toContain(howto.step[0]?.name ?? "");
  });
});

describe("canonical host", () => {
  it("redirects key.xeye.io and workers.dev onto https://xeye.io/key", async () => {
    expect(canonicalRedirectTarget(new Request("http://key.xeye.io/"))).toBe("https://xeye.io/key");
    expect(canonicalRedirectTarget(new Request("https://key.xeye.io/?lang=en"))).toBe("https://xeye.io/key?lang=en");
    expect(canonicalRedirectTarget(new Request("https://key.xeye.io/llms.txt"))).toBe("https://xeye.io/key/llms.txt");
    expect(canonicalRedirectTarget(new Request("https://key.xeye.io/robots.txt"))).toBe("https://xeye.io/robots.txt");
    expect(canonicalRedirectTarget(new Request("http://127.0.0.1:43123/key"))).toBeNull();
    expect(canonicalRedirectTarget(new Request("https://xeye.io/key?lang=en"))).toBeNull();
    expect(canonicalRedirectTarget(new Request("http://xeye.io/key?lang=en"))).toBe("https://xeye.io/key?lang=en");
    expect(canonicalRedirectTarget(new Request("https://www.xeye.io/about/?x=1"))).toBe("https://xeye.io/about/?x=1");
    expect(canonicalRedirectTarget(new Request("https://www.xeye.io/approve"))).toBe("https://xeye.io/approve");
    expect(canonicalRedirectTarget(new Request("https://key.xeye.io/approve?addr=0x1"))).toBe("https://xeye.io/approve?addr=0x1");
    expect(canonicalRedirectTarget(new Request("https://key.xeye.io/migrate"))).toBe("https://xeye.io/migrate");
    expect(canonicalRedirectTarget(new Request("https://key.xeye.io/research/attack-paths"))).toBe(
      "https://xeye.io/research/attack-paths"
    );
    expect(canonicalRedirectTarget(new Request("https://www.key.xeye.io/poison"))).toBe("https://xeye.io/poison");
    expect(canonicalRedirectTarget(new Request("https://xeye-key.example.workers.dev/api/health?x=1"))).toBe(
      "https://xeye.io/key/api/health?x=1"
    );
    const viaHeader = new Request("https://key.xeye.io/", { headers: { "cf-visitor": '{"scheme":"http"}' } });
    expect(canonicalRedirectTarget(viaHeader)).toBe("https://xeye.io/key");
    expect(redirectStatus("GET")).toBe(301);
    expect(redirectStatus("POST")).toBe(308);

    const httpHome = await app.request("http://key.xeye.io/?lang=en");
    expect(httpHome.status).toBe(301);
    expect(httpHome.headers.get("location")).toBe("https://xeye.io/key?lang=en");
    expect(httpHome.headers.get("strict-transport-security")).toContain("max-age=31536000");
    const www = await app.request("https://www.xeye.io/approve");
    expect(www.status).toBe(301);
    expect(www.headers.get("location")).toBe("https://xeye.io/approve");
    expect(www.headers.get("strict-transport-security")).toContain("includeSubDomains");
    const keyTool = await app.request("https://key.xeye.io/contract");
    expect(keyTool.status).toBe(301);
    expect(keyTool.headers.get("location")).toBe("https://xeye.io/contract");
    const workers = await app.request("https://xeye-key.example.workers.dev/llms.txt");
    expect(workers.status).toBe(301);
    expect(workers.headers.get("location")).toBe("https://xeye.io/key/llms.txt");
    const post = await app.request("https://xeye-key.example.workers.dev/api/check", { method: "POST" });
    expect(post.status).toBe(308);
    expect(post.headers.get("location")).toBe("https://xeye.io/key/api/check");
    const local = await app.request("http://127.0.0.1:43123/key/api/health");
    expect(local.status).toBe(200);
    expect(local.headers.get("strict-transport-security")).toContain("max-age=31536000");
  });
});

describe("brand hub", () => {
  const html = read("public/index.html");

  it("ships the pixel hub without a team signature or a real name", () => {
    expect(html).toContain('class="brand-shield"');
    expect(html).toContain("Xeye Labs");
    expect(html).not.toContain("Xeye Team");
    expect(html).not.toContain("罗棋琛");
    expect(html).not.toContain("Qichen");
    expect(html).not.toContain("Max Luo");
    expect(html).toContain('action="/lookup"');
    expect(html).toContain('href="/approve"');
    expect(html).toContain('href="/poison"');
    expect(html).toContain('href="/contract"');
    expect(html).toContain("https://xeye.io/approve");
    expect(html).toContain('name="address"');
    expect(html).toContain("https://onekey.so/r/AJRSF2");
    expect(html).toContain("https://www.ellipal.com/?rfsn=9442876.e21210");
    expect(html).toContain("https://keyst.one/?rfsn=9442838.a0eed0&amp;utm_source=refersion&amp;utm_medium=affiliate&amp;utm_campaign=9442838.a0eed0");
    expect(html).toContain("https://www.safepal.com/store/s1?ref=nzrkywq");
    expect(html).toContain('rel="sponsored noopener"');
    expect(html).toContain('rel="canonical" href="https://xeye.io/"');
    expect(html).toContain(">Web3 安全研究团队</h1>");
    expect(html).toContain("我们研究区块链、钱包和交易所的安全问题。");
    expect(html).not.toContain("研究公开，工具只读");
    expect(html).toContain('"description": "We research blockchain, wallet and exchange security."');
    expect(html).toContain('"alternateName": "Xeye"');
    expect(html).toContain("https://x.com/cybermaxluo");
    expect(html).toContain("抗量子迁移");
    expect(html).toContain("Quantum-Safe Migration");
    expect(html).toContain('href="/migrate"');
    const rail = html.slice(html.indexOf('<nav class="rail"'), html.indexOf("</nav>", html.indexOf('<nav class="rail"')));
    const navIds = [...rail.matchAll(/data-nav="([^"]+)"/g)].map((match) => match[1]);
    expect(navIds).toEqual(["key", "approve", "poison", "contract", "lookup", "migrate", "intel", "research"]);
    expect(html).toContain("你在担心什么");
    expect(html).toContain('id="intel-board"');
    expect(html).toContain("目前没有新的钱包安全情报。");
    expect(html).toContain('id="intel-strip" class="intel-strip" hidden');
    expect(html).not.toContain("alert-ticker");
    expect(html).not.toContain("已上线");
    expect(html.indexOf('href="/research/investigation"')).toBeLessThan(html.indexOf('href="/research/architecture"'));
    expect(html).toContain("只读公开链上数据，不广播交易。");
    expect(html).not.toContain("rail-soon");
    expect(html).not.toContain("尚未发表");
    expect(html).not.toContain("AI 代理");
    expect(html).not.toContain("AI agent");
    const png = readFileSync(resolve(root, "public/og-image.png"));
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it("renders English on the server", async () => {
    const en = await renderBrandEnglish(html);
    expect(en).toContain("<title>Xeye Labs — Web3 Security Research Team</title>");
    expect(en).toContain('rel="canonical" href="https://xeye.io/?lang=en"');
    expect(en).toContain(">Web3 Security Research Team</h1>");
    expect(en).toContain("We research blockchain, wallet and exchange security.");
    expect(en).toContain('id="lang-field" value="en"');
    expect(en).not.toContain("Xeye Team");
  });

  it("serves the IndexNow key and retires the old blog", async () => {
    const key = await app.request(`http://127.0.0.1/${INDEXNOW_KEY}.txt`);
    expect(key.status).toBe(200);
    expect(await key.text()).toBe(INDEXNOW_KEY);
    expect(read(`public/${INDEXNOW_KEY}.txt`).trim()).toBe(INDEXNOW_KEY);
    const ico = readFileSync(resolve(root, "public/favicon.ico"));
    expect(ico.subarray(0, 4).toString("hex")).toBe("00000100");
    const gone = await app.request("http://127.0.0.1/posts/hello");
    expect(gone.status).toBe(410);
    const missing = await app.request(
      "http://127.0.0.1/not-a-page",
      {},
      { ASSETS: { fetch: async () => new Response("missing", { status: 404 }) } }
    );
    expect(missing.status).toBe(404);
    expect(await missing.text()).toContain("没有这一页");
  });
});
