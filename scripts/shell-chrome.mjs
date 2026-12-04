const ITEMS = [
  { id: "key", href: "/key", zh: "量子密钥风险检测", en: "Quantum Key Risk Check" },
  { id: "approve", href: "/approve", zh: "授权检查", en: "Approvals" },
  { id: "poison", href: "/poison", zh: "地址投毒", en: "Poisoning" },
  { id: "contract", href: "/contract", zh: "合约检查", en: "Contract" },
  { id: "lookup", href: "/lookup", zh: "地址查询", en: "Lookup" },
  { id: "migrate", href: "/migrate", zh: "抗量子迁移", en: "Quantum-Safe Migration" },
  { id: "intel", href: "/intel", zh: "钱包安全情报", en: "Wallet Security Intel" },
  { id: "research", href: "/research", zh: "研究", en: "Research" },
];

const CHAINS = [
  ["ethereum", "Ethereum"],
  ["bsc", "BNB Chain"],
  ["polygon", "Polygon"],
  ["arbitrum", "Arbitrum"],
  ["base", "Base"],
  ["optimism", "Optimism"],
];

function esc(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function bi(zh, en) {
  return `<span class="zh">${esc(zh)}</span><span class="en">${esc(en)}</span>`;
}

export function railHtml(current) {
  const links = ITEMS.map((item) => {
    const on = item.id === current ? ' aria-current="page"' : "";
    return `<a data-shell data-nav="${item.id}" href="${item.href}"${on}>${bi(item.zh, item.en)}</a>`;
  }).join("");
  return `<nav class="rail" aria-label="工具集">${links}</nav>`;
}

export function shellTopHtml({ path, lang, addr = "", chain = "ethereum" }) {
  const base = path || "/";
  const zhHref = base;
  const enHref = `${base}${base.includes("?") ? "&" : "?"}lang=en`;
  const options = CHAINS.map(([value, label]) => {
    const selected = value === chain ? " selected" : "";
    return `<option value="${value}"${selected}>${label}</option>`;
  }).join("");
  const langField = lang === "en" ? '<input type="hidden" name="lang" value="en" />' : "";
  return `<header class="shell-top">
  <a class="shell-brand" data-shell href="${lang === "en" ? "/?lang=en" : "/"}"><img class="shell-logo" src="/logo.svg?v=wordmark-20261204" alt="Xeye" width="110" height="40" /><span class="shell-labs">LABS</span></a>
  <form id="shared-query" class="shared" action="${esc(base)}" method="get">
    <label for="shared-addr">${bi("地址", "Address")}</label>
    <input id="shared-addr" name="addr" value="${esc(addr)}" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="0x…" />
    <select name="chain" aria-label="chain">${options}</select>
    ${langField}
    <button type="submit">${bi("查询", "Check")}</button>
  </form>
  <a class="shell-github" href="https://github.com/cybermaxluo/xeyelabs" target="_blank" rel="noopener noreferrer" aria-label="Xeye Labs on GitHub" title="GitHub"><img src="/github.svg" alt="" width="20" height="20" /></a>
  <nav class="shell-lang" aria-label="language">
    <a data-shell data-lang-link="zh" href="${esc(zhHref)}" ${lang === "zh" ? 'aria-current="page"' : ""}>中文</a>
    <a data-shell data-lang-link="en" href="${esc(enHref)}" ${lang === "en" ? 'aria-current="page"' : ""}>EN</a>
  </nav>
</header>`;
}

export function intelStripHtml() {
  return `<div id="intel-strip" class="intel-strip" hidden></div>`;
}

export function intelBoardHtml() {
  return `<aside id="intel-board" class="intel-board" aria-labelledby="intel-board-title">
  <p id="intel-board-title" class="intel-board-title"><span class="zh">情报公告栏</span><span class="en">Intel Board</span></p>
  <p class="intel-board-empty"><span class="zh">目前没有新的钱包安全情报。</span><span class="en">No wallet-security notes right now.</span></p>
  <a class="intel-board-all" href="/intel"><span class="zh">全部情报</span><span class="en">All intel</span></a>
</aside>`;
}

export function shellOpen({ path, lang, current, addr, chain }) {
  return `<a class="skip" href="#shell-main"><span class="zh">跳到正文</span><span class="en">Skip to content</span></a>
${shellTopHtml({ path, lang, addr, chain })}
${intelStripHtml()}
<div class="app-shell">
${railHtml(current)}
<main id="shell-main">`;
}

export function shellClose() {
  return `</main>
${intelBoardHtml()}
</div>
<script src="/shell.js"></script>`;
}

const CARRY = new Set(["/key", "/approve", "/poison", "/contract", "/lookup", "/migrate"]);
const CHAIN_PATHS = new Set(["/approve", "/poison", "/contract", "/lookup"]);

export function carryQuery(pathname, search, addr, chain, lang) {
  const url = new URL(pathname + (search || ""), "https://xeye.io");
  if (lang === "en" && !url.searchParams.has("lang")) url.searchParams.set("lang", "en");
  if (lang !== "en") url.searchParams.delete("lang");
  if (CARRY.has(url.pathname)) {
    if (addr && !url.searchParams.get("addr") && !url.searchParams.get("address")) url.searchParams.set("addr", addr);
    if (chain && CHAIN_PATHS.has(url.pathname) && !url.searchParams.get("chain")) url.searchParams.set("chain", chain);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
