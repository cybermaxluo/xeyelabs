import { afterEach, describe, it, expect, vi } from "vitest";
import { classifyEvm, queryEvmAcrossChains } from "../src/classifiers/evm";
import { resetEtherscanForTests } from "../src/tools/etherscan";

afterEach(() => { vi.unstubAllGlobals(); resetEtherscanForTests(); });

describe("EVM classification logic", () => {
  it("Contract code on any chain -> CONTRACT_CHECK_OWNERS", () => {
    const v = classifyEvm([
      { chain: "ethereum", nonce: 0, code: "0x" },
      { chain: "polygon", nonce: 0, code: "0x1234" },
    ] as any);
    expect(v).toBe("CONTRACT_CHECK_OWNERS");
  });
  it("Nonce > 0 on any chain -> EXPOSED_SPENT", () => {
    const v = classifyEvm([
      { chain: "ethereum", nonce: 1, code: "0x" },
      { chain: "polygon", nonce: 0, code: "0x" },
    ] as any);
    expect(v).toBe("EXPOSED_SPENT");
  });
  it("EIP-7702 delegation is still an EOA, so nonce > 0 stays exposed", () => {
    const v = classifyEvm([
      { chain: "ethereum", nonce: 1, code: "0x" },
      { chain: "base", nonce: 4, code: "0xef01005a7fc11397e9a8ad41bf10bf13f22b0a63f96f6d" },
    ] as any);
    expect(v).toBe("EXPOSED_SPENT");
  });
  it("All zero nonce and no code -> PROTECTED_HASH_ONLY", () => {
    const v = classifyEvm([
      { chain: "ethereum", nonce: 0, code: "0x" },
      { chain: "polygon", nonce: 0, code: "0x" },
    ] as any);
    expect(v).toBe("PROTECTED_HASH_ONLY");
  });

  it("does not call an address protected when a chain could not be checked", () => {
    expect(classifyEvm([
      { chain: "ethereum", error: "all endpoints failed" },
      { chain: "base", nonce: 0, code: "0x" },
    ])).toBe("UNKNOWN");
  });

  it("requires actual code and nonce results before reporting hash protection", () => {
    expect(classifyEvm([])).toBe("UNKNOWN");
    expect(classifyEvm([{ chain: "ethereum", nonce: 0 }])).toBe("UNKNOWN");
    expect(classifyEvm([{ chain: "ethereum", nonce: Number.NaN, code: "0x" }])).toBe("UNKNOWN");
  });

  it("rejects an RPC envelope without a result instead of inventing zero nonce", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ jsonrpc: "2.0", id: 1 }));
    const rows = await queryEvmAcrossChains("0x" + "a".repeat(40));
    expect(rows.every((row) => row.error && row.nonce === undefined && row.code === undefined)).toBe(true);
    expect(classifyEvm(rows)).toBe("UNKNOWN");
  });

  it("retains contract evidence when an unrelated balance request fails", async () => {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const { method } = JSON.parse(String(init.body));
      if (method === "eth_getBalance") return Response.json({ error: { message: "unavailable" } });
      return Response.json({ result: method === "eth_getCode" ? "0x6000" : "0x0" });
    });
    const rows = await queryEvmAcrossChains("0x" + "b".repeat(40));
    expect(classifyEvm(rows)).toBe("CONTRACT_CHECK_OWNERS");
  });

  it("uses the configured Etherscan fallback when public Ethereum RPCs fail", async () => {
    resetEtherscanForTests();
    vi.stubGlobal("fetch", async (input: string) => {
      const url = new URL(String(input));
      if (url.hostname !== "api.etherscan.io") return Response.json({ error: { message: "rate limited" } });
      return Response.json({ result: url.searchParams.get("action") === "eth_getCode" ? "0x6000" : "0x1" });
    });
    const rows = await queryEvmAcrossChains("0x" + "c".repeat(40), "test-api-key");
    expect(rows.find((row) => row.chain === "ethereum")).toMatchObject({ nonce: 1, code: "0x6000" });
    expect(classifyEvm(rows)).toBe("CONTRACT_CHECK_OWNERS");
    expect(JSON.stringify(rows)).not.toContain("test-api-key");
  });
});

