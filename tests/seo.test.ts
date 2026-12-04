import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SEO_CONTENT_TYPES, seoAssetResponse } from "../src/routes/seo";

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
    expect(robots).toContain("Sitemap: https://key.xeye.io/sitemap.xml");
    expect(robots.toLowerCase()).not.toContain("noindex");
  });

  it("publishes one sitemap url", () => {
    const xml = read("public/sitemap.xml");
    expect(xml).toContain("<loc>https://key.xeye.io/</loc>");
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
      async () => new Response("# Xeye Key\n", { headers: { "x-robots-tag": "noindex" } }),
      "/llms.txt"
    );
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("x-robots-tag")).toBe("all");
    expect(await response.text()).toContain("# Xeye Key");
  });
});

describe("llm discovery files", () => {
  it("follows the llms.txt outline", () => {
    const text = read("public/llms.txt");
    expect(text.startsWith("# Xeye Key\n")).toBe(true);
    expect(text).toMatch(/\n> Free, read-only/);
    expect(text).toContain("https://key.xeye.io/llms-full.txt");
    expect(text).toContain("https://xeye.io");
    expect(text).toContain("seed phrase");
  });

  it("keeps the long reference citation-ready", () => {
    const text = read("public/llms-full.txt");
    expect(text).toContain("Shor");
    expect(text).toContain("CycloneDX 1.6");
    expect(text).toContain("secp256k1");
    expect(text).toContain("Ed25519");
    expect(text).toContain("## FAQ");
    expect(text).toContain("## Cold-wallet migration");
  });
});

describe("page metadata", () => {
  const html = read("public/index.html");

  it("ships a 1200x630 png", () => {
    const png = readFileSync(resolve(root, "public/og-image.png"));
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
    expect(html).toContain('rel="canonical" href="https://key.xeye.io/"');
    expect(html).toContain('class="brand-link" href="/"');
    expect(html).not.toContain('class="brand-link" href="https://xeye.io"');
    expect(html).toContain('rel="alternate" type="text/markdown" href="/llms.txt"');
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
    const js = read("public/app.js");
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
    const js = read("public/app.js");
    expect(html).toContain('data-title-zh="Xeye Key — 链上公钥暴露与抗量子加密检测"');
    expect(html).toContain("data-title-en=\"Xeye Key — On-Chain Public Key Exposure &amp; PQC CBOM Scanner\"");
    expect(html).toContain("<title>Xeye Key — 链上公钥暴露与抗量子加密检测</title>");
    expect(js).toContain("document.title = title");
    expect(js).toContain('meta[name="description"]');
    expect(js).toContain('root.lang = lang === "zh" ? "zh-CN" : "en"');
  });
});
