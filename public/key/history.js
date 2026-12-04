export const HISTORY_KEY = "pqc.scanHistory.v1";
export const HISTORY_LIMIT = 30;

export function createEntry(partial) {
  return {
    id: partial.id || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    kind: partial.kind,
    at: partial.at || Date.now(),
    title: partial.title,
    query: partial.query,
    stats: partial.stats || {},
    payload: partial.payload ?? null,
  };
}

export function readHistory(storage) {
  try {
    const raw = storage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function writeHistory(storage, items) {
  const next = items.slice(0, HISTORY_LIMIT);
  storage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function upsertHistory(items, entry) {
  return [entry, ...items.filter((x) => x.id !== entry.id)].slice(0, HISTORY_LIMIT);
}

export function removeHistory(items, id) {
  return items.filter((x) => x.id !== id);
}

export function resultCategory(r) {
  if (r.verdict === "CONTRACT_CHECK_OWNERS") return "contract";
  if (r.verdict === "EXPOSED_BY_DESIGN" || r.verdict === "EXPOSED_SPENT") return "exposed";
  if (r.verdict === "PROTECTED_HASH_ONLY" || r.verdict === "NO_ACTIVITY") return "protected";
  return "unknown";
}

export function chainStats(results) {
  const cat = resultCategory;
  return {
    total: results.length,
    exposed: results.filter((r) => cat(r) === "exposed").length,
    protected: results.filter((r) => cat(r) === "protected").length,
    contract: results.filter((r) => cat(r) === "contract").length,
    unknown: results.filter((r) => cat(r) === "unknown").length,
  };
}

export function chainTitle(addresses) {
  if (!addresses.length) return "";
  if (addresses.length === 1) return addresses[0];
  const head = addresses[0].length > 18 ? `${addresses[0].slice(0, 10)}…${addresses[0].slice(-4)}` : addresses[0];
  return `${head} +${addresses.length - 1}`;
}

export function findPreviousSameQuery(items, entry) {
  return items.find((x) => x.id !== entry.id && x.kind === entry.kind && x.query === entry.query) || null;
}

export function diffStats(prev, next) {
  if (!prev || !next) return [];
  const keys = ["exposed", "protected", "contract", "unknown", "total", "score"];
  const changes = [];
  for (const key of keys) {
    if (typeof prev[key] === "number" && typeof next[key] === "number" && prev[key] !== next[key]) {
      changes.push({ key, from: prev[key], to: next[key] });
    }
  }
  return changes;
}

export function formatScanTime(ts, lang = "zh", now = Date.now()) {
  const abs = new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en-SG", {
    timeZone: "Asia/Singapore",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(ts));
  const delta = Math.max(0, now - ts);
  let rel;
  if (delta < 60_000) rel = lang === "zh" ? "刚刚" : "just now";
  else if (delta < 3_600_000) {
    const m = Math.floor(delta / 60_000);
    rel = lang === "zh" ? `${m} 分钟前` : `${m}m ago`;
  } else if (delta < 86_400_000) {
    const h = Math.floor(delta / 3_600_000);
    rel = lang === "zh" ? `${h} 小时前` : `${h}h ago`;
  } else rel = abs;
  return { abs: `${abs} SGT`, rel };
}

export function matchesHistoryQuery(item, q) {
  const needle = (q || "").trim().toLowerCase();
  if (!needle) return true;
  return `${item.title} ${item.query} ${item.kind}`.toLowerCase().includes(needle);
}
