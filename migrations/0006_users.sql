CREATE TABLE IF NOT EXISTS cocp_users (email TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('admin','document_admin','user')), created INTEGER NOT NULL, last_seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cocp_user_settings (id INTEGER PRIMARY KEY CHECK(id=1), default_role TEXT NOT NULL DEFAULT 'user' CHECK(default_role IN ('admin','document_admin','user')));
INSERT OR IGNORE INTO cocp_user_settings(id,default_role) VALUES(1,'user');
CREATE INDEX IF NOT EXISTS cocp_users_role ON cocp_users(role);
