/**
 * Live end-to-end checks against a running xeye-key worker.
 *   E2E_BASE=http://127.0.0.1:43123 npm run test:e2e
 */
import { writeFileSync } from "node:fs";

const BASE = (process.env.E2E_BASE || "http://127.0.0.1:43123").replace(/\/$/, "");
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const P2PKH = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
const P2WPKH = "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh";
const P2TR = "bc1p5cyxnuxmeuwuvkwfem96lxxss9mds5t9w3xv2s";
const VITALIK = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const UNUSED = "0x000000000000000000000000000000000000abcd";
const SOL = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36ZGPTg";

const rows = [];

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

class Skip extends Error {}
function skip(message) {
  throw new Skip(message);
}

async function githubLimited() {
  const res = await fetch("https://api.github.com/rate_limit", {
    headers: { "user-agent": "xeye-key/0.1", accept: "application/vnd.github+json" },
  });
  if (res.status === 403 || res.status === 429) {
    const reset = res.headers.get("x-ratelimit-reset");
    return reset ? new Date(Number(reset) * 1000).toISOString() : "rate limited";
  }
  const data = await res.json();
  const core = data.resources?.core;
  if (core && core.remaining === 0) return new Date(core.reset * 1000).toISOString();
  return "";
}

async function check(cat, name, fn) {
  const t0 = performance.now();
  try {
    const extra = await fn();
    const ms = Math.round(performance.now() - t0);
    rows.push({ cat, name, ok: true, ms, extra: extra || "" });
    console.log(`PASS  ${cat}  ${name}  ${ms}ms${extra ? "  " + extra : ""}`);
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof Skip) {
      rows.push({ cat, name, ok: true, skip: true, ms, extra: message });
      console.log(`SKIP  ${cat}  ${name}  ${ms}ms  ${message}`);
      return;
    }
    rows.push({ cat, name, ok: false, ms, extra: message });
    console.log(`FAIL  ${cat}  ${name}  ${ms}ms  ${message}`);
    if (!message) console.log(err && err.stack ? err.stack : err);
  }
}

async function post(path, body, headers = {}, timeoutMs = 45000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { status: res.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

function noTrace(res) {
  assert(!/at\s+\w+\s+\(|stack/i.test(res.text), `raw error body: ${res.text.slice(0, 180)}`);
  assert(res.status < 500, `status ${res.status}: ${res.text.slice(0, 180)}`);
}

function byAddr(results, addr) {
  return (results || []).find((r) => String(r.address).toLowerCase() === addr.toLowerCase());
}

function evm(i) {
  return "0x" + i.toString(16).padStart(40, "0");
}
function btc(i) {
  return "1" + "TestAddr".repeat(3) + i.toString(16).padStart(4, "0");
}
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function sol(i) {
  let out = "S";
  for (let k = 0; k < 32; k++) out += B58[(i * 7 + k * 3) % B58.length];
  return out;
}

async function apiSuite() {
  await check("api", "health", async () => {
    const res = await fetch(BASE + "/key/api/health");
    const json = await res.json();
    assert(res.status === 200 && json.ok === true, JSON.stringify(json));
  });

  await check("api-single", "btc p2pkh genesis", async () => {
    const res = await post("/key/api/check", { addresses: [P2PKH] }, {}, 30000);
    noTrace(res);
    assert(res.status === 200, `status ${res.status}`);
    const item = byAddr(res.json.results, P2PKH);
    assert(item?.chain === "btc", "missing btc row");
    assert(item.verdict === "EXPOSED_BY_DESIGN", `verdict ${item.verdict}`);
    assert(typeof item.confirmedBtc === "number" && item.confirmedBtc > 0, `balance ${item.confirmedBtc}`);
    return `${item.verdict} btc=${item.confirmedBtc}`;
  });

  await check("api-single", "btc p2wpkh", async () => {
    const res = await post("/key/api/check", { addresses: [P2WPKH] }, {}, 30000);
    noTrace(res);
    const item = byAddr(res.json.results, P2WPKH);
    assert(item?.chain === "btc", "missing row");
    assert(["EXPOSED_SPENT", "PROTECTED_HASH_ONLY", "NO_ACTIVITY"].includes(item.verdict), item.verdict);
    assert(item.verdict !== "EXPOSED_BY_DESIGN", "segwit classified as taproot");
    return item.verdict;
  });

  await check("api-single", "btc taproot", async () => {
    const res = await post("/key/api/check", { addresses: [P2TR] }, {}, 30000);
    noTrace(res);
    const item = byAddr(res.json.results, P2TR);
    assert(item?.verdict === "EXPOSED_BY_DESIGN", `verdict ${item?.verdict}`);
    return item.verdict;
  });

  await check("api-single", "evm vitalik", async () => {
    const res = await post("/key/api/check", { addresses: [VITALIK] }, {}, 40000);
    noTrace(res);
    const item = byAddr(res.json.results, VITALIK);
    assert(item?.chain === "evm", "missing evm row");
    assert(Array.isArray(item.evmDetails) && item.evmDetails.length === 6, `chains ${item.evmDetails?.length}`);
    assert(item.verdict === "EXPOSED_SPENT", `verdict ${item.verdict} ${JSON.stringify(item.evmDetails.map((d) => [d.chain, d.nonce, d.error]))}`);
    return `${item.verdict} chains=${item.evmDetails.length}`;
  });

  await check("api-single", "evm usdc contract", async () => {
    const res = await post("/key/api/check", { addresses: [USDC] }, {}, 40000);
    noTrace(res);
    const item = byAddr(res.json.results, USDC);
    assert(item?.verdict === "CONTRACT_CHECK_OWNERS", `verdict ${item?.verdict}`);
    assert(item.evmDetails.length === 6, "expected 6 chains");
    return item.verdict;
  });

  await check("api-single", "evm unused eoa", async () => {
    const res = await post("/key/api/check", { addresses: [UNUSED] }, {}, 40000);
    noTrace(res);
    const item = byAddr(res.json.results, UNUSED);
    assert(item?.chain === "evm", "missing row");
    const spent = item.evmDetails.some((d) => typeof d.nonce === "number" && d.nonce > 0);
    const code = item.evmDetails.some((d) => d.code && d.code !== "0x" && !String(d.code).toLowerCase().startsWith("0xef0100"));
    if (!spent && !code) assert(item.verdict === "PROTECTED_HASH_ONLY", item.verdict);
    else if (code) assert(item.verdict === "CONTRACT_CHECK_OWNERS", item.verdict);
    else assert(item.verdict === "EXPOSED_SPENT", item.verdict);
    return item.verdict;
  });

  await check("api-single", "solana vines", async () => {
    const res = await post("/key/api/check", { addresses: [SOL] });
    noTrace(res);
    const item = byAddr(res.json.results, SOL);
    assert(item?.chain === "sol" && item.verdict === "EXPOSED_BY_DESIGN", JSON.stringify(item));
    return item.verdict;
  });

  await check("api-batch", "mixed 10 with dupes and separators", async () => {
    const text = [
      P2PKH,
      `${P2WPKH}, ${P2TR}`,
      `${VITALIK} ${USDC}`,
      SOL,
      P2PKH,
      UNUSED,
      "not-an-address",
      evm(9),
    ].join("\n");
    const res = await post("/key/api/check", { text }, {}, 90000);
    noTrace(res);
    assert(res.status === 200, `status ${res.status} ${res.text.slice(0, 160)}`);
    const got = res.json.results || [];
    const addrs = got.map((r) => r.address.toLowerCase());
    assert(addrs.filter((a) => a === P2PKH.toLowerCase()).length === 1, "duplicate not collapsed");
    for (const addr of [P2PKH, P2WPKH, P2TR, VITALIK, USDC, SOL, UNUSED, evm(9)]) {
      assert(byAddr(got, addr), `missing ${addr}`);
    }
    assert(!got.some((r) => r.address === "not-an-address"), "garbage kept");
    return `n=${got.length}`;
  });

  const batch25 = [
    P2PKH, P2WPKH, P2TR, VITALIK, USDC, UNUSED, SOL,
    ...Array.from({ length: 8 }, (_, i) => evm(100 + i)),
    ...Array.from({ length: 6 }, (_, i) => btc(i)),
    ...Array.from({ length: 4 }, (_, i) => sol(i)),
  ];
  assert(new Set(batch25.map((a) => a.toLowerCase())).size === 25, `fixture size ${batch25.length}`);

  await check("api-batch", "max 25 unique", async () => {
    const res = await post("/key/api/check", { addresses: batch25 }, {}, 180000);
    noTrace(res);
    assert(res.status === 200, `status ${res.status} ${res.text.slice(0, 200)}`);
    const got = res.json.results || [];
    assert(got.length === 25, `got ${got.length}`);
    const chains = new Set(got.map((r) => r.chain));
    assert(chains.has("btc") && chains.has("evm") && chains.has("sol"), [...chains].join(","));
    return `n=${got.length}`;
  });

  await check("api-batch", "26 addresses rejected", async () => {
    const res = await post("/key/api/check", { addresses: [...batch25, evm(200)] });
    noTrace(res);
    assert(res.status === 400, `status ${res.status} ${res.text.slice(0, 160)}`);
    assert(res.json?.error === "TOO_MANY", JSON.stringify(res.json));
    return res.json.error;
  });

  await check("api-batch", "empty, garbage, script, bad checksum", async () => {
    const empty = await post("/key/api/check", {});
    const blank = await post("/key/api/check", { text: "   \n  " });
    const garbage = await post("/key/api/check", { text: "hello world" });
    const script = await post("/key/api/check", { text: "<script>alert(1)</script>" });
    const checksum = await post("/key/api/check", { addresses: ["0xd8da6BF26964aF9D7eEd9e03E53415D37aA96045"] }, {}, 40000);
    for (const res of [empty, blank, garbage, script, checksum]) noTrace(res);
    assert(empty.status === 400 && empty.json?.error === "INVALID_INPUT", `empty ${empty.status}`);
    assert(blank.status === 400, `blank ${blank.status}`);
    assert(garbage.status === 400 || (garbage.status === 200 && (garbage.json.results || []).length === 0), `garbage ${garbage.status}`);
    assert(script.status < 500 && !/<script>/.test(JSON.stringify(script.json?.results || [])), "script echoed");
    assert(checksum.status === 200, `checksum ${checksum.status}`);
    const item = byAddr(checksum.json.results, VITALIK);
    assert(item?.chain === "evm", "checksum address dropped");
    return `empty=${empty.status} garbage=${garbage.status} checksum=${item.verdict}`;
  });

  await check("pqc", "domain cloudflare.com", async () => {
    const res = await post("/key/api/pqc/domain", { domain: "cloudflare.com", lang: "zh" }, {}, 70000);
    noTrace(res);
    assert(res.status === 200, `${res.status} ${res.text.slice(0, 180)}`);
    assert(Array.isArray(res.json.algorithms), "no algorithms");
    const notes = (res.json.notes || []).join(" | ");
    if ((res.json.ctEntriesChecked || 0) > 0) return `ct=${res.json.ctEntriesChecked} algs=${res.json.algorithms.length}`;
    assert(/crt\.sh/.test(notes), notes);
    return `ct upstream: ${notes}`;
  });

  await check("pqc", "domain github.com", async () => {
    const res = await post("/key/api/pqc/domain", { domain: "github.com", lang: "en" }, {}, 70000);
    noTrace(res);
    assert(res.status === 200, `${res.status} ${res.text.slice(0, 180)}`);
    const notes = (res.json.notes || []).join(" | ");
    if ((res.json.ctEntriesChecked || 0) > 0) return `ct=${res.json.ctEntriesChecked}`;
    assert(/crt\.sh/.test(notes), notes);
    return `ct upstream: ${notes}`;
  });

  const ssrf = ["127.0.0.1", "localhost", "169.254.169.254", "10.0.0.1", "http://[::1]"];
  await check("pqc", "ssrf targets rejected", async () => {
    const codes = [];
    for (const domain of ssrf) {
      const res = await post("/key/api/pqc/domain", { domain });
      noTrace(res);
      assert(res.status === 400, `${domain} -> ${res.status} ${res.text.slice(0, 80)}`);
      codes.push(res.status);
    }
    return codes.join(",");
  });

  await check("pqc", "github invalid repo format", async () => {
    const bad = await post("/key/api/pqc/github", { repo: "not a repo" });
    noTrace(bad);
    assert(bad.status === 400 && bad.json?.error === "INVALID_REPO", JSON.stringify(bad.json));
    return "400";
  });

  await check("pqc", "github missing repo", async () => {
    const limited = await githubLimited();
    if (limited) return skip(`GitHub unauthenticated limit is 0 until ${limited}`);
    const missing = await post("/key/api/pqc/github", { repo: "octocat/xeye-key-missing-repo-9f3a" }, {}, 30000);
    if (missing.status === 502 && missing.json?.reason === "RATE_LIMIT") return skip("worker GitHub IP is rate limited");
    noTrace(missing);
    assert(missing.status === 404 && missing.json?.error === "NOT_FOUND", `${missing.status} ${missing.text.slice(0, 120)}`);
    return "404";
  });

  await check("pqc", "github honojs/hono cbom", async () => {
    const limited = await githubLimited();
    if (limited) return skip(`GitHub unauthenticated limit is 0 until ${limited}`);
    const res = await post("/key/api/pqc/github", { repo: "honojs/hono", lang: "zh" }, {}, 180000);
    if (res.status === 502 && res.json?.reason === "RATE_LIMIT") return skip("worker GitHub IP is rate limited");
    noTrace(res);
    assert(res.status === 200, `${res.status} ${res.text.slice(0, 200)}`);
    const cbom = res.json.cbom;
    assert(cbom?.bomFormat === "CycloneDX", cbom?.bomFormat);
    assert(cbom?.specVersion === "1.6", cbom?.specVersion);
    assert(Array.isArray(cbom.components), "no components");
    assert(res.json.readinessScore >= 0 && res.json.readinessScore <= 100, `score ${res.json.readinessScore}`);
    const list = (res.json.checklist || []).join(" ");
    assert(/CNSA 2\.0/.test(list), list.slice(0, 160));
    return `score=${res.json.readinessScore} files=${res.json.filesScanned} components=${cbom.components.length}`;
  });

  await check("telegram", "start help check paste", async () => {
    const send = (text) => post("/key/api/telegram/webhook", { message: { chat: { id: 1 }, text } }, {}, 40000);
    const start = await send("/start");
    const help = await send("/help");
    const checked = await send(`/check ${P2TR}`);
    const pasted = await send(SOL);
    for (const res of [start, help, checked, pasted]) {
      noTrace(res);
      assert(res.status === 200 && res.json?.ok === true, `${res.status} ${res.text.slice(0, 120)}`);
    }
    return "ok";
  });

  await check("telegram", "wrong webhook secret", async () => {
    const res = await post(
      "/key/api/telegram/webhook",
      { message: { chat: { id: 1 }, text: "/start" } },
      { "X-Telegram-Bot-Api-Secret-Token": "wrong-token" }
    );
    noTrace(res);
    if (res.status === 403) return "rejected";
    assert(res.status === 200 && res.json?.ok === true, `${res.status} ${res.text.slice(0, 80)}`);
    return "secret unset, wrong token accepted";
  });
}

async function browserSuite() {
  let puppeteer;
  try {
    puppeteer = (await import("puppeteer-core")).default;
  } catch {
    puppeteer = (await import("/tmp/pw/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js")).default;
  }
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: "new",
    ignoreHTTPSErrors: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--ignore-certificate-errors"],
  });
  try {
    await check("ui", "desktop 1280 scan history domain theme share", async () => {
      const page = await browser.newPage();
      const errors = [];
      const failed = [];
      page.on("pageerror", (e) => errors.push(String(e) || "pageerror"));
      page.on("console", (msg) => {
        if (msg.type() !== "error") return;
        const where = msg.location();
        errors.push(msg.text() || `console ${where.url || ""}:${where.lineNumber || 0}`);
      });
      page.on("response", (res) => {
        const url = res.url();
        if (res.status() >= 400 && url.startsWith(BASE)) failed.push(`${res.status()} ${url}`);
      });
      await page.setViewport({ width: 1280, height: 800 });
      await page.goto(BASE + "/key", { waitUntil: "networkidle0", timeout: 30000 });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: "networkidle0" });

      const batch = [P2TR, P2WPKH, VITALIK, USDC, SOL].join("\n");
      await page.focus("#addr-input");
      await page.$eval("#addr-input", (el, value) => { el.value = value; el.dispatchEvent(new Event("input")); }, batch);
      await page.click("#check-btn");
      await page.waitForFunction(
        () => document.querySelectorAll("#addr-result .rrow").length >= 5 && !document.querySelector("#check-btn").disabled,
        { timeout: 120000 }
      );
      const badges = await page.$$eval("#addr-result .badge", (nodes) => nodes.map((n) => n.textContent.trim()));
      assert(badges.length >= 5, `badges ${badges.length}`);

      const hist = await page.$eval("#history-list", (el) => el.textContent);
      assert(!hist.includes("还没有查过"), "history empty after scan");
      await page.click('#history-filters [data-hfilter="chain"]');
      const chainPressed = await page.$eval('#history-filters [data-hfilter="chain"]', (el) => el.getAttribute("aria-pressed"));
      assert(chainPressed === "true", "chain filter");
      await page.click('#history-filters [data-hfilter="domain"]');
      const domainHist = await page.$eval("#history-list", (el) => el.textContent);
      assert(domainHist.includes("还没有查过") || domainHist.includes("Nothing checked"), domainHist.slice(0, 40));
      await page.click('#history-filters [data-hfilter="all"]');
      await page.click("#history-clear");
      await page.click("#history-clear");
      const cleared = await page.$eval("#history-list", (el) => el.textContent);
      assert(cleared.includes("还没有查过"), cleared.slice(0, 40));

      await page.click("#tab-pqc");
      await page.$eval("#domain-input", (el) => { el.value = "cloudflare.com"; });
      await page.click("#domain-btn");
      await page.waitForFunction(
        () => document.querySelector("#domain-score").textContent !== "–" && !document.querySelector("#domain-btn").disabled,
        { timeout: 70000 }
      );
      await page.click("#sub-repo");
      const exportLabel = await page.$eval("#download-cbom", (el) => el.textContent.trim());
      assert(exportLabel.length > 0, "missing cbom button");

      await page.$eval('a[data-lang-link="en"]', (el) => el.click());
      try {
        await page.waitForFunction(() => (document.documentElement.dataset.shellReady || "").includes("lang=en"), { timeout: 45000 });
      } catch (error) {
        const state = await page.evaluate(() => ({
          ready: document.documentElement.dataset.shellReady || "",
          href: location.href,
          h1: document.querySelector("h1")?.textContent || "",
          en: document.querySelector("[data-lang-link=en]")?.getAttribute("href") || "",
        }));
        throw new Error(`${error.message} ${JSON.stringify(state)} page=${errors.slice(0, 3).join(" | ")} http=${failed.slice(0, 3).join(" | ")}`);
      }
      const en = await page.$eval("h1", (el) => el.textContent);
      assert(en.includes("Quantum Key Risk Check"), en);
      await page.$eval("#theme-toggle", (btn) => btn.click());
      const theme = await page.evaluate(() => document.documentElement.dataset.theme);
      assert(theme === "light", theme);
      const mark = await page.$eval(".shell-brand", (el) => el.getBoundingClientRect().width);
      const key = await page.$eval(".brand-key", (el) => el.textContent.trim());
      assert(mark > 40 && key === "Quantum Key Risk Check", `mark ${mark} ${key}`);
      await page.$eval('a[data-lang-link="zh"]', (el) => el.click());
      try {
        await page.waitForFunction(() => {
          const ready = document.documentElement.dataset.shellReady || "";
          const h1 = document.querySelector("h1")?.textContent || "";
          return h1.includes("量子密钥风险检测") && ready.startsWith("/key") && !ready.includes("lang=en");
        }, { timeout: 45000 });
      } catch (error) {
        const state = await page.evaluate(() => ({
          ready: document.documentElement.dataset.shellReady || "",
          href: location.href,
          h1: document.querySelector("h1")?.textContent || "",
          stored: localStorage.getItem("lang") || "",
        }));
        throw new Error(`${error.message} ${JSON.stringify(state)} page=${errors.slice(0, 3).join(" | ")}`);
      }
      await page.$eval("#theme-toggle", (btn) => btn.click());

      await page.click("#tab-chain");
      await page.click("#gen-share");
      const card = await page.$eval("#share-card", (el) => el.innerText);
      assert(card.includes("量子密钥风险检测"), card.slice(0, 120));
      assert(await page.$("#share-card .wordmark"), "share card missing wordmark");
      const open = await page.$eval("#share-modal", (el) => el.classList.contains("open"));
      assert(open, "modal closed");

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(overflow <= 1, `overflow ${overflow}`);
      assert(errors.length === 0, errors.join(" | ").slice(0, 240));
      assert(failed.length === 0, failed.join(" | ").slice(0, 240));
      await page.close();
      return `badges=${badges.length}`;
    });

    await check("ui", "mobile 375 no overflow", async () => {
      const page = await browser.newPage();
      const errors = [];
      const failed = [];
      page.on("pageerror", (e) => errors.push(String(e) || "pageerror"));
      page.on("console", (msg) => {
        if (msg.type() !== "error") return;
        const where = msg.location();
        errors.push(msg.text() || `console ${where.url || ""}:${where.lineNumber || 0}`);
      });
      page.on("response", (res) => {
        if (res.status() >= 400 && res.url().startsWith(BASE)) failed.push(`${res.status()} ${res.url()}`);
      });
      await page.setViewport({ width: 375, height: 812 });
      await page.goto(BASE + "/key", { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.evaluate(() => localStorage.removeItem("lang"));
      await page.goto(BASE + "/key", { waitUntil: "networkidle0", timeout: 30000 });
      const box = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        mark: document.querySelector(".shell-brand")?.getBoundingClientRect().width || 0,
        key: document.querySelector(".brand-key")?.textContent?.trim(),
        filters: document.querySelectorAll("#history-filters button").length,
        h1: document.querySelector("h1")?.textContent || "",
      }));
      assert(box.overflow <= 1, `overflow ${box.overflow}`);
      assert(box.mark > 30 && box.key === "量子密钥风险检测", JSON.stringify(box));
      assert(box.filters === 4, `filters ${box.filters}`);
      assert(box.h1.includes("量子密钥风险检测"), box.h1);
      await page.$eval("#theme-toggle", (btn) => btn.click());
      await page.$eval('a[data-lang-link="en"]', (el) => el.click());
      await page.waitForFunction(() => (document.documentElement.dataset.shellReady || "").includes("lang=en"));
      const enOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(enOverflow <= 1, `en overflow ${enOverflow}`);
      assert(errors.length === 0, errors.join(" | ").slice(0, 240));
      assert(failed.length === 0, failed.join(" | ").slice(0, 240));
      await page.close();
      return "375 ok";
    });
  } finally {
    await browser.close();
  }
}

const started = performance.now();
const only = process.env.E2E_ONLY || "";
if (!only || only === "api") await apiSuite();
if (!only || only === "ui") await browserSuite();
const failed = rows.filter((r) => !r.ok);
const skipped = rows.filter((r) => r.skip);
const summary = {
  base: BASE,
  total: rows.length,
  passed: rows.filter((r) => r.ok && !r.skip).length,
  skipped: skipped.length,
  failed: failed.length,
  ms: Math.round(performance.now() - started),
  rows,
};
writeFileSync("/tmp/e2e-report.json", JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed} passed, ${summary.skipped} skipped, ${summary.failed} failed, ${summary.total} total, ${summary.ms}ms`);
if (failed.length) process.exit(1);
