CREATE TABLE IF NOT EXISTS chat_presence (uid TEXT PRIMARY KEY, seen INTEGER NOT NULL, typing_thread TEXT NOT NULL DEFAULT '', typing_until INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS chat_delivery (thread TEXT NOT NULL, uid TEXT NOT NULL, last_id INTEGER NOT NULL, PRIMARY KEY(thread,uid));
CREATE TABLE IF NOT EXISTS chat_files (message INTEGER PRIMARY KEY REFERENCES chat_messages(id), sender TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 262144), data TEXT NOT NULL CHECK(length(data)<=349528));
CREATE INDEX IF NOT EXISTS chat_files_sender ON chat_files(sender);
CREATE TRIGGER IF NOT EXISTS chat_file_cap BEFORE INSERT ON chat_files WHEN (SELECT count(*) FROM chat_files)>=200 OR (SELECT count(*) FROM chat_files WHERE sender=NEW.sender)>=20 BEGIN SELECT RAISE(ABORT,'CHAT_FILE_LIMIT'); END;
DROP TRIGGER IF EXISTS chat_new_message;
CREATE TRIGGER chat_new_message AFTER INSERT ON chat_messages BEGIN UPDATE chat_threads SET updated=NEW.created,last_id=NEW.id WHERE id=NEW.thread; END;
