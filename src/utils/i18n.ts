export type Lang = "zh" | "en";

export function getPreferredLang(request: Request, env: { DEFAULT_LANG?: string }, fallback: Lang = "zh"): Lang {
  const url = new URL(request.url);
  const q = url.searchParams.get("lang");
  if (q === "zh" || q === "en") return q;
  const envLang = env.DEFAULT_LANG === "en" ? "en" : "zh";
  const header = request.headers.get("accept-language") || "";
  if (/zh/i.test(header)) return "zh";
  if (/en/i.test(header)) return "en";
  return (envLang as Lang) ?? fallback;
}

export const T = {
  title: {
    zh: "量子密钥风险检测",
    en: "Quantum Key Risk Check",
  },
  module1: { zh: "查地址", en: "Check an address" },
  module2: { zh: "查域名与仓库", en: "Domain and repo" },
  verdict: {
    EXPOSED_BY_DESIGN: { zh: "地址就是公钥", en: "Key is the address" },
    EXPOSED_SPENT: { zh: "花过或签过", en: "Spent or signed" },
    PROTECTED_HASH_ONLY: { zh: "只有哈希", en: "Hash only" },
    CONTRACT_CHECK_OWNERS: { zh: "合约，去查 owner", en: "Contract, check owners" },
    NO_ACTIVITY: { zh: "没有链上活动", en: "No on-chain activity" },
    UNKNOWN: { zh: "数据不足", en: "Insufficient data" },
  },
  errors: {
    rateLimited: { zh: "太频繁了，等一下再试。", en: "Too many requests. Wait and try again." },
    invalidInput: { zh: "地址不对。", en: "Bad input." },
    tooMany: { zh: "一次最多 25 个地址。", en: "At most 25 addresses." },
  },
} as const;

