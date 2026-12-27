CREATE TABLE IF NOT EXISTS student_password_resets (
  token_hash TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_student_password_resets_expiry ON student_password_resets(expires_at);