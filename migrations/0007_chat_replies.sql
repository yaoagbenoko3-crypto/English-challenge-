ALTER TABLE chat_messages ADD COLUMN reply_to_id TEXT;
ALTER TABLE teacher_chat_messages ADD COLUMN reply_to_id TEXT;
CREATE INDEX IF NOT EXISTS idx_chat_reply ON chat_messages(reply_to_id);
CREATE INDEX IF NOT EXISTS idx_teacher_chat_reply ON teacher_chat_messages(reply_to_id);
