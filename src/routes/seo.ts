export const INDEXNOW_KEY = "2d16192c88680aface1dd0909a431318";

export const SEO_CONTENT_TYPES: Record<string, string> = {
  "/robots.txt": "text/plain; charset=utf-8",
  "/sitemap.xml": "application/xml; charset=utf-8",
  "/llms.txt": "text/markdown; charset=utf-8",
  "/llms-full.txt": "text/markdown; charset=utf-8",
  "/key/llms.txt": "text/markdown; charset=utf-8",
  "/key/llms-full.txt": "text/markdown; charset=utf-8",
};

export async function seoAssetResponse(
  request: Request,
  fetchAsset: (input: Request) => Promise<Response>,
  pathname: string
): Promise<Response> {
  const type = SEO_CONTENT_TYPES[pathname];
  const url = new URL(request.url);
  url.pathname = pathname;
  const asset = await fetchAsset(new Request(url.toString(), { method: "GET" }));
  const headers = new Headers();
  if (type) headers.set("content-type", type);
  headers.set("x-robots-tag", "all");
  return new Response(asset.body, { status: asset.status, headers });
}
