CREATE TABLE IF NOT EXISTS assignments (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 class_name TEXT NOT NULL,
 created_by TEXT NOT NULL DEFAULT 'teacher',
 created_at INTEGER NOT NULL,
 due_at INTEGER,
 status TEXT NOT NULL DEFAULT 'published'
);
CREATE TABLE IF NOT EXISTS assignment_questions (
 id TEXT PRIMARY KEY,
 assignment_id TEXT NOT NULL,
 prompt TEXT NOT NULL,
 options_json TEXT NOT NULL,
 answer_index INTEGER NOT NULL,
 points INTEGER NOT NULL DEFAULT 1,
 position INTEGER NOT NULL DEFAULT 1,
 FOREIGN KEY(assignment_id) REFERENCES assignments(id)
);
CREATE TABLE IF NOT EXISTS assignment_submissions (
 id TEXT PRIMARY KEY,
 assignment_id TEXT NOT NULL,
 student_id TEXT NOT NULL,
 answers_json TEXT NOT NULL,
 score INTEGER NOT NULL DEFAULT 0,
 total INTEGER NOT NULL DEFAULT 0,
 submitted_at INTEGER NOT NULL,
 UNIQUE(assignment_id,student_id),
 FOREIGN KEY(assignment_id) REFERENCES assignments(id),
 FOREIGN KEY(student_id) REFERENCES students(id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_class ON assignments(class_name,status,due_at);
CREATE INDEX IF NOT EXISTS idx_assignment_submissions ON assignment_submissions(assignment_id,submitted_at);