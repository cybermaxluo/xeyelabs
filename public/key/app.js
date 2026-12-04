import {
  resultCategory as category,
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
} from "./history.js?v=rpc-evidence-v1";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const COPY = {
  zh: {
    theme: "深色", themeBack: "浅色", clear: "清空", confirm: "确认清空",
    scan: "开始检查", scanning: "在查…", copied: "已复制", copyFail: "复制失败",
    saved: "已记到这台浏览器", replay: "这是旧记录，没有重新查询", rescan: "再查一次",
    first: "这个查询还没有更早的记录。", same: "跟上一次一样。",
    emptyHist: "还没有查过。",
    emptyRes: "还没有结果。贴地址，或点上面的示例。",
    filterEmpty: "这一档是空的。",
    invalid: "格式不对", dropped: "有几行格式不对，跳过了。",
    needAddr: "先贴一个能认出的地址。", needDomain: "先填域名。", needRepo: "先填 owner/repo。",
    tooMany: "一次最多 25 个地址。",
    noCbom: "还没有 CBOM。", downloaded: "开始下载",
    histCleared: "记录清掉了", upstream: "上游没有返回，或是碰到了频率限制。过一会儿再试。",
    why: "原因", next: "下一步",
    open: "展开",
    cols: ["地址", "网络", "结论", "余额 / 备注", ""],
    algCols: ["类别", "算法或位置", "说明"],
    kinds: { chain: "链上", domain: "域名", github: "仓库" },
    stats: (s) => `共 ${s.total || 0} 个，已暴露 ${s.exposed || 0}，未暴露 ${s.protected || 0}，数据不足 ${s.unknown || 0}`,
    scoreLine: (n) => `分数 ${n}`,
    names: { exposed: "已暴露", protected: "未暴露", contract: "合约", unknown: "数据不足", total: "数量", score: "分数" },
    demo: "填入示例",
    shareTitle: "量子密钥风险检测",
    chains: "六条链",
    ct: (n) => `crt.sh 条目 ${n}。这份 JSON 里没有密钥交换。`,
    branch: (b, n) => `默认分支 ${b}，读了 ${n} 个文件`,
  },
  en: {
    theme: "Dark", themeBack: "Light", clear: "Clear", confirm: "Confirm clear",
    scan: "Check", scanning: "Checking…", copied: "Copied", copyFail: "Copy failed",
    saved: "Saved in this browser", replay: "Old record. Not fetched again", rescan: "Check again",
    first: "No earlier record for this query.", same: "Same as last time.",
    emptyHist: "Nothing checked yet.",
    emptyRes: "No results yet. Paste an address, or use an example above.",
    filterEmpty: "Nothing in this filter.",
    invalid: "Bad format", dropped: "Some lines were not addresses. Skipped.",
    needAddr: "Paste at least one address this tool recognizes.", needDomain: "Enter a domain.", needRepo: "Enter owner/repo.",
    tooMany: "At most 25 addresses.",
    noCbom: "No CBOM yet.", downloaded: "Download started",
    histCleared: "History cleared", upstream: "Upstream is down or rate-limited. Try again in a bit.",
    why: "Why", next: "Next",
    open: "Details",
    cols: ["Address", "Network", "Verdict", "Balance / note", ""],
    algCols: ["Class", "Algorithm or path", "Note"],
    kinds: { chain: "On-chain", domain: "Domain", github: "Repo" },
    stats: (s) => `${s.total || 0} addresses, ${s.exposed || 0} exposed, ${s.protected || 0} not exposed, ${s.unknown || 0} inconclusive`,
    scoreLine: (n) => `Score ${n}`,
    names: { exposed: "exposed", protected: "not exposed", contract: "contracts", unknown: "inconclusive", total: "count", score: "score" },
    demo: "Example",
    shareTitle: "Quantum Key Risk Check",
    chains: "6 chains",
    ct: (n) => `${n} crt.sh rows. This JSON has no key exchange.`,
    branch: (b, n) => `Default branch ${b}, ${n} files read`,
  },
};

const VERDICT = {
  zh: {
    EXPOSED_BY_DESIGN: "地址就是公钥",
    EXPOSED_SPENT: "已暴露",
    PROTECTED_HASH_ONLY: "仅哈希",
    CONTRACT_CHECK_OWNERS: "合约 / 多签",
    NO_ACTIVITY: "无活动",
    UNKNOWN: "数据不足",
  },
  en: {
    EXPOSED_BY_DESIGN: "Key is the address",
    EXPOSED_SPENT: "Exposed",
    PROTECTED_HASH_ONLY: "Hash only",
    CONTRACT_CHECK_OWNERS: "Contract",
    NO_ACTIVITY: "No activity",
    UNKNOWN: "Insufficient data",
  },
};

const WHY = {
  zh: {
    btc_taproot: "bc1p 是 Taproot，调整后的公钥已经在链上，不用先花出。",
    btc_genesis: "创世 coinbase 是 P2PK，未压缩公钥写在 scriptPubKey 里。1A1z… 是这把公钥的 P2PKH 写法。花费次数是 0，但公钥没有被哈希藏住。其它没花过的裸公钥，这个页面仍会按花费次数报成仅哈希。",
    btc_spent: "这个地址花出过 UTXO。那次签名把 secp256k1 公钥写上了链。",
    btc_p2sh: "3 开头是 P2SH（BIP 16），链上是赎回脚本的哈希，不是公钥哈希。没花出时脚本还没公开。花出时交易带上脚本；脚本里如果有公钥，那时才公开。这里看不到脚本，只数花费次数。",
    btc_hash: "只收过，没花过。P2PKH（1…）和 P2WPKH（bc1q）链上是公钥哈希，第一次签名会把公钥带出来。",
    btc_none: "浏览器上没有入账，也没有花费。",
    evm_spent: "至少一条 EVM 链 nonce > 0。签过一次，六条链上这把 secp256k1 密钥都算暴露。",
    evm_hash: "六条链 nonce 都是 0，也没有合约代码。链上没广播过交易。Permit 不改 nonce，这里看不见。",
    unknown: "部分网络没有返回完整的交易次数或合约代码，暂时无法判断公钥是否暴露。",
    contract: "eth_getCode 不是空的。合约没有私钥，去查 owner。",
    sol: "Solana 地址就是 Ed25519 公钥。",
  },
  en: {
    btc_taproot: "bc1p is Taproot. The tweaked public key is already on-chain.",
    btc_genesis: "The genesis coinbase is P2PK. The uncompressed public key is in the scriptPubKey. 1A1z… is the P2PKH form of that key. The spend count is 0, but the key is not hidden by a hash. Any other unspent bare public key is still reported as hash only.",
    btc_spent: "This address spent a UTXO. That signature put the secp256k1 key on-chain.",
    btc_p2sh: "A 3… address is P2SH (BIP 16): a hash of the redeem script, not of a public key. Until a spend, the script is unpublished. A spend reveals the script and any key inside it. This page only counts spends.",
    btc_hash: "Received, never spent. P2PKH (1…) and P2WPKH (bc1q) put a public-key hash on-chain. The first signature publishes the key.",
    btc_none: "The explorers show no incoming coins and no spends.",
    evm_spent: "Nonce is above 0 on at least one EVM chain. One signature exposes that secp256k1 key on all six.",
    evm_hash: "Nonce is 0 on all six chains, and there is no contract code. No broadcast tx. A Permit does not change nonce, so it is invisible here.",
    unknown: "Some networks did not return a transaction count or contract code. Public-key exposure cannot be determined yet.",
    contract: "eth_getCode is not empty. The contract has no key. Check the owners.",
    sol: "A Solana address is the Ed25519 public key.",
  },
};

const NEXT = {
  zh: {
    btc_taproot: ["新建一个没花过的 bc1q。", "一次转走，找零别回到这个 bc1p。", "别再用这把密钥签名。"],
    btc_spent: ["别再花这个地址。", "新建 bc1q，一次转走，找零别回来。", "收款地址用一次就换。"],
    evm_spent: ["换一个从没发过交易的地址，或改用多签。", "平时签名用另一个热钱包。", "冷地址别签 Permit。"],
    contract: ["把每个 owner 列出来。", "贴进来再查一遍。", "已经暴露的签名者先换掉。"],
    sol: ["地址字符串就是 Ed25519 公钥。", "大额拆到不同账户。", "Winternitz Vault 还在早期，金额大可以看一看。"],
    hash: ["第一次花出前，链上还是哈希。", "别用这个地址做链下签名。", "金额大就换一个新地址再花。"],
    none: ["这个地址先别签名。", "只收款不会把公钥带上链。", "花出一次，公钥就进交易。"],
    unknown: ["稍后重试，并核对下方失败的网络。", "也可以到对应区块浏览器核查交易和合约代码。", "不要把查询失败当作安全结论。"],
  },
  en: {
    btc_taproot: ["Make a new bc1q that has never spent.", "Move once. Do not send change back to this bc1p.", "Stop signing with this key."],
    btc_spent: ["Stop spending from this address.", "Use a new bc1q. Do not send change back.", "Use a receive address once."],
    evm_spent: ["Use a new address that has never sent, or a multisig.", "Daily signatures go to a different hot wallet.", "Do not sign Permits from the cold address."],
    contract: ["List every owner.", "Paste them here.", "Replace signers that are already exposed."],
    sol: ["The address string is the Ed25519 public key.", "Split a large balance across accounts.", "Winternitz Vault is still early. Worth a look if the balance is large."],
    hash: ["Before the first spend, the chain still has a hash.", "Do not sign off-chain with this address.", "For a large balance, spend from a new address."],
    none: ["Do not sign with this address yet.", "Receiving alone does not put the key on-chain.", "One spend puts the key in a transaction."],
    unknown: ["Retry later and review the unavailable networks below.", "Check transactions and contract code in the relevant block explorer.", "A failed query is not evidence of safety."],
  },
};

let lang = new URL(location.href).searchParams.get("lang") === "en" ? "en" : "zh";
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

function applyDocumentMeta() {
  const root = document.documentElement;
  const title = lang === "en" ? root.dataset.titleEn : root.dataset.titleZh;
  const desc = lang === "en" ? root.dataset.descEn : root.dataset.descZh;
  if (title) document.title = title;
  const meta = document.querySelector('meta[name="description"]');
  if (meta && desc) meta.setAttribute("content", desc);
  root.lang = lang === "zh" ? "zh-CN" : "en";
}

function applyLang() {
  applyDocumentMeta();
  $$("[data-en]").forEach((el) => {
    if (!el.dataset.zh) el.dataset.zh = el.textContent.trim();
    el.textContent = lang === "en" ? el.dataset.en : el.dataset.zh;
  });
  $$("[data-en-placeholder]").forEach((el) => {
    if (!el.dataset.zhPlaceholder) el.dataset.zhPlaceholder = el.getAttribute("placeholder") || "";
    el.placeholder = lang === "en" ? el.dataset.enPlaceholder : el.dataset.zhPlaceholder;
  });
  $$("[data-en-label]").forEach((el) => {
    if (!el.dataset.zhLabel) el.dataset.zhLabel = el.getAttribute("aria-label") || "";
    el.setAttribute("aria-label", lang === "en" ? el.dataset.enLabel : el.dataset.zhLabel);
  });
  $$("[data-en-title]").forEach((el) => {
    if (!el.dataset.zhTitle) el.dataset.zhTitle = el.getAttribute("title") || "";
    el.title = lang === "en" ? el.dataset.enTitle : el.dataset.zhTitle;
  });
  $("#lang-zh").setAttribute("aria-pressed", String(lang === "zh"));
  $("#lang-en").setAttribute("aria-pressed", String(lang === "en"));
  const dark = document.documentElement.dataset.theme === "dark";
  $("#theme-toggle").textContent = dark ? t().themeBack : t().theme;
  localStorage.setItem("lang", lang);
  renderChips();
  renderHistory();
  renderResults(currentResults);
  applyFeedButton();
  applyFeedView();
}

function setTheme(next) {
  document.documentElement.dataset.theme = next;
  localStorage.setItem("theme", next);
  $("#theme-toggle").textContent = next === "dark" ? t().themeBack : t().theme;
  if (xMode === "embed") renderXFeed();
}
const savedTheme = localStorage.getItem("theme");
if (savedTheme === "dark" || savedTheme === "light") document.documentElement.dataset.theme = savedTheme;
$("#theme-toggle").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
function goLang(next) {
  const url = new URL(location.href);
  const onEn = url.searchParams.get("lang") === "en";
  try { localStorage.setItem("lang", next); } catch { /* ignore quota */ }
  if (next === "en" && !onEn) {
    url.searchParams.set("lang", "en");
    location.href = url.toString();
    return;
  }
  if (next === "zh" && onEn) {
    url.searchParams.delete("lang");
    location.href = url.toString();
    return;
  }
  lang = next;
  applyLang();
}
$("#lang-zh").onclick = () => goLang("zh");
$("#lang-en").onclick = () => goLang("en");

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
  const parts = text.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const unique = [];
  for (const part of parts) if (!unique.includes(part)) unique.push(part);
  return unique;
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
  rememberKeyState();
});
$("#clear-addrs").onclick = () => {
  $("#addr-input").value = "";
  $("#addr-input").dispatchEvent(new Event("input"));
};
if (!window.__xeyeKeyGlobals) {
  window.__xeyeKeyGlobals = true;
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      const active = document.activeElement;
      const panel = $("#panel-chain");
      const domain = $("#subpanel-domain");
      if (!panel || !domain) return;
      if (active === $("#addr-input") || active === $("#domain-input") || active === $("#repo-input") || active === document.body) {
        if (!panel.hidden) $("#check-btn")?.click();
        else if (!domain.hidden) $("#domain-btn")?.click();
        else $("#repo-btn")?.click();
      }
    }
  });
  window.addEventListener("resize", () => {
    if ($("#feed-filters")) applyFeedView();
  });
}

let currentResults = [];
let currentFilter = "all";
let rememberOn = false;
function rememberKeyState() {
  if (!rememberOn) return;
  window.__xeyeKeyState = {
    results: currentResults.slice(),
    filter: currentFilter,
    text: $("#addr-input") ? $("#addr-input").value : "",
  };
}
let currentEntry = null;

function badgeClass(r) {
  const c = category(r);
  if (c === "exposed") return "bad";
  if (c === "contract" || c === "unknown") return "warn";
  return "ok";
}
function whyKey(r) {
  if (category(r) === "unknown") return "unknown";
  if (r.chain === "sol") return "sol";
  if (r.chain === "btc" && r.address === "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa") return "btc_genesis";
  if (r.chain === "btc" && r.verdict === "EXPOSED_BY_DESIGN") return "btc_taproot";
  if (r.chain === "btc" && r.verdict === "EXPOSED_SPENT") return "btc_spent";
  if (r.chain === "btc" && r.verdict === "PROTECTED_HASH_ONLY" && /^3/.test(r.address)) return "btc_p2sh";
  if (r.chain === "btc" && r.verdict === "PROTECTED_HASH_ONLY") return "btc_hash";
  if (r.chain === "btc") return "btc_none";
  if (r.verdict === "CONTRACT_CHECK_OWNERS") return "contract";
  if (r.verdict === "EXPOSED_SPENT" || r.verdict === "EXPOSED_BY_DESIGN") return "evm_spent";
  if (r.verdict === "NO_ACTIVITY") return "none";
  return "evm_hash";
}
function nextKey(r) {
  const w = whyKey(r);
  if (w === "unknown") return "unknown";
  if (w === "btc_genesis") return "btc_spent";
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
  if (r.chain === "evm") return t().chains;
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

function syncHardware() {
  const leaked = currentResults.some((r) => {
    const kind = category(r);
    return kind === "exposed" || kind === "contract";
  });
  const play = $("#hw-play");
  const strip = $("#hw-strip");
  if (play) play.hidden = !leaked;
  if (strip) strip.hidden = leaked;
}

function renderResults(results) {
  currentResults = results.slice();
  rememberKeyState();
  syncHardware();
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
  const label = r.address === "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa"
    ? (lang === "en" ? "Exposed" : "已暴露")
    : (VERDICT[lang][r.verdict] || r.verdict);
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
  if (lines.length > 25) { toast(t().tooMany); return; }
  const ok = recognized(lines);
  if (!ok.length) { toast(t().needAddr); return; }
  if (ok.length !== lines.length) toast(t().dropped);
  const btn = $("#check-btn");
  btn.disabled = true;
  btn.textContent = t().scanning;
  $("#scan-progress").classList.add("on");
  skeletons(ok.length);
  try {
    const res = await fetch(`/key/api/check?lang=${lang}`, {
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
  $$("#history-filters button").forEach((c) => c.setAttribute("aria-pressed", String(c === btn)));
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
  if (score >= 90) return { g: "A", label: lang === "zh" ? "弱项少" : "few weak hits" };
  if (score >= 75) return { g: "B", label: lang === "zh" ? "有弱项" : "some weak hits" };
  if (score >= 60) return { g: "C", label: lang === "zh" ? "弱项多" : "many weak hits" };
  return { g: "D", label: lang === "zh" ? "弱项很多" : "mostly weak hits" };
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
    const res = await fetch(`/key/api/pqc/domain?lang=${lang}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ domain, lang }) });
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
  $("#checklist").innerHTML = (data.checklist || []).map((text) => `<div class="banner"><span>${esc(text)}</span></div>`).join("");
}
$("#repo-btn").onclick = async () => {
  const repo = $("#repo-input").value.trim();
  if (!repo) { toast(t().needRepo); return; }
  $("#repo-btn").disabled = true;
  $("#repo-meta").textContent = t().scanning;
  try {
    const res = await fetch(`/key/api/pqc/github?lang=${lang}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ repo, lang }) });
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

const SITE = "https://xeye.io/key";
function resultLines() {
  return currentResults.map((r) => `${r.address} [${chainLabel(r)}] ${r.verdict}`);
}
function summaryText() {
  return [t().shareTitle, SITE, ...resultLines()].join("\n");
}
$("#gen-share").onclick = () => {
  if (!currentResults.length) { toast(t().emptyRes); return; }
  const time = formatScanTime(Date.now(), lang);
  $("#share-card").innerHTML = `<div class="report-brand"><img class="brand-logo" src="/logo.svg?v=wordmark-20261204" alt="Xeye" width="110" height="40" /><span class="brand-rule"></span><span class="brand-key">${esc(t().shareTitle)}</span></div><p class="muted">${esc(time.abs)}</p><pre>${esc(resultLines().join("\n"))}</pre><p class="report-foot"><a href="${SITE}">${SITE}</a></p>`;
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

const X_PREF = "xeye.xfeed";
function readXMode() {
  try {
    return localStorage.getItem(X_PREF) === "native" ? "native" : "embed";
  } catch {
    return "embed";
  }
}
let xMode = readXMode();
let xWidgetsPromise = null;
let xRenderGen = 0;
let feedKind = "all";
let feedOpen = false;

function tweetIdFromUrl(url) {
  const match = String(url || "").match(/status\/(\d+)/);
  return match ? match[1] : "";
}
function xTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
function loadXWidgets() {
  if (window.twttr?.widgets?.createTweet) return Promise.resolve(window.twttr);
  if (xWidgetsPromise) return xWidgetsPromise;
  xWidgetsPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), 5000);
    const ok = () => {
      clearTimeout(timer);
      if (window.twttr?.widgets?.createTweet) resolve(window.twttr);
      else reject(new Error("missing"));
    };
    const fail = () => {
      clearTimeout(timer);
      script?.remove();
      reject(new Error("blocked"));
    };
    let script = document.querySelector("script[data-x-widgets]");
    if (!script) {
      script = document.createElement("script");
      script.src = "https://platform.twitter.com/widgets.js";
      script.async = true;
      script.dataset.xWidgets = "1";
      script.onload = ok;
      script.onerror = fail;
      document.body.appendChild(script);
    } else {
      script.addEventListener("load", ok, { once: true });
      script.addEventListener("error", fail, { once: true });
    }
  }).catch((err) => {
    xWidgetsPromise = null;
    throw err;
  });
  return xWidgetsPromise;
}
function clearXSlot(card) {
  card.classList.remove("x-embedded");
  delete card.dataset.xMounting;
  const slot = card.querySelector(".x-slot");
  if (slot) slot.replaceChildren();
}
async function mountTweet(card, gen) {
  const id = tweetIdFromUrl(card.dataset.xUrl);
  const slot = card.querySelector(".x-slot");
  if (!id || !slot) return;
  const started = Date.now();
  const remain = () => Math.max(0, 5000 - (Date.now() - started));
  slot.replaceChildren();
  const host = document.createElement("div");
  slot.appendChild(host);
  try {
    const twttr = await Promise.race([
      loadXWidgets(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), remain())),
    ]);
    if (gen !== xRenderGen || xMode !== "embed") return;
    const rendered = await Promise.race([
      twttr.widgets.createTweet(id, host, {
        theme: xTheme(),
        dnt: true,
        conversation: "none",
        align: "center",
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), remain())),
    ]);
    if (gen !== xRenderGen || xMode !== "embed") return;
    if (!rendered) throw new Error("empty");
    card.classList.add("x-embedded");
  } catch {
    if (gen === xRenderGen) clearXSlot(card);
  }
}
function mountVisibleEmbeds() {
  if (xMode !== "embed") return;
  const gen = xRenderGen;
  $$("#feed-list .src[data-kind='x']").forEach((card) => {
    if (card.hidden || card.classList.contains("x-embedded") || card.dataset.xMounting === String(gen)) return;
    card.dataset.xMounting = String(gen);
    mountTweet(card, gen);
  });
}
function renderXFeed() {
  xRenderGen += 1;
  $$("#feed-list .src[data-kind='x']").forEach((card) => clearXSlot(card));
  mountVisibleEmbeds();
}
function applyFeedView() {
  const mobile = window.matchMedia("(max-width: 1023px)").matches;
  const cards = $$("#feed-list .src");
  const matched = cards.filter((card) => feedKind === "all" || card.dataset.kind === feedKind);
  let shown = 0;
  cards.forEach((card) => {
    const match = feedKind === "all" || card.dataset.kind === feedKind;
    if (!match) {
      card.hidden = true;
      return;
    }
    const fold = mobile && !feedOpen && shown >= 4;
    card.hidden = fold;
    if (!fold) shown += 1;
  });
  mountVisibleEmbeds();
  $$("#feed-filters button").forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.ff === feedKind)));
  const more = $("#feed-more");
  if (!more) return;
  more.hidden = !mobile || matched.length <= 4;
  if (feedOpen) {
    more.dataset.zh = "收起";
    more.dataset.en = "Show less";
  } else {
    more.dataset.zh = `展开全部 ${matched.length} 条`;
    more.dataset.en = `Show all ${matched.length}`;
  }
  more.textContent = lang === "en" ? more.dataset.en : more.dataset.zh;
}
function applyFeedButton() {
  const btn = $("#load-x");
  if (!btn) return;
  const embed = xMode === "embed";
  btn.setAttribute("aria-pressed", embed ? "true" : "false");
  btn.dataset.zh = embed ? "极简卡片" : "X 原生嵌入";
  btn.dataset.en = embed ? "Compact cards" : "Official X embeds";
  btn.textContent = lang === "en" ? btn.dataset.en : btn.dataset.zh;
}
$$("#feed-filters button").forEach((btn) => {
  btn.onclick = () => {
    feedKind = btn.dataset.ff || "all";
    feedOpen = false;
    applyFeedView();
  };
});
const feedMore = $("#feed-more");
if (feedMore) feedMore.onclick = () => {
  feedOpen = !feedOpen;
  applyFeedView();
};
const loadX = $("#load-x");
if (loadX) loadX.onclick = () => {
  xMode = xMode === "embed" ? "native" : "embed";
  try { localStorage.setItem(X_PREF, xMode); } catch { /* ignore quota */ }
  applyFeedButton();
  renderXFeed();
};

const navHw = $("#nav-hw");
if (navHw) navHw.onclick = (e) => {
  e.preventDefault();
  const strip = $("#hw-strip");
  const play = $("#hw-play");
  const target = strip && !strip.hidden ? strip : play;
  if (!target || target.hidden) return;
  target.scrollIntoView({ behavior: "smooth", block: "start" });
  target.classList.remove("hw-pulse");
  void target.offsetWidth;
  target.classList.add("hw-pulse");
  target.addEventListener("animationend", () => target.classList.remove("hw-pulse"), { once: true });
};

const announceDismiss = $("#announce-dismiss");
if (announceDismiss) announceDismiss.onclick = () => {
  try { sessionStorage.setItem("xeye.hwbar", "0"); } catch (e) {}
  document.documentElement.classList.add("hwbar-off");
};

applyLang();

const prior = window.__xeyeKeyState && typeof window.__xeyeKeyState === "object" ? window.__xeyeKeyState : null;
const presetAddr = (new URL(location.href).searchParams.get("addr") || new URL(location.href).searchParams.get("address") || "").trim();
const priorText = prior ? String(prior.text || "") : "";
const priorFirst = priorText.trim().split(/[\s,;]+/).filter(Boolean)[0] || "";
const sameWork = Boolean(prior && presetAddr && priorFirst && priorFirst.toLowerCase() === presetAddr.toLowerCase());
const keepWork = Boolean(prior && Array.isArray(prior.results) && (sameWork || (!presetAddr && (prior.results.length || priorText))));
rememberOn = true;
window.__xeyeKeySeen = true;
if (keepWork) {
  if (priorText) $("#addr-input").value = priorText;
  if (prior.filter === "exposed" || prior.filter === "protected" || prior.filter === "contract" || prior.filter === "all") {
    currentFilter = prior.filter;
    $$("#kpis .kpi").forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.filter === currentFilter)));
  }
  $("#addr-input").dispatchEvent(new Event("input"));
  renderResults(prior.results);
} else {
  $("#addr-input").dispatchEvent(new Event("input"));
  renderResults([]);
  if (presetAddr) {
    $("#addr-input").value = presetAddr.replace(/[,\s]+/g, "\n");
    $("#addr-input").dispatchEvent(new Event("input"));
    showTab("chain");
    if (recognized(splitLines($("#addr-input").value)).length) $("#check-btn").click();
  }
}
