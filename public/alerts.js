(function () {
  var ticker = document.getElementById("alert-ticker");
  var section = document.getElementById("latest-intel");
  if (!ticker && !section) return;
  var tickerEmpty = !ticker || ticker.hidden || !ticker.querySelector("a");
  var sectionEmpty = !section || section.hidden || !section.querySelector("article");
  if (!tickerEmpty && !sectionEmpty) return;
  var lang = document.documentElement.lang === "en" ? "en" : "zh";

  function esc(value) {
    return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  fetch("/api/alerts", { headers: { accept: "application/json" } })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      var items = data && Array.isArray(data.items) ? data.items : [];
      if (!items.length) return;
      if (tickerEmpty && ticker) {
        var links = items.slice(0, 12).map(function (item) {
          var title = esc(lang === "en" ? item.title_en : item.title_zh);
          var href = "/intel/" + encodeURIComponent(item.id) + (lang === "en" ? "?lang=en" : "");
          return '<a href="' + href + '"><span class="dot ' + esc(item.severity) + '" aria-hidden="true"></span><time datetime="' + esc(item.date) + '">' + esc(String(item.date || "").slice(5, 10)) + '</time><span>' + title + '</span><span class="at">@' + esc(item.source_handle) + '</span></a>';
        }).join("");
        ticker.innerHTML = '<div class="ticker-track">' + links + '</div>';
        ticker.hidden = false;
        ticker.setAttribute("role", "region");
        ticker.setAttribute("aria-label", lang === "en" ? "Wallet Security Intel" : "钱包安全情报");
      }
      if (sectionEmpty && section) {
        var cards = items.slice(0, 3).map(function (item) {
          var title = esc(lang === "en" ? item.title_en : item.title_zh);
          var what = esc(lang === "en" ? item.what_en : item.what_zh);
          var href = "/intel/" + encodeURIComponent(item.id) + (lang === "en" ? "?lang=en" : "");
          return '<article class="intel-card"><h2><a href="' + href + '">' + title + '</a></h2><p>' + what + '</p></article>';
        }).join("");
        var heading = lang === "en" ? "Latest intel" : "最新情报";
        var more = lang === "en" ? "All notes" : "全部";
        var all = lang === "en" ? "/intel?lang=en" : "/intel";
        section.innerHTML = '<div class="wrap"><div class="section-head"><h2>' + heading + '</h2><a href="' + all + '">' + more + '</a></div><div class="intel-list">' + cards + '</div></div>';
        section.hidden = false;
      }
    })
    .catch(function () {});
})();
