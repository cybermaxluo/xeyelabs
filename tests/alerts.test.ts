import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import { upsertFeed, type AlertItem, type AlertKv } from "../src/alerts";

const root = fileURLToPath(new URL("..", import.meta.url));
const home = readFileSync(resolve(root, "public/index.html"), "utf8");
const sitemap = readFileSync(resolve(root, "public/sitemap.xml"), "utf8");

function memoryKv(): AlertKv {
  const store = new Map<string, string>();
  return {
    get: async (key) => store.get(key) ?? null,
    put: async (key, value) => {
      store.set(key, value);
    },
  };
}

function item(id: string, date: string, extra: Partial<AlertItem> = {}): AlertItem {
  return {
    id,
    date,
    title_zh: `标题 ${id}`,
    title_en: `Title ${id}`,
    source_handle: "xeye",
    url: `https://x.com/xeye/status/${id.replace(/\D/g, "") || "1"}`,
    severity: "info",
    what_zh: "有人在仿冒授权页面。",
    what_en: "A fake approval page is circulating.",
    who_zh: "会在浏览器里点授权的人。",
    who_en: "People who approve tokens in the browser.",
    action_zh: ["先打开 /approve 看还有哪些额度。"],
    action_en: ["Open /approve and read the remaining allowances."],
    affected: ["Ethereum", "MetaMask"],
    sources: [`https://x.com/xeye/status/${id.replace(/\D/g, "") || "1"}`],
    ...extra,
  };
}

function env(kv: AlertKv, token = "test-token") {
  return {
    ALERTS: kv,
    ALERTS_ADMIN_TOKEN: token,
    ASSETS: {
      fetch: async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path === "/index.html") return new Response(home, { status: 200 });
        if (path === "/sitemap.xml") return new Response(sitemap, { status: 200 });
        return new Response("missing", { status: 404 });
      },
    },
  };
}

async function post(kv: AlertKv, body: unknown, token = "test-token") {
  return app.request(
    "http://127.0.0.1/api/admin/alerts",
    {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    env(kv)
  );
}

describe("wallet security intel", () => {
  it("rejects missing auth, a bad token, and a non-X url", async () => {
    const kv = memoryKv();
    const open = await app.request("http://127.0.0.1/api/admin/alerts", { method: "POST", body: "{}" }, env(kv));
    expect(open.status).toBe(401);
    const wrong = await post(kv, { items: [item("a", "2026-12-04")] }, "other-token");
    expect(wrong.status).toBe(401);
    const blocked = await post(kv, { items: [item("a", "2026-12-04", { url: "https://example.com/post" })] });
    expect(blocked.status).toBe(400);
    expect(((await blocked.json()) as { field: string }).field).toBe("items.0.url");
    const javascript = await post(kv, { items: [item("a", "2026-12-04", { sources: ["javascript:alert(1)"] })] });
    expect(javascript.status).toBe(400);
    const extra = await post(kv, { items: [item("a", "2026-12-04")], note: "nope" });
    expect(extra.status).toBe(400);
    const empty = await app.request("http://127.0.0.1/api/alerts");
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual({ updated_at: null, items: [] });
  });

  it("upserts by id, keeps history, deletes, and renders the pages", async () => {
    const kv = memoryKv();
    const first = await post(kv, {
      items: [item("note-a", "2026-12-01", { title_zh: "<b>钓鱼页面</b>", severity: "high" })],
    });
    expect(first.status).toBe(200);
    expect(((await first.json()) as { count: number }).count).toBe(1);
    const second = await post(kv, {
      items: [item("note-a", "2026-12-03", { title_zh: "钓鱼页面更新", severity: "high", sources: ["https://slowmist.com/note"] })],
    });
    expect(((await second.json()) as { count: number }).count).toBe(1);
    const added = await post(kv, { items: [item("note-b", "2026-12-02", { severity: "medium", affected: ["Solana"] })] });
    expect(((await added.json()) as { count: number }).count).toBe(2);

    const listed = await app.request("http://127.0.0.1/api/alerts", {}, env(kv));
    const payload = (await listed.json()) as { items: AlertItem[] };
    expect(payload.items.map((entry: AlertItem) => entry.id)).toEqual(["note-a", "note-b"]);
    const head = payload.items[0];
    expect(head?.title_zh).toBe("钓鱼页面更新");
    expect(head?.title_zh.includes("<")).toBe(false);
    expect(head?.action_zh).toEqual(["先打开 /approve 看还有哪些额度。"]);
    expect(listed.headers.get("cache-control")).toContain("max-age=300");

    const page = await app.request("http://127.0.0.1/intel", {}, env(kv));
    const html = await page.text();
    expect(page.status).toBe(200);
    expect(html).toContain("钱包安全情报");
    expect(html).toContain("钓鱼页面更新");
    expect(html).toContain("发生了什么");
    expect(html).toContain("谁会受影响");
    expect(html).toContain("你该怎么做");
    expect(html).toContain('href="/approve"');
    expect(html).toContain('rel="nofollow noopener noreferrer"');
    expect(html).toContain("slowmist.com/note");
    expect(html.indexOf("note-a")).toBeLessThan(html.indexOf("note-b"));

    const high = await app.request("http://127.0.0.1/intel?severity=high", {}, env(kv));
    const highHtml = await high.text();
    const highList = highHtml.slice(highHtml.indexOf('class="intel-list"'), highHtml.indexOf("</main>"));
    expect(highList).toContain("钓鱼页面更新");
    expect(highList).not.toContain("标题 note-b");
    const chain = await app.request("http://127.0.0.1/intel?chain=solana", {}, env(kv));
    expect(await chain.text()).toContain("note-b");

    const article = await app.request("http://127.0.0.1/intel/note-a?lang=en", {}, env(kv));
    const articleHtml = await article.text();
    expect(articleHtml).toContain('"@type":"Article"');
    expect(articleHtml).toContain("Title note-a");
    expect(articleHtml).toContain('rel="canonical" href="https://xeye.io/intel/note-a?lang=en"');
    expect(articleHtml).toContain('property="og:title"');

    const map = await app.request("http://127.0.0.1/sitemap.xml", {}, env(kv));
    const xml = await map.text();
    expect(xml).toContain("https://xeye.io/intel/note-a");
    expect(xml).toContain("https://xeye.io/intel/note-b?lang=en");

    const homeRes = await app.request("http://127.0.0.1/", {}, env(kv));
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain("钓鱼页面更新");
    expect(homeHtml).toContain('class="intel-board-list"');
    expect(homeHtml).toContain('class="chain-tag">Ethereum');
    expect(homeHtml).toContain('data-id="note-a"');
    expect(homeHtml).not.toContain("alert-ticker");
    expect(homeHtml).toContain('href="/intel/note-a"');
    const approve = await app.request("http://127.0.0.1/approve", {}, env(kv));
    const approveHtml = await approve.text();
    expect(approveHtml).toContain('id="intel-board"');
    expect(approveHtml).toContain("钓鱼页面更新");
    const intel = await app.request("http://127.0.0.1/intel", {}, env(kv));
    expect(await intel.text()).toContain('data-tool="intel"');

    const removed = await app.request("http://127.0.0.1/api/admin/alerts/note-b", { method: "DELETE", headers: { authorization: "Bearer test-token" } }, env(kv));
    expect(removed.status).toBe(200);
    expect(((await removed.json()) as { count: number }).count).toBe(1);
    const missing = await app.request("http://127.0.0.1/api/admin/alerts/note-b", { method: "DELETE", headers: { authorization: "Bearer test-token" } }, env(kv));
    expect(missing.status).toBe(404);
    const gone = await app.request("http://127.0.0.1/intel/note-b", {}, env(kv));
    expect(gone.status).toBe(404);

    const bare = await app.request("http://127.0.0.1/intel", {}, { ...env(memoryKv()), ALERTS: memoryKv() });
    expect(await bare.text()).toContain("目前没有新的钱包安全情报。");
    const quiet = await app.request("http://127.0.0.1/", {}, env(memoryKv()));
    const quietHtml = await quiet.text();
    expect(quietHtml).toContain("目前没有新的钱包安全情报。");
    expect(quietHtml).toContain('id="intel-strip" class="intel-strip" hidden');
    expect(quietHtml).not.toContain("intel-board-list");
    expect(quietHtml).not.toContain("alert-ticker");
  });

  it("keeps six notes on the board and uses the newest high-severity item on the strip", async () => {
    const kv = memoryKv();
    await post(kv, {
      items: [
        item("new-info", "2026-12-04", { severity: "info", title_zh: "新的提示", affected: ["MetaMask"] }),
        item("old-high", "2026-12-01", { severity: "high", title_zh: "较早的高危", affected: ["Ethereum"] }),
      ],
    });
    const homeRes = await app.request("http://127.0.0.1/", {}, env(kv));
    const html = await homeRes.text();
    expect(html).toContain('data-id="old-high"');
    expect(html).toContain('class="chain-tag">Ethereum');
    expect(html).not.toContain('class="chain-tag">MetaMask');
    const list = html.slice(html.indexOf('class="intel-board-list"'), html.indexOf("</ol>", html.indexOf('class="intel-board-list"')));
    expect(list.indexOf("新的提示")).toBeLessThan(list.indexOf("较早的高危"));
    const css = readFileSync(resolve(root, "public/shell.css"), "utf8");
    expect(css).toContain("grid-template-columns: 220px minmax(0, 1fr) 300px");
    expect(css).toContain('body:not([data-tool="intel"]) .intel-board { display: block; }');
    expect(css).toContain(".intel-strip:not([hidden]) { display: flex; }");
  });

  it("keeps at most 200 notes, returns 12 from the API, and renders 6 on the board", async () => {
    const kv = memoryKv();
    const many = Array.from({ length: 201 }, (_, index) => item(`n${String(index).padStart(3, "0")}`, `2026-01-${String((index % 28) + 1).padStart(2, "0")}T00:00:${String(index % 60).padStart(2, "0")}Z`));
    const feed = await upsertFeed(kv, many);
    expect(feed.items).toHaveLength(200);
    const listed = await app.request("http://127.0.0.1/api/alerts", {}, env(kv));
    const payload = (await listed.json()) as { items: AlertItem[] };
    expect(payload.items).toHaveLength(12);
    const newest = payload.items[0];
    const oldestShown = payload.items[11];
    expect(Boolean(newest && oldestShown && newest.date >= oldestShown.date)).toBe(true);
    const boardPage = await app.request("http://127.0.0.1/approve", {}, env(kv));
    const boardHtml = await boardPage.text();
    const list = boardHtml.slice(boardHtml.indexOf('class="intel-board-list"'), boardHtml.indexOf("</ol>"));
    expect(list.match(/<li>/g)?.length).toBe(6);
  });
});
