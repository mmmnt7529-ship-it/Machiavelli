-- Payment records outlive a deleted account (tax retention, 5 years) but
-- without anything that identifies the person: no user, email, wallet,
-- transaction id or receipt.
CREATE TABLE IF NOT EXISTS payment_archive (
  reference   text PRIMARY KEY,
  plan        text NOT NULL,
  period      text NOT NULL,
  amount      numeric(10,2) NOT NULL,
  currency    text NOT NULL,
  method      text NOT NULL,
  status      text NOT NULL,
  created_at  timestamptz NOT NULL,
  reviewed_at timestamptz,
  archived_at timestamptz NOT NULL DEFAULT now()
);
