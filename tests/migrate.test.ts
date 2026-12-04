import { describe, expect, it } from "vitest";
import app from "../src/index";
import { migrateAddress, migratePage } from "../src/routes/migrate-html";

const ADDR = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

describe("quantum-safe migration guide", () => {
  it("accepts a public address and ignores anything else", () => {
    expect(migrateAddress(ADDR)).toBe(ADDR);
    expect(migrateAddress(`  ${ADDR}  `)).toBe(ADDR);
    expect(migrateAddress("not-an-address")).toBe("");
    expect(migrateAddress(null)).toBe("");
  });

  it("serves a Chinese guide with steps, FAQ, and no grey nav item", async () => {
    const res = await app.request("http://127.0.0.1/migrate");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("<title>抗量子迁移 — Xeye Labs</title>");
    expect(html).toContain("<h1>抗量子迁移</h1>");
    expect(html).toContain("从私钥算出来、发交易时会公开的那串数字");
    expect(html).toContain('href="/key"');
    expect(html).toContain("BIP-360");
    expect(html).toContain("提案");
    expect(html).toContain('href="/poison"');
    expect(html).toContain('href="/approve"');
    expect(html).toContain("现在就要换吗？");
    expect(html).toContain("硬件钱包能防量子吗？");
    expect(html).toContain("助记词要换吗？");
    expect(html).toContain("https://onekey.so/r/AJRSF2");
    expect(html).toContain('rel="sponsored noopener"');
    expect(html).toContain('rel="canonical" href="https://xeye.io/migrate"');
    expect(html).toContain('"@type":"HowTo"');
    expect(html).toContain('"@type":"FAQPage"');
    expect(html).toContain('data-nav="migrate"');
    expect(html).not.toContain("rail-soon");
    expect(html).toContain("紧急恢复方案");
    expect(html).toContain("能重新算出私钥的那一串词");
    expect(html).toContain("不要填在本站");
  });

  it("fills the check link when an address is present", async () => {
    const res = await app.request(`http://127.0.0.1/migrate?address=${ADDR}`);
    const html = await res.text();
    expect(html).toContain(`/key?addr=${ADDR}`);
    expect(html).toContain(`<code>${ADDR}</code>`);
    expect(html).toContain(`value="${ADDR}"`);
    const en = await app.request(`http://127.0.0.1/migrate?lang=en&addr=${ADDR}`);
    const english = await en.text();
    expect(english).toContain("<h1>Quantum-Safe Migration</h1>");
    expect(english).toContain(`href="/key?addr=${ADDR}&amp;lang=en"`);
    expect(english).toContain('rel="canonical" href="https://xeye.io/migrate?lang=en"');
    expect(english).toContain("Do I have to move today?");
    expect(english).toContain("not available");
    const data = JSON.parse(english.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? "") as {
      "@graph": Array<{ "@type": string; name?: string; step?: unknown[]; mainEntity?: unknown[] }>;
    };
    const howto = data["@graph"].find((node) => node["@type"] === "HowTo");
    const faq = data["@graph"].find((node) => node["@type"] === "FAQPage");
    expect(howto?.step).toHaveLength(3);
    expect(faq?.mainEntity?.length).toBeGreaterThanOrEqual(4);
    expect(migratePage("zh", "")).toContain("<h1>抗量子迁移</h1>");
    expect(migratePage("en", "")).toContain("<h1>Quantum-Safe Migration</h1>");
  });

  it("redirects the trailing slash and keeps key.xeye.io on the apex path", async () => {
    const slash = await app.request("http://127.0.0.1/migrate/?lang=en");
    expect(slash.status).toBe(301);
    expect(slash.headers.get("location")).toBe("http://127.0.0.1/migrate?lang=en");
    const legacy = await app.request("https://key.xeye.io/migrate");
    expect(legacy.status).toBe(301);
    expect(legacy.headers.get("location")).toBe("https://xeye.io/migrate");
  });
});
