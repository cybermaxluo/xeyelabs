import { Hono, type Context } from "hono";
import type { Env } from "./env.d.ts";
import { cors } from "hono/cors";
import { getPreferredLang, T } from "./utils/i18n";
import { MemoryRateLimiter, clientIp } from "./utils/rateLimiter";
import { normalizeAddressesInput, isLikelyBitcoinMainnet, isLikelyEvmAddress, isLikelySolanaAddress, isValidPublicHostname } from "./utils/validators";
import { fetchBtcAddressStats, classifyBitcoinAddress } from "./classifiers/btc";
import { classifyEvm, queryEvmAcrossChains, type EvmChainResult } from "./classifiers/evm";
import { classifySolanaAddress } from "./classifiers/solana";
import { handleDomainCheck } from "./routes/pqc-domain";
import { handleGithubScan } from "./routes/pqc-github";
import { parseTelegramCommand, verifyTelegramSecret, telegramReply } from "./routes/telegram";
import { INDEXNOW_KEY, SEO_CONTENT_TYPES, seoAssetResponse } from "./routes/seo";
import { HSTS_VALUE, canonicalRedirectTarget, redirectStatus } from "./routes/redirect";
import { localizedHome } from "./routes/locale-html";
import { brandHome } from "./routes/brand-html";
import { isLegacyBlogPath, statusDocument } from "./routes/status";
import { lookupPage, toolLang, toolPage } from "./routes/tool-html";
import { migrateAddress, migratePage } from "./routes/migrate-html";
import { resolveResearch } from "./routes/research";
import { scanApprovals, scanContract, scanPoison } from "./tools/scan";

type AddressVerdict =
  | { chain: "btc"; address: string; verdict: "EXPOSED_BY_DESIGN" | "EXPOSED_SPENT" | "PROTECTED_HASH_ONLY" | "NO_ACTIVITY"; confirmedBtc?: number }
  | { chain: "evm"; address: string; verdict: "EXPOSED_SPENT" | "PROTECTED_HASH_ONLY" | "CONTRACT_CHECK_OWNERS"; evmDetails?: EvmChainResult[] }
  | { chain: "sol"; address: string; verdict: "EXPOSED_BY_DESIGN" };

const DEFAULT_APP_URL = "https://xeye.io/key";

function dedupe(items: string[]): string[] {
  const out: string[] = [];
  for (const raw of items) {
    const item = raw.trim();
    if (!item || out.includes(item)) continue;
    out.push(item);
  }
  return out;
}

function appUrl(env: Env): string {
  const raw = env.APP_URL?.trim();
  if (!raw) return DEFAULT_APP_URL;
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return DEFAULT_APP_URL;
    return raw.replace(/\/$/, "");
  } catch {
    return DEFAULT_APP_URL;
  }
}

function pageLink(env: Env): string {
  const url = appUrl(env);
  let label = "xeye.io/key";
  try {
    const parsed = new URL(url);
    label = `${parsed.host}${parsed.pathname}`.replace(/\/$/, "");
  } catch {
    label = "xeye.io/key";
  }
  const escaped = label.replace(/[.*_\[\]()~`>#+\-=|{}!]/g, "\\$&");
  return `[${escaped}](${url})`;
}

const app = new Hono<{ Bindings: Env }>();
const limiter = new MemoryRateLimiter(30, 30); // 30 req capacity, refill 30/s (approx 30 rpm effectively per client)

app.use("*", async (c, next) => {
  const target = canonicalRedirectTarget(c.req.raw);
  if (target) {
    c.header("Strict-Transport-Security", HSTS_VALUE);
    return c.redirect(target, redirectStatus(c.req.method));
  }
  await next();
  c.header("Strict-Transport-Security", HSTS_VALUE);
});

app.use("*", cors());

app.all("/api/*", (c) => {
  const url = new URL(c.req.url);
  url.pathname = `/key${url.pathname}`;
  return c.redirect(url.toString(), redirectStatus(c.req.method));
});

app.get("/key/api/health", (c) => c.json({ ok: true }));

const TOOL_IDS = ["approve", "poison", "contract"] as const;

app.post("/approve/api/check", (c) => toolCheck(c, "approve"));
app.post("/poison/api/check", (c) => toolCheck(c, "poison"));
app.post("/contract/api/check", (c) => toolCheck(c, "contract"));

async function toolCheck(c: { req: { raw: Request; json: () => Promise<unknown> }; env: Env | undefined; json: (body: unknown, status?: number) => Response }, id: (typeof TOOL_IDS)[number]) {
  const lang = getPreferredLang(c.req.raw, c.env ?? {});
  if (!limiter.take(clientIp(c.req.raw))) {
    return c.json({ error: "RATE_LIMITED", message: T.errors.rateLimited[lang] }, 429);
  }
  const body = (await c.req.json().catch(() => ({}))) as { address?: string; chain?: string };
  const address = typeof body.address === "string" ? body.address.trim() : "";
  if (!isLikelyEvmAddress(address)) {
    return c.json({ error: "INVALID_INPUT", message: lang === "en" ? "Need an EVM address that starts with 0x." : "需要一个 0x 开头的 EVM 地址。" }, 400);
  }
  try {
    if (id === "approve") return c.json(await scanApprovals(address, c.env));
    if (id === "poison") return c.json(await scanPoison(address, c.env));
    const chain = typeof body.chain === "string" && body.chain ? body.chain : "ethereum";
    return c.json(await scanContract(address, chain));
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "INVALID_INPUT") {
      return c.json({ error: "INVALID_INPUT", message: lang === "en" ? "Need an EVM address that starts with 0x." : "需要一个 0x 开头的 EVM 地址。" }, 400);
    }
    return c.json({ error: "UPSTREAM", message: lang === "en" ? "Public data did not come back completely this time." : "公开数据这次没有返回完整结果。" }, 502);
  }
}

for (const path of Object.keys(SEO_CONTENT_TYPES)) {
  app.get(path, (c) => seoAssetResponse(c.req.raw, (req) => c.env.ASSETS.fetch(req), path));
}

app.get(`/${INDEXNOW_KEY}.txt`, (c) =>
  c.text(INDEXNOW_KEY, 200, { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" })
);

app.post("/key/api/check", async (c) => {
  const lang = getPreferredLang(c.req.raw, c.env);
  const ip = clientIp(c.req.raw);
  if (!limiter.take(ip)) return c.json({ error: "RATE_LIMITED", message: T.errors.rateLimited[lang] }, 429);
  const body = (await c.req.json().catch(() => ({}))) as { text?: string; addresses?: string[] };
  const list = Array.isArray(body.addresses)
    ? dedupe(body.addresses.map((a) => String(a)))
    : normalizeAddressesInput(typeof body.text === "string" ? body.text : "");
  if (list.length > 25) return c.json({ error: "TOO_MANY", message: T.errors.tooMany[lang] }, 400);
  if (!list.length) return c.json({ error: "INVALID_INPUT", message: T.errors.invalidInput[lang] }, 400);

  const results: AddressVerdict[] = [];
  await Promise.all(
    (list as string[]).map(async (addr: string) => {
      if (isLikelyBitcoinMainnet(addr)) {
        const stats = await fetchBtcAddressStats(addr);
        const r = classifyBitcoinAddress(addr, stats);
        results.push({ chain: "btc", address: addr, verdict: r.verdict, confirmedBtc: r.confirmedBtc });
      } else if (isLikelyEvmAddress(addr)) {
        const evmResults = await queryEvmAcrossChains(addr);
        const verdict = classifyEvm(evmResults);
        results.push({ chain: "evm", address: addr, verdict, evmDetails: evmResults });
      } else if (isLikelySolanaAddress(addr)) {
        const r = classifySolanaAddress(addr);
        results.push({ chain: "sol", address: addr, verdict: r.verdict });
      }
    })
  );

  return c.json({ results, lang });
});

app.post("/key/api/pqc/domain", async (c) => {
  const lang = getPreferredLang(c.req.raw, c.env);
  const ip = clientIp(c.req.raw);
  if (!limiter.take(ip)) return c.json({ error: "RATE_LIMITED", message: T.errors.rateLimited[lang] }, 429);
  const body = (await c.req.json().catch(() => ({}))) as { domain?: string; lang?: string };
  const domain = (body.domain ?? "").trim();
  const noteLang = body.lang === "en" || body.lang === "zh" ? body.lang : lang;
  if (!isValidPublicHostname(domain)) return c.json({ error: "INVALID_HOSTNAME" }, 400);
  try {
    const res = await handleDomainCheck(c.env, { domain, lang: noteLang });
    return c.json(res);
  } catch (e: any) {
    if (e?.message === "INVALID_HOSTNAME") return c.json({ error: "INVALID_HOSTNAME" }, 400);
    return c.json({ error: "INTERNAL_ERROR" }, 500);
  }
});

app.post("/key/api/pqc/github", async (c) => {
  const lang = getPreferredLang(c.req.raw, c.env);
  const ip = clientIp(c.req.raw);
  if (!limiter.take(ip)) return c.json({ error: "RATE_LIMITED", message: T.errors.rateLimited[lang] }, 429);
  const body = (await c.req.json().catch(() => ({}))) as { repo?: string; lang?: string };
  const repo = (body.repo ?? "").trim();
  const noteLang = body.lang === "en" || body.lang === "zh" ? body.lang : lang;
  if (!repo) return c.json({ error: "INVALID_REPO" }, 400);
  try {
    const res = await handleGithubScan(c.env, { repo, lang: noteLang });
    return c.json(res);
  } catch (e: any) {
    const msg = String(e?.message || "");
    if (msg === "INVALID_REPO") return c.json({ error: "INVALID_REPO" }, 400);
    if (/GitHub HTTP 404/.test(msg)) return c.json({ error: "NOT_FOUND" }, 404);
    if (msg === "GITHUB_RATE_LIMIT") return c.json({ error: "UPSTREAM_ERROR", reason: "RATE_LIMIT" }, 502);
    return c.json({ error: "UPSTREAM_ERROR" }, 502);
  }
});

app.post("/key/api/telegram/webhook", async (c) => {
  if (!verifyTelegramSecret(c.req.raw, c.env)) return c.json({ ok: false }, 403);
  const update = (await c.req.json().catch(() => null)) as any;
  if (!update?.message) return c.json({ ok: true });
  const msg = update.message;
  const chatId: number | undefined = msg?.chat?.id;
  if (!chatId) return c.json({ ok: true });
  const text: string = msg.text || "";
  const cmd = parseTelegramCommand(text);

  const page = pageLink(c.env);

  switch (cmd.kind) {
    case "start":
      await telegramReply(c.env, chatId, ["*量子密钥风险检测*", "*Quantum Key Risk Check*", "/check `<地址>` 或 /domain `<域名>`", page].join("\n"));
      break;
    case "help":
      await telegramReply(c.env, chatId, ["/check `<地址>`", "/domain `<域名>`", "也可以直接贴地址", page].join("\n"));
      break;
    case "check": {
      const a = cmd.arg.trim();
      const resp = await fetch(new URL("/key/api/check", c.req.url).toString(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ addresses: [a] }),
      });
      const data: any = await resp.json();
      const item = data.results?.[0];
      await telegramReply(
        c.env,
        chatId,
        [`地址: \`${a}\``, `链: ${item?.chain}`, `结论: \`${item?.verdict ?? ""}\``, page].join("\n")
      );
      break;
    }
    case "domain": {
      const d = cmd.arg.trim();
      const resp = await fetch(new URL("/key/api/pqc/domain", c.req.url).toString(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain: d }),
      });
      const data: any = await resp.json();
      await telegramReply(
        c.env,
        chatId,
        [
          `域名: \`${d}\``,
          `CT: ${data.ctEntriesChecked}`,
          `算法: ${(data.algorithms || []).map((a: any) => `${a.alg}${a.keyBits ? `-${a.keyBits}` : ""}`).join(", ") || "没读到"}`,
          page,
        ].join("\n")
      );
      break;
    }
    case "address-only": {
      const a = cmd.arg.trim();
      const resp = await fetch(new URL("/key/api/check", c.req.url).toString(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ addresses: [a] }),
      });
      const data: any = await resp.json();
      const item = data.results?.[0];
      await telegramReply(
        c.env,
        chatId,
        [`地址: \`${a}\``, `链: ${item?.chain}`, `结论: \`${item?.verdict ?? ""}\``, page].join("\n")
      );
      break;
    }
    default:
      await telegramReply(c.env, chatId, "看不懂。发 /help。");
  }

  return c.json({ ok: true });
});

app.get("/index.html", (c) => {
  const url = new URL(c.req.url);
  url.pathname = "/";
  return c.redirect(url.toString(), 301);
});

app.get("/key/index.html", (c) => {
  const url = new URL(c.req.url);
  url.pathname = "/key";
  return c.redirect(url.toString(), 301);
});

app.get("/key/", (c) => {
  const url = new URL(c.req.url);
  url.pathname = "/key";
  return c.redirect(url.toString(), 301);
});

app.on(["GET", "HEAD"], "/key", (c) => localizedHome(c.req.raw, (req) => c.env.ASSETS.fetch(req)));

app.on(["GET", "HEAD"], "/", (c) => brandHome(c.req.raw, (req) => c.env.ASSETS.fetch(req)));

for (const id of TOOL_IDS) {
  app.get(`/${id}/`, (c) => {
    const url = new URL(c.req.url);
    url.pathname = `/${id}`;
    return c.redirect(url.toString(), 301);
  });
  app.on(["GET", "HEAD"], `/${id}`, (c) => {
    const url = new URL(c.req.url);
    const addr = (url.searchParams.get("addr") || url.searchParams.get("address") || "").trim();
    const chain = url.searchParams.get("chain") || "ethereum";
    return c.html(toolPage(id, toolLang(url), addr, chain));
  });
}

app.on(["GET", "HEAD"], "/research", (c) => researchResponse(c));
app.on(["GET", "HEAD"], "/research/*", (c) => researchResponse(c));

async function researchResponse(c: Context<{ Bindings: Env }>) {
  const url = new URL(c.req.url);
  if (url.pathname.length > "/research".length && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.replace(/\/+$/, "");
    return c.redirect(url.toString(), 301);
  }
  const lang = url.searchParams.get("lang") === "en" ? "en" : "zh";
  const resolved = resolveResearch(url.pathname, lang);
  if (!resolved) {
    const missing = c.html(statusDocument(404), 404);
    missing.headers.set("x-robots-tag", "noindex");
    return missing;
  }
  const assetUrl = new URL(c.req.url);
  assetUrl.pathname = resolved.file;
  assetUrl.search = "";
  const asset = await c.env.ASSETS.fetch(new Request(assetUrl.toString(), { method: "GET" }));
  if (asset.status === 404) return c.html(statusDocument(404), 404);
  const headers = new Headers(asset.headers);
  if (resolved.kind === "page") headers.set("content-type", "text/html; charset=utf-8");
  if (resolved.file.endsWith(".csv")) headers.set("content-type", "text/csv; charset=utf-8");
  if (resolved.file.endsWith(".json")) headers.set("content-type", "application/json; charset=utf-8");
  headers.set("x-robots-tag", "all");
  headers.set("cache-control", "public, max-age=300");
  return new Response(c.req.method === "HEAD" ? null : asset.body, { status: asset.status, headers });
}

app.get("/migrate/", (c) => {
  const url = new URL(c.req.url);
  url.pathname = "/migrate";
  return c.redirect(url.toString(), 301);
});

app.on(["GET", "HEAD"], "/migrate", (c) => {
  const url = new URL(c.req.url);
  const lang = url.searchParams.get("lang") === "en" ? "en" : "zh";
  const address = migrateAddress(url.searchParams.get("addr") || url.searchParams.get("address"));
  return c.html(migratePage(lang, address));
});

app.get("/lookup", (c) => {
  const url = new URL(c.req.url);
  const lang = toolLang(url);
  const address = (url.searchParams.get("addr") || url.searchParams.get("address") || "").trim();
  if (address && !isLikelyEvmAddress(address)) {
    const dest = new URL(url.toString());
    dest.pathname = "/key";
    dest.search = "";
    dest.searchParams.set("addr", address);
    if (lang === "en") dest.searchParams.set("lang", "en");
    return c.redirect(dest.toString(), 302);
  }
  return c.html(lookupPage(address, lang));
});

app.all("*", async (c) => {
  const path = new URL(c.req.url).pathname;
  if (isLegacyBlogPath(path)) {
    c.header("x-robots-tag", "noindex");
    return c.html(statusDocument(410), 410);
  }
  if (c.req.method !== "GET" && c.req.method !== "HEAD") return c.text("Not found", 404);
  const asset = await c.env.ASSETS.fetch(c.req.raw);
  if (asset.status === 404) {
    c.header("x-robots-tag", "noindex");
    return c.html(statusDocument(404), 404);
  }
  return asset;
});

export default app;

