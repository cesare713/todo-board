# 하루·한 주·한 해 — 할 일 관리 앱

docs/PRD.md와 docs/PLAN.md를 기준으로 만든 할 일 관리 웹 앱입니다. GitHub 계정으로 로그인합니다.

## 실행

처음 한 번은 GitHub OAuth App 등록과 `.env` 설정이 필요합니다 → **docs/GITHUB_OAUTH.md**

```bash
npm install
npm run dev        # 웹(http://localhost:5173) + API 서버(3001)
npm test           # 테스트 (Vitest)
npm run build      # 타입 검사 + 배포용 빌드 (dist/)
npm start          # 배포 모드: 서버 하나에서 화면과 API 제공
npm run db:migrate # 마이그레이션만 적용
```

## 기술 스택
- React 19 + TypeScript + Vite
- Zustand `persist` → 로그인한 사용자의 서버 DB에 저장 (`src/lib/serverStorage.ts`)
- 서버: Express 5 + express-session + SQLite(better-sqlite3), GitHub OAuth
- @dnd-kit (드래그 앤 드롭), date-fns (날짜 계산)

## 화면
| 탭 | 내용 |
|---|---|
| 일일 보드 | 날짜별 todo / doing / done 보드, 드래그로 상태·순서 변경, 그날을 포함하는 주간 계획의 진행률, 지난 미완료 목록 |
| 주간 계획 | 주간 계획 CRUD, 계획별 진행률과 연결된 할 일 목록(주간 뷰) |
| 1년 목표 | 1년 목표 CRUD, 연결된 주간 계획 진행률의 평균 |
| 연결 안 된 할 일 | 주간 계획에 연결되지 않은 할 일 모음 |

## PLAN.md의 "정해야 할 것"에 대해 정한 기본값
- 주 시작 요일: **월요일** (`src/lib/date.ts`의 `WEEK_STARTS_ON`)
- 할 일은 날짜가 주간 계획 기간 **안에 있을 때만** 연결 가능. 계획 기간을 줄이면 범위 밖 할 일은 연결만 해제
- 기술 스택: PLAN.md 제안 그대로

## 구조
```
server/
  index.ts              서버 시작 (.env 읽기)
  app.ts                Express 앱: 세션, /auth, /api, 배포 시 dist 제공
  auth.ts               GitHub OAuth 라우트, 로그아웃, requireAuth(401)
  api.ts                /api/me, /api/state (user_id별 데이터)
  db.ts, migrations/    SQLite 연결과 마이그레이션 001~003
  sessionStore.ts       세션을 sessions 테이블에 저장
  app.test.ts           OAuth·401·로그아웃·user_id 통합 테스트 (가짜 GitHub 서버 사용)
src/
  types.ts              데이터 타입 (Todo, WeeklyPlan, YearlyGoal)
  store.ts              Zustand 스토어: CRUD, 검증, 연결 해제, 저장
  store.test.ts         PLAN.md 5장 테스트 항목
  lib/progress.ts       주간·1년 진행률 계산 (저장하지 않고 매번 계산)
  lib/date.ts           날짜 유틸
  components/           Board, PlansView, GoalsView, UnlinkedView, 폼·다이얼로그
```
