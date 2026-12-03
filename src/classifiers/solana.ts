export type SolVerdict = "EXPOSED_BY_DESIGN";

export function classifySolanaAddress(_addr: string): { verdict: SolVerdict } {
  // Ed25519 public key form; address is the public key itself
  return { verdict: "EXPOSED_BY_DESIGN" };
}

