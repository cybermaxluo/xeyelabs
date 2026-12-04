import manifest from "./research-manifest.json";

export type ResearchPage = { path: string; zh: string | null; en: string | null };

const pages = new Map<string, ResearchPage>(manifest.pages.map((page) => [page.path, page]));

export function resolveResearch(pathname: string, lang: "zh" | "en"): { file: string; kind: "page" | "file" } | null {
  if (pathname.startsWith("/research/data/") || pathname.startsWith("/research/media/")) {
    return { file: pathname, kind: "file" };
  }
  const page = pages.get(pathname);
  if (!page) return null;
  if (lang === "en" && page.en) return { file: page.en, kind: "page" };
  if (!page.zh) return null;
  return { file: page.zh, kind: "page" };
}
