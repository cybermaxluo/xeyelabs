# Crypto Exchange Security Research

**English** | [简体中文](README.zh-CN.md)

This project contains two series. The architecture guide covers the design, implementation, and verification of exchange security controls. The ten-year review examines public incidents, where defenses failed, and how those defenses can be tested.

## Reading guide

[Architecture guide](#centralized-exchange-security-architecture-guide) · [Ten-year review](#ten-years-of-exchange-attacks-and-defenses)

### Centralized Exchange Security Architecture Guide

A Chinese-language overview and seven articles for exchange security architects and engineers.

| Document | What it provides |
| --- | --- |
| [Overview](docs/zh-CN/architecture-guide/README.md) | Overall architecture and how the six topics fit together |
| [01 Customer identity and account access](docs/zh-CN/architecture-guide/01-identity-and-account-access.md) | Authentication, account recovery, institutional permissions and revocation |
| [02 Asset and market admission](docs/zh-CN/architecture-guide/02-asset-and-market-admission.md) | Listing confidentiality and admission controls for deposits, withdrawals and collateral |
| [03 Trading, settlement and credit](docs/zh-CN/architecture-guide/03-trading-settlement-and-credit.md) | Order matching, settlement, collateralized credit and liquidation |
| [04 Wallets and custody](docs/zh-CN/architecture-guide/04-wallet-and-custody.md) | Wallet tiers, deposit verification, withdrawal signing and key recovery |
| [05 Treasury and payment channels](docs/zh-CN/architecture-guide/05-treasury-and-payment-channels.md) | Bank authorization, independent reconciliation, pending payments and channel failover |
| [06 Production infrastructure and data security](docs/zh-CN/architecture-guide/06-production-infrastructure-and-data.md) | Software delivery, production access isolation, audit logs and disaster recovery |
| [07 Fraud, compliance and security operations](docs/zh-CN/architecture-guide/07-fraud-compliance-and-security-operations.md) | Fraud detection, compliance holds, payment suspension and scoped recovery |

### Ten Years of Exchange Attacks and Defenses

An investigation of exchange attacks from 2016 to November 1, 2026: how attackers gain access to funds, why controls fail, and how exchanges can test their defenses.

The research follows six routes to financial harm: signing-material compromise, transaction tampering, account takeover, trading and valuation manipulation, erroneous crediting and double spending, and customer deception. It connects technical failure to wallet operations, accounting, risk controls, engineering, and security responsibilities.

| Document | What it provides | Chinese edition |
| --- | --- | --- |
| [From Bybit to Binance: How Attackers Breach Crypto Exchanges](docs/en/research.md) | Five-part investigation, cross-case comparisons, actor attribution, response analysis, defense priorities, and 15 illustrations | [中文](docs/zh-CN/research.md) |
| [Exchange Defense Matrix: Lessons from Security Incidents](docs/en/defense-matrix.md) | Eighteen defense requirements, specialist responsibilities, departmental handoffs, and evidence required for sign-off | [中文](docs/zh-CN/defense-matrix.md) |
| [Six Attack Paths Against Crypto Exchanges](docs/en/attack-paths.md) | Attack mechanisms, case evidence, forensic artifacts to examine, and validation scenarios | [中文](docs/zh-CN/attack-paths.md) |
| [Exchange Security Case Catalogue](docs/en/case-catalogue.md) | All 98 records, with losses, attack sequences, attribution, evidence limits, and source links | [中文](docs/zh-CN/case-catalogue.md) |
| [Methodology and data](docs/en/methodology.md) | Sample boundaries, monetary estimates, response metrics, data schema, and reproducibility | [中文](docs/zh-CN/methodology.md) |

Start with the investigation for the cross-case findings, follow the six attack paths for technical detail, then use the defense matrix to examine your own operations. Use the case catalogue to check individual incidents and the methodology before reusing statistics.

## Dataset

| Material | Scope |
| --- | --- |
| [Case registry (CSV)](data/case-registry.csv) | 98 public incidents and leads; includes 38 index-only records |
| [Loss sample](data/loss-sample.csv) | 41 incidents included in the loss calculation; total $11,582.86 million |
| [Statistics](data/statistics.json) | Sample distribution, annual counts, and sensitivity calculations |
| [Source index](data/sources.json) | 113 source URLs used in the underlying research |

The article compares 15 cases and examines attribution and response in 12. Seven reported time intervals are recorded separately because they measure different stages of an incident and cannot be combined into a mean time to recover (MTTR). Loss estimates use nominal dollar values at the time of each incident and are not audited net losses. See the methodology before reusing the data.

The registry is a public-source research sample, not a census of all attacks or a claim that every record has a complete forensic investigation. Defense requirements are recommendations for validation, not completed production assessments.

## Reproduce and check

Python 3.11 or later is sufficient for the document and data checks:

```bash
python3 scripts/check.py
```

English figures can be regenerated with Matplotlib:

```bash
python3 -m pip install -r requirements.txt
python3 scripts/render_figures.py
```

Chinese illustrations retain the source article's figures. Both language editions use repository-relative links and locally stored images. No account credentials, internal-system records, drafting logs, or publishing state are included.

## Corrections

Ten-year review: Max Luo, Morgan Chen @ Xeye Labs.
Architecture guide: Max Luo @ Xeye Labs.

Open a [GitHub issue](https://github.com/cybermaxluo/crypto-exchange-security-research/issues) for a correction. Include the case ID, the passage, the source URL, and the change that source supports. Keep confirmed facts, investigative assessments, and proposed validation scenarios distinct. Third-party sources remain the work of their publishers.
