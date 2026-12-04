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
}

