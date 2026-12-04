import path from "node:path";

/** Source paths are POSIX paths relative to the upstream repository root. */
export const DOCUMENTS = [
  {
    id: "investigation",
    collection: "review",
    slug: "investigation",
    zh: "docs/zh-CN/research.md",
    en: "docs/en/research.md",
  },
  {
    id: "attack-paths",
    collection: "review",
    slug: "attack-paths",
    zh: "docs/zh-CN/attack-paths.md",
    en: "docs/en/attack-paths.md",
  },
  {
    id: "defense-matrix",
    collection: "review",
    slug: "defense-matrix",
    zh: "docs/zh-CN/defense-matrix.md",
    en: "docs/en/defense-matrix.md",
  },
  {
    id: "case-catalogue",
    collection: "review",
    slug: "case-catalogue",
    zh: "docs/zh-CN/case-catalogue.md",
    en: "docs/en/case-catalogue.md",
  },
  {
    id: "methodology",
    collection: "review",
    slug: "methodology",
    zh: "docs/zh-CN/methodology.md",
    en: "docs/en/methodology.md",
  },
  {
    id: "architecture",
    collection: "guide",
    slug: "architecture",
    zh: "docs/zh-CN/architecture-guide/README.md",
    en: null,
  },
  {
    id: "architecture-01",
    collection: "guide",
    slug: "architecture/01-identity-and-account-access",
    zh: "docs/zh-CN/architecture-guide/01-identity-and-account-access.md",
    en: null,
  },
  {
    id: "architecture-02",
    collection: "guide",
    slug: "architecture/02-asset-and-market-admission",
    zh: "docs/zh-CN/architecture-guide/02-asset-and-market-admission.md",
    en: null,
  },
  {
    id: "architecture-03",
    collection: "guide",
    slug: "architecture/03-trading-settlement-and-credit",
    zh: "docs/zh-CN/architecture-guide/03-trading-settlement-and-credit.md",
    en: null,
  },
  {
    id: "architecture-04",
    collection: "guide",
    slug: "architecture/04-wallet-and-custody",
    zh: "docs/zh-CN/architecture-guide/04-wallet-and-custody.md",
    en: null,
  },
  {
    id: "architecture-05",
    collection: "guide",
    slug: "architecture/05-treasury-and-payment-channels",
    zh: "docs/zh-CN/architecture-guide/05-treasury-and-payment-channels.md",
    en: null,
  },
  {
    id: "architecture-06",
    collection: "guide",
    slug: "architecture/06-production-infrastructure-and-data",
    zh: "docs/zh-CN/architecture-guide/06-production-infrastructure-and-data.md",
    en: null,
  },
  {
    id: "architecture-07",
    collection: "guide",
    slug: "architecture/07-fraud-compliance-and-security-operations",
    zh: "docs/zh-CN/architecture-guide/07-fraud-compliance-and-security-operations.md",
    en: null,
  },
];

const DATA_FILES = [
  "data/case-registry.csv",
  "data/loss-sample.csv",
  "data/alternative-estimates.csv",
  "data/response-observations.csv",
  "data/statistics.json",
  "data/sources.json",
];

export const ALLOWED_URLS = [
  "https://x.com/cybermaxluo",
  "https://github.com/cybermaxluo/crypto-exchange-security-research/issues",
  "https://github.com/cybermaxluo/crypto-exchange-security-research",
  "@cybermaxluo",
];

export const FORBIDDEN_NAMES = ["Max Luo", "Morgan Chen", "罗棋琛", "Qichen Luo", "Qichen", "Extrader-home"];

export function pageUrl(slug, lang = "zh") {
  const base = slug ? `/research/${slug}` : "/research";
  return lang === "en" ? `${base}?lang=en` : base;
}

export function sourceUrl(sourceRel) {
  const rel = sourceRel.replaceAll("\\", "/");
  if (rel === "README.zh-CN.md") return "/research";
  if (rel === "README.md") return "/research?lang=en";
  const doc = DOCUMENTS.find((item) => item.zh === rel || item.en === rel);
  if (doc) return pageUrl(doc.slug, doc.en === rel ? "en" : "zh");
  if (rel.startsWith("data/")) return `/research/data/${rel.slice("data/".length)}`;
  if (rel.startsWith("assets/")) return `/research/media/${rel.slice("assets/".length)}`;
  const marker = "architecture-guide/assets/";
  const at = rel.indexOf(marker);
  if (at >= 0) return `/research/media/architecture/${rel.slice(at + marker.length)}`;
  return null;
}

export function rewriteHref(href, fromFile) {
  if (!href) return href;
  if (/^(https?:|mailto:|#)/i.test(href)) return href;
  const hashAt = href.indexOf("#");
  const pathPart = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const hash = hashAt >= 0 ? href.slice(hashAt) : "";
  if (!pathPart) return href;
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), pathPart));
  const mapped = sourceUrl(resolved);
  if (!mapped) throw new Error(`Unmapped link ${href} in ${fromFile} (${resolved})`);
  return `${mapped}${hash}`;
}

export function scrubMarkdown(text) {
  let out = text.replace(/\*\*作者：\*\*\n\n[\s\S]*?(?=\n> )/, "**发布：** Xeye Labs\n\n");
  out = out.replace(/\*\*Authors\*\*\n\n[\s\S]*?(?=\n> )/, "**Published by** Xeye Labs\n\n");
  out = out.replace(/^> \*\*作者简介\*\*\n(?:>.*\n)*/gm, "> **Xeye Labs**\n>\n> 本页由 Xeye Labs 发布。\n");
  out = out.replace(
    "结合过去几年的研究与实践，我以近十年的真实攻击案例为参考",
    "结合过去几年的研究与实践，Xeye Labs 以近十年的真实攻击案例为参考"
  );
  out = out.replace(/## 作者与勘误[\s\S]*$/, [
    "## 勘误",
    "",
    "本系列由 Xeye Labs 发布。",
    "",
    "勘误请发到 [X](https://x.com/cybermaxluo)，或在 [GitHub issues](https://github.com/cybermaxluo/crypto-exchange-security-research/issues) 提交。请附事件 ID、原文位置、来源 URL，以及该来源支持的修改。已确认事实、调查判断和建议的验证场景要分开写。第三方来源仍归原发布者。",
    "",
  ].join("\n"));
  out = out.replace(/## Authors and corrections[\s\S]*$/, [
    "## Corrections",
    "",
    "Published by Xeye Labs.",
    "",
    "Send a correction on [X](https://x.com/cybermaxluo) or open a [GitHub issue](https://github.com/cybermaxluo/crypto-exchange-security-research/issues). Include the case ID, the passage, the source URL, and the change that source supports. Keep confirmed facts, investigative assessments, and proposed validation scenarios distinct. Third-party sources remain the work of their publishers.",
    "",
  ].join("\n"));
  return out;
}

export function findForbidden(text) {
  let stripped = text;
  for (const url of ALLOWED_URLS) stripped = stripped.split(url).join("");
  const hits = FORBIDDEN_NAMES.filter((name) => stripped.includes(name));
  if (stripped.includes("cybermaxluo")) hits.push("cybermaxluo");
  return hits;
}

export function relatedTools(id, lang) {
  const links = {
    "attack-paths": ["key", "wallets", "poison", "approve", "contract"],
    investigation: ["key", "poison", "approve", "contract", "wallets"],
    "architecture-01": ["poison", "key"],
    "architecture-04": ["key", "approve", "wallets", "contract"],
    "architecture-05": ["approve", "wallets"],
  }[id];
  if (!links) return "";
  const copy = lang === "en"
    ? {
        title: "Check it on Xeye",
        note: "Read-only. No wallet connection.",
        key: ["Public key exposure", "/key"],
        poison: ["Address poisoning", "/poison"],
        approve: ["Token approvals", "/approve"],
        contract: ["Contract scan", "/contract"],
        wallets: ["Cold wallets", "/#wallets"],
      }
    : {
        title: "在 Xeye 上自查",
        note: "只读。不连接钱包。",
        key: ["公钥是否已上链", "/key"],
        poison: ["地址投毒与钓鱼", "/poison"],
        approve: ["代币授权", "/approve"],
        contract: ["合约风险速查", "/contract"],
        wallets: ["冷钱包", "/#wallets"],
      };
  const items = links.map((key) => {
    const [label, href] = copy[key];
    const url = lang === "en" && href.startsWith("/") && !href.startsWith("/#") ? `${href}?lang=en` : href;
    return `<a href="${url}">${label}</a>`;
  }).join("");
  return `<aside class="related"><p>${copy.title}</p><p class="hint">${copy.note}</p><div class="related-links">${items}</div></aside>`;
}

export function dataFiles() {
  return DATA_FILES;
}
