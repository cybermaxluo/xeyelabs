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
    zh: "后 AI / PQC 与链上公钥暴露自查",
    en: "Post-AI / PQC & On-Chain Public-Key Exposure Self-Check",
  },
  module1: { zh: "链上公钥暴露自查", en: "On-Chain Public-Key Exposure Self-Check" },
  module2: { zh: "域名 & 代码库 CBOM / PQC 盘点", en: "Domain & Repo CBOM / PQC Check" },
  verdict: {
    EXPOSED_BY_DESIGN: { zh: "按设计公开", en: "Exposed by design" },
    EXPOSED_SPENT: { zh: "已暴露（签名/花费）", en: "Exposed (spent/signature)" },
    PROTECTED_HASH_ONLY: { zh: "仅哈希保护", en: "Protected (hash-only)" },
    CONTRACT_CHECK_OWNERS: { zh: "合约/多签（检查所有者）", en: "Contract/Multisig (check owners)" },
    NO_ACTIVITY: { zh: "无链上活动", en: "No on-chain activity" },
  },
  errors: {
    rateLimited: { zh: "请求过于频繁，请稍后重试。", en: "Rate limit exceeded. Please try again later." },
    invalidInput: { zh: "输入不合法。", en: "Invalid input." },
  },
} as const;

