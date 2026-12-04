/** Pure checks for the three read-only tools. No network. */

export const APPROVAL_TOPIC = "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925";
export const APPROVAL_FOR_ALL_TOPIC = "0x17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31";

export const EIP1967_IMPL = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
export const EIP1967_ADMIN = "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103";
export const EIP1967_BEACON = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50";

/** First 4 bytes of keccak256(signature). Checked in tests against known values. */
export const DANGEROUS_SELECTORS: Array<{ id: string; signature: string; selector: string }> = [
  { id: "mint", signature: "mint(address,uint256)", selector: "0x40c10f19" },
  { id: "pause", signature: "pause()", selector: "0x8456cb59" },
  { id: "unpause", signature: "unpause()", selector: "0x3f4ba83a" },
  { id: "blacklist", signature: "blacklist(address)", selector: "0xf9f92be4" },
  { id: "addBlackList", signature: "addBlackList(address)", selector: "0x0ecb93c0" },
  { id: "setFee", signature: "setFee(uint256)", selector: "0x69fe0e2d" },
  { id: "setTax", signature: "setTax(uint256)", selector: "0x2e5bb6ff" },
  { id: "upgradeTo", signature: "upgradeTo(address)", selector: "0x3659cfe6" },
  { id: "upgradeToAndCall", signature: "upgradeToAndCall(address,bytes)", selector: "0x4f1ef286" },
  { id: "destroy", signature: "destroy()", selector: "0x83197ef0" },
  { id: "kill", signature: "kill()", selector: "0x41c0e1b5" },
  { id: "arbitraryCall", signature: "execute(address,uint256,bytes)", selector: "0xb61d27f6" },
];

export const GET_OWNERS = "0xa0e67e2b";
export const GET_MIN_DELAY = "0xf27a0c92";
export const OWNER_SELECTOR = "0x8da5cb5b";

const STALE_DAYS = 180;

export const KNOWN_SPENDERS: Record<string, string> = {
  "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45": "Uniswap SwapRouter02",
  "0x7a250d5630b4cf539739df2c5dacb4c659f2488d": "Uniswap V2",
  "0xe592427a0aece92de3edee1f18e0157c05861564": "Uniswap V3",
  "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad": "Uniswap Universal Router",
  "0x000000000022d473030f116ddee9f6b43ac78ba3": "Permit2",
  "0x1111111254eeb25477b68fb85ed929f73a960582": "1inch v5",
  "0x111111125421ca6dc452d289314280a0f8842a65": "1inch v6",
  "0xdef1c0ded9bec7f1a1670819833240f027b25eff": "0x Exchange",
  "0x00000000000000adc04c56bf30ac9d3c0aaf14dc": "Seaport 1.5",
  "0x00000000000001ad428e4906ae43d8f9852d0dd6": "Seaport 1.6",
  "0x10ed43c718714eb63d5aa57b78b54704e256024e": "PancakeSwap V2",
  "0x13f4ea83d0bd40e75c8222255bc855a974568dd4": "PancakeSwap Smart Router",
  "0x1b02da8cb0d097eb8d57a175b88c7d8b47997506": "SushiSwap",
  "0x9008d19f58aabd9ed0d60971565aa8510560ab41": "CoW Protocol",
};

export function normalizeHexAddress(value: string | null | undefined): string | null {
  if (!value) return null;
  const body = value.toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{40}$/.test(body)) return null;
  return `0x${body}`;
}

export function parseAddressFromSlot(word: string | null | undefined): string | null {
  if (!word) return null;
  const hex = word.toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]+$/.test(hex)) return null;
  const padded = hex.padStart(64, "0").slice(-64);
  const address = normalizeHexAddress(padded.slice(24));
  if (!address || /^0x0{40}$/.test(address)) return null;
  return address;
}

export function isUnlimitedAllowance(amount: bigint): boolean {
  if (amount <= 0n) return false;
  return amount >= 2n ** 255n || amount >= 10n ** 27n;
}

export function parseUint(data: string | null | undefined): bigint {
  if (!data) return 0n;
  const hex = data.toLowerCase().replace(/^0x/, "");
  if (!hex || !/^[0-9a-f]+$/.test(hex)) return 0n;
  return BigInt(`0x${hex}`);
}

export type ApprovalKind = "erc20" | "erc721" | "operator";

export type RawApproval = {
  token: string;
  spender: string;
  amount: bigint;
  block: number;
  time: number | null;
  kind: ApprovalKind;
  tokenId: string | null;
};

export type LogLike = {
  address?: string;
  topics?: Array<string | null>;
  data?: string;
  blockNumber?: string;
  timeStamp?: string;
};

function topicAddress(topic: string | null | undefined): string | null {
  if (!topic) return null;
  return parseAddressFromSlot(topic);
}

function parseQty(value: string | undefined): number {
  if (!value) return 0;
  const raw = value.trim();
  const parsed = raw.startsWith("0x") ? Number.parseInt(raw, 16) : Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseApprovalLog(log: LogLike): RawApproval | null {
  const topics = log.topics ?? [];
  const topic0 = (topics[0] ?? "").toLowerCase();
  const token = normalizeHexAddress(log.address);
  const spender = topicAddress(topics[2]);
  if (!token || !spender) return null;
  const block = parseQty(log.blockNumber);
  const parsedTime = log.timeStamp ? parseQty(log.timeStamp) : null;
  const time = parsedTime == null ? null : parsedTime;
  if (topic0 === APPROVAL_FOR_ALL_TOPIC) {
    const word = (log.data ?? "0x0").toLowerCase().replace(/^0x/, "").padStart(64, "0");
    return { token, spender, amount: word.slice(-1) === "1" ? 1n : 0n, block, time, kind: "operator", tokenId: null };
  }
  if (topic0 !== APPROVAL_TOPIC) return null;
  const tokenIdTopic = topics[3];
  if (typeof tokenIdTopic === "string" && /^0x[0-9a-f]{64}$/i.test(tokenIdTopic)) {
    const cleared = spender === "0x0000000000000000000000000000000000000000";
    return { token, spender, amount: cleared ? 0n : 1n, block, time, kind: "erc721", tokenId: tokenIdTopic.toLowerCase() };
  }
  return { token, spender, amount: parseUint(log.data), block, time, kind: "erc20", tokenId: null };
}

export function latestApprovals(events: RawApproval[]): RawApproval[] {
  const map = new Map<string, RawApproval>();
  for (const event of events) {
    const key = `${event.kind}:${event.token}:${event.spender}:${event.tokenId ?? ""}`;
    const prev = map.get(key);
    if (!prev || event.block >= prev.block) map.set(key, event);
  }
  return [...map.values()].filter((event) => event.amount > 0n);
}

export function ageDays(unixSeconds: number | null, nowSeconds: number): number | null {
  if (unixSeconds == null || !Number.isFinite(unixSeconds)) return null;
  return Math.max(0, Math.floor((nowSeconds - unixSeconds) / 86400));
}

export function isStale(unixSeconds: number | null, nowSeconds: number): boolean {
  const days = ageDays(unixSeconds, nowSeconds);
  return days != null && days >= STALE_DAYS;
}

export type RiskLevel = "high" | "medium" | "low";

export function approvalRisk(input: { unlimited: boolean; stale: boolean; known: boolean; operator: boolean }): RiskLevel {
  if (input.operator && !input.known) return "high";
  if (input.unlimited && !input.known) return "high";
  if (input.unlimited && input.stale) return "high";
  if (input.unlimited || input.stale || input.operator) return "medium";
  return "low";
}

export function spenderLabel(address: string): string | null {
  return KNOWN_SPENDERS[address.toLowerCase()] ?? null;
}

export function isLookAlike(candidate: string, known: string, prefix = 4, suffix = 4): boolean {
  const a = normalizeHexAddress(candidate);
  const b = normalizeHexAddress(known);
  if (!a || !b || a === b) return false;
  const ab = a.slice(2);
  const bb = b.slice(2);
  return ab.slice(0, prefix) === bb.slice(0, prefix) && ab.slice(-suffix) === bb.slice(-suffix);
}

export type TransferView = {
  from: string;
  to: string;
  value: string;
  token?: string | null;
  symbol?: string | null;
  scam?: boolean;
  tx?: string | null;
};

export type PoisonKind = "lookalike-dust" | "lookalike" | "fake-token" | "scam-label" | "zero-value-lookalike";

export type PoisonFinding = {
  kind: PoisonKind;
  address: string;
  resembles: string | null;
  symbol: string | null;
  scam: boolean;
  tx: string | null;
};

function isZeroish(value: string): boolean {
  try {
    return BigInt(value || "0") === 0n;
  } catch {
    return false;
  }
}

export function findPoisoning(
  owner: string,
  transfers: TransferView[],
  canonicalBySymbol: Record<string, string> = {}
): PoisonFinding[] {
  const me = normalizeHexAddress(owner);
  if (!me) return [];
  const real = new Set<string>();
  for (const transfer of transfers) {
    const from = normalizeHexAddress(transfer.from);
    const to = normalizeHexAddress(transfer.to);
    if (from === me && to && to !== me && !isZeroish(transfer.value)) real.add(to);
  }
  const out: PoisonFinding[] = [];
  const seen = new Set<string>();
  for (const transfer of transfers) {
    const from = normalizeHexAddress(transfer.from);
    const to = normalizeHexAddress(transfer.to);
    if (!from || !to) continue;
    const incoming: boolean = Boolean(from !== me && to === me);
    const other: string | null = incoming ? from : from === me ? to : null;
    if (!other || other === me) continue;
    let resembles: string | null = null;
    for (const known of real) {
      if (isLookAlike(other, known)) {
        resembles = known;
        break;
      }
    }
    const symbol = transfer.symbol?.trim() || null;
    const token = normalizeHexAddress(transfer.token);
    const canonical = symbol ? normalizeHexAddress(canonicalBySymbol[symbol.toLowerCase()] ?? "") : null;
    const fake = Boolean(symbol && canonical && token && token !== canonical);
    const scam = Boolean(transfer.scam);
    const zero = isZeroish(transfer.value);
    let kind: PoisonKind | null = null;
    if (scam) kind = "scam-label";
    else if (fake && (resembles || incoming)) kind = "fake-token";
    else if (resembles && incoming && zero) kind = "zero-value-lookalike";
    else if (resembles && incoming) kind = "lookalike-dust";
    else if (resembles) kind = "lookalike";
    if (!kind) continue;
    const id = `${kind}:${other}:${symbol ?? ""}:${transfer.tx ?? ""}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ kind, address: other, resembles, symbol, scam, tx: transfer.tx ?? null });
  }
  return out;
}

export function findDangerousSelectors(bytecode: string | null | undefined): Array<{ id: string; signature: string; selector: string }> {
  if (!bytecode) return [];
  const code = bytecode.toLowerCase().replace(/^0x/, "");
  return DANGEROUS_SELECTORS.filter((item) => code.includes(item.selector.slice(2)));
}

export function codeHasSelector(bytecode: string | null | undefined, selector: string): boolean {
  if (!bytecode) return false;
  return bytecode.toLowerCase().replace(/^0x/, "").includes(selector.toLowerCase().replace(/^0x/, ""));
}

export type OwnerKind = "eoa" | "multisig" | "timelock" | "contract" | "none";

export function ownerKind(code: string | null | undefined, hasGetOwners: boolean, hasMinDelay: boolean): OwnerKind {
  if (!code || code === "0x" || code.toLowerCase() === "0x" || code.toLowerCase().startsWith("0xef0100")) return "eoa";
  if (hasMinDelay) return "timelock";
  if (hasGetOwners) return "multisig";
  return "contract";
}

export function classifyProxy(slots: { impl: string | null; admin: string | null; beacon: string | null }, upgradeOnImpl: boolean): {
  kind: "eip1967-beacon" | "transparent" | "uups" | "eip1967" | "none";
  implementation: string | null;
  admin: string | null;
} {
  if (slots.beacon) return { kind: "eip1967-beacon", implementation: slots.impl, admin: slots.beacon };
  if (slots.impl && slots.admin) return { kind: "transparent", implementation: slots.impl, admin: slots.admin };
  if (slots.impl && upgradeOnImpl) return { kind: "uups", implementation: slots.impl, admin: null };
  if (slots.impl) return { kind: "eip1967", implementation: slots.impl, admin: slots.admin };
  return { kind: "none", implementation: null, admin: slots.admin };
}

export type ContractReason = "unverified-admin" | "eoa-proxy-admin" | "dangerous" | "proxy" | "unverified" | "plain";

export function contractRisk(input: {
  verified: boolean | null;
  proxyKind: string;
  dangers: string[];
  adminKind: OwnerKind | null;
}): { level: RiskLevel; reasons: ContractReason[] } {
  const reasons: ContractReason[] = [];
  const proxy = input.proxyKind !== "none";
  if (proxy) reasons.push("proxy");
  if (input.dangers.length) reasons.push("dangerous");
  if (input.verified === false) reasons.push("unverified");
  if (proxy && input.adminKind === "eoa") reasons.push("eoa-proxy-admin");
  if (input.verified === false && (input.dangers.length || proxy)) reasons.push("unverified-admin");
  if (!reasons.length) reasons.push("plain");
  const level: RiskLevel =
    reasons.includes("eoa-proxy-admin") || reasons.includes("unverified-admin")
      ? "high"
      : reasons.includes("dangerous") || reasons.includes("proxy") || reasons.includes("unverified")
        ? "medium"
        : "low";
  return { level, reasons };
}
