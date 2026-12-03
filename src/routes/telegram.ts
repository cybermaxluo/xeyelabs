import type { Env } from "../env.d.ts";

export type TelegramUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    text?: string;
    chat: { id: number; type: string };
    from?: { id: number; language_code?: string };
  };
};

export function verifyTelegramSecret(req: Request, env: Env): boolean {
  const configured = env.TELEGRAM_WEBHOOK_SECRET;
  if (!configured) return true;
  const header = req.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
  return header === configured;
}

export type ParsedCommand =
  | { kind: "start" }
  | { kind: "help" }
  | { kind: "check"; arg: string }
  | { kind: "domain"; arg: string }
  | { kind: "address-only"; arg: string }
  | { kind: "unknown" };

export function parseTelegramCommand(text: string): ParsedCommand {
  const t = text.trim();
  if (/^\/start\b/i.test(t)) return { kind: "start" };
  if (/^\/help\b/i.test(t)) return { kind: "help" };
  const check = t.match(/^\/check\s+(.+)$/i);
  if (check) return { kind: "check", arg: check[1]!.trim() };
  const dom = t.match(/^\/domain\s+([^\s]+)$/i);
  if (dom) return { kind: "domain", arg: dom[1]!.trim() };
  // if a single token looks like an address or hostname, accept
  if (!t.includes("\n") && t.length > 0) return { kind: "address-only", arg: t };
  return { kind: "unknown" };
}

export async function telegramReply(env: Env, chatId: number, text: string, markdown = true) {
  const token: string | undefined = env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    // No token provided; skip sending but pretend success
    return;
  }
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: markdown ? "MarkdownV2" : undefined,
      disable_web_page_preview: true,
    }),
  });
}

