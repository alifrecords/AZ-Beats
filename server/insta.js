// =============================================================================
//  Instagram: izohda kalit so'z ("AZ") yozilsa — Direct'ga avtomatik yuklab olish havolasi
//  (Instagram API with Instagram Login: graph.instagram.com, Facebook sahifa shart emas)
//  + AZ BEAT yuklab olish sahifasi (/azbeat) — fayllar serverdan beriladi, yuklashlar hisoblanadi
// =============================================================================
const GRAPH = "https://graph.instagram.com/v21.0";
const RELEASE_REPO = "alifrecords/AZ-MUS";
const RELEASE_PREFIX = "azbeat-v";

export const IG_DEFAULTS = {
  enabled: true,
  keywords: ["AZ"],
  message:
    "Assalomu alaykum! \u{1F3A7} AZ BEAT — beat mashinasi (VST3 / AU).\n" +
    "Yuklab olish: {link}\n\n" +
    "Windows: Cubase, FL Studio, Ableton, Studio One, Reaper\nMac: Logic, GarageBand, Cubase, Ableton\n\n" +
    "Savollar bo'lsa shu yerga yozing.",
  publicReply: true,
  publicTexts: ["Direct'ga yubordik \u{1F4E9}", "Havola Direct'da \u{1F3A7}", "Yubordik, Direct'ni tekshiring \u{1F4E9}"],
  link: "",                 // bo'sh bo'lsa: <server>/azbeat?src=ig
};

// ---------------------------------------------------------------- yordamchilar
const enc = new TextEncoder();
const nowMs = () => Date.now();
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8" } });
async function cfgGetJson(env, k, def) {
  const r = await env.DB.prepare("SELECT v FROM config WHERE k = ?").bind(k).first();
  if (!r) return def;
  try { return JSON.parse(r.v); } catch { return def; }
}
async function cfgPutJson(env, k, v) {
  await env.DB.prepare("INSERT INTO config (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(k, JSON.stringify(v)).run();
}
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hmac256(secret, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
}
function timingSafe(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

// sozlamalar (ochiq qism) va maxfiy qism (token, app secret) alohida saqlanadi
export async function igSettings(env) {
  const s = await cfgGetJson(env, "ig", {});
  return { ...IG_DEFAULTS, ...s, keywords: Array.isArray(s.keywords) && s.keywords.length ? s.keywords : IG_DEFAULTS.keywords,
           publicTexts: Array.isArray(s.publicTexts) && s.publicTexts.length ? s.publicTexts : IG_DEFAULTS.publicTexts };
}
async function igSecret(env) {
  const s = await cfgGetJson(env, "ig_secret", null);
  if (s && s.verifyToken) return s;
  const v = { ...(s || {}), verifyToken: "az-" + randHex(12) };
  await cfgPutJson(env, "ig_secret", v);
  return v;
}

// izoh matnida kalit so'z bormi: "AZ", "az!", "Az 🔥", "АЗ" — alohida so'z sifatida
function normWord(w) { return w.toUpperCase().replace(/А/g, "A").replace(/З/g, "Z"); }
export function matchesKeyword(text, keywords) {
  const words = String(text || "").split(/[^0-9A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ']+/u).filter(Boolean).map(normWord);
  const keys = keywords.map((k) => normWord(String(k).trim())).filter(Boolean);
  return words.some((w) => keys.includes(w)) || keys.includes(normWord(String(text || "").trim().replace(/[^\p{L}\p{N}]+/gu, "")));
}

async function igCall(env, token, path, { method = "GET", body, query } = {}) {
  const u = new URL(GRAPH + path);
  if (query) for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
  const r = await fetch(u, { method, headers: { Authorization: "Bearer " + token, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok || j.error) { const e = new Error((j.error && j.error.message) || "HTTP " + r.status); e.code = j.error && j.error.code; throw e; }
  return j;
}

// ---------------------------------------------------------------- webhook
export async function igHookVerify(env, url) {
  const s = await igSecret(env);
  if (url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === s.verifyToken)
    return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
  return new Response("forbidden", { status: 403 });
}

export async function igHook(req, env, ctx, notify) {
  const raw = await req.text();
  const sec = await igSecret(env);
  if (!sec.appSecret) return new Response("not configured", { status: 503 });
  const sig = (req.headers.get("x-hub-signature-256") || "").replace(/^sha256=/, "");
  if (!sig || !timingSafe(sig, await hmac256(sec.appSecret, raw))) return new Response("bad signature", { status: 401 });
  let data = {}; try { data = JSON.parse(raw); } catch { return new Response("ok"); }
  if (data.object !== "instagram") return new Response("ok");
  const st = await igSettings(env);
  const jobs = [];
  for (const entry of data.entry || []) {
    for (const ch of entry.changes || []) {
      if (ch.field !== "comments" || !ch.value) continue;
      const v = ch.value, from = v.from || {}, media = v.media || {};
      if (!v.id || !from.id) continue;
      if (from.id === String(entry.id) || (sec.igId && from.id === String(sec.igId))) continue;   // o'z izohimiz
      const hit = st.enabled && matchesKeyword(v.text, st.keywords);
      const ins = await env.DB.prepare(
        "INSERT OR IGNORE INTO ig_replies (comment_id, created, user_id, username, media_id, ad_id, ad_title, text, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(String(v.id), nowMs(), String(from.id), String(from.username || ""), String(media.original_media_id || media.id || ""),
             String(media.ad_id || ""), String(media.ad_title || "").slice(0, 120), String(v.text || "").slice(0, 300), hit ? "pending" : "skip").run();
      if (!hit || !ins.meta || ins.meta.changes === 0) continue;   // kalit so'z yo'q yoki takroriy bildirishnoma (reklamada bo'ladi)
      jobs.push(sendReply(env, st, sec, v.id, String(from.id), String(media.ad_id || ""), new URL(req.url).origin, notify));
    }
  }
  if (jobs.length) ctx.waitUntil(Promise.allSettled(jobs));
  return new Response("ok");
}

async function sendReply(env, st, sec, commentId, userId, adId, origin, notify) {
  if (!sec.token || !sec.igId) { await mark(env, commentId, "error", "Instagram tokeni kiritilmagan"); return; }
  // bir odamga 7 kunda bir marta (bir necha marta "AZ" yozsa ham)
  const dup = await env.DB.prepare("SELECT 1 FROM ig_replies WHERE user_id = ? AND status = 'sent' AND created > ? LIMIT 1").bind(userId, nowMs() - 7 * 864e5).first();
  if (dup) { await mark(env, commentId, "dup", ""); return; }
  const link = (st.link || origin + "/azbeat") + ((st.link || "").includes("?") ? "&" : "?") + "src=ig" + (adId ? "&ad=" + encodeURIComponent(adId) : "");
  const text = String(st.message || IG_DEFAULTS.message).replace(/\{link\}/g, link).slice(0, 950);
  try {
    await igCall(env, sec.token, "/" + sec.igId + "/messages", { method: "POST", body: { recipient: { comment_id: commentId }, message: { text } } });
    await mark(env, commentId, "sent", "");
  } catch (e) {
    await mark(env, commentId, "error", e.message);
    if (e.code === 190) await tokenAlarm(env, notify, e.message);
    return;
  }
  if (st.publicReply && st.publicTexts.length) {
    const t = st.publicTexts[Math.floor(Math.random() * st.publicTexts.length)];
    try { await igCall(env, sec.token, "/" + commentId + "/replies", { method: "POST", query: { message: t } }); } catch {}
  }
}
const mark = (env, id, status, err) => env.DB.prepare("UPDATE ig_replies SET status = ?, error = ?, handled = ? WHERE comment_id = ?").bind(status, String(err || "").slice(0, 300), nowMs(), String(id)).run();

async function tokenAlarm(env, notify, msg) {
  const last = await cfgGetJson(env, "ig_alarm", 0);
  if (nowMs() - last < 12 * 3600e3) return;
  await cfgPutJson(env, "ig_alarm", nowMs());
  try { await notify("⚠️ Instagram avto-javob to'xtadi: token eskirgan yoki bekor qilingan.\nAdmin panel → Instagram → yangi token kiriting.\n" + msg); } catch {}
}

// ---------------------------------------------------------------- token (60 kunlik) — haftada bir yangilanadi
export async function igRefreshToken(env) {
  const sec = await igSecret(env);
  if (!sec.token) return { ok: false, error: "token yo'q" };
  const r = await fetch("https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=" + encodeURIComponent(sec.token));
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) return { ok: false, error: (j.error && j.error.message) || "HTTP " + r.status };
  await cfgPutJson(env, "ig_secret", { ...sec, token: j.access_token, tokenExp: nowMs() + (j.expires_in || 5184000) * 1000, refreshed: nowMs() });
  return { ok: true };
}

// ---------------------------------------------------------------- admin
export async function igAdminGet(env, origin) {
  const st = await igSettings(env), sec = await igSecret(env);
  const since = nowMs() - 30 * 864e5;
  const [byStatus, byAd, recent, dl] = await env.DB.batch([
    env.DB.prepare("SELECT status, COUNT(*) n FROM ig_replies WHERE created > ? GROUP BY status").bind(since),
    env.DB.prepare("SELECT ad_title, ad_id, COUNT(*) n, SUM(status = 'sent') sent FROM ig_replies WHERE created > ? AND status != 'skip' GROUP BY ad_id ORDER BY n DESC LIMIT 20").bind(since),
    env.DB.prepare("SELECT created, username, text, ad_title, status, error FROM ig_replies WHERE status != 'skip' ORDER BY created DESC LIMIT 50"),
    env.DB.prepare("SELECT src, os, SUM(n) n FROM downloads WHERE day >= ? GROUP BY src, os ORDER BY n DESC").bind(new Date(since).toISOString().slice(0, 10)),
  ]);
  return {
    ok: true, settings: st,
    account: { connected: !!(sec.token && sec.igId), username: sec.username || "", igId: sec.igId || "", tokenExp: sec.tokenExp || 0, subscribed: !!sec.subscribed, appSecret: !!sec.appSecret },
    webhook: { url: origin + "/v1/ig/hook", verifyToken: sec.verifyToken },
    downloadPage: origin + "/azbeat",
    stats: { byStatus: byStatus.results || [], byAd: byAd.results || [], recent: recent.results || [], downloads: dl.results || [] },
  };
}

export async function igAdminPut(env, b) {
  const cur = await cfgGetJson(env, "ig", {});
  const next = { ...cur };
  if ("enabled" in b) next.enabled = !!b.enabled;
  if (Array.isArray(b.keywords)) next.keywords = b.keywords.map((x) => String(x).trim()).filter(Boolean).slice(0, 10);
  if (typeof b.message === "string") next.message = b.message.slice(0, 900);
  if ("publicReply" in b) next.publicReply = !!b.publicReply;
  if (Array.isArray(b.publicTexts)) next.publicTexts = b.publicTexts.map((x) => String(x).trim()).filter(Boolean).slice(0, 10);
  if (typeof b.link === "string") next.link = b.link.trim().slice(0, 300);
  await cfgPutJson(env, "ig", next);
  return igSettings(env);
}

// token va App Secret: tekshiriladi, akkaunt aniqlanadi, izohlarga obuna yoqiladi
export async function igAdminConnect(env, b) {
  const sec = await igSecret(env);
  const next = { ...sec };
  if (typeof b.appSecret === "string" && b.appSecret.trim()) next.appSecret = b.appSecret.trim();
  if (typeof b.token === "string" && b.token.trim()) {
    const token = b.token.trim();
    const me = await igCall(env, token, "/me", { query: { fields: "user_id,username" } });
    next.token = token; next.igId = String(me.user_id || me.id); next.username = me.username || "";
    next.tokenExp = nowMs() + 60 * 864e5;
  }
  if (!next.token) return { ok: false, error: "Token kiritilmagan" };
  try {
    await igCall(env, next.token, "/" + next.igId + "/subscribed_apps", { method: "POST", query: { subscribed_fields: "comments" } });
    next.subscribed = true; next.subError = "";
  } catch (e) { next.subscribed = false; next.subError = e.message; }
  await cfgPutJson(env, "ig_secret", next);
  if (next.token && !b.token) { /* faqat secret yangilandi */ }
  return { ok: true, username: next.username, igId: next.igId, subscribed: next.subscribed, subError: next.subError || "" };
}

// ---------------------------------------------------------------- AZ BEAT yuklab olish sahifasi
async function latestRelease(env) {
  const c = await cfgGetJson(env, "rel_cache", null);
  if (c && nowMs() - c.t < 30 * 60e3 && c.assets) return c;
  const r = await fetch("https://api.github.com/repos/" + RELEASE_REPO + "/releases?per_page=20", { headers: { "user-agent": "az-server", accept: "application/vnd.github+json" } });
  if (!r.ok) { if (c) return c; throw new Error("GitHub " + r.status); }
  const list = await r.json();
  const rel = list.find((x) => !x.draft && String(x.tag_name).startsWith(RELEASE_PREFIX));
  if (!rel) throw new Error("reliz topilmadi");
  const out = { t: nowMs(), tag: rel.tag_name, version: rel.tag_name.slice(RELEASE_PREFIX.length), assets: {} };
  for (const a of rel.assets || []) {
    if (/windows/i.test(a.name)) out.assets.win = { url: a.browser_download_url, name: a.name, size: a.size };
    if (/mac/i.test(a.name)) out.assets.mac = { url: a.browser_download_url, name: a.name, size: a.size };
  }
  await cfgPutJson(env, "rel_cache", out);
  return out;
}

async function countDownload(env, src, os) {
  const day = new Date(nowMs() + 5 * 3600e3).toISOString().slice(0, 10);
  await env.DB.prepare("INSERT INTO downloads (day, src, os, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, src, os) DO UPDATE SET n = n + 1")
    .bind(day, String(src || "direct").replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || "direct", os).run();
}

export async function downloadFile(env, url) {
  const os = url.searchParams.get("os") === "mac" ? "mac" : "win";
  const rel = await latestRelease(env);
  const a = rel.assets[os];
  if (!a) return new Response("Fayl topilmadi", { status: 404 });
  await countDownload(env, url.searchParams.get("src"), os);
  const r = await fetch(a.url, { headers: { "user-agent": "az-server" }, redirect: "follow" });
  if (!r.ok || !r.body) return new Response("Yuklab bo'lmadi, birozdan keyin urinib ko'ring", { status: 502 });
  const h = new Headers({ "content-type": "application/zip", "content-disposition": `attachment; filename="${a.name}"`, "cache-control": "no-store" });
  const len = r.headers.get("content-length"); if (len) h.set("content-length", len);
  return new Response(r.body, { status: 200, headers: h });
}

export async function downloadPage(env, url) {
  let rel = null; try { rel = await latestRelease(env); } catch {}
  const src = (url.searchParams.get("src") || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 24);
  const q = (os) => "/azbeat/get?os=" + os + (src ? "&src=" + src : "");
  const mb = (a) => (a ? (a.size / 1048576).toFixed(1) + " MB" : "");
  const ver = rel ? rel.version : "";
  const html = `<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AZ BEAT — yuklab olish · Azimxodjayev Music</title>
<meta property="og:title" content="AZ BEAT — beat mashinasi (VST3 / AU)"><meta property="og:description" content="Cubase, FL Studio, Ableton, Logic va boshqa DAW'lar uchun">
<style>
:root{--bg:#0d0e10;--p:#16181c;--l:#272b31;--t:#eceef1;--m:#9aa3ad;--a:#ff4a5a;--g:#3bc9b0}
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(900px 500px at 50% -120px,#3a1218,var(--bg));color:var(--t);font:15px/1.5 -apple-system,Segoe UI,Inter,Roboto,sans-serif;display:flex;justify-content:center}
.w{width:100%;max-width:560px;padding:40px 20px 60px}
.logo{display:flex;align-items:center;gap:12px}.mk{width:46px;height:46px;border-radius:12px;background:linear-gradient(145deg,#ff5d6c,#c3121f);display:grid;place-items:center;font-weight:800;letter-spacing:.5px;box-shadow:0 8px 24px #ff2a4040}
h1{margin:0;font-size:26px;letter-spacing:.3px}.sub{color:var(--m);font-size:12px;letter-spacing:2.5px;text-transform:uppercase}
.card{background:var(--p);border:1px solid var(--l);border-radius:16px;padding:20px;margin-top:22px}
.btn{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:16px 18px;border-radius:12px;border:1px solid var(--l);background:#1d2025;color:var(--t);text-decoration:none;font-weight:650;font-size:16px;margin-top:10px}
.btn.main{background:linear-gradient(180deg,#ff5463,#d81b2c);border-color:#ff6a77}.btn small{font-weight:500;color:#ffffffb0;font-size:12px}
ul{margin:8px 0 0;padding-left:18px;color:#c9cfd6}li{margin:4px 0}.m{color:var(--m);font-size:13px}a.tg{color:var(--g)}
</style></head><body><div class="w">
<div class="logo"><div class="mk">AZ</div><div><h1>AZ BEAT ${ver ? `<span class="m" style="font-size:14px">v${ver}</span>` : ""}</h1><div class="sub">Azimxodjayev Music</div></div></div>
<p style="margin-top:18px;color:#c9cfd6">Beat mashinasi — 20 pad, step-sekvenser, mikser va master imager. DAW tempiga sinxron chaladi, patternni MIDI qilib trekka sudrab tashlaysiz.</p>
<div class="card">
<a class="btn" id="bw" href="${q("win")}">⬇ Windows (VST3) <small>${mb(rel && rel.assets.win)}</small></a>
<a class="btn" id="bm" href="${q("mac")}">⬇ macOS (AU + VST3) <small>${mb(rel && rel.assets.mac)}</small></a>
<p class="m" style="margin:12px 0 0">Windows: Cubase, FL Studio, Ableton, Studio One, Reaper · Mac: Logic, GarageBand, Cubase, Ableton</p>
</div>
<div class="card"><b>O'rnatish</b><ul>
<li><b>Windows:</b> ZIP ichidagi <b>Setup.exe</b> ni ishga tushiring — VST3 o'zi o'rnatiladi. DAW'da plaginlarni qayta skanerlang.</li>
<li><b>Mac:</b> ZIP ichidagi <b>ORNATISH.txt</b> dagi qadamlarni bajaring (Logic uchun AU).</li>
<li>DEMO rejimda bepul ishlaydi; PRO obunani plagin ichidan olasiz.</li></ul></div>
<p class="m" style="margin-top:22px">Savollar: <a class="tg" href="https://t.me/Mashhurbek_Azimxodjayev">@Mashhurbek_Azimxodjayev</a> · Kanal: <a class="tg" href="https://t.me/alifrecords">@alifrecords</a></p>
</div>
<script>(function(){var mac=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);var a=document.getElementById(mac?"bm":"bw");a.classList.add("main");a.parentNode.insertBefore(a,a.parentNode.firstChild);})();</script>
</body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
}
