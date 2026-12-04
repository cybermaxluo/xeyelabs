(function () {
  var section = document.getElementById("latest-intel");
  if (!section || !section.hidden && section.querySelector("article")) return;
  var lang = document.documentElement.lang === "en" ? "en" : "zh";

  function esc(value) {
    return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  fetch("/api/alerts", { headers: { accept: "application/json" } })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      var items = data && Array.isArray(data.items) ? data.items : [];
      if (!items.length || !section || section.querySelector("article")) return;
      var cards = items.slice(0, 3).map(function (item) {
        var title = esc(lang === "en" ? item.title_en : item.title_zh);
        var what = esc(lang === "en" ? item.what_en : item.what_zh);
        var href = "/intel/" + encodeURIComponent(item.id);
        return '<article class="intel-card"><h2><a href="' + href + '">' + title + '</a></h2><p>' + what + '</p></article>';
      }).join("");
      var heading = lang === "en" ? "Latest intel" : "最新情报";
      var more = lang === "en" ? "All intel" : "全部情报";
      section.innerHTML = '<div class="wrap"><div class="section-head"><h2>' + heading + '</h2><a href="/intel">' + more + '</a></div><div class="intel-list">' + cards + '</div></div>';
      section.hidden = false;
    })
    .catch(function () {});
})();
