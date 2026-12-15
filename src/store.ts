import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { isWithin } from './lib/date'
import { serverStorage } from './lib/serverStorage'
import type { Status, Todo, WeeklyPlan, YearlyGoal } from './types'

export interface TodoInput {
  title: string
  date: string
  weeklyPlanId?: string
}

export interface PlanInput {
  title: string
  startDate: string
  endDate: string
  yearlyGoalId?: string
}

export interface GoalInput {
  title: string
  year: number
}

interface State {
  todos: Todo[]
  plans: WeeklyPlan[]
  goals: YearlyGoal[]

  addTodo: (input: TodoInput) => string | null
  updateTodo: (id: string, patch: Partial<TodoInput> & { status?: Status }) => string | null
  deleteTodo: (id: string) => void
  /** 카드를 status 컬럼으로 옮기고, 그 컬럼의 순서를 orderedIds 순으로 다시 매긴다 */
  moveTodo: (id: string, status: Status, orderedIds: string[]) => void

  addPlan: (input: PlanInput) => string | null
  updatePlan: (id: string, patch: Partial<PlanInput>) => string | null
  deletePlan: (id: string) => void

  addGoal: (input: GoalInput) => string | null
  updateGoal: (id: string, patch: Partial<GoalInput>) => string | null
  deleteGoal: (id: string) => void
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function validateTodo(t: TodoInput, plans: WeeklyPlan[]): string | null {
  if (!t.title.trim()) return '제목을 입력하세요.'
  if (!DATE_RE.test(t.date)) return '날짜를 선택하세요.'
  if (t.weeklyPlanId) {
    const plan = plans.find((p) => p.id === t.weeklyPlanId)
    if (!plan) return '연결할 주간 계획을 찾을 수 없습니다.'
    if (!isWithin(t.date, plan.startDate, plan.endDate))
      return '할 일 날짜가 주간 계획 기간 안에 있어야 연결할 수 있습니다.'
  }
  return null
}

function validatePlan(p: PlanInput, goals: YearlyGoal[]): string | null {
  if (!p.title.trim()) return '제목을 입력하세요.'
  if (!DATE_RE.test(p.startDate) || !DATE_RE.test(p.endDate)) return '시작일과 종료일을 선택하세요.'
  if (p.endDate < p.startDate) return '종료일은 시작일보다 빠를 수 없습니다.'
  if (p.yearlyGoalId && !goals.some((g) => g.id === p.yearlyGoalId)) return '연결할 1년 목표를 찾을 수 없습니다.'
  return null
}

function validateGoal(g: GoalInput): string | null {
  if (!g.title.trim()) return '제목을 입력하세요.'
  if (!Number.isInteger(g.year) || g.year < 1900 || g.year > 2999) return '연도를 올바르게 입력하세요.'
  return null
}

const nextOrder = (todos: Todo[], status: Status) =>
  todos.filter((t) => t.status === status).reduce((m, t) => Math.max(m, t.order), -1) + 1

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      todos: [],
      plans: [],
      goals: [],

      addTodo: (input) => {
        const error = validateTodo(input, get().plans)
        if (error) return error
        set((s) => ({
          todos: [
            ...s.todos,
            {
              id: newId(),
              title: input.title.trim(),
              date: input.date,
              status: 'todo',
              weeklyPlanId: input.weeklyPlanId || undefined,
              order: nextOrder(s.todos, 'todo'),
            },
          ],
        }))
        return null
      },

      updateTodo: (id, patch) => {
        const current = get().todos.find((t) => t.id === id)
        if (!current) return '할 일을 찾을 수 없습니다.'
        const merged = { ...current, ...patch }
        const error = validateTodo(merged, get().plans)
        if (error) return error
        set((s) => ({
          todos: s.todos.map((t) => {
            if (t.id !== id) return t
            const statusChanged = patch.status && patch.status !== t.status
            return {
              ...merged,
              title: merged.title.trim(),
              weeklyPlanId: merged.weeklyPlanId || undefined,
              order: statusChanged ? nextOrder(s.todos, merged.status) : t.order,
            }
          }),
        }))
        return null
      },

      deleteTodo: (id) => set((s) => ({ todos: s.todos.filter((t) => t.id !== id) })),

      moveTodo: (id, status, orderedIds) =>
        set((s) => {
          const index = new Map(orderedIds.map((tid, i) => [tid, i]))
          return {
            todos: s.todos.map((t) => {
              if (t.id === id) return { ...t, status, order: index.get(id) ?? nextOrder(s.todos, status) }
              if (t.status === status && index.has(t.id)) return { ...t, order: index.get(t.id)! }
              return t
            }),
          }
        }),

      addPlan: (input) => {
        const error = validatePlan(input, get().goals)
        if (error) return error
        set((s) => ({
          plans: [
            ...s.plans,
            { id: newId(), ...input, title: input.title.trim(), yearlyGoalId: input.yearlyGoalId || undefined },
          ],
        }))
        return null
      },

      updatePlan: (id, patch) => {
        const current = get().plans.find((p) => p.id === id)
        if (!current) return '주간 계획을 찾을 수 없습니다.'
        const merged = { ...current, ...patch }
        const error = validatePlan(merged, get().goals)
        if (error) return error
        set((s) => ({
          plans: s.plans.map((p) =>
            p.id === id ? { ...merged, title: merged.title.trim(), yearlyGoalId: merged.yearlyGoalId || undefined } : p,
          ),
          // 기간이 바뀌어 범위를 벗어난 할 일은 연결만 해제
          todos: s.todos.map((t) =>
            t.weeklyPlanId === id && !isWithin(t.date, merged.startDate, merged.endDate)
              ? { ...t, weeklyPlanId: undefined }
              : t,
          ),
        }))
        return null
      },

      deletePlan: (id) =>
        set((s) => ({
          plans: s.plans.filter((p) => p.id !== id),
          todos: s.todos.map((t) => (t.weeklyPlanId === id ? { ...t, weeklyPlanId: undefined } : t)),
        })),

      addGoal: (input) => {
        const error = validateGoal(input)
        if (error) return error
        set((s) => ({ goals: [...s.goals, { id: newId(), title: input.title.trim(), year: input.year }] }))
        return null
      },

      updateGoal: (id, patch) => {
        const current = get().goals.find((g) => g.id === id)
        if (!current) return '1년 목표를 찾을 수 없습니다.'
        const merged = { ...current, ...patch }
        const error = validateGoal(merged)
        if (error) return error
        set((s) => ({ goals: s.goals.map((g) => (g.id === id ? { ...merged, title: merged.title.trim() } : g)) }))
        return null
      },

      deleteGoal: (id) =>
        set((s) => ({
          goals: s.goals.filter((g) => g.id !== id),
          plans: s.plans.map((p) => (p.yearlyGoalId === id ? { ...p, yearlyGoalId: undefined } : p)),
        })),
    }),
    {
      name: 'todo-app-v1',
      version: 1,
      // 로그인한 사용자의 서버 DB에 저장. 로그인 확인 후 App에서 rehydrate()를 호출한다.
      storage: createJSONStorage(() => serverStorage),
      skipHydration: true,
    },
  ),
)

export const sortByOrder = (a: Todo, b: Todo) => a.order - b.order
