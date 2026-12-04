const LEGACY_PREFIXES = new Set([
  "about",
  "archives",
  "archive",
  "posts",
  "post",
  "tags",
  "tag",
  "categories",
  "category",
  "page",
  "feed",
  "rss",
  "atom",
  "comments",
]);

/** Old blog URLs from the previous site on xeye.io. */
export function isLegacyBlogPath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  const head = parts[0];
  if (!head) return false;
  const first = head.toLowerCase().replace(/\.xml$/, "");
  if (LEGACY_PREFIXES.has(first)) return true;
  if (/^(19|20)\d{2}$/.test(first)) return true;
  return pathname.toLowerCase() === "/index.xml";
}

export function statusDocument(code: 404 | 410): string {
  const zhTitle = code === 410 ? "原来的博客已经撤下" : "没有这一页";
  const enTitle = code === 410 ? "The old blog is gone" : "This page is not on xeye.io";
  const zhBody =
    code === 410
      ? "xeye.io 以前的博客不再提供。这个站现在发布安全研究，也提供几个读取公开数据的检查。"
      : "这个路径没有页面。";
  const enBody =
    code === 410
      ? "The previous blog on xeye.io is no longer here. The site now publishes security research and a few checks that read public data."
      : "There is no page at this path.";
  return `<!doctype html>
<html lang="zh-CN" data-title-zh="${zhTitle}" data-title-en="${enTitle}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${zhTitle}</title>
  <meta name="robots" content="noindex" />
  <link rel="icon" href="/favicon.ico?v=wordmark-20261204" sizes="any" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=wordmark-20261204" />
  <link rel="stylesheet" href="/styles.css" />
  <script>
    (function () {
      var lang = "zh";
      try { lang = new URL(location.href).searchParams.get("lang") === "en" ? "en" : "zh"; } catch (e) {}
      document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
      document.title = lang === "en" ? ${JSON.stringify(enTitle)} : ${JSON.stringify(zhTitle)};
    })();
  </script>
</head>
<body>
  <main class="status">
    <p class="eyebrow">${code}</p>
    <h1 data-en="${enTitle}">${zhTitle}</h1>
    <p data-en="${enBody}">${zhBody}</p>
    <p class="status-links"><a href="/">回到首页</a><a href="/?lang=en">Home in English</a></p>
  </main>
</body>
</html>`;
}
