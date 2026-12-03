import {
  chainStats,
  chainTitle,
  createEntry,
  diffStats,
  findPreviousSameQuery,
  formatScanTime,
  matchesHistoryQuery,
  readHistory,
  removeHistory,
  upsertHistory,
  writeHistory,
} from "./history.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const COPY = {
  zh: {
    theme: "深色", themeBack: "浅色", clear: "清空", confirm: "确认清空",
    scan: "开始检测", scanning: "查询公开节点…", copied: "已复制", copyFail: "复制失败",
    saved: "已写入扫描历史", replay: "正在回看，未重新请求", rescan: "重新扫描",
    first: "这是该查询的第一次记录。", same: "与上次相同查询相比，结论没有变化。",
    emptyHist: "还没有记录。完成一次检测后会出现在这里。",
    emptyRes: "还没有结果。粘贴地址或点示例，然后开始检测。",
    filterEmpty: "这个筛选下没有地址。",
    invalid: "格式无法识别", dropped: "有无法识别的行，已跳过。",
    needAddr: "请先输入可识别的地址。", needDomain: "请输入域名。", needRepo: "请输入 owner/repo。",
    noCbom: "还没有 CBOM。", downloaded: "已开始下载",
    histCleared: "历史已清空", upstream: "上游暂时不可用或被限流。请稍后再试。",
    why: "这是什么意思", next: "接下来可以做",
    open: "展开",
    cols: ["地址", "网络", "结论", "余额 / 备注", ""],
    algCols: ["类别", "算法或位置", "说明"],
    kinds: { chain: "链上", domain: "域名", github: "仓库" },
    stats: (s) => `${s.total || 0} 个 · 暴露 ${s.exposed || 0} · 安全 ${s.protected || 0}`,
    scoreLine: (n) => `准备度 ${n}`,
    names: { exposed: "暴露", protected: "安全", contract: "合约", total: "数量", score: "分数" },
    demo: "批量示例",
    shareTitle: "公钥暴露自查",
    ct: (n) => `CT 日志条目 ${n}。workerd 读到的是公开日志，不是原始 ClientHello。`,
    branch: (b, n) => `默认分支 ${b} · 已读文件 ${n}`,
  },
  en: {
    theme: "Dark", themeBack: "Light", clear: "Clear", confirm: "Confirm clear",
    scan: "Scan", scanning: "Querying public nodes…", copied: "Copied", copyFail: "Copy failed",
    saved: "Saved to history", replay: "Replay only, no new request", rescan: "Scan again",
    first: "First record for this query.", same: "Unchanged versus the previous scan of this query.",
    emptyHist: "No scans yet. A finished check will show up here.",
    emptyRes: "No results yet. Paste an address or use a demo, then scan.",
    filterEmpty: "Nothing in this filter.",
    invalid: "Unrecognized", dropped: "Unrecognized lines were skipped.",
    needAddr: "Enter at least one recognized address.", needDomain: "Enter a domain.", needRepo: "Enter owner/repo.",
    noCbom: "No CBOM yet.", downloaded: "Download started",
    histCleared: "History cleared", upstream: "The upstream API is unavailable or rate-limited.",
    why: "What this means", next: "What to do",
    open: "Details",
    cols: ["Address", "Network", "Verdict", "Balance / note", ""],
    algCols: ["Class", "Algorithm or path", "Note"],
    kinds: { chain: "On-chain", domain: "Domain", github: "Repo" },
    stats: (s) => `${s.total || 0} · exposed ${s.exposed || 0} · safe ${s.protected || 0}`,
    scoreLine: (n) => `Readiness ${n}`,
    names: { exposed: "exposed", protected: "safe", contract: "contracts", total: "count", score: "score" },
    demo: "Batch",
    shareTitle: "Public-key exposure check",
    ct: (n) => `${n} CT log entries. workerd read public logs, not a raw ClientHello.`,
    branch: (b, n) => `Default branch ${b} · files read ${n}`,
  },
};

const VERDICT = {
  zh: {
    EXPOSED_BY_DESIGN: "按设计公开",
    EXPOSED_SPENT: "已暴露",
    PROTECTED_HASH_ONLY: "仅哈希",
    CONTRACT_CHECK_OWNERS: "合约 / 多签",
    NO_ACTIVITY: "无活动",
  },
  en: {
    EXPOSED_BY_DESIGN: "Exposed by design",
    EXPOSED_SPENT: "Exposed",
    PROTECTED_HASH_ONLY: "Hash only",
    CONTRACT_CHECK_OWNERS: "Contract",
    NO_ACTIVITY: "No activity",
  },
};

const WHY = {
  zh: {
    btc_taproot: "bc1p 是 Taproot。调整后的公钥直接记在链上，不需要先花出。",
    btc_spent: "这个地址已经花出过 UTXO。花费时的签名公开了 secp256k1 公钥。",
    btc_hash: "只收到过币，还没有花出。链上目前是公钥哈希，不是公钥本身。第一次签名会改变这一点。",
    btc_none: "公开浏览器上看不到入账或花费。不能据此声称密钥安全，只能说明还没有链上活动。",
    evm_spent: "至少一条 EVM 链上的 nonce 大于 0。一次 secp256k1 签名会在全部 EVM 链上暴露同一把公钥。",
    evm_hash: "六条链的 nonce 都是 0，也没有合约字节码。地址看起来还没广播过交易。链下 Permit 仍然可能已经签过。",
    contract: "eth_getCode 不是空的。合约没有私钥，风险在 Owner 和签名者的 EOA 上。",
    sol: "Solana 地址就是 Ed25519 公钥，按设计公开。",
  },
  en: {
    btc_taproot: "bc1p is Taproot. The tweaked public key is on-chain without a prior spend.",
    btc_spent: "This address has spent a UTXO. That signature published the secp256k1 public key.",
    btc_hash: "Coins were received and never spent. The chain currently has a hash, not the raw key. The first signature changes that.",
    btc_none: "Explorers show no funding and no spend. That is absence of activity, not a proof the key is safe.",
    evm_spent: "Nonce is above zero on at least one EVM chain. One secp256k1 signature exposes that key on every EVM chain.",
    evm_hash: "Nonce is zero on all six chains and there is no contract code. No broadcast transaction is visible. An off-chain Permit can still exist.",
    contract: "eth_getCode is not empty. The contract has no private key. Risk sits with the owner EOAs.",
    sol: "A Solana address is the Ed25519 public key.",
  },
};

const NEXT = {
  zh: {
    btc_taproot: ["新建从未花出的 bc1q 冷地址。", "一次性转入，找零不要回到这个 bc1p。", "不要继续用这把密钥签名。"],
    btc_spent: ["停用这个已花费地址。", "新建 bc1q，一次性转入，不复用找零。", "以后每个收款地址只用一次。"],
    evm_spent: ["新建从未发过交易的接收地址，或迁到多签。", "日常签名用单独的热钱包。", "不要从冷地址签 Permit。"],
    contract: ["列出 Safe / 合约的全部 Owner。", "把 Owner 地址贴进本工具再查。", "换掉已经暴露的签名者。"],
    sol: ["接受公钥已经公开这一事实。", "大额持仓拆到隔离账户。", "关注 Winternitz Vault 一类抗量子方案。"],
    hash: ["在第一次花费前，哈希仍多挡一层。", "不要为了授权去链下签名。", "大额资金可迁到新的未花费地址。"],
    none: ["如果这是冷地址，保持零交易。", "不要为了“试一次”去签名。", "收款可以继续，花费会改变结论。"],
  },
  en: {
    btc_taproot: ["Create a never-spent bc1q cold address.", "Move funds once. Do not send change back to this bc1p.", "Stop signing with this key."],
    btc_spent: ["Retire the spent address.", "Use a new bc1q and do not reuse change.", "Use each receive address once."],
    evm_spent: ["Create a never-sent receive address, or move to a multisig.", "Use a separate hot wallet for daily signatures.", "Do not sign Permits from the cold address."],
    contract: ["List every owner of the Safe or contract.", "Paste those owners into this tool.", "Replace signers that are already exposed."],
    sol: ["Treat the public key as already public.", "Split large holdings across isolated accounts.", "Track post-quantum vault designs such as Winternitz Vault."],
    hash: ["Until the first spend, the hash is an extra barrier.", "Do not sign off-chain authorizations from it.", "Large balances can move to a fresh unspent address."],
    none: ["If this is cold storage, keep the transaction count at zero.", "Do not sign just to test.", "Receiving is fine. Spending changes the verdict."],
  },
};

let lang = new URL(location.href).searchParams.get("lang") || localStorage.getItem("lang") || "zh";
if (lang !== "en" && lang !== "zh") lang = "zh";
const t = () => COPY[lang];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  $("#toasts").appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function applyLang() {
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  $$("[data-en]").forEach((el) => {
    if (!el.dataset.zh) el.dataset.zh = el.textContent.trim();
    el.textContent = lang === "en" ? el.dataset.en : el.dataset.zh;
  });
  $$("[data-en-placeholder]").forEach((el) => {
    if (!el.dataset.zhPlaceholder) el.dataset.zhPlaceholder = el.getAttribute("placeholder") || "";
    el.placeholder = lang === "en" ? el.dataset.enPlaceholder : el.dataset.zhPlaceholder;
  });
  $("#lang-zh").setAttribute("aria-pressed", String(lang === "zh"));
  $("#lang-en").setAttribute("aria-pressed", String(lang === "en"));
  const dark = document.documentElement.dataset.theme === "dark";
  $("#theme-toggle").textContent = dark ? t().themeBack : t().theme;
  localStorage.setItem("lang", lang);
  renderChips();
  renderHistory();
  if (currentResults.length) renderResults(currentResults);
}

function setTheme(next) {
  document.documentElement.dataset.theme = next;
  localStorage.setItem("theme", next);
  $("#theme-toggle").textContent = next === "dark" ? t().themeBack : t().theme;
}
const savedTheme = localStorage.getItem("theme");
if (savedTheme === "dark" || savedTheme === "light") document.documentElement.dataset.theme = savedTheme;
$("#theme-toggle").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
$("#lang-zh").onclick = () => { lang = "zh"; applyLang(); };
$("#lang-en").onclick = () => { lang = "en"; applyLang(); };

function showTab(which) {
  const chain = which === "chain";
  $("#panel-chain").hidden = !chain;
  $("#panel-pqc").hidden = chain;
  $("#tab-chain").setAttribute("aria-selected", String(chain));
  $("#tab-pqc").setAttribute("aria-selected", String(!chain));
}
$("#tab-chain").onclick = () => showTab("chain");
$("#tab-pqc").onclick = () => showTab("pqc");

function showSub(which) {
  const domain = which === "domain";
  $("#subpanel-domain").hidden = !domain;
  $("#subpanel-repo").hidden = domain;
  $("#sub-domain").setAttribute("aria-pressed", String(domain));
  $("#sub-repo").setAttribute("aria-pressed", String(!domain));
}
$("#sub-domain").onclick = () => showSub("domain");
$("#sub-repo").onclick = () => showSub("repo");

function isBTC(a) { return /^(1|3|bc1q|bc1p)[a-z0-9]{20,}$/i.test(a); }
function isEVM(a) { return /^0x[a-f0-9]{40}$/i.test(a); }
function isSOL(a) { return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a); }
function btcKind(a) {
  if (/^bc1p/i.test(a)) return "BTC Taproot";
  if (/^bc1q/i.test(a)) return "BTC SegWit";
  if (/^1/.test(a)) return "BTC P2PKH";
  if (/^3/.test(a)) return "BTC P2SH";
  return "BTC";
}
function splitLines(text) {
  return text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 25);
}
function recognized(lines) {
  return lines.filter((v) => isBTC(v) || isEVM(v) || isSOL(v));
}

const DEMOS = () => [
  { label: "BTC Taproot", value: "bc1p5cyxnuxmeuwuvkwfem96lxxss9mds5t9w3xv2s" },
  { label: "BTC SegWit", value: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh" },
  { label: "EVM", value: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" },
  { label: "Solana", value: "So11111111111111111111111111111111111111112" },
  { label: t().demo, value: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh\n0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045\nSo11111111111111111111111111111111111111112" },
];
const DOMAIN_DEMOS = ["cloudflare.com", "github.com", "vercel.com"];
const REPO_DEMOS = ["expressjs/express", "open-quantum-safe/liboqs"];

function renderChips() {
  const box = $("#addr-chips");
  box.innerHTML = "";
  DEMOS().forEach((demo) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = demo.label;
    b.onclick = () => {
      $("#addr-input").value = demo.value;
      $("#addr-input").dispatchEvent(new Event("input"));
      $("#addr-input").focus();
    };
    box.appendChild(b);
  });
  fillChipRow($("#domain-chips"), DOMAIN_DEMOS, (v) => { $("#domain-input").value = v; });
  fillChipRow($("#repo-chips"), REPO_DEMOS, (v) => { $("#repo-input").value = v; });
}
function fillChipRow(box, values, onClick) {
  box.innerHTML = "";
  values.forEach((v) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = v;
    b.onclick = () => onClick(v);
    box.appendChild(b);
  });
}

$("#addr-input").addEventListener("input", () => {
  const lines = splitLines($("#addr-input").value);
  $("#addr-counter").textContent = `${lines.length} / 25`;
  const det = $("#detected");
  det.innerHTML = "";
  lines.forEach((v, i) => {
    let label = t().invalid;
    let cls = "warn";
    if (isBTC(v)) { label = btcKind(v); cls = /Taproot/.test(label) ? "bad" : ""; }
    else if (isEVM(v)) { label = "EVM"; cls = ""; }
    else if (isSOL(v)) { label = "Solana"; cls = "bad"; }
    const row = document.createElement("div");
    row.className = "detect-line";
    row.innerHTML = `<span>${i + 1}. ${esc(v)}</span><span class="badge ${cls}">${esc(label)}</span>`;
    det.appendChild(row);
  });
});
$("#clear-addrs").onclick = () => {
  $("#addr-input").value = "";
  $("#addr-input").dispatchEvent(new Event("input"));
};
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    const active = document.activeElement;
    if (active === $("#addr-input") || active === $("#domain-input") || active === $("#repo-input") || active === document.body) {
      if (!$("#panel-chain").hidden) $("#check-btn").click();
      else if (!$("#subpanel-domain").hidden) $("#domain-btn").click();
      else $("#repo-btn").click();
    }
  }
});

let currentResults = [];
let currentFilter = "all";
let currentEntry = null;

function category(r) {
  if (r.verdict === "CONTRACT_CHECK_OWNERS") return "contract";
  if (r.verdict === "EXPOSED_BY_DESIGN" || r.verdict === "EXPOSED_SPENT") return "exposed";
  return "protected";
}
function badgeClass(r) {
  const c = category(r);
  if (c === "exposed") return "bad";
  if (c === "contract") return "warn";
  return "ok";
}
function whyKey(r) {
  if (r.chain === "sol") return "sol";
  if (r.chain === "btc" && r.verdict === "EXPOSED_BY_DESIGN") return "btc_taproot";
  if (r.chain === "btc" && r.verdict === "EXPOSED_SPENT") return "btc_spent";
  if (r.chain === "btc" && r.verdict === "PROTECTED_HASH_ONLY") return "btc_hash";
  if (r.chain === "btc") return "btc_none";
  if (r.verdict === "CONTRACT_CHECK_OWNERS") return "contract";
  if (r.verdict === "EXPOSED_SPENT" || r.verdict === "EXPOSED_BY_DESIGN") return "evm_spent";
  if (r.verdict === "NO_ACTIVITY") return "none";
  return "evm_hash";
}
function nextKey(r) {
  const w = whyKey(r);
  if (w === "btc_taproot" || w === "btc_spent" || w === "evm_spent" || w === "contract" || w === "sol") return w === "evm_spent" ? "evm_spent" : w;
  if (w === "btc_none" || w === "none") return "none";
  return "hash";
}
function chainLabel(r) {
  if (r.chain === "btc") return /^bc1p/i.test(r.address) ? "BTC Taproot" : /^bc1q/i.test(r.address) ? "BTC SegWit" : "Bitcoin";
  if (r.chain === "sol") return "Solana";
  return "EVM";
}
function noteFor(r) {
  if (r.chain === "btc" && r.confirmedBtc != null) return `${Number(r.confirmedBtc).toFixed(8)} BTC`;
  if (r.chain === "evm") return "6 chains";
  return "Ed25519";
}
function formatEth(hex) {
  try {
    if (!hex || hex === "0x") return "0";
    const v = BigInt(hex);
    const base = 10n ** 18n;
    const whole = v / base;
    const frac = (v % base).toString().padStart(18, "0").slice(0, 4);
    return `${whole}.${frac}`;
  } catch {
    return "–";
  }
}
function checkState() {
  try { return JSON.parse(localStorage.getItem("pqc.checks.v1") || "{}"); } catch { return {}; }
}
function setCheck(id, on) {
  const all = checkState();
  all[id] = on;
  localStorage.setItem("pqc.checks.v1", JSON.stringify(all));
}

function renderResults(results) {
  currentResults = results.slice();
  const totals = chainStats(results);
  $("#k-total").textContent = String(totals.total);
  $("#k-exposed").textContent = String(totals.exposed);
  $("#k-protected").textContent = String(totals.protected);
  $("#k-contracts").textContent = String(totals.contract);
  const wrap = $("#addr-result");
  const filtered = currentFilter === "all" ? results : results.filter((r) => category(r) === currentFilter);
  if (!results.length) {
    wrap.innerHTML = `<div class="empty"><strong>${esc(t().emptyRes)}</strong></div>`;
    return;
  }
  if (!filtered.length) {
    wrap.innerHTML = `<div class="empty">${esc(t().filterEmpty)}</div>`;
    return;
  }
  const head = t().cols.map((c) => `<span>${esc(c)}</span>`).join("");
  wrap.innerHTML = `<div class="rtable"><div class="rhead">${head}</div>${filtered.map((r, i) => rowHtml(r, i)).join("")}</div>`;
  $$(".rrow", wrap).forEach((btn) => {
    btn.onclick = () => {
      const detail = btn.nextElementSibling;
      const open = detail.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
    };
  });
  $$("[data-copy]", wrap).forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(btn.getAttribute("data-copy") || "").then(() => toast(t().copied)).catch(() => toast(t().copyFail));
    };
  });
  $$("[data-step]", wrap).forEach((box) => {
    const saved = checkState();
    box.checked = Boolean(saved[box.dataset.step]);
    box.onchange = () => setCheck(box.dataset.step, box.checked);
  });
}
function rowHtml(r, i) {
  const label = VERDICT[lang][r.verdict] || r.verdict;
  const why = WHY[lang][whyKey(r)] || "";
  const steps = NEXT[lang][nextKey(r)] || [];
  const stepHtml = steps.map((step, n) => {
    const id = `${r.address}:${n}`;
    return `<label><input type="checkbox" data-step="${esc(id)}" /><span>${esc(step)}</span></label>`;
  }).join("");
  const detail = r.chain === "evm" ? evmTable(r) : btcOrSol(r);
  return `<button type="button" class="rrow" aria-expanded="false">
      <span class="addr" title="${esc(r.address)}">${esc(r.address)}</span>
      <span class="net">${esc(chainLabel(r))}</span>
      <span><span class="badge ${badgeClass(r)}">${esc(label)}</span></span>
      <span class="bal num">${esc(noteFor(r))}</span>
      <span class="x" data-copy="${esc(r.address)}" title="${esc(t().copied)}">⧉</span>
    </button>
    <div class="detail">
      <p class="why"><strong>${esc(t().why)}</strong><br />${esc(why)}</p>
      ${detail}
      <div><strong>${esc(t().next)}</strong><div class="checks">${stepHtml}</div></div>
    </div>`;
}
function evmTable(r) {
  const names = ["ethereum", "base", "arbitrum", "optimism", "polygon", "bsc"];
  const rows = names.map((name) => {
    const info = (r.evmDetails || []).find((x) => x.chain === name) || {};
    const delegated = typeof info.code === "string" && info.code.toLowerCase().startsWith("0xef0100");
    const code = info.error ? info.error : delegated ? "EIP-7702" : info.code && info.code !== "0x" ? "contract" : "0x";
    const nonce = typeof info.nonce === "number" ? String(info.nonce) : "–";
    const bal = info.balance ? formatEth(info.balance) : "–";
    return `<tr><td>${esc(name)}</td><td class="num">${esc(nonce)}</td><td class="num">${esc(code)}</td><td class="num">${esc(bal)}</td></tr>`;
  }).join("");
  return `<table class="mini"><thead><tr><th>Chain</th><th>nonce</th><th>code</th><th>ETH-equiv</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function btcOrSol(r) {
  if (r.chain === "btc") {
    return `<table class="mini"><tbody><tr><td>confirmed</td><td class="num">${esc(r.confirmedBtc != null ? Number(r.confirmedBtc).toFixed(8) : "–")} BTC</td></tr><tr><td>verdict</td><td class="num">${esc(r.verdict)}</td></tr></tbody></table>`;
  }
  return `<table class="mini"><tbody><tr><td>curve</td><td class="num">Ed25519</td></tr><tr><td>verdict</td><td class="num">${esc(r.verdict)}</td></tr></tbody></table>`;
}

$("#kpis").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]");
  if (!btn) return;
  currentFilter = btn.dataset.filter;
  $$("#kpis .kpi").forEach((k) => k.setAttribute("aria-pressed", String(k === btn)));
  renderResults(currentResults);
});

function skeletons(n) {
  $("#addr-result").innerHTML = Array.from({ length: Math.min(n, 4) }, () => `<div class="skel"></div>`).join("");
}

$("#check-btn").onclick = async () => {
  const lines = splitLines($("#addr-input").value);
  const ok = recognized(lines);
  if (!ok.length) { toast(t().needAddr); return; }
  if (ok.length !== lines.length) toast(t().dropped);
  const btn = $("#check-btn");
  btn.disabled = true;
  btn.textContent = t().scanning;
  $("#scan-progress").classList.add("on");
  skeletons(ok.length);
  try {
    const res = await fetch(`/api/check?lang=${lang}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ addresses: ok }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      $("#addr-result").innerHTML = `<div class="empty">${esc(data.message || data.error || t().upstream)}</div>`;
      return;
    }
    const results = data.results || [];
    renderResults(results);
    const entry = recordHistory({
      kind: "chain",
      title: chainTitle(ok),
      query: ok.join("\n"),
      stats: chainStats(results),
      payload: { results },
    });
    showBanner(entry, true);
    toast(t().saved);
  } catch {
    $("#addr-result").innerHTML = `<div class="empty">${esc(t().upstream)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = t().scan;
    $("#scan-progress").classList.remove("on");
  }
};

function showBanner(entry, live) {
  currentEntry = entry;
  const prev = findPreviousSameQuery(historyItems, entry);
  const changes = diffStats(prev?.stats, entry.stats);
  const delta = !prev ? t().first : changes.length
    ? changes.map((c) => `${t().names[c.key] || c.key} ${c.from} → ${c.to}`).join(" · ")
    : t().same;
  const time = formatScanTime(entry.at, lang);
  const banner = $("#result-banner");
  banner.hidden = false;
  banner.innerHTML = `<div><strong>${esc(live ? t().saved : t().replay)}</strong> · ${esc(time.abs)}<p>${esc(delta)}</p></div><button type="button" class="ghost" id="rescan-history">${esc(t().rescan)}</button>`;
  $("#rescan-history").onclick = () => {
    $("#addr-input").value = entry.query;
    $("#addr-input").dispatchEvent(new Event("input"));
    showTab("chain");
    $("#check-btn").click();
  };
}

let historyItems = readHistory(localStorage);
let activeHistoryId = null;
let historyFilter = "all";
let historyQuery = "";

function persistHistory() {
  try { historyItems = writeHistory(localStorage, historyItems); }
  catch {
    historyItems = historyItems.slice(0, 8);
    try { writeHistory(localStorage, historyItems); } catch { /* quota */ }
  }
}
function recordHistory(partial) {
  const entry = createEntry(partial);
  historyItems = upsertHistory(historyItems, entry);
  persistHistory();
  activeHistoryId = entry.id;
  renderHistory();
  return entry;
}
function renderHistory() {
  const list = $("#history-list");
  const filtered = historyItems.filter((item) => (historyFilter === "all" || item.kind === historyFilter) && matchesHistoryQuery(item, historyQuery));
  if (!filtered.length) {
    list.innerHTML = `<div class="empty">${esc(t().emptyHist)}</div>`;
    return;
  }
  list.innerHTML = filtered.map((item) => {
    const time = formatScanTime(item.at, lang);
    const stat = item.kind === "chain" ? t().stats(item.stats || {}) : t().scoreLine(item.stats?.score ?? "–");
    return `<div class="hitem ${item.id === activeHistoryId ? "active" : ""}" data-hid="${esc(item.id)}" role="button" tabindex="0">
      <span class="badge">${esc(t().kinds[item.kind] || item.kind)}</span>
      <span class="when">${esc(time.rel)} · ${esc(time.abs)}</span>
      <span class="q" title="${esc(item.query)}">${esc(item.title)}</span>
      <span class="hmeta"><span>${esc(stat)}</span><button type="button" class="x" data-del="${esc(item.id)}">×</button></span>
    </div>`;
  }).join("");
}
$("#history-search").addEventListener("input", () => { historyQuery = $("#history-search").value; renderHistory(); });
$("#history-filters").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-hfilter]");
  if (!btn) return;
  historyFilter = btn.dataset.hfilter;
  $$("#history-filters .chip").forEach((c) => c.setAttribute("aria-pressed", String(c === btn)));
  renderHistory();
});
let clearArmed = false;
$("#history-clear").onclick = () => {
  if (!historyItems.length) return;
  if (!clearArmed) {
    clearArmed = true;
    $("#history-clear").textContent = t().confirm;
    setTimeout(() => { clearArmed = false; $("#history-clear").textContent = t().clear; }, 2500);
    return;
  }
  historyItems = [];
  activeHistoryId = null;
  persistHistory();
  renderHistory();
  toast(t().histCleared);
};
$("#history-list").addEventListener("click", (e) => {
  const del = e.target.closest("[data-del]");
  if (del) {
    const id = del.dataset.del;
    historyItems = removeHistory(historyItems, id);
    if (activeHistoryId === id) activeHistoryId = null;
    persistHistory();
    renderHistory();
    return;
  }
  const itemEl = e.target.closest("[data-hid]");
  if (!itemEl) return;
  const item = historyItems.find((x) => x.id === itemEl.dataset.hid);
  if (item) openHistory(item);
});
function openHistory(item) {
  activeHistoryId = item.id;
  renderHistory();
  if (item.kind === "chain") {
    showTab("chain");
    $("#addr-input").value = item.query;
    $("#addr-input").dispatchEvent(new Event("input"));
    renderResults(item.payload?.results || []);
    showBanner(item, false);
    return;
  }
  showTab("pqc");
  if (item.kind === "domain") {
    showSub("domain");
    $("#domain-input").value = item.query;
    paintDomain(item.payload || {}, false);
  } else {
    showSub("repo");
    $("#repo-input").value = item.query;
    paintRepo(item.payload || {}, false);
  }
}

function grade(score) {
  if (score >= 90) return { g: "A", label: lang === "zh" ? "高" : "High" };
  if (score >= 75) return { g: "B", label: lang === "zh" ? "较好" : "Good" };
  if (score >= 60) return { g: "C", label: lang === "zh" ? "一般" : "Fair" };
  return { g: "D", label: lang === "zh" ? "偏低" : "Low" };
}
function setMeter(scoreId, barId, gradeId, score) {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  const g = grade(s);
  $(scoreId).textContent = String(s);
  $(barId).style.width = `${s}%`;
  $(gradeId).textContent = `${g.g} · ${g.label}`;
}
function domainScore(data) {
  let score = 40;
  if ((data.ctEntriesChecked || 0) > 0) score += 10;
  if ((data.algorithms || []).some((a) => /ML-|Kyber|Dilithium|oqs/i.test(a.alg || ""))) score += 35;
  if ((data.algorithms || []).some((a) => /RSA|ECDSA|Ed25519/i.test(a.alg || ""))) score -= 15;
  return Math.max(0, Math.min(100, score));
}
function paintDomain(data, live) {
  const score = typeof data.readinessScore === "number" ? data.readinessScore : domainScore(data);
  setMeter("#domain-score", "#domain-bar", "#domain-grade", score);
  const algs = data.algorithms || [];
  const rows = [
    ["PQC", algs.filter((a) => /ML-|Kyber|Dilithium|oqs/i.test(a.alg || "")).map((a) => a.alg).join(", ") || "–", live ? "" : ""],
    ["RSA / ECC", algs.filter((a) => /RSA|ECDSA|Ed25519|P-256|secp256k1/i.test(a.alg || "")).map((a) => a.alg).join(", ") || "–", ""],
  ];
  $("#alg-table").innerHTML = `<thead><tr>${t().algCols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
  const notes = (data.notes || []).map((n) => `<div>${esc(n)}</div>`).join("");
  const replay = live ? "" : `<div>${esc(t().replay)}</div>`;
  $("#domain-notes").innerHTML = `${replay}<div>${esc(t().ct(data.ctEntriesChecked || 0))}</div>${notes}`;
  return score;
}
$("#domain-btn").onclick = async () => {
  const domain = $("#domain-input").value.trim();
  if (!domain) { toast(t().needDomain); return; }
  $("#domain-btn").disabled = true;
  try {
    const res = await fetch("/api/pqc/domain", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ domain }) });
    const data = await res.json();
    if (!res.ok || data.error) { $("#domain-notes").textContent = data.error || t().upstream; return; }
    const score = paintDomain(data, true);
    recordHistory({ kind: "domain", title: domain, query: domain, stats: { score, total: data.ctEntriesChecked || 0 }, payload: { ...data, readinessScore: score } });
    toast(t().saved);
  } catch {
    $("#domain-notes").textContent = t().upstream;
  } finally {
    $("#domain-btn").disabled = false;
  }
};

let lastCbom = null;
function paintRepo(data, live) {
  lastCbom = data.cbom || null;
  setMeter("#repo-score", "#repo-bar", "#repo-grade", data.readinessScore || 0);
  $("#repo-meta").textContent = `${live ? "" : `${t().replay}. `}${t().branch(data.defaultBranch || "–", data.filesScanned ?? "–")}`;
  const weak = (data.weakFindings || []).slice(0, 40);
  const pqc = (data.pqcFindings || []).slice(0, 40);
  const body = [
    ...weak.map((s) => ["RSA / ECC / weak", String(s).split(" :: ")[0], String(s).split(" :: ")[1] || ""]),
    ...pqc.map((s) => ["PQC", String(s).split(" :: ")[0], String(s).split(" :: ")[1] || ""]),
  ];
  $("#finding-table").innerHTML = `<thead><tr>${t().algCols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${body.length ? body.map((r) => `<tr>${r.map((c) => `<td class="mono">${esc(c)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="3">–</td></tr>`}</tbody>`;
  $("#checklist").innerHTML = (data.checklist || []).map((text, i) => {
    const pri = i < 2 ? "P0" : i < 4 ? "P1" : "P2";
    const cls = i < 2 ? "bad" : i < 4 ? "warn" : "ok";
    return `<div class="banner"><span class="badge ${cls}">${pri}</span><span>${esc(text)}</span></div>`;
  }).join("");
}
$("#repo-btn").onclick = async () => {
  const repo = $("#repo-input").value.trim();
  if (!repo) { toast(t().needRepo); return; }
  $("#repo-btn").disabled = true;
  $("#repo-meta").textContent = t().scanning;
  try {
    const res = await fetch("/api/pqc/github", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ repo }) });
    const data = await res.json();
    if (!res.ok || data.error) { $("#repo-meta").textContent = data.error || t().upstream; return; }
    paintRepo(data, true);
    recordHistory({ kind: "github", title: repo, query: repo, stats: { score: data.readinessScore || 0, total: data.filesScanned || 0 }, payload: data });
    toast(t().saved);
  } catch {
    $("#repo-meta").textContent = t().upstream;
  } finally {
    $("#repo-btn").disabled = false;
  }
};
$("#download-cbom").onclick = () => {
  if (!lastCbom) { toast(t().noCbom); return; }
  const blob = new Blob([JSON.stringify(lastCbom, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "cbom.cdx.json";
  a.click();
  URL.revokeObjectURL(url);
  toast(t().downloaded);
};
$("#copy-cbom").onclick = () => {
  if (!lastCbom) { toast(t().noCbom); return; }
  navigator.clipboard.writeText(JSON.stringify(lastCbom, null, 2)).then(() => toast(t().copied)).catch(() => toast(t().copyFail));
};

function summaryText() {
  const lines = currentResults.map((r) => `${r.address} [${chainLabel(r)}] ${r.verdict}`);
  return `${t().shareTitle}\n${lines.join("\n")}`;
}
$("#gen-share").onclick = () => {
  if (!currentResults.length) { toast(t().emptyRes); return; }
  const time = formatScanTime(Date.now(), lang);
  $("#share-card").innerHTML = `<h3>${esc(t().shareTitle)}</h3><p class="muted">${esc(time.abs)}</p><pre>${esc(summaryText())}</pre>`;
  $("#share-modal").classList.add("open");
};
$("#close-share").onclick = () => $("#share-modal").classList.remove("open");
$("#share-modal").onclick = (e) => { if (e.target.id === "share-modal") $("#share-modal").classList.remove("open"); };
$("#copy-share").onclick = () => {
  navigator.clipboard.writeText(summaryText()).then(() => toast(t().copied)).catch(() => toast(t().copyFail));
};

$$("#playbook input[data-check]").forEach((box) => {
  const saved = checkState();
  box.checked = Boolean(saved[box.dataset.check]);
  box.onchange = () => setCheck(box.dataset.check, box.checked);
});

applyLang();
$("#addr-input").dispatchEvent(new Event("input"));
renderResults([]);
