# 加密交易所安全研究

[English](README.md) | **简体中文**

本项目收录两套内容。安全架构指南沿交易所业务链路讲设计、实现和验收。十年攻防复盘从公开事件追溯防线如何失效，以及怎样验证防御。

## 阅读入口

[安全架构指南](#中心化交易所安全架构指南) · [十年攻防复盘](#交易所十年攻防复盘)

### 中心化交易所安全架构指南

面向交易所安全架构师和工程团队，包含一篇总导读和七篇专题。

| 文档 | 内容 |
| --- | --- |
| [总导读](docs/zh-CN/architecture-guide/README.md) | 总体架构与六个主题的关系 |
| [01 客户身份与账户访问](docs/zh-CN/architecture-guide/01-identity-and-account-access.md) | 账户认证、找回、机构授权与撤权 |
| [02 资产与市场准入](docs/zh-CN/architecture-guide/02-asset-and-market-admission.md) | 上币保密、充提与抵押用途的准入控制 |
| [03 交易、结算与授信](docs/zh-CN/architecture-guide/03-trading-settlement-and-credit.md) | 委托撮合、成交结算、抵押授信与清算 |
| [04 钱包与托管](docs/zh-CN/architecture-guide/04-wallet-and-custody.md) | 冷热分层、充值核验、提款签名与密钥恢复 |
| [05 财资与支付渠道](docs/zh-CN/architecture-guide/05-treasury-and-payment-channels.md) | 银行侧授权、独立对账、未决付款与渠道切换 |
| [06 生产基础设施与数据安全](docs/zh-CN/architecture-guide/06-production-infrastructure-and-data.md) | 软件交付、生产权限隔离、日志与灾备恢复 |
| [07 反欺诈、合规与安全运营](docs/zh-CN/architecture-guide/07-fraud-compliance-and-security-operations.md) | 异常识别、合规限制、止付和分范围恢复 |

### 交易所十年攻防复盘

复盘2016年至2026年11月1日的交易所安全事件，追踪攻击者如何接近资金、防御在哪一环失效，以及交易所如何验证自己的防御能力。

研究围绕六条资金攻击路径展开：签名材料泄露、交易内容篡改、账户接管、交易与估值操纵、错误入账与双花，以及客户受骗操作。技术分析同时覆盖钱包、账务、业务风控、研发和安全团队的职责。

| 文档 | 内容 | 英文版 |
| --- | --- | --- |
| [从 Bybit 到币安：黑客如何攻破交易所](docs/zh-CN/research.md) | 五部分调查，包含跨案例比较、攻击归因、响应分析、防御优先级及15幅配图 | [English](docs/en/research.md) |
| [从资损案例看交易所防御](docs/zh-CN/defense-matrix.md) | 18项建设工作，明确专业职能、部门交接和验收证据 | [English](docs/en/defense-matrix.md) |
| [交易所六类攻击路径解读](docs/zh-CN/attack-paths.md) | 攻击机制、逐案依据、调查记录和验证场景 | [English](docs/en/attack-paths.md) |
| [交易所安全案例目录](docs/zh-CN/case-catalogue.md) | 98条记录，逐案列出资损、攻击过程、归因、证据限制及来源 | [English](docs/en/case-catalogue.md) |
| [统计方法与数据说明](docs/zh-CN/methodology.md) | 样本范围、金额口径、响应指标、数据字段和复算方式 | [English](docs/en/methodology.md) |

建议先读调查正文，再沿六类攻击路径核对技术细节，最后用防御矩阵检查自身业务。逐案依据见案例目录；复用统计数字前，先读统计方法。

## 研究数据

| 材料 | 范围 |
| --- | --- |
| [结构化事件索引（CSV）](data/case-registry.csv) | 98条公开事件及线索，其中38条仅有索引材料 |
| [金额样本](data/loss-sample.csv) | 41起有可单独统计估值的事件，合计11,582.86百万美元 |
| [统计结果](data/statistics.json) | 金额分布、年度收录及敏感性计算 |
| [来源索引](data/sources.json) | 底层研究引用的113项来源URL |

正文比较15起案例，并分析12起事件的归因与响应。7项公开时间数据分别记录，起止点不同，不合并计算MTTR。金额采用事发时的名义估值，并非审计后的净损失，复用前请阅读统计说明。

事件目录是公开资料研究样本，不是全部攻击的普查，也不表示每条记录都有完整取证。防御要求属于待验证的建设建议，不代表已经完成生产验收。

## 复算与检查

文档和数据检查仅依赖Python 3.11及以上版本：

```bash
python3 scripts/check.py
```

英文配图使用Matplotlib重新生成：

```bash
python3 -m pip install -r requirements.txt
python3 scripts/render_figures.py
```

中文配图保留原文图表。两种语言均使用仓库相对链接和本地图片，不包含账号凭据、内部系统记录、写作过程文件或发布状态。

## 勘误

十年攻防复盘：Max Luo, Morgan Chen @ Xeye Labs。
安全架构指南：Max Luo @ Xeye Labs。

勘误请在 [GitHub issues](https://github.com/cybermaxluo/crypto-exchange-security-research/issues) 提交。请附事件 ID、原文位置、来源 URL，以及该来源支持的修改。已确认事实、调查判断和建议的验证场景要分开写。第三方来源仍归原发布者。
