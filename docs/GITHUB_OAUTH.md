# GitHub OAuth 로그인 설정 가이드

## 1. GitHub OAuth App 만들기
1. GitHub → **Settings** → **Developer settings** → **OAuth Apps** → **New OAuth App**
2. 아래처럼 입력하고 **Register application**

| 항목 | 개발용 값 |
|---|---|
| Application name | 하루·한 주·한 해 (자유) |
| Homepage URL | `http://localhost:5173` |
| Authorization callback URL | `http://localhost:5173/auth/github/callback` |

3. 만들어진 앱 화면에서 **Client ID**를 복사
4. **Generate a new client secret**을 눌러 **Client secret**을 복사 (한 번만 보이므로 바로 저장)

## 2. .env 만들기
```bash
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```
`.env`에 값을 채웁니다.
```
GITHUB_CLIENT_ID=복사한 Client ID
GITHUB_CLIENT_SECRET=복사한 Client secret
SESSION_SECRET=아래 명령으로 만든 값
```
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
- `.env`는 `.gitignore`에 들어 있습니다. 비밀값은 코드에 넣지 말고 `.env`에만 두세요.
- 서버는 `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`이 없으면 시작하지 않습니다.

## 3. 실행
```bash
npm install
npm run dev        # 웹(5173) + API 서버(3001)를 함께 실행
```
브라우저에서 `http://localhost:5173` → **GitHub로 로그인**.
- DB(SQLite)는 `data/app.db`에 생기고, 서버가 시작할 때 마이그레이션이 자동 적용됩니다.
- 마이그레이션만 따로 적용하려면 `npm run db:migrate`

## 4. 동작 방식
| 경로 | 설명 |
|---|---|
| `GET /auth/github` | CSRF 방지용 `state`를 세션에 저장하고 GitHub 로그인 페이지로 이동 |
| `GET /auth/github/callback` | `state` 확인 → `code`를 토큰으로 교환 → GitHub 사용자 정보 조회 → `users`에 `username`, `avatar_url` 저장(있으면 갱신) → 세션 ID 새로 발급 |
| `POST /auth/logout` | DB `sessions` 행 삭제 + 쿠키 삭제 |
| `GET /api/me`, `GET·PUT /api/state` | 로그인하지 않으면 **401**. 할 일 데이터는 `user_id`로 사용자별로 분리 |

- GitHub 액세스 토큰은 사용자 정보 조회에만 쓰고 저장하지 않습니다 (scope: `read:user`).
- 세션 쿠키 `todo.sid`: HttpOnly, SameSite=Lax, 30일.

## 5. 마이그레이션
| 파일 | 내용 |
|---|---|
| `server/migrations/001_create_todo_tables.sql` | 기존 할 일 데이터 스키마(todos, weekly_plans, yearly_goals) |
| `server/migrations/002_add_users_and_user_id.sql` | `users` 테이블 추가, 세 테이블에 `user_id` 컬럼과 인덱스 추가 |
| `server/migrations/003_create_sessions.sql` | 로그인 세션 테이블 |

**기존 데이터 이전:** 로그인 기능 전에 브라우저(localStorage)에 저장해 둔 데이터가 있으면, 처음 로그인할 때 그 계정의 데이터로 서버에 옮겨지고 브라우저 쪽 데이터는 지워집니다. (서버에 이미 그 계정의 데이터가 있으면 옮기지 않습니다.)

## 6. 배포할 때
1. GitHub OAuth App의 Homepage URL / callback URL을 실제 주소로 바꾸거나, 배포용 OAuth App을 따로 만듭니다.
2. `.env`: `APP_URL=https://내도메인`, `GITHUB_CALLBACK_URL=https://내도메인/auth/github/callback`, `COOKIE_SECURE=true`
3. `npm run build` 후 `npm start` → 한 서버(PORT)에서 화면과 API를 함께 제공합니다.

## 문제 해결
- **로그인 후 `login_error=redirect_uri_mismatch`**: OAuth App의 callback URL과 `GITHUB_CALLBACK_URL`이 글자 하나까지 같은지 확인하세요.
- **`npm install`에서 better-sqlite3 설치 실패 (Windows)**: Node LTS 버전(20 또는 22)을 쓰면 미리 빌드된 파일을 받습니다. 그래도 실패하면 Visual Studio Build Tools(C++)가 필요합니다.
- **"서버에 연결할 수 없습니다"**: `npm run dev`로 API 서버까지 함께 띄웠는지, `.env` 값이 비어 있지 않은지 확인하세요.
