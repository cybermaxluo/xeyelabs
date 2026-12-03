const PUBLIC_TLDS_BLOCKLIST = [
  "local",
  "localhost",
  "internal",
  "intranet",
  "home",
  "lan",
  "localdomain",
  "test",
  "example",
  "invalid",
];

const ipV4Regex =
  /^(?:25[0-5]|2[0-4]\\d|[0-1]?\\d?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|[0-1]?\\d?\\d)){3}$/;
const ipV6Regex = /^(?:[A-F0-9]{1,4}:){7}[A-F0-9]{1,4}$/i;
const hostnameRegex = /^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*\\.[A-Za-z]{2,}$/;

export function isValidPublicHostname(input: string): boolean {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return false;
  if (ipV4Regex.test(trimmed) || ipV6Regex.test(trimmed)) return false;
  if (!hostnameRegex.test(trimmed)) return false;
  const tld = trimmed.split(".").pop() || "";
  if (PUBLIC_TLDS_BLOCKLIST.includes(tld)) return false;
  if (trimmed.includes("..")) return false;
  // no single-label hostnames
  if (!trimmed.includes(".")) return false;
  // disallow obvious local names
  if (/(^|\\.)localhost$/.test(trimmed)) return false;
  return true;
}

export function isLikelyBitcoinMainnet(addr: string): boolean {
  return /^(1|3|bc1q|bc1p)[a-z0-9]{20,}$/i.test(addr);
}

export function isLikelyEvmAddress(addr: string): boolean {
  return /^0x[a-f0-9]{40}$/i.test(addr);
}

export function isLikelySolanaAddress(addr: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr);
}

export function normalizeAddressesInput(text: string): string[] {
  const lines = text
    .split(/\\r?\\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const unique: string[] = [];
  for (const l of lines) {
    if (!unique.includes(l)) unique.push(l);
  }
  return unique.slice(0, 25);
}

