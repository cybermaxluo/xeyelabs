import { shellClose, shellOpen } from "../../scripts/shell-chrome.mjs";
import { isLikelyBitcoinMainnet, isLikelyEvmAddress, isLikelySolanaAddress } from "../utils/validators";

type Lang = "zh" | "en";

const PAGE = "https://xeye.io/migrate";
const WALLETS = [
  ["OneKey", "https://onekey.so/r/AJRSF2"],
  ["ELLIPAL", "https://www.ellipal.com/?rfsn=9442876.e21210"],
  ["Keystone", "https://keyst.one/?rfsn=9442838.a0eed0&utm_source=refersion&utm_medium=affiliate&utm_campaign=9442838.a0eed0"],
  ["SafePal", "https://www.safepal.com/store/s1?ref=nzrkywq"],
];

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function migrateAddress(raw: string | null): string {
  const value = (raw ?? "").trim();
  if (!value || value.length > 128) return "";
  if (isLikelyEvmAddress(value) || isLikelyBitcoinMainnet(value) || isLikelySolanaAddress(value)) return value;
  return "";
}

function keyHref(address: string, lang: Lang): string {
  const params = new URLSearchParams();
  if (address) params.set("addr", address);
  if (lang === "en") params.set("lang", "en");
  const query = params.toString();
  return query ? `/key?${query}` : "/key";
}

function copy(lang: Lang) {
  if (lang === "en") {
    return {
      title: "Quantum-Safe Migration — Xeye Labs",
      description: "A guide to public-key exposure, hardware-wallet backups, new addresses, and migration checks, with network-specific limits and no promise of quantum safety.",
      h1: "Quantum-Safe Migration",
      lede: "A future quantum computer could compute your private key from your public key. Your public key becomes public once an address has sent a transaction. Addresses that have only received funds are safer. This is not an emergency today. People with a large balance can prepare.",
      termsTitle: "Three words",
      terms: [
        ["Public key", "The number that is calculated from your private key and becomes public when you send a transaction."],
        ["Private key", "The secret that can spend the coins. Never type it here, and never send it to anyone."],
        ["Seed phrase", "The word list that can recreate the private key. Write it on paper or metal. Do not photograph it."],
      ],
      s1: "Step 1. Check first",
      s1p: "Open Quantum Key Risk Check and paste the address. That page reads public data and does not connect a wallet.",
      s1link: "Open Quantum Key Risk Check",
      s1filled: "This address is filled in on the check page.",
      levelsTitle: "What the result means",
      levels: [
        ["Spent or signed", "The public key is already on-chain. A large balance can move to a new address."],
        ["Key is the address", "On some networks the address itself is the public key. Solana works this way. Some Bitcoin addresses do too."],
        ["Hash only", "The chain still has a hash, not the public key. Do not send from this address if you want to keep it that way."],
        ["No on-chain activity", "Receiving alone does not publish the public key. The first send does."],
        ["Contract, check owners", "This is a contract, not an ordinary wallet. Look at who can control it."],
      ],
      s2: "Step 2. If the key is already public",
      s2p: "Create a brand-new wallet. A hardware wallet is the better choice. It must use a new seed phrase, not the old one.",
      s2list: [
        "Write down the new address. Use it only to receive. Do not send from it.",
        "Send a small test first. Check the address on the device screen. Move the large amount only after the test arrives.",
        "Keep the large balance in that receive-only vault.",
        "Use a separate hot wallet for daily spending. A hot wallet is the one that stays online.",
        "Bitcoin: do not reuse addresses. Take a new receive address each time.",
        "Ethereum: an ordinary address publishes its public key on the first send. Leave the vault address untouched.",
      ],
      checkTitle: "Short checklist",
      checks: [
        "Test with a small amount first.",
        "Read the address on the device screen, not only on the computer.",
        "Watch for address poisoning: a look-alike address planted in your history.",
        "Revoke old token approvals on the address you are leaving.",
      ],
      poison: "Check poisoning",
      approve: "Check approvals",
      s3: "Step 3. Watch for a chain upgrade",
      s3p: "A signature that resists a quantum computer needs the chain itself to change. There is no button for that today. These items are proposals. They are not available, and this page does not promise a date.",
      s3list: [
        "Bitcoin: BIP-360 is a proposal. It is still under discussion. It is not activated.",
        "Ethereum: the long-term idea is a smart account, also called account abstraction, that can use a post-quantum signature. An emergency recovery plan has also been discussed. Neither is something you can use now.",
      ],
      s3end: "When a chain really offers that signature, move again. Until then, a new address that has never sent is the practical step.",
      walletsTitle: "Optional: a hardware wallet",
      walletsP: "A hardware wallet keeps the private key off the internet. It does not hide a public key that is already on-chain. A new address still helps. The links below are affiliate links. Buying or not buying does not change the steps above.",
      store: "Store",
      faqTitle: "Questions",
      faq: [
        ["Do I have to move today?", "No. An address that has only received funds has not published its public key. An address that has already sent, and that holds a large balance, can follow step 2. Nobody can name the day a quantum computer will recover a private key."],
        ["What about coins on an exchange?", "Those coins sit on the exchange's address. You cannot change that key. If you want to hold them yourself, withdraw to your own new address. Check that address on the device screen."],
        ["Does a hardware wallet stop a quantum computer?", "No. It protects the private key from thieves. It does not undo a public key that is already on-chain. A new address still helps, because the chain cannot see that public key until the address sends."],
        ["Do I need a new seed phrase?", "A new address from the old seed phrase does not hide the public key of an address that already sent. For a large balance, make a new seed phrase and a receive address that has never sent. Keep the words offline."],
        ["Will I need to move again later?", "Yes, if the chain later adds a quantum-resistant signature. This step only parks a large balance on an address that has not published its public key."],
      ],
      howto: "Move a large balance to a new address that has never sent",
      steps: [
        ["Check the address", "See whether the public key is already on-chain."],
        ["Move if it is public", "Send the large balance to a new receive-only address from a new seed phrase."],
        ["Watch the chain", "When a quantum-resistant signature is actually available, move again."],
      ],
    };
  }
  return {
    title: "抗量子迁移 — Xeye Labs",
    description: "抗量子迁移入门指南：先检查链上公钥是否暴露，再了解新地址、硬件钱包备份和迁移前核验步骤。说明不同网络的限制，不把更换地址等同于抗量子安全。",
    h1: "抗量子迁移",
    lede: "以后的量子计算机有可能从公钥算出私钥。地址一旦转出过币，公钥就公开了。只收过币、从没转出的地址更安全。今天还不需要为此换地址。持币多的人可以先做准备。",
    termsTitle: "三个词",
    terms: [
      ["公钥", "从私钥算出来、发交易时会公开的那串数字。"],
      ["私钥", "能花这笔钱的秘密。不要填在本站，也不要发给任何人。"],
      ["助记词", "能重新算出私钥的那一串词。写在纸上或金属上，不要拍照。"],
    ],
    s1: "第一步 先自查",
    s1p: "打开量子密钥风险检测，把地址贴进去。那个页面读取公开数据，不连接钱包。",
    s1link: "打开量子密钥风险检测",
    s1filled: "这个地址会带到检查页。",
    levelsTitle: "结果怎么读",
    levels: [
      ["花过或签过", "公钥已经在链上。金额大的话，可以迁到新地址。"],
      ["地址就是公钥", "有些网络上，地址本身就是公钥。Solana 是这样。有的比特币地址也是。"],
      ["只有哈希", "链上还是哈希，不是公钥。想保持这样，就先别用这个地址转出。"],
      ["没有链上活动", "只收款不会公开公钥。第一次转出才会。"],
      ["合约，去查 owner", "这是合约，不是普通钱包。去看谁能控制它。"],
    ],
    s2: "第二步 如果已经暴露",
    s2p: "新建一个钱包。硬件钱包更合适。必须用一套新的助记词，不要导入旧的。",
    s2list: [
      "记下新地址。它先只用来收款，先不要从它转出。",
      "先转一小笔。在设备屏幕上核对地址。到账以后再转大额。",
      "大额放在这个只收不花的地址里。",
      "日常花费用另一个热钱包。热钱包就是一直连着网络的那个。",
      "比特币：不要重复用同一个地址。每次收款都用一个新地址。",
      "以太坊：普通地址第一次转出就会公开公钥。金库地址生成后不要用它发交易。",
    ],
    checkTitle: "短清单",
    checks: [
      "先用小额试一笔。",
      "在设备屏幕上核对地址，不要只看电脑。",
      "小心地址投毒：有人在历史记录里放一个形似地址。",
      "离开的旧地址上，把还没取消的代币授权撤销掉。",
    ],
    poison: "检查投毒",
    approve: "检查授权",
    s3: "第三步 关注链的升级",
    s3p: "真正抗量子的签名，要等链自己升级。今天没有这个按钮。下面都是提案，还不能用。本页不承诺日期。",
    s3list: [
      "比特币：BIP-360 是一个提案。还在讨论，没有激活。",
      "以太坊：长期的想法是智能账户，也叫账户抽象，让地址可以使用后量子签名。也有人讨论过紧急恢复方案。这两件事现在都不能用。",
    ],
    s3end: "等链上真的提供这种签名，再迁一次。在那之前，一个还没转出过的新地址就是能做的一步。",
    walletsTitle: "可选：硬件钱包",
    walletsP: "硬件钱包让私钥不连网。它不能把已经上链的公钥藏回去。新地址仍然有用。下面是推广链接。买不买，不改变上面的步骤。",
    store: "官网",
    faqTitle: "问题",
    faq: [
      ["现在就要换吗？", "不必今天就换。只收过币的地址，公钥还没公开。已经转出过、而且金额大的地址，可以按第二步准备。没有人能说出量子计算机哪一天能算出私钥。"],
      ["交易所里的币怎么办？", "币在交易所时，链上地址是交易所的。你换不了那把密钥。想自己保管，再提到你自己的新地址。提币地址要在设备屏幕上核对。"],
      ["硬件钱包能防量子吗？", "不能。它防的是别人偷走私钥，不是已经公开的公钥。新地址仍然有用：在这个地址转出之前，链上看不到它的公钥。"],
      ["助记词要换吗？", "旧地址如果已经转出过，用同一套助记词再生成一个新地址，并不能把旧地址的公钥藏回去。大额要用一套新助记词，生成一个从没转出过的地址。词只留在线下。"],
      ["以后还要再迁吗？", "要。链以后如果真的加上抗量子签名，再迁一次。现在这一步只是把大额放到还没公开公钥的新地址上。"],
    ],
    howto: "把大额迁到一个还没转出过的新地址",
    steps: [
      ["先查地址", "看公钥是不是已经在链上。"],
      ["已经公开就迁", "用新助记词生成只收款的地址，把大额转过去。"],
      ["等链升级", "等抗量子签名真的可用，再迁一次。"],
    ],
  };
}

export function migratePage(lang: Lang, address: string): string {
  const text = copy(lang);
  const canonical = lang === "en" ? `${PAGE}?lang=en` : PAGE;
  const check = keyHref(address, lang);
  const poison = lang === "en" ? "/poison?lang=en" : "/poison";
  const approve = lang === "en" ? "/approve?lang=en" : "/approve";
  const faqEntities = text.faq.map((item) => ({
    "@type": "Question",
    name: item[0] ?? "",
    acceptedAnswer: { "@type": "Answer", text: item[1] ?? "" },
  }));
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "HowTo",
        "@id": `${canonical}#howto`,
        name: text.howto,
        description: text.description,
        inLanguage: lang === "en" ? "en" : "zh-CN",
        isPartOf: { "@id": "https://xeye.io/#website" },
        step: text.steps.map((item, index) => ({
          "@type": "HowToStep",
          position: index + 1,
          name: item[0] ?? "",
          text: item[1] ?? "",
          url: `${canonical}#step-${index + 1}`,
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        inLanguage: lang === "en" ? "en" : "zh-CN",
        isPartOf: { "@id": "https://xeye.io/#website" },
        mainEntity: faqEntities,
      },
    ],
  };
  const line = (item: readonly string[]) => [item[0] ?? "", item[1] ?? ""] as const;
  const terms = text.terms.map((item) => { const [name, body] = line(item); return `<p class="term"><strong>${esc(name)}</strong> ${esc(body)}</p>`; }).join("");
  const levels = text.levels.map((item) => { const [name, body] = line(item); return `<li><strong>${esc(name)}</strong> ${esc(body)}</li>`; }).join("");
  const moves = text.s2list.map((entry) => `<li>${esc(entry)}</li>`).join("");
  const checks = text.checks.map((entry) => `<li>${esc(entry)}</li>`).join("");
  const upgrades = text.s3list.map((entry) => `<li>${esc(entry)}</li>`).join("");
  const faq = text.faq.map((item) => { const [q, a] = line(item); return `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`; }).join("");
  const wallets = WALLETS.map((item) => { const [name, href] = line(item); return `<a class="wallet-link" href="${esc(href)}" target="_blank" rel="sponsored noopener">${esc(name)} <span>${esc(text.store)}</span></a>`; }).join("");
  const filled = address ? `<p class="mono">${esc(text.s1filled)} <code>${esc(address)}</code></p>` : "";
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#070a09" />
  <title>${esc(text.title)}</title>
  <meta name="description" content="${esc(text.description)}" />
  <link rel="canonical" href="${canonical}" />
  <link rel="alternate" hreflang="zh-CN" href="${PAGE}" />
  <link rel="alternate" hreflang="en" href="${PAGE}?lang=en" />
  <link rel="alternate" hreflang="x-default" href="${PAGE}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Xeye Labs" />
  <meta property="og:title" content="${esc(text.title)}" />
  <meta property="og:description" content="${esc(text.description)}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:image" content="https://xeye.io/og-image.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@cybermaxluo" />
  <meta name="twitter:title" content="${esc(text.title)}" />
  <meta name="twitter:description" content="${esc(text.description)}" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="/tools.css" />
  <link rel="stylesheet" href="/shell.css?v=github-20261204" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <script>
    (function () {
      try {
        var url = new URL(location.href);
        if (!url.searchParams.get("lang") && localStorage.getItem("lang") === "en") {
          url.searchParams.set("lang", "en");
          location.replace(url.toString());
        }
      } catch (e) {}
    })();
  </script>
</head>
<body data-tool="migrate">
  ${shellOpen({ path: address ? `/migrate?addr=${encodeURIComponent(address)}` : "/migrate", lang, current: "migrate", addr: address, chain: "ethereum" })}
    <article class="guide">
      <section class="hero"><div class="wrap frame">
        <p class="kicker">Xeye Labs</p>
        <h1>${esc(text.h1)}</h1>
        <p class="lede">${esc(text.lede)}</p>
      </div></section>
      <section class="section"><div class="wrap">
        <h2>${esc(text.termsTitle)}</h2>
        ${terms}
        <h2 id="step-1">${esc(text.s1)}</h2>
        <p>${esc(text.s1p)}</p>
        ${filled}
        <p><a class="text-link" href="${esc(check)}">${esc(text.s1link)}</a></p>
        <h3>${esc(text.levelsTitle)}</h3>
        <ul>${levels}</ul>
        <h2 id="step-2">${esc(text.s2)}</h2>
        <p>${esc(text.s2p)}</p>
        <ol>${moves}</ol>
        <h3>${esc(text.checkTitle)}</h3>
        <ul>${checks}</ul>
        <p class="links"><a href="${poison}">${esc(text.poison)}</a><a href="${approve}">${esc(text.approve)}</a></p>
        <h2 id="step-3">${esc(text.s3)}</h2>
        <p>${esc(text.s3p)}</p>
        <ul>${upgrades}</ul>
        <p>${esc(text.s3end)}</p>
        <h2>${esc(text.walletsTitle)}</h2>
        <p>${esc(text.walletsP)}</p>
        <div class="wallet-links">${wallets}</div>
      </div></section>
      <section class="section"><div class="wrap faq" id="faq">
        <h2>${esc(text.faqTitle)}</h2>
        ${faq}
      </div></section>
    </article>
  ${shellClose()}
</body>
</html>`;
}
