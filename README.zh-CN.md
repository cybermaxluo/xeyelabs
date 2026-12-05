<p align="left">
  <a href="https://xeye.io"><img src="public/logo.svg" width="220" alt="Xeye Labs" /></a>
</p>

# Xeye Labs

**Web3 安全研究与只读检查工具。**

我们研究区块链、钱包和交易所的安全问题，并把研究中的检查方法做成可以直接使用的工具。输入公开地址，可以查看公钥暴露、代币授权、地址投毒和合约风险线索；研究区提供交易所安全架构指南与公开事件复盘。

[访问网站](https://xeye.io) · [开始检查](https://xeye.io/lookup) · [阅读研究](https://xeye.io/research) · [English](README.md)

所有检查只读取公开数据。网站不连接钱包，不请求签名，不收集私钥或助记词，也不代用户发送交易。

## 可以用它做什么

| 工具 | 用途 | 在线入口 |
| --- | --- | --- |
| 量子密钥风险检测 | 检查 Bitcoin、EVM、Solana 地址的公钥暴露情况；预检域名证书与 GitHub 项目中的密码学使用线索 | [/key](https://xeye.io/key) |
| 授权检查 | 查询公开记录中的 ERC-20 授权与 NFT 全局授权，提供进一步核查入口 | [/approve](https://xeye.io/approve) |
| 地址投毒检查 | 对比最近转账中的相似地址，提示零金额转账、假代币等可疑线索 | [/poison](https://xeye.io/poison) |
| 合约风险快查 | 查看代理槽、所有者类型、源码验证状态与常见危险函数选择器 | [/contract](https://xeye.io/contract) |
| 地址查询 | 汇总同一地址的检查工具与区块浏览器入口 | [/lookup](https://xeye.io/lookup) |
| 抗量子迁移 | 解释如何减少公钥暴露，并梳理硬件钱包与地址迁移的操作要点 | [/migrate](https://xeye.io/migrate) |
| 钱包安全情报 | 汇总钓鱼、恶意授权、地址投毒和钱包安全事件，给出受影响对象与核查建议 | [/intel](https://xeye.io/intel) |
| 交易所安全研究 | 阅读安全架构指南、攻击路径、案例目录与防御矩阵 | [/research](https://xeye.io/research) |

界面默认使用简体中文，英文页面使用 `?lang=en`。检查历史保存在当前浏览器的 `localStorage` 中，不作为账户数据上传。

## 如何理解结果

结果来自公开链上数据、RPC、区块浏览器索引和公开源码，适合发现线索、缩小核查范围。

- **公钥暴露不等于私钥泄漏或资产已被盗。** Bitcoin Taproot 和 Solana 地址按设计公开公钥；EVM 的交易历史可用于判断外部账户是否已使用密钥签名。
- **未检出不等于没有风险。** 查询窗口、上游限流、索引缺失或服务故障都可能影响覆盖范围，应结合每条链的状态与来源链接核查。
- **合约检查是启发式检查。** 它不能替代源码审计，也不会证明某个合约可以安全交互。
- **密码学预检不是完整的 PQC 审计。** GitHub 扫描有文件和体积限制，输出 CycloneDX 1.6 CBOM；域名 CT 记录不能单独证明实际 TLS 连接使用了哪种密钥交换算法。

六条 EVM 网络包括 Ethereum、BNB Chain、Polygon、Arbitrum、Base 和 Optimism。各工具的数据覆盖不同：当前授权与投毒检查的 Etherscan V2 索引适用于 Ethereum、Polygon、Arbitrum；其余网络受可用公共索引限制。请勿把缺少记录解释为不存在授权或风险。

## 项目结构

项目使用 **TypeScript + Hono + Cloudflare Workers**。静态页面通过 Workers Static Assets 提供，钱包安全情报保存在 Cloudflare KV。

```text
src/
  index.ts          Worker 路由与请求处理
  classifiers/      Bitcoin、EVM、Solana 公钥暴露判断
  tools/            授权、投毒与合约检查
  routes/           页面、PQC、SEO 与 Telegram 路由
  alerts.ts         情报校验与 KV 读写
public/             页面、样式、脚本与研究内容
scripts/            页面构建、共享导航、端到端与视觉检查
tests/             Vitest 测试
wrangler.toml       Worker、静态资源与 KV 配置
```

## 本地开发

使用 Node.js 22.x（至少 22.12）或 24 及以上版本，推荐 Node.js 24 LTS。部署到 Cloudflare 时还需要对应账户权限。使用 npm 按仓库锁文件安装依赖：

```bash
git clone https://github.com/cybermaxluo/xeyelabs.git
cd xeyelabs
npm ci
npm run dev
```

开发服务默认使用 `43123` 端口。可用 `npm run dev -- --local-protocol https` 启动本地 HTTPS 服务。线上域名、HTTPS 与旧域名跳转由 Worker 统一处理。

不配置 API 密钥也可以查看页面，但联网检查可能受到匿名限流或缺少索引的影响。本地变量使用未被 Git 跟踪的 `.dev.vars`；生产密钥使用 Cloudflare Secrets。

### 检查与测试

```bash
npm run typecheck
npm test
npm audit
npm run deploy:dry-run
```

端到端测试需要一个正在运行的测试服务和 Chrome。用 `E2E_BASE` 指向测试服务，用 `CHROME_PATH` 指定浏览器可执行文件，然后运行：

```bash
npm run test:e2e
# 仅运行页面布局与跨页导航检查
npm run test:visual
```

端到端测试会访问真实链上与第三方数据源，结果受上游可用性影响。视觉脚本检查中英文页面、多种屏幕宽度和页面间导航；默认将截图写入已忽略的 `test-results/`，也可通过 `E2E_SHOTS_DIR`、`E2E_ARTIFACTS_DIR` 指定目录。

## 部署到自己的 Cloudflare 账户

仓库中的 Worker 名称、域名路由和 KV id 属于 Xeye 的部署配置。自行部署时，先在 `wrangler.toml` 中替换为自己的资源，并将 `APP_URL` 指向自己的量子密钥风险检测页面。

| 配置 | 类型 | 作用 |
| --- | --- | --- |
| `ALERTS` | KV binding | 存储钱包安全情报 |
| `APP_URL`、`DEFAULT_LANG` | 普通变量 | 页面地址和默认语言 |
| `ETHERSCAN_API_KEY` | Secret | Etherscan V2 查询 |
| `GITHUB_TOKEN` | Secret | 提高公开 GitHub 仓库扫描的 API 限额 |
| `ALERTS_ADMIN_TOKEN` | Secret | 保护情报管理接口 |
| `TELEGRAM_BOT_TOKEN`、`TELEGRAM_WEBHOOK_SECRET` | 可选 Secret | Telegram Bot 与 webhook 校验 |
| `DEEP_TLS_PROBE_URL` | 可选变量 | 外部 TLS 密钥交换探针 |

使用交互式输入设置密钥，不把值写入代码、文档或 `wrangler.toml`：

```bash
npx wrangler login
npx wrangler secret put ETHERSCAN_API_KEY
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put ALERTS_ADMIN_TOKEN
npx wrangler secret list
```

为自己的账户创建并绑定 KV，完成类型检查、测试和部署预演后：

```bash
npx wrangler deploy
```

Wrangler 4 部署时会保留既有 Worker Secret；`keep_vars = true` 还会保留通过控制台配置的变量。部署后仍应检查 Secret 名称、关键页面状态以及不带令牌的管理请求是否返回 `401`。不要向生产情报接口写入测试条目。

## 研究内容与贡献

研究的规范发布位置是 [xeye.io/research](https://xeye.io/research)。研究原始材料来自 [crypto-exchange-security-research](https://github.com/cybermaxluo/crypto-exchange-security-research)，构建脚本位于 `scripts/build-research.mjs`；阅读网站内容不需要重新运行研究构建。

欢迎通过 [Issues](https://github.com/cybermaxluo/xeyelabs/issues) 提供问题描述、使用的公开地址、预期结果和脱敏后的复现步骤。涉及真实密钥、账户凭据或未公开漏洞细节时，不要将其粘贴到公开 Issue。

硬件钱包区域包含推广链接，页面已标明。Xeye Labs 拥有权利的原创研究数据整理内容采用 [CC BY 4.0](public/research/data/LICENSE.md)。第三方组件和研究材料遵循各自的许可证或版权声明；本仓库软件尚未单独指定项目许可证。
