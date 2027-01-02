// AZ BEATS admin — Obunalar (to'lov so'rovlari, obunachilar, narxlar) va Tahlil (statistika)
(() => {
  "use strict";
  const A = window.AZAdmin;
  const $ = (id) => document.getElementById(id);
  const esc = A.esc;
  const store = A.store;
  const PROD_TITLE = { azbeat: "AZ BEAT", azbeats: "AZ BEATS", bundle: "AZ BEATS + AZ BEAT" };

  // funksiya nomlari (plagin yuboradigan identifikatorlar → o'zbekcha)
  const FEATURES = {
    azbeat: {
      pad_play: "Padni bosib eshitish", seq_edit: "Sekvenser qadamlari", lane_edit: "Lane (cutoff, pan, pitch...)",
      slice: "Slice loop", pattern_midi: "Pattern → MIDI fayl", midi_drag: "MIDI'ni DAW'ga sudrash",
      humanize: "Humanize", kit_load: "Kit ochish", kit_save: "Kit saqlash", kit_default: "AZ kit (standart)",
      sample_load: "Sample yuklash", sample_drop: "Sample sudrab tashlash", sample_browse: "Sample varaqlash (◀ ▶)",
      mario: "M.A.R.I.O. generator", style: "Uslub (style) tanlash", meter: "O'lchov / takt",
      slot: "Pattern slotlari", pattern_copy: "Pattern nusxa", pattern_paste: "Pattern qo'yish", clear: "Tozalash",
      filter: "Filter turi", env_edit: "Envelope (amp / pitch)", knob: "Knoblar (gain, pan, tune...)",
      mixer: "Mikser faderlari", reverse: "Reverse", sync: "Sync", normalize: "Normalize", mute_solo: "Mute / Solo",
      internal_play: "Ichki ▶ (DAW'siz chalish)", rec: "REC (jonli yozish)", latch: "Latch", zoom: "Masshtab",
      undo: "Undo / Redo", rename: "Nom berish", account_open: "Akkaunt oynasi", buy_click: "PRO olish tugmasi",
      feedback: "Fikr yuborish",
      pads_9_20: "Pad 9-20", slots: "Pattern sloti 3-12",
      synth_open: "AZ SYNTH ochildi", synth_gen: "Synth generatsiya", synth_variant: "Synth variant ◀ ▶", synth_genre: "Synth janr tanlash",
      synth_mood: "Synth kayfiyat", synth_chord: "Akkord almashtirish", synth_section: "Bo'lim (kuplet/naqorat) tanlash",
      synth_song_mode: "Butun qo'shiq rejimi", synth_note_edit: "Synth nota tahriri", synth_knob: "Synth knoblari", synth_preset: "Synth preset",
      synth_toggle: "Synth beat'ga bog'lash", synth_midi: "Synth MIDI → DAW", synth_layers: "Synth Lead/Pluck/Arp/Keys", synth_variants: "Synth cheksiz variant",
      synth_tracks: "Synth yangi trek", synth_track_add: "Synth trek qo'shildi", synth_track_remove: "Synth trek o'chirildi", synth_track_regen: "Trek notalarini qayta yaratish",
      synth_sample: "Synth: audio sample yuklash", synth_sample_tracks: "Bir nechta sample'dan treklar", synth_src_synth: "Trek manbai: Synth",
      synth_vst: "Synth: VST instrument (Nexus, Spire...)", synth_arp: "Synth: ARP banki", synth_quantize: "Synth: quantize (Q)", synth_autoq: "Synth: Avto-Q",
      synth_sample_browse: "Sample: oldingi / keyingi fayl", synth_sample_region: "Sample: S/E markerlari va fade", synth_fx: "Synth: Effect (PRO)", synth_fx_open: "Effect oynasi ochildi", synth_fx_preset: "Effect: tayyor sozlama", synth_fx_edit: "Effect: sozlash",
      synth_bars: "Notalar: takt soni", dj_adapt: "DJ: vokalga moslash (BPM, tonallik)", loops_open: "AZ-LOOPS: ochildi", loops_select: "AZ-LOOPS: loop tanlash", loops_play: "AZ-LOOPS: tinglash", loops_lane: "AZ-LOOPS: trekka qo'shish", loops_use: "AZ-LOOPS: loop ishlatildi", loops_use_free: "AZ-LOOPS: bepul loop ishlatildi", loops_drag: "AZ-LOOPS: DAW'ga sudrash", loops_key: "AZ-LOOPS: tonallik → SYNTH", "lock:loops_all": "AZ-LOOPS: limit tugadi (to'lovga tayyor)", "lock:loops_early": "AZ-LOOPS: yangilik (PRO)", az4000_open: "AZ-4000: ochildi", az4000_preset: "AZ-4000: tayyor sozlama", az4000_edit: "AZ-4000: sozlash", autopan: "BEAT: Auto-pan", loops_mask: "AZ-LOOPS: belgilash", loops_lane_mask: "AZ-LOOPS: belgilangan loop trekka", loops_drop: "AZ-LOOPS: sudrab trekka", bounce: "BOUNCE: loop / takt", bounce_song: "BOUNCE: butun qo'shiq", bounce_drag: "BOUNCE: DAW'ga sudrash", section_mute: "Bo'lim MUTE", section_solo: "Bo'lim SOLO", imager_mode: "Imager rejimi", synth_track_move: "SYNTH: trekni sudrash", synth_midi_follow: "SYNTH: MIDI manba", synth_bank_save: "SYNTH: bank saqlash", synth_bank_use: "SYNTH: o'z banki", synth_select_all: "SYNTH: Ctrl+A", synth_octave: "SYNTH: oktava", synth_paste: "SYNTH: notalarni qo'yish", synth_section_copy_all: "SYNTH: bo'lim Copy All", synth_section_paste: "SYNTH: bo'lim Paste", loops_fx: "AZ-LOOPS: effekt", loops_fx_open: "AZ-LOOPS: effekt oynasi", synth_snap: "Notalar grid (snap)", synth_zoom: "Notalar zoom", synth_big_roll: "Katta notalar maydoni", synth_harmony_overlay: "SYNTH: garmoniya indikatori", synth_harmony_follow: "SYNTH: notalar akkordga ergashdi", synth_harmony_shift: "SYNTH: taktni yarim tonga surish", synth_harmony_invert: "SYNTH: nota aylanmasi", synth_harmony_flip: "SYNTH: major / minor almashtirish", synth_rec: "SYNTH: REC (MIDI yozish)", bounce_track: "Render DAW: alohida trek", synth_vst_fx: "SYNTH: VST effekt", loops_user_folder: "AZ-LOOPS: o'z papkasi", "lock:loops_user": "AZ-LOOPS: o'z papkasi (PRO so'raldi)", loops_move: "AZ-LOOPS: bo'lakni surish", loops_move_mode: "AZ-LOOPS: SURISH rejimi", loops_repeat: "AZ-LOOPS: TAKROR (belgilangan oraliq)", loops_zoom: "AZ-LOOPS: to'lqinni kattalashtirish", loops_collection: "AZ-LOOPS: to'plamga qo'shish", vox_open: "VOCALS ochildi", vox_add: "VOCALS: trek qo'shish", vox_remove: "VOCALS: trek o'chirish", vox_import: "VOCALS: import", vox_rec: "VOCALS: yozish", vox_smart: "VOCALS: Correct / Straighten", vox_pitch_edit: "VOCALS: notani sudrash", vox_double: "VOCALS: double", vox_harmony: "VOCALS: garmoniya", vox_choir: "VOCALS: xor", vox_align: "VOCALS: AZ ALIGN", vox_style: "VOCALS: vokal uslubi", vox_pack: "VOCALS: tez to'plam", vox_fx: "VOCALS: FX", vox_fx_open: "VOCALS: FX oynasi", vox_export: "VOCALS: DAW'ga sudrash", vox_move_clip: "VOCALS: klipni surish",
    },
    azbeats: {},
  };
  const fname = (p, f) => (FEATURES[p] && FEATURES[p][f]) || f;

  let prod = store.get("subsProd", "azbeat");
  let days = store.get("statsDays", 30);
  let licFilter = "active";
  let cache = { requests: [], licenses: [], config: null, today: new Date().toISOString().slice(0, 10) };

  // ------------------------------------------------------------ server ----
  const srv = () => ({ url: (store.get("srvUrl", "") || "").replace(/\/+$/, ""), token: store.get("srvToken", "") });
  async function discoverUrl() {
    if (srv().url) return srv().url;
    for (const u of ["../config/server.json", "https://raw.githubusercontent.com/alifrecords/AZ-Beats/main/config/server.json"]) {
      try { const j = await (await fetch(u + "?t=" + Date.now())).json(); if (j && j.url) { store.set("srvUrl", j.url); $("srvUrl").value = j.url; return j.url; } } catch {}
    }
    return "";
  }
  async function api(method, path, body) {
    const s = srv();
    if (!s.url) throw new Error("Server manzili yo'q (Sozlamalar → Obuna serveri)");
    const r = await fetch(s.url + path, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.token }, body: body ? JSON.stringify(body) : undefined });
    let j = {};
    try { j = await r.json(); } catch {}
    if (!r.ok || j.ok === false) throw new Error(j.error || "HTTP " + r.status);
    return j;
  }
  const ymd = (ms) => new Date(ms + 5 * 3600e3).toISOString().slice(0, 10);
  const when = (ms) => { if (!ms) return "—"; const d = (Date.now() - ms) / 60000; return d < 2 ? "hozir" : d < 60 ? Math.round(d) + " daq oldin" : d < 1440 ? Math.round(d / 60) + " soat oldin" : Math.round(d / 1440) + " kun oldin"; };
  const money = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " so'm";
  const addDaysFrom = (base, n) => { const t = new Date(base + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

  // ---------------------------------------------------------- settings ----
  $("srvUrl").value = store.get("srvUrl", "");
  $("srvToken").value = store.get("srvToken", "");
  $("srvSave").onclick = async () => {
    store.set("srvUrl", $("srvUrl").value.trim().replace(/\/+$/, ""));
    store.set("srvToken", $("srvToken").value.trim());
    $("srvTest").textContent = "Tekshirilmoqda...";
    try { await discoverUrl(); const j = await api("GET", "/v1/admin/ping"); $("srvTest").innerHTML = `<span class="ok">Ulandi. Server sanasi: ${esc(j.date)}</span>`; pollBadge(); }
    catch (e) { $("srvTest").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };

  // ---------------------------------------------------- product switch ----
  function syncSegs() {
    document.querySelectorAll("[data-prod-seg] button").forEach((b) => b.classList.toggle("on", b.dataset.p === prod));
    document.querySelectorAll("#daysSeg button").forEach((b) => b.classList.toggle("on", +b.dataset.d === days));
  }
  document.querySelectorAll("[data-prod-seg] button").forEach((b) => b.onclick = () => {
    prod = b.dataset.p; store.set("subsProd", prod); syncSegs();
    if ($("subs").classList.contains("on")) loadSubs(); else loadStats();
  });
  document.querySelectorAll("#daysSeg button").forEach((b) => b.onclick = () => { days = +b.dataset.d; store.set("statsDays", days); syncSegs(); loadStats(); });
  document.querySelectorAll("#licFilter button").forEach((b) => b.onclick = () => {
    licFilter = b.dataset.f;
    document.querySelectorAll("#licFilter button").forEach((x) => x.classList.toggle("on", x === b));
    renderLicenses();
  });
  $("licSearch").oninput = () => renderLicenses();
  $("subsReload").onclick = () => loadSubs();
  $("statsReload").onclick = () => loadStats();
  syncSegs();

  // ------------------------------------------------------- obunalar ----
  async function loadSubs() {
    await discoverUrl();
    if (!srv().url || !srv().token) { $("srvState").innerHTML = '<span class="err">Server sozlanmagan — Sozlamalar → Obuna serveri</span>'; return; }
    $("srvState").textContent = "Yuklanmoqda...";
    try {
      const [r, l, c] = await Promise.all([api("GET", "/v1/admin/requests?status=new"), api("GET", "/v1/admin/licenses?p=" + prod), api("GET", "/v1/admin/config")]);
      cache = { requests: r.requests.filter((x) => x.product === prod), allRequests: r.requests, licenses: l.licenses, config: c.config, today: l.today };
      $("srvState").innerHTML = `<span class="ok">Server: ${esc(l.today)}</span>`;
      renderRequests(); renderLicenses(); renderConfig(); setBadge(r.requests.length); loadTg();
    } catch (e) { $("srvState").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  }
  const planOf = (p, id) => ((cache.config && cache.config.products[p === "bundle" ? "azbeat" : p].plans) || []).find((x) => x.id === id);

  function renderRequests() {
    const rows = cache.requests;
    $("reqBody").innerHTML = rows.map((r, i) => {
      const pl = planOf(r.product, r.plan);
      const existing = activeFor(r.device, r.product);
      return `<tr><td class="mono">${esc(ymd(r.created))}<br><small class="sub">${esc(when(r.created))}</small></td><td><b>${esc(r.name)}</b></td><td>${esc(r.contact)}</td>` +
        `<td>${esc(pl ? pl.name : r.plan)}${existing ? `<br><span class="pill p-soon">uzaytirish · ${esc(existing.expires)} gacha bor</span>` : ""}</td>` +
        `<td class="mono">${esc(money(r.amount))}</td><td class="mono">${esc(r.device)}</td><td>${r.receipt ? '<span class="pill p-act">🧾 chek Telegram\'da</span> ' : ""}${esc(r.note || "")}</td>` +
        `<td style="white-space:nowrap"><button class="btn sm primary" data-ok="${i}">Tasdiqlash</button> <button class="btn sm danger" data-no="${i}">Rad</button></td></tr>`;
    }).join("") || `<tr><td colspan="8" class="sub">Yangi so'rov yo'q</td></tr>`;
    $("reqBody").querySelectorAll("[data-ok]").forEach((b) => b.onclick = () => approve(rows[+b.dataset.ok], b));
    $("reqBody").querySelectorAll("[data-no]").forEach((b) => b.onclick = () => reject(rows[+b.dataset.no]));
  }

  function activeFor(device, p) {
    return cache.licenses.filter((l) => l.status === "active" && l.expires >= cache.today && (l.product === p || l.product === "bundle") && ("," + l.device + ",").includes("," + device + ","))
      .sort((a, b) => (a.expires < b.expires ? 1 : -1))[0];
  }

  async function issue({ product, name, contact, device, planId, amount, requestId }) {
    const priv = A.kp();
    if (!priv) throw new Error("Maxfiy kalit shu brauzerda yo'q (Kalitlar → zaxiradan tiklang)");
    const pl = planOf(product, planId) || { id: planId, tier: "pro", days: 30, price: amount || 0 };
    const existing = activeFor(device.split(",")[0], product);
    const base = existing && existing.expires > cache.today ? existing.expires : cache.today;
    const payload = { u: name, t: pl.tier || "pro", e: addDaysFrom(base, pl.days), i: cache.today, k: AZLicense.makeKeyId(product, name), d: device, p: product };
    const key = await AZLicense.issueKey(priv, payload);
    await api("POST", "/v1/admin/licenses", { key_id: payload.k, key, product, name, contact, device, tier: payload.t, plan: pl.id, amount: amount ?? pl.price, issued: payload.i, expires: payload.e, request_id: requestId || null });
    const issued = store.get("issued", []); issued.push({ ...payload, key }); store.set("issued", issued);
    return { ...payload, key };
  }
  function telegramText(k) {
    return `Assalomu alaykum, ${k.u}! ${PROD_TITLE[k.p] || ""} ${String(k.t).toUpperCase()} obunangiz faollashtirildi — ${k.e} gacha.\n\n` +
      `Plagin internetga ulangan bo'lsa 1 daqiqa ichida o'zi PRO bo'ladi (yoki "Akkaunt" → "Yangilash"). Agar bo'lmasa, quyidagi kalitni "Akkaunt" bo'limiga qo'ying:\n\n${k.key}\n\n` +
      `Kalit nomi: ${k.k}\nAzimxodjayev Music`;
  }
  async function approve(r, btn) {
    const pl = planOf(r.product, r.plan);
    if (!confirm(`${r.name} — ${pl ? pl.name : r.plan}, ${money(r.amount)}.\nPul kartangizga tushganmi? Tasdiqlansa plagin avtomatik PRO bo'ladi.`)) return;
    btn.disabled = true;
    if (tg.signing) {   // kalit serverda: imzolash serverda
      try { const j = await api("POST", "/v1/admin/requests/approve", { id: r.id }); alert("Tayyor! " + j.result + "\nPlagin 1 daqiqada o'zi PRO bo'ladi."); loadSubs(); }
      catch (e) { alert("Xato: " + e.message); btn.disabled = false; }
      return;
    }
    try {
      const k = await issue({ product: r.product, name: r.name, contact: r.contact, device: r.device, planId: r.plan, amount: r.amount, requestId: r.id });
      try { await navigator.clipboard.writeText(telegramText(k)); } catch {}
      alert(`Tayyor! Kalit: ${k.k}, ${k.e} gacha.\nTelegram xabari nusxalandi — ${r.contact} ga yuborishingiz mumkin.`);
      loadSubs();
    } catch (e) { alert("Xato: " + e.message); btn.disabled = false; }
  }
  async function reject(r) {
    if (!confirm(`${r.name} so'rovini rad etasizmi?`)) return;
    try { await api("POST", "/v1/admin/requests/reject", { id: r.id }); loadSubs(); } catch (e) { alert(e.message); }
  }

  function licState(l) {
    if (l.status === "revoked") return ["revoked", '<span class="pill p-rev">bekor</span>'];
    if (l.expires < cache.today) return ["expired", '<span class="pill p-exp">tugagan</span>'];
    if (l.expires <= addDaysFrom(cache.today, 5)) return ["soon", '<span class="pill p-soon">tugayapti</span>'];
    return ["active", '<span class="pill p-act">faol</span>'];
  }
  function filteredLicenses() {
    const q = $("licSearch").value.trim().toLowerCase();
    return cache.licenses.filter((l) => {
      const st = licState(l)[0];
      if (licFilter === "active" && !(st === "active" || st === "soon")) return false;
      if (licFilter !== "all" && licFilter !== "active" && st !== licFilter) return false;
      return !q || [l.key_id, l.name, l.contact, l.device].join(" ").toLowerCase().includes(q);
    });
  }
  function renderLicenses() {
    const rows = filteredLicenses();
    const act = cache.licenses.filter((l) => ["active", "soon"].includes(licState(l)[0]));
    const mrr = act.reduce((a, l) => a + (l.plan === "year" ? l.amount / 12 : l.amount), 0);
    $("licSummary").innerHTML = `Faol: <b>${act.length}</b> · oylik daromad (MRR): <b>${money(mrr)}</b> · jami tushum: <b>${money(cache.licenses.reduce((a, l) => a + l.amount, 0))}</b>`;
    $("licBody").innerHTML = rows.map((l, i) => {
      const [st, pill] = licState(l);
      const pl = planOf(l.product, l.plan);
      return `<tr><td class="mono"><b>${esc(l.key_id)}</b><br><small class="sub">${esc(l.device)}</small></td><td>${esc(l.name)}</td><td>${esc(l.contact || "")}</td>` +
        `<td>${esc(pl ? pl.name : l.plan)}<br><small class="sub">${esc(PROD_TITLE[l.product] || l.product)} · ${esc(money(l.amount))}</small></td>` +
        `<td class="mono">${esc(l.issued)} → ${esc(l.expires)}</td><td>${pill}</td><td>${esc(when(l.last_check))}</td>` +
        `<td style="white-space:nowrap">` +
        (st !== "revoked" ? `<button class="btn sm teal" data-renew="${i}">Uzaytirish</button> ` : "") +
        `<button class="btn sm" data-copy="${i}">Kalit</button> ` +
        (st !== "revoked" ? `<button class="btn sm danger" data-rev="${i}">Bekor</button>` : "") + `</td></tr>`;
    }).join("") || `<tr><td colspan="8" class="sub">Bo'sh</td></tr>`;
    $("licBody").querySelectorAll("[data-copy]").forEach((b) => b.onclick = () => navigator.clipboard.writeText(rows[+b.dataset.copy].key));
    $("licBody").querySelectorAll("[data-renew]").forEach((b) => b.onclick = () => renew(rows[+b.dataset.renew], b));
    $("licBody").querySelectorAll("[data-rev]").forEach((b) => b.onclick = () => revoke(rows[+b.dataset.rev]));
  }
  async function renew(l, btn) {
    const p = l.product === "bundle" ? "azbeat" : l.product;
    const plans = (cache.config.products[p].plans || []);
    const choice = prompt(`${l.name} obunasini uzaytirish. Tarif ID'sini yozing:\n` + plans.map((x) => `${x.id} — ${x.name}, ${money(x.price)}`).join("\n"), l.plan);
    if (!choice) return;
    const pl = plans.find((x) => x.id === choice.trim());
    if (!pl) return alert("Bunday tarif yo'q");
    btn.disabled = true;
    try {
      const k = await issue({ product: l.product, name: l.name, contact: l.contact, device: l.device, planId: pl.id, amount: pl.price });
      try { await navigator.clipboard.writeText(telegramText(k)); } catch {}
      alert(`Uzaytirildi: ${k.e} gacha (${k.k}). Plagin o'zi yangi kalitni oladi. Telegram xabari nusxalandi.`);
      loadSubs();
    } catch (e) { alert("Xato: " + e.message); btn.disabled = false; }
  }
  async function revoke(l) {
    if (!confirm(`${l.name} (${l.key_id}) kalitini bekor qilasizmi? Plagin keyingi onlayn tekshiruvda DEMO'ga qaytadi. Bu qaytarib bo'lmaydi.`)) return;
    try {
      await api("POST", "/v1/admin/licenses/revoke", { key_id: l.key_id });
      // imzolangan ro'yxat (oflayn plaginlar va AZ BEATS uchun)
      if (A.kp() && A.cfg().token) {
        try { const cur = await A.readRevoked(); if (!cur.ids.includes(l.key_id)) cur.ids.push(l.key_id); await A.publishRevoked(cur.ids, cur.sha, "Kalit bekor qilindi"); }
        catch (e) { alert("Serverda bekor qilindi, lekin GitHub ro'yxatiga yozilmadi: " + e.message); }
      }
      const issued = store.get("issued", []); issued.forEach((x) => { if (x.k === l.key_id) x.revoked = cache.today; }); store.set("issued", issued);
      loadSubs();
    } catch (e) { alert("Xato: " + e.message); }
  }
  $("licCsv").onclick = () => {
    const rows = [["kalit nomi", "mahsulot", "ism", "aloqa", "qurilma", "tarif", "summa", "berilgan", "muddat", "holat"],
      ...filteredLicenses().map((l) => [l.key_id, l.product, l.name, l.contact || "", l.device, l.plan, l.amount, l.issued, l.expires, licState(l)[0]])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" }));
    a.download = `obunachilar-${prod}.csv`; a.click();
  };

  function renderConfig() {
    const c = cache.config; if (!c) return;
    $("cfgCard").value = c.payment.card || ""; $("cfgHolder").value = c.payment.holder || "";
    $("cfgTg").value = c.payment.telegram || ""; $("cfgNote").value = c.payment.note || "";
    const plans = c.products[prod].plans;
    $("planBody").innerHTML = plans.map((x, i) =>
      `<tr><td class="mono">${esc(x.id)}</td><td><input type="text" data-pn="${i}" value="${esc(x.name)}"></td>` +
      `<td><select data-pt="${i}">${["start", "pro"].map((t) => `<option ${t === x.tier ? "selected" : ""}>${t}</option>`).join("")}</select></td>` +
      `<td><input type="text" data-pd="${i}" value="${esc(x.days)}" style="width:80px"></td><td><input type="text" data-pp="${i}" value="${esc(x.price)}" style="width:120px"></td></tr>`).join("");
    discoverUrl().then(() => {
      const base = location.pathname.includes("/admin") ? location.href.replace(/\/admin\/.*$/, "/pay/") : "https://alifrecords.github.io/AZ-Beats/pay/";
      $("payLink").href = base + "?p=" + prod;
    });
  }
  $("cfgSave").onclick = async () => {
    const c = cache.config; if (!c) return alert("Avval server bilan ulaning");
    c.payment = { ...c.payment, card: $("cfgCard").value.trim(), holder: $("cfgHolder").value.trim(), telegram: $("cfgTg").value.trim(), note: $("cfgNote").value.trim() };
    c.products[prod].plans.forEach((x, i) => {
      x.name = document.querySelector(`[data-pn="${i}"]`).value.trim() || x.name;
      x.tier = document.querySelector(`[data-pt="${i}"]`).value;
      x.days = Math.max(1, parseInt(document.querySelector(`[data-pd="${i}"]`).value, 10) || x.days);
      x.price = Math.max(0, parseInt(String(document.querySelector(`[data-pp="${i}"]`).value).replace(/\D/g, ""), 10) || 0);
    });
    try { const j = await api("PUT", "/v1/admin/config", { config: c }); cache.config = j.config; renderConfig(); alert("Saqlandi. Plagin va to'lov sahifasi yangi narxlarni ko'rsatadi."); }
    catch (e) { alert("Xato: " + e.message); }
  };

  // ------------------------------------------------------ telegram ----
  let tg = {};
  async function loadTg() {
    try {
      tg = await api("GET", "/v1/admin/tg-status");
      const st = (ok, t) => `<span class="${ok ? "ok" : "err"}">${ok ? "✓" : "✗"} ${t}</span>`;
      $("tgState").innerHTML = [st(tg.token, "Bot tokeni" + (tg.bot ? " (@" + esc(tg.bot) + ")" : "")), st(tg.signing, "Imzo kaliti serverda"), st(tg.admin, "Admin Telegram ulangan")].join(" &nbsp;·&nbsp; ");
    } catch (e) { $("tgState").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  }
  $("tgRefresh").onclick = loadTg;
  $("tgKey").onclick = async () => {
    const j = A.kp(); if (!j) return alert("Bu brauzerda maxfiy kalit yo'q — Kalitlar → Zaxiradan tiklash");
    try {
      const repoKey = (await (await fetch("../config/license_public_key.txt?t=" + Date.now(), { cache: "no-store" })).text()).trim();
      if (AZLicense.publicTextFromJwk({ n: j.n, e: j.e }) !== repoKey) return alert("Bu brauzerdagi maxfiy kalit repodagi ochiq kalitga mos emas — yuklanmadi.");
      const r = await api("POST", "/v1/admin/signing-key", { jwk: j });
      alert(r.public === repoKey ? "Kalit serverga shifrlangan holda yuklandi ✓" : "Yuklandi, lekin ochiq kalit mos emas!");
      loadTg();
    } catch (e) { alert("Xato: " + e.message); }
  };
  $("tgLink").onclick = async () => {
    try { const r = await api("POST", "/v1/admin/tg-link", {}); window.open(r.url, "_blank"); alert("Telegram ochildi: botda START ni bosing. Keyin shu yerda \"Holatni yangilash\"."); }
    catch (e) { alert("Xato: " + e.message); }
  };

  // ------------------------------------------------------- badge ----
  function setBadge(n) { const b = $("reqBadge"); b.hidden = !n; b.textContent = n; }
  async function pollBadge() {
    await discoverUrl();
    if (!srv().url || !srv().token) return;
    try { const r = await api("GET", "/v1/admin/requests?status=new"); setBadge(r.requests.length); } catch {}
  }
  setInterval(pollBadge, 60000);
  pollBadge();

  // --------------------------------------------------------- tahlil ----
  function bars(el, rows, opts = {}) {
    const max = Math.max(1, ...rows.map((r) => r.v));
    el.innerHTML = rows.map((r) => `<div class="hbar ${opts.cls || ""}"><span title="${esc(r.title || r.label)}">${esc(r.label)}</span><div class="tr"><div style="width:${(r.v / max * 100).toFixed(1)}%"></div></div><span class="n">${esc(r.text ?? r.v)}</span><span class="t">${r.extra || ""}</span></div>`).join("")
      || `<p class="sub">${opts.empty || "Hali ma'lumot yo'q"}</p>`;
  }
  function trendHtml(f) {
    if (!f.prev7 && !f.last7) return '<span class="flat">—</span>';
    if (!f.prev7) return '<span class="up">yangi</span>';
    const ch = (f.last7 - f.prev7) / f.prev7;
    if (Math.abs(ch) < 0.1) return '<span class="flat">→</span>';
    return ch > 0 ? `<span class="up">▲${Math.round(ch * 100)}%</span>` : `<span class="down">▼${Math.round(-ch * 100)}%</span>`;
  }
  function lineChart(el, series, since, today) {
    const daysArr = []; for (let d = since; d <= today; d = addDaysFrom(d, 1)) daysArr.push(d);
    const map = Object.fromEntries(series.map((s) => [s.day, s]));
    const u = daysArr.map((d) => (map[d] ? map[d].users : 0)), s = daysArr.map((d) => (map[d] ? map[d].sessions : 0));
    const W = 900, H = 190, L = 34, B = 22, T = 10, max = Math.max(1, ...u, ...s);
    const x = (i) => L + (daysArr.length < 2 ? 0 : i * (W - L - 8) / (daysArr.length - 1)), y = (v) => T + (H - T - B) * (1 - v / max);
    const path = (arr) => arr.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    let g = "";
    for (let k = 0; k <= 4; k++) { const v = max * k / 4, yy = y(v); g += `<line x1="${L}" x2="${W - 8}" y1="${yy}" y2="${yy}" stroke="#23272c"/><text x="${L - 6}" y="${yy + 4}" fill="#9aa3ad" font-size="10" text-anchor="end">${Math.round(v)}</text>`; }
    const step = Math.max(1, Math.ceil(daysArr.length / 8));
    daysArr.forEach((d, i) => { if (i % step === 0) g += `<text x="${x(i)}" y="${H - 6}" fill="#9aa3ad" font-size="10" text-anchor="middle">${d.slice(5)}</text>`; });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}
      <path d="${path(u)}L${x(u.length - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="#f2a33a" opacity=".12"/>
      <path d="${path(s)}" fill="none" stroke="#3bc9b0" stroke-width="1.6" stroke-dasharray="4 3"/>
      <path d="${path(u)}" fill="none" stroke="#f2a33a" stroke-width="2.2"/></svg>
      <div class="sub" style="margin:6px 0 0"><span class="dot" style="background:#f2a33a"></span>foydalanuvchilar &nbsp; <span class="dot" style="background:#3bc9b0"></span>sessiyalar</div>`;
  }

  async function loadStats() {
    await discoverUrl();
    if (!srv().url || !srv().token) { $("kpis").innerHTML = '<div class="kpi"><small>Server</small><b>—</b><span>Sozlamalar → Obuna serveri</span></div>'; return; }
    let o, fb, dv;
    try {
      [o, fb, dv] = await Promise.all([api("GET", `/v1/admin/overview?p=${prod}&days=${days}`), api("GET", "/v1/admin/feedback?p=" + prod), api("GET", `/v1/admin/devices?p=${prod}&days=${days}`)]);
    } catch (e) { $("kpis").innerHTML = `<div class="kpi"><small>Xato</small><span class="err">${esc(e.message)}</span></div>`; return; }
    const k = o.kpi;
    const kpi = (t, v, s, hl) => `<div class="kpi ${hl ? "hl" : ""}"><small>${t}</small><b>${v}</b><span>${s || ""}</span></div>`;
    $("kpis").innerHTML =
      kpi("Faol obunachi", k.activeSubs, "to'lagan, muddati bor", true) +
      kpi("Oylik daromad", money(k.mrr), "MRR (yillik ÷ 12)", true) +
      kpi("Foydalanuvchilar", k.users, `${days} kunda ochgan qurilmalar`) +
      kpi("DEMO", k.demoUsers, "hali to'lamagan") +
      kpi("Konversiya", (k.conversion * 100).toFixed(1) + "%", "PRO / barcha") +
      kpi("O'rtacha sessiya", k.avgSessionMin ? k.avgSessionMin.toFixed(1) + " daq" : "—", k.sessions + " ta sessiya") +
      kpi("Kutilayotgan to'lov", k.pendingRequests, "so'rov") +
      kpi("Fikrlar", k.feedbackAvg ? "★ " + (+k.feedbackAvg).toFixed(1) : "—", `${k.feedbackCount} ta, ${k.feedbackUnseen} ta yangi`);

    lineChart($("dauChart"), o.dau, o.since, o.today);
    const users = Math.max(1, k.users);
    bars($("featList"), o.features.slice(0, 15).map((f) => ({ label: fname(prod, f.feature), v: f.uses, text: f.uses, extra: trendHtml(f), title: `${f.users} ta foydalanuvchi (${Math.round(f.users / users * 100)}%)` })));
    bars($("lockList"), o.locks.map((f) => ({ label: fname(prod, f.feature), v: f.uses, text: f.uses, extra: `${f.users} kishi` })), { cls: "lock", empty: "DEMO foydalanuvchilar hali qulfga urilmagan" });

    const known = Object.keys(FEATURES[prod] || {}).filter((f) => !["pads_9_20", "slots", "account_open", "buy_click", "feedback", "synth_layers", "synth_variants"].includes(f));
    const usedMap = Object.fromEntries(o.features.map((f) => [f.feature, f]));
    const cold = known.map((f) => ({ f, users: usedMap[f] ? usedMap[f].users : 0, uses: usedMap[f] ? usedMap[f].uses : 0 }))
      .filter((x) => x.users / users < 0.15).sort((a, b) => a.users - b.users).slice(0, 12);
    bars($("coldList"), cold.map((x) => ({ label: fname(prod, x.f), v: Math.max(x.users, 0.0001), text: x.users ? `${Math.round(x.users / users * 100)}%` : "0", extra: x.uses ? x.uses + " marta" : "hech" })), { cls: "cold", empty: "Barcha funksiyalar faol ishlatilmoqda" });

    bars($("revList"), o.revenue.map((r) => ({ label: r.m, v: r.amount, text: money(r.amount), extra: r.n + " ta" })), { empty: "Hali to'lov yo'q" });
    $("expList").innerHTML = o.expiring.map((e) => `${esc(e.expires)} — <b>${esc(e.name)}</b> ${esc(e.contact || "")} <span class="mono">${esc(e.key_id)}</span>`).join("<br>") || "Yo'q";
    bars($("hostList"), o.hosts.map((h) => ({ label: h.k, v: h.n })));
    bars($("verList"), o.versions.map((h) => ({ label: "v" + h.k, v: h.n })));
    bars($("osList"), o.os.map((h) => ({ label: h.k, v: h.n })));

    // xulosa
    const ins = [];
    const add = (icon, html) => ins.push(`<div class="insight"><i>${icon}</i><div>${html}</div></div>`);
    if (k.pendingRequests) add("💳", `<b>${k.pendingRequests}</b> ta to'lov so'rovi tasdiq kutmoqda — Obunalar bo'limi.`);
    if (o.features[0]) add("🔥", `Eng sevimli funksiya: <b>${esc(fname(prod, o.features[0].feature))}</b> — ${o.features[0].users} ta foydalanuvchi (${Math.round(o.features[0].users / users * 100)}%). Shu yo'nalishni kuchaytiring.`);
    if (o.locks[0]) add("🔒", `DEMO foydalanuvchilar eng ko'p <b>${esc(fname(prod, o.locks[0].feature))}</b> ni ochmoqchi bo'lgan (${o.locks[0].uses} marta, ${o.locks[0].users} kishi) — PRO reklamasida shuni birinchi ko'rsating.`);
    const rising = o.features.filter((f) => f.prev7 >= 5 && f.last7 > f.prev7 * 1.3).slice(0, 2);
    rising.forEach((f) => add("📈", `<b>${esc(fname(prod, f.feature))}</b> ishlatilishi o'smoqda (${f.prev7} → ${f.last7} haftada).`));
    const fading = o.features.filter((f) => f.prev7 >= 5 && f.last7 < f.prev7 * 0.6).slice(0, 2);
    fading.forEach((f) => add("📉", `<b>${esc(fname(prod, f.feature))}</b> kamroq ishlatilmoqda (${f.prev7} → ${f.last7}) — xato yoki noqulaylik bormi, tekshiring.`));
    if (cold.length && k.users >= 5) add("🧊", `Deyarli ishlatilmaydi: ${cold.slice(0, 4).map((x) => "<b>" + esc(fname(prod, x.f)) + "</b>").join(", ")}. Tugmani ko'rinadiganroq qiling yoki ko'rsatma video tayyorlang.`);
    if (k.users >= 10 && k.conversion < 0.05) add("💡", `Konversiya past (${(k.conversion * 100).toFixed(1)}%). DEMO cheklovlarini yoki narxni qayta ko'rib chiqing; 7 kunlik sinov kaliti bering.`);
    if (k.avgSessionMin && k.avgSessionMin < 3 && k.sessions >= 10) add("⏱", `Sessiyalar juda qisqa (${k.avgSessionMin.toFixed(1)} daq) — plagin ochilib, tez yopilmoqda. Birinchi taassurot (standart kit, pattern) ustida ishlang.`);
    if (o.expiring.length) add("⏳", `${o.expiring.length} ta obuna 7 kun ichida tugaydi — eslatma yuboring.`);
    if (o.hosts[0] && o.hosts[0].k !== "?") add("🎛", `Ko'pchilik <b>${esc(o.hosts[0].k)}</b> da ishlaydi — test va qo'llanmalarni shu DAW uchun birinchi qiling.`);
    const bad = fb.feedback.filter((f) => f.rating && f.rating <= 2).length;
    if (bad) add("⚠️", `${bad} ta past baho (1–2 ★) — pastdagi fikrlarni o'qing.`);
    $("insights").innerHTML = ins.join("") || '<p class="sub">Statistika yig\'ilmoqda. Plagin foydalanuvchilari ko\'paygach xulosalar shu yerda chiqadi.</p>';

    $("fbList").innerHTML = fb.feedback.slice(0, 50).map((f) => `<div class="fb">${f.seen ? "" : '<span class="pill p-new">yangi</span> '}<span class="st">${"★".repeat(f.rating || 0)}${"☆".repeat(f.rating ? 5 - f.rating : 0)}</span> ${esc(f.text || "")}<br><small>${esc(ymd(f.created))} · ${esc(f.host || "?")} · v${esc(f.ver || "?")} · ${esc(f.tier || "")} · ${esc(f.device || "")}</small></div>`).join("") || '<p class="sub">Hali fikr yo\'q</p>';
    $("devBody").innerHTML = dv.devices.slice(0, 300).map((d) => `<tr><td class="mono">${esc(d.device)}</td><td>${esc(d.name || "—")}</td><td>${d.tier === "pro" || d.tier === "start" ? '<span class="pill p-act">' + esc(d.tier.toUpperCase()) + "</span>" : '<span class="pill p-exp">DEMO</span>'}</td>` +
      `<td>${esc(d.host || "?")}</td><td>${esc(d.ver || "")}</td><td>${d.sessions}</td><td>${(d.seconds / 3600).toFixed(1)} soat</td><td>${esc(when(d.last_seen))}</td></tr>`).join("") || `<tr><td colspan="8" class="sub">Bo'sh</td></tr>`;
  }
  $("fbSeen").onclick = async () => { try { await api("POST", "/v1/admin/feedback/seen", {}); loadStats(); } catch (e) { alert(e.message); } };

  // ------------------------------------------------------- bridge ----
  window.AZSubs = {
    onTab(tab) { if (tab === "subs") loadSubs(); if (tab === "stats") loadStats(); },
    async saveManual(k) {
      await discoverUrl();
      if (!srv().url || !srv().token) return;
      await api("POST", "/v1/admin/licenses", { key_id: k.k, key: k.key, product: k.p || "azbeats", name: k.u, contact: k.u, device: k.d, tier: k.t, plan: (+new Date(k.e) - +new Date(k.i)) > 100 * 864e5 ? "year" : "month", amount: 0, issued: k.i, expires: k.e });
    },
  };
})();
