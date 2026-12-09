ALTER TABLE students ADD COLUMN secret_salt TEXT;
ALTER TABLE students ADD COLUMN secret_hash TEXT;
ALTER TABLE students ADD COLUMN approved INTEGER NOT NULL DEFAULT 0;
ALTER TABLE students ADD COLUMN last_seen_at INTEGER;
CREATE TABLE IF NOT EXISTS student_sessions (
  id_hash TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(student_id) REFERENCES students(id)
);
CREATE INDEX IF NOT EXISTS idx_student_sessions_student ON student_sessions(student_id);
CREATE TABLE IF NOT EXISTS student_groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  leader_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(leader_id) REFERENCES students(id)
);
CREATE TABLE IF NOT EXISTS group_members (
  group_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY(group_id,student_id),
  UNIQUE(group_id,position),
  FOREIGN KEY(group_id) REFERENCES student_groups(id),
  FOREIGN KEY(student_id) REFERENCES students(id)
);
CREATE TABLE IF NOT EXISTS group_invites (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  invited_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  responded_at INTEGER,
  FOREIGN KEY(group_id) REFERENCES student_groups(id),
  FOREIGN KEY(student_id) REFERENCES students(id)
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  recipient_id TEXT,
  group_id TEXT,
  room TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  audio_key TEXT,
  created_at INTEGER NOT NULL,
  moderated INTEGER NOT NULL DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY(sender_id) REFERENCES students(id)
);
CREATE INDEX IF NOT EXISTS idx_chat_room_created ON chat_messages(room,created_at);
CREATE TABLE IF NOT EXISTS message_reports (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  FOREIGN KEY(message_id) REFERENCES chat_messages(id)
);
CREATE TABLE IF NOT EXISTS moderation_log (
  id TEXT PRIMARY KEY,
  teacher_action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);