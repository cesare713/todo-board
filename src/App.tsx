import { useEffect, useState } from 'react'
import { Board } from './components/Board'
import { GoalsView } from './components/GoalsView'
import { LoginScreen } from './components/LoginScreen'
import { PlansView } from './components/PlansView'
import { UnlinkedView } from './components/UnlinkedView'
import { hasPendingLegacyImport, useSyncStatus } from './lib/serverStorage'
import { useStore } from './store'

type Tab = 'board' | 'plans' | 'goals' | 'unlinked'

const TABS: { id: Tab; label: string }[] = [
  { id: 'board', label: '일일 보드' },
  { id: 'plans', label: '주간 계획' },
  { id: 'goals', label: '1년 목표' },
  { id: 'unlinked', label: '연결 안 된 할 일' },
]

interface Me {
  username: string
  avatarUrl: string | null
}

type Auth = { kind: 'loading' } | { kind: 'anon'; error: string | null } | { kind: 'failed' } | { kind: 'user'; me: Me }

/** 로그인 확인 → 로그인했으면 서버에서 데이터를 불러온 뒤 앱을 보여준다 */
export default function App() {
  const [auth, setAuth] = useState<Auth>({ kind: 'loading' })

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const loginError = params.get('login_error')
    if (loginError) window.history.replaceState(null, '', window.location.pathname)
    ;(async () => {
      try {
        const res = await fetch('/api/me')
        if (res.status === 401) return setAuth({ kind: 'anon', error: loginError })
        if (!res.ok) throw new Error(String(res.status))
        const me = (await res.json()) as Me
        await useStore.persist.rehydrate()
        // 로그인 전 이 브라우저에 있던 데이터를 불러왔으면 바로 서버에 저장한다 (persist가 setItem 호출)
        if (hasPendingLegacyImport()) useStore.setState({})
        setAuth({ kind: 'user', me })
      } catch (err) {
        console.error(err)
        setAuth({ kind: 'failed' })
      }
    })()
  }, [])

  if (auth.kind === 'loading') return <div className="login"><p className="panel-sub">불러오는 중…</p></div>
  if (auth.kind === 'failed')
    return (
      <div className="login">
        <div className="login-card">
          <p className="form-error">서버에 연결할 수 없습니다. 서버가 실행 중인지 확인하세요.</p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            다시 시도
          </button>
        </div>
      </div>
    )
  if (auth.kind === 'anon') return <LoginScreen error={auth.error} />
  return <TodoApp me={auth.me} />
}

function UserMenu({ me }: { me: Me }) {
  const status = useSyncStatus((s) => s.status)
  const [busy, setBusy] = useState(false)

  const logout = async () => {
    setBusy(true)
    try {
      await fetch('/auth/logout', { method: 'POST' })
    } finally {
      // 메모리에 남은 데이터까지 지우기 위해 페이지를 새로 불러온다
      window.location.replace('/')
    }
  }

  return (
    <div className="user-menu">
      {status === 'saving' && <span className="sync">저장 중…</span>}
      {status === 'error' && <span className="sync sync-error">저장 실패</span>}
      {me.avatarUrl && <img className="avatar" src={me.avatarUrl} alt="" width={28} height={28} />}
      <span className="username">{me.username}</span>
      <button type="button" className="btn btn-sm" onClick={logout} disabled={busy}>
        로그아웃
      </button>
    </div>
  )
}

function TodoApp({ me }: { me: Me }) {
  const [tab, setTab] = useState<Tab>('board')
  const unlinkedCount = useStore((s) => s.todos.filter((t) => !t.weeklyPlanId).length)

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="logo">
          하루<span>·</span>한 주<span>·</span>한 해
        </h1>
        <nav className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.id === 'unlinked' && unlinkedCount > 0 && <span className="tab-badge">{unlinkedCount}</span>}
            </button>
          ))}
        </nav>
        <UserMenu me={me} />
      </header>
      <main>
        {tab === 'board' && <Board />}
        {tab === 'plans' && <PlansView />}
        {tab === 'goals' && <GoalsView />}
        {tab === 'unlinked' && <UnlinkedView />}
      </main>
    </div>
  )
}
