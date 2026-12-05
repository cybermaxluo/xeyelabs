import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveResearch } from "../src/routes/research";
import { GUIDE_BYLINE, REVIEW_BYLINE, findForbidden, rewriteHref, scrubMarkdown } from "../scripts/research-lib.mjs";

const root = path.resolve(import.meta.dirname, "..");

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

describe("research conversion", () => {
  it("rewrites repository links onto xeye.io paths", () => {
    expect(rewriteHref("attack-paths.md", "docs/zh-CN/research.md")).toBe("/research/attack-paths");
    expect(rewriteHref("../en/research.md", "docs/zh-CN/research.md")).toBe("/research/investigation?lang=en");
    expect(rewriteHref("../../README.zh-CN.md", "docs/zh-CN/research.md")).toBe("/research");
    expect(rewriteHref("../../assets/zh-CN/05-loss-distribution.png", "docs/zh-CN/methodology.md")).toBe("/research/media/zh-CN/05-loss-distribution.png");
    expect(rewriteHref("../../data/case-registry.csv", "docs/zh-CN/methodology.md")).toBe("/research/data/case-registry.csv");
    expect(rewriteHref("assets/01-identity-and-account-access/cover.jpg", "docs/zh-CN/architecture-guide/01-identity-and-account-access.md")).toBe(
      "/research/media/architecture/01-identity-and-account-access/cover.jpg"
    );
    expect(rewriteHref("#source-bfdoj", "docs/zh-CN/case-catalogue.md")).toBe("#source-bfdoj");
    expect(rewriteHref("https://example.com/a", "docs/zh-CN/research.md")).toBe("https://example.com/a");
  });

  it("writes collection bylines and drops the legal name", () => {
    const review = scrubMarkdown([
      "**作者：**",
      "",
      "Max Luo｜角色<br>",
      "[Morgan Chen](https://github.com/Extrader-home)｜角色",
      "",
      "> 正文",
      "",
      "Heather Morgan 参与洗钱。",
    ].join("\n"), "review");
    expect(findForbidden(review)).toEqual([]);
    expect(review).toContain(REVIEW_BYLINE);
    expect(review).toContain("Heather Morgan");
    expect(review).not.toContain("Extrader-home");
    const guide = scrubMarkdown([
      "> **作者简介**",
      ">",
      "> Max Luo（罗棋琛），Qichen Luo。",
      "",
      "结合过去几年的研究与实践，我以近十年的真实攻击案例为参考，整理形成本系列指南。",
    ].join("\n"), "guide");
    expect(findForbidden(guide)).toEqual([]);
    expect(guide).toContain(GUIDE_BYLINE);
    expect(guide).toContain("Max Luo 以近十年");
    expect(guide).not.toContain("罗棋琛");
    expect(findForbidden("Qichen Luo")).toContain("Qichen Luo");
  });
});

describe("published research", () => {
  const files = walk(path.join(root, "public/research")).filter((file) => file.endsWith(".html") || file.endsWith(".md"));

  it("publishes complete editorial summaries instead of clipped article fragments", () => {
    const descriptions = new Set<string>();
    for (const file of files.filter((file) => file.endsWith(".html"))) {
      const html = readFileSync(file, "utf8");
      const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
      expect(description.length, file).toBeGreaterThan(30);
      expect(description.trim(), file).toMatch(/[.!?。！？]$/);
      expect(description, file).not.toMatch(/ - [A-Z]：| - 金额/);
      expect(descriptions.has(description), file).toBe(false);
      descriptions.add(description);
    }
  });

  it("ships HTML without the legal name and with the collection byline", () => {
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(findForbidden(text), file).toEqual([]);
      expect(text).toContain("Xeye Labs");
    }
    const review = readFileSync(path.join(root, "public/research/pages/zh/investigation.html"), "utf8");
    expect(review).toContain(REVIEW_BYLINE);
    expect(review).toContain('"@type":"Person"');
    expect(review).toContain("Morgan Chen");
    expect(review).toContain('"affiliation"');
    const guide = readFileSync(path.join(root, "public/research/pages/zh/architecture.html"), "utf8");
    expect(guide).toContain(GUIDE_BYLINE);
    expect(guide).not.toContain("Morgan Chen");
  });

  it("points attack paths at the read-only tools and keeps architecture in Chinese", () => {
    const attack = readFileSync(path.join(root, "public/research/pages/zh/attack-paths.html"), "utf8");
    expect(attack).toContain('href="/poison"');
    expect(attack).toContain('href="/approve"');
    expect(attack).toContain('href="/contract"');
    expect(attack).toContain('href="/key"');
    expect(attack).toContain('href="/#wallets"');
    expect(attack).toContain('rel="canonical" href="https://xeye.io/research/attack-paths"');
    expect(attack).toContain('hreflang="en" href="https://xeye.io/research/attack-paths?lang=en"');
    expect(attack).toContain("TechArticle");
    const guide = readFileSync(path.join(root, "public/research/pages/zh/architecture.html"), "utf8");
    expect(guide).not.toContain('hreflang="en"');
    expect(guide).toContain('class="shell-lang"');
    expect(guide).not.toContain("只有中文");
    const hub = readFileSync(path.join(root, "public/research/pages/zh/index.html"), "utf8");
    expect(hub).toContain("98");
    expect(hub).toContain("11,582.86");
    expect(hub).toContain("Dataset");
    expect(hub).toContain("/research/data/case-registry.csv");
    expect(readFileSync(path.join(root, "public/sitemap.xml"), "utf8")).toContain("<loc>https://xeye.io/research/attack-paths</loc>");
  });

  it("resolves bilingual pages and Chinese-only chapters", () => {
    expect(resolveResearch("/research", "en")?.file).toBe("/research/pages/en/index.html");
    expect(resolveResearch("/research/architecture", "en")?.file).toBe("/research/pages/zh/architecture.html");
    expect(resolveResearch("/research/data/case-registry.csv", "zh")).toEqual({ file: "/research/data/case-registry.csv", kind: "file" });
    expect(resolveResearch("/research/missing", "zh")).toBeNull();
  });
});
