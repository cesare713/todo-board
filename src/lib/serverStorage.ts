import { create } from 'zustand'
import type { StateStorage } from 'zustand/middleware'

/** 서버 저장 상태 (헤더에 표시) */
export const useSyncStatus = create<{ status: 'idle' | 'saving' | 'error' }>(() => ({ status: 'idle' }))

const SAVE_DELAY_MS = 400
let timer: ReturnType<typeof setTimeout> | undefined
let pendingBody: string | undefined
/** 로그인 전 브라우저에만 저장돼 있던 데이터를 서버로 옮긴 뒤 지울 키 */
let legacyKeyToClear: string | undefined

/** 로그인 전 데이터를 불러왔고 아직 서버에 저장하지 않았으면 true */
export const hasPendingLegacyImport = () => legacyKeyToClear !== undefined

const isEmptyState = (s: { todos?: unknown[]; plans?: unknown[]; goals?: unknown[] }) =>
  !s.todos?.length && !s.plans?.length && !s.goals?.length

async function flush() {
  timer = undefined
  if (pendingBody === undefined) return
  const body = pendingBody
  pendingBody = undefined
  useSyncStatus.setState({ status: 'saving' })
  try {
    const res = await fetch('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: body.length < 60_000,
    })
    if (res.status === 401) {
      window.location.replace('/')
      return
    }
    if (!res.ok) throw new Error(`저장 실패 (${res.status})`)
    if (legacyKeyToClear) {
      localStorage.removeItem(legacyKeyToClear)
      legacyKeyToClear = undefined
    }
    useSyncStatus.setState({ status: pendingBody === undefined ? 'idle' : 'saving' })
  } catch (err) {
    console.error(err)
    useSyncStatus.setState({ status: 'error' })
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (timer) {
      clearTimeout(timer)
      void flush()
    }
  })
}

/**
 * zustand persist용 저장소. 로그인한 사용자의 데이터를 서버(/api/state)에서 읽고 쓴다.
 * 스토어의 할 일 CRUD 로직은 바뀌지 않고, 저장 위치만 localStorage에서 서버로 바뀐다.
 */
export const serverStorage: StateStorage = {
  async getItem(name) {
    const res = await fetch('/api/state')
    if (!res.ok) throw new Error(`불러오기 실패 (${res.status})`)
    const state = await res.json()

    // 서버가 비어 있고, 로그인 기능 전에 이 브라우저에 저장한 데이터가 있으면 그것을 가져온다.
    // (persist가 곧바로 setItem을 호출하므로 서버에 user_id와 함께 저장된다)
    if (isEmptyState(state)) {
      const legacy = localStorage.getItem(name)
      if (legacy) {
        try {
          const parsed = JSON.parse(legacy)
          if (parsed?.state && !isEmptyState(parsed.state)) {
            legacyKeyToClear = name
            return legacy
          }
        } catch {
          // 손상된 데이터는 무시
        }
      }
    }
    return JSON.stringify({ state, version: 1 })
  },

  setItem(_name, value) {
    // persist가 넘기는 값 { state, version } 중 데이터만 보낸다
    const { state } = JSON.parse(value)
    pendingBody = JSON.stringify({ todos: state.todos, plans: state.plans, goals: state.goals })
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, SAVE_DELAY_MS)
  },

  removeItem() {
    // 서버 데이터는 지우지 않는다
  },
}
