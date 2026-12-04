import { describe, it, expect } from "vitest";
import { GENESIS_ADDRESS, classifyBitcoinAddress } from "../src/classifiers/btc";

describe("BTC classification logic", () => {
  it("Taproot bc1p is exposed by design", () => {
    const { verdict } = classifyBitcoinAddress("bc1pabcdef", {
      chain_stats: { funded_txo_count: 0, spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 },
      mempool_stats: { funded_txo_count: 0, spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 },
    } as any);
    expect(verdict).toBe("EXPOSED_BY_DESIGN");
  });
  it("P2PKH/P2SH/bech32 spent -> exposed", () => {
    const { verdict } = classifyBitcoinAddress("bc1qzzz", {
      chain_stats: { funded_txo_count: 3, spent_txo_count: 1, funded_txo_sum: 1000, spent_txo_sum: 200 },
      mempool_stats: { funded_txo_count: 0, spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 },
    } as any);
    expect(verdict).toBe("EXPOSED_SPENT");
  });
  it("Received but never spent -> protected hash only", () => {
    const { verdict } = classifyBitcoinAddress("1abc", {
      chain_stats: { funded_txo_count: 1, spent_txo_count: 0, funded_txo_sum: 1000, spent_txo_sum: 0 },
      mempool_stats: { funded_txo_count: 0, spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 },
    } as any);
    expect(verdict).toBe("PROTECTED_HASH_ONLY");
  });
  it("Genesis coinbase is exposed even though the spend count is 0", () => {
    const { verdict, confirmedBtc } = classifyBitcoinAddress(GENESIS_ADDRESS, {
      chain_stats: { funded_txo_count: 1, spent_txo_count: 0, funded_txo_sum: 5_000_000_000, spent_txo_sum: 0 },
      mempool_stats: { funded_txo_count: 0, spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 },
    } as any);
    expect(verdict).toBe("EXPOSED_BY_DESIGN");
    expect(confirmedBtc).toBe(50);
  });
  it("No activity", () => {
    const { verdict } = classifyBitcoinAddress("3abc", {
      chain_stats: { funded_txo_count: 0, spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 },
      mempool_stats: { funded_txo_count: 0, spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 },
    } as any);
    expect(verdict).toBe("NO_ACTIVITY");
  });
});

