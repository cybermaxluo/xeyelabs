const ITEMS = [
  { id: "key", href: "/key", zh: "Xeye Key", en: "Xeye Key" },
  { id: "approve", href: "/approve", zh: "授权检查", en: "Approvals" },
  { id: "poison", href: "/poison", zh: "地址投毒", en: "Poisoning" },
  { id: "contract", href: "/contract", zh: "合约检查", en: "Contract" },
  { id: "lookup", href: "/lookup", zh: "地址查询", en: "Lookup" },
  { id: "research", href: "/research", zh: "研究", en: "Research" },
];

const SOON = [{ zh: "抗量子迁移", en: "Quantum-safe migration" }];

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
  const soon = SOON.map((item) => `<span class="rail-soon" aria-disabled="true">${bi(item.zh, item.en)}</span>`).join("");
  return `<nav class="rail" aria-label="工具集">${links}${soon}</nav>`;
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
  <a class="shell-brand" data-shell href="${lang === "en" ? "/?lang=en" : "/"}"><img src="/favicon.svg" alt="" width="28" height="28" /><span class="shell-word">XEYE</span><span class="shell-labs">LABS</span></a>
  <form id="shared-query" class="shared" action="${esc(base)}" method="get">
    <label for="shared-addr">${bi("地址", "Address")}</label>
    <input id="shared-addr" name="addr" value="${esc(addr)}" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="0x…" />
    <select name="chain" aria-label="chain">${options}</select>
    ${langField}
    <button type="submit">${bi("查询", "Check")}</button>
  </form>
  <nav class="shell-lang" aria-label="language">
    <a data-shell data-lang-link="zh" href="${esc(zhHref)}" ${lang === "zh" ? 'aria-current="page"' : ""}>中文</a>
    <a data-shell data-lang-link="en" href="${esc(enHref)}" ${lang === "en" ? 'aria-current="page"' : ""}>EN</a>
  </nav>
</header>`;
}

export function shellOpen({ path, lang, current, addr, chain }) {
  return `<a class="skip" href="#shell-main"><span class="zh">跳到正文</span><span class="en">Skip to content</span></a>
${shellTopHtml({ path, lang, addr, chain })}
<div class="app-shell">
${railHtml(current)}
<main id="shell-main">`;
}

export function shellClose() {
  return `</main>
</div>
<script src="/shell.js"></script>`;
}

const CARRY = new Set(["/key", "/approve", "/poison", "/contract", "/lookup"]);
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
