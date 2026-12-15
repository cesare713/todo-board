-- 001: 기존 할 일 데이터 스키마 (localStorage의 todos / plans / goals 구조를 테이블로 옮긴 것)
CREATE TABLE yearly_goals (
  id    TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  year  INTEGER NOT NULL
);

CREATE TABLE weekly_plans (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  start_date     TEXT NOT NULL,
  end_date       TEXT NOT NULL,
  yearly_goal_id TEXT REFERENCES yearly_goals(id) ON DELETE SET NULL
);

CREATE TABLE todos (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  date           TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  weekly_plan_id TEXT REFERENCES weekly_plans(id) ON DELETE SET NULL,
  order_index    INTEGER NOT NULL DEFAULT 0
);
