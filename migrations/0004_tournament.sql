CREATE TABLE IF NOT EXISTS tournament_sessions (
  id TEXT PRIMARY KEY,
  class_name TEXT NOT NULL DEFAULT '5ème',
  status TEXT NOT NULL DEFAULT 'registration',
  stage_index INTEGER NOT NULL DEFAULT 0,
  stage_name TEXT NOT NULL DEFAULT 'Inscriptions',
  question_ids_json TEXT NOT NULL DEFAULT '[]',
  starts_at INTEGER,
  duration_ms INTEGER NOT NULL DEFAULT 120000,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tournament_sessions_status ON tournament_sessions(status, created_at DESC);
CREATE TABLE IF NOT EXISTS tournament_participants (
  session_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  stage_index INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  score INTEGER NOT NULL DEFAULT 0,
  elapsed_ms INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  PRIMARY KEY(session_id, student_id),
  FOREIGN KEY(session_id) REFERENCES tournament_sessions(id),
  FOREIGN KEY(student_id) REFERENCES students(id)
);
CREATE TABLE IF NOT EXISTS tournament_answers (
  session_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  stage_index INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  answer_index INTEGER NOT NULL,
  is_correct INTEGER NOT NULL DEFAULT 0,
  elapsed_ms INTEGER NOT NULL DEFAULT 0,
  answered_at INTEGER NOT NULL,
  PRIMARY KEY(session_id, student_id, stage_index, question_id)
);
CREATE INDEX IF NOT EXISTS idx_tournament_answers_stage ON tournament_answers(session_id, stage_index, student_id);