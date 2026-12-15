import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { calcWeeklyProgress, calcYearlyProgress } from './lib/progress'
import { useStore } from './store'

const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
vi.stubGlobal('fetch', fetchMock)

const s = () => useStore.getState()
const reset = () => useStore.setState({ todos: [], plans: [], goals: [] })

function setupPlan() {
  s().addGoal({ title: '건강', year: 2026 })
  const goalId = s().goals[0].id
  s().addPlan({ title: '12월 3주', startDate: '2026-12-14', endDate: '2026-12-20', yearlyGoalId: goalId })
  return { goalId, planId: s().plans[0].id }
}

describe('할 일 CRUD', () => {
  beforeEach(reset)

  it('생성 시 기본 상태는 todo', () => {
    expect(s().addTodo({ title: '운동', date: '2026-12-15' })).toBeNull()
    expect(s().todos[0].status).toBe('todo')
  })

  it('제목·날짜가 비면 저장하지 않음', () => {
    expect(s().addTodo({ title: '  ', date: '2026-12-15' })).not.toBeNull()
    expect(s().addTodo({ title: '운동', date: '' })).not.toBeNull()
    expect(s().todos).toHaveLength(0)
  })

  it('기간 밖 날짜는 주간 계획에 연결할 수 없음', () => {
    const { planId } = setupPlan()
    expect(s().addTodo({ title: 'x', date: '2026-12-21', weeklyPlanId: planId })).not.toBeNull()
    expect(s().addTodo({ title: 'x', date: '2026-12-20', weeklyPlanId: planId })).toBeNull()
  })

  it('수정과 삭제', () => {
    s().addTodo({ title: '운동', date: '2026-12-15' })
    const id = s().todos[0].id
    expect(s().updateTodo(id, { title: '달리기', status: 'doing' })).toBeNull()
    expect(s().todos[0]).toMatchObject({ title: '달리기', status: 'doing' })
    s().deleteTodo(id)
    expect(s().todos).toHaveLength(0)
  })
})

describe('드래그 앤 드롭 이동', () => {
  beforeEach(reset)

  it('다른 컬럼으로 옮기면 상태가 바뀜', () => {
    s().addTodo({ title: 'a', date: '2026-12-15' })
    const id = s().todos[0].id
    s().moveTodo(id, 'done', [id])
    expect(s().todos[0].status).toBe('done')
  })

  it('같은 컬럼 안에서는 상태가 그대로이고 순서만 바뀜', () => {
    s().addTodo({ title: 'a', date: '2026-12-15' })
    s().addTodo({ title: 'b', date: '2026-12-15' })
    const [a, b] = s().todos
    s().moveTodo(b.id, 'todo', [b.id, a.id])
    const byId = Object.fromEntries(s().todos.map((t) => [t.id, t]))
    expect(byId[a.id].status).toBe('todo')
    expect(byId[b.id].order).toBeLessThan(byId[a.id].order)
  })
})

describe('진행률', () => {
  beforeEach(reset)

  it('연결된 할 일이 0개면 0%', () => {
    const { planId } = setupPlan()
    expect(calcWeeklyProgress(planId, s().todos)).toBe(0)
  })

  it('4개 중 1개 done이면 25%', () => {
    const { planId } = setupPlan()
    for (const t of ['a', 'b', 'c', 'd']) s().addTodo({ title: t, date: '2026-12-15', weeklyPlanId: planId })
    s().updateTodo(s().todos[0].id, { status: 'done' })
    expect(calcWeeklyProgress(planId, s().todos)).toBe(25)
  })

  it('done 할 일을 삭제하거나 다른 계획으로 옮기면 다시 계산됨', () => {
    const { planId, goalId } = setupPlan()
    s().addPlan({ title: '다른 주', startDate: '2026-12-14', endDate: '2026-12-20', yearlyGoalId: goalId })
    const other = s().plans[1].id
    s().addTodo({ title: 'a', date: '2026-12-15', weeklyPlanId: planId })
    s().addTodo({ title: 'b', date: '2026-12-15', weeklyPlanId: planId })
    const [a, b] = s().todos
    s().updateTodo(a.id, { status: 'done' })
    expect(calcWeeklyProgress(planId, s().todos)).toBe(50)
    s().updateTodo(a.id, { weeklyPlanId: other })
    expect(calcWeeklyProgress(planId, s().todos)).toBe(0)
    expect(calcWeeklyProgress(other, s().todos)).toBe(100)
    s().deleteTodo(a.id)
    expect(calcWeeklyProgress(other, s().todos)).toBe(0)
    expect(s().todos.map((t) => t.id)).toEqual([b.id])
  })

  it('1년 목표 진행률은 주간 진행률의 평균', () => {
    const { planId, goalId } = setupPlan()
    s().addPlan({ title: '다른 주', startDate: '2026-12-21', endDate: '2026-12-27', yearlyGoalId: goalId })
    s().addTodo({ title: 'a', date: '2026-12-15', weeklyPlanId: planId })
    s().updateTodo(s().todos[0].id, { status: 'done' })
    expect(calcYearlyProgress(goalId, s().plans, s().todos)).toBe(50)
  })
})

describe('연결 해제', () => {
  beforeEach(reset)

  it('주간 계획을 삭제해도 할 일은 남고 연결만 사라짐', () => {
    const { planId } = setupPlan()
    s().addTodo({ title: 'a', date: '2026-12-15', weeklyPlanId: planId })
    s().deletePlan(planId)
    expect(s().todos).toHaveLength(1)
    expect(s().todos[0].weeklyPlanId).toBeUndefined()
  })

  it('1년 목표를 삭제해도 주간 계획은 남고 연결만 사라짐', () => {
    const { goalId } = setupPlan()
    s().deleteGoal(goalId)
    expect(s().plans).toHaveLength(1)
    expect(s().plans[0].yearlyGoalId).toBeUndefined()
  })

  it('주간 계획 기간을 줄이면 범위 밖 할 일은 연결만 해제', () => {
    const { planId } = setupPlan()
    s().addTodo({ title: 'a', date: '2026-12-19', weeklyPlanId: planId })
    s().updatePlan(planId, { endDate: '2026-12-16' })
    expect(s().todos[0].weeklyPlanId).toBeUndefined()
  })
})

describe('저장', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    reset()
    fetchMock.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('변경 사항을 로그인한 사용자의 서버(/api/state)로 저장함', async () => {
    s().addTodo({ title: '저장 확인', date: '2026-12-15' })
    await vi.advanceTimersByTimeAsync(500)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/state')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string).todos[0].title).toBe('저장 확인')
  })
})
