import type { Env } from "../env.d.ts";
import {
  APPROVAL_FOR_ALL_TOPIC,
  APPROVAL_TOPIC,
  EIP1967_ADMIN,
  EIP1967_BEACON,
  EIP1967_IMPL,
  GET_MIN_DELAY,
  GET_OWNERS,
  ageDays,
  approvalRisk,
  classifyProxy,
  codeHasSelector,
  contractRisk,
  findDangerousSelectors,
  findPoisoning,
  isStale,
  isUnlimitedAllowance,
  latestApprovals,
  normalizeHexAddress,
  ownerKind,
  parseAddressFromSlot,
  parseApprovalLog,
  spenderLabel,
  type LogLike,
  type RawApproval,
  type TransferView,
} from "./heuristics";
import { CHAINS, ETH_CANONICAL, addressUrl, chainById, explorerApprovals, revokeUrl, type ChainInfo } from "./chains";
import { etherscanGet, interpretEtherscan, usesEtherscan } from "./etherscan";
import { cachedJson, padAddress, rpc } from "./net";

const CONFIRM_LIMIT = 24;

type LogResponse = { status?: string; message?: string; result?: LogLike[] | string };
type V1Row = {
  from?: string;
  to?: string;
  value?: string;
  tokenSymbol?: string;
  contractAddress?: string;
  hash?: string;
};
type V1Response = { status?: string; message?: string; result?: V1Row[] | string };
type ScoutAddress = { hash?: string; is_scam?: boolean; reputation?: string };
type ScoutTransfer = { from?: ScoutAddress; to?: ScoutAddress };

function indexCode(message: string): string {
  if (message === "NO_INDEX" || message === "RATE_LIMIT" || message === "INDEX_FAILED" || message === "INDEX_UNAVAILABLE" || message === "RPC_FAILED") {
    return message;
  }
  if (/rate limit|max calls per sec|too many requests/i.test(message)) return "RATE_LIMIT";
  if (/apikey=/i.test(message)) return "INDEX_FAILED";
  if (/HTTP 403|HTTP 429|HTTP 503|HTTP 502/.test(message)) return "INDEX_UNAVAILABLE";
  if (/no public|not supported|invalid api key|missing api/i.test(message)) return "NO_INDEX";
  if (/no logs|no transactions/i.test(message)) return "NONE";
  if (/RPC_FAILED/.test(message)) return "RPC_FAILED";
  return "INDEX_FAILED";
}

const heads = new Map<string, { at: number; value: number }>();

async function headBlock(chain: ChainInfo): Promise<number> {
  const hit = heads.get(chain.id);
  if (hit && Date.now() - hit.at < 30_000) return hit.value;
  const result = await rpc(chain.rpc, "eth_blockNumber", []);
  const value = Number.parseInt(String(result), 16);
  if (!Number.isFinite(value)) throw new Error("RPC_FAILED");
  heads.set(chain.id, { at: Date.now(), value });
  return value;
}

function blockNumberOf(item: LogLike): number {
  const raw = item.blockNumber ?? "0";
  return raw.startsWith("0x") ? Number.parseInt(raw, 16) : Number.parseInt(raw, 10);
}

async function pullLogs(
  chain: ChainInfo,
  owner: string,
  topic: string,
  apiKey?: string
): Promise<{ logs: LogLike[]; truncated: boolean; error?: string }> {
  const useEs = usesEtherscan(chain.chainId, apiKey);
  if (!useEs && !chain.blockscout) return { logs: [], truncated: false, error: "NO_INDEX" };
  const padded = `0x${padAddress(owner)}`;
  let head = 0;
  try {
    head = await headBlock(chain);
  } catch {
    return { logs: [], truncated: false, error: "RPC_FAILED" };
  }
  const logs: LogLike[] = [];
  let truncated = false;
  let from = useEs ? 1 : Math.max(1, head - chain.lookback);
  const pageCap = useEs ? 6 : chain.pages;
  for (let page = 0; page < pageCap && from <= head; page += 1) {
    const query = `module=logs&action=getLogs&fromBlock=${from}&toBlock=${head}&topic0=${topic}&topic1=${padded}&topic0_1_opr=and&page=1&offset=1000`;
    let result: LogLike[] | null = null;
    let failed = "INDEX_FAILED";
    if (useEs && apiKey) {
      try {
        const data = await etherscanGet(chain.chainId, query, apiKey, `logs:${chain.chainId}:${owner}:${topic}:${from}`);
        const parsed = interpretEtherscan<LogLike>(data);
        if (parsed.error) {
          if (!logs.length) return { logs, truncated, error: parsed.error };
          break;
        }
        result = parsed.rows;
      } catch (error) {
        failed = indexCode(error instanceof Error ? error.message : "INDEX_FAILED");
        if (!logs.length) return { logs, truncated, error: failed };
        break;
      }
    } else if (chain.blockscout) {
      try {
        const data = await cachedJson<LogResponse>(`${chain.blockscout}/api?${query}`, 12000);
        const raw = data.result;
        if (!Array.isArray(raw)) {
          const note = String(data.message ?? raw ?? "");
          if (page === 0 && /no logs/i.test(note)) return { logs: [], truncated: false };
          if (page === 0) return { logs: [], truncated: false, error: indexCode(note) };
          break;
        }
        result = raw;
      } catch (error) {
        failed = indexCode(error instanceof Error ? error.message : "INDEX_FAILED");
        if (!logs.length) return { logs, truncated, error: failed };
        break;
      }
    }
    if (!result) return { logs, truncated, error: failed };
    logs.push(...result);
    if (result.length < 1000) break;
    truncated = true;
    if (page === pageCap - 1) break;
    const max = Math.max(...result.map(blockNumberOf).filter((n) => Number.isFinite(n)));
    if (!Number.isFinite(max) || max < from || max >= head) break;
    from = max + 1;
  }
  return { logs, truncated };
}

async function ethCall(chain: ChainInfo, to: string, data: string): Promise<string | null> {
  try {
    const result = await rpc(chain.rpc, "eth_call", [{ to, data }, "latest"]);
    const hex = String(result ?? "");
    return hex.startsWith("0x") ? hex : null;
  } catch {
    return null;
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      const item = items[index];
      if (item === undefined) return;
      out[index] = await fn(item);
    }
  }
  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return out;
}

export async function scanApprovals(address: string, env: Pick<Env, "ETHERSCAN_API_KEY"> | undefined) {
  const owner = normalizeHexAddress(address);
  if (!owner) throw new Error("INVALID_INPUT");
  const now = Math.floor(Date.now() / 1000);
  const apiKey = env?.ETHERSCAN_API_KEY?.trim() || undefined;
  const chains = await Promise.all(
    CHAINS.map(async (chain) => {
      try {
        const [erc20, operators] = await Promise.all([
          pullLogs(chain, owner, APPROVAL_TOPIC, apiKey),
          pullLogs(chain, owner, APPROVAL_FOR_ALL_TOPIC, apiKey),
        ]);
        if (erc20.error && operators.error && !erc20.logs.length && !operators.logs.length) {
          return { chain: chain.id, name: chain.name, error: erc20.error, truncated: false, approvals: [] as const };
        }
        const parsed = [...erc20.logs, ...operators.logs]
          .map(parseApprovalLog)
          .filter((item): item is RawApproval => Boolean(item));
        const ranked = latestApprovals(parsed).sort((a, b) => {
          const known = Number(Boolean(spenderLabel(b.spender))) - Number(Boolean(spenderLabel(a.spender)));
          return known || b.block - a.block;
        });
        const sample = ranked.slice(0, CONFIRM_LIMIT);
        const approvals = (
          await mapLimit(sample, 6, async (item) => {
            let amount = item.amount;
            let confirmed = false;
            if (item.kind === "erc20") {
              const live = await ethCall(chain, item.token, `0xdd62ed3e${padAddress(owner)}${padAddress(item.spender)}`);
              if (live != null) {
                confirmed = true;
                amount = BigInt(live);
              }
            } else if (item.kind === "operator") {
              const live = await ethCall(chain, item.token, `0xe985e9c5${padAddress(owner)}${padAddress(item.spender)}`);
              if (live != null) {
                confirmed = true;
                if (BigInt(live) === 0n) return null;
              }
            } else if (item.tokenId) {
              const live = await ethCall(chain, item.token, `0x081812fc${item.tokenId.replace(/^0x/, "").padStart(64, "0")}`);
              if (live != null) {
                confirmed = true;
                const current = parseAddressFromSlot(live);
                if (current !== item.spender) return null;
              }
            }
            if (amount <= 0n) return null;
            const unlimited = item.kind === "operator" || (item.kind === "erc20" && isUnlimitedAllowance(amount));
            const stale = isStale(item.time, now);
            const known = Boolean(spenderLabel(item.spender));
            return {
              token: item.token,
              spender: item.spender,
              spenderLabel: spenderLabel(item.spender),
              kind: item.kind,
              amount: amount.toString(),
              unlimited,
              ageDays: ageDays(item.time, now),
              stale,
              confirmed,
              risk: approvalRisk({ unlimited, stale, known, operator: item.kind === "operator" }),
            };
          })
        ).filter((item) => item != null);
        approvals.sort((a, b) => {
          const rank = { high: 0, medium: 1, low: 2 };
          return rank[a.risk] - rank[b.risk];
        });
        return {
          chain: chain.id,
          name: chain.name,
          truncated: erc20.truncated || operators.truncated || ranked.length > sample.length,
          approvals,
          revokeUrl: revokeUrl(chain, owner),
          explorerUrl: explorerApprovals(chain, owner),
        };
      } catch (error) {
        return {
          chain: chain.id,
          name: chain.name,
          error: indexCode(error instanceof Error ? error.message : "INDEX_FAILED"),
          truncated: false,
          approvals: [] as const,
        };
      }
    })
  );
  return { address: owner, chains, limits: ["log-window", "confirm-cap", "not-a-revoke", "public-index"] };
}

function scamFlag(addr: ScoutAddress | undefined): boolean {
  if (!addr) return false;
  return Boolean(addr.is_scam) || addr.reputation === "scam";
}

async function accountRows(host: string, action: string, owner: string): Promise<V1Row[]> {
  const data = await cachedJson<V1Response>(
    `${host}/api?module=account&action=${action}&address=${owner}&page=1&offset=50&sort=desc`
  );
  if (!Array.isArray(data.result)) {
    const note = String(data.message ?? data.result ?? "");
    if (/no transactions/i.test(note)) return [];
    throw new Error(note || "INDEX_FAILED");
  }
  return data.result;
}

async function accountRowsEither(chain: ChainInfo, action: string, owner: string, apiKey?: string): Promise<V1Row[]> {
  if (usesEtherscan(chain.chainId, apiKey) && apiKey) {
    const query = `module=account&action=${action}&address=${owner}&page=1&offset=50&sort=desc`;
    const data = await etherscanGet(chain.chainId, query, apiKey, `acct:${chain.chainId}:${action}:${owner}`);
    const parsed = interpretEtherscan<V1Row>(data);
    if (parsed.error) throw new Error(parsed.error);
    return parsed.rows;
  }
  if (!chain.blockscout) throw new Error("NO_INDEX");
  return accountRows(chain.blockscout, action, owner);
}

export async function scanPoison(address: string, env?: Pick<Env, "ETHERSCAN_API_KEY">) {
  const owner = normalizeHexAddress(address);
  if (!owner) throw new Error("INVALID_INPUT");
  const apiKey = env?.ETHERSCAN_API_KEY?.trim() || undefined;
  const chains = await Promise.all(
    CHAINS.map(async (chain) => {
      const useEs = usesEtherscan(chain.chainId, apiKey);
      if (!useEs && !chain.blockscout) {
        return { chain: chain.id, name: chain.name, error: "NO_INDEX", findings: [], transfersSeen: 0 };
      }
      try {
        const [tokens, txs] = await Promise.all([
          accountRowsEither(chain, "tokentx", owner, apiKey),
          accountRowsEither(chain, "txlist", owner, apiKey),
        ]);
        const scam = new Set<string>();
        if (!useEs && chain.blockscout) {
          try {
            const extra = await cachedJson<{ items?: ScoutTransfer[] }>(`${chain.blockscout}/api/v2/addresses/${owner}/token-transfers`);
            for (const item of extra.items ?? []) {
              if (scamFlag(item.from) && item.from?.hash) scam.add(item.from.hash.toLowerCase());
              if (scamFlag(item.to) && item.to?.hash) scam.add(item.to.hash.toLowerCase());
            }
          } catch {
            /* The v1 page still stands when the scam labels are unavailable. */
          }
        }
        const transfers: TransferView[] = [];
        for (const item of tokens) {
          if (!item.from || !item.to) continue;
          transfers.push({
            from: item.from,
            to: item.to,
            value: item.value ?? "0",
            token: item.contractAddress ?? null,
            symbol: item.tokenSymbol ?? null,
            scam: scam.has(item.from.toLowerCase()) || scam.has(item.to.toLowerCase()),
            tx: item.hash ?? null,
          });
        }
        for (const item of txs) {
          if (!item.from || !item.to) continue;
          transfers.push({
            from: item.from,
            to: item.to,
            value: item.value ?? "0",
            symbol: null,
            scam: scam.has(item.from.toLowerCase()) || scam.has(item.to.toLowerCase()),
            tx: item.hash ?? null,
          });
        }
        const findings = findPoisoning(owner, transfers, chain.id === "ethereum" ? ETH_CANONICAL : {}).map((finding) => ({
          ...finding,
          url: addressUrl(chain, finding.address),
        }));
        return { chain: chain.id, name: chain.name, transfersSeen: transfers.length, findings };
      } catch (error) {
        return {
          chain: chain.id,
          name: chain.name,
          error: indexCode(error instanceof Error ? error.message : "INDEX_FAILED"),
          findings: [],
          transfersSeen: 0,
        };
      }
    })
  );
  return { address: owner, chains, limits: ["recent-page", "prefix-suffix", "not-a-blocklist"] };
}

async function readCode(chain: ChainInfo, target: string): Promise<string> {
  const result = await rpc(chain.rpc, "eth_getCode", [target, "latest"]);
  return String(result ?? "0x");
}

async function readSlot(chain: ChainInfo, target: string, slot: string): Promise<string | null> {
  try {
    const result = await rpc(chain.rpc, "eth_getStorageAt", [target, slot, "latest"]);
    return parseAddressFromSlot(String(result ?? ""));
  } catch {
    return null;
  }
}

async function sourcifyVerified(chain: ChainInfo, target: string): Promise<boolean | null> {
  try {
    const res = await fetch(`https://sourcify.dev/server/v2/contract/${chain.chainId}/${target}?fields=abi`, {
      headers: { "user-agent": "XeyeLabs/1.0 (+https://xeye.io)", accept: "application/json" },
    });
    if (res.status === 404) return false;
    if (!res.ok) return null;
    return true;
  } catch {
    return null;
  }
}

export async function scanContract(address: string, chainId: string) {
  const target = normalizeHexAddress(address);
  const chain = chainById(chainId);
  if (!target || !chain) throw new Error("INVALID_INPUT");
  const code = await readCode(chain, target);
  if (!code || code === "0x") {
    return {
      address: target,
      chain: chain.id,
      name: chain.name,
      isContract: false,
      level: "low" as const,
      reasons: ["plain"],
      dangers: [],
      proxy: { kind: "none", implementation: null, admin: null },
      owner: null,
      verified: null,
      heuristic: true,
    };
  }
  const [impl, admin, beacon, ownerWord, verified] = await Promise.all([
    readSlot(chain, target, EIP1967_IMPL),
    readSlot(chain, target, EIP1967_ADMIN),
    readSlot(chain, target, EIP1967_BEACON),
    ethCall(chain, target, "0x8da5cb5b"),
    sourcifyVerified(chain, target),
  ]);
  const owner = parseAddressFromSlot(ownerWord);
  const implCode = impl ? await readCode(chain, impl) : "0x";
  const dangers = findDangerousSelectors(`${code}${implCode.startsWith("0x") ? implCode.slice(2) : implCode}`);
  const upgrade = codeHasSelector(implCode, "0x3659cfe6") || codeHasSelector(code, "0x3659cfe6");
  const proxy = classifyProxy({ impl, admin, beacon }, upgrade);
  let ownerInfo: { address: string; kind: string } | null = null;
  if (owner) {
    const ownerCode = await readCode(chain, owner);
    ownerInfo = { address: owner, kind: ownerKind(ownerCode, codeHasSelector(ownerCode, GET_OWNERS), codeHasSelector(ownerCode, GET_MIN_DELAY)) };
  }
  const adminCode = proxy.admin ? await readCode(chain, proxy.admin) : null;
  const adminKind = proxy.admin ? ownerKind(adminCode, codeHasSelector(adminCode, GET_OWNERS), codeHasSelector(adminCode, GET_MIN_DELAY)) : null;
  const risk = contractRisk({ verified, proxyKind: proxy.kind, dangers: dangers.map((item) => item.id), adminKind });
  return {
    address: target,
    chain: chain.id,
    name: chain.name,
    isContract: true,
    verified,
    proxy,
    owner: ownerInfo,
    adminKind,
    dangers,
    level: risk.level,
    reasons: risk.reasons,
    url: addressUrl(chain, target),
    heuristic: true,
  };
}
