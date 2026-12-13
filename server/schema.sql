-- AZ BEATS / AZ BEAT server (Cloudflare D1). Idempotent: safe to run on every deploy.

CREATE TABLE IF NOT EXISTS requests (
  id        TEXT PRIMARY KEY,
  created   INTEGER NOT NULL,
  product   TEXT NOT NULL,
  plan      TEXT NOT NULL,
  amount    INTEGER NOT NULL DEFAULT 0,
  name      TEXT NOT NULL,
  contact   TEXT NOT NULL,
  device    TEXT NOT NULL,
  note      TEXT,
  status    TEXT NOT NULL DEFAULT 'new',      -- new | approved | rejected
  key_id    TEXT,
  handled   INTEGER
);
CREATE INDEX IF NOT EXISTS requests_status ON requests (status, created);

CREATE TABLE IF NOT EXISTS licenses (
  key_id     TEXT PRIMARY KEY,
  product    TEXT NOT NULL,
  name       TEXT NOT NULL,
  contact    TEXT,
  device     TEXT NOT NULL,                   -- "ABCDE-FGH23[,XXXXX-XXXXX]"
  tier       TEXT NOT NULL,
  plan       TEXT NOT NULL,                   -- month | year | trial | custom
  amount     INTEGER NOT NULL DEFAULT 0,
  issued     TEXT NOT NULL,                   -- YYYY-MM-DD
  expires    TEXT NOT NULL,                   -- YYYY-MM-DD
  key        TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'active',  -- active | revoked
  revoked_at TEXT,
  request_id TEXT,
  created    INTEGER NOT NULL,
  last_check INTEGER
);
CREATE INDEX IF NOT EXISTS licenses_device ON licenses (device, product);

CREATE TABLE IF NOT EXISTS devices (
  device     TEXT NOT NULL,
  product    TEXT NOT NULL,
  first_seen INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL,
  ver        TEXT,
  host       TEXT,
  os         TEXT,
  tier       TEXT,
  key_id     TEXT,
  sessions   INTEGER NOT NULL DEFAULT 0,
  seconds    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (device, product)
);

-- per device, per day, per feature counters (feature "lock:<x>" = DEMO user hit a locked feature)
CREATE TABLE IF NOT EXISTS usage (
  day     TEXT NOT NULL,
  product TEXT NOT NULL,
  device  TEXT NOT NULL,
  feature TEXT NOT NULL,
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, product, device, feature)
);
CREATE INDEX IF NOT EXISTS usage_product_day ON usage (product, day);

CREATE TABLE IF NOT EXISTS feedback (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  created INTEGER NOT NULL,
  product TEXT NOT NULL,
  device  TEXT,
  key_id  TEXT,
  tier    TEXT,
  rating  INTEGER,                            -- 1 (yomon) .. 5 (a'lo)
  text    TEXT,
  ver     TEXT,
  host    TEXT,
  seen    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS config (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

-- to'lov cheklari (rasm saqlanmaydi — to'g'ridan-to'g'ri admin Telegramiga yuboriladi)
CREATE TABLE IF NOT EXISTS receipts (
  request_id TEXT PRIMARY KEY,
  count      INTEGER NOT NULL DEFAULT 0,
  last       INTEGER NOT NULL
);

-- Instagram: izohda kalit so'z ("AZ") → Direct'ga yuklab olish havolasi
CREATE TABLE IF NOT EXISTS ig_replies (
  comment_id TEXT PRIMARY KEY,
  created    INTEGER NOT NULL,
  user_id    TEXT NOT NULL,
  username   TEXT,
  media_id   TEXT,
  ad_id      TEXT,
  ad_title   TEXT,
  text       TEXT,
  status     TEXT NOT NULL,                   -- skip | pending | sent | dup | error
  error      TEXT,
  handled    INTEGER
);
CREATE INDEX IF NOT EXISTS ig_replies_user ON ig_replies (user_id, status, created);
CREATE INDEX IF NOT EXISTS ig_replies_created ON ig_replies (created);

-- AZ BEAT yuklab olishlar (manba: ig, tg, direct ...)
CREATE TABLE IF NOT EXISTS downloads (
  day TEXT NOT NULL,
  src TEXT NOT NULL,
  os  TEXT NOT NULL,
  n   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, src, os)
);
