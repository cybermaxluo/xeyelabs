# Xeye 项目交接文档

文档日期：2026-12-04（Asia/Shanghai，UTC+8）  
状态：站点已上线。本文件供本地 Codex 接管代码、部署和 GitHub 仓库使用。

## 1. 概览

Xeye Labs 是一个 Web3 安全研究团队站点。站点发布公开研究，并提供只读安全检查工具。工具只读取公开数据，不连接钱包，也不要求用户输入助记词或私钥。

- 品牌：Xeye Labs
- 规范域名：https://xeye.io（不用 www；www 应 301 到根域）
- 默认语言：zh-CN。英文用 `?lang=en`（有译文的页面才提供）
- Cloudflare Worker 名称：`xeye-key`
- 源码：私有 Cursor Origin 仓库 `max-luo/xeye-key`，分支 `main`
- Origin 地址：https://cursor.com/codebase/max-luo/xeye-key
- 线上状态：2026-12-04 已部署并上线

近期 `main` 上的提交（部署以仓库里的实际 `git log` 为准）：

- `1efff72`：文案重写、首页改版、`/intel`、KV 情报 API
- 其后还有一次情报公告栏提交（宽屏右侧栏，窄屏顶部条）。当时未记下 hash，接手后先运行 `git log -3 --oneline` 确认

测试规模（截至上述提交）：Vitest 74 项，Playwright e2e 与视觉回归 22 项，当时全部通过。

旧域名 `key.xeye.io` 不再作为独立站点，应 301 到 https://xeye.io/key。

## 2. 架构

站点是单 Worker 应用。页面、工具 API、情报 API 都由 `xeye-key` 提供。情报条目存在 Cloudflare KV（binding 名 `ALERTS`）。管理写入走带令牌的管理接口。链上查询主要使用 Etherscan API V2 和若干公开数据源。

```mermaid
flowchart TB
  User[浏览器] --> CF[Cloudflare Edge<br/>xeye.io]
  CF --> W[Cloudflare Worker<br/>xeye-key]

  W --> Pages[页面<br/>/ /key /migrate /intel<br/>/approve /poison /contract<br/>/lookup /research]
  W --> PublicAPI[GET /api/alerts<br/>边缘缓存约 5 分钟]
  W --> AdminAPI[POST /api/admin/alerts<br/>DELETE /api/admin/alerts/id]
  W --> ToolAPI[工具只读 API]

  PublicAPI --> KV[(KV ALERTS)]
  AdminAPI --> Auth{Authorization: Bearer<br/>ALERTS_ADMIN_TOKEN}
  Auth -->|通过| KV
  Auth -->|失败| E401[401]

  ToolAPI --> ES[Etherscan API V2<br/>ETH / Polygon / Arbitrum]
  ToolAPI --> Other[公开 RPC、mempool.space、<br/>blockstream.info、crt.sh、<br/>GitHub 公开仓库]

  Bot[Grok Bot<br/>每日 X 情报] -->|POST 管理接口| AdminAPI
  BotGSC[Grok Bot] --> GSC[Google Search Console<br/>sc-domain:xeye.io]

  Codex[Codex] --> Origin[git remote origin<br/>Cursor Origin]
  Codex --> GitHub[git remote github<br/>GitHub 私有仓库]
  Codex -->|npx wrangler deploy| W
```

数据流要点：

- 首页和 `/intel` 从 `GET /api/alerts` 读取情报。宽屏在右侧公告栏展示，窄屏在顶部条展示。条目详情在 `/intel/<id>`。
- `GET /api/alerts` 在边缘缓存约 5 分钟，所以写入后页面不会瞬时刷新。
- 工具检查只读公开链上数据，不广播交易。
- `/api/`、`/key/api/`、`/approve/api/`、`/poison/api/`、`/contract/api/` 已在 `robots.txt` 中禁止抓取。

## 3. 路由

| 路径 | 说明 |
| --- | --- |
| `/` | 首页。H1：Web3 安全研究团队。副标题：我们研究区块链、钱包和交易所的安全问题。 |
| `/key` | 量子密钥风险检测（不要加 Xeye 前缀）。检查地址的 ECDSA 公钥是否已在链上暴露，从而面临量子 Shor 算法恢复私钥的风险。覆盖比特币、EVM、Solana；也包含域名 CT 与 GitHub CBOM 相关检查。 |
| `/migrate` | 抗量子迁移。给普通用户看的短指南：如何把较大余额迁到一个从未对外发送过的新地址。不要写成学术文章。 |
| `/intel` | 钱包安全情报。面向普通用户，覆盖钓鱼、盗币、恶意授权、地址投毒、假空投、钱包前端被攻破等。 |
| `/intel/<id>` | 单条情报的固定链接。 |
| `/approve` | 授权检查。读取公开日志里的 ERC-20 额度和 `setApprovalForAll`。目标链：Ethereum、BNB Chain、Polygon、Arbitrum、Base、Optimism（实际数据覆盖见第 8 节）。 |
| `/poison` | 地址投毒与钓鱼检查。对照最近公开转账中前 4 位和后 4 位相同的地址。 |
| `/contract` | 合约风险快查。代理槽、owner 类型、Sourcify 验证、常见危险函数选择器。结果是启发式提示，不能代替审计。 |
| `/lookup` | 地址查询入口。EVM 地址会进入四项检查；其他地址进入量子密钥风险检测。 |
| `/research` | 研究区。中心化交易所安全架构指南（中文）和十年公开事件复盘（中英文）。这是该研究的规范发布位置。另有 `/research/investigation`、`/research/attack-paths`、`/research/defense-matrix`、`/research/case-catalogue`、`/research/methodology`、`/research/architecture` 及架构各章。数据：`/research/data/case-registry.csv`。 |
| `/api/alerts` | 公开情报列表，JSON。 |
| `/sitemap.xml` | 站点地图。 |
| `/llms.txt` | 给语言模型用的站点说明。 |

首页还有地址查询表单、按用户担心的问题排列的工具卡片、研究入口、硬件钱包推广链接，以及情报公告栏。没有新情报时，公告栏显示「目前没有新的钱包安全情报。」不要往线上写「示例：」之类的测试数据。

## 4. 情报 API

KV binding 名称：`ALERTS`。`wrangler.toml` 里应填写真实 namespace id。若仍是 32 个 `0` 的占位符，不要盲目再新建；先用 `npx wrangler kv namespace list` 核对线上是否已经有 `ALERTS`，有则填入现有 id，没有再执行 `npx wrangler kv namespace create ALERTS`，写入配置后提交并部署。

### 4.1 读取

```bash
curl -sS https://xeye.io/api/alerts
```

当前空列表的形态类似：`{"updated_at":null,"items":[]}`。该接口边缘缓存约 5 分钟。

### 4.2 写入（upsert）

`POST /api/admin/alerts`  
请求头：`Authorization: Bearer <ALERTS_ADMIN_TOKEN>`，`Content-Type: application/json`。

按 `id` upsert。仓库最多保留 200 条；公告栏和 `/intel` 展示最近若干条。

不要在文档、提交说明、聊天或命令回显里写出令牌值。不带令牌的 POST 必须返回 401。

### 4.3 删除

`DELETE /api/admin/alerts/<id>`  
同样需要 `Authorization: Bearer <ALERTS_ADMIN_TOKEN>`。

### 4.4 条目字段

| 字段 | 说明 |
| --- | --- |
| `id` | 稳定唯一 id，重复提交会覆盖旧条 |
| `date` | 日期 |
| `title_zh` / `title_en` | 标题 |
| `source_handle` | 来源账号，例如 X handle |
| `url` | 来源链接，一般为 x.com |
| `severity` | `high`、`medium` 或 `info` |
| `what_zh` / `what_en` | 发生了什么 |
| `who_zh` / `who_en` | 谁受影响 |
| `action_zh` / `action_en` | 该怎么做，数组 |
| `affected` | 受影响对象，数组 |
| `sources` | 来源列表，数组 |

文案要求平实、专业，像人写的，面向普通用户，不要学术腔，也不要 AI 口号。

情报内容由 Grok Bot 每日从 X 上的安全预警里挑选后写入。Codex 不要往生产环境 POST 测试条目。

## 5. 密钥与敏感文件（只记名称和位置，不记值）

| 名称 | 用途 | 位置或状态 |
| --- | --- | --- |
| `ETHERSCAN_API_KEY` | Etherscan API V2 | 已设置为 Worker secret。不要打印，不要写入仓库。 |
| `ALERTS_ADMIN_TOKEN` | 情报管理接口 | 应为 Worker secret。2026-12-04 线上值与正确令牌不一致：用正确令牌 POST 仍返回 401。见下方重置步骤。 |
| 令牌文件（Mac） | 供本次重置使用 | `/Users/max/xeye-alerts-admin-token.txt`。设置成功后必须删除。 |
| 令牌副本（Grok Bot） | 每日情报任务使用 | 在 Grok Bot 自己的机器上，不在这台 Mac 上。Codex 不用、也不要去找这份副本。 |
| `.dev.vars` | 本地开发变量 | 不得提交。须写入 `.gitignore`。 |
| IndexNow key | 公开索引密钥 | `2d16192c88680aface1dd0909a431318`。这是公开文件，不是 secret。线上文件：https://xeye.io/2d16192c88680aface1dd0909a431318.txt |

查看已配置的 Worker secret 名称（不会打印值）：

```bash
npx wrangler secret list
```

其中应出现 `ETHERSCAN_API_KEY` 和 `ALERTS_ADMIN_TOKEN`。

### 5.1 重置 `ALERTS_ADMIN_TOKEN`

不要打印文件内容，也不要把令牌写进 shell 历史能直接看见的命令行参数。推荐：

```bash
tr -d '\r\n' < /Users/max/xeye-alerts-admin-token.txt | npx wrangler secret put ALERTS_ADMIN_TOKEN
npx wrangler secret list
rm -f /Users/max/xeye-alerts-admin-token.txt
```

密钥设置后会立即生效，不必只为这一步重新部署。若该文件已经不在，不要新造令牌，直接说明文件缺失。

重置后只做这两项验证：`wrangler secret list` 里有 `ALERTS_ADMIN_TOKEN`；不带令牌的 POST 仍返回 401。不要向生产写入测试情报。

## 6. 部署

部署由 Codex 在用户的 Mac 上执行。前提是本地已登录 Wrangler / Cloudflare。

建议步骤：

1. 在仓库目录执行 `git pull --ff-only`（对 `origin`，即 Cursor Origin）。
2. 检查 `wrangler.toml` 中 `ALERTS` 的 id，按第 4 节处理占位符。
3. 如有尚未生效的代码改动：安装依赖、跑测试，通过后再部署。
4. 执行 `npx wrangler deploy`。
5. 用 curl 检查下列路径均返回 200：

   `/` `/key` `/migrate` `/intel` `/approve` `/poison` `/contract` `/lookup` `/research` `/api/alerts` `/sitemap.xml` `/llms.txt`

6. 不带令牌的 `POST https://xeye.io/api/admin/alerts` 必须返回 401。
7. 抽查线上页面，确认没有「示例：」测试数据。
8. 重要页面变更后，向 IndexNow 推送（公开 key，不是 secret）：

```bash
curl -sS -X POST https://api.indexnow.org/indexnow \
  -H 'content-type: application/json' \
  -d '{
    "host": "xeye.io",
    "key": "2d16192c88680aface1dd0909a431318",
    "keyLocation": "https://xeye.io/2d16192c88680aface1dd0909a431318.txt",
    "urlList": [
      "https://xeye.io/",
      "https://xeye.io/intel",
      "https://xeye.io/migrate",
      "https://xeye.io/key"
    ]
  }'
```

9. 向用户汇报：提交 hash、部署结果、curl 状态码、IndexNow 结果。不要汇报任何 secret 值。

Google Search Console 属性 `sc-domain:xeye.io` 由 Grok Bot 处理，Codex 不必提交站点地图。

## 7. 测试

以仓库 `package.json` 里的脚本为准。截至 2026-12-04 的预期规模：

- Vitest：74
- Playwright e2e 与视觉回归：22

改代码或部署前应跑完整测试。视觉回归若因本地服务中途退出失败，重启后再跑一遍，不要把未完成的结果当成通过。

`.gitignore` 必须覆盖：`.dev.vars`、`.wrangler/`、`node_modules`、`test-results`、`playwright-report`、`*.token.txt`。推送到 GitHub 之前做一次密钥扫描（gitleaks，或用 `rg` 检查 token、key、`.dev.vars` 等），确认没有密钥、令牌或本地私货进入仓库。

## 8. 已知限制

- Etherscan V2 免费方案目前覆盖 Ethereum、Polygon、Arbitrum。`ETHERSCAN_API_KEY` 已设置。
- BNB Chain 没有免密钥日志索引。
- Base 的索引经常不可用；密钥类索引同样缺失。
- Optimism 的授权检查目前会返回空结果。
- 合约检查是启发式快查，不能代替审计。
- 情报列表在管理接口写入成功之前保持为空，这是预期状态。
- 首页硬件钱包区域含推广链接。不要擅自改动、删除或更换这些链接。

## 9. 文案与品牌规则

- 文案要专业，像人写的，不要 AI 口号或空泛宣传句。
- 首页 H1 固定为「Web3 安全研究团队」。
- 副标题固定为「我们研究区块链、钱包和交易所的安全问题。」
- `/key` 工具名是「量子密钥风险检测」，不要加 Xeye 前缀。
- `/migrate` 必须让普通用户看得懂。
- 站点、公开页面、表单和对外材料不要出现所有者的真实姓名（包括中文名和法定英文名）。品牌署名使用 Xeye Labs。
- 工具必须保持只读：不连接钱包，不收集助记词或私钥。

## 10. 未完成事项

1. **重置 `ALERTS_ADMIN_TOKEN`**（Codex，优先）。按第 5.1 节从 Mac 上的令牌文件写入 Worker secret，然后删除该文件。Grok Bot 会在之后验证令牌是否可用。
2. **建立每日情报任务**（Grok Bot，令牌可用之后）。每天约 09:00（Asia/Shanghai）从 X 上的 SlowMist、PeckShield、ScamSniffer、CertiK Alert 等来源挑选影响普通用户的钱包风险，写成第 4.4 节的条目，POST 到 `https://xeye.io/api/admin/alerts`。Codex 不负责这项任务。
3. **重新提交站点地图**（Grok Bot）。通过 Google Search Console 属性 `sc-domain:xeye.io` 处理。

## 11. 职责划分

接手之后：

| 职责 | 谁负责 |
| --- | --- |
| 代码改动、测试、`npx wrangler deploy` | Codex |
| 把仓库完整历史推到 GitHub，并维持 `github` 远程 | Codex |
| 保留 Cursor Origin 作为 `origin` 远程，两边都推送 | Codex |
| Worker secret 的设置与轮转（不把值写入仓库或聊天） | Codex |
| 每日 X 情报采集，并 POST 到管理接口 | Grok Bot |
| Google Search Console、站点地图提交、IndexNow 以外的搜索属性维护 | Grok Bot |

Codex 拥有代码、部署和 GitHub 仓库。Grok Bot 继续负责每日情报和 GSC。两边都不要在聊天、提交或文档里写入任何 secret 值。
