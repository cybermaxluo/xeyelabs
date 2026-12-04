import { describe, expect, it } from "vitest";
import app from "../src/index";
import {
  APPROVAL_FOR_ALL_TOPIC,
  APPROVAL_TOPIC,
  approvalRisk,
  classifyProxy,
  contractRisk,
  findDangerousSelectors,
  findPoisoning,
  isLookAlike,
  isUnlimitedAllowance,
  latestApprovals,
  ownerKind,
  parseAddressFromSlot,
  parseApprovalLog,
} from "../src/tools/heuristics";

const OWNER = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const REAL = "0x1111bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb2222";
const LOOK = "0x1111cccccccccccccccccccccccccccccccc2222";
const USDT = "0xdac17f958d2ee523a2206206994597c13d831ec7";

describe("allowance heuristics", () => {
  it("flags unlimited allowances and ignores small ones", () => {
    expect(isUnlimitedAllowance((1n << 256n) - 1n)).toBe(true);
    expect(isUnlimitedAllowance(1n << 255n)).toBe(true);
    expect(isUnlimitedAllowance(10n ** 27n)).toBe(true);
    expect(isUnlimitedAllowance(10n ** 27n - 1n)).toBe(false);
    expect(isUnlimitedAllowance(1_000n)).toBe(false);
    expect(isUnlimitedAllowance(0n)).toBe(false);
  });

  it("parses approval logs and drops a later zero", () => {
    const token = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const spender = "0xcccccccccccccccccccccccccccccccccccccccc";
    const open = parseApprovalLog({
      address: token,
      topics: [APPROVAL_TOPIC, "0x" + "0".repeat(24) + OWNER.slice(2), "0x" + "0".repeat(24) + spender.slice(2), null],
      data: "0x" + "f".repeat(64),
      blockNumber: "0x10",
      timeStamp: "100",
    });
    expect(open?.kind).toBe("erc20");
    expect(open?.amount).toBe((1n << 256n) - 1n);
    expect(open?.time).toBe(100);
    const cleared = parseApprovalLog({
      address: token,
      topics: [APPROVAL_TOPIC, "0x" + "0".repeat(24) + OWNER.slice(2), "0x" + "0".repeat(24) + spender.slice(2)],
      data: "0x0",
      blockNumber: "32",
    });
    expect(latestApprovals([open!, cleared!])).toEqual([]);
    const operator = parseApprovalLog({
      address: token,
      topics: [APPROVAL_FOR_ALL_TOPIC, "0x" + "0".repeat(24) + OWNER.slice(2), "0x" + "0".repeat(24) + spender.slice(2)],
      data: "0x" + "0".repeat(63) + "1",
      blockNumber: "0x1",
    });
    expect(operator?.kind).toBe("operator");
    expect(operator?.amount).toBe(1n);
    const nft = parseApprovalLog({
      address: token,
      topics: [
        APPROVAL_TOPIC,
        "0x" + "0".repeat(24) + OWNER.slice(2),
        "0x" + "0".repeat(24) + spender.slice(2),
        "0x" + "0".repeat(63) + "7",
      ],
      data: "0x",
      blockNumber: "0x2",
    });
    expect(nft?.kind).toBe("erc721");
    expect(nft?.tokenId).toBe("0x" + "0".repeat(63) + "7");
  });

  it("ranks unknown unlimited and operator approvals higher", () => {
    expect(approvalRisk({ unlimited: true, stale: false, known: false, operator: false })).toBe("high");
    expect(approvalRisk({ unlimited: true, stale: true, known: true, operator: false })).toBe("high");
    expect(approvalRisk({ unlimited: false, stale: false, known: false, operator: true })).toBe("high");
    expect(approvalRisk({ unlimited: true, stale: false, known: true, operator: false })).toBe("medium");
    expect(approvalRisk({ unlimited: false, stale: true, known: true, operator: false })).toBe("medium");
    expect(approvalRisk({ unlimited: false, stale: false, known: true, operator: false })).toBe("low");
  });
});

describe("poisoning heuristics", () => {
  it("matches the same 4-character prefix and suffix only", () => {
    expect(isLookAlike(LOOK, REAL)).toBe(true);
    expect(isLookAlike(REAL, REAL)).toBe(false);
    expect(isLookAlike("0x9999bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb2222", REAL)).toBe(false);
    expect(isLookAlike("0x1111bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb9999", REAL)).toBe(false);
    expect(isLookAlike("not-an-address", REAL)).toBe(false);
  });

  it("flags look-alikes, fake symbols, and published scam labels", () => {
    const findings = findPoisoning(
      OWNER,
      [
        { from: OWNER, to: REAL, value: "5", tx: "0x1" },
        { from: LOOK, to: OWNER, value: "0", tx: "0x2" },
        { from: "0xdddddddddddddddddddddddddddddddddddddddd", to: OWNER, value: "1", symbol: "USDT", token: "0x00000000000000000000000000000000000000aa", tx: "0x3" },
        { from: "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", to: OWNER, value: "1", symbol: "USDT", token: USDT, tx: "0x4" },
        { from: "0xffffffffffffffffffffffffffffffffffffffff", to: OWNER, value: "9", scam: true, tx: "0x5" },
      ],
      { usdt: USDT }
    );
    expect(findings.map((item) => item.kind)).toEqual(["zero-value-lookalike", "fake-token", "scam-label"]);
    expect(findings[0]?.resembles).toBe(REAL);
    expect(findings[1]?.address).toBe("0xdddddddddddddddddddddddddddddddddddddddd");
    expect(findings[1]?.symbol).toBe("USDT");
  });
});

describe("contract heuristics", () => {
  it("reads an address out of an EIP-1967 slot", () => {
    const word = "0x" + "0".repeat(24) + "dac17f958d2ee523a2206206994597c13d831ec7";
    expect(parseAddressFromSlot(word)).toBe(USDT);
    expect(parseAddressFromSlot("0x" + "0".repeat(64))).toBeNull();
    expect(parseAddressFromSlot("0x")).toBeNull();
  });

  it("finds dangerous selectors and ignores a bare 0xff byte", () => {
    const found = findDangerousSelectors("0x60806040c10f198456cb59ff");
    expect(found.map((item) => item.id)).toEqual(["mint", "pause"]);
    expect(findDangerousSelectors("0x") ).toEqual([]);
    expect(findDangerousSelectors("0xff")).toEqual([]);
    expect(found.find((item) => item.id === "mint")?.selector).toBe("0x40c10f19");
  });

  it("classifies proxy slots and owner code", () => {
    const impl = "0x1111111111111111111111111111111111111111";
    const admin = "0x2222222222222222222222222222222222222222";
    const beacon = "0x3333333333333333333333333333333333333333";
    expect(classifyProxy({ impl, admin: null, beacon }, false).kind).toBe("eip1967-beacon");
    expect(classifyProxy({ impl, admin, beacon: null }, false).kind).toBe("transparent");
    expect(classifyProxy({ impl, admin: null, beacon: null }, true).kind).toBe("uups");
    expect(classifyProxy({ impl, admin: null, beacon: null }, false).kind).toBe("eip1967");
    expect(classifyProxy({ impl: null, admin: null, beacon: null }, false).kind).toBe("none");
    expect(ownerKind("0x", false, false)).toBe("eoa");
    expect(ownerKind("0xef0100111111111111111111111111111111111111111111", false, false)).toBe("eoa");
    expect(ownerKind("0x6080", false, true)).toBe("timelock");
    expect(ownerKind("0x6080", true, false)).toBe("multisig");
    expect(ownerKind("0x6080", false, false)).toBe("contract");
  });

  it("raises risk for an unverified dangerous contract and stays low for a plain one", () => {
    expect(contractRisk({ verified: false, proxyKind: "none", dangers: ["mint"], adminKind: null }).level).toBe("high");
    expect(contractRisk({ verified: true, proxyKind: "uups", dangers: [], adminKind: "eoa" }).level).toBe("high");
    expect(contractRisk({ verified: true, proxyKind: "none", dangers: ["pause"], adminKind: null }).level).toBe("medium");
    expect(contractRisk({ verified: true, proxyKind: "none", dangers: [], adminKind: null })).toEqual({ level: "low", reasons: ["plain"] });
  });
});

describe("tool routes", () => {
  it("renders bilingual pages and refuses a bad address without calling a network", async () => {
    const zh = await app.request("http://127.0.0.1/approve");
    expect(zh.status).toBe(200);
    const html = await zh.text();
    expect(html).toContain("代币授权风险检查");
    expect(html).toContain('rel="canonical" href="https://xeye.io/approve"');
    expect(html).toContain('hreflang="en" href="https://xeye.io/approve?lang=en"');
    expect(html).toContain('"isPartOf":{"@id":"https://xeye.io/#website"}');
    const en = await app.request("http://127.0.0.1/poison?lang=en");
    expect(await en.text()).toContain("Address poisoning and phishing detection");
    const contract = await app.request("http://127.0.0.1/contract?lang=en");
    expect(await contract.text()).toContain("cannot replace an audit");
    const bad = await app.request("http://127.0.0.1/approve/api/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: "not-an-address" }),
    });
    expect(bad.status).toBe(400);
    const slash = await app.request("http://127.0.0.1/contract/");
    expect(slash.status).toBe(301);
    expect(slash.headers.get("location")).toBe("http://127.0.0.1/contract");
  });

  it("sends an EVM address to the chooser and everything else to Key", async () => {
    const evm = await app.request("http://127.0.0.1/lookup?address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045");
    expect(evm.status).toBe(200);
    expect(evm.headers.get("x-robots-tag")).toBeNull();
    const chooser = await evm.text();
    expect(chooser).toContain("noindex");
    expect(chooser).toContain('rel="canonical" href="https://xeye.io/lookup"');
    expect(chooser).toContain('"@type":"WebPage"');
    expect(chooser).toContain('name="description"');
    expect(chooser).toContain("/approve?addr=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045");
    expect(chooser).toContain("/key?addr=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045");
    expect(chooser).toContain('id="shell-main"');
    const other = await app.request("http://127.0.0.1/lookup?address=bc1qexample&lang=en");
    expect(other.status).toBe(302);
    expect(other.headers.get("location")).toBe("http://127.0.0.1/key?addr=bc1qexample&lang=en");
  });
});
