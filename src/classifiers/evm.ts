import { fetchWithTimeout, json } from "../utils/http";

export type EvmVerdict = "EXPOSED_SPENT" | "PROTECTED_HASH_ONLY" | "CONTRACT_CHECK_OWNERS";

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
  ethereum: ["https://cloudflare-eth.com"],
  base: ["https://mainnet.base.org"],
  arbitrum: ["https://arb1.arbitrum.io/rpc"],
  optimism: ["https://mainnet.optimism.io"],
  polygon: ["https://polygon-rpc.com", "https://rpc.ankr.com/polygon"],
  bsc: ["https://bsc-dataseed.binance.org"],
};

async function rpcCall(endpoint: string, method: string, params: unknown[], timeoutMs = 6000): Promise<any> {
  const res = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    },
    timeoutMs
  );
  const data = await json<{ result?: any; error?: { message?: string } }>(res);
  if ("error" in data && data.error) throw new Error(data.error.message || "RPC error");
  return data.result;
}

export async function queryEvmAcrossChains(address: string): Promise<EvmChainResult[]> {
  const chains = Object.keys(EVM_ENDPOINTS) as EvmChain[];
  const tasks = chains.map(async (chain): Promise<EvmChainResult> => {
    const endpoints = EVM_ENDPOINTS[chain];
    for (const ep of endpoints) {
      try {
        const [nonceHex, code, balanceHex] = await Promise.all([
          rpcCall(ep, "eth_getTransactionCount", [address, "latest"]).catch(() => "0x0"),
          rpcCall(ep, "eth_getCode", [address, "latest"]).catch(() => "0x"),
          rpcCall(ep, "eth_getBalance", [address, "latest"]).catch(() => "0x0"),
        ]);
        const nonce = parseInt(nonceHex ?? "0x0", 16);
        const balance = balanceHex ?? "0x0";
        return { chain, nonce, code, balance };
      } catch (e: any) {
        // try next endpoint
        continue;
      }
    }
    return { chain, error: "all endpoints failed" };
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
  return "PROTECTED_HASH_ONLY";
}

