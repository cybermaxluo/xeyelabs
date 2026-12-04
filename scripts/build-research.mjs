import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, cpSync, rmSync } from "node:fs";
import path from "node:path";
import { Marked } from "marked";
import { DOCUMENTS, GUIDE_BYLINE, REVIEW_BYLINE, authorEntities, bylineFor, dataFiles, findForbidden, pageUrl, relatedTools, rewriteHref, scrubMarkdown } from "./research-lib.mjs";

const root = path.resolve(import.meta.dirname, "..");
const vendor = path.join(root, "vendor/exchange-research");
const outPages = path.join(root, "public/research/pages");
const fromArg = process.argv.indexOf("--from");
const from = fromArg >= 0 ? path.resolve(process.argv[fromArg + 1] ?? "") : "";

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

function copyTree(src, dest, extensions) {
  if (!statSync(src, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const file of walk(src)) {
    if (extensions && !extensions.some((ext) => file.endsWith(ext))) continue;
    const rel = path.relative(src, file);
    const target = path.join(dest, rel);
    mkdirSync(path.dirname(target), { recursive: true });
    cpSync(file, target);
  }
}

function readSource(rel) {
  return readFileSync(path.join(vendor, rel), "utf8");
}

if (from) {
  rmSync(vendor, { recursive: true, force: true });
  mkdirSync(vendor, { recursive: true });
  const commit = execFileSync("git", ["-C", from, "log", "-1", "--format=%H %cI"], { encoding: "utf8" }).trim();
  const [sha, iso] = commit.split(" ");
  writeFileSync(path.join(vendor, "source.json"), JSON.stringify({
    repository: "https://github.com/cybermaxluo/crypto-exchange-security-research",
    commit: sha,
    committedAt: iso,
  }, null, 2));
  const markdown = [
    "README.md",
    "README.zh-CN.md",
    ...DOCUMENTS.flatMap((doc) => [doc.zh, doc.en].filter(Boolean)),
  ];
  for (const rel of markdown) {
    const kind = rel.includes("architecture-guide") ? "guide" : rel.startsWith("README") ? "readme" : "review";
    const scrubbed = scrubMarkdown(readFileSync(path.join(from, rel), "utf8"), kind);
    const hits = findForbidden(scrubbed);
    if (hits.length) throw new Error(`${rel} still contains ${hits.join(", ")}`);
    const target = path.join(vendor, rel);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, scrubbed);
  }
  for (const rel of dataFiles()) {
    const target = path.join(vendor, rel);
    mkdirSync(path.dirname(target), { recursive: true });
    cpSync(path.join(from, rel), target);
  }
  rmSync(path.join(root, "public/research/media"), { recursive: true, force: true });
  copyTree(path.join(from, "assets"), path.join(root, "public/research/media"), [".png", ".jpg"]);
  copyTree(
    path.join(from, "docs/zh-CN/architecture-guide/assets"),
    path.join(root, "public/research/media/architecture"),
    [".png", ".jpg"]
  );
  const dataOut = path.join(root, "public/research/data");
  mkdirSync(dataOut, { recursive: true });
  for (const rel of dataFiles()) cpSync(path.join(vendor, rel), path.join(dataOut, path.basename(rel)));
}

const sourceMeta = JSON.parse(readFileSync(path.join(vendor, "source.json"), "utf8"));
const stats = JSON.parse(readSource("data/statistics.json"));
const modified = sourceMeta.committedAt.slice(0, 10);
const attackCount = (readSource("docs/zh-CN/attack-paths.md").match(/^## P\d/gm) ?? []).length;
const defenseCount = (readSource("docs/zh-CN/defense-matrix.md").match(/^\| D\d+ /gm) ?? []).length;
if (attackCount !== 6 || defenseCount !== 18) {
  throw new Error(`Expected 6 attack paths and 18 defense rows, got ${attackCount} and ${defenseCount}`);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function plainTitle(markdown) {
  return (markdown.match(/^#\s+(.+)$/m)?.[1] ?? "Research").replace(/[*_`[\]]/g, "").trim();
}

function descriptionOf(markdown) {
  const lines = markdown.split("\n");
  const parts = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("[") || trimmed.startsWith(">") || trimmed.startsWith("|") || trimmed.startsWith("!")) continue;
    if (trimmed.startsWith("**") && trimmed.endsWith("**")) continue;
    if (/^\*\*(作者|Authors)/.test(trimmed) || trimmed.includes("](")) continue;
    if (trimmed === REVIEW_BYLINE || trimmed === GUIDE_BYLINE) continue;
    parts.push(trimmed.replace(/[*_`[\]]/g, ""));
    if (parts.join(" ").length > 180) break;
  }
  return parts.join(" ").slice(0, 180);
}

function renderMarkdown(markdown, fromFile) {
  const toc = [];
  const seen = new Map();
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const plain = html.replace(/<[^>]+>/g, "");
        let id = plain.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}-]+/gu, "").replace(/-+/g, "-").replace(/^-|-$/g, "") || "section";
        const count = seen.get(id) ?? 0;
        seen.set(id, count + 1);
        if (count) id = `${id}-${count + 1}`;
        if (depth === 2 || depth === 3) toc.push({ depth, id, text: plain });
        return `<h${depth} id="${id}">${html}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const html = this.parser.parseInline(tokens);
        const mapped = rewriteHref(href, fromFile);
        const external = /^https?:/i.test(mapped);
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        const extra = external ? ` target="_blank" rel="noopener noreferrer"` : "";
        return `<a href="${escapeHtml(mapped)}"${titleAttr}${extra}>${html}</a>`;
      },
      image({ href, title, text }) {
        const mapped = rewriteHref(href, fromFile);
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        return `<img src="${escapeHtml(mapped)}" alt="${escapeHtml(text || "")}"${titleAttr} loading="lazy" decoding="async">`;
      },
      html({ text }) {
        return /^<br\s*\/?>$/i.test(text.trim()) ? "<br>" : escapeHtml(text);
      },
    },
  });
  const html = String(marked.parse(markdown)).replaceAll("<table>", '<div class="table-wrap"><table>').replaceAll("</table>", "</table></div>");
  return { html, toc };
}

function neighbors(doc, lang) {
  const series = DOCUMENTS.filter((item) => item.collection === doc.collection && (lang === "zh" || item.en));
  const index = series.findIndex((item) => item.id === doc.id);
  return { prev: index > 0 ? series[index - 1] : null, next: index >= 0 && index < series.length - 1 ? series[index + 1] : null };
}

function shell(opts) {
  const lang = opts.lang;
  const zhUrl = `https://xeye.io${opts.path}`;
  const enUrl = `${zhUrl}?lang=en`;
  const canonical = lang === "en" ? enUrl : zhUrl;
  const alternates = opts.hasEn
    ? `<link rel="alternate" hreflang="zh-CN" href="${zhUrl}" />
  <link rel="alternate" hreflang="en" href="${enUrl}" />
  <link rel="alternate" hreflang="x-default" href="${zhUrl}" />`
    : `<link rel="alternate" hreflang="zh-CN" href="${zhUrl}" />
  <link rel="alternate" hreflang="x-default" href="${zhUrl}" />`;
  const nav = [
    ["/", lang === "en" ? "Home" : "首页"],
    ["/key", "Key"],
    ["/approve", lang === "en" ? "Approvals" : "授权"],
    ["/poison", lang === "en" ? "Poisoning" : "投毒"],
    ["/contract", lang === "en" ? "Contract" : "合约"],
    ["/research", lang === "en" ? "Research" : "研究"],
  ].map(([href, label]) => {
    const url = lang === "en" && href !== "/" ? `${href}?lang=en` : href;
    const current = href === "/research" ? ` aria-current="page"` : "";
    return `<a href="${url}"${current}>${label}</a>`;
  }).join("");
  const langNav = opts.hasEn
    ? `<a href="${opts.path}" ${lang === "zh" ? 'aria-current="page"' : ""}>中文</a><a href="${opts.path}?lang=en" ${lang === "en" ? 'aria-current="page"' : ""}>EN</a>`
    : `<a href="${opts.path}" aria-current="page">中文</a><span class="hint">${lang === "en" ? "Chinese only" : "只有中文"}</span>`;
  const bounce = opts.hasEn
    ? `<script>(function(){try{var url=new URL(location.href);if(!url.searchParams.get("lang")&&localStorage.getItem("lang")==="en"){url.searchParams.set("lang","en");location.replace(url.toString());}}catch(e){}})();</script>`
    : "";
  const toc = opts.toc.length
    ? `<nav class="toc" aria-label="${lang === "en" ? "Contents" : "目录"}"><p>${lang === "en" ? "Contents" : "目录"}</p><ol>${opts.toc.map((item) => `<li class="d${item.depth}"><a href="#${item.id}">${escapeHtml(item.text)}</a></li>`).join("")}</ol></nav>`
    : "";
  const pager = `<nav class="pager">${opts.prev ? `<a href="${pageUrl(opts.prev.slug, lang)}">${lang === "en" ? "Previous" : "上一篇"}</a>` : "<span></span>"}${opts.next ? `<a href="${pageUrl(opts.next.slug, lang)}">${lang === "en" ? "Next" : "下一篇"}</a>` : "<span></span>"}</nav>`;
  const errata = lang === "en"
    ? `Corrections: <a href="https://github.com/cybermaxluo/crypto-exchange-security-research/issues">GitHub issues</a>. Third-party sources stay with their publishers.`
    : `勘误请发到 <a href="https://github.com/cybermaxluo/crypto-exchange-security-research/issues">GitHub issues</a>。第三方来源仍归原发布者。`;
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#070a09" />
  <title>${escapeHtml(opts.title)} — Xeye Labs</title>
  <meta name="description" content="${escapeHtml(opts.description)}" />
  <link rel="canonical" href="${canonical}" />
  ${alternates}
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Xeye Labs" />
  <meta property="og:title" content="${escapeHtml(opts.title)}" />
  <meta property="og:description" content="${escapeHtml(opts.description)}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:image" content="https://xeye.io/og-image.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@cybermaxluo" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="/tools.css" />
  <link rel="stylesheet" href="/research.css" />
  <script type="application/ld+json">${JSON.stringify(opts.jsonLd).replaceAll("<", "\\u003c")}</script>
  ${bounce}
</head>
<body>
  <header class="top"><div class="wrap top-inner">
    <a class="brand" href="${lang === "en" ? "/?lang=en" : "/"}"><img class="mark-eye" src="/favicon.svg" alt="" width="28" height="28" /><span class="word">XEYE</span></a>
    <span class="chip">RESEARCH</span>
    <nav class="lang" aria-label="language">${langNav}</nav>
  </div></header>
  <nav class="toolnav" aria-label="${lang === "en" ? "Tools" : "工具"}"><div class="wrap toolnav-inner">${nav}</div></nav>
  <main class="wrap article">
    <p class="crumbs">${opts.crumbs}</p>
    <p class="byline">${escapeHtml(opts.byline)}</p>
    <div class="doc">${toc}<article class="prose${opts.wide ? " wide" : ""}">${opts.body}</article></div>
    ${opts.related}
    ${pager}
    <p class="errata">${errata}</p>
  </main>
</body>
</html>`;
}

function articleJson(title, description, pathName, lang, crumbs, authors) {
  const url = `https://xeye.io${pathName}${lang === "en" ? "?lang=en" : ""}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        headline: title,
        description,
        url,
        inLanguage: lang === "en" ? "en" : "zh-CN",
        datePublished: modified,
        dateModified: modified,
        isPartOf: { "@id": "https://xeye.io/#website" },
        author: authors,
        publisher: { "@type": "Organization", "@id": "https://xeye.io/#organization", name: "Xeye Labs", url: "https://xeye.io/" },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          item: item.item,
        })),
      },
    ],
  };
}

function writePage(file, html) {
  const hits = findForbidden(html);
  if (hits.length) throw new Error(`${file} contains ${hits.join(", ")}`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, html);
}

const manifestPages = [];

for (const doc of DOCUMENTS) {
  for (const lang of doc.en ? ["zh", "en"] : ["zh"]) {
    const source = lang === "en" ? doc.en : doc.zh;
    const markdown = readSource(source);
    const title = plainTitle(markdown);
    const description = descriptionOf(markdown);
    const rendered = renderMarkdown(markdown, source);
    const { prev, next } = neighbors(doc, lang);
    const pathName = `/research/${doc.slug}`;
    const home = lang === "en" ? "https://xeye.io/?lang=en" : "https://xeye.io/";
    const research = lang === "en" ? "https://xeye.io/research?lang=en" : "https://xeye.io/research";
    const crumbs = [
      { name: lang === "en" ? "Home" : "首页", item: home },
      { name: lang === "en" ? "Research" : "研究", item: research },
    ];
    if (doc.collection === "guide" && doc.id !== "architecture") {
      crumbs.push({ name: lang === "en" ? "Architecture guide" : "安全架构指南", item: "https://xeye.io/research/architecture" });
    }
    crumbs.push({ name: title, item: `https://xeye.io${pathName}${lang === "en" ? "?lang=en" : ""}` });
    const html = shell({
      lang,
      path: pathName,
      title,
      description,
      hasEn: Boolean(doc.en),
      toc: rendered.toc,
      body: rendered.html,
      byline: bylineFor(doc.collection),
      related: relatedTools(doc.id, lang),
      prev,
      next,
      crumbs: crumbs.map((item, index) => `${index ? " / " : ""}<a href="${item.item.replace("https://xeye.io", "") || "/"}">${escapeHtml(item.name)}</a>`).join(""),
      jsonLd: articleJson(title, description, pathName, lang, crumbs, authorEntities(doc.collection)),
    });
    const asset = `/research/pages/${lang}/${doc.slug}.html`;
    writePage(path.join(root, "public", asset), html);
    let entry = manifestPages.find((item) => item.path === pathName);
    if (!entry) {
      entry = { path: pathName, zh: null, en: null };
      manifestPages.push(entry);
    }
    entry[lang] = asset;
  }
}

function hub(lang) {
  const total = stats.all.total_usd_million.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const zh = lang !== "en";
  const title = zh ? "交易所安全研究" : "Exchange security research";
  const description = zh
    ? `公开案例目录 ${stats.registry_n} 条，其中 ${stats.all.n} 起有估值，合计 ${total} 百万美元。另有安全架构指南。样本不是普查。`
    : `${stats.registry_n} public records, ${stats.all.n} with a valued loss totaling ${total} million USD, plus an architecture guide. The sample is not a census.`;
  const review = DOCUMENTS.filter((item) => item.collection === "review");
  const guide = DOCUMENTS.filter((item) => item.collection === "guide");
  const cards = (items) => items.map((item) => {
    const label = plainTitle(readSource(lang === "en" && item.en ? item.en : item.zh)) + (lang === "en" && !item.en ? " (中文)" : "");
    const href = lang === "en" && item.en ? pageUrl(item.slug, "en") : pageUrl(item.slug, "zh");
    return `<a class="card" href="${href}"><strong>${escapeHtml(label)}</strong><em>${zh ? "阅读" : "Read"}</em></a>`;
  }).join("");
  const downloads = dataFiles().map((rel) => {
    const name = path.basename(rel);
    return `<li><a href="/research/data/${name}">${name}</a></li>`;
  }).join("");
  const body = `<h1>${title}</h1>
<p class="lede">${zh
    ? "两套内容放在一起。安全架构指南顺着交易所的业务链路写设计和验收。十年攻防复盘从公开事件看防线在哪一环失效。"
    : "Two collections. The architecture guide follows an exchange's business path. The ten-year review uses public incidents to see where a defense failed."}</p>
<ul class="stats">
  <li><b>${stats.registry_n}</b><span>${zh ? "条目录记录" : "registry records"}</span></li>
  <li><b>${stats.all.n}</b><span>${zh ? "起有估值的事件" : "valued incidents"}</span></li>
  <li><b>${total}</b><span>${zh ? "百万美元，名义估值" : "million USD, nominal"}</span></li>
  <li><b>${stats.source_n}</b><span>${zh ? "项来源" : "sources"}</span></li>
  <li><b>${attackCount}</b><span>${zh ? "条攻击路径" : "attack paths"}</span></li>
  <li><b>${defenseCount}</b><span>${zh ? "项防御建设" : "defense workstreams"}</span></li>
</ul>
<p>${zh
    ? `统计截至 ${stats.as_of}。金额是事发时的名义美元估值，未扣除冻结、追回或赔付，也不是审计后的净损失。目录更容易收录大额和披露充分的事件，不能当成全部攻击的普查，也不能用来计算发生率。其中一部分记录目前只有索引。防御矩阵里的建设项是待验证的建议，不代表已经完成生产验收。`
    : `Figures are as of ${stats.as_of}. Amounts are nominal US dollars at the time of the incident. They are not reduced by freezes, recoveries, or reimbursement, and they are not an audited net loss. The registry is easier to fill with large, well-disclosed events. It is not a census and it does not support an incident rate. Some records are index-only. Defense items are proposals to validate, not evidence that a production control already passed.`}</p>
<h2>${zh ? "十年攻防复盘" : "Ten-year review"}</h2>
<p>${zh ? `中文和英文都有。署名 ${REVIEW_BYLINE}。` : `Chinese and English. ${REVIEW_BYLINE}.`}</p>
<div class="cards">${cards(review)}</div>
<h2>${zh ? "安全架构指南" : "Architecture guide"}</h2>
<p>${zh ? `总导读和七篇专题。这一套目前只有中文。署名 ${GUIDE_BYLINE}。` : `Overview and seven chapters. This collection is in Chinese only. ${GUIDE_BYLINE}.`}</p>
<div class="cards">${cards(guide)}</div>
<h2>${zh ? "数据" : "Data"}</h2>
<ul>${downloads}</ul>`;
  const dataset = {
    "@type": "Dataset",
    name: zh ? "交易所安全案例目录" : "Exchange security case registry",
    description,
    url: zh ? "https://xeye.io/research" : "https://xeye.io/research?lang=en",
    creator: { "@id": "https://xeye.io/#organization" },
    datePublished: stats.as_of,
    dateModified: modified,
    temporalCoverage: `2016/${stats.as_of}`,
    distribution: dataFiles().map((rel) => ({
      "@type": "DataDownload",
      encodingFormat: rel.endsWith(".json") ? "application/json" : "text/csv",
      contentUrl: `https://xeye.io/research/data/${path.basename(rel)}`,
    })),
  };
  const crumbs = [
    { name: zh ? "首页" : "Home", item: zh ? "https://xeye.io/" : "https://xeye.io/?lang=en" },
    { name: zh ? "研究" : "Research", item: zh ? "https://xeye.io/research" : "https://xeye.io/research?lang=en" },
  ];
  const jsonLd = articleJson(title, description, "/research", lang, crumbs, authorEntities("review"));
  jsonLd["@graph"].splice(1, 0, dataset);
  jsonLd["@graph"][0]["@type"] = "Article";
  return shell({
    lang,
    path: "/research",
    title,
    description,
    hasEn: true,
    toc: [],
    wide: true,
    byline: "Xeye Labs",
    body,
    related: "",
    prev: null,
    next: null,
    crumbs: crumbs.map((item, index) => `${index ? " / " : ""}<a href="${item.item.replace("https://xeye.io", "") || "/"}">${escapeHtml(item.name)}</a>`).join(""),
    jsonLd,
  });
}

writePage(path.join(outPages, "zh/index.html"), hub("zh"));
writePage(path.join(outPages, "en/index.html"), hub("en"));
manifestPages.unshift({ path: "/research", zh: "/research/pages/zh/index.html", en: "/research/pages/en/index.html" });

writeFileSync(path.join(root, "src/routes/research-manifest.json"), JSON.stringify({
  sourceCommit: sourceMeta.commit,
  dateModified: modified,
  pages: manifestPages,
}, null, 2));

const sitemapPath = path.join(root, "public/sitemap.xml");
let sitemap = readFileSync(sitemapPath, "utf8");
const block = manifestPages.map((page) => {
  const loc = `https://xeye.io${page.path}`;
  const urls = [loc];
  if (page.en) urls.push(`${loc}?lang=en`);
  return urls.map((url) => {
    const en = page.en
      ? `\n    <xhtml:link rel="alternate" hreflang="en" href="${loc}?lang=en"/>`
      : "";
    return `  <url>
    <loc>${url}</loc>
    <lastmod>${modified}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>${page.path === "/research" ? "0.8" : "0.6"}</priority>
    <xhtml:link rel="alternate" hreflang="zh-CN" href="${loc}"/>${en}
    <xhtml:link rel="alternate" hreflang="x-default" href="${loc}"/>
  </url>`;
  }).join("\n");
}).join("\n");
const wrapped = `<!-- research:start -->\n${block}\n  <!-- research:end -->`;
if (sitemap.includes("<!-- research:start -->")) {
  sitemap = sitemap.replace(/<!-- research:start -->[\s\S]*<!-- research:end -->/, wrapped);
} else {
  sitemap = sitemap.replace("</urlset>", `${wrapped}\n</urlset>`);
}
writeFileSync(sitemapPath, sitemap);
console.log(`research pages: ${manifestPages.length}, modified ${modified}, commit ${sourceMeta.commit}`);
