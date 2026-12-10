-- Machiavelli Bourse — "you and a friend" offer and the research newsletter.
-- Idempotent, like 002/003.

-- ── Duo offer: one payment, two Pro subscriptions ──────────────────────────
ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS bundle text NOT NULL DEFAULT 'single';
ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS friend_email text;
DO $$ BEGIN
  ALTER TABLE payment_requests ADD CONSTRAINT payment_requests_bundle_ck
    CHECK (bundle IN ('single','duo') AND (bundle = 'single' OR friend_email IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE payment_archive ADD COLUMN IF NOT EXISTS bundle text NOT NULL DEFAULT 'single';
-- Who paid for a subscription that someone else received (the friend in a duo).
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS gifted_by uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_user_request_uq ON subscriptions (user_id, request_id) WHERE request_id IS NOT NULL;

-- ── Research newsletter (opt-in only, double confirmation) ─────────────────
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email              text NOT NULL UNIQUE,              -- lower-cased
  name               text,
  source             text NOT NULL CHECK (source IN ('site','import','account')),
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','unsubscribed','bounced')),
  confirm_token_hash text,                              -- one-time confirmation link
  unsub_token        text NOT NULL UNIQUE,              -- per-subscriber unsubscribe link
  consent_text       text,                              -- what the person agreed to, word for word
  consent_at         timestamptz,
  invited_at         timestamptz,                       -- last confirmation email sent
  confirmed_at       timestamptz,
  unsubscribed_at    timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS newsletter_subscribers_status_idx ON newsletter_subscribers (status);

CREATE TABLE IF NOT EXISTS newsletter_issues (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind         text NOT NULL DEFAULT 'weekly' CHECK (kind IN ('weekly','daily','special')),
  focus        text,                                    -- what the owner asked the agent to focus on
  status       text NOT NULL DEFAULT 'generating' CHECK (status IN ('generating','draft','sending','sent','failed')),
  subject      text,
  preheader    text,
  content      jsonb,                                   -- the structured issue (sections, watchlist, sources)
  html         text,
  text_body    text,
  error        text,
  usage        jsonb,                                   -- tokens and searches spent
  created_by   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  sent_at      timestamptz,
  sent_count   int NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS newsletter_issues_created_idx ON newsletter_issues (created_at DESC);

CREATE TABLE IF NOT EXISTS newsletter_deliveries (
  issue_id      uuid NOT NULL REFERENCES newsletter_issues(id) ON DELETE CASCADE,
  subscriber_id uuid NOT NULL REFERENCES newsletter_subscribers(id) ON DELETE CASCADE,
  sent_at       timestamptz NOT NULL DEFAULT now(),
  ok            boolean NOT NULL,
  PRIMARY KEY (issue_id, subscriber_id)
);
