import crypto from 'node:crypto'
import { Router, type NextFunction, type Request, type Response } from 'express'
import type { Config } from './config'
import type { DB } from './db'

declare module 'express-session' {
  interface SessionData {
    userId?: number
    oauthState?: string
  }
}

export const SESSION_COOKIE = 'todo.sid'

export interface User {
  id: number
  username: string
  avatar_url: string | null
}

/** 로그인하지 않았으면 401 */
export function requireAuth(db: DB) {
  return (req: Request, res: Response, next: NextFunction) => {
    const userId = req.session.userId
    const user = userId
      ? (db.prepare('SELECT id, username, avatar_url FROM users WHERE id = ?').get(userId) as User | undefined)
      : undefined
    if (!user) {
      res.status(401).json({ error: '로그인이 필요합니다.' })
      return
    }
    res.locals.user = user
    next()
  }
}

export function authRouter(config: Config, db: DB) {
  const router = Router()

  const loginFailed = (res: Response, reason: string) =>
    res.redirect(`${config.appUrl}/?login_error=${encodeURIComponent(reason)}`)

  // 1) GitHub 로그인 페이지로 보낸다. CSRF 방지용 state를 세션에 저장한다.
  router.get('/github', (req, res, next) => {
    const state = crypto.randomBytes(16).toString('hex')
    req.session.oauthState = state
    req.session.save((err) => {
      if (err) return next(err)
      const url = new URL('/login/oauth/authorize', config.githubOAuthUrl)
      url.searchParams.set('client_id', config.githubClientId)
      url.searchParams.set('redirect_uri', config.githubCallbackUrl)
      url.searchParams.set('scope', 'read:user')
      url.searchParams.set('state', state)
      res.redirect(url.toString())
    })
  })

  // 2) GitHub가 돌려보낸 code를 토큰으로 바꾸고, 사용자 정보를 DB에 저장한다.
  router.get('/github/callback', async (req, res, next) => {
    const { code, state, error } = req.query as Record<string, string | undefined>
    const expected = req.session.oauthState
    delete req.session.oauthState

    if (error) return loginFailed(res, error)
    if (!code || !state || !expected || state.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expected))) {
      return loginFailed(res, 'invalid_state')
    }

    try {
      const tokenRes = await fetch(new URL('/login/oauth/access_token', config.githubOAuthUrl), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: config.githubClientId,
          client_secret: config.githubClientSecret,
          code,
          redirect_uri: config.githubCallbackUrl,
        }),
      })
      const token = (await tokenRes.json()) as { access_token?: string; error?: string }
      if (!tokenRes.ok || !token.access_token) return loginFailed(res, token.error ?? 'token_exchange_failed')

      const userRes = await fetch(new URL('/user', config.githubApiUrl), {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token.access_token}`,
          'User-Agent': 'todo-app',
        },
      })
      if (!userRes.ok) return loginFailed(res, 'github_user_failed')
      const gh = (await userRes.json()) as { id: number; login: string; avatar_url?: string }

      // 액세스 토큰은 사용자 정보 조회에만 쓰고 저장하지 않는다.
      const user = db
        .prepare(
          `INSERT INTO users (github_id, username, avatar_url) VALUES (?, ?, ?)
           ON CONFLICT(github_id) DO UPDATE SET
             username = excluded.username,
             avatar_url = excluded.avatar_url,
             updated_at = datetime('now')
           RETURNING id`,
        )
        .get(gh.id, gh.login, gh.avatar_url ?? null) as { id: number }

      // 세션 고정 공격을 막기 위해 로그인 시 세션 ID를 새로 발급한다.
      req.session.regenerate((err) => {
        if (err) return next(err)
        req.session.userId = user.id
        req.session.save((err2) => {
          if (err2) return next(err2)
          res.redirect(`${config.appUrl}/`)
        })
      })
    } catch (err) {
      console.error('[auth] GitHub 로그인 실패:', err)
      loginFailed(res, 'github_unreachable')
    }
  })

  // 3) 로그아웃: DB의 세션 행을 지우고 쿠키도 지운다.
  router.post('/logout', (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err)
      res.clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.cookieSecure })
      res.status(204).end()
    })
  })

  return router
}
