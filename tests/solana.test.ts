import { describe, it, expect } from "vitest";
import { classifySolanaAddress } from "../src/classifiers/solana";

describe("Solana classification", () => {
  it("Always exposed by design", () => {
    expect(classifySolanaAddress("So11111111111111111111111111111111111111112").verdict).toBe("EXPOSED_BY_DESIGN");
  });
});

