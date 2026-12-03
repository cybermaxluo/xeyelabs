import { describe, it, expect } from "vitest";
import { isValidPublicHostname, normalizeAddressesInput, isLikelyBitcoinMainnet, isLikelyEvmAddress, isLikelySolanaAddress } from "../src/utils/validators";

describe("Hostname SSRF validation", () => {
  it("rejects IPs", () => {
    expect(isValidPublicHostname("127.0.0.1")).toBe(false);
    expect(isValidPublicHostname("::1")).toBe(false);
  });
  it("rejects localhost and single-label", () => {
    expect(isValidPublicHostname("localhost")).toBe(false);
    expect(isValidPublicHostname("intranet")).toBe(false);
  });
  it("accepts public domain", () => {
    expect(isValidPublicHostname("example.com")).toBe(true);
    expect(isValidPublicHostname("sub.example.org")).toBe(true);
  });
});

describe("Address parsing", () => {
  it("normalizes and caps at 25", () => {
    const arr = normalizeAddressesInput("a\nb\nb\n" + Array.from({ length: 30 }, (_, i) => "x" + i).join("\n"));
    expect(arr[0]).toBe("a");
    expect(arr.length).toBe(25);
  });
  it("chain heuristics", () => {
    expect(isLikelyBitcoinMainnet("bc1qxyzxyzxyzxyzxyzxyzxyzxyzxyzxyz")).toBe(true);
    expect(isLikelyEvmAddress("0x" + "a".repeat(40))).toBe(true);
    expect(isLikelySolanaAddress("So11111111111111111111111111111111111111112")).toBe(true);
  });
});

