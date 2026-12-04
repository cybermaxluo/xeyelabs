/**
 * Visual regression for every public page.
 *   E2E_BASE=https://127.0.0.1:43123 node scripts/e2e-visual.mjs
 *
 * Direct-loads every URL at 1440, 1280, 1024, 768, and 375.
 * At each width, opens every shell page in-place from every other shell page
 * through the real click handler, then returns with history.back().
 * Status pages (404/410) are direct-load only: they are not inside the shell.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");

const BASE = (process.env.E2E_BASE || "https://127.0.0.1:43123").replace(/\/$/, "");
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const WIDTHS = (process.env.E2E_WIDTHS || "1440,1280,1024,768,375").split(",").map((item) => Number(item.trim())).filter((item) => item > 0);
const VITALIK = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
const SHOTS = process.env.E2E_SHOTS_DIR || "test-results/visual-shots";
const ARTIFACTS = process.env.E2E_ARTIFACTS_DIR || "test-results";

const TOOLS = ["/", "/key", "/approve", "/poison", "/contract", "/lookup", "/migrate", "/intel"];
const RESEARCH = [
  "/research",
  "/research/investigation",
  "/research/attack-paths",
  "/research/defense-matrix",
  "/research/case-catalogue",
  "/research/methodology",
  "/research/architecture",
  "/research/architecture/01-identity-and-account-access",
  "/research/architecture/02-asset-and-market-admission",
  "/research/architecture/03-trading-settlement-and-credit",
  "/research/architecture/04-wallet-and-custody",
  "/research/architecture/05-treasury-and-payment-channels",
  "/research/architecture/06-production-infrastructure-and-data",
  "/research/architecture/07-fraud-compliance-and-security-operations",
];
const STATUS = ["/not-a-page", "/posts/hello"];

function withLang(path, lang) {
  if (lang !== "en") return path;
  return path.includes("?") ? `${path}&lang=en` : `${path}?lang=en`;
}

const SHELL = [...TOOLS.flatMap((path) => [path, withLang(path, "en")]), ...RESEARCH.flatMap((path) => [path, withLang(path, "en")])];
const PAGES = [...SHELL, ...STATUS.flatMap((path) => [path, withLang(path, "en")])];

function toolOf(pathname) {
  if (pathname === "/") return "home";
  if (pathname === "/key") return "key";
  if (pathname === "/approve" || pathname === "/poison" || pathname === "/contract" || pathname === "/lookup" || pathname === "/migrate" || pathname === "/intel") return pathname.slice(1);
  if (pathname === "/research" || pathname.startsWith("/research/")) return "research";
  return "";
}

function carried(fromHref, toHref) {
  const from = new URL(fromHref, BASE);
  const next = new URL(toHref, BASE);
  const tool = toolOf(next.pathname);
  if (from.searchParams.get("lang") === "en" && !next.searchParams.has("lang") && tool) next.searchParams.set("lang", "en");
  if ((tool === "approve" || tool === "poison" || tool === "contract" || tool === "lookup") && !next.searchParams.get("chain")) {
    next.searchParams.set("chain", "ethereum");
  }
  return next.pathname + next.search;
}

function slug(path) {
  return path.replace(/^\//, "").replace(/[/?=&]/g, "-") || "home";
}

mkdirSync(SHOTS, { recursive: true });
mkdirSync(ARTIFACTS, { recursive: true });

const failures = [];

function note(kind, width, path, detail) {
  failures.push({ kind, width, path, detail });
  console.error(`FAIL ${kind} ${width} ${path} ${detail}`);
  if (failures.length >= 12) throw new Error("stopping after 12 failures");
}

async function audit(page, width) {
  return page.evaluate((width) => {
    const problems = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) problems.push(`page overflow ${doc.scrollWidth - doc.clientWidth}`);
    const shell = document.querySelector("#shell-main");
    const status = document.querySelector("main.status");
    const headers = document.querySelectorAll("header.shell-top").length;
    const rails = document.querySelectorAll("nav.rail").length;
    const langs = document.querySelectorAll("nav.shell-lang").length;
    if (shell) {
      if (headers !== 1) problems.push(`headers ${headers}`);
      if (rails !== 1) problems.push(`rails ${rails}`);
      if (langs !== 1) problems.push(`langs ${langs}`);
      const lang = document.querySelector(".shell-lang");
      const langBox = lang.getBoundingClientRect();
      if (langBox.right > window.innerWidth + 1 || langBox.width < 24) problems.push("lang toggle clipped");
      const form = document.querySelector("#shared-query");
      if (!form || getComputedStyle(form).display === "none") problems.push("shared query hidden");
      if (document.querySelectorAll("#shared-query").length !== 1) problems.push("shared query count");
      const mainBox = shell.getBoundingClientRect();
      const rail = document.querySelector("nav.rail");
      let available = window.innerWidth;
      if (width >= 1024 && rail) {
        const railBox = rail.getBoundingClientRect();
        if (railBox.width > 0 && railBox.width < window.innerWidth * 0.5) available -= railBox.width;
      }
      if (width >= 1024 && mainBox.width < available * 0.6) problems.push(`main ${Math.round(mainBox.width)} / available ${Math.round(available)}`);
      const article = shell.querySelector("article.prose");
      const column = shell.querySelector(".doc");
      if (article && column) {
        const ratio = article.getBoundingClientRect().width / column.getBoundingClientRect().width;
        const floor = article.classList.contains("wide") ? 0.6 : 0.45;
        if (ratio < floor) problems.push(`article ratio ${ratio.toFixed(2)}`);
      }
      const skip = document.querySelector("a.skip");
      if (!skip) problems.push("missing skip");
      else {
        const box = skip.getBoundingClientRect();
        if (box.width > 4 && box.height > 4 && box.top >= 0 && box.bottom > 0) problems.push("skip visible");
      }
    } else if (status) {
      if (headers || rails || langs) problems.push(`status chrome ${headers}/${rails}/${langs}`);
    } else {
      problems.push("no shell or status");
    }
    const wide = [];
    for (const el of document.body.querySelectorAll("*")) {
      const box = el.getBoundingClientRect();
      if (box.width < 8 || box.height < 2) continue;
      let clipped = false;
      let parent = el.parentElement;
      while (parent) {
        const style = getComputedStyle(parent);
        if (style.overflowX === "auto" || style.overflowX === "scroll" || style.overflowX === "hidden") {
          clipped = true;
          break;
        }
        const parentBox = parent.getBoundingClientRect();
        if (box.width > parentBox.width + 2) {
          wide.push(`${el.tagName}.${String(el.className).slice(0, 40)} ${Math.round(box.width)}>${Math.round(parentBox.width)}`);
          break;
        }
        parent = parent.parentElement;
      }
      if (!clipped && box.right > window.innerWidth + 1) {
        wide.push(`${el.tagName}.${String(el.className).slice(0, 40)} past viewport`);
      }
      if (wide.length >= 4) break;
    }
    if (wide.length) problems.push(`wide ${wide.join(" | ")}`);
    return problems;
  }, width);
}

async function openDirect(page, path) {
  const errors = [];
  const onError = (error) => errors.push(String(error));
  page.on("pageerror", onError);
  await page.goto(BASE + path, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForFunction(
    () => {
      if (document.querySelector("main.status")) return true;
      return document.documentElement.dataset.shellReady === location.pathname + location.search;
    },
    { timeout: 15000 }
  );
  page.off("pageerror", onError);
  return errors;
}

async function clientGo(page, href, expected) {
  await page.evaluate((path) => {
    const link = document.createElement("a");
    link.href = path;
    link.textContent = "go";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, href);
  await page.waitForFunction((ready) => document.documentElement.dataset.shellReady === ready, { timeout: 15000 }, expected);
}

let allowImages = true;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  ignoreHTTPSErrors: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--ignore-certificate-errors"],
});

const shots = { 1024: [], 375: [] };

try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => {
    try {
      localStorage.removeItem("lang");
      localStorage.removeItem("theme");
    } catch (error) {
      /* private mode */
    }
  });
  page.setDefaultTimeout(15000);
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (!allowImages && request.resourceType() === "image") request.abort();
    else request.continue();
  });

  for (const width of WIDTHS) {
    await page.setViewport({ width, height: width <= 768 ? 812 : 900, deviceScaleFactor: 1 });
    allowImages = true;
    console.log(`direct ${width} (${PAGES.length})`);
    for (const path of PAGES) {
      const errors = await openDirect(page, path);
      const problems = await audit(page, width);
      if (errors.length) problems.push(`pageerror ${errors.join(" | ").slice(0, 180)}`);
      if (problems.length) note("direct", width, path, problems.join("; "));
      if (width === 1024 || width === 375) {
        const file = `${SHOTS}/${width}-${slug(path)}.png`;
        await page.screenshot({ path: file });
        shots[width].push({ path, file });
      }
    }

    if (width === 1024 || width === 375) {
      await openDirect(page, "/");
      await page.focus("a.skip");
      const shown = await page.evaluate(() => {
        const box = document.querySelector("a.skip").getBoundingClientRect();
        return box.width > 20 && box.top >= 0 && box.top < 100;
      });
      if (!shown) note("focus", width, "/", "skip link did not appear on focus");
      await openDirect(page, "/key");
      const before = await page.evaluate(() => getComputedStyle(document.querySelector("h1")).color);
      await page.click("#theme-toggle");
      const after = await page.evaluate(() => ({
        color: getComputedStyle(document.querySelector("h1")).color,
        theme: document.documentElement.dataset.theme,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      if (before === after.color || after.theme !== "light" || after.overflow > 1) {
        note("theme", width, "/key", JSON.stringify({ before, after }));
      }
    }

    console.log(`inplace ${width}`);
    allowImages = false;
    for (const origin of SHELL) {
      console.log(`from ${width} ${origin}`);
      await openDirect(page, origin);
      const originReady = new URL(page.url()).pathname + new URL(page.url()).search;
      for (const target of SHELL) {
        if (target === origin) continue;
        const from = page.url();
        const expected = carried(from, target);
        if (expected === originReady) continue;
        try {
          await clientGo(page, target, expected);
          const problems = await audit(page, width);
          if (problems.length) note("nav", width, `${origin} -> ${target}`, problems.join("; "));
          await page.evaluate(() => history.back());
          await page.waitForFunction((ready) => document.documentElement.dataset.shellReady === ready, { timeout: 15000 }, originReady);
        } catch (error) {
          note("nav", width, `${origin} -> ${target}`, error instanceof Error ? error.message : String(error));
          await openDirect(page, origin);
        }
      }
    }
  }
} finally {
  await browser.close();
}

function contact(width) {
  const result = spawnSync(
    "python3",
    [
      "-c",
      `
import sys
from PIL import Image, ImageDraw
width = int(sys.argv[1])
rows = [line.split("\\t", 1) for line in sys.stdin.read().splitlines() if line.strip()]
thumb_w = 220
label_h = 28
thumbs = []
for path, file in rows:
    image = Image.open(file).convert("RGB")
    height = max(1, round(image.height * thumb_w / image.width))
    image = image.resize((thumb_w, height))
    thumbs.append((path, image))
cols = 6 if width < 500 else 8
rows_n = (len(thumbs) + cols - 1) // cols
cell_h = max(image.height for _, image in thumbs) + label_h
sheet = Image.new("RGB", (cols * thumb_w, rows_n * cell_h), (7, 10, 9))
draw = ImageDraw.Draw(sheet)
for index, (path, image) in enumerate(thumbs):
    x = (index % cols) * thumb_w
    y = (index // cols) * cell_h
    sheet.paste(image, (x, y + label_h))
    draw.text((x + 4, y + 6), path[:42], fill=(233, 255, 232))
sheet.save(sys.argv[2])
print(sys.argv[2], sheet.size)
`,
      String(width),
      `${ARTIFACTS}/visual-contact-${width}.png`,
    ],
    { input: shots[width].map((shot) => `${shot.path}\t${shot.file}`).join("\n"), encoding: "utf8" }
  );
  if (result.status !== 0) {
    console.error(result.stderr);
    note("sheet", width, "/", result.stderr || "contact sheet failed");
  } else {
    console.log(result.stdout.trim());
  }
}

if (shots[1024].length) contact(1024);
if (shots[375].length) contact(375);
for (const name of ["1024-research.png", "1024-research-attack-paths.png"]) {
  const source = shots[1024].find((shot) => `${1024}-${slug(shot.path)}.png` === name || shot.file.endsWith(name));
  if (!source) continue;
  const target = name.includes("attack") ? `${ARTIFACTS}/research-attack-paths-1024.png` : `${ARTIFACTS}/research-1024.png`;
  spawnSync("cp", [source.file, target]);
}

async function scan(kind) {
  const res = await fetch(`${BASE}/${kind}/api/check`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address: VITALIK, chain: "ethereum" }),
  });
  const data = await res.json();
  return { status: res.status, chains: data.chains || [], error: data.error || "" };
}

const report = { failures, scans: {} };
if (!failures.length) {
  for (const kind of ["approve", "poison"]) {
    report.scans[kind] = await scan(kind);
    for (const chain of report.scans[kind].chains) {
      const count = kind === "approve" ? (chain.approvals || []).length : chain.transfersSeen;
      console.log(`${kind}\t${chain.chain}\t${chain.error || "ok"}\t${count}\t${kind === "poison" ? (chain.findings || []).length : ""}`);
    }
  }
  const want = new Set(["ethereum", "polygon", "arbitrum"]);
  for (const kind of ["approve", "poison"]) {
    for (const chain of report.scans[kind].chains) {
      if (chain.chain === "bsc" && chain.error !== "NO_INDEX") note("data", 0, kind, `bsc ${chain.error}`);
      if (!want.has(chain.chain)) continue;
      const count = kind === "approve" ? (chain.approvals || []).length : chain.transfersSeen;
      if (!(count > 0)) note("data", 0, `${kind}/${chain.chain}`, chain.error || "empty");
    }
  }
}

writeFileSync("/tmp/visual-report.json", JSON.stringify(report, null, 2));
console.log(`${failures.length} visual/data failures`);
if (failures.length) process.exit(1);
