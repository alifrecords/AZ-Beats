// AZ BEATS admin — Instagram: izohda kalit so'z → Direct'ga yuklab olish havolasi
(() => {
  "use strict";
  const A = window.AZAdmin;
  const $ = (id) => document.getElementById(id);
  const esc = A.esc;
  const store = A.store;
  const srv = () => ({ url: (store.get("srvUrl", "") || "").replace(/\/+$/, ""), token: store.get("srvToken", "") });
  async function api(method, path, body) {
    const s = srv();
    if (!s.url) throw new Error("Server manzili yo'q (Sozlamalar → Obuna serveri)");
    const r = await fetch(s.url + path, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.token }, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch {}
    if (!r.ok || j.ok === false) throw new Error(j.error || "HTTP " + r.status);
    return j;
  }
  const when = (ms) => { if (!ms) return "—"; const d = (Date.now() - ms) / 60000; return d < 2 ? "hozir" : d < 60 ? Math.round(d) + " daq oldin" : d < 1440 ? Math.round(d / 60) + " soat oldin" : Math.round(d / 1440) + " kun oldin"; };
  const ST = { sent: ["Yuborildi", "p-act"], dup: ["Avval yuborilgan", "p-exp"], error: ["Xato", "p-rev"], pending: ["Navbatda", "p-exp"] };
  const SRC = { ig: "Instagram", tg: "Telegram", direct: "To'g'ridan-to'g'ri" };

  async function load() {
    if (!srv().url || !srv().token) { $("igState").innerHTML = '<span class="err">Server sozlanmagan — Sozlamalar → Obuna serveri</span>'; return; }
    $("igState").textContent = "Yuklanmoqda...";
    let d;
    try { d = await api("GET", "/v1/admin/ig"); } catch (e) { $("igState").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
    const a = d.account, s = d.settings;
    $("igState").innerHTML = a.connected
      ? `<span class="ok">@${esc(a.username)} ulangan${a.subscribed ? "" : " (izohlarga obuna yo'q!)"}${a.appSecret ? "" : " · App secret kiritilmagan"}</span>`
      : '<span class="err">Instagram ulanmagan — pastdagi "Ulanish" bo\'limi</span>';
    $("igHookUrl").value = d.webhook.url; $("igVerify").value = d.webhook.verifyToken;
    $("igEnabled").value = s.enabled ? "1" : "0"; $("igKeys").value = s.keywords.join(", ");
    $("igLink").value = s.link || ""; $("igLink").placeholder = d.downloadPage + "?src=ig";
    $("igMsg").value = s.message; $("igPub").value = s.publicReply ? "1" : "0"; $("igPubTexts").value = s.publicTexts.join("\n");
    $("igPage").href = d.downloadPage;
    const by = Object.fromEntries(d.stats.byStatus.map((x) => [x.status, x.n]));
    const hits = (by.sent || 0) + (by.dup || 0) + (by.error || 0) + (by.pending || 0);
    const dl = d.stats.downloads.reduce((t, x) => t + x.n, 0), dlIg = d.stats.downloads.filter((x) => x.src === "ig").reduce((t, x) => t + x.n, 0);
    const kpi = (t, v, sub) => `<div class="kpi" style="flex:1 1 150px"><small>${t}</small><b>${v}</b><span class="sub">${sub || ""}</span></div>`;
    $("igKpi").innerHTML = kpi('"AZ" izohlar', hits) + kpi("Direct yuborildi", by.sent || 0, by.error ? `<span class="err">xato: ${by.error}</span>` : "")
      + kpi("Yuklab olindi (Instagram)", dlIg, hits ? Math.round((dlIg / Math.max(1, by.sent || 0)) * 100) + "% konversiya" : "") + kpi("Jami yuklab olish", dl);
    $("igAds").innerHTML = d.stats.byAd.map((x) => `<tr><td>${esc(x.ad_title || (x.ad_id ? "Reklama " + x.ad_id : "Oddiy post"))}</td><td>${x.n}</td><td>${x.sent || 0}</td></tr>`).join("") || '<tr><td colspan="3" class="sub">Hali izoh yo\'q</td></tr>';
    $("igDl").innerHTML = d.stats.downloads.map((x) => `<tr><td>${esc(SRC[x.src] || x.src)}</td><td>${x.os === "mac" ? "macOS" : "Windows"}</td><td>${x.n}</td></tr>`).join("") || '<tr><td colspan="3" class="sub">Hali yuklab olinmagan</td></tr>';
    $("igRecent").innerHTML = d.stats.recent.map((x) => { const t = ST[x.status] || [x.status, "p-exp"];
      return `<tr><td>${esc(when(x.created))}</td><td>@${esc(x.username || "?")}</td><td>${esc(x.text || "")}</td><td>${esc(x.ad_title || "—")}</td><td><span class="pill ${t[1]}" title="${esc(x.error || "")}">${t[0]}</span>${x.error ? ' <span class="sub">' + esc(x.error) + "</span>" : ""}</td></tr>`; }).join("") || '<tr><td colspan="5" class="sub">Bo\'sh</td></tr>';
  }

  $("igReload").onclick = load;
  $("igSave").onclick = async () => {
    try {
      await api("PUT", "/v1/admin/ig", { enabled: $("igEnabled").value === "1", keywords: $("igKeys").value.split(",").map((x) => x.trim()).filter(Boolean),
        message: $("igMsg").value, publicReply: $("igPub").value === "1", publicTexts: $("igPubTexts").value.split("\n").map((x) => x.trim()).filter(Boolean), link: $("igLink").value.trim() });
      if (!/\{link\}/.test($("igMsg").value)) alert("Eslatma: xabarda {link} yo'q — havola yuborilmaydi.");
      load();
    } catch (e) { alert(e.message); }
  };
  $("igConnect").onclick = async () => {
    $("igConnState").textContent = "Tekshirilmoqda...";
    try {
      const r = await api("POST", "/v1/admin/ig/connect", { token: $("igToken").value.trim(), appSecret: $("igSecret").value.trim() });
      $("igToken").value = ""; $("igSecret").value = "";
      $("igConnState").innerHTML = r.subscribed ? `<span class="ok">@${esc(r.username)} ulandi, izohlarga obuna yoqildi.</span>`
        : `<span class="err">@${esc(r.username)} ulandi, lekin izohlarga obuna yoqilmadi: ${esc(r.subError)}</span>`;
      load();
    } catch (e) { $("igConnState").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  for (const id of ["igHookUrl", "igVerify"]) $(id).onclick = () => { $(id).select(); navigator.clipboard && navigator.clipboard.writeText($(id).value); };

  window.AZInsta = { onTab(tab) { if (tab === "insta") load(); } };
})();
