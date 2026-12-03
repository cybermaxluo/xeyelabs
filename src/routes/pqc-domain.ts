import type { Env } from "../env.d.ts";
import { isValidPublicHostname } from "../utils/validators";
import { fetchWithTimeout, json } from "../utils/http";

export type DomainCheckInput = { domain: string; lang?: "zh" | "en" };
export type DomainCheckResult = {
  domain: string;
  ctEntriesChecked: number;
  algorithms?: Array<{ source: "ct" | "probe"; alg: string; keyBits?: number }>;
  notes: string[];
  usedProbe: boolean;
};

export async function handleDomainCheck(env: Env, input: DomainCheckInput): Promise<DomainCheckResult> {
  const domain = input.domain.trim();
  if (!isValidPublicHostname(domain)) {
    throw new Error("INVALID_HOSTNAME");
  }
  const en = input.lang === "en";
  const notes: string[] = [];
  let ctEntriesChecked = 0;
  const algorithms: DomainCheckResult["algorithms"] = [];
  // CT search
  try {
    const res = await fetchWithTimeout(
      `https://crt.sh/?q=${encodeURIComponent(domain)}&output=json`,
      { headers: { "user-agent": "pqc-self-check-worker/0.1" } },
      7000
    );
    if (res.ok) {
      const arr = await json<any[]>(res);
      ctEntriesChecked = Array.isArray(arr) ? arr.length : 0;
      // crt.sh json does not include public key algorithm; record limitation
      if (!ctEntriesChecked) {
        notes.push(en ? "crt.sh has no rows for this name." : "crt.sh 没有这条域名。");
      } else {
        notes.push(en ? "crt.sh has rows. The JSON has no public-key algorithm." : "crt.sh 有记录，但 JSON 里没有公钥算法。");
      }
    } else {
      notes.push(en ? `crt.sh failed, HTTP ${res.status}` : `crt.sh 失败，HTTP ${res.status}`);
    }
  } catch {
    notes.push(en ? "crt.sh did not respond." : "crt.sh 没连上。");
  }

  // Optional deep probe
  let usedProbe = false;
  if (env.DEEP_TLS_PROBE_URL) {
    usedProbe = true;
    try {
      const probeUrl = new URL(env.DEEP_TLS_PROBE_URL);
      probeUrl.searchParams.set("domain", domain);
      const r = await fetchWithTimeout(probeUrl.toString(), {}, 6000);
      if (r.ok) {
        const data = await json<{ alg?: string; keyBits?: number }>(r);
        if (data.alg) {
          algorithms?.push({ source: "probe", alg: data.alg, keyBits: data.keyBits });
        } else {
          notes.push(en ? "Probe returned no algorithm." : "探针没返回算法。");
        }
      } else {
        notes.push(en ? `Probe HTTP ${r.status}` : `探针 HTTP ${r.status}`);
      }
    } catch {
      notes.push(en ? "Probe did not respond." : "探针没连上。");
    }
  }

  if (algorithms && algorithms.length === 0) {
    notes.push(
      en
        ? "No PQC algorithm in the result. The cert is probably still RSA or ECC. Key exchange needs DEEP_TLS_PROBE_URL."
        : "没看到 PQC 算法。证书多半还是 RSA 或 ECC。要看密钥交换，得配 DEEP_TLS_PROBE_URL。"
    );
  }

  return { domain, ctEntriesChecked, algorithms, notes, usedProbe };
}

