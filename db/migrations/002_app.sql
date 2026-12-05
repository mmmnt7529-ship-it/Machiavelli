-- Machiavelli Bourse — application tables (users, plans, payments, settings, logos).
-- Plain PostgreSQL: runs on the production database after 001_init.sql and on the
-- embedded database (PGlite) used when DATABASE_URL is unset. Every statement is
-- idempotent so the runtime migrator and docker's init scripts can both apply it.

-- ── Users and sessions ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email        text UNIQUE,                       -- NULL until the user signs in
  name         text,
  role         text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  plan         text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro')),
  plan_until   timestamptz,                       -- end of the paid period
  prefs        jsonb NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

-- Opaque session tokens (stored hashed) carried in the mb_session cookie.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

-- One-time sign-in links (passwordless).
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash text PRIMARY KEY,
  email      text NOT NULL,
  user_id    uuid REFERENCES users(id) ON DELETE CASCADE, -- the anonymous user who asked, merged on sign-in
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

-- Explicit consents (Egypt PDPL 151/2020, Saudi PDPL): what, which version, when.
CREATE TABLE IF NOT EXISTS consents (
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind     text NOT NULL CHECK (kind IN ('terms','privacy','analytics_cookies','marketing')),
  granted  boolean NOT NULL,
  version  text NOT NULL,
  at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind)
);

CREATE TABLE IF NOT EXISTS ai_usage (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     date NOT NULL,
  count   int  NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

-- ── Settings editable from the admin panel ─────────────────────────────────
-- Keys: 'plans' (prices), 'limits' (free/pro feature limits), 'payments' (review hours, notify targets).
CREATE TABLE IF NOT EXISTS app_settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);

-- ── Payments ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payment_methods (
  id          text PRIMARY KEY,                   -- fawry, vodafone_cash, orange_cash, instapay
  name_ar     text NOT NULL,
  name_en     text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('gateway','manual_wallet')),
  numbers     text[] NOT NULL DEFAULT '{}',       -- wallet numbers shown to the payer
  status      text NOT NULL DEFAULT 'available' CHECK (status IN ('available','soon','disabled')),
  sort_order  int  NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO payment_methods (id, name_ar, name_en, kind, numbers, status, sort_order) VALUES
  ('fawry',         'فوري',         'Fawry',         'gateway',       '{}',                                'available', 1),
  ('vodafone_cash', 'فودافون كاش',  'Vodafone Cash', 'manual_wallet', '{01029229932,01041492082}',         'available', 2),
  ('orange_cash',   'أورنج كاش',    'Orange Cash',   'manual_wallet', '{01270740912,01207007511}',         'available', 3),
  ('instapay',      'إنستاباي',     'InstaPay',      'manual_wallet', '{}',                                'soon',      4)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS payment_requests (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference      text NOT NULL UNIQUE,              -- shown to the payer, e.g. MB-4821
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contact_email  text,
  plan           text NOT NULL CHECK (plan IN ('pro')),
  period         text NOT NULL CHECK (period IN ('monthly','yearly')),
  amount         numeric(10,2) NOT NULL,
  currency       text NOT NULL DEFAULT 'EGP',
  method         text NOT NULL REFERENCES payment_methods(id),
  sender_number  text,                              -- wallet the money came from (manual)
  transaction_id text,                              -- from the wallet's confirmation SMS (manual)
  receipt_path   text,                              -- optional uploaded receipt (private storage)
  gateway_ref    text,                              -- Fawry reference number (gateway)
  status         text NOT NULL DEFAULT 'awaiting_payment'
                 CHECK (status IN ('awaiting_payment','pending_review','approved','rejected','paid','expired')),
  reject_reason  text,
  reviewed_by    text,
  reviewed_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
-- The same transfer can never back two requests.
CREATE UNIQUE INDEX IF NOT EXISTS payment_requests_txn_uq ON payment_requests (method, lower(transaction_id)) WHERE transaction_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_requests_status_idx ON payment_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_requests_user_idx ON payment_requests (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS subscriptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan       text NOT NULL,
  period     text NOT NULL,
  starts_at  timestamptz NOT NULL,
  ends_at    timestamptz NOT NULL,
  request_id uuid REFERENCES payment_requests(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscriptions_user_idx ON subscriptions (user_id, ends_at DESC);

-- In-site notifications. dedupe_key makes reminders idempotent (e.g. 'expiry:<sub id>').
CREATE TABLE IF NOT EXISTS notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  title_ar   text NOT NULL,
  title_en   text NOT NULL,
  body_ar    text,
  body_en    text,
  link       text,
  dedupe_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at    timestamptz
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);

-- ── Securities and company logos ───────────────────────────────────────────
-- Same shape as 001_init.sql (where it also references markets); created here for the embedded DB.
CREATE TABLE IF NOT EXISTS securities (
  market      text NOT NULL,
  symbol      text NOT NULL,
  isin        text,
  name_ar     text NOT NULL,
  name_en     text NOT NULL,
  aliases     text[] NOT NULL DEFAULT '{}',
  sector      text NOT NULL,
  shares      bigint,
  is_index    boolean NOT NULL DEFAULT false,
  listed_at   date,
  delisted_at date,
  PRIMARY KEY (market, symbol)
);
ALTER TABLE securities ADD COLUMN IF NOT EXISTS website text;   -- official site, used to look up the logo

CREATE TABLE IF NOT EXISTS company_logos (
  market     text NOT NULL,
  symbol     text NOT NULL,
  source     text CHECK (source IN ('manual','provider','logo_service')),
  status     text NOT NULL CHECK (status IN ('found','missing')),
  path       text,                                -- public/logos/<market>/<symbol>.webp
  version    bigint NOT NULL DEFAULT 0,           -- cache-busting stamp
  checked_at timestamptz NOT NULL DEFAULT now(),  -- refreshed monthly
  PRIMARY KEY (market, symbol)
);

-- ── User data that will move server-side with accounts ─────────────────────
CREATE TABLE IF NOT EXISTS watchlists (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  items      jsonb NOT NULL DEFAULT '[]',
  columns    text[] NOT NULL DEFAULT '{}',
  sort_order int NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS trades (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  market     text NOT NULL,
  symbol     text NOT NULL,
  side       text NOT NULL CHECK (side IN ('buy','sell')),
  qty        numeric NOT NULL CHECK (qty > 0),
  price      numeric NOT NULL CHECK (price > 0),
  fees       numeric NOT NULL DEFAULT 0,
  trade_date date NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  market       text NOT NULL,
  symbol       text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('price_above','price_below','change_pct','unusual_volume','sma_cross','disclosure')),
  value        numeric,
  channels     text[] NOT NULL DEFAULT '{site}',
  created_at   timestamptz NOT NULL DEFAULT now(),
  triggered_at timestamptz
);

CREATE TABLE IF NOT EXISTS drawings (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  market     text NOT NULL,
  symbol     text NOT NULL,
  shapes     jsonb NOT NULL DEFAULT '[]',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, market, symbol)
);
