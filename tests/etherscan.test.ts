import { afterEach, describe, expect, it, vi } from "vitest";
import { APPROVAL_TOPIC } from "../src/tools/heuristics";
import { etherscanGet, etherscanTiming, interpretEtherscan, redactSecret, resetEtherscanForTests, usesEtherscan } from "../src/tools/etherscan";
import { scanApprovals, scanPoison } from "../src/tools/scan";

const OWNER = "0xd8da6bf26964af9d7eed9e03e53415d37aa96045";
const SPENDER = "0x7a250d5630b4cf539739df2c5dacb4c659f2488d";
const TOKEN = "0x40d1256e1c6190dab43439620e128f9239c838e3";

afterEach(() => {
  vi.unstubAllGlobals();
  resetEtherscanForTests();
  etherscanTiming.gapMs = 350;
  etherscanTiming.backoffMs = 400;
});

describe("etherscan source selection", () => {
  it("uses V2 only for Ethereum, Polygon, and Arbitrum", () => {
    expect(usesEtherscan(1, "k")).toBe(true);
    expect(usesEtherscan(137, "k")).toBe(true);
    expect(usesEtherscan(42161, "k")).toBe(true);
    expect(usesEtherscan(56, "k")).toBe(false);
    expect(usesEtherscan(8453, "k")).toBe(false);
    expect(usesEtherscan(10, "k")).toBe(false);
    expect(usesEtherscan(1, "")).toBe(false);
  });

  it("treats an empty index note as no rows and a rate limit as an error", () => {
    expect(interpretEtherscan({ status: "0", message: "No transactions found", result: [] }).rows).toEqual([]);
    expect(interpretEtherscan({ status: "0", message: "No records found", result: "No records found" }).error).toBeUndefined();
    expect(interpretEtherscan({ status: "0", message: "NOTOK", result: "Max rate limit reached" }).error).toBe("RATE_LIMIT");
    expect(interpretEtherscan({ status: "0", message: "NOTOK", result: "Free API access is not supported for this chain." }).error).toBe("NO_INDEX");
    expect(interpretEtherscan({ status: "0", message: "NOTOK", result: "Missing or invalid" }).error).toBe("INDEX_FAILED");
  });

  it("retries a rate limit and never returns it as an empty success", async () => {
    resetEtherscanForTests();
    const seen: string[] = [];
    let calls = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      seen.push(String(url));
      calls += 1;
      if (calls < 3) {
        return Response.json({ status: "0", message: "NOTOK", result: "Max calls per sec rate limit reached (3/sec)" });
      }
      return Response.json({ status: "1", message: "OK", result: [{ ok: true }] });
    });
    const data = await etherscanGet(1, "module=logs&action=getLogs", "secret-value", "retry");
    expect(calls).toBe(3);
    expect(interpretEtherscan(data).rows).toEqual([{ ok: true }]);
    expect(seen.some((url) => url.includes("chainid=56"))).toBe(false);
    expect(redactSecret(seen.join(" "))).not.toContain("secret-value");
  });

  it("strips the key when the request fails", async () => {
    resetEtherscanForTests();
    vi.stubGlobal("fetch", async () => {
      throw new Error("boom apikey=secret-value");
    });
    await expect(etherscanGet(1, "module=proxy&action=eth_blockNumber", "secret-value", "boom")).rejects.toThrow(/redacted/);
  });

  it("keeps Etherscan calls in one queue", async () => {
    resetEtherscanForTests();
    let active = 0;
    let peak = 0;
    vi.stubGlobal("fetch", async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 20));
      active -= 1;
      return Response.json({ status: "1", message: "OK", result: [] });
    });
    await Promise.all([
      etherscanGet(1, "module=account&action=tokentx&address=0x1", "k", "q1"),
      etherscanGet(137, "module=account&action=tokentx&address=0x1", "k", "q2"),
      etherscanGet(42161, "module=account&action=txlist&address=0x1", "k", "q3"),
    ]);
    expect(peak).toBe(1);
  });
});

describe("approval and poison scans", () => {
  const approvalLog = {
    address: TOKEN,
    topics: [APPROVAL_TOPIC, "0x" + OWNER.slice(2).padStart(64, "0"), "0x" + SPENDER.slice(2).padStart(64, "0")],
    data: "0x" + "f".repeat(64),
    blockNumber: "0x17d0000",
    timeStamp: "0x65000000",
  };

  function installFetch(urls: string[]) {
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const href = String(url);
      urls.push(href.replace(/apikey=[^&]+/g, "apikey=REDACTED"));
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { method?: string };
        if (body.method === "eth_blockNumber") return Response.json({ result: "0x17d7840" });
        if (body.method === "eth_call") return Response.json({ result: "0x" + "f".repeat(64) });
        return Response.json({ result: "0x" });
      }
      if (href.includes("api.etherscan.io")) {
        if (/chainid=(56|8453|10)(?:&|$)/.test(href)) throw new Error("etherscan called a closed chain");
        if (href.includes("chainid=1") && href.includes("getLogs") && href.includes(APPROVAL_TOPIC)) {
          return Response.json({ status: "1", message: "OK", result: [approvalLog] });
        }
        if (href.includes("chainid=1") && href.includes("action=tokentx")) {
          return Response.json({
            status: "1",
            message: "OK",
            result: [{ from: SPENDER, to: OWNER, value: "1", hash: "0xabc", tokenSymbol: "TOK", contractAddress: TOKEN }],
          });
        }
        return Response.json({ status: "1", message: "OK", result: [] });
      }
      return new Response("blocked", { status: 403 });
    });
  }

  it("reads Ethereum approvals from Etherscan and does not call it for BNB, Base, or Optimism", async () => {
    resetEtherscanForTests();
    const urls: string[] = [];
    installFetch(urls);
    const data = await scanApprovals(OWNER, { ETHERSCAN_API_KEY: "secret-value" });
    const byId = Object.fromEntries(data.chains.map((chain) => [chain.chain, chain]));
    const row = (id: string) => {
      const found = byId[id];
      if (!found) throw new Error(`missing ${id}`);
      return found;
    };
    expect(row("ethereum").approvals.length).toBeGreaterThan(0);
    expect(row("polygon").error).toBeUndefined();
    expect(row("arbitrum").error).toBeUndefined();
    expect(row("bsc").error).toBe("NO_INDEX");
    expect(row("base").error).toBe("INDEX_UNAVAILABLE");
    expect(row("optimism").error).toBe("INDEX_UNAVAILABLE");
    const etherscan = urls.filter((url) => url.includes("api.etherscan.io"));
    expect(etherscan.some((url) => url.includes("chainid=1"))).toBe(true);
    expect(etherscan.some((url) => /chainid=(56|8453|10)/.test(url))).toBe(false);
    expect(urls.join(" ")).not.toContain("secret-value");
  });

  it("reads Ethereum transfers from Etherscan for poisoning", async () => {
    resetEtherscanForTests();
    const urls: string[] = [];
    installFetch(urls);
    const data = await scanPoison(OWNER, { ETHERSCAN_API_KEY: "secret-value" });
    const byId = Object.fromEntries(data.chains.map((chain) => [chain.chain, chain]));
    const row = (id: string) => {
      const found = byId[id];
      if (!found) throw new Error(`missing ${id}`);
      return found;
    };
    expect(row("ethereum").transfersSeen).toBeGreaterThan(0);
    expect(row("bsc").error).toBe("NO_INDEX");
    expect(urls.filter((url) => url.includes("api.etherscan.io")).some((url) => /chainid=(56|8453|10)/.test(url))).toBe(false);
    expect(urls.join(" ")).not.toContain("secret-value");
  });
});
