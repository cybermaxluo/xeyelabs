import { afterEach, describe, it, expect, vi } from "vitest";
import { parseTelegramCommand, verifyTelegramSecret } from "../src/routes/telegram";
import app from "../src/index";

afterEach(() => vi.unstubAllGlobals());

describe("Telegram checks inside the Worker", () => {
  it.each([
    "/check bc1p5cyxnuxmeuwuvkwfem96lxxss9mds5t9w3xv2s",
    "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36ZGPTg",
    "/domain cloudflare.com",
  ])("handles %s without fetching its own public hostname", async (text) => {
    vi.stubGlobal("fetch", async (input: string) => {
      const url = new URL(String(input));
      // A same-zone network fetch can reach the origin/static fallback, not the Worker router.
      if (url.hostname === "xeye.io") return new Response("<!doctype html><html></html>");
      if (url.hostname === "crt.sh") return Response.json([]);
      return Response.json({ chain_stats: { funded_txo_sum: 0, spent_txo_sum: 0, spent_txo_count: 0 } });
    });
    const response = await app.request("https://xeye.io/key/api/telegram/webhook", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: { chat: { id: 1 }, text } }),
    }, {} as any);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});

describe("Telegram command parsing", () => {
  it("/start", () => {
    expect(parseTelegramCommand("/start")).toEqual({ kind: "start" });
  });
  it("/help", () => {
    expect(parseTelegramCommand("/help")).toEqual({ kind: "help" });
  });
  it("/check with arg", () => {
    expect(parseTelegramCommand("/check 0x" + "a".repeat(40))).toEqual({ kind: "check", arg: "0x" + "a".repeat(40) });
  });
  it("/domain with arg", () => {
    expect(parseTelegramCommand("/domain example.com")).toEqual({ kind: "domain", arg: "example.com" });
  });
  it("address only", () => {
    expect(parseTelegramCommand("bc1qxyz").kind).toBe("address-only");
  });
});

describe("Telegram header verify", () => {
  it("passes when env secret missing", () => {
    const ok = verifyTelegramSecret(new Request("https://x/", { headers: {} }), {} as any);
    expect(ok).toBe(true);
  });
  it("matches header", () => {
    const ok = verifyTelegramSecret(new Request("https://x/", { headers: { "X-Telegram-Bot-Api-Secret-Token": "s" } }), { TELEGRAM_WEBHOOK_SECRET: "s" } as any);
    expect(ok).toBe(true);
  });
  it("rejects mismatch", () => {
    const ok = verifyTelegramSecret(new Request("https://x/", { headers: { "X-Telegram-Bot-Api-Secret-Token": "x" } }), { TELEGRAM_WEBHOOK_SECRET: "s" } as any);
    expect(ok).toBe(false);
  });
});

