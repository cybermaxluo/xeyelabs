export const ALERTS_KEY = "feed";
export const ALERT_LIMIT = 200;
export const TICKER_LIMIT = 12;
export const POST_LIMIT = 50;
export const PAGE_SIZE = 12;

export type Severity = "high" | "medium" | "info";

export type AlertItem = {
  id: string;
  date: string;
  title_zh: string;
  title_en: string;
  source_handle: string;
  url: string;
  severity: Severity;
  chain?: string;
  what_zh: string;
  what_en: string;
  who_zh: string;
  who_en: string;
  action_zh: string[];
  action_en: string[];
  affected: string[];
  sources: string[];
};

export type Feed = {
  updated_at: string | null;
  items: AlertItem[];
};

export type AlertKv = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
};

const ITEM_KEYS = new Set([
  "id",
  "date",
  "title_zh",
  "title_en",
  "source_handle",
  "url",
  "severity",
  "chain",
  "what_zh",
  "what_en",
  "who_zh",
  "who_en",
  "action_zh",
  "action_en",
  "affected",
  "sources",
]);

const X_HOSTS = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]);

export function emptyFeed(): Feed {
  return { updated_at: null, items: [] };
}

export function timingSafeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i += 1) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export function authorized(header: string | undefined, secret: string | undefined): boolean {
  if (!secret) return false;
  const match = /^Bearer (\S+)$/.exec(header ?? "");
  if (!match) return false;
  return timingSafeEqual(match[1] ?? "", secret);
}

function plain(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  if (!text || text.length > max) return null;
  return text;
}

function iso(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 40) return null;
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) return null;
  if (Number.isNaN(Date.parse(value))) return null;
  return value;
}

function handle(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{1,15}$/.test(text)) return null;
  return text;
}

export function xPostUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!X_HOSTS.has(url.hostname.toLowerCase())) return null;
  if (!/\/status\/\d{1,30}\/?$/.test(url.pathname)) return null;
  return url.toString();
}

export function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) return null;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return null;
  return url.toString();
}

function steps(value: unknown, field: string): { ok: true; value: string[] } | { ok: false; field: string } {
  const list = typeof value === "string" ? [value] : value;
  if (!Array.isArray(list) || list.length < 1 || list.length > 6) return { ok: false, field };
  const out: string[] = [];
  for (const step of list) {
    const text = plain(step, 240);
    if (!text) return { ok: false, field };
    out.push(text);
  }
  return { ok: true, value: out };
}

function strings(value: unknown, field: string, min: number, max: number, itemMax: number): { ok: true; value: string[] } | { ok: false; field: string } {
  if (!Array.isArray(value) || value.length < min || value.length > max) return { ok: false, field };
  const out: string[] = [];
  for (const item of value) {
    const text = plain(item, itemMax);
    if (!text) return { ok: false, field };
    out.push(text);
  }
  return { ok: true, value: out };
}

export function parseItem(input: unknown, index: number): { ok: true; item: AlertItem } | { ok: false; field: string } {
  const field = (name: string) => `items.${index}.${name}`;
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, field: `items.${index}` };
  const raw = input as Record<string, unknown>;
  for (const key of Object.keys(raw)) {
    if (!ITEM_KEYS.has(key)) return { ok: false, field: field(key) };
  }
  const id = plain(raw.id, 64);
  if (!id || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return { ok: false, field: field("id") };
  const date = iso(raw.date);
  if (!date) return { ok: false, field: field("date") };
  const titleZh = plain(raw.title_zh, 140);
  const titleEn = plain(raw.title_en, 140);
  if (!titleZh) return { ok: false, field: field("title_zh") };
  if (!titleEn) return { ok: false, field: field("title_en") };
  const source = handle(raw.source_handle);
  if (!source) return { ok: false, field: field("source_handle") };
  const url = xPostUrl(raw.url);
  if (!url) return { ok: false, field: field("url") };
  if (raw.severity !== "high" && raw.severity !== "medium" && raw.severity !== "info") return { ok: false, field: field("severity") };
  let chain: string | undefined;
  if (raw.chain !== undefined) {
    const text = plain(raw.chain, 32);
    if (!text) return { ok: false, field: field("chain") };
    chain = text;
  }
  const whatZh = plain(raw.what_zh, 500);
  const whatEn = plain(raw.what_en, 500);
  const whoZh = plain(raw.who_zh, 300);
  const whoEn = plain(raw.who_en, 300);
  if (!whatZh) return { ok: false, field: field("what_zh") };
  if (!whatEn) return { ok: false, field: field("what_en") };
  if (!whoZh) return { ok: false, field: field("who_zh") };
  if (!whoEn) return { ok: false, field: field("who_en") };
  const actionZh = steps(raw.action_zh, field("action_zh"));
  if (!actionZh.ok) return actionZh;
  const actionEn = steps(raw.action_en, field("action_en"));
  if (!actionEn.ok) return actionEn;
  const affected = strings(raw.affected, field("affected"), 1, 12, 40);
  if (!affected.ok) return affected;
  const sources = strings(raw.sources, field("sources"), 0, 6, 300);
  if (!sources.ok) return sources;
  const urls: string[] = [];
  for (const sourceUrl of [url, ...sources.value]) {
    const next = sourceUrl === url ? url : httpsUrl(sourceUrl);
    if (!next) return { ok: false, field: field("sources") };
    if (!urls.includes(next)) urls.push(next);
  }
  return {
    ok: true,
    item: {
      id,
      date,
      title_zh: titleZh,
      title_en: titleEn,
      source_handle: source,
      url,
      severity: raw.severity,
      ...(chain ? { chain } : {}),
      what_zh: whatZh,
      what_en: whatEn,
      who_zh: whoZh,
      who_en: whoEn,
      action_zh: actionZh.value,
      action_en: actionEn.value,
      affected: affected.value,
      sources: urls,
    },
  };
}

export function parsePost(input: unknown): { ok: true; items: AlertItem[] } | { ok: false; field: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, field: "body" };
  const raw = input as Record<string, unknown>;
  for (const key of Object.keys(raw)) {
    if (key !== "items") return { ok: false, field: key };
  }
  if (!Array.isArray(raw.items) || raw.items.length < 1 || raw.items.length > POST_LIMIT) return { ok: false, field: "items" };
  const items: AlertItem[] = [];
  for (let i = 0; i < raw.items.length; i += 1) {
    const parsed = parseItem(raw.items[i], i);
    if (!parsed.ok) return parsed;
    items.push(parsed.item);
  }
  return { ok: true, items };
}

export async function readFeed(kv: AlertKv | undefined): Promise<Feed> {
  if (!kv) return emptyFeed();
  try {
    const stored = await kv.get(ALERTS_KEY);
    if (!stored) return emptyFeed();
    const parsed = JSON.parse(stored) as Feed;
    if (!parsed || !Array.isArray(parsed.items)) return emptyFeed();
    return {
      updated_at: typeof parsed.updated_at === "string" ? parsed.updated_at : null,
      items: parsed.items.filter((item) => item && typeof item.id === "string"),
    };
  } catch {
    return emptyFeed();
  }
}

function sortItems(items: AlertItem[]): AlertItem[] {
  return [...items].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export async function upsertFeed(kv: AlertKv, incoming: AlertItem[]): Promise<Feed> {
  const current = await readFeed(kv);
  const map = new Map(current.items.map((item) => [item.id, item]));
  for (const item of incoming) map.set(item.id, item);
  const items = sortItems([...map.values()]).slice(0, ALERT_LIMIT);
  const feed: Feed = { updated_at: new Date().toISOString(), items };
  await kv.put(ALERTS_KEY, JSON.stringify(feed));
  return feed;
}

export async function deleteFeedItem(kv: AlertKv, id: string): Promise<Feed | null> {
  const current = await readFeed(kv);
  if (!current.items.some((item) => item.id === id)) return null;
  const feed: Feed = {
    updated_at: new Date().toISOString(),
    items: current.items.filter((item) => item.id !== id),
  };
  await kv.put(ALERTS_KEY, JSON.stringify(feed));
  return feed;
}

export function tickerItems(feed: Feed): AlertItem[] {
  return feed.items.slice(0, TICKER_LIMIT);
}

const CHAIN_WORDS: Record<string, string[]> = {
  ethereum: ["ethereum", "eth", "以太坊"],
  bsc: ["bsc", "bnb", "bnb chain"],
  polygon: ["polygon", "matic"],
  arbitrum: ["arbitrum"],
  base: ["base"],
  optimism: ["optimism", "op"],
  bitcoin: ["bitcoin", "btc", "比特币"],
  solana: ["solana", "sol"],
};

export function matchesChain(item: AlertItem, chain: string): boolean {
  const key = chain.trim().toLowerCase();
  if (!key || key === "all") return true;
  const words = CHAIN_WORDS[key] ?? [key];
  const hay = [item.chain ?? "", ...item.affected].join(" ").toLowerCase();
  return words.some((word) => hay.includes(word));
}

export function filterItems(items: AlertItem[], severity: string, chain: string): AlertItem[] {
  return items.filter((item) => {
    if (severity === "high" || severity === "medium" || severity === "info") {
      if (item.severity !== severity) return false;
    }
    return matchesChain(item, chain);
  });
}
