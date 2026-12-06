CREATE TABLE IF NOT EXISTS passkey_rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS passkey_rate_exp ON passkey_rate_limits(expires);
