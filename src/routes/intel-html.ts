import { shellClose, shellOpen } from "../../scripts/shell-chrome.mjs";
import { PAGE_SIZE, filterItems, type AlertItem, type Feed, type Severity } from "../alerts";

type Lang = "zh" | "en";

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function mmdd(date: string): string {
  return date.slice(5, 10);
}

function text(item: AlertItem, lang: Lang, zh: keyof AlertItem, en: keyof AlertItem): string {
  return String(lang === "en" ? item[en] : item[zh]);
}

export function linkify(value: string): string {
  const escaped = esc(value);
  return escaped.replace(/(?:https:\/\/xeye\.io)?(\/(?:approve|poison|contract|key|migrate|lookup|intel)(?:\/[A-Za-z0-9_-]+)?)/g, (full, path: string) => {
    if (!full.startsWith("/") && !full.startsWith("https://xeye.io/")) return full;
    return `<a href="${path}">${path}</a>`;
  });
}

function steps(item: AlertItem, lang: Lang): string {
  const list = lang === "en" ? item.action_en : item.action_zh;
  return `<ol>${list.map((step) => `<li>${linkify(step)}</li>`).join("")}</ol>`;
}

function severityLabel(severity: Severity, lang: Lang): string {
  if (lang === "en") return severity === "high" ? "High" : severity === "medium" ? "Medium" : "Info";
  return severity === "high" ? "高" : severity === "medium" ? "中" : "提示";
}

function sourceLinks(item: AlertItem): string {
  return item.sources
    .map((href) => `<a href="${esc(href)}" target="_blank" rel="nofollow noopener noreferrer">${esc(href.replace(/^https:\/\//, ""))}</a>`)
    .join("");
}

export function renderTicker(items: AlertItem[], lang: Lang): string {
  const links = items
    .map((item) => {
      const title = esc(text(item, lang, "title_zh", "title_en"));
      return `<a href="/intel/${item.id}${lang === "en" ? "?lang=en" : ""}"><span class="dot ${item.severity}" aria-hidden="true"></span><time datetime="${esc(item.date)}">${mmdd(item.date)}</time><span>${title}</span><span class="at">@${esc(item.source_handle)}</span></a>`;
    })
    .join("");
  const label = lang === "en" ? "Wallet Security Intel" : "钱包安全情报";
  return `<div id="alert-ticker" class="ticker" role="region" aria-label="${label}"><div class="ticker-track">${links}</div></div>`;
}

export function renderLatest(items: AlertItem[], lang: Lang): string {
  const cards = items.slice(0, 3).map((item) => renderCard(item, lang, true)).join("");
  const title = lang === "en" ? "Latest intel" : "最新情报";
  const more = lang === "en" ? "All notes" : "全部";
  const href = lang === "en" ? "/intel?lang=en" : "/intel";
  return `<section id="latest-intel" class="section"><div class="wrap"><div class="section-head"><h2>${title}</h2><a href="${href}">${more}</a></div><div class="intel-list">${cards}</div></div></section>`;
}

export function applyHomeFeed(html: string, feed: Feed, lang: Lang): string {
  if (!feed.items.length) return html;
  const ticker = renderTicker(feed.items.slice(0, 12), lang);
  const latest = renderLatest(feed.items, lang);
  return html
    .replace('<div id="alert-ticker" class="ticker" hidden></div>', ticker)
    .replace('<section id="latest-intel" class="section" hidden></section>', latest);
}

function renderCard(item: AlertItem, lang: Lang, compact: boolean): string {
  const href = `/intel/${item.id}${lang === "en" ? "?lang=en" : ""}`;
  const title = esc(text(item, lang, "title_zh", "title_en"));
  const what = esc(text(item, lang, "what_zh", "what_en"));
  const who = esc(text(item, lang, "who_zh", "who_en"));
  const affected = item.affected.map((name) => `<span>${esc(name)}</span>`).join("");
  const labels = lang === "en"
    ? { what: "What happened", who: "Who is affected", action: "What to do", source: "Sources" }
    : { what: "发生了什么", who: "谁会受影响", action: "你该怎么做", source: "来源" };
  const body = compact
    ? `<p>${what}</p>`
    : `<h3>${labels.what}</h3><p>${what}</p><h3>${labels.who}</h3><p>${who}</p><h3>${labels.action}</h3>${steps(item, lang)}<h3>${labels.source}</h3><p class="sources">${sourceLinks(item)}</p>`;
  return `<article class="intel-card" id="${esc(item.id)}">
    <p class="intel-meta"><span class="dot ${item.severity}" aria-hidden="true"></span><span>${severityLabel(item.severity, lang)}</span><time datetime="${esc(item.date)}">${esc(item.date.slice(0, 10))}</time><span class="affected">${affected}</span></p>
    <h2><a href="${href}">${title}</a></h2>
    ${body}
  </article>`;
}

function pageChrome(lang: Lang, path: string, title: string, description: string, canonical: string, body: string, jsonLd?: unknown): string {
  const zh = path;
  const en = `${path}${path.includes("?") ? "&" : "?"}lang=en`;
  const headLd = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : "";
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(canonical)}" />
  <link rel="alternate" hreflang="zh-CN" href="https://xeye.io${zh}" />
  <link rel="alternate" hreflang="en" href="https://xeye.io${en}" />
  <link rel="alternate" hreflang="x-default" href="https://xeye.io${zh}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Xeye Labs" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonical)}" />
  <meta property="og:image" content="https://xeye.io/og-image.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="/tools.css" />
  <link rel="stylesheet" href="/shell.css" />
  ${headLd}
</head>
<body data-tool="intel">
  ${shellOpen({ path, lang, current: "intel", addr: "", chain: "ethereum" })}
    ${body}
  ${shellClose()}
</body>
</html>`;
}

function filterForm(lang: Lang, severity: string, chain: string): string {
  const sev = [
    ["all", lang === "en" ? "All levels" : "全部级别"],
    ["high", lang === "en" ? "High" : "高"],
    ["medium", lang === "en" ? "Medium" : "中"],
    ["info", lang === "en" ? "Info" : "提示"],
  ];
  const chains = [
    ["all", lang === "en" ? "All chains" : "全部链"],
    ["ethereum", "Ethereum"],
    ["bsc", "BNB Chain"],
    ["polygon", "Polygon"],
    ["arbitrum", "Arbitrum"],
    ["base", "Base"],
    ["optimism", "Optimism"],
    ["bitcoin", "Bitcoin"],
    ["solana", "Solana"],
  ];
  const opt = (list: string[][], current: string) => list.map(([value, label]) => `<option value="${value}"${value === current ? " selected" : ""}>${label}</option>`).join("");
  const langField = lang === "en" ? '<input type="hidden" name="lang" value="en" />' : "";
  return `<form class="intel-filter" action="/intel" method="get">
    <label>${lang === "en" ? "Level" : "级别"} <select name="severity">${opt(sev, severity || "all")}</select></label>
    <label>${lang === "en" ? "Chain" : "链"} <select name="chain">${opt(chains, chain || "all")}</select></label>
    ${langField}
    <button type="submit">${lang === "en" ? "Filter" : "筛选"}</button>
  </form>`;
}

export function intelListPage(feed: Feed, lang: Lang, severity: string, chain: string, page: number): string {
  const filtered = filterItems(feed.items, severity, chain);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(Math.max(page, 1), pages);
  const slice = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const title = lang === "en" ? "Wallet Security Intel — Xeye Labs" : "钱包安全情报 — Xeye Labs";
  const description = lang === "en"
    ? "Plain-language notes on phishing, drainers, malicious approvals, address poisoning, fake airdrops, and wallet or front-end compromises that affect ordinary users."
    : "写给普通用户的钱包安全事件：钓鱼、盗币、恶意授权、地址投毒、假空投，以及钱包或前端被掉包。";
  const query = (nextPage: number) => {
    const params = new URLSearchParams();
    if (lang === "en") params.set("lang", "en");
    if (severity && severity !== "all") params.set("severity", severity);
    if (chain && chain !== "all") params.set("chain", chain);
    if (nextPage > 1) params.set("page", String(nextPage));
    const text = params.toString();
    return text ? `/intel?${text}` : "/intel";
  };
  const empty = filtered.length
    ? ""
    : `<p class="empty">${lang === "en" ? "No notes match this filter." : feed.items.length ? "这个筛选下没有条目。" : "目前没有新的钱包安全情报。"}</p>`;
  const pager = pages > 1
    ? `<nav class="pager" aria-label="${lang === "en" ? "pages" : "分页"}">${current > 1 ? `<a href="${query(current - 1)}">${lang === "en" ? "Newer" : "更新的"}</a>` : "<span></span>"}${current < pages ? `<a href="${query(current + 1)}">${lang === "en" ? "Older" : "更早的"}</a>` : "<span></span>"}</nav>`
    : "";
  const body = `<section class="section"><div class="wrap">
    <h1>${lang === "en" ? "Wallet Security Intel" : "钱包安全情报"}</h1>
    <p class="lede">${description}</p>
    ${filterForm(lang, severity, chain)}
    ${empty}
    <div class="intel-list">${slice.map((item) => renderCard(item, lang, false)).join("")}</div>
    ${pager}
  </div></section>`;
  const canonical = `https://xeye.io${query(current)}`;
  const indexed = current === 1 && (!severity || severity === "all") && (!chain || chain === "all");
  const html = pageChrome(lang, "/intel", title, description, indexed ? (lang === "en" ? "https://xeye.io/intel?lang=en" : "https://xeye.io/intel") : canonical, body);
  if (!indexed) return html.replace("<meta name=\"description\"", "<meta name=\"robots\" content=\"noindex\" />\n  <meta name=\"description\"");
  return html;
}

export function intelArticlePage(item: AlertItem, lang: Lang, updated: string | null): string {
  const title = `${text(item, lang, "title_zh", "title_en")} — Xeye Labs`;
  const description = text(item, lang, "what_zh", "what_en");
  const path = `/intel/${item.id}`;
  const canonical = lang === "en" ? `https://xeye.io${path}?lang=en` : `https://xeye.io${path}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: text(item, lang, "title_zh", "title_en"),
    description,
    datePublished: item.date,
    dateModified: updated || item.date,
    inLanguage: lang === "en" ? "en" : "zh-CN",
    url: canonical,
    mainEntityOfPage: canonical,
    author: { "@type": "Organization", name: "Xeye Labs", url: "https://xeye.io/" },
    publisher: { "@type": "Organization", name: "Xeye Labs", url: "https://xeye.io/" },
    isPartOf: { "@id": "https://xeye.io/#website" },
  };
  const body = `<section class="section"><div class="wrap">${renderCard(item, lang, false)}<p class="back"><a href="${lang === "en" ? "/intel?lang=en" : "/intel"}">${lang === "en" ? "All notes" : "返回情报列表"}</a></p></div></section>`;
  return pageChrome(lang, path, title, description, canonical, body, jsonLd);
}

export function intelSitemap(items: AlertItem[]): string {
  return items.map((item) => {
    const lastmod = item.date.slice(0, 10);
    const zh = `https://xeye.io/intel/${item.id}`;
    const en = `${zh}?lang=en`;
    const links = `<xhtml:link rel="alternate" hreflang="zh-CN" href="${zh}"/><xhtml:link rel="alternate" hreflang="en" href="${en}"/><xhtml:link rel="alternate" hreflang="x-default" href="${zh}"/>`;
    return `  <url><loc>${zh}</loc><lastmod>${lastmod}</lastmod>${links}</url>\n  <url><loc>${en}</loc><lastmod>${lastmod}</lastmod>${links}</url>`;
  }).join("\n");
}
