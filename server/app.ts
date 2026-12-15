import express from 'express'
import session from 'express-session'
import fs from 'node:fs'
import path from 'node:path'
import { apiRouter } from './api'
import { authRouter, SESSION_COOKIE } from './auth'
import type { Config } from './config'
import type { DB } from './db'
import { SqliteSessionStore } from './sessionStore'

export function createApp(config: Config, db: DB, opts: { staticDir?: string } = {}) {
  const app = express()
  app.disable('x-powered-by')
  if (config.cookieSecure) app.set('trust proxy', 1)

  app.use(express.json({ limit: '2mb' }))
  app.use(
    session({
      name: SESSION_COOKIE,
      secret: config.sessionSecret,
      store: new SqliteSessionStore(db),
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax', // GitHub에서 돌아오는 최상위 GET 요청에는 쿠키가 실린다
        secure: config.cookieSecure,
        maxAge: 30 * 24 * 60 * 60 * 1000,
      },
    }),
  )

  app.use('/auth', authRouter(config, db))
  app.use('/api', apiRouter(db))

  // 배포 모드: 빌드된 프런트엔드(dist)를 같은 서버에서 제공
  if (opts.staticDir && fs.existsSync(opts.staticDir)) {
    app.use(express.static(opts.staticDir))
    app.get(/^\/(?!api\/|auth\/).*/, (_req, res) => res.sendFile(path.join(opts.staticDir!, 'index.html')))
  }

  return app
}
