<p align="left">
  <a href="https://xeye.io/?lang=en"><img src="public/logo.svg" width="220" alt="Xeye Labs" /></a>
</p>

# Xeye Labs

**Web3 security research and read-only inspection tools.**

We research the security of blockchains, wallets, and exchanges, and turn practical checks into tools people can use. Enter a public address to inspect public-key exposure, token approvals, address-poisoning signals, and contract risks. The research section brings together an exchange-security architecture guide and reviews of publicly documented incidents.

[Website](https://xeye.io/?lang=en) · [Check an address](https://xeye.io/lookup?lang=en) · [Research](https://xeye.io/research?lang=en) · [简体中文](README.zh-CN.md)

Checks only read public data. The site does not connect to wallets, request signatures, collect private keys or seed phrases, or submit transactions on your behalf.

## Tools

| Tool | What it does | Open |
| --- | --- | --- |
| Quantum Key Risk Check | Inspects public-key exposure for Bitcoin, EVM, and Solana addresses; includes preliminary domain-certificate and GitHub cryptography checks | [/key](https://xeye.io/key?lang=en) |
| Approval Check | Reads public ERC-20 and NFT operator-approval records and links to further inspection tools | [/approve](https://xeye.io/approve?lang=en) |
| Address Poisoning Check | Compares similar addresses in recent transfers and flags signals such as zero-value transfers and imitation tokens | [/poison](https://xeye.io/poison?lang=en) |
| Contract Risk Check | Inspects proxy slots, owner types, source-verification status, and selected risky function selectors | [/contract](https://xeye.io/contract?lang=en) |
| Address Lookup | Opens an address across the available checks and block explorers | [/lookup](https://xeye.io/lookup?lang=en) |
| Quantum-Safe Migration | Explains ways to reduce public-key exposure and practical considerations for hardware wallets and address migration | [/migrate](https://xeye.io/migrate?lang=en) |
| Wallet Security Intel | Publishes wallet-security events with affected users, source links, and suggested checks | [/intel](https://xeye.io/intel?lang=en) |
| Exchange Security Research | Provides architecture guidance, attack paths, a case catalogue, and a defense matrix | [/research](https://xeye.io/research?lang=en) |

The default interface language is Simplified Chinese; English pages use `?lang=en`. Check history stays in the current browser’s `localStorage` rather than being uploaded as account data.

## Interpreting results

Results draw on public blockchain data, RPC endpoints, explorer indexes, and source code. They help identify evidence and focus further investigation.

- **An exposed public key is not a leaked private key or proof of theft.** Bitcoin Taproot and Solana addresses expose public keys by design. EVM transaction history can indicate whether an externally owned account has used its key to sign transactions.
- **No finding does not establish safety.** Query windows, rate limits, missing indexes, and upstream outages affect coverage. Check each network’s status and the linked sources.
- **Contract checks are heuristic.** They do not replace a source-code audit or establish that a contract is safe to interact with.
- **Cryptography checks are preliminary.** GitHub scanning has file and size limits and returns a CycloneDX 1.6 CBOM. Certificate Transparency records alone do not establish the key-exchange algorithm negotiated by a live TLS connection.

The EVM networks are Ethereum, BNB Chain, Polygon, Arbitrum, Base, and Optimism. Coverage differs by tool. The current Etherscan V2 integration for approvals and poisoning uses Ethereum, Polygon, and Arbitrum; other networks depend on available public indexes. Missing records must not be interpreted as an absence of approvals or risk.

## Architecture

The application uses **TypeScript, Hono, and Cloudflare Workers**. Workers Static Assets serves the frontend and research pages. Cloudflare KV stores wallet-security intelligence.

```text
src/
  index.ts          Worker routes and request handling
  classifiers/      Bitcoin, EVM, and Solana public-key exposure checks
  tools/            Approval, poisoning, and contract checks
  routes/           Pages, PQC, SEO, and Telegram routes
  alerts.ts         Intelligence validation and KV operations
public/             Pages, styles, scripts, and research content
scripts/            Page builds, shared navigation, end-to-end and visual checks
tests/              Vitest tests
wrangler.toml       Worker, static-assets, and KV configuration
```

## Local development

Use Node.js 22.12+ on the 22.x line or Node.js 24+; Node.js 24 LTS is recommended. A Cloudflare account with appropriate permissions is required for deployment. Install dependencies with npm from the committed lockfile:

```bash
git clone https://github.com/cybermaxluo/xeyelabs.git
cd xeyelabs
npm ci
npm run dev
```

The development server uses port `43123`. Run `npm run dev -- --local-protocol https` for local HTTPS. The Worker handles canonical-host, HTTPS, and legacy-domain redirects.

Pages can be viewed without API credentials, but live checks may encounter anonymous rate limits or missing indexes. Use an untracked `.dev.vars` file for local variables and Cloudflare Secrets for production credentials.

### Validation

```bash
npm run typecheck
npm test
npm audit
npm run deploy:dry-run
```

End-to-end tests need a running test service and Chrome. Set `E2E_BASE` to that service and `CHROME_PATH` to the browser executable, then run:

```bash
npm run test:e2e
# Page layout and cross-page navigation checks only
npm run test:visual
```

These tests access live blockchain and third-party data; upstream availability affects their results. Visual checks cover both interface languages, multiple viewport widths, and in-place navigation. Screenshots default to the ignored `test-results/` directory. Override the locations with `E2E_SHOTS_DIR` and `E2E_ARTIFACTS_DIR` when needed.

## Deploying to your Cloudflare account

The committed Worker name, domain routes, and KV id describe Xeye’s deployment. Replace them with your own resources in `wrangler.toml`, and set `APP_URL` to your Quantum Key Risk Check page.

| Configuration | Type | Purpose |
| --- | --- | --- |
| `ALERTS` | KV binding | Wallet-security intelligence storage |
| `APP_URL`, `DEFAULT_LANG` | Variables | Page URL and default language |
| `ETHERSCAN_API_KEY` | Secret | Etherscan V2 queries |
| `GITHUB_TOKEN` | Secret | Higher API limits for scanning public GitHub repositories |
| `ALERTS_ADMIN_TOKEN` | Secret | Authentication for the intelligence-management API |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Optional secrets | Telegram Bot and webhook authentication |
| `DEEP_TLS_PROBE_URL` | Optional variable | External TLS key-exchange probe |

Enter secrets interactively. Do not put their values in source code, documentation, or `wrangler.toml`:

```bash
npx wrangler login
npx wrangler secret put ETHERSCAN_API_KEY
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put ALERTS_ADMIN_TOKEN
npx wrangler secret list
```

Create and bind a KV namespace in your account. After type checks, tests, and the deployment dry run pass:

```bash
npx wrangler deploy
```

Wrangler 4 preserves existing Worker secrets on deployment. `keep_vars = true` also retains variables configured in the dashboard. After deployment, verify the secret names, key page responses, and a `401` response for an unauthenticated management request. Do not publish test intelligence to production.

## Research and contributions

The canonical research is published at [xeye.io/research](https://xeye.io/research?lang=en). Source material comes from [crypto-exchange-security-research](https://github.com/cybermaxluo/crypto-exchange-security-research); `scripts/build-research.mjs` builds the site pages. Reading the site does not require rebuilding the research content.

Use [Issues](https://github.com/cybermaxluo/xeyelabs/issues) for bug reports with a public address, expected behavior, and redacted reproduction steps. Do not post real credentials or details of an undisclosed vulnerability in a public issue.

Hardware-wallet recommendations include labeled affiliate links. Original research-data compilation content owned by Xeye Labs is available under [CC BY 4.0](public/research/data/LICENSE.md). Third-party components and research materials retain their respective licenses or copyright notices. This repository does not yet specify a separate project license for the software.
