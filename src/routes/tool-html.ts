type Lang = "zh" | "en";
type ToolId = "approve" | "poison" | "contract";

type ToolCopy = {
  id: ToolId;
  title: Record<Lang, string>;
  description: Record<Lang, string>;
  h1: Record<Lang, string>;
  lede: Record<Lang, string>;
  hint: Record<Lang, string>;
  button: Record<Lang, string>;
  faq: Array<{ q: Record<Lang, string>; a: Record<Lang, string> }>;
};

const NAV: Array<{ href: string; zh: string; en: string; id?: ToolId | "key" }> = [
  { href: "/", zh: "首页", en: "Home" },
  { href: "/key", zh: "Key", en: "Key", id: "key" },
  { href: "/approve", zh: "授权", en: "Approvals", id: "approve" },
  { href: "/poison", zh: "投毒", en: "Poisoning", id: "poison" },
  { href: "/contract", zh: "合约", en: "Contract", id: "contract" },
];

const TOOLS: Record<ToolId, ToolCopy> = {
  approve: {
    id: "approve",
    title: { zh: "代币授权风险检查 — Xeye Labs", en: "Token approval risk check — Xeye Labs" },
    description: {
      zh: "只读查看一个 EVM 地址在以太坊、BNB Chain、Polygon、Arbitrum、Base、Optimism 上授出的 ERC-20 与 setApprovalForAll。标出无限授权和超过 180 天的授权。不签名，不撤销。",
      en: "Read-only list of ERC-20 and setApprovalForAll approvals from an EVM address on Ethereum, BNB Chain, Polygon, Arbitrum, Base, and Optimism. Flags unlimited and 180-day-old approvals. No signature and no revoke.",
    },
    h1: { zh: "代币授权风险检查", en: "Token approval risk check" },
    lede: {
      zh: "看这个地址还授给了谁。无限额度、很久没动过的授权会标出来。撤销请到 revoke.cash 或区块浏览器，本页不构造交易。",
      en: "See who this address still approves. Unlimited and long-idle approvals are flagged. Revoke on revoke.cash or a block explorer. This page does not build a transaction.",
    },
    hint: { zh: "只提交公开地址。不连接钱包。", en: "Sends only a public address. No wallet connection." },
    button: { zh: "检查授权", en: "Check approvals" },
    faq: [
      {
        q: { zh: "数据从哪来？", en: "Where does the data come from?" },
        a: {
          zh: "Approval 和 ApprovalForAll 日志来自各链的 Blockscout 公开索引；BNB Chain 在没有索引时会跳过，除非配置了 ETHERSCAN_API_KEY。仍大于 0 的 ERC-20 额度会再用公开 RPC 的 allowance() 复核。",
          en: "Approval and ApprovalForAll logs come from each chain's public Blockscout index. BNB Chain is skipped when that index is missing, unless ETHERSCAN_API_KEY is set. A still-positive ERC-20 allowance is rechecked with allowance() on a public RPC.",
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
      zh: "只读对照一个地址最近的转账对手，标出前 4 后 4 位相同的形似地址、0 金额转入、仿冒常见代币，以及公开索引里的骗局标签。不连接钱包。",
      en: "Read-only comparison of an address's recent counterparties. Flags look-alikes with the same 4-character prefix and suffix, zero-value incoming transfers, fake famous-token symbols, and public scam labels. No wallet connection.",
    },
    h1: { zh: "地址投毒与钓鱼检测", en: "Address poisoning and phishing detection" },
    lede: {
      zh: "投毒是先转一笔 0 金额或灰尘，让钱包历史里出现一个开头和结尾都很像的地址。之后有人从历史里复制，钱就到了别人手里。",
      en: "Poisoning plants a zero-value or dust transfer so the wallet history shows an address with the same head and tail. Copying from history then sends funds to someone else.",
    },
    hint: { zh: "只看公开转账。不读取私钥。", en: "Reads public transfers only. No private key." },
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
      zh: "只读查看一个 EVM 合约是否为 EIP-1967 代理、owner 是普通地址还是多签或时间锁、Sourcify 是否有源码，以及字节码里有没有 mint、pause、blacklist、手续费、upgradeTo、任意调用等选择器。这不是审计。",
      en: "Read-only check of an EVM contract for an EIP-1967 proxy, whether owner is an EOA, multisig, or timelock, Sourcify verification, and bytecode selectors such as mint, pause, blacklist, fees, upgradeTo, and arbitrary call. This is not an audit.",
    },
    h1: { zh: "合约风险速查", en: "Contract risk quick-scan" },
    lede: {
      zh: "用公开 RPC 读代码、存储槽和 owner()。结果是启发式提示，不能代替审计或形式化验证。",
      en: "Public RPCs supply the code, storage slots, and owner(). The result is a heuristic, not a substitute for an audit.",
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

function nav(lang: Lang, current: ToolId): string {
  return NAV.map((item) => {
    const href = lang === "en" && item.href !== "/" ? `${item.href}?lang=en` : item.href;
    const label = lang === "en" ? item.en : item.zh;
    const currentAttr = item.id === current ? ' aria-current="page"' : "";
    return `<a href="${href}"${currentAttr}>${esc(label)}</a>`;
  }).join("");
}

export function toolPage(id: ToolId, lang: Lang): string {
  const tool = TOOLS[id];
  const page = `https://xeye.io/${id}`;
  const en = `${page}?lang=en`;
  const canonical = lang === "en" ? en : page;
  const chainSelect =
    id === "contract"
      ? `<select name="chain" aria-label="${lang === "en" ? "Chain" : "链"}">
          <option value="ethereum">Ethereum</option>
          <option value="bsc">BNB Chain</option>
          <option value="polygon">Polygon</option>
          <option value="arbitrum">Arbitrum</option>
          <option value="base">Base</option>
          <option value="optimism">Optimism</option>
        </select>`
      : `<input type="hidden" name="chain" value="ethereum" />`;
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
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="/tools.css" />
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
  <header class="top">
    <div class="wrap top-inner">
      <a class="brand" href="${lang === "en" ? "/?lang=en" : "/"}">
        <img class="mark-eye" src="/favicon.svg" alt="" width="28" height="28" />
        <span class="word">XEYE</span>
      </a>
      <span class="chip">${id.toUpperCase()}</span>
      <nav class="lang" aria-label="language">
        <a href="/${id}" ${lang === "zh" ? 'aria-current="page"' : ""} onclick="try{localStorage.setItem('lang','zh')}catch(e){}">中文</a>
        <a href="/${id}?lang=en" ${lang === "en" ? 'aria-current="page"' : ""} onclick="try{localStorage.setItem('lang','en')}catch(e){}">EN</a>
      </nav>
    </div>
  </header>
  <nav class="toolnav" aria-label="${lang === "en" ? "Tools" : "工具"}"><div class="wrap toolnav-inner">${nav(lang, id)}</div></nav>
  <main>
    <section class="hero"><div class="wrap frame">
      <p class="kicker">Xeye Labs</p>
      <h1>${esc(tool.h1[lang])}</h1>
      <p class="lede">${esc(tool.lede[lang])}</p>
      <form class="form" id="scan" action="/${id}" method="get">
        <input name="address" required autocomplete="off" spellcheck="false" placeholder="0x…" />
        ${chainSelect}
        <button type="submit">${esc(tool.button[lang])}</button>
      </form>
      <p class="hint">${esc(tool.hint[lang])}</p>
    </div></section>
    <section class="section"><div class="wrap" id="out"></div></section>
    <section class="section"><div class="wrap faq">
      <h2>${lang === "en" ? "Questions" : "问题"}</h2>
      ${tool.faq.map((item) => `<details><summary>${esc(item.q[lang])}</summary><p>${esc(item.a[lang])}</p></details>`).join("")}
    </div></section>
  </main>
  <footer class="site"><div class="wrap foot">
    <span>${lang === "en" ? "Read-only. No wallet, no seed phrase, no private key." : "只读。不连接钱包，不读取助记词或私钥。"}</span>
    <a href="${lang === "en" ? "/?lang=en" : "/"}">Xeye Labs</a>
    <a href="/llms.txt">llms.txt</a>
  </div></footer>
  <script src="/tools/app.js"></script>
</body>
</html>`;
}

export function lookupPage(address: string, lang: Lang): string {
  const q = encodeURIComponent(address);
  const langQ = lang === "en" ? "&lang=en" : "";
  const home = lang === "en" ? "/?lang=en" : "/";
  if (!address) {
    return `<!doctype html>
<html lang="${lang === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>${lang === "en" ? "Check an address — Xeye Labs" : "查一个地址 — Xeye Labs"}</title>
  <link rel="stylesheet" href="/tools.css" />
</head>
<body>
  <header class="top"><div class="wrap top-inner"><a class="brand" href="${home}"><img class="mark-eye" src="/favicon.svg" alt="" width="28" height="28" /><span class="word">XEYE</span></a></div></header>
  <main class="section"><div class="wrap frame">
    <h1>${lang === "en" ? "Check a public address" : "查一个公开地址"}</h1>
    <form class="form" action="/lookup" method="get">
      <input name="address" required placeholder="bc1… / 0x… / Solana" />
      ${lang === "en" ? '<input type="hidden" name="lang" value="en" />' : ""}
      <button type="submit">${lang === "en" ? "Continue" : "继续"}</button>
    </form>
  </div></main>
</body>
</html>`;
  }
  const cards = [
    ["Key", lang === "en" ? "Public key exposure" : "公钥是否已上链", `/key?address=${q}${langQ}`],
    [lang === "en" ? "Approvals" : "授权", lang === "en" ? "Who this address approved" : "这个地址授给了谁", `/approve?address=${q}${langQ}`],
    [lang === "en" ? "Poisoning" : "投毒", lang === "en" ? "Look-alike counterparties" : "形似转账对手", `/poison?address=${q}${langQ}`],
    [lang === "en" ? "Contract" : "合约", lang === "en" ? "Proxy and admin scan" : "代理和管理员速查", `/contract?address=${q}${langQ}`],
  ];
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>${lang === "en" ? "Choose a check — Xeye Labs" : "选一个检查 — Xeye Labs"}</title>
  <link rel="stylesheet" href="/tools.css" />
</head>
<body>
  <header class="top"><div class="wrap top-inner"><a class="brand" href="${home}"><img class="mark-eye" src="/favicon.svg" alt="" width="28" height="28" /><span class="word">XEYE</span></a></div></header>
  <main class="section"><div class="wrap">
    <h1>${lang === "en" ? "This is an EVM address" : "这是一个 EVM 地址"}</h1>
    <p class="lede mono">${esc(address)}</p>
    <div class="cards">
      ${cards.map(([title, text, href]) => `<a class="card" href="${href}"><strong>${esc(title ?? "")}</strong><span>${esc(text ?? "")}</span><em>${lang === "en" ? "Open" : "打开"}</em></a>`).join("")}
    </div>
  </div></main>
</body>
</html>`;
}

export function toolLang(url: URL): Lang {
  return url.searchParams.get("lang") === "en" ? "en" : "zh";
}
