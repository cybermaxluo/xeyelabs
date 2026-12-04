const copy = {
  zh: {
    checking: "正在查公开数据…",
    none: "这条链上没有扫到仍有效的授权。",
    fail: "这一步没有完成。",
    unlimited: "无限",
    limited: "有限额",
    stale: "超过 180 天",
    fresh: "较新",
    unknownAge: "时间未知",
    confirmed: "已用 allowance() 复核",
    unconfirmed: "仅最新 Approval 日志",
    operator: "setApprovalForAll",
    erc721: "NFT 单次授权",
    erc20: "ERC-20",
    high: "高",
    medium: "中",
    low: "低",
    revoke: "在 revoke.cash 查看",
    explorer: "在区块浏览器查看",
    truncated: "公开日志有上限，更早的授权可能没列出来。",
    noFindings: "最近一页转账里没有对上形似地址或公开骗局标签。这一页之外的记录，这次看不到。",
    transfers: "看过的转账",
    notContract: "这个地址在所选链上没有合约代码。",
    verified: "Sourcify 有验证源码",
    unverified: "Sourcify 没有验证源码",
    verifyUnknown: "源码状态暂时未知",
    owner: "owner()",
    proxy: "代理",
    noneProxy: "没看到 EIP-1967 代理槽",
    audit: "这是启发式速查，不能代替审计。",
    indexUnavailable: "这条链的公开索引现在过不去。",
    noIndex: "这条链没有可用的免密钥日志索引。",
    indexFailed: "这条链的公开索引这次没有返回。",
    rpcFailed: "这条链的公开节点这次没有返回。",
    rateLimit: "这条链的公开索引刚碰到速率上限，请稍后再查。",
    token: "代币",
    spender: "被授权方",
    amount: "额度",
    age: "授权时间",
    risk: "风险",
    finding: "发现",
    address: "地址",
    resembles: "形似于",
    symbol: "符号",
    kinds: {
      "lookalike-dust": "形似地址的小额或普通转入",
      lookalike: "和真实对手形似",
      "fake-token": "仿冒常见代币符号",
      "scam-label": "公开索引标成骗局",
      "zero-value-lookalike": "形似地址的 0 金额转入",
    },
    reasons: {
      "unverified-admin": "未验证，同时又有危险函数或代理",
      "eoa-proxy-admin": "代理管理员看起来是普通地址",
      dangerous: "字节码里有常见危险函数选择器",
      proxy: "读到代理槽",
      unverified: "没有验证源码",
      plain: "没看到上面这些信号",
    },
  },
  en: {
    checking: "Reading public data…",
    none: "No still-open approval showed up on this chain.",
    fail: "This step did not finish.",
    unlimited: "Unlimited",
    limited: "Limited",
    stale: "Older than 180 days",
    fresh: "Recent",
    unknownAge: "Age unknown",
    confirmed: "Rechecked with allowance()",
    unconfirmed: "Latest Approval log only",
    operator: "setApprovalForAll",
    erc721: "Single NFT approval",
    erc20: "ERC-20",
    high: "High",
    medium: "Medium",
    low: "Low",
    revoke: "Open on revoke.cash",
    explorer: "Open in the explorer",
    truncated: "The public log index is capped, so older approvals can be missing.",
    noFindings: "Nothing in the latest transfer page matched a look-alike or a public scam label. Records outside that page are not covered.",
    transfers: "Transfers read",
    notContract: "This address has no contract code on the selected chain.",
    verified: "Sourcify has verified source",
    unverified: "Sourcify has no verified source",
    verifyUnknown: "Verification status is unknown right now",
    owner: "owner()",
    proxy: "Proxy",
    noneProxy: "No EIP-1967 proxy slot",
    audit: "This is a heuristic scan. It cannot replace an audit.",
    indexUnavailable: "This chain's public index is not reachable right now.",
    noIndex: "This chain has no keyless log index.",
    indexFailed: "This chain's public index did not answer.",
    rpcFailed: "This chain's public node did not answer.",
    rateLimit: "This chain's public index just hit its rate limit. Try again shortly.",
    token: "Token",
    spender: "Spender",
    amount: "Amount",
    age: "Approval age",
    risk: "Risk",
    finding: "Finding",
    address: "Address",
    resembles: "Looks like",
    symbol: "Symbol",
    kinds: {
      "lookalike-dust": "Small or ordinary incoming transfer from a look-alike",
      lookalike: "Looks like a real counterparty",
      "fake-token": "Copies a well-known token symbol",
      "scam-label": "Public index marks it as a scam",
      "zero-value-lookalike": "Zero-value transfer from a look-alike",
    },
    reasons: {
      "unverified-admin": "Unverified, and it also has a dangerous selector or a proxy",
      "eoa-proxy-admin": "Proxy admin looks like an ordinary address",
      dangerous: "Bytecode contains a common dangerous selector",
      proxy: "A proxy slot is set",
      unverified: "No verified source",
      plain: "None of the signals above",
    },
  },
};
let lang = "zh";
let tool = "";
let t = copy.zh;
let scanGen = 0;
function syncContext() {
  lang = document.documentElement.lang.startsWith("en") ? "en" : "zh";
  tool = document.body.dataset.tool || "";
  t = copy[lang];
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
function short(addr) {
  if (!addr || addr.length < 12) return addr || "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}
function risk(level) {
  return `<span class="badge ${esc(level)}">${esc(t[level] || level)}</span>`;
}
function chainError(code) {
  if (code === "INDEX_UNAVAILABLE") return t.indexUnavailable;
  if (code === "NO_INDEX") return t.noIndex;
  if (code === "RPC_FAILED") return t.rpcFailed;
  if (code === "INDEX_FAILED") return t.indexFailed;
  if (code === "RATE_LIMIT") return t.rateLimit;
  return code || t.fail;
}

function renderApprove(data) {
  const out = document.querySelector("#out");
  if (!out) return;
  const blocks = data.chains.map((chain) => {
    if (chain.error && !chain.approvals?.length) {
      return `<section class="panel"><h2>${esc(chain.name)}</h2><p class="error">${esc(chainError(chain.error))}</p></section>`;
    }
    const rows = (chain.approvals || []).map((item) => `<tr>
      <td class="addr" data-label="${esc(t.token)}">${esc(short(item.token))}<br>${esc(item.kind === "operator" ? t.operator : item.kind === "erc721" ? t.erc721 : t.erc20)}</td>
      <td class="addr" data-label="${esc(t.spender)}">${esc(item.spenderLabel || short(item.spender))}</td>
      <td data-label="${esc(t.amount)}">${item.unlimited ? esc(t.unlimited) : esc(t.limited)}</td>
      <td data-label="${esc(t.age)}">${item.ageDays == null ? esc(t.unknownAge) : item.stale ? esc(t.stale) : esc(t.fresh)}</td>
      <td data-label="${esc(t.risk)}">${risk(item.risk)}<br><span class="hint">${item.confirmed ? esc(t.confirmed) : esc(t.unconfirmed)}</span></td>
    </tr>`).join("");
    return `<section class="panel"><div class="row"><h2>${esc(chain.name)}</h2><div class="links">${chain.revokeUrl ? `<a href="${esc(chain.revokeUrl)}" target="_blank" rel="noopener noreferrer">${esc(t.revoke)}</a>` : ""}${chain.explorerUrl ? `<a href="${esc(chain.explorerUrl)}" target="_blank" rel="noopener noreferrer">${esc(t.explorer)}</a>` : ""}</div></div>${chain.truncated ? `<p class="note">${esc(t.truncated)}</p>` : ""}${rows ? `<div class="table-wrap"><table><thead><tr><th>${esc(t.token)}</th><th>${esc(t.spender)}</th><th>${esc(t.amount)}</th><th>${esc(t.age)}</th><th>${esc(t.risk)}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p>${esc(t.none)}</p>`}</section>`;
  });
  out.innerHTML = blocks.join("");
}

function renderPoison(data) {
  const out = document.querySelector("#out");
  if (!out) return;
  out.innerHTML = data.chains.map((chain) => {
    if (chain.error && !chain.findings?.length) return `<section class="panel"><h2>${esc(chain.name)}</h2><p class="error">${esc(chainError(chain.error))}</p></section>`;
    const rows = (chain.findings || []).map((item) => `<tr>
      <td data-label="${esc(t.finding)}">${esc(t.kinds[item.kind] || item.kind)}</td>
      <td class="addr" data-label="${esc(t.address)}"><a href="${esc(item.url || "#")}" target="_blank" rel="noopener noreferrer">${esc(item.address)}</a></td>
      <td class="addr" data-label="${esc(t.resembles)}">${esc(item.resembles || "—")}</td>
      <td data-label="${esc(t.symbol)}">${esc(item.symbol || "—")}</td>
    </tr>`).join("");
    return `<section class="panel"><h2>${esc(chain.name)}</h2><p class="note">${esc(t.transfers)}: ${esc(chain.transfersSeen || 0)}</p>${rows ? `<div class="table-wrap"><table><thead><tr><th>${esc(t.finding)}</th><th>${esc(t.address)}</th><th>${esc(t.resembles)}</th><th>${esc(t.symbol)}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p>${esc(t.noFindings)}</p>`}</section>`;
  }).join("");
}

function renderContract(data) {
  const out = document.querySelector("#out");
  if (!out) return;
  if (!data.isContract) {
    out.innerHTML = `<section class="panel"><h2>${esc(data.name)}</h2><p>${esc(t.notContract)}</p></section>`;
    return;
  }
  const verify = data.verified === true ? t.verified : data.verified === false ? t.unverified : t.verifyUnknown;
  const dangers = (data.dangers || []).map((item) => `<li><span class="mono">${esc(item.signature)}</span> <span class="mono">${esc(item.selector)}</span></li>`).join("");
  const reasons = (data.reasons || []).map((id) => `<li>${esc(t.reasons[id] || id)}</li>`).join("");
  out.innerHTML = `<section class="panel">
    <div class="row"><h2>${esc(data.name)}</h2>${risk(data.level)}</div>
    <p>${esc(t.audit)}</p>
    <p>${esc(verify)}</p>
    <p>${esc(t.proxy)}: ${esc(data.proxy?.kind || "none")}${data.proxy?.implementation ? ` · <span class="mono">${esc(data.proxy.implementation)}</span>` : ""}</p>
    <p>${data.proxy?.kind === "none" ? esc(t.noneProxy) : ""}</p>
    <p>${esc(t.owner)}: <span class="mono">${esc(data.owner?.address || "—")}</span> ${esc(data.owner?.kind || "")}</p>
    <ul>${reasons}</ul>
    ${dangers ? `<ul>${dangers}</ul>` : ""}
    ${data.url ? `<p class="links"><a href="${esc(data.url)}" target="_blank" rel="noopener noreferrer">${esc(t.explorer)}</a></p>` : ""}
  </section>`;
}

function scanStillCurrent(gen, toolNow) {
  return gen === scanGen && document.body.dataset.tool === toolNow && document.querySelector("#out");
}

async function run(address, chain) {
  syncContext();
  const gen = ++scanGen;
  const toolNow = tool;
  const tNow = t;
  const langNow = lang;
  const out = document.querySelector("#out");
  const button = document.querySelector(".panel-go");
  if (!out || !address) return;
  out.innerHTML = `<p class="panel">${esc(tNow.checking)}</p>`;
  if (button) button.disabled = true;
  try {
    const res = await fetch(`/${toolNow}/api/check?lang=${langNow}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address, chain }),
    });
    const data = await res.json();
    if (!scanStillCurrent(gen, toolNow)) return;
    t = tNow;
    tool = toolNow;
    if (!res.ok) throw new Error(data.message || tNow.fail);
    if (toolNow === "approve") renderApprove(data);
    else if (toolNow === "poison") renderPoison(data);
    else renderContract(data);
  } catch (error) {
    if (!scanStillCurrent(gen, toolNow)) return;
    const live = document.querySelector("#out");
    if (live) live.innerHTML = `<p class="error">${esc(error instanceof Error ? error.message : tNow.fail)}</p>`;
  } finally {
    if (gen === scanGen && button && button.isConnected) button.disabled = false;
  }
}

function bootScan() {
  syncContext();
  if (tool !== "approve" && tool !== "poison" && tool !== "contract") return;
  const params = new URL(location.href).searchParams;
  const addr = (params.get("addr") || params.get("address") || "").trim();
  const chain = params.get("chain") || document.querySelector('#shared-query select[name="chain"]')?.value || "ethereum";
  const sharedAddr = document.querySelector("#shared-addr");
  const sharedChain = document.querySelector('#shared-query select[name="chain"]');
  if (sharedAddr && addr) sharedAddr.value = addr;
  if (sharedChain && chain) sharedChain.value = chain;
  const out = document.querySelector("#out");
  const key = `${location.pathname}|${addr}|${chain}`;
  if (out && out.dataset.booted === key) return;
  if (out) out.dataset.booted = key;
  window.__xeyeScanKey = key;
  if (addr) run(addr, chain);
}
window.xeyeRunScan = run;
window.xeyeBootScan = bootScan;
bootScan();
