import { fetchWithTimeout } from "../utils/http";

/** Etherscan API V2 chain ids this worker is allowed to call. */
export const ETHERSCAN_CHAIN_IDS = new Set([1, 137, 42161]);

export function usesEtherscan(chainId: number, apiKey: string | undefined): boolean {
  return Boolean(apiKey) && ETHERSCAN_CHAIN_IDS.has(chainId);
}

export type EtherscanEnvelope = { status?: string; message?: string; result?: unknown };

export const etherscanTiming = { gapMs: 350, backoffMs: 400 };

const TTL_MS = 3 * 60 * 1000;
const cache = new Map<string, { at: number; value: EtherscanEnvelope }>();
let tail: Promise<void> = Promise.resolve();
let nextAt = 0;

const UA = "XeyeLabs/1.0 (+https://xeye.io)";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function redactSecret(message: string): string {
  return message.replace(/apikey=[^&\s]+/gi, "apikey=redacted");
}

function noteOf(data: EtherscanEnvelope): string {
  return `${data.message ?? ""} ${typeof data.result === "string" ? data.result : ""}`.trim();
}

function isRateLimited(data: EtherscanEnvelope): boolean {
  return /rate limit|max calls per sec|too many requests/i.test(noteOf(data));
}

function isEmptyNote(data: EtherscanEnvelope): boolean {
  return /no records found|no transactions found|no logs found/i.test(noteOf(data));
}

export function interpretEtherscan<T>(data: EtherscanEnvelope): { rows: T[]; error?: string } {
  if (Array.isArray(data.result)) return { rows: data.result as T[] };
  const note = noteOf(data);
  if (isEmptyNote(data)) return { rows: [] };
  if (/not supported for this chain/i.test(note)) return { rows: [], error: "NO_INDEX" };
  if (isRateLimited(data)) return { rows: [], error: "RATE_LIMIT" };
  return { rows: [], error: "INDEX_FAILED" };
}

async function fetchEnvelope(url: string): Promise<EtherscanEnvelope> {
  const res = await fetchWithTimeout(url, { headers: { accept: "application/json", "user-agent": UA } }, 12000);
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  try {
    return JSON.parse(text) as EtherscanEnvelope;
  } catch {
    throw new Error(`HTTP ${res.status}`);
  }
}

export function resetEtherscanForTests(): void {
  cache.clear();
  tail = Promise.resolve();
  nextAt = 0;
  etherscanTiming.gapMs = 0;
  etherscanTiming.backoffMs = 0;
}

/**
 * One in-flight Etherscan call at a time. The free key reports a 3 calls/sec
 * ceiling, so the queue stays under that and under the 5/sec plan note.
 * The cache key must not contain the API key.
 */
export function etherscanGet(chainId: number, query: string, apiKey: string, cacheKey: string): Promise<EtherscanEnvelope> {
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.value);
  const run = tail.then(async () => {
    const again = cache.get(cacheKey);
    if (again && Date.now() - again.at < TTL_MS) return again.value;
    const url = `https://api.etherscan.io/v2/api?chainid=${chainId}&${query}&apikey=${encodeURIComponent(apiKey)}`;
    let last: EtherscanEnvelope = { status: "0", message: "NOTOK", result: "INDEX_FAILED" };
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const wait = Math.max(0, nextAt - Date.now());
      nextAt = Math.max(Date.now(), nextAt) + etherscanTiming.gapMs;
      if (wait) await sleep(wait);
      try {
        last = await fetchEnvelope(url);
      } catch (error) {
        const message = redactSecret(error instanceof Error ? error.message : "INDEX_FAILED");
        if (/HTTP 429|rate limit/i.test(message) && attempt < 3) {
          await sleep(etherscanTiming.backoffMs * 2 ** attempt);
          continue;
        }
        throw new Error(message);
      }
      if (isRateLimited(last) && attempt < 3) {
        await sleep(etherscanTiming.backoffMs * 2 ** attempt);
        continue;
      }
      break;
    }
    const parsed = interpretEtherscan(last);
    if (!parsed.error || parsed.error === "NO_INDEX") cache.set(cacheKey, { at: Date.now(), value: last });
    return last;
  });
  tail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}
