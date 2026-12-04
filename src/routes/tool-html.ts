import { shellClose, shellOpen } from "../../scripts/shell-chrome.mjs";

type Lang = "zh" | "en";
type ToolId = "approve" | "poison" | "contract";

type ToolCopy = {
  id: ToolId;
  title: Record<Lang, string>;
  description: Record<Lang, string>;
  h1: Record<Lang, string>;
  worry: Record<Lang, string>;
  lede: Record<Lang, string>;
  hint: Record<Lang, string>;
  button: Record<Lang, string>;
  faq: Array<{ q: Record<Lang, string>; a: Record<Lang, string> }>;
};

const TOOLS: Record<ToolId, ToolCopy> = {
  approve: {
    id: "approve",
    title: { zh: "代币授权风险检查 — Xeye Labs", en: "Token approval risk check — Xeye Labs" },
    description: {
      zh: "查看一个 EVM 地址在以太坊、BNB Chain、Polygon、Arbitrum、Base、Optimism 上授出的 ERC-20 和 setApprovalForAll。无限额度和超过 180 天的授权会标出来。本页不签名，也不发送撤销交易。",
      en: "Lists ERC-20 and setApprovalForAll approvals from an EVM address on Ethereum, BNB Chain, Polygon, Arbitrum, Base, and Optimism. Unlimited approvals and approvals older than 180 days are flagged. This page does not sign, and it does not send a revoke transaction.",
    },
    h1: { zh: "代币授权风险检查", en: "Token approval risk check" },
    worry: { zh: "我的钱会不会被授权合约转走", en: "Can an approved contract move my tokens?" },
    lede: {
      zh: "看这个地址还授给了谁。无限额度、很久没动过的授权会标出来。撤销请到 revoke.cash 或区块浏览器，本页不构造交易。",
      en: "See who this address still approves. Unlimited and long-idle approvals are flagged. Revoke on revoke.cash or a block explorer. This page does not build a transaction.",
    },
    hint: { zh: "表单只发送公开地址，不连接钱包。", en: "The form sends the public address and does not connect a wallet." },
    button: { zh: "检查授权", en: "Check approvals" },
    faq: [
      {
        q: { zh: "数据从哪来？", en: "Where does the data come from?" },
        a: {
          zh: "以太坊、Polygon、Arbitrum 的 Approval 与 ApprovalForAll 日志来自 Etherscan API V2。BNB Chain、Base、Optimism 不走这把密钥：BNB Chain 没有免密钥日志索引，Base 和 Optimism 仍用各自的公开索引。仍大于 0 的 ERC-20 额度会再用公开 RPC 的 allowance() 复核。",
          en: "Approval and ApprovalForAll logs on Ethereum, Polygon, and Arbitrum come from Etherscan API V2. That key is not used for BNB Chain, Base, or Optimism. BNB Chain has no keyless log index. Base and Optimism stay on their public indexes. A still-positive ERC-20 allowance is rechecked with allowance() on a public RPC.",
        },
      },
      {
        q: { zh: "为什么有的授权看不到？", en: "Why can an approval be missing?" },
        a: {
          zh: "公开日志每次有条数上限，本页只向前翻有限页。更早的授权、索引失败的链，都可能不在表里。看不到不等于已经撤销。",
          en: "Public log APIs cap each response, and this page only walks a few pages forward. Older approvals, and chains whose index fails, can be absent. Missing does not mean revoked.",
        },
      },
      {
        q: { zh: "这里能撤销授权吗？", en: "Can this page revoke an approval?" },
        a: {
          zh: "不能。页面只给 revoke.cash 和浏览器的授权检查链接。签名和交易都发生在那些网站，不经过 Xeye。",
          en: "No. The page only links to revoke.cash and the explorer approval checker. Signing happens on those sites, not on Xeye.",
        },
      },
    ],
  },
  poison: {
    id: "poison",
    title: { zh: "地址投毒与钓鱼检测 — Xeye Labs", en: "Address poisoning and phishing detection — Xeye Labs" },
    description: {
      zh: "对照一个地址最近的转账对手，标出前 4 位和后 4 位相同的形似地址、0 金额转入、仿冒常见代币，以及公开索引里的骗局标签。页面不连接钱包。",
      en: "Compares an address's recent counterparties. It flags look-alike addresses with the same first 4 and last 4 hex characters, zero-value incoming transfers, copied well-known token symbols, and scam labels from the public index. The page does not connect a wallet.",
    },
    h1: { zh: "地址投毒与钓鱼检测", en: "Address poisoning and phishing detection" },
    worry: { zh: "我会不会转错地址", en: "Could I send funds to the wrong address?" },
    lede: {
      zh: "投毒是先转一笔 0 金额或灰尘，让钱包历史里出现一个开头和结尾都很像的地址。之后有人从历史里复制，钱就到了别人手里。",
      en: "Poisoning plants a zero-value or dust transfer so the wallet history shows an address with the same head and tail. Copying from history then sends funds to someone else.",
    },
    hint: { zh: "只读取公开转账，不读取私钥。", en: "The check reads public transfers and does not read a private key." },
    button: { zh: "检查对手", en: "Check counterparties" },
    faq: [
      {
        q: { zh: "怎样算形似地址？", en: "What counts as a look-alike?" },
        a: {
          zh: "先把你转出过非 0 金额的对手当成真实对手。另一个不同的地址如果前 4 位和后 4 位十六进制都相同，就标成形似。",
          en: "Counterparties you sent a non-zero amount to are treated as real. A different address with the same first 4 and last 4 hex characters is a look-alike.",
        },
      },
      {
        q: { zh: "没有结果是不是就安全？", en: "Does an empty result mean the address is safe?" },
        a: {
          zh: "不是。本页只看每个公开索引返回的最近一页转账，也只认索引自己带的骗局标签。更早的投毒、没有标签的新地址，都可能不出现。",
          en: "No. The page only reads the latest page of transfers from each public index, and only scam labels that index already publishes. Older poison and unlabeled new addresses can be absent.",
        },
      },
      {
        q: { zh: "怎样少中招？", en: "How do you avoid it?" },
        a: {
          zh: "不要从交易历史复制地址。用地址簿，核对完整地址，不因为开头和结尾相同就转账。0 金额的陌生转入可以直接忽略。",
          en: "Do not copy an address out of transfer history. Use an address book and compare the whole address. Ignore zero-value transfers from strangers.",
        },
      },
    ],
  },
  contract: {
    id: "contract",
    title: { zh: "合约风险速查 — Xeye Labs", en: "Contract risk quick-scan — Xeye Labs" },
    description: {
      zh: "查看一个 EVM 合约是否为 EIP-1967 代理，owner 是普通地址、多签还是时间锁，Sourcify 上有没有源码，以及字节码里有没有 mint、pause、blacklist、手续费、upgradeTo、任意调用这些选择器。结果是启发式提示，不能代替审计。",
      en: "Checks an EVM contract for an EIP-1967 proxy, whether the owner is an EOA, a multisig, or a timelock, whether Sourcify has a verified match, and whether the bytecode contains selectors such as mint, pause, blacklist, fees, upgradeTo, or an arbitrary call. The result is a heuristic and cannot replace an audit.",
    },
    h1: { zh: "合约风险速查", en: "Contract risk quick-scan" },
    worry: { zh: "这个合约能不能交互", en: "Can I interact with this contract?" },
    lede: {
      zh: "用公开 RPC 读代码、存储槽和 owner()。结果是启发式提示，不能代替审计，也不能代替形式化验证。",
      en: "Public RPCs supply the code, storage slots, and owner(). The result is a heuristic. It cannot replace an audit or a formal verification.",
    },
    hint: { zh: "默认查以太坊。换链再查一次。", en: "Ethereum is the default. Pick another chain to scan it there." },
    button: { zh: "速查合约", en: "Scan contract" },
    faq: [
      {
        q: { zh: "代理是怎么认出来的？", en: "How is a proxy recognized?" },
        a: {
          zh: "读 EIP-1967 的 implementation、admin、beacon 三个槽。实现合约里如果还有 upgradeTo 选择器，会标成 UUPS。同时有 implementation 和 admin 时标成透明代理。",
          en: "The scan reads the EIP-1967 implementation, admin, and beacon slots. upgradeTo on the implementation marks UUPS. An implementation slot plus an admin slot marks a transparent proxy.",
        },
      },
      {
        q: { zh: "危险函数怎么判断？", en: "How are dangerous functions detected?" },
        a: {
          zh: "在代理和实现的字节码里搜索一组固定的 4 字节选择器，例如 mint(address,uint256)、pause()、addBlackList(address)、upgradeTo(address)、execute(address,uint256,bytes)。选择器在不代表一定能被外人调用。",
          en: "The proxy and implementation bytecode are searched for fixed 4-byte selectors such as mint(address,uint256), pause(), addBlackList(address), upgradeTo(address), and execute(address,uint256,bytes). A selector does not prove an outsider can call it.",
        },
      },
      {
        q: { zh: "这是审计吗？", en: "Is this an audit?" },
        a: {
          zh: "不是。它不跑交易、不看完整源码逻辑、不证明没有后门。Sourcify 没有记录时，只说明这个验证服务上没有匹配，不说明合约一定未开源。",
          en: "No. It does not execute transactions, review full source logic, or prove the absence of a backdoor. A missing Sourcify match only means that service has no match.",
        },
      },
    ],
  },
};

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function toolPage(id: ToolId, lang: Lang, addr = "", chain = "ethereum"): string {
  const tool = TOOLS[id];
  const page = `https://xeye.io/${id}`;
  const en = `${page}?lang=en`;
  const canonical = lang === "en" ? en : page;
  const faqEntities = tool.faq.map((item) => ({
    "@type": "Question",
    name: item.q[lang],
    acceptedAnswer: { "@type": "Answer", text: item.a[lang] },
  }));
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${page}#app`,
        name: tool.h1.en,
        description: tool.description.en,
        url: page,
        applicationCategory: "SecurityApplication",
        operatingSystem: "Any",
        isAccessibleForFree: true,
        inLanguage: ["zh-CN", "en"],
        isPartOf: { "@id": "https://xeye.io/#website" },
        publisher: { "@id": "https://xeye.io/#organization" },
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        inLanguage: lang === "en" ? "en" : "zh-CN",
        isPartOf: { "@id": "https://xeye.io/#website" },
        mainEntity: faqEntities,
      },
    ],
  };
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#070a09" />
  <title>${esc(tool.title[lang])}</title>
  <meta name="description" content="${esc(tool.description[lang])}" />
  <link rel="canonical" href="${canonical}" />
  <link rel="alternate" hreflang="zh-CN" href="${page}" />
  <link rel="alternate" hreflang="en" href="${en}" />
  <link rel="alternate" hreflang="x-default" href="${page}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Xeye Labs" />
  <meta property="og:title" content="${esc(tool.title[lang])}" />
  <meta property="og:description" content="${esc(tool.description[lang])}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:image" content="https://xeye.io/og-image.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@cybermaxluo" />
  <link rel="icon" href="/favicon.ico?v=wordmark-20261204" sizes="any" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=wordmark-20261204" />
  <link rel="stylesheet" href="/tools.css" />
  <link rel="stylesheet" href="/shell.css?v=intel-board-20261204" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <script>
    (function () {
      try {
        var url = new URL(location.href);
        if (!url.searchParams.get("lang") && localStorage.getItem("lang") === "en") {
          url.searchParams.set("lang", "en");
          location.replace(url.toString());
        }
      } catch (e) {}
    })();
  </script>
</head>
<body data-tool="${id}">
  ${shellOpen({ path: `/${id}`, lang, current: id, addr, chain })}
    <section class="hero"><div class="wrap frame">
      <p class="kicker">${esc(tool.worry[lang])}</p>
      <h1>${esc(tool.h1[lang])}</h1>
      <p class="lede">${esc(tool.lede[lang])}</p>
      <button class="panel-go" type="submit" form="shared-query">${esc(tool.button[lang])}</button>
      <p class="hint">${esc(tool.hint[lang])}</p>
    </div></section>
    <section class="section"><div class="wrap" id="out"></div></section>
    <section class="section"><div class="wrap faq">
      <h2>${lang === "en" ? "Questions" : "问题"}</h2>
      ${tool.faq.map((item) => `<details><summary>${esc(item.q[lang])}</summary><p>${esc(item.a[lang])}</p></details>`).join("")}
    </div></section>
    <p class="hint wrap">${lang === "en" ? "These pages read public data. They do not connect a wallet, and they do not ask for a seed phrase or a private key." : "这些页面读取公开数据。它们不连接钱包，也不会向你索取助记词或私钥。"}</p>
  ${shellClose()}
  <script src="/tools/app.js"></script>
</body>
</html>`;
}

function lookupDocument(address: string, lang: Lang, chain: string, body: string, title: string): string {
  const description = lang === "en"
    ? "Enter a public address. An EVM address can open Quantum Key Risk Check, approvals, poisoning, or the contract scan. Any other address opens Quantum Key Risk Check."
    : "输入一个公开地址。EVM 地址可以打开量子密钥风险检测、授权、投毒或合约检查。其他地址进入量子密钥风险检测。";
  const canonical = lang === "en" ? "https://xeye.io/lookup?lang=en" : "https://xeye.io/lookup";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    description,
    url: canonical,
    isPartOf: { "@id": "https://xeye.io/#website" },
    publisher: { "@id": "https://xeye.io/#organization" },
  };
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>${title}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${canonical}" />
  <link rel="alternate" hreflang="zh-CN" href="https://xeye.io/lookup" />
  <link rel="alternate" hreflang="en" href="https://xeye.io/lookup?lang=en" />
  <link rel="alternate" hreflang="x-default" href="https://xeye.io/lookup" />
  <link rel="stylesheet" href="/tools.css" />
  <link rel="stylesheet" href="/shell.css?v=intel-board-20261204" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body data-tool="lookup">
  ${shellOpen({ path: "/lookup", lang, current: "lookup", addr: address, chain })}
    ${body}
  ${shellClose()}
</body>
</html>`;
}

export function lookupPage(address: string, lang: Lang, chain = "ethereum"): string {
  const q = encodeURIComponent(address);
  const langQ = lang === "en" ? "&lang=en" : "";
  const safeChain = ["ethereum", "bsc", "polygon", "arbitrum", "base", "optimism"].includes(chain) ? chain : "ethereum";
  if (!address) {
    return lookupDocument(address, lang, safeChain, `<section class="section"><div class="wrap frame">
    <h1>${lang === "en" ? "Check a public address" : "查一个公开地址"}</h1>
    <p class="lede">${lang === "en" ? "Use the address bar above. An EVM address opens the checks here. Any other address opens Quantum Key Risk Check." : "用上面的地址栏。EVM 地址在这里选择检查，其他地址进入量子密钥风险检测。"}</p>
  </div></section>`, lang === "en" ? "Check an address — Xeye Labs" : "查一个地址 — Xeye Labs");
  }
  const cards = [
    [lang === "en" ? "Quantum Key Risk Check" : "量子密钥风险检测", lang === "en" ? "On-chain public key and Shor risk" : "公钥是否已上链，以及 Shor 风险", `/key?addr=${q}${langQ}`],
    [lang === "en" ? "Approvals" : "授权检查", lang === "en" ? "Who this address approved" : "这个地址授给了谁", `/approve?addr=${q}&chain=${safeChain}${langQ}`],
    [lang === "en" ? "Poisoning" : "地址投毒", lang === "en" ? "Look-alike counterparties" : "形似转账对手", `/poison?addr=${q}&chain=${safeChain}${langQ}`],
    [lang === "en" ? "Contract" : "合约检查", lang === "en" ? "Proxy and admin scan" : "代理和管理员速查", `/contract?addr=${q}&chain=${safeChain}${langQ}`],
  ];
  return lookupDocument(address, lang, safeChain, `<section class="section"><div class="wrap">
    <h1>${lang === "en" ? "This is an EVM address" : "这是一个 EVM 地址"}</h1>
    <p class="lede mono">${esc(address)}</p>
    <div class="cards">
      ${cards.map(([title, text, href]) => `<a class="card" data-shell href="${href}"><strong>${esc(title ?? "")}</strong><span>${esc(text ?? "")}</span><em>${lang === "en" ? "Open" : "打开"}</em></a>`).join("")}
    </div>
  </div></section>`, lang === "en" ? "Choose a check — Xeye Labs" : "选一个检查 — Xeye Labs");
}

export function toolLang(url: URL): Lang {
  return url.searchParams.get("lang") === "en" ? "en" : "zh";
}
