CREATE TABLE IF NOT EXISTS chat_threads (id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, updated INTEGER NOT NULL, last_id INTEGER NOT NULL DEFAULT 0, read_a INTEGER NOT NULL DEFAULT 0, read_b INTEGER NOT NULL DEFAULT 0, UNIQUE(a,b), CHECK(a<b));
CREATE INDEX IF NOT EXISTS chat_a ON chat_threads(a,updated DESC);
CREATE INDEX IF NOT EXISTS chat_b ON chat_threads(b,updated DESC);
CREATE TABLE IF NOT EXISTS chat_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, thread TEXT NOT NULL REFERENCES chat_threads(id), sender TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, nonce TEXT NOT NULL, UNIQUE(sender,nonce));
CREATE INDEX IF NOT EXISTS chat_message_thread ON chat_messages(thread,id DESC);
CREATE TABLE IF NOT EXISTS chat_profiles (uid TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chat_limits (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS chat_limit_expiry ON chat_limits(expires);
CREATE TRIGGER IF NOT EXISTS chat_new_message AFTER INSERT ON chat_messages BEGIN
 UPDATE chat_threads SET updated=NEW.created,last_id=NEW.id,read_a=CASE WHEN a=NEW.sender THEN NEW.id ELSE read_a END,read_b=CASE WHEN b=NEW.sender THEN NEW.id ELSE read_b END WHERE id=NEW.thread;
END;
