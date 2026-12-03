import { Hono } from "hono";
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

type AddressVerdict =
  | { chain: "btc"; address: string; verdict: "EXPOSED_BY_DESIGN" | "EXPOSED_SPENT" | "PROTECTED_HASH_ONLY" | "NO_ACTIVITY"; confirmedBtc?: number }
  | { chain: "evm"; address: string; verdict: "EXPOSED_SPENT" | "PROTECTED_HASH_ONLY" | "CONTRACT_CHECK_OWNERS"; evmDetails?: EvmChainResult[] }
  | { chain: "sol"; address: string; verdict: "EXPOSED_BY_DESIGN" };

const app = new Hono<{ Bindings: Env }>();
const limiter = new MemoryRateLimiter(30, 30); // 30 req capacity, refill 30/s (approx 30 rpm effectively per client)

app.use("*", cors());

app.get("/api/health", (c) => c.json({ ok: true }));

app.post("/api/check", async (c) => {
  const ip = clientIp(c.req.raw);
  if (!limiter.take(ip)) return c.json({ error: "RATE_LIMITED", message: T.errors.rateLimited.zh }, 429);
  const lang = getPreferredLang(c.req.raw, c.env);
  const body = (await c.req.json().catch(() => ({}))) as { text?: string; addresses?: string[] };
  const list = (Array.isArray(body.addresses) ? body.addresses : normalizeAddressesInput(body.text ?? "")).slice(0, 25);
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

app.post("/api/pqc/domain", async (c) => {
  const ip = clientIp(c.req.raw);
  if (!limiter.take(ip)) return c.json({ error: "RATE_LIMITED" }, 429);
  const body = (await c.req.json().catch(() => ({}))) as { domain?: string };
  const domain = (body.domain ?? "").trim();
  if (!isValidPublicHostname(domain)) return c.json({ error: "INVALID_HOSTNAME" }, 400);
  try {
    const res = await handleDomainCheck(c.env, { domain });
    return c.json(res);
  } catch (e: any) {
    if (e?.message === "INVALID_HOSTNAME") return c.json({ error: "INVALID_HOSTNAME" }, 400);
    return c.json({ error: "INTERNAL_ERROR" }, 500);
  }
});

app.post("/api/pqc/github", async (c) => {
  const ip = clientIp(c.req.raw);
  if (!limiter.take(ip)) return c.json({ error: "RATE_LIMITED" }, 429);
  const body = (await c.req.json().catch(() => ({}))) as { repo?: string };
  const repo = (body.repo ?? "").trim();
  if (!repo) return c.json({ error: "INVALID_REPO" }, 400);
  try {
    const res = await handleGithubScan(c.env, { repo });
    return c.json(res);
  } catch (e: any) {
    if (e?.message === "INVALID_REPO") return c.json({ error: "INVALID_REPO" }, 400);
    return c.json({ error: "UPSTREAM_ERROR" }, 502);
  }
});

app.post("/api/telegram/webhook", async (c) => {
  if (!verifyTelegramSecret(c.req.raw, c.env)) return c.json({ ok: false }, 403);
  const update = (await c.req.json().catch(() => null)) as any;
  if (!update?.message) return c.json({ ok: true });
  const msg = update.message;
  const chatId: number | undefined = msg?.chat?.id;
  if (!chatId) return c.json({ ok: true });
  const text: string = msg.text || "";
  const cmd = parseTelegramCommand(text);

  const baseUrl = new URL(c.req.url);
  baseUrl.pathname = "/";
  const dashboard = baseUrl.toString();

  switch (cmd.kind) {
    case "start":
      await telegramReply(
        c.env,
        chatId,
        "*欢迎使用公钥暴露自查*\\n使用 /check `<地址>` 或 /domain `<域名>` 开始。\\nWeb: " + dashboard
      );
      break;
    case "help":
      await telegramReply(
        c.env,
        chatId,
        "命令：\\n- /check `<地址>`\\n- /domain `<域名>`\\n直接粘贴地址也可。\\nWeb: " + dashboard
      );
      break;
    case "check": {
      const a = cmd.arg.trim();
      const resp = await fetch(new URL("/api/check", c.req.url).toString(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ addresses: [a] }),
      });
      const data: any = await resp.json();
      const item = data.results?.[0];
      await telegramReply(
        c.env,
        chatId,
        `地址: \`${a}\`\\n链: ${item?.chain}\\n结论: *${item?.verdict}*\\n仪表盘: ${dashboard}`
      );
      break;
    }
    case "domain": {
      const d = cmd.arg.trim();
      const resp = await fetch(new URL("/api/pqc/domain", c.req.url).toString(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain: d }),
      });
      const data: any = await resp.json();
      await telegramReply(
        c.env,
        chatId,
        `域名: \`${d}\`\\nCT 条目: ${data.ctEntriesChecked}\\n算法: ${(data.algorithms || [])
          .map((a: any) => `${a.alg}${a.keyBits ? `-${a.keyBits}` : ""}`)
          .join(", ") || "未知"}\\n仪表盘: ${dashboard}`
      );
      break;
    }
    case "address-only": {
      const a = cmd.arg.trim();
      const resp = await fetch(new URL("/api/check", c.req.url).toString(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ addresses: [a] }),
      });
      const data: any = await resp.json();
      const item = data.results?.[0];
      await telegramReply(
        c.env,
        chatId,
        `地址: \`${a}\`\\n链: ${item?.chain}\\n结论: *${item?.verdict}*\\n仪表盘: ${dashboard}`
      );
      break;
    }
    default:
      await telegramReply(c.env, chatId, "无法识别指令，发送 /help 查看帮助。");
  }

  return c.json({ ok: true });
});

// static assets fallback to ASSETS
app.all("*", async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;

