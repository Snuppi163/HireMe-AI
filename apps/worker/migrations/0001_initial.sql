CREATE TABLE profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data TEXT NOT NULL
);
CREATE TABLE invitations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  company TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  notified INTEGER NOT NULL DEFAULT 0,
  notification_attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX invitations_created ON invitations(created_at DESC, id DESC);
CREATE INDEX invitations_pending ON invitations(notified, notification_attempts);
CREATE TABLE ai_quota (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL
);
CREATE TABLE telegram_sessions (
  chat_id TEXT PRIMARY KEY,
  history TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE telegram_updates (
  id INTEGER PRIMARY KEY,
  updated_at INTEGER NOT NULL
);
