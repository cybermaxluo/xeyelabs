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

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

const T = {
  zh: {
    tab1: "链上公钥暴露自查",
    tab2: "域名 & 代码库 CBOM 盘点",
    inputPlaceholder: "0x..., bc1q..., 1..., 3..., bc1p..., 或 Solana 地址（每行一个）",
    clear: "清空",
    scan: "开始检测",
    share: "生成分享卡片",
    total: "全部",
    exposed: "已暴露",
    protected: "安全",
    contract: "合约/多签",
    copied: "已复制",
    copyFailed: "复制失败",
    invalid: "格式错误",
    demoBatch: "批量示例",
    domainCheck: "检查域名",
    repoScan: "扫描仓库",
    downloadCdx: "下载 CycloneDX 1.6",
    copyJson: "复制 JSON",
    scopeBanner1: "说明：workerd 侧进行 CT/元数据轻量查询；可选的 ML‑KEM 深度 TLS 探针保持接口不变。",
    scopeBanner2: "说明：GitHub 扫描受 API 速率与文件大小限制。建议配合离线分析与 CI CBOM 产出。",
  },
  en: {
    tab1: "On-Chain Public-Key Exposure",
    tab2: "Domain & Repo CBOM / PQC",
    inputPlaceholder: "0x..., bc1q..., 1..., 3..., bc1p..., or Solana address (one per line)",
    clear: "Clear",
    scan: "Scan",
    share: "Share Card",
    total: "All",
    exposed: "Exposed",
    protected: "Protected",
    contract: "Contract/Multisig",
    copied: "Copied",
    copyFailed: "Copy failed",
    invalid: "Invalid",
    demoBatch: "Batch Demo",
    domainCheck: "Check Domain",
    repoScan: "Scan Repo",
    downloadCdx: "Download CycloneDX 1.6",
    copyJson: "Copy JSON",
    scopeBanner1: "Note: workerd does CT/metadata checks; optional ML‑KEM deep TLS probe keeps API stable.",
    scopeBanner2: "Note: GitHub scan is limited by API rate and file size. Consider CI CBOM as well.",
  }
};

let lang = (new URL(location.href).searchParams.get("lang")) || localStorage.getItem("lang") || "zh";
function setLang(l) {
  lang = l;
  localStorage.setItem("lang", l);
  $("#lang-zh").classList.toggle("active", l === "zh");
  $("#lang-en").classList.toggle("active", l === "en");
  $("#tab1").textContent = T[l].tab1;
  $("#tab2").textContent = T[l].tab2;
  $("#addr-input").placeholder = T[l].inputPlaceholder;
  $("#clear-addrs").textContent = T[l].clear;
  $("#check-btn").textContent = T[l].scan;
  $("#gen-share").textContent = T[l].share;
  $$("#kpis .kpi .lbl")[0].textContent = T[l].total;
  $$("#kpis .kpi .lbl")[1].textContent = T[l].exposed;
  $$("#kpis .kpi .lbl")[2].textContent = T[l].protected;
  $$("#kpis .kpi .lbl")[3].textContent = T[l].contract;
  $("#history-title").textContent = l === "zh" ? "扫描历史" : "Scan history";
  $("#history-sub").textContent = l === "zh" ? "仅保存在这台浏览器 · 新加坡时间" : "Stored only in this browser · Singapore time";
  $("#history-clear").textContent = l === "zh" ? "清空" : "Clear";
  $("#history-search").placeholder = l === "zh" ? "搜索地址、域名或仓库" : "Search address, domain, or repo";
  $$("#history-filters [data-hfilter]").forEach((btn) => {
    const k = btn.getAttribute("data-hfilter");
    const map = l === "zh"
      ? { all: "全部", chain: "链上", domain: "域名", github: "仓库" }
      : { all: "All", chain: "On-chain", domain: "Domain", github: "Repo" };
    btn.textContent = map[k];
  });
  try { renderHistory(); } catch { /* history store initializes just below the first language paint */ }
}
$("#lang-zh").onclick = () => { setLang("zh"); updateUrlLang("zh"); };
$("#lang-en").onclick = () => { setLang("en"); updateUrlLang("en"); };
function updateUrlLang(l) { const u = new URL(location.href); u.searchParams.set("lang", l); history.replaceState({}, "", u.toString()); }
setLang(lang);

// Tabs
$("#tab1").onclick = () => { $("#panel1").style.display = ""; $("#panel2").style.display = "none"; $("#tab1").classList.add("active"); $("#tab2").classList.remove("active"); };
$("#tab2").onclick = () => { $("#panel2").style.display = ""; $("#panel1").style.display = "none"; $("#tab2").classList.add("active"); $("#tab1").classList.remove("active"); };

// Subtabs
$("#sub1").onclick = () => { $("#subpanel1").style.display = ""; $("#subpanel2").style.display = "none"; $("#sub1").classList.add("active"); $("#sub2").classList.remove("active"); renderDomainChips(); };
$("#sub2").onclick = () => { $("#subpanel2").style.display = ""; $("#subpanel1").style.display = "none"; $("#sub2").classList.add("active"); $("#sub1").classList.remove("active"); renderRepoChips(); };

// Toast
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => { t.remove(); }, 2200);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let historyItems = readHistory(localStorage);
let activeHistoryId = null;
let historyFilter = "all";
let historyQuery = "";

function persistHistory() {
  try {
    historyItems = writeHistory(localStorage, historyItems);
  } catch {
    historyItems = historyItems.slice(0, 8);
    try { writeHistory(localStorage, historyItems); } catch { /* ignore quota */ }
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

function kindLabel(kind) {
  const map = lang === "zh"
    ? { chain: "链上", domain: "域名", github: "仓库" }
    : { chain: "On-chain", domain: "Domain", github: "Repo" };
  return map[kind] || kind;
}

function statLine(item) {
  const s = item.stats || {};
  if (item.kind === "chain") {
    return lang === "zh"
      ? `${s.total || 0} 个 · 暴露 ${s.exposed || 0} · 安全 ${s.protected || 0}`
      : `${s.total || 0} · exposed ${s.exposed || 0} · safe ${s.protected || 0}`;
  }
  if (typeof s.score === "number") return lang === "zh" ? `准备度 ${s.score}` : `Readiness ${s.score}`;
  return "";
}

function renderHistory() {
  const list = $("#history-list");
  const filtered = historyItems.filter((item) => (historyFilter === "all" || item.kind === historyFilter) && matchesHistoryQuery(item, historyQuery));
  if (!filtered.length) {
    list.innerHTML = `<div class="history-empty"><div class="title">${lang === "zh" ? "还没有扫描记录" : "No scans yet"}</div><div class="subtitle">${lang === "zh" ? "完成一次链上、域名或仓库检测后，会出现在这里。可以回看，不会再次请求上游。记录不会离开这台浏览器。" : "A chain, domain, or repo scan will land here. Reopening it does not call upstream again. Nothing leaves this browser."}</div></div>`;
    return;
  }
  list.innerHTML = filtered.map((item) => {
    const time = formatScanTime(item.at, lang);
    return `<div class="history-item ${item.id === activeHistoryId ? "active" : ""}" data-hid="${esc(item.id)}" role="button" tabindex="0">
      <div class="row"><span class="pill ${item.kind === "chain" ? "info" : item.kind === "domain" ? "safe" : "warn"}">${kindLabel(item.kind)}</span></div>
      <div class="when" title="${esc(time.abs)}">${esc(time.rel)} · ${esc(time.abs)}</div>
      <div class="q mono" title="${esc(item.query)}">${esc(item.title)}</div>
      <div class="meta"><span class="subtitle">${esc(statLine(item))}</span><span class="icon-btn" data-del="${esc(item.id)}" title="${lang === "zh" ? "删除" : "Delete"}">✕</span></div>
    </div>`;
  }).join("");
}

function showChainBanner(entry, live) {
  const prev = findPreviousSameQuery(historyItems, entry);
  const changes = diffStats(prev?.stats, entry.stats);
  const names = lang === "zh"
    ? { exposed: "暴露", protected: "安全", contract: "合约", total: "总数", score: "分数" }
    : { exposed: "exposed", protected: "safe", contract: "contracts", total: "total", score: "score" };
  const delta = !prev
    ? (lang === "zh" ? "这是该组地址的第一次记录。" : "First record for this address set.")
    : changes.length
      ? changes.map((c) => `${names[c.key] || c.key} ${c.from} → ${c.to}`).join(" · ")
      : (lang === "zh" ? "与上一次相同查询相比，结论没有变化。" : "Unchanged versus the previous scan of this query.");
  const time = formatScanTime(entry.at, lang);
  const banner = $("#result-banner");
  banner.style.display = "flex";
  banner.innerHTML = `<div><div>${live ? (lang === "zh" ? "已写入扫描历史" : "Saved to scan history") : (lang === "zh" ? "正在回看历史，未重新请求链上" : "Replaying history, no new chain request")} · ${esc(time.abs)}</div><div class="delta">${esc(delta)}</div></div><button type="button" class="btn ghost" id="rescan-history">${lang === "zh" ? "重新扫描" : "Scan again"}</button>`;
  $("#rescan-history").onclick = () => {
    $("#addr-input").value = entry.query;
    $("#addr-input").dispatchEvent(new Event("input"));
    $("#check-btn").click();
  };
}

$("#history-search").addEventListener("input", () => {
  historyQuery = $("#history-search").value;
  renderHistory();
});
$("#history-filters").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-hfilter]");
  if (!btn) return;
  historyFilter = btn.getAttribute("data-hfilter");
  $$("#history-filters .chip").forEach((x) => x.classList.toggle("active", x === btn));
  renderHistory();
});
let clearArmed = false;
$("#history-clear").onclick = () => {
  if (!historyItems.length) return;
  if (!clearArmed) {
    clearArmed = true;
    $("#history-clear").textContent = lang === "zh" ? "确认清空" : "Confirm";
    setTimeout(() => {
      clearArmed = false;
      $("#history-clear").textContent = lang === "zh" ? "清空" : "Clear";
    }, 2500);
    return;
  }
  historyItems = [];
  activeHistoryId = null;
  persistHistory();
  renderHistory();
  toast(lang === "zh" ? "历史已清空" : "History cleared");
};
$("#history-list").addEventListener("click", (e) => {
  const del = e.target.closest("[data-del]");
  if (del) {
    e.stopPropagation();
    const id = del.getAttribute("data-del");
    historyItems = removeHistory(historyItems, id);
    if (activeHistoryId === id) activeHistoryId = null;
    persistHistory();
    renderHistory();
    return;
  }
  const itemEl = e.target.closest("[data-hid]");
  if (!itemEl) return;
  const item = historyItems.find((x) => x.id === itemEl.getAttribute("data-hid"));
  if (item) openHistory(item);
});

function openHistory(item) {
  activeHistoryId = item.id;
  renderHistory();
  if (item.kind === "chain") {
    $("#tab1").click();
    $("#addr-input").value = item.query;
    $("#addr-input").dispatchEvent(new Event("input"));
    renderResults(item.payload?.results || []);
    showChainBanner(item, false);
    $("#addr-result").scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }
  $("#tab2").click();
  if (item.kind === "domain") {
    $("#sub1").click();
    $("#domain-input").value = item.query;
    paintDomain(item.payload || {}, false);
  } else {
    $("#sub2").click();
    $("#repo-input").value = item.query;
    paintRepo(item.payload || {}, false);
  }
}

// Address helpers
function splitLines(text) {
  return text.split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(0,25);
}
function isBTC(a){ return /^(1|3|bc1q|bc1p)[a-z0-9]{20,}$/i.test(a); }
function isEVM(a){ return /^0x[a-f0-9]{40}$/i.test(a); }
function isSOL(a){ return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a); }
function btcKind(a){
  if(/^bc1p/i.test(a)) return "BTC Taproot";
  if(/^bc1q/i.test(a)) return "BTC SegWit";
  if(/^1/.test(a)) return "BTC P2PKH";
  if(/^3/.test(a)) return "BTC P2SH";
  return "BTC";
}

// Demo chips
function renderAddrChips(){
  const chips = [
    { label: "BTC Taproot", value: "bc1p5cyxnuxmeuwuvkwfem96lxxss9mds5t9w3xv2s" },
    { label: "EVM Vitalik", value: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" },
    { label: "Solana", value: "So11111111111111111111111111111111111111112" },
    { label: T[lang].demoBatch, value: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh\n0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045\nSo11111111111111111111111111111111111111112" }
  ];
  const wrap = $("#addr-chips"); wrap.innerHTML = "";
  chips.forEach(c=>{
    const el = document.createElement("div");
    el.className = "chip";
    el.textContent = c.label;
    el.onclick = () => {
      const ta = $("#addr-input");
      ta.value = (ta.value ? (ta.value.trim()+ "\n") : "") + c.value;
      ta.dispatchEvent(new Event("input"));
    };
    wrap.appendChild(el);
  });
}
renderAddrChips();

// Live detection
$("#addr-input").addEventListener("input", ()=>{
  const vals = splitLines($("#addr-input").value);
  $("#addr-counter").textContent = `${vals.length} / 25`;
  const det = $("#detected");
  det.innerHTML = "";
  vals.forEach((v,i)=>{
    let badge = "", cls="info";
    if(isBTC(v)) { badge = btcKind(v); cls = /Taproot/.test(badge) ? "crit" : "info"; }
    else if(isEVM(v)) { badge = "EVM"; cls="info"; }
    else if(isSOL(v)) { badge = "Solana"; cls="crit"; }
    else { badge = T[lang].invalid; cls="warn"; }
    const row = document.createElement("div");
    row.className = "line";
    row.innerHTML = `<div class="mono" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${i+1}. ${v}</div><span class="pill ${cls}">${badge}</span>`;
    det.appendChild(row);
  });
});

// Shortcuts
document.addEventListener("keydown",(e)=>{
  if((e.ctrlKey || e.metaKey) && e.key === "Enter") { $("#check-btn").click(); }
});
$("#clear-addrs").onclick = ()=>{ $("#addr-input").value = ""; $("#addr-input").dispatchEvent(new Event("input")); };

// Progress control
let progTimer = null;
function startProgress() {
  const bar = $("#scan-progress");
  let p = 0;
  bar.style.width = "0%";
  clearInterval(progTimer);
  progTimer = setInterval(()=>{
    p = Math.min(85, p + Math.random()*12);
    bar.style.width = `${p}%`;
  }, 250);
}
function finishProgress() {
  const bar = $("#scan-progress");
  clearInterval(progTimer);
  bar.style.width = "100%";
  setTimeout(()=>{ bar.style.width = "0%"; }, 800);
}

// Render skeletons
function renderSkeletons(n) {
  const wrap = $("#addr-result");
  wrap.innerHTML = "";
  for(let i=0;i<Math.max(1,n);i++){
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `<div class="card-inner">
      <div class="skeleton" style="height:18px; width:40%; margin-bottom:8px;"></div>
      <div class="skeleton" style="height:12px; width:70%;"></div>
    </div>`;
    wrap.appendChild(card);
  }
}

// KPI + filter
let currentResults = [];
let currentFilter = "all";
$("#kpis").addEventListener("click",(e)=>{
  const k = e.target.closest(".kpi");
  if(!k) return;
  $$("#kpis .kpi").forEach(x=>x.classList.remove("active"));
  k.classList.add("active");
  currentFilter = k.getAttribute("data-filter");
  renderResults(currentResults);
});

function verdictCategory(r){
  if(r.chain==="evm" && r.verdict==="CONTRACT_CHECK_OWNERS") return "contract";
  if(r.verdict==="EXPOSED_BY_DESIGN" || r.verdict==="EXPOSED_SPENT") return "exposed";
  return "protected";
}

function iconForChain(chain){
  if(chain==="btc") return "₿";
  if(chain==="evm") return "◎";
  if(chain==="sol") return "Ｓ";
  return "∎";
}

function renderResults(results){
  currentResults = results.slice();
  const wrap = $("#addr-result");
  wrap.innerHTML = "";
  const totals = {
    total: results.length,
    exposed: results.filter(r=>verdictCategory(r)==="exposed").length,
    protected: results.filter(r=>verdictCategory(r)==="protected").length,
    contract: results.filter(r=>verdictCategory(r)==="contract").length,
  };
  $("#k-total").textContent = String(totals.total);
  $("#k-exposed").textContent = String(totals.exposed);
  $("#k-protected").textContent = String(totals.protected);
  $("#k-contracts").textContent = String(totals.contract);

  const filtered = currentFilter==="all" ? results : results.filter(r=>verdictCategory(r)===currentFilter);
  if (!filtered.length) {
    wrap.innerHTML = `<div class="empty-state"><div class="title">${lang === "zh" ? "这个筛选下没有地址" : "Nothing in this filter"}</div><div class="subtitle">${lang === "zh" ? "换一个 KPI，或再扫一组地址。" : "Pick another KPI, or scan another set."}</div></div>`;
    return;
  }

  filtered.forEach((r, idx)=>{
    const card = document.createElement("div"); card.className = "card";
    const riskCls = verdictCategory(r)==="exposed" ? "crit" : (verdictCategory(r)==="protected" ? "safe" : "warn");
    const summary = document.createElement("div");
    summary.className = "addr-row";
    summary.innerHTML = `
      <div class="mono" title="${r.chain}">${iconForChain(r.chain)}</div>
      <div class="mono" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${r.address}</div>
      <div style="display:flex; align-items:center; gap:8px;">
        ${r.confirmedBtc!=null ? `<span class="pill info mono">${r.confirmedBtc} BTC</span>` : ""}
        <span class="pill ${riskCls} mono">${r.verdict}</span>
        <span class="copy pill" data-copy="${r.address}">复制</span>
      </div>
    `;
    const acc = document.createElement("div");
    acc.className = "accordion";
    if(r.chain==="evm"){
      const chains = ["ethereum","base","arbitrum","optimism","polygon","bsc"];
      const m = document.createElement("div");
      m.className = "mini-grid";
      chains.forEach(name=>{
        const info = (r.evmDetails||[]).find(x=>x.chain===name) || {};
        const delegated = typeof info.code === "string" && info.code.toLowerCase().startsWith("0xef0100");
        const val = delegated ? `7702 · nonce ${info.nonce ?? "–"}` : ((info.code && info.code!=="0x") ? "Contract" : (typeof info.nonce==="number" ? `nonce ${info.nonce}` : "–"));
        const mini = document.createElement("div");
        mini.className="mini";
        mini.innerHTML = `<div class="label">${name}</div><div class="val mono">${val}</div>`;
        m.appendChild(mini);
      });
      acc.appendChild(m);
    } else {
      const p = document.createElement("div");
      p.className="subtitle";
      p.textContent = "说明：展开以查看更多链级状态与迁移建议。";
      acc.appendChild(p);
    }
    summary.onclick = () => { summary.classList.toggle("open"); };
    wrap.appendChild(card);
    card.appendChild(summary);
    card.appendChild(acc);
  });

  // Copy
  $$(".copy", wrap).forEach(el=>{
    el.onclick = (e)=>{ e.stopPropagation(); const v = el.getAttribute("data-copy")||""; navigator.clipboard.writeText(v).then(()=>toast(T[lang].copied)).catch(()=>toast(T[lang].copyFailed)); };
  });
}

// Share modal
$("#gen-share").onclick = ()=>{
  const modal = $("#share-modal");
  const list = currentResults.map(r=>`${r.address} [${r.chain}] => ${r.verdict}`).join("\n");
  $("#share-card").innerHTML = `<div class="title">链上公钥暴露自查战报</div><div class="subtitle" style="margin:6px 0 10px;">${new Date().toLocaleString()}</div><pre class="mono" style="white-space:pre-wrap;">${list}</pre>`;
  modal.style.display = "flex";
};
$("#close-share").onclick = ()=>{ $("#share-modal").style.display = "none"; };
$("#copy-share").onclick = ()=>{
  const list = currentResults.map(r=>`${r.address} [${r.chain}] => ${r.verdict}`).join("\n");
  navigator.clipboard.writeText(`链上公钥暴露自查（${new Date().toLocaleString()}）\n${list}`).then(()=>toast(T[lang].copied)).catch(()=>toast(T[lang].copyFailed));
};

// Scan action
$("#check-btn").onclick = async ()=>{
  const vals = splitLines($("#addr-input").value);
  if(!vals.length) return;
  startProgress();
  renderSkeletons(vals.length);
  try{
    const res = await fetch(`/api/check?lang=${lang}`, { method: "POST", headers: { "content-type":"application/json" }, body: JSON.stringify({ addresses: vals }) });
    const data = await res.json();
    if(data.error){ $("#addr-result").innerHTML = `<div class="subtitle">${data.message||data.error}</div>`; finishProgress(); return; }
    finishProgress();
    const results = data.results || [];
    renderResults(results);
    const stats = chainStats(results);
    const entry = recordHistory({
      kind: "chain",
      title: chainTitle(vals),
      query: vals.join("\n"),
      stats,
      payload: { results },
    });
    showChainBanner(entry, true);
    toast(lang === "zh" ? "扫描已记入历史" : "Scan saved to history");
  } catch {
    $("#addr-result").innerHTML = `<div class="subtitle">上游接口暂不可用，请稍后重试。</div>`;
    finishProgress();
  }
};

// Module 2 domain
function renderDomainChips(){
  const c = $("#sub-chips"); c.innerHTML = "";
  ["cloudflare.com","github.com","vercel.com","openai.com"].forEach(d=>{
    const el = document.createElement("div"); el.className="chip"; el.textContent=d; el.onclick=()=>{ $("#domain-input").value=d; }; c.appendChild(el);
  });
}
renderDomainChips();

function gradeFromScore(s){
  if(s>=90) return { g:"A", label:"Excellent", color:"safe" };
  if(s>=75) return { g:"B", label:"Good", color:"info" };
  if(s>=60) return { g:"C", label:"Fair", color:"warn" };
  return { g:"D", label:"Risk", color:"crit" };
}
function drawGauge(el, score, color){
  const svg = el; svg.innerHTML="";
  const r = 50, cx=60, cy=60, circ=2*Math.PI*r;
  const bg = document.createElementNS("http://www.w3.org/2000/svg","circle");
  bg.setAttribute("cx",cx); bg.setAttribute("cy",cy); bg.setAttribute("r",r); bg.setAttribute("fill","none"); bg.setAttribute("stroke","rgba(255,255,255,0.08)"); bg.setAttribute("stroke-width","10");
  const fg = document.createElementNS("http://www.w3.org/2000/svg","circle");
  fg.setAttribute("cx",cx); fg.setAttribute("cy",cy); fg.setAttribute("r",r); fg.setAttribute("fill","none");
  const col = color==="safe" ? "#10B981" : color==="info" ? "#38BDF8" : color==="warn" ? "#F59E0B" : "#F43F5E";
  fg.setAttribute("stroke", col); fg.setAttribute("stroke-width","10"); fg.setAttribute("stroke-dasharray", String(circ)); fg.setAttribute("stroke-dashoffset", String(circ*(1 - Math.max(0,Math.min(100,score))/100))); fg.setAttribute("transform","rotate(-90 60 60)");
  const txt = document.createElementNS("http://www.w3.org/2000/svg","text");
  txt.setAttribute("x","60"); txt.setAttribute("y","64"); txt.setAttribute("text-anchor","middle"); txt.setAttribute("fill","#fff"); txt.setAttribute("font-size","20"); txt.textContent=String(score);
  svg.append(bg, fg, txt);
}

function domainScore(data){
  let score = 50;
  if((data.ctEntriesChecked||0)>0) score += 10;
  if((data.algorithms||[]).some(a=>/ML-|Kyber|Dilithium|oqs/i.test(a.alg))) score += 30;
  return Math.max(0, Math.min(100, score));
}
function paintDomain(data, live){
  const score = typeof data.readinessScore === "number" ? data.readinessScore : domainScore(data);
  const gr = gradeFromScore(score);
  drawGauge($("#domain-gauge"), score, gr.color);
  $("#domain-grade").textContent = `${score} / ${gr.g} · ${gr.label}`;
  const algs = (data.algorithms||[]).map(a=>a.alg + (a.keyBits?`-${a.keyBits}`:""));
  const cats = {
    vulnerable: algs.filter(a=>/RSA|ECDSA|Ed25519/i.test(a)),
    weak: algs.filter(a=>/MD5|SHA-1/i.test(a)),
    pqc: algs.filter(a=>/ML-|Kyber|Dilithium|oqs/i.test(a)),
  };
  const grid = $("#alg-grid"); grid.innerHTML = "";
  [["Quantum‑Vulnerable", cats.vulnerable], ["Weak/Deprecated", cats.weak], ["PQC‑Ready", cats.pqc]].forEach(([name, list])=>{
    const line = document.createElement("div"); line.innerHTML = `<span class="pill-cat">${name}</span> ` + (list.length ? list.map(x=>`<span class="pill info mono">${esc(x)}</span>`).join(" ") : `<span class="subtitle">–</span>`);
    grid.appendChild(line);
  });
  const replay = live ? "" : `<div class="subtitle">${lang === "zh" ? "来自本地历史，未重新查询 CT。" : "Opened from local history. CT was not queried again."}</div>`;
  $("#domain-result").innerHTML = `${replay}<div class="subtitle">Notes:</div><ul class="stack">${(data.notes||[]).map(n=>`<li class="subtitle">• ${esc(n)}</li>`).join("")}</ul>`;
  return score;
}
$("#domain-btn").onclick = async ()=>{
  const domain = $("#domain-input").value.trim();
  if(!domain) return;
  $("#domain-result").innerHTML = `<div class="subtitle">${lang === "zh" ? "查询中…" : "Checking…"}</div>`;
  try{
    const r = await fetch("/api/pqc/domain", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify({ domain }) });
    const data = await r.json();
    if(data.error){ $("#domain-result").innerHTML = `<div class="subtitle">${esc(data.error)}</div>`; return; }
    const score = paintDomain(data, true);
    recordHistory({ kind: "domain", title: domain, query: domain, stats: { score, total: data.ctEntriesChecked || 0 }, payload: { ...data, readinessScore: score } });
    toast(lang === "zh" ? "域名检查已记入历史" : "Domain check saved to history");
  } catch {
    $("#domain-result").innerHTML = `<div class="subtitle">${lang === "zh" ? "查询失败。" : "Lookup failed."}</div>`;
  }
};

// Module 2 repo
let lastCbom = null;
function renderRepoChips(){
  const c = $("#sub-chips"); c.innerHTML = "";
  [["expressjs/express"],["cloudflare/workers-sdk"],["open-quantum-safe/liboqs"],["zlib-ng/minizip-ng"]].forEach(([d])=>{
    const el = document.createElement("div"); el.className="chip"; el.textContent=d; el.onclick=()=>{ $("#repo-input").value=d; }; c.appendChild(el);
  });
}

function paintRepo(data, live){
  lastCbom = data.cbom || null;
  const gr = gradeFromScore(data.readinessScore||0);
  drawGauge($("#repo-gauge"), data.readinessScore||0, gr.color);
  $("#repo-grade").textContent = `${data.readinessScore||0} / ${gr.g} · ${gr.label}`;
  const wg = $("#weak-grid"); wg.innerHTML = (data.weakFindings||[]).slice(0,30).map(s=>`<span class="pill warn mono">${esc(String(s).split(" :: ")[0])}</span>`).join(" ") || `<span class="subtitle">–</span>`;
  const pg = $("#pqc-grid"); pg.innerHTML = (data.pqcFindings||[]).slice(0,30).map(s=>`<span class="pill info mono">${esc(String(s).split(" :: ")[0])}</span>`).join(" ") || `<span class="subtitle">–</span>`;
  const cards = $("#checklist-cards"); cards.innerHTML = "";
  (data.checklist||[]).forEach((txt,i)=>{
    const pri = i<2 ? "P0" : i<4 ? "P1" : "P2";
    const col = i<2 ? "crit" : i<4 ? "warn" : "info";
    const el = document.createElement("div");
    el.className = "card"; el.innerHTML = `<div class="card-inner"><div class="pill ${col}">${pri}</div><div style="height:8px"></div><div>${esc(txt)}</div></div>`;
    cards.appendChild(el);
  });
  const out = $("#repo-result .card-inner");
  const replay = live ? "" : (lang === "zh" ? "来自本地历史，未重新请求 GitHub。 " : "Opened from local history. GitHub was not queried again. ");
  out.innerHTML = `<div class="mono subtitle">${esc(replay)}默认分支: ${esc(data.defaultBranch || "–")} · 扫描文件: ${esc(data.filesScanned ?? "–")}</div>`;
}
$("#repo-btn").onclick = async ()=>{
  const repo = $("#repo-input").value.trim();
  if(!repo) return;
  const out = $("#repo-result .card-inner"); out.innerHTML = `<div class="subtitle">${lang === "zh" ? "扫描中…" : "Scanning…"}</div>`;
  try{
    const r = await fetch("/api/pqc/github", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify({ repo }) });
    const data = await r.json();
    if(data.error){ out.innerHTML = `<div class="subtitle">${esc(data.error)}</div>`; return; }
    paintRepo(data, true);
    recordHistory({
      kind: "github",
      title: repo,
      query: repo,
      stats: { score: data.readinessScore || 0, total: data.filesScanned || 0 },
      payload: data,
    });
    toast(lang === "zh" ? "仓库扫描已记入历史" : "Repo scan saved to history");
  } catch {
    out.innerHTML = `<div class="subtitle">${lang === "zh" ? "GitHub API 暂不可用。" : "GitHub API is unavailable."}</div>`;
  }
};

$("#download-cbom").onclick = ()=>{
  if(!lastCbom){ toast("尚未生成 CBOM"); return; }
  const blob = new Blob([JSON.stringify(lastCbom, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href=url; a.download="cbom.cdx.json"; a.click(); URL.revokeObjectURL(url);
  toast("已下载");
};
$("#copy-cbom").onclick = ()=>{
  if(!lastCbom){ toast("尚未生成 CBOM"); return; }
  navigator.clipboard.writeText(JSON.stringify(lastCbom, null, 2)).then(()=>toast(T[lang].copied)).catch(()=>toast(T[lang].copyFailed));
};

renderHistory();

