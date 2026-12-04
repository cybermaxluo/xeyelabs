import type { Env } from "../env.d.ts";
import { fetchWithTimeout, json } from "../utils/http";

export type GitHubInput = { repo: string; lang?: "zh" | "en" }; // owner/repo or URL

function parseRepo(input: string): { owner: string; repo: string } | null {
  const t = input.trim();
  const m = t.match(/^https?:\/\/github\.com\/([^\/]+)\/([^\/#?]+)(?:$|[?#\/])/i);
  if (m) return { owner: m[1]!, repo: m[2]! };
  const m2 = t.match(/^([^\/]+)\/([^\/]+)$/);
  if (m2) return { owner: m2[1]!, repo: m2[2]! };
  return null;
}

type TreeEntry = { path: string; type: "blob" | "tree"; size?: number; sha: string; url: string };

const MANIFEST_FILES = new Set([
  "package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "go.mod",
  "requirements.txt",
  "Pipfile",
  "pyproject.toml",
  "Cargo.toml",
  "pom.xml",
  "build.gradle",
  "Gemfile",
  "composer.json",
  "Makefile",
  "CMakeLists.txt",
]);

const CODE_EXTS = [".go", ".rs", ".py", ".js", ".ts", ".c", ".cc", ".cpp", ".java", ".kt", ".m", ".ruby", ".rb", ".php"];

function isRelevantPath(path: string): boolean {
  const base = path.split("/").pop() || path;
  if (MANIFEST_FILES.has(base)) return true;
  return CODE_EXTS.some((ext) => path.toLowerCase().endsWith(ext));
}

const WEAK_CRYPTO_PATTERNS = [
  /rsa[-_ ]?(1024|2048|4096)/i,
  /ecdsa/i,
  /secp256k1/i,
  /\bp-?256\b/i,
  /ed25519/i,
  /jwt[^\w]?rs256/i,
  /jwt[^\w]?es256/i,
  /\bmd5\b/i,
  /\bsha-?1\b/i,
  /\baes-?128\b/i,
];

const PQC_PATTERNS = [/ml-?kem/i, /ml-?dsa/i, /\bkyber\b/i, /\bdilithium\b/i, /\boqs\b/i];

export type CbomComponent = {
  type: "library" | "application" | "framework";
  name: string;
  version?: string;
  purl?: string;
};

export type Cbom = {
  bomFormat: "CycloneDX";
  specVersion: "1.6";
  version: number;
  metadata: { timestamp: string; tools: { components: CbomComponent[] } };
  components: CbomComponent[];
  properties?: Array<{ name: string; value: string }>;
};

export type RepoScanResult = {
  owner: string;
  repo: string;
  defaultBranch: string;
  filesScanned: number;
  weakFindings: string[];
  pqcFindings: string[];
  readinessScore: number; // 0-100
  checklist: string[];
  cbom: Cbom;
};

async function gh<T>(env: Env, url: string): Promise<T> {
  const headers: HeadersInit = { "user-agent": "xeye-key/0.1", accept: "application/vnd.github+json" };
  if (env.GITHUB_TOKEN) headers["authorization"] = `Bearer ${env.GITHUB_TOKEN}`;
  const res = await fetchWithTimeout(url, { headers }, 8000);
  if (res.status === 403 || res.status === 429) throw new Error("GITHUB_RATE_LIMIT");
  if (!res.ok) throw new Error(`GitHub HTTP ${res.status}`);
  return json<T>(res);
}

async function fetchTextFile(env: Env, owner: string, repo: string, path: string, ref: string): Promise<string | null> {
  const headers: HeadersInit = { "user-agent": "xeye-key/0.1", accept: "application/vnd.github+json" };
  if (env.GITHUB_TOKEN) headers["authorization"] = `Bearer ${env.GITHUB_TOKEN}`;
  const api = `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${encodeURIComponent(ref)}`;
  const res = await fetchWithTimeout(api, { headers }, 8000);
  if (res.status === 403 || res.status === 429) throw new Error("GITHUB_RATE_LIMIT");
  if (!res.ok) return null;
  const data = await json<{ encoding: string; content: string }>(res);
  if (data.encoding === "base64") {
    try {
      const str = decodeURIComponent(escape(atob(data.content)));
      return str;
    } catch {
      const raw = Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0));
      return new TextDecoder().decode(raw);
    }
  }
  return data.content;
}

export async function handleGithubScan(env: Env, input: GitHubInput): Promise<RepoScanResult> {
  const parsed = parseRepo(input.repo);
  if (!parsed) throw new Error("INVALID_REPO");
  const { owner, repo } = parsed;
  const repoInfo = await gh<{ default_branch: string }>(env, `https://api.github.com/repos/${owner}/${repo}`);
  const branch = repoInfo.default_branch;
  const tree = await gh<{ tree: TreeEntry[] }>(env, `https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`);
  // Filter relevant files
  const relevant = tree.tree.filter((e) => e.type === "blob" && isRelevantPath(e.path));
  const budgetFiles = relevant.slice(0, 60);
  let filesScanned = 0;
  const weakFindings: string[] = [];
  const pqcFindings: string[] = [];
  for (const f of budgetFiles) {
    if (f.size && f.size > 250_000) continue; // skip huge files
    let content: string | null = null;
    try {
      content = await fetchTextFile(env, owner, repo, f.path, branch);
    } catch (err) {
      if (String((err as Error)?.message) === "GITHUB_RATE_LIMIT") break;
      continue;
    }
    if (!content) continue;
    filesScanned++;
    for (const re of WEAK_CRYPTO_PATTERNS) {
      if (re.test(content)) weakFindings.push(`${f.path} :: ${re.source}`);
    }
    for (const re of PQC_PATTERNS) {
      if (re.test(content)) pqcFindings.push(`${f.path} :: ${re.source}`);
    }
  }
  // Simple readiness score: 100 - penalties + bonus
  let readinessScore = 50;
  readinessScore -= Math.min(40, weakFindings.length * 2);
  readinessScore += Math.min(40, pqcFindings.length * 4);
  readinessScore = Math.max(0, Math.min(100, readinessScore));

  const en = input.lang === "en";
  const checklist: string[] = [];
  if (weakFindings.some((s) => /sha-?1/i.test(s))) checklist.push(en ? "Replace SHA-1 with SHA-256 or SHA-3." : "SHA-1 换成 SHA-256 或 SHA-3。");
  if (weakFindings.some((s) => /\baes-?128\b/i.test(s))) checklist.push(en ? "Replace AES-128 with AES-256-GCM." : "AES-128 换成 AES-256-GCM。");
  if (weakFindings.some((s) => /rsa[-_ ]?2048/i.test(s))) checklist.push(en ? "RSA-2048: move to 3072/4096, or hybrid ML-KEM." : "RSA-2048 换成 3072/4096，或和 ML-KEM 混用。");
  if (weakFindings.some((s) => /\bed25519\b/i.test(s))) checklist.push(en ? "Add an ML-DSA path next to Ed25519." : "Ed25519 旁边加一条 ML-DSA。");
  if (pqcFindings.length === 0) checklist.push(en ? "No ML-KEM, ML-DSA, Kyber, Dilithium, or OQS in the files read." : "读过的文件里没有 ML-KEM、ML-DSA、Kyber、Dilithium 或 OQS。");
  checklist.push(en ? "For key rotation, see CNSA 2.0 and NIST." : "密钥轮换看 CNSA 2.0 和 NIST。");

  function filenameFromFinding(s: string): string {
    const parts = s.split(" :: ");
    const left = parts.length > 0 ? parts[0]! : s;
    const idx = left.lastIndexOf("/");
    const name = idx >= 0 ? left.slice(idx + 1) : left;
    return name || "component";
  }

  const cbom: Cbom = {
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: { components: [{ type: "application", name: "Quantum Key Risk Check", version: "0.1.0" }] },
    },
    components: [
      ...new Set([...weakFindings, ...pqcFindings].map((s) => filenameFromFinding(s))),
    ].map((name) => ({ type: "library", name })),
    properties: [
      { name: "readinessScore", value: String(readinessScore) },
      { name: "weakFindingsCount", value: String(weakFindings.length) },
      { name: "pqcFindingsCount", value: String(pqcFindings.length) },
    ],
  };

  return { owner, repo, defaultBranch: branch, filesScanned, weakFindings, pqcFindings, readinessScore, checklist, cbom };
}

