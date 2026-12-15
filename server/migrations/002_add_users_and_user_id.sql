-- 002: GitHub 사용자 테이블 추가, 기존 할 일 데이터 테이블에 user_id 컬럼 추가
CREATE TABLE users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  github_id  INTEGER NOT NULL UNIQUE,
  username   TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 기존 행은 user_id가 NULL로 남으며, 어떤 사용자에게도 보이지 않는다.
ALTER TABLE yearly_goals ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE weekly_plans ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE todos        ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;

CREATE INDEX idx_yearly_goals_user_id ON yearly_goals(user_id);
CREATE INDEX idx_weekly_plans_user_id ON weekly_plans(user_id);
CREATE INDEX idx_todos_user_id        ON todos(user_id);
