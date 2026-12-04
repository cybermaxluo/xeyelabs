import { fetchWithTimeout, json } from "../utils/http";
import { etherscanGet, usesEtherscan } from "../tools/etherscan";

export type EvmVerdict = "EXPOSED_SPENT" | "PROTECTED_HASH_ONLY" | "CONTRACT_CHECK_OWNERS" | "UNKNOWN";

export type EvmChain =
  | "ethereum"
  | "base"
  | "arbitrum"
  | "optimism"
  | "polygon"
  | "bsc";

export type EvmChainResult = {
  chain: EvmChain;
  nonce?: number;
  code?: string;
  balance?: string;
  error?: string;
};

export const EVM_ENDPOINTS: Record<EvmChain, string[]> = {
  ethereum: ["https://ethereum-rpc.publicnode.com", "https://cloudflare-eth.com"],
  base: ["https://mainnet.base.org"],
  arbitrum: ["https://arb1.arbitrum.io/rpc"],
  optimism: ["https://mainnet.optimism.io"],
  polygon: ["https://polygon-rpc.com", "https://rpc.ankr.com/polygon"],
  bsc: ["https://bsc-dataseed.binance.org"],
};

function rpcResult(data: { result?: unknown; error?: { message?: string } }, method: string): string {
  if (data?.error) throw new Error(data.error.message || "RPC error");
  const pattern = method === "eth_getCode" ? /^0x(?:[0-9a-f]{2})*$/i : /^0x[0-9a-f]+$/i;
  if (typeof data?.result !== "string" || !pattern.test(data.result)) throw new Error("Invalid RPC result");
  return data.result;
}

async function rpcCall(endpoint: string, method: string, params: unknown[], timeoutMs = 6000): Promise<string> {
  const res = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    },
    timeoutMs
  );
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  return rpcResult(await json(res), method);
}

export async function queryEvmAcrossChains(address: string, apiKey?: string): Promise<EvmChainResult[]> {
  const chains = Object.keys(EVM_ENDPOINTS) as EvmChain[];
  const chainIds: Record<EvmChain, number> = { ethereum: 1, base: 8453, arbitrum: 42161, optimism: 10, polygon: 137, bsc: 56 };
  const tasks = chains.map(async (chain): Promise<EvmChainResult> => {
    const row: EvmChainResult = { chain };
    const methods = { nonce: "eth_getTransactionCount", code: "eth_getCode", balance: "eth_getBalance" } as const;
    const collect = async (request: (method: string) => Promise<string>) => {
      await Promise.all((Object.keys(methods) as Array<keyof typeof methods>).filter((key) => row[key] === undefined).map(async (key) => {
        try {
          const value = await request(methods[key]);
          if (key === "nonce") {
            const nonce = Number.parseInt(value, 16);
            if (!Number.isSafeInteger(nonce) || nonce < 0) throw new Error("Invalid nonce");
            row.nonce = nonce;
          } else row[key] = value;
        } catch {
          // Keep successful evidence; retry only missing fields on the next source.
        }
      }));
    };
    for (const endpoint of EVM_ENDPOINTS[chain]) {
      await collect((method) => rpcCall(endpoint, method, [address, "latest"]));
      if (row.nonce !== undefined && row.code !== undefined) return row;
    }
    if (usesEtherscan(chainIds[chain], apiKey)) {
      await collect(async (method) => rpcResult(await etherscanGet(
        chainIds[chain], `module=proxy&action=${method}&address=${encodeURIComponent(address)}&tag=latest`,
        apiKey!, `key-check:${chain}:${address.toLowerCase()}:${method}`,
      ), method));
    }
    if (row.nonce === undefined || row.code === undefined) row.error = "RPC data unavailable or incomplete";
    return row;
  });
  return Promise.all(tasks);
}

export function isEoaCode(code?: string): boolean {
  if (!code || code === "0x") return true;
  // EIP-7702 delegation designator. The account is still an EOA.
  return code.toLowerCase().startsWith("0xef0100");
}

export function classifyEvm(results: EvmChainResult[]): EvmVerdict {
  const anyContract = results.some((r) => r.code && !isEoaCode(r.code));
  if (anyContract) return "CONTRACT_CHECK_OWNERS";
  const anyNonce = results.some((r) => typeof r.nonce === "number" && r.nonce > 0);
  if (anyNonce) return "EXPOSED_SPENT";
  if (!results.length || results.some((r) => r.error || r.code === undefined || !Number.isSafeInteger(r.nonce) || r.nonce! < 0)) return "UNKNOWN";
  return "PROTECTED_HASH_ONLY";
}

