export interface Env {
  ASSETS: Fetcher;
  DEFAULT_LANG?: "zh" | "en";
  APP_URL?: string;
  DEEP_TLS_PROBE_URL?: string;
  GITHUB_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  /** Optional Etherscan API v2 key. Approvals still run on Blockscout when this is empty. */
  ETHERSCAN_API_KEY?: string;
  /** Curated wallet-security notes. Created with `npx wrangler kv namespace create ALERTS`. */
  ALERTS?: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string): Promise<void>;
  };
  /** Bearer token for POST and DELETE /api/admin/alerts. Set with `wrangler secret put ALERTS_ADMIN_TOKEN`. */
  ALERTS_ADMIN_TOKEN?: string;
}

