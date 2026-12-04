export type ChainId = "ethereum" | "bsc" | "polygon" | "arbitrum" | "base" | "optimism";

export type ChainInfo = {
  id: ChainId;
  chainId: number;
  name: string;
  rpc: string[];
  blockscout: string | null;
  lookback: number;
  pages: number;
};

export const CHAINS: ChainInfo[] = [
  { id: "ethereum", chainId: 1, name: "Ethereum", rpc: ["https://ethereum-rpc.publicnode.com", "https://cloudflare-eth.com"], blockscout: "https://eth.blockscout.com", lookback: 2_500_000, pages: 1 },
  { id: "bsc", chainId: 56, name: "BNB Chain", rpc: ["https://bsc-dataseed.binance.org", "https://bsc-rpc.publicnode.com"], blockscout: null, lookback: 2_500_000, pages: 1 },
  { id: "polygon", chainId: 137, name: "Polygon", rpc: ["https://polygon-rpc.com", "https://polygon-bor-rpc.publicnode.com"], blockscout: "https://polygon.blockscout.com", lookback: 800_000, pages: 1 },
  { id: "arbitrum", chainId: 42161, name: "Arbitrum", rpc: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com"], blockscout: "https://arbitrum.blockscout.com", lookback: 800_000, pages: 1 },
  { id: "base", chainId: 8453, name: "Base", rpc: ["https://mainnet.base.org", "https://base-rpc.publicnode.com"], blockscout: "https://base.blockscout.com", lookback: 800_000, pages: 1 },
  { id: "optimism", chainId: 10, name: "Optimism", rpc: ["https://mainnet.optimism.io", "https://optimism-rpc.publicnode.com"], blockscout: "https://explorer.optimism.io", lookback: 800_000, pages: 1 },
];

export function chainById(id: string): ChainInfo | null {
  return CHAINS.find((chain) => chain.id === id) ?? null;
}

export function revokeUrl(chain: ChainInfo, address: string): string {
  return `https://revoke.cash/address/${address}?chainId=${chain.chainId}`;
}

const EXPLORER: Record<ChainId, (address: string) => string> = {
  ethereum: (address) => `https://etherscan.io/tokenapprovalchecker?search=${address}`,
  bsc: (address) => `https://bscscan.com/tokenapprovalchecker?search=${address}`,
  polygon: (address) => `https://polygonscan.com/tokenapprovalchecker?search=${address}`,
  arbitrum: (address) => `https://arbiscan.io/tokenapprovalchecker?search=${address}`,
  base: (address) => `https://basescan.org/tokenapprovalchecker?search=${address}`,
  optimism: (address) => `https://optimistic.etherscan.io/tokenapprovalchecker?search=${address}`,
};

export function explorerApprovals(chain: ChainInfo, address: string): string {
  return EXPLORER[chain.id](address);
}

export function addressUrl(chain: ChainInfo, address: string): string {
  const host: Record<ChainId, string> = {
    ethereum: "https://etherscan.io/address/",
    bsc: "https://bscscan.com/address/",
    polygon: "https://polygonscan.com/address/",
    arbitrum: "https://arbiscan.io/address/",
    base: "https://basescan.org/address/",
    optimism: "https://optimistic.etherscan.io/address/",
  };
  return `${host[chain.id]}${address}`;
}

/** Ethereum mainnet symbols used only to spot a copycat token contract. */
export const ETH_CANONICAL: Record<string, string> = {
  usdt: "0xdac17f958d2ee523a2206206994597c13d831ec7",
  usdc: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
  weth: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",
  dai: "0x6b175474e89094c44da98b954eedeac495271d0f",
};
