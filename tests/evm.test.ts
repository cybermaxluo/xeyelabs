import { describe, it, expect } from "vitest";
import { classifyEvm } from "../src/classifiers/evm";

describe("EVM classification logic", () => {
  it("Contract code on any chain -> CONTRACT_CHECK_OWNERS", () => {
    const v = classifyEvm([
      { chain: "ethereum", nonce: 0, code: "0x" },
      { chain: "polygon", nonce: 0, code: "0x1234" },
    ] as any);
    expect(v).toBe("CONTRACT_CHECK_OWNERS");
  });
  it("Nonce > 0 on any chain -> EXPOSED_SPENT", () => {
    const v = classifyEvm([
      { chain: "ethereum", nonce: 1, code: "0x" },
      { chain: "polygon", nonce: 0, code: "0x" },
    ] as any);
    expect(v).toBe("EXPOSED_SPENT");
  });
  it("All zero nonce and no code -> PROTECTED_HASH_ONLY", () => {
    const v = classifyEvm([
      { chain: "ethereum", nonce: 0, code: "0x" },
      { chain: "polygon", nonce: 0, code: "0x" },
    ] as any);
    expect(v).toBe("PROTECTED_HASH_ONLY");
  });
});

