-- Machiavelli Bourse — initial schema (PostgreSQL 16 + TimescaleDB 2.14+ + pgvector).
-- All timestamps are stored in UTC (timestamptz). Local session times are wall-clock
-- strings interpreted in markets.timezone.

CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;

-- ── Reference data ─────────────────────────────────────────────────────────
CREATE TABLE markets (
  code          text PRIMARY KEY,                 -- EGX, TASI, ADX, DFM, QSE, BK, BHB, MSX
  mic           text NOT NULL UNIQUE,
  name_ar       text NOT NULL,
  name_en       text NOT NULL,
  timezone      text NOT NULL,                    -- IANA, e.g. Africa/Cairo
  currency      text NOT NULL,
  price_unit    text NOT NULL DEFAULT 'major',    -- 'fils' for Boursa Kuwait
  daily_limit   numeric,                          -- e.g. 0.10
  delay_minutes int  NOT NULL DEFAULT 15,
  enabled       boolean NOT NULL DEFAULT true,
  sort_order    int  NOT NULL DEFAULT 0
);

CREATE TABLE market_sessions (
  id           bigserial PRIMARY KEY,
  market       text NOT NULL REFERENCES markets(code),
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),  -- 0 = Sunday
  session_type text NOT NULL CHECK (session_type IN ('pre_open','opening_auction','continuous','closing_auction','trade_at_last')),
  start_local  time NOT NULL,
  end_local    time NOT NULL,
  CHECK (end_local > start_local)
);
CREATE INDEX ON market_sessions (market, weekday);

CREATE TABLE market_holidays (
  market   text NOT NULL REFERENCES markets(code),
  date     date NOT NULL,                         -- local date
  reason   text NOT NULL,
  kind     text NOT NULL DEFAULT 'official' CHECK (kind IN ('official','ramadan','emergency')),
  sessions jsonb,                                 -- optional replacement hours (e.g. Ramadan); NULL = closed
  PRIMARY KEY (market, date)
);

CREATE TABLE securities (
  market      text NOT NULL REFERENCES markets(code),
  symbol      text NOT NULL,
  isin        text,
  name_ar     text NOT NULL,
  name_en     text NOT NULL,
  aliases     text[] NOT NULL DEFAULT '{}',       -- spelling variants for search
  sector      text NOT NULL,
  shares      bigint,
  is_index    boolean NOT NULL DEFAULT false,
  listed_at   date,
  delisted_at date,
  PRIMARY KEY (market, symbol)
);

CREATE TABLE corporate_actions (
  market      text NOT NULL,
  symbol      text NOT NULL,
  ex_date     date NOT NULL,
  type        text NOT NULL CHECK (type IN ('split','bonus','rights','cash_dividend')),
  factor      numeric NOT NULL,                   -- multiply pre-ex prices by this
  description_ar text,
  description_en text,
  PRIMARY KEY (market, symbol, ex_date, type),
  FOREIGN KEY (market, symbol) REFERENCES securities(market, symbol)
);

CREATE TABLE fx_rates (
  base   text NOT NULL,
  quote  text NOT NULL,
  ts     timestamptz NOT NULL,
  rate   numeric NOT NULL,
  source text NOT NULL,
  PRIMARY KEY (base, quote, ts)
);

-- ── Prices ─────────────────────────────────────────────────────────────────
CREATE TABLE bars_15m (
  market  text NOT NULL,
  symbol  text NOT NULL,
  bucket  timestamptz NOT NULL,                   -- bar open time, UTC
  open    numeric NOT NULL,
  high    numeric NOT NULL,
  low     numeric NOT NULL,
  close   numeric NOT NULL,
  volume  bigint  NOT NULL DEFAULT 0,
  value   numeric NOT NULL DEFAULT 0,
  source  text    NOT NULL,
  ingested_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (market, symbol, bucket),
  CHECK (high >= greatest(open, close) AND low <= least(open, close) AND low > 0)
);
SELECT create_hypertable('bars_15m', 'bucket', chunk_time_interval => interval '7 days');
ALTER TABLE bars_15m SET (timescaledb.compress, timescaledb.compress_segmentby = 'market, symbol');
SELECT add_compression_policy('bars_15m', interval '30 days');

-- Gulf and EGX sessions all fall within a single UTC day, so UTC day buckets are
-- equal to local trading days. Weeks start on Sunday (origin 2000-01-02).
CREATE MATERIALIZED VIEW bars_1h WITH (timescaledb.continuous) AS
SELECT market, symbol, time_bucket('1 hour', bucket) AS bucket,
       first(open, bucket) AS open, max(high) AS high, min(low) AS low, last(close, bucket) AS close,
       sum(volume) AS volume, sum(value) AS value
FROM bars_15m GROUP BY market, symbol, time_bucket('1 hour', bucket) WITH NO DATA;

CREATE MATERIALIZED VIEW bars_1d WITH (timescaledb.continuous) AS
SELECT market, symbol, time_bucket('1 day', bucket) AS bucket,
       first(open, bucket) AS open, max(high) AS high, min(low) AS low, last(close, bucket) AS close,
       sum(volume) AS volume, sum(value) AS value
FROM bars_15m GROUP BY market, symbol, time_bucket('1 day', bucket) WITH NO DATA;

CREATE MATERIALIZED VIEW bars_1w WITH (timescaledb.continuous) AS
SELECT market, symbol, time_bucket('7 days', bucket, origin => '2000-01-02'::timestamptz) AS bucket,
       first(open, bucket) AS open, max(high) AS high, min(low) AS low, last(close, bucket) AS close,
       sum(volume) AS volume, sum(value) AS value
FROM bars_15m GROUP BY market, symbol, time_bucket('7 days', bucket, origin => '2000-01-02'::timestamptz) WITH NO DATA;

SELECT add_continuous_aggregate_policy('bars_1h', start_offset => interval '3 days',  end_offset => interval '15 minutes', schedule_interval => interval '15 minutes');
SELECT add_continuous_aggregate_policy('bars_1d', start_offset => interval '10 days', end_offset => interval '15 minutes', schedule_interval => interval '15 minutes');
SELECT add_continuous_aggregate_policy('bars_1w', start_offset => interval '35 days', end_offset => interval '15 minutes', schedule_interval => interval '1 hour');
ALTER MATERIALIZED VIEW bars_1h SET (timescaledb.materialized_only = false);
ALTER MATERIALIZED VIEW bars_1d SET (timescaledb.materialized_only = false);
ALTER MATERIALIZED VIEW bars_1w SET (timescaledb.materialized_only = false);

-- The exchange's official closing price, written once by the post-close cycle.
CREATE TABLE official_closes (
  market     text NOT NULL,
  symbol     text NOT NULL,
  trade_date date NOT NULL,
  close      numeric NOT NULL,
  source     text NOT NULL,
  written_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (market, symbol, trade_date)
);

-- Bars that failed data-quality checks, kept for audit.
CREATE TABLE rejected_bars (
  id       bigserial PRIMARY KEY,
  market   text NOT NULL,
  symbol   text NOT NULL,
  bucket   timestamptz NOT NULL,
  payload  jsonb NOT NULL,
  reason   text NOT NULL,
  at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON rejected_bars (at DESC);

-- ── News, disclosures, embeddings ──────────────────────────────────────────
CREATE TABLE news (
  id           text PRIMARY KEY,
  market       text NOT NULL,
  symbols      text[] NOT NULL DEFAULT '{}',
  title_ar     text, title_en text,
  body_ar      text, body_en  text,
  source       text NOT NULL,
  url          text,
  published_at timestamptz NOT NULL,
  sentiment    text CHECK (sentiment IN ('positive','neutral','negative')),
  embedding    vector(1024)
);
CREATE INDEX ON news (market, published_at DESC);
CREATE INDEX ON news USING gin (symbols);
CREATE INDEX ON news USING hnsw (embedding vector_cosine_ops);

CREATE TABLE disclosures (
  id            text PRIMARY KEY,
  market        text NOT NULL,
  symbol        text NOT NULL,
  kind          text NOT NULL,
  title_ar      text, title_en text,
  original_text text NOT NULL,
  extracted     jsonb,                            -- {revenue, netIncome, yoyPct, qoqPct, reasonAr}
  summary_ar    text,
  url           text,
  published_at  timestamptz NOT NULL,
  embedding     vector(1024)
);
CREATE INDEX ON disclosures (market, symbol, published_at DESC);
CREATE INDEX ON disclosures USING hnsw (embedding vector_cosine_ops);

-- Cached AI readings, one per (market, symbol, 15-minute slot, locale).
CREATE TABLE ai_readings (
  market  text NOT NULL,
  symbol  text NOT NULL,
  slot    timestamptz NOT NULL,
  locale  text NOT NULL,
  payload jsonb NOT NULL,
  model   text,
  PRIMARY KEY (market, symbol, slot, locale)
);

-- ── Users ──────────────────────────────────────────────────────────────────
CREATE TABLE users (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email      text UNIQUE NOT NULL,
  plan       text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','prince')),
  prefs      jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai_usage (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     date NOT NULL,
  count   int  NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE watchlists (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  items      jsonb NOT NULL DEFAULT '[]',         -- [{market, symbol}] in display order
  columns    text[] NOT NULL DEFAULT '{}',
  sort_order int NOT NULL DEFAULT 0
);

CREATE TABLE trades (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  market   text NOT NULL,
  symbol   text NOT NULL,
  side     text NOT NULL CHECK (side IN ('buy','sell')),
  qty      numeric NOT NULL CHECK (qty > 0),
  price    numeric NOT NULL CHECK (price > 0),
  fees     numeric NOT NULL DEFAULT 0,
  trade_date date NOT NULL
);
CREATE INDEX ON trades (user_id, trade_date);

CREATE TABLE alerts (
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
CREATE INDEX ON alerts (market, symbol) WHERE triggered_at IS NULL;

CREATE TABLE drawings (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  market  text NOT NULL,
  symbol  text NOT NULL,
  shapes  jsonb NOT NULL DEFAULT '[]',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, market, symbol)
);
