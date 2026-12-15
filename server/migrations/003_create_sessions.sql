-- 003: 로그인 세션 저장소 (로그아웃 시 행을 삭제한다)
CREATE TABLE sessions (
  sid        TEXT PRIMARY KEY,
  sess       TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);
