export interface Config {
  port: number
  databasePath: string
  githubClientId: string
  githubClientSecret: string
  /** GitHub OAuth App에 등록한 Authorization callback URL과 같아야 한다 */
  githubCallbackUrl: string
  /** 로그인 후 돌아갈 프런트엔드 주소 */
  appUrl: string
  sessionSecret: string
  cookieSecure: boolean
  /** 테스트에서 가짜 GitHub 서버로 바꿀 수 있게 열어 둔 값 */
  githubOAuthUrl: string
  githubApiUrl: string
}

/** 환경 변수에서 설정을 읽는다. 비밀값은 코드에 두지 않고, 없으면 서버를 띄우지 않는다 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const missing = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'SESSION_SECRET'].filter((k) => !env[k])
  if (missing.length > 0) {
    throw new Error(`환경 변수가 없습니다: ${missing.join(', ')}. .env.example을 복사해 .env를 만들고 값을 채우세요.`)
  }
  if (env.SESSION_SECRET!.length < 32) {
    throw new Error('SESSION_SECRET은 32자 이상이어야 합니다.')
  }
  const appUrl = env.APP_URL ?? 'http://localhost:5173'
  return {
    port: Number(env.PORT ?? 3001),
    databasePath: env.DATABASE_PATH ?? './data/app.db',
    githubClientId: env.GITHUB_CLIENT_ID!,
    githubClientSecret: env.GITHUB_CLIENT_SECRET!,
    githubCallbackUrl: env.GITHUB_CALLBACK_URL ?? `${appUrl}/auth/github/callback`,
    appUrl,
    sessionSecret: env.SESSION_SECRET!,
    cookieSecure: env.COOKIE_SECURE === 'true',
    githubOAuthUrl: env.GITHUB_OAUTH_URL ?? 'https://github.com',
    githubApiUrl: env.GITHUB_API_URL ?? 'https://api.github.com',
  }
}
