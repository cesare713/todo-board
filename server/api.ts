import { Router } from 'express'
import type { DB } from './db'
import { requireAuth, type User } from './auth'

type Status = 'todo' | 'doing' | 'done'

interface TodoDTO {
  id: string
  title: string
  date: string
  status: Status
  weeklyPlanId?: string
  order: number
}
interface PlanDTO {
  id: string
  title: string
  startDate: string
  endDate: string
  yearlyGoalId?: string
}
interface GoalDTO {
  id: string
  title: string
  year: number
}
interface AppState {
  todos: TodoDTO[]
  plans: PlanDTO[]
  goals: GoalDTO[]
}

const isStr = (v: unknown): v is string => typeof v === 'string'
const isOptStr = (v: unknown) => v === undefined || v === null || isStr(v)
const DATE = /^\d{4}-\d{2}-\d{2}$/

function validate(body: unknown): AppState | null {
  if (!body || typeof body !== 'object') return null
  const { todos, plans, goals } = body as Record<string, unknown>
  if (!Array.isArray(todos) || !Array.isArray(plans) || !Array.isArray(goals)) return null
  const okGoal = (g: GoalDTO) => isStr(g?.id) && isStr(g.title) && Number.isInteger(g.year)
  const okPlan = (p: PlanDTO) =>
    isStr(p?.id) && isStr(p.title) && DATE.test(p.startDate) && DATE.test(p.endDate) && isOptStr(p.yearlyGoalId)
  const okTodo = (t: TodoDTO) =>
    isStr(t?.id) &&
    isStr(t.title) &&
    DATE.test(t.date) &&
    ['todo', 'doing', 'done'].includes(t.status) &&
    isOptStr(t.weeklyPlanId) &&
    Number.isFinite(t.order)
  if (!goals.every(okGoal) || !plans.every(okPlan) || !todos.every(okTodo)) return null
  return { todos, plans, goals } as AppState
}

/**
 * 할 일 데이터 API. 클라이언트의 CRUD 로직은 그대로 두고,
 * 클라이언트 상태 전체를 로그인한 사용자(user_id) 소유의 행으로 저장·조회한다.
 */
export function apiRouter(db: DB) {
  const router = Router()
  router.use(requireAuth(db))

  router.get('/me', (_req, res) => {
    const user = res.locals.user as User
    res.json({ username: user.username, avatarUrl: user.avatar_url })
  })

  router.get('/state', (_req, res) => {
    const userId = (res.locals.user as User).id
    const goals = db.prepare('SELECT id, title, year FROM yearly_goals WHERE user_id = ?').all(userId) as GoalDTO[]
    const plans = (
      db
        .prepare(
          'SELECT id, title, start_date, end_date, yearly_goal_id FROM weekly_plans WHERE user_id = ?',
        )
        .all(userId) as { id: string; title: string; start_date: string; end_date: string; yearly_goal_id: string | null }[]
    ).map((r) => ({
      id: r.id,
      title: r.title,
      startDate: r.start_date,
      endDate: r.end_date,
      ...(r.yearly_goal_id ? { yearlyGoalId: r.yearly_goal_id } : {}),
    }))
    const todos = (
      db
        .prepare('SELECT id, title, date, status, weekly_plan_id, order_index FROM todos WHERE user_id = ?')
        .all(userId) as {
        id: string
        title: string
        date: string
        status: Status
        weekly_plan_id: string | null
        order_index: number
      }[]
    ).map((r) => ({
      id: r.id,
      title: r.title,
      date: r.date,
      status: r.status,
      order: r.order_index,
      ...(r.weekly_plan_id ? { weeklyPlanId: r.weekly_plan_id } : {}),
    }))
    res.json({ todos, plans, goals })
  })

  router.put('/state', (req, res) => {
    const userId = (res.locals.user as User).id
    const state = validate(req.body)
    if (!state) {
      res.status(400).json({ error: '데이터 형식이 올바르지 않습니다.' })
      return
    }
    try {
      db.transaction(() => {
        db.prepare('DELETE FROM todos WHERE user_id = ?').run(userId)
        db.prepare('DELETE FROM weekly_plans WHERE user_id = ?').run(userId)
        db.prepare('DELETE FROM yearly_goals WHERE user_id = ?').run(userId)
        const g = db.prepare('INSERT INTO yearly_goals (id, title, year, user_id) VALUES (?, ?, ?, ?)')
        for (const x of state.goals) g.run(x.id, x.title, x.year, userId)
        const p = db.prepare(
          'INSERT INTO weekly_plans (id, title, start_date, end_date, yearly_goal_id, user_id) VALUES (?, ?, ?, ?, ?, ?)',
        )
        for (const x of state.plans) p.run(x.id, x.title, x.startDate, x.endDate, x.yearlyGoalId ?? null, userId)
        const t = db.prepare(
          'INSERT INTO todos (id, title, date, status, weekly_plan_id, order_index, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        for (const x of state.todos) t.run(x.id, x.title, x.date, x.status, x.weeklyPlanId ?? null, x.order, userId)
      })()
      res.status(204).end()
    } catch (err) {
      // 다른 사용자의 id와 겹치거나 존재하지 않는 계획·목표를 참조하는 경우
      console.error('[api] 저장 실패:', err)
      res.status(409).json({ error: '데이터를 저장할 수 없습니다.' })
    }
  })

  return router
}
