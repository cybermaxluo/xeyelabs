# PQC 暴露自查 Cloudflare Workers（TypeScript, Hono）

简体中文在上；English below.

## 功能概览

- 前端：深色安全仪表盘（中/英切换，默认中文）。每次链上 / 域名 / 仓库扫描会写入浏览器本地历史（`localStorage`，不上传），可搜索、筛选、回看，并和上一次相同查询对比结论变化。
- 模块一：链上公钥暴露自查（只读、无托管）  
  - Bitcoin：Esplora（mempool.space）+ blockstream.info 兜底；Taproot P2TR 视为按设计公开；已花费视为暴露；仅收未花视为哈希保护；统计确认余额（BTC）
  - EVM：并发 `eth_getTransactionCount` / `eth_getCode` / `eth_getBalance`（Ethereum/Base/Arbitrum/Optimism/Polygon/BNB），EOA 且 nonce>0 视为暴露；合约地址提示“检查所有者”；全 0 视为“仅哈希保护”
  - Solana：地址即公钥，视为按设计公开
- 模块二：PQC 预检  
  - `POST /api/pqc/domain`：严格校验域名（拒绝 IP/localhost/内网后缀），查询 CT 日志，保留可插拔外部深度 TLS 探针（`DEEP_TLS_PROBE_URL`）
  - `POST /api/pqc/github`：扫描 GitHub 公库清单/源码（限额），检测传统密码学与 PQC 相关关键词，输出 CycloneDX 1.6 CBOM JSON 与 PQC Readiness Score
- Telegram Bot Webhook：`/api/telegram/webhook`（支持 `/start` `/help` `/check <addr>` `/domain <host>`；可校验 `X-Telegram-Bot-Api-Secret-Token`）
- 速率限制与输入校验：基础内存令牌桶 + SSRF 域名校验
- 测试：Vitest 单元测试覆盖 BTC/EVM/Solana 判定、域名校验、CBOM 形状、Telegram 命令解析

## 本地开发

1) 安装依赖
```bash
npm install
```

2) 类型检查 & 测试
```bash
npm run typecheck
npm test
```

3) 本地开发（43123 端口）
```bash
npm run dev
```
打开浏览器访问：http://127.0.0.1:43123

4) 构建与 Dry Run
```bash
npm run build
npm run deploy:dry-run
```

## 部署（Cloudflare Workers）

确保你已经登录 wrangler，并在 `wrangler.toml` 中按需设置变量（可选）：
- `DEFAULT_LANG=zh|en`
- `DEEP_TLS_PROBE_URL`（可选外部深度 TLS 探针，不改变 API 契约）
- `GITHUB_TOKEN`（可选，提高 GitHub API 速率）
- `TELEGRAM_BOT_TOKEN`、`TELEGRAM_WEBHOOK_SECRET`（可选）

部署：
```bash
wrangler deploy
```

### 设置 Telegram Webhook（可选）

1) 在 BotFather 获得 `TELEGRAM_BOT_TOKEN`  
2) 部署成功后，设定 Webhook（示例）：
```bash
curl -X POST "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<your-worker-domain>/api/telegram/webhook",
    "secret_token": "<same-as-TELEGRAM_WEBHOOK_SECRET>"
  }'
```

## 深度 TLS 探针（可选）

当前 `workerd` 侧只进行 CT 日志与轻量元数据查询。若需获取椭圆/混合/PQC 具体算法与密钥长度，请将外部 Raw ClientHello ML-KEM（例如 `X25519MLKEM768`）探针部署为 HTTP 服务，并将其地址配置到 `DEEP_TLS_PROBE_URL`。本 Worker 会以 `?domain=example.com` 方式请求并消费 JSON（`{ alg?: string, keyBits?: number }`），无需改动现有 API。

---

# English

## What this is

Cloudflare Workers (TypeScript + Hono) app providing:
- Bilingual dashboard (ZH default, EN toggle) with local scan history in the browser (`localStorage` only): search, filter, replay, and compare with the previous scan of the same query
- Module 1: On-Chain Public-Key Exposure Self-Check (BTC/EVM/Solana; read-only; no custody)
- Module 2: PQC pre-check for domain certificates (CT lookup + optional deep probe) and GitHub public repo CBOM scan with CycloneDX 1.6 JSON + PQC Readiness Score
- Telegram Bot webhook (`/api/telegram/webhook`) with optional secret header verification
- Basic rate-limiting and strict hostname validation
- Vitest unit tests

## Develop
```bash
npm install
npm run typecheck
npm test
npm run dev   # http://127.0.0.1:43123
npm run build
npm run deploy:dry-run
```

## Deploy

Set optional envs in `wrangler.toml`:
`DEFAULT_LANG`, `DEEP_TLS_PROBE_URL`, `GITHUB_TOKEN`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`

Then:
```bash
wrangler deploy
```

### Telegram webhook (optional)
Use `setWebhook` with `secret_token` equals to `TELEGRAM_WEBHOOK_SECRET`.

## Notes

- BTC: Taproot P2TR is exposed by design; spent implies pubkey revealed. We also show confirmed balance.
- EVM: Any EOA nonce>0 -> exposed across EVM; contract address -> advise to check owners; zero nonce -> hash-only.
- Solana: address equals the Ed25519 public key by design.
- Domain PQC: CT JSON lacks SPKI alg; `DEEP_TLS_PROBE_URL` keeps the contract stable to plug a TLS detector later.

