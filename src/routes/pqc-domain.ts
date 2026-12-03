import type { Env } from "../env.d.ts";
import { isValidPublicHostname } from "../utils/validators";
import { fetchWithTimeout, json } from "../utils/http";

export type DomainCheckInput = { domain: string };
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
        notes.push("CT: 未发现匹配条目 / No matching entries found");
      } else {
        notes.push("CT: 已查询到条目，但 JSON 无公钥算法字段 / Found entries; JSON lacks SPKI algorithm");
      }
    } else {
      notes.push(`CT: 查询失败 ${res.status}`);
    }
  } catch {
    notes.push("CT: 请求异常 / CT request failed");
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
          notes.push("Probe: 无算法返回 / No algorithm returned");
        }
      } else {
        notes.push(`Probe: HTTP ${r.status}`);
      }
    } catch {
      notes.push("Probe: 请求异常 / probe request failed");
    }
  }

  if (algorithms && algorithms.length === 0) {
    notes.push("未直接检测到 PQC；大概率仍为 RSA/ECC 传统算法（需要深度探针确认）");
  }

  return { domain, ctEntriesChecked, algorithms, notes, usedProbe };
}

