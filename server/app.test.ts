// @vitest-environment node
import express from 'express'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { loadConfig, type Config } from './config'
import { openDb, type DB } from './db'

/** 가짜 GitHub: code → 토큰 → 사용자 정보 */
const GH_USERS: Record<string, { id: number; login: string; avatar_url: string }> = {
  'code-alice': { id: 101, login: 'alice', avatar_url: 'https://avatars.example/alice.png' },
  'code-bob': { id: 202, login: 'bob', avatar_url: 'https://avatars.example/bob.png' },
}
const tokenRequests: Record<string, unknown>[] = []

function listen(app: express.Express): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })
    })
  })
}

let github: { server: Server; url: string }
let api: { server: Server; url: string }
let db: DB
let config: Config

beforeAll(async () => {
  const gh = express()
  gh.use(express.json())
  gh.post('/login/oauth/access_token', (req, res) => {
    tokenRequests.push(req.body)
    const user = GH_USERS[req.body.code]
    if (!user || req.body.client_secret !== 'test-secret') return res.json({ error: 'bad_verification_code' })
    res.json({ access_token: `token-${req.body.code}`, token_type: 'bearer' })
  })
  gh.get('/user', (req, res) => {
    const code = (req.headers.authorization ?? '').replace('Bearer token-', '')
    const user = GH_USERS[code]
    if (!user) return res.status(401).json({ message: 'Bad credentials' })
    res.json(user)
  })
  github = await listen(gh)

  config = loadConfig({
    GITHUB_CLIENT_ID: 'test-client',
    GITHUB_CLIENT_SECRET: 'test-secret',
    SESSION_SECRET: 'x'.repeat(40),
    APP_URL: 'http://app.test',
    GITHUB_OAUTH_URL: github.url,
    GITHUB_API_URL: github.url,
  })
  db = openDb(':memory:')
  api = await listen(createApp(config, db))
})

afterAll(() => {
  github.server.close()
  api.server.close()
})

/** 쿠키를 들고 다니는 아주 작은 클라이언트 */
function client() {
  let cookie = ''
  const req = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(api.url + path, {
      ...init,
      redirect: 'manual',
      headers: { ...(init.headers as Record<string, string>), ...(cookie ? { cookie } : {}) },
    })
    const set = res.headers.getSetCookie()
    for (const c of set) {
      const [pair] = c.split(';')
      if (/Expires=Thu, 01 Jan 1970/i.test(c)) cookie = ''
      else cookie = pair
    }
    return res
  }
  return {
    req,
    get cookie() {
      return cookie
    },
    set cookie(v: string) {
      cookie = v
    },
    async login(code: string) {
      const start = await req('/auth/github')
      const state = new URL(start.headers.get('location')!).searchParams.get('state')!
      return req(`/auth/github/callback?code=${code}&state=${state}`)
    },
  }
}

const sampleState = {
  goals: [{ id: 'g1', title: '하프 마라톤', year: 2026 }],
  plans: [{ id: 'p1', title: '12월 3주', startDate: '2026-12-14', endDate: '2026-12-20', yearlyGoalId: 'g1' }],
  todos: [
    { id: 't1', title: '5km 달리기', date: '2026-12-15', status: 'done', weeklyPlanId: 'p1', order: 0 },
    { id: 't2', title: '식단 기록', date: '2026-12-15', status: 'todo', order: 1 },
  ],
}

describe('설정', () => {
  it('CLIENT_SECRET 등 비밀값이 없으면 서버를 띄우지 않음', () => {
    expect(() => loadConfig({ GITHUB_CLIENT_ID: 'a', SESSION_SECRET: 'x'.repeat(40) })).toThrow(/GITHUB_CLIENT_SECRET/)
  })
})

describe('마이그레이션', () => {
  it('001~003이 순서대로 적용되고, 할 일 테이블에 user_id 컬럼이 있음', () => {
    const versions = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all()
    expect(versions.map((v: unknown) => (v as { version: string }).version)).toEqual([
      '001_create_todo_tables',
      '002_add_users_and_user_id',
      '003_create_sessions',
    ])
    for (const table of ['todos', 'weekly_plans', 'yearly_goals']) {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
      expect(cols.map((c) => c.name)).toContain('user_id')
    }
  })
})

describe('로그인하지 않은 사용자', () => {
  it('할 일 데이터 API는 401', async () => {
    const c = client()
    expect((await c.req('/api/state')).status).toBe(401)
    expect((await c.req('/api/me')).status).toBe(401)
    const put = await c.req('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sampleState),
    })
    expect(put.status).toBe(401)
  })
})

describe('GitHub OAuth', () => {
  beforeEach(() => {
    tokenRequests.length = 0
  })

  it('/auth/github는 client_id, redirect_uri, state를 붙여 GitHub로 보냄', async () => {
    const res = await client().req('/auth/github')
    expect(res.status).toBe(302)
    const loc = new URL(res.headers.get('location')!)
    expect(loc.origin + loc.pathname).toBe(`${github.url}/login/oauth/authorize`)
    expect(loc.searchParams.get('client_id')).toBe('test-client')
    expect(loc.searchParams.get('redirect_uri')).toBe('http://app.test/auth/github/callback')
    expect(loc.searchParams.get('state')).toMatch(/^[0-9a-f]{32}$/)
  })

  it('state가 다르면 로그인 실패, 토큰 요청도 하지 않음', async () => {
    const c = client()
    await c.req('/auth/github')
    const res = await c.req('/auth/github/callback?code=code-alice&state=wrong')
    expect(res.headers.get('location')).toContain('login_error=invalid_state')
    expect(tokenRequests).toHaveLength(0)
    expect((await c.req('/api/me')).status).toBe(401)
  })

  it('콜백 성공 시 username, avatar_url을 DB에 저장하고 앱으로 돌려보냄', async () => {
    const c = client()
    const res = await c.login('code-alice')
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('http://app.test/')
    const row = db.prepare('SELECT github_id, username, avatar_url FROM users WHERE github_id = 101').get()
    expect(row).toEqual({ github_id: 101, username: 'alice', avatar_url: 'https://avatars.example/alice.png' })
    const me = await (await c.req('/api/me')).json()
    expect(me).toEqual({ username: 'alice', avatarUrl: 'https://avatars.example/alice.png' })
  })

  it('잘못된 code면 로그인 실패', async () => {
    const res = await client().login('code-unknown')
    expect(res.headers.get('location')).toContain('login_error=bad_verification_code')
  })

  it('로그인 시 세션 ID를 새로 발급함 (세션 고정 방지)', async () => {
    const c = client()
    await c.req('/auth/github')
    const before = c.cookie
    await c.login('code-alice')
    expect(c.cookie).not.toBe('')
    expect(c.cookie).not.toBe(before)
  })
})

describe('할 일 데이터', () => {
  it('저장한 데이터가 user_id와 함께 들어가고, 다른 사용자에게는 보이지 않음', async () => {
    const alice = client()
    await alice.login('code-alice')
    const put = await alice.req('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sampleState),
    })
    expect(put.status).toBe(204)
    expect(await (await alice.req('/api/state')).json()).toEqual(sampleState)

    const aliceId = (db.prepare('SELECT id FROM users WHERE github_id = 101').get() as { id: number }).id
    const owners = db.prepare('SELECT DISTINCT user_id FROM todos').all()
    expect(owners).toEqual([{ user_id: aliceId }])

    const bob = client()
    await bob.login('code-bob')
    expect(await (await bob.req('/api/state')).json()).toEqual({ todos: [], plans: [], goals: [] })
  })

  it('형식이 잘못된 데이터는 400', async () => {
    const c = client()
    await c.login('code-alice')
    const res = await c.req('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ todos: [{ id: 1 }], plans: [], goals: [] }),
    })
    expect(res.status).toBe(400)
  })
})

describe('로그아웃', () => {
  it('세션 행을 DB에서 지우고, 이전 쿠키로는 접근할 수 없음', async () => {
    const c = client()
    await c.login('code-alice')
    const oldCookie = c.cookie
    const sid = decodeURIComponent(oldCookie.split('=')[1]).slice(2).split('.')[0]
    expect(db.prepare('SELECT 1 FROM sessions WHERE sid = ?').get(sid)).toBeTruthy()

    const res = await c.req('/auth/logout', { method: 'POST' })
    expect(res.status).toBe(204)
    expect(res.headers.getSetCookie().join(';')).toMatch(/todo\.sid=;/)
    expect(db.prepare('SELECT 1 FROM sessions WHERE sid = ?').get(sid)).toBeUndefined()

    c.cookie = oldCookie // 지워진 쿠키를 다시 보내도
    expect((await c.req('/api/state')).status).toBe(401)
  })
})
