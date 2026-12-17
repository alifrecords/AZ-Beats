// =============================================================================
//  AZ BEATS / AZ BEAT server — Azimxodjayev Music (Cloudflare Worker + D1)
//
//  Public (plug-ins, pay page):
//    GET  /v1/plans?p=azbeat            tariflar, narxlar, to'lov rekvizitlari
//    POST /v1/request                   to'lov so'rovi (ism, aloqa, qurilma, tarif)
//    GET  /v1/claim?d=DEVICE&p=azbeat   admin tasdiqlagan kalitni plagin o'zi oladi
//    POST /v1/check                     onlayn tekshiruv (kalit holati + server sanasi)
//    POST /v1/events                    foydalanish statistikasi (funksiya -> son)
//    POST /v1/feedback                  foydalanuvchi fikri (baho + matn)
//    GET  /v1/revoked?p=azbeat          bekor qilingan kalitlar
//  Admin (Authorization: Bearer <ADMIN_TOKEN>):
//    GET  /v1/admin/overview?p=&days=   KPI, grafiklar, funksiyalar, qulflar, DAW'lar
//    GET  /v1/admin/requests?status=    to'lov so'rovlari
//    POST /v1/admin/requests/reject     {id}
//    GET  /v1/admin/licenses?p=         obunalar
//    POST /v1/admin/licenses            admin brauzerida imzolangan kalitni saqlash
//    POST /v1/admin/licenses/revoke     {key_id}
//    GET  /v1/admin/devices?p=&days=    qurilmalar
//    GET  /v1/admin/feedback?p=         fikrlar   POST /v1/admin/feedback/seen
//    GET|PUT /v1/admin/config           narxlar, karta, Telegram
//
//  Kalitlar faqat admin brauzerida (maxfiy RSA kalit) imzolanadi — server imzolay olmaydi.
// =============================================================================

import { igHook, igHookVerify, igAdminGet, igAdminPut, igAdminConnect, igRefreshToken, downloadPage, downloadFile } from "./insta.js";
import { signKey, makeKeyId, saveSigningKey, loadSigningKey, tgNotify, approveButtons, tgSetup, tgLink, tgStatus, sendReceipt, tgHook, tgHealth } from "./tg.js";

const PRODUCTS = ["azbeat", "azbeats"];
const TZ_OFFSET_MS = 5 * 3600 * 1000; // Toshkent vaqti (UTC+5)

const DEFAULT_CONFIG = {
  products: {
    azbeat: {
      title: "AZ BEAT",
      plans: [
        { id: "month", tier: "pro", name: "PRO · 1 oy", days: 30, price: 35000 },
        { id: "year", tier: "pro", name: "PRO · 1 yil", days: 365, price: 350000 },
      ],
      perks: ["20 ta pad (DEMO: 8 ta)", "Slice loop va Pattern → MIDI", "Humanize, M.A.R.I.O., barcha uslublar",
              "O'z sample'laringiz va kitlarni saqlash", "12 ta pattern sloti (DEMO: 2 ta)",
              "AZ SYNTH: Lead, Pluck, Arp, Keys, cheksiz variant, MIDI → DAW",
              "AZ SYNTH: 16 tagacha trek, o'z audio sample'laringiz, Nexus / Spire / Serum kabi VST instrumentlar"],
    },
    azbeats: {
      title: "AZ BEATS",
      plans: [
        { id: "start", tier: "start", name: "Start · 1 oy", days: 30, price: 25000 },
        { id: "month", tier: "pro", name: "PRO · 1 oy", days: 30, price: 50000 },
        { id: "year", tier: "pro", name: "PRO · 1 yil", days: 365, price: 300000 },
      ],
      perks: ["Butun kutubxona", "AZ Modernize", "Yangiliklarga erta kirish"],
    },
  },
  payment: {
    card: "",
    holder: "",
    note: "To'lov izohiga ismingizni yozing. Chekni Telegram orqali yuboring.",
    telegram: "@Mashhurbek_Azimxodjayev",
  },
};

// ----------------------------------------------------------------- helpers
const now = () => Date.now();
const dayOf = (ms) => new Date(ms + TZ_OFFSET_MS).toISOString().slice(0, 10);
const today = () => dayOf(now());
const addDays = (ymd, n) => { const t = new Date(ymd + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

function cors(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    ...extra,
  };
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: cors({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }) });
}
const bad = (msg, status = 400) => json({ ok: false, error: msg }, status);

const str = (v, max = 200) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const product = (p) => (PRODUCTS.includes(p) ? p : null);
function normDevice(s) {
  const c = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-HJ-NP-Z2-9]{10}$/.test(c) ? c.slice(0, 5) + "-" + c.slice(5) : null;
}
const FEATURE_RE = /^[a-z0-9:_.\-]{1,48}$/i;

async function body(req) {
  const len = +(req.headers.get("content-length") || 0);
  if (len > 64 * 1024) throw new Error("too large");
  const t = await req.text();
  if (t.length > 64 * 1024) throw new Error("too large");
  return t ? JSON.parse(t) : {};
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function randomId(prefix) {
  const b = new Uint8Array(3);
  crypto.getRandomValues(b);
  const d = today().slice(2).replace(/-/g, "");
  return prefix + d + "-" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
}

async function getConfig(env) {
  const row = await env.DB.prepare("SELECT v FROM config WHERE k = 'main'").first();
  let c = {};
  try { c = row ? JSON.parse(row.v) : {}; } catch {}
  // deep-ish merge with defaults so new fields appear after updates
  const out = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  if (c.payment) Object.assign(out.payment, c.payment);
  if (c.products) for (const p of PRODUCTS) if (c.products[p]) Object.assign(out.products[p], c.products[p]);
  return out;
}

async function telegram(env, text, buttons) { try { await tgNotify(env, text, buttons); } catch {} }
const money = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " so'm";

async function touchDevice(env, p, d, info) {
  const t = now();
  await env.DB.prepare(
    `INSERT INTO devices (device, product, first_seen, last_seen, ver, host, os, tier, key_id, sessions, seconds)
     VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
     ON CONFLICT (device, product) DO UPDATE SET last_seen = ?3,
       ver = COALESCE(NULLIF(?4, ''), ver), host = COALESCE(NULLIF(?5, ''), host), os = COALESCE(NULLIF(?6, ''), os),
       tier = COALESCE(NULLIF(?7, ''), tier), key_id = ?8,
       sessions = sessions + ?9, seconds = seconds + ?10`
  ).bind(d, p, t, str(info.v, 20), str(info.h, 60), str(info.os, 60), str(info.t, 10), str(info.k, 60) || null,
         Math.max(0, Math.min(1000, info.sessions | 0)), Math.max(0, Math.min(30 * 86400, info.seconds | 0))).run();
}

// ----------------------------------------------------------------- public
async function plans(env, url) {
  const p = product(url.searchParams.get("p")) || "azbeat";
  const c = await getConfig(env);
  return json({ ok: true, product: p, title: c.products[p].title, plans: c.products[p].plans, perks: c.products[p].perks || [], payment: c.payment, date: today() });
}

async function createRequest(env, req) {
  const b = await body(req);
  const p = product(b.p);
  const d = normDevice(b.d);
  const name = str(b.name, 60), contact = str(b.contact, 60), note = str(b.note, 300);
  if (!p) return bad("Mahsulot noto'g'ri");
  if (!d) return bad("Qurilma ID noto'g'ri (plagindagi 10 belgili ID)");
  if (name.length < 2) return bad("Ismingizni yozing");
  if (contact.length < 4) return bad("Telefon yoki @telegram yozing");
  const c = await getConfig(env);
  const plan = c.products[p].plans.find((x) => x.id === b.plan);
  if (!plan) return bad("Tarif noto'g'ri");

  const pending = await env.DB.prepare("SELECT COUNT(*) n FROM requests WHERE device = ? AND status = 'new'").bind(d).first();
  if (pending && pending.n >= 5) return bad("Bu qurilmadan juda ko'p so'rov bor. Admin javobini kuting.", 429);

  const id = randomId("R");
  await env.DB.prepare(
    "INSERT INTO requests (id, created, product, plan, amount, name, contact, device, note) VALUES (?,?,?,?,?,?,?,?,?)"
  ).bind(id, now(), p, plan.id, plan.price | 0, name, contact, d, note).run();

  await telegram(env,
    `🆕 To'lov so'rovi ${id}\n${c.products[p].title} — ${plan.name} — ${money(plan.price)}\n` +
    `Ism: ${name}\nAloqa: ${contact}\nQurilma: ${d}${note ? "\nIzoh: " + note : ""}\n\n` +
    `Chek rasmi alohida keladi. Pul tushganini tekshirib tugmani bosing.`, approveButtons(id));
  return json({ ok: true, id, amount: plan.price, payment: c.payment });
}

async function claim(env, url) {
  const p = product(url.searchParams.get("p"));
  const d = normDevice(url.searchParams.get("d"));
  if (!p || !d) return bad("p / d kerak");
  const lic = await env.DB.prepare(
    `SELECT key, key_id, expires FROM licenses
      WHERE (product = ?1 OR product = 'bundle') AND status = 'active' AND expires >= ?2 AND (',' || device || ',') LIKE ?3
      ORDER BY expires DESC LIMIT 1`
  ).bind(p, today(), "%," + d + ",%").first();
  if (lic) return json({ ok: true, key: lic.key, key_id: lic.key_id, expires: lic.expires });
  const req = await env.DB.prepare("SELECT id, created FROM requests WHERE device = ? AND product = ? AND status = 'new' ORDER BY created DESC LIMIT 1").bind(d, p).first();
  return json({ ok: true, key: null, pending: !!req, request: req ? req.id : null });
}

async function check(env, req) {
  const b = await body(req);
  const p = product(b.p);
  const d = normDevice(b.d);
  if (!p || !d) return bad("p / d kerak");
  let status = "none", expires = null;
  const k = str(b.k, 60);
  if (k) {
    const lic = await env.DB.prepare("SELECT status, expires FROM licenses WHERE key_id = ?").bind(k).first();
    if (!lic) status = "unknown";               // kalit serverga yozilmagan (eski, qo'lda berilgan)
    else {
      status = lic.status === "revoked" ? "revoked" : lic.expires < today() ? "expired" : "active";
      expires = lic.expires;
      await env.DB.prepare("UPDATE licenses SET last_check = ? WHERE key_id = ?").bind(now(), k).run();
    }
  }
  await touchDevice(env, p, d, { v: b.v, h: b.h, os: b.os, t: b.t, k });
  const rev = await env.DB.prepare("SELECT key_id FROM licenses WHERE status = 'revoked' AND (product = ? OR product = 'bundle')").bind(p).all();
  return json({ ok: true, date: today(), status, expires, revoked: (rev.results || []).map((r) => r.key_id) });
}

async function events(env, req) {
  const b = await body(req);
  const p = product(b.p);
  const d = normDevice(b.d);
  if (!p || !d) return bad("p / d kerak");
  const ev = b.ev && typeof b.ev === "object" ? b.ev : {};
  const day = today();
  const stmts = [];
  let n = 0;
  for (const [f, c] of Object.entries(ev)) {
    if (!FEATURE_RE.test(f) || ++n > 150) continue;
    const cnt = Math.max(0, Math.min(1000000, Math.round(+c || 0)));
    if (!cnt) continue;
    stmts.push(env.DB.prepare(
      "INSERT INTO usage (day, product, device, feature, count) VALUES (?,?,?,?,?) ON CONFLICT (day, product, device, feature) DO UPDATE SET count = count + excluded.count"
    ).bind(day, p, d, f.toLowerCase(), cnt));
  }
  if (stmts.length) await env.DB.batch(stmts);
  await touchDevice(env, p, d, { v: b.v, h: b.h, os: b.os, t: b.t, k: b.k, sessions: ev.session, seconds: ev.time });
  return json({ ok: true, stored: stmts.length });
}

async function feedback(env, req) {
  const b = await body(req);
  const p = product(b.p);
  const d = normDevice(b.d);
  if (!p) return bad("p kerak");
  const rating = Math.max(0, Math.min(5, b.r | 0)) || null;
  const text = str(b.text, 1000);
  if (!rating && !text) return bad("Baho yoki matn kerak");
  await env.DB.prepare("INSERT INTO feedback (created, product, device, key_id, tier, rating, text, ver, host) VALUES (?,?,?,?,?,?,?,?,?)")
    .bind(now(), p, d, str(b.k, 60) || null, str(b.t, 10), rating, text, str(b.v, 20), str(b.h, 60)).run();
  await telegram(env, `💬 Fikr (${p.toUpperCase()}${rating ? ", " + "★".repeat(rating) : ""})\n${text || ""}\nDAW: ${str(b.h, 60) || "?"} · ${d || ""}`);
  return json({ ok: true });
}

async function revoked(env, url) {
  const p = product(url.searchParams.get("p")) || "azbeat";
  const r = await env.DB.prepare("SELECT key_id FROM licenses WHERE status = 'revoked' AND (product = ? OR product = 'bundle')").bind(p).all();
  return json({ ok: true, date: today(), revoked: (r.results || []).map((x) => x.key_id) });
}

// ----------------------------------------------------------------- admin
async function overview(env, url) {
  const p = product(url.searchParams.get("p")) || "azbeat";
  const days = Math.max(1, Math.min(365, +url.searchParams.get("days") || 30));
  const t = today();
  const since = addDays(t, -(days - 1));
  const sinceMs = now() - days * 86400000;
  const DB = env.DB;

  const [dau, feats, subs, hosts, vers, oses, expiring, rev, reqs, fb, seen, paidSeen, perDay] = await DB.batch([
    DB.prepare("SELECT day, COUNT(DISTINCT device) users, SUM(CASE WHEN feature='session' THEN count ELSE 0 END) sessions FROM usage WHERE product=? AND day>=? GROUP BY day ORDER BY day").bind(p, since),
    DB.prepare("SELECT feature, SUM(count) uses, COUNT(DISTINCT device) users FROM usage WHERE product=? AND day>=? GROUP BY feature ORDER BY uses DESC").bind(p, since),
    DB.prepare("SELECT plan, tier, COUNT(*) n, SUM(amount) amount FROM licenses WHERE (product=? OR product='bundle') AND status='active' AND expires>=? GROUP BY plan, tier").bind(p, t),
    DB.prepare("SELECT COALESCE(host,'?') k, COUNT(*) n FROM devices WHERE product=? AND last_seen>=? GROUP BY k ORDER BY n DESC").bind(p, sinceMs),
    DB.prepare("SELECT COALESCE(ver,'?') k, COUNT(*) n FROM devices WHERE product=? AND last_seen>=? GROUP BY k ORDER BY n DESC").bind(p, sinceMs),
    DB.prepare("SELECT COALESCE(os,'?') k, COUNT(*) n FROM devices WHERE product=? AND last_seen>=? GROUP BY k ORDER BY n DESC").bind(p, sinceMs),
    DB.prepare("SELECT key_id, name, contact, device, plan, expires FROM licenses WHERE (product=? OR product='bundle') AND status='active' AND expires>=? AND expires<=? ORDER BY expires").bind(p, t, addDays(t, 7)),
    DB.prepare("SELECT substr(issued,1,7) m, SUM(amount) amount, COUNT(*) n FROM licenses WHERE (product=? OR product='bundle') GROUP BY m ORDER BY m DESC LIMIT 12").bind(p),
    DB.prepare("SELECT COUNT(*) n FROM requests WHERE product=? AND status='new'").bind(p),
    DB.prepare("SELECT AVG(rating) avg, COUNT(*) n, SUM(CASE WHEN seen=0 THEN 1 ELSE 0 END) unseen FROM feedback WHERE product=? AND created>=?").bind(p, sinceMs),
    DB.prepare("SELECT COUNT(*) n, SUM(sessions) s, SUM(seconds) sec FROM devices WHERE product=? AND last_seen>=?").bind(p, sinceMs),
    DB.prepare("SELECT COUNT(*) n FROM devices WHERE product=? AND last_seen>=? AND tier IN ('pro','start')").bind(p, sinceMs),
    DB.prepare("SELECT feature, day, SUM(count) uses FROM usage WHERE product=? AND day>=? AND feature NOT LIKE 'lock:%' AND feature NOT IN ('session','time') GROUP BY feature, day").bind(p, since),
  ]);

  const subRows = subs.results || [];
  const active = subRows.reduce((a, r) => a + r.n, 0);
  const mrr = subRows.reduce((a, r) => a + (r.plan === "year" ? r.amount / 12 : r.amount), 0);
  const featRows = feats.results || [];
  const sessions = featRows.find((f) => f.feature === "session");
  const time = featRows.find((f) => f.feature === "time");
  const users = (seen.results[0] || {}).n || 0;
  const paid = (paidSeen.results[0] || {}).n || 0;

  // last 7 days vs previous 7 days per feature: is it growing or fading?
  const d7 = addDays(t, -6), d14 = addDays(t, -13);
  const trend = {};
  for (const r of perDay.results || []) {
    const x = (trend[r.feature] ||= { last7: 0, prev7: 0 });
    if (r.day >= d7) x.last7 += r.uses; else if (r.day >= d14) x.prev7 += r.uses;
  }

  return json({
    ok: true, product: p, days, since, today: t,
    kpi: {
      activeSubs: active, mrr: Math.round(mrr), users, paidUsers: paid, demoUsers: Math.max(0, users - paid),
      conversion: users ? paid / users : 0,
      sessions: sessions ? sessions.uses : 0,
      avgSessionMin: sessions && time && sessions.uses ? time.uses / sessions.uses / 60 : 0,
      pendingRequests: (reqs.results[0] || {}).n || 0,
      feedbackAvg: (fb.results[0] || {}).avg || null, feedbackCount: (fb.results[0] || {}).n || 0, feedbackUnseen: (fb.results[0] || {}).unseen || 0,
    },
    dau: dau.results || [],
    features: featRows.filter((f) => !f.feature.startsWith("lock:") && f.feature !== "session" && f.feature !== "time")
                      .map((f) => ({ ...f, ...(trend[f.feature] || { last7: 0, prev7: 0 }) })),
    locks: featRows.filter((f) => f.feature.startsWith("lock:")).map((f) => ({ ...f, feature: f.feature.slice(5) })),
    subs: subRows, hosts: hosts.results || [], versions: vers.results || [], os: oses.results || [],
    expiring: expiring.results || [], revenue: rev.results || [],
  });
}

async function adminRequests(env, url) {
  const st = url.searchParams.get("status") || "new";
  const q = st === "all"
    ? env.DB.prepare("SELECT r.*, COALESCE(c.count, 0) receipt FROM requests r LEFT JOIN receipts c ON c.request_id = r.id ORDER BY r.created DESC LIMIT 300")
    : env.DB.prepare("SELECT r.*, COALESCE(c.count, 0) receipt FROM requests r LEFT JOIN receipts c ON c.request_id = r.id WHERE r.status = ? ORDER BY r.created DESC LIMIT 300").bind(st);
  return json({ ok: true, requests: (await q.all()).results || [] });
}

// serverda imzolab tasdiqlash (Telegram tugmasi yoki admin panel)
async function approveById(env, id) {
  const r = await env.DB.prepare("SELECT * FROM requests WHERE id = ?").bind(str(id, 40)).first();
  if (!r) throw new Error("So'rov topilmadi");
  if (r.status === "approved") return `${r.key_id} (avval tasdiqlangan)`;
  if (r.status === "rejected") throw new Error("Bu so'rov rad etilgan");
  const jwk = await loadSigningKey(env);
  if (!jwk) throw new Error("Imzo kaliti serverga yuklanmagan: Admin panel → Obunalar → \"Kalitni serverga yuklash\"");
  const c = await getConfig(env);
  const plan = c.products[r.product].plans.find((x) => x.id === r.plan) || { id: r.plan, tier: "pro", days: 30, price: r.amount };
  const t = today();
  const cur = await env.DB.prepare(
    `SELECT expires FROM licenses WHERE (product = ?1 OR product = 'bundle') AND status = 'active' AND expires >= ?2 AND (',' || device || ',') LIKE ?3 ORDER BY expires DESC LIMIT 1`
  ).bind(r.product, t, "%," + r.device + ",%").first();
  const base = cur && cur.expires > t ? cur.expires : t;
  const payload = { u: r.name, t: plan.tier || "pro", e: addDays(base, plan.days), i: t, k: makeKeyId(r.product, r.name), d: r.device, p: r.product };
  const key = await signKey(jwk, payload);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO licenses (key_id, product, name, contact, device, tier, plan, amount, issued, expires, key, request_id, created)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(payload.k, r.product, r.name, r.contact, r.device, payload.t, plan.id, r.amount, t, payload.e, key, r.id, now()),
    env.DB.prepare("UPDATE requests SET status = 'approved', key_id = ?, handled = ? WHERE id = ?").bind(payload.k, now(), r.id),
  ]);
  return `${payload.k} · ${payload.e} gacha`;
}
async function rejectById(env, id) {
  await env.DB.prepare("UPDATE requests SET status = 'rejected', handled = ? WHERE id = ? AND status = 'new'").bind(now(), str(id, 40)).run();
}

// to'lov sahifasidan chek rasmi (to'g'ridan-to'g'ri admin Telegramiga)
async function receipt(env, req, url) {
  const id = str(url.searchParams.get("id"), 40), d = normDevice(url.searchParams.get("d"));
  const r = await env.DB.prepare("SELECT * FROM requests WHERE id = ?").bind(id).first();
  if (!r || r.device !== d) return bad("So'rov topilmadi");
  if (r.status !== "new") return bad("Bu so'rov allaqachon ko'rib chiqilgan");
  const len = +(req.headers.get("content-length") || 0);
  if (len > 6 * 1024 * 1024) return bad("Rasm juda katta (6 MB gacha)");
  const buf = await req.arrayBuffer();
  if (buf.byteLength < 1000 || buf.byteLength > 6 * 1024 * 1024) return bad("Rasm o'qilmadi");
  const rc = await env.DB.prepare("SELECT count FROM receipts WHERE request_id = ?").bind(id).first();
  if (rc && rc.count >= 3) return bad("Bu so'rovga 3 ta chek yuborilgan. Admin javobini kuting.", 429);
  const c = await getConfig(env);
  await sendReceipt(env, r, c.products[r.product].plans.find((x) => x.id === r.plan), c.products[r.product].title, new Blob([buf], { type: "image/jpeg" }), money);
  await env.DB.prepare("INSERT INTO receipts (request_id, count, last) VALUES (?, 1, ?) ON CONFLICT (request_id) DO UPDATE SET count = count + 1, last = excluded.last").bind(id, now()).run();
  return json({ ok: true });
}

async function rejectRequest(env, req) {
  const b = await body(req);
  await env.DB.prepare("UPDATE requests SET status = 'rejected', handled = ? WHERE id = ?").bind(now(), str(b.id, 40)).run();
  return json({ ok: true });
}

async function adminLicenses(env, url) {
  const p = url.searchParams.get("p");
  const q = product(p)
    ? env.DB.prepare("SELECT * FROM licenses WHERE product = ? OR product = 'bundle' ORDER BY created DESC LIMIT 1000").bind(p)
    : env.DB.prepare("SELECT * FROM licenses ORDER BY created DESC LIMIT 1000");
  return json({ ok: true, today: today(), licenses: (await q.all()).results || [] });
}

async function saveLicense(env, req) {
  const b = await body(req);
  const key_id = str(b.key_id, 60), key = str(b.key, 4000);
  const prod = b.product === "bundle" ? "bundle" : product(b.product);
  const device = String(b.device || "").split(",").map(normDevice).filter(Boolean).join(",");
  if (!key_id || !key.startsWith("AZB1.") || !prod || !device) return bad("key_id, key, product, device kerak");
  await env.DB.prepare(
    `INSERT INTO licenses (key_id, product, name, contact, device, tier, plan, amount, issued, expires, key, request_id, created)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT (key_id) DO UPDATE SET key = excluded.key, expires = excluded.expires, status = 'active', revoked_at = NULL`
  ).bind(key_id, prod, str(b.name, 60), str(b.contact, 60), device, str(b.tier, 10) || "pro", str(b.plan, 10) || "month",
         Math.max(0, b.amount | 0), str(b.issued, 10) || today(), str(b.expires, 10), key, str(b.request_id, 40) || null, now()).run();
  if (b.request_id)
    await env.DB.prepare("UPDATE requests SET status = 'approved', key_id = ?, handled = ? WHERE id = ?").bind(key_id, now(), str(b.request_id, 40)).run();
  return json({ ok: true });
}

async function revokeLicense(env, req) {
  const b = await body(req);
  await env.DB.prepare("UPDATE licenses SET status = 'revoked', revoked_at = ? WHERE key_id = ?").bind(today(), str(b.key_id, 60)).run();
  return json({ ok: true });
}

async function adminDevices(env, url) {
  const p = product(url.searchParams.get("p")) || "azbeat";
  const days = Math.max(1, Math.min(365, +url.searchParams.get("days") || 30));
  const r = await env.DB.prepare(
    `SELECT d.*, l.name, l.contact, l.expires FROM devices d LEFT JOIN licenses l ON l.key_id = d.key_id
      WHERE d.product = ? AND d.last_seen >= ? ORDER BY d.last_seen DESC LIMIT 1000`
  ).bind(p, now() - days * 86400000).all();
  return json({ ok: true, devices: r.results || [] });
}

async function adminFeedback(env, url) {
  const p = product(url.searchParams.get("p"));
  const q = p
    ? env.DB.prepare("SELECT * FROM feedback WHERE product = ? ORDER BY created DESC LIMIT 300").bind(p)
    : env.DB.prepare("SELECT * FROM feedback ORDER BY created DESC LIMIT 300");
  return json({ ok: true, feedback: (await q.all()).results || [] });
}

async function putConfig(env, req) {
  const b = await body(req);
  const c = b && b.config;
  if (!c || typeof c !== "object") return bad("config kerak");
  // light validation of plans
  for (const p of PRODUCTS) {
    const pl = c.products && c.products[p] && c.products[p].plans;
    if (pl && (!Array.isArray(pl) || pl.some((x) => !x.id || !(x.days > 0) || !(x.price >= 0)))) return bad("Tarif ma'lumoti noto'g'ri: " + p);
  }
  await env.DB.prepare("INSERT INTO config (k, v) VALUES ('main', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(c)).run();
  return json({ ok: true, config: await getConfig(env) });
}

// ----------------------------------------------------------------- router
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const M = req.method;
    try {
      if (path === "/" || path === "/v1") return json({ ok: true, service: "AZ server", date: today() });
      if (path === "/v1/plans" && M === "GET") return await plans(env, url);
      if (path === "/v1/request" && M === "POST") return await createRequest(env, req);
      if (path === "/v1/claim" && M === "GET") return await claim(env, url);
      if (path === "/v1/check" && M === "POST") return await check(env, req);
      if (path === "/v1/events" && M === "POST") return await events(env, req);
      if (path === "/v1/feedback" && M === "POST") return await feedback(env, req);
      if (path === "/v1/revoked" && M === "GET") return await revoked(env, url);
      if (path === "/v1/receipt" && M === "POST") return await receipt(env, req, url);
      if (path === "/v1/ig/hook" && M === "GET") return await igHookVerify(env, url);
      if (path === "/v1/ig/hook" && M === "POST") return await igHook(req, env, ctx, (t) => tgNotify(env, t));
      if (path === "/azbeat" && M === "GET") return await downloadPage(env, url);
      if (path === "/azbeat/get" && M === "GET") return await downloadFile(env, url);
      if (path === "/v1/tg/hook" && M === "POST") return await tgHook(req, env, { approve: (id) => approveById(env, id), reject: (id) => rejectById(env, id) });

      if (path.startsWith("/v1/admin/")) {
        const auth = req.headers.get("authorization") || "";
        if (!env.ADMIN_TOKEN || !safeEqual(auth, "Bearer " + env.ADMIN_TOKEN)) return bad("Admin paroli noto'g'ri", 401);
        const a = path.slice(10);
        if (a === "ping") return json({ ok: true, date: today() });
        if (a === "overview" && M === "GET") return await overview(env, url);
        if (a === "requests" && M === "GET") return await adminRequests(env, url);
        if (a === "requests/reject" && M === "POST") return await rejectRequest(env, req);
        if (a === "requests/approve" && M === "POST") { const b = await body(req); return json({ ok: true, result: await approveById(env, b.id) }); }
        if (a === "signing-key" && M === "POST") { const b = await body(req); return json({ ok: true, public: await saveSigningKey(env, b.jwk) }); }
        if (a === "health" && M === "GET") {
          const c = await getConfig(env);
          const [rq, lc] = await env.DB.batch([
            env.DB.prepare("SELECT status, COUNT(*) n FROM requests GROUP BY status"),
            env.DB.prepare("SELECT status, COUNT(*) n FROM licenses GROUP BY status"),
          ]);
          return json({ ok: true, date: today(), tg: await tgHealth(env),
            payment: { card: !!String(c.payment.card || "").replace(/\D/g, "").length, holder: !!c.payment.holder, telegram: c.payment.telegram },
            plans: Object.fromEntries(PRODUCTS.map((p) => [p, c.products[p].plans.map((x) => x.id + ":" + x.price)])),
            requests: rq.results || [], licenses: lc.results || [] });
        }
        if (a === "tg-status" && M === "GET") return json({ ok: true, ...(await tgStatus(env)) });
        if (a === "tg-setup" && M === "POST") return json(await tgSetup(env, url.origin, url.searchParams.get("force") === "1"));
        if (a === "tg-link" && M === "POST") return json({ ok: true, ...(await tgLink(env)) });
        if (a === "licenses" && M === "GET") return await adminLicenses(env, url);
        if (a === "licenses" && M === "POST") return await saveLicense(env, req);
        if (a === "licenses/revoke" && M === "POST") return await revokeLicense(env, req);
        if (a === "devices" && M === "GET") return await adminDevices(env, url);
        if (a === "feedback" && M === "GET") return await adminFeedback(env, url);
        if (a === "feedback/seen" && M === "POST") { await env.DB.prepare("UPDATE feedback SET seen = 1").run(); return json({ ok: true }); }
        if (a === "ig" && M === "GET") return json(await igAdminGet(env, url.origin));
        if (a === "ig" && M === "PUT") return json({ ok: true, settings: await igAdminPut(env, await body(req)) });
        if (a === "ig/connect" && M === "POST") return json(await igAdminConnect(env, await body(req)));
        if (a === "ig/refresh" && M === "POST") return json(await igRefreshToken(env));
        if (a === "config" && M === "GET") return json({ ok: true, config: await getConfig(env) });
        if (a === "config" && M === "PUT") return await putConfig(env, req);
      }
      return bad("Topilmadi", 404);
    } catch (e) {
      return bad(e instanceof SyntaxError ? "JSON noto'g'ri" : "Server xatosi: " + (e && e.message), e instanceof SyntaxError ? 400 : 500);
    }
  },
  // haftalik: Instagram tokenini yangilash (60 kunlik token muddati uzayadi)
  async scheduled(event, env, ctx) {
    ctx.waitUntil(igRefreshToken(env).then(async (r) => { if (!r.ok && r.error !== "token yo'q") { try { await tgNotify(env, "\u26A0\uFE0F Instagram tokenini yangilab bo'lmadi: " + r.error); } catch {} } }));
  },
};
