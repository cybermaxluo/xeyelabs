import { describe, it, expect } from "vitest";
import { parseTelegramCommand, verifyTelegramSecret } from "../src/routes/telegram";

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

