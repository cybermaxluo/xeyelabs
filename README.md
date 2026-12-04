# Xeye Labs

品牌站 [https://xeye.io](https://xeye.io)。量子密钥风险检测在 [https://xeye.io/key](https://xeye.io/key)。

量子密钥风险检测查看公钥有没有上链。页面读取公开数据，不连接钱包。`key.xeye.io` 只做跳转。

简体中文在上；English below.

## 功能概览

- 前端：浅色页面，默认中文，可切英文。扫描记录在浏览器 `localStorage`，可搜索、筛选、回看，并和上次同一条查询对比。
- 链上：只读查 Bitcoin、六条 EVM、Solana 的公钥是否已经上链。  
  - Bitcoin：Esplora（mempool.space）+ blockstream.info 兜底；Taproot P2TR 视为按设计公开；已花费视为暴露；仅收未花视为哈希保护；统计确认余额（BTC）
  - EVM：并发 `eth_getTransactionCount` / `eth_getCode` / `eth_getBalance`（Ethereum/Base/Arbitrum/Optimism/Polygon/BNB），EOA 且 nonce>0 视为暴露；合约地址提示“检查所有者”；全 0 视为“仅哈希保护”
  - Solana：地址即公钥，视为按设计公开
- 模块二：PQC 预检  
  - `POST /key/api/pqc/domain`：严格校验域名（拒绝 IP/localhost/内网后缀），查询 CT 日志。密钥交换要另配 `DEEP_TLS_PROBE_URL`
  - `POST /key/api/pqc/github`：扫描 GitHub 公库清单/源码（限额），检测传统密码学与 PQC 相关关键词，输出 CycloneDX 1.6 CBOM JSON 与 PQC Readiness Score
- Telegram Bot Webhook：`/key/api/telegram/webhook`（支持 `/start` `/help` `/check <addr>` `/domain <host>`；可校验 `X-Telegram-Bot-Api-Secret-Token`）
- 速率限制与输入校验：基础内存令牌桶 + SSRF 域名校验
- 测试：Vitest 单元测试覆盖 BTC/EVM/Solana 判定、域名校验、CBOM 形状、Telegram 命令解析

## 交易所安全研究

正文在 [https://xeye.io/research](https://xeye.io/research)。源仓库是 [crypto-exchange-security-research](https://github.com/cybermaxluo/crypto-exchange-security-research)。重新同步：

```bash
git clone https://github.com/cybermaxluo/crypto-exchange-security-research /tmp/research-src
node scripts/build-research.mjs --from /tmp/research-src
```

脚本把十年攻防复盘的署名写成 Max Luo, Morgan Chen @ Xeye Labs，把架构指南的署名写成 Max Luo @ Xeye Labs，去掉法律姓名，并把 Markdown 转成 `public/research`。GitHub 仓库的 README 应加上指向 https://xeye.io/research 的链接；本仓库的构建不会改那个 GitHub 仓库。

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

## 域名

Worker 名仍是 `xeye-key`。品牌站在 `https://xeye.io/`，量子密钥风险检测在 `https://xeye.io/key`，接口在 `/key/api/`。`APP_URL` 默认 `https://xeye.io/key`。`key.xeye.io` 和 `*.workers.dev` 会 301/308 到 `https://xeye.io/key`。`www.xeye.io` 会 301 到 `https://xeye.io`。

## 部署（Cloudflare Workers）

确保你已经登录 wrangler，并在 `wrangler.toml` 中按需设置变量（可选）：
- `DEFAULT_LANG=zh|en`
- `DEEP_TLS_PROBE_URL`（可选。外部 TLS 探针，请求方式不变）
- `GITHUB_TOKEN`（可选，提高 GitHub API 速率）
- `TELEGRAM_BOT_TOKEN`、`TELEGRAM_WEBHOOK_SECRET`（可选）

### 钱包安全情报

情报存在 KV，不随页面一起发布。先建命名空间，把返回的 id 写进 `wrangler.toml` 里 `ALERTS` 的 `id`（现在是占位的 32 个 0），再设密钥。不要把密钥写进仓库。

```bash
npx wrangler kv namespace create ALERTS
npx wrangler secret put ALERTS_ADMIN_TOKEN
npx wrangler deploy
```

写入一条（把令牌换成刚才设的密钥，正文按 schema）：

```bash
curl -sS -X POST https://xeye.io/api/admin/alerts \
  -H "Authorization: Bearer REPLACE_WITH_TOKEN" \
  -H "content-type: application/json" \
  -d '{"items":[{"id":"example-note","date":"2026-12-04","title_zh":"示例标题","title_en":"Example title","source_handle":"xeye","url":"https://x.com/example/status/1","severity":"info","what_zh":"发生了什么。","what_en":"What happened.","who_zh":"谁会碰到。","who_en":"Who is affected.","action_zh":["打开 /approve 看授权。"],"action_en":["Open /approve and read the allowances."],"affected":["Ethereum"],"sources":["https://x.com/example/status/1"]}]}'
```

删除：`curl -X DELETE https://xeye.io/api/admin/alerts/example-note -H "Authorization: Bearer REPLACE_WITH_TOKEN"`。同一 id 再 POST 会覆盖。列表最多留 200 条。`GET /api/alerts` 返回最新 12 条。公告栏显示其中最新 6 条，窄屏那一条优先显示最新的高严重度记录。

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

## TLS 探针（可选）

`workerd` 这边查的是 CT 日志。要拿到密钥交换算法和密钥长度，把一个能读 ClientHello（例如 `X25519MLKEM768`）的 HTTP 服务配到 `DEEP_TLS_PROBE_URL`。Worker 会请求 `?domain=example.com`，读 JSON `{ alg?: string, keyBits?: number }`。现有 API 字段不用改。

---

# English

## What this is

[Quantum Key Risk Check](https://xeye.io/key), part of [Xeye Labs](https://xeye.io). Cloudflare Workers (TypeScript + Hono):
- Light page, Chinese by default, English toggle. Scan history stays in `localStorage`: search, filter, replay, and compare with the previous check of the same query.
- On-chain lookup for Bitcoin, six EVM chains, and Solana.
- Domain CT lookup, optional TLS probe, and a GitHub public-repo scan that returns CycloneDX 1.6 CBOM JSON and a 0–100 score.
- Telegram Bot webhook (`/key/api/telegram/webhook`) with optional secret header verification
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

## Domain

Worker name stays `xeye-key`. The hub is `https://xeye.io/`. Quantum Key Risk Check is `https://xeye.io/key` and its API is `/key/api/`. `APP_URL` defaults to `https://xeye.io/key`. `key.xeye.io` and `*.workers.dev` redirect to `https://xeye.io/key`. `www.xeye.io` redirects to `https://xeye.io`.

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

