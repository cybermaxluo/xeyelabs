import { describe, it, expect } from "vitest";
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
  HISTORY_LIMIT,
} from "../public/key/history.js";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe("scan history store", () => {
  it("keeps newest scans first and caps the list", () => {
    let items: ReturnType<typeof createEntry>[] = [];
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      items = upsertHistory(items, createEntry({ id: `id-${i}`, kind: "chain", title: `t${i}`, query: `q${i}`, at: i }));
    }
    expect(items).toHaveLength(HISTORY_LIMIT);
    expect(items[0]?.id).toBe(`id-${HISTORY_LIMIT + 4}`);
    expect(items[items.length - 1]?.id).toBe("id-5");
  });

  it("round-trips through storage and can delete one scan", () => {
    const storage = memoryStorage();
    const entry = createEntry({ kind: "domain", title: "cloudflare.com", query: "cloudflare.com", stats: { score: 60 } });
    writeHistory(storage, upsertHistory([], entry));
    const loaded = readHistory(storage);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].title).toBe("cloudflare.com");
    writeHistory(storage, removeHistory(loaded, entry.id));
    expect(readHistory(storage)).toHaveLength(0);
  });

  it("summarizes chain verdicts and compares with the previous same query", () => {
    const results = [
      { chain: "btc", verdict: "EXPOSED_SPENT" },
      { chain: "evm", verdict: "PROTECTED_HASH_ONLY" },
      { chain: "evm", verdict: "CONTRACT_CHECK_OWNERS" },
    ];
    const stats = chainStats(results);
    expect(stats).toEqual({ total: 3, exposed: 1, protected: 1, contract: 1, unknown: 0 });
    expect(chainTitle(["0xabc", "bc1q"])).toContain("+1");

    const older = createEntry({ id: "old", kind: "chain", title: "batch", query: "a\nb", at: 1, stats: { exposed: 0, protected: 2, total: 2 } });
    const newer = createEntry({ id: "new", kind: "chain", title: "batch", query: "a\nb", at: 2, stats: { exposed: 1, protected: 1, total: 2 } });
    const prev = findPreviousSameQuery([newer, older], newer);
    expect(prev?.id).toBe("old");
    expect(diffStats(prev?.stats, newer.stats).map((d: { key: string }) => d.key)).toEqual(["exposed", "protected"]);
  });

  it("formats Singapore time and filters by search text", () => {
    const now = Date.parse("2026-12-03T13:00:00Z");
    const just = formatScanTime(now - 10_000, "zh", now);
    expect(just.rel).toBe("刚刚");
    expect(just.abs).toContain("SGT");
    const item = createEntry({ kind: "github", title: "expressjs/express", query: "expressjs/express" });
    expect(matchesHistoryQuery(item, "express")).toBe(true);
    expect(matchesHistoryQuery(item, "cloudflare")).toBe(false);
  });

  it("returns an empty list for corrupt storage", () => {
    const storage = memoryStorage();
    storage.setItem("pqc.scanHistory.v1", "{not-json");
    expect(readHistory(storage)).toEqual([]);
  });

  it("does not count an inconclusive scan as a protected address", () => {
    expect(chainStats([{ chain: "evm", verdict: "UNKNOWN" }])).toEqual({
      total: 1, exposed: 0, protected: 0, contract: 0, unknown: 1,
    });
  });
});
