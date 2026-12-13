// =============================================================================
//  AZ server — serverda kalit imzolash va Telegram orqali to'lovni tasdiqlash
//
//  · Maxfiy imzo kaliti admin paneldan bir marta yuklanadi va D1'da ADMIN_TOKEN'dan
//    hosil qilingan AES-GCM kalit bilan shifrlangan holda saqlanadi.
//  · Foydalanuvchi to'lov sahifasida chek rasmini yuklaydi → rasm admin Telegramiga
//    "✅ Tasdiqlash / ❌ Rad etish" tugmalari bilan keladi → tugma bosilsa server kalitni
//    imzolaydi va obunani yozadi → plagin /v1/claim orqali o'zi faollashadi.
//  · Admin chati bot havolasi orqali ulanadi: t.me/<bot>?start=link_<bir martalik kod>
// =============================================================================

const enc = new TextEncoder();

// ------------------------------------------------------------ RSA (license.js bilan bir xil)
function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
function bytesToB64url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const bigBE = (bytes) => { let x = 0n; for (const b of bytes) x = (x << 8n) | BigInt(b); return x; };
const bigLE = (bytes) => { let x = 0n; for (let i = bytes.length - 1; i >= 0; i--) x = (x << 8n) | BigInt(bytes[i]); return x; };
function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = (r * b) % m; e >>= 1n; b = (b * b) % m; } return r; }
async function sha256LE(bytes) { return bigLE(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))); }

export function publicText(jwk) { return bigBE(b64urlToBytes(jwk.e)).toString(16) + "," + bigBE(b64urlToBytes(jwk.n)).toString(16); }

export async function signKey(jwk, payload, prefix = "AZB1") {
  const n = bigBE(b64urlToBytes(jwk.n)), d = bigBE(b64urlToBytes(jwk.d));
  const bytes = enc.encode(JSON.stringify(payload));
  const s = modPow(await sha256LE(bytes), d, n);
  return prefix + "." + bytesToB64url(bytes) + "." + s.toString(16);
}
async function verifyWith(jwk, key) {
  const [, p, sig] = key.split(".");
  const n = bigBE(b64urlToBytes(jwk.n)), e = bigBE(b64urlToBytes(jwk.e));
  return modPow(BigInt("0x" + sig), e, n) === (await sha256LE(b64urlToBytes(p)));
}

// ------------------------------------------------------------ kalit nomi: BT-ALIJON-2612-7F3A
const CYR = { а: "a", б: "b", в: "v", г: "g", ғ: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", қ: "q", л: "l", м: "m", н: "n", о: "o", ў: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ҳ: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya" };
export function makeKeyId(product, name) {
  const words = String(name || "").trim().split(/\s+/);
  const t = (words[0] && words[0].length >= 3 ? words[0] : words.slice(0, 2).join("")).toLowerCase().replace(/[а-яёўқғҳ]/g, (c) => CYR[c] ?? "");
  const slug = t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "USER";
  const code = product === "azbeat" ? "BT" : product === "bundle" ? "AZ" : "BS";
  const r = new Uint8Array(2); crypto.getRandomValues(r);
  const ym = new Date(Date.now() + 5 * 3600e3).toISOString().slice(2, 7).replace("-", "");
  return `${code}-${slug}-${ym}-${Array.from(r, (x) => x.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

// ------------------------------------------------------------ shifrlangan saqlash (D1 config)
async function aesKey(env) {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode("azsk|" + env.ADMIN_TOKEN));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function cfgGet(env, k) { const r = await env.DB.prepare("SELECT v FROM config WHERE k = ?").bind(k).first(); return r ? r.v : null; }
async function cfgSet(env, k, v) { await env.DB.prepare("INSERT INTO config (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(k, v).run(); }

export async function saveSigningKey(env, jwk) {
  if (!jwk || !jwk.n || !jwk.d || !jwk.e) throw new Error("Bu maxfiy kalit emas");
  const test = await signKey(jwk, { t: "test", r: Math.random() });
  if (!(await verifyWith(jwk, test))) throw new Error("Kalit buzilgan (imzo tekshiruvidan o'tmadi)");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env), enc.encode(JSON.stringify({ n: jwk.n, e: jwk.e, d: jwk.d }))));
  await cfgSet(env, "sk", JSON.stringify({ iv: bytesToB64url(iv), ct: bytesToB64url(ct) }));
  return publicText(jwk);
}
export async function loadSigningKey(env) {
  const v = await cfgGet(env, "sk");
  if (!v) return null;
  try {
    const { iv, ct } = JSON.parse(v);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64urlToBytes(iv) }, await aesKey(env), b64urlToBytes(ct));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch { return null; }
}

// ------------------------------------------------------------ Telegram API
async function tgCall(env, method, body) {
  if (!env.TG_BOT_TOKEN) return { ok: false, description: "TG_BOT_TOKEN yo'q" };
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/${method}`, body instanceof FormData
      ? { method: "POST", body } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    return await r.json();
  } catch (e) { return { ok: false, description: String(e && e.message) }; }
}
export async function adminChat(env) { return env.TG_CHAT_ID || (await cfgGet(env, "tg_admin")); }
export async function tgNotify(env, text, buttons) {
  const chat = await adminChat(env);
  if (!env.TG_BOT_TOKEN || !chat) return;
  await tgCall(env, "sendMessage", { chat_id: chat, text, disable_web_page_preview: true, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}) });
}
export const approveButtons = (id) => [[{ text: "✅ Tasdiqlash", callback_data: "ok:" + id }, { text: "❌ Rad etish", callback_data: "no:" + id }]];

async function hookSecret(env) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("aztg|" + env.ADMIN_TOKEN)));
  return Array.from(h.slice(0, 20), (x) => x.toString(16).padStart(2, "0")).join("");
}

// webhook o'rnatish (deploy'dan keyin avtomatik chaqiriladi). Botda boshqa webhook bo'lsa, force'siz tegmaydi.
export async function tgSetup(env, origin, force) {
  const me = await tgCall(env, "getMe");
  if (!me.ok) return { ok: false, error: "Bot tokeni ishlamadi: " + (me.description || "") };
  const url = origin + "/v1/tg/hook";
  const info = await tgCall(env, "getWebhookInfo");
  const prev = info.ok ? info.result.url : "";
  if (prev && prev !== url && !force) return { ok: false, bot: me.result.username, conflict: prev, error: "Botda boshqa webhook bor — force=1 bilan almashtiring" };
  const set = await tgCall(env, "setWebhook", { url, secret_token: await hookSecret(env), allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
  await cfgSet(env, "tg_bot", me.result.username);
  return { ok: !!set.ok, bot: me.result.username, previous: prev || null, admin: !!(await adminChat(env)), error: set.ok ? undefined : set.description };
}

export async function tgLink(env) {
  const r = crypto.getRandomValues(new Uint8Array(8));
  const code = Array.from(r, (x) => x.toString(16).padStart(2, "0")).join("");
  await cfgSet(env, "tg_link", JSON.stringify({ code, exp: Date.now() + 30 * 60000 }));
  let bot = await cfgGet(env, "tg_bot");
  if (!bot) { const me = await tgCall(env, "getMe"); bot = me.ok ? me.result.username : null; if (bot) await cfgSet(env, "tg_bot", bot); }
  if (!bot) throw new Error("Bot tokeni sozlanmagan");
  return { url: `https://t.me/${bot}?start=link_${code}`, bot };
}

export async function tgStatus(env) {
  return { bot: await cfgGet(env, "tg_bot"), admin: !!(await adminChat(env)), signing: !!(await cfgGet(env, "sk")), token: !!env.TG_BOT_TOKEN };
}

// chek rasmini adminga yuborish
export async function sendReceipt(env, reqRow, plan, title, file, money) {
  const chat = await adminChat(env);
  if (!env.TG_BOT_TOKEN || !chat) throw new Error("Telegram hali ulanmagan — chekni @Mashhurbek_Azimxodjayev ga yuboring");
  const fd = new FormData();
  fd.append("chat_id", String(chat));
  fd.append("caption",
    `🧾 Chek: ${reqRow.id}\n${title} — ${plan ? plan.name : reqRow.plan} — ${money(reqRow.amount)}\n` +
    `Ism: ${reqRow.name}\nAloqa: ${reqRow.contact}\nQurilma: ${reqRow.device}${reqRow.note ? "\nIzoh: " + reqRow.note : ""}\n\n` +
    `Bank SMS / ilovada pul tushganini tekshiring, keyin tugmani bosing.`);
  fd.append("photo", file, "chek.jpg");
  fd.append("reply_markup", JSON.stringify({ inline_keyboard: approveButtons(reqRow.id) }));
  const r = await tgCall(env, "sendPhoto", fd);
  if (!r.ok) throw new Error("Telegramga yuborilmadi: " + (r.description || ""));
}

// webhook: tugmalar va admin ulanishi. approve / reject — worker.js dagi funksiyalar
export async function tgHook(req, env, { approve, reject }) {
  if (req.headers.get("x-telegram-bot-api-secret-token") !== (await hookSecret(env))) return new Response("forbidden", { status: 403 });
  const u = await req.json().catch(() => ({}));
  const admin = String((await adminChat(env)) || "");

  if (u.message && u.message.text) {
    const chat = String(u.message.chat.id), text = u.message.text.trim();
    const m = text.match(/^\/start\s+link_([0-9a-f]{16})$/);
    if (m) {
      const l = JSON.parse((await cfgGet(env, "tg_link")) || "{}");
      if (l.code === m[1] && l.exp > Date.now()) {
        await cfgSet(env, "tg_admin", chat);
        await cfgSet(env, "tg_link", "{}");
        await tgCall(env, "sendMessage", { chat_id: chat, text: "✅ Siz AZ BEATS admini sifatida ulandingiz.\nTo'lov so'rovlari va cheklar shu yerga keladi — pul tushganini tekshirib \"✅ Tasdiqlash\"ni bosing." });
      } else {
        await tgCall(env, "sendMessage", { chat_id: chat, text: "Havola eskirgan. Admin panel → Obunalar → \"Telegram'ni ulash\"ni qayta bosing." });
      }
    } else if (chat === admin) {
      await tgCall(env, "sendMessage", { chat_id: chat, text: "Admin rejimi. Yangi to'lov so'rovlari va cheklar shu yerga tugmalar bilan keladi." });
    } else if (text.startsWith("/start")) {
      await tgCall(env, "sendMessage", { chat_id: chat, text: "Assalomu alaykum! Azimxodjayev Music.\nKanal: https://t.me/alifrecords\nBuyurtma va savollar: @Mashhurbek_Azimxodjayev", disable_web_page_preview: true });
    }
    return new Response("ok");
  }

  const cq = u.callback_query;
  if (cq && cq.data) {
    const chat = String(cq.message && cq.message.chat && cq.message.chat.id);
    const answer = (text) => tgCall(env, "answerCallbackQuery", { callback_query_id: cq.id, text, show_alert: text.length > 60 });
    if (!admin || chat !== admin) { await answer("Ruxsat yo'q"); return new Response("ok"); }
    const [act, id] = cq.data.split(":");
    let result;
    try {
      result = act === "ok" ? "✅ TASDIQLANDI — " + (await approve(id)) : (await reject(id), "❌ Rad etildi");
    } catch (e) { result = "⚠️ " + e.message; }
    await answer(result.slice(0, 190));
    if (result.startsWith("⚠️")) return new Response("ok");   // xato: tugmalar qoladi, qayta urinish mumkin
    // xabardagi tugmalarni olib tashlab, natijani yozish
    const m = cq.message;
    const base = (m.caption || m.text || "").split("\n\n")[0];
    const fields = { chat_id: m.chat.id, message_id: m.message_id, reply_markup: { inline_keyboard: [] } };
    if (m.photo) await tgCall(env, "editMessageCaption", { ...fields, caption: base + "\n\n" + result });
    else await tgCall(env, "editMessageText", { ...fields, text: base + "\n\n" + result });
  }
  return new Response("ok");
}

// ------------------------------------------------------------ sog'liq tekshiruvi (admin)
export async function tgHealth(env) {
  const out = { token: !!env.TG_BOT_TOKEN, admin: !!(await adminChat(env)), bot: await cfgGet(env, "tg_bot"), webhook: null, webhookError: null, pending: 0 };
  if (env.TG_BOT_TOKEN) {
    const me = await tgCall(env, "getMe");
    out.botOk = !!me.ok; if (me.ok) out.bot = me.result.username;
    const w = await tgCall(env, "getWebhookInfo");
    if (w.ok) { out.webhook = w.result.url || null; out.webhookError = w.result.last_error_message || null; out.pending = w.result.pending_update_count || 0; }
  }
  const jwk = await loadSigningKey(env);
  out.signing = !!jwk;
  out.signingPublic = jwk ? publicText(jwk) : null;
  if (jwk) { const t = await signKey(jwk, { t: "health", r: Math.random() }); out.signVerify = await verifyWith(jwk, t); }
  return out;
}
