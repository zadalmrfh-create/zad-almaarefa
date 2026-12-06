CREATE TABLE IF NOT EXISTS credentials (id TEXT PRIMARY KEY, uid TEXT NOT NULL, public_key TEXT NOT NULL, counter INTEGER NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS credentials_uid ON credentials(uid);
CREATE TABLE IF NOT EXISTS challenges (id TEXT PRIMARY KEY, kind TEXT NOT NULL, uid TEXT NOT NULL, challenge TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS challenges_exp ON challenges(expires);
