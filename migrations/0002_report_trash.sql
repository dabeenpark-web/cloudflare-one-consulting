CREATE TABLE IF NOT EXISTS report_trash (report_id TEXT PRIMARY KEY, deleted_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'trash' CHECK(state IN ('trash','purging')));
