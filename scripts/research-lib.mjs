import path from "node:path";

/** Source paths are POSIX paths relative to the upstream repository root. */
export const DOCUMENTS = [
  {
    id: "investigation",
    description: {
      zh: "复盘加密货币交易所公开安全事件，比较攻击链路、资金损失、归因证据与应对过程，梳理钱包、账户、交易和生产系统的防御重点及证据局限。",
      en: "A review of public crypto exchange incidents, comparing attack paths, losses, attribution, response, and evidence limits to identify defense priorities.",
    },
    collection: "review",
    slug: "investigation",
    zh: "docs/zh-CN/research.md",
    en: "docs/en/research.md",
  },
  {
    id: "attack-paths",
    description: {
      zh: "解析交易所六类资金攻击路径：签名材料泄露、交易篡改、账户接管、估值操纵、错误入账与客户受骗，结合案例说明取证线索和防御验证方法。",
      en: "Six attack paths against crypto exchanges, with case evidence, forensic artifacts, and validation scenarios for custody, accounts, trading, and customer fraud.",
    },
    collection: "review",
    slug: "attack-paths",
    zh: "docs/zh-CN/attack-paths.md",
    en: "docs/en/attack-paths.md",
  },
  {
    id: "defense-matrix",
    description: {
      zh: "从公开安全事件提炼交易所防御矩阵，列出控制要求、专业分工、部门交接与验收证据，帮助业务、工程和安全团队逐项验证资金链路。",
      en: "A crypto exchange defense matrix linking incident lessons to control requirements, team responsibilities, handoffs, and evidence for security validation.",
    },
    collection: "review",
    slug: "defense-matrix",
    zh: "docs/zh-CN/defense-matrix.md",
    en: "docs/en/defense-matrix.md",
  },
  {
    id: "case-catalogue",
    description: {
      zh: "查询交易所安全事件与公开线索，逐项查看攻击经过、损失口径、归因、证据局限和原始来源，并区分完整案例与仅有索引的记录。",
      en: "Browse crypto exchange security incidents and public leads, including attack sequences, losses, attribution, evidence limits, and original source links.",
    },
    collection: "review",
    slug: "case-catalogue",
    zh: "docs/zh-CN/case-catalogue.md",
    en: "docs/en/case-catalogue.md",
  },
  {
    id: "methodology",
    description: {
      zh: "说明交易所安全研究的样本边界、损失估值、事件分类、应对时间口径和数据结构，提供复核方法，避免将公开案例样本误当成完整攻击普查。",
      en: "How the exchange security study selects cases, estimates losses, handles response metrics, and documents evidence limits, with data for reproducible analysis.",
    },
    collection: "review",
    slug: "methodology",
    zh: "docs/zh-CN/methodology.md",
    en: "docs/en/methodology.md",
  },
  {
    id: "architecture",
    description: { zh: "中心化交易所安全架构指南总览，沿客户身份、资产准入、交易结算、钱包托管、财资支付和生产系统梳理安全控制、业务边界与验证方法。" },
    collection: "guide",
    slug: "architecture",
    zh: "docs/zh-CN/architecture-guide/README.md",
    en: null,
  },
  {
    id: "architecture-01",
    description: { zh: "交易所客户身份与账户访问安全指南，覆盖登录认证、账户找回、机构权限和访问撤销，说明身份核验、资金操作授权与审计证据的边界。" },
    collection: "guide",
    slug: "architecture/01-identity-and-account-access",
    zh: "docs/zh-CN/architecture-guide/01-identity-and-account-access.md",
    en: null,
  },
  {
    id: "architecture-02",
    description: { zh: "交易所资产与市场准入安全指南，涵盖上币信息保密、资产用途授权、充提条件和抵押品准入，连接业务批准、技术配置与风险验证。" },
    collection: "guide",
    slug: "architecture/02-asset-and-market-admission",
    zh: "docs/zh-CN/architecture-guide/02-asset-and-market-admission.md",
    en: null,
  },
  {
    id: "architecture-03",
    description: { zh: "交易所交易、结算与信用安全指南，梳理订单撮合、账务结算、抵押借贷和清算中的资金边界，说明控制设计、异常处置与验证证据。" },
    collection: "guide",
    slug: "architecture/03-trading-settlement-and-credit",
    zh: "docs/zh-CN/architecture-guide/03-trading-settlement-and-credit.md",
    en: null,
  },
  {
    id: "architecture-04",
    description: { zh: "交易所钱包与托管安全指南，覆盖冷热钱包分层、充值核验、提现签名和密钥恢复，说明资产流转中的信任边界、控制要求与验证方法。" },
    collection: "guide",
    slug: "architecture/04-wallet-and-custody",
    zh: "docs/zh-CN/architecture-guide/04-wallet-and-custody.md",
    en: null,
  },
  {
    id: "architecture-05",
    description: { zh: "交易所财资与支付通道安全指南，覆盖银行授权、独立对账、在途付款和通道切换，说明如何核验付款批准、避免重复支付并保留审计证据。" },
    collection: "guide",
    slug: "architecture/05-treasury-and-payment-channels",
    zh: "docs/zh-CN/architecture-guide/05-treasury-and-payment-channels.md",
    en: null,
  },
  {
    id: "architecture-06",
    description: { zh: "交易所生产基础设施与数据安全指南，覆盖软件交付、生产访问隔离、审计日志和灾难恢复，梳理工程权限、数据保护与恢复验证的控制边界。" },
    collection: "guide",
    slug: "architecture/06-production-infrastructure-and-data",
    zh: "docs/zh-CN/architecture-guide/06-production-infrastructure-and-data.md",
    en: null,
  },
  {
    id: "architecture-07",
    description: { zh: "交易所反欺诈、合规与安全运营指南，连接异常检测、合规冻结、支付暂停和受控恢复，说明团队协作、事件处置边界与防御验证证据。" },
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

export const REVIEW_BYLINE = "Max Luo, Morgan Chen @ Xeye Labs";
export const GUIDE_BYLINE = "Max Luo @ Xeye Labs";
const ISSUES = "https://github.com/cybermaxluo/crypto-exchange-security-research/issues";

export const FORBIDDEN_NAMES = ["罗棋琛", "Qichen Luo", "Qichen"];

export function bylineFor(collection) {
  return collection === "guide" ? GUIDE_BYLINE : REVIEW_BYLINE;
}

export function authorEntities(collection) {
  const person = (name) => ({
    "@type": "Person",
    name,
    affiliation: {
      "@type": "Organization",
      "@id": "https://xeye.io/#organization",
      name: "Xeye Labs",
      url: "https://xeye.io/",
    },
  });
  const names = collection === "guide" ? ["Max Luo"] : ["Max Luo", "Morgan Chen"];
  return names.map(person);
}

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

export function scrubMarkdown(text, kind = "review") {
  const byline = kind === "guide" ? GUIDE_BYLINE : REVIEW_BYLINE;
  let out = text.replace(/\*\*作者：\*\*\n\n[\s\S]*?(?=\n> )/, `**作者：** ${byline}\n\n`);
  out = out.replace(/\*\*Authors\*\*\n\n[\s\S]*?(?=\n> )/, `**Authors:** ${byline}\n\n`);
  out = out.replace(/^> \*\*作者简介\*\*\n(?:>.*\n)*/gm, `> **${GUIDE_BYLINE}**\n`);
  if (kind === "guide") {
    out = out.replace(
      "结合过去几年的研究与实践，我以近十年的真实攻击案例为参考",
      "结合过去几年的研究与实践，Max Luo 以近十年的真实攻击案例为参考"
    );
  }
  out = out.replace(/## 作者与勘误[\s\S]*$/, [
    "## 勘误",
    "",
    `十年攻防复盘：${REVIEW_BYLINE}。`,
    `安全架构指南：${GUIDE_BYLINE}。`,
    "",
    `勘误请在 [GitHub issues](${ISSUES}) 提交。请附事件 ID、原文位置、来源 URL，以及该来源支持的修改。已确认事实、调查判断和建议的验证场景要分开写。第三方来源仍归原发布者。`,
    "",
  ].join("\n"));
  out = out.replace(/## Authors and corrections[\s\S]*$/, [
    "## Corrections",
    "",
    `Ten-year review: ${REVIEW_BYLINE}.`,
    `Architecture guide: ${GUIDE_BYLINE}.`,
    "",
    `Open a [GitHub issue](${ISSUES}) for a correction. Include the case ID, the passage, the source URL, and the change that source supports. Keep confirmed facts, investigative assessments, and proposed validation scenarios distinct. Third-party sources remain the work of their publishers.`,
    "",
  ].join("\n"));
  return out;
}

export function findForbidden(text) {
  return FORBIDDEN_NAMES.filter((name) => text.includes(name));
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
        title: "Checks on this site",
        note: "These tools read public data and do not connect a wallet.",
        key: ["Quantum Key Risk Check", "/key"],
        poison: ["Address poisoning", "/poison"],
        approve: ["Token approvals", "/approve"],
        contract: ["Contract scan", "/contract"],
        wallets: ["Cold wallets", "/#wallets"],
      }
    : {
        title: "本站上的检查",
        note: "这些工具读取公开数据，不连接钱包。",
        key: ["量子密钥风险检测", "/key"],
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
