import { fetchWithTimeout, json } from "../utils/http";

type EsploraAddressStats = {
  chain_stats: { funded_txo_count: number; spent_txo_count: number; funded_txo_sum: number; spent_txo_sum: number };
  mempool_stats: { funded_txo_count: number; spent_txo_count: number; funded_txo_sum: number; spent_txo_sum: number };
};

export type BtcVerdict = "EXPOSED_BY_DESIGN" | "EXPOSED_SPENT" | "PROTECTED_HASH_ONLY" | "NO_ACTIVITY";

/** P2PKH form of the genesis coinbase pubkey. The output itself is bare P2PK. */
export const GENESIS_ADDRESS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";

export async function fetchBtcAddressStats(addr: string): Promise<EsploraAddressStats | null> {
  const primary = `https://mempool.space/api/address/${encodeURIComponent(addr)}`;
  const fallback = `https://blockstream.info/api/address/${encodeURIComponent(addr)}`;
  for (const url of [primary, fallback]) {
    try {
      const res = await fetchWithTimeout(url, {}, 7000);
      if (res.ok) return json<EsploraAddressStats>(res);
    } catch {
      // continue to fallback
    }
  }
  return null;
}

export function classifyBitcoinAddress(addr: string, stats: EsploraAddressStats | null): {
  verdict: BtcVerdict;
  confirmedBtc: number;
} {
  const confirmedBtc = stats ? (stats.chain_stats.funded_txo_sum - stats.chain_stats.spent_txo_sum) / 1e8 : 0;
  // Spend count is 0, but the coinbase scriptPubKey is the uncompressed pubkey.
  // Other bare P2PK outputs are not special-cased; this scanner does not decode scripts.
  if (addr === GENESIS_ADDRESS) return { verdict: "EXPOSED_BY_DESIGN", confirmedBtc };
  const isTaproot = /^bc1p/i.test(addr);
  if (isTaproot) return { verdict: "EXPOSED_BY_DESIGN", confirmedBtc };
  if (!stats) return { verdict: "NO_ACTIVITY", confirmedBtc: 0 };
  const spent = (stats.chain_stats.spent_txo_count ?? 0) + (stats.mempool_stats.spent_txo_count ?? 0);
  const funded = (stats.chain_stats.funded_txo_count ?? 0) + (stats.mempool_stats.funded_txo_count ?? 0);
  if (spent > 0) return { verdict: "EXPOSED_SPENT", confirmedBtc };
  if (funded > 0) return { verdict: "PROTECTED_HASH_ONLY", confirmedBtc };
  return { verdict: "NO_ACTIVITY", confirmedBtc };
}

