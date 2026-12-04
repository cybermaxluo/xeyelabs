(function () {
  const SCAN = { approve: 1, poison: 1, contract: 1 };
  const CARRY = { key: 1, approve: 1, poison: 1, contract: 1, lookup: 1, migrate: 1 };

  function toolOf(pathname) {
    if (pathname === "/") return "home";
    if (pathname === "/key") return "key";
    if (pathname === "/approve" || pathname === "/poison" || pathname === "/contract" || pathname === "/lookup" || pathname === "/migrate") return pathname.slice(1);
    if (pathname === "/intel" || pathname.startsWith("/intel/")) return "intel";
    if (pathname === "/research" || pathname.startsWith("/research/")) return "research";
    return "";
  }

  function shellPath(pathname) {
    if (pathname.startsWith("/research/data") || pathname.startsWith("/research/media")) return false;
    return Boolean(toolOf(pathname));
  }

  function addrNow() {
    const shared = document.querySelector("#shared-addr");
    const typed = shared && shared.value.trim();
    if (typed) return typed;
    const key = document.querySelector("#addr-input");
    if (!key || !key.value.trim()) return "";
    return key.value.trim().split(/[\s,;]+/).filter(Boolean)[0] || "";
  }

  function chainNow() {
    const sel = document.querySelector('#shared-query select[name="chain"]');
    return sel ? sel.value : "ethereum";
  }

  function withCarry(url, langLink) {
    const next = new URL(url, location.origin);
    const tool = toolOf(next.pathname);
    const lang = new URL(location.href).searchParams.get("lang");
    if (langLink === "zh") next.searchParams.delete("lang");
    else if (langLink === "en") next.searchParams.set("lang", "en");
    else if (lang === "en" && !next.searchParams.has("lang") && tool) next.searchParams.set("lang", "en");
    if (CARRY[tool]) {
      const addr = addrNow();
      if (addr && !next.searchParams.get("addr") && !next.searchParams.get("address")) next.searchParams.set("addr", addr);
      if (SCAN[tool] || tool === "lookup") {
        if (!next.searchParams.get("chain")) next.searchParams.set("chain", chainNow());
      }
    }
    return next;
  }

  function markRail() {
    const path = location.pathname;
    document.querySelectorAll(".rail a[data-nav]").forEach((link) => {
      const id = link.dataset.nav;
      const on = id === "research" ? path.startsWith("/research") : path === `/${id}`;
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const en = new URL(location.href).searchParams.get("lang") === "en";
    const zhLink = document.querySelector("[data-lang-link=zh]");
    const enLink = document.querySelector("[data-lang-link=en]");
    const bare = new URL(location.href);
    bare.searchParams.delete("lang");
    const withEn = new URL(location.href);
    withEn.searchParams.set("lang", "en");
    if (zhLink) {
      zhLink.href = bare.pathname + bare.search + bare.hash;
      if (!en) zhLink.setAttribute("aria-current", "page");
      else zhLink.removeAttribute("aria-current");
    }
    if (enLink) {
      enLink.href = withEn.pathname + withEn.search + withEn.hash;
      if (en) enLink.setAttribute("aria-current", "page");
      else enLink.removeAttribute("aria-current");
    }
    const form = document.querySelector("#shared-query");
    if (form) form.action = path;
    document.documentElement.lang = en ? "en" : "zh-CN";
  }

  function syncHead(doc) {
    document.title = doc.title;
    ["description", "robots"].forEach((name) => {
      const next = doc.head.querySelector(`meta[name="${name}"]`);
      let cur = document.head.querySelector(`meta[name="${name}"]`);
      if (next) {
        if (!cur) {
          cur = document.createElement("meta");
          cur.setAttribute("name", name);
          document.head.appendChild(cur);
        }
        cur.setAttribute("content", next.getAttribute("content") || "");
      } else if (cur && name === "robots") cur.remove();
    });
    ["og:title", "og:description", "og:url"].forEach((prop) => {
      const next = doc.head.querySelector(`meta[property="${prop}"]`);
      const cur = document.head.querySelector(`meta[property="${prop}"]`);
      if (next && cur) cur.setAttribute("content", next.getAttribute("content") || "");
    });
    const canon = doc.head.querySelector('link[rel="canonical"]');
    const curCanon = document.head.querySelector('link[rel="canonical"]');
    if (canon && curCanon) curCanon.href = canon.href;
    document.querySelectorAll('script[type="application/ld+json"]').forEach((node) => node.remove());
    doc.querySelectorAll('script[type="application/ld+json"]').forEach((node) => {
      const copy = document.createElement("script");
      copy.type = "application/ld+json";
      copy.textContent = node.textContent;
      document.head.appendChild(copy);
    });
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((node) => node.remove());
    doc.querySelectorAll('link[rel="alternate"][hreflang]').forEach((node) => document.head.appendChild(node.cloneNode(true)));
    ["titleZh", "titleEn", "descZh", "descEn"].forEach((key) => {
      const value = doc.documentElement.dataset[key];
      if (value) document.documentElement.dataset[key] = value;
      else delete document.documentElement.dataset[key];
    });
  }

  function ensureStyle(href) {
    const existing = [...document.querySelectorAll("link[rel='stylesheet']")].find((link) => (link.getAttribute("href") || "") === href);
    if (existing && (existing.sheet || existing.disabled)) return Promise.resolve();
    return new Promise((resolve) => {
      const link = existing || document.createElement("link");
      const done = () => resolve();
      link.addEventListener("load", done, { once: true });
      link.addEventListener("error", done, { once: true });
      if (!existing) {
        link.rel = "stylesheet";
        link.href = href;
        document.head.appendChild(link);
      }
    });
  }

  function applyStyles(tool) {
    const want = {
      home: tool === "home",
      tools: tool === "approve" || tool === "poison" || tool === "contract" || tool === "lookup" || tool === "migrate" || tool === "intel" || tool === "research",
      research: tool === "research",
      key: tool === "key",
    };
    document.querySelectorAll("link[rel='stylesheet']").forEach((link) => {
      const href = link.getAttribute("href") || "";
      if (href.includes("/shell.css")) link.disabled = false;
      else if (href.includes("/key/styles.css")) link.disabled = !want.key;
      else if (href.includes("/research.css")) link.disabled = !want.research;
      else if (href.includes("/tools.css")) link.disabled = !want.tools;
      else if (href.includes("/styles.css")) link.disabled = !want.home;
    });
  }

  async function boot(swapped) {
    markRail();
    const tool = document.body.dataset.tool;
    const styles = [];
    if (tool === "home") styles.push(ensureStyle("/styles.css"));
    if (tool === "research") {
      styles.push(ensureStyle("/tools.css"));
      styles.push(ensureStyle("/research.css"));
    }
    if (tool === "approve" || tool === "poison" || tool === "contract" || tool === "lookup" || tool === "migrate" || tool === "intel") styles.push(ensureStyle("/tools.css"));
    if (tool === "key") styles.push(ensureStyle("/key/styles.css?v=mark14"));
    await Promise.all(styles);
    if (tool === "key") {
      if (swapped || !window.__xeyeKeySeen) {
        await import(`/key/app.js?swap=${Date.now()}`);
      }
    }
    if (SCAN[tool]) {
      await ensureStyle("/tools.css");
      if (!window.xeyeBootScan) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "/tools/app.js";
          script.onload = resolve;
          script.onerror = reject;
          document.body.appendChild(script);
        });
      }
      window.xeyeBootScan?.();
    }
    applyStyles(tool);
    document.documentElement.dataset.shellReady = location.pathname + location.search;
  }

  async function load(url, push) {
    const res = await fetch(url, { headers: { accept: "text/html" } });
    const finalUrl = new URL(res.url);
    if (!shellPath(finalUrl.pathname)) {
      location.href = finalUrl.toString();
      return;
    }
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const next = doc.querySelector("#shell-main");
    const cur = document.querySelector("#shell-main");
    if (!next || !cur) {
      location.href = finalUrl.toString();
      return;
    }
    document.documentElement.dataset.shellReady = "";
    cur.replaceWith(document.importNode(next, true));
    document.body.dataset.tool = doc.body.dataset.tool || toolOf(finalUrl.pathname);
    syncHead(doc);
    if (push) history.pushState({}, "", finalUrl.pathname + finalUrl.search + finalUrl.hash);
    window.scrollTo(0, 0);
    if (finalUrl.hash) {
      const target = document.querySelector(finalUrl.hash);
      if (target) target.scrollIntoView();
    }
    await boot(true);
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a");
    if (!link || link.target || link.origin !== location.origin) return;
    if (link.classList.contains("skip")) {
      const main = document.getElementById("shell-main");
      if (main) {
        event.preventDefault();
        main.tabIndex = -1;
        main.focus();
        main.scrollIntoView();
      }
      return;
    }
    if (!shellPath(link.pathname)) return;
    event.preventDefault();
    if (link.dataset.langLink === "zh" || link.dataset.langLink === "en") {
      try { localStorage.setItem("lang", link.dataset.langLink); } catch { /* ignore quota */ }
    }
    const url = withCarry(link.href, link.dataset.langLink);
    if (url.pathname === location.pathname && url.search === location.search && url.hash) {
      history.pushState({}, "", url.pathname + url.search + url.hash);
      const target = document.querySelector(url.hash);
      if (target) target.scrollIntoView();
      return;
    }
    load(url, true);
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id !== "shared-query" && !form.classList.contains("lookup")) return;
    event.preventDefault();
    const data = new FormData(form);
    const addr = String(data.get("addr") || data.get("address") || "").trim();
    const chain = String(data.get("chain") || chainNow() || "ethereum");
    const shared = document.querySelector("#shared-addr");
    if (shared && addr) shared.value = addr;
    const tool = document.body.dataset.tool;
    if (form.id === "shared-query" && SCAN[tool]) {
      const url = new URL(location.href);
      if (addr) url.searchParams.set("addr", addr);
      url.searchParams.set("chain", chain);
      history.replaceState({}, "", url.pathname + url.search);
      window.xeyeRunScan?.(addr, chain);
      return;
    }
    const url = new URL("/lookup", location.origin);
    if (addr) url.searchParams.set("addr", addr);
    if (chain) url.searchParams.set("chain", chain);
    if (new URL(location.href).searchParams.get("lang") === "en" || data.get("lang") === "en") url.searchParams.set("lang", "en");
    load(url, true);
  });

  window.addEventListener("popstate", () => load(location.href, false));
  document.addEventListener("DOMContentLoaded", () => boot(false));
})();
