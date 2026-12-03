import { describe, it, expect } from "vitest";
import type { Cbom } from "../src/routes/pqc-github";

describe("CycloneDX 1.6 CBOM shape", () => {
  it("valid minimal fields", () => {
    const bom: Cbom = {
      bomFormat: "CycloneDX",
      specVersion: "1.6",
      version: 1,
      metadata: { timestamp: new Date().toISOString(), tools: { components: [{ type: "application", name: "x" }] } },
      components: [{ type: "library", name: "y" }],
    };
    expect(bom.bomFormat).toBe("CycloneDX");
    expect(bom.specVersion).toBe("1.6");
    expect(typeof bom.version).toBe("number");
    expect(Array.isArray(bom.components)).toBe(true);
  });
});

